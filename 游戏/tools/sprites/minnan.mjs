// 从现有人物图衍生出 18 世纪闽南人的样子：剃发留辫、瓜皮帽、斗笠、凉帽、长衫、短褂、发髻。
// 动作和脸沿用原图，衣服按上身/下身/鞋三段换色，头饰和辫子逐帧画上去。
// 后面还有伦敦、阿勒颇、18 座新城，朝鲜、琉球，和非洲、美洲、澳洲新港的人：新城的衣帽由一件件“件”拼起来，见 件 和 人(...)。
// 1700 年前后各地的穿着是凭一般知识画的，没有逐件查出处。
// 用法：node tools/sprites/minnan.mjs  → 写出 public/sprites/npc/{min,in,en,sy,nl,ib,it,ot,ar,mg,ba,mn,jp,wa,br,mx,kr,ry,sw,pe,na,af,kh,mk,yo,eg,tn}-*.png/.json
import { readFileSync, writeFileSync } from 'node:fs';
import { deflateSync, crc32 } from 'node:zlib';
import { readPngRgba } from './png.ts';

const DIR = new URL('../../public/sprites/npc/', import.meta.url);
const hex = (s) => [1, 3, 5].map((i) => parseInt(s.slice(i, i + 2), 16));
const mix = (a, b, t) => [
  Math.round(a[0] + (b[0] - a[0]) * t),
  Math.round(a[1] + (b[1] - a[1]) * t),
  Math.round(a[2] + (b[2] - a[2]) * t),
];
const ramp = (...s) => s.map(hex);
const R = {
  hair: ramp('#0e0c10', '#1b181d', '#2c272c', '#443d40'),
  indigo: ramp('#141b2c', '#212f4a', '#33476a', '#4d668c', '#7389a8'),
  faded: ramp('#25303c', '#3b4c5c', '#5a6e7e', '#7f929c', '#a5b2b4'),
  hemp: ramp('#3f3528', '#66583f', '#8d7c5b', '#b2a27c', '#d0c39f'),
  brown: ramp('#21160f', '#38271a', '#543c28', '#735539', '#94724e'),
  black: ramp('#0d0d12', '#191a22', '#292b35', '#3f424d', '#5e636e'),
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
// 在色带相邻两级间插入过渡阶，既保留手绘底图的衣褶层次，又严格限制调色板不泛滥
const 细带表 = new WeakMap();
const 细带 = (rp) => {
  let out = 细带表.get(rp);
  if (!out) {
    out = [];
    for (let i = 0; i < rp.length - 1; i++) {
      out.push(rp[i], mix(rp[i], rp[i + 1], 0.5));
    }
    out.push(rp[rp.length - 1]);
    细带表.set(rp, out);
  }
  return out;
};
const at = (rp, v) => {
  const s = 细带(rp);
  return s[Math.max(0, Math.min(s.length - 1, Math.floor((v || 0) * s.length)))];
};

// ---- 18 座新城用的衣帽件。每件是 (画笔, 参数) => 逐帧画上去 ----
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
  // 把两条裤腿连成一幅：筒裙、纱笼、长袍下摆、和服。保留双腿迈步明暗与抬起的那只脚，避免“独腿木桶”
  skirt(p, { 料, 花纹, 从 = 0, 到 = 0.9, 正 = [7, 8], 侧 = [5, 6.5], 边, 清 }) {
    const y0 = p.yw + Math.round(从 * p.k);
    // 给双脚留出抬步空间：普通筒裙/长袍停在踝上，长裙/和服最多到脚背上方，绝不吞掉迈步抬起的后脚
    const maxY1 = p.bot - Math.round((到 > 0.91 ? 4.2 : 5.2) * p.k);
    const y1 = Math.min(p.top + Math.round(p.tall * 到), maxY1);
    let a = 99, b = -99;
    for (let y = p.top + Math.round(p.tall * 0.74); y <= y1; y++) {
      const s = p.span(y);
      if (s) { a = Math.min(a, s[0] - p.hx); b = Math.max(b, s[1] - p.hx); }
    }
    const [h0, h1] = (p.side ? 侧 : 正).map((v) => v * p.k);
    if (清) {
      const 近手 = (x, y) => {
        for (let v = -2; v <= 2; v++) for (let u = -2; u <= 2; u++) {
          const c = p.get(x + u, y + v);
          if (c && (真肤(c) || (isSkin(c) && y < p.top + p.tall * 0.62))) return true;
        }
        return false;
      };
      // 只修剪踝线以上的宽裙摆，绝不擦掉抬起的那只鞋脚
      const wipeEnd = Math.min(y1 + 1, p.yf - 1);
      for (let y = y0; y <= wipeEnd; y++) {
        const w = h0 + ((h1 - h0) * (y - y0)) / Math.max(1, y1 - y0);
        for (let x = 0; x < W0; x++) {
          if (p.get(x, y) && Math.abs(x - p.hx) > w + 0.5 && !(y < p.top + p.tall * 0.74 && Math.abs(x - p.hx) < 16 && 近手(x, y))) {
            p.wipe(x, y);
          }
        }
      }
      // 同时扫描站立脚与抬步脚（bot-8..bot），防止只认单脚导致整条裙子斜歪成独腿柱
      a = 0; b = 0;
      for (let y = Math.max(y0, p.bot - Math.round(8 * p.k)); y <= p.bot; y++) {
        const s = p.span(y);
        if (s) {
          a = Math.min(a, Math.max(-h1 - 2.2, s[0] - p.hx + 1.5));
          b = Math.max(b, Math.min(h1 + 2.2, s[1] - p.hx - 1.5));
        }
      }
    }
    a = Math.min(a, -h1);
    b = Math.max(b, h1);
    // 检测每一列脚面抬起的高度，让裙摆在下沿随脚步自然微拱 1~2px
    const 脚顶 = (x) => {
      for (let y = y1 - 1; y <= p.bot; y++) {
        if (p.get(x, y)) return y;
      }
      return p.bot + 1;
    };
    for (let x = Math.round(p.hx - Math.abs(a) - 2); x <= Math.round(p.hx + Math.abs(b) + 2); x++) {
      // 逐行绘制
      for (let y = y0; y <= y1; y++) {
        const f = (y - y0) / Math.max(1, y1 - y0);
        const l = Math.round(p.hx - h0 + (a + h0) * f);
        const r = Math.round(p.hx + h0 + (b - h0) * f);
        if (x < l || x > r) continue;
        // 下沿弧线：两侧微收，且若下方紧贴抬起的脚背则顺势上提 1px，露出双脚动态
        const u = (2 * (x - l)) / Math.max(1, r - l) - 1;
        const 抬脚 = !p.get(x, p.bot) && p.get(x, p.bot - 3) ? 1 : 0;
        const localY1 = y1 - 抬脚 - (Math.abs(u) > 0.82 && r - l >= 10 ? 1 : 0);
        if (y > localY1) continue;
        const c = p.get(x, y);
        if (c && 真肤(c) && y < p.top + p.tall * 0.72 && (p.side || Math.abs(x - p.hx) > 7.5 * p.k)) continue; // 手在裙子前面
        const rp = 花纹 ? 花纹(x - p.hx, y - p.top) : 料;
        // 融合原图双腿/裙摆的光影起伏，中间加一道柔和迈步垂褶，彻底告别僵硬木桶
        const legShade = c ? (lum(c) - 0.34) * 0.38 : -0.06;
        const centerCrease = !p.side && f > 0.28 && Math.abs(x - p.hx) <= 1 && !c ? -0.14 : 0;
        const pleat = mod(x - l, 4) === 3 && f > 0.18 ? -0.12 : 0;
        const val = Math.max(0.06, Math.min(0.96, 0.7 - u * 0.18 + legShade + centerCrease + pleat));
        p.put(
          x,
          y,
          x === l || x === r
            ? 料[0]
            : y === localY1
              ? at(边 ?? 料, 边 ? 0.76 : 0.24)
              : at(rp, val),
        );
      }
      void 脚顶;
    }
    // 迈步帧里后脚在原裤装里抬得较高，被长裙下沿遮住后会像“独腿跳”；在裙摆下沿另一侧补露 2px 微抬的后脚尖（不触底线 bot，不影响 baseline）
    if (!p.side && y1 >= p.bot - Math.round(5.6 * p.k) && p.bot - y1 >= 3) {
      let leftFoot = false, rightFoot = false;
      for (let y = y1 + 1; y <= p.bot; y++) {
        for (let x = p.hx - 8; x < p.hx; x++) if (p.cur(x, y)) leftFoot = true;
        for (let x = p.hx + 1; x <= p.hx + 8; x++) if (p.cur(x, y)) rightFoot = true;
      }
      if (leftFoot !== rightFoot) {
        const s = leftFoot ? 1 : -1;
        const fx = p.hx + s * Math.max(2, Math.round(2.5 * p.k));
        const fy = y1 + 1;
        if (fy < p.bot) {
          const fc = p.鞋带;
          for (let dx = -1; dx <= 1; dx++) {
            p.put(fx + dx, fy, dx === 0 ? fc[2] : fc[0]);
            if (fy + 1 < p.bot) p.put(fx + dx, fy + 1, fc[0]);
          }
        }
      }
    }
  },
  collar(p, { 料 = R.linen, 宽 = 6, 深 = 3 }) {
    for (let i = 0; i <= 深; i++) for (let x = Math.round(p.hx - 宽 * p.k); x <= p.hx + 宽 * p.k; x++) {
      if (!p.cur(x, p.yh + i) || (p.dir === 'down' && i > 1 && Math.abs(x - p.hx) < i - 0.5)) continue;
      p.put(x, p.yh + i, at(料, i === 深 ? 0.45 : 0.95 - ((x - p.hx) / 宽 / p.k + 1) * 0.12));
    }
  },
  // 不跟手臂摆动的斗篷：正面露一条前襟，背面整幅但保留肩线轮廓
  cape(p, { 料 = R.black, 到 = 0.8, 开 = 4.5, 里 }) {
    const y1 = p.top + Math.round(p.tall * 到);
    for (let y = p.yh + 1; y <= y1; y++) {
      const f = (y - p.yh - 1) / Math.max(1, y1 - p.yh - 1);
      const wd = Math.min(11.2, 5.6 + ((y - p.yh) * 1.45) / p.k + f * 1.4) * p.k + f * 1.0;
      let l = Math.round(p.hx - wd), r = Math.round(p.hx + wd);
      if (p.side) {
        const back = Math.min(wd, 6.8 * p.k + f * 2.8);
        [l, r] = p.side > 0 ? [Math.round(p.hx - back), Math.round(p.hx + 2 * p.k)] : [Math.round(p.hx - 2 * p.k), Math.round(p.hx + back)];
      }
      for (let x = l; x <= r; x++) {
        if (p.dir === 'down' && Math.abs(x - p.hx) < (开 + f * 1.8) * p.k) continue;
        const u = (x - p.hx) / Math.max(1, wd);
        const rim = p.dir === 'down' && Math.abs(x - p.hx) < (开 + f * 1.8) * p.k + 1.1;
        const shoulderTop = y === p.yh + 1;
        p.put(
          x,
          y,
          x === l || x === r || y === y1
            ? 料[0]
            : shoulderTop
              ? at(料, 0.76 - u * 0.16)
              : rim
                ? at(里 ?? 料, 0.75)
                : at(料, 0.62 - u * 0.22 - (mod(x - p.hx, 4) === 1 && f > 0.15 ? 0.16 : 0)),
        );
      }
    }
  },
  // 披在两肩的一块布：披肩、披巾、斗篷毯
  shawl(p, { 料, 花纹, 深 = 9, 开 = 0.4, 穗 }) {
    const d = Math.round(深 * p.k);
    for (let i = 0; i <= d; i++) {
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
  // 搭在左肩、斜过胸口的长布（纱丽的搭头、西非的大幅布、爪哇斜披巾），留出脖颈与下巴
  drape(p, { 料, 花纹, 到 = 0.66, 起 = 2, 边, 窄 }) {
    const yStart = p.yh + (p.side ? 2 : 1);
    const y1 = p.top + Math.round(p.tall * 到);
    for (let y = yStart; y <= y1; y++) for (let x = 0; x < W0; x++) {
      const c = p.get(x, y);
      if (!c) continue;
      const i = (y - p.yh) / p.k, d = (x - p.hx) / p.k;
      // 柔和弧线斜襟；侧面只在胸肩范围披覆，不糊住脖子和后脑
      const 斜 = 起 - i * 0.82;
      const 量 = p.dir === 'down'
        ? d - 斜
        : p.dir === 'up'
          ? -d - 斜
          : p.dir === 'left'
            ? (i - 1.2) + d * 0.25
            : (i - 3.6) + d * 0.45;
      if (量 < 0) continue;
      if (!p.side && p.dir === 'down' && d < -4.6 && i > 2.4) continue; // 留出右侧裸露的手臂轮廓
      if (!p.side && p.dir === 'up' && d > 4.6 && i > 2.4) continue;
      if (窄 && (p.side ? 量 > 窄 * 0.85 : 量 > 窄)) continue;
      if (isSkin(c) && y > p.top + p.tall * 0.48 && (p.side || Math.abs(d) > 5.5)) continue;
      if (lum(c) < 0.05 && !p.get(x - 1, y) !== !p.get(x + 1, y)) continue; // 留住外轮廓
      const baseLum = (lum(c) - 0.36) * 0.24;
      p.put(
        x,
        y,
        量 < 1.15
          ? at(边 ?? 料, 边 ? 0.82 : 0.22)
          : at(花纹 ? 花纹(x - p.hx, y - p.top) : 料, Math.max(0.1, Math.min(0.95, 0.76 - d * 0.02 + baseLum - (mod(x + y, 6) === 0 ? 0.14 : 0)))),
      );
    }
  },
  apron(p, { 料 = R.linen, 宽 = 5.5, 到 = 0.88 }) {
    if (p.dir === 'up') { for (let i = 0; i < 5; i++) for (const s of [-1, 1]) p.put(p.hx + s * (1 + (i >> 1)), p.yw + i, at(料, 0.8)); return; }
    const y1 = Math.min(p.top + Math.round(p.tall * 到), p.bot - Math.round(4.5 * p.k));
    for (let y = p.yw; y <= y1; y++) for (let x = Math.round(p.hx - 宽 * p.k - (y - p.yw) * 0.08); x <= Math.round(p.hx + 宽 * p.k + (y - p.yw) * 0.08); x++) {
      const c = p.get(x, y), d = x - p.hx;
      if (!c || (p.side && d * p.side < 0) || (isSkin(c) && y < p.top + p.tall * 0.72)) continue;
      p.put(x, y, y === y1 ? at(料, 0.3) : at(料, 0.92 - (d / 宽 + 1) * 0.1 - (mod(d, 4) === 2 ? 0.16 : 0)));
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
    for (let y = p.yw - 高; y < p.yw; y++) for (let x = Math.round(p.hx - (p.side ? 5 : 6.5) * p.k); x <= p.hx + (p.side ? 5 : 6.5) * p.k; x++) if (p.cur(x, y) && !(isSkin(p.get(x, y) || [0, 0, 0]) && p.side)) p.put(x, y, at(料, 0.8 - (y - p.yw + 高) * 0.08 - (x - p.hx) * 0.02));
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
  // 威尼斯假面（bauta）：只覆眉骨至上唇（约 6~7px 高），下沿微翘露出黑绸下颌与白领结，不再拉成长白条
  mask(p) {
    if (p.dir === 'up') return;
    const s = p.side;
    const 眼 = p.top + Math.round(11.5 * p.k);
    const y0 = 眼 - Math.round(2.1 * p.k);
    const y1 = Math.min(p.yh - 3, 眼 + Math.round(3.4 * p.k));
    if (s) {
      for (let y = y0; y <= y1 + 1; y++) {
        for (let x = 0; x < W0; x++) {
          if (p.get(x, y) && (x - p.hx) * s > 5.2) p.wipe(x, y);
        }
      }
    }
    for (let y = y0; y <= y1; y++) {
      const 下 = y1 - y;
      if (!s) {
        const half = 下 === 0 ? 3.3 : 4.0;
        for (let d = -4; d <= 4; d++) {
          const e = Math.abs(d + 0.15);
          if (e > half) continue;
          const isEye = y === 眼 && e >= 1.2 && e <= 2.8;
          const isTop = y === y0;
          const isNose = d === 0 && y > 眼 && 下 > 0;
          const isRim = e > half - 0.75 || 下 === 0;
          const c = isEye
            ? R.black[0]
            : isTop
              ? R.linen[2]
              : isNose
                ? hex('#faf8f2')
                : isRim
                  ? R.linen[2]
                  : d < 0
                    ? R.linen[4]
                    : R.linen[3];
          p.put(p.hx + d, y, c);
        }
      } else {
        const front = 下 <= 1 ? 5 : 4;
        for (let d = 1; d <= front; d++) {
          const isEye = y === 眼 && (d === 2 || d === 3);
          const isRim = d === 1 || 下 === 0 || y === y0;
          const c = isEye ? R.black[0] : d === front && 下 > 0 ? R.linen[4] : isRim ? R.linen[2] : R.linen[3];
          p.put(p.hx + s * d, y, c);
        }
      }
    }
  },
  // 宽檐帽 / 草帽：平檐加圆顶
  hat(p, { 料 = R.black, 檐 = 13, 高 = 4, 深 = 6.5, 带, 翘 = 0, 尖 = 0.75, 羽 }) {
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
    if (羽) for (let i = 0; i < 9; i++) for (let j = 0; j < 3; j++) p.put(p.hx + (p.side || 1) * -(3 + i), y1 - 4 - Math.round(3 * Math.sin(i / 2.6)) + j, at(羽, 0.95 - j * 0.25));
  },
  // 紧包头的布：圆顶，可带结
  kerchief(p, { 料, 花纹, 深 = 7.5, 结, 高 = 2, 宽 = 0.4 }) {
    const w0 = p.hh + 宽 - 0.4, y1 = p.top + Math.round(深 * p.k);
    for (let y = p.top - 高; y <= y1; y++) {
      const f = (y - p.top + 高) / (y1 - p.top + 高), w = w0 * (Math.sqrt(Math.max(0.12, 1 - Math.max(0, 1 - f / 0.72) ** 2)) - (f > 0.86 ? 0.05 : 0));
      for (let x = Math.round(p.hx - w); x <= Math.round(p.hx + w); x++) { const u = (x - p.hx) / w; p.put(x, y, Math.abs(x - p.hx) > w - 0.8 || y === p.top - 高 ? 料[0] : y === y1 ? 料[1] : at(花纹 ? 花纹(x - p.hx, y - p.top) : 料, 0.86 - (u + 1) * 0.16 - (mod(y * 2 + x * (p.side || 1), 7) === 0 ? 0.2 : 0))); }
    }
    const 点 = (x, y, w, h) => { for (let a = 0; a < w; a++) for (let b = 0; b < h; b++) p.put(x + a, y + b, a === 0 || b === h - 1 ? 料[0] : at(料, 0.85 - b * 0.1)); };
    if (结 === '后') { if (p.side) { 点(p.hx - p.side * (Math.round(p.hh) + 1) - 1, y1 - 3, 3, 3); 点(p.hx - p.side * (Math.round(p.hh) + 1) - 1, y1, 2, 5); } else if (p.dir === 'up') { 点(p.hx - 2, y1 - 2, 4, 3); 点(p.hx - 3, y1 + 1, 2, 5); 点(p.hx + 2, y1 + 1, 2, 4); } }
    if (结 === '前' && p.dir !== 'up') { const x = p.side ? p.hx + p.side * (Math.round(p.hh) - 1) - 1 : p.hx - 2; 点(x, p.top, 4, 4); 点(x - 1, p.top - 2, 2, 3); 点(x + 3, p.top - 3, 2, 3); }
    if (结 === '顶') for (let y = -5; y <= 0; y++) for (let x = -6; x <= 6; x++) { const e = Math.hypot(x / 6.0, (y + 2.2) / 3.1); if (e <= 1) p.put(p.hx + x, p.top + y, e > 0.8 ? 料[0] : at(花纹 ? 花纹(x, y) : 料, 0.9 - (x + 6) * 0.03 - (Math.abs(x + y * 0.6) < 0.8 ? 0.35 : 0))); }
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
  // 耶尼切里近卫军白毡帽（börk）：适度立冠配金箍勺筒，脑后折垂窄毡尾，背面露出两鬓与红袍双肩，不再像背冲浪板
  bork(p, { 料 = R.cream }) {
    const y0 = p.top - 4, y1 = p.top + Math.round(6.2 * p.k), w = p.hh * 0.74;
    for (let y = p.top; y < y1; y++) for (let x = 0; x < W0; x++) if (Math.abs(x - p.hx) > w + 0.6) p.wipe(x, y);
    const 块 = (a, b, y, head, tail) => {
      for (let x = a; x <= b; x++) {
        const rim = x === a || x === b || head || tail;
        p.put(x, y, rim ? 料[1] : at(料, 0.94 - ((x - a) / Math.max(1, b - a)) * 0.26));
      }
    };
    // 前冠筒
    for (let y = y0; y <= y1; y++) {
      const tap = y === y0 ? 1.4 : y === y0 + 1 ? 0.6 : 0;
      块(Math.round(p.hx - w + tap), Math.round(p.hx + w - tap), y, y === y0, false);
    }
    // 侧面：脑后自然垂下的折毡尾（3~4px 宽，微向后弧）
    if (p.side) {
      const yTailEnd = p.yh + 2;
      for (let y = y0 + 2; y <= yTailEnd; y++) {
        const i = y - (y0 + 2);
        const shift = Math.min(2.8, i * 0.35);
        const cx = p.hx - p.side * (w - 0.5 + shift);
        const hw = y > p.yh - 1 ? 1.2 : 1.7;
        块(Math.round(cx - hw), Math.round(cx + hw), y, y === y0 + 2, y === yTailEnd);
      }
    }
    // 背面：顶冠在 top+2 处折出一道横褶，窄毡尾收束垂在脑后正中，两侧清楚露出黑发与红肩
    if (p.dir === 'up') {
      const foldY = p.top + 2;
      const yTailEnd = p.yh + 2;
      for (let y = foldY; y <= yTailEnd; y++) {
        const f = (y - foldY) / Math.max(1, yTailEnd - foldY);
        const tw = w * (0.68 - f * 0.16);
        const a = Math.round(p.hx - tw), b = Math.round(p.hx + tw);
        for (let x = a; x <= b; x++) {
          const edge = x === a || x === b || y === yTailEnd;
          const crease = y === foldY;
          p.put(x, y, edge || crease ? 料[1] : at(料, 0.9 - ((x - a) / Math.max(1, b - a)) * 0.24 - f * 0.08));
        }
      }
    }
    // 金绣额箍与正面金勺筒（kaşıklık）
    for (let y = y1 - 1; y <= y1; y++) {
      for (let x = Math.round(p.hx - w - 0.4); x <= Math.round(p.hx + w + 0.4); x++) {
        if (p.dir === 'up' && Math.abs(x - p.hx) <= w * 0.65) continue;
        p.put(x, y, y === y1 - 1 && mod(x, 3) === 0 ? hex('#f3d37a') : GOLD);
      }
    }
    if (p.dir === 'down') {
      for (let y = y0 + 1; y < y1 - 1; y++) p.put(p.hx, y, y <= y0 + 2 ? R.linen[4] : GOLD);
    }
  },
  // 高筒帽：帕西人的硬帽、毡帽
  toque(p, { 料 = R.black, 高 = 5, 深 = 6, 收 = 0.8, 点: 斑 }) {
    const y0 = p.top - 高, y1 = p.top + Math.round(深 * p.k);
    for (let y = p.top; y < y1; y++) for (let x = 0; x < W0; x++) if (Math.abs(x - p.hx) > p.hh) p.wipe(x, y);
    for (let y = y0; y <= y1; y++) { const f = (y - y0) / (y1 - y0), w = p.hh * (收 + (0.98 - 收) * f), o = p.side ? -p.side * (1 - f) * 2 : 0; for (let x = Math.round(p.hx + o - w); x <= Math.round(p.hx + o + w); x++) { const u = (x - p.hx - o) / w; p.put(x, y, Math.abs(x - p.hx - o) > w - 0.8 || y === y0 || y === y1 ? 料[0] : 斑 && mod(x + y * 2, 5) === 0 ? 斑[3] : at(料, 0.75 - u * 0.25)); } }
  },
  // 江户的月代头（chonmage）：从额头到头顶一大片剃光，泛着青茬；两鬓和后脑留发，髻从脑后折到头顶
  chonmage(p, { 肤 }) {
    const half = p.hh - 0.3, 青 = [mix(肤[2], R.slate[2], 0.22), mix(肤[3], R.slate[3], 0.18)];
    for (let y = p.top; y <= p.top + Math.round(15 * p.k); y++) for (let x = 0; x < W0; x++) {
      const orig = p.get(x, y);
      if (!orig) continue;
      const d = x - p.hx, i = (y - p.top) / p.k, e = Math.hypot(d / (half + 0.2), Math.min(0, i - 8.5) / 8.2);
      if (e > 1.02 && (i < 8.5 || !isSkin(orig))) { p.wipe(x, y); continue; }
      if (i > 9.6 || p.眼(x, y)) continue;
      const 前 = d * p.side;
      const 剃 = p.dir === 'down' ? Math.abs(d) < half - (i < 2.5 ? 1.6 : 2.6) : p.side ? 前 > half - 3 || (前 > -1.5 && i < 4.2 + Math.max(0, 前) * 0.35) : false;
      if (!剃) { if (!isSkin(orig) || i < 8.2) p.put(x, y, e > 0.88 ? R.hair[0] : R.hair[mod(x + y, 5) === 0 ? 2 : 1]); }
      else if (e > 0.88) p.put(x, y, 肤[0]);
      else if (i < 5) p.put(x, y, 青[d > 2 ? 0 : 1]);
      else p.put(x, y, at(肤, 0.8 - (d / half) * 0.14));
    }
    if (p.side) {
      const s = p.side;
      for (let i = -5; i <= 1; i++) { p.put(p.hx + s * i, p.top, R.hair[i === 1 ? 0 : 1]); p.put(p.hx + s * i, p.top - 1, R.hair[i === 1 || i === -5 ? 0 : 2]); }
      for (const y of [p.top - 1, p.top]) p.put(p.hx - s * 3, y, R.linen[4]);
    } else {
      const 长 = p.dir === 'up' ? 6 : 3;
      for (let i = -1; i < 长; i++) for (let a = -1; a <= 1; a++) p.put(p.hx + a, p.top + i, i === (p.dir === 'up' ? 4 : -9) ? R.linen[4] : R.hair[a === 1 || i === 长 - 1 ? 0 : 2]);
    }
  },
  // 盘起的发：两鬓张开，顶上一个髻，插梳和簪
  nihongami(p, { 花色 = REDS }) {
    for (let y = p.top; y < p.top + 20 * p.k; y++) for (let x = 0; x < W0; x++) if (p.get(x, y) && !isSkin(p.get(x, y)) && Math.abs(x - p.hx) > p.hh - 1.5 && y < p.yh + 1) p.wipe(x, y);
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
  basket(p, { 果 = [R.ochre, R.red, R.sage], 宽 = 8.5 }) {
    for (let y = -6; y <= 0; y++) { const w = y < -3 ? 宽 - 2 - (-4 - y) * 1.3 : 宽 - (y + 3) * 0.65; for (let x = Math.round(p.hx - w); x <= p.hx + w; x++) { const u = (x - p.hx) / w; p.put(x, p.top + y, y < -3 ? (Math.abs(x - p.hx) > w - 0.8 ? R.brown[0] : at(果[mod(Math.floor((x - p.hx + (y & 1)) / 3), 果.length)], 0.85 - mod(x, 3) * 0.2)) : Math.abs(x - p.hx) > w - 0.8 || y === 0 ? R.straw[0] : at(R.straw, (mod(x + y, 2) ? 0.75 : 0.5) - u * 0.15 + (y === -3 ? 0.15 : 0))); } }
  },
  circlet(p) { for (let x = Math.round(p.hx - p.hh + 0.6); x <= p.hx + p.hh - 0.6; x++) for (let j = 0; j < 2; j++) if (p.get(x, p.top + 5 + j)) p.put(x, p.top + 5 + j, mod(x, 3) === j ? hex('#f3d37a') : GOLD); },
};
const W0 = 64; // 人物图每格宽
Object.assign(件, {
  // 光着的上身：区分男女与孩童体态（女像收窄泡袖肩宽、不画男式胸肌黑横线）
  bare(p, { 料 }) {
    if (p.女) {
      for (let y = p.yh + 1; y < p.yh + Math.round(8 * p.k); y++) {
        const s = p.span(y);
        if (!s) continue;
        if (!p.side && s[1] - s[0] >= 16) {
          p.wipe(s[0], y);
          p.wipe(s[1], y);
        }
      }
    }
    for (let y = p.yh; y < p.yw + 1; y++) {
      const s = p.span(y);
      if (!s) continue;
      for (let x = s[0]; x <= s[1]; x++) {
        const cur = p.cur(x, y);
        if (!cur) continue;
        const c = p.get(x, y);
        if (!c || lum(c) < 0.11 || (isSkin(c) && y > p.top + p.tall * 0.47)) continue;
        const u = (x - (s[0] + s[1]) / 2) / Math.max(1, (s[1] - s[0]) / 2);
        const i = (y - p.yh) / p.k;
        let v = 0.74 - u * 0.18;
        if (!p.女 && !p.童) {
          if (p.dir === 'down' && i > 4.2 && i < 5.6 && Math.abs(x - p.hx) > 1 && Math.abs(x - p.hx) < 5.5) v -= 0.11;
          if ((p.dir === 'up' || i > 6.5) && x === p.hx && !p.side) v -= 0.12;
        }
        if (i < 1.0) v -= 0.12;
        const rim = x === s[0] || x === s[1] || !p.cur(x - 1, y) || !p.cur(x + 1, y);
        p.put(x, y, rim ? 料[1] : at(料, v));
      }
    }
  },
  // 裹到腋下的抹胸布裙上半截（kemben / wrapper）：贴合身形弧度与柔和织边，不再像贴在胸口的方铁盒
  wrapdress(p, { 料, 花纹, 边 }) {
    const yStart = p.yh + Math.round(3.4 * p.k);
    for (let y = yStart; y <= p.yw; y++) {
      for (let x = Math.round(p.hx - (p.side ? 5.5 : 6.8) * p.k); x <= Math.round(p.hx + (p.side ? 5.5 : 6.8) * p.k); x++) {
        const c = p.get(x, y);
        if (!c || !p.cur(x, y)) continue;
        // 避开垂在身体外侧的前臂皮肤
        if (真肤(c) && y > p.yh + Math.round(6.5 * p.k) && (p.side ? (x - p.hx) * p.side < -1 : Math.abs(x - p.hx) > 5.2 * p.k)) continue;
        const u = (x - p.hx) / (6.2 * p.k);
        const topDip = !p.side && Math.abs(x - p.hx) < 1.6 ? 1 : 0;
        if (y < yStart + topDip) continue;
        const isTop = y === yStart + topDip;
        const isEdge = Math.abs(u) > 0.88 || !p.cur(x - 1, y) || !p.cur(x + 1, y);
        p.put(
          x,
          y,
          isEdge
            ? 料[0]
            : isTop
              ? at(边 ?? 料, 边 ? 0.82 : 0.84)
              : at(花纹 ? 花纹(x - p.hx, y - p.top) : 料, 0.74 - u * 0.18 + (lum(c) - 0.36) * 0.2),
        );
      }
    }
  },
  // 贴头的短卷发
  crop(p, { 料 = R.hair } = {}) {
    for (let y = p.top; y < p.top + 15 * p.k; y++) for (let x = 0; x < W0; x++) { const c = p.get(x, y); if (!c) continue; const d = x - p.hx, i = (y - p.top) / p.k, e = Math.hypot(d / (p.hh - 0.3), Math.min(0, i - 9) / 8.4); if (e > 1.02 && (!isSkin(c) || i < 9)) { p.wipe(x, y); continue; } const 额 = i > 5.5 && (p.dir === 'down' ? Math.abs(d) < p.hh * 0.72 - Math.max(0, 7 - i) : p.side ? d * p.side > 2 : false); if (额) { if (i < 9.5) p.put(x, y, p.肤[i < 6.8 ? 2 : 3]); continue; } if (!isSkin(c) || i < 9.5) if (!(p.dir === 'down' && i >= 9.5)) p.put(x, y, e > 0.88 ? 料[0] : 料[mod(x * 2 + y * 3, 5) === 0 ? 3 : mod(x + y, 2) ? 2 : 1]); }
  },
  headband(p, { 料, 发 }) { if (发) 件.crop(p); for (let x = Math.round(p.hx - p.hh + 0.4); x <= p.hx + p.hh - 0.4; x++) for (let j = 0; j < 3; j++) if (p.cur(x, p.top + 4 + j)) p.put(x, p.top + 4 + j, at(料, j === 2 ? 0.3 : 0.9 - ((x - p.hx) / p.hh + 1) * 0.12)); if (p.side) for (let j = 0; j < 4; j++) p.put(p.hx - p.side * (Math.round(p.hh) + (j >> 1)), p.top + 5 + j, 料[j ? 2 : 3]); },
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
  // 大缠头：上提下沿留出眉眼呼吸空间，一圈鼓出来的布，中间露出帽芯
  turban2(p, { 料, 花纹, 芯, 宽 = 10.5, 尾 }) {
    const y0 = p.top - 3, y1 = p.top + Math.round(6.6 * p.k), wd = 宽 * p.k;
    for (let y = p.top; y < y1; y++) for (let x = 0; x < W0; x++) if (Math.abs(x - p.hx) > p.hh - 1) p.wipe(x, y);
    const c0 = y0 + (y1 - y0) * 0.54;
    if (尾 && p.dir !== 'down') { const s = p.side || -1; for (let i = 0; i < 12; i++) for (let j = 0; j < 3; j++) p.put(p.hx - s * (p.side ? 6 : 3) - s * j, y1 - 1 + i, j === 0 || j === 2 || i === 11 ? 料[1] : at(花纹 ? 花纹(j, i) : 料, 0.74)); }
    if (尾 && p.dir === 'down') for (let i = 0; i < 8; i++) for (let j = 0; j < 3; j++) p.put(p.hx + Math.round(wd) - 3 + j, y1 - 1 + i, j === 2 || i === 7 ? 料[1] : at(花纹 ? 花纹(j, i) : 料, 0.62));
    for (let y = y0; y <= y1; y++) { const e = (y - c0) / ((y1 - y0) * 0.58), w = wd * Math.sqrt(Math.max(0, 1 - Math.abs(e) ** 2.4)); for (let x = Math.round(p.hx - w); x <= Math.round(p.hx + w); x++) { const u = (x - p.hx) / Math.max(1, w), 斜 = mod(y * 2 + (x - p.hx) * (u < 0 ? -1 : 1), 7) < 2; p.put(x, y, Math.abs(x - p.hx) > w - 0.8 || y === y0 || y === y1 ? 料[y === y1 ? 1 : 0] : at(花纹 ? 花纹(x - p.hx, y - p.top) : 料, 0.92 - (u + 1) * 0.16 - (斜 ? 0.22 : 0) - (y > c0 + 2 ? 0.08 : 0))); } }
    if (芯) for (let y = y0 - 2; y <= y0 + 2; y++) { const w = 4.6 * p.k - (y < y0 - 1 ? 1.4 : 0); for (let x = Math.round(p.hx - w); x <= Math.round(p.hx + w); x++) p.put(x, y, Math.abs(x - p.hx) > w - 1 || y === y0 - 2 ? 芯[0] : at(芯, 0.8 - (x - p.hx) * 0.04)); }
  },
  // 印度式缠头：紧，斜着往后翘，可插羽饰
  turban(p, { 料, 花纹, 带, 羽 }) {
    const y0 = p.top - 3, y1 = p.top + Math.round(6.6 * p.k), w0 = p.hh + 0.8;
    for (let y = p.top; y < y1; y++) for (let x = 0; x < W0; x++) if (Math.abs(x - p.hx) > p.hh) p.wipe(x, y);
    for (let y = y0; y <= y1; y++) { const f = (y - y0) / (y1 - y0), o = p.side ? -p.side * 2.5 * (1 - f) : 1.2 * (1 - f), w = w0 * Math.sqrt(Math.max(0.16, 1 - Math.max(0, 1 - f / 0.6) ** 2)); for (let x = Math.round(p.hx + o - w); x <= Math.round(p.hx + o + w); x++) { const u = (x - p.hx - o) / w; p.put(x, y, Math.abs(x - p.hx - o) > w - 0.8 || y === y0 ? 料[0] : y === y1 ? 料[1] : 带 && y >= y1 - 3 ? at(带, 0.8 - u * 0.2) : at(花纹 ? 花纹(x - p.hx, y - p.top) : 料, 0.88 - (u + 1) * 0.16 - (mod(y * 2 - (x - p.hx) * (p.side || 1), 6) < 2 ? 0.2 : 0))); } }
    if (羽 && p.dir !== 'up') { const x = p.side ? p.hx + p.side * 6 : p.hx; for (let i = 0; i < 6; i++) p.put(x + (i > 3 ? (p.side ? -p.side : 1) : 0), y1 - 4 - i, i ? R.linen[4] : REDS); }
  },
  // 藤编的圆顶大帽
  salakot(p, { 宽 = 13.5 }) {
    const y0 = p.top - 3, y1 = p.top + Math.round(5.8 * p.k), wd = 宽 * p.k;
    for (let y = p.top; y < y1; y++) for (let x = 0; x < W0; x++) if (Math.abs(x - p.hx) > p.hh - 1) p.wipe(x, y);
    for (let y = y0; y <= y1; y++) { const f = (y - y0 + 0.6) / (y1 - y0 + 0.6), w = wd * Math.sqrt(1 - (1 - f) ** 1.7); for (let x = Math.round(p.hx - w); x <= Math.round(p.hx + w); x++) { const u = (x - p.hx) / w; p.put(x, y, Math.abs(x - p.hx) > w - 0.8 || y === y1 ? R.straw[0] : at(R.straw, 0.88 - (u + 1) * 0.2 - (mod(y - y0, 3) === 2 ? 0.2 : 0) - (Math.abs(mod(u * 12, 4)) === 0 ? 0.1 : 0))); } }
    p.put(p.hx, y0 - 1, GOLD); p.put(p.hx, y0 - 2, GOLD);
    for (let x = Math.round(p.hx - p.hh + 1); x < p.hx + p.hh; x++) if (p.get(x, y1 + 1)) p.put(x, y1 + 1, R.hair[0]);
  },
  // 威尼斯黑绸头罩（zendado）：只贴头颈收拢，在颈根画深暗线与斗篷双肩清晰脱开，绝不连成灰圆筒
  cowl(p, { 料 }) {
    const hw = p.hh - 0.5;
    for (let y = p.top + 1; y <= p.yh; y++) {
      const w = y > p.yh - 2 ? hw - 1.2 : hw;
      for (let x = Math.round(p.hx - w); x <= Math.round(p.hx + w); x++) {
        const d = x - p.hx, i = y - p.top;
        if (i > 5 && (p.dir === 'down' ? Math.abs(d + 0.2) < 4.2 : p.side ? d * p.side > 0 : false)) continue;
        if (i < 4 && Math.abs(d) > 4.5 + i) continue;
        const rim = Math.abs(d) > w - 0.9 || y === p.yh;
        p.put(x, y, rim ? 料[0] : at(料, 0.44 - (d / Math.max(1, w)) * 0.14));
      }
    }
  },
  // 遮口鼻的浅色薄纱（yashmak）：轻巧贴合下颌，清晰露出眉眼与鼻梁，不再像打满石膏的木乃伊
  yashmak(p) {
    if (p.dir === 'up') return;
    for (let y = p.yh - 4; y <= p.yh + 1; y++) {
      const tap = Math.max(0, y - (p.yh - 1)) * 0.8;
      const hw = 5.4 - tap;
      for (let x = Math.round(p.hx - hw); x <= Math.round(p.hx + hw); x++) {
        const d = x - p.hx;
        if (p.side ? d * p.side < 0.5 || d * p.side > hw : Math.abs(d) > hw) continue;
        if (p.cur(x, y)) {
          p.put(x, y, y === p.yh - 4 ? R.linen[2] : at(R.linen, 0.92 - (d + 6) * 0.015 - (mod(d + y, 4) === 0 ? 0.12 : 0)));
        }
      }
    }
  },
  // 敞着的短外褂
  haori(p, { 料 }) { const y1 = p.top + Math.round(p.tall * 0.74); for (let y = p.yh; y <= y1; y++) { const s = p.span(y); if (!s) continue; for (let x = s[0]; x <= s[1]; x++) { const c = p.get(x, y), d = x - p.hx; if (!c || (isSkin(c) && y > p.top + p.tall * 0.47) || (p.dir === 'down' && Math.abs(d) < 3.5 * p.k) || (p.side && d * p.side > 3)) continue; p.put(x, y, lum(c) < 0.05 || y === y1 ? 料[0] : p.dir === 'down' && Math.abs(d) < 4.5 * p.k ? 料[4] : at(料, 0.55 - d * 0.02 - (mod(d, 5) === 0 ? 0.15 : 0))); } } if (p.dir === 'down') for (const s of [-1, 1]) p.put(p.hx + s * 6, p.yh + 5, R.linen[4]); },
  // 整幅罩过肩的斗篷毯，前后两片
  serape(p, { 料, 花纹 }) { const d = Math.round(p.tall * 0.3); for (let i = 0; i <= d; i++) { const y = p.yh + i, s = p.span(y); if (!s) continue; const w = Math.min((p.side ? 7 : 12.2) * p.k, (5 + i * 1.7) * p.k + 1.5); for (let x = Math.round(p.hx - w); x <= Math.round(p.hx + w); x++) { const u = (x - p.hx) / w; if (p.dir === 'down' && i < 3 && Math.abs(x - p.hx) < 3 - i) continue; p.put(x, y, Math.abs(x - p.hx) > w - 1 ? 料[0] : i === d ? at(料, mod(x, 2) ? 0.9 : 0.1) : at(花纹(x - p.hx, i), 0.78 - u * 0.2 - (mod(x - p.hx, 6) === 3 ? 0.12 : 0))); } } },
  // 宽松直身的绣边上衣
  huipil(p, { 料, 边 }) { const y1 = p.top + Math.round(p.tall * 0.66); for (let y = p.yh; y <= y1; y++) for (let x = Math.round(p.hx - (p.side ? 6 : 8.5) * p.k); x <= p.hx + (p.side ? 6 : 8.5) * p.k; x++) { const c = p.get(x, y), d = x - p.hx; if (!c || lum(c) < 0.05 || (isSkin(c) && y > p.top + p.tall * 0.47)) continue; const i = y - p.yh; p.put(x, y, (i < 5 && Math.abs(d) < 5 && Math.abs(d) >= 3 - i * 0.2) || (i === 4 && Math.abs(d) < 5) || y >= y1 - 1 ? at(边, mod(d, 3) ? 0.7 : 0.95) : at(料, 0.88 - (d / 8 + 1) * 0.12 - (mod(d, 5) === 2 && i > 5 ? 0.15 : 0))); } },
  bandolier(p, { 料 }) { for (let y = p.yh; y < p.yw; y++) { const i = y - p.yh, x = p.dir === 'down' ? p.hx + 6 - Math.round(i * 0.8) : p.dir === 'up' ? p.hx - 6 + Math.round(i * 0.8) : p.hx + p.side * (4 - Math.round(i * 0.6)); for (let j = 0; j < 2; j++) if (p.get(x + j, y)) p.put(x + j, y, at(料, mod(i, 3) === 0 ? 0.95 : 0.55 - j * 0.3)); } },
  // 后腰的克里斯剑：露出木柄
  keris(p) { const y = p.yw - 4; if (p.dir === 'down') { for (const [a, b, c] of [[6, 0, GOLD], [6, -1, R.sogan[3]], [7, -2, R.sogan[3]], [7, -3, R.sogan[4]], [6, -3, R.sogan[2]]]) p.put(p.hx + a, y + b, c); return; } const s = p.side || 1, x = p.hx - s * 4; for (let i = 0; i < 9; i++) { p.put(x + s * Math.round(i * 0.7), y + i - 3, i < 3 ? R.sogan[4] : i === 3 ? GOLD : R.sogan[2]); p.put(x + s * Math.round(i * 0.7) - s, y + i - 3, i === 3 ? GOLD : R.sogan[0]); } },
});

// 换装前统一修原图（无论老城新城都执行）：
// 1. townsman 的斜刘海原本盖住一只眼，换帽后若不替成 clerk 的正脸头型会像戴了独眼龙眼罩；
// 2. vendor 的橙色裙子色值混入 isSkin，先转成灰度避免被误判成手；
// 3. 东亚剃发/月代头若借用络腮胡底图（shipwright），先把欧式大胡子刮净还原下颌。
const 修底 = (从, px, w, meta, 去胡 = false) => {
  if (从 === 'vendor') {
    for (let i = 0; i < px.length; i += 4) if (['162,94,58', '178,102,59', '121,69,51', '135,68,44'].includes(px[i] + ',' + px[i + 1] + ',' + px[i + 2])) px[i] = px[i + 1] = px[i + 2] = Math.round(lum([px[i], px[i + 1], px[i + 2]]) * 255);
  }
  if (从 === 'shipwright' && 去胡) {
    const 源 = readPngRgba(readFileSync(new URL('clerk.png', DIR))), W = meta.frameWidth, H = meta.frameHeight;
    for (const dirName of ['down', 'left', 'right']) {
      const ry = meta.directions[dirName], Y = ry * H;
      const 顶 = (p, pw, X) => { for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (p[((Y + y) * pw + X + x) * 4 + 3] > 127) return y; return 0; };
      for (let c = 0; c < meta.columns; c++) {
        const X = c * W, t = 顶(px, w, X), s = 顶(源.px, 源.w, X);
        for (let i = 0; i <= 18; i++) for (let x = 0; x < W; x++) for (let j = 0; j < 4; j++) px[((Y + t + i) * w + X + x) * 4 + j] = 源.px[((Y + s + i) * 源.w + X + x) * 4 + j];
      }
    }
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
  'min-townsman-3': { 从: 'shipwright', 头: 'shaved', 上: R.hemp, 下: R.indigo, 辫: true, 去胡: true },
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
const 人 = (前, 表) => { for (const [k, v] of Object.entries(表)) { const 布 = v.从.startsWith('townswoman') ? (v.件 ?? []).findIndex(([n]) => n === 'kerchief') : -1; if (布 >= 0) v.件.splice(布, 0, ['sleek']); 样[`${前}-${k}`] = { 件: [], ...v, ...(v.赤脚 && v.件?.some(([n]) => n === 'skirt') ? { 下: v.肤带 } : {}) }; } };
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
// 威尼斯、里窝那（假面绅士：黑斗篷内露暗红丝绒背心与白蕾丝领结、金边三角帽配白瓷半面具，不再裹成灰直筒）
人('it', {
  'gentleman': { 从: 'merchant', 上: R.wine, 下: R.black, 袜: R.white, 头: 'tricorne', 金边: true, 外套: true, 襟: R.linen, 件: [['cape', { 料: R.black, 到: 0.78, 开: 3.6, 里: R.wine }], ['collar', { 料: R.linen, 宽: 4.5, 深: 3 }], ['cowl', { 料: R.black }], ['mask']] },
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
  'merchant': { 从: 'friar', 上: R.wine, 下: R.ochre, 带: R.linen, 件: [['turban2', { 料: R.linen, 芯: R.red, 宽: 12 }], ['beard', { 料: R.grey, 长: 4 }]] },
  'merchant-2': { 从: 'friar', 上: R.jade, 下: R.linen, 带: R.red, 件: [['turban2', { 料: R.linen, 芯: R.jade, 宽: 11.5 }], ['beard', { 长: 3 }]] },
  'townsman': { 从: 'townsman', 上: R.red, 下: R.indigo, 带: R.ochre, 件: [裙(R.indigo, { 到: 0.72, 正: [7.5, 9], 侧: [5.5, 7] }), ['turban2', { 料: R.linen, 芯: R.red, 宽: 10.5 }]] },
  'townsman-2': { 从: 'shipwright', 上: R.teal, 下: R.brown, 带: R.linen, 件: [裙(R.brown, { 到: 0.72, 正: [7.5, 9], 侧: [5.5, 7] }), ['turban2', { 料: R.ochre, 芯: R.wine, 宽: 10.5 }]] },
  'townsman-3': { 从: 'clerk', 上: R.ochre, 下: R.wine, 带: R.indigo, 件: [裙(R.wine, { 从: 1, 到: 0.86, 正: [7, 8.5] }), ['toque', { 料: R.red, 高: 3, 深: 6 }]] },
  'woman': { 从: 'townswoman', 上: R.sage, 下: R.sage, 头: 'veil', 巾: R.linen, 件: [['yashmak']] },
  'woman-2': { 从: 'townswoman-2', 上: R.rose, 下: R.rose, 头: 'veil', 巾: R.linen, 件: [['yashmak']] },
  'woman-3': { 从: 'townswoman-3', 上: R.slate, 下: R.slate, 头: 'veil', 巾: R.cream, 件: [['yashmak']] },
  'porter': { 从: 'stevedore', 上: R.hemp, 下: R.indigo, 带: R.red, 肤: 0.93, 件: [裙(R.indigo, { 到: 0.7, 正: [7.5, 9.5], 侧: [5.5, 7.5] }), ['kerchief', { 料: R.brown, 深: 7, 高: 2 }], ['towel', { 料: R.red }]] },
  'vendor': { 从: 'water-carrier', 上: R.linen, 下: R.teal, 带: R.red, 件: [裙(R.teal, { 到: 0.72, 正: [7.5, 9], 侧: [5.5, 7] }), ['turban2', { 料: R.red, 芯: R.linen, 宽: 10.5 }]] },
  'sailor': { 从: 'sailor-2', 上: R.indigo, 下: R.linen, 带: R.red, 肤: 0.95, 件: [裙(R.linen, { 到: 0.72, 正: [7.5, 9.5], 侧: [5.5, 7.5] }), ['toque', { 料: R.red, 高: 2, 深: 6 }]] },
  'janissary': { 从: 'clerk', 上: R.red, 下: R.indigo, 带: R.ochre, 件: [裙(R.red, { 到: 0.78, 正: [7.5, 9.5], 侧: [5.5, 7.5], 边: R.ochre }), ['sabre'], ['bork', {}]] },
  'child': { 从: 'child', 上: R.ochre, 下: R.teal, 带: R.red, 件: [['kerchief', { 料: R.red, 深: 5, 宽: 0.5 }]] },
});
// 也门、阿曼
人('ar', {
  'merchant': { 从: 'friar', 上: R.brown, 下: R.linen, 带: R.ochre, 肤带: R.肤棕, 件: [['jambiya'], ['turban2', { 料: R.ochre, 花纹: 花.竖(R.ochre, R.wine, 6, 2), 宽: 10.5, 尾: true }], ['beard', { 长: 3 }]] },
  'merchant-2': { 从: 'friar', 上: R.indigo, 下: R.cream, 带: R.linen, 肤带: R.肤铜, 件: [['jambiya'], ['turban2', { 料: R.linen, 花纹: 花.格(R.linen, R.indigo, 4), 宽: 10.5, 尾: true }], ['beard', { 长: 3 }]] },
  'townsman': { 从: 'townsman', 上: R.linen, 下: R.linen, 带: R.sogan, 肤带: R.肤棕, 赤脚: true, 件: [裙(R.linen, { 到: 0.86 }), ['jambiya'], ['turban2', { 料: R.linen, 宽: 10, 尾: true }]] },
  'townsman-2': { 从: 'clerk', 上: R.cream, 下: R.indigo, 带: R.ochre, 肤带: R.肤棕, 赤脚: true, 件: [裙(R.indigo, { 从: -1, 到: 0.82, 花纹: 花.横(R.indigo, R.faded, 7, 2) }), ['jambiya'], ['turban2', { 料: R.indigo, 花纹: 花.格(R.indigo, R.faded, 4), 宽: 10, 尾: true }]] },
  'townsman-3': { 从: 'shipwright', 上: R.white, 下: R.ochre, 带: R.wine, 肤带: R.肤棕, 赤脚: true, 件: [裙(R.ochre, { 从: -1, 到: 0.8, 花纹: 花.竖(R.ochre, R.sogan, 5, 1) }), ['turban2', { 料: R.wine, 宽: 10, 尾: true }]] },
  'woman': { 从: 'townswoman', 上: R.indigo, 下: R.indigo, 头: 'veil', 巾: R.indigo, 肤带: R.肤铜, 件: [] },
  'woman-2': { 从: 'townswoman-2', 上: R.plum, 下: R.plum, 头: 'veil', 巾: R.plum, 肤带: R.肤棕, 件: [['beads', {}]] },
  'woman-3': { 从: 'townswoman-3', 上: R.teal, 下: R.wine, 头: 'veil', 巾: R.teal, 肤带: R.肤棕, 件: [] },
  'porter': { 从: 'stevedore-2', 上: R.肤棕, 赤膊: true, 下: R.hemp, 肤带: R.肤棕, 赤脚: true, 件: [裙(R.hemp, { 从: -2, 到: 0.76, 花纹: 花.横(R.hemp, R.indigo, 8, 2) }), ['towel', { 料: R.indigo }], ['turban2', { 料: R.hemp, 宽: 9.5 }]] },
  'sailor': { 从: 'sailor', 上: R.faded, 下: R.linen, 带: R.red, 肤带: R.肤棕, 赤脚: true, 件: [裙(R.linen, { 从: -1, 到: 0.78, 边: R.red }), ['turban2', { 料: R.red, 花纹: 花.格(R.red, R.linen, 5), 宽: 9.5, 尾: true }]] },
  'vendor': { 从: 'water-carrier', 上: R.sage, 下: R.cream, 带: R.ochre, 肤带: R.肤棕, 赤脚: true, 件: [裙(R.cream, { 从: -1, 到: 0.84 }), ['turban2', { 料: R.cream, 花纹: 花.竖(R.cream, R.sage, 6, 2), 宽: 10 }]] },
  'guard': { 从: 'clerk', 上: R.black, 下: R.linen, 带: R.red, 肤带: R.肤棕, 赤脚: true, 件: [裙(R.linen, { 从: 0, 到: 0.84 }), ['bandolier', { 料: R.ochre }], ['jambiya'], ['sabre'], ['turban2', { 料: R.black, 花纹: 花.竖(R.black, R.red, 6, 2), 宽: 10.5, 尾: true }], ['beard', { 长: 2 }]] },
  'child': { 从: 'child', 上: R.linen, 下: R.linen, 带: R.ochre, 肤带: R.肤铜, 赤脚: true, 件: [裙(R.linen, { 从: -1, 到: 0.84, 正: [6, 7.5], 侧: [5, 6] }), ['kerchief', { 料: R.linen, 花纹: 花.点(R.linen, R.indigo, 3), 深: 5, 宽: 0.5 }]] },
});
// 苏拉特
人('mg', {
  'merchant': { 从: 'friar', 上: R.linen, 下: R.linen, 带: R.linen, 肤带: R.肤铜, 件: [['toque', { 料: R.wine, 高: 5, 深: 6, 收: 0.74, 点: R.ochre }], ['beard', { 料: R.grey, 长: 2 }]] },
  'merchant-2': { 从: 'friar', 上: R.cream, 下: R.linen, 带: R.ochre, 肤带: R.肤棕, 斜: true, 件: [['turban', { 料: R.red }], ['beads', {}]] },
  'townsman': { 从: 'townsman', 上: R.linen, 下: R.linen, 带: R.jade, 肤带: R.肤棕, 斜: true, 件: [裙(R.linen, { 到: 0.84, 正: [7, 9.5], 侧: [5, 7.5] }), ['turban', { 料: R.ochre }]] },
  'townsman-2': { 从: 'clerk', 上: R.rose, 下: R.linen, 带: R.ochre, 肤带: R.肤铜, 斜: true, 件: [裙(R.rose, { 到: 0.82, 正: [7, 9.5], 侧: [5, 7.5], 花纹: 花.点(R.rose, R.cream, 4) }), ['turban', { 料: R.jade }]] },
  'townsman-3': { 从: 'shipwright', 上: R.white, 下: R.white, 带: R.red, 肤带: R.肤棕, 赤脚: true, 件: [['towel', { 料: R.ochre }], ['turban', { 料: R.linen }]] },
  'woman': { 从: 'townswoman', 上: R.red, 下: R.red, 下花: 花.点(R.red, R.ochre, 5), 头: 'veil', 巾: R.red, 肤带: R.肤棕, 赤脚: true, 件: [['drape', { 料: R.ochre, 花纹: 花.点(R.ochre, R.red, 4), 边: R.linen }], ['beads', {}]] },
  'woman-2': { 从: 'townswoman-2', 上: R.wine, 下: R.jade, 头: 'veil', 巾: R.jade, 肤带: R.肤棕, 赤脚: true, 件: [['drape', { 料: R.jade, 边: R.ochre }], ['beads', {}]] },
  'woman-3': { 从: 'townswoman-3', 上: R.indigo, 下: R.indigo, 下花: 花.点(R.indigo, R.linen, 4), 头: 'veil', 巾: R.cream, 肤带: R.肤铜, 赤脚: true, 件: [['drape', { 料: R.cream, 边: R.red }]] },
  'porter': { 从: 'stevedore', 上: R.肤棕, 赤膊: true, 下: R.linen, 肤带: R.肤棕, 赤脚: true, 件: [裙(R.linen, { 从: -2, 到: 0.74, 正: [7, 8.5] }), ['towel', { 料: R.red }], ['turban', { 料: R.red }]] },
  'vendor': { 从: 'water-carrier', 上: R.ochre, 下: R.linen, 带: R.indigo, 肤带: R.肤棕, 赤脚: true, 斜: true, 件: [['turban', { 料: R.indigo, 花纹: 花.点(R.indigo, R.linen, 4) }]] },
  'sailor': { 从: 'sailor-2', 上: R.linen, 下: R.indigo, 带: R.red, 肤带: R.肤棕, 赤脚: true, 件: [裙(R.indigo, { 从: 0, 到: 0.78, 花纹: 花.格(R.indigo, R.red, 5) }), ['kerchief', { 料: R.linen, 深: 7, 结: '后' }]] },
  'guard': { 从: 'clerk', 上: R.sage, 下: R.red, 带: R.ochre, 肤带: R.肤铜, 斜: true, 件: [裙(R.sage, { 到: 0.8, 正: [7, 9.5], 侧: [5, 7.5], 边: R.ochre }), ['sabre'], ['bandolier', { 料: R.black }], ['turban', { 料: R.red, 带: R.ochre, 羽: true }], ['beard', { 长: 0 }]] },
  'child': { 从: 'child', 上: R.ochre, 下: R.linen, 带: R.red, 肤带: R.肤棕, 赤脚: true, 件: [['kerchief', { 料: R.red, 花纹: 花.点(R.red, R.ochre, 3), 深: 5, 宽: 0.5 }]] },
});
// 巴达维亚的爪哇人（女子穿贴身蜡染 kemben 与沙笼，斜搭 selendang 腰带，露出双足自然迈步）
人('ba', {
  'townsman': { 从: 'townsman', 上: R.indigo, 下: R.sogan, 肤带: R.肤铜, 赤脚: true, 件: [裙(R.sogan, { 从: -1, 到: 0.86, 花纹: 花.蜡染(R.sogan, R.brown, R.cream) }), ['obi', { 料: R.red, 高: 3 }], ['keris'], ['kerchief', { 料: R.sogan, 花纹: 花.蜡染(R.sogan, R.indigo, R.cream), 深: 6, 结: '后' }]] },
  'townsman-2': { 从: 'clerk', 上: R.肤铜, 赤膊: true, 下: R.indigo, 肤带: R.肤铜, 赤脚: true, 件: [['bare', { 料: R.肤铜 }], 裙(R.indigo, { 从: -2, 到: 0.86, 花纹: 花.蜡染(R.indigo, R.black, R.cream) }), ['obi', { 料: R.ochre, 高: 3 }], ['keris'], ['kerchief', { 料: R.indigo, 花纹: 花.蜡染(R.indigo, R.black, R.faded), 深: 6, 结: '前' }]] },
  'woman': { 从: 'townswoman', 上: R.肤铜, 赤膊: true, 下: R.sogan, 肤带: R.肤铜, 赤脚: true, 件: [['bare', { 料: R.肤铜 }], ['wrapdress', { 料: R.indigo, 边: R.ochre }], 裙(R.sogan, { 从: -1, 到: 0.92, 正: [6.8, 8.2], 侧: [5.2, 6.6], 清: true, 花纹: 花.蜡染(R.sogan, R.brown, R.cream) }), ['obi', { 料: R.ochre, 高: 3 }], ['beads', {}], ['topknot', { 低: true }]] },
  'woman-2': { 从: 'townswoman-2', 上: R.rose, 下: R.indigo, 肤带: R.肤铜, 赤脚: true, 件: [裙(R.indigo, { 从: 1, 到: 0.92, 正: [7, 8.4], 侧: [5.5, 6.8], 清: true, 花纹: 花.蜡染(R.indigo, R.black, R.cream) }), ['obi', { 料: R.ochre, 高: 3 }], ['topknot', { 低: true, 花: hex('#f2efe6') }]] },
  'porter': { 从: 'stevedore-2', 上: R.肤铜, 赤膊: true, 下: R.sogan, 肤带: R.肤铜, 赤脚: true, 件: [['bare', { 料: R.肤铜 }], 裙(R.brown, { 从: -2, 到: 0.74, 花纹: 花.格(R.brown, R.indigo, 5) }), ['towel', { 料: R.indigo }], ['kerchief', { 料: R.brown, 花纹: 花.蜡染(R.brown, R.sogan, R.cream), 深: 6, 结: '后' }]] },
  'vendor': { 从: 'water-carrier', 上: R.faded, 下: R.sogan, 头: 'douli', 肤带: R.肤铜, 赤脚: true, 件: [裙(R.sogan, { 从: -1, 到: 0.84, 花纹: 花.蜡染(R.sogan, R.indigo, R.cream) }), ['obi', { 料: R.indigo, 高: 3 }]] },
  'child': { 从: 'child', 上: R.肤铜, 赤膊: true, 下: R.indigo, 肤带: R.肤铜, 赤脚: true, 件: [['bare', { 料: R.肤铜 }], 裙(R.sogan, { 从: -1, 到: 0.82, 正: [5.5, 6.8], 侧: [4.5, 5.5], 花纹: 花.蜡染(R.sogan, R.brown, R.cream) }), ['kerchief', { 料: R.indigo, 深: 4, 宽: 0.5 }]] },
});
// 马尼拉本地人
人('mn', {
  'townsman': { 从: 'townsman', 上: R.linen, 下: R.cream, 肤带: R.肤铜, 赤脚: true, 件: [['kerchief', { 料: R.red, 深: 6, 结: '前' }]] },
  'townsman-2': { 从: 'clerk', 上: R.cream, 上花: 花.竖(R.cream, R.hemp, 4, 1), 下: R.indigo, 肤带: R.肤铜, 赤脚: true, 件: [['salakot', {}]] },
  'woman': { 从: 'townswoman', 上: R.linen, 下: R.red, 肤带: R.肤铜, 赤脚: true, 件: [裙(R.red, { 从: 2, 到: 0.92, 正: [6.8, 9.8], 侧: [5.5, 7.5], 清: true, 花纹: 花.竖(R.red, R.indigo, 6, 2) }), ['shawl', { 料: R.cream, 深: 7, 开: 0.4 }], ['topknot', { 低: true }]] },
  'woman-2': { 从: 'townswoman-3', 上: R.cream, 下: R.indigo, 肤带: R.肤铜, 赤脚: true, 件: [裙(R.indigo, { 从: 2, 到: 0.92, 正: [6.8, 9.8], 侧: [5.5, 7.5], 清: true, 花纹: 花.格(R.indigo, R.linen, 6) }), ['obi', { 料: R.black, 高: 2 }], ['kerchief', { 料: R.linen, 深: 7, 结: '后' }]] },
  'porter': { 从: 'stevedore-3', 上: R.hemp, 下: R.cream, 肤带: R.肤铜, 赤脚: true, 件: [['salakot', {}], ['towel', { 料: R.red }]] },
  'vendor': { 从: 'vendor', 上: R.linen, 下: R.jade, 肤带: R.肤铜, 赤脚: true, 件: [['shawl', { 料: R.ochre, 深: 6, 开: 0.5 }], ['trim', { 宽: 8.6, 到: 9 }], ['salakot', { 宽: 12.5 }]] },
  'child': { 从: 'child', 上: R.linen, 下: R.ochre, 肤带: R.肤铜, 赤脚: true },
});
// 长崎
const 和 = (料, 带, o = {}) => [裙(料, { 从: -1, 到: 0.9, 正: [6.5, 8], 侧: [5, 6.5], ...o }), ['lapel', {}], ['obi', { 料: 带, 高: o.高 ?? 3 }]];
人('jp', {
  'merchant': { 从: 'clerk', 上: R.brown, 下: R.brown, 肤带: R.肤浅, 鞋: R.clog, 件: [...和(R.brown, R.ochre, { 花纹: 花.竖(R.brown, R.hemp, 4, 1) }), ['haori', { 料: R.black }], ['chonmage', { 肤: R.肤浅 }]] },
  'townsman': { 从: 'townsman', 上: R.indigo, 下: R.indigo, 肤带: R.肤浅, 鞋: R.clog, 件: [...和(R.indigo, R.linen), ['chonmage', { 肤: R.肤浅 }]] },
  'townsman-2': { 从: 'clerk', 上: R.slate, 上花: 花.竖(R.slate, R.linen, 5, 1), 下: R.slate, 肤带: R.肤浅, 鞋: R.clog, 件: [...和(R.slate, R.black, { 花纹: 花.竖(R.slate, R.linen, 5, 1) }), ['chonmage', { 肤: R.肤浅 }]] },
  'townsman-3': { 从: 'shipwright', 上: R.sage, 下: R.sage, 肤带: R.肤浅, 鞋: R.clog, 去胡: true, 件: [...和(R.sage, R.brown), ['chonmage', { 肤: R.肤浅 }]] },
  'woman': { 从: 'townswoman', 上: R.rose, 下: R.rose, 肤带: R.肤浅, 鞋: R.clog, 件: [...和(R.rose, R.indigo, { 到: 0.92, 高: 6, 清: true, 花纹: 花.点(R.rose, R.linen, 5) }), ['nihongami', {}]] },
  'woman-2': { 从: 'townswoman-3', 上: R.indigo, 下: R.indigo, 肤带: R.肤浅, 鞋: R.clog, 件: [...和(R.indigo, R.red, { 到: 0.92, 高: 6, 清: true, 花纹: 花.格(R.indigo, R.faded, 6) }), ['nihongami', { 花色: hex('#f2efe6') }]] },
  'woman-3': { 从: 'townswoman-2', 上: R.jade, 下: R.jade, 肤带: R.肤浅, 鞋: R.clog, 件: [...和(R.jade, R.ochre, { 到: 0.92, 高: 6, 清: true, 花纹: 花.横(R.jade, R.teal, 8, 3) }), ['nihongami', {}]] },
  'porter': { 从: 'stevedore-2', 上: R.indigo, 下: R.linen, 肤带: R.肤浅, 赤脚: true, 件: [['lapel', {}], ['obi', { 料: R.linen, 高: 3 }], ['kerchief', { 料: R.linen, 花纹: 花.点(R.linen, R.indigo, 3), 深: 7, 结: '后' }]] },
  'vendor': { 从: 'water-carrier', 上: R.faded, 下: R.indigo, 头: 'douli', 肤带: R.肤浅, 鞋: R.clog, 件: [裙(R.faded, { 从: -1, 到: 0.78 }), ['lapel', {}], ['obi', { 料: R.black, 高: 3 }]] },
  'sailor': { 从: 'sailor-2', 上: R.black, 下: R.faded, 肤带: R.肤浅, 赤脚: true, 件: [['lapel', {}], ['obi', { 料: R.red, 高: 3 }], ['trim', { 宽: 8.6, 到: 9 }], ['headband', { 料: R.linen, 发: true }]] },
  'samurai': { 从: 'clerk', 上: R.slate, 下: R.black, 肤带: R.肤浅, 鞋: R.linen, 件: [裙(R.black, { 从: -1, 到: 0.9, 正: [7, 9.5], 侧: [5.5, 7.5], 花纹: 花.竖(R.black, R.slate, 4, 1) }), ['lapel', {}], ['kataginu', { 料: R.indigo }], ['obi', { 料: R.linen, 高: 2 }], ['swords'], ['chonmage', { 肤: R.肤浅 }]] },
  'child': { 从: 'child', 上: R.red, 下: R.red, 肤带: R.肤浅, 鞋: R.clog, 件: [裙(R.red, { 从: -1, 到: 0.85, 正: [5.5, 7], 侧: [4.5, 5.5], 花纹: 花.点(R.red, R.cream, 5) }), ['lapel', {}], ['obi', { 料: R.ochre, 高: 3 }]] },
});
// 埃尔米纳
人('wa', {
  'merchant': { 从: 'townsman', 上: R.肤深, 赤膊: true, 下: R.ochre, 肤带: R.肤深, 赤脚: true, 件: [['bare', { 料: R.肤深 }], 裙(R.ochre, { 从: -2, 到: 0.88, 正: [7.5, 9], 侧: [5.5, 7], 花纹: 花.横(R.ochre, R.indigo, 8, 3) }), ['drape', { 料: R.ochre, 到: 0.68, 花纹: 花.横(R.ochre, R.indigo, 8, 3), 边: R.red }], ['crop', {}], ['beads', {}]] },
  'townsman': { 从: 'townsman', 上: R.肤深, 赤膊: true, 下: R.indigo, 肤带: R.肤深, 赤脚: true, 件: [['bare', { 料: R.肤深 }], 裙(R.indigo, { 从: -2, 到: 0.86, 正: [7, 8.5], 花纹: 花.横(R.indigo, R.linen, 6, 1) }), ['drape', { 料: R.indigo, 到: 0.66, 花纹: 花.横(R.indigo, R.linen, 6, 1), 边: R.linen }], ['crop', {}]] },
  'townsman-2': { 从: 'clerk', 上: R.linen, 下: R.wine, 肤带: R.肤深, 赤脚: true, 件: [裙(R.wine, { 从: -1, 到: 0.84, 花纹: 花.格(R.wine, R.ochre, 6) }), ['crop', {}], ['kerchief', { 料: R.ochre, 深: 4, 宽: 0.4 }]] },
  'townsman-3': { 从: 'shipwright', 上: R.肤深, 赤膊: true, 下: R.jade, 肤带: R.肤深, 赤脚: true, 件: [['bare', { 料: R.肤深 }], 裙(R.cream, { 从: -2, 到: 0.86, 正: [7, 8.5], 花纹: 花.竖(R.cream, R.jade, 6, 2) }), ['drape', { 料: R.cream, 到: 0.66, 花纹: 花.竖(R.cream, R.jade, 6, 2), 边: R.jade }], ['crop', {}]] },
  'woman': { 从: 'townswoman', 上: R.red, 下: R.red, 肤带: R.肤深, 赤脚: true, 件: [['bare', { 料: R.肤深 }], ['wrapdress', { 料: R.red, 花纹: 花.横(R.red, R.ochre, 6, 2), 边: R.ochre }], 裙(R.red, { 从: -1, 到: 0.91, 正: [7, 9], 侧: [5.5, 7], 清: true, 花纹: 花.横(R.red, R.ochre, 6, 2) }), ['beads', {}], ['kerchief', { 料: R.red, 花纹: 花.横(R.red, R.ochre, 4, 1), 深: 7, 结: '顶' }]] },
  'woman-2': { 从: 'townswoman-3', 上: R.indigo, 下: R.indigo, 肤带: R.肤深, 赤脚: true, 件: [['bare', { 料: R.肤深 }], ['wrapdress', { 料: R.indigo, 花纹: 花.点(R.indigo, R.linen, 4), 边: R.linen }], 裙(R.indigo, { 从: -1, 到: 0.91, 正: [7, 9], 侧: [5.5, 7], 清: true, 花纹: 花.点(R.indigo, R.linen, 4) }), ['beads', { 色: REDS }], ['kerchief', { 料: R.linen, 深: 7 }], ['basket', {}]] },
  'woman-3': { 从: 'townswoman-2', 上: R.linen, 下: R.jade, 肤带: R.肤深, 赤脚: true, 件: [裙(R.jade, { 从: 0, 到: 0.91, 正: [7, 9], 侧: [5.5, 7], 清: true, 花纹: 花.格(R.jade, R.ochre, 6) }), ['beads', {}], ['kerchief', { 料: R.ochre, 花纹: 花.点(R.ochre, R.wine, 4), 深: 7, 结: '顶' }]] },
  'porter': { 从: 'stevedore-2', 上: R.肤深, 赤膊: true, 下: R.cream, 肤带: R.肤深, 赤脚: true, 件: [['bare', { 料: R.肤深 }], 裙(R.cream, { 从: -2, 到: 0.74, 正: [7, 8.5] }), ['trim', { 宽: 8.4, 到: 10 }], ['crop', {}], ['headband', { 料: R.red }]] },
  'fisherman': { 从: 'stevedore-3', 上: R.肤深, 赤膊: true, 下: R.indigo, 肤带: R.肤深, 赤脚: true, 件: [['bare', { 料: R.肤深 }], 裙(R.indigo, { 从: -2, 到: 0.74, 正: [7, 8.5], 花纹: 花.格(R.indigo, R.faded, 5) }), 帽({ 料: R.straw, 檐: 12.5, 高: 2, 深: 6 })] },
  'vendor': { 从: 'vendor', 上: R.肤深, 赤膊: true, 下: R.ochre, 肤带: R.肤深, 赤脚: true, 件: [['bare', { 料: R.肤深 }], ['wrapdress', { 料: R.ochre, 花纹: 花.竖(R.ochre, R.wine, 5, 2), 边: R.wine }], 裙(R.ochre, { 从: -1, 到: 0.9, 正: [7, 9], 侧: [5.5, 7], 清: true, 花纹: 花.竖(R.ochre, R.wine, 5, 2) }), ['kerchief', { 料: R.wine, 深: 7 }], ['basket', { 果: [R.sage, R.ochre] }]] },
  'chief': { 从: 'friar', 上: R.肤深, 赤膊: true, 下: R.red, 肤带: R.肤深, 赤脚: true, 件: [['bare', { 料: R.肤深 }], 裙(R.red, { 从: -2, 到: 0.9, 正: [8, 10], 侧: [6, 7.5], 花纹: 花.彩条(R.red, R.ochre, R.jade, R.ochre), 清: true }), ['drape', { 料: R.red, 到: 0.7, 花纹: 花.彩条(R.red, R.ochre, R.jade, R.ochre), 边: R.ochre }], ['crop', {}], ['beard', { 料: R.grey, 长: 1 }], ['circlet'], ['beads', {}]] },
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

// ---- 朝鲜和琉球。1700 年前后的穿着，凭一般知识画，没有逐件查出处 ----
// 朝鲜人不剃头：成年男子束发，勒网巾，外面戴笠；平民多穿白、米白、浅青。琉球人也不剃头：头顶偏右挽一个小髻，插一根长簪。
Object.assign(R, {
  韩白: ramp('#40392f', '#b3ab98', '#d9d2c1', '#ece7da', '#f8f5ec'),
  韩米: ramp('#3b3020', '#a3906c', '#c9b892', '#dfd1ad', '#efe5ca'),
  韩青: ramp('#26373c', '#6f9396', '#9dbcb9', '#c2d8d1', '#dfece6'),
  素裙: ramp('#4a4338', '#cdc5b2', '#e4ddcd', '#f1ece0', '#fbf8f0'),
  官青: ramp('#0d1a2b', '#17324e', '#255073', '#3b6f96', '#6b9cba'),
  官红: ramp('#32090c', '#6e1719', '#a02823', '#c44434', '#dd6f54'),
  蕉黄: ramp('#2f2312', '#7a5c2c', '#a88641', '#c9a85c', '#e3ca88'),
  蕉灰: ramp('#1b2430', '#43546a', '#64798f', '#8a9db0', '#b3c1cc'),
  帕黄: ramp('#4f300a', '#98681a', '#cf9a2e', '#ebc04f', '#f8dc86'),
  帕紫: ramp('#22102a', '#472352', '#6c3c7a', '#905f9e', '#b78fc0'),
  肤琉: ramp('#54331f', '#855636', '#ad7a54', '#ca9870', '#dfb58d'),
});
// 露在外面的手：在胯两边找皮肤色连成的块，袖口跟着它走；手被挡住的那几帧，按胳膊的位置估一个
const 手们 = (p) => {
  const 见 = new Set(), 出 = [], y0 = p.top + Math.round(p.tall * 0.46), y1 = p.top + Math.round(p.tall * 0.74);
  const 是手 = (x, y) => { const c = p.get(x, y); return !!c && (真肤(c) || (isSkin(c) && !(c[0] - c[1] > 62 && lum(c) < 0.42))) && (p.side || Math.abs(x - p.hx) > 7 * p.k) && (y >= y0 || (x - p.hx) * p.side > 11 * p.k); }; // 往前平伸的手可以再高几格
  for (let y = y0 - 4; y <= y1; y++) for (let x = 0; x < W0; x++) {
    if (见.has(y * W0 + x) || !是手(x, y)) continue;
    const 队 = [[x, y]], 块 = []; 见.add(y * W0 + x);
    while (队.length) {
      const [a, b] = 队.pop(); 块.push([a, b]);
      for (let v = -1; v <= 1; v++) for (let u = -1; u <= 1; u++) {
        const m = a + u, n = b + v;
        if (n < y0 - 4 || n > y1 || m < 0 || m >= W0 || 见.has(n * W0 + m) || !是手(m, n)) continue;
        见.add(n * W0 + m); 队.push([m, n]);
      }
    }
    const ys = 块.map((q) => q[1]), 始 = Math.max(y0, Math.min(...ys)), 下 = Math.max(...ys), 梢 = p.side > 0 ? Math.max(...块.map((q) => q[0])) : Math.min(...块.map((q) => q[0])), 伸 = p.side && (梢 - p.hx) * p.side > 9 * p.k; // 伸 = 往前伸出去的手臂，只留最前头几格当手
    const 掌 = 块.filter((q) => q[1] > 下 - 5 && (!伸 || Math.abs(q[0] - 梢) < 6)), xs = 掌.map((q) => q[0]), cx = (Math.min(...xs) + Math.max(...xs)) / 2;
    // 碰到上下界的是皮围裙、裤子，不是手
    if (块.length < 4 || 下 >= y1 - 1 || (始 === y0 && 块.length / (下 - 始 + 1) > (伸 ? 8 : p.side && Math.abs(cx - p.hx) > 8 * p.k ? 5 : 4)) || 下 < p.top + p.tall * (p.side && Math.abs(cx - p.hx) > 8 * p.k ? (伸 ? 0.46 : 0.5) : 0.565) || xs.length > 30 || (!p.side && Math.abs(cx - p.hx) < 8.2 * p.k)) continue;
    if (伸 && 下 < p.top + p.tall * 0.55) for (let y = 下 - 8; y <= 下; y++) for (let i = 0; i < 6; i++) { const c = p.get(梢 - p.side * i, y); if (c && lum(c) > 0.13 && !掌.some((q) => q[0] === 梢 - p.side * i && q[1] === y)) 掌.push([梢 - p.side * i, y]); } // 抬起来的拳头，暗处也算
    出.push({ cx, 上: Math.max(始, 下 - 4), 下, 大: 块.length, 点: new Set(掌.map(([a, b]) => b * W0 + a)) });
  }
  const 估 = (s) => { const 上 = p.top + Math.round(p.tall * 0.61), q = p.span(上) ?? [p.hx - 11, p.hx + 11]; return { cx: s ? (s < 0 ? Math.max(q[0] + 2, p.hx - 10.5 * p.k) : Math.min(q[1] - 2, p.hx + 10.5 * p.k)) : p.hx, 上, 下: 上 + 4, 大: 0, 点: new Set() }; };
  出.sort((a, b) => b.下 - a.下); // 同一条胳膊上可能有几块（袖口、小臂），最低的才是手
  // 正面背面左右各一只；侧面最多两只，靠身子中线的是近身这只
  if (p.side) {
    const 前后 = [-1, 1].every((s) => 出.some((a) => (a.cx - p.hx) * s > 8 * p.k && a.大 > 9)); // 两只手都摆出去了，肚子前面那块就不是手
    const q = 出.filter((a) => !前后 || Math.abs(a.cx - p.hx) > 5 * p.k).filter((a, i, 出) => !出.slice(0, i).some((b) => Math.abs(a.cx - b.cx) < 7 && b.大 * 4 > a.大)).sort((a, b) => b.大 - a.大)
      .filter((a, i, 全) => i < 2 && a.大 * 4 > 全[0].大).sort((a, b) => Math.abs(a.cx - p.hx) - Math.abs(b.cx - p.hx)); // 腰里的皮囊比手小得多
    return q.length ? q : [估(0)];
  }
  return [-1, 1].map((s) => 出.find((q) => (q.cx - p.hx) * s > 0) ?? 估(s));
};
// sleek 梳出来的头发带亮点，压暗成一道一道的
const 顺发 = (p) => {
  const 发 = new Set(R.hair.map((c) => c.join()));
  for (let y = p.top; y < p.yh + 3; y++) for (let x = 0; x < W0; x++) {
    const c = p.cur(x, y); if (!c) continue;
    if (c.join() === R.hair[3].join()) p.put(x, y, R.hair[y < p.top + 6 ? 2 : 1]);
    else if (y < p.top + 5 * p.k && !发.has(c.join()) && !(p.dir === 'down' && Math.abs(x - p.hx) < 2)) p.put(x, y, R.hair[1]);
  }
  if (!p.side) return;
  // 侧面：脑后翘出来的一撮、发根下漏的肉色点、头发里夹的杂点，都收掉
  const 后 = (y) => { for (let d = 14; d > 0; d--) if (p.cur(p.hx - p.side * d, y)) return d; return 0; };
  const 边 = []; for (let y = p.top; y < p.yh + 2; y++) 边[y] = 后(y);
  for (let y = p.top + 3; y < p.yh; y++) {
    const 中 = 边.slice(Math.max(p.top, y - 3), y + 4).sort((a, b) => a - b), m = 中[中.length >> 1];
    for (let d = m + 1; d <= 边[y]; d++) p.wipe(p.hx - p.side * d, y);
    for (let d = -9; d < 12; d++) {
      const x = p.hx - p.side * d, c = p.cur(x, y); if (!c || 发.has(c.join()) || p.眼(x, y)) continue;
      let n = 0; for (let v = -1; v <= 1; v++) for (let u = -1; u <= 1; u++) if ((u || v) && 发.has(p.cur(x + u, y + v)?.join())) n++;
      if (n > 5) p.put(x, y, R.hair[1]);
      else if (y > p.yh - 6 && d > 5 && (isSkin(c) || c[0] - c[2] > 50)) p.wipe(x, y);
    }
  }
};
Object.assign(件, {
  // 上身整件重新上色：盖掉底图的背心、皮带和袖口杂色，只留手
  净衣(p, { 料, 花纹, 到 = 0.62 }) {
    const y1 = p.top + Math.round(p.tall * 到), 手 = 手们(p);
    for (let y = p.yh; y <= y1; y++) {
      const s = p.span(y); if (!s) continue;
      const 半 = Math.max(1, (s[1] - s[0]) / 2), 中 = (s[0] + s[1]) / 2;
      for (let x = s[0]; x <= s[1]; x++) {
        const c = p.get(x, y); if (!c || !p.cur(x, y) || 手.some((q) => q.点.has(y * W0 + x))) continue;
        const 边 = !p.get(x - 1, y) || !p.get(x + 1, y), v = lum(c);
        if (边 && v < 0.12) continue; // 留住外轮廓
        const 臂缝 = !p.side && Math.abs(Math.abs(x - p.hx) - 7) < 1 && v < 0.12 && y > p.yh + 5;
        p.put(x, y, 臂缝 ? at(料, 0.12) : at(花纹 ? 花纹(x - p.hx, y - p.top) : 料, Math.max(0.24, Math.min(0.97, 0.72 - ((x - 中) / 半) * 0.14 + (Math.min(0.7, v) - 0.4) * 0.3))));
      }
    }
    // 手重新上一遍肤色；手边上夹着的白点是底图抠图剩下的，擦掉
    for (const q of 手) for (const 号 of q.点) {
      const x = 号 % W0, y = (号 - x) / W0;
      p.put(x, y, at(p.肤, Math.max(0.34, Math.min(0.86, 0.2 + lum(p.get(x, y)) * 0.95))));
      for (let v = -3; v <= 3; v++) for (let u = -3; u <= 3; u++) {
        const c = p.get(x + u, y + v);
        if (c && y + v > p.top + p.tall * 0.52 && Math.abs(x + u - p.hx) > (p.side ? 5 : 8) * p.k && lum(c) > 0.72 && Math.max(...c) - Math.min(...c) < 40 && !q.点.has((y + v) * W0 + x + u)) p.wipe(x + u, y + v);
      }
    }
  },
  // 不束腰的直身：从胸口到胯上补成一幅，不露腰
  直身(p, { 料, 花纹, 正 = [7.5, 8.5], 侧 = [5, 6] }) {
    const y0 = p.yh + 4, y1 = p.yw + 2, [a, b] = p.side ? 侧 : 正, 手 = 手们(p);
    for (let y = y0; y <= y1; y++) {
      const w = (a + ((b - a) * (y - y0)) / (y1 - y0)) * p.k;
      for (let x = Math.round(p.hx - w); x <= Math.round(p.hx + w); x++) {
        if (手.some((q) => q.点.has(y * W0 + x))) continue;
        const u = (x - p.hx) / w;
        p.put(x, y, Math.abs(x - p.hx) > w - 0.7 && !p.get(x + Math.sign(u), y) ? 料[0] : at(花纹 ? 花纹(x - p.hx, y - p.top) : 料, 0.72 - u * 0.16 - (mod(x - p.hx, 5) === 2 && y > y0 + 5 ? 0.12 : 0)));
      }
    }
  },
  // 宽袖：从肘到腕越来越宽，袖口垂在手背上；手摆到哪里袖子跟到哪里
  阔袖(p, { 料, 花纹, 里 = R.韩白, 宽 = 4.6, 起宽 = 2.8, 长 = 13, 垂 = 1 }) {
    const 手 = 手们(p);
    手.forEach((q, i) => {
      const s = Math.sign(q.cx - p.hx) || 1, 远 = p.side && i > 0;
      const 肩x = p.side ? p.hx : p.hx + s * 8.5 * p.k, 肩y = p.yh + 3 * p.k, 末 = q.上 + 垂, 始 = 末 - Math.round((远 ? 5 : 长) * p.k);
      for (let y = Math.max(始, p.yh + 3); y <= 末; y++) {
        const f = (y - 始) / Math.max(1, 末 - 始), t = Math.max(0, Math.min(1, (y - 肩y) / Math.max(1, 末 - 肩y)));
        const mx = 肩x + (q.cx - 肩x) * (p.side ? t ** 1.4 : t) + (p.side ? 0 : s * f * 0.6), hw = (起宽 + (宽 - 起宽) * f ** 1.2) * p.k * (远 ? 0.8 : 1);
        const l = Math.round(mx - hw), r = Math.round(mx + hw);
        for (let x = l; x <= r; x++) {
          if (远 && p.cur(x, y) && (x - p.hx) * s < 6 * p.k) continue; // 远侧的手臂在身子后面
          const u = (x - mx) / hw, 角 = y === 末 && (x === l || x === r);
          if (角 || (f < 0.3 && !p.cur(x, y))) continue; // 肩头不鼓出身子
          const 内缘 = !p.side && (x - mx) * s < 0 && Math.abs(x - mx) > hw - 1;
          p.put(x, y, x === l || x === r ? 料[0] : y === 末 ? (Math.abs(u) < 0.62 ? 里[1] : 料[0]) : y === 末 - 1 ? at(料, 0.3) : at(花纹 ? 花纹(x - p.hx, y - p.top) : 料, 0.76 - u * 0.18 - (内缘 ? 0.15 : 0) - (Math.abs(u - 0.2) < 0.12 && f > 0.4 ? 0.14 : 0)));
        }
      }
    });
  },
  // 头发全往上梳：额头和后颈露出来，不留刘海，不剃。网 = 额上勒的黑网巾
  拢发(p, { 际 = 5.6, 网 } = {}) {
    const hh = p.hh - 0.3;
    for (let y = p.top; y < p.yh + 1; y++) for (let x = 0; x < W0; x++) {
      const c = p.get(x, y); if (!c || p.眼(x, y)) continue;
      const d = x - p.hx, i = (y - p.top) / p.k, e = Math.hypot(d / (hh + 0.2), Math.min(0, i - 9) / 8.6), a = Math.abs(d), 前 = d * p.side, 皮 = isSkin(c);
      if (e > 1.03 && (!皮 || i < 9)) { p.wipe(x, y); continue; }
      const 发色 = () => p.put(x, y, R.hair[e > 0.88 ? 0 : i > 1.5 && i < 4.6 && mod(d + (y >> 1), 4) < 2 && a < hh - 2.5 ? 2 : 1]);
      const 肤色 = (v) => p.put(x, y, at(p.肤, v - (p.side ? 0 : d * 0.012)));
      if (p.dir === 'down') {
        const 线 = 际 + Math.max(0, a - 3) ** 2 * 0.15;
        if (i < 线) { if (网 && i > 线 - 2.2) p.put(x, y, R.hair[a > hh - 1.5 ? 0 : mod(x + y, 2)]); else 发色(); }
        else if (i < (p.童 ? 12 : 9.8) || (i < 12 && a > 4 && 皮 && lum(c) < 0.42)) a > hh - 1.4 ? p.put(x, y, R.hair[0]) : 肤色(i < 线 + 1.2 ? 0.52 : 0.7);
        else if (!皮 && a > hh - 3 && i < 17) a > hh - 0.6 ? p.wipe(x, y) : p.put(x, y, R.hair[0]);
      } else if (p.side) {
        const 线 = 前 > 2 ? 际 + Math.max(0, 5 - 前) * 0.35 : 前 > -1 ? 11.5 - (前 + 1) * 1.1 : 17 + 前 * 0.36;
        if (i < 线) { if (网 && 前 > -2 && i > 际 - 1.8 && i < 际 + 0.8) p.put(x, y, R.hair[mod(x + y, 2)]); else 发色(); }
        else if (前 > 2) { if (i < 10 || (i < 12.5 && 皮 && lum(c) < 0.42)) 前 > hh - 0.6 ? p.put(x, y, p.肤[1]) : 肤色(i < 线 + 1 ? 0.52 : 0.66); }
        else if (前 < -4.5) p.wipe(x, y);
        else if (前 < -3.5) p.put(x, y, R.hair[0]);
        else if (!皮 || i < 13) 肤色(前 < -1 ? 0.34 : i < 13 ? 0.62 : 0.45);
      } else if (i < 16.2 - a * 0.22) 发色();
      else if (a > 4.6 * p.k) p.wipe(x, y);
      else p.put(x, y, a > 3.6 * p.k ? R.hair[0] : at(p.肤, i < 17.4 ? 0.26 : 0.4));
    }
  },
  // 腿和裤子重新上色：原图的靴筒、裤褶太碎，抹平成一块布（或光腿）。鼓 = 裤腿两边各宽出一点
  净腿(p, { 料 = p.肤, 从 = 0.6, 到 = 0.92, 鼓 }) {
    const y0 = p.top + Math.round(p.tall * 从), y1 = p.top + Math.round(p.tall * 到), 手 = 手们(p);
    for (let y = y0; y <= y1; y++) for (let x = 0; x < W0; x++) {
      const c = p.get(x, y); if (!c || 手.some((q) => q.点.has(y * W0 + x)) || (y < p.top + p.tall * 0.7 && Math.abs(x - p.hx) > (p.side ? 9 : 8) * p.k)) continue;
      const v = lum(c), 边 = !p.get(x - 1, y) || !p.get(x + 1, y);
      if (v < 0.1 && (边 || (!p.side && Math.abs(x - p.hx) < 2))) continue; // 外轮廓和两腿中间那道缝
      p.put(x, y, at(料, Math.max(0.2, Math.min(0.95, v < 0.1 ? 0.32 : 0.6 + (v - 0.35) * 0.35))));
    }
    if (鼓) for (let y = p.top + Math.round(p.tall * 0.66); y < p.top + Math.round(p.tall * 0.78); y++) {
      const s = p.span(y); if (!s) continue;
      for (const [x, m] of [[s[0], -1], [s[1], 1]]) if (Math.abs(x - p.hx) < 10 * p.k && p.cur(x, y) && !p.cur(x + m, y)) { p.put(x + m, y, R.hair[0]); p.put(x, y, at(料, m < 0 ? 0.7 : 0.5)); }
    }
  },
  // 女装底图的大摆下沿会从窄袍底下露出来：摆内的补成袍子，摆外的收掉，只留脚
  顺摆(p, { 料, 花纹, 到 = 0.9 }) {
    const y1 = Math.min(p.top + Math.round(p.tall * 到), p.bot - Math.round((到 > 0.91 ? 4.2 : 5.2) * p.k)), 低 = p.bot - 3;
    let l = W0, r = 0; for (let x = 0; x < W0; x++) if (p.cur(x, y1 - 3)) { l = Math.min(l, x); r = x; }
    const 鞋 = (x, y) => { const c = p.get(x, y); return !!c && y > p.bot - 5 * p.k && lum(c) < 0.42 && lum(c) > 0.05 && c[0] - c[1] >= (lum(c) < 0.2 ? 16 : 26); };
    const 布 = (x, y) => p.get(x, y) && !鞋(x, y);
    let 底 = y1;
    for (let y = y1 + 1; y <= 低; y++) { let n = 0; for (let x = l; x <= r; x++) if (布(x, y)) n++; if (n > (r - l) * 0.6) 底 = y; }
    for (let y = y1 - 2; y <= p.bot - 2; y++) for (let x = 0; x < W0; x++) if ((x < l || x > r) && 布(x, y) && !(lum(p.get(x, y)) < 0.09 && (鞋(x - 1, y) || 鞋(x + 1, y) || 鞋(x, y + 1) || 鞋(x, y - 1)))) p.wipe(x, y);
    for (let y = y1 - 2; y <= 底; y++) for (let x = l; x <= r; x++) {
      const u = (2 * (x - l)) / (r - l) - 1;
      p.put(x, y, x === l || x === r || y === 底 ? 料[0] : at(花纹 ? 花纹(x - p.hx, y - p.top) : 料, 0.64 - u * 0.16 - (mod(x - l, 4) === 3 ? 0.12 : 0)));
    }
  },
  // 成年男子的短须：两撇和下巴一小绺
  短须(p, { 料 = R.hair, 长 = 2 }) {
    if (p.dir === 'up') return;
    const y = p.top + Math.round(16.4 * p.k), s = p.side;
    if (s) { for (const [a, b] of [[5, 0], [4, 0], [3, 1]]) if (p.cur(p.hx + s * a, y + b)) p.put(p.hx + s * a, y + b, 料[1]); for (let i = 0; i < 1 + 长; i++) for (let a = 3; a < 6 - (i >> 1); a++) if (i > 0 || a < 5) p.put(p.hx + s * a, p.yh - 2 + i, 料[a === 3 || i === 长 ? 1 : 2]); return; }
    for (const m of [-3, -2, -1, 1, 2, 3]) p.put(p.hx + m, y + (Math.abs(m) === 3 ? 1 : 0), 料[Math.abs(m) === 3 ? 2 : 1]);
    for (let i = 0; i < 1 + 长; i++) for (let a = -1; a <= 1; a++) if (i < 长 || a === 0) p.put(p.hx + a, p.yh - 2 + i, 料[a === 0 ? 1 : 2]);
  },
  // —— 朝鲜 ——
  // 黑笠：窄高平顶的帽筒，又宽又薄的平檐，帽带从两颊系到颏下
  黑笠(p, { 料 = R.black, 檐 = 15, 高 = 4, 带 = R.black, 珠 }) {
    件.拢发(p, { 际: 8.2, 网: true });
    const y1 = p.top + Math.round(4.6 * p.k), wd = 檐 * p.k;
    for (let y = p.top; y < y1; y++) for (let x = 0; x < W0; x++) p.wipe(x, y);
    for (let x = Math.round(p.hx - wd); x <= Math.round(p.hx + wd); x++) {
      const u = (x - p.hx) / wd, a = Math.abs(u);
      if (a < 0.8) p.put(x, y1 - 1, at(料, 0.66 - u * 0.12 - (mod(x, 2) ? 0.1 : 0)));
      p.put(x, y1, a > 0.96 ? 料[0] : at(料, 0.5 - u * 0.12 - (mod(x, 2) ? 0 : 0.1)));
      if (a < 0.86) p.put(x, y1 + 1, 料[0]);
    }
    const y0 = p.top - 高;
    for (let y = y0; y < y1; y++) {
      const f = (y - y0) / (y1 - y0), w = (3.9 + f * 1.5) * p.k;
      for (let x = Math.round(p.hx - w); x <= Math.round(p.hx + w); x++) { const u = (x - p.hx) / w; p.put(x, y, Math.abs(x - p.hx) > w - 0.8 ? 料[0] : y === y0 ? at(料, 0.84) : y >= y1 - 2 ? 料[0] : Math.abs(x - p.hx) < 2 && y > y0 + 3 ? 料[1] : at(料, 0.6 - u * 0.24 - (mod(x + y, 2) ? 0.12 : 0))); }
    }
    件.颏带(p, { 料: 带, 珠, 从: y1 + 2 });
  },
  // 帽带：贴着两颊下来，在颏下打结，余下两绺垂在胸前
  颏带(p, { 料 = R.black, 珠, 从 }) {
    if (p.dir === 'up') return;
    const n = p.yh - 从;
    for (let i = 0; i <= n; i++) {
      const y = 从 + i, f = i / n, c = 珠 && mod(i, 2) ? 珠 : 料[1];
      if (p.side) p.put(Math.round(p.hx + p.side * (0.5 + f * f * 2.6)), y, c);
      else for (const s of [-1, 1]) p.put(Math.round(p.hx + s * (p.hh - 1.6 - f ** 3 * (p.hh - 3.2))), y, c);
    }
    const x = p.side ? p.hx + p.side * 3 : p.hx + 2;
    for (const a of [-1, 0, 1]) p.put((p.side ? x : p.hx) + a, p.yh, 料[1]);
    p.put(x, p.yh + 1, 料[1]);
    for (let i = 2; i < 7; i++) { p.put(x, p.yh + i, 珠 && mod(i, 2) ? 珠 : 料[1]); if (i < 6) p.put(x + (p.side ? -p.side : 1), p.yh + i, 珠 && mod(i, 2) === 0 ? 珠 : 料[0]); }
  },
  // 圆顶笠：草笠、竹编的平凉子、武官的毡笠。球 = 两团棉花，羽 = 孔雀翎和红缨
  圆笠(p, { 料 = R.straw, 檐 = 11.5, 高 = 3, 半 = 6.2, 箍, 球, 羽, 带, 珠 }) {
    件.拢发(p, { 际: 7.6, 网: true });
    const y1 = p.top + Math.round(4.8 * p.k), wd = 檐 * p.k, y0 = p.top - 高, 草 = 料 === R.straw;
    for (let y = p.top; y < y1; y++) for (let x = 0; x < W0; x++) p.wipe(x, y);
    for (let x = Math.round(p.hx - wd); x <= Math.round(p.hx + wd); x++) {
      const u = (x - p.hx) / wd, a = Math.abs(u);
      if (a < 0.84) p.put(x, y1 - 1, at(料, 0.86 - u * 0.14 - (草 && mod(x, 3) === 0 ? 0.16 : 0)));
      p.put(x, y1, a > 0.95 ? 料[0] : at(料, 0.62 - u * 0.14 - (草 && mod(x, 3) === 1 ? 0.14 : 0)));
      if (a < 0.9) p.put(x, y1 + 1, 料[0]);
    }
    for (let y = y0; y < y1; y++) {
      const f = (y - y0) / (y1 - y0), w = 半 * p.k * Math.sqrt(Math.max(0.2, 1 - Math.max(0, 1 - f / 0.62) ** 2));
      for (let x = Math.round(p.hx - w); x <= Math.round(p.hx + w); x++) { const u = (x - p.hx) / w; p.put(x, y, Math.abs(x - p.hx) > w - 0.8 || y === y0 ? 料[0] : y >= y1 - 2 && 箍 ? at(箍, 0.7 - u * 0.2) : at(料, 0.8 - u * 0.2 - (草 && mod(y - y0, 2) === 0 ? 0.16 : 0))); }
    }
    if (球) for (const m of p.side ? [-p.side * 3, p.side * 4] : [-6, 6]) for (let b = -2; b <= 2; b++) for (let a = -2; a <= 2; a++) { const e = Math.hypot(a, b); if (e <= 2.3) p.put(Math.round(p.hx + m) + a, y1 - 4 + b, e > 1.9 ? R.韩白[1] : R.韩白[a + b < 0 ? 4 : 3]); }
    if (羽) {
      const s = p.side ? -p.side : p.dir === 'up' ? -1 : 1;
      for (let i = 0; i < 8; i++) for (let j = 0; j < 2; j++) p.put(p.hx + s * (3 + i), y0 + 1 + Math.round(i * i * 0.09) + j, i > 5 ? (j ? R.teal[3] : GOLD) : R.jade[j ? 1 : 3]);
      for (let i = 0; i < 4; i++) for (let a = -1; a <= 1; a++) if (i < 3 || a === 0) p.put(p.hx - s + a, y0 - 1 + i, a === 1 ? R.red[2] : R.red[3]);
    }
    if (带) 件.颏带(p, { 料: 带, 珠, 从: y1 + 2 });
  },
  // 乌纱帽：前低后高两层，脑后一对平伸的翅
  纱帽(p) {
    件.拢发(p, { 际: 7, 网: true });
    const t = p.top, k = p.k, s = p.side, y1 = t + Math.round(5.4 * k), 料 = R.black;
    for (let y = t; y <= y1; y++) for (let x = 0; x < W0; x++) p.wipe(x, y);
    const 层 = (cx, w, a, b, 亮) => { for (let y = a; y <= b; y++) { const f = (y - a) / Math.max(1, b - a), h = w * Math.sqrt(Math.max(0.55, 1 - Math.max(0, 1 - f / 0.45) ** 2)); for (let x = Math.round(cx - h); x <= Math.round(cx + h); x++) { const u = (x - cx) / h; p.put(x, y, Math.abs(x - cx) > h - 0.8 || y === a || y === b ? 料[0] : at(料, 亮 - u * 0.24 - (mod(x + y, 2) ? 0.08 : 0))); } } };
    const 翅 = (cx, w) => { for (let b = -2; b <= 1; b++) for (let x = Math.round(cx - w); x <= Math.round(cx + w); x++) { const e = Math.hypot((x - cx) / w, (b + 0.5) / 2); if (e <= 1.02) p.put(x, t + 3 + b, e > 0.74 ? 料[0] : 料[mod(x + b, 2) ? 3 : 2]); } };
    if (!s) for (const m of [-1, 1]) 翅(p.hx + m * (p.hh + 3.4), 4.6);
    层(p.hx - s * 2.2, 6.4 * k, t - 5, t + 3, 0.72);
    层(p.hx, p.hh - 0.2, t, y1, 0.56);
    if (s) 翅(p.hx - s * (p.hh + 0.5), 2.8);
    if (p.dir === 'up') 层(p.hx, 6.4 * k, t - 5, t + 4, 0.66);
  },
  // 团领官袍的零碎：圆领口、胸背补子、松松一圈角带
  团领(p, { 料, 补 = R.韩青, 带 = R.black }) {
    for (let x = p.hx - 5; x <= p.hx + 5; x++) { const a = Math.abs(x - p.hx), y = p.yh + (p.dir === 'down' ? Math.round(3 - a * a * 0.13) : 0); if (!p.cur(x, y)) continue; for (let j = p.yh; j < y; j++) p.put(x, j, j < y - 1 ? p.肤[2] : R.韩白[4]); p.put(x, y, p.dir === 'down' ? 料[0] : R.韩白[3]); }
    const y0 = p.yh + 6;
    if (!p.side) for (let b = 0; b < 7; b++) for (let a = -4; a <= 4; a++) p.put(p.hx + a, y0 + b, Math.abs(a) === 4 || b === 0 || b === 6 ? GOLD : 补[(a * a + (b - 3) ** 2 * 1.6 < 5) ? 4 : mod(a + b, 2) ? 1 : 2]);
    const w = (p.side ? 5.6 : 8) * p.k;
    for (let x = Math.round(p.hx - w); x <= Math.round(p.hx + w); x++) for (let j = 0; j < 2; j++) { const y = p.yw - 3 + j + (p.dir === 'down' && Math.abs(x - p.hx) < 5 ? 1 : 0); if (p.cur(x, y)) p.put(x, y, mod(x - p.hx, 4) === 0 ? GOLD : 带[j ? 0 : 1]); }
  },
  // 交领：深一点的领缘在胸前往右掩
  韩领(p, { 料 = R.韩青, 沿 = R.韩白 }) {
    if (p.dir !== 'down') { for (let x = p.hx - 4; x <= p.hx + 4; x++) if (p.cur(x, p.yh)) p.put(x, p.yh, at(沿, 0.85)); return; }
    for (let i = 0; i < 9 * p.k; i++) { const w = Math.max(0, 4.4 - i * 0.55); for (const s of [1, -1]) { if (s < 0 && i > 7) continue; const x = Math.round(p.hx + (i < 8 ? s * w : 7 - i)), y = p.yh + i; p.put(x, y, 料[2]); p.put(x - s, y, i < 7 ? 料[3] : 料[2]); if (w > 2 && i < 5) p.put(x - s * 2, y, 沿[4]); } }
  },
  // 衣带：在右胸打结，两条垂下来（看的人在左边）
  衣带(p, { 料, 长 = 11, 低 = 7 }) {
    if (p.dir === 'up') return;
    const x = p.side ? p.hx + p.side * 4 : p.hx - 2, y = p.yh + Math.round(低 * p.k), L = Math.round(长 * p.k);
    for (const [a, b] of [[-1, 0], [0, 0], [1, 0], [-2, 1], [0, 1], [2, 0]]) if (p.cur(x + a, y + b)) p.put(x + a, y + b, 料[a + b === 0 ? 1 : 3]);
    for (let i = 1; i < L; i++) { p.put(x, y + i, 料[i % 4 === 3 ? 2 : 3]); if (i < L - 2) p.put(x + (p.side ? -p.side : 1), y + i, 料[1]); }
  },
  // 细绦带：束在胸下，前面垂一对穗子
  绦带(p, { 料, 低 = 12, 长 = 13 }) {
    const y = p.yh + Math.round(低 * p.k), w = (p.side ? 5.5 : 7) * p.k, 手 = 手们(p);
    for (let x = Math.round(p.hx - w); x <= Math.round(p.hx + w); x++) if (p.cur(x, y) && !手.some((q) => q.点.has(y * W0 + x))) { p.put(x, y, 料[3]); p.put(x, y + 1, 料[0]); }
    if (p.dir === 'up') return;
    const x = p.side ? p.hx + p.side * 4 : p.hx + 1, L = Math.round(长 * p.k);
    for (const m of [0, p.side ? -p.side * 2 : 2]) for (let i = 1; i < L - (m ? 2 : 0); i++) { const 穗 = i > L - (m ? 7 : 5); p.put(x + m, y + i, 穗 ? 料[4] : 料[2]); if (穗) p.put(x + m + 1, y + i, 料[1]); }
  },
  // 高腰裙的裙头：一道白布束在胸下，下面打细褶
  裙头(p, { 料, 头 = R.韩白 }) {
    const w = (p.side ? 5.4 : 7.4) * p.k, 手 = 手们(p);
    for (let y = p.yw - 1; y < p.yw + 7; y++) for (let x = Math.round(p.hx - w); x <= Math.round(p.hx + w); x++) {
      if (!p.get(x, y) || 手.some((q) => q.点.has(y * W0 + x))) continue;
      const i = y - p.yw + 1, u = (x - p.hx) / w;
      p.put(x, y, i === 0 ? 料[0] : i === 1 ? at(头, 0.8 - u * 0.15) : at(料, 0.5 - u * 0.14 - (mod(x - p.hx, 3) === 0 ? 0.14 : 0)));
    }
  },
  // 短衣下摆画完以后，把底图腰囊、皮带留下的肉色点补成布
  补摆(p, { 料, 花纹, 到 = 0.7 }) {
    const 手 = 手们(p), 肉 = new Set(p.肤.map((c) => c.join())), w = (p.side ? 5.6 : 7) * p.k;
    for (let y = p.yw - 1; y < p.top + Math.round(p.tall * 到); y++) for (let x = Math.round(p.hx - w); x <= Math.round(p.hx + w); x++) {
      const c = p.cur(x, y); if (!c || 手.some((q) => q.点.has(y * W0 + x)) || !(肉.has(c.join()) || isSkin(c) || 真肤(c))) continue;
      p.put(x, y, at(花纹 ? 花纹(x - p.hx, y - p.top) : 料, 0.6 - ((x - p.hx) / w) * 0.14));
    }
  },
  // 最后收拾：衣帽叠上去以后露出来的单格小洞补上（底图本来就有的缝不动）
  补洞(p) {
    for (let y = p.top; y < p.bot; y++) for (let x = 1; x < W0 - 1; x++) {
      if (p.cur(x, y)) {
        let n = 0; for (let v = -1; v <= 1; v++) for (let u = -1; u <= 1; u++) if ((u || v) && p.cur(x + u, y + v)) n++;
        if (!n) p.wipe(x, y); // 孤零零一个点
        continue;
      }
      const 邻 = [p.cur(x - 1, y), p.cur(x + 1, y), p.cur(x, y - 1), p.cur(x, y + 1)];
      if (邻.some((c) => !c) || (!p.get(x, y) && p.get(x - 1, y) && p.get(x + 1, y) && p.get(x, y - 1) && p.get(x, y + 1))) continue;
      p.put(x, y, 邻.sort((a, b) => lum(a) - lum(b))[1]);
    }
  },
  // 裤腿扎起：膝下一圈带子，下面裹紧
  扎腿(p, { 料 = R.韩白, 带 = R.slate, 在 = 0.79 }) {
    const y0 = p.top + Math.round(p.tall * 在);
    for (let y = y0; y < p.yf; y++) for (let x = 0; x < W0; x++) { const c = p.get(x, y); if (!c || lum(c) < 0.075) continue; p.put(x, y, y < y0 + 2 ? at(带, y === y0 ? 0.75 : 0.35) : at(料, Math.min(0.95, 0.5 + lum(c) * 0.5 - (mod(y, 3) === 0 ? 0.14 : 0)))); }
  },
  // 背架：两根木叉立在背后，草垫、横档，肩上两条草带
  背架(p) {
    const 木 = R.sogan, 草 = R.straw, y0 = p.top + Math.round(11 * p.k), y1 = p.top + Math.round(p.tall * 0.86);
    if (p.side) {
      const s = p.side, X = (y) => Math.round(p.hx - s * (7.5 * p.k + (y - y0) * 0.05));
      for (let y = y0; y <= y1; y++) { const x = X(y); p.put(x, y, 木[y === y0 ? 1 : 3]); p.put(x - s, y, 木[1]); p.put(x - s * 2, y, 木[0]); if (y > p.yh + 1 && y < p.yh + 12) p.put(x + s, y, 草[mod(y, 2) ? 3 : 1]); }
      const yb = p.top + Math.round(p.tall * 0.62);
      for (let i = 0; i < 9; i++) { const x = X(yb) - s * (2 + i), y = yb - (i >> 1); p.put(x, y, 木[i > 7 ? 1 : 3]); p.put(x, y + 1, 木[1]); p.put(x, y + 2, 木[0]); }
      for (let y = p.yh + 1; y < p.yh + 11; y++) { const x = Math.round(p.hx + s * (y < p.yh + 3 ? 0 : y > p.yh + 8 ? 1 : 2)); if (p.cur(x, y)) { p.put(x, y, 草[3]); p.put(x - s, y, 草[1]); } }
      return;
    }
    if (p.dir === 'down') {
      for (const s of [-1, 1]) {
        for (let y = p.top + Math.round(12 * p.k); y <= p.yh + 4; y++) for (let j = 0; j < 3; j++) { const x = Math.round(p.hx + s * (9.4 * p.k + (y - p.yh) * 0.08)) + j * s; if (!p.cur(x, y)) p.put(x, y, 木[j === 0 ? 1 : j === 1 ? 3 : 0]); }
        for (let y = p.top + Math.round(p.tall * 0.62); y <= y1; y++) for (let j = 0; j < 3; j++) { const x = Math.round(p.hx + s * 9 * p.k) + j * s; if (!p.cur(x, y)) p.put(x, y, y === y1 ? 木[0] : 木[j === 0 ? 1 : j === 1 ? 3 : 0]); }
        for (let i = 0; i < 12; i++) { const x = Math.round(p.hx + s * (6 - i * 0.12)), y = p.yh + 1 + i; if (p.cur(x, y)) { p.put(x, y, 草[mod(i, 3) === 0 ? 2 : 4]); p.put(x + s, y, 草[1]); } }
      }
      return;
    }
    for (let y = p.yh + 3; y < p.yh + 14; y++) for (let x = p.hx - 5; x <= p.hx + 5; x++) p.put(x, y, 草[mod(y, 3) === 0 ? 1 : mod(x + (y >> 1), 3) === 0 ? 2 : 3]);
    for (const s of [-1, 1]) for (let y = y0; y <= y1; y++) { const x = Math.round(p.hx + s * (4 + ((y - y0) / (y1 - y0)) * 4.5)); p.put(x - s, y, 木[1]); p.put(x, y, 木[y === y0 ? 1 : 3]); p.put(x + s, y, 木[0]); }
    for (const f of [0.18, 0.56, 0.84]) { const y = Math.round(y0 + (y1 - y0) * f), w = Math.round(4 + f * 4.5); for (let x = p.hx - w + 1; x < p.hx + w; x++) { p.put(x, y, 木[4]); p.put(x, y + 1, 木[1]); p.put(x, y + 2, 木[0]); } }
    const yb = p.top + Math.round(p.tall * 0.62); for (const s of [-1, 1]) for (let b = -2; b <= 2; b++) for (let a = -1; a <= 1; a++) p.put(Math.round(p.hx + s * 6.4) + a, yb + b, Math.abs(a) + Math.abs(b) > 2 ? 木[0] : 木[4]);
  },
  // 束在头顶正中的髻：干活的人不戴笠，网巾上头直接露着
  上髻(p) {
    件.拢发(p, { 际: 5.8 });
    const x = p.hx - p.side;
    for (let b = -5; b <= 0; b++) for (let a = -2; a <= 2; a++) if (Math.abs(a) < (b === -5 || b === 0 ? 2 : 3)) p.put(x + a, p.top + b, Math.abs(a) === 2 || b === -5 ? R.hair[0] : b === -1 ? R.韩白[1] : R.hair[a < 0 ? 3 : 2]);
  },
  // 行商背的布包袱，带子斜过胸口
  包袱(p, { 料 = R.韩青 }) {
    const 球 = (cx, cy, rx, ry) => { for (let y = Math.floor(cy - ry); y <= cy + ry; y++) for (let x = Math.floor(cx - rx); x <= cx + rx; x++) { const e = Math.hypot((x - cx) / (rx + 0.2), (y - cy) / (ry + 0.2)); if (e <= 1) p.put(x, y, e > 0.84 ? 料[0] : at(料, 0.8 - ((x - cx) / rx) * 0.18 - (mod(x - cx + (y - cy), 5) === 0 ? 0.18 : 0))); } };
    if (p.dir === 'up') { 球(p.hx, p.yh + 9, 8.5, 5.5); for (const [a, b] of [[-1, 0], [0, 0], [1, 0], [-3, -1], [3, -1], [-2, -1], [2, -1]]) p.put(p.hx + a, p.yh + 4 + b, 料[b ? 4 : 1]); }
    if (p.side) 球(p.hx - p.side * 8, p.yh + 8, 4.5, 6);
    if (p.dir !== 'up') for (let i = 0; i < 14; i++) { const x = p.side ? p.hx + p.side * Math.round(4 - i * 0.7) : p.hx + 7 - i, y = p.yh + 1 + Math.round(i * 0.85); if (p.cur(x, y)) { p.put(x, y, 料[3]); p.put(x, y + 1, 料[1]); } }
  },
  // 妇人的发：中分，在脑后低低挽一个髻，横插一根簪
  后髻(p, { 簪 = GOLD, 绳 = R.red }) {
    件.sleek(p, { 分: p.dir === 'down' ? p.肤[2] : undefined }); 顺发(p);
    const cy = p.top + Math.round(15 * p.k);
    if (p.dir === 'down') { for (const s of [-1, 1]) { p.put(p.hx + s * 7, cy + 1, 簪); p.put(p.hx + s * 8, cy + 1, s > 0 ? hex('#f3d37a') : 簪); } return; }
    const cx = p.side ? p.hx - p.side * (p.hh - 1) : p.hx, rx = p.side ? 3.4 : 4.4, ry = 3.2;
    for (let y = Math.floor(cy - ry); y <= cy + ry; y++) for (let x = Math.floor(cx - rx); x <= cx + rx; x++) { const e = Math.hypot((x - cx) / (rx + 0.2), (y - cy) / (ry + 0.2)); if (e <= 1) p.put(x, y, e > 0.8 ? R.hair[0] : R.hair[y < cy - 1 ? 3 : 2]); }
    if (p.side) { p.put(Math.round(cx), cy, 簪); p.put(Math.round(cx) + 1, cy, 簪); p.put(Math.round(cx), cy + 1, 绳[3]); p.put(Math.round(cx), cy - 1, hex('#f3d37a')); }
    else { for (let a = -7; a <= 7; a++) if (Math.abs(a) > 3 || Math.abs(a) < 2) p.put(p.hx + a, cy, Math.abs(a) === 7 ? hex('#f3d37a') : Math.abs(a) < 2 ? 绳[3] : 簪); }
  },
  // 没成亲的孩子：中分，背后一根长辫，辫梢扎红绸
  独辫(p, { 绳 = R.red, 长 = 0.4 }) {
    件.拢发(p, { 际: 5.2 });
    if (p.dir === 'down') { for (let y = p.top + 1; y < p.top + 5 * p.k; y++) p.put(p.hx, y, p.肤[y < p.top + 3 ? 1 : 2]); return; }
    const L = Math.round(p.tall * 长), y0 = p.top + Math.round(13 * p.k);
    for (let i = 0; i < L; i++) {
      const x = p.side ? Math.round(p.hx - p.side * (p.hh - 2 + Math.min(1, i / 8))) : p.hx, y = y0 + i, 梢 = i > L - 7;
      for (let a = -1; a <= 1; a++) p.put(x + a, y, 梢 ? 绳[a === 1 ? 1 : i === L - 6 ? 4 : 3] : a === 1 ? R.hair[0] : R.hair[mod(i + a, 3) === 0 ? 3 : 1]);
      if (梢 && i > L - 6 && i < L - 2) { p.put(x - 2, y, 绳[2]); p.put(x + 2, y, 绳[1]); }
    }
  },
  // 头顶的水坛，底下垫一圈草环
  顶坛(p, { 料 = R.sogan }) {
    const 底 = Math.max(p.top, 8) + 1, 宽 = [3.6, 2.6, 4.4, 5.4, 5.8, 5.8, 5.2, 4.2];
    for (let x = p.hx - 5; x <= p.hx + 5; x++) p.put(x, 底, Math.abs(x - p.hx) > 4 ? R.straw[0] : R.straw[mod(x, 2) ? 4 : 2]);
    宽.forEach((w, i) => { const y = 底 - 8 + i; for (let x = Math.round(p.hx - w); x <= Math.round(p.hx + w); x++) { const u = (x - p.hx) / w; p.put(x, y, Math.abs(x - p.hx) > w - 0.8 ? 料[0] : i === 0 ? 料[4] : i === 1 ? 料[1] : at(料, 0.62 - u * 0.34 + (i > 2 && i < 6 && u < -0.2 && u > -0.6 ? 0.25 : 0))); } });
  },
  // —— 琉球 ——
  // 欹髻：满头黑发拢到头顶，偏右挽一个小髻（看的人在左边），横插长簪
  欹髻(p, { 簪 = GOLD, 偏 = 4 }) {
    件.拢发(p, { 际: 5.4 });
    const m = p.dir === 'down' ? -偏 : p.dir === 'up' ? 偏 : -p.side * 1, cx = p.hx + m, cy = p.top - 1, 后 = p.side < 0 ? 1 : 0; // 朝左时髻在另一侧，只露上半
    for (let y = cy - 3; y <= cy + 2 - 后; y++) for (let x = cx - 4; x <= cx + 4; x++) { const e = Math.hypot((x - cx) / 3.7, (y - cy) / 3.1); if (e <= 1) p.put(x, y, e > 0.76 ? R.hair[0] : R.hair[x + y < cx + cy - 1 ? 3 : 2]); }
    const y = cy + (后 ? 0 : 1);
    for (let a = -7; a <= 6; a++) if (Math.abs(a) > 1) { p.put(cx + a, y - (a > 3 ? 1 : 0), a === -7 || a === 6 ? hex('#f7e2a0') : 簪); }
    p.put(cx - 7, y - 1, 簪); p.put(cx - 7, y + 1, 簪); // 簪头像一朵小花
  },
  // 妇人的高髻：盘在头顶，斜插长簪
  琉髻(p, { 簪 = GOLD }) {
    件.sleek(p, {}); 顺发(p);
    const s = p.side, t = Math.max(p.top, 6), 圆 = (cx, cy, rx, ry) => { for (let y = Math.floor(cy - ry); y <= cy + ry; y++) for (let x = Math.floor(cx - rx); x <= cx + rx; x++) { const e = Math.hypot((x - cx) / (rx + 0.3), (y - cy) / (ry + 0.3)); if (e <= 1) p.put(x, y, e > 0.8 ? R.hair[0] : R.hair[y < cy - ry * 0.3 && x < cx + 1 ? 3 : x < cx + 2 ? 2 : 1]); } };
    圆(p.hx - s * 2, t + 1, 6.4, 3); 圆(p.hx - s * 2.5, t - 2, 4.6, 2.8);
    const x0 = p.hx - s * 2;
    for (let a = -9; a <= 8; a++) if (Math.abs(a) > 3) p.put(Math.round(x0 + a), t - 1 - Math.round(a * 0.2), a === -9 ? hex('#f7e2a0') : 簪);
    p.put(Math.round(x0 - 9), t, 簪); p.put(Math.round(x0 - 9), t + 2, 簪);
  },
  // 头顶的筐：身子抬高的那几帧往下压一点，不顶出格子
  顶筐(p, o) { 件.basket({ ...p, top: Math.max(p.top, 7) }, o); },
  // 孩子的头：短发齐耳，头顶扎一小撮
  小髻(p, { 绳 = REDS }) {
    件.拢发(p, { 际: 6.4 });
    const x = p.hx - p.side * 1;
    for (let b = -4; b <= 0; b++) for (let a = -2; a <= 2; a++) { if (Math.abs(a) + Math.abs(b + 2) > 3) continue; p.put(x + a, p.top + b, b === 0 ? 绳 : Math.abs(a) === 2 || b === -4 ? R.hair[0] : R.hair[2]); }
  },
  // 帕冠：扁圆平顶的布帽，前面一层层斜叠
  帕冠(p, { 料 = R.帕黄 }) {
    件.拢发(p, { 际: 6.4 });
    const y0 = p.top - 3, y1 = p.top + Math.round(4.8 * p.k), n = y1 - y0;
    for (let y = p.top; y <= y1; y++) for (let x = 0; x < W0; x++) p.wipe(x, y);
    for (let y = y0; y <= y1; y++) {
      const i = y - y0, w = (p.hh + 0.4) * [0.62, 0.86, 0.97, 1][Math.min(3, i)] * (1 - Math.max(0, i - 4) * 0.018);
      for (let x = Math.round(p.hx - w); x <= Math.round(p.hx + w); x++) {
        const d = x - p.hx, u = d / w, 顶 = i < 3 && Math.abs(d) < (p.hh - 1.6) * [0.62, 0.86, 0.7][i];
        const 斜 = p.side ? d * p.side * 0.3 : p.dir === 'down' ? -Math.abs(d) * 0.36 : 0;
        p.put(x, y, Math.abs(d) > w - 0.8 || i === 0 || i === n ? 料[0] : 顶 ? at(料, 0.95 - (u + 1) * 0.05) : at(料, 0.7 - u * 0.16 - (mod(i + 斜, 3) === 0 ? 0.36 : 0)));
      }
    }
  },
  // 腰带系在前面，打一个大结，两头垂下来
  前结(p, { 料, 花纹, 高 = 4, 长 = 9 }) {
    const w = (p.side ? 5.4 : 7) * p.k, 手 = 手们(p), 色 = (x, y, v) => at(花纹 ? 花纹(x - p.hx, y - p.top) : 料, v);
    for (let y = p.yw - 高; y < p.yw; y++) for (let x = Math.round(p.hx - w); x <= Math.round(p.hx + w); x++) if (p.cur(x, y) && !手.some((q) => q.点.has(y * W0 + x))) p.put(x, y, y === p.yw - 1 ? 料[0] : 色(x, y, 0.78 - ((x - p.hx) / w) * 0.14));
    if (p.dir === 'up') return;
    const x0 = p.side ? p.hx + p.side * 5 : p.hx, y0 = p.yw - 高 - 1;
    for (let b = 0; b < 6; b++) for (let a = -4; a <= 4; a++) { if (p.side && Math.abs(a) > 2) continue; if (Math.abs(a) === 4 && (b === 0 || b === 5)) continue; const 边 = b === 0 || b === 5 || Math.abs(a) === (p.side ? 2 : 4); p.put(x0 + a, y0 + b, Math.abs(a) < 1 ? 料[1] : 边 ? 料[0] : 色(x0 + a, y0 + b, 0.9 - a * 0.04)); }
    for (let i = 0; i < 长; i++) for (const [m, q] of p.side ? [[-1, 0]] : [[-3, 0], [1, 2]]) { if (i >= 长 - q) continue; for (let j = 0; j < 3; j++) p.put(x0 + m + j, y0 + 6 + i, j === 2 || i === 长 - q - 1 ? 料[0] : 色(x0 + m + j, y0 + 6 + i, 0.82 - j * 0.16)); }
  },
  // 宽领缘：两道领子在胸前交叠
  宽领(p, { 料 = R.linen, 里 = R.韩白 }) {
    if (p.dir !== 'down') { for (let x = p.hx - 5; x <= p.hx + 5; x++) for (let j = 0; j < 2; j++) if (p.cur(x, p.yh + j)) p.put(x, p.yh + j, at(料, j ? 0.35 : 0.75)); return; }
    for (let i = 0; i < 11 * p.k; i++) { const w = Math.max(-2, 5 - i * 0.6); for (const s of [1, -1]) { if (s > 0 && i > 8) continue; const x = Math.round(p.hx + s * w), y = p.yh + i; p.put(x, y, 料[1]); p.put(x - s, y, 料[3]); p.put(x - s * 2, y, i < 6 ? 里[4] : 料[3]); } }
  },
});
// 釜山、江华这些地方的朝鲜人
const 袍 = (料, o = {}) => [['净衣', { 料, 花纹: o.花纹, 到: 0.64 }], 裙(料, { 从: -2, 到: 0.9, 正: [7, 9.4], 侧: [5.4, 7.4], 花纹: o.花纹, ...o.裙 })];
人('kr', {
  'townsman': { 从: 'clerk', 上: R.韩白, 下: R.韩白, 肤带: R.肤浅, 鞋: R.shoe, 件: [...袍(R.韩白), ['韩领', {}], ['绦带', { 料: R.官青 }], ['阔袖', { 料: R.韩白 }], ['短须', {}], ['黑笠', {}]] },
  'townsman-2': { 从: 'townsman', 上: R.韩青, 下: R.韩青, 肤带: R.肤浅, 鞋: R.clog, 件: [...袍(R.韩青), ['韩领', { 料: R.韩白 }], ['绦带', { 料: R.wine }], ['阔袖', { 料: R.韩青 }], ['黑笠', { 檐: 13.5 }]] },
  'townsman-3': { 从: 'clerk', 上: R.韩米, 下: R.韩米, 肤带: R.肤浅, 鞋: R.clog, 件: [...袍(R.韩米), ['韩领', { 料: R.sogan }], ['绦带', { 料: R.sogan }], ['阔袖', { 料: R.韩米 }], ['短须', { 料: R.grey, 长: 3 }], ['黑笠', {}]] },
  'porter': { 从: 'stevedore-2', 上: R.韩白, 下: R.韩白, 肤带: R.肤琉, 鞋: R.straw, 件: [['净衣', { 料: R.韩白 }], ['净腿', { 料: R.韩白, 鼓: true }], ['扎腿', { 带: R.sogan }], ['韩领', { 料: R.韩米 }], ['衣带', { 料: R.韩米, 长: 8 }], ['上髻'], ['headband', { 料: R.韩白 }], ['背架']] },
  'porter-2': { 从: 'stevedore', 上: R.韩米, 下: R.韩白, 肤带: R.肤琉, 鞋: R.straw, 件: [['净衣', { 料: R.韩米 }], ['净腿', { 料: R.韩白, 鼓: true }], ['扎腿', { 带: R.indigo }], ['韩领', { 料: R.sogan }], ['衣带', { 料: R.sogan, 长: 8 }], ['上髻'], ['headband', { 料: R.faded }], ['背架']] },
  'sailor': { 从: 'stevedore-3', 上: R.韩青, 下: R.韩米, 肤带: R.肤琉, 鞋: R.straw, 件: [['净衣', { 料: R.韩青 }], ['净腿', { 料: R.韩米, 鼓: true }], ['扎腿', { 料: R.韩米, 带: R.slate, 在: 0.8 }], ['韩领', { 料: R.韩白 }], ['衣带', { 料: R.韩白, 长: 8 }], ['圆笠', { 带: R.sogan }]] },
  'sailor-2': { 从: 'stevedore', 上: R.韩白, 下: R.faded, 肤带: R.肤琉, 鞋: R.straw, 件: [['净衣', { 料: R.韩白 }], ['净腿', { 料: R.faded, 鼓: true }], ['扎腿', { 料: R.faded, 带: R.sogan, 在: 0.8 }], ['韩领', { 料: R.faded }], ['衣带', { 料: R.faded, 长: 8 }], ['圆笠', { 带: R.sogan }]] },
  'vendor': { 从: 'stevedore-2', 上: R.韩白, 下: R.韩米, 肤带: R.肤琉, 鞋: R.straw, 件: [['净衣', { 料: R.韩白, 到: 0.66 }], ['净腿', { 料: R.韩米, 从: 0.64, 鼓: true }], ['扎腿', { 带: R.slate }], ['韩领', {}], ['衣带', { 料: R.韩青, 长: 9 }], ['包袱', { 料: R.slate }], ['圆笠', { 球: true, 箍: R.black, 带: R.sogan }]] },
  'vendor-2': { 从: 'stevedore', 上: R.韩米, 下: R.韩白, 肤带: R.肤琉, 鞋: R.straw, 件: [['净衣', { 料: R.韩米, 到: 0.66 }], ['净腿', { 料: R.韩白, 从: 0.64, 鼓: true }], ['扎腿', { 带: R.wine }], ['韩领', { 料: R.sogan }], ['衣带', { 料: R.sogan, 长: 9 }], ['包袱', { 料: R.jade }], ['圆笠', { 球: true, 箍: R.black, 带: R.sogan }]] },
  'woman': { 从: 'townswoman', 上: R.韩白, 下: R.韩青, 腰: 0.5, 肤带: R.肤浅, 鞋: R.linen, 件: [['净衣', { 料: R.韩白, 到: 0.49 }], ['裙头', { 料: R.韩青 }], ['阔袖', { 料: R.韩白, 宽: 3.4, 垂: 2 }], ['韩领', { 料: R.wine }], ['衣带', { 料: R.wine, 长: 13 }], ['后髻', {}]] },
  'woman-2': { 从: 'townswoman-2', 上: R.jade, 下: R.素裙, 腰: 0.5, 肤带: R.肤浅, 鞋: R.linen, 件: [['净衣', { 料: R.jade, 到: 0.49 }], ['裙头', { 料: R.素裙 }], ['阔袖', { 料: R.jade, 宽: 3.4, 垂: 2 }], ['韩领', { 料: R.韩白 }], ['衣带', { 料: R.韩白, 长: 13 }], ['后髻', {}], ['顶坛', {}]] },
  'woman-3': { 从: 'townswoman-3', 上: R.韩米, 下: R.indigo, 腰: 0.5, 肤带: R.肤浅, 鞋: R.linen, 件: [['净衣', { 料: R.韩米, 到: 0.49 }], ['裙头', { 料: R.indigo }], ['阔袖', { 料: R.韩米, 宽: 3.4, 垂: 2 }], ['韩领', { 料: R.indigo }], ['衣带', { 料: R.indigo, 长: 13 }], ['后髻', { 簪: R.linen[3] }]] },
  'child': { 从: 'child', 上: R.rose, 下: R.素裙, 肤带: R.肤浅, 鞋: R.linen, 件: [['净衣', { 料: R.rose }], ['净腿', { 料: R.韩白, 从: 0.66, 鼓: true }], ['阔袖', { 料: R.韩白, 花纹: 花.彩条(R.red, R.帕黄, R.jade, R.韩白, R.indigo), 宽: 3.2, 起宽: 2.4, 长: 12 }], ['韩领', { 料: R.韩白 }], ['衣带', { 料: R.red, 长: 9, 低: 6 }], ['独辫', {}]] },
  'child-2': { 从: 'child', 上: R.帕黄, 下: R.red, 腰: 0.52, 肤带: R.肤浅, 鞋: R.linen, 件: [['净衣', { 料: R.帕黄, 到: 0.52 }], 裙(R.red, { 从: 0, 到: 0.88, 正: [5.5, 8.5], 侧: [4.6, 7] }), ['阔袖', { 料: R.帕黄, 宽: 3, 起宽: 2.4, 长: 12 }], ['韩领', { 料: R.red }], ['衣带', { 料: R.red, 长: 9, 低: 5 }], ['独辫', {}]] },
  'official': { 从: 'clerk', 上: R.官青, 下: R.官青, 肤带: R.肤浅, 鞋: R.black, 件: [...袍(R.官青, { 裙: { 到: 0.92 } }), ['团领', { 料: R.官青 }], ['阔袖', { 料: R.官青, 宽: 5.4 }], ['短须', { 长: 3 }], ['纱帽']] },
  'official-2': { 从: 'townsman', 上: R.官红, 下: R.官红, 肤带: R.肤浅, 鞋: R.black, 件: [...袍(R.官红, { 裙: { 到: 0.88 } }), ['韩领', { 料: R.韩白 }], ['obi', { 料: R.indigo, 高: 3 }], ['阔袖', { 料: R.官红, 宽: 3.8 }], ['短须', {}], ['圆笠', { 料: R.black, 檐: 13.5, 高: 4, 半: 6.6, 箍: R.red, 羽: true, 带: R.black, 珠: R.帕黄[2] }]] },
});
// 那霸的琉球人
const 琉袍 = (料, 花纹, o = {}) => [['净衣', { 料, 花纹, 到: 0.64 }], 裙(料, { 从: -2, 到: 0.88, 正: [6.8, 8.6], 侧: [5.2, 6.8], 花纹, ...o })];
人('ry', {
  'townsman': { 从: 'clerk', 上: R.蕉黄, 下: R.蕉黄, 肤带: R.肤琉, 鞋: R.straw, 件: [...琉袍(R.蕉黄, 花.竖(R.蕉黄, R.sogan, 6, 1)), ['宽领', { 料: R.蕉黄 }], ['前结', { 料: R.brown }], ['阔袖', { 料: R.蕉黄, 花纹: 花.竖(R.蕉黄, R.sogan, 6, 1), 宽: 5 }], ['短须', {}], ['欹髻', {}]] },
  'townsman-2': { 从: 'townsman', 上: R.蕉灰, 下: R.蕉灰, 肤带: R.肤琉, 鞋: R.straw, 件: [...琉袍(R.蕉灰, 花.格(R.蕉灰, R.indigo, 6)), ['宽领', { 料: R.蕉灰 }], ['前结', { 料: R.wine }], ['阔袖', { 料: R.蕉灰, 花纹: 花.格(R.蕉灰, R.indigo, 6), 宽: 5 }], ['欹髻', { 簪: R.linen[3] }]] },
  'townsman-3': { 从: 'clerk', 上: R.sogan, 下: R.sogan, 肤带: R.肤琉, 鞋: R.straw, 件: [...琉袍(R.sogan, 花.竖(R.sogan, R.蕉黄, 5, 1)), ['宽领', { 料: R.sogan }], ['前结', { 料: R.蕉黄 }], ['阔袖', { 料: R.sogan, 花纹: 花.竖(R.sogan, R.蕉黄, 5, 1), 宽: 5 }], ['欹髻', {}]] },
  'porter': { 从: 'stevedore-2', 上: R.蕉黄, 下: R.肤琉, 肤带: R.肤琉, 赤脚: true, 件: [['净衣', { 料: R.蕉黄 }], ['净腿', {}], 裙(R.蕉黄, { 从: -1, 到: 0.72, 正: [6.8, 7.8] }), ['补摆', { 料: R.蕉黄 }], ['宽领', { 料: R.蕉黄 }], ['前结', { 料: R.indigo, 高: 3, 长: 5 }], ['欹髻', { 簪: R.sogan[3] }], ['headband', { 料: R.linen }]] },
  'porter-2': { 从: 'stevedore-3', 上: R.faded, 下: R.肤琉, 肤带: R.肤琉, 赤脚: true, 件: [['净衣', { 料: R.faded }], ['净腿', {}], 裙(R.faded, { 从: -1, 到: 0.72, 正: [6.8, 7.8] }), ['补摆', { 料: R.faded }], ['宽领', { 料: R.faded }], ['前结', { 料: R.sogan, 高: 3, 长: 5 }], ['欹髻', { 簪: R.sogan[3] }], ['headband', { 料: R.red }]] },
  'sailor': { 从: 'stevedore-3', 上: R.indigo, 下: R.肤琉, 肤带: R.肤琉, 赤脚: true, 件: [['净衣', { 料: R.indigo }], ['净腿', {}], 裙(R.indigo, { 从: -1, 到: 0.72, 正: [6.8, 7.8] }), ['补摆', { 料: R.indigo }], ['宽领', { 料: R.faded }], ['前结', { 料: R.linen, 高: 3, 长: 5 }], ['欹髻', { 簪: R.sogan[3] }], ['headband', { 料: R.帕黄 }]] },
  'sailor-2': { 从: 'stevedore', 上: R.hemp, 下: R.肤琉, 肤带: R.肤琉, 赤脚: true, 件: [['净衣', { 料: R.hemp }], ['净腿', {}], 裙(R.hemp, { 从: -1, 到: 0.72, 正: [6.8, 7.8] }), ['补摆', { 料: R.hemp }], ['宽领', { 料: R.brown }], ['前结', { 料: R.red, 高: 3, 长: 5 }], ['欹髻', { 簪: R.sogan[3] }], ['headband', { 料: R.indigo }]] },
  'vendor': { 从: 'townswoman-2', 上: R.蕉灰, 下: R.蕉灰, 肤带: R.肤琉, 赤脚: true, 件: [['净衣', { 料: R.蕉灰, 花纹: 花.竖(R.蕉灰, R.indigo, 5, 1) }], 裙(R.蕉灰, { 从: 1, 到: 0.9, 正: [7.4, 9.4], 侧: [5.6, 7.2], 清: true, 花纹: 花.竖(R.蕉灰, R.indigo, 5, 1) }), ['顺摆', { 料: R.蕉灰, 花纹: 花.竖(R.蕉灰, R.indigo, 5, 1) }], ['直身', { 料: R.蕉灰, 花纹: 花.竖(R.蕉灰, R.indigo, 5, 1) }], ['宽领', { 料: R.indigo }], ['阔袖', { 料: R.蕉灰, 花纹: 花.竖(R.蕉灰, R.indigo, 5, 1), 宽: 4.6, 垂: 2 }], ['琉髻', {}], ['顶筐', { 果: [R.sage, R.ochre, R.jade] }]] },
  'vendor-2': { 从: 'stevedore-2', 上: R.蕉黄, 下: R.肤琉, 头: 'douli', 肤带: R.肤琉, 赤脚: true, 件: [['净衣', { 料: R.蕉黄 }], ['净腿', {}], 裙(R.蕉黄, { 从: -1, 到: 0.74 }), ['补摆', { 料: R.蕉黄, 到: 0.72 }], ['宽领', { 料: R.sogan }], ['前结', { 料: R.indigo, 高: 3, 长: 5 }], ['拢发', {}]] },
  'woman': { 从: 'townswoman', 上: R.indigo, 下: R.indigo, 肤带: R.肤琉, 赤脚: true, 件: [['净衣', { 料: R.indigo, 花纹: 花.点(R.indigo, R.linen, 5) }], 裙(R.indigo, { 从: 1, 到: 0.9, 正: [7.4, 9.4], 侧: [5.6, 7.2], 清: true, 花纹: 花.点(R.indigo, R.linen, 5) }), ['顺摆', { 料: R.indigo, 花纹: 花.点(R.indigo, R.linen, 5) }], ['直身', { 料: R.indigo, 花纹: 花.点(R.indigo, R.linen, 5) }], ['宽领', { 料: R.indigo }], ['阔袖', { 料: R.indigo, 花纹: 花.点(R.indigo, R.linen, 5), 宽: 5.2, 垂: 2 }], ['琉髻', {}]] },
  'woman-2': { 从: 'townswoman-3', 上: R.蕉黄, 下: R.蕉黄, 肤带: R.肤琉, 赤脚: true, 件: [['净衣', { 料: R.蕉黄, 花纹: 花.横(R.蕉黄, R.sogan, 7, 1) }], 裙(R.蕉黄, { 从: 1, 到: 0.9, 正: [7.4, 9.4], 侧: [5.6, 7.2], 清: true, 花纹: 花.横(R.蕉黄, R.sogan, 7, 1) }), ['顺摆', { 料: R.蕉黄, 花纹: 花.横(R.蕉黄, R.sogan, 7, 1) }], ['直身', { 料: R.蕉黄, 花纹: 花.横(R.蕉黄, R.sogan, 7, 1) }], ['宽领', { 料: R.sogan }], ['阔袖', { 料: R.蕉黄, 花纹: 花.横(R.蕉黄, R.sogan, 7, 1), 宽: 5.2, 垂: 2 }], ['琉髻', {}], ['顶筐', { 果: [R.linen, R.indigo, R.rose] }]] },
  'woman-3': { 从: 'townswoman-2', 上: R.帕黄, 下: R.帕黄, 肤带: R.肤琉, 鞋: R.straw, 件: [['净衣', { 料: R.帕黄, 花纹: 花.点(R.帕黄, R.red, 4) }], 裙(R.帕黄, { 从: 1, 到: 0.9, 正: [7.4, 9.4], 侧: [5.6, 7.2], 清: true, 花纹: 花.点(R.帕黄, R.red, 4) }), ['顺摆', { 料: R.帕黄, 花纹: 花.点(R.帕黄, R.red, 4) }], ['直身', { 料: R.帕黄, 花纹: 花.点(R.帕黄, R.red, 4) }], ['宽领', { 料: R.red }], ['阔袖', { 料: R.帕黄, 花纹: 花.点(R.帕黄, R.red, 4), 宽: 5.2, 垂: 2 }], ['琉髻', {}]] },
  'child': { 从: 'child', 上: R.rose, 下: R.rose, 肤带: R.肤琉, 赤脚: true, 件: [['净衣', { 料: R.rose, 花纹: 花.点(R.rose, R.cream, 4) }], ['净腿', {}], 裙(R.rose, { 从: -1, 到: 0.8, 正: [5.5, 6.8], 侧: [4.5, 5.6], 花纹: 花.点(R.rose, R.cream, 4) }), ['宽领', { 料: R.cream }], ['前结', { 料: R.indigo, 高: 3, 长: 5 }], ['小髻', {}]] },
  'child-2': { 从: 'child', 上: R.蕉黄, 下: R.蕉黄, 肤带: R.肤琉, 赤脚: true, 件: [['净衣', { 料: R.蕉黄, 花纹: 花.格(R.蕉黄, R.sogan, 4) }], ['净腿', {}], 裙(R.蕉黄, { 从: -1, 到: 0.8, 正: [5.5, 6.8], 侧: [4.5, 5.6], 花纹: 花.格(R.蕉黄, R.sogan, 4) }), ['宽领', { 料: R.sogan }], ['前结', { 料: R.red, 高: 3, 长: 5 }], ['小髻', {}]] },
  'official': { 从: 'clerk', 上: R.官青, 下: R.官青, 肤带: R.肤琉, 鞋: R.linen, 件: [...琉袍(R.官青, undefined, { 到: 0.9, 正: [7, 9.4], 侧: [5.4, 7.4] }), ['宽领', { 料: R.官青 }], ['前结', { 料: R.ochre, 花纹: 花.格(R.ochre, R.red, 3), 高: 5, 长: 11 }], ['阔袖', { 料: R.官青, 宽: 5.6 }], ['短须', { 长: 3 }], ['帕冠', {}]] },
  'official-2': { 从: 'townsman', 上: R.teal, 下: R.teal, 肤带: R.肤琉, 鞋: R.linen, 件: [...琉袍(R.teal, undefined, { 到: 0.9, 正: [7, 9.4], 侧: [5.4, 7.4] }), ['宽领', { 料: R.teal }], ['前结', { 料: R.帕黄, 花纹: 花.点(R.帕黄, R.red, 3), 高: 5, 长: 11 }], ['阔袖', { 料: R.teal, 宽: 5.6 }], ['短须', { 料: R.grey, 长: 4 }], ['帕冠', { 料: R.帕紫 }]] },
});
for (const [名, 装] of Object.entries(样)) if (/^(kr|ry)-/.test(名)) 装.件.push(['补洞']);

// ---- 东非、安第斯、北美东岸、好望角、望加锡、澳洲北岸、埃及和突尼斯。1700 年前后的穿着凭一般知识画，没有逐件查出处 ----
Object.assign(R, {
  肤夜: ramp('#1f120d', '#40271b', '#5e3b29', '#7b5038', '#996a4c'),
  肤赭: ramp('#43241a', '#6f4330', '#9a6146', '#bb805d', '#d39f7a'),
  肤蜜: ramp('#472b18', '#714a2d', '#987044', '#b68b5e', '#cfa77b'),
  鹿皮: ramp('#3a2412', '#77522d', '#a47a48', '#c69f69', '#dfc18f'),
  皮褐: ramp('#22130b', '#4a2d1c', '#6d482e', '#8f6644', '#ae8660'),
  羊毛: ramp('#6b5b43', '#a99879', '#d0c1a2', '#e7dbc0', '#f6efdc'),
  玄绸: ramp('#07070a', '#14151b', '#22242d', '#3a3d4a', '#626878'),
  毯红: ramp('#2c0a0d', '#611a1c', '#922a28', '#b6433a', '#d2695b'),
  毯蓝: ramp('#0f1829', '#1d3050', '#2f4c77', '#476a98', '#7090b7'),
  靛衫: ramp('#121d33', '#213a62', '#34588b', '#5079ad', '#80a1c8'),
  素红: ramp('#320c0a', '#6e2018', '#a53a28', '#c65a40', '#dd8063'),
  铜色: ramp('#4a1f0c', '#8c4419', '#c26a2c', '#e39650', '#f6c388'),
});
Object.assign(花, {
  // 安第斯织锦：素地上隔几格织一组细竖条
  织条: (a, b, c, n = 10) => (x) => { const m = mod(x, n); return m === 4 || m === 6 ? b : m === 5 ? c : a; },
  // 印度来的印花布：一朵一朵的小花，隔行错开
  印花: (a, b, c, n = 7) => (x, y) => { const u = mod(x + (mod(Math.floor(y / n), 2) ? n >> 1 : 0), n) - 3, v = mod(y, n) - 3, e = Math.abs(u) + Math.abs(v); return e === 0 ? c : e === 1 ? b : a; },
  // 望加锡大格子：宽条套细线
  大格: (a, b, c, n = 9) => (x, y) => { const u = mod(x + 4, n), v = mod(y, n); return u === 0 || v === 0 ? c : u < 4 !== v < 4 ? b : a; },
});
const 在手上 = (手, x, y) => 手.some((q) => q.点.has(y * W0 + x));
// 顺着一串点画一条有粗细的胳膊：先描一圈深边，再上色
const 画臂 = (p, 点, 粗, 色, 边) => {
  const 格 = new Map();
  点.forEach(([a, b], n) => { for (let y = Math.floor(b - 粗 - 1); y <= b + 粗 + 1; y++) for (let x = Math.floor(a - 粗 - 1); x <= a + 粗 + 1; x++) { const e = Math.hypot(x - a, y - b) / 粗, 旧 = 格.get(y * W0 + x); if (e < 1.38 && (!旧 || e < 旧.e)) 格.set(y * W0 + x, { x, y, e, u: (x - a) / 粗, t: n / 点.length }); } });
  for (const g of 格.values()) if (g.e > 1 && p.cur(g.x, g.y)) p.put(g.x, g.y, 边(g.t));
  for (const g of 格.values()) if (g.e <= 1) p.put(g.x, g.y, 色(g.t, g.u));
};
const 弯 = (A, B, C) => Array.from({ length: 25 }, (_, i) => { const t = i / 24, s = 1 - t; return [s * s * A[0] + 2 * s * t * B[0] + t * t * C[0], s * s * A[1] + 2 * s * t * B[1] + t * t * C[1]]; });
// 折线：[[y, 半宽], …] 中间按直线补
const 折 = (表) => (y) => { if (y <= 表[0][0]) return 表[0][1]; for (let i = 1; i < 表.length; i++) if (y <= 表[i][0]) { const [a, u] = 表[i - 1], [b, v] = 表[i]; return u + ((v - u) * (y - a)) / Math.max(1, b - a); } return 表[表.length - 1][1]; };
Object.assign(件, {
  // —— 手臂 ——
  // 侧面近身的那条胳膊：短袖或光臂，从肩头画到手，免得衣服盖掉胳膊只剩一只手
  侧臂(p, { 袖, 花纹, 袖到 = 0.5, 粗 = 2.2 } = {}) {
    if (!p.side) return;
    const q = 手们(p)[0], s = p.side, A = [p.hx - s * 0.6, p.yh + 4.5 * p.k], C = [q.cx, (q.上 + q.下) / 2 - 0.5], B = [(A[0] + C[0]) / 2 - s * (Math.abs(C[0] - A[0]) < 5 ? 3 : 1), (A[1] + C[1]) / 2 + 2];
    画臂(p, 弯(A, B, C), 粗 * p.k, (t, u) => (袖 && t < 袖到 ? at(花纹 ? 花纹(Math.round(u * 粗), Math.round(t * 20)) : 袖, 0.78 - u * 0.2) : at(p.肤, 0.68 - u * 0.2)), (t) => (袖 && t < 袖到 ? 袖[0] : p.肤[0]));
    for (const 号 of q.点) { const x = 号 % W0, y = (号 - x) / W0; p.put(x, y, at(p.肤, Math.max(0.34, Math.min(0.86, 0.2 + lum(p.get(x, y)) * 0.95)))); }
  },
  // 短袖：袖口往下的胳膊露出来（侧面露的是远处那条，近处那条归“侧臂”画）
  露臂(p, { 从 = 8, 内 = 7.4 } = {}) {
    const 手 = 手们(p), y0 = p.yh + Math.round(从 * p.k);
    for (let y = y0; y < p.top + p.tall * 0.66; y++) for (let x = 0; x < W0; x++) {
      const c = p.get(x, y); if (!c || !p.cur(x, y) || Math.abs(x - p.hx) < (p.side ? 内 + 0.6 : 内) * p.k || 在手上(手, x, y) || lum(c) < 0.1) continue;
      p.put(x, y, y === y0 ? p.肤[0] : at(p.肤, 0.66 - ((x - p.hx) / 12) * 0.12 + (Math.min(0.7, lum(c)) - 0.4) * 0.2));
    }
  },
  // 露着的胳膊上剩下的衣服色点（底图的暗点被染亮了）改回肤色
  净点(p, { 料 }) {
    const 衣 = new Set(细带(料).map((c) => c.join())), y0 = p.yh + Math.round(8 * p.k) + 1, y1 = p.top + p.tall * 0.72, w = (p.side ? 7.8 : 7.3) * p.k;
    for (let y = y0; y < y1; y++) for (let x = 0; x < W0; x++) { const c = p.cur(x, y); if (c && Math.abs(x - p.hx) >= w && 衣.has(c.join())) p.put(x, y, !p.cur(x - 1, y) || !p.cur(x + 1, y) || !p.cur(x, y + 1) ? p.肤[0] : at(p.肤, 0.5)); }
  },
  // 侧面摆出去的拳头，里头空着的衣服色填成肤色
  净拳(p, { 料 }) {
    if (!p.side) return; const 衣 = new Set(细带(料).map((c) => c.join()));
    for (const q of 手们(p)) {
      if (Math.abs(q.cx - p.hx) < 8 * p.k || !q.点.size) continue;
      const xs = [...q.点].map((n) => n % W0), ys = [...q.点].map((n) => Math.floor(n / W0));
      for (let y = Math.min(...ys); y <= Math.max(...ys); y++) for (let x = Math.min(...xs); x <= Math.max(...xs); x++) { const c = p.cur(x, y); if (c && 衣.has(c.join())) p.put(x, y, at(p.肤, 0.56)); }
    }
  },
  // 光着的上身：一层净的肤色，胸口和脊梁各带一点影子
  光膛(p) {
    件.净衣(p, { 料: p.肤, 到: 0.62 });
    if (p.dir === 'down') { for (const s of [-1, 1]) for (let i = 2; i < 6; i++) if (p.cur(p.hx + s * i, p.yh + 8)) p.put(p.hx + s * i, p.yh + 8 - (i > 4 ? 1 : 0), at(p.肤, 0.36)); for (let y = p.yh + 5; y < p.yw - 4; y++) if (y % 3) p.put(p.hx, y, at(p.肤, 0.46)); }
    if (p.dir === 'up') for (let y = p.yh + 4; y < p.yw - 3; y++) p.put(p.hx, y, at(p.肤, y % 3 ? 0.42 : 0.54));
  },
  // 铜镯子
  镯(p, { 料 = R.铜色 } = {}) { for (const q of 手们(p)) for (let j = 1; j < 4; j++) for (let x = Math.round(q.cx) - 3; x <= q.cx + 3; x++) if (p.cur(x, q.上 - j) && p.get(x, q.上 - j) && lum(p.cur(x, q.上 - j)) > 0.09) p.put(x, q.上 - j, j === 2 ? 料[1] : 料[mod(x, 2) ? 4 : 3]); },
  // —— 衣裳 ——
  // 长衫的领口：圆领开一道小口，沿边绣线，垂一条小穗
  衫领(p, { 料 = R.韩白, 沿 = R.素红, 长 = 9, 宽 = 1 }) {
    if (p.dir !== 'down') { for (let x = p.hx - 4; x <= p.hx + 4; x++) if (p.cur(x, p.yh)) p.put(x, p.yh, at(沿, 0.6)); return; }
    for (let x = p.hx - 4; x <= p.hx + 4; x++) { const a = Math.abs(x - p.hx), y = p.yh + (a > 3 ? 0 : a > 1 ? 1 : 2); for (let j = p.yh; j < y; j++) p.put(x, j, p.肤[2]); p.put(x, y, 沿[2]); }
    for (let i = 3; i < 长; i++) { p.put(p.hx, p.yh + i, i < 长 - 3 ? p.肤[1] : 沿[1]); for (const s of [-1, 1]) for (let j = 1; j <= 宽; j++) p.put(p.hx + s * j, p.yh + i, 沿[j === 1 ? 3 : 2]); }
    p.put(p.hx, p.yh + 长, 沿[2]);
  },
  // 敞襟的坎肩：袖子和里头的长衫都露出来
  坎肩(p, { 料, 边 = R.ochre, 到 = 0.66, 开 = 2.4, 半 = 7 }) {
    const y1 = p.top + Math.round(p.tall * 到), 手 = 手们(p);
    for (let y = p.yh + 1; y <= y1; y++) {
      const f = (y - p.yh) / (y1 - p.yh), w = Math.min(半 + f, 5 + (y - p.yh) * 0.9) * p.k, o = (开 + f * 1.4) * p.k;
      for (let x = Math.round(p.hx - w); x <= Math.round(p.hx + w); x++) {
        const d = x - p.hx, 前 = d * p.side; if (!p.cur(x, y) || 在手上(手, x, y)) continue;
        if (p.dir === 'down' ? Math.abs(d) < o : p.side ? 前 > 3 * p.k || 前 < -5.6 * p.k : false) continue;
        const 沿 = p.dir === 'down' ? Math.abs(d) < o + 1 : p.side ? 前 > 2 * p.k : false;
        p.put(x, y, y === y1 ? 料[0] : 沿 ? at(边, 0.72) : y === y1 - 1 ? at(边, 0.5) : at(料, 0.62 - (d / w) * 0.18 - (mod(d, 5) === 0 ? 0.14 : 0)));
      }
    }
  },
  // 搭在左肩的一幅布，前后都垂下来
  搭肩(p, { 料, 花纹, 长 = 17 }) {
    const h = Math.round(长 * p.k), 色 = (x, y, l, r, i, n) => { if (p.cur(x, y)) p.put(x, y, x === l || x === r || i === n ? 料[0] : i === n - 1 ? 料[mod(x, 2) ? 4 : 2] : at(花纹 ? 花纹(x - l, i) : 料, 0.88 - ((x - l) / (r - l)) * 0.26 - (x - l === 3 ? 0.12 : 0))); };
    const 片 = (l, r, y0, n, 斜) => { for (let x = l; x <= r; x++) { const 起 = y0 + Math.round(斜 * (x - l)); for (let i = 0; i <= n; i++) if (起 + i <= y0 + n) 色(x, 起 + i, l, r, i ? 起 + i - y0 : 0, n); } };
    if (p.dir === 'down') 片(p.hx + 3, p.hx + 9, p.yh - 1, h, 0.34); else if (p.dir === 'up') { for (let x = p.hx - 9; x <= p.hx - 3; x++) { const 起 = p.yh - 1 + Math.round((p.hx - 3 - x) * 0.34); for (let y = 起; y <= p.yh + h - 3; y++) 色(x, y, p.hx - 9, p.hx - 3, y - p.yh + 1, h - 2); } }
    else if (p.dir === 'left') { 片(p.hx - 4, p.hx, p.yh - 1, h - 4, 0); 片(p.hx, p.hx + 4, p.yh - 1, h - 6, 0.2); } else 片(p.hx, p.hx + 4, p.yh - 1, 5, 0.3);
  },
  // 从头上罩到肩肘的一幅布：脸露出来，花布的边也看得见
  罩布(p, { 料, 花纹, 边, 到 = 12, 宽 = 1.2, 高 = 1 }) {
    const y1 = p.yh + Math.round(到 * p.k), 手 = 手们(p), 边色 = 边 ?? 料, 半 = 折([[p.yh - 7, p.hh + 宽], [p.yh - 1, p.hh + (p.dir === 'down' ? 宽 : 宽 - 1.4)], [p.yh + 6 * p.k, (p.side ? 7.2 : 11.6) * p.k], [y1, (p.side ? 7.8 : 12.4) * p.k]]);
    for (let y = p.top - 高; y <= y1; y++) {
      const i = y - p.top + 高, w = i < 9 * p.k ? (p.hh + 宽) * Math.sqrt(Math.max(0.1, 1 - Math.max(0, 1 - (i + 0.8) / (8 * p.k)) ** 2.3)) : 半(y);
      const l = Math.round(p.hx - w), r = Math.round(p.hx + w);
      for (let x = l; x <= r; x++) {
        const d = x - p.hx, 前 = d * p.side;
        const 空 = (z) => (p.dir === 'down' ? (y > p.top + 5.6 * p.k && y <= p.yh ? Math.abs(d) < p.hh * 0.7 + z : y > p.yh && Math.abs(d) < 1.6 + (y - p.yh) * 0.42 + z) : p.side ? (y > p.top + 5.6 * p.k && y <= p.yh ? 前 > p.hh * 0.14 - z : y > p.yh && 前 > 3.6 - (y - p.yh) * 0.32 - z) : false);
        if (空(0) || 在手上(手, x, y) || (y > p.yh + 7 * p.k && !p.get(x, y) && !p.cur(x, y))) continue;
        const u = d / Math.max(1, w);
        p.put(x, y, x === l || x === r || i === 0 ? 料[0] : y === y1 ? 边色[1] : 空(1.1) || y >= y1 - 2 ? at(边色, 0.72 - u * 0.12) : at(花纹 ? 花纹(d, y - p.top) : 料, 0.78 - u * 0.2 - (mod(Math.abs(d) + (y >> 2), 6) === 0 && i > 7 ? 0.14 : 0) - (p.dir !== 'down' && Math.abs(y - p.yh) < 2 ? 0.12 : 0)));
      }
    }
  },
  // —— 头 ——
  // 贴头的圆筒小帽：斯瓦希里白绣帽、突尼斯红帽。绣 = 帽上的花，穗 = 顶上垂到脑后的缨
  圆帽(p, { 料 = R.韩白, 高 = 1, 深 = 5, 绣, 穗, 收 = 0.88 }) {
    const y0 = p.top - 高, y1 = p.top + Math.round(深 * p.k), w = p.hh - 0.1;
    for (let y = p.top; y <= y1; y++) for (let x = 0; x < W0; x++) if (Math.abs(x - p.hx) > w) p.wipe(x, y);
    for (let y = y0; y <= y1; y++) {
      const i = y - y0, h = w * (i === 0 ? 收 - 0.12 : i === 1 ? 收 : i === 2 ? (收 + 1) / 2 : 1), l = Math.round(p.hx - h), r = Math.round(p.hx + h);
      for (let x = l; x <= r; x++) { const u = (x - p.hx) / h; p.put(x, y, x === l || x === r || i === 0 ? 料[0] : i === 1 ? at(料, 0.95 - (u + 1) * 0.06) : y === y1 ? 料[1] : 绣 && i > 2 && y < y1 - 1 && mod(x - p.hx + (i & 1) * 2, 4) === 0 ? 绣[3] : at(料, 0.84 - (u + 1) * 0.15)); }
    }
    if (!穗) return;
    if (p.dir === 'down') { for (let i = 0; i < 9; i++) for (let j = 0; j < 2; j++) p.put(p.hx + Math.min(Math.round(w) - 1, 3 + i * 2) + j, y0 + 1 + Math.max(0, i - 1), 穗[j ? 1 : 3]); }
    else { const x0 = p.side ? p.hx - p.side * Math.round(w - 1) : p.hx, n = p.side ? 13 : 12; for (let i = 0; i < n; i++) for (let j = -1; j <= 1; j++) if (i > 4 || j === 0 || p.side) p.put(x0 + j, y0 + 1 + i, i === n - 1 && j ? 穗[0] : 穗[j < 0 ? 3 : j === 0 ? 2 : 1]); }
  },
  // 贴头的短卷发，后颈露出来
  短发(p, { 料 = R.hair, 界: 界0 } = {}) {
    件.crop(p, { 料 }); const 色 = new Set(料.map((c) => c.join())), 界 = 界0 ?? (p.童 ? 14.6 : 16.2);
    for (let y = p.top; y < p.yh + 1; y++) for (let x = 0; x < W0; x++) {
      const c = p.cur(x, y); if (!c || p.眼(x, y)) continue;
      const d = x - p.hx, i = (y - p.top) / p.k, a = Math.abs(d), 前 = d * p.side, 是发 = 色.has(c.join()), n = mod(x * 5 + y * 3, 7);
      if (p.dir === 'up' && i > 界) { if (a > 4.6 * p.k) p.wipe(x, y); else p.put(x, y, a > 3.6 * p.k ? 料[0] : at(p.肤, i < 界 + 1.3 ? 0.24 : 0.4)); }
      else if (p.side && i > 界 - 1 && 前 < 1 && (是发 || 前 < -3)) { if (前 < -4.6) p.wipe(x, y); else p.put(x, y, 前 < -3.6 ? 料[0] : at(p.肤, 0.26)); }
      else if (是发 && c.join() !== 料[0].join()) p.put(x, y, 料[d - p.side * 2 + i * 0.7 < 3 && i < 10 ? (n < 2 ? 3 : n < 5 ? 2 : 1) : n < 2 ? 2 : 1]);
    }
  },
  // —— 收拾 ——
  // 底图外套的下摆比袍子宽，手以下、袍边以外的零碎擦掉。料 = 袍子的料（认它的描边色）
  清摆(p, { 料, 到 = 0.9 }) {
    const y0 = Math.max(p.yw - 2, ...手们(p).map((q) => q.下 + 1)), y1 = Math.min(p.top + Math.round(p.tall * 到), p.bot - Math.round(5.2 * p.k)), 边 = 料[0].join();
    for (let y = y0; y <= y1; y++) for (const s of [-1, 1]) { let x = p.hx + s * 2; while (x > 0 && x < W0 && p.cur(x, y) && p.cur(x, y).join() !== 边) x += s; for (x += s; x >= 0 && x < W0; x += s) if (p.cur(x, y)) p.wipe(x, y); }
  },
  // 擦白边的时候手腕上擦出来的小洞，补回去
  补腕(p, { 料 = p.肤 } = {}) {
    for (let 遍 = 0; 遍 < 2; 遍++) for (let y = p.yh + 6; y < p.top + p.tall * 0.7; y++) for (let x = 0; x < W0; x++) {
      if (!p.get(x, y) || p.cur(x, y) || !手们(p).some((q) => Math.abs(x - q.cx) <= 5 && y <= q.上 + 2)) continue; let n = 0; for (let v = -1; v <= 1; v++) for (let u = -1; u <= 1; u++) if ((u || v) && p.cur(x + u, y + v)) n++;
      if (n > 3) p.put(x, y, at(料, 0.5));
    }
    const 有 = (x, y, m) => { for (let i = 1; i < 6; i++) if (p.cur(x, y + m * i)) return true; return false; };
    for (const q of 手们(p)) for (let x = Math.round(q.cx - 4); x <= q.cx + 4; x++) for (let y = q.上 - 5; y <= q.上 + 2; y++) if (Math.abs(x - p.hx) > 7 * p.k && !p.cur(x, y) && 有(x, y, -1) && 有(x, y, 1)) p.put(x, y, Math.abs(x - q.cx) > 2.6 ? 料[0] : at(料, 0.56));
  },
  // 和身子不连着的零碎擦掉（脚边的不动，抬起的脚本来就可能分开）
  扫尘(p) {
    const 见 = new Set();
    for (let y = 0; y < p.bot - 9; y++) for (let x = 0; x < W0; x++) {
      if (见.has(y * W0 + x) || !p.cur(x, y)) continue;
      const 队 = [[x, y]], 块 = []; 见.add(y * W0 + x);
      while (队.length) { const [a, b] = 队.pop(); 块.push([a, b]); for (const [u, v] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const m = a + u, n = b + v; if (m < 0 || n < 0 || m >= W0 || 见.has(n * W0 + m) || !p.cur(m, n)) continue; 见.add(n * W0 + m); 队.push([m, n]); } }
      if (块.length < 12) for (const [a, b] of 块) p.wipe(a, b);
    }
  },
  // 衣服最外一圈没有深边的地方补上，免得边上黑一段白一段
  勾边(p) {
    const 点 = [];
    for (let y = p.yh + 1; y < p.bot; y++) for (let x = 0; x < W0; x++) { const c = p.cur(x, y); if (c && lum(c) > 0.17 && (!p.cur(x - 1, y) || !p.cur(x + 1, y) || !p.cur(x, y + 1))) 点.push([x, y, mix(c, [10, 8, 9], 0.72)]); }
    for (const [x, y, c] of 点) p.put(x, y, c);
  },
  // 妇人的短卷发：两鬓、脑后的长头发收掉，脸和脖子露干净。下 = 头上已经包了巾，只收底下的
  女短发(p, { 下 } = {}) {
    if (!下) { 件.sleek(p); 件.短发(p, { 界: 99 }); }
    const k = p.k, 脸 = 折([[p.top + 11.4 * k, 6.6 * k], [p.top + 13 * k, 6 * k], [p.top + 14.6 * k, 5 * k], [p.top + 16.2 * k, 3.6 * k], [p.yh, 3.4 * k]]);
    for (let y = p.top + Math.round((p.side ? 6 : 9.5) * k); y <= p.yh; y++) for (let x = 0; x < W0; x++) {
      const c = p.cur(x, y), d = x - p.hx, a = Math.abs(d), i = (y - p.top) / k, 前 = d * p.side, 颈 = i > 16;
      if (p.dir === 'down') {
        const w = i > 11.4 ? 脸(y) : 99; if (y === p.yh && a > 3.4 * k) continue;
        if (a > w) { if (c) p.wipe(x, y); } else if (a > w - 1) p.put(x, y, p.肤[0]); else if (颈) p.put(x, y, at(p.肤, i < 17.4 ? 0.26 : 0.46)); else if (i > 13.9 && (!c || lum(c) > 0.7 || (a > 2.6 && lum(c) < 0.16))) p.put(x, y, p.肤[a > 3.6 ? 2 : 3]);
      } else if (p.dir === 'up') {
        if (i > 13.6 && y < p.yh) { if (a > 4 * k) { if (c) p.wipe(x, y); } else p.put(x, y, a > 3 * k ? p.肤[0] : at(p.肤, i < 15 ? 0.22 : 0.4)); } else if (i > 12.4 && c && a > 7 * k) p.wipe(x, y);
      } else if (!下 && i <= 12.8 && 前 < -1 && 前 > -12) {
        const 后 = p.hh * Math.sqrt(Math.max(0, 1 - ((i - 7.4) / 8.4) ** 2)); if (前 < -后 - 0.3) { if (c) p.wipe(x, y); } else if (前 < -后 + 0.7) p.put(x, y, R.hair[0]); else if (!c) p.put(x, y, R.hair[mod(x * 5 + y * 3, 7) < 2 ? 2 : 1]);
      } else if (i > 12.8 && 前 < 1.6 && c && !p.眼(x, y) && y < p.yh) {
        if (前 < -4.4 * k) p.wipe(x, y); else if (前 < -3.4 * k) p.put(x, y, p.肤[0]); else if (!isSkin(c) || lum(c) < 0.2) p.put(x, y, at(p.肤, i < 14.4 ? 0.2 : 0.38));
      }
    }
  },
  // 一整圈的腰带：不管原来的手，画在胳膊前头
  腰带(p, { 料, 高 = 3 }) {
    const w = (p.side ? 5.4 : 6.8) * p.k, 手 = 手们(p);
    for (let y = p.yw - 高; y < p.yw; y++) for (let x = Math.round(p.hx - w); x <= Math.round(p.hx + w); x++) if (p.cur(x, y) && !在手上(手, x, y)) p.put(x, y, at(料, 0.82 - (y - p.yw + 高) * (0.3 / 高) - (x - p.hx) * 0.02));
  },
  // 原来的手不要了：身上的照旁边的布补，身外的擦掉
  抹手(p, 手, 布) {
    for (const q of 手) {
      const 点 = new Set(q.点); for (const 号 of q.点) for (const z of [号 - 1, 号 + 1, 号 + W0, 号 - W0, 号 - 1 - W0, 号 + 1 - W0, 号 - 1 + W0, 号 + 1 + W0]) { const c = p.cur(z % W0, Math.floor(z / W0)); if (c && lum(c) < 0.13) 点.add(z); }
      for (const 号 of 点) { const x = 号 % W0, y = (号 - x) / W0, s = Math.sign(x - p.hx) || 1; let c = 布 && y >= p.yw - 1 && Math.abs(x - p.hx) < 5.6 * p.k ? at(布(x - p.hx, y - p.top), 0.68) : null; if (!c && Math.abs(x - p.hx) < 7 * p.k) for (let n = 1; n < 12 && !c; n++) for (const z of [x - s * n, x + s * n]) { const e = p.cur(z, y); if (!c && e && !点.has(y * W0 + z) && Math.abs(z - p.hx) < 7 * p.k && lum(e) > 0.09) c = e; } if (c) p.put(x, y, c); else if (p.cur(x, y)) p.wipe(x, y); }
    }
  },
  // 绕头一圈的发带，不留穗
  发带(p, { 料 }) { for (let j = 0; j < 3; j++) for (let x = 0; x < W0; x++) { const y = p.top + 4 + j; if (p.cur(x, y)) p.put(x, y, at(料, j === 2 ? 0.3 : 0.88 - ((x - p.hx) / p.hh + 1) * 0.12)); } },
});
Object.assign(件, {
  // 头上垫一圈布再顶筐，筐不悬空
  圈筐(p, { 圈 = R.韩白, ...o }) {
    const t = Math.max(p.top, 7); 件.basket({ ...p, top: t }, o);
    for (let j = 0; j < 3; j++) for (let x = p.hx - 6 + (j === 1 ? 0 : 1); x <= p.hx + 6 - (j === 1 ? 0 : 1); x++) p.put(x, t + 1 + j, j === 2 || Math.abs(x - p.hx) > 5 ? 圈[0] : 圈[mod(x + j, 3) ? 3 : 1]);
  },
  // —— 披在外头的大件 ——
  // 及膝的大披：皮披风、呢毯、白斗篷。里 = 翻出来的里子（羊毛），边 = 下沿的花边，缝 = 一块块皮子的拼缝
  大披(p, { 料, 里, 边, 到 = 0.74, 开 = 4, 敞 = 2, 宽 = 11.4, 缝 }) {
    const y0 = p.yh + 1, y1 = Math.min(p.top + Math.round(p.tall * 到), p.bot - 5), k = p.k, s = p.side, 沿料 = 里 ?? 料, 手 = 手们(p);
    let 后脚 = 0; if (s) for (let y = p.bot - 6; y <= p.bot; y++) { const q = p.span(y); if (q) 后脚 = Math.max(后脚, s > 0 ? p.hx - q[0] : q[1] - p.hx); }
    const 摆 = Math.max(0, Math.min(4, (后脚 - 7) * 0.5)), 半 = 折([[y0, 5.4 * k], [y0 + 3 * k, (s ? 6.4 : 9.2) * k], [y0 + 8 * k, (s ? 7 : 宽) * k], [y1, (s ? 7.4 : 宽 + 0.8) * k]]);
    for (let y = y0; y <= y1; y++) {
      const f = (y - y0) / (y1 - y0), w = 半(y), 前 = (2.4 + f * 0.8) * k, 后 = w + f * 摆, o = (开 + f * 敞) * k;
      const l = Math.round(s ? (s > 0 ? p.hx - 后 : p.hx - 前) : p.hx - w), r = Math.round(s ? (s > 0 ? p.hx + 前 : p.hx + 后) : p.hx + w);
      if (!s) for (let x = 0; x < W0; x++) if ((x < l || x > r) && p.cur(x, y) && !(y > y1 - 3 && 在手上(手, x, y))) p.wipe(x, y); // 胳膊都收在披风里
      for (let x = l; x <= r; x++) {
        const d = x - p.hx, u = (x - (l + r) / 2) / Math.max(1, (r - l) / 2), 襟 = p.dir === 'down' ? Math.abs(d) - o : s ? 前 - d * s : 99;
        if (襟 < 0 || (y === y1 && Math.abs(u) > 0.84)) continue;
        const 底 = y === y1 || (y === y1 - 1 && Math.abs(u) > 0.84), 拼 = 缝 && (mod(d + 64, 缝) === 2 || (mod(y - y0, 缝 + 3) === 缝 && mod(d + 64, 缝 * 2) < 缝));
        p.put(x, y, x === l || x === r || 底 ? 料[0] : 襟 < 1.9 ? at(沿料, 里 ? 0.84 - mod(x + y, 2) * 0.16 : 0.9) : 边 && y >= y1 - 4 && y <= y1 - 2 ? at(边, y === y1 - 3 ? 0.85 : 0.6) : at(料, 0.7 - u * 0.2 - (拼 ? 0.24 : 0) - (!缝 && mod(d, 5) === 2 && f > 0.12 ? 0.14 : 0) - (y < y0 + 1 ? 0.1 : 0)));
      }
    }
  },
  // 斗篷的尖风帽：不戴的时候垂在背后，尖上一条穗
  风帽(p, { 料, 穗 = R.素红 }) {
    if (p.dir === 'down') { for (let j = -1; j < 3; j++) for (const s of [-1, 1]) for (let a = 3 + (j > 0 ? 1 : 0); a <= 8; a++) if (!(j < 0 && a < 5)) p.put(p.hx + s * a, p.yh + j, a === 8 || j === 2 ? 料[0] : at(料, 0.92 - j * 0.14)); return; }
    if (p.dir === 'up') {
      for (let y = p.yh - 1; y <= p.yh + 13; y++) { const w = Math.max(0, 7.4 * (1 - Math.max(0, y - p.yh - 1) / 12.5)); for (let x = Math.round(p.hx - w); x <= Math.round(p.hx + w); x++) { const d = x - p.hx; p.put(x, y, Math.abs(d) > w - 0.9 ? 料[0] : at(料, 0.86 - d * 0.03 - (d === 0 ? 0.16 : 0))); } }
      for (let i = 0; i < 6; i++) { p.put(p.hx, p.yh + 14 + i, 穗[i ? 3 : 1]); if (i > 1) { p.put(p.hx - 1, p.yh + 14 + i, 穗[2]); p.put(p.hx + 1, p.yh + 14 + i, 穗[1]); } }
      return;
    }
    const s = p.side; for (let y = p.yh - 2; y <= p.yh + 9; y++) { const f = (y - p.yh + 2) / 11, w = 5.6 * (1 - f) ** 0.7, x0 = p.hx - s * (3 + f * 5); for (let x = Math.round(x0 - w * 0.7); x <= Math.round(x0 + w * 0.7); x++) p.put(x, y, Math.abs(x - x0) > w * 0.7 - 0.9 || y === p.yh + 9 ? 料[0] : at(料, 0.84 - (x - x0) * 0.03)); }
  },
  // 安第斯方披风：一整幅布中间开口套下来，竖条花纹，下沿齐齐的
  方披(p, { 料, 花纹, 边, 袖 = R.韩米, 长 = 0.33 }) {
    const n = Math.round(p.tall * 长), 手 = 手们(p), 半 = 折([[0, 4.6], [3, p.side ? 6.6 : 8.6], [8, p.side ? 8 : 12.4], [n, p.side ? 8.8 : 13.4]]);
    // 侧面甩到披风外头的手，重画一截小臂接上
    if (p.side) for (const q of 手) if (Math.abs(q.cx - p.hx) > 7.4 * p.k) {
      for (let y = p.yh + 3; y < p.yh + n + 3; y++) for (let x = 0; x < W0; x++) if ((x - p.hx) * (q.cx - p.hx) > 0 && Math.abs(x - p.hx) > 7 * p.k && p.cur(x, y)) p.wipe(x, y);
      const m = Math.sign(q.cx - p.hx), cy = Math.min((q.上 + q.下) / 2, p.yh + n + 1); 件.抹手(p, [q]);
      画臂(p, 弯([p.hx, p.yh + 7 * p.k], [p.hx + m * 5 * p.k, p.yh + 14 * p.k], [p.hx + m * Math.min(12 * p.k, Math.abs(q.cx - p.hx)), cy]), 1.9 * p.k, (t, u) => (t < 0.8 ? at(袖, 0.7 - u * 0.2) : at(p.肤, 0.68 - u * 0.2)), (t) => (t < 0.8 ? 袖[0] : p.肤[0])); q.点.clear();
    }
    for (let i = 0; i <= n; i++) {
      const y = p.yh + i, w = 半(i) * p.k, l = Math.round(p.hx - w), r = Math.round(p.hx + w);
      for (const m of [-1, 1]) { const x0 = m < 0 ? l : r; for (let j = 1; !p.side && j < 5; j++) if (p.cur(x0 + m * j, y) && !在手上(手, x0 + m * j, y)) p.wipe(x0 + m * j, y); }
      for (let x = l; x <= r; x++) {
        const d = x - p.hx, u = d / w;
        if ((p.dir === 'down' && i < 5 && Math.abs(d) < 3 - i * 0.6) || (i > n - 5 && 在手上(手, x, y))) continue;
        const 底 = n - (Math.abs(u) > 0.9 ? 2 : Math.abs(u) > 0.76 ? 1 : 0); if (i > 底) continue;
        p.put(x, y, x === l || x === r ? 料[0] : i === 底 ? 料[0] : i >= 底 - 2 ? at(边 ?? 料, i === 底 - 1 ? 0.85 : 0.5) : p.dir === 'down' && i < 6 && Math.abs(d) < 4 - i * 0.6 ? at(边 ?? 料, 0.8) : at(花纹 ? 花纹(d, i) : 料, 0.76 - u * 0.2 - (mod(d, 6) === 3 && i > 6 ? 0.12 : 0)));
      }
    }
  },
  // 披在两肩、胸前用大别针别住的方披肩；下沿一道织锦
  别肩(p, { 料, 花纹, 边, 深 = 12 }) {
    const d = Math.round(深 * p.k), 手 = 手们(p);
    for (let i = 0; i <= d; i++) {
      const y = p.yh + i, s = p.span(y); if (!s) continue;
      const w = Math.min(Math.max(p.hx - s[0], s[1] - p.hx) + (i > 1 ? 1 : 0), (p.side ? 7.4 : 12) * p.k), l = Math.round(p.hx - w), r = Math.round(p.hx + w);
      for (let x = l; x <= r; x++) {
        const c = x - p.hx, u = c / w, a = Math.abs(c), 口 = i < 5 ? 3 - i * 0.7 : (i - 6) * 0.42, 前 = c * p.side;
        if ((p.dir === 'down' && a < 口) || (p.side && 前 > 5.4 - Math.max(0, i - 5) * 0.4) || 在手上(手, x, y)) continue;
        p.put(x, y, x === l || x === r || i === d ? 料[0] : i > d - 4 ? at(边, i === d - 2 ? 0.9 : 0.55) : p.dir === 'down' && a < 口 + 1 ? at(边, 0.7) : at(花纹 ? 花纹(c, i) : 料, 0.8 - u * 0.2 - (mod(c + (i >> 1), 6) === 0 ? 0.14 : 0)));
      }
    }
    if (p.dir === 'up') return;
    const x = p.hx + p.side * 4, y = p.yh + 5; // 银别针：一个圆片带一根长针
    for (const [a, b, c] of [[0, -2, 3], [-1, -1, 4], [0, -1, 4], [1, -1, 3], [-1, 0, 4], [0, 0, 3], [1, 0, 2], [0, 1, 1], [-1, 1, 2], [1, 1, 1]]) p.put(x + a, y + b, R.linen[c]); for (let i = 2; i < 6; i++) p.put(x + (i > 3 ? 1 : 0), y + i, R.linen[i % 2 ? 3 : 1]);
  },
  // —— 安第斯和利马的头饰 ——
  // 毛线织的尖顶帽，两片护耳垂下来，底下吊着线绳
  护耳帽(p, { 料, 纹 = R.帕黄, 纹二 = R.韩白 }) {
    const t = Math.max(p.top, 6), y0 = t - 4, y1 = p.top + Math.round(6 * p.k), w = p.hh + 0.3, 块 = (x, y, 亮) => p.put(x, y, at(料, 亮 - (mod(x + y, 2) ? 0.07 : 0)));
    for (let y = p.top; y <= y1; y++) for (let x = 0; x < W0; x++) if (Math.abs(x - p.hx) > w) p.wipe(x, y);
    for (let y = y0; y <= y1; y++) {
      const f = (y - y0) / (y1 - y0), h = w * Math.min(1, 0.16 + f * 1.5) ** 0.8, l = Math.round(p.hx - h), r = Math.round(p.hx + h), 下 = y1 - y;
      for (let x = l; x <= r; x++) { const d = x - p.hx, u = d / h; if (x === l || x === r || y === y0) p.put(x, y, 料[0]); else if (下 === 0) p.put(x, y, at(纹, 0.55)); else if (下 >= 2 && 下 <= 4) p.put(x, y, at(Math.abs(mod(d, 4) - 2) === 下 - 2 ? 纹二 : 纹, 0.8 - u * 0.15)); else if (下 === 6 || 下 === 7) p.put(x, y, at(mod(d + 下, 2) ? 纹二 : 料, 0.75 - u * 0.15)); else 块(x, y, 0.72 - u * 0.2); }
    }
    for (let i = 0; i < 3; i++) p.put(p.hx + (i === 2 ? 1 : 0) - (i === 1 ? 1 : 0), y0 - 1 - (i ? 0 : 1), 纹[3]);
    const 耳 = (cx, 半, 长) => { for (let i = 0; i < 长; i++) { const h = i < 长 - 3 ? 半 : 半 - (i - 长 + 4) * 0.8; for (let x = Math.round(cx - h); x <= Math.round(cx + h); x++) p.put(x, y1 + 1 + i, Math.abs(x - cx) > h - 0.8 || i === 长 - 1 ? 料[0] : i > 0 && i < 3 ? at(纹, 0.75) : at(料, 0.66)); } for (let i = 0; i < 6; i++) p.put(Math.round(cx), y1 + 1 + 长 + i, i > 3 ? 纹[3] : 料[mod(i, 2) ? 3 : 1]); };
    if (p.side) 耳(p.hx - p.side * 1.5, 2.6, 8); else for (const s of [-1, 1]) 耳(p.hx + s * (p.hh - 0.6), p.dir === 'up' ? 2.2 : 1.6, 8);
  },
  // 折成平顶的一块厚布，顶在头上，后头垂到颈根
  平头布(p, { 料, 边 = R.素红, 纹 = R.帕黄 }) {
    const t = p.top, w = p.hh + 0.8, y0 = t - 2, y1 = t + Math.round(3 * p.k), 底 = p.yh - 2, l = Math.round(p.hx - w), r = Math.round(p.hx + w);
    for (let y = t; y <= (p.dir === 'up' ? 底 : y1); y++) for (let x = 0; x < W0; x++) if (x < l || x > r) p.wipe(x, y);
    // i 从顶往下数；c = 离中线几格。下沿一道边、一排小菱花
    const 布 = (x, y, 框, i, 尾, c) => p.put(x, y, 框 ? 料[0] : 尾 === 0 ? 边[1] : 尾 === 1 ? 边[3] : 尾 === 3 && mod(c, 4) === 0 ? 纹[3] : (尾 === 2 || 尾 === 4) && mod(c, 4) === 0 ? 边[2] : i === 1 ? at(料, 0.96) : at(料, 0.62 - (c / w) * 0.18 - (mod(c, 6) === 3 && i > 3 ? 0.14 : 0)));
    if (p.dir === 'up') { for (let y = y0; y <= 底; y++) { const 收 = y > 底 - 2 ? 1 : 0; for (let x = l + 收; x <= r - 收; x++) if (!(y === y0 && (x === l || x === r))) 布(x, y, x === l + 收 || x === r - 收 || y === y0, y - y0, 底 - y, x - p.hx); } return; }
    for (let y = y0; y <= y1; y++) for (let x = l; x <= r; x++) if (!(y === y0 && (x === l || x === r))) 布(x, y, x === l || x === r || y === y0, y - y0, y1 - y > 1 ? 9 : y1 - y, x - p.hx);
    if (p.side) { const s = p.side, a = p.hx - s * Math.round(w), c = p.hx - s * Math.round(w - 5); for (let y = y0 + 1; y <= 底; y++) for (let i = 0; i <= 5; i++) { const x = a + s * i; if (!(y === 底 && (i === 0 || i === 5))) 布(x, y, i === 0 || (x === c && y > y1), 4, 底 - y, i + 2); } }
  },
  // 利马的蒙面夫人：黑绸披头巾从头裹到腰，手在里头攥着，只露一只眼
  蒙面(p, { 料 = R.玄绸, 裙 = R.wine }) {
    const k = p.k, s = p.side, t = p.top, y1 = p.yw + 2, 眼y = t + Math.round(11.4 * k), 颏 = p.yh - 1;
    const 半 = 折([[t - 1, 4], [t + 1, p.hh * 0.72], [t + 4 * k, p.hh + 0.4], [t + 10 * k, p.hh + 0.7], [p.yh - 2, p.hh - 0.8], [p.yh + 4 * k, (s ? 6.8 : 10.4) * k], [p.yh + 10 * k, (s ? 7.2 : 11.2) * k], [p.yw - 4, (s ? 5.6 : 7.4) * k], [y1, (s ? 5.4 : 6.8) * k]]);
    件.抹手(p, 手们(p));
    for (let y = t - 1; y < p.yw + 11 * k; y++) { const w = y <= y1 ? 半(y) : (s ? 5.6 : 7) * k + (y - y1) * 0.62; for (let x = 0; x < W0; x++) if (p.cur(x, y)) { const d = x - p.hx; if (Math.abs(d) > w + 0.5) p.wipe(x, y); else if (y > y1 && y < y1 + 9 * k && Math.abs(d) < w - 1.4) p.put(x, y, at(裙, 0.7 - (d / w) * 0.18 - (mod(Math.round(d * (1 - (y - y1) * 0.02)) + 64, 4) === 0 ? 0.18 : 0) - (y < y1 + 3 ? 0.14 : 0))); } }
    const 露 = (x, y) => { const d = s ? (x - p.hx) * s - 5.2 : x - p.hx - 2.6, e = Math.hypot(d / (s ? 3.6 : 3.8), (y - 眼y) / 2.8); return p.dir !== 'up' && e < 1; };
    for (let y = t - 1; y <= y1; y++) {
      const w = 半(y), l = Math.round(p.hx - w), r = Math.round(p.hx + w);
      for (let x = l; x <= r; x++) {
        const d = x - p.hx, u = d / w; if (露(x, y)) { if (!p.get(x, y)) p.put(x, y, p.肤[1]); else if (!isSkin(p.get(x, y)) && !p.眼(x, y) && lum(p.cur(x, y)) < 0.12 && y < 眼y - 1) p.put(x, y, p.肤[1]); continue; }
        // 褶子都往攥着的那只手收
        const mx = p.hx + (s ? s * 4 : 1), a = Math.atan2(y - 颏 - 2, x - mx + 0.01), 褶 = p.dir === 'up' ? mod(d + (y > p.yh ? Math.round((y - p.yh) * 0.1 * Math.sign(d)) : 0), 5) === 1 : mod(Math.round(a * 5.2), 3) === 0;
        p.put(x, y, x === l || x === r || y === t - 1 || y === y1 ? 料[0] : 露(x - 1, y) || 露(x + 1, y) || 露(x, y + 1) || 露(x, y - 1) ? 料[0] : at(料, 0.5 - u * 0.2 + (褶 ? 0.24 : 0) + (y < t + 4 ? 0.14 : 0)));
      }
    }
    if (p.dir === 'up') return;
    const hx = p.hx + (s ? s * 5 : 1), hy = 颏 + 1; // 攥着巾子的手，袖口一圈白花边
    for (const [a, b, c] of [[-1, 0, 3], [0, 0, 4], [1, 0, 3], [-1, 1, 3], [0, 1, 3], [1, 1, 2], [-1, 2, 2], [0, 2, 2], [1, 2, 1]]) p.put(hx + a, hy + b, p.肤[c]);
    for (let a = -2; a <= 2; a++) for (let b = 3; b < 5; b++) p.put(hx + a, hy + b, Math.abs(a) === 2 && b === 4 ? 料[0] : R.linen[b === 3 ? 4 : mod(a, 2) ? 3 : 1]);
  },
  // —— 背在身后的 ——
  // 背筐：带子勒过两肩，筐口冒出货
  背筐(p, { 料 = R.straw, 货 = [R.sage, R.ochre], 带 = R.素红 }) {
    const y0 = p.yh, y1 = p.yh + Math.round(17 * p.k), 编 = (x, y, l, r, a) => p.put(x, y, x === l || x === r || y === y1 ? 料[0] : y <= a + 1 ? 料[y === a ? 4 : 1] : at(料, mod(x + (mod(y, 4) < 2 ? 0 : 2), 4) < 2 ? 0.7 : 0.42));
    const 堆 = (l, r, y) => { for (let x = l + 1; x < r; x++) { const h = 2 + (mod(x * 3, 5) > 2 ? 1 : 0); for (let j = 1; j <= h; j++) { const g = 货[mod(Math.floor(x / 3), 货.length)]; p.put(x, y - j, j === h ? g[1] : at(g, 0.85 - mod(x, 3) * 0.2)); } } };
    const 绳 = () => { for (const m of p.side ? [1] : [-1, 1]) for (let i = 0; i < 13; i++) { const x = p.side ? Math.round(p.hx + p.side * (i < 3 ? i : i > 9 ? 12 - i : 3)) - p.side : Math.round(p.hx + m * (6 - i * 0.1)), y = p.yh + 1 + i; if (p.cur(x, y)) { p.put(x, y, 带[3]); p.put(x + (p.side || m), y, 带[1]); } } };
    if (p.dir === 'up') { for (let y = y0; y <= y1; y++) { const w = 8.4 - ((y - y0) / (y1 - y0)) * 2.4, l = Math.round(p.hx - w), r = Math.round(p.hx + w); for (let x = l; x <= r; x++) 编(x, y, l, r, y0); } 堆(p.hx - 8, p.hx + 8, y0); return; }
    if (p.side) { const s = p.side; for (let y = y0 + 1; y <= y1; y++) { const w = 4.6 - ((y - y0) / (y1 - y0)) * 1.4, c = p.hx - s * 9.6, l = Math.round(c - w), r = Math.round(c + w); for (let x = l; x <= r; x++) 编(x, y, l, r, y0 + 1); } const c = Math.round(p.hx - s * 9.6); 堆(c - 4, c + 4, y0 + 1); 绳(); return; }
    for (const s of [-1, 1]) for (let y = y0 - 3; y <= y0 + 2; y++) for (let a = 6; a <= 9; a++) { const x = p.hx + s * a; if (!p.cur(x, y)) p.put(x, y, y < y0 - 1 ? at(货[a % 货.length], a === 9 ? 0.2 : 0.75) : a === 9 ? 料[0] : 料[y === y0 - 1 ? 4 : mod(a + y, 2) ? 3 : 1]); }
    绳();
  },
  // 背一捆皮子：毛色深浅不一的几张卷在一起，两道绳
  皮捆(p) {
    const 层 = [R.皮褐, R.鹿皮, R.sogan, R.羊毛, R.皮褐, R.鹿皮], y0 = p.yh + 1, 高 = Math.round(15 * p.k);
    const 画 = (l, r) => { for (let i = 0; i <= 高; i++) for (let x = l - (mod(i, 5) === 2 ? 1 : 0); x <= r + (mod(i, 5) === 2 ? 1 : 0); x++) { const rp = 层[Math.min(5, Math.floor((i / (高 + 1)) * 6))], 圆 = i === 0 || i === 高, 边 = x <= l || x >= r; if (圆 && 边) continue; p.put(x, y0 + i, 圆 || 边 ? rp[0] : at(rp, 0.78 - ((x - l) / (r - l)) * 0.24 - (mod(i, Math.max(2, Math.round(高 / 6))) === 0 ? 0.3 : 0) - (mod(x * 3 + i, 5) === 0 ? 0.12 : 0))); } };
    const 绑 = (x) => { for (let i = 0; i <= 高; i++) { p.put(x, y0 + i, R.linen[2]); p.put(x + 1, y0 + i, R.linen[0]); } };
    if (p.dir === 'up') { 画(p.hx - 9, p.hx + 9); 绑(p.hx - 5); 绑(p.hx + 4); return; }
    if (p.side) { const c = p.hx - p.side * 10; 画(c - 4, c + 4); for (let i = 0; i < 9; i++) if (p.cur(p.hx + p.side * (i < 5 ? i : 9 - i) , p.yh + 1 + i)) p.put(p.hx + p.side * (i < 5 ? i : 9 - i), p.yh + 1 + i, R.linen[2]); return; }
    for (const s of [-1, 1]) for (let i = 0; i < 8; i++) for (let a = 9; a <= 11; a++) { const x = p.hx + s * a, y = y0 - 1 + i; if (!p.cur(x, y)) p.put(x, y, a === 11 || i === 0 ? R.皮褐[0] : at(i < 4 ? R.鹿皮 : R.皮褐, 0.7)); }
    for (let i = 0; i < 15; i++) { const x = p.hx + 7 - i, y = p.yh + 1 + Math.round(i * 0.8); if (p.cur(x, y)) { p.put(x, y, R.linen[2]); p.put(x, y + 1, R.sogan[1]); } }
  },
  // 露兜树叶编的长篮，带子挂在头顶，篮子垂在背后
  编篮(p, { 料 = R.straw, 纹 = [R.素红, R.韩白] }) {
    const y0 = p.yh + 3, y1 = p.yh + Math.round(19 * p.k), 色 = (x, y, l, r) => { const i = y - y0; p.put(x, y, x === l || x === r || y === y1 ? 料[0] : i < 1 ? 料[4] : mod(i, 6) > 3 ? at(纹[mod(Math.floor(i / 6), 纹.length)], 0.75) : at(料, mod(x + i, 2) ? 0.74 : 0.5)); };
    const 筒 = (c, w0) => { for (let y = y0; y <= y1; y++) { const w = w0 - Math.max(0, y - y1 + 2) * 1.1, l = Math.round(c - w), r = Math.round(c + w); for (let x = l; x <= r; x++) 色(x, y, l, r); } };
    const 带 = (x, y) => { p.put(x, y, 料[4]); };
    if (p.dir === 'up') { for (let y = p.top + 3; y < y0; y++) for (const s of [-1, 1]) 带(Math.round(p.hx + s * (5.4 - (y - p.top) * 0.02)), y); 筒(p.hx, 5.6); }
    else if (p.side) { const s = p.side; let 前x = null; for (let y = p.top + 3; y < y0 + 1; y++) { const x = Math.round(p.hx - s * (p.hh * 0.3 + (y - p.top - 3) * 0.32)); 带(x, y); if (前x !== null && 前x !== x) p.put(前x, y, 料[2]); 前x = x; } 筒(p.hx - s * 9, 3.8); }
    if (p.dir !== 'up') for (let x = p.hx - (p.side ? 2 : 8); x <= p.hx + (p.side ? 2 : 8); x++) { const x1 = p.side ? x + p.side * 5 : x; if (p.cur(x1, p.top + 4)) { p.put(x1, p.top + 3, 料[4]); p.put(x1, p.top + 4, 料[2]); } }
  },
  // —— 北美东岸 ——
  // 头发束到脑后，插一两根羽毛
  束发羽(p, { 羽 = 1, 绳 = R.素红 }) {
    件.拢发(p, { 际: 5.2 });
    const s = p.side ? -p.side : p.dir === 'up' ? -1 : 1, t = Math.max(p.top, 7), x0 = p.hx + s * (p.side ? 5 : 4), 后 = p.dir !== 'down';
    if (后) { const x = p.side ? p.hx + s * Math.round(p.hh - 1) : p.hx, y0 = p.top + Math.round(12 * p.k); for (let i = 0; i < 14; i++) for (let a = -1; a <= 1; a++) p.put(x + a, y0 + i, i > 0 && i < 3 ? 绳[a > 0 ? 1 : 3] : a === 1 || i === 13 ? R.hair[0] : R.hair[mod(i + a, 3) ? 1 : 2]); }
    for (let n = 羽 - 1; n >= 0; n--) for (let i = 0; i < 10; i++) { // 羽毛往后斜着翘：白底黑尖
      const x = Math.round(x0 + s * (i * (0.72 + n * 0.3))), y = Math.round(t + 3 - i * (0.78 - n * 0.3)), 尖 = i > 6;
      for (let a = 0; a < (i > 0 && i < 9 ? 3 : 2); a++) p.put(x + a * s * -1, y + (a === 2 ? 1 : 0), a === 1 && !尖 ? R.linen[1] : 尖 ? R.sogan[a ? 0 : 1] : R.linen[a ? 3 : 4]);
    }
    p.put(x0, t + 4, 绳[3]); p.put(x0 + s, t + 4, 绳[2]); p.put(x0, t + 3, 绳[3]);
  },
  // 鹿皮绑腿：外侧一排碎穗，膝下扎一道带子
  绑腿(p, { 料 = R.鹿皮, 带 = R.素红 }) {
    件.净腿(p, { 料, 从: 0.62, 到: 0.93 });
    const y0 = p.top + Math.round(p.tall * 0.7), y1 = p.top + Math.round(p.tall * 0.9), g = p.top + Math.round(p.tall * 0.77);
    for (let y = y0; y < y1; y++) { const q = p.span(y); if (!q) continue; if (y === g || y === g + 1) { for (let x = q[0] + 1; x < q[1]; x++) if (p.cur(x, y) && lum(p.cur(x, y)) > 0.12) p.put(x, y, at(带, y === g ? 0.75 : 0.4)); continue; } if (mod(y, 2)) for (const [x, m] of p.side ? [[p.side > 0 ? q[0] : q[1], -p.side]] : [[q[0], -1], [q[1], 1]]) { p.put(x + m, y, 料[1]); p.put(x, y, 料[3]); } }
  },
  // 前后两片的遮布
  遮布(p, { 料, 边 = R.韩白, 半 = 3.4, 长 = 11 }) {
    const y0 = p.yw - 1, y1 = y0 + Math.round(长 * p.k), 手 = 手们(p), [l, r] = p.side ? (p.side > 0 ? [p.hx + 1, p.hx + 5] : [p.hx - 5, p.hx - 1]) : [Math.round(p.hx - 半 * p.k), Math.round(p.hx + 半 * p.k)];
    for (let x = Math.round(p.hx - (p.side ? 5.2 : 6.6) * p.k); x <= p.hx + (p.side ? 5.2 : 6.6) * p.k; x++) for (let j = 0; j < 2; j++) if (p.cur(x, y0 + j) && !在手上(手, x, y0 + j)) p.put(x, y0 + j, at(边, j ? 0.4 : 0.75));
    if (!(p.女 && p.dir === 'up')) for (let y = y0 + 2; y <= y1; y++) for (let x = l; x <= r; x++) if (!在手上(手, x, y)) p.put(x, y, x === l || x === r || y === y1 ? 料[0] : y === y1 - 2 ? at(边, 0.8) : at(料, 0.72 - ((x - l) / (r - l)) * 0.2));
  },
  // —— 望加锡 ——
  // 折得棱角分明的头巾，一边翘起一个尖
  尖头巾(p, { 料, 花纹, 深 = 6, 尖 = 5 }) {
    件.kerchief(p, { 料, 花纹, 深, 高: 1, 宽: 0.6 });
    const m = p.dir === 'down' ? 1 : p.dir === 'up' ? -1 : -p.side, t = Math.max(p.top, 6), x0 = p.hx + m * (p.side ? 2 : 3), y1 = p.top + Math.round(2.6 * p.k);
    for (let y = t - 尖; y <= y1; y++) { const f = (y - t + 尖) / (y1 - t + 尖), a = Math.round(x0 + m * 2.4 * (1 - f) - 5 * f), b = Math.round(x0 + m * 2.4 * (1 - f) + 5 * f); for (let x = a; x <= b; x++) p.put(x, y, x === a || x === b ? 料[0] : at(花纹 ? 花纹(x - p.hx, y - p.top) : 料, 0.86 - ((x - a) / Math.max(1, b - a)) * 0.24)); }
    if (p.dir !== 'up') for (let x = Math.round(p.hx - p.hh + 1); x < p.hx + p.hh - 1; x++) { const y = p.top + Math.round((深 - 1.4) * p.k); if (p.cur(x, y)) p.put(x, y, at(料, 0.95)); }
  },
  // 刚出水的头发：贴着头皮，一绺一绺，带点水光
  湿发(p) {
    件.crop(p); const 发 = new Set(R.hair.map((c) => c.join())), 光 = hex('#5f7384');
    for (let y = p.top; y < p.yh; y++) for (let x = 0; x < W0; x++) { const c = p.cur(x, y); if (!c || !发.has(c.join()) || p.眼(x, y)) continue; const d = x - p.hx, i = (y - p.top) / p.k, 绺 = mod(d + (p.side ? Math.round(i * 0.5) * p.side : 0), 3); p.put(x, y, c.join() === R.hair[0].join() ? c : 绺 === 0 ? R.hair[0] : i > 1.5 && i < 5 && 绺 === 1 && d < 4 ? 光 : R.hair[绺]); }
    if (p.dir === 'down') for (const [a, n] of [[-5, 3], [-2, 2], [1, 3], [4, 2]]) for (let i = 0; i < n; i++) p.put(p.hx + a, p.top + Math.round(5.6 * p.k) + i, R.hair[i === n - 1 ? 0 : 1]);
  },
  // 腰上挂的网袋，里头几条海参
  网袋(p) {
    const s = p.dir === 'down' ? 1 : p.dir === 'up' ? -1 : -p.side, cx = p.hx + s * (p.side ? 4 : 7), y0 = p.yw - 1;
    for (let i = 0; i < 11; i++) { const w = i < 2 ? 2 : i < 8 ? 3.4 : 3.4 - (i - 7) * 0.9; for (let x = Math.round(cx - w); x <= Math.round(cx + w); x++) p.put(x, y0 + i, Math.abs(x - cx) > w - 0.8 || i === 10 ? R.straw[1] : i < 2 ? R.straw[3] : mod(x + i, 3) === 0 || mod(x - i, 3) === 0 ? R.straw[3] : R.皮褐[mod(x * 2 + i, 5) ? 1 : 0]); }
  },
  // 手里竖着拿的长家伙：放羊的长杖、鱼叉、灶上的长勺。侧面看手伸在身前握着；衣 = 盖掉原来那只手用的料
  执杆(p, { 料 = R.sogan, 头 = '杖', 上 = 3, 下, 布, 袖, 袖到 = 0.5 }) {
    const s = p.side, 手 = 手们(p), k = p.k; let x, hy;
    if (s) {
      // 身前那条胳膊收掉，近身的手盖掉，另画一条伸到前头握杆的
      for (let y = p.yh + 3; y < p.yw + 4; y++) for (let a = 6; a < 26; a++) { const u = p.hx + s * a; if (p.cur(u, y)) p.wipe(u, y); }
      件.抹手(p, 手.filter((q) => (q.cx - p.hx) * s > -5), 布);
      x = p.hx + s * Math.round((头 === '勺' ? 13 : 10.5) * k); hy = p.yh + Math.round(12.5 * k);
    } else { const m = p.dir === 'down' ? -1 : 1, q = 手.find((a) => (a.cx - p.hx) * m > 0) ?? 手[0]; x = Math.round(p.hx + m * Math.max(11, Math.min(13, Math.abs(q.cx - p.hx) + 0.5))); hy = Math.round((q.上 + q.下) / 2); }
    const y0 = Math.max(头 === '叉' ? 10 : 2, p.top - 上), y1 = 下 === undefined ? p.bot - (s ? 1 : 0) : hy + 下;
    for (let y = y0; y <= y1; y++) { if (头 !== '勺') p.put(x - 1, y, 料[1]); p.put(x, y, 料[mod(y, 9) === 4 ? 2 : 3]); p.put(x + 1, y, 料[0]); }
    if (头 === '杖') { p.put(x - 1, y0 - 1, 料[0]); p.put(x, y0 - 1, 料[4]); p.put(x + 1, y0 - 1, 料[0]); }
    if (头 === '叉') { for (const a of [-2, 0, 2]) for (let i = 0; i < 9; i++) { p.put(x + a, y0 - i, R.羊毛[i > 6 ? 4 : i > 3 ? 3 : 2]); if (i === 2 || i === 5) p.put(x + a + (a < 0 ? -1 : 1), y0 - i + 1, R.羊毛[1]); } for (let i = 1; i < 5; i++) for (let a = -2; a <= 2; a++) p.put(x + a, y0 + i, Math.abs(a) === 2 ? R.straw[0] : R.straw[mod(i, 2) ? 3 : 1]); }
    if (头 === '勺') for (const [v, h] of [[-4, 4], [-3, 4], [-2, 4], [-1, 3], [0, 2]]) for (let u = -h; u <= h; u++) p.put(x + u + (s || (p.dir === 'down' ? -1 : 1)), y0 + v, v === -4 ? R.straw[Math.abs(u) === h ? 1 : 4] : Math.abs(u) === h || v === 0 ? R.sogan[0] : at(R.sogan, 0.86 - (u + h) * 0.09)); // 椰壳勺
    if (s) { const A = [p.hx - s * 0.4, p.yh + 4.5 * k], C = [x - s * 1, hy]; 画臂(p, 弯(A, [p.hx + s * 0.5, p.yh + 13 * k], C), 2.2 * k, (t, u) => (袖 && t < 袖到 ? at(袖, 0.78 - u * 0.2) : at(p.肤, 0.68 - u * 0.2)), (t) => (袖 && t < 袖到 ? 袖[0] : p.肤[0])); }
    // 握着杆的拳头盖在杆上
    for (let v = -2; v <= 2; v++) for (let u = -2; u <= 2; u++) { if (Math.abs(u) === 2 && Math.abs(v) === 2) continue; p.put(x + u, hy + v, Math.abs(u) === 2 || Math.abs(v) === 2 ? p.肤[Math.abs(v) === 2 && Math.abs(u) < 2 ? 1 : 0] : at(p.肤, 0.74 - u * 0.06 - (v === 0 ? 0.12 : 0))); }
  },
  // 腰里斜插的短剑：弯木柄、金箍，鞘掩在腰带底下
  短剑(p) {
    if (p.dir === 'up') return;
    const s = p.side || 1, x = p.hx + (p.side ? s * 3 : 1), y = p.yw - 4, 角 = R.羊毛, 鞘 = R.sogan;
    for (const [a, b, c] of [[2, -5, 角[4]], [3, -5, 角[3]], [4, -5, 角[1]], [2, -4, 角[4]], [3, -4, 角[2]], [1, -3, 角[4]], [2, -3, 角[3]], [3, -3, 角[1]], [1, -2, 角[3]], [2, -2, 角[1]], [0, -1, GOLD], [1, -1, GOLD], [2, -1, 鞘[0]], [-2, 0, 鞘[4]], [-1, 0, 鞘[3]], [0, 0, 鞘[3]], [1, 0, 鞘[2]], [2, 0, 鞘[1]], [3, 0, 鞘[0]]]) p.put(x + a * s, y + b, c);
    for (let i = 0; i < 6; i++) { const a = -1 - Math.round(i * 0.5); p.put(x + (a - 1) * s, y + 4 + i, 鞘[i > 3 ? 0 : 3]); p.put(x + a * s, y + 4 + i, i > 3 ? GOLD : 鞘[2]); p.put(x + (a + 1) * s, y + 4 + i, 鞘[0]); }
  },
  // 敞怀短褂里头露出的衬衫：正面当中一条，侧面前沿一条
  前幅(p, { 料, 花纹, 半 = 3, 沿 }) {
    if (p.dir === 'up') return; const 手 = 手们(p), l = p.side ? p.hx + p.side * 2 : p.hx - 半, r = p.side ? p.hx + p.side * 7 : p.hx + 半;
    for (let y = p.yh; y < p.yw - 1; y++) for (let x = Math.round(Math.min(l, r)); x <= Math.max(l, r); x++) { const c = p.cur(x, y); if (!c || 在手上(手, x, y) || (p.side && lum(c) < 0.09)) continue; const 口 = p.side ? x === l : Math.abs(x - p.hx) === 半; p.put(x, y, 口 && 沿 ? 沿[0] : at(花纹 ? 花纹(x - p.hx, y - p.top) : 料, 0.8 - (x - l) / (r - l) * 0.2)); }
  },
  // 做活的皮围裙：胸前一块，腰间系带，下摆到膝下，不分腿
  围布(p, { 料, 到 = 0.8 }) {
    const y0 = p.yh + 6, y1 = p.top + Math.round(p.tall * 到), s = p.side, 手 = 手们(p);
    if (p.dir === 'up') { for (let x = Math.round(p.hx - 6.4 * p.k); x <= p.hx + 6.4 * p.k; x++) if (p.cur(x, p.yw)) p.put(x, p.yw, 料[1]); for (let i = 0; i < 6; i++) for (const m of [-1, 1]) p.put(p.hx + m * (1 + (i >> 2)), p.yw + i, 料[i ? 2 : 1]); for (let i = 0; i < 7; i++) for (const m of [-1, 1]) p.put(p.hx + m * Math.max(1, 5 - i), p.yh + 1 + i, 料[2]); return; }
    for (let y = y0; y <= y1; y++) {
      const 胸 = y < p.yw - 1, w = (胸 && !s ? 4.2 : 6.2 + Math.max(0, y - p.yw) * 0.05) * p.k, 里 = p.hx + s * (胸 ? 2 : 0), l = Math.round(s > 0 ? 里 : p.hx - w), r = Math.round(s < 0 ? 里 : p.hx + w);
      for (let x = l; x <= r; x++) { if (在手上(手, x, y) || (胸 && s && !p.cur(x, y))) continue; p.put(x, y, x === l || x === r || y === y1 || y === y0 ? 料[0] : y === p.yw - 1 ? 料[1] : at(料, 0.82 - ((x - l) / (r - l)) * 0.24 - (mod(x - p.hx, 5) === 2 && !胸 ? 0.16 : 0))); }
    }
    if (!s) for (let i = 0; i < 5; i++) for (const m of [-1, 1]) p.put(p.hx + m * 4, p.yh + 1 + i, 料[1]);
  },
});
// 蒙巴萨、桑给巴尔的斯瓦希里人：男子白长衫、小圆帽，妇人裹两幅印花布
const 长衫 = (料, o = {}) => [['净衣', { 料, 花纹: o.花纹, 到: 0.64 }], 裙(料, { 从: -2, 到: 0.9, 正: [6.8, 8.8], 侧: [5.2, 7], 花纹: o.花纹, 边: o.边 }), ...(o.领 === null ? [] : [['衫领', { 料, 沿: o.沿 ?? R.素红 }]]), ...(o.外 ?? []), ['阔袖', { 料, 花纹: o.花纹, 宽: o.袖 ?? 3.4, 起宽: 2.7 }], ['清摆', { 料 }], ['勾边']];
const 裹身 = (料, 花纹, 边, 肤 = R.肤深) => [['净衣', { 料: 肤, 到: 0.6 }], 裙(料, { 从: -2, 到: 0.9, 正: [7, 9], 侧: [5.4, 7], 清: true, 花纹, 边 }), ['顺摆', { 料, 花纹 }], ['wrapdress', { 料, 花纹, 边 }], ['补腕'], ['侧臂']];
const 半身布 = (料, 花纹, 边, 到 = 0.78) => [['净腿'], 裙(料, { 从: -2, 到, 正: [7, 8.6], 侧: [5.2, 6.8], 花纹, 边 }), ['补摆', { 料, 花纹 }]];
人('sw', {
  'townsman': { 从: 'clerk', 上: R.韩白, 下: R.韩白, 肤带: R.肤深, 鞋: R.sogan, 件: [...长衫(R.韩白), ['短发'], ['圆帽', { 绣: R.ochre }]] },
  'townsman-2': { 从: 'townsman', 上: R.韩米, 下: R.韩米, 肤带: R.肤深, 鞋: R.sogan, 件: [...长衫(R.韩米, { 沿: R.sogan }), ['短发'], ['短须', {}], ['圆帽', { 绣: R.teal }]] },
  'townsman-3': { 从: 'clerk', 上: R.蕉灰, 下: R.蕉灰, 肤带: R.肤深, 鞋: R.sogan, 件: [...长衫(R.蕉灰, { 沿: R.韩白 }), ['短发'], ['圆帽', { 绣: R.red }]] },
  'merchant': { 从: 'clerk', 上: R.韩白, 下: R.韩白, 肤带: R.肤深, 鞋: R.sogan, 件: [...长衫(R.韩白, { 袖: 3.8, 外: [['坎肩', { 料: R.玄绸, 到: 0.7 }], ['腰带', { 料: R.red, 高: 3 }], ['jambiya']] }), ['短发'], ['turban2', { 料: R.韩白, 花纹: 花.竖(R.韩白, R.ochre, 6, 1), 宽: 10.4, 尾: true }], ['beard', { 长: 1 }]] },
  'merchant-2': { 从: 'townsman', 上: R.韩米, 下: R.韩米, 肤带: R.肤深, 鞋: R.sogan, 件: [...长衫(R.韩米, { 袖: 3.8, 外: [['坎肩', { 料: R.wine, 到: 0.7 }], ['腰带', { 料: R.teal, 高: 3 }], ['jambiya']] }), ['短发'], ['turban2', { 料: R.ochre, 花纹: 花.格(R.ochre, R.red, 5), 宽: 10.4, 尾: true }], ['beard', { 料: R.grey, 长: 2 }]] },
  'porter': { 从: 'stevedore-2', 上: R.肤深, 下: R.肤深, 肤带: R.肤深, 赤脚: true, 件: [['光膛'], ...半身布(R.韩米, 花.横(R.韩米, R.indigo, 9, 2), R.indigo), ['侧臂'], ['搭肩', { 料: R.素红, 花纹: 花.横(R.素红, R.韩白, 5, 1) }], ['短发'], ['headband', { 料: R.韩白 }]] },
  'porter-2': { 从: 'stevedore', 上: R.肤深, 下: R.肤深, 肤带: R.肤深, 赤脚: true, 件: [['光膛'], ...半身布(R.indigo, 花.横(R.indigo, R.韩白, 9, 1), R.韩白), ['侧臂'], ['搭肩', { 料: R.韩白, 花纹: 花.横(R.韩白, R.indigo, 5, 1) }], ['短发'], ['圆帽', { 料: R.hemp, 绣: R.brown }]] },
  'sailor': { 从: 'stevedore-3', 上: R.韩白, 下: R.肤深, 肤带: R.肤深, 赤脚: true, 件: [['净衣', { 料: R.韩白 }], ...半身布(R.red, 花.格(R.red, R.ochre, 5), R.ochre), ['露臂', {}], ['腰带', { 料: R.ochre, 高: 3 }], ['侧臂', { 袖: R.韩白 }], ['衫领', { 沿: R.teal, 长: 7 }], ['短发'], ['turban2', { 料: R.red, 花纹: 花.格(R.red, R.韩白, 4), 宽: 9.4, 尾: true }]] },
  'sailor-2': { 从: 'stevedore', 上: R.肤深, 下: R.肤深, 肤带: R.肤深, 赤脚: true, 件: [['光膛'], ...半身布(R.teal, 花.格(R.teal, R.韩白, 6), R.韩白), ['腰带', { 料: R.red, 高: 3 }], ['侧臂'], ['短发'], ['turban2', { 料: R.韩白, 花纹: 花.格(R.韩白, R.teal, 4), 宽: 9.4, 尾: true }]] },
  'vendor': { 从: 'stevedore-2', 上: R.韩米, 下: R.肤深, 肤带: R.肤深, 赤脚: true, 件: [['净衣', { 料: R.韩米 }], ...半身布(R.sage, 花.横(R.sage, R.韩米, 8, 2), R.韩米), ['露臂', {}], ['腰带', { 料: R.wine, 高: 3 }], ['侧臂', { 袖: R.韩米 }], ['衫领', { 沿: R.sogan, 长: 7 }], ['短发'], ['圈筐', { 果: [R.ochre, R.sage, R.帕黄] }]] },
  'vendor-2': { 从: 'townswoman-3', 上: R.肤深, 下: R.ochre, 肤带: R.肤深, 赤脚: true, 件: [...裹身(R.ochre, 花.印花(R.ochre, R.wine, R.韩白), R.wine), ['kerchief', { 料: R.wine, 花纹: 花.点(R.wine, R.ochre, 4), 深: 7, 结: '后' }], ['圈筐', { 果: [R.red, R.sage, R.ochre] }], ['女短发', { 下: true }]] },
  'woman': { 从: 'townswoman', 上: R.肤深, 下: R.素红, 肤带: R.肤深, 赤脚: true, 件: [...裹身(R.素红, 花.印花(R.素红, R.韩白, R.帕黄), R.韩白), ['sleek'], ['罩布', { 料: R.素红, 花纹: 花.印花(R.素红, R.韩白, R.帕黄), 边: R.韩白 }]] },
  'woman-2': { 从: 'townswoman-2', 上: R.肤深, 下: R.indigo, 肤带: R.肤深, 赤脚: true, 件: [...裹身(R.indigo, 花.印花(R.indigo, R.韩青, R.韩白), R.韩白), ['sleek'], ['罩布', { 料: R.韩白, 花纹: 花.印花(R.韩白, R.indigo, R.red), 边: R.indigo }]] },
  'woman-3': { 从: 'townswoman-3', 上: R.肤深, 下: R.帕黄, 肤带: R.肤深, 赤脚: true, 件: [...裹身(R.帕黄, 花.印花(R.帕黄, R.sogan, R.red), R.sogan), ['shawl', { 料: R.帕黄, 花纹: 花.印花(R.帕黄, R.sogan, R.red), 深: 10, 开: 0.4 }], ['kerchief', { 料: R.sogan, 花纹: 花.点(R.sogan, R.帕黄, 4), 深: 7, 结: '后' }], ['beads', {}], ['女短发', { 下: true }]] },
  'child': { 从: 'child', 上: R.韩白, 下: R.韩白, 肤带: R.肤深, 赤脚: true, 件: [['净衣', { 料: R.韩白 }], ['补腕', { 料: R.韩白 }], ['净腿'], 裙(R.韩白, { 从: -2, 到: 0.82, 正: [5.4, 7], 侧: [4.4, 5.8] }), ['衫领', { 长: 6 }], ['勾边'], ['短发'], ['圆帽', { 绣: R.red, 深: 4.6 }]] },
  'child-2': { 从: 'child', 上: R.肤深, 下: R.素红, 肤带: R.肤深, 赤脚: true, 件: [['光膛'], ['补腕'], ['净腿'], 裙(R.素红, { 从: -2, 到: 0.82, 正: [5.4, 7], 侧: [4.4, 5.8], 花纹: 花.印花(R.素红, R.韩白, R.帕黄, 6) }), ['wrapdress', { 料: R.素红, 花纹: 花.印花(R.素红, R.韩白, R.帕黄, 6), 边: R.韩白 }], ['侧臂', { 粗: 1.8 }], ['短发']] },
});
// 利马和安第斯：方披风、毡帽、护耳帽；妇人披肩别一枚大别针；利马的夫人用黑绸巾蒙面，只露一只眼
const 织 = 花.织条, 安裙 = (料, 边, 边二) => (x, y) => (y > 51 && y < 54 ? 边 : y === 50 || y === 55 ? 边二 : 料);
const 安女 = (上, 披, 花纹, 边) => [['净衣', { 料: 上, 到: 0.6 }], ['腰带', { 料: 边, 高: 3 }], ['阔袖', { 料: 上, 宽: 2.8, 起宽: 2.5, 垂: 0 }], ['勾边'], ['sleek', { 分: R.肤铜[2] }], ['别肩', { 料: 披, 花纹, 边 }], ['braids', { 长: 13, 绳: 边[3] }]];
const 夫人裙 = (料) => (x, y) => (y === 50 || y === 51 || y === 53 ? R.玄绸 : y > 55 && y < 58 ? R.linen : 料);
人('pe', {
  'townsman': { 从: 'townsman', 上: R.韩米, 下: R.brown, 袜: R.韩米, 肤带: R.肤铜, 鞋: R.sogan, 件: [['方披', { 料: R.素红, 花纹: 织(R.素红, R.帕黄, R.indigo, 9), 边: R.帕黄 }], ['勾边'], ['短发'], 帽({ 料: R.sogan, 檐: 12, 高: 3, 深: 5.4, 翘: -1, 带: R.wine })] },
  'townsman-2': { 从: 'clerk', 上: R.韩白, 下: R.slate, 袜: R.韩白, 肤带: R.肤铜, 鞋: R.sogan, 件: [['方披', { 料: R.grey, 花纹: 织(R.grey, R.韩白, R.brown, 8), 边: R.韩白 }], ['勾边'], ['短发'], 帽({ 料: R.black, 檐: 12.5, 高: 3, 深: 5.4, 带: R.grey })] },
  'townsman-3': { 从: 'shipwright', 上: R.韩米, 下: R.indigo, 袜: R.韩米, 肤带: R.肤铜, 鞋: R.sogan, 去胡: true, 件: [['方披', { 料: R.teal, 花纹: 织(R.teal, R.帕黄, R.素红, 9), 边: R.素红 }], ['勾边'], ['短发'], 帽({ 料: R.hemp, 檐: 12, 高: 3, 深: 5.4, 翘: -1, 带: R.素红 })] },
  'porter': { 从: 'stevedore-2', 上: R.brown, 下: R.肤铜, 肤带: R.肤铜, 赤脚: true, 件: [['净衣', { 料: R.brown }], ...半身布(R.brown, 花.横(R.brown, R.帕黄, 30, 0), R.素红, 0.74), ['露臂', {}], ['腰带', { 料: R.素红, 高: 3 }], ['侧臂', { 袖: R.brown }], ['衫领', { 沿: R.帕黄, 长: 6 }], ['短发'], ['背筐', {}], ['护耳帽', { 料: R.素红 }]] },
  'porter-2': { 从: 'stevedore', 上: R.hemp, 下: R.肤铜, 肤带: R.肤铜, 赤脚: true, 件: [['净衣', { 料: R.hemp }], ...半身布(R.hemp, undefined, R.teal, 0.74), ['露臂', {}], ['腰带', { 料: R.teal, 高: 3 }], ['侧臂', { 袖: R.hemp }], ['衫领', { 沿: R.teal, 长: 6 }], ['短发'], ['背筐', { 货: [R.韩白, R.grey], 带: R.teal }], ['护耳帽', { 料: R.teal, 纹: R.素红 }]] },
  'vendor': { 从: 'townswoman-3', 上: R.韩白, 下: R.毯蓝, 下花: 安裙(R.毯蓝, R.素红, R.帕黄), 肤带: R.肤铜, 赤脚: true, 件: [...安女(R.韩白, R.素红, 织(R.素红, R.帕黄, R.韩白, 8), R.帕黄), ['背筐', { 货: [R.帕黄, R.sage, R.素红], 带: R.帕黄 }], 帽({ 料: R.hemp, 檐: 11, 高: 2, 深: 4.6, 带: R.素红 })] },
  'vendor-2': { 从: 'townswoman-2', 上: R.韩米, 下: R.brown, 下花: 安裙(R.brown, R.帕黄, R.素红), 肤带: R.肤铜, 赤脚: true, 件: [...安女(R.韩米, R.sage, 织(R.sage, R.韩白, R.wine, 8), R.wine), ['背筐', { 货: [R.sogan, R.韩米, R.sage], 带: R.wine }], 帽({ 料: R.sogan, 檐: 11, 高: 2, 深: 4.6, 带: R.帕黄 })] },
  'woman': { 从: 'townswoman', 上: R.韩白, 下: R.black, 下花: 安裙(R.black, R.素红, R.帕黄), 肤带: R.肤铜, 赤脚: true, 件: [...安女(R.韩白, R.毯红, 织(R.毯红, R.韩白, R.indigo, 8), R.帕黄), ['平头布', { 料: R.black }]] },
  'woman-2': { 从: 'townswoman-3', 上: R.韩米, 下: R.毯红, 下花: 安裙(R.毯红, R.indigo, R.韩白), 肤带: R.肤铜, 赤脚: true, 件: [...安女(R.韩米, R.毯蓝, 织(R.毯蓝, R.素红, R.韩白, 8), R.素红), ['平头布', { 料: R.毯蓝, 边: R.帕黄 }]] },
  'woman-3': { 从: 'townswoman-2', 上: R.韩白, 下: R.sage, 下花: 安裙(R.sage, R.韩白, R.wine), 肤带: R.肤铜, 赤脚: true, 件: [...安女(R.韩白, R.sogan, 织(R.sogan, R.帕黄, R.素红, 8), R.韩白), ['平头布', { 料: R.sogan, 边: R.韩白 }]] },
  'lady': { 从: 'townswoman-2', 上: R.玄绸, 下: R.毯红, 下花: 夫人裙(R.毯红), 肤带: R.肤浅, 鞋: R.wine, 件: [['蒙面', { 裙: R.毯红 }]] },
  'lady-2': { 从: 'townswoman-3', 上: R.玄绸, 下: R.teal, 下花: 夫人裙(R.teal), 肤带: R.肤浅, 鞋: R.wine, 件: [['蒙面', { 裙: R.teal }]] },
  'lady-3': { 从: 'townswoman', 上: R.玄绸, 下: R.帕黄, 下花: 夫人裙(R.帕黄), 肤带: R.肤铜, 鞋: R.wine, 件: [['蒙面', { 裙: R.帕黄 }]] },
  'child': { 从: 'child', 上: R.韩米, 下: R.brown, 肤带: R.肤铜, 赤脚: true, 件: [['净衣', { 料: R.韩米 }], ['补腕', { 料: R.韩米 }], ['方披', { 料: R.素红, 花纹: 织(R.素红, R.韩白, R.indigo, 8), 边: R.帕黄, 长: 0.3 }], ['勾边'], ['短发'], ['护耳帽', { 料: R.indigo }]] },
  'child-2': { 从: 'child', 上: R.韩白, 下: R.毯蓝, 肤带: R.肤铜, 赤脚: true, 件: [['净衣', { 料: R.韩白 }], ['补腕', { 料: R.韩白 }], ['净腿'], 裙(R.毯蓝, { 从: -2, 到: 0.86, 正: [5.4, 8], 侧: [4.4, 6.4], 花纹: 花.横(R.毯蓝, R.素红, 20, 3) }), ['腰带', { 料: R.素红, 高: 2 }], ['勾边'], ['短发'], ['别肩', { 料: R.帕黄, 花纹: 织(R.帕黄, R.素红, R.indigo, 8), 边: R.素红, 深: 9 }], ['braids', { 长: 9, 绳: R.素红[3] }]] },
});
// 北美东岸的原住民：呢毯披肩、鹿皮绑腿，头发束起插一两根羽毛
人('na', {
  'townsman': { 从: 'stevedore-2', 上: R.韩白, 下: R.鹿皮, 肤带: R.肤赭, 鞋: R.鹿皮, 件: [['净衣', { 料: R.韩白 }], ['绑腿', {}], 裙(R.韩白, { 从: -1, 到: 0.7, 正: [6.8, 7.6] }), ['补摆', { 料: R.韩白 }], ['遮布', { 料: R.毯蓝 }], ['衫领', { 沿: R.sogan, 长: 7 }], ['勾边'], ['大披', { 料: R.毯红, 边: R.韩白, 到: 0.72, 开: 3.4 }], ['beads', { 色: hex('#efe9d8') }], ['束发羽', { 羽: 2 }]] },
  'townsman-2': { 从: 'stevedore-3', 上: R.肤赭, 下: R.鹿皮, 肤带: R.肤赭, 鞋: R.鹿皮, 件: [['光膛'], ['绑腿', { 带: R.帕黄 }], ['遮布', { 料: R.毯红 }], ['大披', { 料: R.毯蓝, 边: R.韩白, 到: 0.72, 开: 3.4 }], ['beads', { 色: hex('#efe9d8') }], ['束发羽', { 羽: 1, 绳: R.帕黄 }]] },
  'townsman-3': { 从: 'stevedore', 上: R.faded, 下: R.鹿皮, 肤带: R.肤赭, 鞋: R.鹿皮, 件: [['净衣', { 料: R.faded }], ['绑腿', { 带: R.teal }], 裙(R.faded, { 从: -1, 到: 0.7, 正: [6.8, 7.6] }), ['补摆', { 料: R.faded }], ['遮布', { 料: R.sogan }], ['衫领', { 沿: R.韩白, 长: 7 }], ['勾边'], ['大披', { 料: R.韩米, 边: R.sogan, 到: 0.72, 开: 3.4 }], ['beads', { 色: hex('#7a5a9a') }], ['束发羽', { 羽: 2, 绳: R.teal }]] },
  'woman': { 从: 'townswoman', 上: R.韩白, 下: R.鹿皮, 肤带: R.肤赭, 鞋: R.鹿皮, 件: [['净衣', { 料: R.韩白, 到: 0.6 }], 裙(R.鹿皮, { 从: -2, 到: 0.88, 正: [7, 9.6], 侧: [5.4, 7.4], 清: true, 花纹: (x, y) => (y > 48 && y < 51 ? R.素红 : y > 52 && mod(x, 2) ? R.sogan : R.鹿皮) }), ['顺摆', { 料: R.鹿皮 }], ['腰带', { 料: R.素红, 高: 2 }], ['侧臂', { 袖: R.韩白, 袖到: 0.8 }], ['勾边'], ['sleek', { 分: R.肤赭[2] }], ['大披', { 料: R.毯蓝, 边: R.韩白, 到: 0.66, 开: 3.6, 宽: 10.8 }], ['beads', { 色: hex('#efe9d8') }], ['braids', { 长: 19, 绳: hex('#c9543c') }]] },
  'woman-2': { 从: 'townswoman-3', 上: R.faded, 下: R.毯红, 肤带: R.肤赭, 鞋: R.鹿皮, 件: [['净衣', { 料: R.faded, 到: 0.6 }], 裙(R.毯红, { 从: -2, 到: 0.88, 正: [7, 9.6], 侧: [5.4, 7.4], 清: true, 花纹: (x, y) => (y > 48 && y < 51 ? R.帕黄 : y === 52 ? R.韩白 : R.毯红) }), ['顺摆', { 料: R.毯红 }], ['腰带', { 料: R.帕黄, 高: 2 }], ['侧臂', { 袖: R.faded, 袖到: 0.8 }], ['勾边'], ['sleek', { 分: R.肤赭[2] }], ['大披', { 料: R.韩米, 边: R.素红, 到: 0.66, 开: 3.6, 宽: 10.8 }], ['beads', { 色: hex('#7a5a9a') }], ['braids', { 长: 19, 绳: hex('#efe9d8') }]] },
  'hunter': { 从: 'stevedore-3', 上: R.鹿皮, 下: R.鹿皮, 肤带: R.肤赭, 鞋: R.sogan, 件: [['净衣', { 料: R.鹿皮 }], ['绑腿', { 料: R.皮褐, 带: R.毯蓝 }], 裙(R.鹿皮, { 从: -1, 到: 0.74, 正: [6.8, 8], 花纹: (x, y) => (y > 42 && mod(x, 2) ? R.sogan : R.鹿皮) }), ['补摆', { 料: R.鹿皮 }], ['腰带', { 料: R.素红, 高: 3 }], ['阔袖', { 料: R.鹿皮, 宽: 2.8, 起宽: 2.6, 垂: 0 }], ['衫领', { 沿: R.sogan, 长: 7 }], ['勾边'], ['皮捆'], ['束发羽', { 羽: 1 }]] },
  'hunter-2': { 从: 'stevedore-2', 上: R.sage, 下: R.鹿皮, 肤带: R.肤赭, 鞋: R.sogan, 件: [['净衣', { 料: R.sage }], ['绑腿', { 带: R.帕黄 }], 裙(R.sage, { 从: -1, 到: 0.74, 正: [6.8, 8] }), ['补摆', { 料: R.sage }], ['腰带', { 料: R.帕黄, 高: 3 }], ['阔袖', { 料: R.sage, 宽: 2.8, 起宽: 2.6, 垂: 0 }], ['衫领', { 沿: R.韩米, 长: 7 }], ['勾边'], ['皮捆'], ['束发羽', { 羽: 1, 绳: R.帕黄 }]] },
});
// 住在英国殖民地的非洲人：粗呢外套、马裤、围裙、头巾、水手短褂
const 短褂 = (料, 衫, 花纹) => [['净衣', { 料 }], ['前幅', { 料: 衫, 花纹, 沿: 料 }], ['勾边']], 长裤 = (料, 到 = 0.88) => ['净腿', { 料, 从: 0.63, 到 }];
人('af', {
  'townsman': { 从: 'clerk', 上: R.brown, 下: R.black, 袜: R.white, 外套: true, 襟: R.slate, 头: 'tricorne', 肤带: R.肤深, 件: [['短发']] },
  'townsman-2': { 从: 'townsman', 上: R.slate, 下: R.brown, 袜: R.hemp, 外套: true, 襟: R.ochre, 肤带: R.肤深, 件: [['阔袖', { 料: R.slate, 宽: 2.7, 起宽: 2.5, 垂: 0 }], ['短发'], 帽({ 料: R.black, 檐: 11.5, 高: 3, 深: 5.6, 带: R.wine })] },
  'townsman-3': { 从: 'stevedore-3', 上: R.linen, 下: R.brown, 肤带: R.肤深, 件: [['净衣', { 料: R.linen }], 长裤(R.brown), ['围布', { 料: R.皮褐 }], ['勾边'], ['collar', { 料: R.red, 宽: 4, 深: 2 }], ['短发'], ['kerchief', { 料: R.indigo, 深: 6, 结: '后' }]] },
  'porter': { 从: 'stevedore', 上: R.linen, 下: R.hemp, 肤带: R.肤深, 件: [['净衣', { 料: R.linen }], ['坎肩', { 料: R.brown, 边: R.hemp, 到: 0.62, 开: 2 }], 长裤(R.hemp), ['勾边'], ['collar', { 料: R.red, 宽: 4, 深: 2 }], ['短发'], ['圆帽', { 料: R.grey, 深: 6, 收: 0.8 }]] },
  'porter-2': { 从: 'stevedore-2', 上: R.faded, 下: R.brown, 肤带: R.肤深, 件: [['净衣', { 料: R.faded }], ['坎肩', { 料: R.wine, 边: R.hemp, 到: 0.62, 开: 2 }], 长裤(R.brown), ['勾边'], ['短发'], ['kerchief', { 料: R.linen, 花纹: 花.点(R.linen, R.red, 4), 深: 6, 结: '后' }]] },
  'woman': { 从: 'townswoman', 上: R.indigo, 下: R.brown, 肤带: R.肤深, 件: [['净衣', { 料: R.indigo, 到: 0.6 }], ['阔袖', { 料: R.indigo, 宽: 2.7, 起宽: 2.5, 垂: 0, 里: R.linen }], ['勾边'], ['shawl', { 料: R.linen, 深: 7, 开: 0.4 }], ['apron', { 料: R.linen }], ['sleek'], ['kerchief', { 料: R.linen, 深: 7, 结: '后' }], ['女短发', { 下: true }]] },
  'woman-2': { 从: 'townswoman-3', 上: R.wine, 下: R.slate, 肤带: R.肤深, 件: [['净衣', { 料: R.wine, 到: 0.6 }], ['阔袖', { 料: R.wine, 宽: 2.7, 起宽: 2.5, 垂: 0, 里: R.linen }], ['勾边'], ['shawl', { 料: R.faded, 花纹: 花.格(R.faded, R.linen, 5), 深: 7, 开: 0.4 }], ['apron', { 料: R.hemp }], ['sleek'], ['kerchief', { 料: R.red, 花纹: 花.格(R.red, R.cream, 5), 深: 7, 结: '后' }], ['女短发', { 下: true }]] },
  'woman-3': { 从: 'townswoman-2', 上: R.sage, 下: R.hemp, 肤带: R.肤深, 件: [['净衣', { 料: R.sage, 到: 0.6 }], ['阔袖', { 料: R.sage, 宽: 2.7, 起宽: 2.5, 垂: 0, 里: R.linen }], ['勾边'], ['shawl', { 料: R.linen, 深: 7, 开: 0.4 }], ['sleek'], ['kerchief', { 料: R.ochre, 花纹: 花.点(R.ochre, R.wine, 4), 深: 7 }], ['圈筐', { 圈: R.ochre, 果: [R.linen, R.faded, R.linen] }], ['女短发', { 下: true }]] },
  'sailor': { 从: 'stevedore-2', 上: R.indigo, 下: R.linen, 肤带: R.肤深, 件: [...短褂(R.indigo, R.linen, 花.横(R.linen, R.red, 4, 1)), 长裤(R.linen), ['collar', { 料: R.red, 宽: 4, 深: 2 }], ['短发'], ['圆帽', { 料: R.red, 深: 6, 收: 0.76, 高: 2 }]] },
  'sailor-2': { 从: 'stevedore-3', 上: R.slate, 下: R.hemp, 肤带: R.肤深, 件: [...短褂(R.slate, R.linen, 花.格(R.linen, R.indigo, 4)), 长裤(R.hemp), ['collar', { 料: R.ochre, 宽: 4, 深: 2 }], ['短发'], ['kerchief', { 料: R.indigo, 花纹: 花.点(R.indigo, R.linen, 4), 深: 6, 结: '后' }]] },
});
// 好望角的科伊科伊人：及膝的皮披风，羊毛朝里；妇人戴铜镯
const 皮裙 = (o = {}) => 裙(R.皮褐, { 从: -2, 到: 0.88, 正: [7, 8.8], 侧: [5.4, 7], 清: true, ...o });
人('kh', {
  'townsman': { 从: 'stevedore-2', 上: R.肤蜜, 下: R.肤蜜, 肤带: R.肤蜜, 鞋: R.皮褐, 件: [['光膛'], ['净腿'], ['遮布', { 料: R.皮褐, 边: R.铜色, 长: 12 }], ['大披', { 料: R.皮褐, 里: R.羊毛, 到: 0.77, 开: 3.6, 缝: 8 }], ['beads', { 色: hex('#e39650') }], ['短发'], ['kerchief', { 料: R.sogan, 深: 5, 高: 1, 宽: 0.2 }]] },
  'townsman-2': { 从: 'stevedore', 上: R.肤蜜, 下: R.肤蜜, 肤带: R.肤蜜, 鞋: R.皮褐, 件: [['光膛'], ['净腿'], ['遮布', { 料: R.sogan, 边: R.铜色, 长: 12 }], ['大披', { 料: R.鹿皮, 里: R.羊毛, 到: 0.77, 开: 3.6, 缝: 8 }], ['beads', { 色: hex('#efe9d8') }], ['短发'], ['kerchief', { 料: R.皮褐, 深: 5, 高: 1, 宽: 0.2 }]] },
  'woman': { 从: 'townswoman', 上: R.肤蜜, 下: R.皮褐, 肤带: R.肤蜜, 赤脚: true, 件: [['净衣', { 料: R.肤蜜, 到: 0.6 }], 皮裙(), ['顺摆', { 料: R.皮褐 }], ['wrapdress', { 料: R.皮褐, 边: R.羊毛 }], ['补腕'], ['侧臂'], ['遮布', { 料: R.鹿皮, 边: R.铜色, 半: 4, 长: 13 }], ['镯'], ['sleek'], ['大披', { 料: R.sogan, 里: R.羊毛, 到: 0.62, 开: 4, 宽: 10.6, 缝: 8 }], ['beads', { 色: hex('#e39650') }], ['kerchief', { 料: R.皮褐, 深: 5.4, 高: 3 }], ['女短发', { 下: true }]] },
  'woman-2': { 从: 'townswoman-3', 上: R.肤蜜, 下: R.sogan, 肤带: R.肤蜜, 赤脚: true, 件: [['净衣', { 料: R.肤蜜, 到: 0.6 }], 裙(R.sogan, { 从: -2, 到: 0.88, 正: [7, 8.8], 侧: [5.4, 7], 清: true }), ['顺摆', { 料: R.sogan }], ['wrapdress', { 料: R.sogan, 边: R.羊毛 }], ['补腕'], ['侧臂'], ['遮布', { 料: R.皮褐, 边: R.韩白, 半: 4, 长: 13 }], ['镯'], ['sleek'], ['大披', { 料: R.鹿皮, 里: R.羊毛, 到: 0.62, 开: 4, 宽: 10.6, 缝: 8 }], ['beads', { 色: hex('#efe9d8') }], ['kerchief', { 料: R.sogan, 深: 5.4, 高: 3 }], ['女短发', { 下: true }]] },
  'herder': { 从: 'stevedore-3', 上: R.肤蜜, 下: R.肤蜜, 肤带: R.肤蜜, 鞋: R.皮褐, 件: [['光膛'], ['净腿'], ['遮布', { 料: R.皮褐, 边: R.羊毛, 长: 12 }], ['大披', { 料: R.sogan, 里: R.羊毛, 到: 0.77, 开: 3.6, 缝: 8 }], ['短发'], ['kerchief', { 料: R.皮褐, 深: 5, 高: 1, 宽: 0.2 }], ['执杆', {}]] },
  'herder-2': { 从: 'stevedore-2', 上: R.肤蜜, 下: R.肤蜜, 肤带: R.肤蜜, 鞋: R.皮褐, 件: [['光膛'], ['净腿'], ['遮布', { 料: R.sogan, 边: R.羊毛, 长: 12 }], ['大披', { 料: R.羊毛, 里: R.皮褐, 到: 0.77, 开: 3.6, 缝: 8 }], ['短发'], ['短须', { 料: R.grey }], ['kerchief', { 料: R.sogan, 深: 5, 高: 1, 宽: 0.2 }], ['执杆', {}]] },
});
// 望加锡来的船工：大格子纱笼，折尖角的头巾
const 纱笼 = (料, 花纹, 到 = 0.88) => [['净腿'], 裙(料, { 从: -2, 到, 正: [7, 8.4], 侧: [5.2, 6.6], 花纹 }), ['补摆', { 料, 花纹 }]];
人('mk', {
  'sailor': { 从: 'stevedore-2', 上: R.肤琉, 下: R.肤琉, 肤带: R.肤琉, 赤脚: true, 件: [['光膛'], ...纱笼(R.毯红, 花.大格(R.毯红, R.wine, R.帕黄), 0.78), ['腰带', { 料: R.indigo, 高: 3 }], ['侧臂'], ['短发'], ['尖头巾', { 料: R.毯红, 花纹: 花.格(R.毯红, R.帕黄, 5) }]] },
  'sailor-2': { 从: 'stevedore-3', 上: R.韩米, 下: R.肤琉, 肤带: R.肤琉, 赤脚: true, 件: [['净衣', { 料: R.韩米 }], ...纱笼(R.indigo, 花.大格(R.indigo, R.black, R.韩白), 0.78), ['露臂', {}], ['腰带', { 料: R.wine, 高: 3 }], ['侧臂', { 袖: R.韩米 }], ['衫领', { 沿: R.indigo, 长: 7 }], ['短发'], ['尖头巾', { 料: R.indigo, 花纹: 花.格(R.indigo, R.韩白, 5) }]] },
  'sailor-3': { 从: 'stevedore', 上: R.肤琉, 下: R.肤琉, 肤带: R.肤琉, 赤脚: true, 件: [['光膛'], ...纱笼(R.sage, 花.大格(R.sage, R.brown, R.韩米), 0.78), ['腰带', { 料: R.ochre, 高: 3 }], ['侧臂'], ['短发'], ['kerchief', { 料: R.韩米, 花纹: 花.格(R.韩米, R.sage, 5), 深: 6, 结: '后' }]] },
  'merchant': { 从: 'clerk', 上: R.wine, 下: R.帕黄, 肤带: R.肤琉, 赤脚: true, 件: [['净衣', { 料: R.wine }], ...纱笼(R.帕黄, 花.大格(R.帕黄, R.ochre, R.wine), 0.9), ['衫领', { 沿: R.帕黄, 长: 15 }], ['腰带', { 料: R.韩白, 高: 3 }], ['阔袖', { 料: R.wine, 宽: 2.9, 起宽: 2.6, 垂: 0 }], ['清摆', { 料: R.帕黄 }], ['勾边'], ['短剑'], ['短发'], ['短须', {}], ['尖头巾', { 料: R.wine, 花纹: 花.格(R.wine, R.帕黄, 4), 尖: 6 }]] },
  'merchant-2': { 从: 'townsman', 上: R.teal, 下: R.毯红, 肤带: R.肤琉, 赤脚: true, 件: [['净衣', { 料: R.teal }], ...纱笼(R.毯红, 花.大格(R.毯红, R.wine, R.韩米), 0.9), ['衫领', { 沿: R.帕黄, 长: 15 }], ['腰带', { 料: R.帕黄, 高: 3 }], ['阔袖', { 料: R.teal, 宽: 2.9, 起宽: 2.6, 垂: 0 }], ['清摆', { 料: R.毯红 }], ['勾边'], ['短剑'], ['短发'], ['尖头巾', { 料: R.毯红, 花纹: 花.格(R.毯红, R.韩米, 4), 尖: 6 }]] },
  'diver': { 从: 'stevedore-3', 上: R.肤琉, 下: R.肤琉, 肤带: R.肤琉, 赤脚: true, 件: [['光膛'], ...纱笼(R.韩米, 花.大格(R.韩米, R.hemp, R.indigo), 0.72), ['腰带', { 料: R.indigo, 高: 2 }], ['侧臂'], ['网袋'], ['湿发']] },
  'diver-2': { 从: 'stevedore-2', 上: R.肤琉, 下: R.肤琉, 肤带: R.肤琉, 赤脚: true, 件: [['光膛'], ...纱笼(R.black, 花.大格(R.black, R.slate, R.素红), 0.72), ['腰带', { 料: R.素红, 高: 2 }], ['侧臂'], ['网袋'], ['湿发']] },
  'cook': { 从: 'stevedore', 上: R.韩白, 下: R.肤琉, 肤带: R.肤琉, 赤脚: true, 件: [['净衣', { 料: R.韩白 }], ...纱笼(R.brown, 花.大格(R.brown, R.sogan, R.帕黄), 0.8), ['露臂', {}], ['衫领', { 沿: R.brown, 长: 7 }], ['腰带', { 料: R.ochre, 高: 3 }], ['短发'], ['kerchief', { 料: R.韩白, 深: 6, 结: '后' }], ['执杆', { 头: '勺', 料: R.straw, 上: -19, 下: 4, 袖: R.韩白, 布: 花.大格(R.brown, R.sogan, R.帕黄) }]] },
  'cook-2': { 从: 'stevedore-2', 上: R.肤琉, 下: R.肤琉, 肤带: R.肤琉, 赤脚: true, 件: [['光膛'], ...纱笼(R.素红, 花.大格(R.素红, R.wine, R.韩白), 0.8), ['腰带', { 料: R.韩白, 高: 3 }], ['短发'], ['kerchief', { 料: R.ochre, 深: 6, 结: '后' }], ['执杆', { 头: '勺', 料: R.straw, 上: -19, 下: 4, 布: 花.大格(R.素红, R.wine, R.韩白) }]] },
});
// 澳洲北岸的原住民：换来的素色布围在腰上，男子拿鱼叉，妇人背着编篮。不画仪式上的身体彩绘
const 素围 = (料, 边, 到 = 0.76) => 半身布(料, undefined, 边, 到);
人('yo', {
  'man': { 从: 'stevedore-2', 上: R.肤夜, 下: R.肤夜, 肤带: R.肤夜, 赤脚: true, 件: [['光膛'], ...素围(R.素红, R.素红), ['腰带', { 料: R.straw, 高: 2 }], ['短发'], ['headband', { 料: R.韩米 }], ['短须', { 长: 3 }], ['执杆', { 头: '叉', 布: () => R.素红 }]] },
  'man-2': { 从: 'stevedore-3', 上: R.肤夜, 下: R.肤夜, 肤带: R.肤夜, 赤脚: true, 件: [['光膛'], ...素围(R.indigo, R.indigo), ['腰带', { 料: R.straw, 高: 2 }], ['侧臂'], ['短发'], ['短须', { 料: R.grey, 长: 3 }], ['headband', { 料: R.素红 }]] },
  'man-3': { 从: 'stevedore', 上: R.肤夜, 下: R.肤夜, 肤带: R.肤夜, 赤脚: true, 件: [['光膛'], ...素围(R.韩米, R.韩米), ['腰带', { 料: R.素红, 高: 2 }], ['短发'], ['执杆', { 头: '叉', 布: () => R.韩米 }]] },
  'woman': { 从: 'townswoman', 上: R.肤夜, 下: R.素红, 肤带: R.肤夜, 赤脚: true, 件: [...裹身(R.素红, undefined, R.素红, R.肤夜), ['女短发'], ['编篮', {}]] },
  'woman-2': { 从: 'townswoman-3', 上: R.肤夜, 下: R.indigo, 肤带: R.肤夜, 赤脚: true, 件: [...裹身(R.indigo, undefined, R.韩米, R.肤夜), ['女短发'], ['编篮', { 纹: [R.韩白, R.素红] }]] },
  'woman-3': { 从: 'townswoman-2', 上: R.肤夜, 下: R.韩米, 肤带: R.肤夜, 赤脚: true, 件: [...裹身(R.韩米, undefined, R.sogan, R.肤夜), ['女短发'], ['发带', { 料: R.素红 }]] },
  'youth': { 从: 'child', 上: R.肤夜, 下: R.肤夜, 肤带: R.肤夜, 赤脚: true, 件: [['光膛'], ['补腕'], ['净腿'], 裙(R.indigo, { 从: -2, 到: 0.78, 正: [5.4, 6.4], 侧: [4.4, 5.2] }), ['腰带', { 料: R.straw, 高: 2 }], ['侧臂', { 粗: 1.8 }], ['短发'], ['headband', { 料: R.素红 }]] },
  'youth-2': { 从: 'child', 上: R.肤夜, 下: R.素红, 肤带: R.肤夜, 赤脚: true, 件: [['光膛'], ['补腕'], ['净腿'], 裙(R.素红, { 从: -2, 到: 0.8, 正: [5.4, 6.8], 侧: [4.4, 5.6] }), ['wrapdress', { 料: R.素红, 边: R.韩米 }], ['侧臂', { 粗: 1.8 }], ['短发']] },
});
// 埃及的农人和脚夫：蓝长衫、毡小帽；妇人黑长袍，头上顶水罐
人('eg', {
  'porter': { 从: 'stevedore-2', 上: R.靛衫, 下: R.靛衫, 肤带: R.肤棕, 赤脚: true, 件: [...长衫(R.靛衫, { 沿: R.韩白, 袖: 4.4, 外: [['腰带', { 料: R.素红, 高: 2 }]] }), ['搭肩', { 料: R.straw, 花纹: 花.横(R.straw, R.sogan, 3, 1), 长: 13 }], ['短发'], ['短须', {}], ['圆帽', { 料: R.hemp, 高: 2, 收: 0.74 }]] },
  'porter-2': { 从: 'stevedore-3', 上: R.韩米, 下: R.韩米, 肤带: R.肤棕, 赤脚: true, 件: [...长衫(R.韩米, { 沿: R.靛衫, 袖: 4.4, 外: [['腰带', { 料: R.靛衫, 高: 2 }]] }), ['短发'], ['圆帽', { 料: R.sogan, 高: 2, 收: 0.74 }]] },
  'porter-3': { 从: 'stevedore', 上: R.indigo, 下: R.indigo, 肤带: R.肤深, 赤脚: true, 件: [...长衫(R.indigo, { 沿: R.faded, 袖: 4.4, 外: [['腰带', { 料: R.韩米, 高: 2 }]] }), ['短发'], ['turban2', { 料: R.韩白, 芯: R.sogan, 宽: 9.6 }]] },
  'woman': { 从: 'townswoman', 上: R.玄绸, 下: R.玄绸, 肤带: R.肤棕, 赤脚: true, 件: [['净衣', { 料: R.玄绸 }], 裙(R.玄绸, { 从: 0, 到: 0.9, 正: [7.6, 10], 侧: [5.8, 7.8], 清: true }), ['顺摆', { 料: R.玄绸 }], ['直身', { 料: R.玄绸 }], ['衫领', { 沿: R.素红 }], ['阔袖', { 料: R.玄绸, 宽: 4.4, 里: R.素红 }], ['镯', { 料: R.linen }], ['sleek'], ['罩布', { 料: R.玄绸, 边: R.靛衫, 到: 9 }], ['顶坛', { 料: R.素红 }]] },
  'woman-2': { 从: 'townswoman-3', 上: R.靛衫, 下: R.靛衫, 肤带: R.肤棕, 赤脚: true, 件: [['净衣', { 料: R.靛衫 }], 裙(R.靛衫, { 从: 0, 到: 0.9, 正: [7.6, 10], 侧: [5.8, 7.8], 清: true }), ['顺摆', { 料: R.靛衫 }], ['直身', { 料: R.靛衫 }], ['衫领', { 沿: R.帕黄 }], ['阔袖', { 料: R.靛衫, 宽: 4.4, 里: R.帕黄 }], ['镯', { 料: R.linen }], ['sleek'], ['罩布', { 料: R.玄绸, 边: R.素红, 到: 9 }], ['顶坛', { 料: R.hemp }]] },
  'woman-3': { 从: 'townswoman-2', 上: R.玄绸, 下: R.玄绸, 肤带: R.肤铜, 赤脚: true, 件: [['净衣', { 料: R.玄绸 }], 裙(R.玄绸, { 从: 0, 到: 0.9, 正: [7.6, 10], 侧: [5.8, 7.8], 清: true }), ['顺摆', { 料: R.玄绸 }], ['直身', { 料: R.玄绸 }], ['衫领', { 沿: R.帕黄 }], ['阔袖', { 料: R.玄绸, 宽: 4.4, 里: R.帕黄 }], ['sleek'], ['罩布', { 料: R.靛衫, 边: R.韩白, 到: 11 }]] },
});
// 突尼斯人：白斗篷带风帽，红小帽垂蓝缨
人('tn', {
  'townsman': { 从: 'clerk', 上: R.韩米, 下: R.韩米, 肤带: R.肤铜, 鞋: R.帕黄, 件: [...长衫(R.韩米, { 花纹: 花.竖(R.韩米, R.素红, 6, 1), 沿: R.素红, 外: [['腰带', { 料: R.素红, 高: 3 }]] }), ['大披', { 料: R.韩白, 到: 0.86, 开: 3.4, 敞: 1.6 }], ['风帽', { 料: R.韩白 }], ['短发'], ['短须', {}], ['圆帽', { 料: R.素红, 高: 2, 深: 5.4, 穗: R.indigo }]] },
  'townsman-2': { 从: 'townsman', 上: R.靛衫, 下: R.靛衫, 肤带: R.肤铜, 鞋: R.帕黄, 件: [...长衫(R.靛衫, { 沿: R.帕黄, 外: [['腰带', { 料: R.帕黄, 高: 3 }]] }), ['大披', { 料: R.韩米, 到: 0.86, 开: 3.4, 敞: 1.6 }], ['风帽', { 料: R.韩米 }], ['短发'], ['圆帽', { 料: R.素红, 高: 2, 深: 5.4, 穗: R.indigo }]] },
  'townsman-3': { 从: 'clerk', 上: R.sage, 下: R.sage, 肤带: R.肤铜, 鞋: R.帕黄, 件: [...长衫(R.sage, { 沿: R.韩白, 外: [['腰带', { 料: R.wine, 高: 3 }]] }), ['大披', { 料: R.韩白, 到: 0.86, 开: 3.4, 敞: 1.6 }], ['风帽', { 料: R.韩白 }], ['短发'], ['beard', { 长: 2 }], ['turban2', { 料: R.韩白, 芯: R.素红, 宽: 9.8 }]] },
});
for (const [名, 装] of Object.entries(样)) if (/^(sw|pe|na|af|kh|mk|yo|eg|tn)-/.test(名)) 装.件.push(...(装.件.some(([n]) => n === '露臂') ? [['净点', { 料: 装.上 }]] : []), ...(/^stevedore/.test(装.从) && !装.上.includes(装.肤带[2]) ? [['净拳', { 料: 装.上 }]] : []), ['扫尘'], ['补洞']);

for (const [名, 装] of Object.entries(样)) {
  const 站 = {}; // 每个朝向站立帧的头宽，走路时帽子不忽大忽小
  const meta = JSON.parse(readFileSync(new URL(`${装.从}.json`, DIR)));
  const { w, h, px } = readPngRgba(readFileSync(new URL(`${装.从}.png`, DIR)));
  修底(装.从, px, w, meta, !!装.去胡);
  const out = new Uint8Array(px);
  const { frameWidth: W, frameHeight: H, columns, rows } = meta;
  const dirOf = Object.fromEntries(Object.entries(meta.directions).map(([k, v]) => [v, k]));
  const 是女 = 装.从.startsWith('townswoman') || 装.从 === 'vendor';
  const 是童 = 装.从 === 'child';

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

    // 侧脸的眼睛：眼白挨着瞳仁，就只有一两点。先找到它，连同瞳仁和眼影一起留着，别当头发染黑
    const 面 = dir === 'left' ? -1 : dir === 'right' ? 1 : 0;
    const 侧眼 = new Set();
    if (面) for (let y = top + Math.round((装.从 === 'watchman' ? 12 : 9) * k); y < top + 17 * k; y++) for (let x = 0; x < W; x++) {
      const c = get(x, y);
      if (!c || isSkin(c) || lum(c) < 0.72 || Math.max(...c) - Math.min(...c) > 45 || (x - hx) * 面 < -2 || !get(x + 面 * 2, y)) continue;
      if (![[-1, 0], [1, 0], [0, -1], [-1, -1], [1, -1], [面 * 2, 0], [面 * 2, -1]].some(([u, v]) => { const q = get(x + u, y + v); return q && lum(q) < 0.2; })) continue;
      for (let v = -2; v <= 1; v++) for (let u = -1; u <= 3; u++) {
        const q = get(x + 面 * u, y + v);
        const 白 = q && lum(q) >= 0.72 && Math.max(...q) - Math.min(...q) <= 45;
        if (q && (lum(q) < 0.12 || 白 || (q[0] >= q[2] && lum(q) < 0.6))) 侧眼.add(`${x + 面 * u},${y + v}`); // 头盔的蓝边、金边不算眼睛
      }
    }
    for (let y = top; y <= bot; y++) for (let x = 0; x < W; x++) {
      const c = get(x, y);
      if (!c) continue;
      const v = lum(c), skin = isSkin(c);
      if (y < yh) {
        if (侧眼.has(`${x},${y}`)) continue;
        // 全流派统一把原图棕发高光转成发色（之前漏了老城，导致背向后脑勺露出一道肉色秃条）
        const 发光 = !装.光头 && skin && (
          dir === 'up'
            ? y < top + 14.8 * k
            : dir !== 'down'
              ? y < top + 6 * k || (v < 0.46 && y < top + 13.5 * k && (x - hx) * (dir === 'left' ? -1 : 1) < 1.8)
              : y < top + 4.8 * k
        );
        if ((skin && !发光) || v < 0.09) continue;
        if (装.光头 && y < top + 5 * k) continue; // 修士剃光的头顶
        const 脸里 = dir === 'down' && y > top + 10.5 * k && Math.abs(x - hx) < headHalf * 0.64;
        if (脸里) continue; // 眼白、嘴
        put(x, y, at(装.发 ?? R.hair, Math.min(0.99, v * 1.25)));
      } else if (y < yw) {
        const 手 = y > top + tall * 0.47 && skin;
        if (手 || (装.赤膊 && skin)) continue;
        if (v < 0.075) continue;
        put(x, y, at(装.上花?.(x - hx, y - top) ?? 装.上, Math.min(0.99, v * 1.2 + (skin ? -0.1 : 0.04))));
        if (y === yh && dir === 'down' && !装.赤膊) put(x, y, at(装.上, 0.82));
      } else if (y < yf) {
        const s = span(y);
        if (skin && y < top + tall * 0.7 && (x - s[0] < 7 || s[1] - x < 7)) continue;
        if (skin && 装.件 && 真肤(c) && (dir === 'left' || dir === 'right') && y < top + tall * 0.72) continue;
        if (v < 0.075) continue;
        put(x, y, at(装.袜 && y > top + tall * 0.8 ? 装.袜 : 装.下花?.(x - hx, y - top) ?? 装.下, Math.min(0.99, v * 1.22 + 0.04 + (装.袜 && y > top + tall * 0.8 ? 0.2 : 0))));
      } else if (v >= 0.06) {
        put(x, y, 装.赤脚 ? 装.肤带[v < 0.12 ? 0 : v < 0.25 ? 2 : 3] : at(装.鞋 ?? R.shoe, v * (装.鞋 ? 1.9 : 1.2)));
      }
    }
    if (装.肤) {
      for (let y = top; y <= bot; y++) for (let x = 0; x < W; x++) {
        const c = get(x, y), i = ((Y0 + y) * w + X0 + x) * 4;
        if (c && isSkin(c) && out[i] === c[0] && out[i + 1] === c[1]) {
          put(x, y, [c[0] * 装.肤, c[1] * (装.肤 - 0.05), c[2] * (装.肤 - 0.08)].map((z) => Math.max(0, Math.min(255, Math.round(z)))));
        }
      }
    }
    if (装.肤带) {
      for (let y = top; y < yf; y++) for (let x = 0; x < W; x++) {
        const c = get(x, y), i = ((Y0 + y) * w + X0 + x) * 4;
        if (!c || out[i] !== c[0] || out[i + 1] !== c[1] || out[i + 2] !== c[2]) continue;
        const v = lum(c);
        if (装.从 === 'child' && dir === 'down' && y > top + 12 && y < top + 16 && !isSkin(c) && v > 0.5) put(x, y, 装.肤带[1]);
        else if (isSkin(c)) put(x, y, 装.肤带[v < 0.36 ? 0 : v < 0.44 ? 1 : v < 0.55 ? 2 : v < 0.68 ? 3 : 4]);
        else if (y < yh && c[0] - c[2] > 25 && v > 0.13 && v < 0.6) put(x, y, 装.肤带[v < 0.28 ? 0 : 1]);
      }
    }
    const side = dir === 'left' ? -1 : dir === 'right' ? 1 : 0;
    const cur = (x, y) => { if (x < 0 || y < 0 || x >= W || y >= H) return null; const i = ((Y0 + y) * w + X0 + x) * 4; return out[i + 3] ? [out[i], out[i + 1], out[i + 2]] : null; };
    const 英 = 名.startsWith('en-') || 装.外套;
    if (英 && dir === 'down') { // 敞开的外套：白领巾、背心、一排扣子
      for (let y = yh; y < yw; y++) for (let x = hx - 2; x <= hx + 2; x++) {
        const c = get(x, y); if (!c || (isSkin(c) && y > yh + 8 * k)) continue;
        if (y < yh + 4 * k && Math.abs(x - hx) < 3 - (y - yh) * 0.5) put(x, y, at(R.white, 0.92 - Math.abs(x - hx) * 0.12));
        else if (装.襟) put(x, y, Math.abs(x - hx) === 2 ? at(装.上, 0.08) : x === hx && (y - yh) % 3 === 0 ? GOLD : at(装.襟, 0.72 - (x - hx) * 0.08));
      }
    }
    if (!英 && (!装.件 || 装.斜) && dir === 'down' && !装.赤膊 && 装.头 !== 'veil') {
      for (let i = 0; i < 10 * k; i++) {
        const y = yh + 1 + i, x = hx - 1 + Math.round(Math.min(7, i * 1.1));
        if (get(x, y) && y < yw) put(x, y, at(装.上, i % 4 === 3 ? 0.92 : 0.14));
      }
    }
    if (装.带) {
      for (let y = yw - Math.round(3 * k); y < yw + 1; y++) for (let x = 0; x < W; x++) {
        const c = get(x, y);
        if (c && !isSkin(c) && lum(c) >= 0.075) put(x, y, at(装.带, Math.min(0.95, lum(c) * 1.2 + ((x + y) % 4 === 0 ? -0.05 : 0.12))));
      }
    }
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
      const 鞋带 = 装.赤脚 ? (装.肤带 ?? R.skin) : (装.鞋 ?? R.shoe);
      const 笔 = { get, cur, put, wipe, span, dir, side, top, bot, tall, k, yh, yw, yf, hx, hh: 站[dir], 肤: 装.肤带 ?? R.skin, 眼: (x, y) => 侧眼.has(`${x},${y}`), 鞋带, 女: 是女, 童: 是童 };
      for (const [件名, 参 = {}] of 装.件) 件[件名](笔, 参);
    }
    // 头饰
    const cone = (half, up, down, paint) => {
      const y0 = top - up, y1 = top + down;
      for (let y = y0; y <= y1; y++) {
        const f = (y - y0) / (y1 - y0), wd = Math.max(1, half * (0.1 + 0.9 * f ** 0.9));
        for (let x = Math.round(hx - wd); x <= Math.round(hx + wd); x++) put(x, y, paint((x - hx) / wd, f, x, y, y === y1 || Math.abs(x - hx) >= wd - 0.8));
      }
      for (let x = Math.round(hx - half * 0.72); x <= hx + half * 0.72; x++) if (get(x, y1 + 1)) put(x, y1 + 1, R.hair[0]);
    };
    if (装.头 === 'douli') cone(13.5 * k, 3, Math.round(5.6 * k), (u, f, _x, _y, edge) => edge ? R.straw[f > 0.95 ? 0 : 1] : at(R.straw, 0.86 - (u + 1) * 0.24 - ((Math.round(f * 9)) % 3 === 0 ? 0.16 : 0) + (f < 0.2 ? -0.2 : 0)));
    if (装.头 === 'official') {
      cone(11.5 * k, 2, Math.round(5.6 * k), (u, f, x, y, edge) => edge ? R.black[0] : f > 0.84 ? at(R.black, 0.5) : (x + y) % 3 === 0 ? at(R.red, 0.45) : at(R.red, 0.86 - (u + 1) * 0.2));
      put(hx, top - 3, GOLD); put(hx, top - 4, GOLD);
    }
    if (装.头 === 'tricorne') {
      if (装.发) {
        for (const s of dir === 'up' ? [-1, 0, 1] : side ? [-side] : [-1, 1]) {
          for (let y = top + Math.round(7.5 * k); y < yh + 4.5 * k; y++) {
            for (let j = -2; j <= 2; j++) {
              const x = Math.round(hx + s * (headHalf - (side ? 2.5 : 0.5)) + j);
              if (Math.abs(j) === 2 && y % 4 < 2) continue;
              put(x, y, at(装.发, 0.74 - (y % 4 === 0 ? 0.32 : 0) - (j + 2) * 0.06));
            }
          }
        }
      }
      // 三角帽檐微抬 1px 留出眉眼，无假发时加浅灰呢边高光，不再和黑发糊成一团黑影
      const y1 = top + Math.round(4.8 * k), W1 = headHalf + (side ? 3.8 : 4.4), crown = headHalf * 0.72;
      const trimCol = 装.发 || 装.金边 ? GOLD : R.slate[3];
      for (let y = top - 2; y <= y1; y++) {
        for (let x = Math.round(hx - W1); x <= Math.round(hx + W1); x++) {
          const u = (x - hx) / W1;
          const brim = y1 - Math.round((side ? 2.4 + 2.1 * u * side : 2.1 + 2.4 * u * u) * k + 1.4);
          const inBrim = y >= brim && y <= y1 - Math.round(1.6 * u * u);
          const inCrown = Math.abs(x - hx) < crown * Math.sqrt(Math.max(0, 1 - ((y1 - y) / (y1 - top + 2.4)) ** 3));
          if (inBrim) put(x, y, y === brim ? trimCol : at(R.black, 0.44 - u * 0.16));
          else if (inCrown && y < brim) put(x, y, at(R.black, 0.62 - ((x - hx) / crown) * 0.2));
        }
      }
    }
    if (装.头 === 'mobcap' || 装.头 === 'cap') {
      const 白 = 装.头 === 'mobcap', 巾 = 白 ? R.white : 装.巾, half = headHalf + (白 ? 1.1 : 0.7), dn = Math.round((白 ? 7.5 : 6.0) * k);
      for (let y = top - 1; y <= top + dn; y++) {
        const f = (y - top + 1) / (dn + 1), wd = half * Math.sqrt(Math.max(0, 1 - (1 - f) ** 2.2)) + (白 && y > top + dn - 2 ? 0.8 : 0);
        for (let x = Math.round(hx - wd); x <= Math.round(hx + wd); x++) put(x, y, y >= top + dn - 1 ? at(巾, 白 ? ((x + y) % 2 ? 0.95 : 0.6) : 0.35) : at(巾, 0.9 - ((x - hx) / (wd || 1) + 1) * 0.17));
        if (白 && y >= top + dn - 3 && y < top + dn - 1) for (let x = Math.round(hx - wd); x <= Math.round(hx + wd); x++) put(x, y, at(装.上, 0.7 - ((x - hx) / wd) * 0.2));
      }
    }
    if (装.头 === 'skullcap') {
      const half = headHalf + 0.5, dn = Math.round(5.8 * k);
      for (let y = top - 1; y <= top + dn; y++) {
        const f = (y - top + 1) / (dn + 1), wd = half * Math.sqrt(1 - (1 - f) ** 2.4);
        for (let x = Math.round(hx - wd); x <= Math.round(hx + wd); x++) put(x, y, y >= top + dn - 1 ? R.black[(x - hx) < -2 ? 2 : 1] : at(R.black, 0.62 - ((x - hx) / wd + 1) * 0.25 - (Math.abs(x - hx) % 4 === 3 ? 0.16 : 0)));
      }
      put(hx, top - 2, REDS); put(hx + 1, top - 2, REDS); put(hx, top - 3, REDS);
      if (dir === 'down') put(hx, top + dn - 1, hex('#8fc3ae'));
    }
    if (装.头 === 'turban') {
      const half = headHalf + 1.4, dn = Math.round(7.0 * k);
      for (let y = top - 2; y <= top + dn; y++) {
        const f = (y - top + 2) / (dn + 2), wd = half * Math.sqrt(Math.max(0, 1 - (Math.max(0, 0.62 - f) / 0.62) ** 2)) * (f > 0.8 ? 0.93 : 1);
        for (let x = Math.round(hx - wd); x <= Math.round(hx + wd); x++) { const u = (x - hx) / (wd || 1); put(x, y, Math.abs(x - hx) > wd - 0.8 || y === top - 2 ? 装.巾[0] : at(装.巾, 0.92 - (u + 1) * 0.2 - ((y * 2 + Math.round(x * 0.9 * (side || 1))) % 6 < 2 ? 0.22 : 0) - (f > 0.8 ? 0.1 : 0))); }
      }
    }
    // 清代剃发（shaved）：从额头到头顶全剃光，发际在两耳连线上；正面只在鬓角露一点黑发，后半头编辫
    if (装.头 === 'shaved') {
      const 肤色 = 装.肤带 ?? R.skin, 眉 = top + Math.round(10 * k);
      for (let y = top; y < 眉; y++) for (let x = 0; x < W; x++) {
        const c = get(x, y);
        if (!c) continue;
        const d = x - hx, i = (y - top) / k, 顶部 = i <= 8;
        const e = 顶部 ? Math.hypot(d / (headHalf - 0.1), (i - 8.6) / 7.4) : Math.abs(d) / (headHalf - 0.1);
        if (e > 1.02 && (顶部 || !isSkin(c) || (side && i < 9))) { wipe(x, y); continue; }
        if (侧眼.has(`${x},${y}`)) continue;
        const 剃 = dir === 'down' ? i < 5.5 || Math.abs(d) < headHalf - 2 : side ? d * side > 0.4 - i * 0.12 : false;
        const 边 = e > 0.88 || (i > 6 && (!get(x - 1, y) || !get(x + 1, y)));
        if (!剃) put(x, y, 边 ? R.hair[0] : R.hair[(x + y) % 5 === 0 ? 2 : 1]);
        else if (边) put(x, y, i > 6 && !side ? R.hair[0] : 肤色[0]);
        else if (side && d * side < 1.4 - i * 0.12) put(x, y, mix(肤色[2], R.hair[2], 0.35)); // 发际的青茬
        else put(x, y, at(肤色, 0.8 - (d / headHalf) * 0.16 + (i < 3 ? 0.05 : 0)));
      }
    }
    // 闽南孩童的双丫髻（tuft）：整头黑发、齐刘海，头两侧各挽一个圆髻，髻根扎红绳
    if (装.头 === 'tuft') {
      const dn = Math.round(7.5 * k);
      for (let y = top; y <= top + dn; y++) for (let x = 0; x < W; x++) {
        if (!get(x, y)) continue;
        const d = x - hx, e = Math.hypot(d / (headHalf - 0.2), Math.min(0, y - top - 7 * k) / (7 * k));
        if (e > 1.02) { wipe(x, y); continue; }
        if (侧眼.has(`${x},${y}`)) continue;
        put(x, y, e > 0.88 ? R.hair[0] : dir !== 'up' && y === top + 2 && Math.abs(d + 1) < 2.5 ? R.hair[3] : R.hair[(x + y * 2) % 5 === 0 ? 2 : 1]);
      }
      const 髻 = side ? [-side * 3] : [-(headHalf - 1), headHalf - 1];
      for (const kx of 髻) {
        const mx = Math.round(hx + kx), my = top + 1;
        for (let b = -2; b <= 2; b++) for (let a = -2; a <= 2; a++) {
          const r = Math.hypot(a, b);
          if (r > 2.3) continue;
          put(mx + a, my + b, r > 1.6 ? R.hair[0] : a <= 0 && b < 0 ? R.hair[3] : R.hair[2]);
        }
        const 内 = side ? side : kx < 0 ? 1 : -1; // 红绳扎在髻和头相接的那一侧
        put(mx + 内 * 2, my + 1, REDS); put(mx + 内, my + 2, REDS); put(mx + 内 * 2, my + 2, REDS);
      }
    }
    if (装.头 === 'wrap') for (let y = top; y < top + 8.5 * k; y++) for (let x = 0; x < W; x++) { const c = get(x, y); if (c && lum(c) > 0.075 && !(isSkin(c) && y > top + 5 * k)) put(x, y, at(装.巾, Math.min(0.99, lum(c) * 1.15 + ((x + y) % 5 === 0 ? -0.12 : 0.08)))); }
    if (装.头 === 'veil' || 装.头 === 'keffiyeh') {
      const 帕 = 装.头 === 'keffiyeh', y1 = yh + Math.round((帕 ? 7 : 9) * k);
      for (let y = top - 1; y <= y1; y++) {
        const f = (y - top + 1) / (y1 - top + 1), s = y > yh ? span(y) : null;
        const wd = Math.min(f < 0.62 ? (headHalf + 1.4) * Math.sqrt(1 - Math.max(0, 1 - f / 0.3) ** 2.2) : headHalf + 1.4 + (f - 0.62) * 9 * k, s ? Math.max(hx - s[0], s[1] - hx) + 1 : 99);
        for (let x = Math.round(hx - wd); x <= Math.round(hx + wd); x++) {
          const u = (x - hx) / (wd || 1), 脸 = y > top + 5.5 * k && y < yh + (帕 ? 1 : 0) && (dir === 'down' ? Math.abs(x - hx) < headHalf * 0.68 : side ? (x - hx) * side > headHalf * 0.12 : false);
          if (脸 || (y > yh + 1 && dir === 'down' && Math.abs(x - hx) < (y - yh) * 0.5)) continue;
          if (side && 帕 && y > yh && (x - hx) * side > 2) continue;
          put(x, y, Math.abs(x - hx) > wd - 0.8 || y === top - 1 ? 装.巾[1] : at(装.巾, 0.9 - (u + 1) * 0.2 - (Math.abs(x - hx + (y >> 2)) % 5 === 0 && f > 0.4 ? 0.18 : 0)));
        }
      }
      if (帕) for (let y = top + Math.round(3.4 * k); y < top + Math.round(5.6 * k); y++) for (let x = Math.round(hx - headHalf - 1.2); x <= hx + headHalf + 1.2; x++) put(x, y, R.black[(x + y) % 3 === 0 ? 2 : 0]);
    }
    if (装.头 === 'veil' && side) for (let y = yh - 2; y <= yh + 3; y++) for (let x = 0; x < W; x++) if (!get(x, y) && (x - hx) * side > 4) wipe(x, y);
    if (装.头 === 'bun') {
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
