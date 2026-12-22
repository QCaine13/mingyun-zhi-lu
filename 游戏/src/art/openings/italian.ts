// Doors, windows, signs and the flag of the italian kit (styles/italian.ts). Same format as art/atlas.ts:
// id -> [width, height, draw]; 16 texels = 1 world unit; `c` is the colour, `e` the lit-window mask.
// Every id starts with `it.` (or is `flag.it`), so the packer puts this kit after the older ones.
// Shapes are drawn from general knowledge of Venice and Livorno, not from surveyed buildings.
import { type Pix, type RGB, clamp01, hex, pick, ramp, rng } from '../pixel';

type Draw = (c: Pix, e: Pix, w: number, h: number) => void;
export type Openings = Record<string, [w: number, h: number, draw: Draw]>;

const ISTRIA = ramp('#6e6a61', '#948f84', '#b8b3a6', '#d3cec0', '#e6e1d3', '#f3efe3'); // white Istrian stone
const WOOD = ramp('#1f1510', '#36241a', '#523727', '#6f4c35', '#8a6244');
const LEAF = ramp('#2e2c2a', '#4a4743', '#67635d', '#86817a', '#a39e96'); // neutral, tinted per building
const GLASS = ramp('#121826', '#1f2c42', '#31455f', '#4b6584');
const WARM = ramp('#6b2e10', '#c2621f', '#f2a142', '#ffd58a');
const IRON = ramp('#111216', '#23252c', '#3a3d46', '#565a64');
const GOLD = ramp('#6a4a10', '#a77d22', '#d9b04a', '#f2d983');
const GREEN = ramp('#12301f', '#1f4c33', '#2f6a48', '#4a8a62');
const BRICK = ramp('#5e2a20', '#84392a', '#a34c36', '#bb6447', '#c97f5f');
const DARK = hex('#0d0b0c');

type Inside = (x: number, y: number) => boolean;
/** half-width share of an ogee head at u = 0 (springing) .. 1 (tip) */
const ogeeHalf = (u: number) => (u < 0.55 ? Math.sqrt(1 - (u / 0.75) ** 2) : 0.68 * (1 - (u - 0.55) / 0.45) ** 1.6);
const ogee = (w: number, h: number, inset = 0, head = 0.95): Inside => (x, y) => {
  const hh = w * head, top = inset * 2.2, dx = Math.abs(x + 0.5 - w / 2);
  if (y >= h || y < top) return false;
  const half = w / 2 - inset;
  if (y >= hh) return dx <= half;
  return dx <= Math.max(0.55, half * ogeeHalf((hh - y - 0.5) / (hh - top)));
};
const round = (w: number, h: number, inset = 0): Inside => (x, y) => {
  const r = w / 2, dx = Math.abs(x + 0.5 - r);
  if (dx > r - inset || y >= h || y < inset) return false;
  return y >= r || Math.hypot(dx, y + 0.5 - r) <= r - inset + 0.25;
};
const each = (w: number, h: number, f: (x: number, y: number) => void) => { for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) f(x, y); };
/** old glass: cool by day with a paler top, warm at night */
const pane = (c: Pix, e: Pix, x: number, y: number, h: number, glow = 1) => {
  c.set(x, y, pick(GLASS, clamp01(0.3 + (1 - y / h) * 0.5 + (((x * 3 + y * 5) % 7) - 3) * 0.05), x, y, 0.3));
  const k = pick(WARM, clamp01(0.95 - Math.abs(y / h - 0.45) * 0.7), x, y, 0.4);
  e.set(x, y, [k[0] * glow, k[1] * glow, k[2] * glow]);
};

/** two-centred pointed opening: half-width `hw` about `cx`, springing at row `sp`, foot at `h` */
const lancet = (cx: number, hw: number, sp: number, h: number): Inside => (x, y) => {
  const dx = Math.abs(x + 0.5 - cx), up = sp - y - 0.5;
  if (y >= h || dx > hw) return false;
  return up <= 0 || Math.hypot(dx + hw * 0.7, up) <= hw * 1.7;
};
/** a stone parapet of little columns filling the foot of an opening */
const foot = (c: Pix, x: number, y: number, top: number, h: number) => c.set(x, y, y === top || y === h - 1 ? ISTRIA[5] : (x + 1) % 3 === 0 ? ISTRIA[4] : ISTRIA[1]);
/** one light of a Venetian window: a pointed opening with small cusps under a white ogee hood */
const gothic: Draw = (c, e, w, h) => {
  const hood = ogee(w, h, 0, 1.0), sp = Math.round(w * 0.86), light = lancet(w / 2, w / 2 - 2, sp, h);
  each(w, h, (x, y) => {
    const dx = Math.abs(x + 0.5 - w / 2);
    if (!light(x, y)) { if (hood(x, y) || (y >= sp - 6 && dx < w / 2)) c.set(x, y, ISTRIA[x < w / 2 ? 5 : light(x - 1, y) ? 2 : 4]); return; }
    if (y === sp - 3 && !light(x < w / 2 ? x - 1 : x + 1, y)) { c.set(x, y, ISTRIA[5]); return; } // cusps
    if (y >= h - 6) foot(c, x, y, h - 6, h);
    else if (dx < 0.6 || (y - sp + 20) % 5 === 0) c.set(x, y, WOOD[1]);
    else pane(c, e, x, y, h);
  });
};
/** the tall palace window: two lights and a quatrefoil under one ogee */
const gothicBig: Draw = (c, e, w, h) => {
  const hood = ogee(w, h, 0, 0.8), sp = Math.round(w * 0.86), q = Math.round(w * 0.42);
  const lights = [lancet(w / 4 + 1, w / 4 - 2, sp, h), lancet((w * 3) / 4 - 1, w / 4 - 2, sp, h)];
  each(w, h, (x, y) => {
    if (!hood(x, y)) return;
    const dx = Math.abs(x + 0.5 - w / 2), qy = Math.abs(y + 0.5 - q), d = Math.min(Math.hypot(dx - 2.2, qy), Math.hypot(dx, qy - 2.2));
    if (d < 2.1) { pane(c, e, x, y, h, 0.5); return; }
    if (lights[0](x, y) || lights[1](x, y)) {
      if (y >= h - 7) foot(c, x, y, h - 7, h);
      else if ((y - sp + 20) % 5 === 0) c.set(x, y, WOOD[1]);
      else pane(c, e, x, y, h, 0.5);
      return;
    }
    c.set(x, y, ISTRIA[d < 3 ? 3 : !hood(x + 1, y) ? 2 : !hood(x - 1, y) || y % 6 ? 5 : 4]);
  });
};
/** plain casement: two leaves of square panes in a stone frame */
const casement = (rows: number): Draw => (c, e, w, h) => each(w, h, (x, y) => {
  if (x === 0 || x === w - 1 || y === 0) { c.set(x, y, DARK); return; }
  const m = Math.abs(x + 0.5 - w / 2) < 1;
  if (m || x === 1 || x === w - 2 || y === 1 || y === h - 1 || Math.round(((y - 1) * rows) % (h - 2)) < rows) { c.set(x, y, WOOD[m ? 4 : 3]); return; }
  pane(c, e, x, y, h);
});
const grille: Draw = (c, e, w, h) => each(w, h, (x, y) => {
  if (x === 0 || x === w - 1 || y === 0) c.set(x, y, DARK);
  else if (x % 3 === 0 || y % 4 === 2) c.set(x, y, IRON[y % 4 === 2 ? 3 : 2]);
  else pane(c, e, x, y, h);
});
/** louvred shutters pulled to against the sun */
const persiana: Draw = (c, _e, w, h) => each(w, h, (x, y) => {
  const lx = Math.abs(x + 0.5 - w / 2);
  if (lx < 0.6 || y === 0) c.set(x, y, GREEN[0]);
  else if (lx > w / 2 - 1 || lx < 1.6 || y === 1 || y === h - 1 || Math.abs(y - h / 2) < 0.6) c.set(x, y, GREEN[3]);
  else c.set(x, y, GREEN[y % 2 ? 2 : 1]);
});
/** round-headed street door in a stone arch, a fan grille over two leaves */
const door: Draw = (c, e, w, h) => {
  const out = round(w, h), mid = round(w, h, 2.5);
  each(w, h, (x, y) => {
    if (!out(x, y)) return;
    const dx = x + 0.5 - w / 2, fx = Math.floor(Math.abs(dx));
    if (!mid(x, y)) { const a = Math.atan2(w / 2 - y, dx); c.set(x, y, ISTRIA[y < w / 2 ? (Math.abs(Math.sin(a * 5)) < 0.2 ? 2 : 5) : y % 6 === 0 ? 2 : dx < 0 ? 5 : 4]); return; }
    if (y < w / 2 - 1) { if (Math.abs(Math.sin(Math.atan2(y - w / 2, dx) * 3)) < 0.22) c.set(x, y, IRON[1]); else pane(c, e, x, y, 14); return; }
    if (y < w / 2 + 1) { c.set(x, y, ISTRIA[4]); return; }
    const py = Math.floor(y - w / 2) % 11, m = Math.min(fx - 1, 5 - fx, py - 1, 9 - py);
    c.set(x, y, fx === 0 ? LEAF[0] : LEAF[m < 0 ? 2 : m === 0 ? (py < 5 ? 0 : 4) : 3]);
    if (fx === 1 && y === 21) c.set(x, y, GOLD[2]);
  });
};
/** water gate of a warehouse: big rusticated arch, iron fan, tarred leaves, weed on the threshold */
const water: Draw = (c, _e, w, h) => {
  const out = round(w, h), mid = round(w, h, 4);
  each(w, h, (x, y) => {
    if (!out(x, y)) return;
    const dx = x + 0.5 - w / 2, fx = Math.floor(Math.abs(dx));
    if (!mid(x, y)) {
      const a = Math.atan2(w / 2 - y, dx), joint = y < w / 2 ? Math.abs(Math.sin(a * 6.5)) < 0.16 : y % 6 === 0;
      c.set(x, y, y > h - 5 ? hex((x + y) % 3 ? '#5d6f4c' : '#7d8a66') : ISTRIA[joint ? 1 : out(x - 1, y - 1) ? 4 : 5]);
      return;
    }
    if (y < w / 2 - 2) { c.set(x, y, Math.abs(Math.sin(Math.atan2(y - w / 2, dx) * 4.5)) < 0.2 || Math.abs(Math.hypot(dx, y - w / 2) - 7) < 0.6 ? IRON[3] : DARK); return; }
    if (y < w / 2) { c.set(x, y, WOOD[4]); return; }
    if (y > h - 4) { c.set(x, y, hex((x + y) % 4 ? '#4c5b3c' : '#6b7a52')); return; }
    const strap = (y - Math.floor(w / 2)) % 11;
    c.set(x, y, fx === 0 ? DARK : (strap === 4 || strap === 5) && fx < 11 ? IRON[strap === 4 ? 3 : 1] : pick(WOOD, fx % 3 === 0 ? 0.1 : 0.5 + ((Math.floor(x / 3) * 37) % 5) * 0.07, x, y, 0.3));
  });
};
/** saints and scrolls in gold mosaic */
const mosaic = (c: Pix, e: Pix, x: number, y: number, dx: number, foot: number) => {
  const k = Math.round(dx / 6), lx = dx - k * 6, up = foot - y, tall = 9 - Math.abs(k) * 2;
  const halo = Math.hypot(lx, up - tall) < 2.4, face = Math.hypot(lx, up - tall) < 1.2, robe = up < tall - 1 && Math.abs(lx) < 1.9;
  c.set(x, y, face ? hex('#d9a47c') : halo ? GOLD[3] : robe ? hex(['#3c5a94', '#a03a2e', '#e6dcc4'][(k + 9) % 3]) : GOLD[(x * 5 + y * 3) % 7 < 2 ? 1 : 2]);
  e.set(x, y, hex('#2c1c06'));
};
/** a door of the great domed church: stacked marble jambs, bronze leaves, a mosaic over them */
const marco: Draw = (c, e, w, h) => {
  const out = round(w, h), mid = round(w, h, 4);
  const marble = [ISTRIA[5], hex('#7d9a8a'), hex('#b8705c'), ISTRIA[3]];
  each(w, h, (x, y) => {
    if (!out(x, y)) return;
    const dx = x + 0.5 - w / 2, fx = Math.floor(Math.abs(dx)), foot = Math.floor(w / 2) + 2;
    if (!mid(x, y)) { c.set(x, y, y < w / 2 ? ISTRIA[out(x, y - 1) ? 4 : 5] : marble[Math.min(3, Math.floor(w / 2 - 0.5 - fx))]); return; }
    if (y < foot) mosaic(c, e, x, y, dx, foot);
    else if (y < foot + 2) c.set(x, y, ISTRIA[y === foot ? 5 : 2]);
    else {
      const py = (y - foot) % 7;
      c.set(x, y, fx === 0 ? DARK : fx > w / 2 - 6 ? WOOD[0] : py === 0 || fx % 5 === 0 ? hex('#6a4a1c') : py === 3 && fx % 5 > 1 ? hex('#c9a24c') : hex('#8a672c'));
    }
  });
};
const lunette: Draw = (c, e, w, h) => {
  const out = round(w, 99), mid = round(w, 99, 2);
  each(w, h, (x, y) => { if (!out(x, y)) return; if (!mid(x, y) || y === h - 1) c.set(x, y, ISTRIA[5]); else mosaic(c, e, x, y, x + 0.5 - w / 2, h); });
};
/** great window over the middle door: five round lights, dark by day */
const thermal: Draw = (c, e, w, h) => {
  const out = round(w, 99), mid = round(w, 99, 2);
  each(w, h, (x, y) => {
    if (!out(x, y)) return;
    const dx = Math.abs(x + 0.5 - w / 2);
    if (!mid(x, y) || y === h - 1 || Math.abs(dx - w / 6) < 1) c.set(x, y, ISTRIA[mid(x, y) ? 4 : 5]);
    else if (x % 4 === 1 || y % 4 === 3) c.set(x, y, IRON[2]);
    else pane(c, e, x, y, h);
  });
};
/** church door: carved jambs, a small pediment, two walnut leaves */
const portal: Draw = (c, _e, w, h) => each(w, h, (x, y) => {
  const dx = Math.abs(x + 0.5 - w / 2), fx = Math.floor(dx);
  if (y < 10) { const e2 = y * 1.55 + 1; if (dx > e2) return; c.set(x, y, dx > e2 - 2 || y > 7 ? ISTRIA[5] : ISTRIA[dx < 2 && y > 4 ? 5 : 2]); return; }
  if (y < 14) { c.set(x, y, ISTRIA[y === 13 ? 1 : 4]); return; }
  if (dx > w / 2 - 1) return;
  if (dx > w / 2 - 5) { c.set(x, y, ISTRIA[y === 16 || y > h - 4 ? 5 : fx % 2 ? 4 : 2]); return; }
  const py = (y - 14) % 10, m = Math.min(fx - 1, 8 - fx, py - 1, 8 - py);
  c.set(x, y, fx === 0 ? DARK : WOOD[m < 0 ? 2 : m === 0 ? (py < 5 ? 1 : 4) : 3]);
  if (fx === 1 && y === 32) c.set(x, y, GOLD[2]);
});
const belfry: Draw = (c, _e, w, h) => {
  const out = round(w, h), mid = round(w, h, 1.5);
  each(w, h, (x, y) => {
    if (!out(x, y)) return;
    const dx = Math.abs(x + 0.5 - w / 2);
    if (!mid(x, y)) c.set(x, y, ISTRIA[4]);
    else if (y > 7 && y < 14 && dx < 1.1 + (y - 7) * 0.3) c.set(x, y, hex(dx < 1 ? '#b98f3f' : '#7a561f'));
    else c.set(x, y, y > h - 4 ? ISTRIA[x % 2 ? 4 : 1] : DARK);
  });
};
const quatrefoil: Draw = (c, _e, w, h) => each(w, h, (x, y) => {
  const dx = Math.abs(x + 0.5 - w / 2), dy = Math.abs(y + 0.5 - h / 2);
  if (Math.hypot(dx, dy) > w / 2) return;
  const q = Math.min(Math.hypot(dx - 2.4, dy), Math.hypot(dx, dy - 2.4));
  c.set(x, y, q < 2.2 ? DARK : ISTRIA[q < 3 ? 3 : 5]);
});
/** one repeat of the pink and white lozenge wall */
const lozenge: Draw = (c, _e, w, h) => each(w, h, (x, y) => {
  const a = (Math.abs(x - w / 2) + Math.abs(y - h / 2)) % 12, course = y % 3 === 2, joint = course || (x + Math.floor(y / 3) * 5) % 8 === 0;
  const base: RGB = a < 2 ? hex('#c4725e') : a >= 5 && a < 7 ? hex('#d59a84') : hex('#ecdcc6');
  c.set(x, y, joint ? [base[0] * 0.9, base[1] * 0.88, base[2] * 0.86] : base);
});
/** plaster fallen off above the foot of a wall: brick courses inside a ragged pale edge, damp at the bottom */
const peel = (seed: number): Draw => (c, _e, w, h) => {
  const r = rng(seed), bumps = Array.from({ length: Math.ceil(w / 4) + 2 }, () => r());
  each(w, h, (x, y) => {
    const i = Math.floor(x / 4), f = (x % 4) / 4, b = bumps[i] * (1 - f) + bumps[i + 1] * f;
    const side = Math.min(1, Math.min(x, w - 1 - x) / 6), top = h * (1 - side * (0.45 + b * 0.55));
    if (y < top) return;
    if (y < top + 1) { c.set(x, y, hex('#e7dcc6')); return; }
    const row = Math.floor(y / 3), joint = y % 3 === 0 || (x + (row % 2) * 4) % 8 === 0;
    c.set(x, y, joint ? hex(y > h - 5 ? '#77705f' : '#a89a84') : BRICK[Math.max(0, 1 + ((row * 7 + Math.floor((x + (row % 2) * 4) / 8) * 5) % 4) - (y > h - 5 ? 1 : 0))]);
  });
};
/** winged lion with a book, carved on a stone panel */
const LION = [
  '............ww..........',
  '..........wwww.....oo...',
  '...mm....wwwww....o..o..',
  '..mmmmm.wwwwww.......o..',
  '.mofommmwwwww.......o...',
  '.ooommmmwwwwooooooo.o...',
  '.oommmmmwwooooooooooo...',
  '..mmmmmoooooooooooooo...',
  'bb.mmmmooooooooooooo....',
  'bbo.mmooo.oooo.ooooo....',
  'bboooo.oo......oo.oo....',
  'bb.....oo......o...oo...',
  '.......oo.....oo....o...',
  '......ooo....ooo...ooo..',
];
/** the same beast for boards and the flag */
const CUB = [
  '......ww......',
  '.....www...o..',
  '.mm.www.....o.',
  'mmmmwww.....o.',
  'mommwoooooo.o.',
  'oommmooooooo..',
  '.mmmooooooooo.',
  'b.mooo.o..ooo.',
  'booo.o....o.o.',
  'b...oo...oo.oo',
];
const beast = (g: string, pale: RGB, body: RGB, mane: RGB): RGB | null => (g === 'w' || g === 'b' ? pale : g === 'o' ? body : g === 'm' ? mane : g === 'f' ? DARK : null);
const lion: Draw = (c, _e, w, h) => each(w, h, (x, y) => {
  const m = Math.min(x, y, w - 1 - x, h - 1 - y);
  if (m < 2) { c.set(x, y, ISTRIA[m === 0 ? 5 : 2]); return; }
  const g = LION[y - 2]?.[x - 2] ?? '.', lit = (LION[y - 3]?.[x - 2] ?? '.') === '.';
  c.set(x, y, beast(g, ISTRIA[(x + y) % 3 ? 5 : 3], GOLD[lit ? 3 : 2], GOLD[(x + y * 2) % 3 ? 1 : 2]) ?? hex('#4d5f7a'));
});

/** shop front: a stone counter, a wide opening with the wares, a boarded head */
const shop = (ware: (x: number, y: number) => RGB | null): Draw => (c, e, w, h) => each(w, h, (x, y) => {
  if (x < 2 || x >= w - 2 || y < 3) { c.set(x, y, x === 0 || y === 0 ? WOOD[4] : y === 2 ? WOOD[0] : WOOD[2]); return; }
  if (y > h - 9) { c.set(x, y, y < h - 6 ? ISTRIA[y === h - 8 ? 5 : 3] : (x + (y % 6 < 3 ? 4 : 0)) % 9 === 0 || y % 3 === 0 ? ISTRIA[1] : ISTRIA[3]); return; }
  const g = ware(x - 2, y - 3);
  c.set(x, y, g ?? (y < 7 ? DARK : hex('#2a1c16')));
  e.set(x, y, g ? [g[0] * 0.75, g[1] * 0.55, g[2] * 0.35] : hex('#7a3a12'));
});
const CLOTH = ['#a8322c', '#c99a35', '#3d5f8f', '#5c7a45'].map(hex);
const shops = [
  // mirrors in gilt frames
  shop((x, y) => { const lx = x % 11, ly = y - 4; if (ly < 0 || ly > 13 || lx > 9) return null; return lx === 0 || lx === 9 || ly === 0 || ly === 13 ? GOLD[2] : hex((lx + ly) % 7 < 2 ? '#e2f0f2' : ly < 6 ? '#a9c6d2' : '#7e9fb2'); }),
  // bolts of silk, hanging and folded
  shop((x, y) => (y < 11 ? (x % 6 === 5 ? null : (x % 6) === 1 ? hex('#f0dfb8') : CLOTH[Math.floor(x / 6) % 4]) : y > 13 ? (y % 3 === 1 ? hex('#33241c') : CLOTH[(Math.floor(y / 3) + Math.floor(x / 11)) % 4]) : null)),
  // sacks and baskets
  shop((x, y) => { const lx = (x % 11) - 5, top = 11 + Math.abs(lx) * 0.35; if (y < top) return y === 4 ? WOOD[3] : y > 4 && y < 8 && x % 5 < 3 ? hex('#b98a4a') : null; return y < top + 3 ? hex((x + y) % 3 ? '#dcb65a' : '#b98a34') : hex((x + y) % 4 ? '#b9a27c' : '#8f7a58'); }),
  // jars and flasks
  shop((x, y) => { const row = y < 10 ? 9 : 19, k = Math.floor(x / 5), lx = Math.abs((x % 5) - 2), ly = row - y; if (ly === 0) return WOOD[4]; return ly > 0 && ly < 7 && (ly < 5 ? lx < 2 : lx < 1) ? hex(['#e8e2d0', '#4f7a8a', '#b0573a', '#6f8a4a'][(k + (row > 10 ? 2 : 0)) % 4]) : null; }),
];

/** painted signboards */
const sign = (ground: string, f: (x: number, y: number) => RGB | null): Draw => (c, _e, w, h) => each(w, h, (x, y) => {
  const m = Math.min(x, y, w - 1 - x, h - 1 - y);
  c.set(x, y, m === 0 ? GOLD[2] : m === 1 ? GOLD[0] : f(x - w / 2 + 0.5, y - h / 2 + 0.5) ?? hex(ground));
});
const small = (x: number, y: number) => CUB[Math.floor(y + 5)]?.[Math.floor(x + 7)] ?? '.';

export const italianOpenings: Openings = {
  'it.gothic': [14, 28, gothic],
  'it.gothicLow': [14, 23, gothic],
  'it.gothicBig': [26, 41, gothicBig],
  'it.win': [12, 19, casement(4)],
  'it.winLow': [12, 13, casement(3)],
  'it.grille': [13, 13, grille],
  'it.persiana': [12, 19, persiana],
  'it.door': [19, 35, door],
  'it.water': [38, 42, water],
  'it.marco': [32, 42, marco],
  'it.lunette': [30, 16, lunette],
  'it.thermal': [38, 20, thermal],
  'it.portal': [32, 50, portal],
  'it.belfry': [11, 20, belfry],
  'it.quatrefoil': [12, 12, quatrefoil],
  'it.lozenge': [24, 24, lozenge],
  'it.peel0': [40, 16, peel(5)],
  'it.peel1': [26, 22, peel(11)],
  'it.peel2': [22, 10, peel(23)],
  'it.lion': [28, 18, lion],
  'it.shop0': [26, 32, shops[0]],
  'it.shop1': [26, 32, shops[1]],
  'it.shop2': [26, 32, shops[2]],
  'it.shop3': [26, 32, shops[3]],
  'it.sign.mirror': [18, 16, sign('#5a2430', (x, y) => { const d = Math.hypot(x / 0.8, y + 1); return d < 3.6 ? hex(x + y < -2 ? '#eef6f6' : '#9cc0cc') : d < 5 || (Math.abs(x) < 0.9 && y > 3 && y < 6) ? GOLD[2] : null; })],
  'it.sign.silk': [18, 16, sign('#e5dcc4', (x, y) => (Math.abs(x) < 5.8 && Math.abs(y) < 4.6 ? (Math.abs(x) > 4.6 ? hex('#7a3a24') : CLOTH[Math.floor((x + y + 12) / 3) % 4]) : null))],
  'it.sign.grain': [18, 16, sign('#4a5a34', (x, y) => (Math.abs(x) < 0.7 && y < 6 ? GOLD[1] : y < 2 && y > -5.6 && Math.abs(Math.abs(x) - 1.8 + ((y + 9) % 3) * 0.5) < 1.1 ? GOLD[3] : null))],
  'it.sign.jar': [18, 16, sign('#e5dcc4', (x, y) => (Math.abs(x) < (y < -3 ? 1.6 : y < 2 ? 3.6 : 3.6 - (y - 2) * 0.5) && y > -5.5 && y < 5.5 ? hex(y > -1 && y < 1 ? '#c99a35' : x < -1 ? '#5f8fae' : '#38678c') : null))],
  'it.sign.lion': [18, 16, sign('#8a2a26', (x, y) => beast(small(x, y), GOLD[2], ISTRIA[5], ISTRIA[3]))],
  'it.sign.cup': [18, 16, sign('#2f4a3a', (x, y) => (y > -4.5 && y < 0.5 && Math.abs(x) < 3.6 - Math.max(0, y + 1) * 0.9 ? hex(y < -2.5 ? '#8a2430' : '#e8e2d0') : (Math.abs(x) < 0.8 && y >= 0 && y < 4) || (Math.abs(x) < 2.6 && y >= 4 && y < 5.4) ? GOLD[2] : null))],
  'it.sign.ship': [18, 16, sign('#8fb0bd', (x, y) => (y > 2 && y < 4.5 && Math.abs(x) < 6 - (y - 2) * 0.7 ? hex('#4a2f1c') : y >= 4.5 ? hex('#33506a') : Math.abs(x) < 0.6 ? hex('#4a2f1c') : y < 1.5 && x > 0 && x < (y + 6) * 0.7 ? hex('#a8322c') : y < 1.5 && x < 0 && -x < (y + 6) * 0.5 ? hex('#f3efe3') : null))],
  'it.sign.coin': [18, 16, sign('#26365a', (x, y) => { const d = Math.min(Math.hypot(x + 2.6, y - 1.6), Math.hypot(x - 2.6, y - 1.6), Math.hypot(x, y + 2.4)); return d < 1.2 ? GOLD[1] : d < 2.6 ? GOLD[3] : null; })],
  // Original design (a red field with a gold lion between gold bands), not an exact copy of a real flag.
  'flag.it': [24, 14, (c, _e, w, h) => each(w, h, (x, y) => {
    if (x > 18 && y % 4 === 3 && x > 18 + (y % 8 === 3 ? 1 : 0)) return; // cut into tails
    const g = beast(small(x - 9, y - 6.5), GOLD[3], GOLD[2], GOLD[1]);
    c.set(x, y, y === 0 || y === h - 1 ? GOLD[2] : (g ?? hex((x + y) % 5 === 0 ? '#9c2a22' : '#b2342a')));
  })],
};
