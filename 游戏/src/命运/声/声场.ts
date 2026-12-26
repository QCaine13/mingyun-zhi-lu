// 放声音：三路（配乐、环境、小响动）汇到一个总音量，再过一道限幅。
// 浏览器要玩家先点一下、按一下键才准出声，所以在那之前什么都不建。配乐边下边放，不整首解开（一首就要三十来兆内存）。
import { 率, 层声, 脚步, 脚样, 响声, type 响名 } from './合成.ts';
import { 拉平, type 层名, type 层量, type 曲名, type 脚感 } from './选曲.ts';
import { 图 } from '../物件.ts';
import './声.css';
import 晨 from '../../../../样张/配乐/泉州-清晨港口.mp3';
import 市 from '../../../../样张/配乐/泉州-市井.mp3';
import 逛 from '../../../../样张/配乐/泉州-市井-逛街.mp3';
import 茶 from '../../../../样张/配乐/泉州-市井-茶馆.mp3';
import 夜 from '../../../../样张/配乐/泉州-夜泊.mp3';

const 曲址: Record<曲名, string> = { 清晨港口: 晨, 市井: 市, 逛街: 逛, 茶馆: 茶, 夜泊: 夜 };
const 响量: Record<响名, number> = { 点: 0.22, 闷: 0.5, 展图: 0.3, 收图: 0.26, 旗: 0.5, 买: 0.32, 卖: 0.36, 门: 0.6, 信: 0.24, 更: 0.8, 季: 0.5, 点火: 0.5, 铛: 0.42, 挥: 0.3, 中: 0.62, 铳: 0.95, 落水: 0.7, 亮上: 0.2, 亮下: 0.22 };
const 层们 = Object.keys(层声) as 层名[];
const 存处 = '命运之路-声音'; // 和进度分开存：重开一局，音量不变
interface 设 { 静: boolean; 乐: number; 响: number }
type 路 = { 元: HTMLAudioElement; 门: GainNode; 曲: 曲名 | null; 停钟: number };

export class 声场 {
  private 设: 设 = { 静: false, 乐: 0.6, 响: 0.8 };
  private ctx: AudioContext | null = null;
  private 总!: GainNode; private 乐门!: GainNode; private 响门!: GainNode; private 境门!: GainNode; private 境滤!: BiquadFilterNode;
  private 层 = new Map<层名, GainNode>(); private 标: Partial<层量> = {}; private 境标 = [-1, -1];
  private 缓 = new Map<string, AudioBuffer>();
  private 两路: 路[] = []; private 用 = 0; private 单: 曲名[] = []; private 停在 = new Map<曲名, number>(); private 歇钟 = 0;
  private 刚响 = -1e9; private 次 = 0;
  private 钮: HTMLButtonElement; private 面: HTMLElement;

  constructor(private 家: HTMLElement) {
    try { const d = JSON.parse(localStorage.getItem(存处) ?? '{}'); this.设 = { 静: d.静 === true, 乐: 数(d.乐, 0.6), 响: 数(d.响, 0.8) }; } catch { /* 存的坏了就用默认 */ }
    // 右上角一枚音符：点开调两样音量，或者全关
    this.钮 = document.createElement('button'); this.钮.type = 'button'; this.钮.className = '声钮'; this.钮.innerHTML = `<img src="${图('声')}" alt="" draggable="false">`; this.钮.setAttribute('aria-label', '声音'); 家.appendChild(this.钮);
    this.面 = document.createElement('div'); this.面.className = '声面'; this.面.hidden = true; document.body.appendChild(this.面);
    this.面.innerHTML = `<label><span>配乐</span><input type="range" min="0" max="1" step="0.05" data-k="乐"></label><label><span>声响</span><input type="range" min="0" max="1" step="0.05" data-k="响"></label><button type="button"></button>`;
    const 关 = this.面.querySelector('button')!;
    关.onclick = () => { this.设.静 = !this.设.静; this.改(); };
    for (const 杆 of this.面.querySelectorAll('input')) {
      const k = 杆.dataset.k as '乐' | '响'; 杆.value = String(this.设[k]);
      杆.oninput = () => { this.设[k] = Number(杆.value); this.设.静 = false; this.改(); };
      杆.onchange = () => { 杆.blur(); if (k === '响') this.响('点'); }; // 焦点留在杆上，键盘就走不了路
    }
    const 开合 = (this.开合 = (开) => {
      this.面.hidden = !开; this.钮.setAttribute('aria-expanded', String(开)); if (!开) return;
      const r = this.钮.getBoundingClientRect(); this.面.style.top = `${r.bottom + 8}px`; this.面.style.left = `${Math.max(8, Math.min(innerWidth - this.面.offsetWidth - 8, r.right - this.面.offsetWidth))}px`;
    });
    this.钮.onclick = () => { 开合(this.面.hidden === true); this.钮.blur(); };
    addEventListener('pointerdown', (e) => { if (!this.面.hidden && !(e.target as Element).closest?.('.声面, .声钮')) 开合(false); }, true);
    this.画钮();

    for (const 名 of ['pointerdown', 'pointerup', 'keydown'] as const) addEventListener(名, this.醒, true);
    // 所有按钮共用一声轻响；那一下自己另有声音（落银、开门……）就不叠
    document.addEventListener('click', (e) => { const b = (e.target as Element).closest?.('button'); if (b && !b.disabled) setTimeout(() => { if (performance.now() - this.刚响 > 90) this.响('点'); }, 0); }, true);
    document.addEventListener('visibilitychange', () => this.停走());
  }

  private 开合: (开: boolean) => void;
  /** 进了屋，外头那层被盖住：钮挪到屋里的顶栏去；null 挪回来 */
  挪(到: HTMLElement | null): void { this.开合(false); if (到) 到.prepend(this.钮); else this.家.appendChild(this.钮); }

  /** 建起来，或者从手机来电话、切后台之后接着响。只在玩家的动作里有用 */
  private 醒 = (): void => {
    if (this.设.静 || document.hidden) return;
    if (this.ctx) { if (this.ctx.state !== 'running') this.停走(); return; }
    const c = (this.ctx = new AudioContext({ latencyHint: 'interactive' })), 门 = (到: AudioNode, 量 = 1) => { const g = c.createGain(); g.gain.value = 量; g.connect(到); return g; };
    const 限 = c.createDynamicsCompressor(); 限.threshold.value = -8; 限.ratio.value = 12; 限.attack.value = 0.004; 限.connect(c.destination);
    this.总 = 门(限, 0); this.乐门 = 门(this.总, this.设.乐); this.响门 = 门(this.总, this.设.响);
    this.境滤 = c.createBiquadFilter(); this.境滤.type = 'lowpass'; this.境滤.frequency.value = 11000; this.境滤.connect(this.响门); this.境门 = 门(this.境滤, 0);
    this.总.gain.setTargetAtTime(1, c.currentTime, 0.4);
    // 两个播放器轮着用，换曲子时一个淡出一个淡入。手机上每个播放器都得在这一下里先响过，以后才许自己换曲
    const 空 = 静音片();
    this.两路 = [0, 1].map(() => {
      const 元 = new Audio(), g = 门(this.乐门, 0), q: 路 = { 元, 门: g, 曲: null, 停钟: 0 }; 元.preload = 'auto'; 元.src = 空; c.createMediaElementSource(元).connect(g);
      元.onended = () => { if (q.曲 && q === this.两路[this.用]) this.唱完(q.曲); }; 元.play().catch(() => {});
      return q;
    });
    void c.resume(); this.标 = {}; this.境标 = [-1, -1];
    // 循环的几层分几下做，免得第一下点击卡住
    层们.forEach((名, i) => setTimeout(() => {
      const s = c.createBufferSource(), g = 门(this.境门, 0), b = this.取(名, 层声[名]); s.buffer = b; s.loop = true; s.connect(g); s.start(0, Math.random() * b.duration); this.层.set(名, g); delete this.标[名];
    }, 40 + i * 60));
    setTimeout(() => this.换曲(), 400);
  };
  private 取(名: string, 做: () => Float32Array): AudioBuffer {
    let b = this.缓.get(名); if (b) return b;
    const a = 做(); b = this.ctx!.createBuffer(1, a.length, 率); b.getChannelData(0).set(a); this.缓.set(名, b); return b;
  }

  /** 切到后台、按了静音就停住，回来接着放 */
  private 停走(): void {
    const c = this.ctx; if (!c) return;
    if (document.hidden || this.设.静) { void c.suspend(); for (const q of this.两路) q.元.pause(); return; }
    void c.resume(); const q = this.两路[this.用]; if (q.曲 && !q.元.ended) q.元.play().catch(() => {});
  }
  private 改(): void {
    try { localStorage.setItem(存处, JSON.stringify(this.设)); } catch { /* 存不下就只管这一回 */ }
    this.画钮(); if (this.ctx) { const t = this.ctx.currentTime; this.乐门.gain.setTargetAtTime(this.设.乐, t, 0.05); this.响门.gain.setTargetAtTime(this.设.响, t, 0.05); }
    if (this.设.静 || (this.ctx && this.ctx.state !== 'running')) this.停走(); else this.醒();
  }
  private 画钮(): void { const 静 = this.设.静; this.钮.classList.toggle('静', 静); this.面.querySelector('button')!.textContent = 静 ? '打开声音' : '全部静音'; this.面.classList.toggle('静', 静); }

  // ── 每一帧都来说一遍现在该是什么样；没变就什么也不做 ──
  /** 几层环境声各多大；罩: 0 在外头，1 隔着墙（变闷变小）；总: 整个环境的大小 */
  环境(量: 层量, 罩 = 0, 总 = 1): void {
    if (!this.ctx) return; const t = this.ctx.currentTime;
    for (const 名 of 层们) { const g = this.层.get(名); if (!g || (this.标[名] !== undefined && Math.abs(this.标[名]! - 量[名]) < 0.012 && (量[名] > 0 || this.标[名] === 0))) continue; this.标[名] = 量[名]; g.gain.setTargetAtTime(量[名], t, 0.35); }
    const 大 = 总 * (1 - 0.72 * 罩); if (大 !== this.境标[0] || 罩 !== this.境标[1]) { this.境标 = [大, 罩]; this.境门.gain.setTargetAtTime(大, t, 0.25); this.境滤.frequency.setTargetAtTime(11000 - 10400 * 罩, t, 0.12); }
  }
  /** 现在合适放的几首；正放着的还在里头就不打断。空的就淡出去 */
  配(单: 曲名[]): void {
    if (单.length === this.单.length && 单.every((q, i) => q === this.单[i])) return;
    this.单 = 单; if (this.ctx) this.换曲();
  }
  private 换曲(): void {
    const 今 = this.两路[this.用]; if (!今 || (今.曲 && this.单.includes(今.曲))) return;
    clearTimeout(this.歇钟); this.放(this.单.length ? this.单[this.次 % this.单.length] : null);
  }
  /** 一首放完，留一段只听街声和水声，再放下一首 */
  private 唱完(曲: 曲名): void {
    this.停在.delete(曲); this.两路[this.用].曲 = null; this.次++;
    clearTimeout(this.歇钟); this.歇钟 = window.setTimeout(() => this.换曲(), 18000 + Math.random() * 16000);
  }
  private 放(曲: 曲名 | null): void {
    const c = this.ctx!, t = c.currentTime, 旧 = this.两路[this.用];
    if (旧.曲) { // 淡出去，记住唱到哪儿：出了茶馆回到街上，接着原来那句
      const 名 = 旧.曲; 旧.曲 = null; 旧.门.gain.cancelScheduledValues(t); 旧.门.gain.setTargetAtTime(0, t, 0.6); this.停在.set(名, 旧.元.currentTime);
      旧.停钟 = window.setTimeout(() => 旧.元.pause(), 3200);
    }
    if (!曲) return;
    this.用 = 1 - this.用; const 新 = this.两路[this.用]; clearTimeout(新.停钟); 新.曲 = 曲;
    新.元.src = 曲址[曲]; const 从 = this.停在.get(曲) ?? 0; if (从 > 0) 新.元.currentTime = 从;
    新.门.gain.cancelScheduledValues(t); 新.门.gain.setValueAtTime(0, t); 新.门.gain.setTargetAtTime(拉平(曲), t + 0.15, 从 > 0 ? 0.7 : 0.25);
    if (!this.设.静 && !document.hidden) 新.元.play().catch((e: Error) => { if (e.name !== 'AbortError') console.warn('配乐没放出来', 曲, e.message); });
  }

  /** 响一下 */
  响(名: 响名, 量 = 1): void { this.刚响 = performance.now(); this.一声(名, () => 响声(名), 响量[名] * 量, 1); }
  步(地: 脚感): void { const 样 = this.次步++ % 脚样; this.一声(`脚${地}${样}`, () => 脚步(地, 样), (地 === '石' ? 0.13 : 0.15) * (0.85 + Math.random() * 0.3), 0.94 + Math.random() * 0.12); }
  private 次步 = 0;
  private 一声(名: string, 做: () => Float32Array, 量: number, 速: number): void {
    const c = this.ctx; if (!c || c.state !== 'running') return;
    const s = c.createBufferSource(), g = c.createGain(); s.buffer = this.取(名, 做); s.playbackRate.value = 速; g.gain.value = 量; s.connect(g).connect(this.响门); s.onended = () => g.disconnect(); s.start();
  }

  /** 试验用：现在每一路是什么样 */
  查() { return { 状态: this.ctx?.state ?? '没建', 设: { ...this.设 }, 曲: this.两路.map((q) => ({ 曲: q.曲, 到: +q.元.currentTime.toFixed(1), 停: q.元.paused, 门: +q.门.gain.value.toFixed(3) })), 层: Object.fromEntries([...this.层].map(([k, g]) => [k, +g.gain.value.toFixed(3)])), 境: +(this.境门?.gain.value ?? 0).toFixed(3) }; }
  get 线路() { return { ctx: this.ctx, 总: this.总, 乐: this.乐门, 响: this.响门, 境: this.境滤 }; }
}
const 数 = (v: unknown, 缺: number) => (typeof v === 'number' && v >= 0 && v <= 1 ? v : 缺);
/** 十分之一秒的静音，给手机上的播放器开锁用 */
function 静音片(): string {
  const n = 800, d = new DataView(new ArrayBuffer(44 + n)), 字 = (o: number, s: string) => [...s].forEach((c, i) => d.setUint8(o + i, c.charCodeAt(0)));
  字(0, 'RIFF'); d.setUint32(4, 36 + n, true); 字(8, 'WAVEfmt '); d.setUint32(16, 16, true); d.setUint16(20, 1, true); d.setUint16(22, 1, true); d.setUint32(24, 8000, true); d.setUint32(28, 8000, true); d.setUint16(32, 1, true); d.setUint16(34, 8, true); 字(36, 'data'); d.setUint32(40, n, true);
  for (let i = 0; i < n; i++) d.setUint8(44 + i, 128);
  return URL.createObjectURL(new Blob([d.buffer as ArrayBuffer], { type: 'audio/wav' }));
}
