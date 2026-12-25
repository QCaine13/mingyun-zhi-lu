// Part orientation and extent (prop definitions, format 1): the one definition of how `yaw`,
// `pitch` and `roll` turn a part, and of the local box each shape occupies. The part builder
// (src/port/build/propDef.ts) builds every element in the frame partAxes() returns, so the
// geometry checks (which measure built vertices) and anything static here agree. Pure.
//
// Coordinates are the placement's local frame: x = right, y = up, z = out (src/props/placement.ts).
// Order (intrinsic, about the part's own axes, pivot = the part's `at`, i.e. its shape origin):
//   1. yaw   (0/90/180/270) about up:          right = (cos, 0, -sin), out = (sin, 0, cos)
//   2. pitch (-90..90)      about the new right: out' = out*cos + up*sin   (positive lifts the out end)
//                                               up'  = up*cos  - out*sin
//   3. roll  (-180..180)    about the new out:   up'' = up'*cos + right*sin (positive leans the top toward right)
//                                               right' = right*cos - up'*sin
// Example: a jib along out is a box [0.14, 0.14, 1.6] with pitch 30; a treadwheel drum is a
// cylinder with roll 90 (its axis then runs along right from `at`).
import type { PropPart } from './types.ts';

export type Vec = [number, number, number];
export interface PartAxes {
  right: Vec;
  up: Vec;
  out: Vec;
}

const rad = (d: number) => (d * Math.PI) / 180;
/** cos / sin rounded so right angles are exact */
const cs = (d: number): [number, number] => [Math.round(Math.cos(rad(d)) * 1e12) / 1e12, Math.round(Math.sin(rad(d)) * 1e12) / 1e12];
const add = (a: Vec, b: Vec): Vec => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const mul = (a: Vec, k: number): Vec => [a[0] * k, a[1] * k, a[2] * k];

/** The part's axes in the placement's local frame after yaw, pitch and roll (see the header). */
export function partAxes(yaw = 0, pitch = 0, roll = 0): PartAxes {
  const [cy, sy] = cs(yaw);
  let right: Vec = [cy, 0, -sy];
  let out: Vec = [sy, 0, cy];
  let up: Vec = [0, 1, 0];
  const [cp, sp] = cs(pitch);
  [out, up] = [add(mul(out, cp), mul(up, sp)), add(mul(up, cp), mul(out, -sp))];
  const [cr, sr] = cs(roll);
  [up, right] = [add(mul(up, cr), mul(right, sr)), add(mul(right, cr), mul(up, -sr))];
  return { right, up, out };
}

/**
 * The shape's own box around its origin, in its own axes before orientation: x along right, y up,
 * z along out (box: [-w/2, 0, -d/2]..[w/2, h, d/2]; cylinder: radius around the axis, 0..height;
 * card / cloth: [-w/2, 0, 0]..[w/2, h, 0]; cross-card: both cards). Null for shapes without a
 * fixed extent (decal: on its surface; catenary / cards-along: along the span; sprite-stack: a
 * heap; emitter / light: points).
 */
export function shapeBox(part: PropPart): { min: Vec; max: Vec } | null {
  const sz = part.size ?? [0, 0, 0];
  switch (part.shape) {
    case 'box':
      return { min: [-sz[0] / 2, 0, -(sz[2] ?? sz[0]) / 2], max: [sz[0] / 2, sz[1], (sz[2] ?? sz[0]) / 2] };
    case 'cylinder': {
      const r = Math.max(part.radius ?? 0, part.topRadius ?? 0);
      const h = typeof part.height === 'number' ? part.height : 0;
      return { min: [-r, 0, -r], max: [r, h, r] };
    }
    case 'card':
    case 'cloth':
      return { min: [-sz[0] / 2, 0, 0], max: [sz[0] / 2, sz[1], 0] };
    case 'cross-card':
      return { min: [-sz[0] / 2, 0, -sz[0] / 2], max: [sz[0] / 2, sz[1], sz[0] / 2] };
    default:
      return null;
  }
}

/**
 * Axis-aligned bounds of a part in the placement's local frame (its `at`, yaw, pitch, roll and
 * shape box; `size` = the given one — atlas parts without one: pass the cell size in). Null for
 * shapes without a fixed extent (shapeBox).
 */
export function partBounds(part: PropPart): { min: Vec; max: Vec } | null {
  const b = shapeBox(part);
  if (!b) return null;
  const ax = partAxes(part.yaw ?? 0, part.pitch ?? 0, part.roll ?? 0);
  const at: Vec = part.at ?? [0, 0, 0];
  const min: Vec = [Infinity, Infinity, Infinity];
  const max: Vec = [-Infinity, -Infinity, -Infinity];
  for (const x of [b.min[0], b.max[0]])
    for (const y of [b.min[1], b.max[1]])
      for (const z of [b.min[2], b.max[2]]) {
        const p = add(at, add(add(mul(ax.right, x), mul(ax.up, y)), mul(ax.out, z)));
        for (let k = 0; k < 3; k++) {
          min[k] = Math.min(min[k], p[k]);
          max[k] = Math.max(max[k], p[k]);
        }
      }
  return { min, max };
}
