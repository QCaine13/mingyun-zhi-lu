// Doors, windows, arms and the flag of the French kit (styles/french.ts). Same format as art/atlas.ts:
// id -> [width, height, draw]; 16 texels = 1 world unit; `c` is the colour, `e` the lit-window mask.
// Every id starts with `fr.` (or is `flag.fr`), so the packer puts this kit after the older ones.
import { type Pix, type RGB, clamp01, hex, pick, ramp } from '../pixel';
import type { Openings } from './italian';

type Draw = Openings[string][2];
const FRAME = ramp('#6f7672', '#959c96', '#b7bcb2', '#d2d5c9', '#e8e8dc'); // grey-white painted casements
const STONE = ramp('#6d6350', '#93876e', '#b8ab8e', '#d6caac', '#ebe2c8');
const LEAF = ramp('#2e2c2a', '#4a4743', '#67635d', '#86817a', '#a39e96'); // neutral, tinted by the building
const OAK = ramp('#1f150e', '#38261a', '#533a27', '#6e4f36', '#8a6747');
const GLASS = ramp('#141a28', '#212f42', '#355067', '#577a8c');
const WARM = ramp('#6b2e10', '#c2621f', '#f2a142', '#ffd58a');
const GOLD = ramp('#6a4a10', '#a77d22', '#d9b04a');
const IRON = ramp('#0f1013', '#24262d', '#3e4048');
const DARK = hex('#0d0b0c');

const every = (w: number, h: number, f: (x: number, y: number) => void) => { for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) f(x, y); };
const pane = (c: Pix, e: Pix, x: number, y: number, h: number) => {
  c.set(x, y, pick(GLASS, clamp01(0.24 + (1 - y / h) * 0.55 + (((x * 3 + y * 5) % 7) - 3) * 0.05), x, y, 0.3));
  e.set(x, y, pick(WARM, clamp01(0.92 - Math.abs(y / h - 0.45) * 0.7), x, y, 0.4));
};
const round = (x: number, y: number, w: number, h: number) => x >= 0 && x < w && y < h && (y >= w / 2 || (y >= 0 && Math.hypot(x + 0.5 - w / 2, y + 0.5 - w / 2) <= w / 2));
/** low arch: rises only `s` texels at the crown */
const segment = (x: number, y: number, w: number, h: number, s: number) => x >= 0 && x < w && y >= 0 && y < h && y >= s * ((Math.abs(x + 0.5 - w / 2) * 2) / w) ** 2;
const pointed = (x: number, y: number, w: number, h: number) => {
  if (x < 0 || x >= w || y < 0 || y >= h) return false;
  const s = w * 0.95;
  if (y >= s) return true;
  const dx = Math.abs(x + 0.5 - w / 2), R = (s * s + (w / 2) ** 2) / w;
  return Math.hypot(dx + R - w / 2, s - y - 0.5) <= R;
};
const rimOf = (f: typeof round) => (x: number, y: number, w: number, h: number) => !f(x - 1, y, w, h) || !f(x + 1, y, w, h) || !f(x, y - 1, w, h);

/** the tall French window: two leaves of small panes that open inwards, a fixed light above */
const casement = (rows: number, top: number): Draw => (c, e, w, h) => every(w, h, (x, y) => {
  const mid = x === (w - 1) / 2, edge = x === 0 || x === w - 1 || y === 0 || y === h - 1, lx = Math.abs(x - (w - 1) / 2);
  const rail = y === top, bar = lx === 3 || (y < top ? false : Math.round((y - top) % ((h - top) / rows)) === 0);
  if (edge || mid || rail) return c.set(x, y, FRAME[y === 0 ? 1 : x === w - 1 ? 2 : mid || rail ? 4 : 3]);
  if (bar) { c.set(x, y, FRAME[2]); return e.set(x, y, hex('#8a4a18')); }
  pane(c, e, x, y, h);
});

/** shop in a stone arch: stall board, glazed front, the goods behind */
const shop = (kind: number): Draw => (c, e, w, h) => every(w, h, (x, y) => {
  if (!segment(x, y, w, h, 6)) return;
  const paint = [hex('#3c5a55'), hex('#6a3a2c'), hex('#3d4a66'), hex('#6b5a34'), hex('#4a3222')][kind];
  const lit = (k: number): RGB => [paint[0] * k, paint[1] * k, paint[2] * k];
  const sill = h - 11, fx = Math.min(x, w - 1 - x);
  if (rimOf((a, b, p, q) => segment(a, b, p, q, 6))(x, y, w, h) || fx < 2) return c.set(x, y, lit(fx === 0 ? 1.5 : 0.9));
  if (y >= sill) { const m = Math.min((x - 2) % 12, 11 - ((x - 2) % 12), y - sill - 1, h - 2 - y); return c.set(x, y, lit(y === sill ? 1.9 : m === 1 ? 0.55 : m === 2 ? 1.45 : 1)); }
  if ((x - 2) % 6 === 5 || y === 11) return c.set(x, y, lit(y === 11 ? 1.6 : 1.25));
  const row = y < 11 ? 0 : 1 + Math.floor((y - 12) / 6), ly = y < 11 ? y - 5 : (y - 12) % 6, lx = (x - 2) % 6, cell = Math.floor((x - 2) / 6);
  let col: RGB = hex('#2a1c14'), glow: RGB = pick(WARM, clamp01(0.85 - row * 0.12), x, y, 0.4);
  const put = (k: RGB) => { col = k; glow = [Math.min(255, k[0] * 1.15), k[1] * 0.78, k[2] * 0.45]; };
  if (kind === 0) { // silks and woollens: hung lengths over folded bolts
    const cols = [hex('#a8425a'), hex('#d8c08a'), hex('#3f6a8c'), hex('#6d8a5a')];
    if (row === 0) put((x + y * 2) % 7 === 0 ? hex('#ead9a8') : cols[cell % 4]); else if (ly > 0) put(cols[(cell + row + (ly > 3 ? 1 : 0)) % 4]);
  } else if (kind === 1) { // faience and glass on shelves
    if (ly > 1 && ly < 5 && lx < 4) put((lx + ly) % 3 ? hex('#eceade') : hex('#4c74ac')); else if (ly === 5) put(hex('#7a5a3a'));
  } else if (kind === 2) { // brass and clocks
    const d = Math.hypot(lx - 2, ly - 2.5); if (d < 2.4) put(d < 1.3 ? hex('#efe9d6') : GOLD[2]); else if (ly === 5) put(hex('#5a3a22'));
  } else if (kind === 3) { // loaves and sacks
    if (row > 0 && ly > 1) put((lx + ly) % 4 ? hex('#c89048') : hex('#8f5c2a')); else if (row === 0 && ly > 3) put(hex('#d8b25a'));
  } else { // wine shop: bottles, a lamp, heads round the table
    if (row === 0 && lx > 0 && lx < 4 && ly > 1) put(ly < 3 && lx !== 2 ? hex('#3a2416') : hex(cell % 2 ? '#3d5a3a' : '#5c2430'));
    else if (row > 0) { const d = Math.hypot(((x - 2) % 12) - 5, y - 15); col = d < 2.6 ? hex('#c99a74') : y > 17 ? hex(cell % 2 ? '#6a3040' : '#3f5270') : hex('#5a3a20'); glow = pick(WARM, 0.75, x, y, 0.4); }
  }
  c.set(x, y, col); e.set(x, y, glow);
});

const lily = (x: number, y: number) => (Math.abs(x) < 0.7 && y > -3 && y < 3) || (Math.abs(Math.abs(x) - 1.6) < 0.7 && y > -1.6 && y < 0.8) || (Math.abs(x) < 2.4 && Math.abs(y - 1) < 0.6);

export const frenchOpenings: Openings = {
  'fr.win': [13, 29, casement(6, 7)],
  'fr.winLow': [13, 20, casement(4, 5)],
  // dormer light under a low arch
  'fr.dormer': [10, 15, (c, e, w, h) => every(w, h, (x, y) => {
    if (!segment(x, y, w, h, 3)) return;
    if (rimOf((a, b, p, q) => segment(a, b, p, q, 3))(x, y, w, h) || y === h - 1) return c.set(x, y, STONE[4]);
    if (x === 4 || x === 5 || y === 6 || y === 10) return c.set(x, y, FRAME[x === 5 ? 2 : 4]);
    pane(c, e, x, y, h);
  })],
  // round attic window (oeil-de-boeuf)
  'fr.oeil': [14, 14, (c, e, w, h) => every(w, h, (x, y) => {
    const d = Math.hypot(x + 0.5 - w / 2, y + 0.5 - h / 2);
    if (d > 7) return;
    if (d > 5) return c.set(x, y, STONE[x + y < 13 ? 4 : 2]);
    if (x === 6 || x === 7 || y === 6 || y === 7) return c.set(x, y, FRAME[3]);
    pane(c, e, x, y, h);
  })],
  // house door: two panelled leaves under a glazed light (neutral, tinted by the building)
  'fr.door': [18, 37, (c, e, w, h) => every(w, h, (x, y) => {
    const fx = Math.min(x, w - 1 - x);
    if (fx === 0 || y === 0 || y === 8) return c.set(x, y, LEAF[4]);
    if (y < 8) { if (x % 4 === 1 || y === 4) c.set(x, y, LEAF[3]); else pane(c, e, x, y, 9); return; }
    if (fx === 8) return c.set(x, y, LEAF[0]);
    const py = (y - 9) % 9, m = Math.min(fx - 2, 6 - fx, py - 1, 7 - py);
    c.set(x, y, LEAF[m < 0 ? 2 : m === 0 ? (py < 4 ? 0 : 4) : 3]);
    if (y > 21 && y < 24 && x === 10) c.set(x, y, GOLD[2]);
  })],
  // carriage gate: round head, two studded leaves, a small door cut in one of them
  'fr.porte': [30, 44, (c, _e, w, h) => every(w, h, (x, y) => {
    if (!round(x, y, w, h)) return;
    const fx = Math.min(x, w - 1 - x);
    if (rimOf(round)(x, y, w, h)) return c.set(x, y, LEAF[4]);
    if (y === 15 || y === 16) return c.set(x, y, LEAF[y === 15 ? 4 : 1]);
    if (y < 15) { const a = Math.abs(Math.sin(Math.atan2(y - 15, x + 0.5 - 15) * 5)); return c.set(x, y, LEAF[a < 0.2 ? 1 : 3]); }
    if (fx === 14) return c.set(x, y, LEAF[0]);
    if (x > 17 && x < 26 && y > 24 && (x === 18 || x === 25 || y === 25)) return c.set(x, y, LEAF[0]);
    const py = (y - 17) % 9, m = Math.min(fx - 2, 12 - fx, py - 1, 7 - py);
    c.set(x, y, m === 2 && (x + y) % 3 === 0 ? IRON[1] : LEAF[m < 0 ? 2 : m === 0 ? (py < 4 ? 0 : 4) : 3]);
  })],
  ...Object.fromEntries([0, 1, 2, 3, 4].map((k) => [`fr.shop${k}`, [26, 34, shop(k)]])) as unknown as Openings,
  // tall Gothic window: two lights and a small rose of tracery
  'fr.gothic': [16, 38, (c, e, w, h) => every(w, h, (x, y) => {
    if (!pointed(x, y, w, h)) return;
    if (rimOf(pointed)(x, y, w, h) || y === h - 1) return c.set(x, y, STONE[x < w / 2 ? 4 : 2]);
    const d = Math.hypot(x + 0.5 - 8, y - 9);
    if (x === 7 || x === 8 ? y > 12 : Math.abs(d - 3.6) < 0.6) return c.set(x, y, STONE[3]);
    if (y % 6 === 5) return c.set(x, y, IRON[1]);
    pane(c, e, x, y, h);
    if ((x * 3 + y * 7) % 5 < 2) { const k = [hex('#5a2834'), hex('#28406e'), hex('#6e5a28')][(x + y) % 3]; c.set(x, y, k); e.set(x, y, [k[0] * 1.9, k[1] * 1.5, k[2] * 1.4]); }
  })],
  // church doorway in a deep pointed arch with a carved tympanum
  'fr.portal': [32, 46, (c, _e, w, h) => every(w, h, (x, y) => {
    if (!pointed(x, y, w, h)) return;
    const inner = (k: number) => pointed(x - k, y - k, w - 2 * k, h - k);
    if (!inner(5)) return c.set(x, y, STONE[!inner(1) ? 4 : !inner(2) ? 1 : !inner(3) ? 3 : !inner(4) ? 0 : 2]);
    if (y < 23) { const f = (x % 4 > 0 && y > 14 + ((x >> 2) % 2) * 2) || Math.hypot(x - 15.5, y - 13) < 2.4; return c.set(x, y, STONE[f ? ((x + y) % 3 ? 3 : 4) : 1]); }
    if (y < 25) return c.set(x, y, STONE[4]);
    const fx = Math.min(x, w - 1 - x);
    c.set(x, y, fx === 15 ? STONE[3] : (y === 29 || y === 38) && fx < 13 ? IRON[2] : OAK[fx % 3 === 0 ? 1 : 3]);
  })],
  // the rose window over the doors
  'fr.rose': [42, 42, (c, e, w, h) => every(w, h, (x, y) => {
    const dx = x + 0.5 - w / 2, dy = y + 0.5 - h / 2, d = Math.hypot(dx, dy), a = Math.atan2(dy, dx);
    if (d > 21) return;
    const n = d < 11 ? 12 : 24, spoke = Math.abs(((a / (Math.PI * 2)) * n + 48) % 1 - 0.5) * 2;
    const tracery = d > 18.5 || Math.abs(d - 11) < 0.7 || d < 2.2 || (d > 3 && spoke > 1 - 5.2 / d) || Math.abs(d - 4.5) < 0.5;
    if (tracery) return c.set(x, y, STONE[d > 20 ? 2 : dx + dy < 0 ? 4 : 3]);
    const k = [hex('#5c2338'), hex('#274074'), hex('#3b2a68'), hex('#7a6230')][(Math.floor((a / (Math.PI * 2)) * n + 48) + (d < 11 ? 1 : 0)) % 4];
    c.set(x, y, k); e.set(x, y, [k[0] * 2.1, k[1] * 1.8, k[2] * 1.7]);
  })],
  // three gold lilies on blue
  'fr.arms': [18, 22, (c, _e, w, h) => every(w, h, (x, y) => {
    const dx = Math.abs(x + 0.5 - w / 2), half = y < 13 ? 8.5 : 8.5 * Math.sqrt(Math.max(0, 1 - ((y - 13) / 9) ** 2));
    if (dx > half) return;
    if (dx > half - 1.2 || y === 0) return c.set(x, y, GOLD[2]);
    c.set(x, y, [[4.5, 6], [12.5, 6], [8.5, 14]].some(([a, b]) => lily(x - a, y - b)) ? GOLD[2] : hex((x + y) % 5 ? '#2f4f8a' : '#294679'));
  })],
  'fr.louvre': [12, 30, (c, _e, w, h) => every(w, h, (x, y) => {
    if (pointed(x, y, w, h)) c.set(x, y, rimOf(pointed)(x, y, w, h) ? STONE[4] : [DARK, OAK[1], OAK[3]][y % 3]);
  })],
  // French merchant ships before the Revolution: a white cross on blue
  'flag.fr': [24, 14, (c, _e, w, h) => every(w, h, (x, y) => c.set(x, y, hex((x > 9 && x < 14) || (y > 4 && y < 9) ? ((x + y) % 5 ? '#ece8dc' : '#dcd6c6') : (x + y) % 5 ? '#2f4f8a' : '#294679')))],
};
