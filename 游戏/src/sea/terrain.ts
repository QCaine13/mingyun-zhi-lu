// Sea-chart terrain builder: stacked fine-coast terraces (1/15 unit per fine pixel),
// navigable rivers, coastal shore distance field, smoothed bathymetry depth texture, and
// greedy-merged 1°x1° blocks with seamless cross-tile global noise & local fog fading.
import * as THREE from 'three';
import { pick, ramp, type Ramp, type RGB } from '../art/pixel.ts';
import type { FineTile } from '../world/fine.ts';
import { riverVertex } from '../world/rivers.ts';
import type { World } from '../world/world.ts';
import { FINE_PER_UNIT, frameOf, hash2, vnoise, type Frame } from './coords.ts';
import { fadeUnderFog } from './fog.ts';

export const STEP = 0.12;
export const ELEV_HEIGHT = [0.1, 0.35, 0.8, 1.3, 1.8] as const;
const SEA_FLOOR = -0.15;
export const BLOCK = 120;
export const DEPTH_MARGIN = 8;

export const Kind = { Sea: 0, Land: 1, Inland: 2 } as const;
export type Kind = (typeof Kind)[keyof typeof Kind];

export interface TerrainOptions {
  minRiverGrade: 1 | 2 | 3;
  reliefNoise: boolean;
}

export interface Terrain {
  frame: Frame;
  side: number;
  kind: Uint8Array;
  inland: Uint8Array;
  riverPix: Uint8Array;
  level: Uint8Array;
  h: Float32Array;
  texture: THREE.DataTexture;
  shore: THREE.DataTexture;
  depth: THREE.DataTexture;
  blocks: THREE.Mesh[];
  river: THREE.BufferGeometry;
  material: THREE.MeshLambertMaterial;
  stats: {
    totalMs: number;
    triangles: number;
    riverTriangles: number;
  };
  dispose(): void;
}

function surface(t: Pick<Terrain, 'kind' | 'level'>, i: number): number {
  const k = t.kind[i];
  if (k === Kind.Land) return t.level[i] * STEP;
  if (k === Kind.Inland) return t.level[i] * STEP - 0.04;
  return SEA_FLOOR;
}

export function surfaceAtPixel(t: Terrain, px: number, py: number): number {
  if (px < 0 || py < 0 || px >= t.side || py >= t.side) return 0;
  return Math.max(0, surface(t, py * t.side + px));
}

const GRASS = ramp('#1b2d1f', '#264026', '#34572c', '#466f33', '#5c873b', '#76a046', '#93b85a');
const DRY = ramp('#33361f', '#4a4c29', '#626234', '#7b7841', '#948e52', '#a9a165', '#bdb47c');
const SCRUB = ramp('#2a2a1a', '#3d3a22', '#55502d', '#6e6539', '#877a48', '#9f9059');
const BROWN = ramp('#4a3d2e', '#5f4f3c', '#76644d', '#8d7a60', '#a49176', '#b9a88d');
const ROCK = ramp('#222632', '#303644', '#414958', '#56606c', '#6e7984', '#8893a0', '#a4adb8');
const SNOW = ramp('#8592a3', '#a9b5c3', '#cbd4de', '#e5ebf0', '#f5f7f9');
const SAND = ramp('#6f5a44', '#8b7254', '#a68b66', '#bea27a', '#d2b98f', '#e2cda5');
const LEAF = ramp('#1d3322', '#26432a', '#305532', '#3c6838', '#4c7c40');
const WET = ramp('#2b3d48', '#3b5361', '#4f6a78');

function landRamp(h: number, dry: boolean, gpx: number, gpy: number): Ramp {
  const j = (hash2(gpx, gpy, 7) - 0.5) * 0.1;
  const v = h + j;
  if (v > 1.5) return SNOW;
  if (v > 1.0) return ROCK;
  if (v > 0.62) return BROWN;
  if (v > 0.42) return dry ? DRY : SCRUB;
  return dry ? DRY : GRASS;
}

export function buildTerrain(
  world: World,
  tile: FineTile,
  opts: TerrainOptions,
  fog?: { mask: THREE.Texture; tint: { value: THREE.Color } },
): Terrain {
  const t0 = performance.now();
  const frame = frameOf(tile);
  const S = tile.side;
  const N = S * S;
  const kind = new Uint8Array(N);
  const inland = new Uint8Array(N);
  const riverPix = new Uint8Array(N);
  const level = new Uint8Array(N);
  const h = new Float32Array(N);
  const W = world.grid.width;
  const gpx0 = frame.cellX0 * FINE_PER_UNIT;
  const gpy0 = frame.cellY0 * FINE_PER_UNIT;

  if (tile.fill === 'mixed') for (let i = 0; i < N; i++) kind[i] = (tile.land[i >> 3] >> (i & 7)) & 1;
  else kind.fill(tile.fill === 'land' ? 1 : 0);

  if (tile.fill !== 'water') {
    for (let py = 0; py < S; py++) {
      const gy = Math.min(world.grid.height - 1, Math.max(0, frame.cellY0 + Math.floor(py / FINE_PER_UNIT)));
      for (let px = 0; px < S; px++) {
        const i = py * S + px;
        if (kind[i] !== Kind.Sea) continue;
        const gx = (frame.cellX0 + Math.floor(px / FINE_PER_UNIT) + W) % W;
        if (world.mask[gy * W + gx] !== 1) {
          kind[i] = Kind.Inland;
          inland[i] = 1;
        }
      }
    }

    const queue = new Int32Array(N);
    let head = 0;
    let tail = 0;
    const seen = new Uint8Array(N);
    for (let i = 0; i < N; i++) if (kind[i] === Kind.Sea) (seen[i] = 1), (queue[tail++] = i);
    while (head < tail) {
      const i = queue[head++];
      const x = i % S;
      const y = (i - x) / S;
      const visit = (j: number) => {
        if (seen[j] || kind[j] !== Kind.Inland) return;
        seen[j] = 1;
        kind[j] = Kind.Sea;
        inland[j] = 0;
        queue[tail++] = j;
      };
      if (x > 0) visit(i - 1);
      if (x < S - 1) visit(i + 1);
      if (y > 0) visit(i - S);
      if (y < S - 1) visit(i + S);
    }

    const R = world.rivers;
    if (R) {
      for (const reach of tile.riverReaches) {
        const g = R.grades[reach];
        if (g < opts.minRiverGrade) continue;
        const w = g === 3 ? 3 : g === 2 ? 2 : 1;
        for (let v = R.offsets[reach]; v < R.offsets[reach + 1] - 1; v++) {
          const a = riverVertex(R, v);
          const b = riverVertex(R, v + 1);
          const ax = (a[0] - frame.west) * 120;
          const ay = (frame.north - a[1]) * 120;
          const bx = (b[0] - frame.west) * 120;
          const by = (frame.north - b[1]) * 120;
          const n = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) / 0.35));
          for (let s = 0; s <= n; s++) {
            const x = ax + ((bx - ax) * s) / n;
            const y = ay + ((by - ay) * s) / n;
            const x0 = Math.floor(x - (w - 1) / 2);
            const y0 = Math.floor(y - (w - 1) / 2);
            for (let yy = y0; yy < y0 + w; yy++) {
              for (let xx = x0; xx < x0 + w; xx++) {
                if (xx < 0 || yy < 0 || xx >= S || yy >= S) continue;
                const i = yy * S + xx;
                if (kind[i] === Kind.Land) {
                  kind[i] = Kind.Inland;
                  inland[i] = 1;
                  riverPix[i] = 1;
                }
              }
            }
          }
        }
      }
    }

    const CN = frame.units + 2;
    const cellH = new Float32Array(CN * CN);
    for (let cy = -1; cy <= frame.units; cy++) {
      for (let cx = -1; cx <= frame.units; cx++) {
        const gy = Math.min(world.grid.height - 1, Math.max(0, frame.cellY0 + cy));
        const gx = (frame.cellX0 + cx + W) % W;
        const gi = gy * W + gx;
        cellH[(cy + 1) * CN + (cx + 1)] = world.mask[gi] === 0 ? ELEV_HEIGHT[world.relief[gi]] : 0;
      }
    }
    for (let py = 0; py < S; py++) {
      const v = (py + 0.5) / FINE_PER_UNIT - 0.5;
      const iy = Math.floor(v);
      const fy = v - iy;
      for (let px = 0; px < S; px++) {
        const u = (px + 0.5) / FINE_PER_UNIT - 0.5;
        const ix = Math.floor(u);
        const fx = u - ix;
        const r0 = (iy + 1) * CN + (ix + 1);
        const r1 = r0 + CN;
        let hv = (cellH[r0] * (1 - fx) + cellH[r0 + 1] * fx) * (1 - fy) + (cellH[r1] * (1 - fx) + cellH[r1 + 1] * fx) * fy;
        if (opts.reliefNoise && hv > 0.05) {
          const gpx = gpx0 + px;
          const gpy = gpy0 + py;
          hv = Math.max(0.05, hv + (vnoise(gpx / 37, gpy / 37, 3) - 0.5) * 0.3 * Math.min(1, hv * 2) + (vnoise(gpx / 11, gpy / 11, 4) - 0.5) * 0.08);
        }
        const i = py * S + px;
        h[i] = hv;
        const q = Math.round(hv / STEP);
        if (kind[i] === Kind.Land) level[i] = Math.max(1, q);
        else if (kind[i] === Kind.Inland) {
          level[i] = Math.max(0, q - 1);
          if (level[i] === 0) kind[i] = Kind.Sea;
        }
      }
    }
    for (let py = 0; py < S; py++) {
      for (let px = 0; px < S; px++) {
        const i = py * S + px;
        if (kind[i] !== Kind.Inland) continue;
        let m = level[i];
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const x = px + dx;
          const y = py + dy;
          if (x < 0 || y < 0 || x >= S || y >= S) continue;
          const j = y * S + x;
          if (kind[j] === Kind.Land) m = Math.min(m, Math.max(0, level[j] - 1));
        }
        level[i] = m;
        if (m === 0) kind[i] = Kind.Sea;
      }
    }
  }

  // Texture (tiny 1x1 when pure water tile to keep memory negligible)
  const texBytes = tile.fill === 'water' ? new Uint8Array([0, 0, 0, 255]) : new Uint8Array(N * 4);
  if (tile.fill !== 'water') {
    for (let py = 0; py < S; py++) {
      const lat = frame.north - (py + 0.5) / 120;
      const gpy = gpy0 + py;
      for (let px = 0; px < S; px++) {
        const gpx = gpx0 + px;
        const i = py * S + px;
        const k = kind[i];
        let c: RGB;
        if (k !== Kind.Land) c = pick(WET, 0.5 + (hash2(gpx, gpy, 2) - 0.5) * 0.4, gpx, gpy, 0.5);
        else {
          const hv = h[i];
          const L = level[i];
          const aridity = Math.min(0.85, Math.max(0, (38.3 - Math.abs(lat)) / 2.6));
          const dry = vnoise(gpx / 45, gpy / 45, 11) * 0.7 + hash2(gpx, gpy, 13) * 0.3 < aridity;
          let r = landRamp(hv, dry, gpx, gpy);
          let v = 0.52 + (vnoise(gpx / 9, gpy / 9, 5) - 0.5) * 0.28 + (hash2(gpx, gpy, 6) - 0.5) * 0.12 + (L % 2) * 0.05;
          const lower = (x: number, y: number) => {
            if (x < 0 || y < 0 || x >= S || y >= S) return false;
            const j = y * S + x;
            return kind[j] !== Kind.Land || level[j] < L;
          };
          const sea = (x: number, y: number) => x >= 0 && y >= 0 && x < S && y < S && kind[y * S + x] !== Kind.Land && !inland[y * S + x];
          const coast = sea(px + 1, py) || sea(px - 1, py) || sea(px, py + 1) || sea(px, py - 1);
          if (coast) {
            r = L <= 2 ? SAND : ROCK;
            v = L <= 2 ? 0.7 + (hash2(gpx, gpy, 8) - 0.5) * 0.2 : 0.45;
          } else {
            if (r === GRASS || r === SCRUB) {
              const f = vnoise(gpx / 14, gpy / 14, 9);
              if (f > 0.6 && hash2(gpx, gpy, 10) < (f - 0.55) * 1.3) {
                r = LEAF;
                v = 0.35 + hash2(gpx, gpy, 12) * 0.3;
              }
            }
            if (lower(px, py + 1)) v += 0.16;
            else if (!lower(px, py - 1) && py > 0 && kind[(py - 1) * S + px] === Kind.Land && level[(py - 1) * S + px] > L) v -= 0.12;
          }
          c = pick(r, Math.min(1, Math.max(0, v)), gpx, gpy, 0.5);
        }
        texBytes[i * 4] = c[0];
        texBytes[i * 4 + 1] = c[1];
        texBytes[i * 4 + 2] = c[2];
        texBytes[i * 4 + 3] = 255;
      }
    }
  }
  const texSide = tile.fill === 'water' ? 1 : S;
  const texture = new THREE.DataTexture(texBytes, texSide, texSide, THREE.RGBAFormat, THREE.UnsignedByteType);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.magFilter = THREE.NearestFilter;
  texture.minFilter = THREE.NearestFilter;
  texture.generateMipmaps = false;
  texture.flipY = false;
  texture.needsUpdate = true;

  // Shore distance field (1x1 max-distance when pure water)
  let shore: THREE.DataTexture;
  if (tile.fill === 'water') {
    shore = new THREE.DataTexture(new Uint8Array([255, 0]), 1, 1, THREE.RGFormat, THREE.UnsignedByteType);
  } else {
    const d = new Float32Array(N);
    for (let i = 0; i < N; i++) d[i] = kind[i] === Kind.Land ? 0 : 1e6;
    const A = 1;
    const B = Math.SQRT2;
    for (let y = 0; y < S; y++) {
      for (let x = 0; x < S; x++) {
        const i = y * S + x;
        let v = d[i];
        if (v === 0) continue;
        if (x > 0) v = Math.min(v, d[i - 1] + A);
        if (y > 0) v = Math.min(v, d[i - S] + A);
        if (x > 0 && y > 0) v = Math.min(v, d[i - S - 1] + B);
        if (x < S - 1 && y > 0) v = Math.min(v, d[i - S + 1] + B);
        d[i] = v;
      }
    }
    for (let y = S - 1; y >= 0; y--) {
      for (let x = S - 1; x >= 0; x--) {
        const i = y * S + x;
        let v = d[i];
        if (v === 0) continue;
        if (x < S - 1) v = Math.min(v, d[i + 1] + A);
        if (y < S - 1) v = Math.min(v, d[i + S] + A);
        if (x < S - 1 && y < S - 1) v = Math.min(v, d[i + S + 1] + B);
        if (x > 0 && y < S - 1) v = Math.min(v, d[i + S - 1] + B);
        d[i] = v;
      }
    }
    const sh = new Uint8Array(N * 2);
    for (let i = 0; i < N; i++) {
      sh[i * 2] = Math.min(255, Math.round(Math.min(d[i], 31.9) * 8));
      sh[i * 2 + 1] = kind[i] === Kind.Inland || riverPix[i] ? 255 : 0;
    }
    shore = new THREE.DataTexture(sh, S, S, THREE.RGFormat, THREE.UnsignedByteType);
  }
  shore.magFilter = THREE.NearestFilter;
  shore.minFilter = THREE.NearestFilter;
  shore.generateMipmaps = false;
  shore.colorSpace = THREE.NoColorSpace;
  shore.flipY = false;
  shore.unpackAlignment = 1;
  shore.needsUpdate = true;

  // Bathymetry depth field (smoothed across tile halo so adjacent tiles align cleanly)
  const DN = frame.units + DEPTH_MARGIN * 2;
  const dep = new Uint8Array(DN * DN);
  for (let cy = 0; cy < DN; cy++) {
    for (let cx = 0; cx < DN; cx++) {
      const gy = Math.min(world.grid.height - 1, Math.max(0, frame.cellY0 + cy - DEPTH_MARGIN));
      const gx = (frame.cellX0 + cx - DEPTH_MARGIN + W) % W;
      const gi = gy * W + gx;
      dep[cy * DN + cx] = world.mask[gi] === 1 ? world.relief[gi] * 63 : 0;
    }
  }
  const UP = 4;
  const DS = DN * UP;
  let up = new Float32Array(DS * DS);
  for (let y = 0; y < DS; y++) {
    for (let x = 0; x < DS; x++) {
      const u = (x + 0.5) / UP - 0.5;
      const v = (y + 0.5) / UP - 0.5;
      const ix = Math.max(0, Math.min(DN - 2, Math.floor(u)));
      const iy = Math.max(0, Math.min(DN - 2, Math.floor(v)));
      const fx = Math.max(0, Math.min(1, u - ix));
      const fy = Math.max(0, Math.min(1, v - iy));
      const a = dep[iy * DN + ix];
      const b = dep[iy * DN + ix + 1];
      const c = dep[(iy + 1) * DN + ix];
      const e = dep[(iy + 1) * DN + ix + 1];
      up[y * DS + x] = (a * (1 - fx) + b * fx) * (1 - fy) + (c * (1 - fx) + e * fx) * fy;
    }
  }
  for (let pass = 0; pass < 2; pass++) {
    const R = 3;
    const tmp = new Float32Array(DS * DS);
    for (let y = 0; y < DS; y++) {
      for (let x = 0; x < DS; x++) {
        let sum = 0;
        let n = 0;
        for (let k = -R; k <= R; k++) {
          const xx = x + k;
          if (xx < 0 || xx >= DS) continue;
          sum += up[y * DS + xx];
          n++;
        }
        tmp[y * DS + x] = sum / n;
      }
    }
    for (let y = 0; y < DS; y++) {
      for (let x = 0; x < DS; x++) {
        let sum = 0;
        let n = 0;
        for (let k = -R; k <= R; k++) {
          const yy = y + k;
          if (yy < 0 || yy >= DS) continue;
          sum += tmp[yy * DS + x];
          n++;
        }
        up[y * DS + x] = sum / n;
      }
    }
  }
  const depBytes = new Uint8Array(DS * DS);
  for (let i = 0; i < DS * DS; i++) depBytes[i] = Math.round(up[i]);
  up = new Float32Array(0);
  const depth = new THREE.DataTexture(depBytes, DS, DS, THREE.RedFormat, THREE.UnsignedByteType);
  depth.magFilter = THREE.LinearFilter;
  depth.minFilter = THREE.LinearFilter;
  depth.generateMipmaps = false;
  depth.colorSpace = THREE.NoColorSpace;
  depth.flipY = false;
  depth.unpackAlignment = 1;
  depth.needsUpdate = true;

  const material = landMaterial(texture, frame);
  if (fog) fadeUnderFog(material, fog.mask, frame.units, fog.tint);

  const t: Terrain = {
    frame,
    side: S,
    kind,
    inland,
    riverPix,
    level,
    h,
    texture,
    shore,
    depth,
    blocks: [],
    river: new THREE.BufferGeometry(),
    material,
    stats: { totalMs: 0, triangles: 0, riverTriangles: 0 },
    dispose() {
      this.texture.dispose();
      this.shore.dispose();
      this.depth.dispose();
      this.material.dispose();
      this.river.dispose();
      for (const b of this.blocks) b.geometry.dispose();
    },
  };

  if (tile.fill !== 'water') {
    const nb = S / BLOCK;
    for (let bz = 0; bz < nb; bz++) {
      for (let bx = 0; bx < nb; bx++) {
        const geo = blockGeometry(t, bx * BLOCK, bz * BLOCK, BLOCK, Kind.Land, true);
        const tris = geo.index ? geo.index.count / 3 : 0;
        if (!tris) {
          geo.dispose();
          continue;
        }
        const m = new THREE.Mesh(geo, material);
        m.name = `land:${bx},${bz}`;
        m.castShadow = true;
        m.receiveShadow = true;
        t.blocks.push(m);
        t.stats.triangles += tris;
      }
    }
    t.river = blockGeometry(t, 0, 0, S, Kind.Inland, false);
    t.stats.riverTriangles = t.river.index ? t.river.index.count / 3 : 0;
  }
  t.stats.totalMs = performance.now() - t0;
  return t;
}

function blockGeometry(t: Terrain, x0: number, y0: number, n: number, want: Kind, walls: boolean): THREE.BufferGeometry {
  const S = t.side;
  const pos: number[] = [];
  const nor: number[] = [];
  const uv: number[] = [];
  const col: number[] = [];
  const idx: number[] = [];
  const U = 1 / FINE_PER_UNIT;
  const quad = (p: number[][], nn: number[], uvs: number[][], c: number[]) => {
    const b = pos.length / 3;
    for (let k = 0; k < 4; k++) {
      pos.push(p[k][0], p[k][1], p[k][2]);
      nor.push(nn[0], nn[1], nn[2]);
      uv.push(uvs[k][0], uvs[k][1]);
      col.push(c[k], c[k], c[k]);
    }
    idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
  };
  const done = new Uint8Array(n * n);
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      if (done[y * n + x]) continue;
      const i = (y0 + y) * S + x0 + x;
      if (t.kind[i] !== want) continue;
      const L = t.level[i];
      const same = (xx: number, yy: number) => {
        if (done[yy * n + xx]) return false;
        const j = (y0 + yy) * S + x0 + xx;
        return t.kind[j] === want && t.level[j] === L;
      };
      let w = 1;
      while (x + w < n && same(x + w, y)) w++;
      let hgt = 1;
      outer: while (y + hgt < n) {
        for (let k = 0; k < w; k++) if (!same(x + k, y + hgt)) break outer;
        hgt++;
      }
      for (let yy = y; yy < y + hgt; yy++) for (let xx = x; xx < x + w; xx++) done[yy * n + xx] = 1;
      const yv = surface(t, i);
      const ax = (x0 + x) * U;
      const bx = (x0 + x + w) * U;
      const az = (y0 + y) * U;
      const bz = (y0 + y + hgt) * U;
      const u0 = (x0 + x) / S;
      const u1 = (x0 + x + w) / S;
      const v0 = (y0 + y) / S;
      const v1 = (y0 + y + hgt) / S;
      quad([[ax, yv, bz], [bx, yv, bz], [bx, yv, az], [ax, yv, az]], [0, 1, 0], [[u0, v1], [u1, v1], [u1, v0], [u0, v0]], [1, 1, 1, 1]);
    }
  }
  if (walls) {
    const hAt = (px: number, py: number) => (px < 0 || py < 0 || px >= S || py >= S ? SEA_FLOOR : surface(t, py * S + px));
    const solid = (i: number) => t.kind[i] !== Kind.Sea;
    const TOP = 0.82;
    const BOT = 0.5;
    for (const dir of [1, -1]) {
      for (let y = 0; y < n; y++) {
        const py = y0 + y;
        let run = -1;
        let rh0 = 0;
        let rh1 = 0;
        const flush = (endX: number) => {
          if (run < 0) return;
          const z = (dir > 0 ? py + 1 : py) * U;
          const ax = (x0 + run) * U;
          const bx = (x0 + endX) * U;
          const vv = (py + 0.5) / S;
          const ua = (x0 + run) / S;
          const ub = (x0 + endX) / S;
          if (dir > 0) quad([[ax, rh0, z], [bx, rh0, z], [bx, rh1, z], [ax, rh1, z]], [0, 0, 1], [[ua, vv], [ub, vv], [ub, vv], [ua, vv]], [BOT, BOT, TOP, TOP]);
          else quad([[bx, rh0, z], [ax, rh0, z], [ax, rh1, z], [bx, rh1, z]], [0, 0, -1], [[ub, vv], [ua, vv], [ua, vv], [ub, vv]], [BOT, BOT, TOP, TOP]);
          run = -1;
        };
        for (let x = 0; x < n; x++) {
          const px = x0 + x;
          const i = py * S + px;
          let h0 = 0;
          let h1 = 0;
          let on = false;
          if (solid(i)) {
            h1 = surface(t, i);
            h0 = hAt(px, py + dir);
            on = h1 > h0 + 1e-6;
          }
          if (on && run >= 0 && h0 === rh0 && h1 === rh1) continue;
          flush(x);
          if (on) {
            run = x;
            rh0 = h0;
            rh1 = h1;
          }
        }
        flush(n);
      }
    }
    for (const dir of [1, -1]) {
      for (let x = 0; x < n; x++) {
        const px = x0 + x;
        let run = -1;
        let rh0 = 0;
        let rh1 = 0;
        const flush = (endY: number) => {
          if (run < 0) return;
          const xw = (dir > 0 ? px + 1 : px) * U;
          const az = (y0 + run) * U;
          const bz = (y0 + endY) * U;
          const uu = (px + 0.5) / S;
          const va = (y0 + run) / S;
          const vb = (y0 + endY) / S;
          if (dir > 0) quad([[xw, rh0, bz], [xw, rh0, az], [xw, rh1, az], [xw, rh1, bz]], [1, 0, 0], [[uu, vb], [uu, va], [uu, va], [uu, vb]], [BOT, BOT, TOP, TOP]);
          else quad([[xw, rh0, az], [xw, rh0, bz], [xw, rh1, bz], [xw, rh1, az]], [-1, 0, 0], [[uu, va], [uu, vb], [uu, vb], [uu, va]], [BOT, BOT, TOP, TOP]);
          run = -1;
        };
        for (let y = 0; y < n; y++) {
          const py = y0 + y;
          const i = py * S + px;
          let h0 = 0;
          let h1 = 0;
          let on = false;
          if (solid(i)) {
            h1 = surface(t, i);
            h0 = hAt(px + dir, py);
            on = h1 > h0 + 1e-6;
          }
          if (on && run >= 0 && h0 === rh0 && h1 === rh1) continue;
          flush(y);
          if (on) {
            run = y;
            rh0 = h0;
            rh1 = h1;
          }
        }
        flush(n);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(pos.length / 3 > 65535 ? new THREE.Uint32BufferAttribute(idx, 1) : new THREE.Uint16BufferAttribute(idx, 1));
  g.computeBoundingSphere();
  g.computeBoundingBox();
  return g;
}

function landMaterial(map: THREE.Texture, frame: Frame): THREE.MeshLambertMaterial {
  const m = new THREE.MeshLambertMaterial({ map, vertexColors: true });
  m.name = 'sea:land';
  const origin = { value: new THREE.Vector2(frame.cellX0, frame.cellY0) };
  m.onBeforeCompile = (s) => {
    s.uniforms.uLandOrigin = origin;
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vLandLocal;\nvarying float vLandUp;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvLandLocal = transformed;\nvLandUp = normal.y;');
    s.fragmentShader = s.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
uniform vec2 uLandOrigin;
varying vec3 vLandLocal;
varying float vLandUp;
float landHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }`,
      )
      .replace(
        '#include <map_fragment>',
        `#include <map_fragment>
if (vLandUp < 0.5) {
  float ty = floor(vLandLocal.y * ${FINE_PER_UNIT}.0 + 0.001);
  float tx = floor((vLandLocal.x + uLandOrigin.x + vLandLocal.z + uLandOrigin.y) * ${FINE_PER_UNIT}.0);
  float strata = mod(ty, 3.0) < 0.5 ? 0.86 : 1.0;
  float grain = 0.9 + 0.2 * landHash(vec2(floor(tx / 2.0), ty));
  vec3 earth = vec3(0.30, 0.22, 0.15);
  diffuseColor.rgb = mix(diffuseColor.rgb, earth, 0.45) * strata * grain;
}`,
      );
  };
  m.customProgramCacheKey = () => 'sea-land-local-v2';
  return m;
}
