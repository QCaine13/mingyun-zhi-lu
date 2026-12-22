"""Generate the handoffs between GeoNames places, source river lines, and the sea graph."""
from heapq import heappop, heappush
from math import asin, cos, radians, sin, sqrt

import numpy as np
from scipy.spatial import cKDTree

from rivers import near_distance
from terrain import EARTH_RADIUS_NM, SHORE_SCALE_NM, cell_centers, unit_sphere
from topology import SEA
from world_data import GRID, HERE, ROOT, geoname, json_bytes, read_json

APPROACH_SHORE_NM = 22.5
MAX_RIVER_PORT_OFFSET_KM = 12
PORT_FIELDS = ("id", "zh", "en", "kind", "water", "tier", "wave", "style", "from", "zhPeriod")


def edge_distance(a, b):
    lon1, lat1 = map(radians, a)
    lon2, lat2 = map(radians, b)
    haversine = sin((lat2 - lat1) / 2)**2 + cos(lat1) * cos(lat2) * sin((lon2 - lon1) / 2)**2
    return 2 * EARTH_RADIUS_NM * asin(sqrt(min(haversine, 1)))


def center_of(x, y):
    return GRID["west"] + (x + 0.5) * GRID["step"], GRID["north"] - (y + 0.5) * GRID["step"]


def approach_cell(entry, mask, shore):
    height, width = mask.shape
    costs = {entry: 0.0}
    queue = [(0.0, entry)]
    while queue:
        distance, (x, y) = heappop(queue)
        if distance != costs[x, y]:
            continue
        if shore[y, x] * SHORE_SCALE_NM >= APPROACH_SHORE_NM:
            return x, y
        for dy in (-1, 0, 1):
            ny = y + dy
            if not 0 <= ny < height:
                continue
            for dx in (-1, 0, 1):
                nx = (x + dx) % width
                if (dx == dy == 0 or mask[ny, nx] != SEA
                        or (dx and dy and (mask[y, nx] != SEA or mask[ny, x] != SEA))):
                    continue
                step = edge_distance(center_of(x, y), center_of(nx, ny))
                candidate = distance + step
                if candidate < costs.get((nx, ny), float("inf")):
                    costs[nx, ny] = candidate
                    heappush(queue, (candidate, (nx, ny)))
    raise ValueError("No off-shore approach cell in the main ocean")


def river_bounds(reaches):
    return np.asarray([(min(p[0] for p in line.points), min(p[1] for p in line.points),
                        max(p[0] for p in line.points), max(p[1] for p in line.points)) for line in reaches])


def nearest_river(location, reaches, bounds, port, minimum_grade):
    lon, lat = location
    longitude_scale = cos(radians(lat))
    margin = MAX_RIVER_PORT_OFFSET_KM / 110
    lon_margin = margin / max(longitude_scale, 0.01)
    longitude = (bounds[:, 0] <= lon + lon_margin) & (bounds[:, 2] >= lon - lon_margin)
    longitude |= (bounds[:, 0] <= lon + 360 + lon_margin) & (bounds[:, 2] >= lon + 360 - lon_margin)
    longitude |= (bounds[:, 0] <= lon - 360 + lon_margin) & (bounds[:, 2] >= lon - 360 - lon_margin)
    latitude = (bounds[:, 1] <= lat + margin) & (bounds[:, 3] >= lat - margin)
    best = None
    distance = MAX_RIVER_PORT_OFFSET_KM
    for index in np.where(longitude & latitude)[0]:
        index = int(index)
        reach = reaches[index]
        if reach.grade < minimum_grade or (port and reach.estuary != port):
            continue
        for edge, ((x1, y1), (x2, y2)) in enumerate(zip(reach.points, reach.points[1:])):
            dx = ((x2 - x1 + 180) % 360 - 180) * longitude_scale
            dy = y2 - y1
            length = dx*dx + dy*dy
            along = (((lon - x1 + 180) % 360 - 180) * longitude_scale * dx + (lat - y1) * dy)
            fraction = max(0.0, min(1.0, along / length)) if length else 0.0
            near = ((x1 + dx / longitude_scale * fraction + 180) % 360 - 180, y1 + dy * fraction)
            offset = near_distance(near, location)
            if offset < distance:
                best = {"reach": index, "edge": edge, "fraction": round(fraction, 8)}
                distance = offset
    return best


def build_ports(assets, mask, shore, regions, directory, reaches):
    roster = read_json(ROOT / "docs/8-world/port-roster.json")
    records = read_json(HERE / "ports.json")
    sources = {record["id"]: record for record in records}
    if len(sources) != len(roster) or len(sources) != len(records):
        raise ValueError("Port source records and roster must match")
    sea_rows, sea_cols = np.where(mask == SEA)
    sea = cKDTree(unit_sphere(cell_centers(sea_rows, sea_cols)))
    bounds = river_bounds(reaches)
    path_overrides = {reach.estuary for reach in reaches if reach.estuary}
    ports = []
    for record in roster:
        reference = sources[record["id"]]
        location = geoname(reference["recordId"], reference["feature"][0])
        roster_offset = edge_distance(location, (record["lon"], record["lat"])) * 1.852
        if roster_offset > 10:
            print(f'{record["id"]}: GeoNames reference differs from roster by {roster_offset:.1f} km')
        _, nearest = sea.query(unit_sphere([location])[0])
        entry = int(sea_cols[nearest]), int(sea_rows[nearest])
        river = None
        if record["water"] != "sea":
            named_path = record["id"] if record["id"] in path_overrides else None
            required_grade = 2 if record["tier"] == "S" else 3
            river = nearest_river(location, reaches, bounds, named_path, required_grade)
            if river is None:
                river = nearest_river(location, reaches, bounds, named_path, 1)
        if river:
            row, column = divmod(reaches[river["reach"]].mouth, GRID["width"])
            entry = (column, row)
        approach = entry if record["water"] != "sea" else approach_cell(entry, mask, shore)
        result = {key: record[key] for key in PORT_FIELDS if key in record}
        result.update({
            "location": location,
            "source": {key: reference[key] for key in ("recordId", "url", "name", "feature")},
            "areaId": directory[regions[entry[1], entry[0]] - 1]["id"],
            "entry": entry,
            "approach": approach,
        })
        if river:
            result["riverEntry"] = river
        ports.append(result)
    assets.write("ports", json_bytes(ports), "json", [len(ports)])
