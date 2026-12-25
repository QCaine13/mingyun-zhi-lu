// Doors, windows, shop fronts and signs of the New World kit (styles/newworld.ts). Same format as openings/japanese.ts.
// The atlas is nearly full, so only what the English and Dutch pictures cannot do is drawn here:
// plank doors, the small two-light diamond casement, long low shop windows and three trade signs.
import { type Pix, type RGB, clamp01, hex, pick, ramp } from '../pixel';

const LEAF = ramp('#2e2c2a', '#4a4743', '#67635d', '#86817a', '#a39e96'); // neutral, tinted by the building
const OAK = ramp('#1f1510', '#34231a', '#4d3526', '#664833', '#7f5c42');
const GLASS = ramp('#121826', '#1c2638', '#2b3a52', '#41557a');
const WARM = ramp('#6b2e10', '#c2621f', '#f2a142', '#ffd58a');
const IRON = hex('#1d1e24');
type Draw = (c: Pix, e: Pix, w: number, h: number) => void;

/** a leaf of upright planks studded with nails, on two strap hinges; `x0` is the hinge side */
const planks = (c: Pix, x0: number, x1: number, y0: number, h: number, left: boolean): void => {
  for (let y = y0; y < h; y++)
    for (let x = x0; x < x1; x++) {
      const p = x - x0, seam = p % 4 === 3, r = (x * 7 + (y >> 2) * 3) % 11;
      let col: RGB = LEAF[seam ? 0 : y === y0 ? 4 : r === 0 ? 2 : p % 8 < 3 ? 3 : r < 4 ? 2 : 3];
      if (p % 4 === 1 && (y === y0 + 3 || y === y0 + 13 || y === h - 3)) col = LEAF[1];
      const far = left ? x - x0 : x1 - 1 - x;
      if ((y === y0 + 6 || y === h - 6) && far < (x1 - x0) * 0.72) col = IRON;
      c.set(x, y, col);
    }
};
const door: Draw = (c, _e, w, h) => {
  planks(c, 0, w, 0, h, true);
  for (const [x, y] of [[w - 3, 16], [w - 3, 17], [w - 4, 18]]) c.set(x, y, hex('#8e8f96'));
};
/** the meeting house: two plank leaves under a strip of small panes */
const hall: Draw = (c, e, w, h) => {
  planks(c, 0, w / 2, 6, h, true);
  planks(c, w / 2, w, 6, h, false);
  for (let y = 6; y < h; y++) c.set(w / 2 - 1, y, LEAF[0]);
  for (const x of [w / 2 - 3, w / 2 + 2]) for (const y of [18, 19]) c.set(x, y, hex('#8e8f96'));
  for (let y = 0; y < 6; y++)
    for (let x = 0; x < w; x++) {
      if (y === 0 || y === 5 || x === 0 || x === w - 1 || x % 5 === 0) c.set(x, y, LEAF[4]);
      else { c.set(x, y, GLASS[1 + ((x + y) % 3)]); e.set(x, y, WARM[2 + ((x + y) % 2)]); }
    }
};
/** two little casements of leaded diamonds */
const win: Draw = (c, e, w, h) => {
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const m = Math.min(x, y, w - 1 - x, h - 1 - y), mid = x === w / 2 - 1 || x === w / 2;
      if (m === 0 || mid) { c.set(x, y, OAK[y === 0 || x === 0 || x === w / 2 - 1 ? 4 : 2]); continue; }
      const l = x < w / 2 ? x : x - w / 2 + 1;
      if ((l + y) % 4 === 0 || (l - y + 64) % 4 === 2) { c.set(x, y, hex('#5f6d79')); e.set(x, y, hex('#7a4416')); continue; }
      c.set(x, y, hex((x * 3 + y) % 9 < 2 ? '#46596a' : y < h / 2 ? '#34465a' : '#263545'));
      e.set(x, y, pick(WARM, clamp01(0.95 - Math.abs(y / h - 0.5) * 0.6), x, y, 0.3));
    }
};
/** a long low shop window, the goods on two shelves behind the bars */
const shop = (kind: number): Draw => (c, e, w, h) => {
  const put = (x: number, y: number): RGB | null => {
    const row = y < h / 2 ? 0 : 1, ly = row ? y - h / 2 : y - 1, cell = Math.floor((x - 1) / 5), lx = (x - 1) % 5;
    if (kind === 0) { // bolts of woollens and linen
      const k = [hex('#8a3a30'), hex('#3f5a80'), hex('#c9b88f'), hex('#4f6a48'), hex('#9a7a3a')];
      return row ? (ly > 1 ? k[(cell * 2 + (ly >> 1)) % 5] : null) : lx < 4 && ly < 6 ? ((x + y) % 5 ? k[(cell + 3) % 5] : k[2]) : null;
    }
    if (kind === 1) { // split dried cod hung up, casks and loaves of sugar below
      if (!row) return lx < 4 && ly < 7 - Math.abs(lx - 1.5) ? ((lx + ly) % 3 ? hex('#cbb98e') : hex('#a08a5e')) : null;
      return cell % 3 === 2 ? (Math.abs(lx - 2) < 0.6 + ly * 0.25 ? hex('#eee6d2') : null) : ly > 1 ? (ly % 3 === 0 ? hex('#2a211c') : lx === 4 ? null : hex('#8a5f36')) : null;
    }
    if (kind === 2) { // axe heads, kettles, pots
      if (!row) return ly < 6 && (lx === 2 || (ly > 2 && lx < 4)) ? (lx === 2 && ly < 3 ? hex('#6a4a2a') : hex('#9aa0a8')) : null;
      return ly > 1 && Math.hypot(lx - 2, ly - 5) < 3 ? (cell % 2 ? hex('#b87a3a') : hex('#4a4d55')) : ly === 1 && lx > 0 && lx < 4 ? hex('#7a5a30') : null;
    }
    // beaver and otter skins hung flat, twists of tobacco below
    if (!row) return lx < 4 && ly < 7 && !(ly === 0 && lx % 3 === 1) ? ((x * 3 + y * 5) % 7 < 2 ? hex('#8a6238') : cell % 2 ? hex('#5e3f24') : hex('#74502e')) : null;
    return ly > 2 ? ((x + ly * 2) % 5 < 2 ? hex('#6a4a22') : hex('#93702f')) : null;
  };
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const edge = x === 0 || y === 0 || x === w - 1 || y === h - 1;
      if (edge || x === 10 || y === h / 2 - 1) { c.set(x, y, OAK[edge ? 4 : 3]); continue; }
      const g = put(x, y);
      c.set(x, y, g ?? hex('#241812'));
      const l = pick(WARM, clamp01(0.62 - (y / h) * 0.3), x, y, 0.4);
      e.set(x, y, g ? [Math.min(255, g[0] * 1.1), g[1] * 0.78, g[2] * 0.45] : l);
    }
};
/** a painted board: frame, ground, one plain picture */
const sign = (ground: string, draw: (x: number, y: number) => RGB | null): Draw => (c, _e, w, h) => {
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const m = Math.min(x, y, w - 1 - x, h - 1 - y);
      c.set(x, y, m === 0 ? OAK[3] : m === 1 ? OAK[1] : draw(x - w / 2 + 0.5, y - h / 2 + 0.5) ?? hex(ground));
    }
};
const ell = (x: number, y: number, a: number, b: number) => (x / a) ** 2 + (y / b) ** 2 < 1;
const cod = (x: number, y: number): RGB | null =>
  Math.hypot(x + 4, y + 0.6) < 0.8 ? hex('#1a1a1a') : ell(x + 0.8, y, 5.6, 2.9) ? (y > 0.8 ? hex('#efe6cc') : (x * 3 + y * 5 + 60) % 4 < 1 ? hex('#8a7a48') : hex('#b9a666')) : x > 3.4 && Math.abs(y) < (x - 2.6) * 0.95 ? hex('#a08e55') : Math.abs(x + 1) < 1.6 && y < -1 && y > -4.6 ? hex('#8a7a48') : null;
const beaver = (x: number, y: number): RGB | null =>
  Math.hypot(x + 4.2, y + 1.6) < 0.7 ? hex('#efe6cc') : ell(x + 0.4, y + 0.2, 4, 3.2) || ell(x + 4, y + 0.8, 2.3, 2.1) ? ((x * 5 + y * 3 + 60) % 5 < 1 ? hex('#8a5c34') : hex('#5c3a20')) : ell(x - 5, y - 2.2, 2.8, 1.5) ? hex('#2c1c12') : y > 2 && y < 4.6 && (Math.abs(x + 2.6) < 0.9 || Math.abs(x - 1.6) < 0.9) ? hex('#3a2415') : null;
const axe = (x: number, y: number): RGB | null =>
  Math.abs(x + y * 0.28 - 1) < 0.9 && Math.abs(y) < 5.2 ? hex('#a87a45') : y > -4.6 && y < 0.4 - (x + 5) * 0.12 && x > -5 + Math.abs(y + 2) * 0.25 && x < 1.8 ? (x < -3.6 ? hex('#eef0f2') : hex('#a5abb4')) : null;

export const newworldOpenings: Record<string, [w: number, h: number, draw: Draw]> = {
  'nw.door': [15, 31, door],
  'nw.hall': [26, 31, hall],
  'nw.win': [14, 14, win],
  'nw.shop0': [20, 18, shop(0)],
  'nw.shop1': [20, 18, shop(1)],
  'nw.shop2': [20, 18, shop(2)],
  'nw.shop3': [20, 18, shop(3)],
  'nw.sign.cod': [18, 16, sign('#27405a', cod)],
  'nw.sign.beaver': [18, 16, sign('#d8c89a', beaver)],
  'nw.sign.axe': [18, 16, sign('#5a2620', axe)],
};
