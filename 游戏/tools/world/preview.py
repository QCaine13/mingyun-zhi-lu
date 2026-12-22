"""Render review PNGs from the committed layers and a fine Natural Earth sample."""
import gzip
import hashlib
import json
from argparse import ArgumentParser
from functools import lru_cache
from math import hypot

import numpy as np
from PIL import Image, ImageDraw, ImageFont
from scipy.ndimage import binary_dilation, binary_erosion, label

from fetch import verify, sources
from topology import geometries, natural_land, raster
from world_data import ASSETS, CACHE, GRID, HERE, ROOT, json_bytes, read_json

OUTPUT = HERE / "preview-output"
DOCS = ROOT / "docs/8-world"
PAPER = "#f4eee0"
INK = "#192f3b"
MUTED = "#4d6267"
RULE = "#c9bdab"
LAND = ("#e5d9b5", "#daccaa", "#c7bc97", "#a9a17f", "#efebe2")
WATER = ("#8bcbd0", "#579aaf", "#3b7697", "#2d5979", "#254460")
LAKE = "#75b9c1"
SEA_REGIONS = {"atlantic": "#286678", "pacific": "#355784", "indian": "#356959",
               "arctic": "#5e7992", "southern": "#685d85"}
FULL = (-180, -90, 180, 90)
MONTHS = {0: "一月", 6: "七月"}


@lru_cache(maxsize=None)
def font(size):
    return ImageFont.truetype(str(CACHE / "noto-sans-sc.otf"), size)


def label_text(draw, xy, text, size, fill=INK, anchor=None, stroke=0, halo=PAPER):
    draw.text(xy, text, font=font(size), fill=fill, anchor=anchor, stroke_width=stroke, stroke_fill=halo)


def rgb(value):
    return tuple(bytes.fromhex(value.lstrip("#")))


def mix(a, b, amount):
    return tuple(round(x + (y - x) * amount) for x, y in zip(rgb(a), rgb(b)))


def read_layer(name, dtype=None):
    manifest = read_json(ASSETS / "manifest.json")
    layer = manifest["layers"][name]
    content = (ASSETS / layer["file"]).read_bytes()
    if layer["encoding"] != "json":
        content = gzip.decompress(content)
    if hashlib.sha256(content).hexdigest() != layer["sha256"]:
        raise ValueError(f"Review asset has incorrect hash: {name}")
    if dtype is None:
        return json.loads(content)
    return np.frombuffer(content, dtype=dtype).reshape(layer["dimensions"])


class Map:
    def __init__(self, rect, bounds):
        self.x, self.y, self.w, self.h = rect
        self.west, self.south, self.east, self.north = bounds

    def project(self, lon, lat):
        return (
            round(self.x + self.w * (lon - self.west) / (self.east - self.west)),
            round(self.y + self.h * (self.north - lat) / (self.north - self.south)),
        )

    def coordinates(self):
        lon = self.west + (np.arange(self.w) + 0.5) / self.w * (self.east - self.west)
        lat = self.north - (np.arange(self.h) + 0.5) / self.h * (self.north - self.south)
        return lon, lat

    def sample(self, field):
        height, width = field.shape[:2]
        lon, lat = self.coordinates()
        x = ((lon + 180) / 360 * width).astype(int) % width
        y = np.clip(((90 - lat) / 180 * height).astype(int), 0, height - 1)
        return field[np.ix_(y, x)]

    def draw(self, image, colors):
        image.paste(Image.fromarray(np.asarray(colors, dtype=np.uint8)), (self.x, self.y))
        ImageDraw.Draw(image).rectangle((self.x, self.y, self.x + self.w, self.y + self.h), outline=RULE, width=1)

    def grid(self, draw, step, color):
        start = np.ceil(self.west / step) * step
        for lon in np.arange(start, self.east, step):
            draw.line((*self.project(lon, self.north), *self.project(lon, self.south)), fill=color, width=1)
        start = np.ceil(self.south / step) * step
        for lat in np.arange(start, self.north, step):
            draw.line((*self.project(self.west, lat), *self.project(self.east, lat)), fill=color, width=1)


def sheet(title, detail, source, width=1540, height=858):
    image = Image.new("RGB", (width, height), PAPER)
    draw = ImageDraw.Draw(image)
    label_text(draw, (35, 21), title, 39)
    label_text(draw, (36, 76), detail, 20, MUTED)
    draw.line((35, height - 46, width - 35, height - 46), fill=RULE)
    label_text(draw, (35, height - 34), source, 15, MUTED)
    return image, draw


def legend(draw, x, y, items, step=143):
    for index, (text, color) in enumerate(items):
        left = x + index * step
        draw.rounded_rectangle((left, y + 4, left + 16, y + 20), radius=3, fill=color)
        label_text(draw, (left + 24, y - 2), text, 19, MUTED)


def base(mapper, mask, relief=None, pale=False):
    surface = mapper.sample(mask)
    if pale:
        table = np.array([rgb("#d6c9a9"), rgb("#d6e5e5"), rgb(LAKE)])
        return table[surface]
    if relief is None:
        table = np.array([rgb(LAND[0]), rgb(WATER[2]), rgb(LAKE)])
        return table[surface]
    code = mapper.sample(relief)
    land = np.array([rgb(color) for color in LAND])[code]
    sea = np.array([rgb(color) for color in WATER])[code]
    return np.where((surface == 1)[..., None], sea, np.where((surface == 2)[..., None], rgb(LAKE), land))


def relief_figure(mask, relief, waterways):
    image, draw = sheet("全球海陆与水深", "海深分为五级。陆地由平原过渡到极高山，河流用细蓝线标出。",
                        "Natural Earth 1:10m · NOAA NCEI ETOPO 2022 · 等距圆柱投影", height=968)
    mapper = Map((35, 130, 1470, 735), FULL)
    mapper.draw(image, base(mapper, mask, relief))
    scale = waterways["coordinateScale"]
    for river in waterways["rivers"]:
        for line in river["lines"]:
            points = [mapper.project(lon / scale, lat / scale) for lon, lat in line]
            for a, b in zip(points, points[1:]):
                if abs(a[0] - b[0]) < mapper.w // 2:
                    draw.line((a, b), fill="#658f92", width=1)
    legend(draw, 35, 883, list(zip(("浅滩", "陆架", "陆坡", "深水", "深海"), WATER)) + [("湖泊", LAKE)])
    return image


def names_figure(mask, values, names):
    image, draw = sheet("命名海域", "色相区分五个大洋。海、湾、海峡与河口沿用各自的源边界。",
                        "Natural Earth marine polygons · 简体名称与层级见 tools/world/areas.json", height=968)
    mapper = Map((35, 130, 1470, 735), FULL)
    ids = mapper.sample(values)
    palette = [rgb(LAND[0])]
    for index, area in enumerate(names):
        root = SEA_REGIONS[area["path"][0]]
        strength = 0 if area["kind"] == "ocean" else 0.13 + 0.035 * (index % 5)
        palette.append(mix(root, "#c3e8df", strength))
    colors = np.array(palette)[ids]
    colors[mapper.sample(mask) == 2] = rgb(LAKE)
    mapper.draw(image, colors)

    counts = np.bincount(ids.ravel(), minlength=len(names) + 1)
    occupied = []
    candidates = sorted((i for i in range(1, len(counts)) if counts[i] > 320), key=lambda i: (-counts[i], i))
    for i in candidates[:43]:
        area = names[i - 1]
        regions, n = label(ids == i)
        if not n:
            continue
        size = np.bincount(regions.ravel())
        size[0] = 0
        y, x = np.where(regions == size.argmax())
        if not len(x):
            continue
        weights = (x - x.mean())**2 + (y - y.mean())**2
        center = int(np.argmin(weights))
        text = area["zh"]
        font_size = 27 if area["kind"] == "ocean" else 17
        px, py = mapper.x + int(x[center]), mapper.y + int(y[center])
        left, top, right, bottom = draw.textbbox((px, py), text, font=font(font_size), anchor="mm", stroke_width=2)
        if left < mapper.x + 4 or right > mapper.x + mapper.w - 4:
            continue
        if any(left < r + 7 and right > l - 7 and top < b + 4 and bottom > t - 4 for l, t, r, b in occupied):
            continue
        label_text(draw, (px, py), text, font_size, "#fff5de", anchor="mm", stroke=2, halo="#223f52")
        occupied.append((left, top, right, bottom))
    legend(draw, 35, 883, [(names[i]["zh"], SEA_REGIONS[names[i]["id"]]) for i in range(5)], step=155)
    return image


def arrow(draw, xy, u, v, length, color, width):
    magnitude = hypot(u, v)
    if magnitude < 1e-8:
        return
    dx, dy = u / magnitude, -v / magnitude
    x, y = xy
    tip = x + dx * length / 2, y + dy * length / 2
    tail = x - dx * length / 2, y - dy * length / 2
    head = max(3.5, min(9, 0.33 * length))
    points = (tip, (tip[0] - head * dx + head * 0.53 * dy, tip[1] - head * dy - head * 0.53 * dx),
              (tip[0] - head * dx - head * 0.53 * dy, tip[1] - head * dy + head * 0.53 * dx))
    draw.line((tail, tip), fill=color, width=width)
    draw.polygon(points, fill=color)


def flow_map(image, mask, field, mapper, spacing, scale, multiplier, maximum, color, light=False):
    mapper.draw(image, base(mapper, mask, pale=light))
    draw = ImageDraw.Draw(image)
    height, width = field.shape[:2]
    mask_height, mask_width = mask.shape
    for lat in np.arange(mapper.south + spacing * 0.6, mapper.north - spacing * 0.35, spacing):
        for lon in np.arange(mapper.west + spacing * 0.6, mapper.east - spacing * 0.35, spacing):
            r = min(mask_height - 1, int((90 - lat) / 180 * mask_height))
            c = int((lon + 180) / 360 * mask_width) % mask_width
            if mask[r, c] != 1:
                continue
            u, v = field[int((90 - lat) / 180 * height), int((lon + 180) / 360 * width) % width]
            if min(u, v) == -128:
                continue
            u, v = u * scale, v * scale
            speed = hypot(u, v)
            if speed <= 0.03:
                continue
            length = min(maximum, 4 + multiplier * speed)
            arrow(draw, mapper.project(lon, lat), u, v, length, color(speed), 2)


def wind_figure(mask, wind, doldrums, month):
    image, draw = sheet(f"{MONTHS[month]}风场", "箭头指向风吹去的方向，较长的箭头表示较强的月均风。两个月使用同一图例。",
                        "NOAA PSL · NCEP/DOE Reanalysis II · 1991–2020 年 · 10 米风", height=730)
    full = Map((35, 186, 974, 433), (-180, -80, 180, 80))
    close = Map((1038, 174, 467, 445), (47, -3, 80, 29))
    color = lambda speed: "#f4df9c" if speed >= 8 else "#edf4e8"
    flow_map(image, mask, wind[month], full, 10, 0.125, 1.08, 23, color)
    flow_map(image, mask, wind[month], close, 2.3, 0.125, 3.1, 53, color)
    weak = doldrums[month]
    for index in range(0, len(weak) - 1):
        if weak[index] == -128 or weak[index + 1] == -128:
            continue
        if index % 2 == 0:
            a = full.project(-179 + index * 2, weak[index] * 0.25)
            b = full.project(-177 + index * 2, weak[index + 1] * 0.25)
            draw.line((a, b), fill="#f9a783", width=2)
    label_text(draw, (1038, 134), "阿拉伯海", 24)
    label_text(draw, (35, 635), "珊瑚色虚线 · 推导的赤道无风带核心", 17, MUTED)
    draw.rounded_rectangle((452, 637, 480, 656), radius=3, fill="#386a81")
    arrow(draw, (466, 646), 1, 0, 19, "#f4df9c", 2)
    label_text(draw, (487, 633), "金色箭头 · ≥ 8 米／秒", 17, MUTED)
    label_text(draw, (1038, 635), "冬季风吹向西南" if month == 0 else "夏季风吹向东北", 21, INK)
    return image


def currents_figure(mask, data):
    image, draw = sheet("全球表层洋流", "箭头指向水流去向。空白海面表示采样间距或缺测。近岸放大图显示主要边界流。",
                        "NOAA AOML / University of Miami · Global Drifter Program · CC BY 4.0 · 一月", height=1225)
    palette = lambda speed: "#19505e" if speed >= 0.22 else "#517d85"
    flow_map(image, mask, data[0], Map((35, 127, 1470, 670), (-180, -80, 180, 84)), 7, 0.02, 40, 24, palette, light=True)
    views = (
        ("湾流", (-82, 24, -57, 43)),
        ("黑潮", (125, 22, 151, 41)),
        ("本格拉寒流", (5, -37, 24, -14)),
        ("秘鲁寒流", (-87, -27, -66, -5)),
    )
    for index, (name, bounds) in enumerate(views):
        x = 35 + index * 372
        label_text(draw, (x, 811), name, 23)
        flow_map(image, mask, data[0], Map((x, 856, 354, 270), bounds), 2, 0.02, 68, 35, palette, light=True)
    return image


def ice_figure(mask, data):
    image, draw = sheet("按月海冰界线", "海面覆盖率达到 15% 即计入海冰。颜色区分三月、九月和两个时点均有海冰的范围。",
                        "NOAA PSL · NCEP/DOE Reanalysis II · 1991–2020 年海冰气候态", height=795)
    bands = (("北极 · 北纬 48° 至 90°", (-180, 48, 180, 90)), ("南极 · 南纬 48° 至 90°", (-180, -90, 180, -48)))
    for index, (name, bounds) in enumerate(bands):
        top = 142 + index * 283
        label_text(draw, (35, top - 28), name, 21)
        mapper = Map((35, top + 10, 1470, 217), bounds)
        colors = base(mapper, mask)
        water = mapper.sample(mask) == 1
        march = water & (mapper.sample(data[2]) >= 15)
        september = water & (mapper.sample(data[8]) >= 15)
        colors[march] = rgb("#d8867d")
        colors[september] = rgb("#72b4c7")
        colors[march & september] = rgb("#d4e3ef")
        colors[march & ~binary_erosion(march)] = rgb("#ad4e52")
        colors[september & ~binary_erosion(september)] = rgb("#52a8c6")
        mapper.draw(image, colors)
    legend(draw, 35, 704, [("三月", "#d8867d"), ("九月", "#72b4c7"), ("两月都有", "#d4e3ef")], step=170)
    return image


def grid_center(cell):
    x, y = cell
    return GRID["west"] + (x + 0.5) * GRID["step"], GRID["north"] - (y + 0.5) * GRID["step"]


def coordinate_text(location):
    lon, lat = location
    return f"{abs(lat):.3f}°{'N' if lat >= 0 else 'S'}  {abs(lon):.3f}°{'E' if lon >= 0 else 'W'}"


def marker(draw, mapper, location, color, kind):
    x, y = mapper.project(*location)
    if kind == "city":
        draw.ellipse((x - 8, y - 8, x + 8, y + 8), fill=color, outline="#192f3b", width=2)
    else:
        lon, lat = location
        half = GRID["step"] / 2
        box = (*mapper.project(lon - half, lat + half), *mapper.project(lon + half, lat - half))
        draw.rectangle(box, fill=color, outline="#14354a", width=2)


def ports_figure(mask, ports, names):
    image, draw = sheet("港口与出港接近格", "黄色是城市参考点，青色是最接近城市的外海入口格，珊瑚色是达到离岸门槛的格。",
                        "城市点 · GeoNames CC BY 4.0　　海岸 · Natural Earth　　等距圆柱投影", height=1125)
    name_by_id = {name["id"]: name["zh"] for name in names}
    colors = ("#f9d477", "#76e3db", "#f69b84")
    locator = Map((35, 124, 333, 271), (-14.8, 31.5, -0.8, 43))
    locator.draw(image, base(locator, mask))
    for port in ports:
        position = locator.project(*port["location"])
        marker(draw, locator, port["location"], colors[0], "city")
        label_text(draw, (position[0] + 12, position[1] - 14), port["zh"], 18, "#fff4da", stroke=2, halo="#254460")
    label_text(draw, (403, 142), "伊比利亚半岛与直布罗陀海峡", 26)
    label_text(draw, (403, 185), "里斯本位于葡萄牙西部。休达位于海峡南岸。", 20, MUTED)
    for index, port in enumerate(ports):
        left = 35 + index * 750
        city = port["location"]
        lon, lat = city
        mapper = Map((left, 477, 720, 441), (lon - 1.5, lat - 0.75, lon + 1.5, lat + 0.9))
        mapper.draw(image, base(mapper, mask))
        mapper.grid(draw, GRID["step"], "#7a9a9e")
        label_text(draw, (left, 411), f"{port['zh']}  ·  {name_by_id[port['areaId']]}", 29)
        label_text(draw, (left, 451), coordinate_text(city), 16, MUTED)
        marker(draw, mapper, grid_center(port["entry"]), colors[1], "entry")
        marker(draw, mapper, grid_center(port["approach"]), colors[2], "approach")
        marker(draw, mapper, city, colors[0], "city")
        for j, (text, coords) in enumerate((("城市", city), ("入口格", grid_center(port["entry"])), ("接近格", grid_center(port["approach"])))):
            y = 937 + j * 33
            draw.rounded_rectangle((left, y + 3, left + 17, y + 20), radius=3, fill=colors[j])
            label_text(draw, (left + 25, y), f"{text}    {coordinate_text(coords)}", 18, MUTED)
    return image


def override_figure(mask, record):
    x0, y0, x1, y1 = record["bounds"]
    west, north = grid_center((x0, y0))
    east, south = grid_center((x1, y1))
    padding = max(0.38, (east - west) * 0.08, (north - south) * 0.12)
    width = 742
    image, draw = sheet(record["label"], f"{'生效修正' if record['cells'] else '源数据已符合历史地理'}  ·  {len(record['cells'])} 格改变",
                        "高亮色标示该修正改变的格子", width=width, height=526)
    mapper = Map((35, 124, 672, 330), (west - padding, south - padding, east + padding, north + padding))
    mapper.draw(image, base(mapper, mask))
    if x1 - x0 < 18 and y1 - y0 < 18:
        mapper.grid(draw, GRID["step"], "#7297a0")
    marker_color = "#f2a180" if record["surface"] == "land" else "#8df3dc"
    for cell in record["cells"]:
        marker(draw, mapper, grid_center(cell), marker_color, "cell")
    if not record["cells"]:
        px, py = mapper.project((west + east) / 2, (south + north) / 2)
        draw.ellipse((px - 14, py - 14, px + 14, py + 14), outline="#f9c270", width=3)
    return image


def overrides_figure(items):
    image, draw = sheet("海峡、地峡与历史运河", "青色恢复天然水道，珊瑚色恢复陆颈，金色圆圈标出源数据已经封闭的运河。",
                        "每个局部大图可单独查看。坐标依据见 tools/world/overrides.json", height=1165)
    for index, item in enumerate(items):
        tile = item.resize((480, 330), Image.Resampling.LANCZOS)
        pos = 35 + index % 3 * 495, 121 + index // 3 * 329
        image.paste(tile, pos)
    return image


def save_thumbnail(image, filename):
    limit = 300_000
    width = min(1100, image.width)
    for _ in range(5):
        thumbnail = image.resize((width, round(image.height * width / image.width)), Image.Resampling.LANCZOS)
        thumbnail.quantize(colors=144, method=Image.Quantize.FASTOCTREE).save(filename, optimize=True)
        if filename.stat().st_size <= limit:
            return
        width = round(width * 0.82)
    raise ValueError(f"Preview thumbnail exceeds the limit: {filename}")


def fine_sample(mask, make_review_asset):
    grid = {"west": -12, "north": 44, "step": 1 / 120, "width": 1080, "height": 1200}
    land = natural_land(grid)
    lakes = raster(geometries("lakes.zip"), grid)
    fine = (land != 0) & (lakes == 0)
    image, draw = sheet("伊比利亚细海岸样例", "每格 30 角秒。海岸细节保留自 1:10m 陆地与岛屿矢量。",
                        "Natural Earth · 源海岸线细格采样", width=1092, height=860)
    mapper = Map((233, 124, 626, 665), (-12, 34, -3, 44))
    check = Image.fromarray(fine.astype(np.uint8)).resize((mapper.w, mapper.h), Image.Resampling.NEAREST)
    mapper.draw(image, np.array([rgb(WATER[2]), rgb(LAND[0])])[np.asarray(check)])
    mapper.grid(draw, 1, "#8e9a91")
    if not make_review_asset:
        image.save(OUTPUT / "fine-coast.png", optimize=True)
        return
    path = DOCS / "fine-coast"
    path.mkdir(parents=True, exist_ok=True)
    packed = np.packbits(fine, axis=None, bitorder="little").tobytes()
    compressed = gzip.compress(packed, compresslevel=9, mtime=0)
    (path / "land-mask.bin.gz").write_bytes(compressed)
    cells = round(1 / GRID["step"])
    coast_tiles = (mask == 1).reshape(180, cells, 360, cells)
    mixed = coast_tiles.any(axis=(1, 3)) & (~coast_tiles).any(axis=(1, 3))
    # One adjacent tile of margin accounts for details below navigation-grid resolution.
    near = binary_dilation(np.pad(mixed, ((0, 0), (1, 1)), mode="wrap"), structure=np.ones((3, 3)))[:, 1:-1]
    (path / "manifest.json").write_bytes(json_bytes({
        "version": 1, "grid": grid, "encoding": "gzip:bitpack-lsb-first", "one": "land", "zero": "water",
        "file": "land-mask.bin.gz", "sha256": hashlib.sha256(packed).hexdigest(),
        "bytes": len(packed), "storedBytes": len(compressed),
        "estimatedGlobalOneDegreeCoastTiles": int(mixed.sum()),
        "estimatedGlobalCoastAndNeighborTiles": int(near.sum()),
    }))
    save_thumbnail(image, path / "fine-coast.png")


def main():
    parser = ArgumentParser(description=__doc__)
    parser.add_argument("--thumbnails", action="store_true", help="Also update the phase two review thumbnails")
    args = parser.parse_args()
    font_source = next(row for row in sources() if row["file"] == "noto-sans-sc.otf")
    if not verify(CACHE / "noto-sans-sc.otf", font_source):
        raise ValueError("Run npm run world:fetch for the pinned preview font")
    OUTPUT.mkdir(parents=True, exist_ok=True)
    (OUTPUT / "overrides").mkdir(exist_ok=True)
    mask = read_layer("mask", "uint8")
    relief = read_layer("relief", "uint8")
    names = read_layer("area-names")
    wind = read_layer("wind", "int8")
    weak = read_layer("doldrums", "int8")
    zooms = []
    for record in read_layer("overrides"):
        image = override_figure(mask, record)
        image.save(OUTPUT / "overrides" / (record["id"] + ".png"), optimize=True)
        zooms.append(image)
    ports = read_layer("ports")
    figures = {
        "01-relief": relief_figure(mask, relief, read_layer("waterways")),
        "02-areas": names_figure(mask, read_layer("areas", "<u2"), names),
        "03-wind-jan": wind_figure(mask, wind, weak, 0),
        "04-wind-jul": wind_figure(mask, wind, weak, 6),
        "05-currents": currents_figure(mask, read_layer("currents", "int8")),
        "06-ice": ice_figure(mask, read_layer("ice", "uint8")),
        "07-ports": ports_figure(mask, [port for port in ports if port["id"] in ("lisbon", "ceuta")], names),
        "08-overrides": overrides_figure(zooms),
    }
    from phase_two_preview import phase_two_figures
    phase_two = phase_two_figures(mask, ports)
    figures.update(phase_two)
    thumbnails = DOCS / "preview"
    if args.thumbnails:
        thumbnails.mkdir(parents=True, exist_ok=True)
    for name, image in figures.items():
        image.save(OUTPUT / (name + ".png"), optimize=True)
        if args.thumbnails and name in phase_two:
            save_thumbnail(image, thumbnails / (name + ".png"))
    fine_sample(mask, False)
    if args.thumbnails and sum(file.stat().st_size for file in thumbnails.glob("*.png")) > 2_500_000:
        raise ValueError("Review thumbnails exceed their combined byte limit")
    print(f"World previews written to {OUTPUT} ({len(figures)} maps, {len(zooms)} override close-ups and a fine coast sample)")


if __name__ == "__main__":
    main()
