// Modular kit: low-level geometry builders that every port piece is assembled from.
// All UVs are in world units (textures carry repeat = 16/texels), so texel density is
// identical on every surface regardless of a piece's size. Decals use 0..1 UVs and are
// sized from their texel dimensions / 16.
import * as THREE from 'three';
import { TEXELS_PER_UNIT } from '../art/density.ts';

export type V3 = readonly [number, number, number];
export type UV = readonly [number, number];

const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const norm = (a: V3): V3 => {
  const l = Math.hypot(a[0], a[1], a[2]) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};

/**
 * Occluder bookkeeping shared by a Kit's builders: the id stamped on every vertex emitted while it
 * is set (0 = not an occluder: ground, stairs) and each id's world AABB.
 */
export class OccluderIds {
  /** id stamped on new vertices */
  current = 0;
  /** next id to hand out (ids start at 1) */
  next = 1;
  /** 6 floats per id (minX minY minZ maxX maxY maxZ); id 0 unused */
  boxes: number[] = [0, 0, 0, 0, 0, 0];

  /** Runs `fn` with a fresh occluder id (nested calls get their own ids) and returns that id. */
  scope(fn: () => void): number {
    const id = this.next++;
    this.boxes.push(Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity);
    const prev = this.current;
    this.current = id;
    try {
      fn();
    } finally {
      this.current = prev;
    }
    return id;
  }

  grow(p: V3): void {
    const o = this.current * 6;
    const b = this.boxes;
    if (p[0] < b[o]) b[o] = p[0];
    if (p[1] < b[o + 1]) b[o + 1] = p[1];
    if (p[2] < b[o + 2]) b[o + 2] = p[2];
    if (p[0] > b[o + 3]) b[o + 3] = p[0];
    if (p[1] > b[o + 4]) b[o + 4] = p[1];
    if (p[2] > b[o + 5]) b[o + 5] = p[2];
  }

  /** Grow id's box to contain the cube of half-size r around p (animated parts: their reach). */
  growAround(id: number, p: V3, r: number): void {
    if (!id) return;
    const prev = this.current;
    this.current = id;
    this.grow([p[0] - r, p[1] - r, p[2] - r]);
    this.grow([p[0] + r, p[1] + r, p[2] + r]);
    this.current = prev;
  }

  /** Boxes as a Float32Array; ids that never received a vertex keep an inverted box no ray can hit. */
  packed(): Float32Array {
    const out = new Float32Array(this.boxes.length);
    for (let i = 0; i < this.boxes.length; i++) out[i] = Math.max(-1e9, Math.min(1e9, this.boxes[i]));
    return out;
  }
}

// =====================================================================================================
// ANIMATED PARTS (G3) - how to make a piece of kit geometry move
//
//   kit.animated(motion, () => { ...emit geometry with P.K(...) / kit.get(...) as usual... });
//
// Everything emitted inside the callback moves with `motion`; everything else stays static. The
// animated geometry is still merged with all other animated geometry of the same material (one
// extra draw call per material that has any animated part - never per prop), and the motion is
// computed in the vertex shader from the port's simulation clock (simTime) and wind, so it is
// deterministic (same simTime = same pose) and costs no CPU per frame. The sun shadow and the
// lantern shadows use the same displacement. Rules:
//  - get your Geo (P.K / c.K / kit.get) INSIDE the callback: a Geo fetched before it is static;
//  - animated scopes do not nest (throws);
//  - `amplitude` is the largest distance (world units) any vertex of the part moves. Every vertex's
//    occluder box (the play-mode cut-away) and the mesh bounds grow by it, so keep it honest and small;
//  - the phase is derived from the pivot's world position (neighbours do not swing in step);
//  - `followsWind`: the amplitude scales with the port's wind strength (0.35..1) and the motion
//    travels across the port along the wind direction (gusts), see PortView.setWind.
//
// Motion kinds (one example each):
//  sway - rigid swing about a horizontal axis through `pivot` (hanging signs, lanterns on chains,
//    bird cages). The vertex farthest from the axis moves at most `amplitude`.
//      kit.animated({ kind: 'sway', pivot: [x, yTop, z], axis: [1, 0, 0], amplitude: 0.06, frequency: 0.35, followsWind: true },
//        () => adecal(c.K('ornament'), centre, normal, 'sign.tavern'));
//  flutter - a travelling wave along a cloth fixed at one edge (flags, laundry, awning fringes).
//    `along` points from the fixed edge to the free edge; `normal` is the direction the cloth moves
//    (normally its plane's normal). The fixed edge (through `pivot`) does not move; the free edge
//    moves at most `amplitude`.
//      kit.animated({ kind: 'flutter', pivot: [poleX, y, z], along: [1, 0, 0], normal: [0, 0, 1], amplitude: 0.12, frequency: 0.9, followsWind: true },
//        () => { adecal(K('ornament'), c, [0, 0, 1], 'flag.ib'); adecal(K('ornament'), c, [0, 0, -1], 'flag.ib', true); });
//  rotate - continuous turning about `axis` through `pivot`, `frequency` in turns per second
//    (treadwheel cranes, windlasses, windmill sails). amplitude = the part's radius (automatic).
//      kit.animated({ kind: 'rotate', pivot: hub, axis: [0, 0, 1], frequency: 0.05 }, () => wheel(K('timber')));
//  bob - rigid up-and-down (or along `axis`) motion (floating barrels, buoys).
//      kit.animated({ kind: 'bob', pivot: [x, 0, z], amplitude: 0.05, frequency: 0.4 }, () => cylinder(K('barrelSide'), K('barrelLid'), ...));
//  flipbook - no displacement: the card's map shows frame floor(simTime * fps + phase) mod frames of a
//    horizontal strip atlas whose UVs, as emitted, cover frame 0 (fire, splashes). Needs a material
//    whose texture is such a strip.
//      kit.animated({ kind: 'flipbook', pivot: [x, y, z], frames: 4, fps: 8 }, () => card(K('flameStrip'), ...));
// =====================================================================================================

export type Motion =
  | { kind: 'sway'; pivot: V3; axis: V3; amplitude: number; frequency: number; followsWind?: boolean }
  | { kind: 'flutter'; pivot: V3; along: V3; normal: V3; amplitude: number; frequency: number; followsWind?: boolean }
  | { kind: 'rotate'; pivot: V3; axis: V3; frequency: number }
  | { kind: 'bob'; pivot: V3; axis?: V3; amplitude: number; frequency: number; followsWind?: boolean }
  | { kind: 'flipbook'; pivot: V3; frames: number; fps: number };

/** Shader codes of the motion kinds (animParams.x; + ANIM_WIND when it follows the wind). */
export const ANIM_CODE = { sway: 1, flutter: 2, rotate: 3, bob: 4, flipbook: 5 } as const;
export const ANIM_WIND = 16;
/** builder keys of animated geometry: `<material><ANIM_SUFFIX>` */
export const ANIM_SUFFIX = '~anim';

/** Phase (radians) from a world position: deterministic, independent of build order. */
export function animPhase(p: V3): number {
  const h = Math.sin(p[0] * 12.9898 + p[1] * 78.233 + p[2] * 37.719) * 43758.5453;
  return (h - Math.floor(h)) * Math.PI * 2;
}

/** The motion of the animated scope being emitted. */
interface AnimScope {
  motion: Motion;
  pivot: V3;
  axis: V3;
  code: number;
  frequency: number;
  phase: number;
  /** [builder, first vertex index] of every builder this scope wrote to */
  spans: [GeoBuilder, number][];
}

/** A particle emitter (see src/render/particles.ts). */
export interface Emitter {
  at: V3;
  kind: 'smoke' | 'steam' | 'sparks';
  /** particles per second */
  rate: number;
}

/** Accumulates non-indexed triangles (position/normal/uv/color, + occluder id) for one material. */
export class GeoBuilder {
  private pos: number[] = [];
  private nrm: number[] = [];
  private uvs: number[] = [];
  private col: number[] = [];
  private occ: number[] = [];
  private anyOcc = false;
  /** animated builders only: per-vertex pivot, axis, params (code, amplitude/angle, frequency, phase), weight */
  private aPivot: number[] = [];
  private aAxis: number[] = [];
  private aParams: number[] = [];
  private aWeight: number[] = [];
  /** largest displacement of any animated vertex (bounding sphere growth) */
  private maxDisp = 0;

  private ids: OccluderIds | null;
  private anim: { current: AnimScope | null } | null;
  constructor(ids: OccluderIds | null = null, anim: { current: AnimScope | null } | null = null) {
    this.ids = ids;
    this.anim = anim;
  }
  /** RGB multiplier applied to the vertex colour of everything added while set (limewash tints etc.) */
  tint: readonly [number, number, number] = [1, 1, 1];

  get triangles() {
    return this.pos.length / 9;
  }

  /**
   * Quad a-b-c-d (any winding). `facing` is the intended outward direction; winding is
   * fixed up so the front face points that way. `shade` = per-corner vertex colour (AO).
   */
  quad(a: V3, b: V3, c: V3, d: V3, uv: readonly [UV, UV, UV, UV], facing: V3, shade: readonly [number, number, number, number] = [1, 1, 1, 1]): void {
    // diagonals: robust when two corners coincide (pointed hull ends, apexes); facing as last resort
    let n = cross(sub(c, a), sub(d, b));
    n = Math.hypot(n[0], n[1], n[2]) > 1e-12 ? norm(n) : norm(facing);
    let P = [a, b, c, d];
    let U = [...uv];
    let S = [...shade];
    if (dot(n, facing) < 0) {
      P = [a, d, c, b];
      U = [uv[0], uv[3], uv[2], uv[1]];
      S = [shade[0], shade[3], shade[2], shade[1]];
      n = [-n[0], -n[1], -n[2]];
    }
    for (const i of [0, 1, 2, 0, 2, 3]) this.vert(P[i], n, U[i], S[i]);
  }

  tri(a: V3, b: V3, c: V3, uv: readonly [UV, UV, UV], facing: V3, shade = 1): void {
    let n = cross(sub(b, a), sub(c, a));
    n = Math.hypot(n[0], n[1], n[2]) > 1e-12 ? norm(n) : norm(facing);
    if (dot(n, facing) < 0) {
      [b, c] = [c, b];
      uv = [uv[0], uv[2], uv[1]];
      n = [-n[0], -n[1], -n[2]];
    }
    this.vert(a, n, uv[0], shade);
    this.vert(b, n, uv[1], shade);
    this.vert(c, n, uv[2], shade);
  }

  vert(p: V3, n: V3, uv: UV, s: number): void {
    this.pos.push(p[0], p[1], p[2]);
    this.nrm.push(n[0], n[1], n[2]);
    this.uvs.push(uv[0], uv[1]);
    const t = this.tint;
    this.col.push(s * t[0], s * t[1], s * t[2]);
    const id = this.ids?.current ?? 0;
    this.occ.push(id);
    if (id) {
      this.anyOcc = true;
      this.ids!.grow(p);
    }
    if (this.anim) {
      const a = this.anim.current;
      if (!a) throw new Error('animated geometry emitted outside kit.animated()');
      if (!a.spans.some(([b]) => b === this)) a.spans.push([this, this.pos.length / 3 - 1]);
      this.aPivot.push(a.pivot[0], a.pivot[1], a.pivot[2]);
      this.aAxis.push(a.axis[0], a.axis[1], a.axis[2]);
      this.aParams.push(a.code, 0, a.frequency, a.phase);
      this.aWeight.push(1);
    }
  }

  /** Animated builders: vertex count and raw access for Kit.animated's finishing pass. */
  get vertexCount(): number {
    return this.pos.length / 3;
  }
  position(i: number): V3 {
    return [this.pos[i * 3], this.pos[i * 3 + 1], this.pos[i * 3 + 2]];
  }
  /** uv of vertex i (tools: the offline prop preview samples the atlas with it) */
  uvOf(i: number): UV {
    return [this.uvs[i * 2], this.uvs[i * 2 + 1]];
  }
  /** vertex colour of vertex i (shade x tint) */
  colourOf(i: number): V3 {
    return [this.col[i * 3], this.col[i * 3 + 1], this.col[i * 3 + 2]];
  }
  occluderOf(i: number): number {
    return this.occ[i] ?? 0;
  }
  setAnim(i: number, amplitudeOrAngle: number, weight: number, displacement: number): void {
    this.aParams[i * 4 + 1] = amplitudeOrAngle;
    this.aWeight[i] = weight;
    if (displacement > this.maxDisp) this.maxDisp = displacement;
  }

  /** Quad with world-unit UVs: u = p·uAxis - u0, v = p·vAxis - v0. */
  quadW(a: V3, b: V3, c: V3, d: V3, uAxis: V3, vAxis: V3, u0: number, v0: number, facing: V3, shade?: readonly [number, number, number, number]): void {
    const f = (p: V3): UV => [dot(p, uAxis) - u0, dot(p, vAxis) - v0];
    this.quad(a, b, c, d, [f(a), f(b), f(c), f(d)], facing, shade);
  }

  triW(a: V3, b: V3, c: V3, uAxis: V3, vAxis: V3, u0: number, v0: number, facing: V3): void {
    const f = (p: V3): UV => [dot(p, uAxis) - u0, dot(p, vAxis) - v0];
    this.tri(a, b, c, [f(a), f(b), f(c)], facing);
  }

  build(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nrm, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uvs, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    // missing attribute = constant 0 in the shader, so only geometry with occluders carries it
    if (this.anyOcc) g.setAttribute('occluder', new THREE.Float32BufferAttribute(this.occ, 1));
    if (this.anim) {
      g.setAttribute('animPivot', new THREE.Float32BufferAttribute(this.aPivot, 3));
      g.setAttribute('animAxis', new THREE.Float32BufferAttribute(this.aAxis, 3));
      g.setAttribute('animParams', new THREE.Float32BufferAttribute(this.aParams, 4));
      g.setAttribute('animWeight', new THREE.Float32BufferAttribute(this.aWeight, 1));
    }
    g.computeBoundingSphere();
    g.computeBoundingBox();
    // animated parts move: culling bounds cover their reach
    if (this.maxDisp > 0) {
      g.boundingSphere!.radius += this.maxDisp;
      g.boundingBox!.expandByScalar(this.maxDisp);
    }
    return g;
  }
}

/** Anything geometry can be emitted into: a GeoBuilder or a tinted view of one. */
export type Geo = Pick<GeoBuilder, 'quad' | 'tri' | 'quadW' | 'triW'>;
export type Tint = readonly [number, number, number];

/** One GeoBuilder per material key. */
export class Kit {
  readonly parts = new Map<string, GeoBuilder>();
  /** occluder ids stamped on everything emitted (see OccluderIds.scope) */
  readonly occluders = new OccluderIds();
  /** particle emitters registered while building (see emit) */
  readonly emitters: Emitter[] = [];
  private animState: { current: AnimScope | null } = { current: null };

  /** The builder for a material - inside kit.animated(), the material's animated builder. */
  get(mat: string): GeoBuilder {
    const anim = this.animState.current !== null;
    const key = anim ? mat + ANIM_SUFFIX : mat;
    let g = this.parts.get(key);
    if (!g) this.parts.set(key, (g = new GeoBuilder(this.occluders, anim ? this.animState : null)));
    return g;
  }

  /**
   * World offset added to every animated pivot when deriving its phase: geometry built in a local
   * frame (a ship) sets its world position here, so identical ships do not move in step.
   */
  phaseOrigin: V3 = [0, 0, 0];

  /** Register a particle emitter (chimney smoke, steam, sparks). Kept sorted by position (x, z, y, kind), so the list never depends on build order. */
  emit(e: Emitter): void {
    const n: Emitter = { at: [e.at[0], e.at[1], e.at[2]], kind: e.kind, rate: e.rate };
    const key = (a: Emitter) => [a.at[0], a.at[2], a.at[1]] as const;
    const before = (a: Emitter, b: Emitter) => {
      const ka = key(a);
      const kb = key(b);
      for (let i = 0; i < 3; i++) if (ka[i] !== kb[i]) return ka[i] < kb[i];
      return a.kind !== b.kind ? a.kind < b.kind : a.rate < b.rate;
    };
    let i = this.emitters.length;
    while (i > 0 && before(n, this.emitters[i - 1])) i--;
    this.emitters.splice(i, 0, n);
  }

  /** Emit animated geometry: see the ANIMATED PARTS notes above. */
  animated(motion: Motion, fn: () => void): void {
    if (this.animState.current) throw new Error('kit.animated() scopes do not nest');
    const up: V3 = [0, 1, 0];
    const axis = norm(motion.kind === 'flutter' ? motion.normal : motion.kind === 'bob' ? (motion.axis ?? up) : motion.kind === 'flipbook' ? up : motion.axis);
    const freq = motion.kind === 'flipbook' ? motion.fps : motion.frequency;
    const wind = 'followsWind' in motion && motion.followsWind ? ANIM_WIND : 0;
    const o = this.phaseOrigin;
    const phase = animPhase([motion.pivot[0] + o[0], motion.pivot[1] + o[1], motion.pivot[2] + o[2]]);
    const scope: AnimScope = { motion, pivot: motion.pivot, axis, code: ANIM_CODE[motion.kind] + wind, frequency: freq, phase, spans: [] };
    this.animState.current = scope;
    try {
      fn();
    } finally {
      this.animState.current = null;
    }
    this.finishAnimated(scope);
  }

  /** Per-vertex amplitude / angle / weight once the whole part is known; grows occluder boxes. */
  private finishAnimated(a: AnimScope): void {
    const m = a.motion;
    const verts: [GeoBuilder, number][] = [];
    for (const [b, i0] of a.spans) for (let i = i0; i < b.vertexCount; i++) verts.push([b, i]);
    if (!verts.length) return;
    const piv = a.pivot;
    const rel = (p: V3): V3 => sub(p, piv);
    // distance from the axis line through the pivot
    const fromAxis = (p: V3) => {
      const r = rel(p);
      const t = dot(r, a.axis);
      return Math.hypot(r[0] - a.axis[0] * t, r[1] - a.axis[1] * t, r[2] - a.axis[2] * t);
    };
    let reach = 0;
    let alongMax = 0;
    const along = m.kind === 'flutter' ? norm(m.along) : null;
    for (const [b, i] of verts) {
      const p = b.position(i);
      reach = Math.max(reach, fromAxis(p));
      if (along) alongMax = Math.max(alongMax, dot(rel(p), along));
    }
    for (const [b, i] of verts) {
      const p = b.position(i);
      let value = 0;
      let weight = 1;
      let disp = 0;
      switch (m.kind) {
        case 'sway':
          value = m.amplitude / Math.max(reach, 0.05); // max angle: the farthest vertex moves `amplitude`
          disp = m.amplitude;
          break;
        case 'flutter':
          weight = alongMax > 1e-6 ? Math.min(1, Math.max(0, dot(rel(p), along!) / alongMax)) : 1;
          value = m.amplitude;
          disp = m.amplitude;
          break;
        case 'rotate':
          disp = 2 * fromAxis(p);
          break;
        case 'bob':
          value = m.amplitude;
          disp = m.amplitude;
          break;
        case 'flipbook':
          value = m.frames;
          break;
      }
      b.setAnim(i, value, weight, disp);
      if (disp > 0) this.occluders.growAround(b.occluderOf(i), p, disp);
    }
  }
  /** A view of the material's builder that applies `tint` (vertex colour) to everything it emits. */
  tinted(mat: string, tint: Tint): Geo {
    const g = this.get(mat);
    if (tint[0] === 1 && tint[1] === 1 && tint[2] === 1) return g;
    const wrap =
      <A extends unknown[]>(f: (...a: A) => void) =>
      (...a: A): void => {
        const prev = g.tint;
        g.tint = tint;
        f.apply(g, a);
        g.tint = prev;
      };
    return { quad: wrap(g.quad), tri: wrap(g.tri), quadW: wrap(g.quadW), triW: wrap(g.triW) };
  }
}

const X: V3 = [1, 0, 0];
const NX: V3 = [-1, 0, 0];
const Y: V3 = [0, 1, 0];
const Z: V3 = [0, 0, 1];
const NZ: V3 = [0, 0, -1];

export interface BoxOpts {
  /** omit faces, e.g. bottom (default omits bottom) */
  skip?: Partial<Record<'top' | 'bottom' | 'px' | 'nx' | 'pz' | 'nz', boolean>>;
  /** v origin for side faces (default 0 = world y) */
  v0?: number;
  /** 'world' (default) or 'decal' (0..1 per face) */
  uv?: 'world' | 'decal';
  /** vertex shade at bottom / top of sides (fake AO) */
  shadeBottom?: number;
  shadeTop?: number;
}

/** Axis-aligned box with world-unit UVs on every face. */
export function box(g: Geo, min: V3, max: V3, o: BoxOpts = {}): void {
  const [x0, y0, z0] = min;
  const [x1, y1, z1] = max;
  const skip = { bottom: true, ...o.skip };
  const v0 = o.v0 ?? 0;
  const sb = o.shadeBottom ?? 1;
  const st = o.shadeTop ?? 1;
  const sh = [sb, sb, st, st] as const;
  const decal = o.uv === 'decal';
  const D: readonly [UV, UV, UV, UV] = [
    [0, 0],
    [1, 0],
    [1, 1],
    [0, 1],
  ];
  // +z (south)
  if (!skip.pz) {
    if (decal) g.quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], D, Z, sh);
    else g.quadW([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], X, Y, 0, v0, Z, sh);
  }
  if (!skip.nz) {
    if (decal) g.quad([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], D, NZ, sh);
    else g.quadW([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], NX, Y, 0, v0, NZ, sh);
  }
  if (!skip.px) {
    if (decal) g.quad([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], D, X, sh);
    else g.quadW([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], NZ, Y, 0, v0, X, sh);
  }
  if (!skip.nx) {
    if (decal) g.quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], D, NX, sh);
    else g.quadW([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], Z, Y, 0, v0, NX, sh);
  }
  if (!skip.top) {
    if (decal) g.quad([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], D, Y);
    else g.quadW([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], X, NZ, 0, 0, Y);
  }
  if (!skip.bottom) g.quadW([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], X, Z, 0, 0, [0, -1, 0]);
}

/**
 * Vertical prism (cylinder approximation). Circumference UVs are arc length in world
 * units, so a radius of 2/(2π) maps a 32-texel-wide texture exactly once around. `rTop` < r makes
 * a heap or cone: its sides lean in, so they catch the light from above.
 */
export function cylinder(side: Geo, cap: Geo | null, cx: number, cz: number, y0: number, y1: number, r: number, seg: number, capMode: 'world' | 'decal' = 'world', capDecalSize = 1, rTop = r): void {
  const lean = Math.atan2(r - rTop, y1 - y0), ch = Math.cos(lean), sh = Math.sin(lean), run = (y1 - y0) / ch, f = r > 0 ? rTop / r : 1;
  const circ = 2 * Math.PI * r;
  for (let i = 0; i < seg; i++) {
    const a0 = (i / seg) * Math.PI * 2;
    const a1 = ((i + 1) / seg) * Math.PI * 2;
    const p0: V3 = [cx + Math.cos(a0) * r, y0, cz + Math.sin(a0) * r];
    const p1: V3 = [cx + Math.cos(a1) * r, y0, cz + Math.sin(a1) * r];
    const u0 = (circ * i) / seg;
    const u1 = (circ * (i + 1)) / seg;
    const am = (a0 + a1) / 2;
    const t0: V3 = [cx + Math.cos(a0) * rTop, y1, cz + Math.sin(a0) * rTop];
    const t1: V3 = [cx + Math.cos(a1) * rTop, y1, cz + Math.sin(a1) * rTop];
    const mid = (u0 + u1) / 2, half = ((u1 - u0) / 2) * f;
    side.quad(p0, p1, t1, t0, rTop === r ? [[u0, 0], [u1, 0], [u1, run], [u0, run]] : [[u0, 0], [u1, 0], [mid + half, run], [mid - half, run]], [Math.cos(am) * ch, sh, Math.sin(am) * ch], [0.8, 0.8, 1, 1]);
    if (cap && rTop > 0) {
      const c: V3 = [cx, y1, cz];
      const q0 = t0;
      const q1 = t1;
      const uvf = (p: V3): UV =>
        capMode === 'decal' ? [(p[0] - cx) / capDecalSize + 0.5, -(p[2] - cz) / capDecalSize + 0.5] : [p[0], -p[2]];
      cap.tri(c, q0, q1, [uvf(c), uvf(q0), uvf(q1)], Y);
    }
  }
}

/** Flat decal quad on a wall, slightly offset along its normal. uv 0..1. */
export function decal(g: Geo, center: V3, normal: V3, w: number, h: number): void {
  const off = 0.025;
  const right: V3 = norm(cross(Y, normal)); // horizontal right as seen from outside
  // cross(Y, n): for n=+z -> (1,0,0) ✓
  const c: V3 = [center[0] + normal[0] * off, center[1], center[2] + normal[2] * off];
  const hw = w / 2;
  const hh = h / 2;
  const P = (s: number, t: number): V3 => [c[0] + right[0] * s * hw, c[1] + t * hh, c[2] + right[2] * s * hw];
  g.quad(P(-1, -1), P(1, -1), P(1, 1), P(-1, 1), [[0, 0], [1, 0], [1, 1], [0, 1]], normal);
}

/** Texel rectangle inside an atlas texture (x, y from the canvas top-left). */
export interface AtlasRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/**
 * Decal quad showing one atlas region, sized exactly at the global texel density (w/16 x h/16
 * units). `flip` mirrors it horizontally. `atlasW/H` are the atlas size in texels.
 */
export function decalRect(g: Geo, center: V3, normal: V3, rect: AtlasRect, atlasW: number, atlasH: number, flip = false, off = 0.025): void {
  const right: V3 = norm(cross(Y, normal));
  const c: V3 = [center[0] + normal[0] * off, center[1] + normal[1] * off, center[2] + normal[2] * off];
  const hw = rect.w / TEXELS_PER_UNIT / 2;
  const hh = rect.h / TEXELS_PER_UNIT / 2;
  const u0 = rect.x / atlasW;
  const u1 = (rect.x + rect.w) / atlasW;
  const v0 = 1 - (rect.y + rect.h) / atlasH;
  const v1 = 1 - rect.y / atlasH;
  const [ua, ub] = flip ? [u1, u0] : [u0, u1];
  const P = (s: number, t: number): V3 => [c[0] + right[0] * s * hw, c[1] + t * hh, c[2] + right[2] * s * hw];
  g.quad(P(-1, -1), P(1, -1), P(1, 1), P(-1, 1), [[ua, v0], [ub, v0], [ub, v1], [ua, v1]], normal);
}

/** World size of a decal texture at the global texel density. */
export const decalSize = (texelsW: number, texelsH: number) => ({ w: texelsW / TEXELS_PER_UNIT, h: texelsH / TEXELS_PER_UNIT });

export const DIRS = { X, NX, Y, Z, NZ };
export { norm, cross, dot, sub };
