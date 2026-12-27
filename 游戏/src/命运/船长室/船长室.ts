// 走进船长室：看身上带着什么，墙上挂着什么，摘下来、挂上去，看桌上的海图。
// 空着的钉子就是一枚钉子：不写名字，也不提示。
import type { App } from '../../game/app';
import 物件本体 from '../../../../世界/物件本体.mjs';
import { 带上, 挂回, 三处, type 带着的, type 处 } from '../身上';
import { 图 } from '../物件';
import { 舱房, 钉处, 桌, 门口, 架, 箱, 枕, type 窗外 } from './舱房';
import './船长室.css';

export interface 舱中事 { 说: (句: string) => void; 响: (名: '买' | '卖' | '门') => void; /** 换过东西 */ 存: () => void; 看图: () => void; 出: () => void; /** 叫船老大来练两手 */ 练: () => void }
type 可做 = { 键: string; 处: [number, number, number]; 题: string; 话?: string; 钮: string; 做: () => void; /** 排成一排、点哪件换哪件的 */ 件们?: string[] };

export class 船长室 {
  private 房: 舱房; private 根: HTMLDivElement; private 三: HTMLDivElement; private 牌: HTMLDivElement; private 眼前: 可做 | null = null; private 开 = false; private 刚做 = 0;
  private app: App; private 层: HTMLElement; private 我: 带着的 & { 舱: { 物: string; 托?: string }[] }; private 事: 舱中事;

  constructor(app: App, 层: HTMLElement, 我: 带着的 & { 舱: { 物: string; 托?: string }[] }, 事: 舱中事) {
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
  /** 屋里走动的那个人：换了护具，走路的图也要换 */
  get 人() { return this.房.人; }

  /** 身上三处和墙上，照现在的样子重画 */
  private 画身(): void {
    this.三.replaceChildren(...三处.map((处) => {
      const 名 = this.我.身?.[处], b = document.createElement('button'), 字 = { 手: '手里', 身: '身上', 怀: '怀里' }[处];
      b.innerHTML = `${名 ? `<img src="${图(名)}" alt="" draggable="false">` : '<i></i>'}<span>${字}</span>`; b.disabled = !名; b.setAttribute('aria-label', 名 ? `${字}：${名}` : `${字}空着`);
      b.onclick = () => { b.blur(); if (名) this.事.说(`${名}。${物件本体[名]!.话}`); }; return b;
    }));
    this.房.摆墙(new Map((this.我.挂 ?? []).flatMap((名) => { const 件 = 物件本体[名]; return 件?.类 === '传奇' ? [[名, 件.钉] as const] : []; })), this.我.舱.find((q) => q.托)?.物, new Map(this.收着('兵器').flatMap((名) => { const 件 = 物件本体[名]; return 件?.类 === '兵器' ? [[名, 件.钉] as const] : []; })));
  }
  private 换(成: boolean, 响: '买' | '卖'): void { if (!成) return; this.事.响(响); this.画身(); this.事.存(); this.刚做 = performance.now(); }

  /** 没带在身上的兵器搁在架子上，护具收在箱子里，替人带的小件压在枕头底下 */
  private 收着(类: '兵器' | '护具' | '托付'): string[] { return (this.我.挂 ?? []).filter((名) => 物件本体[名]?.类 === 类); }
  private 换上(名: string): void { this.换(带上(this.我, 名), '买'); this.刚做 = 0; this.眼前 = null; this.事.说(`${名}。${物件本体[名]!.话}`); }
  /** 走到跟前能做的事：墙上挂着的取下来，怀里的挂回去，桌上的海图，门 */
  private 能做(): 可做[] {
    const 出: 可做[] = [];
    for (const 名 of this.我.挂 ?? []) { const 件 = 物件本体[名]; if (件?.类 === '传奇') { const [x, y] = 钉处(件.钉); 出.push({ 键: `取${名}`, 处: [x, y + 0.25, 0.7], 题: 名, 话: 件.话, 钮: '带上', 做: () => this.换(带上(this.我, 名), '买') }); } }
    for (const 处 of ['怀'] as 处[]) { const 名 = this.我.身?.[处], 件 = 名 ? 物件本体[名] : undefined; if (件?.类 === '传奇') { const [x, y] = 钉处(件.钉); 出.push({ 键: `挂${名}`, 处: [x, y + 0.25, 0.7], 题: 名!, 话: 件.话, 钮: '挂在这里', 做: () => this.换(挂回(this.我, 处), '卖') }); } }
    { const 们 = this.收着('兵器'), 手 = this.我.身?.手; 出.push({ 键: `架${手}${们}`, 处: [架.x, 1.85, Math.max(架.z0, Math.min(架.z1, this.房.人.pos.z))], 题: '兵器架', 话: 们.length ? `手里是${手}。换一件？` : `手里是${手}。架子上还空着。`, 件们: 们, 钮: '叫船老大练两手', 做: () => this.事.练() }); }
    { const 们 = this.收着('护具'); if (们.length) 出.push({ 键: `箱${们}`, 处: [箱.x, 2.0, 箱.z], 题: '箱子', 话: `身上是${this.我.身?.身}。换一件？`, 件们: 们, 钮: '', 做: () => this.换上(们[0]!) }); }
    { const 们 = this.收着('托付'), 怀 = this.我.身?.怀, 揣着 = !!怀 && 物件本体[怀]?.类 === '托付'; if (们.length || 揣着) 出.push({ 键: `枕${怀}${们}`, 处: [枕.x, 1.7, 枕.z], 题: '枕头底下', 话: 们.length ? '替人带的东西，压在这儿丢不了。' : '枕头底下还空着。', 件们: 们, 钮: 揣着 ? `把${怀}收进去` : '', 做: () => (揣着 ? this.换(挂回(this.我, '怀'), '卖') : this.换上(们[0]!)) }); }
    出.push({ 键: '图', 处: [桌.x, 1.35, 桌.z], 题: '海图', 钮: '看海图', 做: () => this.事.看图() }, { 键: '门', 处: [门口.x, 1.9, 门口.z], 题: '门口', 钮: '出舱', 做: () => this.事.出() });
    return 出;
  }
  /** 0 在跟前，1 刚够着，再远就是够不着；挨着两样时取更近的那样 */
  private 够得着(q: 可做): number { const p = this.房.人.pos, d = Math.hypot(q.处[0] - p.x, (q.处[2] - p.z) * (q.键 === '图' ? 0.75 : 1)) / (q.键 === '图' ? 1.55 : q.键 === '门' ? 0.5 : q.键.startsWith('架') ? 0.95 : 1.3); return d < 1 ? d : Infinity; }

  /** 按住画面：往手指那边走 */
  牵(e: { clientX: number; clientY: number }): { x: number; y: number } | null { const p = this.房.人.pos, s = this.房.投(p.x, 0.8, p.z), x = e.clientX - s.x, y = (s.y - e.clientY) * 1.6, d = Math.hypot(x, y); return d < 26 ? null : { x: x / d, y: y / d }; }

  走(dt: number, 外: 窗外): void {
    this.房.走(dt, this.app.input.axis(), 外);
    const [近] = performance.now() - this.刚做 < 350 ? [] : this.能做().map((q) => ({ q, d: this.够得着(q) })).filter((k) => k.d < Infinity).sort((a, b) => a.d - b.d);
    if (近?.q.键 !== this.眼前?.键) {
      this.眼前 = 近?.q ?? null; this.牌.hidden = !近;
      if (近) { this.牌.innerHTML = `${近.q.话 ? `<b>${近.q.题}</b><p>${近.q.话}</p>` : ''}${近.q.件们?.length ? '<div class="舱件"></div>' : ''}${近.q.钮 ? `<button class="舱做">${近.q.钮}</button>` : ''}`; const b = this.牌.querySelector<HTMLButtonElement>('.舱做'); if (b) b.onclick = () => { b.blur(); 近.q.做(); };
        const 排 = this.牌.querySelector('.舱件'); for (const 名 of 近.q.件们 ?? []) { const g = document.createElement('button'); g.innerHTML = `<img src="${图(名)}" alt="" draggable="false"><span>${名}</span>`; g.onclick = () => { g.blur(); this.换上(名); }; 排!.appendChild(g); } }
    }
    if (!this.眼前) return;
    const s = this.房.投(...this.眼前.处), 半 = this.牌.offsetWidth / 2 + 8; // 牌子不出屏，不压住底下三格
    this.牌.style.transform = `translate(${Math.round(Math.max(半, Math.min(innerWidth - 半, s.x)))}px,${Math.round(Math.min(this.三.offsetTop - 10, Math.max(this.牌.offsetHeight + 8, s.y)))}px) translate(-50%,-100%)`;
  }
}
