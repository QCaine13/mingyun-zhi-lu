// Doors, windows, signs and shop fronts of the ryukyuan kit (styles/ryukyuan.ts). Same format as openings/japanese.ts.
// Every id starts with `ry.`, so the packer puts this kit after the older ones. The atlas is nearly full: these take
// two shelves (34 and 28 texels high), the first shared with the korean kit; paper screens, bars, lanterns and most
// signs are borrowed from the japanese and chinese kits.
import { type Pix, type RGB, clamp01, hex, pick, ramp } from '../pixel';
import type { Openings } from './japanese';

type Draw = Openings[string][2];

/** signboard characters, 14x14, one texel a stroke */
const CHARS: Record<string, string> = {
  糖: '..#......#..../#.#.#.########/#.#.#.#...#.../..#...#.#####./#####.#...#.#./..#...########/.###..#...#.#./.###..#.#####./#.#.#.#...#.../#.#.#.#.#####./..#...#.#...#./..#...#.#...#./..#..#..#####./..#..#........',
  壺: '......##....../.############./......##....../...########.../............../##############/#....#..#....#/..####..####../..#........#../..#........#../..####..####../.....#..#...../.....#..#...../.############.',
};

const BOARD = ramp('#1f1610', '#38281b', '#54402c', '#71593f', '#8e7454', '#ab916d');
const RED = ramp('#3a0d0a', '#651710', '#8e2417', '#b23520', '#cc4e2d');
const STONE = ramp('#77746a', '#9a978c', '#b9b6aa', '#d3d0c4', '#e6e3d8');
const STRAW = ramp('#6b5526', '#97793a', '#bf9f55', '#dcc07a');
const CLAY = ramp('#1e120c', '#3a2316', '#5a3722', '#7c5032', '#a07148');
const WARM = ramp('#6b2e10', '#c2621f', '#f2a142', '#ffd58a');
const BRASS = ramp('#6a4a10', '#a77d22', '#d9b04a');
const DARK = hex('#0e0b0a');
const INK = hex('#181310');

const each = (f: (c: Pix, e: Pix, x: number, y: number, w: number, h: number) => void): Draw => (c, e, w, h) => {
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) f(c, e, x, y, w, h);
};
const glow = (e: Pix, x: number, y: number, v: number) => e.set(x, y, pick(WARM, clamp01(v), x, y, 0.4));
const wood = (x: number, y: number, v: number): RGB => pick(BOARD, clamp01(v), x, y, 0.3);
/** upright boards, `lx` from the edge of the leaf */
const boards = (x: number, y: number, lx: number): RGB => (lx % 5 === 0 ? BOARD[1] : wood(x, y, 0.55 + ((Math.floor(lx / 5) * 3) % 4) * 0.07 + (y % 11 === 0 ? -0.12 : 0)));

/** a room seen from the street: post and lintel, a raised floor with straw mats, `inside` paints the rest and its light */
const room = (inside: (c: Pix, e: Pix, x: number, y: number) => void): Draw => each((c, e, x, y, w, h) => {
  if (y < 2 || x < 2 || x >= w - 2) return c.set(x, y, wood(x, y, y === 0 || x === 0 ? 0.85 : 0.4));
  if (y >= h - 3) return c.set(x, y, y === h - 3 ? BOARD[1] : DARK); // the gap under the floor
  if (y >= h - 5) return c.set(x, y, wood(x, y, y === h - 5 ? 0.95 : 0.6));
  if (y >= h - 8) { c.set(x, y, (x - 2) % 14 === 13 ? STRAW[0] : pick(STRAW, y === h - 8 ? 0.55 : 0.85, x, y, 0.35)); return e.set(x, y, pick(WARM, 0.35, x, y, 0.4)); }
  c.set(x, y, pick(ramp('#1a110c', '#2c1d13', '#412d1d'), clamp01(0.25 + y * 0.03 + ((x - 2) % 7 === 0 ? -0.25 : 0)), x, y, 0.35));
  glow(e, x, y, 0.62 - Math.abs(x - w / 2) * 0.012 - y * 0.012);
  inside(c, e, x, y);
});
/** paints one texel of a thing and lets the lamp light it */
const thing = (c: Pix, e: Pix, x: number, y: number, k: RGB) => { c.set(x, y, k); e.set(x, y, [Math.min(255, k[0] * 1.1), k[1] * 0.72, k[2] * 0.42]); };
/** half width of a storage jar, `v` 0 at the mouth .. 1 at the foot */
const jar = (v: number): number => (v < 0.12 ? 0.42 : v < 0.2 ? 0.5 : Math.sin(Math.PI * (0.22 + v * 0.62)) * 0.98);

const board = (ch: string): Draw => (c, e, w, h) => {
  each((k, _e, x, y) => k.set(x, y, Math.min(x, y, w - 1 - x, h - 1 - y) === 0 ? BOARD[y === 0 || x === 0 ? 5 : 1] : pick(ramp('#b98d57', '#cfa66d', '#dfbc86'), 0.6 + Math.sin(x * 1.9 + Math.sin(y * 0.4)) * 0.3, x, y, 0.3)))(c, e, w, h);
  CHARS[ch].split('/').forEach((row, y) => [...row].forEach((v, x) => { if (v !== '.') c.put(x + 1, y + 3, INK); }));
};

export const ryukyuanOpenings: Openings = {
  // gate of an office: two red leaves with rows of brass studs
  'ry.gate': [34, 34, each((c, _e, x, y, w, h) => {
    const fx = Math.min(x, w - 1 - x);
    if (y < 3 || fx < 3) return c.set(x, y, pick(RED, y === 0 || fx === 0 ? 0.9 : y === 2 || fx === 2 ? 0.05 : 0.55, x, y, 0.3));
    if (fx === 16) return c.set(x, y, RED[0]);
    if (y > h - 4) return c.set(x, y, STONE[y === h - 3 ? 3 : 1]);
    const lx = fx - 3, ly = y - 3;
    if (lx % 4 === 2 && ly % 6 === 3) return c.set(x, y, BRASS[2]);
    if (lx % 4 === 2 && ly % 6 === 4) return c.set(x, y, RED[0]);
    c.set(x, y, pick(RED, lx % 4 === 0 ? 0.35 : 0.62 + (ly % 6 === 0 ? 0.12 : 0), x, y, 0.3));
    if (fx > 12 && fx < 15 && y > 16 && y < 20) c.set(x, y, BRASS[y === 17 ? 2 : 1]);
  })],
  // round-headed stone gateway of a fort, planked leaves inside
  'ry.arch': [28, 34, each((c, _e, x, y, w, h) => {
    const r = w / 2, dx = x + 0.5 - r, dy = Math.min(0, y + 0.5 - r), d = Math.hypot(dx, dy);
    if (d > r) return;
    if (d > r - 5) {
      const joint = y < r ? Math.floor(((Math.atan2(-dy, dx) / Math.PI) * 9)) !== Math.floor(((Math.atan2(-dy, dx + 0.9) / Math.PI) * 9)) : (y - r) % 6 < 1;
      return c.set(x, y, joint ? STONE[0] : d > r - 1 ? STONE[4] : d < r - 4 ? STONE[1] : pick(STONE, 0.72, x, y, 0.5));
    }
    if (d > r - 6.4 || Math.abs(dx) < 0.6) return c.set(x, y, DARK);
    const band = y === 14 || y === 15 || y === 27 || y === 28;
    c.set(x, y, y > h - 3 ? BOARD[0] : band ? (x % 3 === 0 ? hex('#6d727a') : hex('#2b2d33')) : x % 4 === 0 ? BOARD[0] : wood(x, y, 0.42));
  })],
  // sliding board door, one leaf pushed back on a lit room
  'ry.door': [22, 30, each((c, e, x, y, w, h) => {
    if (y < 2 || x < 2 || x >= w - 2) return c.set(x, y, wood(x, y, y === 0 || x === 0 ? 0.85 : 0.4));
    if (x < 11) return c.set(x, y, x === 10 ? BOARD[0] : y === 9 || y === 20 ? wood(x, y, 0.8) : boards(x, y, x - 2));
    if (y > h - 5) return c.set(x, y, wood(x, y, y === h - 4 ? 0.95 : 0.45));
    c.set(x, y, x === 11 ? DARK : pick(ramp('#1a110c', '#2c1d13', '#412d1d'), 0.2 + y * 0.025, x, y, 0.4));
    glow(e, x, y, 0.75 - y * 0.015);
  })],
  // open front of a house: boards pushed aside, mats, a low table with a pot, a hanging scroll
  'ry.front': [32, 28, room((c, e, x, y) => {
    if (x < 9) { e.set(x, y, [0, 0, 0]); return c.set(x, y, x === 8 ? BOARD[0] : y === 9 ? wood(x, y, 0.8) : boards(x, y, x - 2)); }
    if (x > 21 && x < 27 && y > 3 && y < 15) thing(c, e, x, y, y === 4 || y === 14 ? hex('#7a4a2c') : x === 24 && y > 5 && y < 13 && y % 2 ? INK : hex('#e2d9c0'));
    if (x > 11 && x < 20 && (y === 17 || (y > 17 && (x === 12 || x === 19)))) thing(c, e, x, y, hex('#a02a1c'));
    if (y > 12 && y < 17 && Math.abs(x - 15) < 2 + (y === 14 || y === 15 ? 1 : 0)) thing(c, e, x, y, CLAY[y === 13 ? 1 : x < 15 ? 4 : 3]);
  })],
  // potter's and distiller's front: small wares on a shelf, big stoppered jars on the mats
  'ry.shop0': [32, 28, room((c, e, x, y) => {
    if (y === 9) return thing(c, e, x, y, BOARD[4]);
    if (y < 9 && y > 3) {
      const lx = (x - 2) % 6, k = Math.floor((x - 2) / 6), cols = [hex('#9fb39a'), CLAY[3], hex('#dcd8c8'), CLAY[4], hex('#6e8a86')];
      if (Math.abs(lx - 2) < jar((y - 4) / 5) * 2.6 && k < 5) thing(c, e, x, y, lx < 2 ? cols[k] : [cols[k][0] * 0.78, cols[k][1] * 0.78, cols[k][2] * 0.78]);
      return;
    }
    const lx = (x - 2) % 9, v = (y - 10) / 12;
    if (y > 9 && x < 29 && Math.abs(lx - 4) < jar(v) * 4.4) thing(c, e, x, y, y < 12 ? hex(lx % 2 ? '#d8cca6' : '#b5a475') : y === 14 ? STRAW[2] : pick(CLAY, clamp01(0.85 - lx * 0.09), x, y, 0.3));
  })],
  // draper's and grocer's front: lengths of banana-fibre and dyed cloth, tubs of black sugar and turmeric below
  'ry.shop1': [32, 28, room((c, e, x, y) => {
    const k = Math.floor((x - 2) / 5), lx = (x - 2) % 5;
    if (y === 3) return thing(c, e, x, y, STRAW[2]);
    if (y > 3 && y < 14 && lx < 4 && k < 6) {
      const cloth = [['#d9a92e', '#b23b2c'], ['#26426e', '#dfe3e4'], ['#c9ab72', '#8a6b3c'], ['#ddd5bf', '#3c6a86'], ['#a63a2c', '#e6c766'], ['#c9ab72', '#5a4a30']][k];
      return thing(c, e, x, y, hex((k % 2 ? (lx + y) % 4 === 0 : (lx * 2 + y) % 5 === 0) ? cloth[1] : cloth[0]));
    }
    const m = (x - 2) % 9;
    if (y > 14 && x < 29 && m > 0 && m < 8) thing(c, e, x, y, y < 17 ? ((x - 2) < 9 ? CLAY[(x + y) % 3 === 0 ? 2 : 1] : (x - 2) < 18 ? hex((x + y) % 3 ? '#d08a24' : '#a9661a') : hex((x + y) % 3 ? '#e4dcc4' : '#c4b48c')) : y === 18 ? BOARD[1] : wood(x, y, m % 2 ? 0.8 : 0.6));
  })],
  // window with its shutter propped up, bars below
  'ry.win': [22, 17, each((c, e, x, y, w, h) => {
    if (x === 0 || x === w - 1 || y === h - 1) return c.set(x, y, wood(x, y, x === 0 ? 0.8 : 0.4));
    if (y < 5) return c.set(x, y, y === 4 ? BOARD[0] : y === 0 ? BOARD[5] : boards(x, y, x - 1));
    if (x % 4 === 1) return c.set(x, y, wood(x, y, 0.6));
    c.set(x, y, DARK);
    glow(e, x, y, 0.95 - y * 0.03);
  })],
  'ry.sign.sugar': [16, 20, board('糖')],
  'ry.sign.jar': [16, 20, board('壺')],
};
