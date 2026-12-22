"""Elevation, bathymetry, offshore distance and hydrography."""
import numpy as np
import rasterio
from rasterio.enums import Resampling
from scipy.spatial import cKDTree

from topology import LAND, SEA
from world_data import CACHE, GRID, HERE, geoname, json_bytes, read_json, shapes

EARTH_RADIUS_NM = 3440.065
SHORE_SCALE_NM = 0.25
RIVER_SCALE = 1000


def cell_centers(rows, columns):
    return np.column_stack((GRID["west"] + (columns + 0.5) * GRID["step"],
                            GRID["north"] - (rows + 0.5) * GRID["step"]))


def unit_sphere(points):
    lon, lat = np.deg2rad(points).T
    radius = np.cos(lat)
    return np.column_stack((radius * np.cos(lon), radius * np.sin(lon), np.sin(lat)))


def chord_to_nm(chord):
    return 2 * EARTH_RADIUS_NM * np.arcsin(np.minimum(1, chord / 2))


def relief_classes(mask):
    with rasterio.open(CACHE / "relief.tif") as dataset:
        if tuple(dataset.bounds) != (-180, -90, 180, 90):
            raise ValueError("Unexpected ETOPO bounds")
        meters = dataset.read(1, out_shape=mask.shape, resampling=Resampling.nearest)
    classes = np.zeros(mask.shape, dtype=np.uint8)
    sea = mask == SEA
    land = mask == LAND
    classes[sea] = np.digitize(-meters[sea], [25, 200, 1000, 3000])
    classes[land] = np.digitize(meters[land], [200, 900, 1500, 3000])
    return classes


def coast_neighbors(surface):
    interior = surface & np.roll(surface, 1, axis=1) & np.roll(surface, -1, axis=1)
    interior[1:] &= surface[:-1]
    interior[:-1] &= surface[1:]
    return np.where(surface & ~interior)


def distances_offshore(mask):
    rows, columns = coast_neighbors(mask == LAND)
    tree = cKDTree(unit_sphere(cell_centers(rows, columns)))
    sea_rows, sea_columns = np.where(mask == SEA)
    distances = np.zeros(mask.shape, dtype="<u2")
    for start in range(0, sea_rows.size, 120_000):
        selection = slice(start, start + 120_000)
        r, c = sea_rows[selection], sea_columns[selection]
        chord, _ = tree.query(unit_sphere(cell_centers(r, c)), workers=4)
        distances[r, c] = np.rint(chord_to_nm(chord) / SHORE_SCALE_NM).astype("<u2")
    return distances


def encode_shore(shore):
    delta = np.diff(shore.ravel().astype(np.int32), prepend=0)
    zigzag = (delta << 1) ^ (delta >> 31)
    if zigzag.max() > 65535:
        raise ValueError("Offshore distance delta exceeds uint16")
    return zigzag.astype("<u2").view("uint8").reshape(-1, 2).T.tobytes()


def parts(shape):
    limits = [*shape.parts, len(shape.points)]
    return [np.asarray(shape.points[start:end]) for start, end in zip(limits, limits[1:])]


def lake_and_rivers(assets, mask, marine_shapes):
    candidates = read_json(HERE / "river-mouths.json")
    wanted = {candidate["sourceId"] for candidate in candidates if candidate["geometry"] == "river"}
    sources = {}
    rivers = []
    with shapes("rivers_lake_centerlines.zip") as reader:
        for item in reader.iterShapeRecords():
            record = item.record
            source_id = record["ne_id"]
            if record["featurecla"] != "River" or (record["scalerank"] > 5 and source_id not in wanted):
                continue
            lines = parts(item.shape)
            result = {
                "sourceId": source_id,
                "en": record["name_en"] or record["name"] or None,
                "lines": [np.rint(line * RIVER_SCALE).astype(int).tolist() for line in lines],
            }
            rivers.append(result)
            sources[source_id] = np.array([point for line in lines for point in (line[0], line[-1])])

    sea_rows, sea_cols = coast_neighbors(mask == SEA)
    coast = cell_centers(sea_rows, sea_cols)
    tree = cKDTree(unit_sphere(coast))
    mouths = []
    for candidate in candidates:
        source_id = candidate["sourceId"]
        if candidate["geometry"] == "marine":
            # The river estuary polygon already meets the sea. Look for its seaward tip
            # by distance from the source river's lower endpoint, within the same polygon.
            points = np.concatenate(parts(marine_shapes[source_id]))
            lower_record = sources[candidate["upstreamId"]]
            distances, _ = tree.query(unit_sphere(lower_record))
            upstream = unit_sphere(lower_record)[np.argmin(distances)]
            _, between = cKDTree(unit_sphere(points)).query(upstream)
            nearest = unit_sphere(points[between:between + 1])[0]
            river_axis = unit_sphere(points) - nearest
            approximate_far_tip = np.argmax(np.einsum("ij,ij->i", river_axis, river_axis))
            points = points[approximate_far_tip:approximate_far_tip + 1]
        elif candidate["geometry"] == "geonames":
            points = np.array([geoname(source_id)])
        else:
            points = sources[source_id]

        distances, coast_indices = tree.query(unit_sphere(points))
        best = int(np.argmin(distances))
        gap = float(chord_to_nm(distances[best]))
        if gap > candidate["maxOffsetNm"]:
            raise ValueError(f'River mouth {candidate["id"]} is {gap:.1f} nm from the nearest coastal sea cell')
        mouths.append({
            "id": candidate["id"], "zh": candidate["zh"], "en": candidate["en"],
            "sourceId": source_id, "source": candidate["source"],
            "location": points[best].round(6).tolist(),
            "seaCellCenter": coast[coast_indices[best]].tolist(),
            "sourceOffsetNm": round(gap, 1),
        })
    payload = {"coordinateScale": RIVER_SCALE, "rivers": sorted(rivers, key=lambda r: r["sourceId"]), "mouths": mouths}
    assets.write("waterways", json_bytes(payload), "gzip:json", [len(rivers), len(mouths)])
