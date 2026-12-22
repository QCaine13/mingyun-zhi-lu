// Interactive multi-tile parchment sea chart overlay (M key):
// - Draws ONLY discovered cells (fine tiles when cached, coarse world mask/relief/depth elsewhere);
//   undiscovered regions remain aged parchment with dashed graticule.
// - Pan (drag), zoom (wheel / +/-), recenter on ship, port pins & tooltips, active autopilot route,
//   left-click sets autopilot to a port or sea coordinate, right-click clears autopilot.
import type { Destination } from '../sail/autopilot.ts';
import type { Discovery } from '../sail/discovery.ts';
import type { ActionResult, PortKnowledge } from '../sail/voyage.ts';
import type { FineTile } from '../world/fine.ts';
import { cellCenter, type Cell, type LonLat } from '../world/grid.ts';
import type { Port } from '../world/ports.ts';
import type { World } from '../world/world.ts';
import {
  hash2,
  TILE_DEGREES,
  TILE_UNITS,
  TILES_HIGH,
  TILES_WIDE,
  vnoise,
} from './coords.ts';
import { Kind, type Terrain } from './terrain.ts';

type C = [number, number, number];
const hex = (h: string): C => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const PAPER = hex('#e9dfc6');
const INK = hex('#4b3a2b');
const RIVER = hex('#4d7390');
const SEA = ['#c6ddd6', '#b6d1d3', '#a6c3cc', '#97b4c5', '#88a5bc'].map(hex);
const LAND = ['#e4d6b0', '#dac79c', '#c9b08a', '#b49b7b', '#efebe0'].map(hex);

const TILE_PX = 240; // 24 px per degree => crisp, ~2 ms build per discovered tile
const SUB = 1200 / TILE_PX; // 5 fine pixels per chart pixel
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + 0.5) / 16);

interface CachedTileImage {
  canvas: HTMLCanvasElement;
  discoveryCount: number;
  hasFine: boolean;
}

export interface ChartSources {
  world: World;
  getDiscovery: () => Discovery;
  playablePorts: ReadonlySet<string>;
  getTile: (id: string) => { fine: FineTile; terrain?: Terrain } | undefined;
  onSelectCourse: (dest: Destination) => ActionResult | { ok: boolean; label?: string };
  onClearCourse: () => void;
  onClose: () => void;
}

export interface ChartDrawState {
  lon: number;
  lat: number;
  heading: number;
  windFromDeg: number;
  windLabel: string;
  ports: Readonly<Record<string, PortKnowledge>>;
  routeCells: readonly Cell[] | null;
  autopilotLabel: string | null;
}

export class ParchmentChart {
  readonly root: HTMLDivElement;
  readonly canvas: HTMLCanvasElement;
  private readonly toolbar: HTMLDivElement;
  private readonly toast: HTMLDivElement;
  private readonly shipGlyph: HTMLCanvasElement;
  private readonly tiles = new Map<string, CachedTileImage>();

  private open = false;
  private centerLon = -9;
  private centerLat = 37;
  private pxPerDeg = 54;
  private dragging = false;
  private dragMoved = false;
  private dragStartX = 0;
  private dragStartY = 0;
  private dragOriginLon = 0;
  private dragOriginLat = 0;
  private hoverPort: Port | null = null;
  private toastTimer: number | null = null;
  private lastState: ChartDrawState | null = null;

  constructor(private readonly src: ChartSources) {
    this.root = document.createElement('div');
    this.root.className = 'sea-chart-wrap';
    this.root.style.cssText =
      'position:fixed;inset:0;z-index:25;display:none;background:#d9ccad;user-select:none;';

    this.canvas = document.createElement('canvas');
    this.canvas.className = 'sea-chart';
    this.canvas.style.cssText = 'width:100%;height:100%;display:block;cursor:crosshair;';
    this.root.appendChild(this.canvas);

    this.toolbar = document.createElement('div');
    this.toolbar.style.cssText =
      'position:absolute;left:16px;bottom:16px;display:flex;gap:8px;align-items:center;padding:8px 12px;' +
      'background:rgba(244,235,214,0.92);border:1.5px solid #4b3a2b;color:#3b2a1e;' +
      'font:13px "PingFang SC","Noto Sans SC",sans-serif;box-shadow:0 3px 10px rgba(32,20,10,0.2);';
    this.toolbar.innerHTML =
      '<button type="button" data-act="in">+</button>' +
      '<button type="button" data-act="out">-</button>' +
      '<button type="button" data-act="ship">定位本船</button>' +
      '<button type="button" data-act="clear">取消航线</button>' +
      '<button type="button" data-act="close">关闭 [M]</button>' +
      '<span style="opacity:.82;margin-left:4px">左键港口/海面自动航行 · 右键取消 · 滚轮缩放 · 拖拽平移</span>';
    for (const btn of this.toolbar.querySelectorAll('button')) {
      (btn as HTMLElement).style.cssText =
        'padding:4px 9px;background:#efe4c8;border:1px solid #6b5239;color:#3b2a1e;cursor:pointer;font-size:12px;';
    }
    this.root.appendChild(this.toolbar);

    this.toast = document.createElement('div');
    this.toast.style.cssText =
      'position:absolute;top:18px;left:50%;transform:translateX(-50%);padding:6px 14px;display:none;' +
      'background:rgba(59,42,30,0.92);color:#f4ead2;border:1px solid #d4b988;font:13px "PingFang SC",sans-serif;';
    this.root.appendChild(this.toast);

    this.shipGlyph = document.createElement('canvas');
    this.shipGlyph.width = this.shipGlyph.height = 24;
    const sc = this.shipGlyph.getContext('2d')!;
    sc.fillStyle = '#3b2a1e';
    sc.beginPath();
    sc.moveTo(12, 2);
    sc.lineTo(16, 9);
    sc.lineTo(16, 20);
    sc.lineTo(8, 20);
    sc.lineTo(8, 9);
    sc.closePath();
    sc.fill();
    sc.fillStyle = '#f4eedf';
    sc.fillRect(9, 8, 6, 2);
    sc.fillRect(9, 12, 6, 2);
    sc.fillRect(10, 16, 4, 2);
    sc.fillStyle = '#b8402e';
    sc.fillRect(11, 12, 2, 2);

    this.bindEvents();
  }

  get isOpen(): boolean {
    return this.open;
  }

  setOpen(on: boolean, shipLon?: number, shipLat?: number): void {
    this.open = on;
    this.root.style.display = on ? 'block' : 'none';
    if (on && shipLon !== undefined && shipLat !== undefined) {
      this.centerLon = shipLon;
      this.centerLat = shipLat;
    }
  }

  recenter(lon: number, lat: number): void {
    this.centerLon = lon;
    this.centerLat = lat;
  }

  setZoom(pxPerDeg: number): void {
    this.pxPerDeg = Math.max(16, Math.min(240, pxPerDeg));
  }

  showNotice(text: string): void {
    this.toast.textContent = text;
    this.toast.style.display = 'block';
    if (this.toastTimer !== null) window.clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => {
      this.toast.style.display = 'none';
      this.toastTimer = null;
    }, 2400);
  }

  /** Click or inspect via screen/world coordinates (also usable in automated checks). */
  pickAtScreen(clientX: number, clientY: number, rect?: DOMRect): { lon: number; lat: number; port: Port | null } {
    const r = rect ?? this.canvas.getBoundingClientRect();
    const x = clientX - r.left;
    const y = clientY - r.top;
    const lon = this.centerLon + (x - r.width / 2) / this.pxPerDeg;
    const lat = this.centerLat - (y - r.height / 2) / this.pxPerDeg;
    const port = this.hitPort(x, y, r.width, r.height);
    return { lon, lat, port };
  }

  private hitPort(px: number, py: number, w: number, h: number): Port | null {
    let best: Port | null = null;
    let bestD2 = 18 * 18;
    const portsMap = this.lastState?.ports ?? {};
    for (const p of this.src.world.ports) {
      if (!this.isPortShown(p, portsMap)) continue;
      const sx = w / 2 + this.lonDelta(p.location[0], this.centerLon) * this.pxPerDeg;
      const sy = h / 2 + (this.centerLat - p.location[1]) * this.pxPerDeg;
      const d2 = (px - sx) ** 2 + (py - sy) ** 2;
      if (d2 <= bestD2) {
        bestD2 = d2;
        best = p;
      }
    }
    return best;
  }

  private isPortShown(p: Port, portsMap: Readonly<Record<string, PortKnowledge>>): boolean {
    return !!portsMap[p.id] || this.src.getDiscovery().isKnown(p.location);
  }

  private lonDelta(a: number, b: number): number {
    return ((a - b + 540) % 360) - 180;
  }

  private bindEvents(): void {
    this.toolbar.addEventListener('click', (e) => {
      const act = (e.target as HTMLElement).closest('button')?.dataset.act;
      if (!act) return;
      if (act === 'in') this.setZoom(this.pxPerDeg * 1.35);
      else if (act === 'out') this.setZoom(this.pxPerDeg / 1.35);
      else if (act === 'ship' && this.lastState) this.recenter(this.lastState.lon, this.lastState.lat);
      else if (act === 'clear') this.src.onClearCourse();
      else if (act === 'close') this.src.onClose();
    });

    this.canvas.addEventListener('mousedown', (e) => {
      if (e.button !== 0) return;
      this.dragging = true;
      this.dragMoved = false;
      this.dragStartX = e.clientX;
      this.dragStartY = e.clientY;
      this.dragOriginLon = this.centerLon;
      this.dragOriginLat = this.centerLat;
      this.canvas.style.cursor = 'grabbing';
    });

    window.addEventListener('mousemove', (e) => {
      if (this.dragging) {
        const dx = e.clientX - this.dragStartX;
        const dy = e.clientY - this.dragStartY;
        if (Math.hypot(dx, dy) > 4) this.dragMoved = true;
        if (this.dragMoved) {
          this.centerLon = ((((this.dragOriginLon - dx / this.pxPerDeg + 180) % 360) + 360) % 360) - 180;
          this.centerLat = Math.max(-75, Math.min(75, this.dragOriginLat + dy / this.pxPerDeg));
        }
      } else if (this.open) {
        const hit = this.pickAtScreen(e.clientX, e.clientY);
        this.hoverPort = hit.port;
        this.canvas.style.cursor = hit.port ? 'pointer' : 'crosshair';
      }
    });

    window.addEventListener('mouseup', (e) => {
      if (!this.dragging) return;
      this.dragging = false;
      this.canvas.style.cursor = 'crosshair';
      if (!this.dragMoved && this.open && e.target === this.canvas) {
        const hit = this.pickAtScreen(e.clientX, e.clientY);
        const dest: Destination = hit.port ? { port: hit.port.id } : { point: [hit.lon, hit.lat] };
        const res = this.src.onSelectCourse(dest);
        if (!res.ok) this.showNotice(res.label || '无法规划航线');
        else this.showNotice(hit.port ? `自动航行：前往 ${hit.port.zh}` : '自动航行：前往指定海点');
      }
    });

    this.canvas.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      this.src.onClearCourse();
      this.showNotice('已取消自动航行');
    });

    this.canvas.addEventListener(
      'wheel',
      (e) => {
        if (!this.open) return;
        e.preventDefault();
        const r = this.canvas.getBoundingClientRect();
        const x = e.clientX - r.left;
        const y = e.clientY - r.top;
        const beforeLon = this.centerLon + (x - r.width / 2) / this.pxPerDeg;
        const beforeLat = this.centerLat - (y - r.height / 2) / this.pxPerDeg;
        const factor = e.deltaY < 0 ? 1.15 : 1 / 1.15;
        this.setZoom(this.pxPerDeg * factor);
        this.centerLon = beforeLon - (x - r.width / 2) / this.pxPerDeg;
        this.centerLat = Math.max(-75, Math.min(75, beforeLat + (y - r.height / 2) / this.pxPerDeg));
      },
      { passive: false },
    );
  }

  private getTileImage(tx: number, ty: number): HTMLCanvasElement {
    const id = `${tx}-${ty}`;
    const loaded = this.src.getTile(id);
    const hasFine = !!loaded?.terrain;
    const count = this.src.getDiscovery().count;
    const cached = this.tiles.get(id);
    if (cached && cached.discoveryCount === count && cached.hasFine === hasFine) return cached.canvas;

    const cv = cached?.canvas ?? document.createElement('canvas');
    if (cv.width !== TILE_PX || cv.height !== TILE_PX) {
      cv.width = TILE_PX;
      cv.height = TILE_PX;
    }
    this.paintTile(cv, tx, ty, loaded?.terrain);
    this.tiles.set(id, { canvas: cv, discoveryCount: count, hasFine });
    return cv;
  }

  private paintTile(cv: HTMLCanvasElement, tx: number, ty: number, terrain?: Terrain): void {
    const ctx = cv.getContext('2d')!;
    const img = ctx.createImageData(TILE_PX, TILE_PX);
    const d = img.data;
    const world = this.src.world;
    const discovery = this.src.getDiscovery();
    const west = -180 + tx * TILE_DEGREES;
    const north = 90 - ty * TILE_DEGREES;
    const cx0 = tx * TILE_UNITS;
    const cy0 = ty * TILE_UNITS;
    const W = world.grid.width;
    const H = world.grid.height;

    // Fast check if zero cells discovered in this tile -> fill parchment in 1 pass
    let anyKnown = discovery.all;
    if (!anyKnown) {
      outer: for (let cy = 0; cy < TILE_UNITS; cy++) {
        const gy = cy0 + cy;
        if (gy < 0 || gy >= H) continue;
        for (let cx = 0; cx < TILE_UNITS; cx++) {
          if (discovery.has([(cx0 + cx) % W, gy])) {
            anyKnown = true;
            break outer;
          }
        }
      }
    }

    for (let py = 0; py < TILE_PX; py++) {
      const cy = Math.floor((py * TILE_UNITS) / TILE_PX);
      const gy = Math.min(H - 1, Math.max(0, cy0 + cy));
      for (let px = 0; px < TILE_PX; px++) {
        const cx = Math.floor((px * TILE_UNITS) / TILE_PX);
        const gx = (cx0 + cx) % W;
        const gpx = tx * TILE_PX + px;
        const gpy = ty * TILE_PX + py;
        const grain = (hash2(gpx, gpy, 31) - 0.5) * 9 + (vnoise(gpx / 14, gpy / 14, 32) - 0.5) * 12;
        let c: C = PAPER;

        if (anyKnown && discovery.has([gx, gy])) {
          if (terrain) {
            const fpx = Math.min(1199, Math.floor(px * SUB));
            const fpy = Math.min(1199, Math.floor(py * SUB));
            const S = terrain.side;
            const fi = fpy * S + fpx;
            const k = terrain.kind[fi];
            if (k === Kind.Land) {
              const isW = (x: number, y: number) => {
                if (x < 0 || y < 0 || x >= S || y >= S) return world.mask[gy * W + gx] === 1;
                return terrain.kind[y * S + x] !== Kind.Land;
              };
              const stepP = Math.max(1, Math.round(SUB));
              if (isW(fpx + stepP, fpy) || isW(fpx - stepP, fpy) || isW(fpx, fpy + stepP) || isW(fpx, fpy - stepP)) {
                c = INK;
              } else {
                const hv = terrain.h[fi] + (hash2(gpx, gpy, 33) - 0.5) * 0.12;
                const cls = hv > 1.5 ? 4 : hv > 1.0 ? 3 : hv > 0.62 ? 2 : hv > 0.3 ? 1 : 0;
                c = LAND[cls];
                if (cls >= 2 && cls < 4 && (px + py * 3) % 5 === 0 && hash2(gpx, gpy, 34) < 0.6) {
                  c = [c[0] - 36, c[1] - 36, c[2] - 30];
                }
              }
            } else if (k === Kind.Inland || terrain.riverPix[fi]) {
              c = RIVER;
            } else {
              const dd = terrain.depth.image.data as Uint8Array;
              const DS = terrain.depth.image.width;
              const ux = Math.min(DS - 1, Math.floor(((fpx + 0.5) / 15 + 8) * 4));
              const uy = Math.min(DS - 1, Math.floor(((fpy + 0.5) / 15 + 8) * 4));
              const dv = dd[uy * DS + ux] / 63 + (BAYER[(py & 3) * 4 + (px & 3)] - 0.5) * 0.48;
              c = SEA[Math.max(0, Math.min(4, Math.round(dv)))];
              const sd = terrain.shore.image.data as Uint8Array;
              const dist = sd[fi * 2] / 8;
              if (sd.length > 4 && (Math.abs(dist - 2.4) < 0.8 || (Math.abs(dist - 5.5) < 0.7 && (px + py) % 2 === 0))) {
                c = [c[0] - 24, c[1] - 18, c[2] - 10];
              }
            }
          } else {
            // Coarse world fallback for discovered distant tiles without GPU FineTile loaded
            const gi = gy * W + gx;
            if (world.mask[gi] === 0) {
              const cls = Math.min(4, Math.max(0, world.relief[gi]));
              c = LAND[cls];
              const isCoast =
                world.mask[gy * W + ((gx + 1) % W)] !== 0 ||
                world.mask[gy * W + ((gx - 1 + W) % W)] !== 0 ||
                (gy + 1 < H && world.mask[(gy + 1) * W + gx] !== 0) ||
                (gy - 1 >= 0 && world.mask[(gy - 1) * W + gx] !== 0);
              if (isCoast && ((px % 3 === 0) || (py % 3 === 0))) c = [c[0] - 26, c[1] - 22, c[2] - 18];
            } else if (world.mask[gi] === 2) {
              c = RIVER;
            } else {
              const cls = Math.min(4, Math.max(0, world.relief[gi]));
              c = SEA[cls];
            }
          }
        }

        const out = (py * TILE_PX + px) * 4;
        d[out] = Math.max(0, Math.min(255, c[0] + grain));
        d[out + 1] = Math.max(0, Math.min(255, c[1] + grain));
        d[out + 2] = Math.max(0, Math.min(255, c[2] + grain * 0.8));
        d[out + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);

    // Subtle 1° dashed sepia graticule across tile
    ctx.fillStyle = 'rgba(75,58,43,0.38)';
    const degStep = TILE_PX / TILE_DEGREES;
    for (let k = 0; k < TILE_DEGREES; k++) {
      const p = Math.round(k * degStep);
      for (let s = 0; s < TILE_PX; s += 6) {
        ctx.fillRect(p, s, 1, 3);
        ctx.fillRect(s, p, 3, 1);
      }
    }
    // Keep unused references quiet
    void west;
    void north;
  }

  draw(w: number, h: number, st: ChartDrawState): void {
    this.lastState = st;
    if (!this.open) return;
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
    }
    const ctx = this.canvas.getContext('2d')!;
    ctx.imageSmoothingEnabled = false;
    ctx.fillStyle = '#d9ccad';
    ctx.fillRect(0, 0, w, h);

    const tileW = TILE_DEGREES * this.pxPerDeg;
    const leftLon = this.centerLon - w / 2 / this.pxPerDeg;
    const rightLon = this.centerLon + w / 2 / this.pxPerDeg;
    const topLat = this.centerLat + h / 2 / this.pxPerDeg;
    const botLat = this.centerLat - h / 2 / this.pxPerDeg;

    const minTx = Math.floor((leftLon + 180) / TILE_DEGREES) - 1;
    const maxTx = Math.floor((rightLon + 180) / TILE_DEGREES) + 1;
    const minTy = Math.max(0, Math.floor((90 - topLat) / TILE_DEGREES));
    const maxTy = Math.min(TILES_HIGH - 1, Math.floor((90 - botLat) / TILE_DEGREES));

    for (let ty = minTy; ty <= maxTy; ty++) {
      const north = 90 - ty * TILE_DEGREES;
      const dy = Math.round(h / 2 + (this.centerLat - north) * this.pxPerDeg);
      for (let rawTx = minTx; rawTx <= maxTx; rawTx++) {
        const tx = ((rawTx % TILES_WIDE) + TILES_WIDE) % TILES_WIDE;
        const westUnwrapped = -180 + rawTx * TILE_DEGREES;
        const dx = Math.round(w / 2 + (westUnwrapped - this.centerLon) * this.pxPerDeg);
        const cv = this.getTileImage(tx, ty);
        ctx.drawImage(cv, dx, dy, Math.ceil(tileW) + 1, Math.ceil(tileW) + 1);
      }
    }

    // Active autopilot route polyline
    if (st.routeCells && st.routeCells.length > 0) {
      ctx.save();
      ctx.strokeStyle = '#9e2b20';
      ctx.lineWidth = 2.5;
      ctx.setLineDash([7, 5]);
      ctx.beginPath();
      const firstPt = this.lonLatToScreen([st.lon, st.lat], w, h);
      ctx.moveTo(firstPt.x, firstPt.y);
      for (const cell of st.routeCells) {
        const ll = cellCenter(this.src.world.grid, cell);
        const pt = this.lonLatToScreen(ll, w, h);
        ctx.lineTo(pt.x, pt.y);
      }
      ctx.stroke();
      const last = cellCenter(this.src.world.grid, st.routeCells[st.routeCells.length - 1]);
      const lp = this.lonLatToScreen(last, w, h);
      ctx.setLineDash([]);
      ctx.strokeStyle = '#9e2b20';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(lp.x, lp.y, 6, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Discovered / sighted ports
    ctx.textAlign = 'center';
    for (const p of this.src.world.ports) {
      if (!this.isPortShown(p, st.ports)) continue;
      const { x, y } = this.lonLatToScreen(p.location, w, h);
      if (x < -80 || y < -80 || x > w + 80 || y > h + 80) continue;
      const playable = this.src.playablePorts.has(p.id);
      const hovered = this.hoverPort?.id === p.id;
      const r = playable ? 7 : 5;
      ctx.fillStyle = hovered ? '#2c180b' : '#4b3a2b';
      ctx.fillRect(Math.round(x - r), Math.round(y - r), r * 2, r * 2);
      ctx.fillStyle = playable ? '#b8402e' : st.ports[p.id] === 'visited' ? '#d9b566' : '#e9dfc6';
      ctx.fillRect(Math.round(x - r + 2), Math.round(y - r + 2), r * 2 - 4, r * 2 - 4);
      if (playable || hovered || this.pxPerDeg >= 42) {
        ctx.font = playable ? 'bold 15px "Songti SC","Noto Serif SC",serif' : '13px "PingFang SC",sans-serif';
        const label = p.zh;
        const tw = ctx.measureText(label).width;
        ctx.fillStyle = 'rgba(233,223,198,0.88)';
        ctx.fillRect(Math.round(x - tw / 2 - 4), Math.round(y - r - 22), Math.round(tw + 8), 18);
        ctx.fillStyle = playable ? '#6e1d14' : '#3b2a1e';
        ctx.fillText(label, Math.round(x), Math.round(y - r - 8));
      }
    }

    // Ship marker
    const sp = this.lonLatToScreen([st.lon, st.lat], w, h);
    ctx.save();
    ctx.translate(Math.round(sp.x), Math.round(sp.y));
    ctx.rotate((st.heading * Math.PI) / 180);
    ctx.drawImage(this.shipGlyph, -16, -16, 32, 32);
    ctx.restore();

    // Top-right Wind Rose card
    const rx = w - 88;
    const ry = 88;
    ctx.fillStyle = 'rgba(233,223,198,0.92)';
    ctx.fillRect(rx - 62, ry - 62, 124, 146);
    ctx.strokeStyle = '#4b3a2b';
    ctx.lineWidth = 2;
    ctx.strokeRect(rx - 62, ry - 62, 124, 146);
    ctx.fillStyle = '#4b3a2b';
    ctx.font = 'bold 15px "Songti SC",serif';
    ctx.fillText('北', rx, ry - 42);
    ctx.save();
    ctx.translate(rx, ry);
    ctx.rotate(((st.windFromDeg + 180) * Math.PI) / 180);
    ctx.fillRect(-2, -26, 4, 44);
    ctx.beginPath();
    ctx.moveTo(0, -34);
    ctx.lineTo(-8, -20);
    ctx.lineTo(8, -20);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
    ctx.font = '13px "PingFang SC",sans-serif';
    ctx.fillText(`风自 ${Math.round(st.windFromDeg)}°`, rx, ry + 48);
    ctx.fillText(st.windLabel, rx, ry + 68);
  }

  private lonLatToScreen(ll: LonLat, w: number, h: number): { x: number; y: number } {
    return {
      x: w / 2 + this.lonDelta(ll[0], this.centerLon) * this.pxPerDeg,
      y: h / 2 + (this.centerLat - ll[1]) * this.pxPerDeg,
    };
  }

  dispose(): void {
    if (this.toastTimer !== null) window.clearTimeout(this.toastTimer);
    this.tiles.clear();
    this.root.remove();
  }
}
