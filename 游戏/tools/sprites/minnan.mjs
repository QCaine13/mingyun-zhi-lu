// 从现有人物图衍生出 18 世纪闽南人的样子：剃发留辫、瓜皮帽、斗笠、凉帽、长衫、短褂、发髻。
// 动作和脸沿用原图，衣服按上身/下身/鞋三段换色，头饰和辫子逐帧画上去。
// 后面还有伦敦、阿勒颇和 18 座新城的人：新城的衣帽由一件件“件”拼起来，见 件 和 人(...)。
// 1700 年前后各地的穿着是凭一般知识画的，没有逐件查出处。
// 用法：node tools/sprites/minnan.mjs  → 写出 public/sprites/npc/{min,in,en,sy,nl,ib,it,ot,ar,mg,ba,mn,jp,wa,br,mx}-*.png/.json
import { readFileSync, writeFileSync } from 'node:fs';
import { deflateSync, crc32 } from 'node:zlib';
import { readPngRgba } from './png.ts';

const DIR = new URL('../../public/sprites/npc/', import.meta.url);
const hex = (s) => [1, 3, 5].map((i) => parseInt(s.slice(i, i + 2), 16));
const ramp = (...s) => s.map(hex);
const R = {
  hair: ramp('#0e0c10', '#1b181d', '#2c272c', '#443d40'),
  indigo: ramp('#141b2c', '#212f4a', '#33476a', '#4d668c', '#7389a8'),
  faded: ramp('#25303c', '#3b4c5c', '#5a6e7e', '#7f929c', '#a5b2b4'),
  hemp: ramp('#3f3528', '#66583f', '#8d7c5b', '#b2a27c', '#d0c39f'),
  brown: ramp('#21160f', '#38271a', '#543c28', '#735539', '#94724e'),
  black: ramp('#0d0d12', '#191a22', '#292b35', '#3f424d', '#5b5f69'),
  plum: ramp('#1d0f16', '#341a26', '#4f2938', '#6d3b4b', '#8e5662'),
  slate: ramp('#1c242e', '#303d4b', '#495a6b', '#68798a', '#8e9ca8'),
  jade: ramp('#142822', '#214238', '#346153', '#528271', '#7ca493'),
  rose: ramp('#3a161a', '#5e2529', '#87393a', '#ab5a52', '#ca8573'),
  red: ramp('#3a0f0c', '#651a14', '#93291c', '#b9432d', '#d56b48'),
  white: ramp('#4a4741', '#7b776d', '#a8a498', '#cbc7ba', '#e6e3d6'),
  shoe: ramp('#0d0c0e', '#17161a', '#24232a', '#35343c'),
  straw: ramp('#3a2a17', '#6b5029', '#96753d', '#bd9a55', '#d9bd78', '#ecd89a'),
  dark: ramp('#2e1a10', '#4c2d1c', '#6b432a', '#87593a', '#a3714c'),
  ochre: ramp('#3d220c', '#6e4014', '#a3651f', '#cc8c31', '#e6b45a'),
  wig: ramp('#3b332c', '#6b5d4e', '#968571', '#bcab95', '#d8cab6'),
  skin: ramp('#8d5a3c', '#b57a53', '#cf9869', '#e0b184'),
};
const GOLD = hex('#d9a83c'), REDS = hex('#c23a26');
const lum = (c) => (c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11) / 255;
const isSkin = ([r, g, b]) => r > 118 && r - g >= 30 && r - g <= 78 && r - b >= 50 && r - b <= 128 && g > b;
const at = (rp, v) => rp[Math.max(0, Math.min(rp.length - 1, Math.floor((v || 0) * rp.length)))];

// ---- 18 座新城用的衣帽件。每件是 (画笔, 参数) => 逐帧画上去；老的行不用它们，所以老图不变。----
Object.assign(R, {
  // 按肤色给单独的五级色带（深到浅），比乘一个系数清楚
  肤深: ramp('#2a1711', '#4a2c1f', '#69432f', '#875b40', '#a27453'),
  肤棕: ramp('#3c2218', '#603b28', '#84573b', '#a3704d', '#bd8b63'),
  肤铜: ramp('#4a2a1b', '#74482e', '#9b6743', '#ba8258', '#d19d70'),
  肤浅: ramp('#63402f', '#97684c', '#c08d68', '#daad85', '#ecc9a4'),
  cream: ramp('#5c4c37', '#8f7c5e', '#bba986', '#d9caa6', '#eee3c6'),
  linen: ramp('#5a5a5e', '#8e8e90', '#bcbbb8', '#dcdad2', '#f2efe6'),
  sage: ramp('#20281c', '#36432e', '#536446', '#768862', '#9dab86'),
  wine: ramp('#260c12', '#47161f', '#6b2430', '#8d3a42', '#ad5c5c'),
  teal: ramp('#0f2429', '#1b3d44', '#2b5c63', '#458087', '#71a5a8'),
  sogan: ramp('#24160f', '#42271a', '#643d25', '#885a36', '#ab7c50'),
  grey: ramp('#2b2a2c', '#4a484a', '#6c696a', '#908c8b', '#b5b0ac'),
  clog: ramp('#4a3218', '#7d5a2f', '#a88149', '#cba768'),
});
// 花纹：给出离中线、离头顶的距离，返回这一点用的色带
// 原图画皮肤只用这四色；橙黄的裤子围裙会混过 isSkin，认手时用它
const 肤四色 = new Set(['226,174,134', '202,142,102', '172,112,78', '136,84,58']);
const 真肤 = (c) => 肤四色.has(c.join());
const mod = (a, n) => ((Math.round(a) % n) + n) % n;
const 花 = {
  竖: (a, b, n = 5, w = 2) => (x) => (mod(x, n) < w ? b : a),
  横: (a, b, n = 6, w = 2) => (x, y) => (mod(y, n) < w ? b : a),
  格: (a, b, n = 5) => (x, y) => (mod(x, n) === 0 || mod(y, n) === 0 ? b : a),
  点: (a, b, n = 4) => (x, y) => (mod(y, n) === 0 && mod(x + (mod(y, n * 2) ? n >> 1 : 0), n) === 0 ? b : a),
  蜡染: (a, b, c) => (x, y) => (mod(x + y, 6) < 1 ? c : mod(x + y, 6) < 3 ? b : a),
  彩条: (...rs) => (x, y) => rs[mod(Math.floor((y + x * 0.5) / 2), rs.length)],
};
// 妇人原图脑后垂着一幅纱，换头饰前先收掉
const 去纱 = (p) => {
  for (let y = p.top + Math.round(9 * p.k); y < p.yh + 1; y++) for (let x = 0; x < W0; x++) {
    const c = p.get(x, y); if (!c) continue;
    const d = x - p.hx, i = (y - p.top) / p.k, e = Math.abs(d + 0.5), 下 = y >= p.yh - 2;
    if (p.dir === 'down') { if (i >= 13 && e > 6.2) p.wipe(x, y); else if (i >= 13 && e > 5.2 && !下) p.put(x, y, R.hair[0]); }
    else if (p.dir === 'up') { if (e > (i > 14 ? 6 : 8)) p.wipe(x, y); else if (!下 || e > 3) p.put(x, y, R.hair[e > (i > 14 ? 5 : 7) ? 0 : mod(x * 2 + y, 7) === 0 ? 3 : 1]); else p.put(x, y, p.肤[2]); }
    else if (d * p.side < -6) p.wipe(x, y); else if (d * p.side < -1 && !下) p.put(x, y, R.hair[d * p.side < -5 ? 0 : mod(x * 2 + y, 7) === 0 ? 3 : 1]);
  }
};
const 件 = {
  // —— 身上 ——
  // 把两条裤腿连成一幅：筒裙、纱笼、长袍下摆、和服。到 = 下沿在身高的几分之几
  skirt(p, { 料, 花纹, 从 = 0, 到 = 0.9, 正 = [7, 8], 侧 = [5, 6.5], 边, 清 }) {
    const y0 = p.yw + Math.round(从 * p.k), y1 = p.top + Math.round(p.tall * 到);
    let a = 99, b = -99;
    for (let y = p.top + Math.round(p.tall * 0.76); y <= y1; y++) { const s = p.span(y); if (s) { a = Math.min(a, s[0] - p.hx); b = Math.max(b, s[1] - p.hx); } }
    const [h0, h1] = (p.side ? 侧 : 正).map((v) => v * p.k);
    if (清) {
      const 近手 = (x, y) => { for (let v = -2; v <= 2; v++) for (let u = -2; u <= 2; u++) { const c = p.get(x + u, y + v); if (c && (真肤(c) || (isSkin(c) && y < p.top + p.tall * 0.62))) return true; } return false; };
      for (let y = y0; y <= p.top + p.tall * 0.93; y++) { const w = h0 + ((h1 - h0) * (y - y0)) / (y1 - y0); for (let x = 0; x < W0; x++) if (p.get(x, y) && Math.abs(x - p.hx) > w && !(y < p.top + p.tall * 0.74 && Math.abs(x - p.hx) < 16 && 近手(x, y))) p.wipe(x, y); }
      a = 0; b = 0; // 下沿跟着脚走，步子大裙子就张开
      for (let y = p.bot - 3; y <= p.bot; y++) { const s = p.span(y); if (s) { a = Math.min(a, s[0] - p.hx + 3); b = Math.max(b, s[1] - p.hx - 3); } }
    }
    a = Math.min(a, -h1); b = Math.max(b, h1);
    for (let y = y0; y <= y1; y++) {
      const f = (y - y0) / Math.max(1, y1 - y0), l = Math.round(p.hx - h0 + (a + h0) * f), r = Math.round(p.hx + h0 + (b - h0) * f);
      for (let x = l; x <= r; x++) {
        const c = p.get(x, y);
        if (c && 真肤(c) && y < p.top + p.tall * 0.72 && (p.side || Math.abs(x - p.hx) > 8 * p.k)) continue; // 手在裙子前面
        const u = (2 * (x - l)) / Math.max(1, r - l) - 1, rp = 花纹 ? 花纹(x - p.hx, y - p.top) : 料;
        p.put(x, y, x === l || x === r ? 料[0] : y === y1 ? at(边 ?? 料, 边 ? 0.75 : 0.25) : at(rp, 0.74 - u * 0.2 - (mod(x - l, 4) === 3 && f > 0.15 ? 0.2 : 0)));
      }
    }
  },
  collar(p, { 料 = R.linen, 宽 = 6, 深 = 3 }) {
    for (let i = 0; i <= 深; i++) for (let x = Math.round(p.hx - 宽 * p.k); x <= p.hx + 宽 * p.k; x++) {
      if (!p.get(x, p.yh + i) || (p.dir === 'down' && i > 1 && Math.abs(x - p.hx) < i - 0.5)) continue;
      p.put(x, p.yh + i, at(料, i === 深 ? 0.5 : 0.95 - ((x - p.hx) / 宽 / p.k + 1) * 0.12));
    }
  },
  // 不跟手臂摆动的斗篷：正面露一条前襟，背面整幅
  cape(p, { 料 = R.black, 到 = 0.8, 开 = 4.5, 里 }) {
    const y1 = p.top + Math.round(p.tall * 到);
    for (let y = p.yh; y <= y1; y++) {
      const f = (y - p.yh) / (y1 - p.yh), wd = Math.min(11.5, 6 + (y - p.yh) * 1.6 / p.k + f * 1.5) * p.k + f * 1.2;
      let l = Math.round(p.hx - wd), r = Math.round(p.hx + wd);
      if (p.side) { const back = Math.min(wd, 7 * p.k + f * 3); [l, r] = p.side > 0 ? [Math.round(p.hx - back), Math.round(p.hx + 2 * p.k)] : [Math.round(p.hx - 2 * p.k), Math.round(p.hx + back)]; }
      for (let x = l; x <= r; x++) {
        if (p.dir === 'down' && Math.abs(x - p.hx) < (开 + f * 2) * p.k) continue;
        const u = (x - p.hx) / wd, rim = p.dir === 'down' && Math.abs(x - p.hx) < (开 + f * 2) * p.k + 1;
        p.put(x, y, x === l || x === r || y === y1 ? 料[0] : rim ? at(里 ?? 料, 0.75) : at(料, 0.62 - u * 0.22 - (mod(x - p.hx, 4) === 1 ? 0.2 : 0)));
      }
    }
  },
  // 披在两肩的一块布：披肩、披巾、斗篷毯
  shawl(p, { 料, 花纹, 深 = 9, 开 = 0.4, 穗 }) {
    const d = Math.round(深 * p.k);
    for (let i = -1; i <= d; i++) {
      const y = p.yh + i, s = p.span(y);
      if (!s) continue;
      const l = i > 1 ? s[0] - 1 : s[0], r = i > 1 ? s[1] + 1 : s[1], wd = Math.max(1, (r - l) / 2);
      for (let x = l; x <= r; x++) {
        if (p.dir === 'down' && Math.abs(x - p.hx) < (d - i) * 开) continue;
        const u = (x - (l + r) / 2) / wd;
        p.put(x, y, (x === l || x === r) && i > 0 ? 料[0] : i === d ? (穗 ? at(穗, mod(x, 2) ? 0.9 : 0.2) : 料[0]) : at(花纹 ? 花纹(x - p.hx, y - p.top) : 料, 0.82 - u * 0.2 - (mod(x - p.hx + i, 5) === 0 ? 0.14 : 0)));
      }
    }
  },
  // 搭在左肩、斜过胸口的长布（纱丽的搭头、西非的大幅布），右肩露着
  drape(p, { 料, 花纹, 到 = 0.66, 起 = 2, 边, 窄 }) {
    const y1 = p.top + Math.round(p.tall * 到);
    for (let y = p.yh - 1; y <= y1; y++) for (let x = 0; x < W0; x++) {
      const c = p.get(x, y);
      if (!c) continue;
      const i = (y - p.yh) / p.k, d = (x - p.hx) / p.k;
      const 量 = p.dir === 'down' ? d - (起 - i) : p.dir === 'up' ? -d - (起 - i) : p.dir === 'left' ? 9 : i - 6 + d * 0.4;
      if (量 < 0 || (窄 && (p.side ? Math.abs(d - i * 0.1) > 窄 / 2 : 量 > 窄)) || (isSkin(c) && y > p.top + p.tall * 0.5)) continue;
      if (lum(c) < 0.05 && !p.get(x - 1, y) !== !p.get(x + 1, y)) continue; // 留住外轮廓
      p.put(x, y, 量 < 1.2 ? at(边 ?? 料, 边 ? 0.8 : 0.2) : at(花纹 ? 花纹(x - p.hx, y - p.top) : 料, 0.78 - d * 0.018 - (mod(x + y, 6) === 0 ? 0.18 : 0)));
    }
  },
  apron(p, { 料 = R.linen, 宽 = 5.5, 到 = 0.88 }) {
    if (p.dir === 'up') { for (let i = 0; i < 5; i++) for (const s of [-1, 1]) p.put(p.hx + s * (1 + (i >> 1)), p.yw + i, at(料, 0.8)); return; }
    const y1 = p.top + Math.round(p.tall * 到);
    for (let y = p.yw; y <= y1; y++) for (let x = Math.round(p.hx - 宽 * p.k - (y - p.yw) * 0.08); x <= p.hx + 宽 * p.k + (y - p.yw) * 0.08; x++) {
      const c = p.get(x, y), d = x - p.hx;
      if (!c || (p.side && d * p.side < 0) || (isSkin(c) && y < p.top + p.tall * 0.72)) continue;
      p.put(x, y, y === y1 ? at(料, 0.3) : at(料, 0.92 - (d / 宽 + 1) * 0.1 - (mod(d, 4) === 2 ? 0.2 : 0)));
    }
  },
  // 武士肩衣：两肩挑出去的硬布
  kataginu(p, { 料 }) {
    for (let i = 0; i < 4; i++) { const wd = p.side ? 6 : 11.5 - Math.abs(i - 1) * 0.8; for (let x = Math.round(p.hx - wd); x <= p.hx + wd; x++) { const d = Math.abs(x - p.hx); if (d > (p.dir === 'down' ? 3 : 0)) p.put(x, p.yh + i, d > wd - 1 || i === 3 ? 料[0] : at(料, 0.8 - i * 0.1 - (mod(x, 3) === 0 ? 0.15 : 0))); } }
    if (p.dir === 'down') for (let y = p.yh + 4; y < p.yw - 2; y++) for (const s of [-1, 1]) for (let j = 0; j < 3; j++) p.put(p.hx + s * (3 + j - Math.min(1, (y - p.yh) >> 3)), y, at(料, j === 0 ? 0.9 : 0.55));
  },
  // 交领：两道边在胸前交叉
  lapel(p, { 料 = R.linen }) {
    if (p.dir !== 'down') { for (let x = p.hx - 4; x <= p.hx + 4; x++) if (p.get(x, p.yh)) p.put(x, p.yh, at(料, 0.7)); return; }
    for (let i = 0; i < 9 * p.k; i++) { const w = Math.max(0, 4 - i * 0.5); for (const s of [-1, 1]) { if (s > 0 && i > 8) continue; const x = Math.round(p.hx + (i < 8 ? s * w : i - 7)); p.put(x, p.yh + i, at(料, s < 0 ? 0.95 : 0.7)); } }
  },
  obi(p, { 料, 高 = 4 }) {
    for (let y = p.yw - 高; y < p.yw; y++) for (let x = Math.round(p.hx - (p.side ? 5 : 6.5) * p.k); x <= p.hx + (p.side ? 5 : 6.5) * p.k; x++) if (p.get(x, y) && !(isSkin(p.get(x, y)) && p.side)) p.put(x, y, at(料, 0.8 - (y - p.yw + 高) * 0.08 - (x - p.hx) * 0.02));
    if (p.dir === 'up' && 高 > 4) for (let y = -6; y < 2; y++) for (let x = -3; x <= 3; x++) p.put(p.hx + x, p.yw + y, Math.abs(x) === 3 || y === -6 || y === 1 ? 料[0] : at(料, 0.85 - (x + 3) * 0.06));
  },
  // 腰后斜插的两把刀
  swords(p) {
    const s = p.side || 1, y0 = p.yw - 3;
    if (p.dir === 'up') { for (let i = 0; i < 13; i++) { p.put(p.hx - 4 - i, y0 + 1 + (i >> 1), R.black[i > 11 ? 0 : 2]); p.put(p.hx - 4 - i, y0 + 2 + (i >> 1), R.black[0]); } return; }
    const 刀 = (x, y, 柄, 鞘, d) => { for (let i = 0; i < 柄; i++) { p.put(x + d * i, y - (i >> 1), i % 2 ? R.linen[3] : R.indigo[1]); p.put(x + d * i, y + 1 - (i >> 1), R.black[0]); } p.put(x - d, y, GOLD); p.put(x - d, y + 1, GOLD); p.put(x - d, y - 1, GOLD); for (let i = 2; i < 鞘; i++) { p.put(x - d * i, y + (i >> 1), R.wine[i % 5 === 0 ? 3 : 2]); p.put(x - d * i, y + 1 + (i >> 1), R.black[0]); } };
    if (p.side) { 刀(p.hx + s * 4, y0, 5, 15, s); 刀(p.hx + s * 4, y0 + 4, 3, 9, s); }
    else { 刀(p.hx + 4, y0 + 1, 5, 2, -1); 刀(p.hx + 5, y0 + 4, 3, 2, -1); for (let i = 0; i < 9; i++) { p.put(p.hx + 6 + i, y0 + 2 + (i >> 1), R.wine[2]); p.put(p.hx + 6 + i, y0 + 3 + (i >> 1), R.black[0]); } }
  },
  // 腰前的弯刀（jambiya）：金鞘往上钩
  jambiya(p) {
    if (p.dir === 'up') return;
    const s = p.side || 1, x = p.side ? p.hx + s * 4 : p.hx, y = p.yw - 4;
    for (const [a, b, c] of [[0, 0, 'h'], [0, 1, 'h'], [0, 2, 'g'], [0, 3, 'g'], [0, 4, 'g'], [1, 5, 'g'], [2, 6, 'g'], [3, 6, 'g'], [4, 5, 'g'], [4, 4, 'l'], [-1, 0, 'h'], [1, 0, 'h'], [1, 3, 'l'], [1, 4, 'l'], [2, 5, 'l'], [-1, 3, 'd'], [-1, 4, 'd'], [0, 5, 'd'], [1, 6, 'd'], [2, 7, 'd'], [3, 7, 'd']]) p.put(x + a * s, y + b, c === 'h' ? R.sogan[1] : c === 'g' ? GOLD : c === 'l' ? hex('#f3d37a') : R.black[0]);
  },
  // 腰侧挎的弯刀
  sabre(p) {
    const s = p.dir === 'down' ? 1 : p.dir === 'up' ? -1 : -p.side, x0 = p.hx + s * (p.side ? 1 : 6), y = p.yw - 2;
    for (let i = -2; i < 13; i++) { const x = Math.round(x0 + s * (i * 0.55 + (i > 7 ? (i - 7) * 0.5 : 0))); p.put(x, y + i, i < 0 ? GOLD : i === 0 ? R.black[0] : R.wine[i % 4 === 0 ? 3 : 2]); p.put(x + s, y + i, i < 0 ? R.ochre[2] : i === 12 ? GOLD : R.black[0]); }
  },
  beads(p, { 色 = GOLD }) { if (p.dir === 'down') for (let i = -5; i <= 5; i++) p.put(p.hx + i, p.yh + 5 - Math.round((i * i) / 6), mod(i, 2) ? 色 : R.ochre[2]); },
  cross(p) { if (p.dir === 'down') { for (let i = 0; i < 5; i++) p.put(p.hx, p.yh + 5 + i, GOLD); p.put(p.hx - 1, p.yh + 6, GOLD); p.put(p.hx + 1, p.yh + 6, GOLD); } },
  // 肩上搭的布巾
  towel(p, { 料 = R.linen }) { if (p.dir === 'left') return; const s = p.dir === 'up' ? -1 : 1, x = p.hx + (p.side ? -2 : 5 * s); for (let y = p.yh - 1; y < p.yh + 9 * p.k; y++) for (let j = 0; j < 3; j++) if (p.get(x + j * s, y)) p.put(x + j * s, y, at(料, 0.9 - j * 0.15 - (mod(y, 4) === 0 ? 0.2 : 0))); },
  // —— 头上 ——
  // 收掉原图帽子和发梢多出来的边
  trim(p, { 宽 = 8, 到 = 17 } = {}) {
    for (let y = p.top; y < p.top + 到 * p.k; y++) for (let x = 0; x < W0; x++) if (p.get(x, y)) { const d = Math.abs(x - p.hx); if (d > 宽 * p.k + 0.5) p.wipe(x, y); else if (d > 宽 * p.k - 0.5 && !isSkin(p.get(x, y))) p.put(x, y, R.hair[0]); }
  },
  // 络腮胡：两鬓往下，嘴唇露一点
  beard(p, { 料 = R.hair, 长 = 2 }) {
    if (p.dir === 'up') return;
    const t = p.top, y1 = p.yh + 长;
    for (let y = t + Math.round(13 * p.k); y <= y1; y++) for (let x = p.hx - 8; x <= p.hx + 8; x++) {
      const i = (y - t) / p.k, d = p.side ? (x - p.hx) * p.side : Math.abs(x - p.hx + 0.5), 尖 = Math.max(0, y - p.yh + 1) * 1.1;
      if (!p.get(x, y)) continue;
      if (p.side ? d < (i < 15.5 ? -1 : 0) + 尖 * 0.4 || d > (i < 15.5 ? 1 : 6 - 尖) : d > 5.6 - 尖 || (i < 15.5 && d < 4) || (i >= 15.5 && i < 17.5 && d < 2)) continue;
      p.put(x, y, at(料, 0.55 - (mod(x - p.hx, 3) === 0 ? 0.2 : 0) - (y === y1 ? 0.2 : 0)));
    }
  },
  // 白面具（威尼斯的 bauta）：只盖脸，眼睛留着
  // 白面具（威尼斯的 bauta）：额到上唇一整片，下沿往前撅
  // 白面具（威尼斯的 bauta）：额到上唇一整片，下沿往前撅
  mask(p) {
    if (p.dir === 'up') return;
    if (p.side) for (let y = p.top + 7; y < p.yh + 2; y++) for (let x = 0; x < W0; x++) if (p.get(x, y) && (x - p.hx) * p.side > 5) p.wipe(x, y); // 鼻尖收进面具里
    const s = p.side, 眼 = p.top + Math.round(12 * p.k);
    for (let y = p.top + 7; y <= p.yh - 1; y++) for (let d = -7; d <= 9; d++) {
      const 下 = p.yh - 1 - y, a = 下 < 4 ? 6.4 : 5.4, e = Math.abs(d + 0.5);
      if (s ? d < 0 || d > (下 < 4 ? 8 : 6) : e > a) continue;
      const c = y === 眼 && (s ? d === 4 || d === 5 : e > 1.6 && e < 4) ? R.black[0] : y === 眼 - 2 && (s ? d > 2 && d < 6 : e > 1.6 && e < 4.6) ? R.linen[2] : 下 === 0 || (s ? d === 0 : d === 5) ? R.linen[1] : 下 === 4 && (s ? d > 3 : e > 3) ? R.linen[2] : !s && d === 0 && y > 眼 && 下 > 2 ? R.linen[2] : R.linen[4];
      p.put(p.hx + (s || 1) * d, y, c);
    }
  },
  // 宽檐帽 / 草帽：平檐加圆顶
  hat(p, { 料 = R.black, 檐 = 13, 高 = 4, 深 = 7, 带, 翘 = 0, 尖 = 0.75, 羽 }) {
    const y1 = p.top + Math.round(深 * p.k), cr = p.hh * 0.86, wd = 檐 * p.k;
    for (let y = p.top; y < y1; y++) for (let x = 0; x < W0; x++) if (Math.abs(x - p.hx) > cr) p.wipe(x, y);
    for (let y = p.top - 高; y < y1; y++) {
      const f = (y - p.top + 高) / (y1 - p.top + 高), w = cr * (f < 0.12 ? 尖 * 0.86 : f < 0.28 ? 尖 + (1 - 尖) * 0.5 : 1);
      for (let x = Math.round(p.hx - w); x <= Math.round(p.hx + w); x++) { const u = (x - p.hx) / w; p.put(x, y, Math.abs(x - p.hx) > w - 0.8 || y === p.top - 高 ? 料[0] : 带 && y >= y1 - 3 ? at(带, 0.75 - u * 0.2) : at(料, 0.72 - u * 0.22 - (料 === R.straw && mod(y, 3) === 0 ? 0.18 : 0))); }
    }
    for (let x = Math.round(p.hx - wd); x <= Math.round(p.hx + wd); x++) {
      const u = (x - p.hx) / wd, t = Math.abs(u) > 0.93 ? 0 : 1, y = y1 - Math.round(翘 * u * u);
      for (let j = -t; j <= t; j++) p.put(x, y + j, j === t || Math.abs(u) > 0.93 ? 料[0] : at(料, 0.78 - u * 0.18 + (j < 0 ? 0.1 : -0.1)));
    }
    if (羽) for (let i = 0; i < 9; i++) for (let j = 0; j < 3; j++) p.put(p.hx + (p.side || 1) * -(3 + i) , y1 - 4 - Math.round(3 * Math.sin(i / 2.6)) + j, at(羽, 0.95 - j * 0.25));
  },
  // 紧包头的布：圆顶，可带结
  kerchief(p, { 料, 花纹, 深 = 8, 结, 高 = 2, 宽 = 0.4 }) {
    const w0 = p.hh + 宽 - 0.4, y1 = p.top + Math.round(深 * p.k);
    for (let y = p.top - 高; y <= y1; y++) {
      const f = (y - p.top + 高) / (y1 - p.top + 高), w = w0 * (Math.sqrt(Math.max(0.12, 1 - Math.max(0, 1 - f / 0.72) ** 2)) - (f > 0.86 ? 0.05 : 0));
      for (let x = Math.round(p.hx - w); x <= Math.round(p.hx + w); x++) { const u = (x - p.hx) / w; p.put(x, y, Math.abs(x - p.hx) > w - 0.8 || y === p.top - 高 ? 料[0] : y === y1 ? 料[1] : at(花纹 ? 花纹(x - p.hx, y - p.top) : 料, 0.86 - (u + 1) * 0.16 - (mod(y * 2 + x * (p.side || 1), 7) === 0 ? 0.2 : 0))); }
    }
    const 点 = (x, y, w, h) => { for (let a = 0; a < w; a++) for (let b = 0; b < h; b++) p.put(x + a, y + b, a === 0 || b === h - 1 ? 料[0] : at(料, 0.85 - b * 0.1)); };
    if (结 === '后') { if (p.side) { 点(p.hx - p.side * (Math.round(p.hh) + 1) - 1, y1 - 3, 3, 3); 点(p.hx - p.side * (Math.round(p.hh) + 1) - 1, y1, 2, 5); } else if (p.dir === 'up') { 点(p.hx - 2, y1 - 2, 4, 3); 点(p.hx - 3, y1 + 1, 2, 5); 点(p.hx + 2, y1 + 1, 2, 4); } }
    if (结 === '前' && p.dir !== 'up') { const x = p.side ? p.hx + p.side * (Math.round(p.hh) - 1) - 1 : p.hx - 2; 点(x, p.top, 4, 4); 点(x - 1, p.top - 2, 2, 3); 点(x + 3, p.top - 3, 2, 3); }
    if (结 === '顶') for (let y = -6; y <= 0; y++) for (let x = -7; x <= 7; x++) { const e = Math.hypot(x / 6.6, (y + 2.4) / 3.4); if (e <= 1) p.put(p.hx + x, p.top + y, e > 0.8 ? 料[0] : at(花纹 ? 花纹(x, y) : 料, 0.9 - (x + 6) * 0.03 - (Math.abs(x + y * 0.6) < 0.8 ? 0.35 : 0))); }
  },
  // 白亚麻软帽：贴着两颊垂到下巴，前沿微微翻起
  coif(p, { 料 = R.linen, 翼 = 1.5, 短 = 4 }) {
    const y1 = p.yh - 短;
    for (let y = p.top - 1; y <= y1; y++) {
      const f = (y - p.top + 1) / (y1 - p.top + 1), w = (p.hh + 0.8) * Math.sqrt(Math.max(0.1, 1 - Math.max(0, 1 - f / 0.45) ** 2)) + (f > 0.55 ? (f - 0.55) * 翼 * 3 : 0);
      for (let x = Math.round(p.hx - w); x <= Math.round(p.hx + w); x++) {
        const d = x - p.hx, 脸 = y > p.top + 6 * p.k && (p.side ? d * p.side > 0.5 : p.dir === 'down' && Math.abs(d) < p.hh * 0.7);
        if (脸) continue;
        p.put(x, y, Math.abs(d) > w - 0.8 || y === p.top - 1 || y === y1 ? 料[1] : at(料, 0.95 - (d / w + 1) * 0.13 - (p.dir === 'up' && mod(d, 4) === 0 && f > 0.4 ? 0.2 : 0)));
      }
    }
  },
  // 耶尼切里的高白毡帽：正面高高立着，折过去垂在背后
  bork(p, { 料 = R.linen }) {
    const y0 = p.top - 7, y1 = p.top + Math.round(7 * p.k), w = p.hh * 0.78;
    for (let y = p.top; y < y1; y++) for (let x = 0; x < W0; x++) if (Math.abs(x - p.hx) > w + 0.6) p.wipe(x, y);
    const 块 = (a, b, y, i, 尾) => { for (let x = a; x <= b; x++) p.put(x, y, x === a || x === b || i === 0 || 尾 ? 料[1] : at(料, 0.95 - ((x - a) / Math.max(1, b - a)) * 0.3)); };
    for (let y = y0; y <= y1; y++) 块(Math.round(p.hx - w + (y === y0 ? 1.5 : 0)), Math.round(p.hx + w - (y === y0 ? 1.5 : 0)), y, y - y0);
    if (p.side) for (let y = y0 + 1; y <= p.yh + 5; y++) { const i = y - y0, o = p.hx - p.side * (w + Math.min(4, i * 0.8)), a = Math.round(Math.min(o, o + p.side * 5)), b = Math.round(Math.max(o, o + p.side * 5)); 块(a, b, y, i, y === p.yh + 5); }
    if (p.dir === 'up') for (let y = y0 + 1; y <= p.yh + 6; y++) 块(Math.round(p.hx - w - 0.6), Math.round(p.hx + w + 0.6), y, y - y0, y === p.yh + 6);
    if (p.dir !== 'up') { for (let y = y1 - 2; y <= y1; y++) for (let x = Math.round(p.hx - w - 0.6); x <= p.hx + w + 0.6; x++) p.put(x, y, y === y1 - 1 && mod(x, 3) === 0 ? hex('#f3d37a') : y === y1 ? R.ochre[1] : GOLD); }
    if (p.dir === 'down') for (let y = y0 + 3; y < y1 - 2; y++) p.put(p.hx, y, y === y0 + 3 ? hex('#f3d37a') : GOLD); // 帽前插勺的金筒
  },
  // 高筒帽：帕西人的硬帽、毡帽
  toque(p, { 料 = R.black, 高 = 5, 深 = 6, 收 = 0.8, 点: 斑 }) {
    const y0 = p.top - 高, y1 = p.top + Math.round(深 * p.k);
    for (let y = p.top; y < y1; y++) for (let x = 0; x < W0; x++) if (Math.abs(x - p.hx) > p.hh) p.wipe(x, y);
    for (let y = y0; y <= y1; y++) { const f = (y - y0) / (y1 - y0), w = p.hh * (收 + (0.98 - 收) * f), o = p.side ? -p.side * (1 - f) * 2 : 0; for (let x = Math.round(p.hx + o - w); x <= Math.round(p.hx + o + w); x++) { const u = (x - p.hx - o) / w; p.put(x, y, Math.abs(x - p.hx - o) > w - 0.8 || y === y0 || y === y1 ? 料[0] : 斑 && mod(x + y * 2, 5) === 0 ? 斑[3] : at(料, 0.75 - u * 0.25)); } }
  },
  // 月代头：额顶剃光，髻折向前
  chonmage(p, { 肤 }) {
    const half = p.hh - 0.2;
    for (let y = p.top; y <= p.top + 17 * p.k; y++) for (let x = 0; x < W0; x++) {
      if (!p.get(x, y)) continue;
      const d = x - p.hx, i = (y - p.top) / p.k, e = Math.hypot(d / (half + 0.3), Math.min(0, i - 9) / 9);
      if (e > 1.02 && (i < 9 || !isSkin(p.get(x, y)))) { p.wipe(x, y); continue; }
      if (i > 9.5) continue;
      if (e > 0.88) { p.put(x, y, i < 5 && p.dir !== 'up' ? 肤[0] : R.hair[0]); continue; }
      const 剃 = p.dir === 'down' ? Math.abs(d) < half - 3 - Math.max(0, i - 6) * 0.3 : p.side ? d * p.side > 1 || i < 3.5 : i < 2.5;
      if (剃) { if (i < 9 || !isSkin(p.get(x, y))) p.put(x, y, at(肤, 0.86 - d / half * 0.1 - (i > 7.5 ? 0.2 : 0))); } else p.put(x, y, R.hair[mod(x + y, 5) === 0 ? 2 : 1]);
    }
    if (p.side) { const s = p.side; for (let i = -6; i <= 2; i++) { p.put(p.hx + s * i, p.top - 1, R.hair[1]); p.put(p.hx + s * i, p.top - 2, R.hair[i === -3 ? 0 : 2]); } for (const j of [0, 1, 2]) { p.put(p.hx - s * 6, p.top + j, R.hair[1]); p.put(p.hx - s * 7, p.top + j - 1, R.hair[0]); } p.put(p.hx - s * 4, p.top - 1, R.linen[4]); p.put(p.hx - s * 4, p.top - 2, R.linen[4]); }
    else { const n = p.dir === 'up' ? 7 : 4; for (let i = -1; i < n; i++) for (let a = -1; a <= 1; a++) p.put(p.hx + a, p.top + i, i === (p.dir === 'up' ? 4 : -9) ? R.linen[4] : R.hair[a === -1 ? 2 : i === -1 ? 0 : 1]); }
  },
  // 盘起的发：两鬓张开，顶上一个髻，插梳和簪
  nihongami(p, { 花色 = REDS, 结 = 1 }) {
    for (let y = p.top; y < p.top + 20 * p.k; y++) for (let x = 0; x < W0; x++) if (p.get(x, y) && !isSkin(p.get(x, y)) && Math.abs(x - p.hx) > p.hh - 1.5 && y < p.yh + 1) p.wipe(x, y); // 原图脑后的纱
    去纱(p);
    const 圆 = (cx, cy, rx, ry) => { for (let y = Math.floor(cy - ry); y <= cy + ry; y++) for (let x = Math.floor(cx - rx); x <= cx + rx; x++) { const e = Math.hypot((x - cx) / (rx + 0.3), (y - cy) / (ry + 0.3)); if (e <= 1) p.put(x, y, e > 0.78 ? R.hair[0] : R.hair[mod(x + y * 2, 6) === 0 ? 3 : x < cx ? 2 : 1]); } };
    const t = p.top, k = p.k;
    if (p.dir === 'down') { 圆(p.hx - 7 * k, t + 9 * k, 3, 4); 圆(p.hx + 7 * k, t + 9 * k, 3, 4); 圆(p.hx, t + 3 * k, 8.4 * k, 4); 圆(p.hx, t - 2, 4.5, 3); }
    else if (p.dir === 'up') { 圆(p.hx, t + 7 * k, 9.4 * k, 7.5 * k); 圆(p.hx, t + 14 * k, 4, 4); 圆(p.hx, t - 1, 4.5, 3); }
    else { const s = p.side; 圆(p.hx - s * 3, t + 6 * k, 6.5 * k, 6.5 * k); 圆(p.hx + s * 1, t + 3 * k, 7 * k, 3.5); 圆(p.hx - s * 6, t + 13 * k, 3.5, 3); 圆(p.hx - s * 2, t - 2, 4.5, 3); }
    const bx = p.side ? p.hx + p.side * 3 : p.hx;
    if (p.dir !== 'up') { for (let i = -2; i <= 2; i++) p.put(bx + i, t + 1, GOLD); const s = p.side ? p.side : 1; for (const [a, b] of [[5, 2], [6, 2], [5, 3], [6, 1], [7, 2]]) p.put(p.hx + s * (p.side ? a - 4 : a), t + b + (p.side ? 3 : 0), 花色); }
    for (let i = -7; i <= 7; i++) if (Math.abs(i) > 4) p.put(p.hx + i, t - 2, GOLD); // 横插的簪
  },
  // 两条长辫，辫梢扎彩绳
  braids(p, { 长 = 14, 绳 = REDS }) {
    const L = Math.round(长 * p.k);
    for (const s of p.side ? [0] : [-1, 1]) for (let i = 0; i < L; i++) { const x = p.side ? p.hx - p.side * 3 : p.hx + s * Math.round(p.dir === 'up' ? 3 : 6 * p.k), y = p.yh - 2 + i, c = i > L - 4 ? 绳 : R.hair[mod(i, 3) === 0 ? 3 : 1]; p.put(x, y, c); p.put(x + 1, y, i > L - 4 ? 绳 : R.hair[mod(i, 3) === 0 ? 2 : 0]); }
  },
  // 头顶的篮子，里头是果子或布
  basket(p, { 果 = [R.ochre, R.red, R.sage], 宽 = 9 }) {
    for (let y = -7; y <= 0; y++) { const w = y < -3 ? 宽 - 2 - (-4 - y) * 1.4 : 宽 - (y + 3) * 0.7; for (let x = Math.round(p.hx - w); x <= p.hx + w; x++) { const u = (x - p.hx) / w; p.put(x, p.top + y, y < -3 ? (Math.abs(x - p.hx) > w - 0.8 ? R.brown[0] : at(果[mod(Math.floor((x - p.hx + (y & 1)) / 3), 果.length)], 0.85 - mod(x, 3) * 0.2)) : Math.abs(x - p.hx) > w - 0.8 || y === 0 ? R.straw[0] : at(R.straw, (mod(x + y, 2) ? 0.75 : 0.5) - u * 0.15 + (y === -3 ? 0.15 : 0))); } }
  },
  circlet(p) { for (let x = Math.round(p.hx - p.hh + 0.6); x <= p.hx + p.hh - 0.6; x++) for (let j = 0; j < 2; j++) if (p.get(x, p.top + 5 + j)) p.put(x, p.top + 5 + j, mod(x, 3) === j ? hex('#f3d37a') : GOLD); },
};
const W0 = 64; // 人物图每格宽
Object.assign(件, {
  // 光着的上身：原图衬衣背心的花纹收成平顺的皮肤
  bare(p, { 料 }) {
    for (let y = p.yh; y < p.yw + 1; y++) { const s = p.span(y); if (!s) continue; for (let x = s[0]; x <= s[1]; x++) { const c = p.get(x, y); if (!c || lum(c) < 0.12 || (isSkin(c) && y > p.top + p.tall * 0.47)) continue; const u = (x - (s[0] + s[1]) / 2) / Math.max(1, (s[1] - s[0]) / 2), i = (y - p.yh) / p.k; let v = 0.72 - u * 0.2; if (p.dir === 'down' && i > 4 && i < 6 && Math.abs(x - p.hx) > 1 && Math.abs(x - p.hx) < 6) v -= 0.18; if (p.dir !== 'down' || i > 6) if (x === p.hx && !p.side) v -= 0.2; if (i < 1.2) v -= 0.2; p.put(x, y, at(料, v)); } }
  },
  // 裹到腋下的布裙上半截
  wrapdress(p, { 料, 花纹 }) {
    for (let y = p.yh + Math.round(5 * p.k); y <= p.yw; y++) for (let x = Math.round(p.hx - (p.side ? 5.5 : 6.5) * p.k); x <= p.hx + (p.side ? 5.5 : 6.5) * p.k; x++) { const c = p.get(x, y); if (!c) continue; const u = (x - p.hx) / 6.5; p.put(x, y, y === p.yh + Math.round(5 * p.k) ? 料[4] : Math.abs(u) > 0.93 ? 料[0] : at(花纹 ? 花纹(x - p.hx, y - p.top) : 料, 0.72 - u * 0.2)); }
  },
  // 贴头的短卷发
  crop(p, { 料 = R.hair } = {}) {
    for (let y = p.top; y < p.top + 15 * p.k; y++) for (let x = 0; x < W0; x++) { const c = p.get(x, y); if (!c) continue; const d = x - p.hx, i = (y - p.top) / p.k, e = Math.hypot(d / (p.hh - 0.3), Math.min(0, i - 9) / 8.4); if (e > 1.02 && (!isSkin(c) || i < 9)) { p.wipe(x, y); continue; } const 额 = i > 5.5 && (p.dir === 'down' ? Math.abs(d) < p.hh * 0.72 - Math.max(0, 7 - i) : p.side ? d * p.side > 2 : false); if (额) { if (i < 9.5) p.put(x, y, p.肤[i < 6.8 ? 2 : 3]); continue; } if (!isSkin(c) || i < 9.5) if (!(p.dir === 'down' && i >= 9.5)) p.put(x, y, e > 0.88 ? 料[0] : 料[mod(x * 2 + y * 3, 5) === 0 ? 3 : mod(x + y, 2) ? 2 : 1]); }
  },
  headband(p, { 料, 发 }) { if (发) 件.crop(p); for (let x = Math.round(p.hx - p.hh + 0.4); x <= p.hx + p.hh - 0.4; x++) for (let j = 0; j < 3; j++) if (p.cur(x, p.top + 4 + j)) p.put(x, p.top + 4 + j, at(料, j === 2 ? 0.3 : 0.9 - ((x - p.hx) / p.hh + 1) * 0.12)); if (p.side) for (let j = 0; j < 4; j++) p.put(p.hx - p.side * (Math.round(p.hh) + (j >> 1)), p.top + 5 + j, 料[j ? 2 : 3]); },
  // 中分梳平的头发，去掉原图脑后的纱
  // 梳平的头发，去掉原图脑后的纱；分 = 中分线的颜色
  sleek(p, { 分 } = {}) {
    for (let y = p.top; y < p.yh; y++) for (let x = 0; x < W0; x++) { const c = p.get(x, y); if (!c || isSkin(c)) continue; const d = x - p.hx, i = (y - p.top) / p.k; if (Math.abs(d) > p.hh - 0.5) { p.wipe(x, y); continue; } if ((p.dir === 'down' && i > 10) || (p.side && d * p.side > 1 && i > 8)) continue; p.put(x, y, Math.abs(d) > p.hh - 1.5 || i < 1 ? R.hair[0] : 分 && d === 0 && !p.side && i < 6 ? 分 : R.hair[mod(d * 2 + y, 7) === 0 ? 3 : 1]); }
    去纱(p);
  },
  // 发髻：低 = 垂在脑后，否则盘在头顶
  topknot(p, { 料 = R.hair, 低, 带, 花: 朵 = GOLD }) {
    for (let y = p.top; y < p.yh + 1; y++) for (let x = 0; x < W0; x++) { const c = p.get(x, y); if (c && !isSkin(c) && Math.abs(x - p.hx) > p.hh - 0.5) p.wipe(x, y); }
    去纱(p);
    const cy = 低 ? p.top + 11 * p.k : p.top - 2, cx = 低 && p.side ? p.hx - p.side * (p.hh - 1.5) : p.hx, r = 低 ? 3 : 3.6;
    if (!(低 && p.dir === 'down')) for (let y = Math.floor(cy - r); y <= cy + r; y++) for (let x = Math.floor(cx - r - 1); x <= cx + r + 1; x++) { const e = Math.hypot((x - cx) / (r + 0.8), (y - cy) / r); if (e <= 1) p.put(x, y, e > 0.75 ? R.hair[0] : 料[x + y < cx + cy ? 3 : 2]); }
    if (带) for (let x = p.hx - 4; x <= p.hx + 4; x++) p.put(x, p.top + 1, 带[3]);
    const s = p.side ? -p.side : 1; for (const [a, b] of [[0, 0], [1, 0], [0, 1], [-1, 0], [0, -1]]) p.put(p.hx + s * 6 + a, p.top + 6 + b, a || b ? 朵 : R.ochre[2]);
  },
  // 大缠头：一圈鼓出来的布，中间露出帽芯；尾 = 搭下来的布头
  turban2(p, { 料, 花纹, 芯, 宽 = 11, 尾 }) {
    const y0 = p.top - 3, y1 = p.top + Math.round(7.5 * p.k), wd = 宽 * p.k;
    for (let y = p.top; y < y1; y++) for (let x = 0; x < W0; x++) if (Math.abs(x - p.hx) > p.hh - 1) p.wipe(x, y);
    const c0 = y0 + (y1 - y0) * 0.55;
    if (尾 && p.dir !== 'down') { const s = p.side || -1; for (let i = 0; i < 13; i++) for (let j = 0; j < 4; j++) p.put(p.hx - s * (p.side ? 6 : 3) - s * j, y1 - 2 + i, j === 0 || j === 3 || i === 12 ? 料[1] : at(花纹 ? 花纹(j, i) : 料, 0.72)); }
    if (尾 && p.dir === 'down') for (let i = 0; i < 9; i++) for (let j = 0; j < 3; j++) p.put(p.hx + Math.round(wd) - 3 + j, y1 - 2 + i, j === 2 || i === 8 ? 料[1] : at(花纹 ? 花纹(j, i) : 料, 0.6));
    for (let y = y0; y <= y1; y++) { const e = (y - c0) / ((y1 - y0) * 0.58), w = wd * Math.sqrt(Math.max(0, 1 - Math.abs(e) ** 2.4)); for (let x = Math.round(p.hx - w); x <= Math.round(p.hx + w); x++) { const u = (x - p.hx) / Math.max(1, w), 斜 = mod(y * 2 + (x - p.hx) * (u < 0 ? -1 : 1), 7) < 2; p.put(x, y, Math.abs(x - p.hx) > w - 0.8 || y === y0 || y === y1 ? 料[y === y1 ? 1 : 0] : at(花纹 ? 花纹(x - p.hx, y - p.top) : 料, 0.92 - (u + 1) * 0.16 - (斜 ? 0.24 : 0) - (y > c0 + 2 ? 0.1 : 0))); } }
    if (芯) for (let y = y0 - 3; y <= y0 + 2; y++) { const w = 5 * p.k - (y < y0 - 2 ? 1.5 : 0); for (let x = Math.round(p.hx - w); x <= p.hx + w; x++) p.put(x, y, Math.abs(x - p.hx) > w - 1 || y === y0 - 3 ? 芯[0] : at(芯, 0.8 - (x - p.hx) * 0.04)); }
  },
  // 印度式缠头：紧，斜着往后翘，可插羽饰
  turban(p, { 料, 花纹, 带, 羽 }) {
    const y0 = p.top - 3, y1 = p.top + Math.round(7 * p.k), w0 = p.hh + 1;
    for (let y = p.top; y < y1; y++) for (let x = 0; x < W0; x++) if (Math.abs(x - p.hx) > p.hh) p.wipe(x, y);
    for (let y = y0; y <= y1; y++) { const f = (y - y0) / (y1 - y0), o = p.side ? -p.side * 3 * (1 - f) : 1.5 * (1 - f), w = w0 * Math.sqrt(Math.max(0.16, 1 - Math.max(0, 1 - f / 0.6) ** 2)); for (let x = Math.round(p.hx + o - w); x <= Math.round(p.hx + o + w); x++) { const u = (x - p.hx - o) / w; p.put(x, y, Math.abs(x - p.hx - o) > w - 0.8 || y === y0 ? 料[0] : y === y1 ? 料[1] : 带 && y >= y1 - 3 ? at(带, 0.8 - u * 0.2) : at(花纹 ? 花纹(x - p.hx, y - p.top) : 料, 0.88 - (u + 1) * 0.16 - (mod(y * 2 - (x - p.hx) * (p.side || 1), 6) < 2 ? 0.22 : 0))); } }
    if (羽 && p.dir !== 'up') { const x = p.side ? p.hx + p.side * 6 : p.hx; for (let i = 0; i < 6; i++) p.put(x + (i > 3 ? (p.side ? -p.side : 1) : 0), y1 - 4 - i, i ? R.linen[4] : REDS); }
  },
  // 藤编的圆顶大帽
  salakot(p, { 宽 = 14 }) {
    const y0 = p.top - 3, y1 = p.top + Math.round(6 * p.k), wd = 宽 * p.k;
    for (let y = p.top; y < y1; y++) for (let x = 0; x < W0; x++) if (Math.abs(x - p.hx) > p.hh - 1) p.wipe(x, y);
    for (let y = y0; y <= y1; y++) { const f = (y - y0 + 0.6) / (y1 - y0 + 0.6), w = wd * Math.sqrt(1 - (1 - f) ** 1.7); for (let x = Math.round(p.hx - w); x <= Math.round(p.hx + w); x++) { const u = (x - p.hx) / w; p.put(x, y, Math.abs(x - p.hx) > w - 0.8 || y === y1 ? R.straw[0] : at(R.straw, 0.88 - (u + 1) * 0.2 - (mod(y - y0, 3) === 2 ? 0.2 : 0) - (Math.abs(mod(u * 12, 4)) === 0 ? 0.1 : 0))); } }
    p.put(p.hx, y0 - 1, GOLD); p.put(p.hx, y0 - 2, GOLD);
    for (let x = Math.round(p.hx - p.hh + 1); x < p.hx + p.hh; x++) if (p.get(x, y1 + 1)) p.put(x, y1 + 1, R.hair[0]);
  },
  // 罩着头和两颊的黑绸，露脸（或面具）
  cowl(p, { 料 }) { for (let y = p.top; y <= p.yh + 1; y++) for (let x = Math.round(p.hx - p.hh - 0.6); x <= p.hx + p.hh + 0.6; x++) { const d = x - p.hx, i = y - p.top; if (i > 5 && (p.dir === 'down' ? Math.abs(d + 0.5) < 5 - Math.max(0, y - p.yh + 2) : p.side ? d * p.side > -1 : false)) continue; if (i < 4 && Math.abs(d) > 5 + i) continue; p.put(x, y, Math.abs(d) > p.hh - 0.4 ? 料[0] : at(料, 0.5 - d * 0.02)); } },
  // 遮口鼻的浅色薄纱，眼睛露着
  yashmak(p) { if (p.dir === 'up') return; for (let y = p.yh - 5; y <= p.yh + 5; y++) for (let x = p.hx - 7; x <= p.hx + 7; x++) { const d = x - p.hx; if (p.side ? d * p.side < 0 : Math.abs(d) > 6.5) continue; if (p.get(x, y)) p.put(x, y, y === p.yh - 5 ? R.linen[2] : at(R.linen, 0.95 - (d + 7) * 0.012 - (mod(d + (y >> 1), 4) === 0 ? 0.15 : 0))); } },
  // 敞着的短外褂
  haori(p, { 料 }) { const y1 = p.top + Math.round(p.tall * 0.74); for (let y = p.yh; y <= y1; y++) { const s = p.span(y); if (!s) continue; for (let x = s[0]; x <= s[1]; x++) { const c = p.get(x, y), d = x - p.hx; if (!c || (isSkin(c) && y > p.top + p.tall * 0.47) || (p.dir === 'down' && Math.abs(d) < 3.5 * p.k) || (p.side && d * p.side > 3)) continue; p.put(x, y, lum(c) < 0.05 || y === y1 ? 料[0] : p.dir === 'down' && Math.abs(d) < 4.5 * p.k ? 料[4] : at(料, 0.55 - d * 0.02 - (mod(d, 5) === 0 ? 0.15 : 0))); } } if (p.dir === 'down') for (const s of [-1, 1]) p.put(p.hx + s * 6, p.yh + 5, R.linen[4]); },
  // 整幅罩过肩的斗篷毯，前后两片
  serape(p, { 料, 花纹 }) { const d = Math.round(p.tall * 0.3); for (let i = -1; i <= d; i++) { const y = p.yh + i, s = p.span(y); if (!s) continue; const w = Math.min((p.side ? 7 : 12.5) * p.k, (5 + i * 1.8) * p.k + 2); for (let x = Math.round(p.hx - w); x <= p.hx + w; x++) { const u = (x - p.hx) / w; if (p.dir === 'down' && i < 3 && Math.abs(x - p.hx) < 3 - i) continue; p.put(x, y, Math.abs(x - p.hx) > w - 1 ? 料[0] : i === d ? at(料, mod(x, 2) ? 0.9 : 0.1) : at(花纹(x - p.hx, i), 0.78 - u * 0.2 - (mod(x - p.hx, 6) === 3 ? 0.12 : 0))); } } },
  // 宽松直身的绣边上衣
  huipil(p, { 料, 边 }) { const y1 = p.top + Math.round(p.tall * 0.66); for (let y = p.yh; y <= y1; y++) for (let x = Math.round(p.hx - (p.side ? 6 : 8.5) * p.k); x <= p.hx + (p.side ? 6 : 8.5) * p.k; x++) { const c = p.get(x, y), d = x - p.hx; if (!c || lum(c) < 0.05 || (isSkin(c) && y > p.top + p.tall * 0.47)) continue; const i = y - p.yh; p.put(x, y, (i < 5 && Math.abs(d) < 5 && Math.abs(d) >= 3 - i * 0.2) || i === 4 && Math.abs(d) < 5 || y >= y1 - 1 ? at(边, mod(d, 3) ? 0.7 : 0.95) : at(料, 0.88 - (d / 8 + 1) * 0.12 - (mod(d, 5) === 2 && i > 5 ? 0.15 : 0))); } },
  bandolier(p, { 料 }) { for (let y = p.yh; y < p.yw; y++) { const i = y - p.yh, x = p.dir === 'down' ? p.hx + 6 - Math.round(i * 0.8) : p.dir === 'up' ? p.hx - 6 + Math.round(i * 0.8) : p.hx + p.side * (4 - Math.round(i * 0.6)); for (let j = 0; j < 2; j++) if (p.get(x + j, y)) p.put(x + j, y, at(料, mod(i, 3) === 0 ? 0.95 : 0.55 - j * 0.3)); } },
  // 后腰的克里斯剑：露出木柄
  keris(p) { const y = p.yw - 4; if (p.dir === 'down') { for (const [a, b, c] of [[6, 0, GOLD], [6, -1, R.sogan[3]], [7, -2, R.sogan[3]], [7, -3, R.sogan[4]], [6, -3, R.sogan[2]]]) p.put(p.hx + a, y + b, c); return; } const s = p.side || 1, x = p.hx - s * 4; for (let i = 0; i < 9; i++) { p.put(x + s * Math.round(i * 0.7), y + i - 3, i < 3 ? R.sogan[4] : i === 3 ? GOLD : R.sogan[2]); p.put(x + s * Math.round(i * 0.7) - s, y + i - 3, i === 3 ? GOLD : R.sogan[0]); } },
});

// 换装前修一下原图：townsman 的刘海斜盖住一只眼，换了帽子像眼罩，正面一行的头改用 clerk 同一帧的；
// vendor 的橙裙子颜色和皮肤分不开，先改成灰的，免得裙子被当成手
const 修底 = (从, px, w, meta) => {
  if (从 === 'vendor') {
    for (let i = 0; i < px.length; i += 4) if (['162,94,58', '178,102,59', '121,69,51', '135,68,44'].includes(px[i] + ',' + px[i + 1] + ',' + px[i + 2])) px[i] = px[i + 1] = px[i + 2] = Math.round(lum([px[i], px[i + 1], px[i + 2]]) * 255);
  }
  if (从 !== 'townsman') return;
  const 源 = readPngRgba(readFileSync(new URL('clerk.png', DIR))), W = meta.frameWidth, H = meta.frameHeight, Y = meta.directions.down * H;
  const 顶 = (p, pw, X) => { for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (p[((Y + y) * pw + X + x) * 4 + 3] > 127) return y; };
  for (let c = 0; c < meta.columns; c++) {
    const X = c * W, t = 顶(px, w, X), s = 顶(源.px, 源.w, X);
    for (let i = 0; i <= 17; i++) for (let x = 0; x < W; x++) for (let j = 0; j < 4; j++) px[((Y + t + i) * w + X + x) * 4 + j] = 源.px[((Y + s + i) * 源.w + X + x) * 4 + j];
  }
};

const 样 = {
  'min-gentry': { 从: 'friar', 头: 'skullcap', 上: R.plum, 下: R.slate, 辫: true },
  'min-gentry-2': { 从: 'friar', 头: 'skullcap', 上: R.black, 下: R.indigo, 辫: true },
  'min-townsman': { 从: 'townsman', 头: 'shaved', 上: R.indigo, 下: R.faded, 辫: true },
  'min-townsman-2': { 从: 'townsman', 头: 'skullcap', 上: R.faded, 下: R.black, 辫: true },
  'min-townsman-3': { 从: 'shipwright', 头: 'shaved', 上: R.hemp, 下: R.indigo, 辫: true },
  'min-porter': { 从: 'stevedore', 头: 'douli', 上: R.hemp, 下: R.indigo, 赤膊: true },
  'min-porter-2': { 从: 'stevedore-2', 头: 'shaved', 上: R.indigo, 下: R.brown, 赤膊: true, 辫: true },
  'min-porter-3': { 从: 'stevedore-3', 头: 'douli', 上: R.faded, 下: R.brown },
  'min-sailor': { 从: 'sailor', 头: 'wrap', 巾: R.indigo, 上: R.brown, 下: R.black },
  'min-sailor-2': { 从: 'sailor-2', 头: 'wrap', 巾: R.white, 上: R.indigo, 下: R.hemp },
  'min-vendor': { 从: 'vendor', 头: 'douli', 上: R.indigo, 下: R.black },
  'min-vendor-2': { 从: 'water-carrier', 头: 'douli', 上: R.hemp, 下: R.faded },
  'min-woman': { 从: 'townswoman', 头: 'bun', 上: R.jade, 下: R.black },
  'min-woman-2': { 从: 'townswoman-2', 头: 'bun', 上: R.rose, 下: R.slate },
  'min-woman-3': { 从: 'townswoman-3', 头: 'bun', 上: R.white, 下: R.indigo },
  'min-child': { 从: 'child', 头: 'tuft', 上: R.red, 下: R.hemp },
  'min-runner': { 从: 'clerk', 头: 'official', 上: R.indigo, 下: R.black, 辫: true },
  // 科罗曼德海岸：包头巾、缠腰布、纱丽
  'in-porter': { 从: 'stevedore-2', 头: 'turban', 巾: R.white, 上: R.dark, 下: R.white, 赤膊: true, 肤: 0.74 },
  'in-porter-2': { 从: 'stevedore-3', 头: 'turban', 巾: R.ochre, 上: R.dark, 下: R.hemp, 赤膊: true, 肤: 0.7 },
  'in-townsman': { 从: 'townsman', 头: 'turban', 巾: R.red, 上: R.white, 下: R.white, 肤: 0.76 },
  'in-townsman-2': { 从: 'townsman', 头: 'turban', 巾: R.white, 上: R.dark, 下: R.indigo, 赤膊: true, 肤: 0.72 },
  'in-merchant': { 从: 'friar', 头: 'turban', 巾: R.ochre, 上: R.white, 下: R.white, 肤: 0.78 },
  'in-merchant-2': { 从: 'friar', 头: 'turban', 巾: R.white, 上: R.jade, 下: R.white, 肤: 0.76 },
  'in-sailor': { 从: 'sailor-2', 头: 'turban', 巾: R.indigo, 上: R.dark, 下: R.faded, 赤膊: true, 肤: 0.7 },
  'in-vendor': { 从: 'water-carrier', 头: 'turban', 巾: R.white, 上: R.ochre, 下: R.white, 肤: 0.74 },
  'in-woman': { 从: 'townswoman', 头: 'bun', 上: R.red, 下: R.red, 肤: 0.76 },
  'in-woman-2': { 从: 'townswoman-2', 头: 'bun', 上: R.ochre, 下: R.ochre, 肤: 0.74 },
  'in-woman-3': { 从: 'townswoman-3', 头: 'bun', 上: R.indigo, 下: R.indigo, 肤: 0.76 },
  'in-child': { 从: 'child', 头: 'plain', 上: R.dark, 下: R.ochre, 赤膊: true, 肤: 0.76 },
  // 伦敦：三角帽、卷发套、及膝外套、马裤白袜；女人戴白软帽
  'en-gentleman': { 从: 'merchant', 头: 'tricorne', 发: R.wig, 上: R.plum, 下: R.black, 袜: R.white, 襟: R.ochre, 肤: 1.1 },
  'en-gentleman-2': { 从: 'clerk', 头: 'tricorne', 发: R.wig, 上: R.indigo, 下: R.slate, 袜: R.white, 襟: R.white, 肤: 1.1 },
  'en-townsman': { 从: 'townsman', 头: 'tricorne', 上: R.brown, 下: R.black, 袜: R.hemp, 襟: R.slate },
  'en-townsman-2': { 从: 'clerk', 头: 'tricorne', 上: R.jade, 下: R.brown, 袜: R.white, 襟: R.hemp, 肤: 1.1 },
  'en-porter': { 从: 'stevedore', 头: 'cap', 巾: R.brown, 上: R.white, 下: R.brown, 襟: R.brown },
  'en-porter-2': { 从: 'stevedore-2', 头: 'cap', 巾: R.slate, 上: R.hemp, 下: R.slate, 肤: 1.1 },
  'en-sailor': { 从: 'sailor', 头: 'cap', 巾: R.red, 上: R.indigo, 下: R.white, 襟: R.white },
  'en-sailor-2': { 从: 'sailor-2', 头: 'tricorne', 上: R.slate, 下: R.hemp, 襟: R.red },
  'en-vendor': { 从: 'vendor', 头: 'cap', 巾: R.black, 上: R.hemp, 下: R.brown, 襟: R.jade },
  'en-woman': { 从: 'townswoman', 头: 'mobcap', 上: R.indigo, 下: R.faded, 肤: 1.1 },
  'en-woman-2': { 从: 'townswoman-2', 头: 'mobcap', 上: R.rose, 下: R.rose },
  'en-woman-3': { 从: 'townswoman-3', 头: 'mobcap', 上: R.brown, 下: R.ochre, 肤: 1.1 },
  'en-child': { 从: 'child', 头: 'cap', 巾: R.slate, 上: R.white, 下: R.brown, 肤: 1.1 },
  // 阿勒颇：大缠头、长袍束腰带；城里的妇人出门披一整幅白罩袍；沙漠来的人用头巾和头箍
  'sy-merchant': { 从: 'friar', 头: 'turban', 巾: R.white, 上: R.jade, 下: R.jade, 带: R.ochre, 肤: 0.94 },
  'sy-merchant-2': { 从: 'friar', 头: 'turban', 巾: R.white, 上: R.plum, 下: R.plum, 带: R.white, 肤: 0.96 },
  'sy-townsman': { 从: 'townsman', 头: 'turban', 巾: R.white, 上: R.rose, 下: R.indigo, 带: R.ochre, 肤: 0.94 },
  'sy-townsman-2': { 从: 'townsman', 头: 'turban', 巾: R.red, 上: R.faded, 下: R.brown, 带: R.red, 肤: 0.9 },
  'sy-townsman-3': { 从: 'friar', 头: 'turban', 巾: R.ochre, 上: R.indigo, 下: R.indigo, 带: R.white, 肤: 0.92 },
  'sy-porter': { 从: 'stevedore', 头: 'cap', 巾: R.red, 上: R.hemp, 下: R.brown, 带: R.red, 肤: 0.88 },
  'sy-porter-2': { 从: 'stevedore-3', 头: 'turban', 巾: R.hemp, 上: R.faded, 下: R.hemp, 带: R.brown, 肤: 0.88 },
  'sy-vendor': { 从: 'clerk', 头: 'turban', 巾: R.white, 上: R.ochre, 下: R.brown, 带: R.jade, 肤: 0.92 },
  'sy-vendor-2': { 从: 'water-carrier', 头: 'cap', 巾: R.red, 上: R.white, 下: R.indigo, 带: R.red, 肤: 0.9 },
  'sy-bedouin': { 从: 'friar', 头: 'keffiyeh', 巾: R.white, 上: R.brown, 下: R.hemp, 带: R.dark, 肤: 0.82 },
  'sy-bedouin-2': { 从: 'friar', 头: 'keffiyeh', 巾: R.red, 上: R.hemp, 下: R.hemp, 带: R.brown, 肤: 0.8 },
  'sy-guard': { 从: 'watchman', 头: 'turban', 巾: R.white, 上: R.red, 下: R.indigo, 带: R.ochre, 肤: 0.94 },
  'sy-woman': { 从: 'townswoman', 头: 'veil', 巾: R.white, 上: R.white, 下: R.white, 肤: 0.98 },
  'sy-woman-2': { 从: 'townswoman-2', 头: 'veil', 巾: R.white, 上: R.white, 下: R.rose, 肤: 0.96 },
  'sy-woman-3': { 从: 'townswoman-3', 头: 'veil', 巾: R.indigo, 上: R.indigo, 下: R.faded, 肤: 0.94 },
  'sy-child': { 从: 'child', 头: 'cap', 巾: R.red, 上: R.white, 下: R.jade, 带: R.ochre, 肤: 0.96 },
  'min-watchman': { 从: 'watchman', 头: 'official', 上: R.black, 下: R.brown, 辫: true },
};

// 18 座新城的人。件：按次序画的衣帽；肤带：肤色；赤脚：露脚。
const 人 = (前, 表) => { for (const [k, v] of Object.entries(表)) { const 布 = v.从.startsWith('townswoman') ? (v.件 ?? []).findIndex(([n]) => n === 'kerchief') : -1; if (布 >= 0) v.件.splice(布, 0, ['sleek']); 样[`${前}-${k}`] = { 件: [], ...v, ...(v.赤脚 && v.件?.some(([n]) => n === 'skirt') ? { 下: v.肤带 } : {}) }; } }; // 妇人包头前先收掉脑后的纱；赤脚穿裙的，裙下是光腿
const 帽 = (o) => ['hat', o], 裙 = (料, o = {}) => ['skirt', { 料, ...o }];
// 荷兰、瑞典、但泽
人('nl', {
  'gentleman': { 从: 'merchant', 上: R.black, 下: R.black, 袜: R.white, 肤: 1.1, 发: R.wig, 件: [['cape', { 料: R.black, 到: 0.68, 开: 5.5 }], ['collar', { 宽: 6.5, 深: 4 }], 帽({ 檐: 14, 高: 5, 带: R.slate })] },
  'gentleman-2': { 从: 'clerk', 上: R.slate, 下: R.black, 袜: R.white, 头: 'tricorne', 外套: true, 襟: R.linen, 发: R.wig, 肤: 1.1 },
  'townsman': { 从: 'townsman', 上: R.brown, 下: R.black, 袜: R.hemp, 鞋: R.clog, 发: R.sogan, 件: [['collar', { 宽: 5.5, 深: 3 }], 帽({ 檐: 12.5, 高: 3 })] },
  'townsman-2': { 从: 'clerk', 上: R.black, 下: R.brown, 袜: R.white, 发: R.ochre, 肤: 1.1, 件: [['collar', { 宽: 6, 深: 4 }], 帽({ 檐: 12, 高: 5, 料: R.brown, 带: R.black })] },
  'townsman-3': { 从: 'shipwright', 上: R.linen, 下: R.slate, 鞋: R.clog, 头: 'cap', 巾: R.wine },
  'woman': { 从: 'townswoman', 上: R.black, 下: R.indigo, 鞋: R.clog, 发: R.sogan, 肤: 1.1, 件: [['shawl', { 料: R.linen, 深: 7, 开: 0.35 }], ['apron', {}], ['coif', { 翼: 2.4 }]] },
  'woman-2': { 从: 'townswoman-2', 上: R.wine, 下: R.brown, 发: R.ochre, 肤: 1.08, 件: [['collar', { 宽: 7, 深: 4 }], ['coif', { 翼: 0.6, 短: 7 }]] },
  'woman-3': { 从: 'vendor', 上: R.slate, 下: R.wine, 鞋: R.clog, 发: R.sogan, 件: [['apron', { 料: R.faded }], ['coif', { 翼: 2 }]] },
  'porter': { 从: 'stevedore', 上: R.faded, 下: R.brown, 鞋: R.clog, 发: R.sogan, 头: 'cap', 巾: R.grey, 肤: 1.06 },
  'sailor': { 从: 'sailor', 上: R.indigo, 下: R.linen, 发: R.ochre, 件: [['trim', { 宽: 8.6, 到: 9 }], ['kerchief', { 料: R.wine, 花纹: 花.横(R.wine, R.linen, 5, 1), 深: 7, 高: 2 }], ['collar', { 料: R.red, 宽: 4, 深: 2 }]] },
  'vendor': { 从: 'vendor', 上: R.brown, 下: R.slate, 鞋: R.clog, 发: R.sogan, 件: [['shawl', { 料: R.ochre, 深: 6, 开: 0.4 }], ['apron', {}], ['coif', { 翼: 1.5 }], 帽({ 料: R.straw, 檐: 11.5, 高: 1, 深: 5 })] },
  'child': { 从: 'child', 上: R.slate, 下: R.brown, 鞋: R.clog, 发: R.ochre, 肤: 1.1, 件: [['collar', { 宽: 5.5, 深: 2 }], ['kerchief', { 料: R.wine, 深: 6, 宽: 0.6 }]] },
});
// 1700 年的西班牙、葡萄牙
人('ib', {
  'gentleman': { 从: 'merchant', 上: R.black, 下: R.black, 袜: R.black, 件: [['cape', { 料: R.black, 到: 0.82, 开: 4.5, 里: R.wine }], ['collar', { 宽: 4.5, 深: 2 }], 帽({ 檐: 14.5, 高: 3, 羽: R.red })] },
  'gentleman-2': { 从: 'clerk', 上: R.wine, 下: R.black, 袜: R.white, 头: 'tricorne', 发: R.wig, 外套: true, 襟: R.ochre, 件: [] },
  'townsman': { 从: 'townsman', 上: R.brown, 下: R.brown, 袜: R.hemp, 肤: 0.95, 件: [['cape', { 料: R.sogan, 到: 0.72, 开: 4.5 }], 帽({ 檐: 14, 高: 2, 料: R.black })] },
  'townsman-2': { 从: 'shipwright', 上: R.white, 下: R.black, 带: R.red, 肤: 0.97, 件: [['kerchief', { 料: R.red, 深: 6, 结: '后' }]] },
  'townsman-3': { 从: 'clerk', 上: R.sage, 下: R.black, 袜: R.white, 带: R.wine, 件: [['collar', { 宽: 4.5, 深: 2 }], 帽({ 檐: 13, 高: 3, 料: R.brown, 带: R.wine })] },
  'woman': { 从: 'townswoman', 上: R.black, 下: R.black, 头: 'veil', 巾: R.black, 件: [['beads', {}]] },
  'woman-2': { 从: 'townswoman-2', 上: R.wine, 下: R.wine, 头: 'veil', 巾: R.black, 件: [['cross']] },
  'woman-3': { 从: 'townswoman-3', 上: R.white, 下: R.ochre, 头: 'veil', 巾: R.linen, 肤: 0.96, 件: [['apron', { 料: R.black, 宽: 5 }]] },
  'porter': { 从: 'stevedore-3', 上: R.white, 下: R.indigo, 带: R.red, 肤: 0.94, 件: [['kerchief', { 料: R.indigo, 深: 7, 结: '后' }], ['towel', { 料: R.hemp }]] },
  'sailor': { 从: 'sailor-2', 上: R.white, 下: R.faded, 带: R.wine, 肤: 0.94, 件: [['trim', { 宽: 8.6, 到: 9 }], ['kerchief', { 料: R.red, 深: 7, 高: 3 }]] },
  'vendor': { 从: 'vendor', 上: R.white, 下: R.red, 肤: 0.96, 件: [['shawl', { 料: R.ochre, 深: 7, 开: 0.4, 穗: R.ochre }], ['apron', { 料: R.black }], ['kerchief', { 料: R.linen, 深: 7, 结: '后' }]] },
  'friar': { 从: 'friar', 上: R.sogan, 下: R.sogan, 发: R.sogan, 带: R.linen, 件: [['cross']], 光头: true },
  'child': { 从: 'child', 上: R.white, 下: R.wine, 带: R.red, 肤: 1.05 },
});
// 威尼斯、里窝那
人('it', {
  'gentleman': { 从: 'merchant', 上: R.black, 下: R.black, 袜: R.white, 头: 'tricorne', 件: [['mask'], ['cape', { 料: R.black, 到: 0.8, 开: 3.5 }], ['shawl', { 料: R.black, 深: 7, 开: 0 }], ['cowl', { 料: R.black }]] },
  'gentleman-2': { 从: 'merchant', 上: R.red, 下: R.black, 袜: R.white, 头: 'tricorne', 发: R.wig, 外套: true, 襟: R.linen, 肤: 1.05 },
  'townsman': { 从: 'townsman', 上: R.teal, 下: R.brown, 袜: R.white, 头: 'tricorne', 外套: true, 襟: R.ochre },
  'townsman-2': { 从: 'shipwright', 上: R.linen, 下: R.sogan, 带: R.teal, 件: [['kerchief', { 料: R.teal, 深: 6 }]] },
  'townsman-3': { 从: 'clerk', 上: R.ochre, 下: R.slate, 袜: R.white, 外套: true, 襟: R.wine, 件: [帽({ 檐: 11.5, 高: 2, 料: R.black, 翘: 3 })] },
  'woman': { 从: 'townswoman', 上: R.teal, 下: R.ochre, 发: R.sogan, 肤: 1.06, 件: [['shawl', { 料: R.linen, 深: 6, 开: 0.6 }], ['topknot', { 料: R.sogan, 带: R.teal }]] },
  'woman-2': { 从: 'townswoman-2', 上: R.red, 下: R.linen, 头: 'veil', 巾: R.black, 件: [['beads', {}]] },
  'woman-3': { 从: 'townswoman-3', 上: R.jade, 下: R.wine, 发: R.brown, 件: [['apron', { 料: R.linen }], ['kerchief', { 料: R.red, 花纹: 花.点(R.red, R.linen), 深: 7, 结: '后' }]] },
  'porter': { 从: 'stevedore-2', 上: R.white, 下: R.teal, 带: R.ochre, 件: [['kerchief', { 料: R.ochre, 深: 6, 高: 2 }]] },
  'sailor': { 从: 'sailor', 上: R.linen, 上花: 花.横(R.linen, R.red, 4, 2), 下: R.indigo, 带: R.red, 件: [帽({ 料: R.straw, 檐: 11, 高: 2, 深: 6, 带: R.red })] },
  'vendor': { 从: 'water-carrier', 上: R.linen, 下: R.red, 袜: R.white, 件: [帽({ 料: R.brown, 檐: 11, 高: 1, 深: 6, 翘: -2 })] },
  'child': { 从: 'child', 上: R.teal, 下: R.ochre, 肤: 1.06, 件: [['collar', { 宽: 5, 深: 2 }], ['kerchief', { 料: R.red, 深: 5, 宽: 0.5 }]] },
});
// 君士坦丁堡
人('ot', {
  'merchant': { 从: 'friar', 上: R.wine, 下: R.ochre, 带: R.linen, 件: [['turban2', { 料: R.linen, 芯: R.red, 宽: 13 }], ['beard', { 料: R.grey, 长: 4 }]] },
  'merchant-2': { 从: 'friar', 上: R.jade, 下: R.linen, 带: R.red, 件: [['turban2', { 料: R.linen, 芯: R.jade, 宽: 12.5 }], ['beard', { 长: 3 }]] },
  'townsman': { 从: 'townsman', 上: R.red, 下: R.indigo, 带: R.ochre, 件: [裙(R.indigo, { 到: 0.72, 正: [7.5, 9], 侧: [5.5, 7] }), ['turban2', { 料: R.linen, 芯: R.red, 宽: 11 }]] },
  'townsman-2': { 从: 'shipwright', 上: R.teal, 下: R.brown, 带: R.linen, 件: [裙(R.brown, { 到: 0.72, 正: [7.5, 9], 侧: [5.5, 7] }), ['turban2', { 料: R.ochre, 芯: R.wine, 宽: 11 }]] },
  'townsman-3': { 从: 'clerk', 上: R.ochre, 下: R.wine, 带: R.indigo, 件: [裙(R.wine, { 从: 1, 到: 0.88, 正: [7, 8.5] }), ['toque', { 料: R.red, 高: 3, 深: 6 }]] },
  'woman': { 从: 'townswoman', 上: R.sage, 下: R.sage, 头: 'veil', 巾: R.linen, 件: [['yashmak']] },
  'woman-2': { 从: 'townswoman-2', 上: R.rose, 下: R.rose, 头: 'veil', 巾: R.linen, 件: [['yashmak']] },
  'woman-3': { 从: 'townswoman-3', 上: R.slate, 下: R.slate, 头: 'veil', 巾: R.cream, 件: [['yashmak']] },
  'porter': { 从: 'stevedore', 上: R.hemp, 下: R.indigo, 带: R.red, 肤: 0.93, 件: [裙(R.indigo, { 到: 0.7, 正: [7.5, 9.5], 侧: [5.5, 7.5] }), ['kerchief', { 料: R.brown, 深: 7, 高: 2 }], ['towel', { 料: R.red }]] },
  'vendor': { 从: 'water-carrier', 上: R.linen, 下: R.teal, 带: R.red, 件: [裙(R.teal, { 到: 0.72, 正: [7.5, 9], 侧: [5.5, 7] }), ['turban2', { 料: R.red, 芯: R.linen, 宽: 11 }]] },
  'sailor': { 从: 'sailor-2', 上: R.indigo, 下: R.linen, 带: R.red, 肤: 0.95, 件: [裙(R.linen, { 到: 0.72, 正: [7.5, 9.5], 侧: [5.5, 7.5] }), ['toque', { 料: R.red, 高: 2, 深: 6 }]] },
  'janissary': { 从: 'clerk', 上: R.red, 下: R.indigo, 带: R.ochre, 件: [裙(R.red, { 到: 0.78, 正: [7.5, 9.5], 侧: [5.5, 7.5], 边: R.ochre }), ['sabre'], ['bork', {}]] },
  'child': { 从: 'child', 上: R.ochre, 下: R.teal, 带: R.red, 件: [['kerchief', { 料: R.red, 深: 5, 宽: 0.5 }]] },
});
// 也门、阿曼
人('ar', {
  'merchant': { 从: 'friar', 上: R.brown, 下: R.linen, 带: R.ochre, 肤带: R.肤棕, 件: [['jambiya'], ['turban2', { 料: R.ochre, 花纹: 花.竖(R.ochre, R.wine, 6, 2), 宽: 11, 尾: true }], ['beard', { 长: 3 }]] },
  'merchant-2': { 从: 'friar', 上: R.indigo, 下: R.cream, 带: R.linen, 肤带: R.肤铜, 件: [['jambiya'], ['turban2', { 料: R.linen, 花纹: 花.格(R.linen, R.indigo, 4), 宽: 11, 尾: true }], ['beard', { 长: 3 }]] },
  'townsman': { 从: 'townsman', 上: R.linen, 下: R.linen, 带: R.sogan, 肤带: R.肤棕, 赤脚: true, 件: [裙(R.linen, { 到: 0.88 }), ['jambiya'], ['turban2', { 料: R.linen, 宽: 10.5, 尾: true }]] },
  'townsman-2': { 从: 'clerk', 上: R.cream, 下: R.indigo, 带: R.ochre, 肤带: R.肤棕, 赤脚: true, 件: [裙(R.indigo, { 从: -1, 到: 0.82, 花纹: 花.横(R.indigo, R.faded, 7, 2) }), ['jambiya'], ['turban2', { 料: R.indigo, 花纹: 花.格(R.indigo, R.faded, 4), 宽: 10.5, 尾: true }]] },
  'townsman-3': { 从: 'shipwright', 上: R.white, 下: R.ochre, 带: R.wine, 肤带: R.肤棕, 赤脚: true, 件: [裙(R.ochre, { 从: -1, 到: 0.8, 花纹: 花.竖(R.ochre, R.sogan, 5, 1) }), ['turban2', { 料: R.wine, 宽: 10.5, 尾: true }]] },
  'woman': { 从: 'townswoman', 上: R.indigo, 下: R.indigo, 头: 'veil', 巾: R.indigo, 肤带: R.肤铜, 件: [] },
  'woman-2': { 从: 'townswoman-2', 上: R.plum, 下: R.plum, 头: 'veil', 巾: R.plum, 肤带: R.肤棕, 件: [['beads', {}]] },
  'woman-3': { 从: 'townswoman-3', 上: R.teal, 下: R.wine, 头: 'veil', 巾: R.teal, 肤带: R.肤棕, 件: [] },
  'porter': { 从: 'stevedore-2', 上: R.肤棕, 赤膊: true, 下: R.hemp, 肤带: R.肤棕, 赤脚: true, 件: [裙(R.hemp, { 从: -2, 到: 0.76, 花纹: 花.横(R.hemp, R.indigo, 8, 2) }), ['towel', { 料: R.indigo }], ['turban2', { 料: R.hemp, 宽: 10 }]] },
  'sailor': { 从: 'sailor', 上: R.faded, 下: R.linen, 带: R.red, 肤带: R.肤棕, 赤脚: true, 件: [裙(R.linen, { 从: -1, 到: 0.78, 边: R.red }), ['turban2', { 料: R.red, 花纹: 花.格(R.red, R.linen, 5), 宽: 10, 尾: true }]] },
  'vendor': { 从: 'water-carrier', 上: R.sage, 下: R.cream, 带: R.ochre, 肤带: R.肤棕, 赤脚: true, 件: [裙(R.cream, { 从: -1, 到: 0.84 }), ['turban2', { 料: R.cream, 花纹: 花.竖(R.cream, R.sage, 6, 2), 宽: 10.5 }]] },
  'guard': { 从: 'clerk', 上: R.black, 下: R.linen, 带: R.red, 肤带: R.肤棕, 赤脚: true, 件: [裙(R.linen, { 从: 0, 到: 0.84 }), ['bandolier', { 料: R.ochre }], ['jambiya'], ['sabre'], ['turban2', { 料: R.black, 花纹: 花.竖(R.black, R.red, 6, 2), 宽: 11, 尾: true }], ['beard', { 长: 2 }]] },
  'child': { 从: 'child', 上: R.linen, 下: R.linen, 带: R.ochre, 肤带: R.肤铜, 赤脚: true, 件: [裙(R.linen, { 从: -1, 到: 0.86, 正: [6, 7.5], 侧: [5, 6] }), ['kerchief', { 料: R.linen, 花纹: 花.点(R.linen, R.indigo, 3), 深: 5, 宽: 0.5 }]] },
});
// 苏拉特
人('mg', {
  'merchant': { 从: 'friar', 上: R.linen, 下: R.linen, 带: R.linen, 肤带: R.肤铜, 件: [['toque', { 料: R.wine, 高: 6, 深: 6, 收: 0.74, 点: R.ochre }], ['beard', { 料: R.grey, 长: 2 }]] },
  'merchant-2': { 从: 'friar', 上: R.cream, 下: R.linen, 带: R.ochre, 肤带: R.肤棕, 斜: true, 件: [['turban', { 料: R.red }], ['beads', {}]] },
  'townsman': { 从: 'townsman', 上: R.linen, 下: R.linen, 带: R.jade, 肤带: R.肤棕, 斜: true, 件: [裙(R.linen, { 到: 0.84, 正: [7, 9.5], 侧: [5, 7.5] }), ['turban', { 料: R.ochre }]] },
  'townsman-2': { 从: 'clerk', 上: R.rose, 下: R.linen, 带: R.ochre, 肤带: R.肤铜, 斜: true, 件: [裙(R.rose, { 到: 0.82, 正: [7, 9.5], 侧: [5, 7.5], 花纹: 花.点(R.rose, R.cream, 4) }), ['turban', { 料: R.jade }]] },
  'townsman-3': { 从: 'shipwright', 上: R.white, 下: R.white, 带: R.red, 肤带: R.肤棕, 赤脚: true, 件: [['towel', { 料: R.ochre }], ['turban', { 料: R.linen }]] },
  'woman': { 从: 'townswoman', 上: R.red, 下: R.red, 头: 'veil', 巾: R.red, 肤带: R.肤棕, 赤脚: true, 件: [裙(R.red, { 从: 2, 到: 0.94, 正: [7, 12.5], 侧: [6, 9], 花纹: 花.点(R.red, R.ochre, 5), 边: R.ochre }), ['drape', { 料: R.ochre, 花纹: 花.点(R.ochre, R.red, 4), 边: R.linen }], ['beads', {}]] },
  'woman-2': { 从: 'townswoman-2', 上: R.wine, 下: R.jade, 头: 'veil', 巾: R.jade, 肤带: R.肤棕, 赤脚: true, 件: [裙(R.jade, { 从: 2, 到: 0.94, 正: [7, 12.5], 侧: [6, 9], 边: R.ochre }), ['drape', { 料: R.jade, 边: R.ochre }], ['beads', {}]] },
  'woman-3': { 从: 'townswoman-3', 上: R.indigo, 下: R.linen, 头: 'veil', 巾: R.cream, 肤带: R.肤铜, 赤脚: true, 件: [裙(R.indigo, { 从: 2, 到: 0.94, 正: [7, 12.5], 侧: [6, 9], 花纹: 花.点(R.indigo, R.linen, 4), 边: R.red }), ['drape', { 料: R.cream, 边: R.red }]] },
  'porter': { 从: 'stevedore', 上: R.肤棕, 赤膊: true, 下: R.linen, 肤带: R.肤棕, 赤脚: true, 件: [裙(R.linen, { 从: -2, 到: 0.74, 正: [7, 8.5] }), ['towel', { 料: R.red }], ['turban', { 料: R.red }]] },
  'vendor': { 从: 'water-carrier', 上: R.ochre, 下: R.linen, 带: R.indigo, 肤带: R.肤棕, 赤脚: true, 斜: true, 件: [['turban', { 料: R.indigo, 花纹: 花.点(R.indigo, R.linen, 4) }]] },
  'sailor': { 从: 'sailor-2', 上: R.linen, 下: R.indigo, 带: R.red, 肤带: R.肤棕, 赤脚: true, 件: [裙(R.indigo, { 从: 0, 到: 0.78, 花纹: 花.格(R.indigo, R.red, 5) }), ['kerchief', { 料: R.linen, 深: 7, 结: '后' }]] },
  'guard': { 从: 'clerk', 上: R.sage, 下: R.red, 带: R.ochre, 肤带: R.肤铜, 斜: true, 件: [裙(R.sage, { 到: 0.8, 正: [7, 9.5], 侧: [5, 7.5], 边: R.ochre }), ['sabre'], ['bandolier', { 料: R.black }], ['turban', { 料: R.red, 带: R.ochre, 羽: true }], ['beard', { 长: 0 }]] },
  'child': { 从: 'child', 上: R.ochre, 下: R.linen, 带: R.red, 肤带: R.肤棕, 赤脚: true, 件: [['kerchief', { 料: R.red, 花纹: 花.点(R.red, R.ochre, 3), 深: 5, 宽: 0.5 }]] },
});
// 巴达维亚的爪哇人
人('ba', {
  'townsman': { 从: 'townsman', 上: R.indigo, 下: R.sogan, 肤带: R.肤铜, 赤脚: true, 件: [裙(R.sogan, { 从: -1, 花纹: 花.蜡染(R.sogan, R.brown, R.cream) }), ['obi', { 料: R.red, 高: 3 }], ['keris'], ['kerchief', { 料: R.sogan, 花纹: 花.蜡染(R.sogan, R.indigo, R.cream), 深: 6, 结: '后' }]] },
  'townsman-2': { 从: 'clerk', 上: R.肤铜, 赤膊: true, 下: R.indigo, 肤带: R.肤铜, 赤脚: true, 件: [['bare', { 料: R.肤铜 }], 裙(R.indigo, { 从: -2, 花纹: 花.蜡染(R.indigo, R.black, R.cream) }), ['obi', { 料: R.ochre, 高: 3 }], ['keris'], ['kerchief', { 料: R.indigo, 花纹: 花.蜡染(R.indigo, R.black, R.faded), 深: 6, 结: '前' }]] },
  'woman': { 从: 'townswoman', 上: R.肤铜, 赤膊: true, 下: R.sogan, 肤带: R.肤铜, 赤脚: true, 件: [['bare', { 料: R.肤铜 }], ['wrapdress', { 料: R.indigo }], 裙(R.sogan, { 从: -1, 到: 0.94, 正: [6.5, 7.5], 侧: [5, 6], 清: true, 花纹: 花.蜡染(R.sogan, R.brown, R.cream) }), ['drape', { 料: R.ochre, 到: 0.6, 起: -1, 窄: 4 }], ['topknot', { 低: true }]] },
  'woman-2': { 从: 'townswoman-2', 上: R.rose, 下: R.indigo, 肤带: R.肤铜, 赤脚: true, 件: [裙(R.indigo, { 从: 2, 到: 0.94, 正: [7, 7.5], 侧: [5.5, 6], 清: true, 花纹: 花.蜡染(R.indigo, R.black, R.cream) }), ['obi', { 料: R.ochre, 高: 2 }], ['topknot', { 低: true, 花: hex('#f2efe6') }]] },
  'porter': { 从: 'stevedore-2', 上: R.肤铜, 赤膊: true, 下: R.sogan, 肤带: R.肤铜, 赤脚: true, 件: [['bare', { 料: R.肤铜 }], 裙(R.brown, { 从: -2, 到: 0.74, 花纹: 花.格(R.brown, R.indigo, 5) }), ['towel', { 料: R.indigo }], ['kerchief', { 料: R.brown, 花纹: 花.蜡染(R.brown, R.sogan, R.cream), 深: 6, 结: '后' }]] },
  'vendor': { 从: 'water-carrier', 上: R.faded, 下: R.sogan, 头: 'douli', 肤带: R.肤铜, 赤脚: true, 件: [裙(R.sogan, { 从: -1, 到: 0.86, 花纹: 花.蜡染(R.sogan, R.indigo, R.cream) }), ['obi', { 料: R.indigo, 高: 3 }]] },
  'child': { 从: 'child', 上: R.肤铜, 赤膊: true, 下: R.indigo, 肤带: R.肤铜, 赤脚: true, 件: [['bare', { 料: R.肤铜 }], 裙(R.sogan, { 从: -1, 到: 0.86, 正: [5.5, 6.5], 侧: [4.5, 5.5], 花纹: 花.蜡染(R.sogan, R.brown, R.cream) }), ['kerchief', { 料: R.indigo, 深: 4, 宽: 0.5 }]] },
});
// 马尼拉本地人
人('mn', {
  'townsman': { 从: 'townsman', 上: R.linen, 下: R.cream, 肤带: R.肤铜, 赤脚: true, 件: [['kerchief', { 料: R.red, 深: 6, 结: '前' }]] },
  'townsman-2': { 从: 'clerk', 上: R.cream, 上花: 花.竖(R.cream, R.hemp, 4, 1), 下: R.indigo, 肤带: R.肤铜, 赤脚: true, 件: [['salakot', {}]] },
  'woman': { 从: 'townswoman', 上: R.linen, 下: R.red, 肤带: R.肤铜, 赤脚: true, 件: [裙(R.red, { 从: 2, 到: 0.94, 正: [6.5, 10], 侧: [5.5, 7.5], 清: true, 花纹: 花.竖(R.red, R.indigo, 6, 2) }), ['shawl', { 料: R.cream, 深: 7, 开: 0.4 }], ['topknot', { 低: true }]] },
  'woman-2': { 从: 'townswoman-3', 上: R.cream, 下: R.indigo, 肤带: R.肤铜, 赤脚: true, 件: [裙(R.indigo, { 从: 2, 到: 0.94, 正: [6.5, 10], 侧: [5.5, 7.5], 清: true, 花纹: 花.格(R.indigo, R.linen, 6) }), ['obi', { 料: R.black, 高: 2 }], ['kerchief', { 料: R.linen, 深: 7, 结: '后' }]] },
  'porter': { 从: 'stevedore-3', 上: R.hemp, 下: R.cream, 肤带: R.肤铜, 赤脚: true, 件: [['salakot', {}], ['towel', { 料: R.red }]] },
  'vendor': { 从: 'vendor', 上: R.linen, 下: R.jade, 肤带: R.肤铜, 赤脚: true, 件: [['shawl', { 料: R.ochre, 深: 6, 开: 0.5 }], ['trim', { 宽: 8.6, 到: 9 }], ['salakot', { 宽: 12.5 }]] },
  'child': { 从: 'child', 上: R.linen, 下: R.ochre, 肤带: R.肤铜, 赤脚: true },
});
// 长崎
const 和 = (料, 带, o = {}) => [裙(料, { 从: -1, 到: 0.92, 正: [6.5, 8], 侧: [5, 6.5], ...o }), ['lapel', {}], ['obi', { 料: 带, 高: o.高 ?? 3 }]];
人('jp', {
  'merchant': { 从: 'clerk', 上: R.brown, 下: R.brown, 肤带: R.肤浅, 鞋: R.clog, 件: [...和(R.brown, R.ochre, { 花纹: 花.竖(R.brown, R.hemp, 4, 1) }), ['haori', { 料: R.black }], ['chonmage', { 肤: R.肤浅 }]] },
  'townsman': { 从: 'townsman', 上: R.indigo, 下: R.indigo, 肤带: R.肤浅, 鞋: R.clog, 件: [...和(R.indigo, R.linen), ['chonmage', { 肤: R.肤浅 }]] },
  'townsman-2': { 从: 'clerk', 上: R.slate, 上花: 花.竖(R.slate, R.linen, 5, 1), 下: R.slate, 肤带: R.肤浅, 鞋: R.clog, 件: [...和(R.slate, R.black, { 花纹: 花.竖(R.slate, R.linen, 5, 1) }), ['chonmage', { 肤: R.肤浅 }]] },
  'townsman-3': { 从: 'shipwright', 上: R.sage, 下: R.sage, 肤带: R.肤浅, 鞋: R.clog, 件: [...和(R.sage, R.brown), ['chonmage', { 肤: R.肤浅 }]] },
  'woman': { 从: 'townswoman', 上: R.rose, 下: R.rose, 肤带: R.肤浅, 鞋: R.clog, 件: [...和(R.rose, R.indigo, { 到: 0.95, 高: 6, 清: true, 花纹: 花.点(R.rose, R.linen, 5) }), ['nihongami', {}]] },
  'woman-2': { 从: 'townswoman-3', 上: R.indigo, 下: R.indigo, 肤带: R.肤浅, 鞋: R.clog, 件: [...和(R.indigo, R.red, { 到: 0.95, 高: 6, 清: true, 花纹: 花.格(R.indigo, R.faded, 6) }), ['nihongami', { 花色: hex('#f2efe6') }]] },
  'woman-3': { 从: 'townswoman-2', 上: R.jade, 下: R.jade, 肤带: R.肤浅, 鞋: R.clog, 件: [...和(R.jade, R.ochre, { 到: 0.95, 高: 6, 清: true, 花纹: 花.横(R.jade, R.teal, 8, 3) }), ['nihongami', {}]] },
  'porter': { 从: 'stevedore-2', 上: R.indigo, 下: R.linen, 肤带: R.肤浅, 赤脚: true, 件: [['lapel', {}], ['obi', { 料: R.linen, 高: 3 }], ['kerchief', { 料: R.linen, 花纹: 花.点(R.linen, R.indigo, 3), 深: 7, 结: '后' }]] },
  'vendor': { 从: 'water-carrier', 上: R.faded, 下: R.indigo, 头: 'douli', 肤带: R.肤浅, 鞋: R.clog, 件: [裙(R.faded, { 从: -1, 到: 0.78 }), ['lapel', {}], ['obi', { 料: R.black, 高: 3 }]] },
  'sailor': { 从: 'sailor-2', 上: R.black, 下: R.faded, 肤带: R.肤浅, 赤脚: true, 件: [['lapel', {}], ['obi', { 料: R.red, 高: 3 }], ['trim', { 宽: 8.6, 到: 9 }], ['headband', { 料: R.linen, 发: true }]] },
  'samurai': { 从: 'clerk', 上: R.slate, 下: R.black, 肤带: R.肤浅, 鞋: R.linen, 件: [裙(R.black, { 从: -1, 到: 0.93, 正: [7, 9.5], 侧: [5.5, 7.5], 花纹: 花.竖(R.black, R.slate, 4, 1) }), ['lapel', {}], ['kataginu', { 料: R.indigo }], ['obi', { 料: R.linen, 高: 2 }], ['swords'], ['chonmage', { 肤: R.肤浅 }]] },
  'child': { 从: 'child', 上: R.red, 下: R.red, 肤带: R.肤浅, 鞋: R.clog, 件: [裙(R.red, { 从: -1, 到: 0.88, 正: [5.5, 7], 侧: [4.5, 5.5], 花纹: 花.点(R.red, R.cream, 5) }), ['lapel', {}], ['obi', { 料: R.ochre, 高: 3 }]] },
});
// 埃尔米纳
人('wa', {
  'merchant': { 从: 'townsman', 上: R.肤深, 赤膊: true, 下: R.ochre, 肤带: R.肤深, 赤脚: true, 件: [['bare', { 料: R.肤深 }], 裙(R.ochre, { 从: -2, 到: 0.9, 正: [7.5, 9], 侧: [5.5, 7], 花纹: 花.横(R.ochre, R.indigo, 8, 3) }), ['drape', { 料: R.ochre, 到: 0.7, 花纹: 花.横(R.ochre, R.indigo, 8, 3), 边: R.red }], ['crop', {}], ['beads', {}]] },
  'townsman': { 从: 'townsman', 上: R.肤深, 赤膊: true, 下: R.indigo, 肤带: R.肤深, 赤脚: true, 件: [['bare', { 料: R.肤深 }], 裙(R.indigo, { 从: -2, 到: 0.88, 正: [7, 8.5], 花纹: 花.横(R.indigo, R.linen, 6, 1) }), ['drape', { 料: R.indigo, 到: 0.68, 花纹: 花.横(R.indigo, R.linen, 6, 1), 边: R.linen }], ['crop', {}]] },
  'townsman-2': { 从: 'clerk', 上: R.linen, 下: R.wine, 肤带: R.肤深, 赤脚: true, 件: [裙(R.wine, { 从: -1, 到: 0.86, 花纹: 花.格(R.wine, R.ochre, 6) }), ['crop', {}], ['kerchief', { 料: R.ochre, 深: 4, 宽: 0.4 }]] },
  'townsman-3': { 从: 'shipwright', 上: R.肤深, 赤膊: true, 下: R.jade, 肤带: R.肤深, 赤脚: true, 件: [['bare', { 料: R.肤深 }], 裙(R.cream, { 从: -2, 到: 0.88, 正: [7, 8.5], 花纹: 花.竖(R.cream, R.jade, 6, 2) }), ['drape', { 料: R.cream, 到: 0.68, 花纹: 花.竖(R.cream, R.jade, 6, 2), 边: R.jade }], ['crop', {}]] },
  'woman': { 从: 'townswoman', 上: R.red, 下: R.red, 肤带: R.肤深, 赤脚: true, 件: [['bare', { 料: R.肤深 }], ['wrapdress', { 料: R.red, 花纹: 花.横(R.red, R.ochre, 6, 2) }], 裙(R.red, { 从: -1, 到: 0.93, 正: [7, 9], 侧: [5.5, 7], 清: true, 花纹: 花.横(R.red, R.ochre, 6, 2) }), ['beads', {}], ['kerchief', { 料: R.red, 花纹: 花.横(R.red, R.ochre, 4, 1), 深: 7, 结: '顶' }]] },
  'woman-2': { 从: 'townswoman-3', 上: R.indigo, 下: R.indigo, 肤带: R.肤深, 赤脚: true, 件: [['bare', { 料: R.肤深 }], ['wrapdress', { 料: R.indigo, 花纹: 花.点(R.indigo, R.linen, 4) }], 裙(R.indigo, { 从: -1, 到: 0.93, 正: [7, 9], 侧: [5.5, 7], 清: true, 花纹: 花.点(R.indigo, R.linen, 4) }), ['beads', { 色: REDS }], ['kerchief', { 料: R.linen, 深: 7 }], ['basket', {}]] },
  'woman-3': { 从: 'townswoman-2', 上: R.linen, 下: R.jade, 肤带: R.肤深, 赤脚: true, 件: [裙(R.jade, { 从: 0, 到: 0.93, 正: [7, 9], 侧: [5.5, 7], 清: true, 花纹: 花.格(R.jade, R.ochre, 6) }), ['beads', {}], ['kerchief', { 料: R.ochre, 花纹: 花.点(R.ochre, R.wine, 4), 深: 7, 结: '顶' }]] },
  'porter': { 从: 'stevedore-2', 上: R.肤深, 赤膊: true, 下: R.cream, 肤带: R.肤深, 赤脚: true, 件: [['bare', { 料: R.肤深 }], 裙(R.cream, { 从: -2, 到: 0.74, 正: [7, 8.5] }), ['trim', { 宽: 8.4, 到: 10 }], ['crop', {}], ['headband', { 料: R.red }]] },
  'fisherman': { 从: 'stevedore-3', 上: R.肤深, 赤膊: true, 下: R.indigo, 肤带: R.肤深, 赤脚: true, 件: [['bare', { 料: R.肤深 }], 裙(R.indigo, { 从: -2, 到: 0.74, 正: [7, 8.5], 花纹: 花.格(R.indigo, R.faded, 5) }), 帽({ 料: R.straw, 檐: 12.5, 高: 2, 深: 6 })] },
  'vendor': { 从: 'vendor', 上: R.肤深, 赤膊: true, 下: R.ochre, 肤带: R.肤深, 赤脚: true, 件: [['bare', { 料: R.肤深 }], ['wrapdress', { 料: R.ochre, 花纹: 花.竖(R.ochre, R.wine, 5, 2) }], 裙(R.ochre, { 从: -1, 到: 0.91, 正: [7, 9], 侧: [5.5, 7], 清: true, 花纹: 花.竖(R.ochre, R.wine, 5, 2) }), ['kerchief', { 料: R.wine, 深: 7 }], ['basket', { 果: [R.sage, R.ochre] }]] },
  'chief': { 从: 'friar', 上: R.肤深, 赤膊: true, 下: R.red, 肤带: R.肤深, 赤脚: true, 件: [['bare', { 料: R.肤深 }], 裙(R.red, { 从: -2, 到: 0.92, 正: [8, 10], 侧: [6, 7.5], 花纹: 花.彩条(R.red, R.ochre, R.jade, R.ochre), 清: true }), ['drape', { 料: R.red, 到: 0.72, 花纹: 花.彩条(R.red, R.ochre, R.jade, R.ochre), 边: R.ochre }], ['crop', {}], ['beard', { 料: R.grey, 长: 1 }], ['circlet'], ['beads', {}]] },
  'child': { 从: 'child', 上: R.肤深, 赤膊: true, 下: R.ochre, 肤带: R.肤深, 赤脚: true, 件: [['bare', { 料: R.肤深 }], 裙(R.ochre, { 从: -2, 到: 0.8, 正: [5.5, 7], 侧: [4.5, 5.5], 花纹: 花.横(R.ochre, R.red, 5, 2) }), ['crop', {}]] },
});
// 萨尔瓦多的非洲裔和混血居民
人('br', {
  'townsman': { 从: 'townsman', 上: R.linen, 下: R.indigo, 带: R.red, 肤带: R.肤深, 件: [['crop', {}], 帽({ 料: R.straw, 檐: 12, 高: 2, 深: 6, 带: R.red })] },
  'townsman-2': { 从: 'clerk', 上: R.teal, 下: R.linen, 袜: R.white, 外套: true, 襟: R.ochre, 肤带: R.肤棕, 件: [帽({ 料: R.black, 檐: 12, 高: 2, 深: 6 })] },
  'woman': { 从: 'townswoman', 上: R.linen, 下: R.linen, 肤带: R.肤深, 件: [['shawl', { 料: R.indigo, 花纹: 花.竖(R.indigo, R.linen, 5, 1), 深: 9, 开: 0.6, 穗: R.linen }], ['beads', {}], ['kerchief', { 料: R.linen, 深: 7, 结: '顶' }]] },
  'woman-2': { 从: 'townswoman-3', 上: R.linen, 下: R.red, 下花: 花.竖(R.red, R.cream, 7, 2), 肤带: R.肤棕, 件: [['shawl', { 料: R.ochre, 深: 7, 开: 0.7, 穗: R.red }], ['beads', { 色: REDS }], ['kerchief', { 料: R.ochre, 花纹: 花.横(R.ochre, R.red, 4, 1), 深: 7, 结: '后' }]] },
  'woman-3': { 从: 'townswoman-2', 上: R.linen, 下: R.jade, 肤带: R.肤深, 件: [['drape', { 料: R.wine, 到: 0.62, 边: R.ochre }], ['beads', {}], ['kerchief', { 料: R.linen, 花纹: 花.点(R.linen, R.indigo, 4), 深: 7, 结: '前' }]] },
  'porter': { 从: 'stevedore-2', 上: R.肤深, 赤膊: true, 下: R.linen, 肤带: R.肤深, 赤脚: true, 件: [['bare', { 料: R.肤深 }], ['obi', { 料: R.indigo, 高: 2 }], ['towel', { 料: R.linen }], ['kerchief', { 料: R.linen, 深: 6, 结: '后' }]] },
  'vendor': { 从: 'vendor', 上: R.linen, 下: R.ochre, 肤带: R.肤深, 赤脚: true, 件: [['shawl', { 料: R.red, 深: 5, 开: 0.7 }], ['apron', { 料: R.linen }], ['kerchief', { 料: R.linen, 深: 7 }], ['basket', { 果: [R.ochre, R.red, R.sage] }]] },
  'child': { 从: 'child', 上: R.linen, 下: R.linen, 带: R.indigo, 肤带: R.肤深, 赤脚: true, 件: [['crop', {}]] },
});
// 韦拉克鲁斯的印第安人和混血居民
人('mx', {
  'townsman': { 从: 'townsman', 上: R.linen, 下: R.linen, 肤带: R.肤铜, 赤脚: true, 件: [['serape', { 料: R.indigo, 花纹: 花.横(R.indigo, R.red, 6, 2) }], 帽({ 料: R.straw, 檐: 14, 高: 4, 深: 6 })] },
  'townsman-2': { 从: 'clerk', 上: R.brown, 下: R.black, 袜: R.white, 带: R.red, 肤带: R.肤铜, 件: [['collar', { 宽: 4.5, 深: 2 }], 帽({ 料: R.black, 檐: 13.5, 高: 2, 深: 6, 带: R.ochre })] },
  'woman': { 从: 'townswoman', 上: R.linen, 下: R.wine, 肤带: R.肤铜, 赤脚: true, 件: [['shawl', { 料: R.indigo, 花纹: 花.竖(R.indigo, R.faded, 4, 1), 深: 9, 开: 0.35, 穗: R.faded }], ['sleek', { 分: R.肤铜[2] }], ['braids', {}]] },
  'woman-2': { 从: 'townswoman-2', 上: R.linen, 下: R.indigo, 肤带: R.肤铜, 赤脚: true, 件: [['huipil', { 料: R.linen, 边: R.red }], ['sleek', { 分: R.肤铜[2] }], ['braids', { 绳: hex('#4d86a8') }]] },
  'woman-3': { 从: 'townswoman-3', 上: R.cream, 下: R.ochre, 肤带: R.肤铜, 头: 'veil', 巾: R.faded, 件: [] },
  'porter': { 从: 'stevedore-3', 上: R.linen, 下: R.linen, 带: R.red, 肤带: R.肤铜, 赤脚: true, 件: [['trim', { 宽: 8.6, 到: 9 }], ['headband', { 料: R.hemp, 发: true }], ['towel', { 料: R.hemp }]] },
  'vendor': { 从: 'vendor', 上: R.linen, 下: R.red, 肤带: R.肤铜, 赤脚: true, 件: [['huipil', { 料: R.linen, 边: R.jade }], ['sleek', { 分: R.肤铜[2] }], ['braids', {}], 帽({ 料: R.straw, 檐: 12.5, 高: 2, 深: 5 })] },
  'muleteer': { 从: 'shipwright', 上: R.sogan, 下: R.brown, 肤带: R.肤铜, 件: [['serape', { 料: R.red, 花纹: 花.横(R.red, R.ochre, 5, 1) }], 帽({ 料: R.sogan, 檐: 14.5, 高: 3, 深: 6, 带: R.red })] },
  'child': { 从: 'child', 上: R.linen, 下: R.linen, 带: R.red, 肤带: R.肤铜, 赤脚: true, 件: [帽({ 料: R.straw, 檐: 11, 高: 1, 深: 5 })] },
});

for (const [名, 装] of Object.entries(样)) {
  const 站 = {}; // 每个朝向站立帧的头宽，走路时帽子不忽大忽小
  const meta = JSON.parse(readFileSync(new URL(`${装.从}.json`, DIR)));
  const { w, h, px } = readPngRgba(readFileSync(new URL(`${装.从}.png`, DIR)));
  if (装.件) 修底(装.从, px, w, meta);
  const out = new Uint8Array(px);
  const { frameWidth: W, frameHeight: H, columns, rows } = meta;
  const dirOf = Object.fromEntries(Object.entries(meta.directions).map(([k, v]) => [v, k]));
  for (let ry = 0; ry < rows; ry++) for (let cx = 0; cx < columns; cx++) {
    const X0 = cx * W, Y0 = ry * H, dir = dirOf[ry];
    const get = (x, y) => { if (x < 0 || y < 0 || x >= W || y >= H) return null; const i = ((Y0 + y) * w + X0 + x) * 4; return px[i + 3] > 127 ? [px[i], px[i + 1], px[i + 2]] : null; };
    const put = (x, y, c) => { if (x < 0 || y < 0 || x >= W || y >= H) return; const i = ((Y0 + y) * w + X0 + x) * 4; out[i] = c[0]; out[i + 1] = c[1]; out[i + 2] = c[2]; out[i + 3] = 255; };
    const wipe = (x, y) => { const i = ((Y0 + y) * w + X0 + x) * 4; out[i] = out[i + 1] = out[i + 2] = out[i + 3] = 0; };
    const span = (y) => { let a = W, b = -1; for (let x = 0; x < W; x++) if (get(x, y)) { a = Math.min(a, x); b = x; } return b < 0 ? null : [a, b]; };
    let top = 0; while (top < H && !span(top)) top++;
    if (top === H) continue;
    let bot = H - 1; while (!span(bot)) bot--;
    const tall = bot - top + 1, k = tall / 62;
    const yh = top + Math.round(tall * 0.315), yw = top + Math.round(tall * (装.腰 ?? 0.6)), yf = bot - Math.round(tall * 0.075);
    let hx = 0, n = 0; // 头的中线
    for (let y = top + Math.round(8 * k); y < top + Math.round(16 * k); y++) { const s = span(y); if (s) { hx += (s[0] + s[1]) / 2; n++; } }
    hx = Math.round(hx / n);
    const headHalf = Math.max(...Array.from({ length: Math.round(12 * k) }, (_, i) => { const s = span(top + 3 + i); return s ? Math.min(9 * k, Math.max(hx - s[0], s[1] - hx)) : 0; }));

    for (let y = top; y <= bot; y++) for (let x = 0; x < W; x++) {
      const c = get(x, y);
      if (!c) continue;
      const v = lum(c), skin = isSkin(c);
      if (y < yh) {
        const 发光 = 装.件 && !装.光头 && skin && (dir === 'up' ? y < top + 15 * k : dir !== 'down' && v < 0.44 && y < top + 13 * k && (x - hx) * (dir === 'left' ? -1 : 1) < 2); // 棕发的亮处也算头发
        if ((skin && !发光) || v < 0.09) continue;
        if (装.光头 && y < top + 5 * k) continue; // 修士剃光的头顶
        const 脸里 = dir === 'down' && y > top + 11 * k && Math.abs(x - hx) < headHalf * 0.62;
        if (脸里) continue; // 眼白、嘴
        put(x, y, at(装.发 ?? R.hair, Math.min(0.99, v * 1.25)));
      } else if (y < yw) {
        const 手 = y > top + tall * 0.47 && skin;
        if (手 || (装.赤膊 && skin)) continue;
        if (v < 0.075) continue;
        put(x, y, at(装.上花?.(x - hx, y - top) ?? 装.上, Math.min(0.99, v * 1.22 + (skin ? -0.12 : 0.05))));
        if (y === yh && dir === 'down' && !装.赤膊) put(x, y, at(装.上, 0.85));
      } else if (y < yf) {
        const s = span(y);
        if (skin && y < top + tall * 0.7 && (x - s[0] < 7 || s[1] - x < 7)) continue;
        if (skin && 装.件 && 真肤(c) && (dir === 'left' || dir === 'right') && y < top + tall * 0.72) continue; // 侧面的手在裙子前面
        if (v < 0.075) continue;
        put(x, y, at(装.袜 && y > top + tall * 0.8 ? 装.袜 : 装.下花?.(x - hx, y - top) ?? 装.下, Math.min(0.99, v * 1.25 + 0.04 + (装.袜 && y > top + tall * 0.8 ? 0.22 : 0))));
      } else if (v >= 0.06) put(x, y, 装.赤脚 ? 装.肤带[v < 0.12 ? 0 : v < 0.25 ? 2 : 3] : at(装.鞋 ?? R.shoe, v * (装.鞋 ? 1.9 : 1.2)));
    }
    if (装.肤) for (let y = top; y <= bot; y++) for (let x = 0; x < W; x++) { const c = get(x, y), i = ((Y0 + y) * w + X0 + x) * 4; if (c && isSkin(c) && out[i] === c[0] && out[i + 1] === c[1]) put(x, y, [c[0] * 装.肤, c[1] * (装.肤 - 0.05), c[2] * (装.肤 - 0.08)].map(Math.round)); }
    if (装.肤带) for (let y = top; y < yf; y++) for (let x = 0; x < W; x++) { // 按明暗挑肤色带里的一级
      const c = get(x, y), i = ((Y0 + y) * w + X0 + x) * 4;
      if (!c || out[i] !== c[0] || out[i + 1] !== c[1] || out[i + 2] !== c[2]) continue;
      const v = lum(c);
      if (装.从 === 'child' && dir === 'down' && y > top + 12 && y < top + 16 && !isSkin(c) && v > 0.5) put(x, y, 装.肤带[1]); // 嘴
      else if (isSkin(c)) put(x, y, 装.肤带[v < 0.36 ? 0 : v < 0.44 ? 1 : v < 0.55 ? 2 : v < 0.68 ? 3 : 4]);
      else if (y < yh && c[0] - c[2] > 25 && v > 0.13 && v < 0.6) put(x, y, 装.肤带[v < 0.28 ? 0 : 1]); // 眉、鼻影、嘴
    }
    const side = dir === 'left' ? -1 : dir === 'right' ? 1 : 0;
    // 右衽：一条斜的衣襟
    const 英 = 名.startsWith('en-') || 装.外套;
    if (英 && dir === 'down') { // 敞开的外套：白领巾、背心、一排扣子
      for (let y = yh; y < yw; y++) for (let x = hx - 2; x <= hx + 2; x++) {
        const c = get(x, y); if (!c || isSkin(c) && y > yh + 8 * k) continue;
        if (y < yh + 4 * k && Math.abs(x - hx) < 3 - (y - yh) * 0.5) put(x, y, at(R.white, 0.92 - Math.abs(x - hx) * 0.12));
        else if (装.襟) put(x, y, Math.abs(x - hx) === 2 ? at(装.上, 0.08) : x === hx && (y - yh) % 3 === 0 ? GOLD : at(装.襟, 0.72 - (x - hx) * 0.08));
      }
    }
    if (!英 && (!装.件 || 装.斜) && dir === 'down' && !装.赤膊 && 装.头 !== 'veil') for (let i = 0; i < 10 * k; i++) { const y = yh + 1 + i, x = hx - 1 + Math.round(Math.min(7, i * 1.1)); if (get(x, y) && y < yw) put(x, y, at(装.上, i % 4 === 3 ? 0.95 : 0.12)); }
    if (装.带) for (let y = yw - Math.round(3 * k); y < yw + 1; y++) for (let x = 0; x < W; x++) { const c = get(x, y); if (c && !isSkin(c) && lum(c) >= 0.075) put(x, y, at(装.带, Math.min(0.95, lum(c) * 1.2 + ((x + y) % 4 === 0 ? -0.05 : 0.12)))); } // 腰带
    // 辫子
    if (装.辫) {
      const L = Math.round(tall * 0.36);
      const step = cx % 4 === 1 ? 1 : cx % 4 === 3 ? -1 : 0;
      for (let i = 0; i < L; i++) {
        const y = yh - 3 + i;
        const s = span(Math.min(yh + 2, y));
        const bx = dir === 'up' ? hx + (i > L * 0.5 ? step : 0) : side && s ? Math.round(side > 0 ? Math.max(s[0], hx - 8 * k) : Math.min(s[1], hx + 8 * k)) - side * (i > L * 0.55 ? 1 + Math.abs(step) : i > 4 ? 1 : 0) : null;
        if (bx === null) break;
        const c = i > L - 4 ? REDS : R.hair[i % 3 === 0 ? 3 : 1];
        put(bx, y, c); put(bx + 1, y, i > L - 4 ? REDS : R.hair[i % 3 === 0 ? 1 : 0]);
        if (i > 2 && i < L * 0.6) put(bx - 1, y, R.hair[0]);
      }
    }
    if (装.件?.length) {
      站[dir] ??= headHalf;
      const cur = (x, y) => { if (x < 0 || y < 0 || x >= W || y >= H) return null; const i = ((Y0 + y) * w + X0 + x) * 4; return out[i + 3] ? [out[i], out[i + 1], out[i + 2]] : null; };
      const 笔 = { get, cur, put, wipe, span, dir, side, top, bot, tall, k, yh, yw, yf, hx, hh: 站[dir], 肤: 装.肤带 ?? R.skin };
      for (const [件名, 参 = {}] of 装.件) 件[件名](笔, 参);
    }
    // 头饰
    const cone = (half, up, down, paint) => {
      const y0 = top - up, y1 = top + down;
      for (let y = y0; y <= y1; y++) {
        const f = (y - y0) / (y1 - y0), wd = Math.max(1, half * (0.1 + 0.9 * f ** 0.9));
        for (let x = Math.round(hx - wd); x <= Math.round(hx + wd); x++) put(x, y, paint((x - hx) / wd, f, x, y, y === y1 || Math.abs(x - hx) >= wd - 0.8));
      }
      for (let x = Math.round(hx - half * 0.72); x <= hx + half * 0.72; x++) if (get(x, y1 + 1)) put(x, y1 + 1, R.hair[0]); // 帽檐的影子
    };
    if (装.头 === 'douli') cone(14 * k, 3, Math.round(6 * k), (u, f, x, y, edge) => edge ? R.straw[f > 0.95 ? 0 : 1] : at(R.straw, 0.86 - (u + 1) * 0.24 - ((Math.round(f * 9)) % 3 === 0 ? 0.16 : 0) + (f < 0.2 ? -0.2 : 0)));
    if (装.头 === 'official') {
      cone(11.5 * k, 2, Math.round(6 * k), (u, f, x, y, edge) => edge ? R.black[0] : f > 0.84 ? at(R.black, 0.5) : (x + y) % 3 === 0 ? at(R.red, 0.45) : at(R.red, 0.86 - (u + 1) * 0.2));
      put(hx, top - 3, GOLD); put(hx, top - 4, GOLD);
    }
    if (装.头 === 'tricorne') {
      if (装.发) for (const s of dir === 'up' ? [-1, 0, 1] : side ? [-side] : [-1, 1]) for (let y = top + Math.round(8 * k); y < yh + 5 * k; y++) for (let j = -2; j <= 2; j++) { // 垂到肩上的卷发
        const x = Math.round(hx + s * (headHalf - (side ? 2.5 : 0.5)) + j);
        if (Math.abs(j) === 2 && y % 4 < 2) continue;
        put(x, y, at(装.发, 0.72 - (y % 4 === 0 ? 0.36 : 0) - (j + 2) * 0.06));
      }
      const y1 = top + Math.round(5.5 * k), W1 = headHalf + (side ? 4 : 4.6), crown = headHalf * 0.72;
      for (let y = top - 2; y <= y1; y++) for (let x = Math.round(hx - W1); x <= Math.round(hx + W1); x++) {
        const u = (x - hx) / W1, brim = y1 - Math.round((side ? 2.5 + 2.2 * u * side : 2.2 + 2.6 * u * u) * k + 1.5); // 三边翻起的帽檐
        const inBrim = y >= brim && y <= y1 - Math.round(1.8 * u * u), inCrown = Math.abs(x - hx) < crown * Math.sqrt(Math.max(0, 1 - ((y1 - y) / (y1 - top + 2.4)) ** 3));
        if (inBrim) put(x, y, y === brim ? (装.发 ? GOLD : R.black[3]) : at(R.black, 0.42 - u * 0.16));
        else if (inCrown && y < brim) put(x, y, at(R.black, 0.6 - (x - hx) / crown * 0.2));
      }
    }
    if (装.头 === 'mobcap' || 装.头 === 'cap') {
      const 白 = 装.头 === 'mobcap', 巾 = 白 ? R.white : 装.巾, half = headHalf + (白 ? 1.2 : 0.8), dn = Math.round((白 ? 8 : 6.5) * k);
      for (let y = top - 1; y <= top + dn; y++) {
        const f = (y - top + 1) / (dn + 1), wd = half * Math.sqrt(Math.max(0, 1 - (1 - f) ** 2.2)) + (白 && y > top + dn - 2 ? 0.8 : 0);
        for (let x = Math.round(hx - wd); x <= Math.round(hx + wd); x++) put(x, y, y >= top + dn - 1 ? at(巾, 白 ? ((x + y) % 2 ? 0.95 : 0.6) : 0.35) : at(巾, 0.9 - ((x - hx) / (wd || 1) + 1) * 0.17 ));
        if (白 && y >= top + dn - 3 && y < top + dn - 1) for (let x = Math.round(hx - wd); x <= Math.round(hx + wd); x++) put(x, y, at(装.上, 0.7 - (x - hx) / wd * 0.2)); // 帽上的缎带
      }
    }
    if (装.头 === 'skullcap') {
      const half = headHalf + 0.6, dn = Math.round(6 * k);
      for (let y = top - 1; y <= top + dn; y++) {
        const f = (y - top + 1) / (dn + 1), wd = half * Math.sqrt(1 - (1 - f) ** 2.4);
        for (let x = Math.round(hx - wd); x <= Math.round(hx + wd); x++) put(x, y, y >= top + dn - 1 ? R.black[(x - hx) < -2 ? 2 : 1] : at(R.black, 0.62 - ((x - hx) / wd + 1) * 0.25 - (Math.abs(x - hx) % 4 === 3 ? 0.18 : 0)));
      }
      put(hx, top - 2, REDS); put(hx + 1, top - 2, REDS); put(hx, top - 3, REDS);
      if (dir === 'down') put(hx, top + dn - 1, hex('#8fc3ae'));
    }
    if (装.头 === 'turban') {
      const half = headHalf + 1.6, dn = Math.round(8 * k);
      for (let y = top - 2; y <= top + dn; y++) {
        const f = (y - top + 2) / (dn + 2), wd = half * Math.sqrt(Math.max(0, 1 - (Math.max(0, 0.62 - f) / 0.62) ** 2)) * (f > 0.8 ? 0.93 : 1);
        for (let x = Math.round(hx - wd); x <= Math.round(hx + wd); x++) { const u = (x - hx) / (wd || 1); put(x, y, Math.abs(x - hx) > wd - 0.8 || y === top - 2 ? 装.巾[0] : at(装.巾, 0.92 - (u + 1) * 0.2 - ((y * 2 + Math.round(x * 0.9 * (side || 1))) % 6 < 2 ? 0.24 : 0) - (f > 0.8 ? 0.12 : 0))); }
      }
    }
    if (装.头 === 'shaved' || 装.头 === 'tuft') {
      const dn = Math.round((装.头 === 'tuft' ? 9 : 8) * k);
      for (let y = top; y <= top + dn; y++) for (let x = 0; x < W; x++) {
        const s = span(y);
        if (!s || !get(x, y)) continue;
        const rim = x === s[0] || x === s[1] || y === top;
        const 前 = dir === 'down' ? Math.abs(x - hx) < headHalf - 1.5 : side ? (x - hx) * side > -1 - (y - top) * 0.25 : false;
        // 收掉蓬乱的发丝，剃光的额头要圆
        const e = Math.hypot((x - hx) / (headHalf + 0.2), (y - top - 9 * k) / (9 * k));
        if (e > 1.02) { wipe(x, y); continue; }
        if (e > 0.9 || (rim && e > 0.85)) { put(x, y, hex('#3a2116')); continue; }
        if (前 || 装.头 === 'tuft') put(x, y, at(R.skin, 0.8 - (x - hx) / headHalf * 0.22 + (y < top + 3 ? 0.1 : 0)));
        else put(x, y, R.hair[(x + y) % 5 === 0 ? 2 : 1]);
      }
      if (装.头 === 'tuft') { for (const [a, b] of [[0, 0], [-1, 0], [1, 0], [0, -1], [1, -1], [0, -2], [-1, 1], [1, 1], [0, 1], [2, 0]]) put(hx + a, top + b, R.hair[1 + ((a + b) & 1)]); put(hx, top + 1, REDS); put(hx + 1, top + 1, REDS); }
    }
    if (装.头 === 'wrap') for (let y = top; y < top + 9 * k; y++) for (let x = 0; x < W; x++) { const c = get(x, y); if (c && lum(c) > 0.075 && !(isSkin(c) && y > top + 5 * k)) put(x, y, at(装.巾, Math.min(0.99, lum(c) * 1.15 + ((x + y) % 5 === 0 ? -0.12 : 0.08)))); }
    if (装.头 === 'veil' || 装.头 === 'keffiyeh') { // 从头顶披到肩上的布，正面露出脸
      const 帕 = 装.头 === 'keffiyeh', y1 = yh + Math.round((帕 ? 7 : 9) * k);
      for (let y = top - 1; y <= y1; y++) {
        const f = (y - top + 1) / (y1 - top + 1), s = y > yh ? span(y) : null;
        const wd = Math.min(f < 0.62 ? (headHalf + 1.4) * Math.sqrt(1 - Math.max(0, 1 - f / 0.3) ** 2.2) : headHalf + 1.4 + (f - 0.62) * 9 * k, s ? Math.max(hx - s[0], s[1] - hx) + 1 : 99);
        for (let x = Math.round(hx - wd); x <= Math.round(hx + wd); x++) {
          const u = (x - hx) / (wd || 1), 脸 = y > top + 5.5 * k && y < yh + (帕 ? 1 : 0) && (dir === 'down' ? Math.abs(x - hx) < headHalf * 0.68 : side ? (x - hx) * side > headHalf * 0.12 : false);
          if (脸 || (y > yh + 1 && dir === 'down' && Math.abs(x - hx) < (y - yh) * 0.5)) continue;
          if (side && 帕 && y > yh && (x - hx) * side > 2) continue;
          put(x, y, Math.abs(x - hx) > wd - 0.8 || y === top - 1 ? 装.巾[1] : at(装.巾, 0.9 - (u + 1) * 0.2 - (Math.abs(x - hx + (y >> 2)) % 5 === 0 && f > 0.4 ? 0.2 : 0)));
        }
      }
      if (帕) for (let y = top + Math.round(3.4 * k); y < top + Math.round(5.6 * k); y++) for (let x = Math.round(hx - headHalf - 1.2); x <= hx + headHalf + 1.2; x++) put(x, y, R.black[(x + y) % 3 === 0 ? 2 : 0]); // 头箍
    }
    if (装.件 && 装.头 === 'veil' && side) for (let y = yh - 2; y <= yh + 3; y++) for (let x = 0; x < W; x++) if (!get(x, y) && (x - hx) * side > 4) wipe(x, y); // 下巴前面不留横线
    if (装.头 === 'bun') { // 髻上一朵红花、一支簪
      const bx = side ? hx - side * 6 : dir === 'up' ? hx + 4 : hx + 6, by = top + 4;
      for (const [a, b] of [[0, 0], [1, 0], [0, 1], [-1, 0], [0, -1]]) put(bx + a, by + b, a || b ? REDS : GOLD);
      put(side ? hx - side * 9 : hx - 7, top + 6, GOLD);
    }
  }
  // 写 PNG
  const raw = Buffer.alloc(h * (w * 4 + 1));
  for (let y = 0; y < h; y++) Buffer.from(out.buffer, y * w * 4, w * 4).copy(raw, y * (w * 4 + 1) + 1);
  const chunk = (t, d) => { const b = Buffer.alloc(12 + d.length); b.writeUInt32BE(d.length); b.write(t, 4, 'latin1'); d.copy(b, 8); b.writeUInt32BE(crc32(b.subarray(4, 8 + d.length)), 8 + d.length); return b; };
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 6;
  writeFileSync(new URL(`${名}.png`, DIR), Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]));
  const colours = new Set(); for (let i = 0; i < out.length; i += 4) if (out[i + 3]) colours.add((out[i] << 16) | (out[i + 1] << 8) | out[i + 2]);
  writeFileSync(new URL(`${名}.json`, DIR), JSON.stringify({ ...meta, name: 名, image: `${名}.png`, paletteSize: colours.size, source: { file: `${装.从}.png` }, generator: 'tools/sprites/minnan.mjs' }, null, 2) + '\n');
}
console.log(Object.keys(样).length, '张');
