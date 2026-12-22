#!/bin/sh
# 一键重新生成 Qsir 主角精灵（美术工具覆盖 docs/art/baseline/qsir/qsir-pixel-sheet.png 后重跑即可）。
# 交付格式：1:1 逻辑像素、真 alpha、64x76 单元格、9 列（第 0 列站立 + 8 帧两步走路）× 4 行（下/左/右/上）。
# 报告（接触表、走路 GIF、report.json）写到系统临时目录 sprite-reports/qsir，或第一个参数指定的目录。
set -e
cd "$(dirname "$0")/../.."
python3 tools/sprites/convert_sheet.py docs/art/baseline/qsir/qsir-pixel-sheet.png \
  --name qsir --out-dir public/sprites --cell 64x76 --idle-col 0 --fix-baseline row \
  --steps-per-second 2.5 --defringe on ${1:+--report-dir "$1"}
