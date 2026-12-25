// 走进船长室：看身上带着什么，墙上挂着什么，摘下来、挂上去，看桌上的海图。
// 空着的钉子就是一枚钉子：不写名字，也不提示。
import type { App } from '../../game/app';
import 物件本体 from '../../../../世界/物件本体.mjs';
import { 带上, 挂回, 三处, type 带着的, type 处 } from '../身上';
import { 图 } from '../物件';
import { 舱房, 钉处, 桌, 门口, type 窗外 } from './舱房';
import './船长室.css';

export interface 舱中事 { 说: (句: string) => void; 响: (名: '买' | '卖' | '门') => void; /** 换过东西 */ 存: () => void; 看图: () => void; 出: () => void }
type 可做 = { 键: string; 处: [number, number, number]; 题: string; 话?: string; 钮: string; 做: () => void };

export class 船长室 {
  private 房: 舱房; private 根: HTMLDivElement; private 三: HTMLDivElement; private 牌: HTMLDivElement; private 眼前: 可做 | null = null; private 开 = false; private 刚做 = 0;
  private app: App; private 层: HTMLElement; private 我: 带着的 & { 舱: { 托?: string }[] }; private 事: 舱中事;

  constructor(app: App, 层: HTMLElement, 我: 带着的 & { 舱: { 托?: string }[] }, 事: 舱中事) {
    this.app = app; this.层 = 层; this.我 = 我; this.事 = 事; this.房 = new 舱房(app);
    const 造 = <K extends keyof HTMLElementTagNameMap>(名: K, 类: string, 爹: HTMLElement) => { const e = document.createElement(名); e.className = 类; 爹.appendChild(e); return e; };
    this.根 = 造('div', '舱房层', 层); this.根.hidden = true; this.牌 = 造('div', '舱牌', this.根); this.牌.hidden = true; this.三 = 造('div', '身三', this.根);
    const 出 = 造('button', '出舱', this.根); 出.textContent = '出舱'; 出.onclick = () => this.事.出();
    addEventListener('keydown', (e) => {
      if (!this.开 || !app.input.enabled || e.repeat || e.metaKey || e.ctrlKey) return; // 看着海图的时候键盘归海图
      if (e.code === 'Escape') this.事.出(); else if ((e.code === 'Space' || e.code === 'Enter') && !(document.activeElement instanceof HTMLButtonElement)) { e.preventDefault(); this.眼前?.做(); }
    });
  }

  进(): void { this.开 = true; this.层.classList.add('在舱'); this.根.hidden = false; this.房.进门(); this.画身(); requestAnimationFrame(() => this.根.classList.add('见')); }
  离(): void { this.开 = false; this.层.classList.remove('在舱'); this.根.hidden = true; this.根.classList.remove('见'); this.眼前 = null; this.牌.hidden = true; }
  get 开着(): boolean { return this.开; }

  /** 身上三处和墙上，照现在的样子重画 */
  private 画身(): void {
    this.三.replaceChildren(...三处.map((处) => {
      const 名 = this.我.身?.[处], b = document.createElement('button'), 字 = { 手: '手里', 身: '身上', 怀: '怀里' }[处];
      b.innerHTML = `${名 ? `<img src="${图(名)}" alt="" draggable="false">` : '<i></i>'}<span>${字}</span>`; b.disabled = !名; b.setAttribute('aria-label', 名 ? `${字}：${名}` : `${字}空着`);
      b.onclick = () => { b.blur(); if (名) this.事.说(`${名}。${物件本体[名]!.话}`); }; return b;
    }));
    this.房.摆墙(new Map((this.我.挂 ?? []).flatMap((名) => { const 件 = 物件本体[名]; return 件?.类 === '传奇' ? [[名, 件.钉] as const] : []; })), this.我.舱.some((q) => q.托));
  }
  private 换(成: boolean, 响: '买' | '卖'): void { if (!成) return; this.事.响(响); this.画身(); this.事.存(); this.刚做 = performance.now(); }

  /** 走到跟前能做的事：墙上挂着的取下来，怀里的挂回去，桌上的海图，门 */
  private 能做(): 可做[] {
    const 出: 可做[] = [];
    for (const 名 of this.我.挂 ?? []) { const 件 = 物件本体[名]; if (件?.类 === '传奇') { const [x, y] = 钉处(件.钉); 出.push({ 键: `取${名}`, 处: [x, y + 0.25, 0.7], 题: 名, 话: 件.话, 钮: '带上', 做: () => this.换(带上(this.我, 名), '买') }); } }
    for (const 处 of ['怀'] as 处[]) { const 名 = this.我.身?.[处], 件 = 名 ? 物件本体[名] : undefined; if (件?.类 === '传奇') { const [x, y] = 钉处(件.钉); 出.push({ 键: `挂${名}`, 处: [x, y + 0.25, 0.7], 题: 名!, 话: 件.话, 钮: '挂在这里', 做: () => this.换(挂回(this.我, 处), '卖') }); } }
    出.push({ 键: '图', 处: [桌.x, 1.35, 桌.z], 题: '海图', 钮: '看海图', 做: () => this.事.看图() }, { 键: '门', 处: [门口.x, 1.9, 门口.z], 题: '门口', 钮: '出舱', 做: () => this.事.出() });
    return 出;
  }
  /** 0 在跟前，1 刚够着，再远就是够不着；挨着两样时取更近的那样 */
  private 够得着(q: 可做): number { const p = this.房.人.pos, d = Math.hypot(q.处[0] - p.x, (q.处[2] - p.z) * (q.键 === '图' ? 0.75 : 1)) / (q.键 === '图' ? 1.55 : q.键 === '门' ? 0.5 : 1.3); return d < 1 ? d : Infinity; }

  /** 按住画面：往手指那边走 */
  牵(e: { clientX: number; clientY: number }): { x: number; y: number } | null { const p = this.房.人.pos, s = this.房.投(p.x, 0.8, p.z), x = e.clientX - s.x, y = (s.y - e.clientY) * 1.6, d = Math.hypot(x, y); return d < 26 ? null : { x: x / d, y: y / d }; }

  走(dt: number, 外: 窗外): void {
    this.房.走(dt, this.app.input.axis(), 外);
    const [近] = performance.now() - this.刚做 < 350 ? [] : this.能做().map((q) => ({ q, d: this.够得着(q) })).filter((k) => k.d < Infinity).sort((a, b) => a.d - b.d);
    if (近?.q.键 !== this.眼前?.键) {
      this.眼前 = 近?.q ?? null; this.牌.hidden = !近;
      if (近) { this.牌.innerHTML = `${近.q.话 ? `<b>${近.q.题}</b><p>${近.q.话}</p>` : ''}<button>${近.q.钮}</button>`; const b = this.牌.querySelector('button')!; b.onclick = () => { b.blur(); 近.q.做(); }; }
    }
    if (!this.眼前) return;
    const s = this.房.投(...this.眼前.处), 半 = this.牌.offsetWidth / 2 + 8; // 牌子不出屏，不压住底下三格
    this.牌.style.transform = `translate(${Math.round(Math.max(半, Math.min(innerWidth - 半, s.x)))}px,${Math.round(Math.min(this.三.offsetTop - 10, Math.max(this.牌.offsetHeight + 8, s.y)))}px) translate(-50%,-100%)`;
  }
}
