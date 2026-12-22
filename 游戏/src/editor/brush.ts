// Brush / rectangle / line geometry and the PortOps they produce (pure; unit-tested under node).
import type { CellType } from '../port/layout.ts';
import type { GroundEdit, PortOp, Rect } from '../port/ops.ts';

export type Cell = [number, number];

/** Square brush of `size` cells around (cx, cz); same anchoring as ops.ts line brushes. */
export function brushCells(cx: number, cz: number, size: number): Cell[] {
  const s = Math.max(1, Math.round(size));
  const lo = -Math.floor((s - 1) / 2);
  const out: Cell[] = [];
  for (let oz = lo; oz < lo + s; oz++) for (let ox = lo; ox < lo + s; ox++) out.push([cx + ox, cz + oz]);
  return out;
}

/** Rectangle spanned by two corner cells (inclusive), optionally grown by a brush size. */
export function rectFrom(a: Cell, b: Cell): Rect {
  const x = Math.min(a[0], b[0]);
  const z = Math.min(a[1], b[1]);
  return { x, z, w: Math.abs(a[0] - b[0]) + 1, d: Math.abs(a[1] - b[1]) + 1 };
}

/** Cells of a Bresenham line stamped with a square brush (mirrors ops.ts lineCells). */
export function lineCells(a: Cell, b: Cell, size: number): Cell[] {
  const out: Cell[] = [];
  let [x, z] = a;
  const dx = Math.abs(b[0] - a[0]);
  const dz = -Math.abs(b[1] - a[1]);
  const sx = a[0] < b[0] ? 1 : -1;
  const sz = a[1] < b[1] ? 1 : -1;
  let err = dx + dz;
  for (;;) {
    out.push(...brushCells(x, z, size));
    if (x === b[0] && z === b[1]) break;
    const e2 = 2 * err;
    if (e2 >= dz) {
      err += dz;
      x += sx;
    }
    if (e2 <= dx) {
      err += dx;
      z += sz;
    }
  }
  return uniqueCells(out);
}

export function uniqueCells(cells: Iterable<Cell>): Cell[] {
  const seen = new Set<string>();
  const out: Cell[] = [];
  for (const c of cells) {
    const k = `${c[0]},${c[1]}`;
    if (seen.has(k)) continue;
    seen.add(k);
    out.push(c);
  }
  return out;
}

/** Keep only cells inside a width x depth grid. */
export const clipCells = (cells: Cell[], width: number, depth: number): Cell[] => cells.filter(([x, z]) => x >= 0 && z >= 0 && x < width && z < depth);

export type ElevationMode = 'raise' | 'lower' | 'set';

/** Ground edit for the ground brush or the elevation brush. */
export function groundEdit(tool: 'ground', ground: CellType): GroundEdit;
export function groundEdit(tool: 'elevation', mode: ElevationMode, level?: number): GroundEdit;
export function groundEdit(tool: 'ground' | 'elevation', a: string, level = 0): GroundEdit {
  if (tool === 'ground') return { ground: a as CellType, skipOccupied: true };
  if (a === 'raise') return { levelDelta: 1 };
  if (a === 'lower') return { levelDelta: -1 };
  return { level };
}

export type StrokeShape = { kind: 'cells'; cells: Cell[] } | { kind: 'rect'; a: Cell; b: Cell } | { kind: 'line'; a: Cell; b: Cell; size: number };

/**
 * One paint op for a whole stroke. A freehand stroke lists every cell it touched once (so an
 * elevation brush raises each cell by exactly one level per stroke, however long you scrub).
 */
export function strokeOp(shape: StrokeShape, edit: GroundEdit): PortOp {
  switch (shape.kind) {
    case 'cells':
      return { op: 'paint', cells: uniqueCells(shape.cells), ...edit };
    case 'rect':
      return { op: 'paint', rect: rectFrom(shape.a, shape.b), ...edit };
    case 'line':
      return { op: 'paint', line: { x0: shape.a[0], z0: shape.a[1], x1: shape.b[0], z1: shape.b[1], width: Math.max(1, Math.round(shape.size)) }, ...edit };
  }
}

/** Cells a stroke shape covers (for the footprint preview). */
export function shapeCells(shape: StrokeShape): Cell[] {
  if (shape.kind === 'cells') return uniqueCells(shape.cells);
  if (shape.kind === 'line') return lineCells(shape.a, shape.b, shape.size);
  const r = rectFrom(shape.a, shape.b);
  const out: Cell[] = [];
  for (let z = r.z; z < r.z + r.d; z++) for (let x = r.x; x < r.x + r.w; x++) out.push([x, z]);
  return out;
}

/** Cells for a "run" of props from a to b along the dominant axis every `spacing` cells. */
export function runCells(a: Cell, b: Cell, spacing: number): Cell[] {
  const s = Math.max(1, Math.round(spacing));
  const dx = b[0] - a[0];
  const dz = b[1] - a[1];
  const alongX = Math.abs(dx) >= Math.abs(dz);
  const n = Math.floor(Math.abs(alongX ? dx : dz) / s);
  const dir = Math.sign(alongX ? dx : dz) || 1;
  const out: Cell[] = [];
  for (let i = 0; i <= n; i++) out.push(alongX ? [a[0] + dir * i * s, a[1]] : [a[0], a[1] + dir * i * s]);
  return out;
}
