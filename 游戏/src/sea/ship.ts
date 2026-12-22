// Player ship impostor on the sea chart: renders our procedural caravel or nau into an offscreen
// render target matching the diorama camera's direction and lighting, supporting 3 sail states
// ('furled' | 'half' | 'full') and wind response (heading, sail swing, heel, flag, flutter).
import * as THREE from 'three';
import type { ArtSet } from '../art/placeholder.ts';
import { buildShip } from '../port/build/ships.ts';
import { Materials } from '../port/build/materials.ts';
import type { BoatProp } from '../port/layout.ts';
import { setWindUniform } from '../render/animation.ts';
import type { LightState } from '../render/lighting.ts';
import type { SailSetting, ShipKind } from '../sail/config.ts';

const MODEL_LENGTH = 14;
const HALF = 10;
const CENTRE_Y = 4.5;

interface GroupMeta {
  pivotX: number;
  pivotZ: number;
  topY: number;
  verts: number[];
}

interface Part {
  mesh: THREE.Mesh;
  pos0: Float32Array;
  nor0: Float32Array;
  axis0: Float32Array | null;
  groups: GroupMeta[];
}

function partOf(mesh: THREE.Mesh): Part {
  const g = mesh.geometry;
  const pos = g.getAttribute('position') as THREE.BufferAttribute;
  const nor = g.getAttribute('normal') as THREE.BufferAttribute;
  const axis = g.getAttribute('animAxis') as THREE.BufferAttribute | undefined;
  const pivot = g.getAttribute('animPivot') as THREE.BufferAttribute | undefined;
  const groups = new Map<string, GroupMeta>();
  for (let i = 0; i < pos.count; i++) {
    const px = pivot ? pivot.getX(i) : 0;
    const pz = pivot ? pivot.getZ(i) : 0;
    const key = pivot ? `${px.toFixed(3)},${pivot.getY(i).toFixed(3)},${pz.toFixed(3)}` : '0';
    let gr = groups.get(key);
    if (!gr) groups.set(key, (gr = { pivotX: px, pivotZ: pz, topY: -Infinity, verts: [] }));
    gr.verts.push(i);
    gr.topY = Math.max(gr.topY, pos.getY(i));
  }
  return {
    mesh,
    pos0: new Float32Array(pos.array as Float32Array),
    nor0: new Float32Array(nor.array as Float32Array),
    axis0: axis ? new Float32Array(axis.array as Float32Array) : null,
    groups: [...groups.values()],
  };
}

function turnGroups(p: Part, angle: (g: GroupMeta) => number, yScale = 1): void {
  const g = p.mesh.geometry;
  const pos = g.getAttribute('position') as THREE.BufferAttribute;
  const nor = g.getAttribute('normal') as THREE.BufferAttribute;
  const axis = g.getAttribute('animAxis') as THREE.BufferAttribute | undefined;
  for (const gr of p.groups) {
    const a = angle(gr);
    const c = Math.cos(a);
    const s = Math.sin(a);
    for (const i of gr.verts) {
      const x = p.pos0[i * 3] - gr.pivotX;
      const y0 = p.pos0[i * 3 + 1];
      const y = yScale < 1 ? gr.topY - (gr.topY - y0) * yScale : y0;
      const z = p.pos0[i * 3 + 2] - gr.pivotZ;
      pos.setXYZ(i, gr.pivotX + x * c + z * s, y, gr.pivotZ - x * s + z * c);
      const nx = p.nor0[i * 3];
      const nz = p.nor0[i * 3 + 2];
      nor.setXYZ(i, nx * c + nz * s, p.nor0[i * 3 + 1], -nx * s + nz * c);
      if (axis && p.axis0) {
        const ax = p.axis0[i * 3];
        const az = p.axis0[i * 3 + 2];
        axis.setXYZ(i, ax * c + az * s, p.axis0[i * 3 + 1], -ax * s + az * c);
      }
    }
  }
  pos.needsUpdate = true;
  nor.needsUpdate = true;
  if (axis) axis.needsUpdate = true;
  g.computeBoundingSphere();
}

function yardsOf(sails: Part, timber: THREE.Mesh): Part {
  const yard: Part = { ...partOf(timber), groups: [] };
  const P = yard.pos0;
  const ZY = 0.18;
  for (const g of sails.groups) {
    g.pivotZ = 0;
    const head = g.verts.filter((i) => Math.abs(sails.pos0[i * 3 + 2] - ZY) < 0.005);
    if (head.length < 3) continue;
    const v = (i: number) => new THREE.Vector3(sails.pos0[i * 3], sails.pos0[i * 3 + 1], sails.pos0[i * 3 + 2]);
    const F = head.map(v).reduce((a, b) => (b.x > a.x ? b : a));
    const A = head.map(v).reduce((a, b) => (b.y > a.y ? b : a));
    const a = F.clone().setY(F.y + 0.06);
    const b = A.clone().setY(A.y + 0.06);
    const ab = b.clone().sub(a);
    const len2 = ab.lengthSq();
    if (len2 < 1e-6) continue;
    const verts: number[] = [];
    for (let t = 0; t < P.length / 9; t++) {
      let lo = Infinity;
      let hi = -Infinity;
      let near = true;
      for (let k = 0; k < 3; k++) {
        const i = t * 3 + k;
        const p = new THREE.Vector3(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]);
        const u = THREE.MathUtils.clamp(p.clone().sub(a).dot(ab) / len2, -0.2, 1.2);
        if (p.distanceTo(a.clone().addScaledVector(ab, u)) > 0.12) near = false;
        lo = Math.min(lo, u);
        hi = Math.max(hi, u);
      }
      if (near && hi - lo > 0.5) verts.push(t * 3, t * 3 + 1, t * 3 + 2);
    }
    yard.groups.push({ pivotX: g.pivotX, pivotZ: 0, topY: 0, verts });
  }
  return yard;
}

export interface ShipPose {
  heading: number;
  windFrom: number;
  windStrength: number;
  sail: SailSetting;
}

export class ShipImpostor {
  readonly scene = new THREE.Scene();
  readonly model: THREE.Group;
  readonly card: THREE.Mesh;
  readonly rt: THREE.WebGLRenderTarget;
  private cam = new THREE.OrthographicCamera(-HALF, HALF, HALF, -HALF, 0.1, 200);
  private sun = new THREE.DirectionalLight(0xffffff, 1);
  private hemi = new THREE.HemisphereLight(0xffffff, 0x000000, 1);
  private fill = new THREE.DirectionalLight(0xffffff, 0);
  private mats: Materials;
  private sails: Part | null = null;
  private yards: Part | null = null;
  private flag: Part | null = null;
  private clip = [new THREE.Plane(new THREE.Vector3(0, 1, 0), 0.03)];
  private poseKey = '';
  private heelRad = 0;
  readonly k: number;
  readonly info = { windOffBow: 0, sailDeg: 0, heelDeg: 0, inIrons: false };
  readonly triangles: number;

  constructor(
    art: ArtSet,
    shipKind: ShipKind = 'caravel',
    readonly lengthUnits = 1.8,
    texelsPerUnit = 32,
  ) {
    this.k = lengthUnits / MODEL_LENGTH;
    this.mats = new Materials(art);
    const propKind = shipKind === 'carrack' ? 'nau' : 'caravel';
    const prop = {
      type: 'boat',
      x: 0,
      z: 0,
      length: MODEL_LENGTH,
      beam: shipKind === 'carrack' ? 4.8 : 4.2,
      heading: 'x',
      kind: propKind,
      sails: 'set',
    } as unknown as BoatProp;
    this.model = buildShip(prop, 'iberian', this.mats);
    this.model.rotation.order = 'YXZ';
    this.triangles = (this.model.userData.triangles as number) ?? 0;
    for (const o of this.model.children) {
      const m = o as THREE.Mesh;
      m.castShadow = false;
      m.receiveShadow = false;
      if (m.name === 'ship:sail~anim') this.sails = partOf(m);
      if (m.name === 'ship:ornament~anim') this.flag = partOf(m);
    }
    const timber = this.model.children.find((o) => o.name === 'ship:timber') as THREE.Mesh | undefined;
    if (this.sails && timber) this.yards = yardsOf(this.sails, timber);
    this.scene.add(this.model, this.sun, this.sun.target, this.hemi, this.fill);
    const px = Math.max(16, Math.round(2 * HALF * this.k * texelsPerUnit));
    this.rt = new THREE.WebGLRenderTarget(px, px, {
      type: THREE.HalfFloatType,
      magFilter: THREE.NearestFilter,
      minFilter: THREE.NearestFilter,
      generateMipmaps: false,
      depthBuffer: true,
    });
    this.rt.texture.name = 'sea.shipImpostor';
    const size = 2 * HALF * this.k;
    const mat = new THREE.MeshBasicMaterial({ map: this.rt.texture, alphaTest: 0.5 });
    mat.name = 'sea:shipCard';
    this.card = new THREE.Mesh(new THREE.PlaneGeometry(size, size), mat);
    this.card.name = 'ship-card';
    this.card.frustumCulled = false;
    this.card.renderOrder = 2;
  }

  setPose(p: ShipPose): void {
    const key = `${p.heading.toFixed(2)}|${p.windFrom.toFixed(2)}|${p.windStrength.toFixed(3)}|${p.sail}`;
    if (key === this.poseKey) return;
    this.poseKey = key;
    const yaw = Math.PI / 2 - THREE.MathUtils.degToRad(p.heading);
    this.model.rotation.y = yaw;
    const to = THREE.MathUtils.degToRad(p.windFrom + 180);
    const wx = Math.sin(to);
    const wz = -Math.cos(to);
    const dx = wx * Math.cos(-yaw) + wz * Math.sin(-yaw);
    const dz = -wx * Math.sin(-yaw) + wz * Math.cos(-yaw);
    const offBow = THREE.MathUtils.radToDeg(Math.acos(THREE.MathUtils.clamp(-dx, -1, 1)));
    const lee = dz >= 0 ? 1 : -1;
    const irons = p.sail !== 'furled' && offBow < 40;
    const sailDeg = THREE.MathUtils.clamp(offBow / 2, 10, 80);
    const sailRad = THREE.MathUtils.degToRad(sailDeg) * lee;
    const sailFactor = p.sail === 'furled' ? 0 : p.sail === 'half' ? 0.55 : 1;

    if (this.sails) {
      this.sails.mesh.visible = p.sail !== 'furled';
      if (this.sails.mesh.visible) turnGroups(this.sails, () => sailRad, sailFactor);
    }
    if (this.yards) turnGroups(this.yards, () => (p.sail === 'furled' ? 0 : sailRad));
    if (this.flag) {
      const a = Math.atan2(dz, -dx);
      turnGroups(this.flag, () => a);
    }
    const heel =
      irons || p.sail === 'furled'
        ? 0
        : 8 * sailFactor * Math.abs(Math.sin(THREE.MathUtils.degToRad(offBow))) * Math.min(1, 0.3 + p.windStrength);
    this.info.windOffBow = offBow;
    this.info.sailDeg = sailDeg * lee;
    this.info.heelDeg = heel * lee;
    this.info.inIrons = irons;
    this.heelRad = THREE.MathUtils.degToRad(heel) * lee;
    setWindUniform(this.mats.anim, { dirX: dx, dirZ: dz, strength: irons ? 1 : p.windStrength * (0.4 + 0.6 * sailFactor) });
  }

  render(renderer: THREE.WebGLRenderer, view: THREE.Camera, s: LightState, x: number, z: number, simTime: number): void {
    const t = simTime;
    this.mats.anim.uSimTime.value = t;
    this.model.position.y = Math.sin(t * 0.9) * 0.12;
    this.model.rotation.x = this.heelRad + Math.sin(t * 0.7 + 1.3) * 0.035;
    this.model.rotation.z = Math.sin(t * 0.55) * 0.025;
    this.model.updateMatrixWorld(true);

    this.sun.color.copy(s.sun);
    this.sun.intensity = s.sunI;
    this.sun.position.copy(s.sunDir).multiplyScalar(40);
    this.sun.target.position.set(0, 0, 0);
    this.sun.updateMatrixWorld();
    this.sun.target.updateMatrixWorld();
    this.hemi.color.copy(s.sky);
    this.hemi.groundColor.copy(s.ground);
    this.hemi.intensity = s.hemiI;
    this.mats.get('lanternGlass').emissiveIntensity = s.lantern * 3.2;
    this.fill.color.copy(s.sky);
    this.fill.intensity = s.sunI * 0.3;

    const dir = new THREE.Vector3();
    view.getWorldDirection(dir);
    const c = new THREE.Vector3(0, CENTRE_Y, 0);
    this.cam.position.copy(c).addScaledVector(dir, -100);
    this.cam.quaternion.copy(view.quaternion);
    this.cam.updateMatrixWorld();
    this.fill.position.copy(dir).multiplyScalar(-40);
    this.fill.updateMatrixWorld();

    const prevClip = renderer.clippingPlanes;
    const prevTarget = renderer.getRenderTarget();
    const prevColor = renderer.getClearColor(new THREE.Color());
    const prevAlpha = renderer.getClearAlpha();
    renderer.clippingPlanes = this.clip;
    renderer.setRenderTarget(this.rt);
    renderer.setClearColor(0x000000, 0);
    renderer.clear();
    renderer.render(this.scene, this.cam);
    renderer.clippingPlanes = prevClip;
    renderer.setRenderTarget(prevTarget);
    renderer.setClearColor(prevColor, prevAlpha);

    this.card.position.set(x, CENTRE_Y * this.k, z);
    this.card.quaternion.copy(view.quaternion);
    this.card.updateMatrixWorld();
  }

  dispose(): void {
    this.rt.dispose();
    this.card.geometry.dispose();
    (this.card.material as THREE.Material).dispose();
    const seen = new Set<THREE.Material>();
    for (const o of this.model.children) {
      const m = o as THREE.Mesh;
      if (m.geometry) m.geometry.dispose();
      const mats = Array.isArray(m.material) ? m.material : m.material ? [m.material] : [];
      for (const mt of mats) {
        if (!seen.has(mt)) {
          seen.add(mt);
          mt.dispose();
        }
      }
    }
  }
}
