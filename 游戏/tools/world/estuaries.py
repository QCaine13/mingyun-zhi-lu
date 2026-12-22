"""Trace missing estuary centerlines through public shoreline and lake geometry."""
from heapq import heappop, heappush

import numpy as np
from scipy.ndimage import distance_transform_edt

from topology import natural_land, geometries, raster

ESTUARY_STEP = 1 / 240
METERS_PER_DEGREE = 111_195


def estuary_path(record, outside, inside):
    west, south, east, north = record["bounds"]
    step = ESTUARY_STEP
    width = round((east - west) / step)
    height = round((north - south) / step)
    grid = {"west": west, "north": north, "step": step, "width": width, "height": height}
    water = natural_land(grid) == 0
    if record.get("includeLakes"):
        water |= raster(geometries("lakes.zip"), grid) != 0
    clearance = distance_transform_edt(water)
    gap = distance_transform_edt(~water)
    wet = np.argwhere(water)
    if not len(wet):
        raise ValueError("No fine estuary water")

    def locate(location):
        lon, lat = location
        x = (lon - west) / step - 0.5
        y = (north - lat) / step - 0.5
        offset = np.hypot(wet[:, 0] - y, (wet[:, 1] - x) * np.cos(np.deg2rad(lat)))
        near = int(offset.argmin())
        distance_m = offset[near] * step * METERS_PER_DEGREE
        if distance_m > record.get("endpointToleranceM", 4000):
            raise ValueError(f"Estuary point {location} is {distance_m:.0f} m from published water")
        return tuple(int(value) for value in wet[near])

    goals = [locate(point) for point in [outside, *record.get("via", []), inside]]
    nodes = []
    largest_gap = 0
    for start, end in zip(goals, goals[1:]):
        parent = {}
        distance = {start: 0.0}
        queue = [(0.0, 0.0, start)]
        while queue:
            _, cost, cell = heappop(queue)
            if cost != distance[cell]:
                continue
            if cell == end:
                path = [cell]
                while cell != start:
                    cell = parent[cell]
                    path.append(cell)
                nodes.extend(reversed(path[:-1]))
                break
            y, x = cell
            for dy, dx in ((0, 1), (0, -1), (1, 0), (-1, 0)):
                ny, nx = y + dy, x + dx
                if not (0 <= ny < height and 0 <= nx < width) or gap[ny, nx] > record.get("maxGapPixels", 0):
                    continue
                penalty = 20 * gap[ny, nx] if gap[ny, nx] else 0.4 / max(1, clearance[ny, nx])
                score = cost + 1 + penalty
                next_ = ny, nx
                if score < distance.get(next_, float("inf")):
                    distance[next_] = score
                    parent[next_] = cell
                    heappush(queue, (score + abs(ny - end[0]) + abs(nx - end[1]), score, next_))
        else:
            raise ValueError("No water path in the declared estuary")
    nodes.append(goals[-1])
    points = [(west + (x + 0.5) * step, north - (y + 0.5) * step) for y, x in nodes]
    for y, x in nodes:
        largest_gap = max(largest_gap, float(gap[y, x]))
    wet_clearance = [clearance[y, x] for y, x in nodes if water[y, x]]
    width_m = np.percentile(wet_clearance, 10) * step * METERS_PER_DEGREE * np.cos(np.deg2rad(inside[1]))
    return points, round(largest_gap * step * METERS_PER_DEGREE), round(width_m)
