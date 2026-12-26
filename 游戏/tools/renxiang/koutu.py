#!/usr/bin/env python3
"""把白底人物原图抠成游戏用的透明 WebP（高 720）。

  python3 tools/renxiang/koutu.py french__npc-temple ...   抠这几张，写进 public/interiors/
  python3 tools/renxiang/koutu.py --kan 目录 名字...        只出检查图：深底预览，围起来的白块标上号

要先装好 numpy、pillow、scipy。原图放在仓库外的 信箱/原图/ 或 ~/Pictures/命运之路人物原图/，png、jpg 都行，
文件名是目标路径，斜杠换成两个下划线。
外围白底和胳膊、天平围出来的白块自动去掉。先看检查图：要是把白领子、白帽子也标了号，
就在 liu.json 里写下要留住的编号，比如 {"dutch__npc-inn": [0, 2]}。
反过来，哪块背景发灰没去掉，就在 wa.json 里写它在白块图上的一个点和最低亮度，
比如 {"nordic__npc-inn": [[546, 1548, 234]]}。
飘在白底上的烟，在 yan.json 里圈一圈，抠出来是半透明的；残得不成样子的，在 ca.json 里圈一圈擦掉。
黑头发的碎发丝和头发之间常夹着一道白，在 fa.json 里框出头发，框里贴边的小白缝就抠透。
坐标都按检查图（白块图）上的来。
"""
import json
import os
import sys

import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as nd

Image.MAX_IMAGE_PIXELS = None
HERE = os.path.dirname(os.path.abspath(__file__))
SRC = [os.path.join(HERE, '../../../信箱/原图'), os.path.expanduser('~/Pictures/命运之路人物原图')]
PUB = os.path.join(HERE, '../../public/interiors')
宽 = 1752  # 先统一缩到这个宽度再抠
留表 = json.load(open(os.path.join(HERE, 'liu.json'), encoding='utf8'))
挖表 = json.load(open(os.path.join(HERE, 'wa.json'), encoding='utf8'))
烟表 = json.load(open(os.path.join(HERE, 'yan.json'), encoding='utf8'))
擦表 = json.load(open(os.path.join(HERE, 'ca.json'), encoding='utf8'))
发表 = json.load(open(os.path.join(HERE, 'fa.json'), encoding='utf8'))


def 找原图(名):
    for 处 in SRC:
        for 尾 in ('.png', '.jpg'):
            if os.path.exists(os.path.join(处, 名 + 尾)):
                return os.path.join(处, 名 + 尾)
    sys.exit(f'没找到 {名} 的原图')


def 抠(名):
    im = Image.open(找原图(名)).convert('RGB')
    im = im.resize((宽, round(im.height * 宽 / im.width)), Image.LANCZOS)
    a = np.asarray(im).astype(np.float32)
    暗 = a.min(axis=2)
    白 = 暗 >= 243
    标, _ = nd.label(白)
    边 = set(np.unique(np.concatenate([标[0], 标[-1], 标[:, 0], 标[:, -1]]))) - {0}
    底 = np.isin(标, list(边))
    # 围起来的白块：够大才算，从上到下编号
    洞 = []
    for i, 块 in enumerate(nd.find_objects(标), 1):
        if i in 边 or 块 is None:
            continue
        面 = int((标[块] == i).sum())
        # 白领子上也有零星亮斑，所以小块要纯白才算镂空
        if 面 >= 250 or (面 >= 40 and np.percentile(暗[块][标[块] == i], 80) >= 252):
            洞.append((i, 面, 块))
    for n, (i, _, _) in enumerate(洞):
        if n not in 留表.get(名, []):
            底 |= 标 == i
    for x, y, 亮 in 挖表.get(名, []):
        灰, _ = nd.label((暗 >= 亮) & ~底)
        assert 灰[y, x], f'{名} 的 ({x}, {y}) 没有那么亮'
        底 |= 灰 == 灰[y, x]
    if 名 in 擦表:
        圈 = Image.new('L', im.size)
        for 点们 in 擦表[名]:
            ImageDraw.Draw(圈).polygon([tuple(p) for p in 点们], fill=255)
        底 |= np.asarray(圈) > 0
    # 只留人：离主体远的零星脏点不要
    体, _ = nd.label(~底)
    大 = np.bincount(体.ravel())
    大[0] = 0
    底 |= 体 != 大.argmax()

    # 边上几个像素掺着白，按附近最深的颜色算出透明度，再把白去掉
    远 = nd.distance_transform_edt(~底)
    深 = nd.minimum_filter(暗, size=9)
    透 = np.where(底, 0.0, 1.0)
    沿 = (~底) & (远 <= 4)
    透[沿] = np.clip((255 - 暗[沿]) / np.maximum(255 - 深[沿], 24), 0, 1)
    # 碎发和头发之间夹的白缝：贴着外沿、不大、四周是深色头发的才算，衣领白帽不会中
    for x0, y0, x1, y1 in 发表.get(名, []):
        框 = np.zeros_like(底)
        框[y0:y1, x0:x1] = True
        缝, _ = nd.label(框 & ~底 & (暗 >= 205) & (np.ptp(a, axis=2) < 26))
        for i, 块 in enumerate(nd.find_objects(缝), 1):
            宽块 = tuple(slice(max(0, k.start - 12), k.stop + 12) for k in 块)
            这 = 缝[宽块] == i
            圈外 = nd.binary_dilation(这, iterations=9) & ~nd.binary_dilation(这, iterations=3) & ~底[宽块]
            if 这.sum() > 2500 or 远[宽块][这].min() > 14 or not 圈外.any() or np.percentile(暗[宽块][圈外], 40) > 130:
                continue
            近缝 = nd.binary_dilation(这, iterations=2) & ~底[宽块]
            透[宽块] = np.where(近缝, np.minimum(透[宽块], np.clip((250 - 暗[宽块]) / 170, 0, 1)), 透[宽块])
    # 下沿的淡彩晕开处，越白越透
    行 = np.where((~底).any(axis=1))[0]
    高 = 行[-1] - 行[0]
    尾 = np.clip((np.arange(a.shape[0]) - (行[-1] - 高 * 0.2)) / (高 * 0.06), 0, 1)[:, None]
    晕 = np.clip((255 - 暗) / 125, 0, 1)
    近 = np.clip(1 - 远 / 150, 0, 1) * 尾
    透 = np.where(底, 0, 透 * (1 - 近) + np.minimum(透, 晕) * 近)
    if 名 in 烟表:
        圈 = Image.new('L', im.size)
        ImageDraw.Draw(圈).polygon([tuple(p) for p in 烟表[名]], fill=255)
        淡 = nd.gaussian_filter(np.where(np.asarray(圈) > 0, np.where(底, 0, 0.42), 0), 5)
        透 = np.where(np.asarray(圈) > 0, 淡, 透)
    t = 透[..., None]
    色 = np.where(t > 0.02, np.clip((a - 255 * (1 - t)) / np.maximum(t, 0.02), 0, 255), 0)
    出 = Image.fromarray(np.dstack([色, 透 * 255]).round().astype(np.uint8))

    x0, y0, x1, y1 = Image.fromarray(((透 > 0.1) * 255).astype(np.uint8)).getbbox()
    留 = round((y1 - y0) * 0.012)
    出 = 出.crop((max(0, x0 - 留), max(0, y0 - 留), min(宽, x1 + 留), y1))
    # 预乘后再缩，免得边缘带出黑边白边
    p = np.asarray(出).astype(np.float32)
    p[..., :3] *= p[..., 3:] / 255
    w = round(出.width * 720 / 出.height)
    q = np.dstack([np.asarray(Image.fromarray(p[..., c]).resize((w, 720), Image.LANCZOS)) for c in range(4)])
    al = np.clip(q[..., 3:], 0, 255)
    rgb = np.where(al > 1, q[..., :3] * 255 / np.maximum(al, 1), 0)
    return Image.fromarray(np.dstack([np.clip(rgb, 0, 255), al]).round().astype(np.uint8)), im, 洞


def main():
    参 = sys.argv[1:]
    看 = None
    if 参 and 参[0] == '--kan':
        看, 参 = 参[1], 参[2:]
    for 名 in 参:
        图, 原, 洞 = 抠(名)
        if 看:
            os.makedirs(看, exist_ok=True)
            底 = Image.new('RGBA', 图.size, (74, 52, 38, 255))
            底.alpha_composite(图)
            底.convert('RGB').save(os.path.join(看, 名 + '-深底.png'))
            d = ImageDraw.Draw(原)
            for n, (_, 面, (ys, xs)) in enumerate(洞):
                d.rectangle([xs.start, ys.start, xs.stop, ys.stop], outline=(230, 0, 160), width=3)
                d.text((xs.start + 4, ys.start), str(n), fill=(230, 0, 160), font_size=34)
            原.save(os.path.join(看, 名 + '-白块.png'))
            print(名, 图.size, [(n, 面) for n, (_, 面, _) in enumerate(洞)], '留住', 留表.get(名, []))
        else:
            址 = os.path.join(PUB, 名.replace('__', '/') + '.webp')
            os.makedirs(os.path.dirname(址), exist_ok=True)
            图.save(址, 'WEBP', quality=90, method=6)
            print(址.split('public/')[1], 图.size, f'{os.path.getsize(址) // 1024} KB')


main()
