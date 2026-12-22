// Top-down schematic of a port layout, rasterised in pure Node (no canvas / no deps).
// Colours are keyed by registry id with a deterministic fallback, so registry entries appended
// later still render (just in a hashed colour).
import { DENSITY_TARGETS, STEP_LIMIT, coverageField, coverageReport, headroomField, hiddenMap, walkGraph } from '../../src/port/analyze.ts';
import { doorCell, isAnchoredProp, isBoatProp, isFunctionalKind, propFootprint, spanEndPoint, type PortLayout } from '../../src/port/layout.ts';
import { propOccluderHeight, propTraits } from '../../src/port/styles.ts';
import { encodePng } from './png.ts';

type RGB = [number, number, number];

export interface PreviewOptions {
  /** pixels per cell; default: auto (largest that keeps the image <= ~1600 px, max 20) */
  scale?: number;
  /** sub-rectangle in cells (clipped to the grid) */
  region?: { x: number; z: number; w: number; d: number };
  /** draw coordinate rulers and building numbers (default true) */
  labels?: boolean;
  /**
   * 'hidden-yaw0': magenta tint on walkable cells the gameplay camera cannot see at yaw 0;
   * 'coverage': red tint where the footprint coverage of the 16x16 window around a cell exceeds the
   * overall target (stronger = denser), and a frame around the worst window;
   * 'headroom': land cells shaded by the room left in their tightest 16x16 window (green >= 24
   * footprint cells, yellow 8..23, orange 1..7, red none; untinted = no window cap applies).
   */
  overlay?: 'none' | 'hidden-yaw0' | 'coverage' | 'headroom' | 'zones';
}

export interface PreviewResult {
  png: Buffer;
  width: number;
  height: number;
  scale: number;
  region: { x: number; z: number; w: number; d: number };
  /** text legend: building numbers -> ids, colour key */
  legend: string;
}

const GROUND_RGB: Record<string, RGB> = {
  water: [58, 108, 160],
  quay: [172, 164, 148],
  cobble: [138, 126, 110],
  grass: [104, 148, 76],
  sand: [216, 198, 142],
  earth: [150, 112, 76],
  flagstone: [186, 178, 162],
};
const KIND_RGB: Record<string, RGB> = {
  house: [196, 118, 86],
  warehouse: [128, 98, 76],
  market: [226, 172, 58],
  tavern: [178, 64, 56],
  shipyard: [112, 78, 48],
  harbor: [64, 118, 176],
  inn: [158, 86, 150],
  bank: [206, 194, 112],
  shop: [80, 164, 118],
  guild: [104, 104, 186],
  palace: [232, 222, 206],
  temple: [244, 236, 188],
  landmark: [96, 104, 136],
};
const NPC_RGB: Record<string, RGB> = { teal: [36, 164, 164], ochre: [206, 150, 36], plum: [146, 58, 124], olive: [124, 134, 48] };
const AWNING_RGB: Record<string, RGB> = { red: [200, 52, 44], blue: [52, 92, 196], green: [52, 150, 70] };

/** Deterministic colour for ids without an explicit entry. */
function hashColour(id: string): RGB {
  let h = 2166136261;
  for (const c of id) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  const hue = ((h >>> 0) % 360) / 360;
  const f = (n: number) => {
    const k = (n + hue * 12) % 12;
    return Math.round(255 * (0.55 - 0.35 * Math.max(-1, Math.min(k - 3, 9 - k, 1))));
  };
  return [f(0), f(8), f(4)];
}
const colourOf = (table: Record<string, RGB>, id: string): RGB => table[id] ?? hashColour(id);
const shade = (c: RGB, f: number): RGB => [Math.min(255, Math.round(c[0] * f)), Math.min(255, Math.round(c[1] * f)), Math.min(255, Math.round(c[2] * f))];

// 3x5 bitmap font (rows top->bottom, 3 bits each, MSB = left)
const FONT: Record<string, number[]> = {
  '0': [7, 5, 5, 5, 7], '1': [2, 6, 2, 2, 7], '2': [7, 1, 7, 4, 7], '3': [7, 1, 7, 1, 7], '4': [5, 5, 7, 1, 1],
  '5': [7, 4, 7, 1, 7], '6': [7, 4, 7, 5, 7], '7': [7, 1, 1, 1, 1], '8': [7, 5, 7, 5, 7], '9': [7, 5, 7, 1, 7],
  };

class Canvas {
  readonly w: number;
  readonly h: number;
  readonly px: Uint8Array;
  constructor(w: number, h: number, bg: RGB) {
    this.w = w;
    this.h = h;
    this.px = new Uint8Array(w * h * 3);
    for (let i = 0; i < w * h; i++) this.px.set(bg, i * 3);
  }
  set(x: number, y: number, c: RGB, a = 1) {
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return;
    const i = (y * this.w + x) * 3;
    if (a >= 1) this.px.set(c, i);
    else for (let k = 0; k < 3; k++) this.px[i + k] = Math.round(this.px[i + k] * (1 - a) + c[k] * a);
  }
  rect(x: number, y: number, w: number, h: number, c: RGB, a = 1) {
    const x0 = Math.max(0, Math.floor(x));
    const y0 = Math.max(0, Math.floor(y));
    const x1 = Math.min(this.w, Math.ceil(x + w));
    const y1 = Math.min(this.h, Math.ceil(y + h));
    for (let yy = y0; yy < y1; yy++) for (let xx = x0; xx < x1; xx++) this.set(xx, yy, c, a);
  }
  frame(x: number, y: number, w: number, h: number, t: number, c: RGB) {
    this.rect(x, y, w, t, c);
    this.rect(x, y + h - t, w, t, c);
    this.rect(x, y, t, h, c);
    this.rect(x + w - t, y, t, h, c);
  }
  disc(cx: number, cy: number, r: number, c: RGB, outline?: RGB) {
    const ro = outline ? r + 1 : r;
    for (let y = Math.floor(cy - ro); y <= Math.ceil(cy + ro); y++)
      for (let x = Math.floor(cx - ro); x <= Math.ceil(cx + ro); x++) {
        const d = Math.hypot(x + 0.5 - cx, y + 0.5 - cy);
        if (d <= r) this.set(x, y, c);
        else if (outline && d <= ro) this.set(x, y, outline);
      }
  }
  diamond(cx: number, cy: number, r: number, c: RGB, outline: RGB) {
    for (let y = Math.floor(cy - r - 1); y <= Math.ceil(cy + r + 1); y++)
      for (let x = Math.floor(cx - r - 1); x <= Math.ceil(cx + r + 1); x++) {
        const d = Math.abs(x + 0.5 - cx) + Math.abs(y + 0.5 - cy);
        if (d <= r) this.set(x, y, c);
        else if (d <= r + 1.2) this.set(x, y, outline);
      }
  }
  text(x: number, y: number, s: string, k: number, c: RGB) {
    let cx = x;
    for (const ch of s) {
      const g = FONT[ch];
      if (g) for (let r = 0; r < 5; r++) for (let b = 0; b < 3; b++) if (g[r] & (4 >> b)) this.rect(cx + b * k, y + r * k, k, k, c);
      cx += 4 * k;
    }
  }
}
const textWidth = (s: string, k: number) => s.length * 4 * k - k;

export function autoScale(cols: number, rows: number): number {
  return Math.max(1, Math.min(20, Math.floor(1600 / Math.max(cols, rows))));
}

export function renderPreview(L: PortLayout, opts: PreviewOptions = {}): PreviewResult {
  const r0 = opts.region ?? { x: 0, z: 0, w: L.width, d: L.depth };
  const gx0 = Math.max(0, Math.floor(r0.x));
  const gz0 = Math.max(0, Math.floor(r0.z));
  const gx1 = Math.min(L.width, Math.floor(r0.x + r0.w));
  const gz1 = Math.min(L.depth, Math.floor(r0.z + r0.d));
  if (gx1 <= gx0 || gz1 <= gz0) throw new Error(`region ${r0.x},${r0.z} ${r0.w}x${r0.d} does not intersect the ${L.width}x${L.depth} grid`);
  const cols = gx1 - gx0;
  const rows = gz1 - gz0;
  let s = opts.scale !== undefined ? Math.max(1, Math.min(32, Math.round(opts.scale))) : autoScale(cols, rows);
  while (s > 1 && Math.max(cols, rows) * s > 4096) s--;
  const labels = opts.labels ?? true;
  const k = s >= 10 ? 2 : 1; // font pixel size
  const mL = labels ? textWidth('000', k) + 3 * k : 0;
  const mT = labels ? 5 * k + 3 * k : 0;
  const cv = new Canvas(cols * s + mL, rows * s + mT, [248, 246, 240]);
  // cell -> pixel (top-left)
  const PX = (x: number) => mL + (x - gx0) * s;
  const PY = (z: number) => mT + (z - gz0) * s;
  const inG = (x: number, z: number) => x >= 0 && z >= 0 && x < L.width && z < L.depth;
  const land = (x: number, z: number) => inG(x, z) && L.ground[z][x] !== 'water';

  // ground + elevation shading, normalised over the land levels of the whole map
  let lmin = Infinity;
  let lmax = -Infinity;
  for (let z = 0; z < L.depth; z++)
    for (let x = 0; x < L.width; x++)
      if (L.ground[z][x] !== 'water') {
        lmin = Math.min(lmin, L.levels[z][x]);
        lmax = Math.max(lmax, L.levels[z][x]);
      }
  const span = Math.max(1, lmax - lmin);
  for (let z = gz0; z < gz1; z++)
    for (let x = gx0; x < gx1; x++) {
      const t = L.ground[z][x];
      const base = colourOf(GROUND_RGB, t);
      const c = t === 'water' ? base : shade(base, 0.72 + (0.5 * (L.levels[z][x] - lmin)) / span);
      cv.rect(PX(x), PY(z), s, s, c);
    }
  // faint cell grid
  if (s >= 6) {
    for (let x = gx0; x <= gx1; x++) cv.rect(PX(x), mT, 1, rows * s, [0, 0, 0], 0.07);
    for (let z = gz0; z <= gz1; z++) cv.rect(mL, PY(z), cols * s, 1, [0, 0, 0], 0.07);
  }
  // contour steps: drawn on the higher cell's side of the shared edge.
  // thin = walkable step (<= STEP_LIMIT), thick dark = ledge (needs stairs)
  const t1 = Math.max(1, Math.round(s / 8));
  const t2 = Math.max(1, Math.round(s / 4));
  for (let z = gz0; z < gz1; z++)
    for (let x = gx0; x < gx1; x++) {
      if (!land(x, z)) continue;
      const h = L.elevation[z][x];
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
        const nx = x + dx;
        const nz = z + dz;
        let diff: number;
        if (!inG(nx, nz)) continue;
        if (L.ground[nz][nx] === 'water') diff = Infinity; // waterfront edge
        else diff = h - L.elevation[nz][nx];
        if (diff <= 1e-9) continue;
        const ledge = diff > STEP_LIMIT + 1e-9;
        const t = ledge ? t2 : t1;
        const c: RGB = diff === Infinity ? [70, 66, 60] : ledge ? [40, 32, 28] : [0, 0, 0];
        const a = diff === Infinity || ledge ? 0.85 : 0.3;
        const x0 = PX(x);
        const y0 = PY(z);
        if (dx === 1) cv.rect(x0 + s - t, y0, t, s, c, a);
        if (dx === -1) cv.rect(x0, y0, t, s, c, a);
        if (dz === 1) cv.rect(x0, y0 + s - t, s, t, c, a);
        if (dz === -1) cv.rect(x0, y0, s, t, c, a);
      }
    }

  // stairs: 4 steps getting darker uphill
  for (const st of L.stairs) {
    if (st.x < gx0 || st.z < gz0 || st.x >= gx1 || st.z >= gz1) continue;
    for (let i = 0; i < 4; i++) {
      const c: RGB = [222 - 30 * i, 214 - 30 * i, 196 - 30 * i];
      const a = (i * s) / 4;
      const b = s / 4 + 0.5;
      const x0 = PX(st.x);
      const y0 = PY(st.z);
      if (st.rise === '+x') cv.rect(x0 + a, y0, b, s, c);
      else if (st.rise === '-x') cv.rect(x0 + s - a - b, y0, b, s, c);
      else if (st.rise === '+z') cv.rect(x0, y0 + a, s, b, c);
      else cv.rect(x0, y0 + s - a - b, s, b, c);
    }
  }

  // overlays (under the objects, over the terrain)
  const overlay = opts.overlay ?? 'none';
  let overlayNote = '';
  if (overlay === 'hidden-yaw0') {
    const g = walkGraph(L);
    const reached = g.reach(Math.floor(L.spawn.x), Math.floor(L.spawn.z));
    const m = hiddenMap(L, 0, 0, undefined, g.walkable);
    let n = 0;
    let tot = 0;
    for (let z = gz0; z < gz1; z++)
      for (let x = gx0; x < gx1; x++) {
        const k = z * L.width + x;
        if (!g.walkable[k]) continue;
        tot++;
        if (!m.hidden[k]) continue;
        n++;
        // translucent magenta + dark diagonal hatch, so it never reads as a building colour
        cv.rect(PX(x), PY(z), s, s, reached[k] ? [255, 0, 220] : [120, 0, 160], 0.4);
        const step = Math.max(3, Math.round(s / 2));
        for (let yy = 0; yy < s; yy++)
          for (let xx = 0; xx < s; xx++) if ((PX(x) + xx + PY(z) + yy) % step === 0) cv.set(PX(x) + xx, PY(z) + yy, [80, 0, 80], 0.8);
      }
    overlayNote = `overlay hidden-yaw0: magenta = walkable cell hidden from the default camera (dark purple = also unreachable); ${n} of ${tot} walkable cells shown are hidden.`;
  } else if (overlay === 'coverage') {
    const f = coverageField(L);
    const T = DENSITY_TARGETS;
    for (let z = gz0; z < gz1; z++)
      for (let x = gx0; x < gx1; x++) {
        const c = f[z * L.width + x];
        if (c <= T.coverageMax || L.ground[z][x] === 'water') continue;
        const a = Math.min(0.6, 0.15 + ((c - T.coverageMax) / (0.7 - T.coverageMax)) * 0.45);
        cv.rect(PX(x), PY(z), s, s, c > T.windowCoverageMax ? [220, 20, 20] : [240, 140, 20], a);
      }
    const w = coverageReport(L).worst;
    if (w && w.coverage > T.windowCoverageMax) {
      const t = Math.max(2, Math.round(s / 4));
      cv.frame(PX(w.x), PY(w.z), w.w * s, w.d * s, t, [200, 0, 0]);
    }
    overlayNote = `overlay coverage: orange = the 16x16 window around the cell is over ${Math.round(T.coverageMax * 100)}% footprint, red = over ${Math.round(T.windowCoverageMax * 100)}%${w ? `; red frame = densest window at ${w.x},${w.z} (${Math.round(w.coverage * 100)}%)` : ''}.`;
  }

  if (overlay === 'zones') {
    // each zone: translucent fill in its own colour + outline + its number (legend maps numbers to ids)
    L.zones.forEach((zn, i) => {
      const c = hashColour(zn.id);
      for (const r of zn.rects) {
        cv.rect(PX(r.x), PY(r.z), r.w * s, r.d * s, c, 0.35);
        cv.frame(PX(r.x), PY(r.z), r.w * s, r.d * s, Math.max(1, Math.round(s / 6)), shade(c, 0.6));
      }
      const r0 = zn.rects[0];
      if (r0) {
        const label = String(i + 1);
        const k2 = s >= 10 ? 2 : 1;
        cv.rect(PX(r0.x) + 2, PY(r0.z) + 2, textWidth(label, k2) + 2, 5 * k2 + 2, [255, 255, 255], 0.8);
        cv.text(PX(r0.x) + 3, PY(r0.z) + 3, label, k2, [20, 20, 20]);
      }
    });
    overlayNote = L.zones.length ? `overlay zones: ${L.zones.map((zn, i) => `${i + 1}=${zn.id} "${zn.label}"${zn.tags.length ? ` [${zn.tags.join(',')}]` : ''}`).join('; ')}` : 'overlay zones: this port has no zones';
  }
  if (overlay === 'headroom') {
    const f = headroomField(L);
    let none = 0;
    for (let z = gz0; z < gz1; z++)
      for (let x = gx0; x < gx1; x++) {
        const r = f[z * L.width + x];
        if (L.ground[z][x] === 'water' || r === Infinity) continue;
        const c: RGB = r <= 0 ? [220, 20, 20] : r < 8 ? [240, 130, 20] : r < 24 ? [230, 210, 40] : [40, 180, 70];
        if (r <= 0) none++;
        cv.rect(PX(x), PY(z), s, s, c, 0.42);
      }
    overlayNote = `overlay headroom: footprint cells the tightest ${DENSITY_TARGETS.windowSize}x${DENSITY_TARGETS.windowSize} window around a cell can still take before the ${Math.round(DENSITY_TARGETS.windowCoverageMax * 100)}% cap — green >= 24, yellow 8-23, orange 1-7, red none (${none} red cells shown). Ask density_headroom for exact numbers.`;
  }

  // 10-cell scale grid
  for (let x = Math.ceil(gx0 / 10) * 10; x <= gx1; x += 10) cv.rect(PX(x), mT, 1, rows * s, [20, 20, 40], 0.35);
  for (let z = Math.ceil(gz0 / 10) * 10; z <= gz1; z += 10) cv.rect(mL, PY(z), cols * s, 1, [20, 20, 40], 0.35);

  // buildings
  const bt = s >= 8 ? 2 : 1;
  L.buildings.forEach((b, i) => {
    if (b.x + b.w <= gx0 || b.z + b.d <= gz0 || b.x >= gx1 || b.z >= gz1) return;
    const c = colourOf(KIND_RGB, b.kind);
    const x0 = PX(b.x);
    const y0 = PY(b.z);
    const w = b.w * s;
    const h = b.d * s;
    cv.rect(x0, y0, w, h, c);
    // roof ridge hint
    if (s >= 4 && b.roof !== 'flat') {
      const along = b.roof === 'gable' ? b.ridge === 'x' : b.w >= b.d;
      if (along) cv.rect(x0 + s / 2, y0 + h / 2 - 0.5, w - s, 1, shade(c, 0.7));
      else cv.rect(x0 + w / 2 - 0.5, y0 + s / 2, 1, h - s, shade(c, 0.7));
    }
    cv.frame(x0, y0, w, h, bt, isFunctionalKind(b.kind) ? [255, 255, 255] : shade(c, 0.45));
    if (isFunctionalKind(b.kind)) cv.frame(x0 + bt, y0 + bt, w - 2 * bt, h - 2 * bt, 1, shade(c, 0.45));
    // door: a yellow notch on the door side at the door cell
    const dc = doorCell(b);
    const dt = Math.max(2, Math.round(s / 3));
    const dk: RGB = [255, 226, 64];
    if (b.door === 'south') cv.rect(PX(dc.x) + s * 0.2, PY(dc.z) - dt, s * 0.6, dt, dk);
    if (b.door === 'north') cv.rect(PX(dc.x) + s * 0.2, PY(dc.z + 1), s * 0.6, dt, dk);
    if (b.door === 'east') cv.rect(PX(dc.x) - dt, PY(dc.z) + s * 0.2, dt, s * 0.6, dk);
    if (b.door === 'west') cv.rect(PX(dc.x + 1), PY(dc.z) + s * 0.2, dt, s * 0.6, dk);
    if (labels) {
      const label = String(i + 1);
      const tw = textWidth(label, k);
      if (tw + 2 <= w && 5 * k + 2 <= h) {
        const tx = Math.round(x0 + (w - tw) / 2);
        const ty = Math.round(y0 + (h - 5 * k) / 2);
        cv.rect(tx - 1, ty - 1, tw + 2, 5 * k + 2, [255, 255, 255], 0.7);
        cv.text(tx, ty, label, k, [20, 20, 20]);
      }
    }
  });

  // props
  for (const p of L.props) {
    if (isAnchoredProp(p)) {
      // wall props: a short bar on their wall face; span props: a thin line between the anchors; roof props: a small ring
      if (p.span) {
        const [a, b] = [spanEndPoint(L, p.span[0]), spanEndPoint(L, p.span[1])];
        if (!a || !b) continue;
        const n = Math.max(2, Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) * s));
        for (let k = 0; k <= n; k++) {
          const wx = a.x + ((b.x - a.x) * k) / n;
          const wz = a.z + ((b.z - a.z) * k) / n;
          if (wx < gx0 || wz < gz0 || wx >= gx1 || wz >= gz1) continue;
          cv.rect(Math.floor(mL + (wx - gx0) * s), Math.floor(mT + (wz - gz0) * s), Math.max(1, Math.round(s / 8)), Math.max(1, Math.round(s / 8)), hashColour(p.type));
        }
        continue;
      }
      if (!p.attach || p.x < gx0 || p.z < gz0 || p.x >= gx1 || p.z >= gz1) continue;
      const c = hashColour(p.type);
      if (p.attach.side === 'roof') cv.frame(PX(p.x) + s * 0.3, PY(p.z) + s * 0.3, Math.max(2, s * 0.4), Math.max(2, s * 0.4), 1, c);
      else {
        const vert = p.attach.side === 'east' || p.attach.side === 'west';
        const edge = p.attach.side === 'north' ? PY(p.z + 1) - s * 0.2 : p.attach.side === 'south' ? PY(p.z) : p.attach.side === 'west' ? PX(p.x + 1) - s * 0.2 : PX(p.x);
        if (vert) cv.rect(edge, PY(p.z) + s * 0.25, s * 0.2, s * 0.5, c);
        else cv.rect(PX(p.x) + s * 0.25, edge, s * 0.5, s * 0.2, c);
      }
      continue;
    }
    if (propFootprint(p) && propTraits(p.type).footprint === 'rect') {
      // rect props: their whole footprint, hashed colour, framed
      const f = propFootprint(p)!;
      if (f.x + f.w <= gx0 || f.z + f.d <= gz0 || f.x >= gx1 || f.z >= gz1) continue;
      cv.rect(PX(f.x) + 1, PY(f.z) + 1, f.w * s - 2, f.d * s - 2, hashColour(p.type));
      cv.frame(PX(f.x), PY(f.z), f.w * s, f.d * s, Math.max(1, Math.round(s / 6)), [60, 50, 40]);
      continue;
    }
    if (!isBoatProp(p) && propTraits(p.type).footprint === 'free') {
      // other free (floating) props: a small disc at their centre
      if (p.x < gx0 || p.z < gz0 || p.x >= gx1 || p.z >= gz1) continue;
      cv.disc(mL + (p.x - gx0) * s, mT + (p.z - gz0) * s, Math.max(1, s * 0.3), hashColour(p.type));
      continue;
    }
    if (isBoatProp(p)) {
      const [ex, ez] = p.heading === 'x' ? [p.length / 2, p.beam / 2] : [p.beam / 2, p.length / 2];
      if (p.x + ex < gx0 || p.z + ez < gz0 || p.x - ex > gx1 || p.z - ez > gz1) continue;
      const x0 = mL + (p.x - ex - gx0) * s;
      const y0 = mT + (p.z - ez - gz0) * s;
      // hull with pointed bow (towards +heading)
      const W = ex * 2 * s;
      const H = ez * 2 * s;
      for (let yy = 0; yy < H; yy++)
        for (let xx = 0; xx < W; xx++) {
          const u = p.heading === 'x' ? xx / W : yy / H; // along length 0..1
          const v = p.heading === 'x' ? Math.abs(yy / H - 0.5) * 2 : Math.abs(xx / W - 0.5) * 2; // across 0..1
          const half = u > 0.75 ? 1 - (u - 0.75) / 0.25 : 1;
          if (v > half) continue;
          const edge = v > half - 0.25 || u < 0.04;
          cv.set(Math.floor(x0 + xx), Math.floor(y0 + yy), edge ? [92, 58, 32] : [150, 108, 64]);
        }
      continue;
    }
    if (p.x < gx0 || p.z < gz0 || p.x >= gx1 || p.z >= gz1) continue;
    const cx = PX(p.x) + s / 2;
    const cy = PY(p.z) + s / 2;
    const r = s / 2;
    switch (p.type) {
      case 'lantern':
        cv.disc(cx, cy, Math.max(1, r * 0.55), [255, 214, 60], s >= 8 ? [60, 40, 10] : undefined);
        break;
      case 'crate':
        cv.rect(PX(p.x) + s * 0.15, PY(p.z) + s * 0.15, s * 0.7, s * 0.7, (p.stack ?? 1) > 1 ? [150, 100, 52] : [180, 128, 70]);
        if (s >= 6) cv.frame(Math.round(PX(p.x) + s * 0.15), Math.round(PY(p.z) + s * 0.15), Math.round(s * 0.7), Math.round(s * 0.7), 1, [90, 60, 30]);
        break;
      case 'barrel':
        cv.disc(cx, cy, Math.max(1, r * 0.55), [120, 74, 40], s >= 8 ? [60, 36, 20] : undefined);
        break;
      case 'bollard':
        cv.disc(cx, cy, Math.max(1, r * 0.35), [50, 50, 56]);
        break;
      case 'tree':
        cv.disc(cx, cy, Math.max(1, r * 0.9), p.variant === 0 ? [46, 110, 46] : [30, 120, 96], s >= 8 ? [20, 60, 24] : undefined);
        break;
      case 'stall': {
        const c = colourOf(AWNING_RGB, String(p.awning));
        cv.rect(PX(p.x) + s * 0.08, PY(p.z) + s * 0.08, s * 0.84, s * 0.84, c);
        for (let i = 1; i < 4; i += 2) cv.rect(PX(p.x) + s * 0.08 + (i * s * 0.84) / 4, PY(p.z) + s * 0.08, (s * 0.84) / 4, s * 0.84, [245, 240, 230]);
        break;
      }
      case 'wall':
        cv.rect(PX(p.x), PY(p.z), s, s, [112, 102, 92]);
        break;
      case 'tower':
        cv.rect(PX(p.x) - s * 0.1, PY(p.z) - s * 0.1, s * 1.2, s * 1.2, [78, 70, 62]);
        break;
      case 'fountain':
      case 'well':
        cv.disc(cx, cy, Math.max(1, r * 0.7), [70, 150, 210], s >= 8 ? [40, 60, 90] : undefined);
        break;
      default: {
        // types without a dedicated glyph are drawn from their traits: tall blocking = solid grey
        // block, tall walk-through (arch/gate) = hollow frame, low = small hashed square
        const t = propTraits(p.type);
        const tall = propOccluderHeight(p.type, L.style) !== null;
        if (tall && t.blocks) cv.rect(PX(p.x), PY(p.z), s, s, [112, 102, 92]);
        else if (tall) cv.frame(PX(p.x), PY(p.z), s, s, Math.max(1, Math.round(s / 5)), [90, 82, 74]);
        else cv.rect(PX(p.x) + s * 0.25, PY(p.z) + s * 0.25, s * 0.5, s * 0.5, hashColour(p.type));
      }
    }
  }

  // npcs
  for (const n of L.npcs) {
    if (n.x < gx0 || n.z < gz0 || n.x >= gx1 || n.z >= gz1) continue;
    cv.diamond(PX(n.x) + s / 2, PY(n.z) + s / 2, Math.max(1, s * 0.32), colourOf(NPC_RGB, n.palette), [255, 255, 255]);
  }
  // spawn: red ring + cross at its exact (float) position
  {
    const sx = mL + (L.spawn.x - gx0) * s;
    const sy = mT + (L.spawn.z - gz0) * s;
    if (L.spawn.x >= gx0 && L.spawn.z >= gz0 && L.spawn.x <= gx1 && L.spawn.z <= gz1) {
      const rr = Math.max(2, s * 0.45);
      cv.disc(sx, sy, rr, [220, 30, 30]);
      cv.disc(sx, sy, Math.max(1, rr - Math.max(1, s / 6)), [255, 255, 255]);
      cv.rect(sx - rr, sy - 0.5, rr * 2, 1, [220, 30, 30]);
      cv.rect(sx - 0.5, sy - rr, 1, rr * 2, [220, 30, 30]);
    }
  }

  // rulers
  if (labels) {
    const ink: RGB = [40, 40, 40];
    for (let x = Math.ceil(gx0 / 10) * 10; x < gx1; x += 10) {
      cv.rect(PX(x), mT - 2 * k, 1, 2 * k, ink);
      cv.text(PX(x) + 2, k, String(x), k, ink);
    }
    for (let z = Math.ceil(gz0 / 10) * 10; z < gz1; z += 10) {
      cv.rect(mL - 2 * k, PY(z), 2 * k, 1, ink);
      cv.text(1, PY(z) + 2, String(z), k, ink);
    }
  }

  const legend: string[] = [];
  legend.push(
    `preview ${L.width}x${L.depth}${opts.region ? ` region ${gx0},${gz0} ${cols}x${rows}` : ''}: ${cv.w}x${cv.h} px, ${s} px/cell, north up, x east, z south; grid lines every 10 cells${labels ? ' (labelled)' : ''}.`,
  );
  legend.push(
    'key: ground colours (water blue, quay light grey, cobble grey-brown, grass green, sand tan; other types hashed), brighter = higher level (normalised to the level range of this map); thin dark edge = 1-step slope (walkable), thick dark edge = ledge (needs stairs) or waterfront; stairs = 4 bands darkening uphill; buildings coloured by kind, white frame = functional kind, yellow notch = door side; lantern yellow dot, crate brown square, barrel brown dot, bollard small dark dot, wall grey cell, tower dark square, fountain/well blue disc, tree green disc, stall striped awning, boat brown hull (bow = +heading), npc diamond, spawn red ring.',
  );
  const shown = L.buildings.map((b, i) => ({ b, i })).filter(({ b }) => !(b.x + b.w <= gx0 || b.z + b.d <= gz0 || b.x >= gx1 || b.z >= gz1));
  if (overlayNote) legend.push(overlayNote);
  if (shown.length && labels) legend.push('buildings: ' + shown.map(({ b, i }) => `${i + 1}=${b.id}(${b.kind},door ${b.door})`).join(' '));
  return { png: encodePng(cv.w, cv.h, cv.px), width: cv.w, height: cv.h, scale: s, region: { x: gx0, z: gz0, w: cols, d: rows }, legend: legend.join('\n') };
}
