// Offscreen port renderer for the dev-server screenshot endpoint (POST /__ports/:id/screenshot).
// Uses its own WebGLRenderer + canvas, PortView, camera and post chain, so the visible view, its
// state and the main renderer are never touched, and it renders synchronously (no rAF): it
// works while the tab is in the background.
import * as THREE from 'three';
import type { ArtSet } from '../art/placeholder';
import { Character, type SpriteSheet } from '../character';
import type { Facing, PortLayout } from '../port/layout';
import { DioramaCamera, EDIT_MAX_DISTANCE, EDIT_MIN_DISTANCE, MAX_DISTANCE } from '../render/camera';
import { TIME_NAMES, type TimeName } from '../render/lighting';
import { loadCrowdSheets } from '../render/crowdArt';
import { Post } from '../render/post';
import type { PortStore } from './portStore';
import { PortView } from './portView';
import { measurePerf, type PerfOptions } from './perf';
import { surveyLayout } from './visibility';

export type ShotView = 'overview' | { x: number; z: number; zoom?: number; yaw?: 0 | 90 | 180 | 270 };

export interface ShotOptions {
  /** default 'dusk' */
  time?: TimeName;
  /** default 'overview' */
  view?: ShotView;
  /** default 1280 x 800 */
  width?: number;
  height?: number;
  /**
   * Render the hero (the default hero sheet, idle) standing at {x, z} (facing default 'down'), or
   * `true`: at the view centre for {x, z} views, at the spawn for 'overview'.
   */
  hero?: { x: number; z: number; facing?: Facing } | true;
  /** with a hero: render with the play-mode see-through ellipse around him (default false) */
  cutaway?: boolean;
  /** simulation clock (seconds) to render at; default 0 (G1: same simTime = same pixels) */
  simTime?: number;
  /** > 1: a contact sheet of that many frames at simTime, simTime + frameStep, ... (max 16) */
  frames?: number;
  /** seconds between frames of a contact sheet (default 0.25) */
  frameStep?: number;
}

export interface PerfRequest extends PerfOptions {
  requestId: string;
  id: string;
}

export interface VisibilityRequest {
  requestId: string;
  id: string;
  count: number;
  yaws: number[];
  cutaway: boolean;
}

export interface ShotRequest extends ShotOptions {
  requestId: string;
  id: string;
}

let renderer: THREE.WebGLRenderer | null = null;

/** The offscreen renderer shared by screenshots, surveys and perf runs (created on first use). */
export function shotRenderer(): THREE.WebGLRenderer {
  if (renderer) return renderer;
  const canvas = document.createElement('canvas');
  renderer = new THREE.WebGLRenderer({ canvas, antialias: false, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(1);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.toneMapping = THREE.NoToneMapping;
  return renderer;
}

/**
 * Renders `layout` at the requested time/view through the full post chain and returns a PNG.
 * 'overview' frames the whole port from the south at the editing pitch.
 */
export async function renderPortImage(art: ArtSet, layout: PortLayout, opts: ShotOptions = {}, heroSheet: SpriteSheet | null = null): Promise<Blob> {
  const w = Math.round(opts.width ?? 1280);
  const h = Math.round(opts.height ?? 800);
  const time = opts.time ?? 'dusk';
  if (!TIME_NAMES.includes(time)) throw new Error(`unknown time ${time}`);
  const r = shotRenderer();
  r.setSize(w, h, false);
  const view = new PortView(art, layout);
  const post = new Post(r);
  let hero: Character | null = null;
  try {
    post.setSize(w, h, 1);
    const cam = new DioramaCamera(w / h);
    const v = opts.view ?? 'overview';
    if (v === 'overview') {
      cam.mode = 'free';
      cam.setZoomRange(EDIT_MIN_DISTANCE, 4000);
      cam.setPitch('edit', true);
      cam.setYawSteps(0, true);
      cam.frameBox(view.bounds());
      cam.envOverride = 'auto';
    } else {
      cam.mode = 'free';
      cam.setZoomRange(EDIT_MIN_DISTANCE, EDIT_MAX_DISTANCE);
      cam.setZoom(v.zoom ?? 1, true);
      cam.setYawSteps(Math.round((v.yaw ?? 0) / 90), true);
      const y = (view.walk.heightAt(v.x, v.z) ?? 0) + 0.9;
      cam.setTarget(v.x, v.z, y, true);
      cam.envOverride = cam.distance > MAX_DISTANCE ? 'auto' : null;
    }
    cam.snap();
    if (opts.hero && heroSheet) {
      const at = opts.hero === true ? (v === 'overview' ? layout.spawn : v) : opts.hero;
      hero = new Character(heroSheet);
      hero.facing = opts.hero === true ? 'down' : (opts.hero.facing ?? 'down');
      const L = layout;
      const cx = Math.min(L.width - 1, Math.max(0, Math.floor(at.x)));
      const cz = Math.min(L.depth - 1, Math.max(0, Math.floor(at.z)));
      hero.pos.set(at.x, view.walk.heightAt(at.x, at.z) ?? L.elevation[cz][cx], at.z);
      hero.update(0, cam.yaw);
      view.scene.add(hero.mesh);
      view.extraDynamic.add(hero.mesh);
      view.heroPos = hero.pos;
      if (opts.cutaway) {
        const p = hero.pos;
        view.port.occlusion.update(Infinity, true, cam.camera, { x: p.x, y: p.y, z: p.z, width: hero.width, height: hero.height });
      }
    }
    view.lighting.setTime(time, true);
    const focus = cam.target.clone();
    const t0 = opts.simTime ?? 0;
    const frames = Math.max(1, Math.round(opts.frames ?? 1));
    const step = opts.frameStep ?? 0.25;
    const renderAt = (t: number) => {
      view.setSimTime(t);
      view.update(0, focus, cam);
      // the crowd moved: select occluders again (NPCs in front of the hero)
      if (opts.cutaway && hero) {
        const p = hero.pos;
        view.port.occlusion.update(Infinity, true, cam.camera, { x: p.x, y: p.y, z: p.z, width: hero.width, height: hero.height });
      }
      cam.snap(); // env().far may have changed with the override
      post.settings.dof = cam.env().dof;
      post.focus = -focus.clone().applyMatrix4(cam.camera.matrixWorldInverse).z;
      post.render(view.scene, cam.camera, view.lighting.state, null);
    };
    const toPng = (c: HTMLCanvasElement) => new Promise<Blob>((resolve, reject) => c.toBlob((b) => (b ? resolve(b) : reject(new Error('toBlob failed'))), 'image/png'));
    if (frames === 1) {
      renderAt(t0);
      return await toPng(r.domElement);
    }
    // contact sheet: frames left to right, top to bottom, each labelled with its simTime
    const cols = Math.min(frames, 4);
    const rows = Math.ceil(frames / cols);
    const scale = Math.min(1, 8192 / (cols * w), 8192 / (rows * h));
    const cw = Math.round(w * scale);
    const ch = Math.round(h * scale);
    const sheet = document.createElement('canvas');
    sheet.width = cols * cw;
    sheet.height = rows * ch;
    const g = sheet.getContext('2d')!;
    g.fillStyle = '#000';
    g.fillRect(0, 0, sheet.width, sheet.height);
    g.font = `${Math.max(11, Math.round(ch / 30))}px ui-monospace, monospace`;
    g.textBaseline = 'top';
    for (let i = 0; i < frames; i++) {
      const t = t0 + i * step;
      renderAt(t);
      const x = (i % cols) * cw;
      const y = Math.floor(i / cols) * ch;
      g.drawImage(r.domElement, x, y, cw, ch);
      const label = `#${i} t=${+t.toFixed(3)}s`;
      g.fillStyle = 'rgba(0,0,0,0.55)';
      g.fillRect(x + 4, y + 4, g.measureText(label).width + 8, Math.max(11, Math.round(ch / 30)) + 6);
      g.fillStyle = '#fff';
      g.fillText(label, x + 8, y + 7);
    }
    return await toPng(sheet);
  } finally {
    hero?.dispose();
    post.dispose();
    view.dispose();
  }
}

/** Heavy requests run in one tab only: the first tab to claim one gets it. */
const claim = async (requestId: string): Promise<boolean> => {
  try {
    return (await fetch(`/__ports/__claim/${encodeURIComponent(requestId)}`, { method: 'POST' })).ok;
  } catch {
    return false;
  }
};

/** Dev only: answer `ports:screenshot`, `ports:visibility` and `ports:perf` requests from the Vite plugin. */
export function installScreenshotService(art: ArtSet, store: PortStore, heroSheet: SpriteSheet | null = null, onBusy: ((busy: boolean) => void) | null = null): void {
  const hot = import.meta.hot;
  if (!hot) return;
  // while a perf run is going on in any tab, the other tabs' game loops stay quiet
  hot.on('ports:quiet', (e: { on: boolean }) => onBusy?.(e.on));
  hot.on('ports:perf', async (req: PerfRequest) => {
    await loadCrowdSheets();
    if (!(await claim(req.requestId))) return;
    const url = `/__ports/__answer/${encodeURIComponent(req.requestId)}`;
    const post = (body: unknown) => fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }).catch(() => {});
    onBusy?.(true);
    try {
      if (!heroSheet) throw new Error('no hero sprite sheet loaded in this tab');
      const { layout, rev } = await store.load(req.id);
      const { requestId: _r, id: _i, ...opts } = req;
      const res = await measurePerf(shotRenderer(), art, heroSheet, layout, opts);
      await post({ port: req.id, rev, ...res });
    } catch (e) {
      await post({ error: e instanceof Error ? e.message : String(e) });
    } finally {
      onBusy?.(false);
    }
  });
  hot.on('ports:visibility', async (req: VisibilityRequest) => {
    await loadCrowdSheets();
    if (!(await claim(req.requestId))) return;
    const url = `/__ports/__answer/${encodeURIComponent(req.requestId)}`;
    const post = (body: unknown) => fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }).catch(() => {});
    try {
      if (!heroSheet) throw new Error('no hero sprite sheet loaded in this tab');
      const { layout, rev } = await store.load(req.id);
      const t0 = performance.now();
      const res = surveyLayout(shotRenderer(), art, heroSheet, layout, { count: req.count, yaws: req.yaws, cutaway: req.cutaway });
      await post({ port: req.id, rev, ...res, ms: Math.round(performance.now() - t0) });
    } catch (e) {
      const problems = (e as { problems?: unknown }).problems;
      await post({ error: e instanceof Error ? e.message : String(e), ...(Array.isArray(problems) ? { problems } : {}) });
    }
  });
  hot.on('ports:screenshot', async (req: ShotRequest) => {
    await loadCrowdSheets();
    const url = `/__ports/__shot/${encodeURIComponent(req.requestId)}`;
    try {
      const { layout } = await store.load(req.id);
      const png = await renderPortImage(art, layout, req, heroSheet);
      await fetch(url, { method: 'POST', headers: { 'content-type': 'image/png' }, body: png });
    } catch (e) {
      const problems = (e as { problems?: unknown }).problems;
      await fetch(url, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ error: e instanceof Error ? e.message : String(e), ...(Array.isArray(problems) ? { problems } : {}) }),
      }).catch(() => {});
    }
  });
}

export interface SeaShotController {
  readonly mode: string;
  readonly activeSeaView: { chart: { canvas: HTMLCanvasElement } } | null;
  getTestApi: () => {
    perf(): unknown;
    teleportSea(lon: number, lat: number, heading?: number): Promise<void>;
    waitTiles(): Promise<void>;
    setClock(date: { month: number; day: number; hour?: number }): void;
    setFixedDay(on: boolean): void;
    setCamera(zoom?: number, yawSteps?: number): void;
    openChart(on?: boolean): boolean;
    depart(): Promise<void>;
    renderNow(): unknown;
  };
}

/** Dev only: answer `sea:screenshot` and `sea:perf` requests from tools/viteSeaPlugin.ts. */
export function installSeaDevService(controller: SeaShotController, errors: string[]): void {
  const hot = import.meta.hot;
  if (!hot) return;

  hot.on('sea:perf', async (req: { requestId: string }) => {
    const url = `/__sea/__answer/${encodeURIComponent(req.requestId)}`;
    const api = controller.getTestApi();
    try {
      const perf = api.perf();
      await fetch(url, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ mode: controller.mode, perf, errors: [...errors] }),
      });
    } catch (e) {
      await fetch(url, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ error: e instanceof Error ? e.message : String(e) }),
      }).catch(() => {});
    }
  });

  hot.on(
    'sea:screenshot',
    async (req: {
      requestId: string;
      lon?: number;
      lat?: number;
      heading?: number;
      hour?: number;
      fixedDay?: boolean;
      zoom?: number;
      yaw?: number;
      chart?: boolean;
    }) => {
      const url = `/__sea/__shot/${encodeURIComponent(req.requestId)}`;
      const api = controller.getTestApi();
      try {
        if (controller.mode !== 'sea' && req.lon === undefined) await api.depart();
        if (req.lon !== undefined && req.lat !== undefined) await api.teleportSea(req.lon, req.lat, req.heading);
        if (req.hour !== undefined) api.setClock({ month: 3, day: 15, hour: req.hour });
        if (req.fixedDay !== undefined) api.setFixedDay(req.fixedDay);
        if (req.zoom !== undefined || req.yaw !== undefined) api.setCamera(req.zoom, req.yaw);
        if (req.chart !== undefined) api.openChart(req.chart);
        await api.waitTiles();
        api.renderNow();

        const targetCanvas =
          req.chart && controller.activeSeaView
            ? controller.activeSeaView.chart.canvas
            : (document.getElementById('app') as HTMLCanvasElement | null);
        if (!targetCanvas) throw new Error('no canvas available');
        const blob = await new Promise<Blob>((resolve, reject) =>
          targetCanvas.toBlob((b) => (b ? resolve(b) : reject(new Error('toBlob failed'))), 'image/png'),
        );
        await fetch(url, { method: 'POST', headers: { 'content-type': 'image/png' }, body: blob });
      } catch (e) {
        await fetch(url, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ error: e instanceof Error ? e.message : String(e) }),
        }).catch(() => {});
      }
    },
  );
}
