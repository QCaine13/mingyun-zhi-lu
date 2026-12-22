// The NPC crowd atlas (phase N1): ONE texture holding every crowd sprite, so the whole crowd is one
// instanced draw per render pass however many sheets there are.
//
// REAL SHEETS are discovered, not listed: every public/sprites/npc/<archetype>.json (+ image) and
// <archetype>-<n>.json (another look of the archetype) in the hero's format (src/spriteSheet.ts
// SheetMeta; the cell size is whatever the sheet declares - people 64x76, animals smaller). They are
// loaded by loadCrowdSheets, shelf-packed below the placeholder block, and reloaded live in the dev
// server when the folder changes. An archetype with no valid sheet keeps the placeholder art.
// DETERMINISM: an agent's look = pickLook(agent.look, number of looks of its archetype), looks in
// look-number order. The same set of sheets always gives the same picture for a seed; adding or
// removing a look of an archetype re-deals that archetype's looks (nothing else changes).
//
// PLACEHOLDER BLOCK (procedural development art: the placeholder sailor sheet in four palettes,
// simple animal silhouettes, carried items) - texel units, origin top-left, 16 texels per unit:
//  - every cell is CELL_W x CELL_H (24 x 32) texels = a 1.5 x 2 unit sprite plane, feet on the
//    bottom edge, figure centred horizontally;
//  - SHEETS: one block of 4 rows x 4 columns per sheet; rows = facing seen from the camera
//    (down, left, right, up), columns = (idle, step A, idle, step B); walking cycles columns
//    0,1,2,3, standing uses column 0;
//  - sheet order: the NPC_PALETTES people (teal, ochre, plum, olive), then the animals (dog,
//    pigeon, gull) - see sheetIndex();
//  - ITEMS: one extra row after the sheets, one cell per CARRY_ITEMS id in registry order, the
//    item drawn at the bottom centre of its cell (it is placed over the carrier's head);
//  - the atlas is ATLAS_COLS (6) cells wide; sheets use the first 4 columns.
import * as THREE from 'three';
import { Pix, type RGB, hex } from '../art/pixel';
import { makeSailorSheet } from '../art/placeholderCharacter';
import bundledIndex from '../game/npcSheets.json';
import '../npc/defs/bundled.ts'; // archetype files registered before discovery reads npcArchetypes()
import { npcArchetypes } from '../port/styles.ts';
import { carryAnchors, measureSheetFrames, normalizeSheetMeta, parseNpcSheetName, pickLook, type SheetMeta } from '../spriteSheet.ts';

export const CELL_W = 24;
export const CELL_H = 32;
export const ATLAS_COLS = 6;
export const PERSON_SHEETS = ['teal', 'ochre', 'plum', 'olive'] as const;
export const ANIMAL_SHEETS = ['dog', 'pigeon', 'gull'] as const;
export const ITEM_CELLS = ['crate', 'sack', 'barrel', 'jar', 'water', 'fish'] as const;
export const ROWS = { down: 0, left: 1, right: 2, up: 3 } as const;
const SHEET_COUNT = PERSON_SHEETS.length + ANIMAL_SHEETS.length;
export const ATLAS_ROWS = SHEET_COUNT * 4 + 1;

/** Sheet of an agent: animals by archetype, people by palette (unknown -> first sheet). */
export function sheetIndex(kind: 'person' | 'animal', archetype: string, palette: string): number {
  if (kind === 'animal') {
    const a = ANIMAL_SHEETS.indexOf(archetype as (typeof ANIMAL_SHEETS)[number]);
    return PERSON_SHEETS.length + (a < 0 ? 0 : a);
  }
  const p = PERSON_SHEETS.indexOf(palette as (typeof PERSON_SHEETS)[number]);
  return p < 0 ? 0 : p;
}

/** Atlas cell (column, row) of a sheet frame / an item. */
export const frameCell = (sheet: number, row: number, col: number): [number, number] => [col, sheet * 4 + row];
export const itemCell = (item: string): [number, number] => [Math.max(0, ITEM_CELLS.indexOf(item as (typeof ITEM_CELLS)[number])), SHEET_COUNT * 4];

type Dir = 'down' | 'left' | 'right' | 'up';
const DIRS: Dir[] = ['down', 'left', 'right', 'up'];

/** Draw a small animal into a cell (x0, y0 = cell top-left), facing `dir`, walk frame `f` (0..3). */
function drawAnimal(p: Pix, x0: number, y0: number, kind: (typeof ANIMAL_SHEETS)[number], dir: Dir, f: number): void {
  const put = (x: number, y: number, c: RGB) => p.put(x0 + x, y0 + y, c);
  const rect = (x: number, y: number, w: number, h: number, c: RGB) => {
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) put(x + i, y + j, c);
  };
  const flip = dir === 'left';
  const side = dir === 'left' || dir === 'right';
  const step = f === 1 ? 1 : f === 3 ? -1 : 0;
  const mx = (x: number, w = 1) => (flip ? CELL_W - x - w : x);
  if (kind === 'dog') {
    const dk = hex('#3a2416');
    const md = hex('#7a4e2c');
    const lt = hex('#a8784a');
    if (side) {
      rect(mx(6, 12), 22, 12, 5, md); // body
      rect(mx(6, 12), 22, 12, 1, lt);
      rect(mx(16, 5), 18, 5, 5, md); // head
      put(mx(19), 19, dk); // eye
      rect(mx(20, 2), 21, 2, 1, dk); // nose
      rect(mx(4, 2), 20, 2, 2, md); // tail
      for (const [lx, o] of [[7, step], [15, -step]] as const) rect(mx(lx, 2), 27 + Math.max(0, o), 2, 5 - Math.max(0, o), dk);
    } else {
      rect(8, 21, 8, 7, md);
      rect(9, dir === 'down' ? 16 : 17, 6, 6, md); // head (in front / behind)
      if (dir === 'down') {
        put(10, 18, dk);
        put(13, 18, dk);
        rect(11, 20, 2, 1, dk);
      } else rect(11, 19, 2, 2, lt);
      rect(8, 28 + Math.max(0, step), 2, 4 - Math.max(0, step), dk);
      rect(14, 28 + Math.max(0, -step), 2, 4 - Math.max(0, -step), dk);
    }
    return;
  }
  const pigeon = kind === 'pigeon';
  const body = pigeon ? hex('#7d8188') : hex('#eceae4');
  const wing = pigeon ? hex('#5a5e66') : hex('#9aa0a8');
  const beak = pigeon ? hex('#3a3330') : hex('#d9a032');
  const leg = hex('#b0574a');
  const bob = f === 1 || f === 3 ? 1 : 0;
  const w = pigeon ? 6 : 8;
  const x = Math.round((CELL_W - w) / 2);
  rect(x, 26 + bob, w, 4, body);
  rect(side ? mx(x + 1, w - 3) : x + 1, 27 + bob, w - 3, 2, wing);
  if (side) {
    rect(mx(x + w - 2, 3), 23 + bob, 3, 3, body);
    put(mx(x + w + 1), 24 + bob, beak);
  } else {
    rect(x + (w >> 1) - 1, 23 + bob, 3, 3, body);
    if (dir === 'down') put(x + (w >> 1), 25 + bob, beak);
  }
  put(x + 1, 30 + bob, leg);
  put(x + w - 2, 30 + bob, leg);
  if (!bob) {
    put(x + 1, 31, leg);
    put(x + w - 2, 31, leg);
  }
}

/** Draw a carried item at the bottom centre of a cell. */
function drawItem(p: Pix, x0: number, y0: number, item: (typeof ITEM_CELLS)[number]): void {
  const rect = (x: number, y: number, w: number, h: number, c: RGB) => {
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) p.put(x0 + x + i, y0 + y + j, c);
  };
  const outline = hex('#1a120c');
  switch (item) {
    case 'crate':
      rect(6, 22, 12, 10, outline);
      rect(7, 23, 10, 8, hex('#9a6a3a'));
      rect(7, 26, 10, 1, hex('#6a4424'));
      rect(11, 23, 2, 8, hex('#6a4424'));
      break;
    case 'sack':
      rect(7, 23, 10, 9, outline);
      rect(8, 24, 8, 7, hex('#c9b48a'));
      rect(10, 22, 4, 2, hex('#8a7550'));
      break;
    case 'barrel':
      rect(7, 21, 10, 11, outline);
      rect(8, 22, 8, 9, hex('#8a5a32'));
      rect(8, 24, 8, 1, hex('#3a3a3a'));
      rect(8, 29, 8, 1, hex('#3a3a3a'));
      break;
    case 'jar':
      rect(9, 22, 6, 10, outline);
      rect(10, 23, 4, 8, hex('#b8663a'));
      rect(10, 22, 4, 1, hex('#e0a070'));
      break;
    case 'water':
      rect(8, 24, 8, 8, outline);
      rect(9, 25, 6, 6, hex('#6a6a70'));
      rect(9, 25, 6, 2, hex('#6ab0d8'));
      break;
    case 'fish':
      rect(6, 27, 12, 4, outline);
      rect(7, 28, 9, 2, hex('#a8b8c4'));
      rect(16, 27, 2, 4, hex('#7a8a96'));
      break;
  }
}

/** A real sheet packed into the atlas: one look of an archetype. */
export interface PackedSheet extends SheetMeta {
  /** file name without extension (`stevedore`, `stevedore-2`) */
  name: string;
  archetype: string;
  /** look number (1 = base sheet) */
  look: number;
  /** top-left of the sheet in the atlas (texels) */
  x0: number;
  y0: number;
  /** carried-item anchors, world units above the soles */
  head: number;
  hands: number;
}

/** Where a sprite cell lies in the atlas (texels, top-left origin) and how to place it. */
export interface CellRect {
  x: number;
  y: number;
  w: number;
  h: number;
  /** texels per world unit of this cell */
  tpu: number;
  /** transparent texels under the soles / from the left edge to the body anchor */
  baseline: number;
  anchorX: number;
}

const PLACEHOLDER_W = ATLAS_COLS * CELL_W;
const PLACEHOLDER_H = ATLAS_ROWS * CELL_H;
/** widest atlas row before the shelf packer starts a new row (texels) */
const ATLAS_MAX_W = 2048;

/** Atlas cell of a placeholder frame / item (cell coordinates from frameCell / itemCell). */
export function placeholderRect(cell: [number, number]): CellRect {
  return { x: cell[0] * CELL_W, y: cell[1] * CELL_H, w: CELL_W, h: CELL_H, tpu: 16, baseline: 0, anchorX: CELL_W / 2 };
}

/** Atlas cell of a frame of a real sheet. */
export function sheetRect(s: PackedSheet, col: number, row: number): CellRect {
  return { x: s.x0 + col * s.frameW, y: s.y0 + row * s.frameH, w: s.frameW, h: s.frameH, tpu: s.texelsPerUnit, baseline: s.baseline, anchorX: s.anchorX };
}

/** archetype -> its looks (sorted by look number) */
let looks = new Map<string, PackedSheet[]>();
let images: { img: CanvasImageSource; x0: number; y0: number }[] = [];
let atlasW = PLACEHOLDER_W;
let atlasH = PLACEHOLDER_H;
let loading: Promise<void> | null = null;
let generation = 0;
/** sheets loaded (for debug hooks / the look book) */
export function loadedSheets(): PackedSheet[] {
  return [...looks.values()].flat();
}

/** The sheet an agent of `archetype` with look seed `look` wears, or null (placeholder art). */
export function realSheet(archetype: string, look = 0): PackedSheet | null {
  const l = looks.get(archetype);
  return l && l.length ? l[pickLook(look, l.length)] : null;
}

/**
 * The sheet names to try: in the dev server the live folder listing (GET /__sprites/npc, so a new
 * sheet needs no restart); in a production build the index written by `npm run sprites:check`
 * (src/game/npcSheets.json), bundled.
 */
async function sheetNames(): Promise<string[] | null> {
  if (import.meta.hot) {
    try {
      const r = await fetch('/__sprites/npc', { cache: 'no-store' });
      if (r.ok) return ((await r.json()) as { sheets: string[] }).sheets;
    } catch {
      // the dev server is restarting: keep what is loaded (null) rather than dropping every sheet
      if (looks.size) return null;
    }
  }
  return (bundledIndex as { sheets: string[] }).sheets;
}

/**
 * Discover, load, validate and pack every NPC sheet (public/sprites/npc/<archetype>[-<n>].json +
 * image). Idempotent until reloadCrowdSheets(); never rejects: a missing, half-written or invalid
 * sheet is skipped with a console warning (its archetype keeps placeholder art).
 */
export function loadCrowdSheets(base = '/sprites/npc/'): Promise<void> {
  if (loading) return loading;
  const gen = ++generation;
  loading = (async () => {
    // code core + archetype files (src/content/npcs, registered by src/npc/defs/bundled.ts)
    const archetypes = npcArchetypes().map((a) => a.id);
    const found: { sheet: PackedSheet; img: HTMLImageElement }[] = [];
    const names = await sheetNames();
    if (!names) return;
    for (const name of names.sort()) {
      const id = parseNpcSheetName(name, archetypes);
      if (!id) {
        console.warn(`NPC sheet "${name}": not <archetype> or <archetype>-<n> of a known archetype; skipped`);
        continue;
      }
      try {
        const url = new URL(`${base}${name}.json`, location.href);
        const res = await fetch(url, { cache: 'no-store' });
        if (!res.ok || !(res.headers.get('content-type') ?? '').includes('json')) throw new Error(`${url.pathname} not found`);
        const raw = (await res.json()) as Record<string, unknown>;
        const meta = normalizeSheetMeta(raw, { frameW: 64, frameH: 76, cols: 9, rows: 4, texelsPerUnit: 32, fps: 10 });
        const img = new Image();
        // onload, not img.decode(): decode() can stay pending indefinitely in some tab states
        await new Promise<void>((ok, fail) => {
          const timer = setTimeout(() => fail(new Error('image load timed out')), 10000);
          img.onload = () => (clearTimeout(timer), ok());
          img.onerror = () => (clearTimeout(timer), fail(new Error(`${img.src} failed to load`)));
          img.src = new URL(typeof raw.image === 'string' ? raw.image : `${name}.png`, url).href + `?v=${gen}`;
        });
        if (img.naturalWidth !== meta.cols * meta.frameW || img.naturalHeight !== meta.rows * meta.frameH) throw new Error(`image is ${img.naturalWidth}x${img.naturalHeight}, metadata says ${meta.cols * meta.frameW}x${meta.rows * meta.frameH}`);
        // figure height from the idle frames (carried items sit on the head / at the hands)
        const c = document.createElement('canvas');
        c.width = img.naturalWidth;
        c.height = img.naturalHeight;
        const g = c.getContext('2d', { willReadFrequently: true })!;
        g.drawImage(img, 0, 0);
        const stats = measureSheetFrames(g.getImageData(0, 0, c.width, c.height).data, c.width, meta);
        const idle = new Set(Object.values(meta.idle));
        const fig = Math.max(1, ...stats.filter((f) => idle.has(f.col)).map((f) => f.height));
        const { head, hands } = carryAnchors(raw, fig, meta.texelsPerUnit);
        found.push({ sheet: { ...meta, name, archetype: id.archetype, look: id.look, x0: 0, y0: 0, head, hands }, img });
      } catch (e) {
        console.warn(`NPC sheet "${name}" skipped (${e instanceof Error ? e.message : String(e)}); its archetype keeps the next look or placeholder art`);
      }
    }
    if (gen !== generation) return;
    // shelf packing below the placeholder block (deterministic: sheets in name order)
    let x = 0;
    let y = PLACEHOLDER_H;
    let shelf = 0;
    let w = PLACEHOLDER_W;
    const imgs: typeof images = [];
    const next = new Map<string, PackedSheet[]>();
    for (const f of found) {
      const iw = f.img.naturalWidth;
      const ih = f.img.naturalHeight;
      if (x > 0 && x + iw > ATLAS_MAX_W) {
        x = 0;
        y += shelf;
        shelf = 0;
      }
      f.sheet.x0 = x;
      f.sheet.y0 = y;
      imgs.push({ img: f.img, x0: x, y0: y });
      x += iw;
      shelf = Math.max(shelf, ih);
      w = Math.max(w, x);
      const l = next.get(f.sheet.archetype) ?? [];
      l.push(f.sheet);
      next.set(f.sheet.archetype, l);
    }
    for (const l of next.values()) l.sort((a, b) => a.look - b.look);
    looks = next;
    images = imgs;
    atlasW = w;
    atlasH = y + shelf;
    if (cached) paint(cached);
  })();
  return loading;
}

/** Forget the loaded sheets and load the folder again (dev: a sheet was added / changed / removed). */
export function reloadCrowdSheets(): Promise<void> {
  loading = null;
  return loadCrowdSheets();
}

let cached: THREE.CanvasTexture | null = null;

/** Atlas size in texels (uv = texel / size). */
export function atlasSize(): { w: number; h: number } {
  return { w: atlasW, h: atlasH };
}

function paint(t: THREE.CanvasTexture): void {
  const c = t.image as HTMLCanvasElement;
  if (c.width !== atlasW || c.height !== atlasH) {
    // a new size: three needs a new texture upload of a different size
    const n = document.createElement('canvas');
    n.width = atlasW;
    n.height = atlasH;
    t.image = n;
    t.dispose();
  }
  const g = (t.image as HTMLCanvasElement).getContext('2d')!;
  g.clearRect(0, 0, atlasW, atlasH);
  g.drawImage(placeholderCanvas(), 0, 0);
  for (const im of images) g.drawImage(im.img, im.x0, im.y0);
  t.needsUpdate = true;
}

/** The crowd atlas (one texture, shared by every port; never disposed). */
export function crowdAtlas(): THREE.Texture {
  if (cached) return cached;
  const c = document.createElement('canvas');
  c.width = atlasW;
  c.height = atlasH;
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.magFilter = t.minFilter = THREE.NearestFilter;
  t.generateMipmaps = false;
  t.flipY = true;
  cached = t;
  paint(t);
  return t;
}

let placeholder: HTMLCanvasElement | null = null;
function placeholderCanvas(): HTMLCanvasElement {
  if (placeholder) return placeholder;
  const p = new Pix(PLACEHOLDER_W, PLACEHOLDER_H);
  PERSON_SHEETS.forEach((pal, s) => {
    const sheet = makeSailorSheet(pal);
    for (let y = 0; y < 4 * CELL_H; y++)
      for (let x = 0; x < 4 * CELL_W; x++) {
        const i = (y * sheet.w + x) * 4;
        const a = sheet.data[i + 3];
        if (a) p.set(x, s * 4 * CELL_H + y, [sheet.data[i], sheet.data[i + 1], sheet.data[i + 2]], a);
      }
  });
  ANIMAL_SHEETS.forEach((kind, k) => {
    const s = PERSON_SHEETS.length + k;
    DIRS.forEach((dir, r) => {
      for (let f = 0; f < 4; f++) drawAnimal(p, f * CELL_W, (s * 4 + ROWS[dir]) * CELL_H, kind, dir, f);
      void r;
    });
  });
  ITEM_CELLS.forEach((item, i) => drawItem(p, i * CELL_W, SHEET_COUNT * 4 * CELL_H, item));
  placeholder = p.toCanvas();
  return placeholder;
}
