// Sea diorama view & streaming multi-tile manager:
// - Uses real World + FineIndex + Voyage state with 3x3 LRU fine-tile streaming & floating origin.
// - Smoothly synchronizes Lighting via setContinuousDaylight, ShipImpostor (caravel/carrack + 3 sail
//   states), WindStreaks, DeepSeaBackdrop, DOM port Labels, and interactive M-key ParchmentChart.
// - Applies visual fineWaterPosition snapping near fine coastlines without mutating Voyage physics.
import * as THREE from 'three';
import { makeArt } from '../art/placeholder.ts';
import { DEFAULT_DISTANCE, DioramaCamera } from '../render/camera.ts';
import { Lighting } from '../render/lighting.ts';
import type { Post } from '../render/post.ts';
import { SAIL_CONFIG } from '../sail/config.ts';
import { calendarDate, daylightAt } from '../sail/calendar.ts';
import { WIND_FORCE } from '../world/flow.ts';
import { loadBrowserFineTile } from '../world/browser.ts';
import { fineWaterPosition, type FineIndex, type FineTile } from '../world/fine.ts';
import type { LonLat } from '../world/grid.ts';
import type { Port } from '../world/ports.ts';
import { areaAt, type World } from '../world/world.ts';
import type { Destination } from '../sail/autopilot.ts';
import type { ShipKind } from '../sail/config.ts';
import { Voyage, type RiverMotion, type StepInput, type VoyageEvent, type VoyageView } from '../sail/voyage.ts';
import { ParchmentChart } from './chart.ts';
import {
  frameOf,
  lonLatToScene,
  parseTileId,
  tileCoordsOf,
  tileOffset,
  TILES_HIGH,
  TILES_WIDE,
} from './coords.ts';
import { FogBank } from './fog.ts';
import { buildLandmarks, Labels, type ScreenLabelItem, type TileLandmarks } from './landmarks.ts';
import { DeepSeaBackdrop, SeaWater } from './seaWater.ts';
import { ShipImpostor } from './ship.ts';
import { buildTerrain, type Terrain } from './terrain.ts';
import { WindStreaks } from './windStreaks.ts';

const MAX_CACHED_TILES = 12;

interface TerrainBlockBox {
  mesh: THREE.Mesh;
  cx: number;
  cz: number;
}

interface LoadedSeaTile {
  id: string;
  tx: number;
  ty: number;
  fine: FineTile;
  terrain: Terrain;
  blockBoxes: TerrainBlockBox[];
  fog: FogBank;
  water: SeaWater;
  landmarks: TileLandmarks;
  group: THREE.Group;
  lastUsed: number;
}

export interface SeaViewPerf {
  drawCalls: number;
  triangles: number;
  loadedTiles: number;
  tileIds: string[];
  centerTile: string;
  lon: number;
  lat: number;
  discoveryCells: number;
}

export interface SeaViewCallbacks {
  onEvents?: (events: VoyageEvent[]) => void;
  onCourseFeedback?: (text: string) => void;
}

export class SeaView {
  readonly scene = new THREE.Scene();
  readonly cam: DioramaCamera;
  readonly lighting: Lighting;
  readonly chart: ParchmentChart;
  ship: ShipImpostor;
  private shipKind: ShipKind;
  private readonly artSet: ReturnType<typeof makeArt>;

  private readonly fogTint = { value: new THREE.Color('#bcd2e0') };
  private readonly deepSea: DeepSeaBackdrop;
  private readonly streaks: WindStreaks;
  private readonly labels: Labels;
  private readonly labelsRoot: HTMLDivElement;

  private readonly tiles = new Map<string, LoadedSeaTile>();
  private readonly pending = new Map<string, Promise<void>>();
  private centerTx = 17;
  private centerTy = 5;
  private useCounter = 0;
  private lastDiscoveryCount = -1;

  private simTime = 0;
  private fixedDay = false;
  private timeScale = 1;
  private paused = false;
  private riverMotion: RiverMotion = 'ahead';
  private lastStats: SeaViewPerf = {
    drawCalls: 0,
    triangles: 0,
    loadedTiles: 0,
    tileIds: [],
    centerTile: '17-5',
    lon: -9.15,
    lat: 38.72,
    discoveryCells: 0,
  };
  private readonly focus = new THREE.Vector3();
  private readonly tmpVec = new THREE.Vector3();
  private readonly worldUrl: URL;
  private disposed = false;

  constructor(
    worldDir: string | URL,
    readonly world: World,
    readonly fineIndex: FineIndex,
    readonly voyage: Voyage,
    readonly playablePorts: ReadonlySet<string>,
    private readonly renderer: THREE.WebGLRenderer,
    private readonly post: Post,
    width: number,
    height: number,
    private readonly callbacks: SeaViewCallbacks = {},
  ) {
    this.worldUrl = worldDir instanceof URL ? worldDir : new URL(worldDir.endsWith('/') ? worldDir : `${worldDir}/`, location.href);
    this.cam = new DioramaCamera(width / Math.max(1, height));
    this.cam.setZoomRange(8, 56);
    this.cam.envOverride = 'auto';
    this.cam.setDistance(DEFAULT_DISTANCE * 1.15, true);

    this.deepSea = new DeepSeaBackdrop();
    this.scene.add(this.deepSea.mesh);

    const art = makeArt();
    this.artSet = art;
    const saveShipKind = voyage.snapshot().ship.kind;
    this.shipKind = saveShipKind;
    this.ship = new ShipImpostor(art, saveShipKind, 1.8, 32);
    this.scene.add(this.ship.card);

    this.streaks = new WindStreaks();
    this.scene.add(this.streaks.mesh);

    this.lighting = new Lighting(this.scene, [], [], []);
    this.lighting.setTime('day', true);

    this.labelsRoot = document.createElement('div');
    this.labelsRoot.className = 'sea-labels-layer';
    this.labelsRoot.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:12;overflow:hidden;';
    document.body.appendChild(this.labelsRoot);
    this.labels = new Labels(this.labelsRoot);

    this.chart = new ParchmentChart({
      world,
      getDiscovery: () => this.voyage.discovery,
      playablePorts,
      getTile: (id) => {
        const t = this.tiles.get(id);
        return t ? { fine: t.fine, terrain: t.terrain } : undefined;
      },
      onSelectCourse: (dest) => this.setCourse(dest),
      onClearCourse: () => this.clearCourse(),
      onClose: () => this.setChartOpen(false),
    });
    document.body.appendChild(this.chart.root);

    const v = voyage.view();
    const { tx, ty } = tileCoordsOf([v.lon, v.lat]);
    this.centerTx = tx;
    this.centerTy = ty;
    const s = this.visualShipXZ(v);
    this.focus.set(s.x, 0.15, s.z);
    this.cam.snap(this.focus);
  }

  get isChartOpen(): boolean {
    return this.chart.isOpen;
  }

  get isFixedDay(): boolean {
    return this.fixedDay;
  }

  setFixedDay(on: boolean): void {
    this.fixedDay = on;
  }

  get speedScale(): number {
    return this.paused ? 0 : this.timeScale;
  }

  setSpeedScale(scale: number): void {
    if (scale === 0) {
      this.paused = true;
    } else {
      this.paused = false;
      this.timeScale = scale;
    }
  }

  togglePause(): void {
    this.paused = !this.paused;
  }

  cycleSail(dir: 1 | -1): string {
    const cur = this.voyage.view();
    if (cur.where === 'river') {
      const order: RiverMotion[] = ['astern', 'stop', 'ahead'];
      const idx = Math.max(0, Math.min(order.length - 1, order.indexOf(this.riverMotion) + dir));
      this.riverMotion = order[idx];
      return this.riverMotion === 'ahead' ? '领港前进' : this.riverMotion === 'stop' ? '停船' : '领港倒车';
    }
    const order = ['furled', 'half', 'full'] as const;
    const idx = Math.max(0, Math.min(order.length - 1, order.indexOf(cur.sail) + dir));
    const next = order[idx];
    this.voyage.step(0, { sail: next, timeScale: 0 });
    return next === 'full' ? '满帆' : next === 'half' ? '半帆' : '收帆';
  }

  setLabelsVisible(visible: boolean): void {
    this.labelsRoot.style.display = visible ? '' : 'none';
  }

  setChartOpen(on?: boolean): boolean {
    const next = on ?? !this.chart.isOpen;
    const v = this.voyage.view();
    this.chart.setOpen(next, v.display.lon, v.display.lat);
    this.labels.update(this.cam.camera, innerWidth, innerHeight, [], !next, () => false);
    return next;
  }

  setCourse(dest: Destination): { ok: boolean; label: string } {
    const res = this.voyage.setCourse(dest);
    if (this.callbacks.onCourseFeedback) {
      this.callbacks.onCourseFeedback(res.ok ? '已规划自动航线' : res.label);
    }
    return { ok: res.ok, label: res.ok ? 'ok' : res.label };
  }

  clearCourse(): void {
    this.voyage.clearCourse('manual');
  }

  private streamNearbyTiles(tx: number, ty: number, shipX: number, shipZ: number): Promise<void>[] {
    const promises: Promise<void>[] = [];
    for (let dy = -1; dy <= 1; dy++) {
      const nty = ty + dy;
      if (nty < 0 || nty >= TILES_HIGH) continue;
      for (let dx = -1; dx <= 1; dx++) {
        const ntx = ((tx + dx) % TILES_WIDE + TILES_WIDE) % TILES_WIDE;
        const off = tileOffset(ntx, nty, this.centerTx, this.centerTy);
        const gapX = Math.max(off.x - shipX, 0, shipX - (off.x + 80));
        const gapZ = Math.max(off.z - shipZ, 0, shipZ - (off.z + 80));
        if (gapX <= 36 && gapZ <= 36) {
          const p = this.ensureTile(`${ntx}-${nty}`);
          if (p) promises.push(p);
        }
      }
    }
    return promises;
  }

  /** Wait until nearby visible fine tiles finish streaming in. */
  async ensureTilesLoaded(lon?: number, lat?: number): Promise<void> {
    const v = this.voyage.view();
    const ll: LonLat = [lon ?? v.lon, lat ?? v.lat];
    const { tx, ty } = tileCoordsOf(ll);
    this.syncCenterTile(tx, ty);
    const pt = lonLatToScene(ll, this.centerTx, this.centerTy);
    const promises = this.streamNearbyTiles(tx, ty, pt.x, pt.z);
    if (promises.length) await Promise.all(promises);
  }

  /** Rebuild the ship impostor in place if the flagship class changed (e.g. caravel -> carrack). */
  syncShipKind(kind: ShipKind): void {
    if (this.shipKind === kind) return;
    this.scene.remove(this.ship.card);
    this.ship.dispose();
    this.shipKind = kind;
    this.ship = new ShipImpostor(this.artSet, kind, 1.8, 32);
    this.scene.add(this.ship.card);
  }

  /** Replace active Voyage (e.g. after teleport or save import) while keeping loaded tile caches. */
  bindVoyage(next: Voyage): void {
    (this as { voyage: Voyage }).voyage = next;
    this.lastDiscoveryCount = -1;
    const v = next.view();
    const { tx, ty } = tileCoordsOf([v.display.lon, v.display.lat]);
    this.syncCenterTile(tx, ty);
    const s = this.visualShipXZ(v);
    this.focus.set(s.x, 0.15, s.z);
    this.cam.snap(this.focus);
  }

  /** Teleport ship on open sea (QA / testing helper) and return active restored Voyage. */
  async teleportSea(lon: number, lat: number, heading?: number, revealNm?: number): Promise<Voyage> {
    const save = this.voyage.snapshot();
    if ('atSea' in save.where) {
      save.where.atSea.lon = lon;
      save.where.atSea.lat = lat;
      if (heading !== undefined) save.where.atSea.heading = heading;
      save.where.atSea.mode = 'sea';
      save.where.atSea.river = null;
      save.where.atSea.route = null;
      save.prev = { lon, lat, heading: save.where.atSea.heading };
      save.area = areaAt(this.world, [lon, lat])?.id ?? null;
      const restored = Voyage.restore(this.world, save);
      if (revealNm && revealNm > 0) {
        restored.discovery.revealRadius([lon, lat], revealNm);
        const portsMut = restored.ports as Record<string, 'sighted' | 'visited'>;
        for (const p of this.world.ports) {
          if (restored.discovery.isKnown(p.location) && !portsMut[p.id]) {
            portsMut[p.id] = 'sighted';
          }
        }
      }
      this.bindVoyage(restored);
      await this.ensureTilesLoaded(lon, lat);
      return restored;
    }
    return this.voyage;
  }

  setTestCamera(zoom?: number, yawSteps?: number): void {
    if (zoom !== undefined) this.cam.setDistance(DEFAULT_DISTANCE / Math.max(0.2, zoom), true);
    if (yawSteps !== undefined) this.cam.setYawSteps(yawSteps, true);
    this.cam.snap(this.focus);
  }

  setSize(w: number, h: number): void {
    this.cam.camera.aspect = w / Math.max(1, h);
    this.cam.camera.updateProjectionMatrix();
  }

  get perf(): SeaViewPerf {
    return { ...this.lastStats };
  }

  private syncCenterTile(tx: number, ty: number): void {
    if (tx === this.centerTx && ty === this.centerTy) return;
    this.centerTx = tx;
    this.centerTy = ty;
    for (const tile of this.tiles.values()) {
      const off = tileOffset(tile.tx, tile.ty, this.centerTx, this.centerTy);
      tile.group.position.set(off.x, 0, off.z);
    }
  }

  private ensureTile(id: string): Promise<void> | undefined {
    const existing = this.tiles.get(id);
    if (existing) {
      existing.lastUsed = ++this.useCounter;
      return undefined;
    }
    const inflight = this.pending.get(id);
    if (inflight) return inflight;

    const p = loadBrowserFineTile(this.worldUrl, this.fineIndex, id)
      .then((fine) => {
        if (this.disposed) return;
        const f = frameOf(fine);
        const fog = new FogBank(f, this.voyage.discovery);
        const terrain = buildTerrain(
          this.world,
          fine,
          { minRiverGrade: 2, reliefNoise: true },
          { mask: fog.mask, tint: this.fogTint },
        );
        const water = new SeaWater(terrain, { mask: fog.mask, tint: this.fogTint });
        const landmarks = buildLandmarks(this.world, terrain, f, this.playablePorts, { mask: fog.mask, tint: this.fogTint });

        const group = new THREE.Group();
        group.name = `sea-tile:${id}`;
        const blockBoxes: TerrainBlockBox[] = [];
        for (const b of terrain.blocks) {
          group.add(b);
          const [, coords] = b.name.split(':');
          const [bx, bz] = coords ? coords.split(',').map(Number) : [0, 0];
          blockBoxes.push({ mesh: b, cx: (bx + 0.5) * 8, cz: (bz + 0.5) * 8 });
        }
        group.add(water.sea);
        if (terrain.stats.riverTriangles > 0) group.add(water.river);
        group.add(landmarks.mesh, landmarks.windows, fog.group);

        const { tx, ty } = parseTileId(id);
        const off = tileOffset(tx, ty, this.centerTx, this.centerTy);
        group.position.set(off.x, 0, off.z);
        this.scene.add(group);

        const entry: LoadedSeaTile = {
          id,
          tx,
          ty,
          fine,
          terrain,
          blockBoxes,
          fog,
          water,
          landmarks,
          group,
          lastUsed: ++this.useCounter,
        };
        this.tiles.set(id, entry);
        this.lighting.setLanterns([], this.allWindowMats(), []);
        this.evictOldTiles();
      })
      .finally(() => {
        this.pending.delete(id);
      });

    this.pending.set(id, p);
    return p;
  }

  private allWindowMats(): THREE.MeshLambertMaterial[] {
    const mats: THREE.MeshLambertMaterial[] = [];
    for (const t of this.tiles.values()) mats.push(t.landmarks.windowMaterial);
    return mats;
  }

  private evictOldTiles(): void {
    if (this.tiles.size <= MAX_CACHED_TILES) return;
    const candidates = [...this.tiles.values()]
      .filter((t) => Math.abs(t.tx - this.centerTx) > 1 || Math.abs(t.ty - this.centerTy) > 1)
      .sort((a, b) => a.lastUsed - b.lastUsed);
    while (this.tiles.size > MAX_CACHED_TILES && candidates.length) {
      const victim = candidates.shift()!;
      this.scene.remove(victim.group);
      victim.terrain.dispose();
      victim.water.dispose();
      victim.landmarks.dispose();
      victim.fog.dispose();
      this.tiles.delete(victim.id);
    }
    this.lighting.setLanterns([], this.allWindowMats(), []);
  }

  private visualShipXZ(v: VoyageView): { x: number; z: number } {
    let ll: LonLat = [v.display.lon, v.display.lat];
    if (v.where === 'sea') {
      const { id } = tileCoordsOf(ll);
      const tile = this.tiles.get(id);
      if (tile) {
        const snapped = fineWaterPosition(this.fineIndex, tile.fine, ll);
        if (snapped) ll = snapped;
      }
    }
    return lonLatToScene(ll, this.centerTx, this.centerTy);
  }

  private isPortVisible(port: Port): boolean {
    const vPorts = this.voyage.ports;
    return !!vPorts[port.id] || this.voyage.discovery.isKnown(port.location);
  }

  stepAndRender(dt: number, helm: number, width: number, height: number): VoyageView {
    const safeDt = Math.min(0.1, Math.max(0, dt));
    const scale = this.paused ? 0 : this.timeScale;
    const stepInput: StepInput = {
      helm: helm !== 0 ? helm : undefined,
      river: this.riverMotion,
      timeScale: scale,
    };
    const events = this.voyage.step(safeDt, stepInput);
    if (events.length && this.callbacks.onEvents) this.callbacks.onEvents(events);

    const v = this.voyage.view();
    if (scale > 0 || !this.paused) this.simTime += safeDt * Math.max(0.25, Math.min(2, scale || 1));

    // Stream nearby tiles only when within 28u of border & cull offscreen tiles/blocks tightly by camera reach
    const curTile = tileCoordsOf([v.display.lon, v.display.lat]);
    const shifted = curTile.tx !== this.centerTx || curTile.ty !== this.centerTy;
    this.syncCenterTile(curTile.tx, curTile.ty);
    const shipXZ = this.visualShipXZ(v);
    this.streamNearbyTiles(curTile.tx, curTile.ty, shipXZ.x, shipXZ.z);

    const viewR = Math.max(15, Math.min(28, this.cam.distance * 0.52 + 5));
    const shadowR = Math.min(viewR, this.cam.env().shadowExtent + 5);
    for (const tile of this.tiles.values()) {
      const off = tileOffset(tile.tx, tile.ty, this.centerTx, this.centerTy);
      const gapX = Math.max(off.x - shipXZ.x, 0, shipXZ.x - (off.x + 80));
      const gapZ = Math.max(off.z - shipXZ.z, 0, shipXZ.z - (off.z + 80));
      const vis = gapX <= viewR && gapZ <= viewR;
      tile.group.visible = vis;
      if (vis) {
        for (const box of tile.blockBoxes) {
          const dx = Math.abs(off.x + box.cx - shipXZ.x);
          const dz = Math.abs(off.z + box.cz - shipXZ.z);
          const bVis = dx <= viewR + 4 && dz <= viewR + 4;
          box.mesh.visible = bVis;
          if (bVis) box.mesh.castShadow = dx <= shadowR && dz <= shadowR;
        }
      }
    }

    // Refresh tile FogMasks cleanly whenever Discovery added new cells
    if (this.voyage.discovery.count !== this.lastDiscoveryCount) {
      this.lastDiscoveryCount = this.voyage.discovery.count;
      for (const tile of this.tiles.values()) tile.fog.refresh(this.voyage.discovery);
    }

    this.focus.set(shipXZ.x, 0.15, shipXZ.z);
    if (shifted || safeDt === 0) this.cam.snap(this.focus);
    else this.cam.update(safeDt, this.focus);

    // Continuous astronomical daylight (or fixed noon when toggled with L)
    const rawDl = v.daylight ?? { sunrise: 6, sunset: 18, dayLengthHours: 12, sunElevationDeg: 50, light: 1, phase: 'day' as const };
    const dl = this.fixedDay
      ? { ...rawDl, sunElevationDeg: 52, light: 1, phase: 'day' as const }
      : rawDl;
    const solarHour = this.fixedDay ? 12 : v.date.hour + v.date.minuteOfHour / 60;

    const env = this.cam.env();
    this.lighting.fogScale = env.fogScale;
    this.lighting.setShadowExtent(env.shadowExtent);
    this.lighting.setContinuousDaylight(dl, solarHour, true);
    this.lighting.update(safeDt, this.focus, this.cam.camera, this.simTime);

    const windFrom = v.wind?.fromDeg ?? v.last.windFromDeg ?? 315;
    const rawForce = v.wind?.force ?? Math.max(SAIL_CONFIG.wind.forceFloor, v.last.windForce || 3);
    const windForce = v.where === 'sea' ? Math.max(SAIL_CONFIG.wind.forceFloor, rawForce) : rawForce;
    const windK = Math.min(1, windForce / 6);
    const toRad = ((windFrom + 180) * Math.PI) / 180;
    const windTo = { x: Math.sin(toRad), z: -Math.cos(toRad) };

    const night = 1 - Math.min(1, Math.max(0, dl.light));
    this.fogTint.value.copy(this.lighting.state.fog).lerp(new THREE.Color(1, 1, 1), 0.45 * (1 - 0.55 * night));

    const hr = (v.display.heading * Math.PI) / 180;
    const fx = Math.sin(hr);
    const fz = -Math.cos(hr);
    const speedFactor = Math.min(1, Math.max(v.sail === 'furled' ? 0.08 : 0.25, (v.last.groundSpeedKn || 0) / 10));

    this.deepSea.update(this.lighting.state, shipXZ.x, shipXZ.z);
    for (const tile of this.tiles.values()) {
      tile.water.update(
        this.simTime,
        this.lighting.state,
        { toX: windTo.x, toZ: windTo.z, k: windK },
        { x: shipXZ.x, z: shipXZ.z, fx, fz, length: this.ship.lengthUnits, speed: speedFactor },
      );
      tile.fog.update(this.simTime, this.lighting.state, windTo, night);
    }

    this.streaks.update(safeDt, shipXZ.x, shipXZ.z, windTo.x, windTo.z, windForce, dl.light, this.simTime);
    this.ship.setPose({
      heading: v.display.heading,
      windFrom,
      windStrength: windK,
      sail: v.sail,
    });

    if (this.chart.isOpen) {
      const save = this.voyage.snapshot();
      const routeCells = 'atSea' in save.where && save.where.atSea.route ? save.where.atSea.route.cells : null;
      const fIdx = Math.max(0, Math.min(WIND_FORCE.length - 1, Math.round(windForce)));
      this.chart.draw(width, height, {
        lon: v.display.lon,
        lat: v.display.lat,
        heading: v.display.heading,
        windFromDeg: windFrom,
        windLabel: `${WIND_FORCE[fIdx].label}（${windForce} 级）`,
        ports: this.voyage.ports,
        routeCells,
        autopilotLabel: null,
      });
    } else {
      const prevAutoReset = this.renderer.info.autoReset;
      this.renderer.info.autoReset = false;
      this.renderer.info.reset();
      this.ship.render(this.renderer, this.cam.camera, this.lighting.state, shipXZ.x, shipXZ.z, this.simTime);
      this.tmpVec.copy(this.focus).applyMatrix4(this.cam.camera.matrixWorldInverse);
      this.post.focus = -this.tmpVec.z;
      const savedDof = this.post.settings.dof;
      if (!env.dof) this.post.settings.dof = false;
      this.post.render(this.scene, this.cam.camera, this.lighting.state);
      this.post.settings.dof = savedDof;
      this.renderer.info.autoReset = prevAutoReset;

      const labelItems: ScreenLabelItem[] = [];
      for (const tile of this.tiles.values()) {
        const off = tileOffset(tile.tx, tile.ty, this.centerTx, this.centerTy);
        for (const m of tile.landmarks.marks) {
          labelItems.push({ mark: m, worldX: off.x + m.x, worldZ: off.z + m.z });
        }
      }
      this.labels.update(this.cam.camera, width, height, labelItems, true, (port) => this.isPortVisible(port));

      this.lastStats = {
        drawCalls: this.renderer.info.render.calls,
        triangles: this.renderer.info.render.triangles,
        loadedTiles: this.tiles.size,
        tileIds: [...this.tiles.keys()].sort(),
        centerTile: `${this.centerTx}-${this.centerTy}`,
        lon: v.display.lon,
        lat: v.display.lat,
        discoveryCells: this.voyage.discovery.count,
      };
    }

    return v;
  }

  /** Format astronomical daylight helper cleanly. */
  formatClock(v: VoyageView): string {
    const d = v.date;
    const h = String(d.hour).padStart(2, '0');
    const m = String(d.minuteOfHour).padStart(2, '0');
    const phase = v.daylight ? daylightAt(v.lat, this.voyage.clock).phase : 'day';
    const zh = phase === 'dawn' ? '清晨' : phase === 'day' ? '白昼' : phase === 'dusk' ? '黄昏' : '夜晚';
    const cd = calendarDate(this.voyage.clock);
    return `${cd.year}年${cd.month}月${cd.day}日 ${h}:${m} · ${zh}`;
  }

  dispose(): void {
    this.disposed = true;
    for (const tile of this.tiles.values()) {
      this.scene.remove(tile.group);
      tile.terrain.dispose();
      tile.water.dispose();
      tile.landmarks.dispose();
      tile.fog.dispose();
    }
    this.tiles.clear();
    this.pending.clear();
    this.ship.dispose();
    this.streaks.dispose();
    this.deepSea.dispose();
    this.labels.dispose();
    this.labelsRoot.remove();
    this.chart.dispose();
  }
}
