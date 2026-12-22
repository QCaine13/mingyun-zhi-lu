// Draws the plain-number pieces of a kit's *Shape.ts (port/shapes.ts): boxes, drums, cones and domes,
// each in the surface its role names. heights.ts measures the same list. Dressing (cornices, clocks,
// windows on a tower) is the kit's own business: draw it after this, on the same numbers.
import type { Mass } from '../shapes';
import { type Geo, type V3, box } from '../kit';
import { surf } from './common';
import { disc, dome } from './geom';
import type { BCtx, Surface } from './types';

/** round piece with a different radius at top and foot; r1 = 0 is a cone */
export function frustum(g: Geo, m: { x: number; z: number; r0: number; r1: number; y0: number; y1: number; seg: number }): void {
  const rot = Math.PI / m.seg;
  for (let i = 0; i < m.seg; i++) {
    const a = [(i / m.seg) * Math.PI * 2 + rot, ((i + 1) / m.seg) * Math.PI * 2 + rot], am = (a[0] + a[1]) / 2;
    const P = (k: number, r: number, y: number): V3 => [m.x + Math.cos(a[k]) * r, y, m.z + Math.sin(a[k]) * r];
    const u = (2 * Math.PI * Math.max(m.r0, m.r1)) / m.seg, f: V3 = [Math.cos(am), (m.r0 - m.r1) / Math.max(0.01, m.y1 - m.y0), Math.sin(am)];
    if (m.r1 > 0) g.quad(P(0, m.r0, m.y0), P(1, m.r0, m.y0), P(1, m.r1, m.y1), P(0, m.r1, m.y1), [[u * i, m.y0], [u * (i + 1), m.y0], [u * (i + 1), m.y1], [u * i, m.y1]], f, [0.82, 0.82, 1, 1]);
    else g.tri(P(0, m.r0, m.y0), P(1, m.r0, m.y0), P(0, 0, m.y1), [[u * i, m.y0], [u * (i + 1), m.y0], [u * (i + 0.5), m.y1]], f, 0.95);
  }
  if (m.r1 > 0) disc(g, m.x, m.z, m.y1, m.r1, m.seg, rot);
  if (m.r1 > m.r0) disc(g, m.x, m.z, m.y0, m.r1, m.seg, rot, true);
}

/** every piece in its role's surface; keeps `c.roofTop` up to date */
export function drawMasses(c: BCtx, list: readonly Mass[], roles: Record<string, Surface>): void {
  for (const m of list) {
    const g = surf(c, roles[m.role] ?? c.wall);
    if (m.t === 'box') {
      box(g, [m.x0, m.y0, m.z0], [m.x1, m.y1, m.z1], { v0: c.base, shadeBottom: 0.9 });
      c.roofTop = Math.max(c.roofTop, m.y1);
    } else if (m.t === 'drum') {
      frustum(g, m);
      c.roofTop = Math.max(c.roofTop, m.y1);
    } else c.roofTop = Math.max(c.roofTop, dome(g, m.x, m.z, m.y0, m.r, m.point, m.segs, m.rings));
  }
}
