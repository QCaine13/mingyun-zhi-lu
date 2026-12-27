// 摊开的地图：一张是脚下这座城，一张是航海大地图。打开时世界停住；M 键或右上角的按钮开合，Esc 收起。
import './地图.css';
import 本体 from '../../../../世界/经济本体.mjs';
import { 活货 } from '../../../../世界/经济.mjs';
import type { App } from '../../game/app';
import type { World } from '../../world/world';
import { 城们, 摆着 } from '../城';
import { 店图, 要挂 } from '../店标';
import { 店处 } from './店处';
import { 图 } from '../物件';
import { 泊处 } from '../海图/小城';
import { 画城图, 格 } from './城图';
import { 步路 } from './步路';
import { 画海图, 界, 每度, 海名 } from './海图纸';
import { 找程 } from './航程';
import { 记得, type 孤册 } from '../轶闻/孤品';
import 海线 from './海线.json';

export interface 图宿主 {
  app: App; 世: 世型;
  我: { 在: string; 记: Record<string, unknown>; 往?: string; 天种?: number; 孤?: 孤册 };
  取海: () => Promise<Pick<World, 'grid' | 'mask' | 'relief'>>;
  /** 在海上时：船在哪、船头朝哪、去哪座城（自由航行可以没有）、打算走的路 */
  船: () => { 处: readonly [number, number]; 航: number; 去: string | null; 前路: [number, number][] } | null;
  /** 在海上时望得见、听得到的风暴：经度、纬度、半径（度）、强弱 */
  风暴: () => { 经: number; 纬: number; 半: number; 强: number }[];
  /** 见过的、听人说起过的岛和沉船 */
  海上记: () => 海记[];
  /** 在海上时把船开过去 */
  驶: (去: { 城: string } | { 点: [number, number] }) => void;
  旗店: () => string | null; 插店: (id: string | null) => void; 插城: (城: string | null) => void;
  开合: (开: boolean) => void;
}
export interface 海记 { id: string; 名: string; 种: '岛' | '沉船'; 经: number; 纬: number; /** 还没亲眼见过 */ 听说: boolean; /** 捞空了 */ 空: boolean; /** 偏针秘记上画着的，淡淡一个影子 */ 影?: boolean }
const 造 = <K extends keyof HTMLElementTagNameMap>(名: K, 类: string, 爹: HTMLElement, 内 = ''): HTMLElementTagNameMap[K] => { const e = document.createElement(名); e.className = 类; e.innerHTML = 内; if (e instanceof HTMLButtonElement) e.type = 'button'; 爹.appendChild(e); return e; };
const 像 = (名: string) => `<img src="${图(名)}" alt="" draggable="false">`;
const 线们 = 海线 as unknown as Record<string, [number, number][]>;
/** 跨过 180 度线的航线（经度会数到 180 以外），地图两头各画半截 */
const 过线 = new Set(Object.keys(线们).filter((名) => 线们[名].some(([经]) => Math.abs(经) > 180)));

export class 地图层 {
  private 根: HTMLElement; private 签城: HTMLButtonElement; private 签海: HTMLButtonElement; private 面: HTMLElement; private 边: HTMLElement;
  private 页: '城' | '海' = '城'; 开着 = false;
  private 底: HTMLCanvasElement | null = null; // 海图的底，画一次
  private 纸: HTMLCanvasElement | null = null; private 城牌 = new Map<string, HTMLButtonElement>();
  private 心: [number, number] = [0, 0]; private 倍 = 10; private 选 = ''; private 选点: { 经: number; 纬: number; 记?: 海记 } | null = null; private 次 = 0; private 前焦: Element | null = null;

  constructor(private 主: 图宿主) {
    this.根 = 造('div', '图层', document.body); this.根.hidden = true;
    this.根.setAttribute('role', 'dialog'); this.根.setAttribute('aria-modal', 'true'); this.根.setAttribute('aria-label', '地图');
    const 框 = 造('div', '图框', this.根), 头 = 造('div', '图头', 框);
    this.签城 = 造('button', '图签', 头); this.签海 = 造('button', '图签', 头, '航海图');
    const 合 = 造('button', '图合', 头, '收起'); 合.onclick = () => this.合();
    const 身 = 造('div', '图身', 框); this.面 = 造('div', '图面', 身); this.边 = 造('div', '图边', 身);
    this.签城.onclick = () => this.翻('城'); this.签海.onclick = () => this.翻('海');
    this.根.onclick = (e) => { if (e.target === this.根) this.合(); };
    addEventListener('keydown', (e) => {
      if (!this.开着) return;
      if (e.code === 'Escape' || e.code === 'KeyM') { e.preventDefault(); e.stopImmediatePropagation(); this.合(); }
      else if (e.code === 'Tab') { // 焦点留在图里
        const 们 = [...this.根.querySelectorAll<HTMLButtonElement>('button:not(:disabled)')].filter((b) => b.offsetParent), i = 们.indexOf(document.activeElement as HTMLButtonElement);
        if (e.shiftKey ? i <= 0 : i === 们.length - 1) { e.preventDefault(); 们.at(e.shiftKey ? -1 : 0)?.focus(); }
      }
    }, true);
    addEventListener('resize', () => { if (this.开着) this.翻(this.页); });
  }

  开(看海 = false): void {
    if (this.开着) return;
    this.开着 = true; this.前焦 = document.activeElement; this.根.hidden = false; this.主.开合(true);
    const 船 = this.主.船();
    this.签城.hidden = !!船; this.签城.textContent = `${this.主.我.在}城图`;
    this.选 = 船?.去 ?? this.主.我.往 ?? this.主.我.在; this.选点 = null;
    this.心 = 船 ? [船.处[0], 船.处[1]] : [...泊处(城们[this.主.我.在].港)];
    看海 ||= !!船; this.倍 = 0; this.翻(看海 ? '海' : '城'); (看海 ? this.签海 : this.签城).focus();
  }
  合(): void {
    if (!this.开着) return;
    this.开着 = false; this.根.hidden = true; this.次++; this.面.replaceChildren(); this.边.replaceChildren(); this.纸 = null; this.主.开合(false);
    if (this.前焦 instanceof HTMLElement) this.前焦.blur();
  }
  private 翻(页: '城' | '海'): void {
    this.页 = 页; this.次++; this.面.replaceChildren(); this.边.replaceChildren(); this.纸 = null; this.根.dataset.page = 页;
    this.签城.setAttribute('aria-pressed', String(页 === '城')); this.签海.setAttribute('aria-pressed', String(页 === '海'));
    页 === '城' ? this.画城() : void this.画海();
  }

  // ── 港口图 ──
  private 画城(): void {
    const { app, 我, 世 } = this.主, L = app.layout, 城 = 城们[我.在], 布 = 画城图(L);
    const 比 = Math.min(this.面.clientWidth / 布.width, this.面.clientHeight / 布.height), 纸 = 造('div', '城纸', this.面);
    纸.style.width = `${Math.floor(布.width * 比)}px`; 纸.style.height = `${Math.floor(布.height * 比)}px`; 纸.appendChild(布);
    const 路层 = 造('canvas', '路层', 纸); 路层.width = 布.width; 路层.height = 布.height;
    const 放 = (e: HTMLElement, x: number, z: number) => { e.style.left = `${(x / L.width) * 100}%`; e.style.top = `${(z / L.depth) * 100}%`; return e; };
    const 步 = new 步路(L), 人 = app.player, 标 = new Map<string, HTMLElement[]>();
    const 插 = (id: string) => { this.主.插店(this.主.旗店() === id ? null : id); 亮(); };
    const 亮 = () => {
      const 旗 = this.主.旗店(), g = 路层.getContext('2d')!; g.clearRect(0, 0, 路层.width, 路层.height);
      for (const [id, 们] of 标) for (const e of 们) { e.classList.toggle('旗', id === 旗); e.setAttribute('aria-pressed', String(id === 旗)); }
      const 处 = 旗 && 店处(L, 旗); if (!处) return;
      const 路 = 步.走([人.pos.x, 人.pos.z], 处) ?? [];
      路.forEach(([x, z], i) => { if (i % 2 || i < 1) return; g.fillStyle = '#fff3d6'; g.fillRect(x * 格 - 3, z * 格 - 3, 6, 6); g.fillStyle = '#b3301c'; g.fillRect(x * 格 - 2, z * 格 - 2, 4, 4); });
    };
    const 记 = (id: string, e: HTMLButtonElement) => { (标.get(id) ?? 标.set(id, []).get(id)!).push(e); e.onclick = () => 插(id); };

    造('p', '图话', this.边, '点一家店插上旗，路就指给你看。');
    const 册 = 造('div', '名册', this.边);
    const 上册 = (id: string, 图案: string, 名: string, 注: string) => 记(id, 造('button', '册行', 册, `${像(图案)}<b>${名}</b><small>${注}</small>`));
    const 名楼 = L.buildings.filter((b) => b.name), 店 = 名楼.filter((b) => 要挂(b, 城) && 店图(b, 城)) /* 只堆货不做买卖的仓房，图上只写名字 */, 排 = (b: { id: string; kind: string }) => 城.铺[b.id] ? 0 : b.id === 城.栈 ? 1 : b.kind === 'tavern' ? 2 : 3;
    for (const b of 店.sort((a, c) => 排(a) - 排(c))) {
      const 货 = 城.铺[b.id], 案 = 店图(b, 城)!;
      记(b.id, 放(造('button', '店标', 纸, `${像(案)}<span>${b.name}</span>`), b.x + b.w / 2, b.z + b.d / 2) as HTMLButtonElement);
      上册(b.id, 案, b.name!, 货 ? 货.map((物) => `<img src="${图(物)}" alt="${物}" title="${物}">`).join('') : b.id === 城.栈 ? '住店、消磨时光' : b.kind === 'tavern' ? '听消息、消磨时光' : b.kind === 'bank' ? '钱庄' : b.kind === 'shipyard' ? '船厂' : '');
    }
    const 已 = new Set(店.map((b) => b.id));
    for (const b of 名楼) if (!已.has(b.id)) 放(造('span', '地名', 纸, b.name), b.x + b.w / 2, b.z + b.d / 2);
    const 泊 = L.spots.find((s) => s.kind === 'berth');
    if (泊?.x !== undefined && 泊.z !== undefined) { 记('码头', 放(造('button', '店标 码头', 纸, `${像(城.外港?.牲口 ?? '船')}<span>${城.外港?.牲口 ? `${城.外港.牲口}队` : '上船'}</span>`), 泊.x + 0.5, 泊.z + 0.5) as HTMLButtonElement); 上册('码头', 城.外港?.牲口 ?? '船', 城.外港?.牲口 ? `${城.外港.牲口}队出发处` : '上船的地方', '去别的城'); }
    for (const [来, id] of Object.entries(城.信)) { const a = 世.听闻[我.在][来] && app.view.agents.find((q) => q.id === id); if (a && a.present) 放(造('span', '来客', 纸, `<i>…</i><span>${来}</span>`), a.x, a.z); }
    放(造('div', `我标 ${人.facing}`, 纸, '<i></i>'), 人.pos.x, 人.pos.z).setAttribute('aria-label', '你在这里');
    亮();
  }

  // ── 航海大地图 ──
  private async 画海(): Promise<void> {
    const 次 = this.次;
    if (!this.底) {
      造('p', '图等', this.面, '正在展开海图……'); await new Promise((r) => setTimeout(r, 30));
      try { const w = await this.主.取海(); this.底 ??= 画海图(w); } catch (e) { console.error(e); if (次 === this.次) this.面.innerHTML = '<p class="图等">海图没能打开，收起来再试一次。</p>'; return; }
      if (次 !== this.次) return; this.面.replaceChildren();
    }
    const 纸 = (this.纸 = 造('canvas', '海纸', this.面)); this.城牌.clear();
    for (const 名 of Object.keys(城们)) { const e = 造('button', '城标', this.面, `<i></i><span>${名}</span>`); e.onclick = () => { this.选 = 名; this.选点 = null; this.描(); this.写边(); }; this.城牌.set(名, e); }
    造('div', '船标', this.面, 像('船'));
    const 钮 = 造('div', '图钮', this.面), 按 = (字: string, 说: string, 做: () => void) => { const b = 造('button', '', 钮, 字); b.setAttribute('aria-label', 说); b.onclick = 做; };
    按('＋', '放大', () => this.缩(1.5)); 按('－', '缩小', () => this.缩(1 / 1.5)); 按('◎', '回到我这里', () => { const 船 = this.主.船(); this.心 = 船 ? [...船.处] as [number, number] : [...泊处(城们[this.主.我.在].港)]; this.描(); });
    if (!this.倍) this.倍 = Math.max(this.最小(), this.面.clientWidth / (this.主.船() ? 46 : 95)); // 在海上看近些：风暴、岛和前头的路都看得清
    const 指 = new Map<number, [number, number]>();
    let 按处: [number, number] | null = null; // 没拖动就是点了一下
    纸.onpointerdown = (e) => { 纸.setPointerCapture(e.pointerId); 指.set(e.pointerId, [e.clientX, e.clientY]); 按处 = 指.size === 1 ? [e.clientX, e.clientY] : null; };
    纸.onpointermove = (e) => {
      const 旧 = 指.get(e.pointerId); if (!旧) return; if (按处 && Math.hypot(e.clientX - 按处[0], e.clientY - 按处[1]) < 6) return; 按处 = null;
      const 另 = [...指].find(([k]) => k !== e.pointerId)?.[1], 新: [number, number] = [e.clientX, e.clientY];
      if (另) { const r = 纸.getBoundingClientRect(); this.缩(Math.hypot(新[0] - 另[0], 新[1] - 另[1]) / Math.max(1, Math.hypot(旧[0] - 另[0], 旧[1] - 另[1])), (新[0] + 另[0]) / 2 - r.left, (新[1] + 另[1]) / 2 - r.top); }
      else { this.心 = [this.心[0] - (新[0] - 旧[0]) / this.倍, this.心[1] + (新[1] - 旧[1]) / this.倍]; this.描(); }
      指.set(e.pointerId, 新);
    };
    纸.onpointerup = 纸.onpointercancel = (e) => { 指.delete(e.pointerId); if (按处 && e.type === 'pointerup') { const r = 纸.getBoundingClientRect(); this.点海(e.clientX - r.left, e.clientY - r.top); } 按处 = null; };
    this.面.onwheel = (e) => { if (this.页 !== '海') return; e.preventDefault(); const r = 纸.getBoundingClientRect(); this.缩(Math.exp(-e.deltaY * 0.0016), e.clientX - r.left, e.clientY - r.top); };
    this.描(); this.写边();
  }
  /** 点了海图上一处：近旁有岛或沉船就算点它，在海上时别处也能点 */
  private 点海(x: number, y: number): void {
    const k = this.倍, W = this.面.clientWidth, H = this.面.clientHeight, 近 = this.主.海上记().map((q) => ({ q, d: Math.hypot(W / 2 + (q.经 - this.心[0]) * k - x, H / 2 - (q.纬 - this.心[1]) * k - y) })).sort((a, b) => a.d - b.d)[0];
    if (近 && 近.d < 18) this.选点 = { 经: 近.q.经, 纬: 近.q.纬, 记: 近.q }; else if (this.主.船()) this.选点 = { 经: this.心[0] + (x - W / 2) / k, 纬: this.心[1] - (y - H / 2) / k }; else return;
    this.描(); this.写边();
  }
  private 最小 = () => Math.min(this.面.clientWidth / (界.东 - 界.西), this.面.clientHeight / (界.北 - 界.南));
  private 缩(比: number, x = this.面.clientWidth / 2, y = this.面.clientHeight / 2): void {
    const 新 = Math.min(56, Math.max(this.最小(), this.倍 * 比)), dx = x - this.面.clientWidth / 2, dy = y - this.面.clientHeight / 2;
    this.心 = [this.心[0] + dx / this.倍 - dx / 新, this.心[1] - dy / this.倍 + dy / 新]; this.倍 = 新; this.描();
  }
  private 到过 = (城: string) => 城 === this.主.我.在 || 城 in this.主.我.记;
  /** 只知道本港外头哪条路在打仗；远处的仗，消息没到就不标 */
  private 断 = (名: string) => 本体.路[名].连着.includes(this.主.我.在) && this.主.世.事.some((事) => 事.处 === 名 && !!本体.事[事.类].阻断);

  private 描(): void {
    const 纸 = this.纸; if (!纸 || !this.底) return;
    const W = this.面.clientWidth, H = this.面.clientHeight, dpr = Math.min(2, devicePixelRatio || 1), k = this.倍, 半宽 = W / 2 / k, 半高 = H / 2 / k;
    const 夹 = (v: number, 小: number, 大: number, 半: number) => 大 - 小 <= 半 * 2 ? (大 + 小) / 2 : Math.min(大 - 半, Math.max(小 + 半, v));
    this.心 = [夹(this.心[0], 界.西, 界.东, 半宽), 夹(this.心[1], 界.南, 界.北, 半高)];
    if (纸.width !== Math.round(W * dpr) || 纸.height !== Math.round(H * dpr)) { 纸.width = Math.round(W * dpr); 纸.height = Math.round(H * dpr); }
    const g = 纸.getContext('2d')!, X = (lon: number) => W / 2 + (lon - this.心[0]) * k, Y = (lat: number) => H / 2 - (lat - this.心[1]) * k;
    g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H); g.imageSmoothingEnabled = k * dpr < 每度; g.drawImage(this.底, X(界.西), Y(界.北), this.底.width * (k / 每度), this.底.height * (k / 每度));
    g.textAlign = 'center'; g.textBaseline = 'middle';
    for (const [名, lon, lat, 大] of 海名) { const px = 大 * k; if (px < 11 || px > 120) continue; g.font = `600 ${px}px "Songti SC", "Noto Serif CJK SC", serif`; g.fillStyle = '#35605f80'; [...名].forEach((字, i) => g.fillText(字, X(lon) + (i - (名.length - 1) / 2) * px * 1.5, Y(lat))); }
    // 航线：从这儿能走的画深，别处的画浅；选中一座城，把要走的那几段描红
    const 船 = this.主.船(), 在 = this.主.我.在, 程 = 船 ? null : 找程(在, this.选, (名) => this.断(名)), 红 = new Set(程?.map((q) => q.路));
    const 画线 = (名: string, 色: string, 宽: number, 虚: number[]) => { g.strokeStyle = 色; g.lineWidth = 宽; g.setLineDash(虚); g.lineJoin = g.lineCap = 'round'; for (const 移 of 过线.has(名) ? [-360, 0, 360] : [0]) { g.beginPath(); 线们[名].forEach(([a, b], i) => (i ? g.lineTo(X(a + 移), Y(b)) : g.moveTo(X(a + 移), Y(b)))); g.stroke(); } };
    g.save(); g.beginPath(); g.rect(X(界.西), Y(界.北), (界.东 - 界.西) * k, (界.北 - 界.南) * k); g.clip(); // 线不画到纸外头
    const 序 = Object.keys(线们).sort((a, b) => Number(红.has(a)) - Number(红.has(b)));
    for (const 名 of 序) {
      const 近 = 本体.路[名].连着.includes(在);
      if (红.has(名)) { 画线(名, '#fff3d6', 6, []); 画线(名, '#b3301c', 3, [9, 6]); } else if (近) 画线(名, '#6b3a1ed0', 2, [6, 5]); else 画线(名, '#6b4a2a70', 1.3, [3, 5]);
      const 断 = this.断(名); if (!红.has(名) && !断) continue;
      const [mx, my] = 中点(线们[名]), x = X(((mx + 540) % 360) - 180), y = Y(my); g.setLineDash([]);
      if (断) { g.strokeStyle = '#fff3d6'; g.lineWidth = 7; for (let i = 0; i < 2; i++) { g.beginPath(); g.moveTo(x - 7, y - 7); g.lineTo(x + 7, y + 7); g.moveTo(x + 7, y - 7); g.lineTo(x - 7, y + 7); g.stroke(); g.strokeStyle = '#8a1c10'; g.lineWidth = 3.5; } }
      else { const n = 本体.路[名].几季, w = n * 11 + 8; g.fillStyle = '#4a2c18'; g.fillRect(x - w / 2 - 2, y - 10, w + 4, 20); g.fillStyle = '#f6e9c8'; g.fillRect(x - w / 2, y - 8, w, 16); g.fillStyle = '#b3301c'; for (let i = 0; i < n; i++) { g.beginPath(); g.arc(x + (i - (n - 1) / 2) * 11, y, 3.6, 0, 7); g.fill(); } }
    }
    g.setLineDash([]);
    if (船 && 船.前路.length > 1) for (const 移 of [-360, 0, 360]) for (const [色, 宽, 虚] of [['#fff3d6', 6, []], ['#b3301c', 3, [9, 6]]] as const) { g.strokeStyle = 色; g.lineWidth = 宽; g.setLineDash([...虚]); g.lineJoin = g.lineCap = 'round'; g.beginPath(); 船.前路.forEach(([a, b], i) => (i ? g.lineTo(X(a + 移), Y(b)) : g.moveTo(X(a + 移), Y(b)))); g.stroke(); }
    g.restore(); g.setLineDash([]);
    for (const q of this.主.风暴()) for (const 移 of [-360, 0, 360]) { // 风暴：一圈圈墨线打着旋
      const x = X(q.经 + 移), y = Y(q.纬), 半 = q.半 * k; if (x < -半 || x > W + 半) continue; const 旋 = q.纬 >= 0 ? 1 : -1;
      g.fillStyle = `rgba(38,50,66,${(0.16 + 0.24 * q.强).toFixed(2)})`; g.beginPath(); g.arc(x, y, 半, 0, 7); g.fill(); g.strokeStyle = '#26323ecc'; g.lineWidth = 2;
      for (let a = 0; a < 3; a++) { g.beginPath(); for (let t = 0; t <= 24; t++) { const u = t / 24, 角 = (a / 3) * 6.283 - 旋 * u * 4.2, R = 半 * (0.1 + 0.86 * u); g[t ? 'lineTo' : 'moveTo'](x + Math.cos(角) * R, y + Math.sin(角) * R); } g.stroke(); }
    }
    g.textBaseline = 'middle'; g.textAlign = 'left';
    for (const q of this.主.海上记()) { const x = X(q.经), y = Y(q.纬), 选 = this.选点?.记?.id === q.id; if (x < -80 || y < -20 || x > W + 20 || y > H + 20) continue;
      g.globalAlpha = q.影 ? 0.38 : q.空 ? 0.45 : 1; g.lineWidth = 2.5; g.strokeStyle = q.种 === '岛' ? '#4a2c18' : '#26323e'; g.fillStyle = q.听说 ? '#f6e9c8' : '#6d7d3a';
      if (q.种 === '岛') { g.beginPath(); g.arc(x, y, 4.5, 0, 7); g.fill(); g.lineWidth = 1.8; g.stroke(); } else { g.beginPath(); g.moveTo(x - 5, y - 5); g.lineTo(x + 5, y + 5); g.moveTo(x + 5, y - 5); g.lineTo(x - 5, y + 5); g.stroke(); }
      if ((k > 9 && !q.影) || 选) { g.font = '600 13px "Songti SC", "Noto Serif CJK SC", serif'; g.lineWidth = 3.5; g.strokeStyle = '#f3e6c6'; g.strokeText(q.名, x + 9, y); g.fillStyle = 选 ? '#b3301c' : '#2f1d12'; g.fillText(q.名, x + 9, y); } g.globalAlpha = 1; }
    if (this.选点) { const x = X(this.选点.经), y = Y(this.选点.纬); g.strokeStyle = '#fff3d6'; g.lineWidth = 5; g.beginPath(); g.arc(x, y, 10, 0, 7); g.stroke(); g.strokeStyle = '#b3301c'; g.lineWidth = 2.5; g.beginPath(); g.arc(x, y, 10, 0, 7); g.stroke(); }
    // 城：点总在，名字挤在一起时先让要紧的写
    const 占: [number, number, number, number][] = [], 近城 = new Set(Object.keys(线们).filter((名) => 本体.路[名].连着.includes(在)).flatMap((名) => 本体.路[名].连着));
    const 要紧 = (名: string) => 名 === 在 ? 0 : 名 === this.选 || 名 === 船?.去 ? 1 : 名 === this.主.我.往 ? 2 : 近城.has(名) ? 3 : this.到过(名) ? 4 : 5;
    for (const 名 of this.城牌.keys()) { const [lon, lat] = 泊处(城们[名].港); 占.push([X(lon) - 7, Y(lat) - 7, 14, 14]); } // 所有的点先占好位，名字不许压在别的城上
    for (const 名 of [...this.城牌.keys()].sort((a, b) => 要紧(a) - 要紧(b))) {
      const e = this.城牌.get(名)!, [lon, lat] = 泊处(城们[名].港), x = X(lon), y = Y(lat), 宽 = 名.length * 15 + 12, 见 = x > -20 && y > -20 && x < W + 20 && y < H + 20;
      e.hidden = !见; if (!见) continue;
      let 摆 = ''; for (const [向, a, b] of [['右', x + 8, y - 11], ['左', x - 8 - 宽, y - 11], ['上', x - 宽 / 2, y - 32], ['下', x - 宽 / 2, y + 10]] as const) if (!占.some(([p, q, r, s]) => a < p + r && a + 宽 > p && b < q + s && b + 22 > q)) { 摆 = 向; 占.push([a, b, 宽, 22]); break; }
      e.className = `城标 ${摆 || '无名'}${名 === 在 && !船 ? ' 在' : ''}${this.到过(名) ? ' 到过' : ''}${名 === this.选 ? ' 选' : ''}${名 === this.主.我.往 ? ' 旗' : ''}`;
      e.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`; e.setAttribute('aria-label', `${名}${名 === 在 && !船 ? '，你在这里' : this.到过(名) ? '，去过' : ''}`);
    }
    const 标 = this.面.querySelector<HTMLElement>('.船标')!; 标.hidden = !船; if (船) { 标.style.transform = `translate(${X(船.处[0])}px,${Y(船.处[1])}px) translate(-50%,-70%) scaleX(${Math.sin(船.航) < 0 ? 1 : -1})`; }
  }

  /** 右边的一页：这座城是个什么地方、怎么去、听说了什么 */
  private 写边(): void {
    const 名 = this.选, { 世, 我 } = this.主, 船 = this.主.船(), 边 = this.边; 边.replaceChildren();
    const 开过去 = (去: { 城: string } | { 点: [number, number] }) => { const b = 造('button', '插旗', 边, '开到这里'); b.onclick = () => { this.合(); this.主.驶(去); }; };
    if (this.选点) {
      const q = this.选点, 记 = q.记, 度 = (v: number, 正: string, 负: string) => `${v < 0 ? 负 : 正} ${Math.abs(v).toFixed(0)} 度`;
      造('h2', '', 边, 记?.名 ?? '海上'); 造('p', '图话', 边, 记 ? (记.影 ? '秘记上在这儿画了一笔，墨很淡。' : 记.空 ? '沉船，已经捞过了。' : 记.听说 ? `听岛上的人说起过，这一带有${记.种 === '岛' ? '座岛' : '条沉船'}。` : 记.种 === '岛' ? '你见过的岛。' : '你见过的沉船。') : `${度(q.纬, '北纬', '南纬')}，${度(q.经, '东经', '西经')}`);
      if (船) 开过去({ 点: [q.经, q.纬] }); return;
    }
    const 在这 = 名 === 我.在 && !船, 闻 = 世.听闻[我.在]?.[名], 定 = 城们[名];
    造('h2', '', 边, 名); 造('p', '图话', 边, 在这 ? '你就在这里。' : 船?.去 === 名 ? '船正往这儿开。' : this.到过(名) ? '你去过。' : 闻 ? '还没去过，听人说起过。' : '还没去过。');
    if (this.到过(名) || 闻) {
      造('h3', '', 边, '买得到'); const 列 = 造('div', '货列', 边);
      for (const 物 of 摆着(名)) 造('span', 物 === (定.名产 && 定.铺[定.名产][0]) ? '名' : '', 列, `${像(物)}<small>${物}</small>`);
    }
    const 有人要 = 记得(世, 我).filter((q) => q.城 === 名);
    if (有人要.length) { 造('h3', '', 边, '有人想要'); const 列 = 造('div', '闻列', 边); for (const q of 有人要) 造('p', '', 列, `${像(q.物)}<b>${q.物}</b>`); }
    if (船 && 船.去 !== 名) 开过去({ 城: 名 });
    if (!在这 && !船) {
      const 可说 = 闻 ? 活货(本体).filter((k) => 闻.价[k] > 世.价[我.在][k] ? 摆着(我.在).includes(k) : 摆着(名).includes(k)).map((k): [string, number] => [k, 闻.价[k] / 世.价[我.在][k]]).filter(([, 比]) => Math.abs(Math.log(比)) > 0.25).sort((a, b) => Math.abs(Math.log(b[1])) - Math.abs(Math.log(a[1]))).slice(0, 4) : [];
      if (闻 && 可说.length) {
        const 旧 = 世.季 - 闻.季; 造('h3', '', 边, `听说${旧 >= 6 ? '<small>一年多前的事了</small>' : 旧 >= 3 ? '<small>大半年前</small>' : ''}`); const 列 = 造('div', '闻列', 边);
        for (const [物, 比] of 可说) 造('p', '', 列, `${像(物)}<b>${物}</b><span class="${比 > 1 ? '涨' : '跌'}">${比 > 1.6 ? '贵得多' : 比 > 1 ? '贵些' : 比 > 0.6 ? '便宜些' : '便宜得多'}</span>`);
      }
      const 程 = 找程(我.在, 名, (路) => this.断(路)); 造('h3', '', 边, '怎么去');
      if (!程) 造('p', '图话', 边, '路上在打仗，眼下去不了。'); else 造('p', '程', 边, 程.map((q) => `<span>${'●'.repeat(本体.路[q.路].几季)}</span><b>${q.到}</b>`).join(''));
      const 旗 = 造('button', '插旗', 边, 我.往 === 名 ? '拔掉旗' : '插旗，要去这里'); 旗.onclick = () => { this.主.插城(我.往 === 名 ? null : 名); this.描(); this.写边(); this.边.querySelector<HTMLButtonElement>('.插旗')?.focus(); };
    }
    if (在这) { 造('h3', '', 边, '从这儿能去'); const 列 = 造('div', '去列', 边); for (const [路, q] of Object.entries(本体.路)) { if (!(路 in 线们) || !q.连着.includes(名)) continue; const 到 = q.连着.find((d) => d !== 名)!, b = 造('button', this.断(路) ? '断' : '', 列, `<b>${到}</b><small>${this.断(路) ? '在打仗' : '●'.repeat(q.几季)}</small>`); b.onclick = () => { this.选 = 到; this.心 = [...泊处(城们[到].港)]; this.描(); this.写边(); }; } }
  }
}
function 中点(线: [number, number][]): [number, number] {
  const 长 = 线.map((p, i) => (i ? Math.hypot(p[0] - 线[i - 1][0], p[1] - 线[i - 1][1]) : 0)); let 剩 = 长.reduce((a, b) => a + b, 0) / 2;
  for (let i = 1; i < 线.length; i++) { if (长[i] >= 剩) { const t = 剩 / (长[i] || 1); return [线[i - 1][0] + (线[i][0] - 线[i - 1][0]) * t, 线[i - 1][1] + (线[i][1] - 线[i - 1][1]) * t]; } 剩 -= 长[i]; }
  return 线[0];
}
