// 靠上一座海岛：岛上什么样、岛上人说什么、拿一箱换一箱、打听近处还有什么、等风暴过去。
import { 图 } from '../物件';
import type { 岛型 } from './见闻.ts';
import type { 露面型 } from '../室内/类型.ts';

export interface 岸事 {
  /** 岛上人今天说哪一句 */ 第几句: number;
  舱里: (物: string) => boolean; 换过: (i: number) => boolean; 换: (i: number) => void;
  /** 打听；没什么可说的返回 null */ 打听: () => string | null; 听过: boolean;
  风暴里: boolean; 等风: () => void;
  /** 岛上碰见的人和事：看见什么、能做什么。做完一样再问一遍。露面：有画像的那位就在你面前 */ 岛上: () => { 景: string[]; 项: 岛项[]; 露面?: 露面型 };
}
export interface 岛项 { 题: string; 签?: string; /** 答话的就是有画像的那位 */ 露面?: 露面型; 做: () => { 答: string; 得?: string } }
const 造 = <K extends keyof HTMLElementTagNameMap>(名: K, 类: string, 爹: HTMLElement, 内 = ''): HTMLElementTagNameMap[K] => { const e = document.createElement(名); e.className = 类; e.innerHTML = 内; if (e instanceof HTMLButtonElement) e.type = 'button'; 爹.appendChild(e); return e; };
const 像 = (名: string) => `<img src="${图(名)}" alt="" draggable="false">`;

/** 打开岛上的一页，船开走时才算完 */
export function 靠岸(爹: HTMLElement, 岛: 岛型, 事: 岸事): Promise<void> {
  return new Promise((完) => {
    const 外 = 造('div', '岸外', 爹), 人们 = (岛.像 ?? []).map((名) => { const e = 造('img', '岸像', 外); e.src = `${import.meta.env.BASE_URL}interiors/isles/${名}.webp`; e.alt = ''; e.draggable = false; e.hidden = true; return { 名, e }; }), 根 = 造('div', '岸', 外); // 先取来，等他露面
    const 站出 = (谁?: 露面型) => { const 名 = 谁 === true ? 岛.像?.[0] : 谁; let 有 = false; for (const q of 人们) { q.e.hidden = q.名 !== 名; 有 ||= q.名 === 名; } 外.classList.toggle('有人', 有); };
    根.setAttribute('role', 'dialog'); 根.setAttribute('aria-modal', 'true'); 根.setAttribute('aria-label', 岛.名);
    造('h2', '', 根, 岛.名); 造('p', '', 根, 岛.景); if (岛.话?.length) 造('p', '岸话', 根, `「${岛.话[事.第几句 % 岛.话.length]}」`);
    const 走 = () => { removeEventListener('keydown', 键, true); 外.remove(); 完(); };
    const 键 = (e: KeyboardEvent) => {
      if (e.code === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); 走(); }
      else if (e.code === 'KeyM') e.stopImmediatePropagation();
      else if (e.code === 'Tab') { const 们 = [...根.querySelectorAll<HTMLButtonElement>('button:not(:disabled)')], i = 们.indexOf(document.activeElement as HTMLButtonElement); if (e.shiftKey ? i <= 0 : i === 们.length - 1) { e.preventDefault(); 们.at(e.shiftKey ? -1 : 0)?.focus(); } }
    };
    addEventListener('keydown', 键, true);
    const 写们: (() => void)[] = [], 段 = 造('div', '岸段', 根);
    const 写段 = (复?: { 答: string; 得?: string }, 他答?: 露面型) => {
      const { 景, 项, 露面 } = 事.岛上(); 站出(复 ? 他答 : 露面); 段.replaceChildren(); 段.hidden = !复 && !景.length && !项.length;
      if (复) { const p = 造('p', '岸答', 段); if (复.得) p.innerHTML = 像(复.得); p.append(复.答); } else for (const 句 of 景) 造('p', '', 段, 句);
      for (const q of 项) { const b = 造('button', '岸钮 岸事', 段, `<span>${q.题}</span>${q.签 ? `<small>${q.签}</small>` : ''}`); b.onclick = () => { 写段(q.做(), q.露面); for (const f of 写们) f(); 末.focus({ preventScroll: true }); 段.scrollIntoView({ block: 'nearest' }); }; }
    };
    (岛.换 ?? []).forEach(([给, 得], i) => {
      const b = 造('button', '岸换', 根), 写 = () => { const 完了 = 事.换过(i), 有 = 事.舱里(给); b.disabled = 完了 || !有; b.innerHTML = `${像(给)}<span>${给}</span><i>→</i>${像(得)}<span>${得}</span><small>${完了 ? '换过了' : 有 ? '换一箱' : `舱里没有${给}`}</small>`; b.setAttribute('aria-label', `拿一箱${给}换一箱${得}${完了 ? '，这一季换过了' : 有 ? '' : '，舱里没有'}`); };
      写(); b.onclick = () => { 事.换(i); for (const f of 写们) f(); 末.focus(); }; 写们.push(写);
    });
    if (岛.话 && !事.听过) { const b = 造('button', '岸钮', 根, '打听近处的海'); b.onclick = () => { const p = document.createElement('p'); p.className = '岸话'; p.textContent = 事.打听() ?? '附近的事，都跟你说过了。'; b.replaceWith(p); 末.focus(); }; }
    if (事.风暴里) { const b = 造('button', '岸钮', 根, '等风暴过去'); b.onclick = () => { 事.等风(); 走(); }; }
    const 末 = 造('button', '岸钮 岸走', 根, '开船'); 末.onclick = 走; 写段(); 末.focus({ preventScroll: true });
  });
}
