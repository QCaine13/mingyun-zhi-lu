#!/usr/bin/env python3
"""Convert a hand-off character sheet (flat background, rows x cols walk frames, no alpha,
"AI pixel art" on a soft pseudo-pixel grid) into engine sprite sheets.

Pipeline (see tools/sprites/README.md):
  1. key the background to hard alpha (flood fill from the border + enclosed near-exact pockets)
  2. find the figures by content (row bands, then column runs inside each band)
  3. measure each figure (bbox, sole, head-band anchor, pseudo-pixel pitch/phase)
  4. optional: snap to the recovered pseudo-pixel grid (cell-centre sampling)
  5. palette-quantise the source, then per output texel take the dominant palette entry
     (area-weighted, interior pixels preferred so anti-aliased fringe never sets a colour)
  6. normalise: one scale per row (same median figure height in every facing), one baseline
     per row (or per frame), horizontal anchor = head-band centroid (not the bbox / cape)
  7. write <out>/<name>.png + .json per variant, plus a contact sheet, per-facing GIFs and a
     measurement report into --report-dir

Only Pillow + numpy. Re-runnable; every number is a parameter.
"""
from __future__ import annotations

import argparse
import json
import math
import os
import tempfile
from collections import deque

import numpy as np
from PIL import Image

# ----------------------------------------------------------------------------- helpers


def parse_hex(s: str) -> np.ndarray:
    s = s.lstrip('#')
    return np.array([int(s[i:i + 2], 16) for i in (0, 2, 4)], dtype=np.int32)


def runs(profile: np.ndarray, gap: int = 0, min_len: int = 1) -> list[tuple[int, int]]:
    """[start, end) runs where profile > 0, merging runs separated by <= gap empty entries."""
    out: list[list[int]] = []
    on = False
    for i, v in enumerate(profile):
        if v > 0 and not on:
            if out and i - out[-1][1] <= gap:
                out[-1][1] = i + 1
            else:
                out.append([i, i + 1])
            on = True
        elif v > 0:
            out[-1][1] = i + 1
        elif on:
            on = False
    return [(a, b) for a, b in out if b - a >= min_len]


def label(mask: np.ndarray) -> tuple[np.ndarray, int]:
    """4-connected component labelling (BFS; masks here are small enough)."""
    lab = np.zeros(mask.shape, dtype=np.int32)
    n = 0
    H, W = mask.shape
    for y0, x0 in zip(*np.nonzero(mask)):
        if lab[y0, x0]:
            continue
        n += 1
        lab[y0, x0] = n
        q = deque([(y0, x0)])
        while q:
            y, x = q.popleft()
            for yy, xx in ((y - 1, x), (y + 1, x), (y, x - 1), (y, x + 1)):
                if 0 <= yy < H and 0 <= xx < W and mask[yy, xx] and not lab[yy, xx]:
                    lab[yy, xx] = n
                    q.append((yy, xx))
    return lab, n


def flood_from_border(passable: np.ndarray) -> np.ndarray:
    H, W = passable.shape
    seen = np.zeros_like(passable)
    q = deque()
    for x in range(W):
        for y in (0, H - 1):
            if passable[y, x] and not seen[y, x]:
                seen[y, x] = True
                q.append((y, x))
    for y in range(H):
        for x in (0, W - 1):
            if passable[y, x] and not seen[y, x]:
                seen[y, x] = True
                q.append((y, x))
    while q:
        y, x = q.popleft()
        for yy, xx in ((y - 1, x), (y + 1, x), (y, x - 1), (y, x + 1)):
            if 0 <= yy < H and 0 <= xx < W and passable[yy, xx] and not seen[yy, xx]:
                seen[yy, xx] = True
                q.append((yy, xx))
    return seen


def erode(mask: np.ndarray, r: int) -> np.ndarray:
    m = mask.copy()
    for _ in range(r):
        p = np.pad(m, 1, constant_values=False)
        m = m & p[:-2, 1:-1] & p[2:, 1:-1] & p[1:-1, :-2] & p[1:-1, 2:]
    return m


def pitch_phase(profile: np.ndarray, lo: float, hi: float, step: float = 0.005) -> tuple[float, float, float]:
    """Dominant period in [lo, hi] of an edge-energy profile; returns (period, boundary phase, strength).
    profile[k] is the edge between pixel k and k+1, i.e. at coordinate k+1."""
    p = profile - profile.mean()
    k = np.arange(len(p))
    best = (0.0, lo, 0.0)
    for P in np.arange(lo, hi, step):
        z = (p * np.exp(-2j * np.pi * k / P)).sum()
        s = abs(z) / max(1, len(p))
        if s > best[0]:
            best = (s, P, np.angle(z))
    s, P, th = best
    phase = ((th % (2 * np.pi)) / (2 * np.pi) * P + 1.0) % P
    # strength relative to the profile's mean energy (unitless; >~0.15 is a clear grid)
    return float(P), float(phase), float(s / (np.abs(p).mean() + 1e-9))


# ----------------------------------------------------------------------------- analysis


def key_background(rgb: np.ndarray, bg: np.ndarray, tol: int, pocket_tol: int, pocket_min: int):
    d = np.abs(rgb.astype(np.int32) - bg).max(2)
    outside = flood_from_border(d <= tol)
    # enclosed pockets of (near-)exact background: holes between legs / arm and body
    cand = (d <= pocket_tol) & ~outside
    lab, n = label(cand)
    pockets = np.zeros_like(cand)
    pocket_sizes = []
    if n:
        sizes = np.bincount(lab.ravel())
        for i in range(1, n + 1):
            if sizes[i] >= pocket_min:
                pockets |= lab == i
                pocket_sizes.append(int(sizes[i]))
    fg = ~(outside | pockets)
    return fg, d, pocket_sizes


def find_figures(fg: np.ndarray, rows: int, cols: int, gap: int, min_size: int):
    bands = runs(fg.sum(1), gap=gap, min_len=min_size)
    if len(bands) != rows:
        raise SystemExit(f'expected {rows} figure rows, found {len(bands)} bands: {bands}')
    figs = []
    for r, (y0, y1) in enumerate(bands):
        cr = runs(fg[y0:y1].sum(0), gap=gap, min_len=min_size // 4)
        if len(cr) != cols:
            raise SystemExit(f'row {r}: expected {cols} figures, found {len(cr)}: {cr}')
        row = []
        for (x0, x1) in cr:
            m = fg[y0:y1, x0:x1]
            ys = np.nonzero(m.any(1))[0]
            row.append((x0, y0 + ys[0], x1, y0 + ys[-1] + 1))
        figs.append(row)
    return figs


def measure(fg: np.ndarray, box, head_frac: float, foot_frac: float):
    x0, y0, x1, y1 = box
    m = fg[y0:y1, x0:x1]
    h = y1 - y0
    hb = m[: max(1, int(round(head_frac * h)))]
    hx = np.nonzero(hb)[1]
    fb = m[h - max(1, int(round(foot_frac * h))):]
    fx = np.nonzero(fb.any(0))[0]
    return {
        'box': [int(x0), int(y0), int(x1), int(y1)],
        'height': int(h),
        'width': int(x1 - x0),
        'sole': int(y1),
        'headCx': float(x0 + hx.mean() + 0.5),
        'headW': int(hx.max() - hx.min() + 1),
        'footSpan': int(fx.max() - fx.min() + 1) if len(fx) else 0,
        'bboxCx': (x0 + x1) / 2,
        # front/back views: how far apart the two soles are vertically (split at the head anchor)
        'soleLevelDiff': sole_level_diff(m, x0 + hx.mean() + 0.5 - x0, h, foot_frac * 3),
    }


def sole_level_diff(m: np.ndarray, split: float, h: int, frac: float) -> int:
    band = m[h - max(1, int(round(frac * h))):]
    s = int(round(split))
    lows = []
    for part in (band[:, :s], band[:, s:]):
        ys = np.nonzero(part.any(1))[0]
        lows.append(ys[-1] if len(ys) else 0)
    return int(abs(lows[0] - lows[1]))


def snap_grid(rgb: np.ndarray, fg: np.ndarray, box, px, py):
    """Cell-centre resample of the box region onto the recovered pseudo-pixel grid (same size)."""
    x0, y0, x1, y1 = box
    (Px, bx), (Py, by) = px, py
    xs = np.arange(x0, x1) + 0.5
    ys = np.arange(y0, y1) + 0.5
    cx = np.floor(bx + (np.floor((xs - bx) / Px) + 0.5) * Px).astype(int).clip(0, rgb.shape[1] - 1)
    cy = np.floor(by + (np.floor((ys - by) / Py) + 0.5) * Py).astype(int).clip(0, rgb.shape[0] - 1)
    return rgb[np.ix_(cy, cx)], fg[np.ix_(cy, cx)]


# ----------------------------------------------------------------------------- resampling


def build_palette(pixels: np.ndarray, colors: int, weight: str = 'sqrt') -> np.ndarray:
    """Median-cut palette. weight='count' lets the large flat areas (coat, cape) eat the palette;
    'sqrt'/'unique' re-weight the 5-bit colour bins so rare accents (blade, lace, eyes) keep entries."""
    if weight != 'count':
        q5 = (pixels >> 3).astype(np.int32)
        key = (q5[:, 0] << 10) | (q5[:, 1] << 5) | q5[:, 2]
        uniq, inv, cnt = np.unique(key, return_inverse=True, return_counts=True)
        sums = np.zeros((len(uniq), 3))
        np.add.at(sums, inv, pixels.astype(np.float64))
        means = (sums / cnt[:, None]).round().astype(np.uint8)
        reps = np.ceil(np.sqrt(cnt)).astype(int) if weight == 'sqrt' else np.ones(len(uniq), int)
        pixels = np.repeat(means, reps, axis=0)
    n = len(pixels)
    side = int(math.ceil(math.sqrt(n)))
    buf = np.zeros((side * side, 3), np.uint8)
    buf[:n] = pixels
    buf[n:] = pixels[: side * side - n] if n else 0
    img = Image.fromarray(buf.reshape(side, side, 3), 'RGB')
    q = img.quantize(colors=colors, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE)
    pal = np.array(q.getpalette()[: colors * 3], dtype=np.int32).reshape(-1, 3)
    return pal


def to_index(rgb: np.ndarray, pal: np.ndarray) -> np.ndarray:
    flat = rgb.reshape(-1, 3).astype(np.int32)
    out = np.empty(len(flat), np.int32)
    for i in range(0, len(flat), 65536):
        c = flat[i:i + 65536]
        out[i:i + 65536] = ((c[:, None, :] - pal[None, :, :]) ** 2).sum(2).argmin(1)
    return out.reshape(rgb.shape[:2])


def resample_frame(idx: np.ndarray, fg: np.ndarray, interior: np.ndarray, src_box, size, ncol: int, cover: float, mode: str, pal: np.ndarray, rgb: np.ndarray, detail: float = 0.0):
    """src_box: float (x0,y0,x1,y1) in the local arrays' coordinates; size: (w,h).
    detail > 0: contrast-weighted vote, a colour far in luminance from the texel's mean counts
    (1 + detail * |dL|) times its area, so 1-2 px eyes, lash lines and outlines survive the reduction."""
    def rs(a: np.ndarray) -> np.ndarray:
        im = Image.fromarray(a.astype(np.float32), 'F')
        return np.asarray(im.resize(size, Image.Resampling.BOX, box=src_box))

    cov = rs(fg.astype(np.float32))
    alpha = cov >= cover
    W, H = size
    if mode == 'dominant':
        votes_i = np.zeros((ncol, H, W), np.float32)
        votes_m = np.zeros((ncol, H, W), np.float32)
        present = np.unique(idx[fg])
        for k in present:
            votes_i[k] = rs(((idx == k) & interior).astype(np.float32))
            votes_m[k] = rs(((idx == k) & fg).astype(np.float32))
        if detail > 0:
            lum = (pal @ np.array([0.2126, 0.7152, 0.0722])) / 255.0
            for votes in (votes_i, votes_m):
                tot = votes.sum(0)
                lmean = np.tensordot(lum, votes, axes=(0, 0)) / np.maximum(tot, 1e-6)
                votes *= 1.0 + detail * np.abs(lum[:, None, None] - lmean[None])
        use_i = votes_i.sum(0) > 1e-6
        best = np.where(use_i, votes_i.argmax(0), votes_m.argmax(0))
        out = pal[best]
    else:  # 'mean': interior-weighted mean colour, then nearest palette entry
        wi = rs(interior.astype(np.float32))
        wm = rs(fg.astype(np.float32))
        ch = []
        for c in range(3):
            si = rs(rgb[..., c].astype(np.float32) * interior)
            sm = rs(rgb[..., c].astype(np.float32) * fg)
            ch.append(np.where(wi > 1e-6, si / np.maximum(wi, 1e-6), sm / np.maximum(wm, 1e-6)))
        mean = np.stack(ch, -1)
        out = pal[to_index(mean, pal)]
    rgba = np.zeros((H, W, 4), np.uint8)
    rgba[..., :3] = out.clip(0, 255)
    rgba[..., 3] = np.where(alpha, 255, 0)
    rgba[~alpha, :3] = 0
    return rgba


def recolor_sheet(sheet: np.ndarray, pal: np.ndarray, spec: str) -> list[list[str]]:
    """In-place: remap the palette entries selected by an HSV box onto a target ramp (see --recolor)."""
    import colorsys
    sel, _, ramp = spec.partition(':')
    box = {}
    for part in sel.split(','):
        k, _, rng = part.partition('=')
        lo, _, hi = rng.partition('-')
        box[k.strip()] = (float(lo), float(hi))
    stops = np.array([parse_hex(h) for h in ramp.split(',')], np.float64)
    lum = lambda c: float(np.dot(c, [0.2126, 0.7152, 0.0722]))
    hits = []
    for c in pal:
        h, s, v = colorsys.rgb_to_hsv(*(c / 255.0))
        ok = all(box[k][0] <= x <= box[k][1] for k, x in (('hue', h * 360), ('sat', s), ('val', v)) if k in box)
        if ok:
            hits.append(c)
    if not hits:
        return []
    ls = [lum(c) for c in hits]
    l0, l1 = min(ls), max(ls)
    changes = []
    flat = sheet.reshape(-1, 4)
    for c, l in zip(hits, ls):
        t = 1.0 if l1 == l0 else (l - l0) / (l1 - l0)  # a lone entry maps to the ramp's light end
        x = t * (len(stops) - 1)
        i = min(int(x), len(stops) - 2)
        new = np.round(stops[i] + (stops[i + 1] - stops[i]) * (x - i)).astype(np.uint8)
        m = (flat[:, 3] > 0) & np.all(flat[:, :3] == c.astype(np.uint8), axis=1)
        flat[m, :3] = new
        changes.append(['#%02x%02x%02x' % tuple(int(v) for v in c), '#%02x%02x%02x' % tuple(int(v) for v in new)])
    return changes


def drop_specks(rgba: np.ndarray, min_size: int) -> np.ndarray:
    if min_size <= 1:
        return rgba
    lab, n = label(rgba[..., 3] > 0)
    if n <= 1:
        return rgba
    sizes = np.bincount(lab.ravel())
    keep = np.zeros(n + 1, bool)
    keep[1:] = sizes[1:] >= min_size
    keep[sizes[1:].argmax() + 1] = True
    m = keep[lab]
    out = rgba.copy()
    out[~m] = 0
    return out


# ----------------------------------------------------------------------------- previews


def _split_walk(spec: str) -> list[str]:
    """'down=0-3:2,left=0,1,2,3:2' -> ['down=0-3:2', 'left=0,1,2,3:2'] (a new item starts at 'name=')."""
    items: list[str] = []
    for tok in spec.split(','):
        if '=' in tok or not items:
            items.append(tok)
        else:
            items[-1] += ',' + tok
    return items


def checker(w: int, h: int, cell: int, a=(118, 118, 118), b=(138, 138, 138)) -> Image.Image:
    yy, xx = np.mgrid[0:h, 0:w]
    m = ((yy // cell + xx // cell) % 2).astype(bool)
    arr = np.where(m[..., None], np.array(b, np.uint8), np.array(a, np.uint8))
    return Image.fromarray(arr.astype(np.uint8))


def on_checker(img: Image.Image, scale: int, cell: int = 8) -> Image.Image:
    big = img.resize((img.width * scale, img.height * scale), Image.Resampling.NEAREST)
    bg = checker(big.width, big.height, cell * scale // 2 if scale > 1 else cell).convert('RGBA')
    bg.alpha_composite(big)
    return bg.convert('RGB')


# ----------------------------------------------------------------------------- main


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('input')
    ap.add_argument('--name', required=True, help='sprite id; outputs <out-dir>/<name>[-<variant>].png/.json')
    ap.add_argument('--out-dir', default='public/sprites')
    ap.add_argument('--report-dir', default=None, help='contact sheet, GIFs, report.json (default: <system temp>/sprite-reports/<name>; never inside public/)')
    ap.add_argument('--rows', type=int, default=4)
    ap.add_argument('--cols', type=int, default=8)
    ap.add_argument('--row-names', default='down,left,right,up', help='facing of each source row, top to bottom')
    ap.add_argument('--bg', default='auto', help="background colour '#rrggbb' or 'auto' (median of the border)")
    ap.add_argument('--bg-tol', type=int, default=12, help='max channel distance flood-filled as background from the border')
    ap.add_argument('--pocket-tol', type=int, default=3, help='max channel distance for enclosed background pockets')
    ap.add_argument('--pocket-min', type=int, default=40, help='min pixel count of an enclosed pocket to make it transparent')
    ap.add_argument('--gap', type=int, default=6, help='empty px tolerated inside one figure when segmenting')
    ap.add_argument('--min-figure', type=int, default=60, help='min figure extent in px')
    ap.add_argument('--head-frac', type=float, default=0.16, help='top fraction of the figure used as the horizontal anchor')
    ap.add_argument('--foot-frac', type=float, default=0.06, help='bottom fraction used to measure the stance')
    ap.add_argument('--anchor', choices=['head', 'bbox'], default='head')
    ap.add_argument('--baseline', choices=['row', 'frame'], default='row', help='feet baseline: one per row (median sole) or per frame (lowest pixel)')
    ap.add_argument('--height-policy', choices=['row-median', 'global-median', 'none'], default='row-median',
                    help='row-median: one scale per row so every facing has the same median figure height')
    ap.add_argument('--snap', choices=['auto', 'on', 'off'], default='auto', help='resample on the recovered pseudo-pixel grid first')
    ap.add_argument('--pitch-range', default='2.5,8', help='search range for the pseudo-pixel pitch (source px)')
    ap.add_argument('--fringe', type=int, default=1, help='px of the silhouette rim never used to pick a colour (anti-aliased fringe)')
    ap.add_argument('--variant', action='append', default=None,
                    help='name:figureTexels:colors[:cover[:mode[:detail]]] e.g. hi:64:48:0.5:dominant:3 (repeatable). mode = dominant|mean')
    ap.add_argument('--default-variant', default=None, help='variant also written as <name>.png/.json')
    ap.add_argument('--figure-world-height', type=float, default=2.0, help='world units from sole to top of head')
    ap.add_argument('--gutter', type=int, default=1, help='transparent texels around every frame inside its cell')
    ap.add_argument('--walk', default='auto',
                    help="walk columns per facing. 'auto': all columns, or the first half when the row repeats its cycle; "
                         "'all'; or 'down=0-3:2,left=0-7:2,right=0,1,2,3:1,up=0-3' where ':N' = steps drawn in that list")
    ap.add_argument('--idle', default='auto', help="idle column: 'auto' (side: narrowest stance; front/back: soles level), an index, 'down=1,left=5,...', or 'none'")
    ap.add_argument('--steps-per-second', type=float, default=2.0, help='walk cadence; per-facing fps = cadence x frames per step')
    ap.add_argument('--stride', default='none', help="world units of ground covered per full walk cycle (one stride = two steps) ('auto' = measured from the side rows, 'none')")
    ap.add_argument('--palette-weight', choices=['count', 'sqrt', 'unique'], default='sqrt')
    ap.add_argument('--cycles', default='auto', help="walk cycles drawn per row, e.g. '2,1,1,2', or 'auto' (detect repeated halves)")
    ap.add_argument('--repeat-iou', type=float, default=0.94, help='silhouette IoU of frame k vs k+half above which a row counts as a repeated cycle')
    ap.add_argument('--detail', type=float, default=3.0, help='contrast weight of the dominant-colour vote (0 = plain majority)')
    ap.add_argument('--recolor', action='append', default=None,
                    help="remap a palette ramp by luminance: 'hue=10-35,sat=0.15-0.5,val=0.6-1:#9a5e48,#c88a68,#e2b08e' (repeatable). "
                         "Entries inside the HSV box are sorted by luminance and spread over the target ramp. Prefix 'variant@' to limit it to one variant.")
    ap.add_argument('--speck', type=int, default=3, help='drop detached opaque islands smaller than this (texels)')
    ap.add_argument('--preview-scale', type=int, default=6)
    ap.add_argument('--walk-speed', type=float, default=3.4, help='game walk speed, only for the report')
    ap.add_argument('--cell', default=None,
                    help="1:1 hand-off: 'WxH' cell grid with real alpha (e.g. 64x76). Frames are taken as drawn: "
                         "no keying, no resampling, no palette reduction (see convert_grid)")
    ap.add_argument('--defringe', choices=['on', 'off'], default='off',
                    help="--cell mode: remove light matte remnants (always measured and reported; see find_light_fringe)")
    ap.add_argument('--fringe-light', type=float, default=0.6, help='min luminance (0..1) of a matte-family pixel')
    ap.add_argument('--fringe-sat', type=float, default=0.25, help='max saturation of a matte-family pixel')
    ap.add_argument('--fringe-max-component', type=int, default=4, help='largest light speck on the rim treated as a remnant')
    ap.add_argument('--fringe-lower-zone', type=float, default=0.62, help='fraction of figure height below which light pixels (not touching skin) are remnants')
    ap.add_argument('--fringe-recurring', type=float, default=0.5, help='a light texel present in at least this share of a row\'s frames is art')
    ap.add_argument('--idle-col', type=int, default=0, help='--cell mode: the dedicated standing column (-1 = none)')
    ap.add_argument('--fix-baseline', choices=['off', 'row'], default='row',
                    help="--cell mode: 'row' moves a frame down/up by whole texels so its lowest pixel sits on the row's baseline")
    args = ap.parse_args()

    names = args.row_names.split(',')
    if args.cell:
        convert_grid(args, names)
        return
    if len(names) != args.rows:
        raise SystemExit('--row-names must list one facing per row')
    variants = []
    for v in args.variant or ['hi:64:32:0.5:dominant', 'native:32:24:0.45:dominant']:
        p = v.split(':')
        variants.append({'name': p[0], 'fig': int(p[1]), 'colors': int(p[2]), 'cover': float(p[3]) if len(p) > 3 else 0.5, 'mode': p[4] if len(p) > 4 else 'dominant',
                         'detail': float(p[5]) if len(p) > 5 else args.detail})
    report_dir = args.report_dir or os.path.join(tempfile.gettempdir(), 'sprite-reports', args.name)
    os.makedirs(args.out_dir, exist_ok=True)
    os.makedirs(report_dir, exist_ok=True)

    src = Image.open(args.input)
    has_alpha = src.mode in ('RGBA', 'LA') or 'transparency' in src.info
    rgb = np.asarray(src.convert('RGB'))
    H, W, _ = rgb.shape
    if args.bg == 'auto':
        border = np.concatenate([rgb[:4].reshape(-1, 3), rgb[-4:].reshape(-1, 3), rgb[:, :4].reshape(-1, 3), rgb[:, -4:].reshape(-1, 3)])
        bg = np.median(border, 0).astype(np.int32)
        bg_std = border.std(0).round(2).tolist()
    else:
        bg = parse_hex(args.bg)
        bg_std = None

    # 1. key
    if has_alpha:
        fg = np.asarray(src.convert('RGBA'))[..., 3] >= 128
        pockets = []
        d = np.abs(rgb.astype(np.int32) - bg).max(2)
    else:
        fg, d, pockets = key_background(rgb, bg, args.bg_tol, args.pocket_tol, args.pocket_min)
    interior = erode(fg, args.fringe)
    rim = fg & ~interior
    # fringe: rim pixels whose colour is a blend toward the background (lighter than their inner neighbour)
    rim_d = d[rim]
    fringe_stats = {
        'rimPixels': int(rim.sum()),
        'rimWithin40OfBg': int((rim_d <= 40).sum()),
        'rimWithin80OfBg': int((rim_d <= 80).sum()),
        'nonBgPixelsFloodedAsBg': int(((d > 0) & ~fg).sum()),
        'enclosedPockets': pockets,
    }

    # 2. figures
    figs = find_figures(fg, args.rows, args.cols, args.gap, args.min_figure)
    nominal = (W / args.cols, H / args.rows)

    # 3. measurements + pitch
    lo, hi_p = (float(x) for x in args.pitch_range.split(','))
    gray = rgb.astype(np.float32).mean(2)
    meas = []
    for r, row in enumerate(figs):
        mr = []
        for c, box in enumerate(row):
            m = measure(fg, box, args.head_frac, args.foot_frac)
            x0, y0, x1, y1 = box
            g = gray[y0:y1, x0:x1]
            gx = np.abs(np.diff(g, axis=1)).sum(0)
            gy = np.abs(np.diff(g, axis=0)).sum(1)
            Px, bx, sx = pitch_phase(gx, lo, hi_p)
            Py, by, sy = pitch_phase(gy, lo, hi_p)
            m['pitch'] = {'x': round(Px, 3), 'y': round(Py, 3), 'xStrength': round(sx, 3), 'yStrength': round(sy, 3), 'phaseX': bx + x0, 'phaseY': by + y0}
            m['nominalOffset'] = [round(m['bboxCx'] - nominal[0] * (c + 0.5), 1), round((y0 + y1) / 2 - nominal[1] * (r + 0.5), 1)]
            mr.append(m)
        meas.append(mr)

    # row pitch: median of the stronger axis estimates (y is the stable one in practice)
    row_pitch = []
    for r in range(args.rows):
        ys = [m['pitch']['y'] for m in meas[r]]
        xs = [m['pitch']['x'] for m in meas[r]]
        row_pitch.append({'y': float(np.median(ys)), 'x': float(np.median(xs)), 'xSpread': round(max(xs) - min(xs), 3), 'ySpread': round(max(ys) - min(ys), 3)})

    # 4. snapping (per frame: row pitch, per-frame phase), validated by the cell residual
    snapped_rgb = rgb.copy()
    snapped_fg = fg.copy()
    snap_eval = []
    for r in range(args.rows):
        P = row_pitch[r]['y']
        for c in range(args.cols):
            m = meas[r][c]
            box = m['box']
            x0, y0, x1, y1 = box
            g = gray[y0:y1, x0:x1]
            # re-estimate the phase at the fixed row pitch
            def phase_at(profile: np.ndarray, P: float) -> float:
                p = profile - profile.mean()
                k = np.arange(len(p))
                th = np.angle((p * np.exp(-2j * np.pi * k / P)).sum())
                return ((th % (2 * np.pi)) / (2 * np.pi) * P + 1.0) % P
            bx = phase_at(np.abs(np.diff(g, axis=1)).sum(0), P) + x0
            by = phase_at(np.abs(np.diff(g, axis=0)).sum(1), P) + y0
            s_rgb, s_fg = snap_grid(rgb, fg, box, (P, bx), (P, by))
            off_rgb, _ = snap_grid(rgb, fg, box, (P, bx + P / 2), (P, by + P / 2))
            inner = interior[y0:y1, x0:x1]
            orig = rgb[y0:y1, x0:x1].astype(np.float32)
            res = float(np.abs(orig - s_rgb).mean(2)[inner].mean())
            res_off = float(np.abs(orig - off_rgb).mean(2)[inner].mean())
            snap_eval.append(res_off / max(res, 1e-6))
            snapped_rgb[y0:y1, x0:x1] = s_rgb
            snapped_fg[y0:y1, x0:x1] = s_fg
    snap_gain = float(np.median(snap_eval))
    use_snap = args.snap == 'on' or (args.snap == 'auto' and snap_gain > 1.15)
    if use_snap:
        work_rgb, work_fg = snapped_rgb, snapped_fg
    else:
        work_rgb, work_fg = rgb, fg
    work_interior = erode(work_fg, args.fringe)

    # 5./6. normalisation
    heights = np.array([[m['height'] for m in row] for row in meas], dtype=np.float64)
    if args.height_policy == 'row-median':
        ref = float(np.median(np.median(heights, 1)))
        row_h = np.median(heights, 1)
    elif args.height_policy == 'global-median':
        ref = float(np.median(heights))
        row_h = np.full(args.rows, ref)
    else:
        ref = float(np.median(heights))
        row_h = np.full(args.rows, ref)
    soles = np.array([[m['sole'] for m in row] for row in meas], dtype=np.float64)
    anchors = np.array([[m['headCx'] if args.anchor == 'head' else m['bboxCx'] for m in row] for row in meas])

    spans = np.array([[m['footSpan'] for m in row] for row in meas], dtype=np.float64)
    if args.idle == 'auto':  # per facing: the narrowest stance (feet together)
        idle = {}
        for r in range(args.rows):
            if names[r] in ('left', 'right'):  # side view: narrowest stance
                idle[names[r]] = int(spans[r].argmin())
            else:  # front/back view: both soles level
                lev = np.array([meas[r][c]['soleLevelDiff'] for c in range(args.cols)], float)
                idle[names[r]] = int(lev.argmin())
    elif args.idle == 'none':
        idle = None
    elif '=' in args.idle:
        idle = {k: int(v) for k, v in (kv.split('=') for kv in args.idle.split(','))}
    else:
        idle = int(args.idle)

    # cycle integrity: frame k vs k+half (and its mirror), silhouettes aligned on sole + anchor
    def silhouette(r: int, c: int, size=(96, 128)) -> np.ndarray:
        m = meas[r][c]
        s = size[1] / row_h[r] * 0.9
        x1 = anchors[r][c] + size[0] / 2 / s
        x0 = anchors[r][c] - size[0] / 2 / s
        yb = soles[r][c]
        y0 = yb - size[1] / s
        pad = int(size[1] / s) + 4
        f = np.pad(fg, pad)
        im = Image.fromarray(f.astype(np.float32), 'F').resize(size, Image.Resampling.BOX, box=(x0 + pad, y0 + pad, x1 + pad, yb + pad))
        return np.asarray(im) >= 0.5

    def iou(a: np.ndarray, b: np.ndarray) -> float:
        return float((a & b).sum() / max(1, (a | b).sum()))

    integrity = []
    half = args.cols // 2
    for r in range(args.rows):
        sil = [silhouette(r, c) for c in range(args.cols)]
        med = np.mean(sil, 0) >= 0.5
        rowi = {'facing': names[r], 'iouToRowMedian': [round(iou(s, med), 3) for s in sil],
                'iouKvsKplusHalf': [round(iou(sil[c], sil[c + half]), 3) for c in range(half)],
                'iouKvsMirroredKplusHalf': [round(iou(sil[c], sil[c + half][:, ::-1]), 3) for c in range(half)],
                'iouNeighbour': [round(iou(sil[c], sil[(c + 1) % args.cols]), 3) for c in range(args.cols)]}
        integrity.append(rowi)

    # stride from the side rows (stance span max - min ~ one step; a cycle is two steps)
    side_rows = [r for r, n in enumerate(names) if n in ('left', 'right')]
    stride_src = None
    if side_rows:
        steps = [(spans[r].max() - spans[r].min()) / row_h[r] for r in side_rows]
        stride_src = 2 * float(np.mean(steps))  # in figure heights per cycle
    stride_world = None
    if args.stride == 'auto' and stride_src:
        stride_world = round(stride_src * args.figure_world_height, 3)
    elif args.stride not in ('auto', 'none'):
        stride_world = float(args.stride)
    # cycles drawn per row: a row whose second half repeats its first half (frame k ~ k+half, and
    # not its mirror) holds two cycles, so its frames cover half the ground per walk list
    if args.cycles == 'auto':
        cycles = []
        for row in integrity:
            same = float(np.mean(row['iouKvsKplusHalf']))
            mirr = float(np.mean(row['iouKvsMirroredKplusHalf']))
            cycles.append(2 if same >= args.repeat_iou and same > mirr else 1)
    else:
        cycles = [int(x) for x in args.cycles.split(',')]
    # walk lists + steps drawn per list, per facing
    def cols_of(spec: str) -> list[int]:
        out: list[int] = []
        for part in spec.replace(' ', '').split('.'):
            for tok in part.split(','):
                if '-' in tok:
                    a, b = tok.split('-')
                    out += list(range(int(a), int(b) + 1))
                elif tok:
                    out.append(int(tok))
        return out
    walk: dict[str, list[int]] = {}
    steps: dict[str, float] = {}
    for r, n in enumerate(names):
        full = list(range(args.cols))
        if args.walk == 'all':
            walk[n], steps[n] = full, 2.0 * cycles[r]
        elif args.walk == 'auto':
            walk[n] = full[: args.cols // cycles[r]]
            steps[n] = 2.0
    if args.walk not in ('all', 'auto'):
        # 'down=0-3:2,left=0-7:2' (commas inside a list: use '.' between groups, e.g. 'right=0.1.4.5:1')
        for item in args.walk.split(';') if ';' in args.walk else _split_walk(args.walk):
            k, v = item.split('=')
            lst, _, st = v.partition(':')
            r = names.index(k)
            walk[k] = cols_of(lst)
            steps[k] = float(st) if st else 2.0 * cycles[r] * len(walk[k]) / args.cols
        for r, n in enumerate(names):  # unspecified facings: as 'auto'
            if n not in walk:
                walk[n], steps[n] = list(range(args.cols))[: args.cols // cycles[r]], 2.0
    walk = {n: walk[n] for n in names}
    fps = {n: round(args.steps_per_second * len(walk[n]) / steps[n], 3) for n in names}
    stride_meta = None
    if stride_world:
        stride_meta = {n: round(stride_world * steps[n] / 2, 3) for n in names}
    # how much the feet slide at the game's walk speed with this cadence (1 = locked to the ground)
    step_world = stride_src * args.figure_world_height / 2 if stride_src else None
    slide = round(args.walk_speed / (step_world * args.steps_per_second), 2) if step_world else None

    report = {
        'input': os.path.abspath(args.input),
        'size': [W, H],
        'hasAlpha': has_alpha,
        'background': {'rgb': bg.tolist(), 'borderStd': bg_std},
        'nominalCell': [round(nominal[0], 2), round(nominal[1], 2)],
        'fringe': fringe_stats,
        'rowPitch': row_pitch,
        'logicalHeightAtPitch': [round(float(np.median(heights[r])) / row_pitch[r]['y'], 1) for r in range(args.rows)],
        'snap': {'used': use_snap, 'medianResidualGain': round(snap_gain, 3), 'perFrameGain': [round(x, 3) for x in snap_eval]},
        'rowMedianHeight': row_h.tolist(),
        'rowHeightRange': [[int(heights[r].min()), int(heights[r].max())] for r in range(args.rows)],
        'rowSoleRange': [[int(soles[r].min()), int(soles[r].max())] for r in range(args.rows)],
        'rowHeadWidthMedian': [float(np.median([m['headW'] for m in meas[r]])) for r in range(args.rows)],
        'rowHeadWidthAfterNormalisation': [round(float(np.median([m['headW'] for m in meas[r]])) * ref / row_h[r], 1) for r in range(args.rows)],
        'anchorMinusBboxCentre': [[round(meas[r][c]['headCx'] - meas[r][c]['bboxCx'], 1) for c in range(args.cols)] for r in range(args.rows)],
        'integrity': integrity,
        'idleColumn': idle,
        'strideFigureHeightsPerCycle': round(stride_src, 3) if stride_src else None,
        'strideWorldPerCycle': stride_world,
        'cyclesPerRow': cycles,
        'drawnStepWorld': round(step_world, 3) if step_world else None,
        'stepsPerSecondForNoSlide': round(args.walk_speed / step_world, 2) if step_world else None,
        'walk': walk,
        'stepsPerWalkList': steps,
        'fps': fps,
        'slideFactorAtWalkSpeed': slide,
        'frames': meas,
        'variants': {},
    }

    # resample every variant
    pad = 64
    P_rgb = np.pad(work_rgb, ((pad, pad), (pad, pad), (0, 0)))
    P_fg = np.pad(work_fg, pad)
    P_in = np.pad(work_interior, pad)
    for v in variants:
        pal = build_palette(work_rgb[work_interior], v['colors'], args.palette_weight)
        idx_full = to_index(P_rgb, pal)
        fig = v['fig']
        scale = [fig / row_h[r] for r in range(args.rows)]  # texels per source px
        # extents around the anchor (texels) and above the baseline
        left = right = top = 0.0
        for r in range(args.rows):
            base = np.median(soles[r]) if args.baseline == 'row' else None
            for c in range(args.cols):
                x0, y0, x1, y1 = meas[r][c]['box']
                a = anchors[r][c]
                b = base if base is not None else soles[r][c]
                left = max(left, (a - x0) * scale[r])
                right = max(right, (x1 - a) * scale[r])
                top = max(top, (b - y0) * scale[r])
        half_w = int(math.ceil(max(left, right))) + args.gutter
        fw = 2 * half_w
        fh = int(math.ceil(top)) + 2 * args.gutter
        sheet = np.zeros((fh * args.rows, fw * args.cols, 4), np.uint8)
        for r in range(args.rows):
            s = scale[r]
            base = float(np.median(soles[r]))
            for c in range(args.cols):
                a = anchors[r][c]
                b = base if args.baseline == 'row' else float(soles[r][c])
                # output texel (i, j): x in [a + (i - half_w)/s ...], sole line at row fh - gutter
                bx0 = a - half_w / s
                bx1 = a + half_w / s
                by1 = b + args.gutter / s
                by0 = by1 - fh / s
                x0, y0, x1, y1 = meas[r][c]['box']
                # local window with margin, in padded coords
                lx0 = int(math.floor(min(bx0, x0))) - 2 + pad
                lx1 = int(math.ceil(max(bx1, x1))) + 2 + pad
                ly0 = int(math.floor(min(by0, y0))) - 2 + pad
                ly1 = int(math.ceil(max(by1, y1))) + 2 + pad
                # restrict the figure to its own box (neighbours never leak in)
                fgl = np.zeros((ly1 - ly0, lx1 - lx0), bool)
                inl = np.zeros_like(fgl)
                ox, oy = x0 + pad - lx0, y0 + pad - ly0
                fgl[oy:oy + (y1 - y0), ox:ox + (x1 - x0)] = P_fg[y0 + pad:y1 + pad, x0 + pad:x1 + pad]
                inl[oy:oy + (y1 - y0), ox:ox + (x1 - x0)] = P_in[y0 + pad:y1 + pad, x0 + pad:x1 + pad]
                box = (bx0 + pad - lx0, by0 + pad - ly0, bx1 + pad - lx0, by1 + pad - ly0)
                rgba = resample_frame(idx_full[ly0:ly1, lx0:lx1], fgl, inl, box, (fw, fh), len(pal), v['cover'], v['mode'], pal, P_rgb[ly0:ly1, lx0:lx1], v['detail'])
                rgba = drop_specks(rgba, args.speck)
                sheet[r * fh:(r + 1) * fh, c * fw:(c + 1) * fw] = rgba
        recolored = []
        for spec in args.recolor or []:
            if '@' in spec:  # 'variant@selector:ramp' applies to one variant only
                only, spec = spec.split('@', 1)
                if only != v['name']:
                    continue
            recolored += recolor_sheet(sheet, pal, spec)
        tpu = fig / args.figure_world_height
        fname = f"{args.name}-{v['name']}"
        Image.fromarray(sheet, 'RGBA').save(os.path.join(args.out_dir, fname + '.png'), optimize=True)
        used = np.unique(sheet[sheet[..., 3] > 0][:, :3], axis=0)
        meta = {
            'name': args.name,
            'variant': v['name'],
            'image': fname + '.png',
            'frameWidth': fw,
            'frameHeight': fh,
            'columns': args.cols,
            'rows': args.rows,
            'directions': {n: i for i, n in enumerate(names)},
            'walk': walk,
            'idle': idle,
            'fps': fps,
            'stride': stride_meta,
            'texelsPerUnit': tpu,
            'baseline': args.gutter,
            'anchorX': fw / 2,
            'figureHeight': fig,
            'paletteSize': int(len(used)),
            'generator': 'tools/sprites/convert_sheet.py',
        }
        with open(os.path.join(args.out_dir, fname + '.json'), 'w') as f:
            json.dump(meta, f, indent=2)
            f.write('\n')
        if args.default_variant == v['name']:
            Image.fromarray(sheet, 'RGBA').save(os.path.join(args.out_dir, args.name + '.png'), optimize=True)
            with open(os.path.join(args.out_dir, args.name + '.json'), 'w') as f:
                json.dump({**meta, 'image': args.name + '.png'}, f, indent=2)
                f.write('\n')
        report.setdefault('recolor', {})[v['name']] = recolored
        report['variants'][v['name']] = {k: meta[k] for k in ('frameWidth', 'frameHeight', 'texelsPerUnit', 'figureHeight', 'paletteSize')} | {'sourcePxPerTexel': [round(1 / x, 3) for x in scale], 'sourceLogicalPxPerTexel': [round(1 / scale[r] / row_pitch[r]['y'], 3) for r in range(args.rows)]}

        # previews
        img = Image.fromarray(sheet, 'RGBA')
        sc = args.preview_scale
        on_checker(img, sc).save(os.path.join(report_dir, f'contact-{v["name"]}.png'))
        for r, n in enumerate(names):
            frames = []
            dur = int(round(1000 / fps[n]))
            for c in walk[n]:
                cell = img.crop((c * fw, r * fh, (c + 1) * fw, (r + 1) * fh))
                frames.append(on_checker(cell, sc).convert('P', palette=Image.Palette.ADAPTIVE, colors=255))
            frames[0].save(os.path.join(report_dir, f'walk-{v["name"]}-{n}.gif'), save_all=True, append_images=frames[1:], duration=dur, loop=0, disposal=2)

    # source diagnostics: key + boxes + anchors (half size)
    dbg = np.where(fg[..., None], rgb, (np.array([255, 0, 255]) * 0.25 + rgb * 0.75).astype(np.uint8))
    dimg = Image.fromarray(dbg.astype(np.uint8), 'RGB')
    from PIL import ImageDraw
    dr = ImageDraw.Draw(dimg)
    for r in range(args.rows):
        base = np.median(soles[r])
        dr.line([(0, base), (W, base)], fill=(0, 160, 255), width=1)
        for c in range(args.cols):
            x0, y0, x1, y1 = meas[r][c]['box']
            dr.rectangle([x0, y0, x1 - 1, y1 - 1], outline=(255, 0, 0))
            a = anchors[r][c]
            dr.line([(a, y0), (a, y1)], fill=(0, 200, 0), width=1)
            dr.line([(nominal[0] * (c + 0.5), y0), (nominal[0] * (c + 0.5), y1)], fill=(255, 160, 0), width=1)
    dimg.save(os.path.join(report_dir, 'source-diagnostics.png'))

    with open(os.path.join(report_dir, 'report.json'), 'w') as f:
        json.dump(report, f, indent=1, default=float)
    print(json.dumps({k: report[k] for k in ('fringe', 'rowPitch', 'logicalHeightAtPitch', 'snap', 'rowMedianHeight', 'rowHeightRange', 'rowSoleRange', 'rowHeadWidthMedian', 'rowHeadWidthAfterNormalisation', 'idleColumn', 'cyclesPerRow', 'strideWorldPerCycle', 'drawnStepWorld', 'stepsPerSecondForNoSlide', 'walk', 'fps', 'slideFactorAtWalkSpeed', 'variants')}, indent=1, default=float))
    for row in integrity:
        print(row['facing'], 'k~k+half', row['iouKvsKplusHalf'], 'mirror', row['iouKvsMirroredKplusHalf'], 'toMedian', row['iouToRowMedian'])
    print('anchor-bbox', report['anchorMinusBboxCentre'])
    print('report dir:', report_dir)


def label8(mask: np.ndarray) -> tuple[np.ndarray, int]:
    """8-connected component labelling."""
    lab = np.zeros(mask.shape, dtype=np.int32)
    n = 0
    H, W = mask.shape
    for y0, x0 in zip(*np.nonzero(mask)):
        if lab[y0, x0]:
            continue
        n += 1
        lab[y0, x0] = n
        q = deque([(y0, x0)])
        while q:
            y, x = q.popleft()
            for yy in (y - 1, y, y + 1):
                for xx in (x - 1, x, x + 1):
                    if 0 <= yy < H and 0 <= xx < W and mask[yy, xx] and not lab[yy, xx]:
                        lab[yy, xx] = n
                        q.append((yy, xx))
    return lab, n


def _neigh8(mask: np.ndarray) -> list[np.ndarray]:
    """The 8 shifted copies of a boolean mask (outside = False)."""
    H, W = mask.shape
    P = np.pad(mask, 1)
    return [P[1 + dy:H + 1 + dy, 1 + dx:W + 1 + dx] for dy in (-1, 0, 1) for dx in (-1, 0, 1) if dy or dx]


def light_mask(cell: np.ndarray, light_min: float = 0.6, sat_max: float = 0.25) -> np.ndarray:
    rgb = cell[..., :3].astype(np.float64) / 255.0
    mx, mn = rgb.max(2), rgb.min(2)
    sat = np.where(mx > 0, (mx - mn) / np.maximum(mx, 1e-6), 0.0)
    return (cell[..., 3] > 0) & ((rgb * [0.2126, 0.7152, 0.0722]).sum(2) > light_min) & (sat < sat_max)


def find_light_fringe(cell: np.ndarray, light_min: float = 0.6, sat_max: float = 0.25, max_component: int = 4,
                      lower_zone: float = 0.62, recurring: np.ndarray | None = None, head_zone: float = 0.25) -> tuple[np.ndarray, dict]:
    """Matte remnants in one RGBA frame: light, unsaturated (matte-family) opaque pixels that are not art.
    A light pixel is art when it touches skin (eye whites, lace cuffs at the hands), touches sword steel
    (blade glints), recurs at the same texel in most frames of its row (`recurring`; buttons, collar
    ends, slash edges — not applied in the lower zone) or belongs to a light blob in the upper body
    (collar lace, sleeve slashes). Remnants are one-off specks. It is a remnant when
      (a) its light component is small (<= max_component) and lies entirely on the silhouette rim,
      (b) it sits in the lower body (legs, boots, cape hem; below lower_zone of the figure height), or
      (c) it is a lone light pixel (no light 8-neighbour) inside the figure, or
      (d) it sits on the rim of the head zone (top head_zone of the figure) without touching skin.
    Returns (mask, counts per rule)."""
    op = cell[..., 3] > 0
    rgb = cell[..., :3].astype(np.float64) / 255.0
    mx, mn = rgb.max(2), rgb.min(2)
    sat = np.where(mx > 0, (mx - mn) / np.maximum(mx, 1e-6), 0.0)
    lum = (rgb * [0.2126, 0.7152, 0.0722]).sum(2)
    light = op & (lum > light_min) & (sat < sat_max)
    if not light.any():
        return light, {'rim': 0, 'lower': 0, 'lone': 0}
    r_, g_, b_ = rgb[..., 0], rgb[..., 1], rgb[..., 2]
    # skin: warm, light, hue below ~30 deg (blond hair sits at 34-40 deg and must not protect hair-edge specks)
    hue = np.degrees(np.arctan2(np.sqrt(3) * (g_ - b_), 2 * r_ - g_ - b_)) % 360
    skin = op & (r_ > g_) & (g_ > b_) & (mx > 0.7) & (sat > 0.25) & (sat < 0.5) & (hue < 30)
    # steel: cool, unsaturated mid greys (sword blade); a light pixel touching it is a blade glint
    steel = op & (b_ > r_ + 0.03) & (sat < 0.35) & (lum > 0.35) & (lum <= light_min)
    near_skin = np.zeros_like(op)
    near_steel = np.zeros_like(op)
    rim = np.zeros_like(op)
    n_light = np.zeros(op.shape, np.int32)
    for s_skin, s_steel, s_op, s_light in zip(_neigh8(skin), _neigh8(steel), _neigh8(op), _neigh8(light)):
        near_skin |= s_skin
        near_steel |= s_steel
        rim |= ~s_op
        n_light += s_light
    lab, n = label8(light)
    sizes = np.bincount(lab.ravel())
    all_rim = np.ones(n + 1, bool)
    touches_skin = np.zeros(n + 1, bool)
    for i in range(1, n + 1):
        m = lab == i
        all_rim[i] = rim[m].all()
        touches_skin[i] = near_skin[m].any()
    ys = np.nonzero(op.any(1))[0]
    top, bot = ys[0], ys[-1]
    yy = np.arange(cell.shape[0])[:, None] * np.ones((1, cell.shape[1]), int)
    lower = yy >= top + lower_zone * (bot - top + 1)
    soles = yy > bot - 0.08 * (bot - top + 1)  # boots' soles: grey-blue highlights there are not a blade
    keep = light & (near_skin | touches_skin[lab] | (near_steel & ~soles))
    if recurring is not None:  # light in the same texel in most frames of the row = drawn on purpose
        keep |= light & recurring & ~lower
    a_ = light & all_rim[lab] & (sizes[lab] <= max_component) & ~keep
    b_ = light & lower & ~keep & ~a_
    c_ = light & ~rim & (n_light == 0) & ~keep & ~a_ & ~b_
    # (d) light texels on the rim of the hair (head zone, not touching skin): no white is drawn there
    head = yy < top + head_zone * (bot - top + 1)
    d_ = light & rim & head & ~near_skin & ~a_ & ~b_ & ~c_
    return a_ | b_ | c_ | d_, {'rim': int(a_.sum()), 'lower': int(b_.sum()), 'lone': int(c_.sum()), 'hair': int(d_.sum())}


def defringe_cell(cell: np.ndarray, mask: np.ndarray) -> tuple[np.ndarray, int, int]:
    """Remove remnants: a pixel that sticks out of the silhouette (<= 2 opaque 4-neighbours that are
    not remnants themselves) becomes transparent; any other takes the darkest of its non-remnant
    opaque 8-neighbours (the outline / shadow it interrupts). Returns (cell, cleared, recoloured)."""
    out = cell.copy()
    H, W = mask.shape
    solid = (cell[..., 3] > 0) & ~mask
    lum = cell[..., :3].astype(np.float64) @ [0.2126, 0.7152, 0.0722]
    cleared = recol = 0
    for y, x in zip(*np.nonzero(mask)):
        n4 = sum(1 for yy, xx in ((y - 1, x), (y + 1, x), (y, x - 1), (y, x + 1)) if 0 <= yy < H and 0 <= xx < W and solid[yy, xx])
        cand = [(lum[yy, xx], yy, xx) for yy in (y - 1, y, y + 1) for xx in (x - 1, x, x + 1)
                if (yy, xx) != (y, x) and 0 <= yy < H and 0 <= xx < W and solid[yy, xx]]
        if n4 <= 2 or not cand:
            out[y, x] = 0
            cleared += 1
        else:
            _, yy, xx = min(cand)
            out[y, x] = cell[yy, xx]
            recol += 1
    return out, cleared, recol


# ----------------------------------------------------------------------------- 1:1 grid hand-off


def convert_grid(args, names: list[str]) -> None:
    """Hand-off already at 1:1 logical size on a fixed cell grid with alpha. Measures everything the
    hand-off spec promises, then passes the pixels through (optionally re-seating frames on the row
    baseline by whole texels) and writes the engine metadata."""
    report_dir = args.report_dir or os.path.join(tempfile.gettempdir(), 'sprite-reports', args.name)
    os.makedirs(args.out_dir, exist_ok=True)
    os.makedirs(report_dir, exist_ok=True)
    import hashlib
    raw_bytes = open(args.input, 'rb').read()
    src = Image.open(args.input)
    rgba = np.asarray(src.convert('RGBA')).copy()
    H, W, _ = rgba.shape
    cw, ch = (int(x) for x in args.cell.lower().split('x'))
    if W % cw or H % ch:
        raise SystemExit(f'{W}x{H} is not a whole number of {cw}x{ch} cells')
    cols, rows = W // cw, H // ch
    if rows != len(names):
        raise SystemExit(f'{rows} rows but --row-names lists {len(names)}')
    al = rgba[..., 3]
    semi = int(((al > 0) & (al < 255)).sum())
    transparent_rgb = int(((al < 128) & (rgba[..., :3].sum(2) > 0)).sum())
    op = al >= 128
    rgba[~op] = 0
    rgba[op, 3] = 255
    colours = np.unique(rgba[op][:, :3], axis=0)
    # 1:1 check: share of opaque horizontal runs of one colour that are 1 px long (a 2x upscale has none)
    runs_len: list[int] = []
    for y in range(H):
        row = rgba[y]
        run = 0
        for x in range(W):
            if not op[y, x]:
                if run:
                    runs_len.append(run)
                run = 0
            elif run and (row[x, :3] == row[x - 1, :3]).all():
                run += 1
            else:
                if run:
                    runs_len.append(run)
                run = 1
        if run:
            runs_len.append(run)
    rl = np.bincount(runs_len)
    one_px_share = float(rl[1] / max(1, rl[1:].sum()))

    # light matte remnants (fully opaque, so alpha checks miss them)
    before = rgba.copy()
    fringe_counts: dict[str, list[int]] = {}
    fringe_mask = np.zeros(op.shape, bool)
    fringe_changed = {'cleared': 0, 'recoloured': 0}
    for r in range(rows):
        row_counts = []
        lm = [light_mask(rgba[r * ch:(r + 1) * ch, c * cw:(c + 1) * cw], args.fringe_light, args.fringe_sat) for c in range(cols)]
        # tolerate a 1-texel bob: a frame counts if it has a light texel within the 3x3 neighbourhood
        grown = [m | np.any(_neigh8(m), axis=0) for m in lm]
        recurring = np.mean(grown, axis=0) >= args.fringe_recurring
        for c in range(cols):
            sl = (slice(r * ch, (r + 1) * ch), slice(c * cw, (c + 1) * cw))
            if not op[sl].any():
                row_counts.append(0)
                continue
            m, _rules = find_light_fringe(rgba[sl], args.fringe_light, args.fringe_sat, args.fringe_max_component, args.fringe_lower_zone, recurring)
            row_counts.append(int(m.sum()))
            fringe_mask[sl] = m
            if args.defringe == 'on' and m.any():
                rgba[sl], cl, rc = defringe_cell(rgba[sl], m)
                fringe_changed['cleared'] += cl
                fringe_changed['recoloured'] += rc
        fringe_counts[names[r]] = row_counts
    op = rgba[..., 3] > 0
    rgba[~op] = 0
    # what a re-check of the cleaned sheet still flags (the shipped sheet's QA number)
    remaining = 0
    for r in range(rows):
        lm = [light_mask(rgba[r * ch:(r + 1) * ch, c * cw:(c + 1) * cw], args.fringe_light, args.fringe_sat) for c in range(cols)]
        recurring = np.mean([m | np.any(_neigh8(m), axis=0) for m in lm], axis=0) >= args.fringe_recurring
        for c in range(cols):
            sl = (slice(r * ch, (r + 1) * ch), slice(c * cw, (c + 1) * cw))
            if op[sl].any():
                remaining += int(find_light_fringe(rgba[sl], args.fringe_light, args.fringe_sat, args.fringe_max_component, args.fringe_lower_zone, recurring)[0].sum())
    idle_col = args.idle_col if args.idle_col >= 0 else None
    walk_cols = [c for c in range(cols) if c != idle_col]
    frames = []
    for r in range(rows):
        fr = []
        for c in range(cols):
            m = op[r * ch:(r + 1) * ch, c * cw:(c + 1) * cw]
            ys = np.nonzero(m.any(1))[0]
            xs = np.nonzero(m.any(0))[0]
            if not len(ys):
                fr.append(None)
                continue
            top, bot, left, right = int(ys[0]), int(ys[-1]), int(xs[0]), int(xs[-1])
            h = bot - top + 1
            hb = m[top:top + max(1, int(round(args.head_frac * h)))]
            hx = np.nonzero(hb)[1]
            fb = m[bot - max(1, int(round(args.foot_frac * h))) + 1:bot + 1]
            fx = np.nonzero(fb.any(0))[0]
            fr.append({'top': top, 'bottom': bot, 'left': left, 'right': right, 'height': h,
                       'headCx': round(float(hx.mean()) + 0.5, 2), 'headW': int(hx.max() - hx.min() + 1),
                       'footSpan': int(fx.max() - fx.min() + 1),
                       'touchesCellEdge': top == 0 or left == 0 or bot == ch - 1 or right == cw - 1})
        frames.append(fr)
    base = [int(np.median([f['bottom'] for f in frames[r] if f])) for r in range(rows)]
    moved = []
    out = rgba.copy()
    if args.fix_baseline == 'row':
        for r in range(rows):
            for c in range(cols):
                f = frames[r][c]
                d = base[r] - f['bottom'] if f else 0
                if d:
                    cell = rgba[r * ch:(r + 1) * ch, c * cw:(c + 1) * cw]
                    shifted = np.zeros_like(cell)
                    if d > 0:
                        shifted[d:] = cell[:-d]
                    else:
                        shifted[:d] = cell[-d:]
                    out[r * ch:(r + 1) * ch, c * cw:(c + 1) * cw] = shifted
                    moved.append([names[r], c, d])
    # cycles: silhouette IoU of walk frame k vs k+half (same leg forward = repeated half-cycle)
    def sil(r: int, c: int) -> np.ndarray:
        return out[r * ch:(r + 1) * ch, c * cw:(c + 1) * cw, 3] > 0
    def iou(a: np.ndarray, b: np.ndarray) -> float:
        return round(float((a & b).sum() / max(1, (a | b).sum())), 3)
    half = len(walk_cols) // 2
    integrity = {}
    for r, n in enumerate(names):
        s = [sil(r, c) for c in walk_cols]
        integrity[n] = {'kVsKplusHalf': [iou(s[k], s[k + half]) for k in range(half)],
                        'kVsMirroredKplusHalf': [iou(s[k], s[k + half][:, ::-1]) for k in range(half)],
                        'neighbour': [iou(s[k], s[(k + 1) % len(s)]) for k in range(len(s))]}
    heights = [f['height'] for row in frames for f in row if f]
    fig = int(np.median(heights))
    tpu = fig / args.figure_world_height
    side = [r for r, n in enumerate(names) if n in ('left', 'right')]
    step_tex = float(np.mean([max(frames[r][c]['footSpan'] for c in walk_cols) - min(frames[r][c]['footSpan'] for c in walk_cols) for r in side])) if side else None
    step_world = step_tex / tpu if step_tex else None
    steps_per_list = 2.0
    fps = {n: round(args.steps_per_second * len(walk_cols) / steps_per_list, 3) for n in names}
    anchor = float(np.median([f['headCx'] for row in frames for f in row if f]))
    meta = {
        'name': args.name,
        'variant': 'grid',
        'image': args.name + '.png',
        'frameWidth': cw,
        'frameHeight': ch,
        'columns': cols,
        'rows': rows,
        'directions': {n: i for i, n in enumerate(names)},
        'walk': {n: walk_cols for n in names},
        'idle': {n: (idle_col if idle_col is not None else walk_cols[0]) for n in names},
        'fps': fps,
        'stride': None,
        'texelsPerUnit': tpu,
        'baseline': ch - 1 - int(np.median(base)),
        'anchorX': round(anchor * 2) / 2,
        'figureHeight': fig,
        'paletteSize': int(len(colours)),
        'source': {'file': os.path.basename(args.input), 'sha1': hashlib.sha1(raw_bytes).hexdigest()},
        'qa': {'lightFringeInSource': int(fringe_mask.sum()), 'lightFringeRemaining': remaining, 'defringe': args.defringe,
               'semiTransparent': semi, 'transparentTexelsWithColourInSource': transparent_rgb},
        'generator': 'tools/sprites/convert_sheet.py --cell',
    }
    if len(set(base)) > 1:
        print(f'warning: row baselines differ {base}; the engine uses one baseline per sheet ({meta["baseline"]} texels)')
    Image.fromarray(out).save(os.path.join(args.out_dir, args.name + '.png'), optimize=True)
    with open(os.path.join(args.out_dir, args.name + '.json'), 'w') as f:
        json.dump(meta, f, indent=2)
        f.write('\n')
    report = {
        'input': os.path.abspath(args.input), 'sha1': meta['source']['sha1'], 'size': [W, H], 'cell': [cw, ch], 'grid': [cols, rows],
        'semiTransparentPixels': semi, 'transparentTexelsWithColour': transparent_rgb,
        'lightFringePerFrame': fringe_counts, 'lightFringeTotal': int(fringe_mask.sum()), 'defringe': args.defringe, 'defringeChanged': fringe_changed, 'lightFringeRemaining': remaining, 'paletteSize': int(len(colours)), 'onePixelRunShare': round(one_px_share, 3),
        'runLengthHist1to8': rl[1:9].tolist(), 'rowBaselines': base, 'framesMovedToBaseline': moved,
        'figureHeightMedian': fig, 'heightRangePerRow': {n: [min(f['height'] for f in frames[r] if f), max(f['height'] for f in frames[r] if f)] for r, n in enumerate(names)},
        'headWidthPerRow': {n: [f['headW'] for f in frames[r]] for r, n in enumerate(names)},
        'headCentrePerRow': {n: [f['headCx'] for f in frames[r]] for r, n in enumerate(names)},
        'headTopPerRow': {n: [f['top'] for f in frames[r]] for r, n in enumerate(names)},
        'footSpanPerRow': {n: [f['footSpan'] for f in frames[r]] for r, n in enumerate(names)},
        'framesTouchingCellEdge': [[names[r], c] for r in range(rows) for c in range(cols) if frames[r][c] and frames[r][c]['touchesCellEdge']],
        'integrity': integrity,
        'drawnStepTexels': step_tex, 'drawnStepWorld': round(step_world, 3) if step_world else None,
        'stepsPerSecondForNoSlide': round(args.walk_speed / step_world, 2) if step_world else None,
        'walkSpeedForNoSlideAtCadence': round(step_world * args.steps_per_second, 2) if step_world else None,
        'slideFactorAtWalkSpeed': round(args.walk_speed / (step_world * args.steps_per_second), 2) if step_world else None,
        'meta': meta, 'frames': frames,
    }
    with open(os.path.join(report_dir, 'report.json'), 'w') as f:
        json.dump(report, f, indent=1, default=float)
    img = Image.fromarray(out)
    sc = args.preview_scale
    if fringe_mask.any():
        mark = before.copy()
        mark[fringe_mask] = (255, 0, 255, 255)
        dark = np.zeros_like(before)
        dark[...] = (52, 54, 66, 255)
        panels = []
        for arr in (before, mark, out):
            p_ = Image.fromarray(dark.copy())
            p_.alpha_composite(Image.fromarray(arr))
            panels.append(p_)
        combo = Image.new('RGBA', (W, H * 3 + 8), (255, 255, 255, 255))
        for i, p_ in enumerate(panels):
            combo.paste(p_, (0, i * (H + 4)))
        combo.resize((combo.width * 8, combo.height * 8), Image.Resampling.NEAREST).save(os.path.join(report_dir, 'defringe-before-marked-after-x8.png'))
    on_checker(img, sc).save(os.path.join(report_dir, 'contact.png'))
    for r, n in enumerate(names):
        fl = [on_checker(img.crop((c * cw, r * ch, (c + 1) * cw, (r + 1) * ch)), sc).convert('P', palette=Image.Palette.ADAPTIVE, colors=255) for c in walk_cols]
        fl[0].save(os.path.join(report_dir, f'walk-{n}.gif'), save_all=True, append_images=fl[1:], duration=int(round(1000 / fps[n])), loop=0, disposal=2)
    print(json.dumps({k: report[k] for k in ('sha1', 'grid', 'semiTransparentPixels', 'transparentTexelsWithColour', 'lightFringeTotal', 'lightFringePerFrame', 'defringe', 'defringeChanged', 'lightFringeRemaining', 'paletteSize', 'onePixelRunShare', 'rowBaselines', 'framesMovedToBaseline',
                                              'figureHeightMedian', 'heightRangePerRow', 'framesTouchingCellEdge', 'drawnStepWorld', 'stepsPerSecondForNoSlide',
                                              'walkSpeedForNoSlideAtCadence', 'slideFactorAtWalkSpeed')}, default=float))
    for n in names:
        print(n, 'headTop', report['headTopPerRow'][n], 'headCx', report['headCentrePerRow'][n], 'headW', report['headWidthPerRow'][n], 'feet', report['footSpanPerRow'][n])
        print('  ', integrity[n])
    print('report dir:', report_dir)


if __name__ == '__main__':
    main()
