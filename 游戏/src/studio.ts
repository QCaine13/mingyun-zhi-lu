// HD-2D look-test bootstrap: port store -> App (renderer, PortView, player, loop), hint overlay, debug hooks.
import * as THREE from 'three';
import { TEXELS_PER_UNIT } from './art/pixel';
import { keyName } from './input';
import { LayoutError, validateLayout } from './port/layout';
import { App, QUALITY_PRESETS, type QualityPreset } from './game/app';
import { measurePerf, type PerfOptions } from './game/perf';
import { renderLookBook } from './game/lookBook';
import { shotRenderer } from './game/screenshot';
import { HeroVisibility, renderDepthOnly, sampleReachableCells, summarize, visibilitySurvey } from './game/visibility';
import { installDesigner } from './editor/designer';
import { loadLocalSave } from './game/save';
import { SailingController } from './game/sailingController';
import { installSeaDevService } from './game/screenshot';
import { TIME_NAMES, type TimeName } from './render/lighting';
import { setCutaway } from './render/occlusion';

// ---------- error capture (for state().errors) ----------
const errors: string[] = [];
const origError = console.error.bind(console);
const origWarn = console.warn.bind(console);
const fmt = (a: unknown[]) => a.map((x) => (x instanceof Error ? x.message : typeof x === 'string' ? x : String(x))).join(' ').slice(0, 400);
console.error = (...a: unknown[]) => {
  errors.push(`error: ${fmt(a)}`);
  origError(...a);
};
console.warn = (...a: unknown[]) => {
  errors.push(`warn: ${fmt(a)}`);
  origWarn(...a);
};
window.addEventListener('error', (e) => errors.push(`uncaught: ${e.message}`));
window.addEventListener('unhandledrejection', (e) => errors.push(`rejection: ${String(e.reason)}`));

function overlay(id: string, css: string): HTMLDivElement {
  const d = document.createElement('div');
  d.id = id;
  d.style.cssText = css;
  document.body.appendChild(d);
  return d;
}

async function start(): Promise<void> {
  const params = new URLSearchParams(location.search);
  const canvas = document.getElementById('app') as HTMLCanvasElement;

  // ---------- port ----------
  const explicitBoot = params.has('port') || params.has('sea') || params.has('edit');
  const saved = explicitBoot ? null : loadLocalSave();
  const seaArg = params.get('sea');
  const savedPortId = saved
    ? ('inPort' in saved.voyage.where ? saved.voyage.where.inPort : saved.port?.id ?? 'lisbon')
    : 'lisbon';
  const portId =
    params.get('port') ??
    (params.has('sea') ? (seaArg && seaArg.length > 0 && seaArg !== '1' ? seaArg : 'lisbon') : savedPortId);
  let app: App;
  try {
    app = await App.create(canvas, portId);
  } catch (e) {
    const msg = e instanceof LayoutError ? e.problems.join('\n') : e instanceof Error ? e.message : String(e);
    overlay('layout-error', 'position:fixed;inset:20px;color:#ffb4a8;font:13px/1.5 ui-monospace,monospace;white-space:pre-wrap;');
    (document.getElementById('layout-error') as HTMLDivElement).textContent = `${e instanceof LayoutError ? '港口布局文件无效' : '港口加载失败'} (${portId}.json):\n${msg}`;
    throw e;
  }
  const { renderer, cam, post, player, input, heroSheet, art } = app;
  const lighting = app.view.lighting; // shared across rebuilds (PortView keeps its Lighting)
  const scene = app.view.scene;
  const focusPoint = () => app.focusPoint();
  const teleport = (x: number, z: number) => app.teleport(x, z);

  // ---------- URL params ----------
  const t0 = params.get('time') as TimeName | null;
  if (t0 && TIME_NAMES.includes(t0)) lighting.setTime(t0, true);
  const px = Number(params.get('x'));
  const pz = Number(params.get('z'));
  if (params.has('x') && params.has('z') && Number.isFinite(px) && Number.isFinite(pz)) teleport(px, pz);
  if (params.has('zoom')) cam.setZoom(Number(params.get('zoom')) || 1, true);
  const q0 = params.get('quality') as QualityPreset | null;
  if (q0 && Object.hasOwn(QUALITY_PRESETS, q0)) app.setQuality(q0);
  if (params.get('post') === '0') Object.assign(post.settings, { bloom: false, dof: false, grade: false });
  cam.snap(focusPoint());

  // ---------- input ----------
  let sailing: SailingController | null = null;
  const inPort = () => !sailing || sailing.mode === 'port';
  TIME_NAMES.forEach((name, i) => input.on(String(i + 1), () => inPort() && lighting.setTime(name)));
  input.on('b', () => inPort() && (post.settings.bloom = !post.settings.bloom));
  input.on('f', () => inPort() && (post.settings.dof = !post.settings.dof));
  const QUALITY_ORDER: readonly QualityPreset[] = ['balanced', 'eco', 'high'];
  input.on('p', () => {
    if (!inPort()) return;
    const next = QUALITY_ORDER[(QUALITY_ORDER.indexOf(app.quality) + 1) % QUALITY_ORDER.length]!;
    app.setQuality(next);
  });
  // V: see-through cut-away around the player (透视), opt-in; ?cutaway=1 starts with it on
  if (params.get('cutaway') === '1') app.occlusionFade = true;
  input.on('v', () => inPort() && (app.occlusionFade = !app.occlusionFade));
  // Q / E: turn the view 90° left / right (play mode; the designer has its own Q / E)
  input.on('q', () => inPort() && app.mode === 'play' && cam.rotate(-1));
  input.on('e', () => inPort() && app.mode === 'play' && cam.rotate(1));

  // ---------- hint overlay ----------
  const hint = overlay(
    'hint',
    'position:fixed;left:14px;bottom:14px;padding:8px 11px;border-radius:6px;background:rgba(8,10,16,.55);color:#e8e2d4;' +
      'font:12px/1.65 "PingFang SC","Hiragino Sans GB","Microsoft YaHei",sans-serif;pointer-events:none;user-select:none;letter-spacing:.02em;',
  );
  const timeLabel: Record<TimeName, string> = { dawn: '黎明', day: '白昼', dusk: '黄昏', night: '夜晚' };
  const renderHint = () => {
    hint.innerHTML =
      `<b style="color:#ffd9a0">命运之路 · 工作台</b><br>` +
      `WASD / 方向键 移动 · Q / E 旋转视角 · 滚轮 缩放<br>` +
      `1 黎明 · 2 白昼 · 3 黄昏 · 4 夜晚（当前：${timeLabel[lighting.timeName]}）<br>` +
      `B 泛光 ${post.settings.bloom ? '开' : '关'} · F 景深 ${post.settings.dof ? '开' : '关'} · V 透视 ${app.occlusionFade ? '开' : '关'} · P 画质 ${QUALITY_PRESETS[app.quality].label} · H 隐藏提示<br>` +
      `<span style="opacity:.65">${heroSheet.source === 'file' ? `主角像素图：${heroSheet.name} · 其余美术为程序生成的占位素材` : '所有美术均为程序生成的占位素材'}</span>`;
  };
  renderHint();
  input.on('h', () => {
    if (!inPort()) return;
    hint.style.display = hint.style.display === 'none' ? '' : 'none';
  });
  for (const k of ['1', '2', '3', '4', 'b', 'f', 'v', 'p']) {
    const prev = k;
    window.addEventListener('keyup', (e) => inPort() && keyName(e) === prev && renderHint());
  }

  // ---------- character luminance probe ----------
  // Renders the full lit scene (pre-post, linear HDR) into a small float target framed tightly on
  // the player via setViewOffset, then builds a visibility mask (scene in black, player silhouette in
  // white, depth-tested so anything in front of the player is excluded) and averages Rec.709
  // luminance over the masked pixels.
  const PROBE = 64;
  const probeRT = new THREE.WebGLRenderTarget(PROBE, PROBE, { type: THREE.FloatType });
  const maskRT = new THREE.WebGLRenderTarget(PROBE, PROBE, { type: THREE.FloatType });
  const maskMat = new THREE.MeshBasicMaterial({ color: 0xffffff, alphaTest: 0.5, side: THREE.DoubleSide, fog: false });
  const probeBuf = new Float32Array(PROBE * PROBE * 4);
  const maskBuf = new Float32Array(PROBE * PROBE * 4);
  let lastProbe = { luminance: 0, pixels: 0 };
  const meter = new HeroVisibility(renderer);
  const sampleCharacterLuminance = (): number => {
    const camera = cam.camera;
    const m = player.mesh;
    m.updateMatrixWorld();
    const bb = m.geometry.boundingBox ?? (m.geometry.computeBoundingBox(), m.geometry.boundingBox!);
    let x0 = Infinity;
    let y0 = Infinity;
    let x1 = -Infinity;
    let y1 = -Infinity;
    for (const [lx, ly] of [[bb.min.x, bb.min.y], [bb.max.x, bb.min.y], [bb.max.x, bb.max.y], [bb.min.x, bb.max.y]]) {
      const v = new THREE.Vector3(lx, ly, 0).applyMatrix4(m.matrixWorld).project(camera);
      const sx = (v.x * 0.5 + 0.5) * innerWidth;
      const sy = (1 - (v.y * 0.5 + 0.5)) * innerHeight;
      x0 = Math.min(x0, sx);
      x1 = Math.max(x1, sx);
      y0 = Math.min(y0, sy);
      y1 = Math.max(y1, sy);
    }
    const size = Math.max(x1 - x0, y1 - y0) + 2;
    const cx = (x0 + x1) / 2;
    const cy = (y0 + y1) / 2;
    camera.setViewOffset(innerWidth, innerHeight, cx - size / 2, cy - size / 2, size, size);
    const prevAuto = renderer.shadowMap.autoUpdate;
    renderer.shadowMap.autoUpdate = false;
    const prevAspect = camera.aspect;
    renderer.setRenderTarget(probeRT);
    renderer.clear();
    renderer.render(scene, camera);
    const saved = m.material as THREE.MeshLambertMaterial;
    maskMat.map = saved.map;
    m.material = maskMat;
    renderer.setRenderTarget(maskRT);
    renderer.setClearColor(0x000000, 1);
    renderer.clear();
    // occluder depth with the real materials (alpha cut-outs and the occlusion cut-away count)
    renderDepthOnly(renderer, scene, camera, m);
    const prevAutoClear = renderer.autoClear;
    renderer.autoClear = false;
    renderer.render(m, camera); // silhouette, depth-tested against the occluders
    renderer.autoClear = prevAutoClear;
    m.material = saved;
    renderer.shadowMap.autoUpdate = prevAuto;
    camera.clearViewOffset();
    camera.aspect = prevAspect;
    camera.updateProjectionMatrix();
    renderer.readRenderTargetPixels(probeRT, 0, 0, PROBE, PROBE, probeBuf);
    renderer.readRenderTargetPixels(maskRT, 0, 0, PROBE, PROBE, maskBuf);
    renderer.setRenderTarget(null);
    let sum = 0;
    let n = 0;
    for (let i = 0; i < PROBE * PROBE; i++) {
      if (maskBuf[i * 4] + maskBuf[i * 4 + 1] + maskBuf[i * 4 + 2] <= 1e-4) continue;
      sum += 0.2126 * probeBuf[i * 4] + 0.7152 * probeBuf[i * 4 + 1] + 0.0722 * probeBuf[i * 4 + 2];
      n++;
    }
    lastProbe = { luminance: n ? sum / n : 0, pixels: n };
    return lastProbe.luminance;
  };

  // ---------- silhouette-shadow check ----------
  // Average luminance of a ground patch on the far side of the player from the nearest lantern
  // (or down-sun by day), rendered with the player's castShadow on vs off.
  const shadowCheck = (source: 'lantern' | 'sun' = 'lantern') => {
    const camera = cam.camera;
    const dir = new THREE.Vector3();
    if (source === 'sun') dir.copy(lighting.state.sunDir).negate();
    else {
      const lanterns = app.view.port.lanterns;
      if (!lanterns.length) return { source, withShadow: 0, withoutShadow: 0, darkening: 0, note: 'no lanterns' };
      let best = lanterns[0];
      for (const l of lanterns) if (l.distanceToSquared(player.pos) < best.distanceToSquared(player.pos)) best = l;
      dir.subVectors(player.pos, best);
    }
    dir.y = 0;
    dir.normalize();
    const c = player.pos.clone().addScaledVector(dir, 0.8);
    let x0 = Infinity;
    let y0 = Infinity;
    let x1 = -Infinity;
    let y1 = -Infinity;
    for (const [ox, oz] of [[-0.4, -0.4], [0.4, -0.4], [0.4, 0.4], [-0.4, 0.4]]) {
      const v = new THREE.Vector3(c.x + ox, player.pos.y + 0.02, c.z + oz).project(camera);
      const sx = (v.x * 0.5 + 0.5) * innerWidth;
      const sy = (1 - (v.y * 0.5 + 0.5)) * innerHeight;
      x0 = Math.min(x0, sx);
      x1 = Math.max(x1, sx);
      y0 = Math.min(y0, sy);
      y1 = Math.max(y1, sy);
    }
    camera.setViewOffset(innerWidth, innerHeight, x0, y0, x1 - x0, y1 - y0);
    const measure = (cast: boolean) => {
      player.mesh.castShadow = cast;
      renderer.setRenderTarget(probeRT);
      renderer.clear();
      renderer.render(scene, camera); // shadow maps re-render here
      renderer.readRenderTargetPixels(probeRT, 0, 0, PROBE, PROBE, probeBuf);
      let s = 0;
      for (let i = 0; i < PROBE * PROBE; i++) s += 0.2126 * probeBuf[i * 4] + 0.7152 * probeBuf[i * 4 + 1] + 0.0722 * probeBuf[i * 4 + 2];
      return s / (PROBE * PROBE);
    };
    const withShadow = measure(true);
    const withoutShadow = measure(false);
    player.mesh.castShadow = true;
    camera.clearViewOffset();
    camera.updateProjectionMatrix();
    renderer.setRenderTarget(null);
    return { source, withShadow, withoutShadow, darkening: 1 - withShadow / withoutShadow };
  };

  // ---------- texel density audit ----------
  const texelAudit = () => {
    const world: Record<string, number> = {};
    for (const [k, t] of Object.entries(art)) {
      const tex = t as THREE.Texture;
      if (tex.wrapS === THREE.RepeatWrapping) world[k] = (tex.userData.texelsW as number) * tex.repeat.x;
    }
    const nearest = Object.values(art).every((t) => (t as THREE.Texture).magFilter === THREE.NearestFilter && (t as THREE.Texture).minFilter === THREE.NearestFilter && !(t as THREE.Texture).generateMipmaps);
    const charTex = (player.mesh.material as THREE.MeshLambertMaterial).map as THREE.Texture;
    const plane = (player.mesh.geometry as THREE.BufferGeometry).boundingBox ?? (player.mesh.geometry.computeBoundingBox(), player.mesh.geometry.boundingBox);
    const planeH = plane ? plane.max.y - plane.min.y : 0;
    return {
      target: TEXELS_PER_UNIT,
      worldTexturesTexelsPerUnit: world,
      characterTexelsPerUnit: heroSheet.frameH / planeH,
      character: { sprite: heroSheet.name, frameTexels: [heroSheet.frameW, heroSheet.frameH], planeWorld: [+(plane ? plane.max.x - plane.min.x : 0).toFixed(3), +planeH.toFixed(3)], densityVsWorld: +(heroSheet.frameH / planeH / TEXELS_PER_UNIT).toFixed(3) },
      allNearestNoMips: nearest && charTex.magFilter === THREE.NearestFilter && charTex.minFilter === THREE.NearestFilter,
    };
  };

  // ---------- debug hooks ----------
  (window as unknown as { __lookTest: unknown }).__lookTest = {
    app,
    get portId() {
      return app.portId;
    },
    get rebuildStats() {
      return app.view.lastRebuild;
    },
    /** validate a raw (file-shaped) layout and show it in place; throws LayoutError */
    loadLayout: (raw: unknown) => app.setLayout(validateLayout(raw)),
    setTime: (name: TimeName, smooth = false) => {
      if (!TIME_NAMES.includes(name)) throw new Error(`unknown time ${name}`);
      lighting.setTime(name, !smooth);
      renderHint();
    },
    teleport,
    setPost: (p: { bloom?: boolean; dof?: boolean; grade?: boolean }) => {
      Object.assign(post.settings, p);
      renderHint();
      return { ...post.settings };
    },
    setQuality: (q: QualityPreset) => {
      app.setQuality(q);
      renderHint();
      return app.quality;
    },
    state: () => ({
      portId: app.portId,
      rev: app.rev,
      mode: app.mode,
      quality: app.quality,
      targetFps: app.targetFps,
      dpr: app.dpr,
      time: lighting.timeName,
      transitioning: lighting.transitioning,
      player: { x: +player.pos.x.toFixed(3), z: +player.pos.z.toFixed(3), y: +player.pos.y.toFixed(3) },
      nearestLanternDistance: +lighting.nearestLanternDistance(player.pos).toFixed(3),
      activeShadowLights: lighting.activeShadowLights,
      fps: +app.fps.toFixed(1),
      drawCalls: app.lastCalls,
      triangles: app.lastTris,
      staticPortTriangles: app.view.port.triangles,
      rebuildStats: app.view.lastRebuild,
      memory: { ...renderer.info.memory, programs: renderer.info.programs?.length ?? 0 },
      camera: { yaw: cam.yawDegrees, pitch: +THREE.MathUtils.radToDeg(cam.pitch).toFixed(1), distance: +cam.distance.toFixed(2), mode: cam.mode },
      texelDensity: TEXELS_PER_UNIT,
      texelAudit: texelAudit(),
      post: { ...post.settings, focus: +post.focus.toFixed(2), pixels: post.pixelSize },
      spriteSource: heroSheet.source,
      lastLuminanceProbe: lastProbe,
      errors: [...errors],
    }),
    sampleCharacterLuminance,
    shadowCheck,
    /**
     * Frame-time measurement of the shown layout (src/game/perf.ts): offscreen, fixed-step frames
     * with a GPU sync, per time of day, at the spawn + N cells. The game loop pauses meanwhile.
     */
    perf: async (opts: PerfOptions = {}) => {
      app.suspended = true;
      try {
        return await measurePerf(shotRenderer(), art, heroSheet, app.layout, opts);
      } finally {
        app.suspended = false;
      }
    },
    /** the crowd: present / total / near agents now, per-period headcount, last sim.step ms, seed */
    npcs: () => ({ ...app.view.headcount(), simMs: +app.view.simMs.toFixed(3), seed: app.view.npcSeed, period: app.view.sim.period, drawn: app.view.crowd.drawn }),
    /** look book: every NPC archetype x look x facing (idle + walk) in one PNG (Blob) */
    lookBook: (opts: { time?: TimeName; width?: number } = {}) => renderLookBook(shotRenderer(), art, opts),
    /** rebuild the crowd with another seed (same layout; replayed to the current simTime) */
    setNpcSeed: (seed: number) => app.view.setNpcSeed(seed),
    /** visible fraction of the player sprite right now (see src/game/visibility.ts) */
    /** live-tweak the play-mode cut-away ellipse (world units): rx, ry = radii, soft = dithered rim width */
    setCutaway: (p: { rx?: number; ry?: number; soft?: number } = {}) => setCutaway(p),
    heroVisibility: () => meter.measure(scene, cam.camera, player, innerWidth, innerHeight),
    /**
     * Visibility over ~`count` reachable cells x yaws (quarter turns). `fade` false measures with the
     * occluder cut-away off. Returns the summary per yaw and overall plus the rows.
     */
    visibilitySurvey: (opts: { count?: number; yaws?: number[]; fade?: boolean; cells?: [number, number][]; offset?: [number, number] } = {}) => {
      const prevFade = app.occlusionFade;
      app.occlusionFade = opts.fade ?? true;
      const cells = opts.cells ?? sampleReachableCells(app, opts.count ?? 220);
      const rows = visibilitySurvey(app, meter, cells, opts.yaws, opts.offset);
      app.occlusionFade = prevFade;
      app.settleOcclusion();
      const byYaw: Record<string, ReturnType<typeof summarize>> = {};
      for (const y of [...new Set(rows.map((r) => r.yaw))]) byYaw[y] = summarize(rows.filter((r) => r.yaw === y).map((r) => r.fraction));
      return { cells: cells.length, all: summarize(rows.map((r) => r.fraction)), byYaw, rows };
    },
    _debug: {
      scene,
      renderer,
      lighting,
      get port() {
        return app.view.port;
      },
      get view() {
        return app.view;
      },
      post,
      cam,
      meter,
    },
    luminanceMethod: 'readback: full lit scene (linear HDR, before post) rendered to a 64x64 float target cropped to the player via setViewOffset; averaged over the player alpha mask',
  };

  installDesigner(app, params.get('edit') === '1');
  sailing = new SailingController(app, hint, errors);
  installSeaDevService(sailing, errors);
  (window as unknown as { __seaTest: unknown }).__seaTest = sailing.getTestApi();
  if (params.has('sea')) {
    await sailing.bootFromParams(params);
  } else if (saved) {
    await sailing.restoreFromSave(saved);
  } else {
    void sailing.prewarm();
  }
  app.start();
}

start().catch((e) => {
  origError(e);
  errors.push(`start: ${String(e)}`);
});
