// Sprite-sheet metadata: validation/normalisation of the JSON written by tools/sprites/convert_sheet.py
// (or by hand), frame -> UV math, cutout plane size and walk-cycle phase. Pure: plain-node importable
// (erasable TS, .ts imports, no three.js / DOM), unit-tested in tests/spriteSheet.test.ts.
import type { Facing } from './port/layout.ts';

export const SHEET_FACINGS: readonly Facing[] = ['down', 'left', 'right', 'up'];

/** Everything the engine needs to place and animate a sheet (texture excluded). */
export interface SheetMeta {
  cols: number;
  rows: number;
  /** frame size in texels */
  frameW: number;
  frameH: number;
  /** sheet row per screen facing */
  dirRows: Record<Facing, number>;
  /** walk-cycle columns per screen facing */
  walk: Record<Facing, number[]>;
  /** standing column per screen facing */
  idle: Record<Facing, number>;
  /** time-based walk speed (frames/s) per screen facing, used when `stride` is null */
  fps: Record<Facing, number>;
  /** world units walked per pass through the walk list (per facing); null = time-based (fps) */
  stride: Record<Facing, number> | null;
  /** texel density of the sprite: plane size = frame / texelsPerUnit */
  texelsPerUnit: number;
  /** texels between the bottom of the frame and the soles (transparent gutter) */
  baseline: number;
  /** texels from the frame's left edge to the body anchor (placed on the character's position) */
  anchorX: number;
}

export class SheetMetaError extends Error {
  readonly problems: string[];
  constructor(problems: string[]) {
    super(`invalid sprite sheet metadata: ${problems.join('; ')}`);
    this.problems = problems;
  }
}

export interface SheetDefaults {
  frameW: number;
  frameH: number;
  cols: number;
  rows: number;
  texelsPerUnit: number;
  fps: number;
}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const isInt = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v);
const isPos = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v > 0;

/**
 * Validates raw sheet JSON and fills defaults. Accepted fields (all optional except where a default
 * cannot be derived): frameWidth, frameHeight, columns, rows, directions {facing: row},
 * walk (number[] or {facing: number[]}), idle (number or {facing: number}), fps (number or {facing: number}),
 * stride (number or {facing: number}; world units per walk list), texelsPerUnit or worldHeight
 * (world height of the whole frame; texelsPerUnit wins if both), baseline, anchorX.
 * Throws SheetMetaError listing every problem.
 */
export function normalizeSheetMeta(raw: unknown, d: SheetDefaults): SheetMeta {
  const p: string[] = [];
  if (!isObj(raw)) throw new SheetMetaError(['not an object']);
  const num = (k: string, def: number, check: (v: unknown) => boolean, what: string): number => {
    const v = raw[k];
    if (v === undefined) return def;
    if (!check(v)) {
      p.push(`${k} must be ${what}`);
      return def;
    }
    return v as number;
  };
  const posInt = (v: unknown) => isInt(v) && v > 0;
  const frameW = num('frameWidth', d.frameW, posInt, 'a positive integer');
  const frameH = num('frameHeight', d.frameH, posInt, 'a positive integer');
  const cols = num('columns', d.cols, posInt, 'a positive integer');
  const rows = num('rows', d.rows, posInt, 'a positive integer');
  let texelsPerUnit = d.texelsPerUnit;
  if (raw.texelsPerUnit !== undefined) texelsPerUnit = num('texelsPerUnit', d.texelsPerUnit, isPos, 'a positive number');
  else if (raw.worldHeight !== undefined) texelsPerUnit = frameH / num('worldHeight', frameH / d.texelsPerUnit, isPos, 'a positive number');
  const baseline = num('baseline', 0, (v) => isInt(v) && v >= 0 && v < frameH, `an integer in [0, frameHeight)`);
  const anchorX = num('anchorX', frameW / 2, (v) => typeof v === 'number' && v >= 0 && v <= frameW, `a number in [0, frameWidth]`);

  const col = (v: unknown) => isInt(v) && v >= 0 && v < cols;
  const perFacing = <T>(key: string, def: Record<Facing, T>, ok: (v: unknown) => boolean, what: string): Record<Facing, T> => {
    const v = raw[key];
    if (v === undefined) return def;
    if (!isObj(v)) {
      if (ok(v)) return { down: v as T, left: v as T, right: v as T, up: v as T };
      p.push(`${key} must be ${what} or a {facing: ${what}} map`);
      return def;
    }
    const out = { ...def };
    for (const [f, x] of Object.entries(v)) {
      if (!SHEET_FACINGS.includes(f as Facing)) p.push(`${key}.${f}: unknown facing`);
      else if (!ok(x)) p.push(`${key}.${f} must be ${what}`);
      else out[f as Facing] = x as T;
    }
    return out;
  };

  const defRows: Record<Facing, number> = { down: 0, left: 1, right: 2, up: 3 };
  if (raw.directions !== undefined && !isObj(raw.directions)) p.push('directions must be a {facing: row} map');
  const row = (v: unknown) => isInt(v) && v >= 0 && v < rows;
  const dirRows = isObj(raw.directions) ? perFacing<number>('directions', defRows, row, `a row in [0, ${rows})`) : { ...defRows };
  if (raw.directions === undefined) for (const f of SHEET_FACINGS) dirRows[f] = Math.min(dirRows[f], rows - 1);

  const allCols = Array.from({ length: cols }, (_, i) => i);
  const walkOk = (v: unknown) => Array.isArray(v) && v.length > 0 && v.every(col);
  const walk = perFacing<number[]>('walk', { down: allCols, left: allCols, right: allCols, up: allCols }, walkOk, `a non-empty list of columns in [0, ${cols})`);
  const idle = raw.idle === null ? { down: 0, left: 0, right: 0, up: 0 } : perFacing<number>('idle', { down: 0, left: 0, right: 0, up: 0 }, col, `a column in [0, ${cols})`);
  const fps = perFacing<number>('fps', { down: d.fps, left: d.fps, right: d.fps, up: d.fps }, isPos, 'a positive number');
  const stride = raw.stride === undefined || raw.stride === null ? null : perFacing<number>('stride', { down: 0, left: 0, right: 0, up: 0 }, isPos, 'a positive number');
  if (stride && SHEET_FACINGS.some((f) => !(stride[f] > 0))) p.push('stride must be given for every facing');

  if (p.length) throw new SheetMetaError(p);
  return { cols, rows, frameW, frameH, dirRows, walk, idle, fps, stride, texelsPerUnit, baseline, anchorX };
}

/** Texture offset/repeat showing cell (col, row); row 0 is the top of the image (flipY textures). */
export function frameUV(col: number, row: number, cols: number, rows: number): { offsetX: number; offsetY: number; repeatX: number; repeatY: number } {
  return { offsetX: col / cols, offsetY: 1 - (row + 1) / rows, repeatX: 1 / cols, repeatY: 1 / rows };
}

/**
 * The cutout plane in world units, relative to the character's position (feet on the ground):
 * spans x in [left, left + width], y in [bottom, bottom + height].
 */
export function planeRect(m: Pick<SheetMeta, 'frameW' | 'frameH' | 'texelsPerUnit' | 'baseline' | 'anchorX'>): { width: number; height: number; left: number; bottom: number } {
  const t = m.texelsPerUnit;
  return { width: m.frameW / t, height: m.frameH / t, left: -m.anchorX / t, bottom: -m.baseline / t };
}

/** World height of the figure (soles to the top of the frame minus the gutter). */
export function figureTop(m: Pick<SheetMeta, 'frameH' | 'texelsPerUnit' | 'baseline'>): number {
  return (m.frameH - m.baseline) / m.texelsPerUnit;
}

/**
 * Advance the walk phase (0..1 = one pass through the facing's walk list). Distance-driven when the
 * sheet has a stride (no foot sliding at any speed), else time-driven at fps.
 */
export function advanceWalkPhase(m: Pick<SheetMeta, 'walk' | 'fps' | 'stride'>, facing: Facing, phase: number, dt: number, distance: number): number {
  const inc = m.stride ? distance / m.stride[facing] : (dt * m.fps[facing]) / m.walk[facing].length;
  const p = phase + inc;
  return p - Math.floor(p);
}

/** The column to show: the idle column when standing, else the walk frame at `phase`. */
export function walkColumn(m: Pick<SheetMeta, 'walk' | 'idle'>, facing: Facing, moving: boolean, phase: number): number {
  if (!moving) return m.idle[facing];
  const w = m.walk[facing];
  return w[Math.min(w.length - 1, Math.floor(phase * w.length))];
}

/** Sprite ids usable in a URL (`?hero=`): letters, digits, '-', '_'. */
export function validSpriteName(s: string): boolean {
  return /^[A-Za-z0-9_-]{1,64}$/.test(s);
}

// ---------------------------------------------------------------------------------- NPC sheets
// Real NPC sheets live in public/sprites/npc/<name>.{json,png}. <name> is an archetype id
// (NPC_ARCHETYPES) for its base look or <archetype>-<n> (n >= 2) for another look of it. Every
// sheet uses the hero's format (SheetMeta); the cell size is whatever the sheet declares (people
// 64x76, animals smaller) - nothing assumes a particular cell.

/** `stevedore` -> {archetype: 'stevedore', look: 1}; `stevedore-2` -> look 2; null if not a sheet name of a known archetype. */
export function parseNpcSheetName(name: string, archetypes: readonly string[]): { archetype: string; look: number } | null {
  if (archetypes.includes(name)) return { archetype: name, look: 1 };
  const m = /^(.+)-(\d+)$/.exec(name);
  if (!m) return null;
  const n = Number(m[2]);
  if (!archetypes.includes(m[1]) || !Number.isInteger(n) || n < 2 || n > 99) return null;
  return { archetype: m[1], look: n };
}

/**
 * Which of an archetype's looks an agent wears: a stable function of its look seed and the number
 * of looks (looks sorted by look number). Adding a look re-deals the looks of that archetype only.
 */
export function pickLook(look: number, count: number): number {
  return count <= 1 ? 0 : ((look >>> 8) % count + count) % count;
}

/** Sane figure heights (world units, soles to the top of the head) per archetype; people by default. */
export const FIGURE_HEIGHT_RANGE: Record<string, readonly [number, number]> = {
  person: [1.5, 2.3],
  child: [1.2, 1.8],
  dog: [0.45, 0.85],
  pigeon: [0.2, 0.4],
  gull: [0.28, 0.55],
};
export const figureRange = (archetype: string): readonly [number, number] => FIGURE_HEIGHT_RANGE[archetype] ?? FIGURE_HEIGHT_RANGE.person;

export interface FrameStats {
  col: number;
  row: number;
  /** opaque texels */
  opaque: number;
  /** texels with 0 < alpha < 255 */
  semi: number;
  /** texel rows from the bottom of the cell to the lowest opaque texel (-1: empty frame) */
  sole: number;
  /** figure height in texels (lowest to highest opaque row, inclusive; 0: empty) */
  height: number;
}

/** Per-frame alpha statistics of an RGBA sheet image laid out as meta.cols x meta.rows cells. */
export function measureSheetFrames(px: ArrayLike<number>, w: number, m: Pick<SheetMeta, 'cols' | 'rows' | 'frameW' | 'frameH'>): FrameStats[] {
  const out: FrameStats[] = [];
  for (let row = 0; row < m.rows; row++)
    for (let col = 0; col < m.cols; col++) {
      let opaque = 0;
      let semi = 0;
      let top = -1;
      let bottom = -1;
      for (let y = 0; y < m.frameH; y++)
        for (let x = 0; x < m.frameW; x++) {
          const a = px[((row * m.frameH + y) * w + col * m.frameW + x) * 4 + 3];
          if (a > 0 && a < 255) semi++;
          if (a > 0) {
            opaque++;
            if (top < 0) top = y;
            bottom = y;
          }
        }
      out.push({ col, row, opaque, semi, sole: bottom < 0 ? -1 : m.frameH - 1 - bottom, height: bottom < 0 ? 0 : bottom - top + 1 });
    }
  return out;
}

/**
 * Where carried items go, in world units above the soles: on the head and at the hands. From the
 * sheet's optional `anchors: {head, hands}` (texels above the soles), else from the measured figure
 * height (the tallest idle frame): head = figure top, hands = 55% of it.
 */
export function carryAnchors(raw: unknown, figureTexels: number, texelsPerUnit: number): { head: number; hands: number } {
  const a = raw && typeof raw === 'object' ? (raw as { anchors?: { head?: unknown; hands?: unknown } }).anchors : undefined;
  const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : null);
  const head = (num(a?.head) ?? figureTexels) / texelsPerUnit;
  const hands = (num(a?.hands) ?? figureTexels * 0.55) / texelsPerUnit;
  return { head, hands };
}
