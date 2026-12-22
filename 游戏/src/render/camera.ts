// Diorama camera: narrow-FOV perspective, pitched down, smooth follow + wheel zoom.
// Gameplay default: yaw 0 (camera to the south looking north), pitch 38°, distance 15..42, follows
// the player. For editing, a caller can detach it (free target), widen the zoom range, rotate the
// yaw in 90° steps, switch to a steeper pitch and override far plane / fog / DoF / sun shadow box.
import * as THREE from 'three';
import { CAMERA_VIEW } from '../port/camera.ts';

// The gameplay numbers live in src/port/camera.ts (CAMERA_VIEW, shared with the node tools).
export const CAMERA_FOV: number = CAMERA_VIEW.fovDeg;
export const CAMERA_PITCH_DEG: number = CAMERA_VIEW.pitchDeg;
export const EDIT_PITCH_DEG: number = CAMERA_VIEW.editPitchDeg;
export const DEFAULT_DISTANCE: number = CAMERA_VIEW.defaultDistance;
export const MIN_DISTANCE: number = CAMERA_VIEW.minDistance;
export const MAX_DISTANCE: number = CAMERA_VIEW.maxDistance;
/** zoom range for editing: close-up to a whole 256x256 map */
export const EDIT_MIN_DISTANCE = 6;
export const EDIT_MAX_DISTANCE = 1400;
const DEFAULT_FAR = 160;

/** Environment settings that depend on how far out the camera is. */
export interface ViewEnv {
  far: number;
  /** multiplies the fog preset's near/far */
  fogScale: number;
  /** false forces DoF off */
  dof: boolean;
  /** half-size of the sun shadow box around the focus */
  shadowExtent: number;
}

export type CameraMode = 'follow' | 'free';

export class DioramaCamera {
  readonly camera: THREE.PerspectiveCamera;
  readonly target = new THREE.Vector3();
  /** 'follow': update(dt, focus) eases the target toward the focus; 'free': the target only moves via pan/setTarget */
  mode: CameraMode = 'follow';
  /** current (smoothed) yaw in radians; 0 = camera to the south (+z) looking north */
  yaw = 0;
  /** current (smoothed) pitch in radians */
  pitch = THREE.MathUtils.degToRad(CAMERA_PITCH_DEG);
  distance = DEFAULT_DISTANCE;
  private wantDistance = DEFAULT_DISTANCE;
  private wantYaw = 0;
  private wantPitch = this.pitch;
  private wantTarget = new THREE.Vector3();
  private minDistance = MIN_DISTANCE;
  private maxDistance = MAX_DISTANCE;
  /**
   * null (default): far 160, preset fog, DoF on, 15-unit shadow box — the gameplay look.
   * 'auto': derived from the distance so a far-out overview stays visible and shadowed.
   * An object: explicit values (missing fields fall back to the defaults).
   */
  envOverride: null | 'auto' | Partial<ViewEnv> = null;

  constructor(aspect: number) {
    this.camera = new THREE.PerspectiveCamera(CAMERA_FOV, aspect, 2, DEFAULT_FAR);
    this.camera.layers.enable(2); // the NPC crowd (src/render/crowd.ts CROWD_LAYER)
  }

  // ---------------- zoom ----------------
  /** Distance limits; values outside are clamped. Default MIN_DISTANCE..MAX_DISTANCE. */
  setZoomRange(min: number, max: number): void {
    this.minDistance = Math.max(0.5, Math.min(min, max));
    this.maxDistance = Math.max(min, max);
    this.wantDistance = THREE.MathUtils.clamp(this.wantDistance, this.minDistance, this.maxDistance);
  }

  get zoomRange(): { min: number; max: number } {
    return { min: this.minDistance, max: this.maxDistance };
  }

  /** zoom factor relative to the default distance (2 = twice as close) */
  setZoom(z: number, instant = false): void {
    this.setDistance(DEFAULT_DISTANCE / Math.max(1e-3, z), instant);
  }

  get zoom(): number {
    return DEFAULT_DISTANCE / this.wantDistance;
  }

  setDistance(d: number, instant = false): void {
    this.wantDistance = THREE.MathUtils.clamp(d, this.minDistance, this.maxDistance);
    if (instant) {
      this.distance = this.wantDistance;
      this.apply();
    }
  }

  wheel(deltaY: number): void {
    this.wantDistance = THREE.MathUtils.clamp(this.wantDistance * Math.exp(deltaY * 0.0012), this.minDistance, this.maxDistance);
  }

  // ---------------- orientation ----------------
  /** Rotate the yaw by `steps` quarter turns (positive = counter-clockwise seen from above), smoothed. */
  rotate(steps: number, instant = false): void {
    this.setYawSteps(Math.round(this.wantYaw / (Math.PI / 2)) + steps, instant);
  }

  /** Yaw as a whole number of quarter turns (any integer; the yaw is continuous so turns take the short way). */
  setYawSteps(steps: number, instant = false): void {
    this.wantYaw = steps * (Math.PI / 2);
    if (instant) {
      this.yaw = this.wantYaw;
      this.apply();
    }
  }

  /** true while the yaw is still easing toward a quarter-turn goal */
  get turning(): boolean {
    return Math.abs(this.wantYaw - this.yaw) > 1e-3;
  }

  /** Target yaw in degrees, normalised to 0 / 90 / 180 / 270. */
  get yawDegrees(): number {
    return (((Math.round(THREE.MathUtils.radToDeg(this.wantYaw)) % 360) + 360) % 360);
  }

  /** 'game' = 38°, 'edit' = 60°, or degrees */
  setPitch(p: 'game' | 'edit' | number, instant = false): void {
    const deg = p === 'game' ? CAMERA_PITCH_DEG : p === 'edit' ? EDIT_PITCH_DEG : THREE.MathUtils.clamp(p, 10, 89);
    this.wantPitch = THREE.MathUtils.degToRad(deg);
    if (instant) {
      this.pitch = this.wantPitch;
      this.apply();
    }
  }

  // ---------------- target ----------------
  /** Free mode: move the target to a world point (y is kept unless given). */
  setTarget(x: number, z: number, y = this.wantTarget.y, instant = false): void {
    this.wantTarget.set(x, y, z);
    if (instant) {
      this.target.copy(this.wantTarget);
      this.apply();
    }
  }

  /** Where the target is easing to (free mode: the panned/set target). */
  get goal(): THREE.Vector3 {
    return this.wantTarget.clone();
  }

  /** Target distance (before easing). */
  get goalDistance(): number {
    return this.wantDistance;
  }

  /** Target pitch in degrees (before easing). */
  get goalPitchDegrees(): number {
    return THREE.MathUtils.radToDeg(this.wantPitch);
  }

  /** Free mode: pan by a camera-relative ground offset (right, forward) in world units. */
  pan(right: number, forward: number): void {
    const r = this.right(new THREE.Vector3());
    const f = this.forward(new THREE.Vector3());
    this.wantTarget.addScaledVector(r, right).addScaledVector(f, forward);
  }

  /** Jump to the focus (target, distance, yaw, pitch) with no easing. */
  snap(focus?: THREE.Vector3): void {
    if (focus) this.wantTarget.copy(focus);
    this.target.copy(this.wantTarget);
    this.distance = this.wantDistance;
    this.yaw = this.wantYaw;
    this.pitch = this.wantPitch;
    this.apply();
  }

  /** In follow mode `focus` is the point to follow; in free mode it is ignored. */
  update(dt: number, focus?: THREE.Vector3): void {
    if (this.mode === 'follow' && focus) this.wantTarget.copy(focus);
    const k = 1 - Math.exp(-dt * 5);
    this.target.lerp(this.wantTarget, this.mode === 'follow' ? k : 1 - Math.exp(-dt * 12));
    this.distance += (this.wantDistance - this.distance) * (1 - Math.exp(-dt * 8));
    const kr = 1 - Math.exp(-dt * 9);
    this.yaw += (this.wantYaw - this.yaw) * kr;
    if (Math.abs(this.wantYaw - this.yaw) < 1e-4) this.yaw = this.wantYaw;
    this.pitch += (this.wantPitch - this.pitch) * kr;
    if (Math.abs(this.wantPitch - this.pitch) < 1e-4) this.pitch = this.wantPitch;
    this.apply();
  }

  /**
   * Frame a world box (e.g. the whole port) from the current yaw/pitch: target at its centre and the
   * smallest distance at which all 8 corners fit in the view with `margin` (NDC) to spare.
   */
  frameBox(box: THREE.Box3, margin = 0.06, instant = true, marginY = margin): void {
    const c = box.getCenter(new THREE.Vector3());
    const corners: THREE.Vector3[] = [];
    for (const x of [box.min.x, box.max.x]) for (const y of [box.min.y, box.max.y]) for (const z of [box.min.z, box.max.z]) corners.push(new THREE.Vector3(x, y, z));
    const cam = this.camera.clone();
    const fits = (d: number) => {
      this.place(cam, c, d, this.wantYaw, this.wantPitch);
      cam.far = d * 4 + 1000;
      cam.updateProjectionMatrix();
      const v = new THREE.Vector3();
      return corners.every((p) => {
        v.copy(p).project(cam);
        return Math.abs(v.x) <= 1 - margin && Math.abs(v.y) <= 1 - marginY && v.z < 1;
      });
    };
    let lo = 0.5;
    let hi = 4000;
    for (let i = 0; i < 40; i++) {
      const mid = (lo + hi) / 2;
      if (fits(mid)) hi = mid;
      else lo = mid;
    }
    this.wantTarget.copy(c);
    this.wantDistance = hi / this.fit; // place() multiplies by fit
    if (instant) this.snap();
  }

  /** Environment for the current distance (see envOverride). */
  env(): ViewEnv {
    const def: ViewEnv = { far: DEFAULT_FAR, fogScale: 1, dof: true, shadowExtent: 15 };
    const o = this.envOverride;
    if (o === null) return def;
    if (o === 'auto') {
      const d = this.distance * this.fit;
      const s = Math.max(1, d / DEFAULT_DISTANCE);
      return { far: Math.max(DEFAULT_FAR, d * 3 + 60), fogScale: s, dof: s <= 1.6, shadowExtent: Math.max(15, Math.min(160, d * 0.7)) };
    }
    return { ...def, ...o };
  }

  /** pull back on narrow/portrait viewports so the diorama slice stays wide enough */
  private get fit(): number {
    return THREE.MathUtils.clamp(1.25 / this.camera.aspect, 1, 1.8);
  }

  private place(cam: THREE.PerspectiveCamera, target: THREE.Vector3, dist: number, yaw: number, pitch: number): void {
    const c = Math.cos(pitch) * dist;
    cam.position.set(target.x + Math.sin(yaw) * c, target.y + Math.sin(pitch) * dist, target.z + Math.cos(yaw) * c);
    cam.lookAt(target);
    cam.updateMatrixWorld();
  }

  private apply(): void {
    this.place(this.camera, this.target, this.distance * this.fit, this.yaw, this.pitch);
    const far = this.env().far;
    if (far !== this.camera.far) {
      this.camera.far = far;
      this.camera.updateProjectionMatrix();
    }
  }

  /**
   * Where the camera is heading: its eye and ground right axis once target, distance, yaw and pitch
   * have eased to their goals (e.g. the end of a 90° turn). Follow mode: the goal target is the focus.
   */
  goalPose(focus?: THREE.Vector3): { eye: THREE.Vector3; right: THREE.Vector3 } {
    const t = focus ?? this.wantTarget;
    const d = this.wantDistance * this.fit;
    const c = Math.cos(this.wantPitch) * d;
    const eye = new THREE.Vector3(t.x + Math.sin(this.wantYaw) * c, t.y + Math.sin(this.wantPitch) * d, t.z + Math.cos(this.wantYaw) * c);
    return { eye, right: new THREE.Vector3(Math.cos(this.wantYaw), 0, -Math.sin(this.wantYaw)) };
  }

  /** camera-relative ground axes */
  forward(out: THREE.Vector3): THREE.Vector3 {
    return out.set(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
  }
  right(out: THREE.Vector3): THREE.Vector3 {
    return out.set(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
  }
}
