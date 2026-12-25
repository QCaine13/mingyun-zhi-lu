# 画 ../势力.png（欧洲）、../势力-东亚.png、../势力-美洲.png 和 ../势力-非洲.png：uv run --no-project --with pillow --with numpy python 世界/地图/画势力.py（字体用 macOS 自带的黑体）
# 名单在 ../势力名单.json。点越大，开局越兴旺；线从中心连到它的港。
import json, math
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageFont
处 = Path(__file__).parent
单 = {k: v for k, v in json.loads((处.parent / '势力名单.json').read_text('utf8')).items() if k != '说明'}
def 投(纬): return math.degrees(math.log(math.tan(math.pi / 4 + math.radians(纬) / 2)))
def 字(号): return ImageFont.truetype('/System/Library/Fonts/STHeiti Medium.ttc', 号)
墨 = (40, 34, 28)
def 画(名单, 题, 文件, 宽, 西, 东, 北, 南):
    比 = 宽 / (东 - 西); 高 = round((投(北) - 投(南)) * 比); 头 = 130
    源 = np.asarray(Image.open(处 / '海陆.png').convert('RGB'))[:, :, 0]; 格 = 源.shape[1] / 360
    纬们 = np.degrees(2 * np.arctan(np.exp(np.radians(投(北) - (np.arange(高) + .5) / 比))) - np.pi / 2)
    行 = ((90 - 纬们) * 格).astype(int); 列 = ((西 + 180 + (np.arange(宽) + .5) / 比) * 格).astype(int)
    图 = Image.fromarray(np.where((源[行][:, 列] < 128)[..., None], (233, 222, 196), (199, 217, 222)).astype('uint8'))
    总 = Image.new('RGB', (宽, 高 + 头), (250, 246, 235)); 总.paste(图, (0, 头)); 笔 = ImageDraw.Draw(总)
    def 点(经, 纬): return (经 - 西) * 比, 头 + (投(北) - 投(纬)) * 比
    def 写(x, y, r, 名, 边, 号, 色):
        dx, dy, 锚 = {'左': (-r - 10, 0, 'rm'), '右': (r + 10, 0, 'lm'), '下': (0, r + 8, 'mt'), '上': (0, -r - 8, 'mb')}[边]
        笔.text((x + dx, y + dy), 名, font=字(号), fill=色, anchor=锚, stroke_width=6, stroke_fill=(250, 246, 235))
    for v in 名单.values():
        a = 点(*v['中心'][1:3])
        for h in v['港']: 笔.line([a, 点(*h[1:3])], fill=v['颜色'], width=9)
    for 势, v in 名单.items():
        for i, h in enumerate(v['港']):
            x, y = 点(*h[1:3]); r = (22, 15, 15)[i]
            笔.ellipse((x - r, y - r, x + r, y + r), fill=v['颜色'] if h[4] != '新' else (255, 255, 255), outline=v['颜色'] if h[4] == '新' else 墨, width=6)
            写(x, y, r, h[0], h[3], (46, 38, 38)[i], 墨)
        名, 经, 纬, 边, 况 = v['中心']; x, y = 点(经, 纬); r = 36
        笔.ellipse((x - r, y - r, x + r, y + r), fill=v['颜色'] if 况 != '新' else (255, 255, 255), outline=墨 if 况 != '新' else v['颜色'], width=8)
        写(x, y, r, 名 if 名 == 势 else f'{名}（{势}）', 边, 54, v['颜色'])
    笔.text((40, 头 // 2), f'{题}：离中心越近，开局越兴旺      ● 已经能进   ○ 以后分批造', font=字(56), fill=墨, anchor='lm')
    总.resize((宽 // 2, 总.height // 2), Image.LANCZOS).save(处.parent / 文件, optimize=True)

画({k: v for k, v in 单.items() if v.get('图', '欧洲') == '欧洲'}, '欧洲各方势力', '势力.png', 3200, -21, 37, 62.5, 31)
画({k: v for k, v in 单.items() if v.get('图') == '东亚'}, '东亚各方势力', '势力-东亚.png', 2800, 110.5, 143.5, 42, 20.5)
画({k: v for k, v in 单.items() if v.get('图') == '美洲'}, '美洲各方势力', '势力-美洲.png', 2800, -110, -30, 50, -30)
画({k: v for k, v in 单.items() if v.get('图') == '非洲'}, '非洲各方势力', '势力-非洲.png', 2800, -20, 60, 41, -38)
