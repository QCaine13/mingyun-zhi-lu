// Designer overlays in the 3D scene: brush/footprint cells, selection box, grid, door markers,
// unreachable cells, spawn marker. One group, added to the view's scene only in design mode (the
// screenshot service builds its own PortView, so overlays never appear in screenshots).
import * as THREE from 'three';
import { doorCell, isFunctionalKind, type PortLayout } from '../port/layout';
import { walkGraph } from '../port/analyze';
import type { Box } from './picking';

const cellTopY = (L: PortLayout, x: number, z: number) => (x >= 0 && z >= 0 && x < L.width && z < L.depth && L.ground[z][x] !== 'water' ? L.elevation[z][x] : 0) + 0.04;

const basic = (color: number, opacity: number) =>
  new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, fog: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });

/** Instanced flat quads, one per cell, growing as needed. */
class CellQuads {
  readonly mesh: THREE.InstancedMesh;
  private cap: number;
  private geo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  private m = new THREE.Matrix4();
  constructor(
    private mat: THREE.MeshBasicMaterial,
    cap = 64,
    private inset = 0.04,
  ) {
    this.cap = cap;
    this.mesh = this.make(cap);
  }
  private make(cap: number): THREE.InstancedMesh {
    const m = new THREE.InstancedMesh(this.geo, this.mat, cap);
    m.frustumCulled = false;
    m.renderOrder = 10;
    m.count = 0;
    return m;
  }
  set(L: PortLayout, cells: readonly (readonly [number, number])[], colors?: THREE.Color[]): void {
    if (cells.length > this.cap) {
      const parent = this.mesh.parent;
      this.mesh.dispose();
      this.cap = Math.max(cells.length, this.cap * 2);
      const n = this.make(this.cap);
      (this as { mesh: THREE.InstancedMesh }).mesh = n;
      parent?.add(n);
    }
    const s = 1 - this.inset * 2;
    cells.forEach(([x, z], i) => {
      this.m.makeScale(s, 1, s).setPosition(x + 0.5, cellTopY(L, x, z), z + 0.5);
      this.mesh.setMatrixAt(i, this.m);
      if (colors) this.mesh.setColorAt(i, colors[i]);
    });
    this.mesh.count = cells.length;
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }
  dispose(): void {
    this.mesh.dispose();
    this.geo.dispose();
    this.mat.dispose();
  }
}

function boxLines(): THREE.LineSegments {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(24 * 3), 3));
  const l = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0xffd9a0, transparent: true, opacity: 0.95, depthTest: false, fog: false, toneMapped: false }));
  l.renderOrder = 20;
  l.frustumCulled = false;
  l.visible = false;
  return l;
}

function setBox(l: THREE.LineSegments, b: Box): void {
  const [x0, y0, z0] = b.min;
  const [x1, y1, z1] = b.max;
  const c = [
    [x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1],
    [x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1],
  ];
  const e = [0, 1, 1, 2, 2, 3, 3, 0, 4, 5, 5, 6, 6, 7, 7, 4, 0, 4, 1, 5, 2, 6, 3, 7];
  const a = l.geometry.getAttribute('position') as THREE.BufferAttribute;
  e.forEach((k, i) => a.setXYZ(i, c[k][0], c[k][1], c[k][2]));
  a.needsUpdate = true;
  l.geometry.computeBoundingSphere();
  l.visible = true;
}

/** Polyline set drawn on top of everything (span previews, routes); grows as needed. */
class Lines {
  readonly obj: THREE.LineSegments;
  private cap = 0;
  constructor(color: number, opacity: number) {
    this.obj = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: 0xffffff, vertexColors: true, transparent: true, opacity, depthTest: false, fog: false, toneMapped: false }));
    this.obj.renderOrder = 21;
    this.obj.frustumCulled = false;
    this.obj.visible = false;
    this.base = new THREE.Color(color);
  }
  private base: THREE.Color;
  /** polylines, each with an optional colour */
  set(lines: readonly { pts: readonly (readonly [number, number, number])[]; color?: number }[]): void {
    const n = lines.reduce((s, l) => s + Math.max(0, l.pts.length - 1) * 2, 0);
    if (!n) return void (this.obj.visible = false);
    if (n > this.cap) {
      this.cap = Math.max(n, this.cap * 2, 64);
      this.obj.geometry.dispose();
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(this.cap * 3), 3));
      g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(this.cap * 3), 3));
      this.obj.geometry = g;
    }
    const pos = this.obj.geometry.getAttribute('position') as THREE.BufferAttribute;
    const col = this.obj.geometry.getAttribute('color') as THREE.BufferAttribute;
    let k = 0;
    const c = new THREE.Color();
    for (const l of lines) {
      c.copy(l.color !== undefined ? c.set(l.color) : this.base);
      for (let i = 0; i + 1 < l.pts.length; i++)
        for (const p of [l.pts[i], l.pts[i + 1]]) {
          pos.setXYZ(k, p[0], p[1], p[2]);
          col.setXYZ(k, c.r, c.g, c.b);
          k++;
        }
    }
    this.obj.geometry.setDrawRange(0, k);
    pos.needsUpdate = true;
    col.needsUpdate = true;
    this.obj.visible = true;
  }
  dispose(): void {
    this.obj.geometry.dispose();
    (this.obj.material as THREE.Material).dispose();
  }
}

export interface OverlayToggles {
  zones: boolean;
  grid: boolean;
  doors: boolean;
  unreachable: boolean;
  labels: boolean;
  levels: boolean;
  /** activity spots (drawn by the designer as lines + labels) */
  spots: boolean;
}

export class Overlays {
  readonly group = new THREE.Group();
  private brush = new CellQuads(basic(0xffffff, 0.26), 64);
  private doors = new CellQuads(basic(0xffc861, 0.55), 16, 0.3);
  private unreachable = new CellQuads(basic(0xff4a3a, 0.28), 64, 0.08);
  private selBox = boxLines();
  private hoverBox = boxLines();
  private grid: THREE.LineSegments | null = null;
  private zones = new CellQuads(basic(0xffffff, 0.2), 256, 0.0);
  private zoneEdges = new Lines(0xffffff, 0.85);
  private lines = new Lines(0xffd9a0, 0.95);
  private marker: THREE.Mesh;
  private zonesFor: { L: PortLayout; sel: string | null; tint: unknown } | null = null;
  private spawn: THREE.Mesh;
  private gridFor: PortLayout | null = null;
  private derivedFor: PortLayout | null = null;
  readonly toggles: OverlayToggles = { zones: false, grid: false, doors: true, unreachable: true, labels: true, levels: false, spots: false };
  private ok = new THREE.Color(0x8fe08a);
  private bad = new THREE.Color(0xff6a5a);
  private neutral = new THREE.Color(0xaab8d8); // instance colours multiply the (white) material colour

  constructor() {
    this.group.name = 'designer-overlays';
    (this.hoverBox.material as THREE.LineBasicMaterial).color.set(0xffffff);
    (this.hoverBox.material as THREE.LineBasicMaterial).opacity = 0.45;
    this.spawn = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.7, 4).rotateX(Math.PI), basic(0x7fd0ff, 0.85));
    this.spawn.renderOrder = 11;
    this.marker = new THREE.Mesh(new THREE.OctahedronGeometry(0.16), basic(0xffffff, 0.95));
    (this.marker.material as THREE.MeshBasicMaterial).depthTest = false;
    this.marker.renderOrder = 22;
    this.marker.visible = false;
    this.zones.mesh.renderOrder = 8;
    this.group.add(this.brush.mesh, this.doors.mesh, this.unreachable.mesh, this.selBox, this.hoverBox, this.spawn, this.zones.mesh, this.zoneEdges.obj, this.lines.obj, this.marker);
  }

  /**
   * Zones as tinted cells + outlines (when toggles.zones). `hue` gives each zone its colour; the
   * selected zone is drawn stronger. `preview`: an extra rect being drawn / dragged (its tone).
   */
  setZones(L: PortLayout, hue: (id: string) => number, selected: string | null, preview?: { rect: { x: number; z: number; w: number; d: number }; tone: 'ok' | 'bad' } | null, on = this.toggles.zones): void {
    this.zones.mesh.visible = on;
    if (!on) {
      this.zoneEdges.obj.visible = false;
      this.zonesFor = null;
      return;
    }
    if (this.zonesFor && this.zonesFor.L === L && this.zonesFor.sel === selected && !preview && this.zonesFor.tint === null) return void (this.zoneEdges.obj.visible = true);
    this.zonesFor = { L, sel: selected, tint: preview ? {} : null };
    const cells: [number, number][] = [];
    const colors: THREE.Color[] = [];
    const edges: { pts: [number, number, number][]; color: number }[] = [];
    const rectEdges = (r: { x: number; z: number; w: number; d: number }, color: number) => {
      const y = (x: number, z: number) => cellTopY(L, Math.min(L.width - 1, Math.max(0, x)), Math.min(L.depth - 1, Math.max(0, z))) + 0.03;
      const x0 = r.x;
      const x1 = r.x + r.w;
      const z0 = r.z;
      const z1 = r.z + r.d;
      edges.push({ pts: [[x0, y(x0, z0), z0], [x1, y(x1 - 1, z0), z0], [x1, y(x1 - 1, z1 - 1), z1], [x0, y(x0, z1 - 1), z1], [x0, y(x0, z0), z0]], color });
    };
    for (const zn of L.zones) {
      const c = new THREE.Color().setHSL(hue(zn.id), 0.75, zn.id === selected ? 0.62 : 0.5);
      const strong = zn.id === selected;
      const seen = new Set<number>();
      for (const r of zn.rects) {
        rectEdges(r, c.getHex());
        for (let z = Math.max(0, r.z); z < Math.min(L.depth, r.z + r.d); z++)
          for (let x = Math.max(0, r.x); x < Math.min(L.width, r.x + r.w); x++) {
            const k = z * L.width + x;
            if (seen.has(k)) continue;
            seen.add(k);
            cells.push([x, z]);
            colors.push(strong ? c.clone().multiplyScalar(1.6) : c);
          }
      }
    }
    if (preview) rectEdges(preview.rect, preview.tone === 'ok' ? 0x8fe08a : 0xff6a5a);
    this.zones.set(L, cells, colors);
    this.zoneEdges.set(edges);
  }

  /** Extra lines: span previews, routes, patrol paths (empty = none). */
  setLines(lines: readonly { pts: readonly (readonly [number, number, number])[]; color?: number }[]): void {
    this.lines.set(lines);
  }

  /** A small marker (anchor position on a wall, span end); tone colours it. */
  setMarker(p: { x: number; y: number; z: number } | null, tone: 'ok' | 'bad' | 'neutral' = 'neutral'): void {
    if (!p) return void (this.marker.visible = false);
    this.marker.position.set(p.x, p.y, p.z);
    (this.marker.material as THREE.MeshBasicMaterial).color.copy(tone === 'ok' ? this.ok : tone === 'bad' ? this.bad : this.neutral);
    this.marker.visible = true;
  }

  /** Brush / footprint cells; tone 'ok' | 'bad' | 'neutral'. */
  setBrush(L: PortLayout, cells: readonly (readonly [number, number])[], tone: 'ok' | 'bad' | 'neutral' = 'neutral'): void {
    const c = tone === 'ok' ? this.ok : tone === 'bad' ? this.bad : this.neutral;
    this.brush.set(L, cells, cells.map(() => c));
  }

  setSelection(b: Box | null): void {
    if (b) setBox(this.selBox, b);
    else this.selBox.visible = false;
  }

  setHover(b: Box | null): void {
    if (b) setBox(this.hoverBox, b);
    else this.hoverBox.visible = false;
  }

  /** Layout-derived overlays (doors, unreachable, spawn, grid). Cheap to call repeatedly with the same layout. */
  setLayout(L: PortLayout): void {
    if (this.derivedFor !== L) {
      this.derivedFor = L;
      const doors: [number, number][] = [];
      for (const b of L.buildings) if (isFunctionalKind(b.kind)) {
        const d = doorCell(b);
        if (d.x >= 0 && d.z >= 0 && d.x < L.width && d.z < L.depth) doors.push([d.x, d.z]);
      }
      this.doors.set(L, doors);
      const { walkable, reach } = walkGraph(L);
      const seen = reach(Math.floor(L.spawn.x), Math.floor(L.spawn.z));
      const un: [number, number][] = [];
      for (let k = 0; k < walkable.length; k++) if (walkable[k] && !seen[k]) un.push([k % L.width, Math.floor(k / L.width)]);
      this.unreachable.set(L, un);
      const sx = Math.floor(L.spawn.x);
      const sz = Math.floor(L.spawn.z);
      this.spawn.position.set(L.spawn.x, cellTopY(L, sx, sz) + 1.0, L.spawn.z);
    }
    this.doors.mesh.visible = this.toggles.doors;
    this.unreachable.mesh.visible = this.toggles.unreachable;
    if (this.toggles.grid && this.gridFor !== L) this.buildGrid(L);
    if (this.grid) this.grid.visible = this.toggles.grid;
  }

  private buildGrid(L: PortLayout): void {
    this.gridFor = L;
    if (this.grid) {
      this.grid.geometry.dispose();
      this.group.remove(this.grid);
    } else this.grid = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.16, depthWrite: false, fog: false, toneMapped: false }));
    const p: number[] = [];
    for (let z = 0; z < L.depth; z++)
      for (let x = 0; x < L.width; x++) {
        const y = cellTopY(L, x, z) - 0.02;
        p.push(x, y, z, x + 1, y, z, x, y, z, x, y, z + 1);
        if (x === L.width - 1) p.push(x + 1, y, z, x + 1, y, z + 1);
        if (z === L.depth - 1) p.push(x, y, z + 1, x + 1, y, z + 1);
      }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
    this.grid.geometry = g;
    this.grid.renderOrder = 9;
    this.grid.frustumCulled = false;
    this.group.add(this.grid);
  }

  /** Bob the spawn marker (call per frame). */
  animate(t: number): void {
    this.spawn.rotation.y = t * 1.5;
    this.marker.rotation.y = t * 2.5;
  }

  dispose(): void {
    this.brush.dispose();
    this.doors.dispose();
    this.unreachable.dispose();
    this.zones.dispose();
    this.zoneEdges.dispose();
    this.lines.dispose();
    for (const l of [this.selBox, this.hoverBox, this.grid]) {
      if (!l) continue;
      l.geometry.dispose();
      (l.material as THREE.Material).dispose();
    }
    this.spawn.geometry.dispose();
    (this.spawn.material as THREE.Material).dispose();
    this.group.removeFromParent();
  }
}
