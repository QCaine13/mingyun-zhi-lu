// Frame-time measurement (debug / port checks). Renders a port in its own offscreen PortView with
// the full game frame (lighting + shadows + post chain) at a fixed size, for each time of day, with
// the hero standing at the spawn and at N deterministic reachable cells (gameplay camera, pitch 38°,
// distance 27). Every frame is stepped with a fixed dt (no rAF) and ends with a 1-pixel readback,
// which waits for the GPU to finish it - so a frame's time is its CPU + GPU cost, serialized (an
// upper bound of what a pipelined frame costs; display refresh and vsync play no part).
import * as THREE from 'three';
import type { ArtSet } from '../art/placeholder';
import { Character, moveCharacter, worldFacing, type SpriteSheet } from '../character';
import { PLAYER_SPEED } from './app';
import type { PortLayout } from '../port/layout';
import { DioramaCamera } from '../render/camera';
import { TIME_NAMES, type TimeName } from '../render/lighting';
import { Post } from '../render/post';
import { PortView } from './portView';
import { sampleReachableCellsOf } from './visibility';

export interface PerfOptions {
  /** times of day (default all four) */
  times?: TimeName[];
  /** reachable cells measured besides the spawn (default 8) */
  positions?: number;
  /** timed frames per position (default 30) */
  frames?: number;
  /** untimed frames before them (shader compiles, shadow maps; default 8) */
  warmup?: number;
  /** render size in CSS px and device pixel ratio (default 1280 x 800 @ 1) */
  width?: number;
  height?: number;
  dpr?: number;
  /** camera yaw in degrees (default 0) */
  yaw?: 0 | 90 | 180 | 270;
  /** Lighting.lazyShadows for this run (default true = what the game does) */
  lazyShadows?: boolean;
  /**
   * 'stand' (default): the hero stands still - the best case for lazy lantern shadows.
   * 'walk': the hero walks at PLAYER_SPEED with his walk cycle (turning when blocked), the camera
   * following, simTime advancing - the case that keeps invalidating lantern shadow maps.
   */
  motion?: 'stand' | 'walk';
  /** crowd casts lantern (point-light) shadows (default false = the game's default: sun + contact shadows only) */
  npcLanternShadows?: boolean;
}

export interface PerfStats {
  /** frames measured */
  n: number;
  msMedian: number;
  /** 10th percentile: closest to the undisturbed cost when other work shares the machine */
  msP10: number;
  msP95: number;
  msMax: number;
  /** draw calls per frame (all passes: shadow maps, scene, post) */
  callsMedian: number;
  callsMax: number;
  /** rendered triangles per frame (all passes) */
  trianglesMedian: number;
  /** lantern shadow cube maps re-rendered per frame (median) */
  shadowRendersMedian: number;
}

export interface PerfResult {
  size: { width: number; height: number; dpr: number };
  lazyShadows: boolean;
  motion: 'stand' | 'walk';
  positions: { x: number; z: number }[];
  byTime: Partial<Record<TimeName, PerfStats>>;
  /** per time and position */
  rows: ({ time: TimeName; x: number; z: number } & PerfStats)[];
  /** document.visibilityState while measuring ('hidden': the browser may deprioritise the tab) */
  visibility: string;
  /** GL renderer string if exposed */
  gpu: string;
  /** NPC simulation step (ms per frame): median and p95 over all measured frames */
  simMs: { median: number; p95: number };
  /** agents in the port / crowd lantern shadows on */
  npcs: number;
  npcLanternShadows: boolean;
  /** median cost of the GPU sync alone (a 1-pixel readback of an idle frame), included in every frame */
  syncMs: number;
  /** total wall time of the run */
  ms: number;
}

const q = (s: number[], p: number) => {
  const a = [...s].sort((x, y) => x - y);
  return a[Math.min(a.length - 1, Math.max(0, Math.ceil(p * a.length) - 1))] ?? 0;
};
const r2 = (v: number) => Math.round(v * 100) / 100;
const DIRS: [number, number][] = [[1, 0], [0, 1], [-1, 0], [0, -1]];

function stats(ms: number[], calls: number[], tris: number[], shadows: number[]): PerfStats {
  return {
    n: ms.length,
    msMedian: r2(q(ms, 0.5)),
    msP10: r2(q(ms, 0.1)),
    msP95: r2(q(ms, 0.95)),
    msMax: r2(Math.max(0, ...ms)),
    callsMedian: q(calls, 0.5),
    callsMax: Math.max(0, ...calls),
    trianglesMedian: q(tris, 0.5),
    shadowRendersMedian: q(shadows, 0.5),
  };
}

/** Yield to the event loop between positions (a MessageChannel hop is not throttled like timers). */
const yieldNow = () =>
  new Promise<void>((ok) => {
    const c = new MessageChannel();
    c.port1.onmessage = () => ok();
    c.port2.postMessage(0);
  });

export async function measurePerf(renderer: THREE.WebGLRenderer, art: ArtSet, sheet: SpriteSheet, L: PortLayout, opts: PerfOptions = {}): Promise<PerfResult> {
  const t0 = performance.now();
  const times = opts.times ?? TIME_NAMES;
  const w = opts.width ?? 1280;
  const h = opts.height ?? 800;
  const dpr = opts.dpr ?? 1;
  const frames = opts.frames ?? 30;
  const warmup = opts.warmup ?? 8;
  const lazy = opts.lazyShadows ?? true;
  const walk = opts.motion === 'walk';
  const cells = sampleReachableCellsOf(L, opts.positions ?? 8);
  const positions = [{ x: L.spawn.x, z: L.spawn.z }, ...cells.map(([x, z]) => ({ x: x + 0.5, z: z + 0.5 }))];

  const gl = renderer.getContext();
  const px = new Uint8Array(4);
  const sync = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
  const dbg = gl.getExtension('WEBGL_debug_renderer_info');
  const gpu = dbg ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL)) : String(gl.getParameter(gl.RENDERER));

  const syncs: number[] = [];
  for (let i = 0; i < 20; i++) {
    const a = performance.now();
    sync();
    syncs.push(performance.now() - a);
  }
  renderer.setPixelRatio(1);
  renderer.setSize(Math.round(w * dpr), Math.round(h * dpr), false);
  const autoReset = renderer.info.autoReset;
  renderer.info.autoReset = false;
  const view = new PortView(art, L);
  const post = new Post(renderer);
  const hero = new Character(sheet);
  view.scene.add(hero.mesh);
  view.extraDynamic.add(hero.mesh);
  view.heroPos = hero.pos;
  view.npcLanternShadows = opts.npcLanternShadows ?? false;
  const npcCount = view.sim.agents.length;
  view.lighting.lazyShadows = lazy;
  const cam = new DioramaCamera(w / h);
  const focus = new THREE.Vector3();
  const rows: PerfResult['rows'] = [];
  const simAll: number[] = [];
  const all = new Map<TimeName, { ms: number[]; calls: number[]; tris: number[]; sh: number[] }>();
  try {
    post.setSize(w, h, dpr);
    cam.setYawSteps(Math.round((opts.yaw ?? 0) / 90), true);
    for (const time of times) {
      view.lighting.setTime(time, true);
      const acc = { ms: [] as number[], calls: [] as number[], tris: [] as number[], sh: [] as number[] };
      all.set(time, acc);
      for (const p of positions) {
        await yieldNow();
        const y = view.walk.heightAt(p.x, p.z) ?? 0;
        hero.pos.set(p.x, y, p.z);
        focus.set(p.x, y + 0.9, p.z);
        cam.snap(focus);
        view.setSimTime(0);
        let dir = positions.indexOf(p) % 4;
        hero.moving = false;
        const ms: number[] = [];
        const calls: number[] = [];
        const tris: number[] = [];
        const sh: number[] = [];
        const simMs: number[] = [];
        for (let i = 0; i < warmup + frames; i++) {
          const a = performance.now();
          renderer.info.reset();
          // one game frame: camera, characters, view (water, ships, lights), post chain
          if (walk) {
            // walk on, turning a quarter when blocked (deterministic: start direction per position)
            const step = (PLAYER_SPEED / 60) * 1;
            for (let tries = 0; tries < 4; tries++) {
              const [dx, dz] = DIRS[dir];
              const x0 = hero.pos.x;
              const z0 = hero.pos.z;
              moveCharacter(hero, dx * step, dz * step, view.walk, view.standingBodies());
              if (Math.hypot(hero.pos.x - x0, hero.pos.z - z0) > step * 0.5) {
                hero.facing = worldFacing(dx, dz);
                break;
              }
              dir = (dir + 1) % 4;
            }
            hero.moving = true;
            focus.set(hero.pos.x, hero.pos.y + 0.9, hero.pos.z);
          }
          cam.update(1 / 60, focus);
          hero.update(1 / 60, cam.yaw);
          view.update(1 / 60, hero.pos, cam);
          post.focus = -focus.clone().applyMatrix4(cam.camera.matrixWorldInverse).z;
          post.render(view.scene, cam.camera, view.lighting.state, null);
          sync();
          const dt = performance.now() - a;
          if (i < warmup) continue;
          ms.push(dt);
          calls.push(renderer.info.render.calls);
          tris.push(renderer.info.render.triangles);
          sh.push(view.lighting.shadowRenders);
          simMs.push(view.simMs);
        }
        rows.push({ time, x: p.x, z: p.z, ...stats(ms, calls, tris, sh) });
        acc.ms.push(...ms);
        acc.calls.push(...calls);
        acc.tris.push(...tris);
        acc.sh.push(...sh);
        simAll.push(...simMs);
      }
    }
  } finally {
    renderer.info.autoReset = autoReset;
    hero.dispose();
    post.dispose();
    view.dispose();
  }
  const byTime: PerfResult['byTime'] = {};
  for (const [t, a] of all) byTime[t] = stats(a.ms, a.calls, a.tris, a.sh);
  return {
    size: { width: w, height: h, dpr },
    lazyShadows: lazy,
    motion: walk ? 'walk' : 'stand',
    positions,
    byTime,
    rows,
    visibility: document.visibilityState,
    gpu,
    syncMs: r2(q(syncs, 0.5)),
    simMs: { median: Math.round(q(simAll, 0.5) * 1000) / 1000, p95: Math.round(q(simAll, 0.95) * 1000) / 1000 },
    npcs: npcCount,
    npcLanternShadows: opts.npcLanternShadows ?? false,
    ms: Math.round(performance.now() - t0),
  };
}
