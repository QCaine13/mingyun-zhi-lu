// 打一场：把按键交给 规则.ts，把出的事变成动作、火花和响声。不画血条：谁离船舷近，谁就要输。
// 头一回见到的架势，时间会停住，等你按对了才往下走；往后就不再停。
import type { App } from '../../game/app';
import type { 带着的 } from '../身上';
import type { 响名 } from '../声/合成';
import { 甲板, type 甲板天 } from './甲板';
import { 势们, type 势 } from './架势';
import { 开局, 走局, 按, 放, 亮出, 亮着, 招线, 舷, type 局, type 局事, type 线, type 招 } from './规则';
import { 手上, 护着 } from './兵器';
import type { 刃形, 船长型 } from './船长们';
import { 比完话 } from './遇船';
import './单挑.css';

export type 斗果 = '赢' | '输' | '认';
export interface 斗设 { 人: 船长型; 我: 带着的; /** 练手：两个人都拿木棍 */ 练?: boolean; /** 熟人比着玩：真兵器，不赌东西 */ 友?: boolean; 天: 甲板天; 种: number; /** 学会了哪几样，学会了就往里添 */ 会: string[] }
const 刃表: Record<string, 刃形> = { 腰刀: '腰刀', 水手短弯刀: '短弯刀', 萨摩刀: '倭刀', 托莱多刺剑: '刺剑', 大马士革弯刀: '弯刀', 浪平: '倭刀', 塔明沙里: '短弯刀' }, 铳表: Record<string, 刃形> = { 里波尔手铳: '短铳', 堺短筒: '火绳铳', 寒鸦: '短铳' };
const 造 = <K extends keyof HTMLElementTagNameMap>(名: K, 类: string, 爹: HTMLElement, 内 = ''): HTMLElementTagNameMap[K] => { const e = document.createElement(名); e.className = 类; e.innerHTML = 内; if (e instanceof HTMLButtonElement) e.type = 'button'; 爹.appendChild(e); return e; };
type 教法 = { 键: string; /** 按哪边才算；空着就是哪边都行 */ 线?: 线; 文: string };

export class 单挑场 {
  private 台: 甲板; private 根: HTMLDivElement; private 左: HTMLButtonElement; private 右: HTMLButtonElement; private 铳钮: HTMLButtonElement; private 认钮: HTMLButtonElement; private 泡: HTMLDivElement; private 教牌: HTMLDivElement; private 尾: HTMLDivElement;
  private 局: 局 | null = null; private 设!: 斗设; private 段: '礼' | '打' | '落' | '完' = '礼'; private 段时 = 0; private 顿 = 0; private 慢 = 0; private 教: 教法 | null = null; private 教时 = 0; private 冲我 = 0; private 冲敌 = 0; private 挡过 = 0; private 闪: { 谁: '我' | '敌'; 势: 势; 剩: number }[] = []; private 决: ((果: 斗果) => void) | null = null; private 果: 斗果 = '输'; private 触 = matchMedia('(pointer: coarse)').matches; private 开着 = false; private 溅了 = false;
  private 层: HTMLElement; private 响: (名: 响名, 量?: number) => void;

  constructor(app: App, 层: HTMLElement, 响: (名: 响名, 量?: number) => void) {
    this.层 = 层; this.响 = 响; this.台 = new 甲板(app);
    this.根 = 造('div', '斗层', 层); this.根.hidden = true;
    this.左 = 造('button', '斗键 左', this.根); this.右 = 造('button', '斗键 右', this.根); this.铳钮 = 造('button', '斗铳', this.根, '放铳<small>空格</small>'); this.认钮 = 造('button', '斗认', this.根, '认输'); this.泡 = 造('div', '斗泡', this.根); this.教牌 = 造('div', '斗教', this.根); this.尾 = 造('div', '斗尾', this.根); this.尾.setAttribute('role', 'dialog');
    this.教牌.setAttribute('role', 'status'); this.根.classList.toggle('触', this.触);
    this.根.addEventListener('pointerdown', (e) => { const b = (e.target as Element).closest('button'); if (b === this.认钮 || (e.target as Element).closest('.斗尾')) return; e.preventDefault(); if (b === this.铳钮) this.扣(); else this.击(e.clientX < innerWidth / 2 ? '上' : '下'); }); // 点哪半边都算，不用盯着按钮
    for (const b of [this.左, this.右, this.铳钮]) b.tabIndex = -1; this.认钮.onclick = () => { this.认钮.blur(); this.认(); };
    addEventListener('keydown', (e) => {
      if (!this.开着 || e.metaKey || e.ctrlKey || e.altKey) return; e.stopImmediatePropagation(); if (this.段 === '完') { if (e.code === 'Escape') this.尾.querySelector('button')?.click(); return; }
      if (e.code === 'Tab') return; e.preventDefault(); if (e.repeat) return;
      if (/^(ArrowLeft|ArrowUp|KeyA|KeyW|KeyJ)$/.test(e.code)) this.击('上'); else if (/^(ArrowRight|ArrowDown|KeyD|KeyS|KeyK)$/.test(e.code)) this.击('下'); else if (e.code === 'Space' || e.code === 'KeyL') { if (document.activeElement === this.认钮) this.认(); else this.扣(); } else if (e.code === 'Enter' && document.activeElement === this.认钮) this.认(); else if (e.code === 'Escape') this.认();
    }, true);
  }

  /** 把人和船请上来。备好了再 开 */
  async 备(设: 斗设): Promise<void> {
    this.设 = 设; const { 人, 我, 练 } = 设, 手 = 我.身?.手 ?? '', 平 = { ...手上({}) };
    this.局 = 开局(设.种, 练 ? 平 : 手上(我), 护着(我), 人.性, 设.天.雨); await this.台.布(人, 我.身?.身 ?? '', 设.天, 练);
    this.台.我.刃 = 练 ? '木棍' : 刃表[手] ?? '直剑'; this.台.敌.刃 = 人.刃; Object.assign(this, { 段: '礼', 段时: 0, 顿: 0, 慢: 0, 教: null, 冲我: 0, 冲敌: 0, 挡过: 0, 溅了: false }); this.闪.length = 0;
  }
  开(): Promise<斗果> {
    this.开着 = true; this.层.classList.add('在斗'); this.根.hidden = false; this.尾.hidden = true; this.教牌.classList.remove('见'); this.铳钮.hidden = !this.局!.我.有铳; this.认钮.hidden = false; this.认钮.textContent = this.设.练 ? '不练了' : this.设.友 ? '不比了' : '认输'; this.根.classList.remove('完了'); this.冒(this.设.友 ? '“不赌东西，就比个高低。”' : this.设.人.话.应); this.写键();
    return new Promise((成) => (this.决 = 成));
  }
  离(): void { this.开着 = false; this.层.classList.remove('在斗'); this.根.hidden = true; this.局 = null; }
  private 冒(句: string): void { this.泡.textContent = 句; this.泡.classList.toggle('见', !!句); }
  private 认(): void { if (this.段 === '完' || this.段 === '落') return; this.果 = '认'; this.了(this.设.练 ? '“行，歇会儿。”船老大把木棍往桶里一插。' : this.设.友 ? 比完话(this.设.人, '认') : `你把兵器放在了甲板上。${this.设.人.话.输}`); }
  private 了(句: string): void {
    this.段 = '完'; this.教 = null; this.教牌.classList.remove('见'); this.冒(''); this.根.classList.add('完了'); this.认钮.hidden = true; this.尾.innerHTML = `<b>${this.设.人.名}</b><p>${句}</p><button type="button">${this.果 === '赢' ? '收刀' : '好'}</button>`; this.尾.hidden = false;
    const b = this.尾.querySelector('button')!; b.onclick = () => { const f = this.决; this.决 = null; f?.(this.果); }; setTimeout(() => b.focus({ preventScroll: true }), 350);
  }

  private 扣(): void { const q = this.局; if (!q || this.段 !== '打') return; if (this.教 && this.教.键 !== '铳') return; if (放(q)) { this.教完(); this.收事(); } }
  private 击(线: 线): void {
    const q = this.局; if (!q) return; if (this.段 === '礼') { if (this.段时 > 0.35) this.段时 = 9; return; } if (this.段 !== '打') return;
    if (this.教) { if (this.教时 < 0.25 || (this.教.线 && this.教.线 !== 线)) { this.教牌.classList.remove('摇'); void this.教牌.offsetWidth; this.教牌.classList.add('摇'); return; } this.教完(); }
    (线 === '上' ? this.左 : this.右).classList.add('按'); setTimeout(() => (线 === '上' ? this.左 : this.右).classList.remove('按'), 110); 按(q, 线); this.收事();
  }

  // ── 头一回见到的，停下来教一次 ──
  private 教完(): void { if (!this.教) return; this.设.会.push(this.教.键); this.教 = null; this.教牌.classList.remove('见'); this.左.classList.remove('叫'); this.右.classList.remove('叫'); this.铳钮.classList.remove('叫'); }
  private 该教(): void {
    const q = this.局!, 会 = (k: string) => this.设.会.includes(k), 键 = (线: 线) => (this.触 ? (线 === '上' ? '点左边' : '点右边') : 线 === '上' ? '按 ←' : '按 →'); let 教: 教法 | null = null;
    if (q.敌.态 === '起' && 亮着(q) && !q.敌.定 && q.我.态 === '守') { const 招 = 亮出(q); if (!会(招)) 教 = { 键: 招, 线: 招线[招], 文: { 劈: `刀举起来了，刀光一闪就要落。${键('上')}，架住！`, 刺: `他沉下肩，要刺过来。${键('下')}，让开！`, 铳: `他掏出了火铳！${键('下')}，闪开！` }[招] }; }
    else if (q.敌.态 === '空' && q.敌.总 - q.敌.剩 > 0.16 && q.我.态 === '守') { if (!会('空')) 教 = { 键: '空', 文: `他露了空门，快打！${this.触 ? '左边是劈，右边是刺' : '← 是劈，→ 是刺'}。空门里打中，退得最远。` }; }
    else if (q.敌.态 === '守' && q.我.态 === '守' && q.敌.剩 > 0.5 && this.挡过 > 0) {
      if (!会('攻')) { const 线: 线 = q.敌.护 === '上' ? '下' : '上'; 教 = { 键: '攻', 线, 文: q.敌.护 === '上' ? `他只护着上头。${键('下')}，往下刺！` : `他只护着下头。${键('上')}，往上劈！` }; }
      else if (q.我.有铳 && !会('铳我')) 教 = { 键: '铳我', 文: `你手里有铳，一场只放得一响。${this.触 ? '点“放铳”' : '按空格'}，挑个好时候。` };
    }
    if (!教) return; this.教 = 教; this.教时 = 0; this.教牌.textContent = 教.文; this.教牌.classList.remove('摇'); this.教牌.classList.add('见'); this.左.classList.toggle('叫', 教.线 !== '下' && 教.键 !== '铳我'); this.右.classList.toggle('叫', 教.线 !== '上' && 教.键 !== '铳我'); this.铳钮.classList.toggle('叫', 教.键 === '铳我');
  }

  // ── 出的事 → 动作、火花、响声 ──
  private 摆出(谁: '我' | '敌', 势: 势, 秒: number): void { this.闪 = this.闪.filter((q) => q.谁 !== 谁); this.闪.push({ 谁, 势, 剩: 秒 }); }
  private 收事(): void { const q = this.局!; for (const e of q.事们.splice(0)) this.出(e); }
  private 出(e: 局事): void {
    const 台 = this.台, 出势 = (招: 招) => (招 === '劈' ? 势们.劈下 : 招 === '刺' ? 势们.刺出 : 势们.放响);
    switch (e.事) {
      case '亮': 台.刀光('敌'); this.响(e.招 === '劈' ? '亮上' : '亮下'); break;
      case '变': this.响('挥', 0.4); break;
      case '早': this.响('挥', 0.5); break;
      case '架住': this.挡过++; this.摆出('敌', 势们.劈下, 0.16); this.摆出('我', 势们.架, 0.2); 台.火花(1.1); this.响('铛'); this.顿 = 0.07; this.冲敌 = 0.3; if (this.挡过 % 3 === 1) 台.喝彩('我', 0.5); break;
      case '让开': this.挡过++; this.摆出('敌', 出势(e.招), 0.2); this.摆出('我', 势们.让, 0.24); if (e.招 === '铳') { 台.硝烟('敌'); this.响('铳'); } else { this.响('挥'); this.冲敌 = 0.55; } break;
      case '挨': this.摆出('敌', 出势(e.招), 0.24); this.摆出('我', 势们.挨, 0.34); if (e.招 === '铳') { 台.硝烟('敌'); this.响('铳'); } else { this.响('挥', 0.6); this.冲敌 = 0.4; } this.响('中'); 台.尘('我', e.退 / 4); this.顿 = 0.06; 台.喝彩('敌', 0.6); break;
      case '抬手': break;
      case '中': this.摆出('我', 出势(e.招), 0.2); this.摆出('敌', 势们.挨, 0.32); if (e.招 === '铳') { 台.硝烟('我'); this.响('铳'); this.铳钮.hidden = true; } else { this.响('挥', 0.6); this.冲我 = 0.4; } this.响('中'); 台.尘('敌', e.退 / 4); this.顿 = 0.06; 台.喝彩('我', 0.6); break;
      case '被架': this.摆出('我', 势们.被架, 0.3); this.摆出('敌', 势们.架, 0.2); 台.火花(0.7); this.响('铛', 0.8); this.顿 = 0.05; break;
      case '哑火': this.铳钮.hidden = true; this.响('闷'); this.冒('铳叫雨打湿了，没响。'); setTimeout(() => this.段 === '打' && this.冒(''), 1500); break;
      case '靠舷': this.响('闷', 0.8); break;
      case '站住': this.响('铛', 0.7); this.顿 = 0.12; this.台.喝彩('我', 0.8); this.冒('“怎么还站着？”'); setTimeout(() => this.段 === '打' && this.冒(''), 1600); break;
      case '完': this.果 = e.赢 ? '赢' : '输'; this.段 = '落'; this.段时 = 0; this.教完(); this.慢 = 0.5; this.冒(''); break;
    }
  }

  private 写键(): void { const 守 = this.局?.敌.态 === '起', 写 = (b: HTMLButtonElement, 字: string, 键: string) => { if (b.dataset.字 !== 字) { b.dataset.字 = 字; b.innerHTML = `${字}<small>${键}</small>`; } }; 写(this.左, 守 ? '架' : '劈', '←'); 写(this.右, 守 ? '让' : '刺', '→'); this.根.classList.toggle('该守', !!守); }
  /** 这会儿各是什么架势 */
  private 势我(): [势, number] {
    const f = this.闪.find((q) => q.谁 === '我'); if (f) return [f.势, 40]; const { 我, 敌 } = this.局!;
    if (我.态 === '挡') return [我.线 === '上' ? 势们.架 : 势们.让, 34]; if (我.态 === '起') return 我.招 === '劈' ? [我.剩 > 0.07 ? 势们.要劈 : 势们.劈下, 30] : 我.招 === '刺' ? [我.剩 > 0.06 ? 势们.要刺 : 势们.刺出, 34] : [势们.要放, 24];
    return 我.态 === '退' ? [势们.挨, 26] : [敌.护 === '上' && 敌.态 === '守' ? 势们.护下 : 势们.护上, 11];
  }
  private 势敌(): [势, number] {
    const f = this.闪.find((q) => q.谁 === '敌'); if (f) return [f.势, 40]; const q = this.局!, { 敌 } = q;
    if (敌.态 === '起') { const 招 = 亮出(q); return [招 === '劈' ? 势们.要劈 : 招 === '刺' ? 势们.要刺 : 势们.要放, 13]; }
    return 敌.态 === '空' ? [势们.空, 16] : 敌.态 === '退' ? [势们.挨, 26] : 敌.态 === '收' ? [势们.劈下, 14] : [敌.护 === '上' ? 势们.护上 : 势们.护下, 13];
  }

  走(dt: number): void {
    const q = this.局; if (!q) return; const 台 = this.台; this.段时 += dt; let 步 = dt;
    if (this.顿 > 0) { this.顿 -= dt; 步 = 0; } if (this.慢 > 0) { this.慢 -= dt; 步 *= 0.4; }
    let 掉: { 谁: '我' | '敌'; k: number } | null = null, 近 = 1;
    if (this.段 === '礼') { if (this.段时 > 1.7) { this.段 = '打'; this.冒(''); } }
    else if (this.段 === '打') { if (this.教) this.教时 += dt; else { 走局(q, 步); this.收事(); if (this.段 === '打') this.该教(); } 近 = Math.abs(q.位) >= 舷 - 1 ? 0.88 : 0.95; this.写键(); }
    else if (this.段 === '落' || this.段 === '完') {
      近 = 0.92; if (this.果 !== '认') { const 谁 = this.果 === '赢' ? '敌' : '我', k = Math.min(1.4, this.段时 / 0.95); 掉 = { 谁, k: this.段 === '完' ? 1.4 : k }; if (k > 1.05 && !this.溅了) { this.溅了 = true; 台.水花(谁 === '我' ? -5.05 : 5.05); this.响('落水'); 台.喝彩(谁 === '我' ? '敌' : '我'); } }
      if (this.段 === '落' && this.段时 > 2.2) { const 护 = this.局!.护; this.了(this.设.友 ? 比完话(this.设.人, this.果) : this.果 === '赢' ? this.设.人.话.赢 : this.设.练 ? this.设.人.话.输 : `${护.水 === '沉' ? '铁甲拖着你往下沉。你扯开皮带，才浮了上来。' : 护.水 === '游' ? '你两下就游到了绳梯边上。' : '有人把你拉了上来。'}${this.设.人.话.输}`); }
    }
    for (const f of this.闪) f.剩 -= 步; this.闪 = this.闪.filter((f) => f.剩 > 0); this.冲我 *= Math.exp(-步 * 7); this.冲敌 *= Math.exp(-步 * 7);
    const 打着 = this.段 === '打', [甲, 甲快] = 打着 ? this.势我() : this.段 === '礼' ? [this.段时 < 1.1 ? 势们.礼 : 势们.护上, 9] : [this.果 === '赢' ? 势们.扬 : this.果 === '认' ? 势们.垂 : 势们.挨, 9] as [势, number], [乙, 乙快] = 打着 ? this.势敌() : this.段 === '礼' ? [this.段时 < 1.1 ? 势们.礼 : 势们.护上, 9] : [this.果 === '赢' ? 势们.挨 : 势们.扬, 9] as [势, number];
    if (步 > 0 || this.教) { const 敌刃 = this.设.人.刃; 台.敌.刃 = q.敌.招 === '铳' && (q.敌.态 === '起' || q.敌.态 === '收' || this.闪.some((f) => f.谁 === '敌' && f.势 === 势们.放响)) ? '短铳' : 敌刃; const 手 = this.设.我.身?.手 ?? ''; if (铳表[手] && !this.设.练) 台.我.刃 = q.我.招 === '铳' && (q.我.态 === '起' || q.我.态 === '收' || this.闪.some((f) => f.谁 === '我' && f.势 === 势们.放响)) ? 铳表[手]! : '直剑'; 台.我.动(步 || dt, 甲, 甲快); 台.敌.动(步 || dt, 乙, 乙快); }
    台.走(dt, q.位, this.冲我, this.冲敌, 近, 掉);
    if (this.泡.classList.contains('见')) { const s = 台.投(台.敌.x, 2.35), 半 = this.泡.offsetWidth / 2 + 8; this.泡.style.transform = `translate(${Math.round(Math.max(半, Math.min(innerWidth - 半, s.x)))}px,${Math.round(Math.max(this.泡.offsetHeight + 56, s.y))}px) translate(-50%,-100%)`; }
  }
  /** 试验用 */
  get 查(): { 局: 局 | null; 段: string; 教: string | null } { return { 局: this.局, 段: this.段, 教: this.教?.键 ?? null }; }
}
