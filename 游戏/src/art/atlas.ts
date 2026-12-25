// Openings + ornament atlas: every door, window, portal, sign, flag and carved panel of every
// style lives in ONE texture (plus a matching emissive mask), so all of them render with two
// materials (unlit / lit) and alpha cutout. Rects are computed by a deterministic shelf packer
// (pure, DOM-free) so the build code can import ATLAS without generating any pixels.
import { GLYPHS } from './glyphs';
import { Pix, type RGB, clamp01, hex, pick, ramp } from './pixel';
import { cityFlags } from './openings/cityFlags';
import { frenchOpenings } from './openings/french';
import { koreanOpenings } from './openings/korean';
import { ryukyuanOpenings } from './openings/ryukyuan';
import { malayOpenings } from './openings/malay';
import { newworldOpenings } from './openings/newworld';
import { italianOpenings } from './openings/italian';
import { japaneseOpenings } from './openings/japanese';
import { northernOpenings } from './openings/northern';
import { ottomanOpenings } from './openings/ottoman';

export const ATLAS_W = 256;
export const ATLAS_H = 1024;

type Draw = (c: Pix, e: Pix, w: number, h: number) => void;
interface Entry {
  w: number;
  h: number;
  draw: Draw;
}

// ---------- palettes ----------
const C = {
  stone: ramp('#3f3b35', '#615b51', '#857e70', '#a39b8a', '#bdb5a2', '#d2cbb8', '#e4dfcf'),
  wood: ramp('#1d1210', '#2f1d17', '#46291e', '#5e3826', '#764832', '#8d5a3f'),
  /** neutral door leaf, tinted per building */
  leaf: ramp('#2e2c2a', '#4a4743', '#67635d', '#86817a', '#a39e96'),
  iron: ramp('#0f1013', '#1b1c22', '#2a2c33', '#3e4048', '#5a5c64'),
  glass: ramp('#121826', '#1c2638', '#2b3a52', '#41557a'),
  warm: ramp('#6b2e10', '#c2621f', '#f2a142', '#ffd58a'),
  dark: hex('#0d0b0c'),
  stucco: ramp('#8e8676', '#b3ab98', '#d3ccb8', '#ebe5d3'),
  bronze: ramp('#3a2510', '#6a4a1c', '#9a7330', '#c9a24c'),
  red: ramp('#4a1612', '#7a241c', '#a33a28'),
  gold: ramp('#6a4a10', '#a77d22', '#d9b04a'),
  blue: ramp('#14233f', '#22396a', '#3a5a9a'),
  green: ramp('#123322', '#1f5236', '#2f7a4c'),
  cloth: ramp('#b9ab8e', '#d8ccb0', '#ece3cc'),
};
const BLACK: RGB = [0, 0, 0];

// ---------- shape helpers (local coords, y down) ----------
/** inside a round-headed (semicircular) opening of width w, height h */
const roundArch = (x: number, y: number, w: number, h: number) => {
  const r = w / 2;
  if (x < 0 || x >= w || y >= h) return false;
  if (y >= r) return true;
  return Math.hypot(x + 0.5 - r, y + 0.5 - r) <= r;
};
/** horseshoe arch: circle wider than the jambs; opening width w, jamb inset k */
const horseshoe = (x: number, y: number, w: number, h: number, k: number) => {
  const r = w / 2;
  const cy = r + 1;
  if (y >= cy + r * 0.45) return x >= k && x < w - k && y < h;
  return Math.hypot(x + 0.5 - r, y + 0.5 - cy) <= r;
};
/** pointed (two-centred) arch */
const pointed = (x: number, y: number, w: number, h: number) => {
  const r = w * 0.75;
  const spring = w * 0.7;
  if (x < 0 || x >= w || y >= h) return false;
  if (y >= spring) return true;
  const dy = spring - (y + 0.5);
  return Math.hypot(x + 0.5 - (w - r), dy) <= r && Math.hypot(x + 0.5 - r, dy) <= r;
};

function glassPane(c: Pix, e: Pix, x: number, y: number, lx: number, ly: number, W: number) {
  const sheen = (lx + ly) % 6 === 0 ? 3 : ly < 4 ? 1 : 0;
  c.set(x, y, C.glass[sheen]);
  let v = 0.8 - ly * 0.025 + (lx < 3 ? 0.12 : 0);
  if (lx >= W - 3) v -= 0.3;
  e.set(x, y, pick(C.warm, clamp01(v), x, y, 0.5));
}

function studs(c: Pix, x0: number, y0: number, w: number, h: number, step: number, col: RGB) {
  for (let y = y0 + 2; y < y0 + h - 1; y += step) for (let x = x0 + 1; x < x0 + w - 1; x += step) c.put(x, y, col);
}

/** planked leaf filling a mask; tintable = neutral leaf ramp */
function planks(c: Pix, x: number, y: number, lx: number, ly: number, neutral: boolean, pw = 3) {
  const pal = neutral ? C.leaf : C.wood;
  const plank = Math.floor(lx / pw);
  let v = 0.55 + ((plank * 37) % 5) * 0.05 - (ly % 9 === 0 ? 0.1 : 0);
  if (lx % pw === 0) v = 0.12;
  c.set(x, y, pick(pal, clamp01(v), x, y, 0.3));
}

// ---------- entries ----------
const E: Record<string, Entry> = {};
const def = (id: string, w: number, h: number, draw: Draw) => (E[id] = { w, h, draw });

// Iberian casement: deep reveal, timber frame, four leaded lights.
const ibWindow = (grille: boolean): Draw => (c, e, w, h) => {
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const edge = x === 0 || x === w - 1 || y === 0;
      if (edge) {
        c.set(x, y, C.dark);
        continue;
      }
      const lx = x - 1;
      const ly = y - 1;
      const W = w - 2;
      if (lx === 0 || lx === W - 1 || ly === 0 || y === h - 1 || lx === Math.floor(W / 2) || ly === 7) {
        c.set(x, y, ly === 0 ? C.wood[3] : C.wood[2]);
        continue;
      }
      glassPane(c, e, x, y, lx, ly, W);
    }
  if (grille)
    for (let y = 1; y < h; y++)
      for (const x of [2, 5, 8, 10]) {
        if (x >= w - 1) continue;
        c.set(x, y, y % 5 === 0 ? C.iron[4] : C.iron[1]);
        e.set(x, y, BLACK);
      }
  if (grille)
    for (let x = 1; x < w - 1; x++)
      for (const y of [4, 11]) {
        c.set(x, y, C.iron[2]);
        e.set(x, y, BLACK);
      }
};
def('ib.win', 12, 16, ibWindow(false));
def('ib.winGrille', 12, 16, ibWindow(true));

// Round-headed window with diamond leading (churches, palaces).
def('ib.winArch', 12, 22, (c, e, w, h) => {
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      if (!roundArch(x, y, w, h)) continue;
      const rim = !roundArch(x - 1, y, w, h) || !roundArch(x + 1, y, w, h) || !roundArch(x, y - 1, w, h) || y === h - 1;
      if (rim) {
        c.set(x, y, C.stone[5]);
        continue;
      }
      if (!roundArch(x - 2, y, w, h) || !roundArch(x + 2, y, w, h) || !roundArch(x, y - 2, w, h)) {
        c.set(x, y, C.dark);
        continue;
      }
      if ((x + y) % 4 === 0 || (x - y + 64) % 4 === 0) {
        c.set(x, y, C.iron[1]);
        continue;
      }
      glassPane(c, e, x, y, x - 2, y - 2, w - 4);
    }
});

// Planked round-arched door in a dressed-stone arch with voussoirs.
def('ib.door', 18, 32, (c, _e, w, h) => {
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      if (!roundArch(x, y, w, h)) continue;
      const inner = roundArch(x - 2, y - 2, w - 4, h - 2);
      if (!inner) {
        // voussoir joints radiate from the arch centre
        const ang = Math.atan2(w / 2 - (y + 0.5), x + 0.5 - w / 2);
        const joint = y < w / 2 && Math.abs(Math.sin(ang * 6)) < 0.18;
        c.set(x, y, joint ? C.stone[2] : x === 0 || y === 0 ? C.stone[6] : C.stone[4]);
        continue;
      }
      planks(c, x, y, x - 2, y, true);
    }
  studs(c, 3, 10, w - 6, h - 12, 4, C.iron[3]);
  for (let x = 3; x < w - 3; x++) c.set(x, 20, C.iron[1]);
  c.set(w - 6, 19, hex('#c9a45a'));
});

// Square-headed door with a grilled transom light.
def('ib.doorSq', 16, 30, (c, e, w, h) => {
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      if (x === 0 || x === w - 1 || y === 0) {
        c.set(x, y, C.dark);
        continue;
      }
      if (y < 7) {
        if (y === 6 || x % 3 === 1) c.set(x, y, C.iron[2]);
        else glassPane(c, e, x, y, x, y, w);
        continue;
      }
      planks(c, x, y, x - 1, y, true, 4);
    }
  studs(c, 2, 8, w - 4, h - 8, 5, C.iron[3]);
});

// Church portal: three receding archivolts, tympanum, studded double leaf.
def('ib.portal', 32, 48, (c, _e, w, h) => {
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      if (!roundArch(x, y, w, h)) continue;
      let ring = 0;
      for (let k = 1; k <= 3; k++) if (roundArch(x - k * 3, y - k * 3, w - k * 6, h - k * 3)) ring = k;
      if (ring < 3) {
        const shade = ring === 0 ? 5 : ring === 1 ? 3 : 4;
        const edge = !roundArch(x - ring * 3 - 1, y - ring * 3 - 1, w - ring * 6 - 2, h - ring * 3);
        c.set(x, y, edge ? C.stone[shade - 2] : C.stone[shade]);
        continue;
      }
      const ix = x - 9;
      const iw = w - 18;
      if (y < 24) {
        // tympanum with a carved cross-in-circle relief
        const d = Math.hypot(ix + 0.5 - iw / 2, y - 18);
        c.set(x, y, d < 4 && (Math.abs(ix + 0.5 - iw / 2) < 1 || Math.abs(y - 18) < 1) ? C.stone[6] : d < 5 ? C.stone[4] : C.stone[3]);
        continue;
      }
      if (y === 24) {
        c.set(x, y, C.stone[5]);
        continue;
      }
      planks(c, x, y, ix, y, false, 3);
      if (ix === Math.floor(iw / 2)) c.set(x, y, C.wood[0]);
    }
  studs(c, 10, 26, w - 20, h - 26, 4, C.iron[3]);
});

// Warehouse / shipyard double cart door with a segmental head and braces.
def('ib.wide', 32, 30, (c, _e, w, h) => {
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const seg = 4 - Math.floor(4 * Math.sqrt(Math.max(0, 1 - ((x + 0.5 - w / 2) / (w / 2)) ** 2)));
      if (y < seg) continue;
      if (y < seg + 2 || x < 2 || x >= w - 2) {
        c.set(x, y, y < seg + 2 ? C.stone[4] : C.stone[3]);
        continue;
      }
      const lx = x - 2;
      const half = lx < (w - 4) / 2 ? lx : lx - (w - 4) / 2;
      const hw = (w - 4) / 2;
      const brace = Math.abs(half - ((h - 1 - y) * hw) / (h - 6)) < 1;
      if (brace || y === seg + 6 || y === h - 4) c.set(x, y, C.leaf[3]);
      else planks(c, x, y, lx, y, true, 4);
      if (lx === Math.floor((w - 4) / 2)) c.set(x, y, C.leaf[0]);
    }
});

// Rose window: stone ring, eight-spoke tracery, coloured glass.
def('ib.oculus', 20, 20, (c, e, w) => {
  const r = w / 2;
  const colours = [C.red[2], C.blue[2], C.gold[2], C.green[2]];
  for (let y = 0; y < w; y++)
    for (let x = 0; x < w; x++) {
      const dx = x + 0.5 - r;
      const dy = y + 0.5 - r;
      const d = Math.hypot(dx, dy);
      if (d > r) continue;
      if (d > r - 2.2) {
        c.set(x, y, dy < 0 ? C.stone[6] : C.stone[4]);
        continue;
      }
      const a = Math.atan2(dy, dx);
      const spoke = Math.abs(Math.sin(a * 4)) < 0.2 * (6 / Math.max(1, d)) || d < 2;
      if (spoke || Math.abs(d - 5.2) < 0.6) {
        c.set(x, y, C.stone[3]);
        continue;
      }
      const seg = (Math.floor(((a + Math.PI) / (Math.PI * 2)) * 8) + (d < 5 ? 1 : 0)) % 4;
      c.set(x, y, [colours[seg][0] * 0.5, colours[seg][1] * 0.5, colours[seg][2] * 0.5]);
      const col = colours[seg];
      e.set(x, y, [Math.min(255, col[0] * 1.6 + 60), Math.min(255, col[1] * 1.4 + 40), Math.min(255, col[2] * 1.2 + 20)]);
    }
});

// Carved stone arms: crowned shield with a tower over waves (original heraldry).
def('ib.arms', 18, 24, (c, _e, w, h) => {
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const cx = x + 0.5 - w / 2;
      // crown band
      if (y < 5) {
        const tooth = y < 3 ? Math.abs(cx) < 7 && Math.round(cx + 7) % 4 < 2 : Math.abs(cx) < 7;
        if (tooth) c.set(x, y, y === 0 ? C.gold[2] : C.gold[1]);
        continue;
      }
      // shield: flat top, pointed base
      const sy = y - 5;
      const half = sy < 11 ? 8 : 8 - (sy - 11) * 0.65;
      if (Math.abs(cx) > half) continue;
      const rim = Math.abs(cx) > half - 1.2 || sy === 0;
      if (rim) {
        c.set(x, y, C.stone[5]);
        continue;
      }
      let col: RGB = C.red[1];
      if (sy >= 11) col = (sy + Math.floor(cx + 9)) % 4 < 2 ? C.blue[2] : C.cloth[1]; // waves
      const tower = Math.abs(cx) < 3 && sy > 2 && sy < 11;
      const merlon = sy >= 1 && sy <= 2 && Math.abs(cx) < 4 && Math.round(cx + 4) % 2 === 0;
      if (tower || merlon) col = C.gold[2];
      if (tower && sy > 7 && Math.abs(cx) < 1) col = C.dark;
      c.set(x, y, col);
    }
});

// Small devotional tile panel set above doors.
def('ib.tilePanel', 16, 12, (c, _e, w, h) => {
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      if (x === 0 || y === 0 || x === w - 1 || y === h - 1) {
        c.set(x, y, C.stone[4]);
        continue;
      }
      const lx = (x - 1) % 7;
      const ly = (y - 1) % 5;
      c.set(x, y, lx === 0 || ly === 0 ? C.blue[1] : (lx + ly) % 3 === 0 ? C.gold[2] : hex('#e8e2cf'));
    }
});

// Belfry opening with a hanging bronze bell.
def('ib.belfry', 12, 18, (c, _e, w, h) => {
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      if (!roundArch(x, y, w, h)) continue;
      const bx = x + 0.5 - w / 2;
      const bell = y > 6 && y < 14 && Math.abs(bx) < 1.5 + (y - 6) * 0.35;
      if (bell) c.set(x, y, pick(C.bronze, clamp01(0.7 - bx * 0.12 - (y === 13 ? 0.3 : 0)), x, y, 0.4));
      else if (y === 5 && Math.abs(bx) < 4) c.set(x, y, C.wood[2]);
      else c.set(x, y, C.dark);
    }
});

// --- arabian ---
// Small pointed window with a turned-wood grille; light spills through the gaps.
def('ar.win', 8, 12, (c, e, w, h) => {
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      if (!pointed(x, y, w, h)) continue;
      const rim = !pointed(x - 1, y, w, h) || !pointed(x + 1, y, w, h) || !pointed(x, y - 1, w, h);
      if (rim) {
        c.set(x, y, C.dark);
        continue;
      }
      const bar = x % 2 === 1 && y % 2 === 1 ? false : (x + y) % 2 === 0;
      if (bar) c.set(x, y, C.wood[3]);
      else {
        c.set(x, y, C.dark);
        e.set(x, y, pick(C.warm, clamp01(0.75 - y * 0.03), x, y, 0.5));
      }
    }
});

// Tiny high vent / slit.
def('ar.slit', 4, 8, (c, e, w, h) => {
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      if (!pointed(x, y, w, h)) continue;
      c.set(x, y, C.dark);
      if (x > 0 && x < w - 1 && y > 2) e.set(x, y, C.warm[1]);
    }
});

// Ground-floor window with a projecting wooden grille box (drawn flat).
def('ar.grille', 10, 14, (c, e, w, h) => {
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      if (y === 0 || x === 0 || x === w - 1 || y === h - 1) {
        c.set(x, y, C.wood[3]);
        continue;
      }
      if (y === 1) {
        c.set(x, y, C.wood[4]);
        continue;
      }
      const bar = (x - 1) % 3 === 0 || (y - 2) % 4 === 0;
      if (bar) c.set(x, y, C.wood[2]);
      else {
        c.set(x, y, C.dark);
        e.set(x, y, pick(C.warm, clamp01(0.7 - y * 0.02), x, y, 0.5));
      }
    }
});

// Horseshoe-arch door inside a rectangular frame (alfiz), tintable leaf with stud patterns.
const arDoor = (big: boolean): Draw => (c, _e, w, h) => {
  const frame = 2;
  const ow = w - frame * 2; // arch opening width
  const k = Math.max(1, Math.round(ow * 0.08));
  const archTop = 3;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const ax = x - frame;
      const ay = y - archTop;
      const inArch = ay >= 0 && horseshoe(ax, ay, ow, h - archTop, k);
      if (!inArch) {
        // alfiz frame + spandrels in carved lime stucco
        const outline = x === 0 || x === w - 1 || y === 0;
        const carved = (x + y) % 3 === 0 && y < archTop + ow * 0.6;
        c.set(x, y, outline ? C.stucco[0] : carved ? C.stucco[1] : C.stucco[3]);
        if (big && y >= 1 && y < archTop && x > 1 && x < w - 2) c.set(x, y, (x % 4 < 2 ? C.green : C.blue)[1]);
        continue;
      }
      // voussoirs: alternating red / cream wedges around the arch
      const inner = ay >= 2 && horseshoe(ax - 2, ay - 2, ow - 4, h - archTop - 2, Math.max(1, k - 1));
      if (!inner) {
        const ang = Math.atan2(ay - (ow / 2 + 1), ax + 0.5 - ow / 2);
        c.set(x, y, Math.floor((ang + Math.PI) * (big ? 4 : 3)) % 2 ? C.red[2] : C.stucco[2]);
        continue;
      }
      const lx = ax - 2;
      const mid = Math.floor((ow - 4) / 2);
      let v = 0.62 + (lx % 6 === 0 ? -0.2 : 0);
      if (lx === mid) v = 0.1;
      const diamond = (Math.abs(((lx % 6) + 6) % 6 - 3) + Math.abs((y % 6) - 3)) === 3;
      if (diamond) v = 0.9;
      c.set(x, y, pick(C.leaf, clamp01(v), x, y, 0.3));
    }
};
def('ar.door', 20, 34, arDoor(false));
def('ar.portal', 30, 46, arDoor(true));

// Blind lobed arch panel (minarets, façades).
def('ar.blind', 10, 18, (c, _e, w, h) => {
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const inner = horseshoe(x - 1, y - 1, w - 2, h - 1, 1);
      const lobe = y < w / 2 + 1 && Math.abs(Math.sin((x - 1) * 1.1)) > 0.9;
      if (inner && !lobe) c.set(x, y, (x + y) % 5 === 0 ? C.stucco[1] : C.stucco[0]);
      else if (horseshoe(x, y, w, h, 1)) c.set(x, y, C.stucco[3]);
    }
});

// --- shared: hanging signs (board + painted icon) ---
const ICONS: Record<string, string[]> = {
  // 10 x 6 glyphs, '#' = paint, '+' = highlight
  tavern: ['  ####   ', ' #++++## ', ' #++++# #', ' #++++# #', ' #++++## ', '  ####   '],
  inn: ['#        ', '#  ###   ', '#######++', '#########', '#       #', '#       #'],
  bank: ['    #    ', '#########', ' #     # ', '###   ###', '###   ###', '    #    '],
  harbor: ['   ###   ', '    #    ', ' # # # # ', '  # # #  ', '   ###   ', '    #    '],
  shop: ['   ##    ', '  #  #   ', ' ######  ', ' #++++#  ', ' #++++#  ', ' ######  '],
  guild: [' ####    ', ' #####   ', '  ##     ', '   ##    ', '    ##   ', '     ##  '],
  market: ['  #   #  ', ' ### ### ', '#+++#+++#', '#+++#+++#', ' ### ### ', '  #   #  '],
  shipyard: ['    #    ', '   ##    ', '  ###    ', ' ####    ', '#########', ' ####### '],
};
for (const [k, rows] of Object.entries(ICONS))
  def(`sign.${k}`, 14, 10, (c, _e, w, h) => {
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const rim = x === 0 || y === 0 || x === w - 1 || y === h - 1;
        c.set(x, y, rim ? C.wood[1] : (x + y * 3) % 7 === 0 ? C.wood[3] : C.wood[4]);
      }
    rows.forEach((row, ry) =>
      [...row].forEach((ch, rx) => {
        if (ch === '#') c.set(rx + 2, ry + 2, C.gold[1]);
        if (ch === '+') c.set(rx + 2, ry + 2, C.gold[2]);
      }),
    );
  });

// Flags (cutout swallowtail). Original designs, not real national flags.
def('flag.ib', 24, 14, (c, _e, w, h) => {
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const tail = x > w - 6 && Math.abs(y + 0.5 - h / 2) < (x - (w - 6)) * 0.9;
      if (tail) continue;
      const q = (x < w / 2 ? 0 : 1) + (y < h / 2 ? 0 : 1);
      let col: RGB = q % 2 ? C.cloth[2] : C.red[2];
      if (Math.abs(x + 0.5 - 8) < 1.5 || Math.abs(y + 0.5 - h / 2) < 1.5) col = C.gold[2];
      if ((x + y) % 7 === 0) col = [col[0] * 0.85, col[1] * 0.85, col[2] * 0.85];
      c.set(x, y, col);
    }
});
def('flag.ar', 24, 14, (c, _e, w, h) => {
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const tri = x > w - 7 && Math.abs(y + 0.5 - h / 2) < (x - (w - 7)) * 0.9;
      if (tri) continue;
      let col: RGB = y < 3 || y >= h - 3 ? C.gold[1] : C.green[2];
      const d = Math.hypot(x + 0.5 - 9, y + 0.5 - h / 2);
      // eight-pointed star medallion
      const a = Math.atan2(y + 0.5 - h / 2, x + 0.5 - 9);
      if (d < 3.2 + Math.abs(Math.cos(a * 4)) * 1.2) col = C.cloth[2];
      if (d < 1.5) col = C.red[2];
      c.set(x, y, col);
    }
});

// Guild banner hanging from the façade.
def('banner', 10, 26, (c, _e, w, h) => {
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      if (y > h - 4 && Math.abs(x + 0.5 - w / 2) < (y - (h - 4)) * 1.6) continue;
      let col: RGB = y < 2 ? C.wood[3] : C.blue[1];
      if (x === 0 || x === w - 1) col = C.gold[1];
      const d = Math.hypot(x + 0.5 - w / 2, y - 10);
      if (d < 3) col = C.gold[2];
      if (d < 1.4) col = C.red[2];
      c.set(x, y, col);
    }
});

// Shop window: open counter shutter with goods on the sill.
def('shop.window', 16, 14, (c, e, w, h) => {
  const goods = [C.red[2], C.gold[2], C.green[2], C.cloth[2], C.bronze[2]];
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      if (x === 0 || x === w - 1 || y === 0) {
        c.set(x, y, C.wood[2]);
        continue;
      }
      if (y >= h - 3) {
        c.set(x, y, y === h - 3 ? C.wood[5] : C.wood[3]);
        continue;
      }
      c.set(x, y, C.dark);
      e.set(x, y, C.warm[0]);
      if (y >= h - 7) {
        const g = Math.floor(x / 3) % goods.length;
        if ((x % 3) !== 0 && y >= h - 6 + (x % 2)) {
          c.set(x, y, goods[g]);
          e.set(x, y, BLACK);
        }
      }
    }
});

// Stern gallery window (small, lit) for ships' castles.
def('ship.win', 6, 8, (c, e, w, h) => {
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      if (!roundArch(x, y, w, h)) continue;
      const rim = !roundArch(x - 1, y, w, h) || !roundArch(x + 1, y, w, h) || y === h - 1;
      if (rim) c.set(x, y, C.gold[1]);
      else {
        c.set(x, y, C.glass[1]);
        e.set(x, y, pick(C.warm, clamp01(0.7 - y * 0.04), x, y, 0.5));
      }
    }
});

// --- swahili (c. 1500) ---
// Carved doorway: heavy lintel with a carved band (rosettes + an inscription strip), two jambs
// carved with a running chain, a central post between the two teak leaves, rows of brass bosses.
// Straight lintel = the older coastal form (arched frames come much later).
const TEAK = ramp('#24150d', '#3a2314', '#55331c', '#704426', '#8a5631', '#a46a3d');
const swDoor = (big: boolean): Draw => (c, _e, w, h) => {
  const lin = big ? 6 : 4;
  const jamb = big ? 4 : 3;
  const mid = Math.floor(w / 2);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      if (y < lin) {
        // lintel: outline, rosettes, an incised inscription strip on the big one
        const edge = y === 0 || y === lin - 1 || x === 0 || x === w - 1;
        let v = edge ? 0.15 : 0.62;
        const rx = (x - 2) % 5;
        if (!edge && y >= 1 && y <= 2 && (rx === 1 || (rx === 2 && y === 1) || (rx === 0 && y === 2))) v = 0.9;
        if (big && !edge && y >= 3 && y <= 4 && (x % 3) !== 0 && x > 3 && x < w - 4) v = 0.28;
        c.set(x, y, pick(TEAK, clamp01(v), x, y, 0.3));
        continue;
      }
      if (x < jamb || x >= w - jamb) {
        // jambs: a running chain (alternating links) between two fillets
        const lx = x < jamb ? x : w - 1 - x;
        const fillet = lx === 0 || lx === jamb - 1;
        const link = (y + (lx === 1 ? 0 : 2)) % 4 < 2;
        c.set(x, y, pick(TEAK, fillet ? 0.2 : link ? 0.85 : 0.45, x, y, 0.3));
        continue;
      }
      if (Math.abs(x + 0.5 - (w / 2)) < 1) {
        // central post, carved at its top
        c.set(x, y, pick(TEAK, y < lin + 4 ? 0.9 : 0.55, x, y, 0.3));
        continue;
      }
      // leaves: vertical boards, brass bosses in rows
      const lx = x < mid ? x - jamb : x - mid - 1;
      let v = 0.5 + (lx % 3 === 0 ? -0.18 : 0) + ((y * 7 + lx) % 11 === 0 ? 0.08 : 0);
      if (y === h - 1) v = 0.12;
      c.set(x, y, pick(TEAK, clamp01(v), x, y, 0.3));
      if ((y - lin - 2) % (big ? 5 : 4) === 0 && lx % 3 === 1 && y < h - 2) c.set(x, y, C.gold[2]);
    }
};
def('sw.door', 20, 34, swDoor(false));
def('sw.portal', 28, 44, swDoor(true));

// Small rectangular window with a timber frame and two shutter leaves standing half open.
def('sw.win', 8, 12, (c, e, w, h) => {
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      if (x === 0 || x === w - 1 || y === 0 || y === h - 1) {
        c.set(x, y, TEAK[y === 0 ? 4 : 2]);
        continue;
      }
      if (x === 1 || x === w - 2) {
        c.set(x, y, TEAK[3]);
        continue;
      }
      // vertical bars of mangrove wood in front of a dark room
      if (x % 2 === 0) c.set(x, y, TEAK[1]);
      else {
        c.set(x, y, C.dark);
        e.set(x, y, pick(C.warm, clamp01(0.7 - y * 0.03), x, y, 0.5));
      }
    }
});

// Decorative wall niche (pointed head), the coast's commonest ornament: mosques, tombs, rooms.
def('sw.niche', 8, 14, (c, _e, w, h) => {
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      if (!pointed(x, y, w, h)) continue;
      const rim = !pointed(x - 1, y, w, h) || !pointed(x + 1, y, w, h) || !pointed(x, y - 1, w, h);
      c.set(x, y, rim ? C.stucco[3] : x < 2 ? C.stucco[0] : (x + y) % 4 === 0 ? C.stucco[1] : hex('#7f786a'));
    }
});

// Imported porcelain bowl set into the plaster (blue-and-white or celadon), 5 x 5.
def('sw.bowl', 6, 6, (c, _e, w, h) => {
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const d = Math.hypot(x + 0.5 - w / 2, y + 0.5 - h / 2);
      if (d > w / 2) continue;
      c.set(x, y, d > w / 2 - 1 ? hex('#2f4e86') : d < 1 ? hex('#3c64a8') : hex('#e9ecef'));
    }
});

// Recessed rectangular panel (pillar tombs, palace walls).
def('sw.panel', 10, 14, (c, _e, w, h) => {
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const outer = x === 0 || y === 0 || x === w - 1 || y === h - 1;
      const inner = x === 2 || y === 2 || x === w - 3 || y === h - 3;
      c.set(x, y, outer ? C.stucco[3] : inner ? C.stucco[0] : x < 2 || y < 2 ? C.stucco[1] : C.stucco[2]);
    }
});

// Flag: original design — crimson field, white hoist band, white ring. Not a real flag.
def('flag.sw', 24, 14, (c, _e, w, h) => {
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const tri = x > w - 6 && Math.abs(y + 0.5 - h / 2) < (x - (w - 6)) * 0.9;
      if (tri) continue;
      let col: RGB = x < 4 ? C.cloth[2] : C.red[2];
      const d = Math.hypot(x + 0.5 - 12, y + 0.5 - h / 2);
      if (d > 2.2 && d < 3.6) col = C.cloth[2];
      if ((x + y) % 7 === 0) col = [col[0] * 0.88, col[1] * 0.88, col[2] * 0.88];
      c.set(x, y, col);
    }
});

// --- indian (Malabar c. 1500) ---
// Teak door: a heavy frame with a carved lintel (lotus band), two leaves with horizontal ribs and
// brass studs; the portal adds a brass bell fringe across the lintel and a taller frame.
const MTEAK = ramp('#1f120b', '#331e12', '#4a2c18', '#62391f', '#7a4a29', '#925d35');
const inDoor = (big: boolean): Draw => (c, _e, w, h) => {
  const lin = big ? 7 : 4;
  const jamb = big ? 4 : 3;
  const mid = Math.floor(w / 2);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      if (y < lin) {
        const edge = y === 0 || y === lin - 1;
        let v = edge ? 0.2 : 0.6;
        // lotus petals: a row of small arches
        if (!edge && y >= 1 && y <= 2) v = Math.abs(((x + 1) % 4) - 2) <= (y === 1 ? 0 : 1) ? 0.92 : 0.38;
        c.set(x, y, pick(MTEAK, clamp01(v), x, y, 0.3));
        if (big && y >= 4 && y <= 5 && x % 3 === 1 && x > 1 && x < w - 2) c.set(x, y, C.gold[y === 5 ? 2 : 1]);
        continue;
      }
      if (x < jamb || x >= w - jamb) {
        const lx = x < jamb ? x : w - 1 - x;
        c.set(x, y, pick(MTEAK, lx === 0 ? 0.15 : lx === jamb - 1 ? 0.3 : 0.72, x, y, 0.3));
        continue;
      }
      if (x === mid || x === mid - 1) {
        c.set(x, y, pick(MTEAK, 0.22, x, y, 0.3));
        continue;
      }
      // leaves: horizontal ribs every 5 rows, brass studs at the rib crossings
      const ly = y - lin;
      let v = 0.48 + (x % 3 === 0 ? -0.06 : 0.04);
      if (ly % 5 === 0) v = 0.75;
      if (y === h - 1) v = 0.1;
      c.set(x, y, pick(MTEAK, clamp01(v), x, y, 0.3));
      if (ly % 5 === 0 && (x - jamb) % 3 === 1) c.set(x, y, C.gold[2]);
    }
};
def('in.door', 18, 32, inDoor(false));
def('in.portal', 26, 40, inDoor(true));

// Window with turned wooden bars (azhi) in a frame, a dark room behind.
def('in.win', 10, 12, (c, e, w, h) => {
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      if (x === 0 || x === w - 1 || y === 0 || y === h - 1) {
        c.set(x, y, MTEAK[y === 0 ? 5 : 3]);
        continue;
      }
      if ((x - 1) % 2 === 0) c.set(x, y, MTEAK[(y % 3 === 0 ? 5 : 4)]);
      else {
        c.set(x, y, C.dark);
        e.set(x, y, pick(C.warm, clamp01(0.7 - y * 0.03), x, y, 0.5));
      }
    }
});

// Gable vent (mukhappu screen): a triangle of timber lattice with a carved boss.
def('in.vent', 16, 8, (c, _e, w, h) => {
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const half = ((y + 1) / h) * (w / 2);
      if (Math.abs(x + 0.5 - w / 2) > half) continue;
      const rim = Math.abs(x + 0.5 - w / 2) > half - 1 || y === h - 1;
      if (rim) c.set(x, y, MTEAK[4]);
      else c.set(x, y, (x + y) % 2 === 0 ? MTEAK[2] : C.dark);
      if (y === h - 3 && Math.abs(x + 0.5 - w / 2) < 1) c.set(x, y, C.gold[2]);
    }
});

// Flag: original design — deep red field, a saffron hoist triangle, a cream disc. Not a real flag.
def('flag.in', 24, 14, (c, _e, w, h) => {
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const tri = x > w - 6 && Math.abs(y + 0.5 - h / 2) < (x - (w - 6)) * 0.9;
      if (tri) continue;
      let col: RGB = C.red[1];
      if (x < 7 - Math.abs(y + 0.5 - h / 2)) col = hex('#d98a2a');
      const d = Math.hypot(x + 0.5 - 13, y + 0.5 - h / 2);
      if (d < 2.4) col = C.cloth[2];
      if ((x + y) % 7 === 0) col = [col[0] * 0.88, col[1] * 0.88, col[2] * 0.88];
      c.set(x, y, col);
    }
});

// --- sahel (the forest coast of Guinea and Kongo, c. 1500) ---
// Doorway: a timber frame round a low opening, a raffia mat hung as the door (rolled up a little).
const RAFFIA = ramp('#4a3a22', '#6b5532', '#8c7246', '#a98c5a', '#c2a674');
def('sa.door', 16, 28, (c, _e, w, h) => {
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      if (x < 2 || x >= w - 2 || y < 2) {
        c.set(x, y, pick(MTEAK, x === 0 || x === w - 1 || y === 0 ? 0.15 : 0.55, x, y, 0.3));
        continue;
      }
      if (y < 6) {
        // rolled mat at the top
        c.set(x, y, pick(RAFFIA, (y + x) % 2 ? 0.75 : 0.45, x, y, 0.3));
        continue;
      }
      if (y > h - 9) {
        c.set(x, y, C.dark);
        continue;
      }
      // the hanging mat: woven in a check, a dyed band
      const band = y % 8 === 0;
      c.set(x, y, band ? C.red[0] : pick(RAFFIA, ((x >> 1) + (y >> 1)) % 2 ? 0.62 : 0.4, x, y, 0.3));
    }
});
// Small square window with a plank shutter half open.
def('sa.win', 8, 8, (c, e, w, h) => {
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      if (x === 0 || y === 0 || x === w - 1 || y === h - 1) c.set(x, y, MTEAK[3]);
      else if (x < 3) c.set(x, y, MTEAK[y % 2 ? 2 : 4]);
      else {
        c.set(x, y, C.dark);
        e.set(x, y, pick(C.warm, 0.6, x, y, 0.5));
      }
    }
});
// Painted wall panel (shrines, chief's house): white, red and black triangles in bands.
def('sa.paint', 16, 10, (c, _e, w, h) => {
  const cols: RGB[] = [hex('#e8e2d2'), hex('#8c2a1c'), hex('#1e1a18')];
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const band = Math.floor(y / 5);
      const lx = x % 5;
      const ly = y % 5;
      const tri = band % 2 === 0 ? ly >= lx - 0 && ly >= 4 - lx : ly <= lx && ly <= 4 - lx;
      c.set(x, y, tri ? cols[(Math.floor(x / 5) + band) % 3] : cols[(Math.floor(x / 5) + band + 1) % 3]);
    }
});
// Banner: original design — a square of patterned raffia cloth (tan, brown lozenges, red border). Not a real flag.
def('flag.sa', 24, 14, (c, _e, w, h) => {
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      if (x > w - 3 && y % 3 === 2) continue; // fringe
      let col: RGB = (Math.abs((x % 6) - 3) + Math.abs((y % 6) - 3)) <= 1 ? hex('#4a2a18') : RAFFIA[3];
      if (y < 1 || y >= h - 1 || x < 1) col = C.red[1];
      c.set(x, y, col);
    }
});

// --- chinese (southern Fujian, 18th c.) ---
const LACQ = ramp('#2a0d0a', '#4a1611', '#6a2119', '#872e22', '#a03f2e', '#b9573f');
const CWOOD = ramp('#1a100b', '#2c1b12', '#43291a', '#5b3a25', '#744d33', '#8e6444');
const GRAN = ramp('#5f6062', '#7d7e7f', '#999a98', '#b1b1ad', '#c6c5bf', '#d8d6cf', '#e8e6df');
const PAPER = ramp('#6d624c', '#968868', '#b9a985', '#d3c5a2', '#e6dbbd');
const PORC: RGB[] = [hex('#e9e6da'), hex('#3f8a78'), hex('#2f5f9a'), hex('#d8a63c'), hex('#c0604f'), hex('#7db0a0'), hex('#d99a96')];
const INK = hex('#15100e');

/** one character from the baked bitmaps, at (x0, y0) */
function glyph(c: Pix, e: Pix | null, ch: string, x0: number, y0: number, col: RGB, soft: RGB): void {
  GLYPHS[ch].forEach((row, y) =>
    [...row].forEach((v, x) => {
      if (v === '.') return;
      const px = x0 + x;
      const py = y0 + y;
      if (px < 0 || py < 0 || px >= c.w || py >= c.h) return;
      c.set(px, py, v === '#' ? col : soft);
      if (e) e.set(px, py, BLACK);
    }),
  );
}

// Two lacquered leaves in a granite frame, red paper couplets on the jambs, brass ring knockers.
def('cn.door', 26, 36, (c, _e, w, h) => {
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const fx = Math.min(x, w - 1 - x);
      if (y < 4 || fx < 5) {
        let v = 0.62 + ((x * 7 + y * 13) % 5) * 0.03;
        if (x === 0 || y === 0) v = 0.95;
        if (fx === 4 || y === 3) v = 0.22;
        c.set(x, y, pick(GRAN, v, x, y, 0.35));
        // couplets
        if (fx >= 1 && fx <= 3 && y > 7 && y < h - 7) c.set(x, y, fx === 2 && y % 4 !== 3 && y > 9 && y < h - 9 ? INK : hex(y === 8 || y === h - 8 ? '#8a2418' : '#b23a26'));
        continue;
      }
      if (y >= h - 2) {
        c.set(x, y, GRAN[y === h - 2 ? 5 : 2]);
        continue;
      }
      const mid = w / 2;
      const lx = x < mid ? x - 5 : w - 6 - x;
      let v = 0.62;
      if (lx === 0 || y === 4) v = 0.18;
      else if (x === mid - 1 || x === mid) v = 0.08;
      else if (lx % 4 === 0) v = 0.45;
      if (y === 12 || y === 24) v = 0.3;
      c.set(x, y, pick(LACQ, v, x, y, 0.3));
      if (y === 18 && (x === mid - 3 || x === mid + 2)) c.set(x, y, C.gold[2]);
      if (y === 19 && (x === mid - 4 || x === mid - 2 || x === mid + 1 || x === mid + 3)) c.set(x, y, C.gold[1]);
      if (y === 20 && (x === mid - 3 || x === mid + 2)) c.set(x, y, C.gold[1]);
    }
});

// Great door: painted door gods on both leaves, five door pins over the lintel.
def('cn.portal', 36, 42, (c, _e, w, h) => {
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const fx = Math.min(x, w - 1 - x);
      if (y < 6 || fx < 4) {
        c.set(x, y, pick(LACQ, y === 0 || fx === 0 ? 0.9 : y === 5 || fx === 3 ? 0.12 : 0.6, x, y, 0.3));
        if (y > 1 && y < 4 && fx > 5 && (x - 6) % 6 < 2) c.set(x, y, C.gold[y === 2 ? 2 : 1]);
        continue;
      }
      if (y >= h - 3) {
        c.set(x, y, GRAN[y === h - 3 ? 5 : 2]);
        continue;
      }
      const left = x < w / 2;
      const gx = left ? x - 4 : w - 5 - x; // mirrored figure, 14 wide
      const gy = y - 6; // 33 high
      let col: RGB = pick(LACQ, 0.3, x, y, 0.3);
      if (gx === 13) col = LACQ[0];
      const dx = gx - 6.5;
      if (gy >= 3 && gy < 31) {
        if (gy < 6) {
          if (Math.abs(dx) < 2 + (gy - 3)) col = C.gold[2];
        } else if (gy < 11) {
          if (Math.abs(dx) < 2.6) col = gy < 9 ? hex('#d9a684') : INK;
        } else if (gy < 23) {
          const half = 3.2 + Math.min(2.6, (gy - 11) * 0.7);
          if (Math.abs(dx) < half) col = gy === 17 ? C.gold[2] : (gx + gy) % 4 === 0 ? C.gold[1] : left ? hex('#5fa48a') : hex('#6b8fc4');
          if (gx === 1 || gx === 2) col = gy % 5 === 0 ? C.gold[2] : hex('#c9c3b2'); // the halberd
        } else if (Math.abs(Math.abs(dx) - 2.4) < 1.9) col = gy > 28 ? hex('#e6dcc4') : hex('#d9694a');
      }
      c.set(x, y, col);
    }
});

// Granite frame with five round stone bars.
def('cn.win', 16, 18, (c, e, w, h) => {
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const m = Math.min(x, w - 1 - x, y, h - 1 - y);
      if (m < 2) {
        c.set(x, y, GRAN[x === 0 || y === 0 ? 6 : m === 1 ? 2 : 4]);
        continue;
      }
      const bar = (x - 2) % 3;
      if (bar < 1.5 && x < w - 2) c.set(x, y, bar === 0 ? hex('#5e8f7c') : hex('#3b6757'));
      else {
        c.set(x, y, C.dark);
        e.set(x, y, pick(C.warm, clamp01(0.8 - y * 0.03), x, y, 0.5));
      }
    }
});

// Round gable window: a green glazed tracery in a brick ring.
def('cn.round', 16, 16, (c, e, w, h) => {
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const dx = x + 0.5 - w / 2;
      const dy = y + 0.5 - h / 2;
      const d = Math.hypot(dx, dy);
      if (d > 8) continue;
      if (d > 6) c.set(x, y, GRAN[dy < 0 ? 5 : 3]);
      else if (Math.abs(dx) < 1 || Math.abs(dy) < 1 || Math.abs(Math.abs(dx) - Math.abs(dy)) < 0.8 || Math.abs(d - 3.6) < 0.6) c.set(x, y, hex('#4c8069'));
      else {
        c.set(x, y, C.dark);
        e.set(x, y, C.warm[1]);
      }
    }
});

// Paper-backed timber lattice (upper storeys, hall fronts): glows as one sheet at night.
const lattice = (cols: number): Draw => (c, e, w, h) => {
  const leaf = w / cols;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const lx = x % leaf;
      const low = y > h * 0.66;
      if (lx === 0 || lx === leaf - 1 || y === 0 || y === h - 1 || y === Math.floor(h * 0.66)) {
        c.set(x, y, LACQ[lx === 0 || y === 0 ? 4 : 1]);
        continue;
      }
      if (low) {
        const m = Math.min(lx - 1, leaf - 2 - lx, y - Math.floor(h * 0.66) - 1, h - 2 - y);
        c.set(x, y, m === 0 ? LACQ[1] : m === 1 ? C.gold[0] : LACQ[3]);
        continue;
      }
      const ly = y - 1;
      const bar = (lx - 1) % 3 === 2 || ly % 4 === 3 || (ly % 8 === 1 && lx % 6 === 3);
      if (bar) c.set(x, y, LACQ[2]);
      else {
        c.set(x, y, pick(PAPER, clamp01(0.75 - y * 0.012), x, y, 0.4));
        e.set(x, y, pick(C.warm, clamp01(0.95 - Math.abs(x - w / 2) * 0.012 - y * 0.012), x, y, 0.4));
      }
    }
};
def('cn.screen', 32, 34, lattice(4));
def('cn.lattice', 16, 20, lattice(2));

// Open shop front: plank shutters pushed aside, shelves of goods in a warm room, a counter.
const shopFront = (kind: number): Draw => (c, e, w, h) => {
  const goods: RGB[][] = [
    [hex('#7d9a52'), hex('#c7b176'), hex('#5f7a3c'), hex('#a5854a')], // tea: tins and paper packets
    [hex('#d9dfe2'), hex('#4c74ac'), hex('#e9e6da'), hex('#7fa3a0')], // porcelain
    [hex('#6a3f26'), hex('#8c5a34'), hex('#b23a26'), hex('#4a2c1c')], // wine jars
  ];
  const G = goods[kind];
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      if (y < 3) {
        c.set(x, y, CWOOD[y === 0 ? 5 : y === 2 ? 0 : 3]);
        continue;
      }
      if (x < 4 || x >= w - 4) {
        c.set(x, y, CWOOD[(x < 4 ? x : w - 1 - x) % 2 ? 2 : 4]); // stacked shutter boards
        continue;
      }
      if (y > h - 13) {
        c.set(x, y, y === h - 12 ? CWOOD[5] : (x - 4) % 6 === 0 ? CWOOD[1] : CWOOD[y === h - 11 ? 1 : 3]);
        continue;
      }
      const shelf = (y - 3) % 7;
      let col: RGB = hex('#3a281b');
      let glow: RGB = C.warm[y < 8 ? 1 : 0];
      if (shelf === 6) {
        col = CWOOD[4];
        glow = hex('#5a2f14');
      } else {
        const cell = Math.floor((x - 4) / 4);
        const gx = (x - 4) % 4;
        const top = 2 + ((cell * 5 + Math.floor((y - 3) / 7) * 3) % 3);
        if (gx < 3 && shelf >= top) {
          const g = G[(cell + Math.floor((y - 3) / 7) * 2) % 4];
          col = gx === 0 ? [Math.min(255, g[0] * 1.35), Math.min(255, g[1] * 1.35), Math.min(255, g[2] * 1.35)] : g;
          glow = [g[0] * 0.55, g[1] * 0.4, g[2] * 0.24];
        }
      }
      c.set(x, y, col);
      e.set(x, y, glow);
    }
};
def('cn.shop0', 32, 36, shopFront(0));
def('cn.shop1', 32, 36, shopFront(1));
def('cn.shop2', 32, 36, shopFront(2));

// Long vertical signboards / cloth banners with one or two characters.
const board = (text: string, cloth: boolean): Draw => (c, _e, w, h) => {
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const rim = x === 0 || y === 0 || x === w - 1 || y === h - 1;
      if (cloth) {
        if (y === h - 1 && x % 4 === 1) continue;
        c.set(x, y, y < 2 ? CWOOD[1] : pick(PAPER, rim ? 0.45 : 0.9, x, y, 0.3));
        if (!rim && (x === 1 || x === w - 2) && y > 2) c.set(x, y, hex('#a23a28'));
      } else c.set(x, y, rim ? C.gold[y === 0 || x === 0 ? 2 : 1] : pick(LACQ, 0.14, x, y, 0.25));
    }
  [...text].forEach((ch, i) => glyph(c, null, ch, 1, 3 + i * 14, cloth ? INK : C.gold[2], cloth ? hex('#6f6350') : C.gold[0]));
};
for (const [k, t, cloth] of [['tea', '茶', true], ['wine', '酒', true], ['pawn', '當', false], ['inn', '棧', false], ['rice', '米', true], ['ship', '船', false], ['drug', '藥', false], ['porc', '瓷', true], ['cotton', '棉', true], ['cloth', '布', true]] as const) def(`cn.sign.${k}`, 16, 20, board(t, cloth));
// Horizontal name board of the Mazu temple, and a square one for the rest.
def('cn.plaque', 46, 18, (c, _e, w, h) => {
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const m = Math.min(x, y, w - 1 - x, h - 1 - y);
      c.set(x, y, m === 0 ? C.gold[2] : m === 1 ? LACQ[3] : C.blue[0]);
    }
  [...'宮后天'].forEach((ch, i) => glyph(c, null, ch, 2 + i * 14, 2, C.gold[2], C.gold[1]));
});
def('cn.fu', 14, 14, (c, _e, w, h) => {
  // a red diamond of paper with the character for good fortune
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) c.set(x, y, Math.min(x, y, w - 1 - x, h - 1 - y) === 0 ? C.gold[1] : hex('#ab3524'));
  glyph(c, null, '福', 0, 0, INK, hex('#5a1c14'));
});

// Painted relief frieze under the eaves: figures and flowers in little framed scenes.
def('cn.frieze', 32, 6, (c, _e, w, h) => {
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const lx = x % 16;
      if (y === 0 || y === h - 1) c.set(x, y, y === 0 ? GRAN[6] : GRAN[2]);
      else if (lx < 2) c.set(x, y, C.gold[1]);
      else {
        const k = (lx * 5 + y * 3 + Math.floor(x / 16) * 7) % 11;
        c.set(x, y, k < 3 ? PORC[1] : k === 4 ? PORC[4] : k === 6 ? PORC[3] : k === 8 ? PORC[0] : hex('#28486e'));
      }
    }
});
// Cut-porcelain inlay on a ridge: flowers, leaves and a bird on white lime.
for (const v of [0, 1, 2])
  def(`cn.mosaic${v}`, 16, 5, (c, _e, w, h) => {
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) c.set(x, y, pick(GRAN, 0.86, x, y, 0.3));
    const fl = [3, 11][v % 2];
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const d = Math.hypot(x + 0.5 - fl - 0.5, y + 0.5 - 2.5);
        if (d < 0.8) c.set(x, y, PORC[3]);
        else if (d < 2.2) c.set(x, y, PORC[v === 1 ? 6 : 4]);
        else if ((x + v * 3) % 5 === 1 && y > 0 && y < 4) c.set(x, y, PORC[1]);
        else if ((x + y + v) % 6 === 0) c.set(x, y, PORC[v === 2 ? 2 : 5]);
      }
  });

// White plaster cloud with a hanging sword: the ornament under a gable's peak.
def('cn.gable', 22, 22, (c, _e, w, h) => {
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const dx = Math.abs(x + 0.5 - w / 2);
      const cloud = Math.min(Math.hypot(dx - 6, y - 7) - 4, Math.hypot(dx, y - 6) - 5, Math.hypot(dx - 2.5, y - 11) - 3.4);
      const tail = y > 12 && y < 21 && dx < 2.6 - (y - 13) * 0.28;
      if (cloud > 0 && !tail) continue;
      const deep = cloud < -2;
      const disc = Math.hypot(dx, y - 6.5);
      c.set(x, y, disc < 1.4 ? PORC[3] : disc < 3 ? PORC[2] : cloud > -1 && !tail ? GRAN[6] : deep ? PORC[5] : GRAN[5]);
    }
});

// Ridge dragon (cut-out), facing right, all in broken porcelain; and the flaming pearl between two.
def('cn.dragon', 34, 20, (c, _e, w) => {
  const body: [number, number, number][] = [];
  for (let i = 0; i <= 60; i++) {
    const t = i / 60;
    body.push([2 + t * 24, 12 - Math.sin(t * Math.PI * 2.3 + 0.4) * 4.2 - t * 3, 1 + Math.sin(Math.min(1, t * 1.4) * Math.PI * 0.55) * 1.7]);
  }
  for (const [bx, by, r] of body)
    for (let y = Math.floor(by - r - 2); y <= by + r; y++)
      for (let x = Math.floor(bx - r); x <= bx + r; x++) {
        const dy = y - by;
        if (Math.hypot(x - bx, dy) <= r) c.put(x, y, dy > r * 0.35 ? PORC[3] : (x * 2 + y) % 5 === 0 ? PORC[5] : PORC[1]);
        else if (dy < 0 && dy > -r - 1.6 && x % 3 === 0 && Math.abs(x - bx) < 0.8) c.put(x, y, PORC[4]); // back fins
      }
  // head, horns, whiskers, claws
  for (let y = 2; y < 9; y++) for (let x = 24; x < 32; x++) if (Math.hypot((x - 27) / 1.4, y - 5.5) < 3) c.put(x, y, y > 6 ? PORC[4] : PORC[1]);
  for (const [x, y, k] of [[28, 4, 0], [29, 4, 3], [31, 6, 3], [32, 5, 3], [32, 7, 4], [25, 1, 3], [24, 0, 3], [27, 1, 3], [26, 0, 3], [33, 3, 3]] as const) c.put(Math.min(w - 1, x), y, PORC[k]);
  for (const [x, y] of [[9, 16], [10, 17], [8, 17], [20, 14], [21, 15], [19, 15], [10, 18], [21, 16]] as const) c.put(x, y, PORC[3]);
  for (const [x, y] of [[1, 12], [0, 11], [2, 10], [1, 9], [0, 13]] as const) c.put(x, y, PORC[4]);
});
def('cn.pearl', 14, 18, (c, _e, w, h) => {
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const dx = x + 0.5 - w / 2;
      const d = Math.hypot(dx, y - 10);
      const flame = y < 11 && Math.abs(dx) < (y / 11) * 5.5 - Math.abs(Math.sin(y * 1.3)) * 1.2;
      if (d < 3.4) c.set(x, y, dx < -0.5 && y < 10 ? PORC[0] : hex('#c9402c'));
      else if (d < 5) c.set(x, y, PORC[3]);
      else if (flame) c.set(x, y, y < 5 ? PORC[3] : PORC[4]);
      else if (y > 13 && Math.abs(dx) < 2 + (y - 13)) c.set(x, y, PORC[2]);
    }
});

// Round red paper lantern with a gold band and tassel: red light, not lamp yellow.
def('cn.lantern', 12, 18, (c, e, w, h) => {
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const dx = x + 0.5 - w / 2;
      const r = Math.hypot(dx / 1.12, y - 7);
      if (y < 13 && r < 5.4) {
        const cap = y < 3 || y > 11;
        const rib = Math.abs(Math.round(dx * 1.4)) % 3 === 2;
        const v = clamp01(0.95 - Math.abs(dx) * 0.13 - (y > 8 ? 0.12 : 0));
        c.set(x, y, cap ? C.gold[1] : pick(ramp('#6e1510', '#962318', '#ba3522', '#d6542f'), v - (rib ? 0.25 : 0), x, y, 0.25));
        e.set(x, y, cap ? hex('#7a3a10') : [255 * (0.62 + v * 0.38), 90 + v * 92 - (rib ? 30 : 0), 34 + v * 34]);
      } else if (y >= 13 && Math.abs(dx) < 1.2) c.set(x, y, y === 13 ? C.gold[2] : hex('#b03322'));
    }
});

// Pagoda bay: a pointed-head doorway or a carved guardian in a niche.
def('cn.niche', 14, 24, (c, e, w, h) => {
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      if (!roundArch(x, y, w, h)) continue;
      const rim = !roundArch(x - 2, y, w, h) || !roundArch(x + 2, y, w, h) || !roundArch(x, y - 2, w, h);
      if (rim) c.set(x, y, GRAN[x < w / 2 ? 6 : 4]);
      else {
        c.set(x, y, C.dark);
        e.set(x, y, C.warm[1]);
      }
    }
});
def('cn.guard', 14, 24, (c, _e, w, h) => {
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      if (!roundArch(x, y, w, h)) continue;
      const dx = Math.abs(x + 0.5 - w / 2);
      const head = Math.hypot(dx, y - 7) < 2.2;
      const body = y >= 9 && y < 20 && dx < 2.2 + (y - 9) * 0.18;
      const halo = Math.abs(Math.hypot(dx, y - 7) - 3.8) < 0.6;
      c.set(x, y, head || body ? GRAN[(x < w / 2 ? 5 : 4) - ((x + y * 2) % 5 === 0 && body ? 1 : 0)] : halo ? GRAN[4] : y >= 20 ? GRAN[4] : GRAN[1]);
    }
});

// The junk's painted eye, and the phoenix panel of its square stern.
def('cn.eye', 14, 12, (c, _e, w, h) => {
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const d = Math.hypot((x + 0.5 - w / 2) / 1.15, y + 0.5 - h / 2);
      if (d > 5.8) continue;
      c.set(x, y, d > 4.8 ? hex('#b23a26') : d > 2.9 ? hex('#ece7d8') : x === 6 && y === 4 ? hex('#ffffff') : INK);
    }
});
def('cn.stern', 40, 22, (c, _e, w, h) => {
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const dx = x + 0.5 - w / 2;
      const wing = Math.abs(y - 11 + Math.abs(dx) * 0.35 - 3) < 3.4 - Math.abs(dx) * 0.12 && Math.abs(dx) < 17;
      const m = Math.min(x, y, w - 1 - x, h - 1 - y);
      c.set(x, y, m === 0 ? C.gold[1] : m === 1 ? INK : Math.hypot(dx, y - 9) < 3 ? PORC[3] : wing ? PORC[(Math.floor(Math.abs(dx)) + y) % 4 === 0 ? 3 : Math.abs(dx) % 6 < 3 ? 4 : 0] : hex('#1f5a4c'));
    }
});

// Goods laid flat on a stall, seen from above: oranges, tea, bowls, fish.
def('cn.goods', 20, 12, (c, _e, w, h) => {
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const k = Math.floor(x / 5);
      const lx = x % 5;
      c.set(x, y, lx === 0 || y === 0 || y === h - 1 ? CWOOD[2] : CWOOD[4]);
      if (lx === 0 || y === 0 || y === h - 1) continue;
      const lump = (lx * 3 + y * 2) % 3 !== 0;
      if (k === 0 && lump) c.set(x, y, (lx + y) % 2 ? hex('#d9812c') : hex('#c06a20'));
      if (k === 1) c.set(x, y, (lx * 7 + y * 5) % 4 ? hex('#5d6f36') : hex('#87955a'));
      if (k === 2) c.set(x, y, y % 4 === 0 ? CWOOD[4] : lx === 2 && y % 4 === 2 ? hex('#4c74ac') : hex('#e6e6dd'));
      if (k === 3 && y % 3 !== 0) c.set(x, y, lx === 4 ? hex('#5e6a72') : hex('#a9b5ba'));
    }
});

// Flag: an original design - a vermilion triangular pennant with a pale flame edge.
def('flag.cn', 24, 14, (c, _e, w, h) => {
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const half = (h / 2) * (1 - x / w);
      const d = Math.abs(y + 0.5 - h / 2);
      if (d > half + (x % 4 < 2 ? 0.6 : -0.4)) continue;
      let col: RGB = d > half - 1.6 ? C.cloth[2] : hex('#a93424');
      if (Math.hypot(x + 0.5 - 7, y + 0.5 - h / 2) < 2.6) col = C.gold[2];
      c.set(x, y, col);
    }
});

// --- english (London, about 1700) ---
const DEAL = ramp('#7f7f79', '#a5a59d', '#c6c5bb', '#dedcd0', '#f0eee4'); // white-painted wood
const PORT = ramp('#77736a', '#97938a', '#b4b1a6', '#cccabf', '#dfddd3', '#eeece4'); // Portland stone
const ENW = ramp('#1f1510', '#34231a', '#4d3526', '#664833', '#7f5c42'); // oak
/** a pane of old glass: sky in the upper part, warm at night */
const pane = (c: Pix, e: Pix, x: number, y: number, h: number, s: number) => {
  const v = clamp01(0.25 + (1 - y / h) * 0.55 + (((x * 3 + y * 5 + s) % 7) - 3) * 0.05);
  c.set(x, y, pick(C.glass, v, x, y, 0.3));
  e.set(x, y, pick(C.warm, clamp01(0.92 - Math.abs(y / h - 0.45) * 0.7), x, y, 0.4));
};
// Sash window: white bars, the two sliding halves meet in the middle.
const sash = (cols: number, rows: number): Draw => (c, e, w, h) => {
  const cw = (w - 1) / cols, rh = (h - 1) / rows, mid = Math.round((rows / 2) * rh);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const bar = Math.round(x % cw) % Math.round(cw) === 0 || Math.round(y % rh) % Math.round(rh) === 0;
      const rail = y === mid || y === mid + 1;
      if (x === 0 || x === w - 1 || y === 0 || y === h - 1 || rail || bar) c.set(x, y, DEAL[y === 0 ? 1 : rail ? (y === mid ? 4 : 1) : x === w - 1 ? 2 : bar && x > 0 && y < h - 1 ? 3 : 4]);
      else pane(c, e, x, y, h, 0);
    }
};
def('en.sash', 13, 21, sash(3, 5));
def('en.sashLow', 13, 17, sash(3, 4));
def('en.dormer', 9, 13, sash(2, 3));
// Old leaded casement: three lights in an oak frame, small diamond panes.
def('en.casement', 22, 14, (c, e, w, h) => {
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      if (x % 7 === 0 || y === 0 || y === h - 1) c.set(x, y, ENW[y === 0 || x % 7 === 0 ? 3 : 1]);
      else if ((x + y) % 4 === 0 || (x - y + 64) % 4 === 0) {
        c.set(x, y, hex('#8b98a4'));
        e.set(x, y, hex('#5a3010'));
      } else { pane(c, e, x, y, h, x); c.set(x, y, hex((x + y) % 8 < 3 ? '#4a6378' : '#35495c')); }
    }
});
// Panelled front door with a row of lights over it (a neutral leaf, tinted by the building).
def('en.door', 17, 34, (c, e, w, h) => {
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const fx = Math.min(x, w - 1 - x);
      if (fx === 0 || y === 0) c.set(x, y, C.leaf[4]);
      else if (y < 6) {
        if (y === 5 || x % 4 === 0) c.set(x, y, C.leaf[4]);
        else pane(c, e, x, y, 8, 0);
      } else {
        const lx = fx - 1;
        const py = (y - 6) % 9;
        const m = Math.min(lx - 1, 6 - lx, py - 1, 8 - py);
        c.set(x, y, C.leaf[y === 6 || fx === 1 ? 0 : m < 0 ? 2 : m === 0 ? (py < 4 ? 0 : 4) : 3]);
        if (y > 19 && y < 22 && x === w - 4) c.set(x, y, C.gold[2]);
      }
    }
});
// Church door: two oak leaves under a round head of glass.
def('en.portal', 28, 44, (c, e, w, h) => {
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      if (!roundArch(x, y, w, h)) continue;
      const rim = !roundArch(x - 1, y, w, h) || !roundArch(x + 1, y, w, h) || !roundArch(x, y - 1, w, h);
      const dx = x + 0.5 - w / 2, d = Math.hypot(dx, y - w / 2);
      if (rim) c.set(x, y, ENW[4]);
      else if (y < w / 2 - 1) {
        if (Math.abs(Math.sin(Math.atan2(y - w / 2, dx) * 4)) < 0.16 || Math.abs(d - 6) < 0.6) c.set(x, y, DEAL[3]);
        else pane(c, e, x, y, 18, 0);
      } else if (y < w / 2 + 1) c.set(x, y, ENW[4]);
      else {
        const lx = Math.floor(Math.abs(dx)), py = (y - w / 2) % 9;
        const m = Math.min(lx - 1, 11 - lx, py - 1, 8 - py);
        c.set(x, y, ENW[lx === 0 ? 0 : m < 0 ? 2 : m === 0 ? (py < 4 ? 0 : 4) : 3]);
        if (lx === 1 && y > 29 && y < 32) c.set(x, y, C.gold[2]);
      }
    }
});
// Warehouse doors: two boarded leaves on long iron straps.
def('en.load', 26, 30, (c, _e, w, h) => {
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const fx = Math.min(x, w - 1 - x);
      if (fx === 0 || y === 0) c.set(x, y, ENW[4]);
      else if (fx === 12) c.set(x, y, ENW[0]);
      else if ((y === 6 || y === 7 || y === 22 || y === 23) && fx < 10) c.set(x, y, C.iron[y % 2 ? 1 : 3]);
      else c.set(x, y, pick(C.leaf, fx % 3 === 0 ? 0.12 : 0.55 + ((Math.floor(x / 3) * 37) % 5) * 0.06, x, y, 0.3));
    }
});
// Round-headed church window: clear glass in small panes, stone rim.
def('en.arch', 14, 28, (c, e, w, h) => {
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      if (!roundArch(x, y, w, h)) continue;
      const rim = !roundArch(x - 1, y, w, h) || !roundArch(x + 1, y, w, h) || !roundArch(x, y - 1, w, h) || y === h - 1;
      if (rim) c.set(x, y, PORT[x < w / 2 ? 5 : 3]);
      else if (x === 1 || y === h - 2) c.set(x, y, C.dark);
      else if (x % 3 === 1 || y % 4 === 3) c.set(x, y, C.iron[y % 4 === 3 ? 3 : 1]);
      else pane(c, e, x, y, h, x);
    }
});
// Belfry opening: a round head filled with sloping louvres.
def('en.louvre', 12, 22, (c, _e, w, h) => {
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      if (!roundArch(x, y, w, h)) continue;
      const rim = !roundArch(x - 1, y, w, h) || !roundArch(x + 1, y, w, h) || !roundArch(x, y - 1, w, h);
      c.set(x, y, rim ? PORT[5] : [C.dark, ENW[1], ENW[3]][y % 3]);
    }
});
// Tower clock: blue dial, gilt hours and hands.
def('en.clock', 18, 18, (c, e, w, h) => {
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const dx = x + 0.5 - w / 2, dy = y + 0.5 - h / 2, d = Math.hypot(dx, dy);
      if (d > 9) continue;
      const a = (Math.atan2(dy, dx) / (Math.PI / 6) + 12) % 1;
      const hand = (dx > -0.6 && dx < 0.6 && dy < 0 && dy > -5.5) || (Math.abs(dy - dx * 0.5) < 0.7 && dx > 0 && dx < 4);
      const gilt = d > 8 || (d > 5.8 && d < 7.6 && (a < 0.24 || a > 0.76)) || hand || d < 1;
      c.set(x, y, gilt ? C.gold[2] : C.blue[d < 5 ? 1 : 0]);
      if (gilt) e.set(x, y, hex('#3a2408'));
    }
});
// Shop windows: small panes in a painted front, the trade laid out behind them.
const enShop = (kind: number): Draw => (c, e, w, h) => {
  const paint = [hex('#2f4a3c'), hex('#5b2a26'), hex('#36435e'), hex('#4a3a2a'), hex('#3a2a20')][kind];
  const lit = (k: number): RGB => [paint[0] * k, paint[1] * k, paint[2] * k];
  const sill = h - 10;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const fx = Math.min(x, w - 1 - x);
      if (y < 4) c.set(x, y, lit(y === 0 ? 1.7 : y === 3 ? 0.5 : 1.15));
      else if (fx < 2) c.set(x, y, lit(fx === 0 ? 1.5 : 0.9));
      else if (y >= sill) {
        const m = Math.min((x - 2) % 14, 13 - ((x - 2) % 14), y - sill - 1, h - 2 - y);
        c.set(x, y, lit(y === sill ? 1.8 : m === 1 ? 0.55 : m === 2 ? 1.5 : 1));
      } else if ((x - 2) % 7 === 6 || (y - 4) % 7 === 6) c.set(x, y, DEAL[(y - 4) % 7 === 6 ? 2 : 3]);
      else {
        const gx = x - 2, gy = y - 4, row = Math.floor(gy / 7), ly = gy % 7, cell = Math.floor(gx / 7), lx = gx % 7;
        let col: RGB = hex('#2a1c14');
        let glow: RGB = pick(C.warm, clamp01(0.85 - row * 0.14), x, y, 0.4);
        const put = (k: RGB) => { col = k; glow = [Math.min(255, k[0] * 1.15), k[1] * 0.78, k[2] * 0.45]; };
        if (kind === 0) { // tea: painted canisters above, blue and white pots and bowls below
          if (row < 1 && ly > 1 && lx > 0 && lx < 5) put([hex('#a83a28'), hex('#2f6a50'), hex('#c89a3a'), hex('#33518a')][cell % 4]);
          if (row === 1 && ly > 2 && lx > 0 && lx < 5) put((lx + ly) % 3 ? hex('#e8ebe6') : hex('#4c74ac'));
          if (row === 2 && ly > 2) put((lx * 3 + ly) % 5 ? hex('#6b7a3a') : hex('#94a05a'));
          if (row === 0 && ly === 3 && lx > 0 && lx < 5) put(hex('#e2c26a'));
        } else if (kind === 1) { // printed cottons: hung lengths over folded bolts
          const cols = [hex('#d8c9a8'), hex('#b0443a'), hex('#3d5a94'), hex('#e6ddc4')];
          if (row < 2) put((gx * 2 + gy * 3) % 7 === 0 ? cols[(cell + 1) % 4] : (gx + gy * 2) % 9 === 0 ? hex('#6c8a4c') : cols[cell % 4]);
          else if (ly > 0) put(ly % 2 ? cols[(cell + ly) % 4] : hex('#7a5a4a'));
        } else if (kind === 2) { // corn chandler: loaves, sacks, a measure of wheat
          if (row === 1 && ly > 2 && Math.hypot(lx - 2.5, ly - 6) < 3.4) put((lx + ly) % 4 ? hex('#c08a48') : hex('#8f5c2a'));
          if (row === 2 && ly > 0) put(lx === 2 && ly < 3 ? hex('#8a6a3c') : (lx + ly) % 3 ? hex('#cdb684') : hex('#b0965f'));
          if (row === 0 && ly > 3) put(hex('#d8b25a'));
        } else if (kind === 3) { // cotton wool: pale fleeces and yarn
          if (row > 0 && ly > 1) put((lx * 5 + ly * 3) % 4 ? hex('#ece8dc') : hex('#c9c4b6'));
          else if (ly > 2 && lx % 3 !== 0) put([hex('#d8cdb0'), hex('#7d93b8'), hex('#b56a5a')][cell % 3]);
        } else { // coffee house: wigged heads and pots round the table, candles
          const head = Math.hypot(gx % 14 - 4, gy - 9), body = gy > 11 && Math.abs((gx % 14) - 4) < 3.4;
          glow = pick(C.warm, clamp01(0.95 - gy * 0.02), x, y, 0.4);
          col = hex('#5a3a20');
          if (head < 2.8) { col = head < 1.7 && gx % 14 > 3 ? hex('#d9a684') : hex('#c9bfa8'); glow = hex('#a85a24'); }
          else if (body) { col = gx < 14 ? hex('#7a2f28') : hex('#33456a'); glow = hex('#4a1c0c'); }
          if (gy > 15) { col = hex('#8a6a44'); glow = hex('#c87a30'); if (gy === 16 && gx % 9 < 3) col = hex('#e8ebe6'); }
          if (gx % 14 === 11 && gy > 10 && gy < 16) { col = hex('#f0e2b0'); glow = C.warm[3]; }
        }
        c.set(x, y, col);
        e.set(x, y, glow);
      }
    }
};
for (const k of [0, 1, 2, 3, 4]) def(`en.shop${k}`, 25, 32, enShop(k));
// City arms: a red cross on white with a small upright sword.
def('en.arms', 18, 22, (c, _e, w, h) => {
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const dx = Math.abs(x + 0.5 - w / 2);
      const half = y < 13 ? 8.5 : 8.5 * Math.sqrt(Math.max(0, 1 - ((y - 13) / 9) ** 2));
      if (dx > half) continue;
      let col: RGB = PORT[5];
      if (dx > half - 1.2 || y === 0) col = C.gold[2];
      else if (dx < 1.6 || (y > 7 && y < 11)) col = C.red[2];
      else if (x === 5 && y > 1 && y < 7) col = C.red[1];
      else if (y === 5 && x > 3 && x < 7) col = C.red[1];
      c.set(x, y, col);
    }
});
// Carved panel for the Monument's pedestal: figures among flames and falling walls.
def('en.relief', 28, 18, (c, _e, w, h) => {
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const m = Math.min(x, y, w - 1 - x, h - 1 - y);
      if (m < 2) { c.set(x, y, PORT[m === 0 ? 5 : 1]); continue; }
      const k = Math.floor((x - 2) / 5), lx = (x - 2) % 5;
      const fig = (lx > 0 && lx < 4 && y > 7 + (k % 3)) || Math.hypot(lx - 2, y - (6 + (k % 3))) < 1.5;
      const flame = !fig && y < 9 && Math.sin(x * 1.1) * 2 + 6 < y;
      c.set(x, y, PORT[fig ? (lx === 1 ? 5 : 3) : flame ? 2 : 1]);
    }
});
// Painted signboards: one picture each, for people who cannot read.
const enSign = (draw: (x: number, y: number) => RGB | null, ground: string): Draw => (c, _e, w, h) => {
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const m = Math.min(x, y, w - 1 - x, h - 1 - y);
      c.set(x, y, m === 0 ? C.gold[2] : m === 1 ? C.gold[0] : draw(x - w / 2 + 0.5, y - h / 2 + 0.5) ?? hex(ground));
    }
};
const SIGNS: Record<string, [string, (x: number, y: number) => RGB | null]> = {
  tea: ['#24453a', (x, y) => (Math.hypot(x / 1.15, y - 1) < 3.6 || (y > -4 && y < -2 && Math.abs(x) < 1.5) || (x > 3 && x < 7 && Math.abs(y - 1 + (x - 3) * 0.8) < 1) || (x < -3 && Math.abs(Math.hypot(x + 4.4, y - 1) - 2) < 0.7) ? ((x + y * 2) % 5 === 0 ? hex('#4c74ac') : hex('#eef0ea')) : null)],
  cloth: ['#e2d8bc', (x, y) => (Math.abs(x) < 5.6 && Math.abs(y) < 4.6 ? ((x * 2 + y * 3 + 90) % 8 < 2 ? hex('#3d5a94') : (x + y * 2 + 90) % 7 < 1.2 ? hex('#6c8a4c') : hex('#b0443a')) : null)],
  grain: ['#5b2a26', (x, y) => (Math.abs(x) < (y < -1 ? 4.6 - Math.abs(y + 3) * 0.5 : y < 1 ? 1.4 : 1 + y * 0.6) && Math.abs(y) < 5.6 ? (y >= -1 && y < 1 ? hex('#8a5a20') : (x * 2 + y + 40) % 3 < 1 ? C.gold[1] : C.gold[2]) : null)],
  cotton: ['#2f4668', (x, y) => (Math.hypot(x - 2.4, y + 0.6) < 2.8 || Math.hypot(x + 2.4, y + 0.6) < 2.8 || Math.hypot(x, y + 2.4) < 2.8 ? ((x + y + 40) % 4 < 1 ? hex('#cfcabb') : hex('#f4f1e8')) : Math.abs(x) < 0.8 && y > 1 && y < 6 ? hex('#6a4a2a') : null)],
  coffee: ['#7a2f22', (x, y) => ((y > -4.5 && y < 4.8 && Math.abs(x) < 1.8 + (y + 4.5) * 0.24) || Math.hypot(x, y + 5) < 1 || (x > 2 && x < 6 && Math.abs(y + 0.4) < 0.8) ? (x < -0.6 ? hex('#f0e2b0') : C.gold[1]) : null)],
  inn: ['#33476a', (x, y) => (Math.hypot((x + 0.6) / 1.5, y - 2) < 2.6 || (x > 1.6 && x < 3.2 && y > -4.5 && y < 2) || Math.hypot(x - 3, y + 4) < 1.4 ? hex('#f1efe6') : x > 4 && x < 6 && Math.abs(y + 3.6) < 0.8 ? hex('#d9812c') : y > 4 ? hex('#7fa0b8') : null)],
  ship: ['#7fa0b8', (x, y) => (y > 2 && y < 4.4 && Math.abs(x) < 5.6 - (y - 2) * 0.6 ? hex('#4a2f1c') : y >= 4.4 ? hex('#33506a') : Math.abs(x) < 0.6 ? hex('#4a2f1c') : y < 1.6 && y > -5 && (Math.abs(x) < 4 - Math.abs(y + 1.4) * 0.3) && (y + 10) % 3 > 0.5 ? hex('#efe9d8') : null)],
};
for (const [k, [g, f]] of Object.entries(SIGNS)) def(`sign.en.${k}`, 18, 16, enSign(f, g));
// Flag: the red ensign as English merchantmen flew it before 1707, a white canton with St George's cross.
def('flag.en', 24, 14, (c, _e, w, h) => {
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      let col: RGB = hex((x + y) % 5 === 0 ? '#a02a22' : '#b23228');
      if (x < 10 && y < 7) col = (x > 3 && x < 6) || y === 3 ? hex('#b23228') : hex('#ece8dc');
      c.set(x, y, col);
    }
});

// The kits after English keep their entries in files of their own (art/openings/).
const MORE = [northernOpenings, italianOpenings, ottomanOpenings, japaneseOpenings, cityFlags, frenchOpenings, koreanOpenings, ryukyuanOpenings, malayOpenings, newworldOpenings];
for (const m of MORE) for (const [id, [w, h, draw]] of Object.entries(m)) def(id, w, h, draw);

// ---------- packing ----------
export interface AtlasRect {
  x: number;
  y: number;
  w: number;
  h: number;
}
export type AtlasId = keyof typeof E;

function pack(): Record<string, AtlasRect> {
  const out: Record<string, AtlasRect> = {};
  // the Swahili entries are packed after all the others, so adding them moved no existing rect
  // (every port built before them renders the same pixels)
  const byH = (a: string, b: string) => E[b].h - E[a].h || a.localeCompare(b);
  // later styles' entries pack after everything before them, each group after the previous one
  const group = (id: string) => (MORE.some((m) => id in m) ? 6 + MORE.findIndex((m) => id in m) : id.startsWith('en.') || id.startsWith('sign.en.') || id === 'flag.en' ? 5 : id.startsWith('cn.') || id === 'flag.cn' ? 4 : id.startsWith('sa.') || id === 'flag.sa' ? 3 : id.startsWith('in.') || id === 'flag.in' ? 2 : id.startsWith('sw.') || id === 'flag.sw' ? 1 : 0);
  const late = (id: string) => group(id) === 1;
  const ids = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15].flatMap((g) => Object.keys(E).filter((id) => group(id) === g).sort(byH));
  void late;
  let x = 1;
  let y = 1;
  let rowH = 0;
  for (const id of ids) {
    const { w, h } = E[id];
    if (x + w + 1 > ATLAS_W) {
      x = 1;
      y += rowH + 2;
      rowH = 0;
    }
    out[id] = { x, y, w, h };
    x += w + 2;
    rowH = Math.max(rowH, h);
  }
  if (y + rowH > ATLAS_H) throw new Error('openings atlas overflow');
  return out;
}

/** Atlas rectangles by id (texels, from the canvas top-left). */
export const ATLAS: Record<string, AtlasRect> = pack();

/** Paints the atlas colour + emissive canvases. */
export function paintAtlas(): { color: Pix; emissive: Pix } {
  const color = new Pix(ATLAS_W, ATLAS_H);
  const emissive = new Pix(ATLAS_W, ATLAS_H);
  emissive.fill(BLACK);
  for (const [id, r] of Object.entries(ATLAS)) {
    const c = new Pix(r.w, r.h);
    const e = new Pix(r.w, r.h);
    e.fill(BLACK);
    E[id].draw(c, e, r.w, r.h);
    for (let y = 0; y < r.h; y++)
      for (let x = 0; x < r.w; x++) {
        const a = c.alpha(x, y);
        if (a) color.put(r.x + x, r.y + y, c.get(x, y), a);
        emissive.put(r.x + x, r.y + y, e.get(x, y));
      }
  }
  return { color, emissive };
}
