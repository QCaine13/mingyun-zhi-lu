// The running game: renderer, camera, post chain, input, player, the current PortView, the frame
// loop, the port store hookup and live reload of external edits. The designer UI drives it through
// the public methods/fields below.
import * as THREE from 'three';
import { makeArt, type ArtSet } from '../art/placeholder';
import { seasonalTrees, type TreeSeason } from '../art/trees2';
import { Character, DEFAULT_HERO, loadHeroSheet, moveCharacter, worldFacing, type SpriteSheet } from '../character';
import { Input } from '../input';
import type { PortLayout } from '../port/layout';
import { CAMERA_PITCH_DEG, DioramaCamera, EDIT_MAX_DISTANCE, EDIT_MIN_DISTANCE, MAX_DISTANCE, MIN_DISTANCE } from '../render/camera';
import type { OcclusionView } from '../render/occlusion';
import { loadCrowdSheets, reloadCrowdSheets } from '../render/crowdArt';
import { Post } from '../render/post';
import { portStore, type PortChange, type PortStore } from './portStore';
import { PortView, type RebuildStats } from './portView';
import { installScreenshotService } from './screenshot';

export const PLAYER_SPEED = 2.5;
/** seconds the occluder selection looks ahead along the player's movement */
const OCCLUSION_LEAD = 0.25;

export type AppMode = 'play' | 'edit';

export type QualityPreset = 'eco' | 'balanced' | 'high';

export const QUALITY_PRESETS: Readonly<
  Record<
    QualityPreset,
    {
      readonly label: string;
      readonly maxDpr: number;
      readonly maxFps: number;
      readonly dof: boolean;
      readonly bloom: boolean;
      readonly pointShadows: boolean;
    }
  >
> = {
  eco: { label: '静音省电', maxDpr: 1, maxFps: 30, dof: false, bloom: false, pointShadows: false },
  balanced: { label: '均衡', maxDpr: 1, maxFps: 60, dof: true, bloom: true, pointShadows: true },
  high: { label: '高画质', maxDpr: 1.5, maxFps: 60, dof: true, bloom: true, pointShadows: true },
};

export interface AppEvents {
  /** a new layout is shown (initial load, loadPort, setLayout, live reload) */
  layout: { layout: PortLayout; stats: RebuildStats; source: 'load' | 'set' | 'external' };
  /**
   * a port file changed on disk. `reloaded`: the current port was reloaded in place. Not reloaded
   * when it is another port, the file was removed, the rev is the one we already show, or
   * externalChangeGuard returned false.
   */
  'external-change': PortChange & { current: boolean; reloaded: boolean };
}

type Listener<K extends keyof AppEvents> = (e: AppEvents[K]) => void;

export class App {
  readonly renderer: THREE.WebGLRenderer;
  readonly cam: DioramaCamera;
  readonly post: Post;
  readonly input = new Input();
  readonly player: Character;
  readonly store: PortStore = portStore();
  view: PortView;
  portId: string;
  /** rev of the file the shown layout was loaded from / last saved as (null: not from disk) */
  rev: string | null;
  /** 'play': WASD walks the player; 'edit': WASD pans the free camera (see setMode) */
  mode: AppMode = 'play';
  /**
   * Play mode, opt-in (V key / ?cutaway=1): a round window is cut into whatever stands in front of
   * the player (see render/occlusion.ts). Off by default; kept across rebuilds and mode switches.
   */
  occlusionFade = false;
  /**
   * Called before an external change to the current port is reloaded; return false to keep the
   * shown layout (e.g. the designer has unsaved edits). The 'external-change' event still fires.
   */
  externalChangeGuard: ((e: PortChange) => boolean) | null = null;
  /** the play camera's yaw (quarter turns) and zoom when play mode was last left (see setMode) */
  private playPose: { yawSteps: number; distance: number } | null = null;
  /** called every frame after input/movement and before the camera update (dt in seconds) */
  readonly beforeCamera = new Set<(dt: number) => void>();
  /** called every frame after the camera and scene update, right before rendering */
  readonly beforeRender = new Set<(dt: number) => void>();
  /** smoothed frames per second */
  fps = 60;
  lastCalls = 0;
  lastTris = 0;
  dpr: number;
  quality: QualityPreset = 'balanced';
  targetFps = 60;
  backgroundFps = 6;
  private listeners = new Map<keyof AppEvents, Set<(e: never) => void>>();
  private lastT = performance.now();
  private saving: Promise<unknown> | null = null;
  private tmp = new THREE.Vector3();
  private fwd = new THREE.Vector3();
  private right = new THREE.Vector3();
  private projVec = new THREE.Vector3();
  private captureCanvas: HTMLCanvasElement | null = null;

  private constructor(
    canvas: HTMLCanvasElement,
    readonly art: ArtSet,
    readonly heroSheet: SpriteSheet,
    portId: string,
    layout: PortLayout,
    rev: string | null,
  ) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'default' });
    this.dpr = Math.min(window.devicePixelRatio || 1, QUALITY_PRESETS[this.quality].maxDpr);
    this.renderer.setPixelRatio(this.dpr);
    this.renderer.setSize(innerWidth, innerHeight, false);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.toneMapping = THREE.NoToneMapping; // done in the post output pass
    this.renderer.info.autoReset = false;

    this.portId = portId;
    this.rev = rev;
    this.view = new PortView(art, layout);
    this.player = new Character(heroSheet);
    this.view.scene.add(this.player.mesh);
    this.view.extraDynamic.add(this.player.mesh);
    this.placePlayer(false);

    this.cam = new DioramaCamera(innerWidth / innerHeight);
    this.post = new Post(this.renderer);
    this.setQuality(this.quality);
    window.addEventListener('resize', () => this.resize());
    this.input.wheelHandler = (dy) => this.cam.wheel(dy);
    this.cam.snap(this.focusPoint());

    this.store.onExternalChange((e) => void this.onExternalChange(e));
    installScreenshotService(art, this.store, heroSheet, (busy) => (this.suspended = busy));
    // a sheet appeared / changed / went away in public/sprites/npc: reload the crowd atlas (dev)
    import.meta.hot?.on('sprites:npc-changed', () => void reloadCrowdSheets());
  }

  /**
   * Loads the port from the store (throws PortNotFoundError / LayoutError) and creates the app.
   * Hero sprite: `heroName`, else the page's `?hero=<name>` (public/sprites/<name>.json; 'sailor' =
   * the procedural placeholder), else DEFAULT_HERO.
   */
  static async create(canvas: HTMLCanvasElement, portId: string, heroName?: string): Promise<App> {
    const store = portStore();
    const hero = heroName ?? new URLSearchParams(location.search).get('hero') ?? DEFAULT_HERO;
    const [loaded, sheet] = await Promise.all([store.load(portId), loadHeroSheet(hero), loadCrowdSheets()]);
    return new App(canvas, makeArt(), sheet, portId, loaded.layout, loaded.rev);
  }

  // ---------------- events ----------------
  on<K extends keyof AppEvents>(event: K, cb: Listener<K>): () => void {
    let set = this.listeners.get(event);
    if (!set) this.listeners.set(event, (set = new Set()));
    const s = set as Set<Listener<K>>;
    s.add(cb);
    return () => s.delete(cb);
  }
  private emit<K extends keyof AppEvents>(event: K, e: AppEvents[K]): void {
    for (const cb of (this.listeners.get(event) ?? []) as Set<Listener<K>>) cb(e);
  }

  // ---------------- layout ----------------
  get layout(): PortLayout {
    return this.view.layout;
  }

  /**
   * Show a layout (rebuild in place). `keepPlayer` (default true): keep the player where it is if
   * that spot is still walkable, else move it to the spawn. Does not touch portId/rev.
   */
  setLayout(layout: PortLayout, opts: { keepPlayer?: boolean; source?: AppEvents['layout']['source'] } = {}): RebuildStats {
    const stats = this.view.setLayout(layout);
    this.view.lighting.setPointShadowsEnabled(QUALITY_PRESETS[this.quality].pointShadows);
    this.view.scene.add(this.player.mesh);
    this.placePlayer(opts.keepPlayer ?? true);
    this.emit('layout', { layout, stats, source: opts.source ?? 'set' });
    return stats;
  }

  private treeSeason: TreeSeason | null = null;
  /** Show the seasonal trees (cherry, maple) as they look in this season: repaints their cells of the tree atlas, no rebuild. */
  setTreeSeason(season: TreeSeason): void {
    if (this.treeSeason === season) return;
    this.treeSeason = season;
    const tex = this.art.trees2, ctx = (tex.image as HTMLCanvasElement).getContext('2d')!;
    for (const { x, y, pix } of seasonalTrees(season)) ctx.putImageData(new ImageData(new Uint8ClampedArray(pix.data), pix.w, pix.h), x, y);
    tex.needsUpdate = true;
  }

  /** Load another port from the store and show it (player at its spawn). */
  async loadPort(id: string): Promise<RebuildStats> {
    const loaded = await this.store.load(id);
    this.portId = id;
    this.rev = loaded.rev;
    const stats = this.setLayout(loaded.layout, { keepPlayer: false, source: 'load' });
    if (this.cam.mode === 'follow') this.cam.snap(this.focusPoint());
    return stats;
  }

  /** Save the shown layout to the current port id, based on `rev`. Throws PortConflictError / PortInvalidError. */
  async save(layout: PortLayout = this.view.layout): Promise<{ rev: string; text: string }> {
    const p = this.store.save(this.portId, layout, this.rev);
    this.saving = p.catch(() => {});
    try {
      const r = await p;
      this.rev = r.rev;
      return r;
    } finally {
      this.saving = null;
    }
  }

  private async onExternalChange(e: PortChange): Promise<void> {
    if (this.saving) await this.saving; // our own write: its rev is known once the PUT returns
    const current = e.id === this.portId;
    if (!current || e.rev === null || e.rev === this.rev || this.externalChangeGuard?.(e) === false) {
      this.emit('external-change', { ...e, current, reloaded: false });
      return;
    }
    try {
      const loaded = await this.store.load(e.id);
      if (loaded.rev === this.rev || e.id !== this.portId) return;
      this.rev = loaded.rev;
      this.setLayout(loaded.layout, { keepPlayer: true, source: 'external' });
      this.emit('external-change', { ...e, current, reloaded: true });
    } catch (err) {
      console.warn(`live reload of ${e.id} failed:`, err);
      this.emit('external-change', { ...e, current, reloaded: false });
    }
  }

  // ---------------- player / camera ----------------
  private placePlayer(keep: boolean): void {
    const p = this.player.pos;
    const h = keep ? this.view.walk.heightAt(p.x, p.z) : null;
    if (h !== null) p.y = h;
    else {
      const L = this.view.layout;
      p.set(L.spawn.x, this.view.walk.heightAt(L.spawn.x, L.spawn.z) ?? 0.5, L.spawn.z);
    }
    this.player.update(0, this.cam?.yaw ?? 0);
  }

  focusPoint(): THREE.Vector3 {
    return new THREE.Vector3(this.player.pos.x, this.player.pos.y + 0.9, this.player.pos.z);
  }

  teleport(x: number, z: number): boolean {
    const h = this.view.walk.heightAt(x, z);
    if (h === null) return false;
    this.player.pos.set(x, h, z);
    if (this.cam.mode === 'follow') this.cam.snap(this.focusPoint());
    return true;
  }

  /**
   * 'play': camera follows the player at 38°, gameplay zoom range and look.
   * 'edit': free camera at 60° with a wide zoom range and the auto far/fog/shadow overrides;
   * WASD pans, the player stands still (still visible).
   */
  setMode(mode: AppMode): void {
    const c = this.cam;
    // play mode keeps its own camera pose (yaw, zoom) across a trip through the designer
    if (mode === 'edit' && this.mode === 'play') this.playPose = { yawSteps: Math.round(c.yawDegrees / 90), distance: c.goalDistance };
    this.mode = mode;
    if (mode === 'edit') {
      c.mode = 'free';
      c.setTarget(c.target.x, c.target.z, c.target.y);
      c.setZoomRange(EDIT_MIN_DISTANCE, EDIT_MAX_DISTANCE);
      c.setPitch('edit');
      c.envOverride = 'auto';
    } else {
      c.mode = 'follow';
      c.setZoomRange(MIN_DISTANCE, MAX_DISTANCE);
      c.setPitch(CAMERA_PITCH_DEG);
      c.envOverride = null;
      if (this.playPose) {
        c.setYawSteps(this.playPose.yawSteps, true);
        c.setDistance(this.playPose.distance, true);
      }
    }
  }

  /**
   * Occluder cut-away for this frame (play mode only, and only while occlusionFade is on): structures
   * between the camera and the player dissolve around him. dt = Infinity skips the easing.
   */
  updateOcclusion(dt: number): void {
    const p = this.player;
    const hero = { x: p.pos.x, y: p.pos.y, z: p.pos.z, width: p.width, height: p.height };
    const on = this.mode === 'play' && this.occlusionFade;
    const ahead: OcclusionView[] = [];
    if (on) {
      // start fading what will be in the way at the end of a turn / a few steps ahead
      const goal = this.cam.goalPose(this.focusPoint());
      if (goal.eye.distanceToSquared(this.cam.camera.position) > 0.01) ahead.push({ eye: goal.eye, right: goal.right, hero });
      const v = this.heroVelocity(dt);
      if (v.lengthSq() > 0.01) {
        const r = this.cam.right(this.right);
        ahead.push({ eye: this.cam.camera.position.clone().addScaledVector(v, OCCLUSION_LEAD), right: r, hero: { ...hero, x: hero.x + v.x * OCCLUSION_LEAD, z: hero.z + v.z * OCCLUSION_LEAD } });
      }
    }
    this.view.port.occlusion.update(dt, on, this.cam.camera, hero, ahead, this.cam.turning);
  }

  private lastHero = new THREE.Vector3(NaN, 0, 0);
  private heroVel = new THREE.Vector3();
  /** player ground velocity, smoothed; teleports/zero dt reset it */
  private heroVelocity(dt: number): THREE.Vector3 {
    const p = this.player.pos;
    if (!Number.isFinite(dt) || dt <= 0 || Number.isNaN(this.lastHero.x) || this.lastHero.distanceTo(p) > 1) this.heroVel.set(0, 0, 0);
    else this.heroVel.lerp(this.tmp.set((p.x - this.lastHero.x) / dt, 0, (p.z - this.lastHero.z) / dt), 0.5);
    this.lastHero.copy(p);
    return this.heroVel;
  }

  /** Jump the occluder fade straight to its target for the current camera/player (no easing). */
  settleOcclusion(): void {
    this.updateOcclusion(Infinity);
  }

  /** Frame the whole port (edit mode). */
  frameAll(instant = false): void {
    this.cam.frameBox(this.view.bounds(), 0.06, instant);
  }

  setQuality(preset: QualityPreset): void {
    const cfg = QUALITY_PRESETS[preset];
    this.quality = preset;
    this.targetFps = cfg.maxFps;
    this.post.settings.dof = cfg.dof;
    this.post.settings.bloom = cfg.bloom;
    this.view.lighting.setPointShadowsEnabled(cfg.pointShadows);
    this.resize();
  }

  /** Resolution cap that replaces the preset's while set (the sea chart draws at native resolution). */
  private dprOverride: number | null = null;
  setDprOverride(v: number | null): void {
    if (v === this.dprOverride) return;
    this.dprOverride = v;
    this.resize();
  }

  resize(): void {
    const { maxDpr } = QUALITY_PRESETS[this.quality];
    this.dpr = Math.min(window.devicePixelRatio || 1, this.quality === 'eco' ? maxDpr : (this.dprOverride ?? maxDpr));
    this.renderer.setPixelRatio(this.dpr);
    this.renderer.setSize(innerWidth, innerHeight, false);
    if (this.cam) {
      this.cam.camera.aspect = innerWidth / innerHeight;
      this.cam.camera.updateProjectionMatrix();
    }
    this.post.setSize(innerWidth, innerHeight, this.dpr);
    this.onResize?.(innerWidth, innerHeight);
  }

  // ---------------- loop ----------------
  /** true: the loop skips frames (a perf run in this tab must not share the GPU with the game) */
  suspended = false;
  /** Optional external view updater (used when S1 sailing scene is active). */
  externalTick: ((dt: number) => void) | null = null;
  onResize: ((w: number, h: number) => void) | null = null;

  start(): void {
    let windowFocused = typeof document !== 'undefined' ? document.hasFocus() : true;
    let lastDrawn = -Infinity;
    window.addEventListener('focus', () => {
      windowFocused = true;
      lastDrawn = -Infinity;
    });
    window.addEventListener('blur', () => {
      windowFocused = false;
    });
    const loop = (now: number) => {
      if (this.suspended || document.hidden) {
        this.lastT = performance.now();
      } else {
        const cap = windowFocused ? this.targetFps : this.backgroundFps;
        const minInterval = cap > 0 ? 1000 / cap : 0;
        if (lastDrawn < 0 || now - lastDrawn >= minInterval - 1) {
          lastDrawn = now;
          this.frame();
        }
      }
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  }

  /** One frame. `fixedDt` (seconds, debug/tests): step by exactly that instead of the wall clock. */
  frame(fixedDt?: number): void {
    const now = performance.now();
    const dt = fixedDt ?? Math.min((now - this.lastT) / 1000, 0.1);
    this.lastT = now;
    if (dt > 0) this.fps += (1 / dt - this.fps) * 0.05;
    if (this.externalTick) {
      this.externalTick(dt);
      return;
    }
    this.renderer.info.reset();
    const { cam, player, view, tmp } = this;

    // movement (camera-relative)
    const a = this.input.axis();
    const moving = a.x !== 0 || a.y !== 0;
    cam.forward(this.fwd);
    cam.right(this.right);
    if (moving) tmp.set(0, 0, 0).addScaledVector(this.right, a.x).addScaledVector(this.fwd, a.y).normalize();
    if (this.mode === 'play') {
      player.moving = moving;
      if (moving) {
        tmp.multiplyScalar(PLAYER_SPEED * dt);
        // walking NPCs do not block the player (they steer around him); standing ones do
        moveCharacter(player, tmp.x, tmp.z, view.walk, view.standingBodies());
        player.facing = worldFacing(tmp.x, tmp.z);
      }
    } else {
      player.moving = false;
      if (moving) cam.pan(a.x * cam.distance * 0.9 * dt, a.y * cam.distance * 0.9 * dt);
    }
    view.heroPos = this.mode === 'play' ? player.pos : null;
    for (const h of this.beforeCamera) h(dt);
    cam.update(dt, this.focusPoint());
    player.update(dt, cam.yaw);
    const follow = cam.mode === 'follow';
    view.update(dt, follow ? player.pos : cam.target, cam);
    this.updateOcclusion(dt);

    // focus locked to the character's view depth (camera target when free)
    tmp.copy(follow ? this.focusPoint() : cam.target).applyMatrix4(cam.camera.matrixWorldInverse);
    this.post.focus = -tmp.z;
    for (const h of this.beforeRender) h(dt);
    const dof = this.post.settings.dof;
    if (!cam.env().dof) this.post.settings.dof = false;
    this.post.render(view.scene, cam.camera, view.lighting.state);
    this.post.settings.dof = dof;
    this.lastCalls = this.renderer.info.render.calls;
    this.lastTris = this.renderer.info.render.triangles;
  }

  /**
   * Synchronously render the active scene (needed because preserveDrawingBuffer is false) and
   * export a downscaled JPEG DataURL for on-demand multimodal VLM observation.
   */
  captureFrameDataUrl(maxDim = 512, quality = 0.72, preRender?: () => void): string | null {
    try {
      if (preRender) {
        preRender();
      } else if (!this.externalTick) {
        const dof = this.post.settings.dof;
        if (!this.cam.env().dof) this.post.settings.dof = false;
        this.post.render(this.view.scene, this.cam.camera, this.view.lighting.state);
        this.post.settings.dof = dof;
      }
      const src = this.renderer.domElement;
      if (!src || src.width <= 0 || src.height <= 0) return null;
      const scale = Math.min(1, maxDim / Math.max(src.width, src.height));
      const w = Math.max(64, Math.round(src.width * scale));
      const h = Math.max(64, Math.round(src.height * scale));
      if (!this.captureCanvas) this.captureCanvas = document.createElement('canvas');
      if (this.captureCanvas.width !== w) this.captureCanvas.width = w;
      if (this.captureCanvas.height !== h) this.captureCanvas.height = h;
      const ctx = this.captureCanvas.getContext('2d');
      if (!ctx) return null;
      ctx.drawImage(src, 0, 0, w, h);
      return this.captureCanvas.toDataURL('image/jpeg', quality);
    } catch {
      return null;
    }
  }

  /** Project a world coordinate in the active port scene into CSS pixel coordinates. */
  projectWorldToScreen(x: number, y: number, z: number): { x: number; y: number; visible: boolean } {
    this.projVec.set(x, y, z).project(this.cam.camera);
    const sx = (this.projVec.x * 0.5 + 0.5) * innerWidth;
    const sy = (-this.projVec.y * 0.5 + 0.5) * innerHeight;
    const visible = this.projVec.z >= -1 && this.projVec.z <= 1 && sx >= -80 && sx <= innerWidth + 80 && sy >= -60 && sy <= innerHeight + 80;
    return { x: sx, y: sy, visible };
  }
}
