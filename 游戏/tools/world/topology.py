"""Rasterization and periodic ocean topology."""
from heapq import heappop, heappush

import numpy as np
from rasterio.features import rasterize
from rasterio.transform import from_origin
from scipy.ndimage import label

from world_data import GRID, HERE, read_json, shapes

LAND, SEA, LAKE = 0, 1, 2


def transform(grid=GRID):
    return from_origin(grid["west"], grid["north"], grid["step"], grid["step"])


def shape_of(grid):
    return grid["height"], grid["width"]


def geometries(filename):
    with shapes(filename) as reader:
        for shape in reader.iterShapes():
            yield shape.__geo_interface__


def raster(geometries, grid=GRID, all_touched=False):
    return rasterize(geometries, out_shape=shape_of(grid), transform=transform(grid),
                     dtype="uint8", all_touched=all_touched)


def natural_land(grid=GRID):
    return raster((g for file in ("land.zip", "minor_islands.zip") for g in geometries(file)), grid)


def periodic_ocean(water):
    labels, count = label(water)
    roots = np.arange(count + 1, dtype=np.int32)

    def find(component):
        while roots[component] != component:
            roots[component] = roots[roots[component]]
            component = roots[component]
        return component

    seam = (labels[:, 0] != 0) & (labels[:, -1] != 0)
    for first, last in zip(labels[seam, 0], labels[seam, -1]):
        roots[find(first)] = find(last)
    for component in range(1, count + 1):
        roots[component] = find(component)
    labels = roots[labels]
    counts = np.bincount(labels.ravel())
    counts[0] = 0
    return labels == counts.argmax()


def channel_cells(record, mask):
    """Follow water in the source coastline, preferring paths already open on the coarse grid."""
    west, south, east, north = record["bounds"]
    step = 1 / 120
    height, width = round((north - south) / step), round((east - west) / step)
    grid = {"west": west, "north": north, "step": step, "height": height, "width": width}
    water = natural_land(grid) == 0
    if not record.get("includeLakes"):
        water &= raster(geometries("lakes.zip"), grid) == 0

    def locate(coordinates):
        lon, lat = coordinates
        return int((north - lat) / step) * width + int((lon - west) / step)

    start, goal = locate(record["from"]), locate(record["to"])
    coarse = GRID["step"]
    cols = ((west + (np.arange(width) + 0.5) * step - GRID["west"]) / coarse).astype(int)
    rows = ((GRID["north"] - north + (np.arange(height) + 0.5) * step) / coarse).astype(int)
    coarse_cells = (rows[:, None] * GRID["width"] + cols).ravel().tolist()
    water = water.ravel().tolist()
    base = mask.ravel().tolist()
    if not water[start] or not water[goal]:
        raise ValueError("Fine channel reference ends outside water")
    distance = {start: 0}
    parent = {}
    queue = [(0, start)]
    while queue:
        cost, index = heappop(queue)
        if cost != distance[index]:
            continue
        if index == goal:
            cells = {coarse_cells[index]}
            while index != start:
                index = parent[index]
                cells.add(coarse_cells[index])
            ys, xs = zip(*(divmod(cell, GRID["width"]) for cell in sorted(cells)))
            return np.asarray(ys), np.asarray(xs)
        y, x = divmod(index, width)
        for ny, nx in ((y, x - 1), (y, x + 1), (y - 1, x), (y + 1, x)):
            if not (0 <= ny < height and 0 <= nx < width):
                continue
            neighbor = ny * width + nx
            if not water[neighbor]:
                continue
            coarse_cell = coarse_cells[neighbor]
            crosses_land = coarse_cell != coarse_cells[index] and base[coarse_cell] != SEA
            candidate = cost + 1 + 100 * crosses_land
            if candidate < distance.get(neighbor, float("inf")):
                distance[neighbor] = candidate
                parent[neighbor] = index
                heappush(queue, (candidate, neighbor))
    raise ValueError("Fine source coastline does not contain the declared channel")


def apply_overrides(mask):
    records = read_json(HERE / "overrides.json")
    applied = []
    for record in records:
        if record.get("kind") in ("river-stop", "marine-area", "estuary-route"):
            continue
        if "channel" in record:
            rows, columns = channel_cells(record["channel"], mask)
        else:
            geometry = record["geometry"]
            rows, columns = np.where(raster([geometry], all_touched=geometry["type"] == "LineString"))
        if "lakeSourceId" in record:
            with shapes("lakes.zip") as reader:
                lake, = [item.shape.__geo_interface__ for item in reader.iterShapeRecords()
                         if item.record["ne_id"] == record["lakeSourceId"]]
            lake_rows, lake_columns = np.where(raster([lake]))
            indices = np.unique(np.r_[rows * GRID["width"] + columns, lake_rows * GRID["width"] + lake_columns])
            rows, columns = np.divmod(indices, GRID["width"])
        if len(rows) == 0:
            raise ValueError(f'Override {record["id"]} misses the grid')
        value = {"sea": SEA, "land": LAND, "lake": LAKE}[record["surface"]]
        differs = mask[rows, columns] != value
        mask[rows, columns] = value
        applied.append({
            "id": record["id"], "label": record["label"], "surface": record["surface"],
            "reason": record["reason"], "sources": record["sources"],
            "cells": np.column_stack((columns[differs], rows[differs])).tolist(),
            "bounds": [int(columns.min()), int(rows.min()), int(columns.max()), int(rows.max())],
        })
    return applied


def make_mask():
    mask = np.where(natural_land() != 0, LAND, SEA).astype(np.uint8)
    lakes = raster(geometries("lakes.zip"))
    mask[lakes != 0] = LAKE
    applied = apply_overrides(mask)
    periodic = periodic_ocean(mask == SEA)
    mask[(mask == SEA) & ~periodic] = LAKE
    return mask, applied
