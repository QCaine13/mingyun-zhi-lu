// One port as a renderable scene: built port geometry, water, time-of-day lighting and NPCs.
// setLayout() rebuilds in place (disposing the previous port's GPU resources), so an editor can
// call it on every edit. Several instances may exist at once (the screenshot service builds its
// own); nothing here touches the DOM or requestAnimationFrame.
import * as THREE from 'three';
import type { ArtSet } from '../art/placeholder';
import { NpcSim, type NpcAgentView, type SimSnapshot } from '../npc/sim.ts';
import { buildPort, type BuiltPort } from '../port/buildPort';
import { Fleet } from '../port/build/ships';
import { DEFAULT_WIND, setWindUniform } from '../render/animation';
import type { BuildingKind, PortLayout } from '../port/layout';
import type { AiNpcDirective, ObservedNpcInfo } from '../ai/types.ts';
import { makeWalkMap, type WalkMap } from '../port/walk.ts';
import type { DioramaCamera } from '../render/camera';
import { Lighting } from '../render/lighting';
import { CROWD_LAYER, CrowdRenderer } from '../render/crowd';
import type { TimeName } from '../render/lighting';
import { Water } from '../render/water';

export interface RebuildStats {
  /** total setLayout time (ms) */
  ms: number;
  /** buildPort() */
  buildMs: number;
  /** disposing the previous port */
  disposeMs: number;
  /** water.setLayout (incl. the shore field) */
  waterMs: number;
  /** shore distance field alone (0 when ground/edges were unchanged) */
  shoreMs: number;
  triangles: number;
  buildings: number;
  lanterns: number;
  npcs: number;
}

const TEXTURE_KEYS = ['map', 'emissiveMap', 'alphaMap', 'normalMap', 'bumpMap', 'aoMap', 'lightMap', 'specularMap'] as const;

/** Every texture reachable from the art set (top level and one level of nesting). */
function sharedTextures(art: ArtSet): Set<THREE.Texture> {
  const out = new Set<THREE.Texture>();
  const visit = (v: unknown, depth: number) => {
    if (v instanceof THREE.Texture) out.add(v);
    else if (depth < 2 && v && typeof v === 'object') for (const x of Object.values(v)) visit(x, depth + 1);
  };
  visit(art, 0);
  return out;
}

/** Disposes geometries, materials and per-build textures of a built port (never the shared art textures). */
export function disposeBuiltPort(port: BuiltPort, shared: Set<THREE.Texture>): void {
  const mats = new Set<THREE.Material>();
  const geos = new Set<THREE.BufferGeometry>();
  port.group.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    geos.add(m.geometry);
    for (const mat of Array.isArray(m.material) ? m.material : [m.material]) mats.add(mat);
    if (m.customDepthMaterial) mats.add(m.customDepthMaterial);
    if (m.customDistanceMaterial) mats.add(m.customDistanceMaterial);
  });
  for (const mat of [...port.windowMaterials, ...port.lanternMaterials]) mats.add(mat);
  const texs = new Set<THREE.Texture>();
  for (const mat of mats) {
    const rec = mat as unknown as Record<string, unknown>;
    for (const k of TEXTURE_KEYS) if (rec[k] instanceof THREE.Texture && !shared.has(rec[k] as THREE.Texture)) texs.add(rec[k] as THREE.Texture);
    mat.dispose();
  }
  for (const g of geos) g.dispose();
  for (const t of texs) t.dispose();
  port.group.removeFromParent();
  (port as unknown as { dispose?: () => void }).dispose?.();
}

/** Smoke / steam density: thick at dawn and dusk (low sun, lamps lit), lighter by day, thin at night. */
/** longest sim.step of a replay (the sim runs at most 400 ticks = 20 s per step) */
const REPLAY_CHUNK = 10;
/** seconds (sim time) a managed lantern takes to light / go out */
export const LANTERN_EASE = 1;

/** A lantern prop the simulation manages, tied to its light in the built port. */
interface ManagedLantern {
  /** index in layout.props */
  prop: number;
  /** index in port.lanterns (its pooled light / glass) */
  light: number;
  level: number;
}

function smokeAmount(lantern: number, sunUp: number): number {
  const twilight = lantern > 0.01 && sunUp < 0.35 ? 1 : 0;
  return lantern >= 0.99 ? 0.15 : twilight ? 1 : 0.6;
}

export class PortView {
  readonly scene = new THREE.Scene();
  readonly lighting: Lighting;
  readonly water: Water;
  layout: PortLayout;
  port: BuiltPort;
  walk: WalkMap;
  /** the people and animals of the port (src/npc/sim.ts; fixed NPCs of the file + crowds) */
  sim: NpcSim;
  /** draws sim.agents (one instanced mesh + contact shadows) */
  crowd: CrowdRenderer;
  /** seed of the crowd simulation (setNpcSeed rebuilds it) */
  npcSeed = 1;
  /**
   * The player's feet (set by the caller every frame; null = no player): the sim's LOD centre and
   * hero avoidance, the cut-away slots, the player's contact shadow.
   */
  heroPos: { x: number; y: number; z: number } | null = null;
  /** sim.step wall time of the last update (ms, debug / perf) */
  simMs = 0;
  /** lanterns a lamplighter manages (empty: every lantern by the time-of-day level, as before) */
  private managed: ManagedLantern[] = [];
  private levels: Float32Array | null = null;
  /** the sim right after creation (replayed by setSimTime) */
  private simBase: SimSnapshot | null = null;
  lastRebuild: RebuildStats;
  /**
   * Simulation clock (G1), seconds: everything that animates (water, ships, lantern flicker, and
   * later animated props / NPCs) reads it, so a scene at a given simTime is pixel-repeatable.
   * update() advances it by dt × simScale unless simPaused; setSimTime() jumps.
   */
  simTime = 0;
  simPaused = false;
  simScale = 1;
  /** moving shadow casters the view does not own (the player): see Lighting.dynamicCasters */
  readonly extraDynamic = new Set<THREE.Object3D>();
  private shared: Set<THREE.Texture>;
  private disposed = false;

  constructor(
    readonly art: ArtSet,
    layout: PortLayout,
  ) {
    this.shared = sharedTextures(art);
    const t0 = performance.now();
    this.layout = layout;
    this.port = buildPort(layout, art);
    const t1 = performance.now();
    this.scene.add(this.port.group);
    this.walk = makeWalkMap(layout);
    this.water = new Water(layout, this.port.lanterns);
    this.scene.add(this.water.mesh);
    const t2 = performance.now();
    this.lighting = new Lighting(this.scene, this.port.lanterns, this.port.windowMaterials, this.port.lanternMaterials);
    this.lighting.dynamicCasters = () => this.dynamicCasters();
    this.lighting.dynamicPoints = () => this.crowdMovers();
    [this.sim, this.crowd] = this.spawnNpcs();
    this.linkLanterns();
    this.lastRebuild = this.stats(performance.now() - t0, t1 - t0, 0, t2 - t1);
  }

  /** Replace the port: disposes the old one's GPU resources and builds the new one in place. */
  setLayout(layout: PortLayout): RebuildStats {
    if (this.disposed) throw new Error('PortView is disposed');
    const t0 = performance.now();
    const built = buildPort(layout, this.art); // build first: if it throws, the old port stays
    const t1 = performance.now();
    disposeBuiltPort(this.port, this.shared);
    this.crowd.dispose();
    const t2 = performance.now();
    this.layout = layout;
    this.port = built;
    this.scene.add(built.group);
    this.walk = makeWalkMap(layout);
    this.water.setLayout(layout, built.lanterns);
    const t3 = performance.now();
    this.lighting.setLanterns(built.lanterns, built.windowMaterials, built.lanternMaterials);
    setWindUniform(built.anim, this.wind);
    [this.sim, this.crowd] = this.spawnNpcs();
    this.linkLanterns();
    this.applyClock();
    this.lastRebuild = this.stats(performance.now() - t0, t1 - t0, t2 - t1, t3 - t2);
    return this.lastRebuild;
  }

  private stats(ms: number, buildMs: number, disposeMs: number, waterMs: number): RebuildStats {
    const r = (v: number) => Math.round(v * 10) / 10;
    return {
      ms: r(ms),
      buildMs: r(buildMs),
      disposeMs: r(disposeMs),
      waterMs: r(waterMs),
      shoreMs: r(this.water.lastShoreMs),
      triangles: this.port.triangles,
      buildings: this.layout.buildings.length,
      lanterns: this.port.lanterns.length,
      npcs: this.sim.agents.length,
    };
  }

  /** The simulation of the current layout (at the current time of day) and its renderer. */
  private spawnNpcs(): [NpcSim, CrowdRenderer] {
    const sim = NpcSim.create(this.layout, { seed: this.npcSeed, period: this.lighting?.timeName ?? 'dusk' });
    this.simBase = sim.snapshot();
    const crowd = new CrowdRenderer(sim.agents.length, this.port.occlusion);
    crowd.lanternShadows = this.npcLanternFlag ?? false;
    this.scene.add(crowd.group);
    return [sim, crowd];
  }

  private npcLanternFlag = false;
  /**
   * NPCs in lantern (point-light) shadow maps (default false: sun shadow + contact shadow only;
   * they are then neither drawn into lantern maps nor make them redraw). Kept across rebuilds.
   */
  get npcLanternShadows(): boolean {
    return this.npcLanternFlag;
  }
  set npcLanternShadows(on: boolean) {
    this.npcLanternFlag = on;
    this.crowd.lanternShadows = on;
    this.lighting.setLanternLayer(CROWD_LAYER, on);
  }

  /** Rebuild the crowd with another seed (same layout), at the current simTime. */
  setNpcSeed(seed: number): void {
    this.npcSeed = seed >>> 0;
    this.crowd.dispose();
    [this.sim, this.crowd] = this.spawnNpcs();
    this.linkLanterns();
    this.setSimTime(this.simTime);
  }

  /**
   * Tie the lanterns the simulation manages (sim.lanterns(): lantern props in a lamplighter's zone)
   * to their lights in the built port (the nearest light within 1 unit of the prop's cell centre).
   * None managed -> the lighting runs exactly as before (no per-lantern levels).
   */
  private linkLanterns(): void {
    const lights = this.port.lanterns;
    const taken = new Set<number>();
    this.managed = [];
    for (const v of this.sim.lanterns()) {
      let best = -1;
      let bd = 1;
      lights.forEach((p, i) => {
        const d = Math.hypot(p.x - v.x, p.z - v.z);
        if (d < bd && !taken.has(i)) [best, bd] = [i, d];
      });
      if (best < 0) continue;
      taken.add(best);
      this.managed.push({ prop: v.prop, light: best, level: v.lit ? 1 : 0 });
    }
    this.levels = this.managed.length ? new Float32Array(lights.length).fill(NaN) : null;
    this.pushLanternLevels();
  }

  /** Ease managed lanterns toward the simulation's lit / dark (dt: simulated seconds; Infinity = snap). */
  private stepLanterns(dt: number): void {
    if (!this.managed.length) return;
    const k = dt / LANTERN_EASE;
    for (const m of this.managed) {
      const target = this.sim.lanternLit(m.prop) ? 1 : 0;
      m.level = target > m.level ? Math.min(target, m.level + k) : Math.max(target, m.level - k);
    }
    this.pushLanternLevels();
  }

  private pushLanternLevels(): void {
    if (!this.levels) return this.lighting.setLanternLevels(null);
    for (const m of this.managed) this.levels[m.light] = m.level;
    this.lighting.setLanternLevels(this.levels);
  }

  /** Managed lanterns now (debug / tests): prop index, light index, level 0..1. */
  lanternLevels(): { prop: number; light: number; level: number }[] {
    return this.managed.map((m) => ({ ...m }));
  }

  /** Bodies of the NPCs standing still (the player collides only with those). */
  standingBodies(): { pos: { x: number; y: number; z: number }; radius: number }[] {
    const out: { pos: { x: number; y: number; z: number }; radius: number }[] = [];
    for (const a of this.sim.agents) if (a.present && !a.moving && a.fade > 0.5) out.push({ pos: { x: a.x, y: a.y, z: a.z }, radius: a.kind === 'animal' ? 0.2 : 0.3 });
    return out;
  }

  /** Present agents now, per kind, and the crowd's per-period headcount from the layout. */
  headcount(): { present: number; total: number; near: number; byPeriod: Record<TimeName, number> } {
    const a = this.sim.agents;
    const byPeriod = { dawn: 0, day: 0, dusk: 0, night: 0 } as Record<TimeName, number>;
    for (const n of this.layout.npcs) {
      void n;
      for (const k of Object.keys(byPeriod) as TimeName[]) byPeriod[k]++;
    }
    for (const sp of (this.layout as unknown as { population?: { count: Record<string, number> | number }[] }).population ?? [])
      for (const k of Object.keys(byPeriod) as TimeName[]) byPeriod[k] += typeof sp.count === 'number' ? sp.count : (sp.count[k] ?? 0);
    return { present: a.filter((x) => x.present).length, total: a.length, near: a.filter((x) => x.present && x.lod === 'near').length, byPeriod };
  }

  /**
   * Advance animation + lighting for one frame. `focus`: the point lights/shadows/water reflections
   * centre on (player or camera target). Characters not owned by the view (the player) are
   * updated by the caller.
   */
  update(dt: number, focus: THREE.Vector3, cam: DioramaCamera): void {
    if (!this.simPaused) this.simTime += dt * this.simScale;
    const t = this.simTime;
    const env = cam.env();
    // the crowd follows the time of day (walking off / arriving) and the simulation clock
    const period = this.lighting.timeName;
    if (this.sim.period !== period) this.sim.setPeriod(period);
    if (!this.simPaused && dt > 0) {
      const a = performance.now();
      this.sim.step(dt * this.simScale, this.heroPos ? { x: this.heroPos.x, z: this.heroPos.z } : undefined);
      this.simMs = performance.now() - a;
      this.stepLanterns(dt * this.simScale);
    }
    this.lastYaw = cam.yaw;
    this.crowd.update({ agents: this.sim.agents, simTime: t, cameraYaw: cam.yaw, hero: this.heroPos });
    this.applyClock();
    this.lighting.fogScale = env.fogScale;
    this.lighting.setShadowExtent(env.shadowExtent);
    this.lighting.update(dt, focus, cam.camera, t);
    this.water.update(t, this.lighting.state, focus, cam.yaw);
    const ps = this.port.particles;
    if (ps) {
      const s = this.lighting.state;
      ps.setLight(s.sky, s.hemiI, s.sun, s.sunI, s.sunDir.y, smokeAmount(s.lantern, s.sunDir.y));
    }
  }

  /** Push simTime into everything that animates (shader clock, ships). */
  private applyClock(): void {
    const t = this.simTime;
    this.port.anim.uSimTime.value = t;
    if (this.port.boat instanceof Fleet) {
      this.port.boat.time = t;
      this.port.boat.updateMatrixWorld(true);
    }
  }

  /**
   * Movers - things that travel (NPC sprites, extraDynamic: the player): they may invalidate lantern
   * shadow maps (Lighting.dynamicCasters). Ambient motion (bobbing hulls, swaying signs, flags) is
   * not listed: it never invalidates a lantern map and is drawn at the current pose whenever one is
   * re-rendered for another reason.
   */
  *dynamicCasters(): Iterable<THREE.Object3D> {
    yield* this.extraDynamic;
  }

  /**
   * Crowd members that count as movers for lantern shadow maps: present agents with lod 'near'
   * (within the sim's LOD radius of the player). Far agents never invalidate a lantern map.
   */
  *crowdMovers(): Iterable<{ key: string; x: number; y: number; z: number; r: number; sig: number }> {
    if (!this.npcLanternShadows) return;
    for (const a of this.sim.agents) {
      if (!a.present || a.lod !== 'near') continue;
      // pose signature: walking frame changes, facing, action, carried item, fade, work / talk beat quarter
      const sig = (a.moving ? 1 + (Math.floor(this.simTime * 7 * Math.max(0.5, a.speed / 1.6)) & 3) : 0) + 8 * ['down', 'left', 'right', 'up'].indexOf(a.facing) + 64 * ['stand', 'walk', 'lift', 'putdown', 'work', 'talk', 'sit'].indexOf(a.action) + (a.carrying ? 512 : 0) + Math.round(a.fade * 8) * 1024 + 16384 * Math.floor((a.actionPhase ?? 0) * 4);
      yield { key: a.id, x: a.x, y: a.y, z: a.z, r: a.carrying ? 2.6 : 2.2, sig };
    }
  }

  /**
   * Jump the simulation clock (seconds). The crowd is replayed from its start (same layout, seed,
   * time of day and simTime -> the same crowd): restore the creation snapshot, place the period
   * instantly, step `t` seconds without a player. Costs ~t / 0.05 simulation ticks.
   */
  setSimTime(t: number): void {
    this.simTime = t;
    if (this.simBase) {
      this.sim.restore(this.simBase);
      this.sim.setPeriod(this.lighting.timeName, { instant: true });
      // the player (if any) stands where he is for the whole replay: reactions to him (people
      // turning, birds scattering) are part of the same deterministic image
      // in chunks: one sim.step runs at most MAX_TICKS_PER_STEP (400 ticks = 20 s) and drops the rest
      const hero = this.heroPos ? { x: this.heroPos.x, z: this.heroPos.z } : undefined;
      for (let left = t; left > 0; left -= REPLAY_CHUNK) this.sim.step(Math.min(REPLAY_CHUNK, left), hero);
      // lanterns: their lit / dark state at t, fully eased (an image at simTime t is repeatable)
      this.stepLanterns(Infinity);
      this.crowd.resetTurns();
      this.crowd.update({ agents: this.sim.agents, simTime: t, cameraYaw: this.lastYaw, hero: this.heroPos });
    }
    this.applyClock();
  }
  private lastYaw = 0;

  /** Re-place the crowd's instances / cut-away slots for a camera yaw (no simulation step). */
  refreshCrowd(cameraYaw: number): void {
    this.lastYaw = cameraYaw;
    this.crowd.update({ agents: this.sim.agents, simTime: this.simTime, cameraYaw, hero: this.heroPos });
  }

  /** the agents being drawn (read-only views) */
  get agents(): readonly NpcAgentView[] {
    return this.sim.agents;
  }

  applyNpcDirective(directive: AiNpcDirective): boolean {
    return this.sim.setAgentDirective(directive);
  }

  clearNpcDirective(npcId: string): void {
    this.sim.clearAgentDirective(npcId);
  }

  getActiveNpcDirectives() {
    return this.sim.getActiveDirectives();
  }

  getNearbyNpcs(x: number, z: number, radius = 9, maxCount = 6): ObservedNpcInfo[] {
    const labels = new Map<string, string>();
    for (const n of this.layout.npcs) {
      if (n.label) labels.set(n.id, n.label);
    }
    const out: ObservedNpcInfo[] = [];
    for (const a of this.sim.agents) {
      if (!a.present || a.fade <= 0.35) continue;
      const dist = Math.hypot(a.x - x, a.z - z);
      if (dist > radius) continue;
      const label = labels.get(a.id);
      out.push({
        id: a.id,
        archetype: a.archetype,
        ...(label ? { label } : {}),
        x: Math.round(a.x * 100) / 100,
        z: Math.round(a.z * 100) / 100,
        distance: Math.round(dist * 100) / 100,
        action: a.action,
        ...(a.reaction ? { reaction: a.reaction } : {}),
        ...(a.carrying ? { carrying: a.carrying } : {}),
      });
    }
    out.sort((a, b) => a.distance - b.distance);
    return out.slice(0, maxCount);
  }

  getNearbyBuilding(
    x: number,
    z: number,
    maxDist = 7,
  ): { id: string; kind: BuildingKind; label?: string; distance: number } | undefined {
    let best: { id: string; kind: BuildingKind; label?: string; distance: number } | undefined;
    for (const b of this.layout.buildings) {
      const cx = Math.max(b.x, Math.min(x, b.x + b.w));
      const cz = Math.max(b.z, Math.min(z, b.z + b.d));
      const dist = Math.hypot(x - cx, z - cz);
      if (dist > maxDist) continue;
      if (!best || dist < best.distance) {
        best = {
          id: b.id,
          kind: b.kind,
          ...(b.name ? { label: b.name } : {}),
          distance: Math.round(dist * 100) / 100,
        };
      }
    }
    return best;
  }

  private wind = { ...DEFAULT_WIND };
  /**
   * Wind for the animated parts and particles: direction it blows to on the ground (normalised),
   * strength 0..1 (default DEFAULT_WIND: a moderate breeze). Kept across rebuilds.
   */
  setWind(w: { dirX: number; dirZ: number; strength: number }): void {
    this.wind = { ...w };
    setWindUniform(this.port.anim, w);
  }

  get windState(): { dirX: number; dirZ: number; strength: number } {
    return { ...this.wind };
  }

  /** @deprecated alias of simTime */
  get time(): number {
    return this.simTime;
  }
  set time(t: number) {
    this.setSimTime(t);
  }

  /** World bounds of the port (grid footprint, ground to roughly the tallest roof). */
  bounds(): THREE.Box3 {
    const L = this.layout;
    let ground = 0;
    for (const row of L.elevation) for (const h of row) ground = Math.max(ground, h);
    let top = ground + 3;
    for (const b of L.buildings) top = Math.max(top, L.elevation[b.z][b.x] + b.floors * b.floorHeight + 3);
    return new THREE.Box3(new THREE.Vector3(0, -0.6, 0), new THREE.Vector3(L.width, top, L.depth));
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    disposeBuiltPort(this.port, this.shared);
    this.crowd.dispose();
    this.water.dispose();
    for (const l of [...this.lighting.shadowLights, this.lighting.sun]) l.shadow.dispose();
    this.scene.clear();
  }
}
