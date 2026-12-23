// Time-of-day lighting: sun/moon with texel-stable soft shadows, hemisphere fill, fog,
// lantern point lights (with a small fixed pool of shadow casters), window/lantern emissives.
import * as THREE from 'three';

export type TimeName = 'dawn' | 'day' | 'dusk' | 'night';
export const TIME_NAMES: TimeName[] = ['dawn', 'day', 'dusk', 'night'];

interface Preset {
  /** azimuth from +z (camera side) toward +x, elevation; direction the light comes FROM */
  sunAz: number;
  sunEl: number;
  sun: string;
  sunI: number;
  sky: string;
  ground: string;
  hemiI: number;
  fog: string;
  fogNear: number;
  fogFar: number;
  lantern: number;
  windows: number;
  exposure: number;
  bloom: number;
  // grade
  lift: string;
  gain: string;
  saturation: number;
  contrast: number;
  vignette: number;
  // water
  waterDeep: string;
  waterMid: string;
  waterLight: string;
  foam: string;
  glint: number;
}

const PRESETS: Record<TimeName, Preset> = {
  dawn: {
    sunAz: 68, sunEl: 11, sun: '#ffb487', sunI: 2.3, sky: '#9fb1d8', ground: '#5c4a4c', hemiI: 2.3,
    fog: '#cfb0ad', fogNear: 34, fogFar: 95, lantern: 0.35, windows: 0.4, exposure: 1.05, bloom: 0.35,
    lift: '#2a2340', gain: '#fff0e6', saturation: 0.95, contrast: 1.04, vignette: 0.35,
    waterDeep: '#2d3f5c', waterMid: '#4a6a86', waterLight: '#8fa9bd', foam: '#efe2da', glint: 3.0,
  },
  day: {
    sunAz: -48, sunEl: 52, sun: '#fff4e2', sunI: 3.1, sky: '#a9c8ee', ground: '#6b5d48', hemiI: 2.4,
    fog: '#bcd2e0', fogNear: 40, fogFar: 110, lantern: 0, windows: 0, exposure: 0.95, bloom: 0.2,
    lift: '#1a2232', gain: '#fffaf0', saturation: 1.05, contrast: 1.06, vignette: 0.28,
    waterDeep: '#173f58', waterMid: '#245f78', waterLight: '#5b97aa', foam: '#f4f6f0', glint: 3.5,
  },
  dusk: {
    sunAz: -58, sunEl: 15, sun: '#ffa25a', sunI: 3.2, sky: '#7c84c8', ground: '#4a3438', hemiI: 2.7,
    fog: '#9a7a92', fogNear: 34, fogFar: 100, lantern: 0.65, windows: 0.85, exposure: 1.22, bloom: 0.45,
    lift: '#2b2350', gain: '#fff0e0', saturation: 1.04, contrast: 1.06, vignette: 0.32,
    waterDeep: '#181b3a', waterMid: '#283058', waterLight: '#52578a', foam: '#d6c2c6', glint: 3.2,
  },
  night: {
    sunAz: 38, sunEl: 42, sun: '#8ea8ff', sunI: 0.8, sky: '#2c4474', ground: '#0f1220', hemiI: 1.7,
    fog: '#101a2e', fogNear: 30, fogFar: 90, lantern: 1, windows: 1, exposure: 1.35, bloom: 0.6,
    lift: '#0b1530', gain: '#e6ecff', saturation: 0.9, contrast: 1.1, vignette: 0.5,
    waterDeep: '#070d1c', waterMid: '#0f1c33', waterLight: '#2a3f63', foam: '#8ea0c4', glint: 1.6,
  },
};

/** interpolated lighting state (linear colours) */
export class LightState {
  sunDir = new THREE.Vector3();
  sun = new THREE.Color();
  sunI = 0;
  sky = new THREE.Color();
  ground = new THREE.Color();
  hemiI = 0;
  fog = new THREE.Color();
  fogNear = 0;
  fogFar = 0;
  lantern = 0;
  windows = 0;
  exposure = 1;
  bloom = 0;
  lift = new THREE.Color();
  gain = new THREE.Color();
  saturation = 1;
  contrast = 1;
  vignette = 0;
  waterDeep = new THREE.Color();
  waterMid = new THREE.Color();
  waterLight = new THREE.Color();
  foam = new THREE.Color();
  glint = 0;

  static from(p: Preset): LightState {
    const s = new LightState();
    const az = THREE.MathUtils.degToRad(p.sunAz);
    const el = THREE.MathUtils.degToRad(p.sunEl);
    s.sunDir.set(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el));
    s.sun.set(p.sun);
    s.sunI = p.sunI;
    s.sky.set(p.sky);
    s.ground.set(p.ground);
    s.hemiI = p.hemiI;
    s.fog.set(p.fog);
    s.fogNear = p.fogNear;
    s.fogFar = p.fogFar;
    s.lantern = p.lantern;
    s.windows = p.windows;
    s.exposure = p.exposure;
    s.bloom = p.bloom;
    s.lift.set(p.lift);
    s.gain.set(p.gain);
    s.saturation = p.saturation;
    s.contrast = p.contrast;
    s.vignette = p.vignette;
    s.waterDeep.set(p.waterDeep);
    s.waterMid.set(p.waterMid);
    s.waterLight.set(p.waterLight);
    s.foam.set(p.foam);
    s.glint = p.glint;
    return s;
  }

  lerpStates(a: LightState, b: LightState, t: number): this {
    this.sunDir.copy(a.sunDir).lerp(b.sunDir, t).normalize();
    for (const k of ['sun', 'sky', 'ground', 'fog', 'lift', 'gain', 'waterDeep', 'waterMid', 'waterLight', 'foam'] as const) this[k].copy(a[k]).lerp(b[k], t);
    for (const k of ['sunI', 'hemiI', 'fogNear', 'fogFar', 'lantern', 'windows', 'exposure', 'bloom', 'saturation', 'contrast', 'vignette', 'glint'] as const)
      this[k] = a[k] + (b[k] - a[k]) * t;
    return this;
  }
}

const LANTERN_COLOR = new THREE.Color('#ffa65a');
const LANTERN_INTENSITY = 24; // candela (physically based units, decay 2)
const LANTERN_RANGE = 10;
/** shadow-casting point lights, given to the lanterns nearest the focus */
export const SHADOW_POOL = 3;
/** plain point lights, given to the next-nearest lanterns */
export const PLAIN_POOL = 8;
/** distance over which a pooled light fades out before it is handed to another lantern */
const POOL_FADE = 3;
const SUN_EXTENT = 15;
const SUN_MAP = 1024;

/** most managed lanterns whose glass the per-lantern glow covers (the rest glow by the lantern level) */
export const MANAGED_GLASS_MAX = 48;
/** glass fragments within this distance (xz) of a managed lantern's light take that lantern's level */
const GLASS_REACH = 0.75;

/**
 * Lantern glass glows per lantern for the lanterns the simulation manages (a lamplighter's round):
 * the shared glass material is patched once to multiply its emissive by the level of the managed
 * lantern under the fragment (1 elsewhere: unmanaged lanterns, ship lanterns - bit-identical to the
 * unpatched shader because the factor is exactly 1.0).
 */
type GlassUniforms = { uLampN: { value: number }; uLamp: { value: THREE.Vector3[] } };
const patchedGlass = new WeakMap<THREE.Material, GlassUniforms>();
function patchGlass(mat: THREE.MeshLambertMaterial): GlassUniforms {
  const have = patchedGlass.get(mat);
  if (have) return have;
  const glassUniforms: GlassUniforms = { uLampN: { value: 0 }, uLamp: { value: Array.from({ length: MANAGED_GLASS_MAX }, () => new THREE.Vector3()) } };
  patchedGlass.set(mat, glassUniforms);
  const prev = mat.onBeforeCompile;
  mat.onBeforeCompile = (shader, r) => {
    prev.call(mat, shader, r);
    Object.assign(shader.uniforms, glassUniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vLampXZ;')
      .replace(
        '#include <project_vertex>',
        `#include <project_vertex>
{
  vec4 lw = vec4(transformed, 1.0);
#ifdef USE_INSTANCING
  lw = instanceMatrix * lw;
#endif
  vLampXZ = (modelMatrix * lw).xz;
}`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
varying vec2 vLampXZ;
uniform int uLampN;
uniform vec3 uLamp[${MANAGED_GLASS_MAX}];
float lampLevel(vec2 p) {
  for (int i = 0; i < ${MANAGED_GLASS_MAX}; i++) {
    if (i >= uLampN) break;
    if (distance(p, uLamp[i].xy) < ${GLASS_REACH.toFixed(3)}) return uLamp[i].z;
  }
  return 1.0;
}`,
      )
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance *= lampLevel(vLampXZ);');
  };
  const key = mat.customProgramCacheKey.bind(mat);
  mat.customProgramCacheKey = () => `${key()}|lamp-v1`;
  mat.needsUpdate = true;
  return glassUniforms;
}

const flickerOf = (clock: number, i: number) => 1 + Math.sin(clock * 7.3 + i * 1.7) * 0.025 + Math.sin(clock * 13.1 + i * 3.1) * 0.015;

/**
 * Lighting with fixed light counts (3 shadow-casting + 8 plain point lights, always present, so
 * changing the lanterns never recompiles a material). Each frame the lanterns are ranked by
 * distance to the focus: ranks 0-2 get the shadow lights, ranks 3-10 the plain lights. When there
 * are more lanterns than lights, every light fades with (dCut - d) / POOL_FADE, where dCut is the
 * distance of the nearest lantern without a light, so a light is at zero exactly when its
 * lantern swaps rank with an unlit one (no popping). With <= 11 lanterns all of them stay lit.
 */
export class Lighting {
  readonly sun: THREE.DirectionalLight;
  readonly hemi: THREE.HemisphereLight;
  readonly fog: THREE.Fog;
  readonly state = new LightState();
  readonly plainLights: THREE.PointLight[] = [];
  readonly shadowLights: THREE.PointLight[] = [];
  /** lantern index each pooled light currently covers (-1 none): shadow lights first, then plain */
  readonly assignment: number[] = [];
  private from = new LightState();
  private to = new LightState();
  private t = 1;
  private duration = 1.6;
  timeName: TimeName = 'dusk';
  activeShadowLights = 0;
  private clock = 0;
  private lanterns: THREE.Vector3[] = [];
  /**
   * Per-lantern level 0..1 (index as in the lantern list) for lanterns the simulation manages; NaN =
   * unmanaged (lit by the time-of-day lantern level alone). null = none managed (the old path).
   */
  private levels: Float32Array | null = null;
  private windowMats: THREE.MeshLambertMaterial[] = [];
  private glassMats: THREE.MeshLambertMaterial[] = [];
  /** multiplies fog near/far (overview cameras); 1 = preset */
  fogScale = 1;
  private sunExtent = SUN_EXTENT;
  /**
   * Objects that move (characters, ships). With lazyShadows a lantern's shadow cube map is only
   * re-rendered when its lantern changed or one of these moved within its range - the static town
   * casts the same shadow every frame. false = every frame while lanterns are lit (the old way).
   */
  dynamicCasters: () => Iterable<THREE.Object3D> = () => [];
  /**
   * Movers that are not scene objects of their own (instanced crowd members): a stable key, feet
   * position, radius and a signature of their pose (sprite frame, facing...). Same rules as
   * dynamicCasters.
   */
  dynamicPoints: () => Iterable<{ key: string; x: number; y: number; z: number; r: number; sig: number }> = () => [];
  private pointPoses = new Map<string, { x: number; y: number; z: number; r: number; sig: number }>();
  lazyShadows = true;
  /** cube-map renders requested in the last update (debug / perf) */
  shadowRenders = 0;
  /** lantern map must be re-rendered: its lantern changed / lanterns lit / town rebuilt (never throttled) */
  private stale: boolean[] = [];
  /** lantern map is out of date because a mover passed through its range (throttled, see moverShadowBudget) */
  private moverStale: boolean[] = [];
  private rr = 0;
  /**
   * Most lantern cube maps re-rendered per frame because a mover (the player, NPCs) changed them,
   * round-robin over the out-of-date ones. Re-renders for a new lantern assignment, lanterns turning
   * on or a rebuild are not counted against it.
   */
  moverShadowBudget = 1;
  pointShadowsEnabled = true;
  private sunShadowDirty = true;
  private sunShadowCooldown = 0;
  private lastSunSnapX = NaN;
  private lastSunSnapZ = NaN;
  private lastSunDir = new THREE.Vector3();
  private moverShadowTimer = 0;
  private readonly moverShadowInterval = 0.14;
  private lastLantern: number[] = [];
  private wasOn = false;
  private poses = new Map<THREE.Object3D, { sig: Float64Array; x: number; y: number; z: number; r: number }>();

  constructor(
    private scene: THREE.Scene,
    lanterns: THREE.Vector3[],
    windowMats: THREE.MeshLambertMaterial[],
    glassMats: THREE.MeshLambertMaterial[],
  ) {
    this.sun = new THREE.DirectionalLight(0xffffff, 1);
    this.sun.castShadow = true;
    const sc = this.sun.shadow.camera;
    sc.near = 1;
    sc.far = 90;
    this.setShadowExtent(SUN_EXTENT);
    this.sun.shadow.mapSize.set(SUN_MAP, SUN_MAP);
    this.sun.shadow.bias = -0.0004;
    this.sun.shadow.normalBias = 0.035;
    this.sun.shadow.radius = 2.5;
    this.sun.shadow.autoUpdate = false;
    this.sun.shadow.needsUpdate = true;
    scene.add(this.sun, this.sun.target);

    this.hemi = new THREE.HemisphereLight(0xffffff, 0x000000, 1);
    scene.add(this.hemi);

    this.fog = new THREE.Fog(0x000000, 30, 90);
    scene.fog = this.fog;
    scene.background = new THREE.Color();

    for (let i = 0; i < SHADOW_POOL; i++) {
      const l = new THREE.PointLight(LANTERN_COLOR, 0, LANTERN_RANGE, 2);
      l.castShadow = true;
      l.shadow.mapSize.set(256, 256);
      l.shadow.camera.near = 0.2;
      l.shadow.bias = -0.004;
      l.shadow.normalBias = 0.03;
      l.shadow.radius = 2;
      l.shadow.autoUpdate = false;
      // own layer mask (layer 1 is unused: it only makes three use this mask instead of the
      // camera's) - see setLanternLayer
      l.shadow.camera.layers.set(0);
      l.shadow.camera.layers.enable(1);
      l.name = `lantern-shadow-${i}`;
      scene.add(l);
      this.shadowLights.push(l);
      this.assignment.push(-1);
    }
    for (let i = 0; i < PLAIN_POOL; i++) {
      const l = new THREE.PointLight(LANTERN_COLOR, 0, LANTERN_RANGE, 2);
      l.name = `lantern-${i}`;
      scene.add(l);
      this.plainLights.push(l);
      this.assignment.push(-1);
    }
    this.setLanterns(lanterns, windowMats, glassMats);
    this.setTime('dusk', true);
  }

  /** Replace the lantern positions and the emissive materials (no recompiles). */
  setLanterns(lanterns: THREE.Vector3[], windowMats: THREE.MeshLambertMaterial[], glassMats: THREE.MeshLambertMaterial[]): void {
    this.lanterns = lanterns;
    this.levels = null;
    this.invalidateShadows();
    this.windowMats = windowMats;
    this.glassMats = glassMats;
    this.glassU = glassMats.map(patchGlass);
    for (const u of this.glassU) u.uLampN.value = 0;
    this.applyState();
  }

  /**
   * Levels of the managed lanterns: `levels[i]` 0..1 for lantern i, NaN for unmanaged ones; null =
   * none managed. A managed lantern at 0 takes no pooled light (so it casts no lantern shadow) and
   * its glass is dark; between 0 and 1 its light and glass scale with it (times the lantern level).
   * A lantern entering or leaving the pool is a lantern change for the lazy shadow maps (the pooled
   * light is re-assigned), never a mover.
   */
  setLanternLevels(levels: Float32Array | null): void {
    this.levels = levels;
    for (const u of this.glassU) {
      let n = 0;
      if (levels)
        for (let i = 0; i < levels.length && n < MANAGED_GLASS_MAX; i++) {
          if (Number.isNaN(levels[i])) continue;
          const p = this.lanterns[i];
          if (p) u.uLamp.value[n++].set(p.x, p.z, levels[i]);
        }
      u.uLampN.value = n;
    }
  }
  private glassU: GlassUniforms[] = [];


  /** Half-size of the sun's shadow box around the focus (default 15; larger = blurrier, for overviews). */
  setShadowExtent(e: number): void {
    if (e === this.sunExtent && this.sun.shadow.camera.right === e) return;
    this.sunExtent = e;
    const sc = this.sun.shadow.camera;
    sc.left = -e;
    sc.right = e;
    sc.top = e;
    sc.bottom = -e;
    sc.far = Math.max(90, e * 3);
    sc.updateProjectionMatrix();
    this.sunShadowDirty = true;
  }

  /** `seconds`: how long the sky takes to change over (default 1.6; the game lets it creep) */
  setTime(name: TimeName, instant = false, seconds = 1.6): void {
    this.timeName = name;
    this.duration = seconds;
    this.from = new LightState().lerpStates(this.state, this.state, 0);
    if (instant) this.from = LightState.from(PRESETS[name]);
    this.to = LightState.from(PRESETS[name]);
    this.t = instant ? 1 : 0;
    this.sunShadowDirty = true;
    this.applyState();
  }

  /**
   * Smoothly drive lighting from astronomical solar elevation & light (0 night .. 1 day) without
   * snapping between presets. Optionally adds subtle moonlit contrast lift for open-sea reading.
   */
  setContinuousDaylight(
    daylight: { sunElevationDeg: number; light: number; phase: TimeName },
    hour: number,
    seaMoonLift = true,
  ): void {
    this.timeName = daylight.phase;
    const k = THREE.MathUtils.clamp(daylight.light, 0, 1);
    const nightSt = LightState.from(PRESETS.night);
    const twiSt = LightState.from(hour < 12 ? PRESETS.dawn : PRESETS.dusk);
    const daySt = LightState.from(PRESETS.day);

    if (k <= 0.45) {
      this.state.lerpStates(nightSt, twiSt, THREE.MathUtils.smoothstep(k / 0.45, 0, 1));
    } else {
      this.state.lerpStates(twiSt, daySt, THREE.MathUtils.smoothstep((k - 0.45) / 0.55, 0, 1));
    }

    // Continuous solar azimuth & elevation during daylight, smoothly blending toward moon angle at night
    const solarAz = THREE.MathUtils.clamp((12 - hour) * 11.5, -75, 75);
    const solarEl = THREE.MathUtils.clamp(Math.max(10, daylight.sunElevationDeg), 10, 62);
    const azRad = THREE.MathUtils.degToRad(solarAz);
    const elRad = THREE.MathUtils.degToRad(solarEl);
    const solarDir = new THREE.Vector3(Math.sin(azRad) * Math.cos(elRad), Math.sin(elRad), Math.cos(azRad) * Math.cos(elRad)).normalize();
    const moonBlend = THREE.MathUtils.smoothstep(k, 0.02, 0.32);
    this.state.sunDir.copy(nightSt.sunDir).lerp(solarDir, moonBlend).normalize();

    if (seaMoonLift && k < 0.35) {
      const m = 1 - k / 0.35;
      this.state.sunI += 1.0 * m;
      this.state.hemiI += 1.4 * m;
      this.state.waterDeep.lerp(daySt.waterDeep, 0.1 * m);
      this.state.waterMid.lerp(daySt.waterMid, 0.1 * m);
      this.state.waterLight.lerp(daySt.waterLight, 0.12 * m);
      this.state.foam.lerp(daySt.foam, 0.14 * m);
    }

    this.from.lerpStates(this.state, this.state, 0);
    this.to.lerpStates(this.state, this.state, 0);
    this.t = 1;
    this.applyState();
  }

  get transitioning(): boolean {
    return this.t < 1;
  }

  /** `clock`: the simulation time (seconds) the lantern flicker follows; default: advance by dt. */
  update(dt: number, focus: THREE.Vector3, camera: THREE.Camera, clock?: number): void {
    this.clock = clock ?? this.clock + dt;
    if (this.t < 1) {
      this.t = Math.min(1, this.t + dt / this.duration);
      const e = this.t * this.t * (3 - 2 * this.t);
      this.state.lerpStates(this.from, this.to, e);
      this.sunShadowDirty = true;
    } else this.state.lerpStates(this.to, this.to, 0);
    this.applyState();
    this.placeSun(focus, dt);
    this.updateLanterns(focus, camera, dt);
  }

  private applyState(): void {
    const s = this.state;
    if (this.t >= 1) s.lerpStates(this.to, this.to, 0);
    this.sun.color.copy(s.sun);
    this.sun.intensity = s.sunI;
    this.hemi.color.copy(s.sky);
    this.hemi.groundColor.copy(s.ground);
    this.hemi.intensity = s.hemiI;
    this.fog.color.copy(s.fog);
    this.fog.near = s.fogNear * this.fogScale;
    this.fog.far = s.fogFar * this.fogScale;
    (this.scene.background as THREE.Color).copy(s.fog);
    for (const m of this.windowMats) m.emissiveIntensity = s.windows * 2.4;
    for (const m of this.glassMats) m.emissiveIntensity = s.lantern * 3.2;
  }

  /** Shadow frustum follows the focus point, snapped to whole shadow-map texels to stop shimmering. */
  private _m = new THREE.Matrix4();
  private _r = new THREE.Vector3();
  private _u = new THREE.Vector3();
  private _f = new THREE.Vector3();
  private placeSun(focus: THREE.Vector3, dt = 0): void {
    const d = this.state.sunDir;
    const back = Math.max(45, this.sunExtent * 1.5);
    const eye = this._f.copy(focus).addScaledVector(d, back);
    this._m.lookAt(eye, focus, THREE.Object3D.DEFAULT_UP);
    this._r.setFromMatrixColumn(this._m, 0);
    this._u.setFromMatrixColumn(this._m, 1);
    const texel = (2 * this.sunExtent) / SUN_MAP;
    const rx = focus.dot(this._r);
    const uy = focus.dot(this._u);
    const snapX = Math.round(rx / texel);
    const snapZ = Math.round(uy / texel);
    const snapped = focus
      .clone()
      .addScaledVector(this._r, snapX * texel - rx)
      .addScaledVector(this._u, snapZ * texel - uy);
    this.sun.target.position.copy(snapped);
    this.sun.position.copy(snapped).addScaledVector(d, back);
    this.sun.target.updateMatrixWorld();
    this.sun.updateMatrixWorld();

    this.sunShadowCooldown += Math.max(0, dt);
    const shifted =
      snapX !== this.lastSunSnapX ||
      snapZ !== this.lastSunSnapZ ||
      d.distanceToSquared(this.lastSunDir) > 1e-7;
    if (this.sunShadowDirty || shifted || dt <= 0 || this.sunShadowCooldown >= 0.12) {
      this.sun.shadow.needsUpdate = true;
      this.sunShadowDirty = false;
      this.sunShadowCooldown = 0;
      this.lastSunSnapX = snapX;
      this.lastSunSnapZ = snapZ;
      this.lastSunDir.copy(d);
    }
  }

  /** Draw (or not) objects on `layer` into the lantern shadow maps (maps are redrawn on change). */
  setLanternLayer(layer: number, on: boolean): void {
    for (const l of this.shadowLights) {
      if (l.shadow.camera.layers.isEnabled(layer) === on) continue;
      if (on) l.shadow.camera.layers.enable(layer);
      else l.shadow.camera.layers.disable(layer);
      this.invalidateShadows();
    }
  }

  setPointShadowsEnabled(on: boolean): void {
    if (this.pointShadowsEnabled === on) return;
    this.pointShadowsEnabled = on;
    for (const l of this.shadowLights) {
      l.castShadow = on;
      if (!on) l.shadow.autoUpdate = false;
    }
    if (on) this.invalidateShadows();
  }

  /** Every lantern shadow map is re-rendered the next time its light is lit (e.g. the town changed). */
  invalidateShadows(): void {
    this.sunShadowDirty = true;
    for (let j = 0; j < SHADOW_POOL; j++) {
      this.stale[j] = true;
      this.moverStale[j] = false;
    }
    this.poses.clear();
    this.pointPoses.clear();
  }

  /**
   * Dynamic casters whose pose (world matrix, sprite frame) changed since the last call, as
   * [old position, new position, radius]. Their world matrices are brought up to date here.
   */
  private movedCasters(): { a: THREE.Vector3; b: THREE.Vector3; r: number }[] {
    const out: { a: THREE.Vector3; b: THREE.Vector3; r: number }[] = [];
    const seen = new Set<THREE.Object3D>();
    for (const o of this.dynamicCasters()) {
      seen.add(o);
      o.updateMatrixWorld(true);
      const e = o.matrixWorld.elements;
      const map = ((o as THREE.Mesh).material as THREE.MeshLambertMaterial | undefined)?.map;
      const sig = new Float64Array(21);
      for (let i = 0; i < 16; i++) sig[i] = e[i];
      sig[16] = map ? map.offset.x : 0;
      sig[17] = map ? map.offset.y : 0;
      sig[18] = map ? map.repeat.x : 0;
      sig[19] = map ? map.repeat.y : 0;
      sig[20] = o.visible ? 1 : 0;
      const prev = this.poses.get(o);
      const x = e[12];
      const y = e[13];
      const z = e[14];
      if (!prev) {
        const sphere = new THREE.Box3().setFromObject(o).getBoundingSphere(new THREE.Sphere());
        const r = (Number.isFinite(sphere.radius) ? sphere.radius + sphere.center.distanceTo(new THREE.Vector3(x, y, z)) : 3) + 0.5;
        this.poses.set(o, { sig, x, y, z, r });
        out.push({ a: new THREE.Vector3(x, y, z), b: new THREE.Vector3(x, y, z), r });
        continue;
      }
      let same = true;
      for (let i = 0; i < 21; i++) if (sig[i] !== prev.sig[i]) {
        same = false;
        break;
      }
      if (same) continue;
      out.push({ a: new THREE.Vector3(prev.x, prev.y, prev.z), b: new THREE.Vector3(x, y, z), r: prev.r });
      prev.sig = sig;
      prev.x = x;
      prev.y = y;
      prev.z = z;
    }
    const seenKeys = new Set<string>();
    for (const q of this.dynamicPoints()) {
      seenKeys.add(q.key);
      const prev = this.pointPoses.get(q.key);
      const b = new THREE.Vector3(q.x, q.y, q.z);
      if (!prev) {
        this.pointPoses.set(q.key, { x: q.x, y: q.y, z: q.z, r: q.r, sig: q.sig });
        out.push({ a: b, b, r: q.r });
      } else if (prev.x !== q.x || prev.y !== q.y || prev.z !== q.z || prev.sig !== q.sig) {
        out.push({ a: new THREE.Vector3(prev.x, prev.y, prev.z), b, r: Math.max(prev.r, q.r) });
        Object.assign(prev, { x: q.x, y: q.y, z: q.z, r: q.r, sig: q.sig });
      }
    }
    for (const [k, p] of this.pointPoses)
      if (!seenKeys.has(k)) {
        const at = new THREE.Vector3(p.x, p.y, p.z);
        out.push({ a: at, b: at, r: p.r });
        this.pointPoses.delete(k);
      }
    // a caster that went away (removed from the scene) changes the maps around where it was
    for (const [o, p] of this.poses)
      if (!seen.has(o)) {
        const at = new THREE.Vector3(p.x, p.y, p.z);
        out.push({ a: at, b: at, r: p.r });
        this.poses.delete(o);
      }
    return out;
  }

  private order: { i: number; d: number }[] = [];
  private updateLanterns(focus: THREE.Vector3, _camera: THREE.Camera, dt = 0): void {
    const level = this.state.lantern;
    const on = level > 0.01;
    if (on && !this.wasOn) this.invalidateShadows();
    this.wasOn = on;
    this.moverShadowTimer += Math.max(0, dt);
    const pollMovers = this.pointShadowsEnabled && this.lazyShadows && on && (dt <= 0 || this.moverShadowTimer >= this.moverShadowInterval);
    const moved = pollMovers ? this.movedCasters() : [];
    if (pollMovers) this.moverShadowTimer = 0;
    this.shadowRenders = 0;
    const lv = this.levels;
    const order = this.order;
    let n = 0;
    for (let i = 0; i < this.lanterns.length; i++) {
      // a managed lantern that is out takes no pooled light
      if (lv && lv[i] <= 0) continue;
      const p = this.lanterns[i];
      const o = (order[n++] ??= { i: 0, d: 0 });
      o.i = i;
      o.d = Math.hypot(p.x - focus.x, p.z - focus.z);
    }
    order.length = n;
    order.sort((a, b) => a.d - b.d || a.i - b.i);
    const pool = SHADOW_POOL + PLAIN_POOL;
    const dCut = n > pool ? order[pool].d : Infinity;
    this.activeShadowLights = 0;
    const lights = [...this.shadowLights, ...this.plainLights];
    lights.forEach((l, j) => {
      const o = j < n ? order[j] : undefined;
      if (!o) {
        l.intensity = 0;
        this.assignment[j] = -1;
        if (j < SHADOW_POOL) {
          l.shadow.autoUpdate = false;
          this.stale[j] = true;
        }
        return;
      }
      const fade = dCut === Infinity ? 1 : Math.min(1, Math.max(0, (dCut - o.d) / POOL_FADE));
      l.position.copy(this.lanterns[o.i]);
      const own = lv && !Number.isNaN(lv[o.i]) ? lv[o.i] : 1;
      l.intensity = LANTERN_INTENSITY * level * own * flickerOf(this.clock, o.i) * fade;
      this.assignment[j] = o.i;
      if (j < SHADOW_POOL) {
        if (!this.pointShadowsEnabled) {
          l.castShadow = false;
          l.shadow.autoUpdate = false;
          return;
        }
        l.castShadow = true;
        if (on) this.activeShadowLights++;
        if (!this.lazyShadows) {
          l.shadow.autoUpdate = on;
          if (on) this.shadowRenders++;
          return;
        }
        // lazy: re-render the cube map only when what it shows can have changed. A light at zero
        // intensity contributes nothing, so its map may stay stale until it is lit again.
        l.shadow.autoUpdate = false;
        if (this.lastLantern[j] !== o.i) this.stale[j] = true;
        this.lastLantern[j] = o.i;
        const lp = l.position;
        const reach = (l.distance || LANTERN_RANGE) + 0.01;
        for (const m of moved)
          if (m.a.distanceTo(lp) < reach + m.r || m.b.distanceTo(lp) < reach + m.r) {
            this.moverStale[j] = true;
            break;
          }
        if (on && l.intensity > 0 && this.stale[j]) {
          l.shadow.needsUpdate = true;
          this.stale[j] = false;
          this.moverStale[j] = false;
          this.shadowRenders++;
        }
      }
    });
    if (!this.pointShadowsEnabled || !this.lazyShadows || !on || (!pollMovers && dt > 0)) return;
    // movers: at most moverShadowBudget more maps this frame, round-robin over the out-of-date lit ones
    let budget = this.moverShadowBudget;
    for (let k = 0; k < SHADOW_POOL && budget > 0; k++) {
      const j = (this.rr + k) % SHADOW_POOL;
      const l = this.shadowLights[j];
      if (!this.moverStale[j] || l.intensity <= 0 || l.shadow.needsUpdate) continue;
      l.shadow.needsUpdate = true;
      this.moverStale[j] = false;
      this.shadowRenders++;
      budget--;
      this.rr = (j + 1) % SHADOW_POOL;
    }
  }

  nearestLanternDistance(p: THREE.Vector3): number {
    let best = Infinity;
    for (const l of this.lanterns) best = Math.min(best, Math.hypot(l.x - p.x, l.z - p.z));
    return best;
  }

  /** The lantern positions currently in use. */
  get lanternPositions(): readonly THREE.Vector3[] {
    return this.lanterns;
  }
}
