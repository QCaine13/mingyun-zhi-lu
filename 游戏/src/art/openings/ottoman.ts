// Doors, windows, signs and the flag of the ottoman kit (styles/ottoman.ts). Same format as art/atlas.ts:
// id -> [width, height, draw]; 16 texels = 1 world unit; `c` is the colour, `e` the lit-window mask.
// Every id starts with `ot.` (or is `flag.ot`), so the packer puts this kit after the older ones.
// All drawn from general knowledge of the period, not copied from particular buildings.
import { type Pix, type RGB, clamp01, hex, pick, ramp } from '../pixel';

type Draw = (c: Pix, e: Pix, w: number, h: number) => void;
export type Openings = Record<string, [w: number, h: number, draw: Draw]>;

const MARBLE = ramp('#6f6c66', '#96928a', '#b7b3aa', '#d0ccc2', '#e6e2d8', '#f3f0e8');
const WALNUT = ramp('#1c110c', '#35211a', '#543627', '#744d36', '#936749', '#b08660');
const LEAF = ramp('#2e2c2a', '#4a4743', '#67635d', '#86817a', '#a39e96');
const PAINTED = ramp('#8b857a', '#b3ac9f', '#d2cbbc', '#e9e3d5', '#f6f2e7');
const GLASS = ramp('#131a26', '#1f2b3d', '#304259', '#4a617c');
const WARM = ramp('#6b2e10', '#c2621f', '#f2a142', '#ffd58a');
const IRON = ramp('#121318', '#24262d', '#43464f');
const GOLD = ramp('#7a5714', '#b98a28', '#e6c25c');
const DARK = hex('#120d0b');

const pane = (c: Pix, e: Pix, x: number, y: number, h: number) => {
  c.set(x, y, pick(GLASS, clamp01(0.2 + (1 - y / h) * 0.6 + (((x * 3 + y * 5) % 7) - 3) * 0.05), x, y, 0.3));
  e.set(x, y, pick(WARM, clamp01(0.92 - Math.abs(y / h - 0.45) * 0.6), x, y, 0.4));
};
/** pointed (two-centred) opening, w wide */
const pointed = (x: number, y: number, w: number, h: number) => {
  if (x < 0 || x >= w || y < 0 || y >= h) return false;
  const r = w * 0.75, spring = w * 0.7;
  if (y >= spring) return true;
  const dy = spring - (y + 0.5);
  return Math.hypot(x + 0.5 - (w - r), dy) <= r && Math.hypot(x + 0.5 - r, dy) <= r;
};
const each = (w: number, h: number, f: (x: number, y: number) => void) => { for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) f(x, y); };

/** Tall house window: painted frame; the lower two thirds behind a wooden lattice (kafes) or open sashes. */
const house = (lattice: boolean): Draw => (c, e, w, h) => {
  const split = Math.round(h * 0.34), mid = (w - 1) / 2;
  each(w, h, (x, y) => {
    if (x === 0 || x === w - 1 || y === 0 || y === h - 1 || y === split) return c.set(x, y, PAINTED[y === split ? 4 : x === w - 1 ? 2 : 3]);
    if (y === 1 || x === 1 || y === split + 1) { c.set(x, y, DARK); if (y !== 1) e.set(x, y, hex('#3a1808')); return; }
    if (y < split || !lattice) {
      if (x === mid || (!lattice && (y - split) % 5 === 0)) return c.set(x, y, PAINTED[3]);
      return pane(c, e, x, y, h);
    }
    const a = (x + y) % 4 === 0, b = (x - y + 64) % 4 === 0;
    if (a || b) { c.set(x, y, WALNUT[a && b ? 5 : 4]); if (!(a && b)) e.set(x, y, hex('#2a1206')); }
    else { c.set(x, y, WALNUT[0]); e.set(x, y, pick(WARM, 0.62, x, y, 0.5)); }
  });
};

/** Coloured-glass window of a mosque: a plaster web of round lights under a pointed head. */
const stained = (pitch: number): Draw => (c, e, w, h) => each(w, h, (x, y) => {
  if (!pointed(x, y, w, h)) return;
  if (!pointed(x - 1, y, w, h) || !pointed(x + 1, y, w, h) || !pointed(x, y - 1, w, h) || y === h - 1) return c.set(x, y, MARBLE[4]);
  const row = Math.floor(y / pitch), lx = (x + (row % 2 ? pitch / 2 : 0)) % pitch, ly = y % pitch;
  if (Math.hypot(lx + 0.5 - pitch / 2, ly + 0.5 - pitch / 2) > pitch / 2 - 0.35) return c.set(x, y, MARBLE[1]);
  const k = (row * 5 + Math.floor((x + (row % 2 ? pitch / 2 : 0)) / pitch) * 3) % 5;
  c.set(x, y, [hex('#20344e'), hex('#274a52'), hex('#5a2a28'), hex('#2a3c5c'), hex('#5a4420')][k]);
  e.set(x, y, [hex('#a8621c'), hex('#1f5a4c'), hex('#8a2414'), hex('#b07c34'), hex('#964a10')][k]);
});

/** Stone-framed window with an iron grille of square bars, for ground floors and public buildings. */
const grille: Draw = (c, e, w, h) => each(w, h, (x, y) => {
  const f = Math.min(x, w - 1 - x, y, h - 1 - y);
  if (f < 2) return c.set(x, y, MARBLE[f === 0 ? (x === w - 1 || y === h - 1 ? 2 : 4) : 3]);
  if (f === 2 && (y === 2 || x === 2)) return c.set(x, y, DARK);
  const gx = (x - 2) % 4 === 3, gy = (y - 2) % 4 === 3;
  if (gx || gy) return c.set(x, y, hex(gx && gy ? '#8d9098' : '#5c5f68'));
  pane(c, e, x, y, h);
});

/** Walnut or painted door: two leaves of small sunk panels, iron rings (neutral: tinted per building). */
const door: Draw = (c, _e, w, h) => each(w, h, (x, y) => {
  const fx = Math.min(x, w - 1 - x);
  if (y < 2 || fx < 1) return c.set(x, y, LEAF[y === 0 || fx === 0 ? 4 : 1]);
  const lx = fx - 1, half = w / 2 - 1, py = (y - 2) % 10;
  const m = Math.min(lx - 1, half - 2 - lx, py - 1, 8 - py);
  c.set(x, y, LEAF[fx >= w / 2 - 1 ? 0 : m < 0 ? 3 : m === 0 ? (py < 4 ? 0 : 4) : 2]);
  if (Math.abs(y - h * 0.55) < 1.2 && fx === Math.floor(w / 2) - 3) c.set(x, y, GOLD[2]);
});

/** Mosque / han portal: a tall marble slab, a stepped (muqarnas) hood, a gilt inscription, the door in the niche. */
const portal: Draw = (c, _e, w, h) => each(w, h, (x, y) => {
  const fx = Math.min(x, w - 1 - x), dx = Math.abs(x + 0.5 - w / 2);
  if (fx < 2 || y < 2) return c.set(x, y, MARBLE[fx === 0 || y === 0 ? 5 : 2]);
  const step = Math.floor((y - 4) / 3), hood = step < 0 ? 0 : 2.4 + step * 1.8;
  if (y < 20) {
    if (dx < hood && dx < w / 2 - 4) { // the stalactite steps
      const cell = Math.floor(dx + (step % 2) * 1.5) % 3, ly = (y - 4) % 3;
      return c.set(x, y, MARBLE[ly === 2 ? 0 : cell === 0 ? 1 : ly === 0 ? 4 : 3]);
    }
    return c.set(x, y, MARBLE[(x * 7 + y * 3) % 11 === 0 ? 3 : 4]);
  }
  if (dx > w / 2 - 5) return c.set(x, y, MARBLE[dx > w / 2 - 4 ? 4 : 1]);
  if (y < 26) return c.set(x, y, y === 20 || y === 25 ? GOLD[1] : (x * 5 + (y % 3) * 7) % 9 < 3 || (y === 23 && x % 4 !== 0) ? GOLD[2] : hex('#1f4a3c'));
  const lx = Math.floor(dx), ly = (y - 26) % 9;
  if (lx === 0) return c.set(x, y, WALNUT[0]);
  c.set(x, y, lx === 1 || ly === 0 || lx > w / 2 - 7 ? WALNUT[3] : (lx + ly) % 4 === 0 || (lx - ly + 36) % 4 === 0 ? WALNUT[4] : WALNUT[2]);
  if (lx === 2 && y > 34 && y < 37) c.set(x, y, GOLD[2]);
});

/** Open shop front: goods on shelves behind the counter, dark back, lamps at night. */
const RUG = [hex('#9c2f26'), hex('#28456e'), hex('#c08a3a'), hex('#e0d2ae'), hex('#4c6a3c')];
const shop = (kind: number): Draw => (c, e, w, h) => each(w, h, (x, y) => {
  const fx = Math.min(x, w - 1 - x);
  if (fx < 2 || y < 2) return c.set(x, y, WALNUT[fx === 0 || y === 0 ? 5 : 3]);
  const gx = x - 2, gy = y - 2;
  let col: RGB = hex('#2a1b13'), glow: RGB = hex('#5a2a0e');
  const put = (k: RGB) => { col = k; glow = [Math.min(255, k[0] * 1.1), k[1] * 0.76, k[2] * 0.45]; };
  if (kind === 0) { // carpets: two hung, a pile of rolled ones
    const n = Math.floor(gx / 11), lx = gx % 11;
    if (gy < 17 && lx < 10) {
      const m = Math.min(lx, 9 - lx, gy, 16 - gy);
      put(m === 0 ? RUG[3] : m < 2 ? RUG[n ? 0 : 1] : Math.abs(lx - 4.5) + Math.abs((gy % 8) - 4) * 0.8 < 2.4 ? RUG[2] : RUG[n ? 1 : 0]);
    } else if (gy >= 18) put(Math.hypot((gx % 6) - 2.5, ((gy - 18) % 5) - 2) < 1.1 ? RUG[3] : (gy - 18) % 5 === 4 || gx % 6 === 5 ? hex('#3a1c18') : RUG[(Math.floor(gx / 6) + Math.floor(gy / 5)) % 3]);
  } else if (kind === 1) { // silks and mohair: hanging lengths over folded bolts
    const silk = [hex('#b5472f'), hex('#d8b25a'), hex('#5a7a94'), hex('#7a3a5c'), hex('#5c8060')];
    if (gy < 15 && gx % 5 < 4) put((gx + gy * 3) % 11 === 0 ? GOLD[2] : silk[Math.floor(gx / 5) % 5]);
    else if (gy > 16 && gy % 3 !== 0) put(silk[(Math.floor(gx / 8) * 2 + Math.floor(gy / 3)) % 5]);
  } else if (kind === 2) { // spices and coffee: jars above, open sacks with heaped tops below
    if (gy > 1 && gy < 9 && gx % 5 < 4) put(gy < 3 ? WALNUT[4] : [hex('#d6d0be'), hex('#33689a'), hex('#c98a3a')][Math.floor(gx / 5) % 3]);
    else if (gy === 10) put(WALNUT[4]);
    else if (gy > 13) { const n = Math.floor(gx / 7), lx = (gx % 7) - 3; if (Math.abs(lx) < 3.4 && gy > 14 + Math.abs(lx) * 0.8) put(gy < 19 ? [hex('#c8541e'), hex('#d9a52e'), hex('#4a2a18'), hex('#8a9a3e')][n % 4] : hex((gx + gy) % 3 ? '#c4a878' : '#a88c60')); }
  } else { // metalwork: copper trays and ewers, blades on the wall
    if (gy < 12) { const n = Math.floor(gx / 8), d = Math.hypot((gx % 8) - 3.5, gy - 6); if (n % 2 === 0 ? d < 3.6 : Math.abs((gx % 8) - 3.5 - (gy - 6) * 0.35) < 0.9) put(n % 2 ? hex('#c8ccd0') : d < 1.4 ? hex('#e8a868') : hex('#bb6a34')); }
    else if (gy === 13) put(WALNUT[4]);
    else if (gy > 15) { const lx = (gx % 7) - 3, ly = gy - 21; if (Math.hypot(lx, ly) < 2.8 || (Math.abs(lx) < 1 && gy > 16)) put(lx < 0 ? hex('#e0955a') : hex('#a85a2c')); }
  }
  c.set(x, y, col);
  e.set(x, y, glow);
});

/** Coffee house: a wide opening on a room with a low bench, turbaned guests, the hearth with its pots. */
const cafe: Draw = (c, e, w, h) => each(w, h, (x, y) => {
  const fx = Math.min(x, w - 1 - x);
  if (fx < 2 || y < 2) return c.set(x, y, WALNUT[fx === 0 || y === 0 ? 5 : 3]);
  const gx = x - 2, gy = y - 2;
  let col: RGB = hex('#5c3c26'), glow = pick(WARM, clamp01(0.75 - gy * 0.015), x, y, 0.4);
  if (gy < 5 && (gx % 9 === 4 ? gy < 3 : Math.hypot((gx % 9) - 4, gy - 3.4) < 1.6)) { col = hex('#f0d890'); glow = WARM[3]; } // hanging lamps
  for (const [px, robe] of [[3.5, '#7a2f28'], [11, '#2f5a4a'], [18.5, '#33456a']] as const) {
    if (Math.hypot(gx - px, (gy - 8.5) * 1.2) < 2.5) { col = hex('#ece4d2'); glow = hex('#e8a050'); } // turban
    if (Math.abs(gx - px) < 1.6 && gy > 9 && gy < 13) { col = hex('#c08a64'); glow = hex('#a85a24'); }
    if (gy >= 13 && gy < 20 && Math.abs(gx - px) < 2 + (gy - 13) * 0.35) { col = hex(robe); glow = hex('#4a2210'); }
  }
  if (gy >= 20) { col = gy === 20 ? hex('#c8a45a') : gx % 6 < 3 ? RUG[0] : RUG[1]; glow = hex('#6a2c10'); }
  c.set(x, y, col);
  e.set(x, y, [glow[0] * 0.6, glow[1] * 0.6, glow[2] * 0.6]);
});

/** Warehouse leaves: heavy boards on iron straps. */
const load: Draw = (c, _e, w, h) => each(w, h, (x, y) => {
  const fx = Math.min(x, w - 1 - x);
  if (fx === 0 || y === 0) return c.set(x, y, WALNUT[4]);
  if (fx === w / 2 - 1) return c.set(x, y, WALNUT[0]);
  if ((y === 6 || y === 7 || y === h - 8 || y === h - 7) && fx < 10) return c.set(x, y, IRON[y % 2 ? 0 : 2]);
  c.set(x, y, pick(LEAF, fx % 4 === 0 ? 0.1 : 0.5 + ((Math.floor(x / 4) * 37) % 5) * 0.07, x, y, 0.3));
});

/** Blue, white and red tile panel: a carnation in a pointed field. */
const tile: Draw = (c, _e, w, h) => each(w, h, (x, y) => {
  const f = Math.min(x, w - 1 - x, y, h - 1 - y), dx = Math.abs((x % 16) - 7.5), dy = y - h * 0.45;
  if (f === 0) return c.set(x, y, hex('#e4e6e0'));
  if (f === 1) return c.set(x, y, x % 2 === y % 2 ? hex('#2c5a96') : hex('#3f93a0'));
  c.set(x, y, Math.hypot(dx, dy) < 2 ? hex('#b8402c') : Math.abs(Math.hypot(dx, dy) - 3.6) < 0.8 ? hex('#2c5a96') : dx < 0.7 && dy > 2 ? hex('#2f7a5c') : (dx * 3 + y) % 7 < 1.4 ? hex('#3f93a0') : hex('#eceee6'));
});

/** Painted board of a trade: gilt rim, a coloured field, the picture given by `f` (centre-relative). */
const sign = (ground: string, f: (x: number, y: number) => RGB | null): [number, number, Draw] => [18, 16, (c, _e, w, h) => each(w, h, (x, y) => {
  const fx = Math.min(x, w - 1 - x), fy = Math.min(y, h - 1 - y);
  if (fx + fy < 2) return;
  if (fx === 0 || fy === 0 || fx + fy === 2) return c.set(x, y, GOLD[y < h / 2 ? 2 : 1]);
  c.set(x, y, f(x + 0.5 - w / 2, y + 0.5 - h / 2) ?? hex(ground));
})];

export const ottomanOpenings: Openings = {
  // Original design (a red field with a pale crescent), not an exact copy of a real flag.
  'flag.ot': [24, 14, (c, _e, w, h) => each(w, h, (x, y) => c.set(x, y, Math.hypot(x - 11, y - 6.5) < 4.4 && Math.hypot(x - 13, y - 6.5) > 3.5 ? hex('#ece8dc') : hex((x + y) % 5 === 0 ? '#93231b' : '#a8281f')))],
  'ot.lattice': [11, 22, house(true)],
  'ot.sash': [11, 22, house(false)],
  'ot.grille': [12, 18, grille],
  'ot.stained': [14, 26, stained(4)],
  'ot.small': [8, 12, stained(4)],
  'ot.door': [18, 34, door],
  'ot.portal': [32, 48, portal],
  'ot.load': [26, 32, load],
  'ot.shop0': [26, 30, shop(0)],
  'ot.shop1': [26, 30, shop(1)],
  'ot.shop2': [26, 30, shop(2)],
  'ot.shop3': [26, 30, shop(3)],
  'ot.cafe': [26, 30, cafe],
  'ot.tile': [16, 14, tile],
  // gilt crescent, horns up
  'ot.crescent': [10, 10, (c, _e, w, h) => each(w, h, (x, y) => { if (Math.hypot(x - 4.5, y - 4.5) < 5 && Math.hypot(x - 4.5, y - 2.2) > 3.7) c.set(x, y, GOLD[x < 5 ? 2 : 1]); })],
  'ot.sign.carpet': sign('#24453a', (x, y) => (Math.abs(x) < 6 && Math.abs(y) < 5 ? (Math.abs(x) > 5 ? RUG[3] : Math.abs(x) + Math.abs(y) < 3.4 ? RUG[2] : Math.abs(y) > 4 ? RUG[1] : RUG[0]) : null)),
  'ot.sign.silk': sign('#33476a', (x, y) => (Math.abs(x) < 5.5 - Math.abs(y) * 0.3 && Math.abs(y) < 5 ? ((x * 2 + y * 3 + 90) % 8 < 2 ? GOLD[2] : hex('#b5472f')) : null)),
  'ot.sign.spice': sign('#7a2f22', (x, y) => (y > 0 && y < 6 && Math.abs(x) < 4.6 ? hex((x + y + 40) % 3 < 1 ? '#a88c60' : '#d2b684') : y <= 0 && y > -4.4 && Math.abs(x) < 4.4 + y ? hex('#e08a2a') : null)),
  'ot.sign.metal': sign('#e2d8bc', (x, y) => (Math.abs(Math.hypot(x + 3, y - 1) - 7) < 0.9 && x > 0 && y < 3 ? hex('#6a7480') : Math.hypot(x + 2, y) < 3.2 ? (Math.hypot(x + 2, y) < 1.2 ? hex('#e8a868') : hex('#b0602c')) : null)),
  'ot.sign.coffee': sign('#24453a', (x, y) => ((y > -2 && y < 4.6 && Math.abs(x + 1) < 2 + (y + 2) * 0.28) || (y > -5 && y <= -2 && Math.abs(x + 1) < 1.3) || (x > 2 && x < 7.4 && Math.abs(y + 1.4 + (x - 2) * 0.35) < 0.8) ? (x < -1.4 ? hex('#f0c08a') : hex('#c8763a')) : null)),
  'ot.sign.han': sign('#7a2f22', (x, y) => (Math.hypot(x, y - 1) < 5 && y < 5.4 && y > -4.4 ? (Math.abs(x) < 2.2 && y > -1.6 ? DARK : hex('#e6dcc0')) : null)),
  'ot.sign.scales': sign('#33476a', (x, y) => (Math.abs(x) < 0.7 && y < 5 ? GOLD[2] : Math.abs(y + 3.6) < 0.7 && Math.abs(x) < 5.6 ? GOLD[2] : Math.hypot(Math.abs(x) - 4.6, y - 0.6) < 2.2 && y > 0.6 ? GOLD[1] : null)),
  'ot.sign.ship': sign('#6f93aa', (x, y) => (y > 2 && y < 4.4 && Math.abs(x) < 5.6 - (y - 2) * 0.6 ? hex('#4a2f1c') : y >= 4.4 ? hex('#33506a') : y < 1.6 && y > -5 && x > -4 + (y + 5) * 0.1 && x < -3 + (y + 5) * 1.1 ? hex('#efe9d8') : null)),
};
