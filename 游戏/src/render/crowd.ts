// Crowd renderer (NPC phase N1): every agent of the simulation (src/npc/sim.ts) is one instance of
// a single instanced sprite mesh (atlas: src/render/crowdArt.ts), carried items are more instances
// of the same mesh, and contact shadows are one more instanced mesh - so draw calls do not grow
// with headcount (crowd: 1 per render pass incl. shadow passes; contact shadows: 1, main pass only).
// Sprites are lit cut-outs billboarded on the camera yaw like the hero; the frame (facing row,
// walk column) is chosen here per instance from the agent state and the simulation clock, so the
// image is a pure function of (sim state, simTime, camera yaw). `fade` is an ordered dither in
// every program (main, sun depth, lantern distance) so a fading figure and its shadow dissolve
// together and depth stays correct for DoF / bloom.
import * as THREE from 'three';
import type { NpcAgentView } from '../npc/sim.ts';
import { screenFacing } from '../character';
import { ROWS, atlasSize, crowdAtlas, frameCell, itemCell, placeholderRect, realSheet, sheetIndex, sheetRect, type CellRect } from './crowdArt';
import { DYNAMIC_SLOTS, applyOcclusion, type OcclusionFade } from './occlusion';
import { TurnMemory, poseOf } from './crowdPose.ts';

/** placeholder walk cycle: frames per second at 1.6 units/s (scaled with the agent's speed) */
const WALK_FPS = 7;
const WALK_COLS = [0, 1, 2, 3];
/** speed real sheets' fps is authored for (the hero's walking speed) */
const SHEET_SPEED = 2.5;
const FIGURE_H = 2;
/**
 * Render layer of the crowd (and contact shadows). Game cameras enable it (DioramaCamera); the sun
 * shadow uses the camera's layers; lantern shadow cameras include it only when NPC lantern
 * shadows are on.
 */
export const CROWD_LAYER = 2;

const pars = /* glsl */ `
attribute vec4 iRect;  // atlas cell in uv: left, bottom, width, height
attribute float iFade; // 0..1 ordered-dither opacity
varying float vCrowdFade;
`;
const uvMain = /* glsl */ `
#ifdef USE_MAP
vMapUv = iRect.xy + uv * iRect.zw;
#endif
vCrowdFade = iFade;
`;
const fragPars = /* glsl */ `
varying float vCrowdFade;
float crowdBayer(vec2 c) {
  ivec2 p = ivec2(mod(c, 4.0));
  int i = p.x + p.y * 4;
  float m[16] = float[16](0., 8., 2., 10., 12., 4., 14., 6., 3., 11., 1., 9., 15., 7., 13., 5.);
  return (m[i] + 0.5) / 16.0;
}
`;
const fragMain = /* glsl */ `
if (vCrowdFade < 0.999 && crowdBayer(floor(gl_FragCoord.xy / 2.0)) >= vCrowdFade) discard;
`;

function patch(shader: THREE.WebGLProgramParametersWithUniforms): void {
  shader.vertexShader = shader.vertexShader.replace('#include <common>', `#include <common>\n${pars}`).replace('#include <uv_vertex>', `#include <uv_vertex>\n${uvMain}`);
  shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>\n${fragPars}`).replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>\n${fragMain}`);
}

/**
 * Unit plane (x -0.5..0.5, y 0..1) with normals bent outward/upward like the hero's (rounded
 * shading); each instance scales / offsets it to its cell's world size and anchor.
 */
function spriteGeometry(): THREE.BufferGeometry {
  const g = new THREE.PlaneGeometry(1, 1);
  g.translate(0, 0.5, 0);
  const n = g.getAttribute('normal') as THREE.BufferAttribute;
  const p = g.getAttribute('position') as THREE.BufferAttribute;
  const v = new THREE.Vector3();
  for (let i = 0; i < n.count; i++) {
    v.set(Math.sign(p.getX(i)) * 0.45, 0.45, 0.77).normalize();
    n.setXYZ(i, v.x, v.y, v.z);
  }
  return g;
}

/** Contact shadows: a soft, texel-stepped dark ellipse on the ground under every figure. */
const blobVS = /* glsl */ `
attribute vec4 iBlob; // x, y, z, radius
varying vec2 vLocal;
void main() {
  vLocal = position.xz;
  vec3 wp = iBlob.xyz + vec3(position.x * iBlob.w, 0.02, position.z * iBlob.w * 0.6);
  gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
}`;
const blobFS = /* glsl */ `
uniform float uStrength;
varying vec2 vLocal;
void main() {
  // quantised to the art's texel grid (radius 0.35 -> ~6 texels): rings of 1/6
  float d = length(vLocal);
  float q = floor(d * 6.0) / 6.0;
  float a = uStrength * (1.0 - smoothstep(0.6, 1.0, q));
  if (a <= 0.0) discard;
  gl_FragColor = vec4(0.0, 0.0, 0.0, a);
}`;

/** Look book only: force a frame ('idle' or a walk frame) on a synthetic agent. */
export interface LookBookPose {
  pose: 'idle' | 'walk';
}

export interface CrowdFrame {
  agents: readonly NpcAgentView[];
  simTime: number;
  cameraYaw: number;
  /** the player (cut-away slots go to the agents nearest him; his contact shadow) */
  hero: { x: number; y: number; z: number } | null;
}

export class CrowdRenderer {
  readonly group = new THREE.Group();
  readonly mesh: THREE.InstancedMesh;
  readonly blobs: THREE.Mesh;
  private iRect: THREE.InstancedBufferAttribute;
  private iFade: THREE.InstancedBufferAttribute;
  private iOcc: THREE.InstancedBufferAttribute;
  private iBlob: THREE.InstancedBufferAttribute;
  private blobGeo: THREE.InstancedBufferGeometry;
  private off = new THREE.Vector3();
  private m = new THREE.Matrix4();
  private q = new THREE.Quaternion();
  private s = new THREE.Vector3();
  private p = new THREE.Vector3();
  private up = new THREE.Vector3(0, 1, 0);
  private shear = new THREE.Matrix4();
  private turns = new TurnMemory();
  private order: { i: number; d: number }[] = [];
  /**
   * Whether the crowd is drawn into lantern (point-light) shadow maps. The crowd lives on its own
   * render layer (CROWD_LAYER); Lighting.setLanternLayer() includes / excludes that layer from the
   * lantern shadow cameras, so "off" means not drawn into those passes at all (no draw calls, and
   * no silhouette baked into a map that is redrawn for the hero). Set through PortView.npcLanternShadows.
   */
  lanternShadows = false;
  /** instances drawn in the last update (figures + items) */
  drawn = 0;
  /** blob strength (contact shadows) */
  readonly blobStrength = { value: 0.55 };

  constructor(
    capacity: number,
    private occlusion: OcclusionFade,
  ) {
    const cap = Math.max(1, capacity * 2);
    this.cap = cap;
    const g = spriteGeometry();
    this.iRect = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4);
    this.iFade = new THREE.InstancedBufferAttribute(new Float32Array(cap).fill(1), 1);
    this.iOcc = new THREE.InstancedBufferAttribute(new Float32Array(cap), 1);
    for (const a of [this.iRect, this.iFade, this.iOcc]) a.setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('iRect', this.iRect);
    g.setAttribute('iFade', this.iFade);
    g.setAttribute('occluder', this.iOcc);
    const map = crowdAtlas();
    const mat = new THREE.MeshLambertMaterial({ map, alphaTest: 0.5, side: THREE.DoubleSide });
    applyOcclusion(mat, occlusion.uniforms);
    const occPatch = mat.onBeforeCompile;
    mat.onBeforeCompile = (shader, r) => {
      occPatch.call(mat, shader, r);
      patch(shader);
    };
    const occKey = mat.customProgramCacheKey.bind(mat);
    mat.customProgramCacheKey = () => `${occKey()}|crowd-v1`;
    this.mesh = new THREE.InstancedMesh(g, mat, cap);
    this.mesh.name = 'crowd';
    this.mesh.layers.set(CROWD_LAYER);
    this.mesh.count = 0;
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = true;
    this.mesh.receiveShadow = true;
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    const depth = new THREE.MeshDepthMaterial({ map, alphaTest: 0.5, side: THREE.DoubleSide });
    const distance = new THREE.MeshDistanceMaterial({ map, alphaTest: 0.5, side: THREE.DoubleSide });
    depth.onBeforeCompile = (shader) => patch(shader);
    depth.customProgramCacheKey = () => 'crowd-v1';
    distance.onBeforeCompile = (shader) => patch(shader);
    distance.customProgramCacheKey = () => 'crowd-v1';
    this.mesh.customDepthMaterial = depth;
    this.mesh.customDistanceMaterial = distance;
    this.group.add(this.mesh);

    this.blobGeo = new THREE.InstancedBufferGeometry();
    this.blobGeo.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, -1, 1, 0, -1, 1, 0, 1, -1, 0, 1], 3));
    this.blobGeo.setIndex([0, 2, 1, 0, 3, 2]);
    this.iBlob = new THREE.InstancedBufferAttribute(new Float32Array((capacity + 1) * 4), 4);
    this.iBlob.setUsage(THREE.DynamicDrawUsage);
    this.blobGeo.setAttribute('iBlob', this.iBlob);
    this.blobGeo.instanceCount = 0;
    const blobMat = new THREE.ShaderMaterial({ vertexShader: blobVS, fragmentShader: blobFS, uniforms: { uStrength: this.blobStrength }, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
    this.blobs = new THREE.Mesh(this.blobGeo, blobMat);
    this.blobs.name = 'contact-shadows';
    this.blobs.layers.set(CROWD_LAYER);
    this.blobs.frustumCulled = false;
    this.blobs.castShadow = false;
    this.blobs.receiveShadow = false;
    this.blobs.renderOrder = 1;
    this.group.add(this.blobs);
  }

  /** Per frame: instances from the agent views; cut-away slots to the agents nearest the hero. */
  /** instances the buffers hold (figures + items) */
  private cap = 0;

  /** Grow the instance buffers (rare: only when more agents than at creation are drawn). */
  private ensureCapacity(agents: number): void {
    const need = agents * 2;
    if (need <= this.cap) return;
    const cap = Math.max(need, this.cap * 2, 8);
    const g = this.mesh.geometry;
    this.iRect = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4);
    this.iFade = new THREE.InstancedBufferAttribute(new Float32Array(cap).fill(1), 1);
    this.iOcc = new THREE.InstancedBufferAttribute(new Float32Array(cap), 1);
    for (const a of [this.iRect, this.iFade, this.iOcc]) a.setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('iRect', this.iRect);
    g.setAttribute('iFade', this.iFade);
    g.setAttribute('occluder', this.iOcc);
    this.mesh.instanceMatrix = new THREE.InstancedBufferAttribute(new Float32Array(cap * 16), 16);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.iBlob = new THREE.InstancedBufferAttribute(new Float32Array((cap + 1) * 4), 4);
    this.iBlob.setUsage(THREE.DynamicDrawUsage);
    this.blobGeo.setAttribute('iBlob', this.iBlob);
    this.cap = cap;
  }

  /** Forget turns in progress (a clock jump / replay: facings snap). */
  resetTurns(): void {
    this.turns.reset();
  }

  update(f: CrowdFrame): void {
    this.ensureCapacity(f.agents.length);
    const { agents, cameraYaw } = f;
    const occ = this.occlusion;
    // cut-away slots: the DYNAMIC_SLOTS present agents nearest the hero (the first ones without a hero)
    const order = this.order;
    order.length = 0;
    agents.forEach((a, i) => {
      if (a.present && a.fade > 0) order.push({ i, d: f.hero ? (a.x - f.hero.x) ** 2 + (a.z - f.hero.z) ** 2 : i });
    });
    order.sort((a, b) => a.d - b.d || a.i - b.i);
    const slotOf = new Map<number, number>();
    for (let k = 0; k < DYNAMIC_SLOTS; k++) {
      const o = order[k];
      if (!o) {
        occ.setDynamic(k, null);
        continue;
      }
      const a = agents[o.i];
      slotOf.set(o.i, k);
      const r = a.kind === 'animal' ? 0.25 : 0.35;
      const h = a.kind === 'animal' ? 0.6 : FIGURE_H * 0.95 + (a.carrying ? 0.6 : 0);
      occ.setDynamic(k, [a.x - r, a.y, a.z - r, a.x + r, a.y + h, a.z + r]);
    }

    this.q.setFromAxisAngle(this.up, cameraYaw);
    let n = 0;
    let b = 0;
    const { w: AW, h: AH } = atlasSize();
    const right = this.off.set(Math.cos(cameraYaw), 0, -Math.sin(cameraYaw));
    const rx = right.x;
    const rz = right.z;
    // a cell at its world size, its anchor on (x, z) and its soles on y (scaleY squashes the figure,
    // scaleX narrows it, lean shears it sideways on screen: units of x per unit of height)
    const put = (x: number, y: number, z: number, scale: number, scaleY: number, r: CellRect, fade: number, occId: number, scaleX = 1, lean = 0) => {
      const w = (r.w / r.tpu) * scale * scaleX;
      const h = (r.h / r.tpu) * scale * scaleY;
      const ax = (r.w / 2 - r.anchorX) / r.tpu * scale * scaleX; // plane centre relative to the anchor
      const by = (r.baseline / r.tpu) * scale * scaleY;
      // a lean pivots on the soles: the plane's bottom edge (below the soles by `by`) shifts back
      this.p.set(x + rx * (ax - lean * by), y - by, z + rz * (ax - lean * by));
      if (lean === 0) {
        this.s.set(w, h, 1);
        this.m.compose(this.p, this.q, this.s);
      } else {
        this.s.set(1, 1, 1);
        this.m.compose(this.p, this.q, this.s);
        this.m.multiply(this.shear.makeShear(0, 0, lean, 0, 0, 0));
        this.m.multiply(this.shear.makeScale(w, h, 1));
      }
      this.mesh.setMatrixAt(n, this.m);
      this.iRect.setXYZW(n, r.x / AW, 1 - (r.y + r.h) / AH, r.w / AW, r.h / AH);
      this.iFade.setX(n, fade);
      this.iOcc.setX(n, occId);
      n++;
    };
    agents.forEach((a, i) => {
      if (!a.present || a.fade <= 0) return;
      const ov = (a as Partial<LookBookPose>).pose;
      const standing = !a.moving;
      const turn = ov ? { face: a.facing, sx: 1 } : this.turns.facing(a.id, a.look, a.facing, standing, f.simTime);
      const face = screenFacing(turn.face, cameraYaw);
      const pose = poseOf(a, face, f.simTime);
      const offset = (a.look >>> 0) / 4294967296; // stable per-agent walk phase
      const real = realSheet(a.archetype, a.look);
      let rect: CellRect;
      if (real) {
        let col = real.idle[face];
        if (ov) col = ov === 'walk' ? real.walk[face][Math.floor(real.walk[face].length / 4)] : col;
        else if (a.moving) {
          const list = real.walk[face];
          const rate = real.fps[face] * Math.max(0.4, a.speed / SHEET_SPEED);
          col = list[Math.floor(f.simTime * rate + offset * list.length) % list.length];
        }
        rect = sheetRect(real, col, real.dirRows[face]);
      } else {
        const sheet = sheetIndex(a.kind, a.archetype, a.palette);
        let col = 0;
        if (ov) col = ov === 'walk' ? 1 : 0;
        else if (a.moving) col = WALK_COLS[Math.floor(f.simTime * WALK_FPS * Math.max(0.5, a.speed / 1.6) + offset * 4) % WALK_COLS.length];
        rect = placeholderRect(frameCell(sheet, ROWS[face], col));
      }
      // lift / put down: crouch a little (squash) with the item at the hands
      const working = a.action === 'lift' || a.action === 'putdown';
      const sy = (working ? 0.9 : 1) * pose.sy;
      const sx = turn.sx * pose.sx;
      const slot = slotOf.get(i);
      const occId = slot === undefined ? 0 : occ.dynamicBase + slot;
      if (pose.crop > 0) {
        // sitting stand-in: the legs cut off at the knee, the cut line at seat height
        const fig = (real ? real.head : FIGURE_H) * rect.tpu;
        const cut = Math.min(rect.h - 1, Math.round(rect.baseline + pose.crop * fig));
        put(a.x, a.y + pose.seat, a.z, 1, sy, { ...rect, h: rect.h - cut, baseline: 0 }, a.fade, occId, sx, pose.lean);
      } else put(a.x, a.y + pose.dy, a.z, 1, sy, rect, a.fade, occId, sx, pose.lean);
      if (a.carrying && a.kind === 'person') {
        // the item rests on the head while walking, at the hands while lifting; anchors come from
        // the sheet (its `anchors` or its measured figure height), so a child carries lower
        const head = real ? real.head : FIGURE_H;
        const hands = real ? real.hands : FIGURE_H * 0.4;
        // the item art fills the bottom ~10 of its 32 texels: bottom at y, ~0.5 units tall
        const y = working ? hands * sy - 0.22 : head - 0.12;
        // a hair in front of the figure along the view, so it draws over the head
        const dx = Math.sin(cameraYaw) * 0.02;
        const dz = Math.cos(cameraYaw) * 0.02;
        put(a.x + dx, a.y + y, a.z + dz, 0.75, 1, placeholderRect(itemCell(a.carrying)), a.fade, occId);
      }
      // contact shadow sized from the figure: real sheets by their measured height, placeholders by kind
      const r = real ? Math.min(0.42, Math.max(0.14, 0.12 + real.head * 0.15)) : a.kind === 'animal' ? (a.archetype === 'dog' ? 0.34 : 0.2) : 0.42;
      // a hopping bird's shadow shrinks a little as it leaves the ground
      this.iBlob.setXYZW(b++, a.x, a.y, a.z, r * Math.max(0.2, a.fade) * (1 - pose.dy * 1.5));
    });
    if (f.hero) this.iBlob.setXYZW(b++, f.hero.x, f.hero.y, f.hero.z, 0.42);
    this.mesh.count = n;
    this.drawn = n;
    this.mesh.instanceMatrix.needsUpdate = true;
    this.iRect.needsUpdate = true;
    this.iFade.needsUpdate = true;
    this.iOcc.needsUpdate = true;
    this.blobGeo.instanceCount = b;
    this.iBlob.needsUpdate = true;
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    (this.mesh.material as THREE.Material).dispose();
    this.mesh.customDepthMaterial?.dispose();
    this.mesh.customDistanceMaterial?.dispose();
    this.mesh.dispose();
    this.blobGeo.dispose();
    (this.blobs.material as THREE.Material).dispose();
    this.group.removeFromParent();
  }
}
