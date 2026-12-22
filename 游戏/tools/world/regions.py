"""Natural Earth marine polygons mapped onto the audited region hierarchy."""
import numpy as np
from rasterio.features import rasterize
from scipy.spatial import cKDTree

from terrain import cell_centers, unit_sphere
from topology import SEA, transform
from world_data import HERE, json_bytes, read_json, shapes


def marine_source():
    with shapes("geography_marine_polys.zip") as reader:
        geometries = {}
        descriptions = {}
        for item in reader.iterShapeRecords():
            source_id = item.record["ne_id"]
            geometries.setdefault(source_id, []).append(item.shape)
            descriptions[source_id] = item.record["name_en"] or item.record["name"]
    return geometries, descriptions


def extend_coastal_names(regions, mask, shore):
    # Fill only holes near the coastline. Water-only propagation prevents borrowing a
    # label across a peninsula, e.g. from the Baltic over Germany to the North Sea.
    eligible = (mask == SEA) & (shore <= 120)
    for _ in range(8):
        missing = eligible & (regions == 0)
        if not missing.any():
            break
        fill = np.zeros_like(regions)
        for axis, direction in ((1, 1), (1, -1), (0, 1), (0, -1)):
            adjacent = np.roll(regions, direction, axis=axis)
            if axis == 0:
                adjacent[0 if direction == 1 else -1, :] = 0
            take = missing & (fill == 0) & (adjacent != 0)
            fill[take] = adjacent[take]
        regions[missing] = fill[missing]


def build_regions(assets, mask, source, shore, corrections):
    geometries, descriptions = source
    editorial = read_json(HERE / "areas.json")
    ids = {record["id"]: index for index, record in enumerate(editorial, 1)}
    if len(ids) != len(editorial):
        raise ValueError("Duplicate marine area ID")

    def borders(records):
        for record in records:
            for source_id in record["sourceIds"]:
                for geometry in geometries[source_id]:
                    yield geometry.__geo_interface__, ids[record["id"]]

    roots = [record for record in editorial if record["kind"] == "ocean"]
    water = mask == SEA
    ocean = rasterize(borders(roots), out_shape=mask.shape, transform=transform(), dtype="uint16")
    # Independent source polygons can end slightly before the coast. Fill only uncovered
    # ocean cells with the nearest source ocean classification, measured on the globe.
    missing = water & (ocean == 0)
    if missing.any():
        eligible = water & (ocean != 0)
        edge = eligible & (np.roll(missing, 1, 0) | np.roll(missing, -1, 0)
                           | np.roll(missing, 1, 1) | np.roll(missing, -1, 1))
        r, c = np.where(edge)
        tree = cKDTree(unit_sphere(cell_centers(r, c)))
        mr, mc = np.where(missing)
        _, closest = tree.query(unit_sphere(cell_centers(mr, mc)), workers=4)
        ocean[mr, mc] = ocean[r[closest], c[closest]]

    def lineage(record, seen=()):
        key = record["id"]
        if key in seen:
            raise ValueError(f"Cyclic marine area hierarchy at {key}")
        parent = record.get("parent")
        return [*lineage(editorial[ids[parent] - 1], (*seen, key)), key] if parent else [key]

    def square_degrees(record):
        return sum((g.bbox[2] - g.bbox[0]) * (g.bbox[3] - g.bbox[1])
                   for source_id in record["sourceIds"] for g in geometries[source_id])

    areas = sorted((record for record in editorial if record["kind"] != "ocean"),
                   key=lambda record: (record["kind"] != "sea", -square_degrees(record)))
    regions = rasterize(borders(areas), out_shape=mask.shape, transform=transform(), dtype="uint16")
    visible = set(np.unique(regions[water]))
    missing_labels = [record for record in areas if ids[record["id"]] not in visible]
    if missing_labels:
        touched = rasterize(borders(missing_labels), out_shape=mask.shape, transform=transform(),
                            dtype="uint16", all_touched=True)
        regions[touched != 0] = touched[touched != 0]
    regions[~water] = 0
    extend_coastal_names(regions, mask, shore)
    applied = []
    for correction in corrections:
        if correction.get("kind") != "marine-area":
            continue
        area = ids[correction["area"]]
        coverage = rasterize([(correction["geometry"], 1)], out_shape=mask.shape,
                             transform=transform(), dtype="uint8").astype(bool)
        changed = water & coverage & (regions != area)
        regions[changed] = area
        applied.append({key: correction[key] for key in ("id", "label", "area", "reason", "sources")}
                       | {"cells": int(changed.sum())})
    regions = np.where(water, np.where(regions != 0, regions, ocean), 0).astype("<u2")
    if np.any(water & (regions == 0)):
        raise ValueError("Sea cells missing an ocean assignment")
    directory = []
    for record in editorial:
        sources = record["sourceIds"]
        directory.append({
            "id": record["id"], "zh": record["zh"], "en": record.get("en") or descriptions[sources[0]],
            "kind": record["kind"], "path": lineage(record), "sourceIds": sources,
        })
    assets.write("areas", regions.tobytes(), "gzip:u16le", list(regions.shape))
    assets.write("area-names", json_bytes(directory), "json", [len(directory)])
    return regions, directory, applied
