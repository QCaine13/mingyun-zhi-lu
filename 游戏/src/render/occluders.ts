// Which occluders stand between the camera and the hero, and their eased fade weights.
// Plain-node importable: erasable TS only, no three.js / DOM (unit-tested with node --test).
//
// Every building / prop / tree of a port is one occluder with an id (1..n; 0 = ground, never fades)
// and a world AABB (6 floats per id in `boxes`, id i at offset 6*i: minX minY minZ maxX maxY maxZ).
// Each frame, rays from the camera to a few points on the hero sprite are tested against the boxes;
// an occluder whose box any ray crosses before it reaches the hero is "in the way" (target 1), once
// the hero is lost from view at all (coreSamples). People are not occluders: they never fade.
// The weights ease toward their targets in fixed time, and the shader only cuts the part of an
// occluder that is in front of the hero and near him on screen (src/render/occlusion.ts).

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

/** Hero as a camera-facing sprite: feet at (x, y, z), `height` tall, `width` wide along `right`. */
export interface HeroShape {
  x: number;
  y: number;
  z: number;
  width: number;
  height: number;
}

export interface SelectOptions {
  /** occluders whose top is below feet + this never count (a crate at his feet need not fade) */
  minTop: number;
  /** a ray stops this far (world units) short of its hero point, so walls he touches don't count */
  endGap: number;
}

export const DEFAULT_SELECT: SelectOptions = { minTop: 0.8, endGap: 0.35 };

/** Fade-in / fade-out durations in seconds. */
export const FADE_IN = 0.2;
export const FADE_OUT = 0.28;

/**
 * Points on the hero the rays aim at: a column at the sprite centre (ankles to the top of the head)
 * plus the left/right edges at mid-height. `right` = camera right on the ground (unit, y = 0).
 */
export function heroSamples(h: HeroShape, right: { x: number; z: number }): Vec3[] {
  const out: Vec3[] = [];
  for (const f of [0.08, 0.3, 0.55, 0.8, 0.97]) out.push({ x: h.x, y: h.y + h.height * f, z: h.z });
  const s = h.width * 0.4;
  for (const sgn of [-1, 1]) for (const f of [0.35, 0.7]) out.push({ x: h.x + right.x * s * sgn, y: h.y + h.height * f, z: h.z + right.z * s * sgn });
  return out;
}

/**
 * Is he lost from view? The points that decide it: the midline from the waist up. Hidden feet, or a
 * corner across one shoulder, still leave a figure the player can follow, so nothing opens for them.
 */
export function coreSamples(h: HeroShape): Vec3[] {
  return [0.55, 0.8, 0.97].map((f) => ({ x: h.x, y: h.y + h.height * f, z: h.z }));
}

/**
 * Does the segment o + t*(p - o), t in [0, tMax], cross the box (slab test)? `b` = 6 floats at `off`.
 */
export function segmentHitsBox(o: Vec3, p: Vec3, tMax: number, b: ArrayLike<number>, off = 0): boolean {
  let t0 = 0;
  let t1 = tMax;
  const d = [p.x - o.x, p.y - o.y, p.z - o.z];
  const oo = [o.x, o.y, o.z];
  for (let a = 0; a < 3; a++) {
    const lo = b[off + a];
    const hi = b[off + 3 + a];
    if (Math.abs(d[a]) < 1e-12) {
      if (oo[a] < lo || oo[a] > hi) return false;
      continue;
    }
    let ta = (lo - oo[a]) / d[a];
    let tb = (hi - oo[a]) / d[a];
    if (ta > tb) [ta, tb] = [tb, ta];
    if (ta > t0) t0 = ta;
    if (tb < t1) t1 = tb;
    if (t0 > t1) return false;
  }
  return true;
}

/**
 * Marks in `target` (index = occluder id) every occluder that hides part of the hero from `eye`:
 * 1 = in the way, 0 = not. Ids 0 and those whose box top is below the hero's feet + minTop are
 * never marked. `accumulate`: keep earlier marks (union of several views). Returns the number
 * newly marked.
 */
export function selectOccluders(
  boxes: ArrayLike<number>,
  count: number,
  eye: Vec3,
  samples: readonly Vec3[],
  feetY: number,
  target: Uint8Array,
  opt: SelectOptions = DEFAULT_SELECT,
  skipId = 0,
  accumulate = false,
): number {
  if (!accumulate) target.fill(0);
  let n = 0;
  // the segments' overall bounds, to skip boxes quickly
  let mnx = eye.x;
  let mny = eye.y;
  let mnz = eye.z;
  let mxx = eye.x;
  let mxy = eye.y;
  let mxz = eye.z;
  for (const s of samples) {
    mnx = Math.min(mnx, s.x);
    mny = Math.min(mny, s.y);
    mnz = Math.min(mnz, s.z);
    mxx = Math.max(mxx, s.x);
    mxy = Math.max(mxy, s.y);
    mxz = Math.max(mxz, s.z);
  }
  const tEnd = samples.map((s) => {
    const len = Math.hypot(s.x - eye.x, s.y - eye.y, s.z - eye.z);
    return len > 0 ? Math.max(0, 1 - opt.endGap / len) : 0;
  });
  for (let id = 1; id < count; id++) {
    if (id === skipId || target[id]) continue;
    const o = id * 6;
    if (boxes[o + 4] < feetY + opt.minTop) continue;
    if (boxes[o] > mxx || boxes[o + 3] < mnx || boxes[o + 1] > mxy || boxes[o + 4] < mny || boxes[o + 2] > mxz || boxes[o + 5] < mnz) continue;
    for (let i = 0; i < samples.length; i++) {
      if (segmentHitsBox(eye, samples[i], tEnd[i], boxes, o)) {
        target[id] = 1;
        n++;
        break;
      }
    }
  }
  return n;
}

/**
 * Does the terrain hide part of the hero? Marches every camera->sample ray (from the hero end back
 * toward the camera, `step` units at a time, up to `reach` units) and reports whether the ground
 * rises above the ray anywhere before it reaches the sample (minus `endGap`). `height(x, z)` = ground
 * height at a point.
 */
export function terrainBlocks(height: (x: number, z: number) => number, eye: Vec3, samples: readonly Vec3[], endGap: number, step = 0.2, reach = 24): boolean {
  for (const s of samples) {
    const dx = eye.x - s.x;
    const dy = eye.y - s.y;
    const dz = eye.z - s.z;
    const len = Math.hypot(dx, dy, dz);
    if (len <= endGap) continue;
    const end = Math.min(len, reach);
    for (let d = endGap; d <= end; d += step) {
      const t = d / len;
      const y = s.y + dy * t;
      if (height(s.x + dx * t, s.z + dz * t) > y + 0.02) return true;
    }
  }
  return false;
}

/**
 * Eases every weight toward its target (linear, FADE_IN up / FADE_OUT down; dt = Infinity snaps).
 * Returns true if anything changed.
 */
export function stepFades(fade: Float32Array, target: Uint8Array, dt: number, fadeIn = FADE_IN, fadeOut = FADE_OUT): boolean {
  let changed = false;
  const up = dt / fadeIn;
  const down = dt / fadeOut;
  for (let i = 0; i < fade.length; i++) {
    const f = fade[i];
    const t = target[i];
    if (f === t) continue;
    const v = t > f ? Math.min(t, f + up) : Math.max(t, f - down);
    if (v !== f) {
      fade[i] = v;
      changed = true;
    }
  }
  return changed;
}
