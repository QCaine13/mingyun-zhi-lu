// Doors, windows, signs and the flag of the northern kit (styles/northern.ts). Same format as art/atlas.ts:
// id -> [width, height, draw]; 16 texels = 1 world unit; `c` is the colour, `e` the lit-window mask.
// Every id starts with `nl.` (or is `flag.nl`), so the packer puts this kit after the older ones.
import { type Pix, type RGB, clamp01, hex, pick, ramp } from '../pixel';

export type Openings = Record<string, [w: number, h: number, draw: (c: Pix, e: Pix, w: number, h: number) => void]>;
type Draw = Openings[string][2];

const FRAME = ramp('#85857c', '#aaa99f', '#c9c7ba', '#e0ddd0', '#f1eee2'); // white-painted frames
const STONE = ramp('#6f6a5e', '#928c7e', '#b3ad9d', '#cdc7b6', '#e2dccb');
const OAK = ramp('#1c130e', '#32221a', '#4b3425', '#654733', '#805d42');
const LEAF = ramp('#2e2c2a', '#4a4743', '#67635d', '#86817a', '#a39e96'); // neutral, tinted by the building
const RED = ramp('#3f1512', '#661f1a', '#8c2e24', '#ac4231');
const GREEN = ramp('#10271c', '#1c402d', '#2c5b40', '#417656');
const GLASS = ramp('#121826', '#1e2a3e', '#30435e', '#4b6284');
const WARM = ramp('#6b2e10', '#c2621f', '#f2a142', '#ffd58a');
const GOLD = ramp('#6a4a10', '#a77d22', '#d9b04a');
const IRON = ramp('#0f1013', '#24262d', '#3e4048');
const DARK = hex('#0d0b0c');

const every = (w: number, h: number, f: (x: number, y: number) => void) => { for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) f(x, y); };
const pane = (c: Pix, e: Pix, x: number, y: number, h: number) => {
  c.set(x, y, pick(GLASS, clamp01(0.22 + (1 - y / h) * 0.55 + (((x * 3 + y * 5) % 7) - 3) * 0.05), x, y, 0.3));
  e.set(x, y, pick(WARM, clamp01(0.92 - Math.abs(y / h - 0.45) * 0.7), x, y, 0.4));
};
const round = (x: number, y: number, w: number, h: number) => x >= 0 && x < w && y < h && (y >= w / 2 || (y >= 0 && Math.hypot(x + 0.5 - w / 2, y + 0.5 - w / 2) <= w / 2));
/** two-centred arch, a little steeper than equilateral */
const pointed = (x: number, y: number, w: number, h: number) => {
  if (x < 0 || x >= w || y < 0 || y >= h) return false;
  const s = w * 0.95;
  if (y >= s) return true;
  const dx = Math.abs(x + 0.5 - w / 2), R = (s * s + (w / 2) ** 2) / w;
  return Math.hypot(dx + R - w / 2, s - y - 0.5) <= R;
};

/** cross window: mullion and transom; leaded glass above, glass or boarded shutters below */
const cross = (shut: typeof RED | null): Draw => (c, e, w, h) => every(w, h, (x, y) => {
  const mid = x === 6 || x === 7, bar = y === 10 || y === 11;
  if (x === 0 || x === w - 1 || y === 0 || y === h - 1 || mid || bar) return c.set(x, y, FRAME[x === w - 1 || x === 7 || y === 11 ? 2 : y === 0 ? 1 : 4]);
  if (y > 11 && shut) {
    const lx = (x < 6 ? x - 1 : x - 8);
    return c.set(x, y, y === 13 || y === h - 3 ? IRON[lx < 4 ? 1 : 2] : shut[lx === 0 ? 3 : lx === 2 ? 1 : 2]);
  }
  pane(c, e, x, y, h);
  const lx = x < 6 ? x - 1 : x - 8, ly = y < 10 ? y - 1 : y - 12;
  if (ly % 4 === 3 || lx === 2) { c.set(x, y, hex('#7f8b98')); e.set(x, y, hex('#7a3f14')); }
});
/** shop front: small panes over a boarded stall, the goods behind */
const shop = (kind: number): Draw => (c, e, w, h) => every(w, h, (x, y) => {
  const P = kind === 1 ? RED : GREEN, sill = h - 9;
  if (y < 2 || x === 0 || x === w - 1 || y === sill) return c.set(x, y, FRAME[y === 1 || x === w - 1 ? 2 : 4]);
  if (y > sill) return c.set(x, y, P[y === sill + 1 || y === h - 1 ? 0 : x % 4 === 0 ? 1 : 2]);
  if (x % 6 === 0 || y === 9) return c.set(x, y, FRAME[y === 9 ? 2 : 3]);
  pane(c, e, x, y, h);
  if (y < 10) return;
  const lx = x % 6, k = Math.floor(x / 6);
  let g: RGB | null = null;
  if (kind === 0 && y > 14) g = Math.hypot(lx - 3, (y - 15) % 5 - 2) < 2.4 ? hex((lx + y) % 3 ? '#d6a045' : '#b67b2c') : hex('#5a3a22'); // cheeses and loaves
  if (kind === 1 && y > 11) g = [hex('#31507e'), hex('#b8a070'), hex('#7d2f2a'), hex('#d9d2bd')][(k + (y > 16 ? 1 : 0)) % 4]; // bolts of cloth
  if (kind === 1 && g && y % 3 === 0) g = [g[0] * 0.75, g[1] * 0.75, g[2] * 0.75];
  if (kind === 2 && y > 13) g = lx > 1 && lx < 5 ? hex((y + lx) % 5 === 0 ? '#e8ddc2' : k % 2 ? '#8f8a80' : '#7a4a2c') : null; // tankards and jugs
  if (g) { c.set(x, y, g); e.set(x, y, [Math.min(255, g[0] * 1.1), g[1] * 0.75, g[2] * 0.42]); }
});
/** painted board, 18 x 16 with a gilt edge */
const board = (ground: string, f: (x: number, y: number) => string | null): Draw => (c, _e, w, h) => every(w, h, (x, y) => {
  const m = Math.min(x, y, w - 1 - x, h - 1 - y);
  c.set(x, y, m === 0 ? GOLD[2] : m === 1 ? GOLD[0] : hex(f(x + 0.5 - w / 2, y + 0.5 - h / 2) ?? ground));
});
const fish = (x: number, y: number) => (x / 4.6) ** 2 + (y / 1.5) ** 2 < 1 || (x > 4 && x < 6.6 && Math.abs(y) < (x - 3.6) * 0.8);

export const northernOpenings: Openings = {
  'nl.cross': [14, 24, cross(null)],
  'nl.crossRed': [14, 24, cross(RED)],
  'nl.crossGreen': [14, 24, cross(GREEN)],
  // small gable window with one shutter bar
  'nl.attic': [10, 13, (c, e, w, h) => every(w, h, (x, y) => {
    if (x === 0 || x === w - 1 || y === 0 || y === h - 1 || y === 6 || x === 4 || x === 5) c.set(x, y, FRAME[x === w - 1 || y === 0 || x === 5 ? 2 : 4]);
    else pane(c, e, x, y, h);
  })],
  // divided front door: a light over it, upper and lower leaf
  'nl.door': [16, 34, (c, e, w, h) => every(w, h, (x, y) => {
    const fx = Math.min(x, w - 1 - x);
    if (fx === 0 || y === 0 || y === 8) return c.set(x, y, LEAF[4]);
    if (y < 8) { if (x % 5 === 0 || y === 4) c.set(x, y, LEAF[4]); else pane(c, e, x, y, 9); return; }
    const split = y === 21, top = y < 21, m = Math.min(fx - 2, top ? y - 10 : y - 23, top ? 19 - y : h - 3 - y);
    c.set(x, y, LEAF[split || fx === 1 ? 0 : m < 0 ? 2 : m === 0 ? (y < 14 || (y > 21 && y < 25) ? 0 : 4) : 3]);
    if (x === w - 4 && (y === 23 || y === 18)) c.set(x, y, GOLD[2]);
  })],
  // warehouse hatch: two boarded leaves on iron straps, tinted red or green
  'nl.load': [20, 26, (c, _e, w, h) => every(w, h, (x, y) => {
    const fx = Math.min(x, w - 1 - x);
    if (fx === 0 || y === 0 || y === h - 1) c.set(x, y, LEAF[1]);
    else if (fx === 9) c.set(x, y, LEAF[0]);
    else if ((y === 5 || y === 6 || y === h - 7 || y === h - 6) && fx < 8) c.set(x, y, IRON[y % 2 ? 2 : 0]);
    else c.set(x, y, LEAF[fx % 3 === 0 ? 1 : ((Math.floor(fx / 3) + (x > 9 ? 1 : 0)) % 2) + 3]);
  })],
  // church door under a pointed head
  'nl.portal': [28, 44, (c, e, w, h) => every(w, h, (x, y) => {
    if (!pointed(x, y, w, h)) return;
    let d = 0;
    while (d < 4 && pointed(x - d - 1, y, w, h) && pointed(x + d + 1, y, w, h) && pointed(x, y - d - 1, w, h)) d++;
    if (d < 4) return c.set(x, y, STONE[[4, 2, 3, 1][d]]);
    if (y < 19) { if (x === 13 || x === 14 || (y + Math.abs(x - 13)) % 6 === 0) c.set(x, y, STONE[3]); else pane(c, e, x, y, 24); return; }
    const lx = Math.floor(Math.abs(x + 0.5 - w / 2));
    c.set(x, y, y < 21 ? STONE[3] : (y === 26 || y === 27 || y === 38 || y === 39) && lx > 1 ? IRON[y % 2 ? 2 : 0] : OAK[lx === 0 ? 0 : lx % 3 === 0 ? 1 : 3]);
  })],
  // tall church window, pointed, two lights and leaded panes
  'nl.gothic': [16, 40, (c, e, w, h) => every(w, h, (x, y) => {
    if (!pointed(x, y, w, h)) return;
    const rim = !pointed(x - 1, y, w, h) || !pointed(x + 1, y, w, h) || !pointed(x, y - 1, w, h) || y === h - 1;
    if (rim) return c.set(x, y, STONE[x < w / 2 ? 4 : 2]);
    const lx = Math.abs(x + 0.5 - w / 2);
    if ((lx < 1 && y > 8) || (y <= 9 && Math.abs(Math.hypot(x + 0.5 - w / 2, y - 7) - 2.6) < 0.6)) return c.set(x, y, STONE[3]);
    pane(c, e, x, y, h);
    if (y % 5 === 0 || lx === 4.5) { c.set(x, y, IRON[1]); e.set(x, y, hex('#5a3010')); }
  })],
  'nl.gothicLow': [14, 26, (c, e, w, h) => every(w, h, (x, y) => {
    if (!pointed(x, y, w, h)) return;
    const rim = !pointed(x - 1, y, w, h) || !pointed(x + 1, y, w, h) || !pointed(x, y - 1, w, h) || y === h - 1;
    if (rim) return c.set(x, y, STONE[x < w / 2 ? 4 : 2]);
    if (x === 6 || x === 7) return c.set(x, y, STONE[3]);
    pane(c, e, x, y, h);
    if (y % 5 === 0) { c.set(x, y, IRON[1]); e.set(x, y, hex('#5a3010')); }
  })],
  // belfry opening with sloping boards
  'nl.louvre': [12, 22, (c, _e, w, h) => every(w, h, (x, y) => {
    if (!round(x, y, w, h)) return;
    const rim = !round(x - 1, y, w, h) || !round(x + 1, y, w, h) || !round(x, y - 1, w, h);
    c.set(x, y, rim ? STONE[4] : [DARK, OAK[1], OAK[3]][y % 3]);
  })],
  // black dial, gilt hours and hands
  'nl.clock': [20, 20, (c, e, w, h) => every(w, h, (x, y) => {
    const dx = x + 0.5 - w / 2, dy = y + 0.5 - h / 2, d = Math.hypot(dx, dy);
    if (d > 10) return;
    const a = (Math.atan2(dy, dx) / (Math.PI / 6) + 12) % 1;
    const gilt = d > 8.8 || (d > 6 && d < 8 && (a < 0.22 || a > 0.78)) || (Math.abs(dx) < 0.7 && dy < 0 && dy > -5.5) || (Math.abs(dy + dx * 0.4) < 0.7 && dx < 0 && dx > -4) || d < 1.2;
    c.set(x, y, gilt ? GOLD[2] : IRON[d < 5 ? 1 : 0]);
    if (gilt) e.set(x, y, hex('#3a2408'));
  })],
  'nl.shop0': [25, 30, shop(0)],
  'nl.shop1': [25, 30, shop(1)],
  'nl.shop2': [25, 30, shop(2)],
  // coat of arms (made up): a gilt ship on red under a crown
  'nl.arms': [18, 22, (c, _e, w, h) => every(w, h, (x, y) => {
    const dx = x + 0.5 - w / 2, a = Math.abs(dx);
    if (y < 5) { if (a < 7 && (y > 2 || (Math.floor(a) % 3 === 0 && y > 0))) c.set(x, y, GOLD[y === 4 ? 1 : 2]); return; }
    const half = y < 14 ? 7.5 : 7.5 * Math.sqrt(Math.max(0, 1 - ((y - 14) / 8) ** 2));
    if (a > half) return;
    const ship = (y > 14 && y < 17 && a < 5 - (y - 14) * 0.7) || (a < 0.6 && y > 6 && y < 15) || (y > 7 && y < 13 && dx > 0.6 && dx < 4.4 - Math.abs(y - 10) * 0.4) || (y > 8 && y < 13 && dx < -0.6 && dx > -3.6);
    c.set(x, y, a > half - 1.2 || y === 5 || ship ? GOLD[2] : RED[2]);
  })],
  // painted stone tablets set in the front, one picture each
  'nl.tablet0': [12, 9, board('#31507e', (x, y) => (fish(x * 1.3, y * 1.2) ? '#d8dde0' : null))],
  'nl.tablet1': [12, 9, board('#6b2620', (x, y) => (Math.hypot(x, y) < 2.6 ? ((x + y) % 2 ? '#d9b04a' : '#a77d22') : null))],
  'nl.tablet2': [12, 9, board('#2c5b40', (x, y) => (y > 0 && y < 2 && Math.abs(x) < 3.6 ? '#4a2f1c' : Math.abs(x) < 2.4 && y <= 0 && y > -3 ? '#efe9d8' : null))],
  // hanging signs
  'nl.sign.herring': [18, 16, board('#31507e', (x, y) => (fish(x, y + 3.6) || fish(x, y) || fish(x, y - 3.6) ? (y * 2 % 3 === 0 ? '#a9b8c4' : '#e3e8ea') : null))],
  'nl.sign.jug': [18, 16, board('#2c5b40', (x, y) => ((y > -4 && y < 5 && Math.abs(x + 0.6) < (y < -1 ? 2 : 3.2)) || Math.abs(Math.hypot(x - 3, y) - 2) < 0.7 ? (x < -1 ? '#e6e2d6' : '#b9b3a4') : y <= -4 && y > -6 && Math.abs(x + 0.6) < 2.4 ? '#d9b04a' : null))],
  'nl.sign.cloth': [18, 16, board('#e0d6ba', (x, y) => (Math.abs(x) < 6 && Math.abs(y) < 4.6 ? ['#31507e', '#8c2e24', '#d9b04a'][Math.floor((y + 4.6) / 3.1)] : null))],
  'nl.sign.scales': [18, 16, board('#6b2620', (x, y) => (Math.abs(x) < 0.6 || (Math.abs(y + 4) < 0.6 && Math.abs(x) < 6) || (y > 0.4 && y < 2 && Math.abs(Math.abs(x) - 5) < 2) || (y > -4 && y < 1 && Math.abs(Math.abs(x) - 5) < (y + 4.4) * 0.35 && Math.abs(Math.abs(x) - 5) > (y + 4.4) * 0.35 - 0.9) ? '#d9b04a' : null))],
  'nl.sign.ship': [18, 16, board('#7c9cb4', (x, y) => (y > 4 ? '#2f4c66' : y > 2 && Math.abs(x) < 6 - (y - 2) * 0.7 ? '#4a2f1c' : Math.abs(x) < 0.6 && y > -6 ? '#4a2f1c' : y > -5 && y < 1.4 && Math.abs(y + 1.6) > 0.5 && Math.abs(x) < 4.2 ? '#efe9d8' : null))],
  'nl.sign.bread': [18, 16, board('#4b3425', (x, y) => ((x / 5.6) ** 2 + ((y - 0.5) / 3.6) ** 2 < 1 ? (Math.abs((x + 20) % 3 - 1) < 0.5 && y < 1.5 ? '#efd08a' : '#c98f45') : null))],
  // Original design (three bands, red over white over blue), not an exact copy of a real flag.
  'flag.nl': [24, 14, (c, _e, w, h) => {
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const col: RGB = hex(['#b23228', '#ece8dc', '#2c4a86'][Math.min(2, Math.floor((y / h) * 3))]);
      c.set(x, y, col);
    }
  }],
};
