"""Render review maps from the committed coast and river asset encodings."""
import gzip
from struct import unpack_from

import numpy as np
from PIL import ImageDraw

from fine import unpack_tile
from topology import SEA
from world_data import ASSETS, GRID, read_json

RIVER_COLORS = {1: "#64a6ad", 2: "#188c98", 3: "#174b79"}
PORT_COLORS = {1: "#cb5b33", 2: "#225970", 3: "#8a6286"}


def read_river_graph(manifest):
    layer = manifest["layers"]["rivers"]
    content = gzip.decompress((ASSETS / layer["file"]).read_bytes())
    count, total = unpack_from("<II", content, 4)
    cursor = 12
    lines = []

    def read():
        nonlocal cursor
        value = 0
        shift = 0
        while True:
            byte = content[cursor]
            cursor += 1
            value |= (byte & 127) << shift
            if not byte & 128:
                return value
            shift += 7

    def signed():
        value = read()
        return (value >> 1) ^ -(value & 1)

    for index in range(count):
        spec = read()
        length, grade = spec >> 2, spec & 3
        parent = read()
        if parent:
            x, y = lines[index - parent][1][-1]
            points = [(x, y)]
        else:
            read()  # outlet cell
            x, y = 0, 0
            points = []
        for _ in range(len(points), length):
            x += signed()
            y += signed()
            points.append((x, y))
        lines.append((grade, points))
    if cursor != len(content) or sum(len(line) for _, line in lines) != total:
        raise ValueError("Invalid river graph length")
    scale = layer["scale"]
    return [(grade, [(lon / scale, lat / scale) for lon, lat in line]) for grade, line in lines]


def river_map(frame, bounds, lines, mask, ports, labels=()):
    from preview import Map, base, label_text
    width, height = frame.size
    mapper = Map((35, 124, width - 70, height - 237), bounds)
    mapper.draw(frame, base(mapper, mask, pale=True))
    draw = ImageDraw.Draw(frame)
    west, south, east, north = bounds
    overlay = frame.crop((mapper.x, mapper.y, mapper.x + mapper.w, mapper.y + mapper.h))
    strokes = ImageDraw.Draw(overlay)
    for grade, line in sorted(lines, key=lambda entry: entry[0]):
        if any(west <= x <= east and south <= y <= north for x, y in line):
            points = [(x - mapper.x, y - mapper.y) for x, y in (mapper.project(*p) for p in line)]
            for a, b in zip(points, points[1:]):
                if abs(a[0] - b[0]) < mapper.w * 0.6:
                    strokes.line((a, b), fill=RIVER_COLORS[grade], width=2 if grade == 3 else 1)
    frame.paste(overlay, (mapper.x, mapper.y))
    placed = []
    for port in ports:
        lon, lat = port["location"]
        if not (west <= lon <= east and south <= lat <= north):
            continue
        x, y = mapper.project(lon, lat)
        color = PORT_COLORS[port["wave"]]
        r = 4 if port["wave"] == 1 else 3
        draw.ellipse((x-r, y-r, x+r, y+r), fill=color, outline="#fff5e7")
        entry = port.get("riverEntry")
        if entry and labels:
            _, points = lines[entry["reach"]]
            a, b = points[entry["edge"]:entry["edge"] + 2]
            fraction = entry["fraction"]
            dock = tuple(u + (v - u) * fraction for u, v in zip(a, b))
            dx, dy = mapper.project(*dock)
            draw.ellipse((dx-3, dy-3, dx+3, dy+3), outline="#254552", width=1)
        if port["id"] in labels and all(abs(x-u) > 65 or abs(y-v) > 20 for u, v in placed):
            label_text(draw, (x + 7, y - 7), port["zh"], 18, "#13374c", stroke=2)
            placed.append((x, y))
    return draw


def diff_map(mask, index):
    from preview import Map, legend, sheet
    frame, draw = sheet("细海岸与导航格", "伊比利亚河口与近岸。赤色为细层陆地、导航为海，蓝色为细层水域、导航为非海。",
                        "细层 1/120° · 导航 1/8° · Natural Earth 海岸与湖泊", width=1260, height=900)
    tile_id = "17-5"
    desc = index["tiles"][tile_id]
    raw = gzip.decompress((ASSETS / "fine" / desc["file"]).read_bytes())
    land, _ = unpack_tile(raw)
    coarse = mask[400:480, 1360:1440] == SEA
    sea = np.repeat(np.repeat(coarse, 15, 0), 15, 1)
    raster = np.zeros(land.shape, dtype=np.uint8)
    raster[land] = 1
    raster[land & sea] = 2
    raster[~land & ~sea] = 3
    crop = raster[0:1200, :]
    mapper = Map((35, 124, 1190, 660), (-10, 30, 0, 40))
    from PIL import Image
    sampled = np.asarray(Image.fromarray(crop).resize((mapper.w, mapper.h), Image.Resampling.NEAREST))
    colors = np.array([[221, 233, 232], [214, 206, 182], [196, 73, 47], [54, 131, 198]], dtype=np.uint8)
    mapper.draw(frame, colors[sampled])
    mapper.grid(draw, 1, "#92a5a5")
    legend(draw, 35, 798, (("细陆 / 导航海", "#c4492f"), ("细水 / 导航非海", "#3683c6")), 240)
    return frame


def phase_two_figures(mask, ports):
    from preview import legend, sheet
    manifest = read_json(ASSETS / "manifest.json")
    index = read_json(ASSETS / manifest["fine"]["file"])
    lines = read_river_graph(manifest)
    result = {}
    geography = [
        ("09-river-network", "全球可导航河网", "从主海域可进入的河段，按最低链路上限着色。",
         (-180, -77, 180, 84), (), ()),
        ("10-europe-river-ports", "欧洲河港", "带圆圈的是河道入口，连接至所属河口的外海格。",
         (-11.8, 35.0, 15.0, 59.5), [p for p in ports if p["water"] != "sea"],
         ("lisbon", "porto", "seville", "bilbao", "bordeaux", "rouen", "london", "bristol", "antwerp", "amsterdam", "hamburg", "lubeck", "danzig")),
        ("11-east-asia-river-ports", "东亚河港与河道", "珠江、九龙江、甬江与长江河口的导航几何。",
         (106.0, 20.0, 128.0, 37.5), [p for p in ports if p["water"] != "sea"],
         ("canton", "yuegang", "ningbo")),
        ("12-world-ports", "131 港与锚地", "港口按可用批次着色。位置来自 GeoNames 的城市或锚地记录。",
         (-180, -65, 180, 79), ports, ()),
    ]
    for name, title, detail, bounds, visible, labels in geography:
        frame, _ = sheet(title, detail, "FAO AQUASTAT CC BY 4.0 · GeoNames CC BY · Natural Earth")
        draw = river_map(frame, bounds, () if name == "12-world-ports" else lines, mask, visible, labels)
        if name == "12-world-ports":
            legend(draw, 35, 752, [(f"第 {wave} 批", color) for wave, color in PORT_COLORS.items()])
        else:
            legend(draw, 35, 752, [(label, RIVER_COLORS[grade]) for grade, label in ((1, "小艇"), (2, "中型帆船"), (3, "大船"))])
        result[name] = frame
    result["13-coast-difference"] = diff_map(mask, index)
    return result
