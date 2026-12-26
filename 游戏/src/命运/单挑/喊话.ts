// 两条船靠在一起，隔着船舷说话：一张脸、一句话、几个选择。
import { 图 } from '../物件';
import { 取立绘图 } from '../室内/画境';
import type { 船长型 } from './船长们';
import './单挑.css';

export interface 选项 { 键: string; 字: string; 图?: string; 红?: boolean }
const 造 = <K extends keyof HTMLElementTagNameMap>(名: K, 类: string, 爹: HTMLElement, 文 = ''): HTMLElementTagNameMap[K] => { const e = document.createElement(名); e.className = 类; e.textContent = 文; if (e instanceof HTMLButtonElement) e.type = 'button'; 爹.appendChild(e); return e; };
export const 脸 = (人: 船长型, 笑 = false): string => 取立绘图({ 方式: '像素', ...人.立绘 }, 笑 ? '笑' : '平常');

/** 选了哪一个。没有默认的一项：正按着空格赶路的人，不会一头撞进哪个选择里 */
export function 喊话(爹: HTMLElement, 人: 船长型, 句们: string[], 选: 选项[], 笑 = false): Promise<string> {
  return new Promise((成) => {
    const 根 = 造('div', '喊话', 爹), 像 = 造('img', '喊像', 根), 字 = 造('div', '喊字', 根), 时 = performance.now(); 像.src = 脸(人, 笑); 像.alt = ''; 像.draggable = false;
    根.setAttribute('role', 'dialog'); 根.setAttribute('aria-modal', 'true'); 根.setAttribute('aria-label', 人.名); 根.tabIndex = -1;
    造('b', '', 字, 人.名); for (const 句 of 句们) if (句) 造('p', '', 字, 句); const 排 = 造('div', '喊选', 字);
    const 键 = (e: KeyboardEvent) => {
      if (e.code === 'KeyM' || e.code === 'Escape') { e.stopImmediatePropagation(); e.preventDefault(); if (e.code === 'Escape' && 选.length === 1) 走(选[0]!.键); }
      else if (e.code === 'Tab') { const 们 = [...根.querySelectorAll('button')], i = 们.indexOf(document.activeElement as HTMLButtonElement); if (e.shiftKey ? i <= 0 : i === 们.length - 1) { e.preventDefault(); 们.at(e.shiftKey ? -1 : 0)?.focus(); } }
    };
    const 走 = (哪: string) => { if (performance.now() - 时 < 350) return; removeEventListener('keydown', 键, true); 根.remove(); 成(哪); };
    addEventListener('keydown', 键, true);
    for (const q of 选) { const b = 造('button', q.红 ? '红' : '', 排); if (q.图) { const i = 造('img', '', b); i.src = 图(q.图); i.alt = ''; i.draggable = false; } 造('span', '', b, q.字); b.onclick = () => 走(q.键); }
    if (选.length === 1) setTimeout(() => 排.querySelector('button')?.focus({ preventScroll: true }), 360); else 根.focus({ preventScroll: true });
  });
}
