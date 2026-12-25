// The part builder (prop-designer.md §3.2, phase P2 geometry half): builds a placed prop from its
// definition's `parts`, in the frame src/props/placement.ts resolved for it.
//
//   buildPropFromDef(P, def, place, p)  - buildPort calls it for every placed prop whose type is
//   built from parts (code-core types still go through ./props.ts). The call already runs inside
//   the prop's own occluder scope.
//
// Plain-node importable (no DOM; three.js only for the light pool's Vector3): tools/prop-check
// builds definitions here to measure them (triangles, materials, bounds, texel density, motion).
//
// Frame. A part's `at` = [x, y, z] is local: world = origin + right*x + up*y + out*z (cell / rect
// / roof: out = south at rot 0; wall: out = the wall's outward normal; span: origin = the first end,
// out = toward the second end). `yaw` turns the part about up. Each shape's local box:
//  - box [w, h, d]: centred on `at` across (w along right, d along out), bottom at `at`.
//  - cylinder: vertical, base centre at `at`.
//  - card [w, h]: a vertical card in the right/up plane facing out, bottom centre at `at`.
//  - cross-card: the card plus the same card turned 90°.
//  - decal [w, h]: a flat card 0.02 off a surface at `at` (its centre), facing `normal`
//    ('out' = the wall normal for wall props, else up / north / south / east / west).
//  - cloth [w, h] + segments [nu, nv]: a subdivided card (its free parts can flutter).
//  - sprite-stack [w, h] x count: a heap of cross-cards (layers of 3 / 2 / 1), variants by seed.
//  - catenary (span): a rope from end to end (+ `at`), sagging `sag` at mid-span, `thickness` thick.
//  - cards-along (span): cards hanging under that rope every `spacing` (by seed), `height` tall
//    (atlas cards: the atlas cell's own size), variant by seed (`seedVariants` caps the count).
//  - emitter: a particle emitter (smoke / steam / sparks) at `at`.
//  - light: a point light. Default emissive + bloom only (the glow is the material's: flame,
//    lanternGlass, openLit); `pool: true` adds it to the lantern list (a real light).
// Textures: a part with `material` uses that kit material with world-unit UVs (16 texels / unit);
// a part with `atlas` shows a cell of the shared prop atlas (src/art/propAtlasLayout.ts) — card
// sizes must equal the cell's texels / 16 (prop:check measures it). Which cell: the prop's `icon`
// (enum: index of its value) or `variant` (int) parameter when the definition declares one, else
// the placement seed.
// Styles: def.styles[place.style] — `absent` builds nothing, `parts` patches shape fields, `tints`
// pick a colour by seed (per card for cards-along / sprite-stack). Animation: each entry moves its
// part through the animated layer (src/port/kit.ts ANIMATED PARTS); per-card shapes move each card
// on its own pivot and phase. `showAt` is not built (see the hand-back notes).
//
// ===== schema round 2, followed by the builder =====
// - Orientation: every element is built in frameAt(at, yaw, pitch, roll) = src/props/orient.ts
//   partAxes() mapped to world (pivot = the part's `at`); tilted cylinders use ocylinder (axis = the
//   frame's up, both ends capped); motions read f.r / f.u / f.n, so a tilted part moves about its own
//   axes. tests/prop-builder.test.ts checks built bounds = partBounds() for tilted box / cylinder / card.
// - Atlas parts without `size` show their cell (region.w / 16 x region.h / 16).
// - Span ends hung on wall / gate / tower pieces get no pole (isPoleAnchor).
// - showAt stays unbuilt (prop:check prints a NOTE); atlas flipbooks are not in the schema.
import * as THREE from 'three';
import { PROP_ATLAS, atlasCellUV, type PropAtlasRegion } from '../../art/propAtlasLayout.ts';
import { cylinder, type Geo, type Kit, type Motion, type Tint, type V3 } from '../kit.ts';
import { isPoleAnchor, type Prop } from '../layout.ts';
import { partAxes } from '../../props/orient.ts';
import type { ResolvedPlacement } from '../../props/placement.ts';
import type { PropAnimation, PropDef, PropPart } from '../../props/types.ts';

/** What the part builder needs from the port build context (PortCtx satisfies it). */
export interface PropBuildCtx {
  K(mat: string, tint?: Tint): Geo;
  kit: Kit;
  lanterns: { push(...v: THREE.Vector3[]): number };
}

/** Measurements of one build (prop:check). */
export interface PropBuildReport {
  /** every card-like element built from an atlas: its world size vs the atlas cell */
  atlasCards: { part: string; atlas: string; w: number; h: number; cellW: number; cellH: number }[];
  /** lights: all, and those that joined the lantern pool */
  lights: number;
  pooled: number;
  emitters: { kind: string; rate: number }[];
  /** per animated element: the declared amplitude and the element's reach from its pivot */
  motions: { part: string; motion: string; amplitude: number; reach: number }[];
  problems: string[];
}

export const emptyReport = (): PropBuildReport => ({ atlasCards: [], lights: 0, pooled: 0, emitters: [], motions: [], problems: [] });

type Frame = { o: V3; r: V3; u: V3; n: V3 };
const add = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const mul = (a: V3, k: number): V3 => [a[0] * k, a[1] * k, a[2] * k];
const at3 = (f: Frame, x: number, y: number, z: number): V3 => add(add(add(f.o, mul(f.r, x)), mul(f.u, y)), mul(f.n, z));
const len = (a: V3) => Math.hypot(a[0], a[1], a[2]);
const unit = (a: V3): V3 => mul(a, 1 / (len(a) || 1));
const UP: V3 = [0, 1, 0];

/** deterministic 0..1 from integers */
const hash01 = (a: number, b: number) => {
  const h = Math.sin(a * 12.9898 + b * 78.233 + 0.5) * 43758.5453;
  return h - Math.floor(h);
};
const hexTint = (h: string): Tint => [parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255];

/** One movable element of a part: what it draws and its own box (for pivots). */
interface Element {
  f: Frame;
  w: number;
  h: number;
  d: number;
  /** pivot origin is the element's bottom centre unless `centred` (decals: the centre) */
  centred?: boolean;
  draw: () => void;
  /** tint index source for per-element tints */
  k: number;
}

/** Oriented box (no bottom face): world-unit UVs along its own axes. */
function obox(g: Geo, f: Frame, w: number, h: number, d: number): void {
  const c = (x: number, y: number, z: number) => at3(f, x, y, z);
  const hw = w / 2;
  const hd = d / 2;
  // sides: +n, -n, +r, -r; top
  g.quadW(c(-hw, 0, hd), c(hw, 0, hd), c(hw, h, hd), c(-hw, h, hd), f.r, f.u, 0, 0, f.n, [0.8, 0.8, 1, 1]);
  g.quadW(c(hw, 0, -hd), c(-hw, 0, -hd), c(-hw, h, -hd), c(hw, h, -hd), mul(f.r, -1), f.u, 0, 0, mul(f.n, -1), [0.8, 0.8, 1, 1]);
  g.quadW(c(hw, 0, hd), c(hw, 0, -hd), c(hw, h, -hd), c(hw, h, hd), mul(f.n, -1), f.u, 0, 0, f.r, [0.8, 0.8, 1, 1]);
  g.quadW(c(-hw, 0, -hd), c(-hw, 0, hd), c(-hw, h, hd), c(-hw, h, -hd), f.n, f.u, 0, 0, mul(f.r, -1), [0.8, 0.8, 1, 1]);
  g.quadW(c(-hw, h, hd), c(hw, h, hd), c(hw, h, -hd), c(-hw, h, -hd), f.r, mul(f.n, -1), 0, 0, f.u);
}

/**
 * A cylinder along the frame's up (a tilted part): r / n span the circle, both ends capped (a tilted
 * drum shows its lower end too). Side UVs in world units like kit.cylinder; caps planar in r / n.
 */
function ocylinder(side: Geo, cap: Geo, f: Frame, r: number, h: number, seg: number): void {
  const circ = 2 * Math.PI * r;
  const ring = (a: number, y: number): V3 => add(add(f.o, mul(f.u, y)), add(mul(f.r, Math.cos(a) * r), mul(f.n, Math.sin(a) * r)));
  const top = add(f.o, mul(f.u, h));
  for (let i = 0; i < seg; i++) {
    const a0 = (i / seg) * Math.PI * 2;
    const a1 = ((i + 1) / seg) * Math.PI * 2;
    const am = (a0 + a1) / 2;
    const nrm = add(mul(f.r, Math.cos(am)), mul(f.n, Math.sin(am)));
    const u0 = (circ * i) / seg;
    const u1 = (circ * (i + 1)) / seg;
    side.quad(ring(a0, 0), ring(a1, 0), ring(a1, h), ring(a0, h), [[u0, 0], [u1, 0], [u1, h], [u0, h]], nrm, [0.8, 0.8, 1, 1]);
    const uvc = (a: number): [number, number] => [Math.cos(a) * r, -Math.sin(a) * r];
    cap.tri(top, ring(a0, h), ring(a1, h), [[0, 0], uvc(a0), uvc(a1)], f.u);
    cap.tri(f.o, ring(a1, 0), ring(a0, 0), [[0, 0], uvc(a1), uvc(a0)], mul(f.u, -1));
  }
}

/** A rope segment between two points (4 long faces), `t` thick. */
function ropeSeg(g: Geo, a: V3, b: V3, t: number): void {
  const d = unit([b[0] - a[0], b[1] - a[1], b[2] - a[2]]);
  const s1 = unit(Math.abs(d[1]) < 0.9 ? [d[2], 0, -d[0]] : [1, 0, 0]);
  const s2 = unit([d[1] * s1[2] - d[2] * s1[1], d[2] * s1[0] - d[0] * s1[2], d[0] * s1[1] - d[1] * s1[0]]);
  const h = t / 2;
  const P = (o: V3, i: number, j: number): V3 => add(o, add(mul(s1, i * h), mul(s2, j * h)));
  const L = len([b[0] - a[0], b[1] - a[1], b[2] - a[2]]);
  const cs: [number, number][] = [[1, 1], [-1, 1], [-1, -1], [1, -1]];
  for (let k = 0; k < 4; k++) {
    const [i0, j0] = cs[k];
    const [i1, j1] = cs[(k + 1) % 4];
    const nrm = unit(add(mul(s1, i0 + i1), mul(s2, j0 + j1)));
    g.quad(P(a, i0, j0), P(a, i1, j1), P(b, i1, j1), P(b, i0, j0), [[0, 0], [t, 0], [t, L], [0, L]], nrm);
  }
}

export function buildPropFromDef(P: PropBuildCtx, def: PropDef | undefined, place: ResolvedPlacement, p: Prop, report: PropBuildReport = emptyReport()): void {
  if (!def) return;
  const st = def.styles === 'any' ? undefined : def.styles[place.style];
  if (st?.absent) return;
  const R = place.right;
  const O = place.out;
  // local (placement) vector -> world: right * x + up * y + out * z
  const toWorld = (v: readonly number[]): V3 => add(add(mul(R, v[0]), mul(UP, v[1])), mul(O, v[2]));
  // the part's frame: yaw, then pitch, then roll about its own axes (src/props/orient.ts partAxes),
  // pivot = its `at`; untilted parts get exactly the old frame (u = world up)
  const frameAt = (at: V3, yaw: number, pitch = 0, roll = 0): Frame => {
    const ax = partAxes(yaw, pitch, roll);
    return { o: add(place.origin, toWorld(at)), r: toWorld(ax.right), u: toWorld(ax.up), n: toWorld(ax.out) };
  };
  // which atlas cell: an `icon` (enum) or `variant` (int) parameter, else the seed
  const pickParam = def.params.find((q) => q.id === 'icon' || q.id === 'variant');
  const paramCell = (): number | null => {
    if (!pickParam) return null;
    const v = (p as unknown as Record<string, unknown>)[pickParam.id] ?? pickParam.default;
    if (pickParam.type === 'enum') return Math.max(0, (pickParam.values ?? []).indexOf(v as string | number));
    return typeof v === 'number' ? v : 0;
  };
  const seed = place.seed;

  // span: poles at free-standing ends
  if (place.kind === 'span' && place.ends && 'span' in p && p.span) {
    p.span.forEach((a, i) => {
      if (!isPoleAnchor(a)) return;
      const e = place.ends![i];
      const ground = e.y - a.h;
      const G = P.K('timber');
      obox(G, { o: [e.x, ground, e.z], r: [1, 0, 0], u: UP, n: [0, 0, 1] }, 0.1, a.h + 0.1, 0.1);
    });
  }

  for (const base of def.parts) {
    const part: PropPart = { ...base, ...(st?.parts?.[base.id] ?? {}) };
    const tints = st?.tints?.[part.id];
    const tintOf = (k: number): Tint => (tints ? hexTint(tints[Math.floor(hash01(seed, k + 7) * tints.length) % tints.length]) : part.tint ? hexTint(part.tint) : [1, 1, 1]);
    const at: V3 = part.at ?? [0, 0, 0];
    const tilted = !!(part.pitch || part.roll);
    const f = frameAt(at, part.yaw ?? 0, part.pitch ?? 0, part.roll ?? 0);
    const region: PropAtlasRegion | undefined = part.atlas ? PROP_ATLAS[part.atlas] : undefined;
    if (part.atlas && !region) {
      report.problems.push(`part ${part.id}: atlas "${part.atlas}" is not in the prop atlas (src/art/propAtlasLayout.ts)`);
      continue;
    }
    const mat = region ? 'propAtlas' : (part.material ?? 'plaster');
    const an = def.animation.find((a) => a.part === part.id);
    // a flipbook card's UVs cover frame 0 of its strip (the shader steps through the others)
    const flipFrames = an?.motion === 'flipbook' && !region ? (an.frames ?? 4) : 0;
    const G = (k: number): Geo => P.K(mat, tintOf(k));
    const cellOf = (k: number): number => {
      const byParam = paramCell();
      if (byParam !== null) return byParam;
      const n = Math.min(region?.variants ?? 1, part.seedVariants ?? 99);
      return Math.floor(hash01(seed, k) * n);
    };
    // a vertical card (both faces), bottom centre at the frame origin
    const card = (g: Geo, fr: Frame, w: number, h: number, cell: number, centred = false) => {
      const y0 = centred ? -h / 2 : 0;
      const c = (x: number, y: number) => at3(fr, x, y0 + y, 0);
      if (region) {
        const uv = atlasCellUV(region, cell);
        const q = [[uv.u0, uv.v0], [uv.u1, uv.v0], [uv.u1, uv.v1], [uv.u0, uv.v1]] as const;
        g.quad(c(-w / 2, 0), c(w / 2, 0), c(w / 2, h), c(-w / 2, h), q, fr.n);
        report.atlasCards.push({ part: part.id, atlas: part.atlas!, w, h, cellW: region.w / 16, cellH: region.h / 16 });
      } else if (flipFrames) {
        const u1 = 1 / flipFrames;
        g.quad(c(-w / 2, 0), c(w / 2, 0), c(w / 2, h), c(-w / 2, h), [[0, 0], [u1, 0], [u1, 1], [0, 1]], fr.n);
      } else {
        g.quadW(c(-w / 2, 0), c(w / 2, 0), c(w / 2, h), c(-w / 2, h), fr.r, fr.u, 0, 0, fr.n);
        g.quadW(c(w / 2, 0), c(-w / 2, 0), c(-w / 2, h), c(w / 2, h), mul(fr.r, -1), fr.u, 0, 0, mul(fr.n, -1));
      }
    };
    // atlas parts without a size show their cell at 16 texels / unit
    const size = part.size ?? (region ? [region.w / 16, region.h / 16] : [1, 1]);
    const els: Element[] = [];
    switch (part.shape) {
      case 'box': {
        const [w, h, d] = size.length === 3 ? size : [size[0], size[1], size[0]];
        els.push({ f, w, h, d, k: 0, draw: () => obox(G(0), f, w, h, d) });
        break;
      }
      case 'cylinder': {
        const r = part.radius ?? 0.2;
        const h = typeof part.height === 'number' ? part.height : 1;
        const seg = typeof part.segments === 'number' ? part.segments : 8;
        els.push({ f, w: 2 * r, h, d: 2 * r, k: 0, draw: () => (tilted ? ocylinder(G(0), P.K(part.capMaterial ?? mat, tintOf(0)), f, r, h, seg) : cylinder(G(0), P.K(part.capMaterial ?? mat, tintOf(0)), f.o[0], f.o[2], f.o[1], f.o[1] + h, r, seg, 'world', 1, part.topRadius ?? r)) });
        break;
      }
      case 'card':
      case 'cross-card': {
        const [w, h] = size;
        const cell = cellOf(0);
        els.push({
          f, w, h, d: part.shape === 'cross-card' ? w : 0.02, k: 0,
          draw: () => {
            card(G(0), f, w, h, cell);
            if (part.shape === 'cross-card') card(G(0), { o: f.o, r: f.n, u: f.u, n: mul(f.r, -1) }, w, h, cell);
          },
        });
        break;
      }
      case 'decal': {
        const [w, h] = size;
        const nn = part.normal ?? (place.kind === 'wall' ? 'out' : 'up');
        const dir: Record<string, V3> = { out: O, up: UP, north: [0, 0, -1], south: [0, 0, 1], east: [1, 0, 0], west: [-1, 0, 0] };
        const nv = dir[nn];
        const df: Frame =
          nn === 'up'
            ? { o: add(f.o, [0, 0.02, 0]), r: f.r, u: mul(f.n, -1), n: UP }
            : { o: add(f.o, mul(nv, 0.02)), r: unit([nv[2], 0, -nv[0]]), u: UP, n: nv };
        const cell = cellOf(0);
        els.push({ f: df, w, h, d: 0.02, centred: true, k: 0, draw: () => card(G(0), df, w, h, cell, true) });
        break;
      }
      case 'cloth': {
        const [w, h] = size;
        const [nu, nv] = Array.isArray(part.segments) ? part.segments : [4, 3];
        const cell = cellOf(0);
        els.push({
          f, w, h, d: 0.02, k: 0,
          draw: () => {
            const g = G(0);
            const uv = region ? atlasCellUV(region, cell) : null;
            if (region) report.atlasCards.push({ part: part.id, atlas: part.atlas!, w, h, cellW: region.w / 16, cellH: region.h / 16 });
            for (let i = 0; i < nu; i++)
              for (let j = 0; j < nv; j++) {
                const x0 = -w / 2 + (w * i) / nu;
                const x1 = -w / 2 + (w * (i + 1)) / nu;
                const y0 = (h * j) / nv;
                const y1 = (h * (j + 1)) / nv;
                const c = (x: number, y: number) => at3(f, x, y, 0);
                if (uv) {
                  const U = (x: number) => uv.u0 + ((x + w / 2) / w) * (uv.u1 - uv.u0);
                  const V = (y: number) => uv.v0 + (y / h) * (uv.v1 - uv.v0);
                  g.quad(c(x0, y0), c(x1, y0), c(x1, y1), c(x0, y1), [[U(x0), V(y0)], [U(x1), V(y0)], [U(x1), V(y1)], [U(x0), V(y1)]], f.n);
                } else {
                  g.quadW(c(x0, y0), c(x1, y0), c(x1, y1), c(x0, y1), f.r, f.u, 0, 0, f.n);
                  g.quadW(c(x1, y0), c(x0, y0), c(x0, y1), c(x1, y1), mul(f.r, -1), f.u, 0, 0, mul(f.n, -1));
                }
              }
          },
        });
        break;
      }
      case 'sprite-stack': {
        const [w, h] = size;
        const n = part.count ?? 3;
        // layers of 3, 2, 1 … cards, offset across and toward the back, each a cross-card
        let k = 0;
        for (let layer = 0; k < n; layer++) {
          const inLayer = Math.max(1, 3 - layer);
          for (let i = 0; i < inLayer && k < n; i++, k++) {
            const x = (i - (inLayer - 1) / 2) * w * 0.46 + (hash01(seed, k * 3) - 0.5) * 0.02;
            const z = (hash01(seed, k * 3 + 1) - 0.5) * w * 0.3 - layer * 0.05;
            const ef = frameAt([at[0] + x, at[1] + layer * h * 0.62, at[2] + z], part.yaw ?? 0);
            const cell = cellOf(k);
            const kk = k;
            els.push({ f: ef, w, h, d: w, k: kk, draw: () => { card(G(kk), ef, w, h, cell); card(G(kk), { o: ef.o, r: ef.n, u: ef.u, n: mul(ef.r, -1) }, w, h, cell); } });
          }
        }
        break;
      }
      case 'catenary':
      case 'cards-along': {
        if (!place.ends) {
          report.problems.push(`part ${part.id}: ${part.shape} needs a span placement`);
          break;
        }
        const [ea, eb] = place.ends;
        const off: V3 = add(add(mul(R, at[0]), mul(UP, at[1])), mul(O, at[2]));
        const A: V3 = add([ea.x, ea.y, ea.z], off);
        const B: V3 = add([eb.x, eb.y, eb.z], off);
        const sag = part.sag ?? (def.parts.find((q) => q.shape === 'catenary')?.sag ?? 0.2);
        const span = len([B[0] - A[0], 0, B[2] - A[2]]);
        const pointAt = (t: number): V3 => [A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t - sag * 4 * t * (1 - t), A[2] + (B[2] - A[2]) * t];
        if (part.shape === 'catenary') {
          const nseg = Math.max(2, Math.ceil(span / 0.3));
          const th = part.thickness ?? 0.03;
          els.push({ f: { o: A, r: O, u: UP, n: R }, w: span, h: 0, d: 0, k: 0, draw: () => { for (let i = 0; i < nseg; i++) ropeSeg(G(0), pointAt(i / nseg), pointAt((i + 1) / nseg), th); } });
        } else {
          const [s0, s1] = part.spacing ?? [0.5, 0.8];
          const [h0, h1] = Array.isArray(part.height) ? part.height : [0.5, 0.8];
          let s = s0 * 0.5;
          let k = 0;
          while (s < span - 0.15) {
            const t = s / span;
            const top = pointAt(t);
            const cell = cellOf(k);
            const w = region ? region.w / 16 : Math.min(s0, 0.6);
            const h = region ? region.h / 16 : h0 + (h1 - h0) * hash01(seed, k * 5 + 2);
            const ef: Frame = { o: [top[0], top[1] - h - 0.02, top[2]], r: O, u: UP, n: mul(R, -1) };
            const kk = k;
            els.push({ f: ef, w, h, d: 0.02, k: kk, draw: () => card(G(kk), ef, w, h, cell) });
            s += s0 + (s1 - s0) * hash01(seed, k * 5 + 3);
            k++;
          }
        }
        break;
      }
      case 'emitter': {
        const w = at3(f, 0, 0, 0);
        P.kit.emit({ at: w, kind: part.emitter ?? 'smoke', rate: part.rate ?? 2 });
        report.emitters.push({ kind: part.emitter ?? 'smoke', rate: part.rate ?? 2 });
        continue;
      }
      case 'light': {
        report.lights++;
        if (part.pool) {
          const w = at3(f, 0, 0, 0);
          P.lanterns.push(new THREE.Vector3(w[0], w[1], w[2]));
          report.pooled++;
        }
        continue;
      }
    }
    // still atlas parts go into the animated atlas mesh too (a zero-amplitude sway): all atlas parts
    // of every prop then cost ONE mesh (+1 draw call per pass) instead of a static and an animated one
    const still = (e: Element) => (region ? P.kit.animated(STILL, e.draw) : e.draw());
    for (const e of els) {
      if (!an) {
        still(e);
        continue;
      }
      const motion = motionFor(an, e, part, region);
      if (!motion) {
        report.problems.push(`part ${part.id}: a flipbook on an atlas cell cannot step (the shader steps whole-texture frames): use a flipbook material`);
        still(e);
        continue;
      }
      P.kit.animated(motion.m, e.draw);
      report.motions.push({ part: part.id, motion: an.motion, amplitude: an.amplitude ?? 0, reach: motion.reach });
    }
  }
}

/** The motion of a still atlas part: a sway of amplitude 0 (the vertex shader leaves it in place). */
const STILL: Motion = { kind: 'sway', pivot: [0, 0, 0], axis: [1, 0, 0], amplitude: 0, frequency: 0 };

/** Maps a definition's animation entry onto the kit's motion for one element. */
function motionFor(an: PropAnimation, e: Element, part: PropPart, region: PropAtlasRegion | undefined): { m: Motion; reach: number } | null {
  const { f, w, h } = e;
  const y0 = e.centred ? -h / 2 : 0;
  const piv: Record<string, V3> = {
    top: at3(f, 0, y0 + h, 0),
    bottom: at3(f, 0, y0, 0),
    left: at3(f, -w / 2, y0 + h / 2, 0),
    right: at3(f, w / 2, y0 + h / 2, 0),
    centre: at3(f, 0, y0 + h / 2, 0),
  };
  const axisOf = (a: 'x' | 'y' | 'z' | undefined, dflt: V3): V3 => (a === 'x' ? f.r : a === 'y' ? f.u : a === 'z' ? f.n : dflt);
  const amp = an.amplitude ?? 0.05;
  const freq = an.frequency ?? 0.5;
  const wind = an.followsWind ?? false;
  const reachFrom = (pv: V3) => Math.max(Math.hypot(w / 2, h), len([piv.top[0] - pv[0], piv.top[1] - pv[1], piv.top[2] - pv[2]]));
  switch (an.motion) {
    case 'sway': {
      const pv = piv[an.pivot ?? 'top'];
      return { m: { kind: 'sway', pivot: pv, axis: axisOf(an.axis, f.r), amplitude: amp, frequency: freq, followsWind: wind }, reach: reachFrom(pv) };
    }
    case 'flutter': {
      const pk = an.pivot ?? 'left';
      const along: V3 = pk === 'left' ? f.r : pk === 'right' ? mul(f.r, -1) : pk === 'top' ? mul(f.u, -1) : pk === 'bottom' ? f.u : f.r;
      return { m: { kind: 'flutter', pivot: piv[pk], along, normal: f.n, amplitude: amp, frequency: freq, followsWind: wind }, reach: Math.max(w, h) };
    }
    case 'rotate': {
      const pv = piv[an.pivot ?? 'centre'];
      return { m: { kind: 'rotate', pivot: pv, axis: axisOf(an.axis, f.n), frequency: freq }, reach: Math.hypot(w, h) / 2 };
    }
    case 'bob':
      return { m: { kind: 'bob', pivot: piv.bottom, axis: axisOf(an.axis, f.u), amplitude: amp, frequency: freq, followsWind: wind }, reach: 0 };
    case 'flipbook':
      if (region || (part.material !== 'flame' && part.material !== 'poolFlip')) return null;
      return { m: { kind: 'flipbook', pivot: piv.bottom, frames: an.frames ?? 4, fps: an.fps ?? 8 }, reach: 0 };
  }
}
