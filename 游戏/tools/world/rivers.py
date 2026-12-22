"""Derive navigable geometry and graph links from the FAO reach topology."""
from __future__ import annotations

from collections import defaultdict
from dataclasses import dataclass
import gzip
import json
from math import cos, radians
from struct import pack

import numpy as np
import rasterio
from scipy.spatial import cKDTree

from estuaries import estuary_path
from terrain import cell_centers, chord_to_nm, unit_sphere
from topology import SEA
from world_data import CACHE, GRID, HERE, geoname, read_json

SOURCE = "fao-rivers-2026.jsonl.gz"
SCALE = 10_000
BUDGET = 2_000_000
# One diagonal of a navigation cell, rounded to permit source registration error.
MAX_MOUTH_OFFSET_NM = 12
# Limited to a fraction of a navigation cell. The port search uses the same simplified lines.
SIMPLIFY_KM = 0.45


@dataclass
class Reach:
    id: int
    points: list
    grade: int
    parent: int
    mouth: int
    estuary: str | None = None


def read_candidates():
    """Read only the downloaded external basins. Filter terrain before building adjacency."""
    rules = read_json(HERE / "river-grades.json")
    with rasterio.open(CACHE / "relief.tif") as terrain:
        elevation = terrain.read(1)
    with gzip.open(CACHE / SOURCE, "rb") as source:
        batch = []
        for raw in source:
            row = json.loads(raw)
            batch.append(row)
            if len(batch) == 20_000:
                yield from grade_batch(batch, elevation, rules)
                batch.clear()
        yield from grade_batch(batch, elevation, rules)


def grade_batch(batch, elevation, rules):
    if not batch:
        return
    points = np.asarray([point for row in batch for line in row[6] for point in (line[0], line[len(line)//2], line[-1])])
    y = np.clip(((90 - points[:, 1]) * 60).astype(int), 0, elevation.shape[0] - 1)
    x = ((points[:, 0] + 180) * 60).astype(int) % elevation.shape[1]
    samples = elevation[y, x]
    cursor = 0
    for id, downstream, basin, length, distance, flow, lines in batch:
        end = cursor + 3 * len(lines)
        altitude = float(min(samples[cursor:end]))
        cursor = end
        grade = 0
        for rule in (*rules["freshWater"], *rules["tidal"]):
            if flow >= rule["minDischargeCms"] and altitude <= rule["maxElevationM"] and distance <= rule.get("maxDistanceKm", float("inf")):
                grade = max(grade, rule["grade"])
        if grade and len(lines) == 1:
            points = [tuple(point) for point in lines[0]]
            yield id, downstream, basin, grade, points


def build_rivers(mask, corrections):
    rows, columns = np.where(mask == SEA)
    sea = cKDTree(unit_sphere(cell_centers(rows, columns)))
    candidates = {}
    upstream = defaultdict(list)
    roots = []
    for id, downstream, basin, grade, points in read_candidates():
        candidates[id] = (basin, grade, points)
        if downstream:
            upstream[downstream].append(id)
        else:
            roots.append(id)
    print(f"FAO eligible reaches: {len(candidates):,} · {len(roots):,} outlets", flush=True)

    stops = [item for item in corrections if item.get("kind") == "river-stop"]
    blocked = {}
    for stop in stops:
        nearby = [(near_distance(point, stop["at"]), id)
                  for id, (basin, grade, points) in candidates.items()
                  if abs(points[0][0] - stop["at"][0]) < 0.3 and abs(points[0][1] - stop["at"][1]) < 0.3
                  for point in points]
        if not nearby or min(nearby)[0] > stop["toleranceKm"]:
            raise ValueError(f'No source reach at {stop["id"]}')
        blocked[min(nearby)[1]] = stop
    channels = [item for item in corrections if item.get("kind") == "estuary-route"]
    references = {port["id"]: port["recordId"] for port in read_json(HERE / "ports.json")}
    repaired = {}
    reaches = []
    applied = []
    for channel in channels:
        port = channel["port"]
        root = channel.get("reachId")
        if root is not None and root not in roots:
            raise ValueError(f'{channel["id"]} does not start at a source outlet')
        inside = candidates[root][2][-1] if root is not None else geoname(references[port])
        _, coast = sea.query(unit_sphere([channel["seaNear"]])[0])
        mouth = int(rows[coast]) * GRID["width"] + int(columns[coast])
        try:
            points, coast_gap, width = estuary_path(channel, channel["seaNear"], inside)
        except ValueError as error:
            print(f'{channel["id"]}: {error}', flush=True)
            continue
        if root is not None:
            repaired[root] = (port, mouth, points)
        else:
            # Charted wide-water estuaries have no freshwater flow estimate in FAO.
            # The route uses measured source water instead of a synthetic discharge.
            grade = 3 if width >= 240 else 2 if width >= 100 else 1
            reaches.append(Reach(0, points, grade, -1, mouth, port))
        applied.append({key: channel[key] for key in ("id", "label", "port", "reason", "sources")}
                       | {"sourceOutletId": root, "maxCoastGapM": coast_gap,
                          "widthProxyM": width, "outletSeaIndex": mouth})
    chord, nearest = sea.query(unit_sphere([candidates[id][2][-1] for id in roots]), workers=4)
    for river_id, offset, coast in zip(roots, chord_to_nm(chord), nearest):
        replacement = repaired.get(river_id)
        if offset > MAX_MOUTH_OFFSET_NM and replacement is None:
            continue
        mouth = int(rows[coast]) * GRID["width"] + int(columns[coast])
        port = None
        extension = []
        if replacement:
            port, mouth, extension = replacement
        todo = [(river_id, -1, 3)]
        while todo:
            id, parent, inherited_grade = todo.pop()
            if id in blocked:
                stop = blocked[id]
                applied.append({"id": stop["id"], "label": stop["label"], "reachId": id,
                                "reason": stop["reason"], "sources": stop["sources"]})
                continue
            _, raw_grade, raw = candidates[id]
            points = raw[::-1]
            grade = min(inherited_grade, raw_grade)
            if parent < 0 and extension:
                points = extension + points
            if parent >= 0 and reaches[parent].points[-1] != points[0]:
                # Topological links in the source are also required to meet geometrically.
                if reaches[parent].points[-1] == points[-1]:
                    points = points[::-1]
                else:
                    continue
            pending = upstream.get(id, ())
            index = len(reaches)
            reaches.append(Reach(id, points, grade, parent, mouth, port))
            todo.extend((child, index, grade) for child in reversed(pending))
    print(f"Sea-connected reaches before simplifying: {len(reaches):,}", flush=True)
    return reaches, applied


def near_distance(a, b):
    x = ((a[0] - b[0] + 180) % 360 - 180) * cos(radians((a[1] + b[1]) / 2))
    return 111.195 * (x*x + (a[1]-b[1])**2)**0.5


def simplify(points, tolerance):
    scale = cos(radians((points[0][1] + points[-1][1]) / 2)) * 111.195
    xy = np.asarray(points)
    xy = np.column_stack((((xy[:, 0] - xy[0, 0] + 180) % 360 - 180) * scale, xy[:, 1] * 111.195))
    keep = {0, len(points) - 1}
    pending = [(0, len(points) - 1)]
    while pending:
        a, b = pending.pop()
        if b - a < 2:
            continue
        axis = xy[b] - xy[a]
        offsets = xy[a + 1:b] - xy[a]
        norm = float(np.sum(axis * axis))
        if norm:
            offsets -= np.clip(np.sum(offsets * axis, axis=1) / norm, 0, 1)[:, None] * axis
        distance = np.sum(offsets * offsets, axis=1)
        local = int(distance.argmax())
        if distance[local] > tolerance*tolerance:
            middle = a + 1 + local
            keep.add(middle)
            pending.extend(((a, middle), (middle, b)))
    return [points[i] for i in sorted(keep)]


def merge_reaches(reaches, tolerance):
    """Collapse nonbranching same-grade chains, then simplify without moving junctions."""
    counts = np.zeros(len(reaches), dtype=np.uint16)
    for reach in reaches:
        if reach.parent >= 0:
            counts[reach.parent] += 1
    result = []
    mapping = []
    for reach in reaches:
        parent = mapping[reach.parent] if reach.parent >= 0 else -1
        if parent >= 0 and counts[reach.parent] == 1 and result[parent].grade == reach.grade:
            result[parent].points.extend(reach.points[1:])
            mapping.append(parent)
        else:
            mapping.append(len(result))
            result.append(Reach(reach.id, reach.points.copy(), reach.grade, parent, reach.mouth, reach.estuary))
    for reach in result:
        if len(reach.points) > 2:
            reach.points = simplify(reach.points, tolerance)
    return result


def encode_reaches(reaches):
    buffer = bytearray(b"RVG1" + pack("<II", len(reaches), sum(len(reach.points) for reach in reaches)))

    def write(value):
        while value > 127:
            buffer.append(128 | (value & 127))
            value >>= 7
        buffer.append(value)

    def signed(value):
        write((value << 1) ^ (value >> 31))

    for index, reach in enumerate(reaches):
        write((len(reach.points) << 2) | reach.grade)
        if reach.parent < 0:
            write(0)
            write(reach.mouth)
            x, y = 0, 0
            points = reach.points
        else:
            write(index - reach.parent)
            x, y = (round(axis * SCALE) for axis in reach.points[0])
            points = reach.points[1:]
        for lon, lat in points:
            px, py = round(lon * SCALE), round(lat * SCALE)
            signed(px - x)
            signed(py - y)
            x, y = px, py
    return bytes(buffer)


def build_river_layer(assets, mask, corrections):
    raw, stopped = build_rivers(mask, corrections)
    tolerance = SIMPLIFY_KM
    for tolerance in (SIMPLIFY_KM, 0.7, 1.0):
        reaches = merge_reaches(raw, tolerance)
        encoded = encode_reaches(reaches)
        if len(gzip.compress(encoded, compresslevel=9, mtime=0)) <= BUDGET:
            break
    layer = assets.write("rivers", encoded, "gzip:river-graph", [len(reaches)], scale=SCALE, simplifyKm=tolerance)
    print(f"Navigable river lines: {len(reaches):,} · {layer['storedBytes']:,} bytes", flush=True)
    return reaches, stopped
