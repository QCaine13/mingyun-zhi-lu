// Procedural sprite sheet for an anonymous sailor figure (original placeholder art).
// Sheet layout: 4 columns (idle, step A, idle, step B) x 4 rows (down, left, right, up).
// Frames are 24x32 texels = 1.5 x 2 world units at 16 texels/unit.
import { Pix, type RGB, hex } from './pixel';

export const FRAME_W = 24;
export const FRAME_H = 32;
export const SHEET_COLS = 4;
export const SHEET_ROWS = 4;
export const DIR_ROWS = { down: 0, left: 1, right: 2, up: 3 } as const;

type Tri = readonly [RGB, RGB, RGB]; // dark, mid, light
const tri = (a: string, b: string, c: string): Tri => [hex(a), hex(b), hex(c)];

export interface SailorPalette {
  skin: Tri;
  hair: Tri;
  cap: Tri;
  jacket: Tri;
  shirt: Tri;
  stripe: Tri;
  trousers: Tri;
  boots: Tri;
  belt: Tri;
}

const base: SailorPalette = {
  skin: tri('#7a4a3a', '#c58a65', '#e6b28a'),
  hair: tri('#1b130e', '#36261b', '#58412e'),
  cap: tri('#5a1d20', '#8a2f2e', '#b14b3b'),
  jacket: tri('#161d2c', '#27334c', '#3e5272'),
  shirt: tri('#9a9488', '#d6d0c0', '#f1ecdf'),
  stripe: tri('#1d2a44', '#2d3f63', '#3d527c'),
  trousers: tri('#3a3127', '#5d503d', '#7d6c52'),
  boots: tri('#170f0c', '#2d1f18', '#4a3326'),
  belt: tri('#1e140e', '#3a2618', '#6a5030'),
};

export const PALETTES: Record<string, SailorPalette> = {
  hero: base,
  teal: { ...base, cap: tri('#173b3b', '#24605c', '#3a8a7e'), jacket: tri('#3a2a1e', '#5a4330', '#7b5d40'), trousers: tri('#2a2b30', '#44464e', '#62656e') },
  ochre: { ...base, cap: tri('#5b4314', '#8f6a20', '#b98d33'), jacket: tri('#3c2321', '#633733', '#8a4e45'), hair: tri('#4a2a14', '#7a4a22', '#a06a34'), skin: tri('#6a3f2c', '#a87050', '#cc9468') },
  plum: { ...base, cap: tri('#2c1c33', '#4a2f55', '#6a4878'), jacket: tri('#262a20', '#3f4634', '#5b644a'), trousers: tri('#2b2420', '#4a3d34', '#6a594b') },
  olive: { ...base, cap: tri('#2e3518', '#4a5627', '#6a7a3a'), jacket: tri('#40301c', '#6a5030', '#8e6c42'), shirt: tri('#8a8070', '#c2b8a2', '#ddd5c2'), hair: tri('#8a8478', '#b4ae9f', '#d8d2c2') },
};

type Key = keyof SailorPalette | 'eye';
type Dir = 'down' | 'left' | 'up';

/** Draws one frame into a key buffer, then shades + outlines into pixels. */
function drawFrame(dir: Dir, step: 0 | 1 | -1): (Key | null)[] {
  const W = FRAME_W;
  const H = FRAME_H;
  const buf: (Key | null)[] = new Array(W * H).fill(null);
  const set = (x: number, y: number, k: Key) => {
    if (x >= 0 && y >= 0 && x < W && y < H) buf[y * W + x] = k;
  };
  const rect = (x: number, y: number, w: number, h: number, k: Key) => {
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) set(x + i, y + j, k);
  };
  const bob = step === 0 ? 0 : 1; // body dips on passing frames
  const T = 3 + bob; // top of cap

  if (dir === 'down' || dir === 'up') {
    const front = dir === 'down';
    // legs (drawn first; torso overlaps)
    const lLift = step === 1 ? 1 : 0;
    const rLift = step === -1 ? 1 : 0;
    rect(8, 22 + bob, 3, 7 - lLift - bob, 'trousers');
    rect(13, 22 + bob, 3, 7 - rLift - bob, 'trousers');
    rect(8, 29 - lLift, 3, 2, 'boots');
    rect(13, 29 - rLift, 3, 2, 'boots');
    if (lLift) rect(8, 31 - lLift, 3, 1, 'boots');
    if (rLift) rect(13, 31 - rLift, 3, 1, 'boots');
    set(7, 30 - lLift, 'boots');
    set(16, 30 - rLift, 'boots');
    rect(10, 22 + bob, 4, 2, 'trousers');
    // torso / jacket
    rect(7, T + 11, 10, 8, 'jacket');
    rect(8, T + 19, 8, 1, 'belt');
    if (front) {
      rect(10, T + 11, 4, 4, 'shirt');
      set(10, T + 12, 'stripe');
      set(11, T + 12, 'stripe');
      set(12, T + 12, 'stripe');
      set(13, T + 12, 'stripe');
      set(11, T + 14, 'stripe');
      set(12, T + 14, 'stripe');
      set(11, T + 15, 'jacket');
      set(12, T + 15, 'jacket');
      set(9, T + 17, 'belt');
    }
    // arms swing opposite to legs
    const la = step === -1 ? 1 : step === 1 ? -1 : 0;
    rect(5, T + 11, 2, 7 + la, 'jacket');
    rect(17, T + 11, 2, 7 - la, 'jacket');
    rect(5, T + 18 + la, 2, 2, 'skin');
    rect(17, T + 18 - la, 2, 2, 'skin');
    // head
    rect(8, T + 3, 8, 7, front ? 'skin' : 'hair');
    rect(7, T + 4, 1, 5, 'hair');
    rect(16, T + 4, 1, 5, 'hair');
    rect(10, T + 10, 4, 1, 'skin');
    if (front) {
      rect(8, T + 3, 8, 1, 'hair');
      set(8, T + 4, 'hair');
      set(15, T + 4, 'hair');
      set(10, T + 6, 'eye');
      set(13, T + 6, 'eye');
    } else {
      rect(8, T + 8, 8, 2, 'hair');
      set(10, T + 10, 'skin');
    }
    // knit cap with turned-up band
    rect(8, T, 8, 3, 'cap');
    rect(9, T - 1, 6, 1, 'cap');
    rect(7, T + 2, 10, 2, 'cap');
    set(11, T - 2, 'cap');
    set(12, T - 2, 'cap');
  } else {
    // left-facing profile
    const s = step;
    // back leg then front leg
    const back = s === 0 ? 0 : s; // +1 = leg reaching back (right), -1 = forward
    rect(11 + back, 22 + bob, 3, 7 - bob, 'trousers');
    rect(10 + back * 2, 29, 4, 2, 'boots');
    rect(10 - back, 22 + bob, 3, 7 - bob, 'trousers');
    rect(8 - back * 2, 29, 4, 2, 'boots');
    rect(10, 22 + bob, 4, 2, 'trousers');
    // body
    rect(9, T + 11, 7, 8, 'jacket');
    rect(9, T + 19, 7, 1, 'belt');
    set(9, T + 11, 'shirt');
    set(9, T + 12, 'stripe');
    // arm (near side) swings
    const ax = s === 0 ? 0 : -s;
    rect(11 + ax, T + 12, 3, 7, 'jacket');
    rect(11 + ax * 2, T + 19, 2, 2, 'skin');
    // head
    rect(8, T + 3, 8, 7, 'hair');
    rect(8, T + 4, 5, 6, 'skin');
    set(7, T + 6, 'skin'); // nose
    set(9, T + 6, 'eye');
    rect(10, T + 10, 3, 1, 'skin');
    rect(12, T + 5, 1, 2, 'skin'); // ear
    // cap
    rect(8, T, 8, 3, 'cap');
    rect(9, T - 1, 6, 1, 'cap');
    rect(7, T + 2, 10, 2, 'cap');
    set(14, T - 2, 'cap');
  }
  return buf;
}

function shadeFrame(keys: (Key | null)[], pal: SailorPalette, out: Pix, ox: number, oy: number, mirror: boolean): void {
  const W = FRAME_W;
  const H = FRAME_H;
  const at = (x: number, y: number) => (x < 0 || y < 0 || x >= W || y >= H ? null : keys[y * W + x]);
  const eye = hex('#140e10');
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const k = at(x, y);
      if (!k) continue;
      let c: RGB;
      if (k === 'eye') c = eye;
      else {
        const ramp = pal[k];
        // light from upper-left: rim light where the upper-left neighbour is a different region
        const ul = at(x - 1, y - 1) !== k || at(x - 1, y) !== k;
        const dr = at(x + 1, y + 1) !== k || at(x + 1, y) !== k;
        c = dr && !ul ? ramp[0] : ul && !dr ? ramp[2] : ramp[1];
        if (k === 'trousers' && y >= H - 5 && !ul) c = ramp[0];
      }
      // in-colour outline where bordering transparency
      if (at(x - 1, y) === null || at(x + 1, y) === null || at(x, y - 1) === null || at(x, y + 1) === null) c = [c[0] * 0.42, c[1] * 0.4, c[2] * 0.45];
      out.put(ox + (mirror ? W - 1 - x : x), oy + y, c);
    }
}

/** Full 96x128 sheet for one palette. */
export function makeSailorSheet(paletteName: string): Pix {
  const pal = PALETTES[paletteName] ?? PALETTES.hero;
  const p = new Pix(FRAME_W * SHEET_COLS, FRAME_H * SHEET_ROWS);
  const steps: (0 | 1 | -1)[] = [0, 1, 0, -1];
  const rows: { dir: Dir; mirror: boolean }[] = [
    { dir: 'down', mirror: false },
    { dir: 'left', mirror: false },
    { dir: 'left', mirror: true },
    { dir: 'up', mirror: false },
  ];
  rows.forEach((row, r) =>
    steps.forEach((s, c) => {
      shadeFrame(drawFrame(row.dir, s), pal, p, c * FRAME_W, r * FRAME_H, row.mirror);
    }),
  );
  return p;
}
