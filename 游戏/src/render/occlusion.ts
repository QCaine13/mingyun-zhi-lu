// Occluder cut-away (opt-in, V key): a round window around the player through whatever stands in
// front of him.
//
// How: every vertex of a port carries an occluder id (src/port/kit.ts OccluderIds; ground and stairs
// share the terrain id). Each frame OcclusionFade picks the ids whose box any camera->hero ray crosses
// (occluders.ts). While anything hides him, every occluder whose bulk (box centre) lies in front of
// his sprite plane is cut WHOLE inside an ellipse around his body - so the opening is one clean
// shape, never a building split into a cut front and floating sills/frames/eaves behind. Occluders
// whose bulk is behind him are cut only in front of the plane, and only if they actually hide him.
// The terrain (a ledge in front of him) has its own height-field test and is cut only above his
// feet. Weights ease per id (~0.2 s) through a small RG data texture. The ellipse is sized in world
// units (CUTAWAY, view-space tangent coordinates: same at every yaw/zoom and in setViewOffset crops).
// All cuts are made
// with an ordered 4x4 Bayer dither anchored to the art's 16-texel-per-unit world grid (the pattern
// sticks to the surface like its texels: no crawling under the smooth camera, no blur, correct
// depth for DoF/bloom). Shadow depth materials are not patched, so cut parts still cast shadows.
// Disabled (uniform off) the shaders take an early branch and render exactly as before.
import * as THREE from 'three';
import { DEFAULT_SELECT, FADE_IN, heroSamples, selectOccluders, stepFades, terrainBlocks, type HeroShape } from './occluders.ts';

/** fade-in time while the camera turns (s) */
const FAST_IN = 0.06;

const TEX_W = 256;
/** ids reserved per port for moving occluders (NPCs) */
export const DYNAMIC_SLOTS = 64;
/** a box no ray can hit (and below any hero, so the minTop test skips it first) */
const EMPTY_BOX = [1e9, -1e9, 1e9, -1e9, -1e9, -1e9] as const;

/**
 * The cut-away ellipse, in world units at the hero's distance: horizontal / vertical radius on
 * screen around the centre of his body, and the width of the dithered rim (inside the radii).
 * Live-tweakable through setCutaway (debug hook __lookTest.setCutaway).
 */
export const CUTAWAY = { rx: 5.5, ry: 4.5, soft: 0.5 };

/** how far (world units) the ellipse centre sits above the middle of the hero */
const CUTAWAY_LIFT = 0.6;

export function setCutaway(p: Partial<typeof CUTAWAY>): typeof CUTAWAY {
  for (const k of ['rx', 'ry', 'soft'] as const) {
    const v = p[k];
    if (typeof v === 'number' && Number.isFinite(v) && v >= 0) CUTAWAY[k] = v;
  }
  CUTAWAY.rx = Math.max(0.1, CUTAWAY.rx);
  CUTAWAY.ry = Math.max(0.1, CUTAWAY.ry);
  return { ...CUTAWAY };
}

export interface OcclusionUniforms {
  uOccOn: { value: number };
  uOccTex: { value: THREE.DataTexture };
  /** cut-away ellipse in view-space tangent coords: centre xy, radii zw */
  uOccHero: { value: THREE.Vector4 };
  /** rim width as a fraction of the radii (0..1) */
  uOccSoft: { value: number };
  /** the hero's feet line on screen (view-space tangent y) */
  uOccFeetTan: { value: number };
  /** hero ground point xz, camera forward on the ground xz */
  uOccPlane: { value: THREE.Vector4 };
  /** max cut in the ellipse core (0..1) */
  uOccStrength: { value: number };
  /** occluder id of the terrain (ground + stairs; 0 = none) and the hero's feet height */
  uOccTerrain: { value: number };
  uOccFeet: { value: number };
}

const vertexPars = /* glsl */ `
attribute float occluder;
uniform float uOccOn;
uniform sampler2D uOccTex;
uniform float uOccTerrain;
varying float vOccFade;
varying float vOccPlaneCut;
varying float vOccIsTerrain;
varying vec3 vOccWorld;
varying vec3 vOccNormal;
varying vec3 vOccView;
`;

const vertexMain = /* glsl */ `
vOccFade = 0.0;
vOccPlaneCut = 1.0;
vOccIsTerrain = abs(occluder - uOccTerrain) < 0.5 ? 1.0 : 0.0;
if (uOccOn > 0.5 && occluder > 0.5) {
  // r: eased weight of this occluder; g: 0 = cut all of it inside the ellipse, 1 = only what is in
  // front of the hero's sprite plane
  int oid = int(occluder + 0.5);
  vec2 w = texelFetch(uOccTex, ivec2(oid % ${TEX_W}, oid / ${TEX_W}), 0).rg;
  vOccFade = w.r;
  vOccPlaneCut = w.g;
}
vOccWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;
vOccNormal = mat3(modelMatrix) * objectNormal;
vOccView = mvPosition.xyz;
`;

const fragmentPars = /* glsl */ `
uniform float uOccOn;
uniform vec4 uOccHero;
uniform float uOccSoft;
uniform vec4 uOccPlane;
uniform float uOccStrength;
uniform float uOccFeet;
uniform float uOccFeetTan;
varying float vOccFade;
varying float vOccPlaneCut;
varying float vOccIsTerrain;
varying vec3 vOccWorld;
varying vec3 vOccNormal;
varying vec3 vOccView;
float occBayer4(vec2 c) {
  ivec2 p = ivec2(mod(c, 4.0));
  int i = p.x + p.y * 4;
  float m[16] = float[16](0., 8., 2., 10., 12., 4., 14., 6., 3., 11., 1., 9., 15., 7., 13., 5.);
  return (m[i] + 0.5) / 16.0;
}
`;

const fragmentMain = /* glsl */ `
if (uOccOn > 0.5 && vOccFade > 0.001) {
  // in front of the hero: horizontal distance along the view direction (hero at 0, camera < 0)
  float s = dot(vOccWorld.xz - uOccPlane.xy, uOccPlane.zw);
  float front = mix(1.0, 1.0 - smoothstep(-0.15, 0.0, s), step(0.5, vOccPlaneCut));
  // ellipse around his body: fully cut inside, an ordered dissolve over the rim
  float terrain = vOccIsTerrain;
  vec2 tp = vOccView.xy / max(-vOccView.z, 1e-3);
  float d = length((tp - uOccHero.xy) / uOccHero.zw);
  float ring = 1.0 - smoothstep(1.0 - uOccSoft, 1.0, d);
  float amount = vOccFade * front * ring * uOccStrength;
  // terrain (a hollow shell): only ledges at least ~one level above his feet, and only above his
  // feet line on screen (rays through the cut then reach him or the ground behind him, never the
  // inside of the ledge)
  amount *= mix(1.0, step(uOccFeet + 0.2, vOccWorld.y) * step(uOccFeetTan, tp.y), terrain);
  if (amount > 0.0) {
    // texel-anchored dither: the face's two in-plane world axes at 16 cells per unit
    vec3 an = abs(vOccNormal);
    vec2 uvw = an.y >= max(an.x, an.z) ? vOccWorld.xz : an.x >= an.z ? vOccWorld.zy : vOccWorld.xy;
    if (occBayer4(floor(uvw * 16.0 + 1e-3)) < amount) discard;
  }
}
`;

/** Shared uniforms for one built port (all its materials read the same objects). */
export function createOcclusionUniforms(): OcclusionUniforms {
  const tex = new THREE.DataTexture(new Uint8Array(TEX_W * 2), TEX_W, 1, THREE.RGFormat, THREE.UnsignedByteType);
  tex.magFilter = tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.colorSpace = THREE.NoColorSpace;
  tex.unpackAlignment = 1;
  tex.needsUpdate = true;
  return {
    uOccOn: { value: 0 },
    uOccTex: { value: tex },
    uOccHero: { value: new THREE.Vector4(0, 0, 1, 1) },
    uOccSoft: { value: 0.5 },
    uOccFeetTan: { value: 0 },
    uOccPlane: { value: new THREE.Vector4(0, 0, 0, -1) },
    uOccStrength: { value: 1 },
    uOccTerrain: { value: 0 },
    uOccFeet: { value: 0 },
  };
}

/** Patches a port material (Lambert) to apply the cut-away. Depth/distance materials stay as they are. */
export function applyOcclusion(mat: THREE.MeshLambertMaterial, u: OcclusionUniforms): void {
  (mat as unknown as { defaultAttributeValues: Record<string, number[]> }).defaultAttributeValues = { occluder: [0] };
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, u);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${vertexPars}`)
      .replace('#include <project_vertex>', `#include <project_vertex>\n${vertexMain}`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${fragmentPars}`)
      .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>\n${fragmentMain}`);
  };
  mat.customProgramCacheKey = () => 'occlusion-v4';
}

/** A camera eye + its ground right axis + the hero, for selecting occluders. */
export interface OcclusionView {
  eye: { x: number; y: number; z: number };
  right: { x: number; z: number };
  hero: HeroShape;
}

/** Per-port occluder state: boxes, eased weights, the weight texture. */
export class OcclusionFade {
  readonly count: number;
  private fade: Float32Array;
  private target: Uint8Array;
  /** ids a camera->hero ray crosses */
  private hit: Uint8Array;
  /** 1 = cut only in front of the sprite plane (bulk behind him), 0 = cut whole inside the ellipse */
  private planeCut: Uint8Array;
  private cx: Float32Array;
  private cz: Float32Array;
  private data: Uint8Array;
  private eye = { x: 0, y: 0, z: 0 };
  private right = new THREE.Vector3();
  private fwd = new THREE.Vector3();
  private v = new THREE.Vector3();
  /** ids currently in the way (debug) */
  active = 0;
  /** 1 while anything hides him (the hole is opening / open) */
  global = 0;

  /**
   * `terrainId`: the id the ground and stairs were built with (0 = none); its box is ignored and
   * `terrainHeight(x, z)` (ground height of the cell containing the point) decides instead.
   */
  readonly boxes: Float32Array;
  /** first of the DYNAMIC_SLOTS ids reserved for moving occluders (characters), see setDynamic */
  readonly dynamicBase: number;

  constructor(
    readonly uniforms: OcclusionUniforms,
    staticBoxes: Float32Array,
    readonly terrainId = 0,
    private terrainHeight: ((x: number, z: number) => number) | null = null,
  ) {
    uniforms.uOccTerrain.value = terrainId;
    this.dynamicBase = staticBoxes.length / 6;
    const boxes = new Float32Array(staticBoxes.length + DYNAMIC_SLOTS * 6);
    boxes.set(staticBoxes);
    for (let i = this.dynamicBase; i < this.dynamicBase + DYNAMIC_SLOTS; i++) boxes.set(EMPTY_BOX, i * 6);
    this.boxes = boxes;
    this.count = boxes.length / 6;
    const rows = Math.max(1, Math.ceil(this.count / TEX_W));
    this.data = new Uint8Array(TEX_W * rows * 2);
    this.hit = new Uint8Array(this.count);
    this.planeCut = new Uint8Array(this.count);
    this.cx = new Float32Array(this.count);
    this.cz = new Float32Array(this.count);
    for (let i = 0; i < this.count; i++) {
      this.cx[i] = (boxes[i * 6] + boxes[i * 6 + 3]) / 2;
      this.cz[i] = (boxes[i * 6 + 2] + boxes[i * 6 + 5]) / 2;
    }
    this.fade = new Float32Array(this.count);
    this.target = new Uint8Array(this.count);
    const old = uniforms.uOccTex.value;
    const tex = new THREE.DataTexture(this.data, TEX_W, rows, THREE.RGFormat, THREE.UnsignedByteType);
    tex.magFilter = tex.minFilter = THREE.NearestFilter;
    tex.generateMipmaps = false;
    tex.colorSpace = THREE.NoColorSpace;
    tex.unpackAlignment = 1;
    tex.needsUpdate = true;
    uniforms.uOccTex.value = tex;
    old.dispose();
  }

  /**
   * One frame. `on` false: everything back to uncut at once and the shaders' branch off.
   * `dt` = Infinity jumps every weight to its target. `ahead`: extra views to select for as well, so
   * fades start before the occluder is actually in the way (the camera's goal pose during a turn,
   * the hero a moment ahead while walking); the shader still only cuts what is in front of him now.
   * `fast`: fade in at FAST_IN (during a camera turn the view sweeps faster than a normal fade).
   */
  update(dt: number, on: boolean, camera: THREE.PerspectiveCamera, hero: HeroShape, ahead: OcclusionView[] = [], fast = false): void {
    const u = this.uniforms;
    if (!on) {
      if (u.uOccOn.value !== 0 || this.active) {
        u.uOccOn.value = 0;
        this.fade.fill(0);
        this.target.fill(0);
        this.active = 0;
        this.global = 0;
        this.upload();
      }
      return;
    }
    u.uOccOn.value = 1;
    camera.updateMatrixWorld();
    const e = camera.getWorldPosition(this.v);
    this.eye.x = e.x;
    this.eye.y = e.y;
    this.eye.z = e.z;
    // camera ground axes from its matrix (works for any yaw)
    this.right.setFromMatrixColumn(camera.matrixWorld, 0).setY(0).normalize();
    this.fwd.setFromMatrixColumn(camera.matrixWorld, 2).negate().setY(0).normalize();
    const views: OcclusionView[] = [{ eye: this.eye, right: { x: this.right.x, z: this.right.z }, hero }, ...ahead];
    const hit = this.hit;
    hit.fill(0);
    let terrain = false;
    for (const v of views) {
      const samples = heroSamples(v.hero, v.right);
      selectOccluders(this.boxes, this.count, v.eye, samples, v.hero.y, hit, DEFAULT_SELECT, this.terrainId, true);
      if (!terrain && this.terrainId && this.terrainHeight) terrain = terrainBlocks(this.terrainHeight, v.eye, samples, DEFAULT_SELECT.endGap);
    }
    let n = 0;
    for (let i = 0; i < this.count; i++) n += hit[i];
    if (terrain) n++;
    this.active = n;
    // One clean hole while anything hides him: every occluder whose bulk (box centre) is in front of
    // his sprite plane is cut whole inside the ellipse, so no building is split into a cut front and
    // a floating back (sills, frames, eaves left hanging in the opening). Occluders whose bulk is
    // behind him are cut only in front of the plane, and only if they actually hide him (an eave over
    // his head) - the wall behind him stays. The terrain is cut by its own test, in front only.
    const hidden = n > 0;
    for (let i = 1; i < this.count; i++) {
      if (i === this.terrainId) {
        this.target[i] = terrain ? 1 : 0;
        this.planeCut[i] = 1;
        continue;
      }
      const sc = (this.cx[i] - hero.x) * this.fwd.x + (this.cz[i] - hero.z) * this.fwd.z;
      // something he stands inside / under (a walk-through gate arch, an arcade) is never cut whole:
      // only its part in front of him goes, as with a doorway he walks through
      const o = i * 6;
      const under = hero.x > this.boxes[o] && hero.x < this.boxes[o + 3] && hero.z > this.boxes[o + 2] && hero.z < this.boxes[o + 5];
      const whole = sc < 0 && !under;
      this.target[i] = hidden && (whole || hit[i]) ? 1 : 0;
      // keep the mode while the occluder is (fading) cut, so it never flips mid-fade
      if (this.fade[i] === 0 || this.target[i]) this.planeCut[i] = whole ? 0 : 1;
    }
    const fadeIn = fast ? FAST_IN : FADE_IN;
    stepFades(this.fade, this.target, dt, fadeIn);
    this.upload();
    this.global = hidden ? 1 : 0;

    // the ellipse: centred on his body, radii in world units at his distance from the camera
    const view = camera.matrixWorldInverse;
    // centre a little above his middle: behind a building the ground in front of him is its inside
    const c = this.v.set(hero.x, hero.y + hero.height * 0.55 + CUTAWAY_LIFT, hero.z).applyMatrix4(view);
    const depth = Math.max(-c.z, 1e-3);
    const cx = c.x / depth;
    const cy = c.y / depth;
    u.uOccHero.value.set(cx, cy, CUTAWAY.rx / depth, CUTAWAY.ry / depth);
    u.uOccSoft.value = Math.min(1, CUTAWAY.soft / Math.min(CUTAWAY.rx, CUTAWAY.ry));
    const f = this.v.set(hero.x, hero.y, hero.z).applyMatrix4(view);
    u.uOccFeetTan.value = f.y / Math.max(-f.z, 1e-3);
    u.uOccPlane.value.set(hero.x, hero.z, this.fwd.x, this.fwd.z);
    u.uOccFeet.value = hero.y;
  }

  /**
   * Place a moving occluder (slot 0..DYNAMIC_SLOTS-1; e.g. an NPC sprite) or remove it (null).
   * Its geometry must carry the id dynamicBase + slot in its `occluder` attribute.
   */
  setDynamic(slot: number, box: readonly [number, number, number, number, number, number] | null): void {
    if (slot < 0 || slot >= DYNAMIC_SLOTS) return;
    const i = this.dynamicBase + slot;
    this.boxes.set(box ?? EMPTY_BOX, i * 6);
    this.cx[i] = box ? (box[0] + box[3]) / 2 : 1e9;
    this.cz[i] = box ? (box[2] + box[5]) / 2 : 1e9;
  }

  /** Current weight of an id (debug/tests). */
  weight(id: number): number {
    return this.fade[id] ?? 0;
  }

  private upload(): void {
    for (let i = 0; i < this.count; i++) {
      this.data[i * 2] = Math.round(this.fade[i] * 255);
      this.data[i * 2 + 1] = this.planeCut[i] * 255;
    }
    this.uniforms.uOccTex.value.needsUpdate = true;
  }

  dispose(): void {
    this.uniforms.uOccTex.value.dispose();
  }
}
