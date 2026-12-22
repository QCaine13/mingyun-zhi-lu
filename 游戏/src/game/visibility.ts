// Hero visibility measurement (debug / verification): how much of the player sprite is actually
// visible on screen. Renders a small crop around the player: first the scene's depth with the REAL
// materials (colour writes off, so alpha-cut trees and the occlusion cut-away's discards count), then
// the player's silhouette depth-tested against it; the unoccluded silhouette is the denominator.
import * as THREE from 'three';
import type { ArtSet } from '../art/placeholder';
import { Character, type SpriteSheet } from '../character';
import { walkGraph } from '../port/analyze';
import type { PortLayout } from '../port/layout';
import { DioramaCamera } from '../render/camera';
import type { App } from './app';
import { CROWD_LAYER } from '../render/crowd';
import { PortView } from './portView';

export const PROBE = 64;

/** Screen-space crop (CSS px) around a mesh's bounding box, as [x, y, size]. */
export function cropAround(m: THREE.Mesh, camera: THREE.Camera, w: number, h: number): [number, number, number] {
  m.updateMatrixWorld();
  const bb = m.geometry.boundingBox ?? (m.geometry.computeBoundingBox(), m.geometry.boundingBox!);
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  const v = new THREE.Vector3();
  for (const [lx, ly] of [[bb.min.x, bb.min.y], [bb.max.x, bb.min.y], [bb.max.x, bb.max.y], [bb.min.x, bb.max.y]]) {
    v.set(lx, ly, 0).applyMatrix4(m.matrixWorld).project(camera);
    const sx = (v.x * 0.5 + 0.5) * w;
    const sy = (1 - (v.y * 0.5 + 0.5)) * h;
    x0 = Math.min(x0, sx);
    x1 = Math.max(x1, sx);
    y0 = Math.min(y0, sy);
    y1 = Math.max(y1, sy);
  }
  const size = Math.max(x1 - x0, y1 - y0) + 2;
  return [(x0 + x1) / 2 - size / 2, (y0 + y1) / 2 - size / 2, size];
}

/**
 * Renders the scene's depth into the current render target with every material's colour writes off
 * (the real shaders run, so alpha tests and discards are honoured). `hide` is left out.
 */
export function renderDepthOnly(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera, hide: THREE.Object3D): void {
  // a locked colour mask instead of touching the materials' colorWrite
  const color = renderer.state.buffers.color;
  const bg = scene.background;
  scene.background = null;
  const vis = hide.visible;
  hide.visible = false;
  color.setMask(false);
  color.setLocked(true);
  renderer.render(scene, camera);
  color.setLocked(false);
  color.setMask(true);
  hide.visible = vis;
  scene.background = bg;
}

export interface Visibility {
  /** visible player pixels (probe resolution) */
  visible: number;
  /** player pixels with nothing in front */
  total: number;
  fraction: number;
}

/** Measures the player's visible fraction from `camera` (sizes in CSS px of the main view). */
export class HeroVisibility {
  private rt = new THREE.WebGLRenderTarget(PROBE, PROBE);
  private buf = new Uint8Array(PROBE * PROBE * 4);
  /** flat white wherever the sprite's alpha passes (a textured MeshBasicMaterial would carry its colours) */
  private maskMat = new THREE.ShaderMaterial({
    uniforms: { map: { value: null }, uvTransform: { value: new THREE.Matrix3() } },
    vertexShader: `uniform mat3 uvTransform; varying vec2 vUv;
      void main() { vUv = (uvTransform * vec3(uv, 1.0)).xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `uniform sampler2D map; varying vec2 vUv;
      void main() { if (texture2D(map, vUv).a < 0.5) discard; gl_FragColor = vec4(1.0); }`,
    side: THREE.DoubleSide,
  });
  /** RGBA readbacks of the last measure (debug): visible silhouette, full silhouette */
  readonly lastMasks = { visible: new Uint8Array(PROBE * PROBE * 4), total: new Uint8Array(PROBE * PROBE * 4) };

  constructor(private renderer: THREE.WebGLRenderer) {}

  measure(scene: THREE.Scene, camera: THREE.PerspectiveCamera, player: Character, w: number, h: number): Visibility {
    const r = this.renderer;
    const m = player.mesh;
    const [x, y, size] = cropAround(m, camera, w, h);
    camera.setViewOffset(w, h, x, y, size, size);
    const prevAuto = r.shadowMap.autoUpdate;
    r.shadowMap.autoUpdate = false;
    const prevClear = r.getClearColor(new THREE.Color());
    const prevAlpha = r.getClearAlpha();
    const prevAutoClear = r.autoClear;
    const saved = m.material as THREE.MeshLambertMaterial;
    const map = saved.map!;
    map.updateMatrix();
    this.maskMat.uniforms.map.value = map;
    (this.maskMat.uniforms.uvTransform.value as THREE.Matrix3).copy(map.matrix);
    r.setRenderTarget(this.rt);
    r.setClearColor(0x000000, 1);

    const count = (): number => {
      r.readRenderTargetPixels(this.rt, 0, 0, PROBE, PROBE, this.buf);
      let n = 0;
      for (let i = 0; i < PROBE * PROBE; i++) if (this.buf[i * 4] > 127) n++;
      return n;
    };
    // occluded
    r.clear();
    renderDepthOnly(r, scene, camera, m);
    r.autoClear = false;
    m.material = this.maskMat;
    r.render(m, camera);
    const visible = count();
    this.lastMasks.visible.set(this.buf);
    // unoccluded
    r.clear();
    r.render(m, camera);
    const total = count();
    this.lastMasks.total.set(this.buf);

    m.material = saved;
    r.autoClear = prevAutoClear;
    r.setClearColor(prevClear, prevAlpha);
    r.shadowMap.autoUpdate = prevAuto;
    camera.clearViewOffset();
    camera.updateProjectionMatrix();
    r.setRenderTarget(null);
    return { visible, total, fraction: total ? visible / total : 0 };
  }

  dispose(): void {
    this.rt.dispose();
    this.maskMat.dispose();
  }
}

export interface SurveyRow {
  x: number;
  z: number;
  yaw: number;
  fraction: number;
  visible: number;
  total: number;
}

export interface SurveySummary {
  n: number;
  median: number;
  p10: number;
  min: number;
  below05: number;
  mean: number;
}

export function summarize(values: number[]): SurveySummary {
  const s = [...values].sort((a, b) => a - b);
  const q = (p: number) => s[Math.min(s.length - 1, Math.max(0, Math.floor(p * (s.length - 1))))];
  const r = (v: number) => Math.round(v * 1000) / 1000;
  return {
    n: s.length,
    median: r(q(0.5)),
    p10: r(q(0.1)),
    min: r(s[0] ?? 0),
    below05: r(s.filter((v) => v < 0.5).length / Math.max(1, s.length)),
    mean: r(s.reduce((a, b) => a + b, 0) / Math.max(1, s.length)),
  };
}

/**
 * Reachable cells (from the spawn) of a layout, thinned to about `count` cells spread over the map
 * (every k-th cell in row order). Deterministic for a given layout and count.
 */
export function sampleReachableCellsOf(L: PortLayout, count: number): [number, number][] {
  const { reach } = walkGraph(L);
  const seen = reach(Math.floor(L.spawn.x), Math.floor(L.spawn.z));
  const all: [number, number][] = [];
  for (let z = 0; z < L.depth; z++) for (let x = 0; x < L.width; x++) if (seen[z * L.width + x]) all.push([x, z]);
  if (all.length <= count) return all;
  const k = all.length / count;
  const out: [number, number][] = [];
  for (let i = 0; i < count; i++) out.push(all[Math.floor(i * k + k / 2)]);
  return out;
}

/** sampleReachableCellsOf for the layout the app shows. */
export function sampleReachableCells(app: App, count: number): [number, number][] {
  return sampleReachableCellsOf(app.layout, count);
}

export interface SurveyResult {
  count: number;
  cutaway: boolean;
  byYaw: Record<string, SurveySummary>;
  all: SurveySummary;
  worst: { x: number; z: number; yaw: number; fraction: number }[];
}

/** Summary per yaw / overall + the 10 worst rows. */
export function surveyResult(rows: SurveyRow[], cells: number, cutaway: boolean): SurveyResult {
  const byYaw: Record<string, SurveySummary> = {};
  for (const y of [...new Set(rows.map((r) => r.yaw))].sort((a, b) => a - b)) byYaw[y] = summarize(rows.filter((r) => r.yaw === y).map((r) => r.fraction));
  const worst = [...rows]
    .sort((a, b) => a.fraction - b.fraction || a.z - b.z || a.x - b.x || a.yaw - b.yaw)
    .slice(0, 10)
    .map((r) => ({ x: r.x, z: r.z, yaw: r.yaw, fraction: Math.round(r.fraction * 1000) / 1000 }));
  return { count: cells, cutaway, byYaw, all: summarize(rows.map((r) => r.fraction)), worst };
}

/** Survey render size: the camera's aspect (and so the framing) matches a 1280x800 game view. */
const SURVEY_W = 1280;
const SURVEY_H = 800;

/**
 * Visibility survey of a layout in its own offscreen PortView (nothing the user sees is touched;
 * no rAF needed): a hero (`sheet`) at the centre of each sampled reachable cell, the gameplay camera
 * (pitch 38°, distance 27) at each yaw, the cut-away on or off. Deterministic for a layout + count.
 */
export function surveyLayout(renderer: THREE.WebGLRenderer, art: ArtSet, sheet: SpriteSheet, L: PortLayout, opts: { count?: number; yaws?: number[]; cutaway?: boolean } = {}): SurveyResult {
  const count = opts.count ?? 200;
  const yaws = opts.yaws ?? [0, 90, 180, 270];
  const cutaway = opts.cutaway ?? false;
  const view = new PortView(art, L);
  const hero = new Character(sheet);
  const meter = new HeroVisibility(renderer);
  const cam = new DioramaCamera(SURVEY_W / SURVEY_H);
  view.scene.add(hero.mesh);
  view.heroPos = hero.pos;
  try {
    view.lighting.setTime('day', true);
    view.setSimTime(0); // ships etc. at a fixed pose: the survey is repeatable
    // the survey judges the TOWN (can streets and doors be seen?): people, their contact shadows and
    // smoke are not occluders, and the result must not depend on where the crowd is (CROWD_LAYER
    // holds the crowd sprites + contact shadows; the particle pool is hidden). Buildings, static and
    // animated props, trees and ships stay (at simTime 0).
    cam.camera.layers.disable(CROWD_LAYER);
    if (view.port.particles) view.port.particles.mesh.visible = false;
    const cells = sampleReachableCellsOf(L, count);
    const rows: SurveyRow[] = [];
    const focus = new THREE.Vector3();
    for (const [cx, cz] of cells) {
      const h = view.walk.heightAt(cx + 0.5, cz + 0.5);
      if (h === null) continue;
      hero.pos.set(cx + 0.5, h, cz + 0.5);
      focus.set(hero.pos.x, h + 0.9, hero.pos.z);
      for (const y of yaws) {
        cam.setYawSteps(Math.round(y / 90), true);
        cam.snap(focus);
        hero.update(0, cam.yaw);
        view.port.occlusion.update(Infinity, cutaway, cam.camera, { x: hero.pos.x, y: hero.pos.y, z: hero.pos.z, width: hero.width, height: hero.height });
        const v = meter.measure(view.scene, cam.camera, hero, SURVEY_W, SURVEY_H);
        rows.push({ x: cx, z: cz, yaw: y, ...v });
      }
    }
    return surveyResult(rows, cells.length, cutaway);
  } finally {
    meter.dispose();
    hero.dispose();
    view.dispose();
  }
}
/**
 * For every cell x yaw: put the player at `offset` inside the cell (default its centre), turn the camera, settle the occlusion
 * fade (app.settleOcclusion) and measure. Restores the player position and yaw afterwards.
 */
export function visibilitySurvey(app: App, meter: HeroVisibility, cells: [number, number][], yaws: number[] = [0, 1, 2, 3], offset: [number, number] = [0.5, 0.5]): SurveyRow[] {
  const cam = app.cam;
  const p0 = app.player.pos.clone();
  const yaw0 = Math.round(cam.yawDegrees / 90);
  const rows: SurveyRow[] = [];
  const size = app.renderer.getSize(new THREE.Vector2());
  for (const [cx, cz] of cells) {
    if (!app.teleport(cx + offset[0], cz + offset[1])) continue;
    for (const y of yaws) {
      cam.setYawSteps(y, true);
      cam.snap(app.focusPoint());
      app.player.update(0, cam.yaw);
      app.settleOcclusion();
      const v = meter.measure(app.view.scene, cam.camera, app.player, size.x, size.y);
      rows.push({ x: cx, z: cz, yaw: y * 90, ...v });
    }
  }
  app.player.pos.copy(p0);
  cam.setYawSteps(yaw0, true);
  cam.snap(app.focusPoint());
  app.player.update(0, cam.yaw);
  app.settleOcclusion();
  return rows;
}
