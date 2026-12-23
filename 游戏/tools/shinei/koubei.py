#!/usr/bin/env python3
"""室内美术批量处理工具（通过 uv run --with pillow --with numpy python3 运行）

用法：
  bg 模式：居中裁切 16:9，缩放到 1280×720，保存为 WebP
    python3 koubei.py bg <输入图> <输出.webp>

  portrait 模式：从四边做绿幕（#20D840）连通域泛洪抠图 + 边缘羽化 + 去绿溢色，
                 裁切多余透明边（保留底部贴边），等比缩放到高度 720px，保存为透明 WebP
    python3 koubei.py portrait <输入图> <输出.webp>
"""
from __future__ import annotations

import collections
import pathlib
import sys

import numpy as np
from PIL import Image, ImageFilter


def process_bg(src: pathlib.Path, dst: pathlib.Path) -> None:
    im = Image.open(src).convert("RGB")
    w, h = im.size
    target_ratio = 16.0 / 9.0
    cur_ratio = w / h
    if cur_ratio > target_ratio:
        nw = int(round(h * target_ratio))
        x0 = (w - nw) // 2
        im = im.crop((x0, 0, x0 + nw, h))
    elif cur_ratio < target_ratio:
        nh = int(round(w / target_ratio))
        y0 = (h - nh) // 2
        im = im.crop((0, y0, w, y0 + nh))
    im = im.resize((1280, 720), Image.Resampling.LANCZOS)
    dst.parent.mkdir(parents=True, exist_ok=True)
    im.save(dst, "WEBP", quality=88, method=5)
    print(f"[bg] {src.name} -> {dst} ({dst.stat().st_size // 1024} KB)")


def estimate_key_color(arr: np.ndarray) -> np.ndarray:
    """从四条边角采样估计实际绿幕色，兼容轻微色偏。"""
    h, w, _ = arr.shape
    pad = max(4, min(h, w) // 40)
    samples = np.concatenate(
        [
            arr[:pad, :pad].reshape(-1, 3),
            arr[:pad, -pad:].reshape(-1, 3),
            arr[-pad:, :pad].reshape(-1, 3),
            arr[-pad:, -pad:].reshape(-1, 3),
        ],
        axis=0,
    )
    return np.median(samples, axis=0)


def process_portrait(src: pathlib.Path, dst: pathlib.Path) -> None:
    im = Image.open(src).convert("RGBA")
    arr = np.array(im, dtype=np.float32)
    h, w, _ = arr.shape
    rgb = arr[:, :, :3]

    key = estimate_key_color(rgb)
    # 距离绿幕色较近 且 明显偏绿 的像素才视为绿幕候选，避免误伤人物内部的绿色衣服或边缘
    diff = rgb - key[None, None, :]
    dist = np.sqrt(np.sum(diff * diff, axis=2))
    r, g, b = rgb[:, :, 0], rgb[:, :, 1], rgb[:, :, 2]
    max_rb = np.maximum(r, b)
    green_dom = g - max_rb

    # 两级阈值：明确背景 + 过渡边缘
    is_bg_cand = ((dist < 88.0) & (green_dom > 28.0)) | ((green_dom > 68.0) & (g > 115.0))

    # 从四条边做 BFS 连通域泛洪，只去除与画布外围相连通的绿幕
    visited = np.zeros((h, w), dtype=bool)
    q: collections.deque[tuple[int, int]] = collections.deque()

    for x in range(w):
        if is_bg_cand[0, x] and not visited[0, x]:
            visited[0, x] = True
            q.append((0, x))
        if is_bg_cand[h - 1, x] and not visited[h - 1, x]:
            visited[h - 1, x] = True
            q.append((h - 1, x))
    for y in range(h):
        if is_bg_cand[y, 0] and not visited[y, 0]:
            visited[y, 0] = True
            q.append((y, 0))
        if is_bg_cand[y, w - 1] and not visited[y, w - 1]:
            visited[y, w - 1] = True
            q.append((y, w - 1))

    while q:
        cy, cx = q.popleft()
        if cy > 0 and is_bg_cand[cy - 1, cx] and not visited[cy - 1, cx]:
            visited[cy - 1, cx] = True
            q.append((cy - 1, cx))
        if cy + 1 < h and is_bg_cand[cy + 1, cx] and not visited[cy + 1, cx]:
            visited[cy + 1, cx] = True
            q.append((cy + 1, cx))
        if cx > 0 and is_bg_cand[cy, cx - 1] and not visited[cy, cx - 1]:
            visited[cy, cx - 1] = True
            q.append((cy, cx - 1))
        if cx + 1 < w and is_bg_cand[cy, cx + 1] and not visited[cy, cx + 1]:
            visited[cy, cx + 1] = True
            q.append((cy, cx + 1))

    # 把四边连通的绿幕 + 任何极度接近纯霓虹绿幕的封闭小孔（如手臂弯曲处、杯把内）一并设为透明
    inner_key = (dist < 46.0) & (green_dom > 75.0)
    bg_mask = visited | inner_key

    # 软化背景边缘 2px，并清除紧邻背景像素的绿溢色（despill）
    alpha = np.where(bg_mask, 0.0, 255.0).astype(np.uint8)
    alpha_img = Image.fromarray(alpha, mode="L")
    # 收缩1px轮廓检测边缘带
    eroded = np.array(alpha_img.filter(ImageFilter.MinFilter(5)))
    edge_band = (alpha > 0) & (eroded == 0)

    # 边缘像素若仍带明显绿反光，按 green_dom 渐变降低 alpha 并压制 G 通道
    soft_alpha = alpha.astype(np.float32)
    spill_mask = edge_band & (green_dom > 18.0)
    if np.any(spill_mask):
        fade = np.clip(1.0 - (green_dom[spill_mask] - 18.0) / 55.0, 0.0, 1.0)
        soft_alpha[spill_mask] *= fade

    # 轻微羽化让锯齿平滑
    final_alpha_img = Image.fromarray(np.clip(soft_alpha, 0, 255).astype(np.uint8), mode="L")
    feathered = np.array(final_alpha_img.filter(ImageFilter.GaussianBlur(radius=0.6)), dtype=np.float32)
    # 保持内部完全不透明，只平滑边缘
    out_alpha = np.where(eroded > 0, 255.0, feathered)
    out_alpha = np.where(bg_mask, np.minimum(out_alpha, 0.0), out_alpha)

    # 去绿溢色：边缘带的绿色分量压到 max(R, B) * 1.05 以下
    despill_band = (alpha > 0) & (np.array(alpha_img.filter(ImageFilter.MinFilter(7))) == 0)
    out_rgb = rgb.copy()
    cap = np.maximum(out_rgb[:, :, 0], out_rgb[:, :, 2]) * 1.05
    mask_ds = despill_band & (out_rgb[:, :, 1] > cap)
    out_rgb[:, :, 1] = np.where(mask_ds, cap, out_rgb[:, :, 1])

    out_rgba = np.dstack([np.clip(out_rgb, 0, 255), np.clip(out_alpha, 0, 255)]).astype(np.uint8)
    out_im = Image.fromarray(out_rgba, mode="RGBA")

    # 按有效透明边界裁切（左右留 6px，顶部留 8px，底部尽量贴齐方便站在对话栏上方）
    bbox = out_im.getchannel("A").point(lambda v: 255 if v > 16 else 0).getbbox()
    if bbox:
        x0, y0, x1, y1 = bbox
        x0 = max(0, x0 - 6)
        y0 = max(0, y0 - 8)
        x1 = min(w, x1 + 6)
        y1 = min(h, y1 + 2)
        out_im = out_im.crop((x0, y0, x1, y1))

    # 等比缩放到高度 720px
    cw, ch = out_im.size
    if ch > 0:
        nw = max(1, int(round(cw * (720.0 / ch))))
        out_im = out_im.resize((nw, 720), Image.Resampling.LANCZOS)

    dst.parent.mkdir(parents=True, exist_ok=True)
    out_im.save(dst, "WEBP", quality=90, method=5)
    print(f"[portrait] {src.name} -> {dst} ({out_im.size[0]}x{out_im.size[1]}, {dst.stat().st_size // 1024} KB)")


def main(argv: list[str]) -> int:
    if len(argv) != 4 or argv[1] not in ("bg", "portrait"):
        print(__doc__, file=sys.stderr)
        return 1
    mode, src, dst = argv[1], pathlib.Path(argv[2]), pathlib.Path(argv[3])
    if mode == "bg":
        process_bg(src, dst)
    else:
        process_portrait(src, dst)
    return 0


if __name__ == "__main__":
    raise SystemExit(main(sys.argv))
