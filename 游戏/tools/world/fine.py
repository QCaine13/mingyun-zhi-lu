"""Generate indexed 30-arcsecond coast tiles and measure the navigation overlap."""
from collections import defaultdict
import gzip
from hashlib import sha256
from struct import pack

import numpy as np
from rasterio.features import rasterize

from topology import SEA, transform
from world_data import GRID, json_bytes, shapes

SUBDIVISIONS = 15
TILE_DEGREES = 10
COARSE_SIDE = int(TILE_DEGREES / GRID["step"])
SIDE = COARSE_SIDE * SUBDIVISIONS
STEP = GRID["step"] / SUBDIVISIONS
TILES_X = 360 // TILE_DEGREES
TILES_Y = 180 // TILE_DEGREES
HEADER = b"FC01"
FILLS = {"water": 0, "land": 1, "mixed": 2}


def coast_geometry(files):
    for filename in files:
        with shapes(filename) as reader:
            for shape in reader.iterShapes():
                yield tuple(shape.bbox), shape.__geo_interface__


def coverage(geometries, grid):
    left, top = grid["west"], grid["north"]
    bottom, right = top - TILE_DEGREES, left + TILE_DEGREES
    existing = [geometry for (x1, y1, x2, y2), geometry in geometries
                if x1 < right and x2 > left and y1 < top and y2 > bottom]
    if not existing:
        return np.zeros((SIDE, SIDE), dtype=bool)
    return rasterize(existing, out_shape=(SIDE, SIDE), transform=transform(grid), dtype="uint8").astype(bool)


def reach_tiles(reaches):
    result = defaultdict(list)
    for index, reach in enumerate(reaches):
        touched = set()
        for (a_lon, a_lat), (b_lon, b_lat) in zip(reach.points, reach.points[1:]):
            b_lon = a_lon + (b_lon - a_lon + 180) % 360 - 180
            west = int((180 + min(a_lon, b_lon)) // TILE_DEGREES)
            east = int((180 + max(a_lon, b_lon)) // TILE_DEGREES)
            north = int((90 - max(a_lat, b_lat)) // TILE_DEGREES)
            south = int((90 - min(a_lat, b_lat)) // TILE_DEGREES)
            for row in range(max(0, north), min(TILES_Y - 1, south) + 1):
                for column in range(west, east + 1):
                    touched.add((column % TILES_X, row))
        for tile in touched:
            result[tile].append(index)
    return result


def tile_content(land, indices, fill):
    raw = HEADER + pack("<BI", FILLS[fill], len(indices))
    if fill == "mixed":
        raw += np.packbits(land, axis=None, bitorder="little").tobytes()
    if indices:
        raw += np.diff(np.asarray(indices, dtype="<u4"), prepend=np.uint32(0)).astype("<u4").tobytes()
    return raw


def consistent_water(land, coarse_sea, latitude):
    """Keep fine detail. Supply a center pixel only in navigation cells with no fine water."""
    cubes = land.reshape(COARSE_SIDE, SUBDIVISIONS, COARSE_SIDE, SUBDIVISIONS)
    dry = coarse_sea & cubes.all(axis=(1, 3))
    r, c = np.where(dry)
    center = SUBDIVISIONS // 2
    cubes[r, center, c, center] = False

    # For each navigation center, find the least displacement to a fine water pixel in its own cell.
    coastal = coarse_sea & cubes[:, center, :, center]
    rows, cols = np.where(coastal)
    farthest = 0.0
    for row, col in zip(rows, cols):
        pixel_y, pixel_x = np.where(~cubes[row, :, col, :])
        parallel = np.cos(np.deg2rad(latitude - (row + 0.5) * GRID["step"]))
        nearest = np.hypot(pixel_y - center, (pixel_x - center) * parallel).min()
        farthest = max(farthest, float(nearest) * STEP * 111.195)
    return int(dry.sum()), farthest


def build_fine(assets, mask, reaches):
    coast = list(coast_geometry(("land.zip", "minor_islands.zip")))
    lakes = list(coast_geometry(("lakes.zip",)))
    references = reach_tiles(reaches)
    destination = assets.path / "fine"
    destination.mkdir()
    entries = {}
    area = np.zeros((2, 2))
    synthetic = 0
    max_center_km = 0.0
    for row in range(TILES_Y):
        north = 90 - row * TILE_DEGREES
        latitude_edges = np.deg2rad(north - np.arange(SIDE + 1) * STEP)
        weights = -np.diff(np.sin(latitude_edges))
        y = row * COARSE_SIDE
        for column in range(TILES_X):
            x = column * COARSE_SIDE
            grid = {"west": -180 + column * TILE_DEGREES, "north": north, "step": STEP,
                    "width": SIDE, "height": SIDE}
            land = coverage(coast, grid) & ~coverage(lakes, grid)
            coarse_sea = mask[y:y + COARSE_SIDE, x:x + COARSE_SIDE] == SEA
            sea_pixels = np.repeat(np.repeat(coarse_sea, SUBDIVISIONS, axis=0), SUBDIVISIONS, axis=1)
            disagreements = (land & sea_pixels, ~land & ~sea_pixels)
            area[0] += [np.dot(mask.sum(axis=1), weights) for mask in disagreements]
            count, distance = consistent_water(land, coarse_sea, north)
            synthetic += count
            max_center_km = max(max_center_km, distance)
            area[1] += [np.dot(mask.sum(axis=1), weights) for mask in (land & sea_pixels, ~land & ~sea_pixels)]
            fill = "land" if land.all() else "mixed" if land.any() else "water"
            indices = references.get((column, row), ())
            tile_id = f"{column}-{row}"
            descriptor = {"fill": fill}
            if fill == "mixed" or indices:
                raw = tile_content(land, indices, fill)
                stored = gzip.compress(raw, compresslevel=9, mtime=0)
                filename = tile_id + ".bin.gz"
                (destination / filename).write_bytes(stored)
                descriptor.update(file=filename, bytes=len(raw), storedBytes=len(stored),
                                  sha256=sha256(raw).hexdigest())
            entries[tile_id] = descriptor
    denominator = SIDE * 2 * TILES_X
    metrics = {
        "sourceFineLandNavSeaPct": 100 * area[0, 0] / denominator,
        "sourceFineWaterNavNonSeaPct": 100 * area[0, 1] / denominator,
        "fineLandNavSeaPct": 100 * area[1, 0] / denominator,
        "fineWaterNavNonSeaPct": 100 * area[1, 1] / denominator,
        "syntheticWaterPixels": synthetic,
        "maxNavigationCenterShiftKm": max_center_km,
    }
    index = {"version": 1, "tileDegrees": TILE_DEGREES, "side": SIDE,
             "subdivisions": SUBDIVISIONS, "encoding": "gzip:bitpack-lsb-first+u32le-delta",
             "metrics": metrics, "tiles": entries}
    index_raw = json_bytes(index)
    (destination / "index.json").write_bytes(index_raw)
    assets.manifest["fine"] = {"file": "fine/index.json", "bytes": len(index_raw),
                               "sha256": sha256(index_raw).hexdigest(),
                               "storedBytes": len(index_raw) + sum(d.get("storedBytes", 0) for d in entries.values())}


def unpack_tile(raw, side=SIDE):
    from struct import unpack_from
    _, fill, count = unpack_from("<4sBI", raw)
    packed = (side * side + 7) // 8 if fill == 2 else 0
    land = (np.unpackbits(np.frombuffer(raw, dtype=np.uint8, offset=9, count=packed), bitorder="little")[:side**2]
            .reshape(side, side).astype(bool) if packed else np.full((side, side), fill == 1))
    indices = np.cumsum(np.frombuffer(raw, dtype="<u4", offset=9 + packed, count=count))
    return land, indices
