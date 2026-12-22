// 从现有人物图衍生出 18 世纪闽南人的样子：剃发留辫、瓜皮帽、斗笠、凉帽、长衫、短褂、发髻。
// 动作和脸沿用原图，衣服按上身/下身/鞋三段换色，头饰和辫子逐帧画上去。
// 用法：node tools/sprites/minnan.mjs  → 写出 public/sprites/npc/min-*.png/.json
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

for (const [名, 装] of Object.entries(样)) {
  const meta = JSON.parse(readFileSync(new URL(`${装.从}.json`, DIR)));
  const { w, h, px } = readPngRgba(readFileSync(new URL(`${装.从}.png`, DIR)));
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
        if (skin || v < 0.09) continue;
        const 脸里 = dir === 'down' && y > top + 11 * k && Math.abs(x - hx) < headHalf * 0.62;
        if (脸里) continue; // 眼白、嘴
        put(x, y, at(装.发 ?? R.hair, Math.min(0.99, v * 1.25)));
      } else if (y < yw) {
        const 手 = y > top + tall * 0.47 && skin;
        if (手 || (装.赤膊 && skin)) continue;
        if (v < 0.075) continue;
        put(x, y, at(装.上, Math.min(0.99, v * 1.22 + (skin ? -0.12 : 0.05))));
        if (y === yh && dir === 'down' && !装.赤膊) put(x, y, at(装.上, 0.85));
      } else if (y < yf) {
        const s = span(y);
        if (skin && y < top + tall * 0.7 && (x - s[0] < 7 || s[1] - x < 7)) continue;
        if (v < 0.075) continue;
        put(x, y, at(装.袜 && y > top + tall * 0.8 ? 装.袜 : 装.下, Math.min(0.99, v * 1.25 + 0.04 + (装.袜 && y > top + tall * 0.8 ? 0.22 : 0))));
      } else if (v >= 0.06) put(x, y, at(R.shoe, v * 1.2));
    }
    if (装.肤) for (let y = top; y <= bot; y++) for (let x = 0; x < W; x++) { const c = get(x, y), i = ((Y0 + y) * w + X0 + x) * 4; if (c && isSkin(c) && out[i] === c[0] && out[i + 1] === c[1]) put(x, y, [c[0] * 装.肤, c[1] * (装.肤 - 0.05), c[2] * (装.肤 - 0.08)].map(Math.round)); }
    const side = dir === 'left' ? -1 : dir === 'right' ? 1 : 0;
    // 右衽：一条斜的衣襟
    const 英 = 名.startsWith('en-');
    if (英 && dir === 'down') { // 敞开的外套：白领巾、背心、一排扣子
      for (let y = yh; y < yw; y++) for (let x = hx - 2; x <= hx + 2; x++) {
        const c = get(x, y); if (!c || isSkin(c) && y > yh + 8 * k) continue;
        if (y < yh + 4 * k && Math.abs(x - hx) < 3 - (y - yh) * 0.5) put(x, y, at(R.white, 0.92 - Math.abs(x - hx) * 0.12));
        else if (装.襟) put(x, y, Math.abs(x - hx) === 2 ? at(装.上, 0.08) : x === hx && (y - yh) % 3 === 0 ? GOLD : at(装.襟, 0.72 - (x - hx) * 0.08));
      }
    }
    if (!英 && dir === 'down' && !装.赤膊 && 装.头 !== 'veil') for (let i = 0; i < 10 * k; i++) { const y = yh + 1 + i, x = hx - 1 + Math.round(Math.min(7, i * 1.1)); if (get(x, y) && y < yw) put(x, y, at(装.上, i % 4 === 3 ? 0.95 : 0.12)); }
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
