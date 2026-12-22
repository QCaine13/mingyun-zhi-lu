// Miniature coastal townlets per tile (1 merged mesh + 1 window-lights mesh, faded under fog)
// and projected DOM labels filtered to discovered / sighted ports.
import * as THREE from 'three';
import type { Port } from '../world/ports.ts';
import type { World } from '../world/world.ts';
import { FINE_PER_UNIT, hash2, toWorld, type Frame } from './coords.ts';
import { fadeUnderFog } from './fog.ts';
import { Kind, surfaceAtPixel, type Terrain } from './terrain.ts';

export interface Landmark {
  port: Port;
  playable: boolean;
  /** Tile-local coordinates inside the owning tile group. */
  x: number;
  z: number;
  top: number;
}

type C3 = [number, number, number];
const col = (h: string): C3 => {
  const c = new THREE.Color(h);
  return [c.r, c.g, c.b];
};
const WALL_IB = col('#e9e2d0');
const WALL_IB2 = col('#d8c9a8');
const ROOF_IB = col('#b4553a');
const WALL_AR = col('#efe9dc');
const WALL_AR2 = col('#d9c7a0');
const ROOF_AR = col('#cfc3a8');
const WALL_OC = col('#e6d2aa');
const ROOF_OC = col('#9c6848');
const STONE = col('#9c9282');
const POLE = col('#3a2c22');
const FLAG_IB = col('#c8402e');
const FLAG_AR = col('#2f7a4a');
const FLAG_OT = col('#325e94');

class Builder {
  pos: number[] = [];
  nor: number[] = [];
  colr: number[] = [];
  tri(a: C3, b: C3, c: C3, cl: C3) {
    const n = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2])
      .cross(new THREE.Vector3(c[0] - a[0], c[1] - a[1], c[2] - a[2]))
      .normalize();
    for (const p of [a, b, c]) {
      this.pos.push(...p);
      this.nor.push(n.x, n.y, n.z);
      this.colr.push(...cl);
    }
  }
  quad(a: C3, b: C3, c: C3, d: C3, cl: C3) {
    this.tri(a, b, c, cl);
    this.tri(a, c, d, cl);
  }
  box(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, cl: C3, top?: C3) {
    const s = (k: number): C3 => [cl[0] * k, cl[1] * k, cl[2] * k];
    this.quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], cl);
    this.quad([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], s(0.8));
    this.quad([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], s(0.9));
    this.quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], s(0.9));
    this.quad([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], top ?? cl);
  }
  gable(x0: number, y: number, z0: number, x1: number, z1: number, rise: number, cl: C3, wall: C3) {
    const zm = (z0 + z1) / 2;
    const o = 0.008;
    this.quad([x0 - o, y, z1 + o], [x1 + o, y, z1 + o], [x1 + o, y + rise, zm], [x0 - o, y + rise, zm], cl);
    this.quad([x1 + o, y, z0 - o], [x0 - o, y, z0 - o], [x0 - o, y + rise, zm], [x1 + o, y + rise, zm], cl);
    this.tri([x1, y, z1], [x1, y, z0], [x1, y + rise, zm], wall);
    this.tri([x0, y, z0], [x0, y, z1], [x0, y + rise, zm], wall);
  }
  pyramid(x0: number, y: number, z0: number, x1: number, z1: number, rise: number, cl: C3) {
    const xm = (x0 + x1) / 2;
    const zm = (z0 + z1) / 2;
    const apex: C3 = [xm, y + rise, zm];
    this.tri([x0, y, z1], [x1, y, z1], apex, cl);
    this.tri([x1, y, z1], [x1, y, z0], apex, cl);
    this.tri([x1, y, z0], [x0, y, z0], apex, cl);
    this.tri([x0, y, z0], [x0, y, z1], apex, cl);
  }
  geometry(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.colr, 3));
    g.computeBoundingSphere();
    return g;
  }
}

function landSpot(t: Terrain, f: Frame, port: Port): { px: number; py: number } {
  const w = toWorld(f, port.location);
  const cx = Math.floor(w.x * FINE_PER_UNIT);
  const cy = Math.floor(w.z * FINE_PER_UNIT);
  for (let r = 0; r < 30; r++) {
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
        const x = cx + dx;
        const y = cy + dy;
        if (x < 0 || y < 0 || x >= t.side || y >= t.side) continue;
        if (t.kind[y * t.side + x] === Kind.Land) return { px: x, py: y };
      }
    }
  }
  return { px: cx, py: cy };
}

export function portsInTile(world: World, f: Frame): Port[] {
  return world.ports.filter(
    (p) => p.location[0] >= f.west && p.location[0] < f.west + 10 && p.location[1] <= f.north && p.location[1] > f.north - 10,
  );
}

export interface TileLandmarks {
  mesh: THREE.Mesh;
  windows: THREE.Mesh;
  material: THREE.MeshLambertMaterial;
  windowMaterial: THREE.MeshLambertMaterial;
  marks: Landmark[];
  dispose(): void;
}

export function buildLandmarks(
  world: World,
  t: Terrain,
  f: Frame,
  playablePorts: ReadonlySet<string>,
  fog?: { mask: THREE.Texture; tint: { value: THREE.Color } },
): TileLandmarks {
  const b = new Builder();
  const win = new Builder();
  const marks: Landmark[] = [];
  for (const port of portsInTile(world, f)) {
    const playable = playablePorts.has(port.id);
    const arab = port.style === 'arabian';
    const warm = port.style === 'swahili' || port.style === 'indian';
    const wallA = arab ? WALL_AR : warm ? WALL_OC : WALL_IB;
    const wallB = arab ? WALL_AR2 : warm ? WALL_IB2 : WALL_IB2;
    const roof = arab ? ROOF_AR : warm ? ROOF_OC : ROOF_IB;

    const { px, py } = landSpot(t, f, port);
    const cx = (px + 0.5) / FINE_PER_UNIT;
    const cz = (py + 0.5) / FINE_PER_UNIT;
    const seed = port.source.recordId;
    const scale = playable ? 1 : 0.72;
    const count = playable ? (port.tier === 'L' ? 11 : 8) : port.tier === 'L' ? 5 : port.tier === 'M' ? 4 : 3;
    const radius = (playable ? 0.42 : 0.24) * (port.tier === 'L' ? 1.1 : 1);
    let top = 0;

    let placed = 0;
    for (let k = 0; placed < count && k < count * 12; k++) {
      const a = hash2(seed, k, 1) * Math.PI * 2;
      const r = Math.sqrt(hash2(seed, k, 2)) * radius;
      const x = cx + Math.cos(a) * r;
      const z = cz + Math.sin(a) * r;
      const ix = Math.floor(x * FINE_PER_UNIT);
      const iz = Math.floor(z * FINE_PER_UNIT);
      if (ix < 0 || iz < 0 || ix >= t.side || iz >= t.side || t.kind[iz * t.side + ix] !== Kind.Land) continue;
      placed++;
      const y = surfaceAtPixel(t, ix, iz);
      const w = (0.07 + hash2(seed, k, 3) * 0.05) * scale;
      const d = (0.06 + hash2(seed, k, 4) * 0.04) * scale;
      const hh = (0.06 + hash2(seed, k, 5) * 0.05) * scale;
      const wall = hash2(seed, k, 6) < 0.3 ? wallB : wallA;
      b.box(x - w / 2, y - 0.02, z - d / 2, x + w / 2, y + hh, z + d / 2, wall, arab ? ROOF_AR : undefined);
      if (!arab) b.gable(x - w / 2, y + hh, z - d / 2, x + w / 2, z + d / 2, d * 0.45, roof, wall);
      const ww = 0.014 * scale;
      win.quad(
        [x - ww, y + hh * 0.35, z + d / 2 + 0.002],
        [x + ww, y + hh * 0.35, z + d / 2 + 0.002],
        [x + ww, y + hh * 0.35 + ww * 1.6, z + d / 2 + 0.002],
        [x - ww, y + hh * 0.35 + ww * 1.6, z + d / 2 + 0.002],
        [1, 1, 1],
      );
      top = Math.max(top, y + hh + (arab ? 0 : d * 0.45));
    }

    const y0 = surfaceAtPixel(t, px, py);
    const tw = (arab ? 0.045 : 0.06) * scale;
    const th = (arab ? 0.34 : 0.26) * scale;
    b.box(cx - tw / 2, y0 - 0.02, cz - tw / 2, cx + tw / 2, y0 + th, cz + tw / 2, arab ? WALL_AR : STONE);
    if (arab) b.box(cx - tw * 0.7, y0 + th, cz - tw * 0.7, cx + tw * 0.7, y0 + th + 0.02, cz + tw * 0.7, WALL_AR2);
    else b.pyramid(cx - tw / 2 - 0.006, y0 + th, cz - tw / 2 - 0.006, cx + tw / 2 + 0.006, cz + tw / 2 + 0.006, 0.08 * scale, roof);
    top = Math.max(top, y0 + th + 0.08);

    if (playable) {
      const fx = cx + 0.12;
      const fz = cz + 0.06;
      const fy = surfaceAtPixel(t, Math.floor(fx * FINE_PER_UNIT), Math.floor(fz * FINE_PER_UNIT));
      b.box(fx - 0.006, fy, fz - 0.006, fx + 0.006, fy + 0.36, fz + 0.006, POLE);
      const fc = arab ? FLAG_AR : port.style === 'iberian' ? FLAG_IB : FLAG_OT;
      b.quad([fx, fy + 0.36, fz], [fx + 0.13, fy + 0.35, fz], [fx + 0.13, fy + 0.28, fz], [fx, fy + 0.29, fz], fc);
      b.quad([fx + 0.13, fy + 0.35, fz], [fx, fy + 0.36, fz], [fx, fy + 0.29, fz], [fx + 0.13, fy + 0.28, fz], fc);
      top = Math.max(top, fy + 0.36);
    }
    marks.push({ port, playable, x: cx, z: cz, top });
  }

  const material = new THREE.MeshLambertMaterial({ vertexColors: true });
  material.name = 'sea:townlets';
  const windowMaterial = new THREE.MeshLambertMaterial({ color: '#2a2622', emissive: new THREE.Color('#ffb15e'), emissiveIntensity: 0 });
  windowMaterial.name = 'sea:townWindows';
  if (fog) {
    fadeUnderFog(material, fog.mask, f.units, fog.tint);
    fadeUnderFog(windowMaterial, fog.mask, f.units, fog.tint);
  }
  const geo = b.geometry();
  const winGeo = win.geometry();
  const mesh = new THREE.Mesh(geo, material);
  mesh.name = 'townlets';
  mesh.visible = b.pos.length > 0;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  const windows = new THREE.Mesh(winGeo, windowMaterial);
  windows.name = 'town-windows';
  windows.visible = win.pos.length > 0;

  return {
    mesh,
    windows,
    material,
    windowMaterial,
    marks,
    dispose() {
      geo.dispose();
      winGeo.dispose();
      material.dispose();
      windowMaterial.dispose();
    },
  };
}

export interface ScreenLabelItem {
  mark: Landmark;
  worldX: number;
  worldZ: number;
}

/** DOM name labels floating above known/sighted coastal townlets. */
export class Labels {
  private pool: HTMLDivElement[] = [];

  constructor(private readonly root: HTMLElement) {}

  update(
    cam: THREE.Camera,
    w: number,
    h: number,
    items: readonly ScreenLabelItem[],
    visible: boolean,
    isKnown: (port: Port) => boolean,
  ): void {
    const v = new THREE.Vector3();
    let used = 0;
    if (visible) {
      for (const item of items) {
        if (!isKnown(item.mark.port)) continue;
        v.set(item.worldX, item.mark.top + 0.12, item.worldZ).project(cam);
        if (v.z >= 1 || Math.abs(v.x) > 1.08 || Math.abs(v.y) > 1.08) continue;
        let el = this.pool[used];
        if (!el) {
          el = document.createElement('div');
          this.root.appendChild(el);
          this.pool.push(el);
        }
        el.className = item.mark.playable ? 'sea-label primary' : 'sea-label';
        el.textContent = item.mark.port.zh;
        el.style.display = 'block';
        el.style.transform = `translate(${Math.round((v.x * 0.5 + 0.5) * w)}px, ${Math.round((-v.y * 0.5 + 0.5) * h)}px) translate(-50%, -100%)`;
        used++;
      }
    }
    for (let i = used; i < this.pool.length; i++) this.pool[i].style.display = 'none';
  }

  dispose(): void {
    for (const el of this.pool) el.remove();
    this.pool = [];
  }
}
