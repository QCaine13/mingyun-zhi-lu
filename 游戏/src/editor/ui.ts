// Small DOM helpers + the designer's stylesheet (plain DOM, no framework).

export const CSS = /* css */ `
.pd { --bg: rgba(10,12,18,.72); --bg2: rgba(22,26,36,.85); --line: rgba(255,255,255,.09); --fg: #e8e2d4; --dim: #9a958a; --acc: #ffd9a0; --bad: #ff8f7e; --ok: #9fd89a;
  font: 12px/1.45 "PingFang SC","Hiragino Sans GB","Microsoft YaHei",sans-serif; color: var(--fg); letter-spacing: .02em; }
.pd * { box-sizing: border-box; }
.pd-panel { position: fixed; background: var(--bg); backdrop-filter: blur(6px); -webkit-backdrop-filter: blur(6px); border: 1px solid var(--line); z-index: 10; }
.pd-top { left: 0; right: 0; top: 0; height: 36px; display: flex; align-items: center; gap: 4px; padding: 0 8px; border-width: 0 0 1px; overflow-x: auto; overflow-y: hidden; scrollbar-width: thin; white-space: nowrap; }
.pd-top > * { flex: none; }
.pd-left { left: 0; top: 36px; bottom: 26px; width: 58px; border-width: 0 1px 0 0; display: flex; flex-direction: column; gap: 2px; padding: 6px 4px; overflow-y: auto; }
.pd-right { right: 0; top: 36px; bottom: 26px; width: 272px; border-width: 0 0 0 1px; overflow-y: auto; padding: 8px 10px 14px; }
.pd-right.collapsed { width: 22px; padding: 6px 0; overflow: hidden; }
.pd-right.collapsed > :not(.pd-collapse) { display: none; }
.pd-bottom { left: 0; right: 0; bottom: 0; height: 26px; display: flex; align-items: center; gap: 12px; padding: 0 10px; border-width: 1px 0 0; white-space: nowrap; overflow: hidden; }
@media (max-width: 1000px) { .pd-right { width: 248px; } .pd-top .pd-wide { display: none; } .pd-top button { padding: 2px 4px; } .pd-top .sep { margin: 0 1px; } }
.pd button, .pd select, .pd input, .pd textarea { font: inherit; color: inherit; }
.pd button { background: transparent; border: 1px solid transparent; border-radius: 4px; padding: 2px 7px; cursor: pointer; height: 26px; }
.pd button:hover { background: rgba(255,255,255,.08); }
.pd button.on { background: rgba(255,217,160,.18); border-color: rgba(255,217,160,.45); color: var(--acc); }
.pd button:disabled { opacity: .35; cursor: default; background: transparent; }
.pd button.primary { border-color: rgba(255,217,160,.4); }
.pd button.danger { color: var(--bad); }
.pd select, .pd input[type=text], .pd input[type=number], .pd textarea { background: rgba(0,0,0,.35); border: 1px solid var(--line); border-radius: 4px; padding: 2px 5px; height: 24px; min-width: 0; }
.pd textarea { height: 64px; width: 100%; resize: vertical; }
.pd select:focus, .pd input:focus, .pd textarea:focus { outline: 1px solid rgba(255,217,160,.5); }
.pd .sep { width: 1px; height: 18px; background: var(--line); margin: 0 4px; flex: none; }
.pd .dim { color: var(--dim); }
.pd .bad { color: var(--bad); }
.pd .ok { color: var(--ok); }
.pd .acc { color: var(--acc); }
.pd-tool { display: flex; flex-direction: column; align-items: center; height: auto !important; padding: 4px 0 !important; line-height: 1.2; }
.pd-tool small { color: var(--dim); font-size: 10px; }
.pd-left .pd-mini { font-size: 10px; height: 20px; padding: 0 2px; color: var(--dim); white-space: nowrap; overflow: hidden; flex: none; }
@media (max-height: 700px) { .pd-tool small { display: none; } .pd-tool { padding: 2px 0 !important; } .pd-left { gap: 0; } }
.pd-left .pd-mini.on { color: var(--acc); }
.pd h3 { font-size: 12px; font-weight: 600; color: var(--acc); margin: 4px 0 6px; }
.pd h4 { font-size: 11px; font-weight: 600; color: var(--dim); margin: 10px 0 4px; border-top: 1px solid var(--line); padding-top: 8px; }
.pd-row { display: grid; grid-template-columns: 74px 1fr; align-items: center; gap: 6px; margin: 3px 0; }
.pd-row > label { color: var(--dim); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.pd-row > .ctl { display: flex; gap: 4px; align-items: center; min-width: 0; }
.pd-row > .ctl > select, .pd-row > .ctl > input[type=text], .pd-row > .ctl > input[type=number] { flex: 1; width: 100%; }
.pd-row > .ctl > input[type=number] { min-width: 52px; }
.pd-row > .ctl > span.dim { font-size: 11px; line-height: 1.2; }
.pd-chips { display: flex; flex-wrap: wrap; gap: 3px; }
.pd-chips button { height: 22px; padding: 0 6px; border-color: var(--line); }
.pd-checks { display: grid; grid-template-columns: 1fr 1fr; gap: 2px 8px; }
.pd-checks label { display: flex; gap: 4px; align-items: center; color: var(--fg); }
.pd-grid3 { display: grid; grid-template-columns: repeat(3, 22px); gap: 2px; }
.pd-grid3 button { width: 22px; height: 22px; padding: 0; border-color: var(--line); }
.pd-banner { left: 50%; transform: translateX(-50%); top: 44px; padding: 8px 12px; border-radius: 6px; display: flex; gap: 8px; align-items: center; z-index: 12; max-width: min(720px, 92vw); white-space: normal; background: var(--bg2); border-color: rgba(255,143,126,.45); }
.pd-banner button, .pd-pickbar button { flex: none; white-space: nowrap; }
.pd-toast { left: 50%; transform: translateX(-50%); top: 44px; padding: 6px 12px; border-radius: 6px; z-index: 13; pointer-events: none; transition: opacity .3s; background: var(--bg2); }
.pd-tip { position: fixed; z-index: 14; pointer-events: none; padding: 3px 7px; border-radius: 4px; background: rgba(60,14,10,.88); color: #ffd6cf; max-width: 360px; white-space: normal; font-size: 12px; }
.pd-tip.info { background: rgba(10,14,22,.85); color: var(--fg); }
.pd-issues { left: 0; bottom: 26px; width: min(560px, 70vw); max-height: 40vh; overflow-y: auto; padding: 6px 10px; border-width: 1px 1px 0 0; z-index: 11; }
.pd-issues div { padding: 2px 0; cursor: pointer; }
.pd-issues div:hover { color: var(--acc); }
.pd-dialog { left: 50%; top: 50%; transform: translate(-50%, -50%); width: 340px; max-width: 94vw; padding: 12px 14px; border-radius: 8px; z-index: 15; background: var(--bg2); }
.pd-help { right: 284px; top: 44px; width: 330px; max-height: calc(100vh - 90px); overflow-y: auto; padding: 10px 12px; border-radius: 6px; z-index: 12; background: var(--bg2); }
.pd-help table { border-collapse: collapse; width: 100%; }
.pd-help td { padding: 1px 4px; vertical-align: top; }
.pd-help td:first-child { color: var(--acc); white-space: nowrap; }
.pd-labels { position: fixed; inset: 0; pointer-events: none; z-index: 5; overflow: hidden; }
.pd-label { position: absolute; transform: translate(-50%, -100%); padding: 1px 6px; border-radius: 3px; background: rgba(10,12,18,.66); color: var(--acc); font-size: 11px; white-space: nowrap; }
.pd-lv { position: absolute; transform: translate(-50%, -50%); color: #fff; font: 600 10px/1 ui-monospace, monospace; text-shadow: 0 0 2px #000, 0 0 2px #000; }
.pd-toggle { right: 10px; top: 10px; padding: 4px 10px; border-radius: 6px; z-index: 10; cursor: pointer; }
.pd-port { max-width: 230px; }
.pd-search { width: 100%; margin-bottom: 4px; }
.pd-chips.pd-rot button { padding: 0 4px; }
.pd-cur { display: flex; gap: 6px; align-items: center; margin: 2px 0 4px; }
.pd-cat { color: var(--dim); font-size: 11px; margin: 6px 0 2px; }
.pd-palette { display: grid; grid-template-columns: 1fr 1fr; gap: 2px; }
.pd-palette button { display: flex; align-items: center; gap: 5px; height: 26px; padding: 0 4px; border-color: var(--line); text-align: left; overflow: hidden; }
.pd-palette .pd-pl { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.pd-ico { flex: none; width: 18px; height: 18px; border-radius: 3px; display: inline-flex; align-items: center; justify-content: center; font-size: 11px; color: #fff; }
.pd-thumb { flex: none; display: inline-block; background-repeat: no-repeat; image-rendering: pixelated; vertical-align: middle; }
.pd-badge { background: rgba(255,217,160,.16); border-radius: 4px; color: var(--acc); display: inline-flex; align-items: center; justify-content: center; font-size: 12px; }
.pd-badge.animal { background: rgba(159,216,154,.18); color: var(--ok); }
.pd-archs { display: grid; grid-template-columns: repeat(4, 1fr); gap: 2px; }
.pd-archs button { height: auto !important; display: flex; flex-direction: column; align-items: center; padding: 2px 0 !important; border-color: var(--line); }
.pd-archs small { font-size: 10px; white-space: nowrap; overflow: hidden; max-width: 100%; }
.pd-step, .pd-card { border: 1px solid var(--line); border-radius: 5px; padding: 4px 6px; margin: 4px 0; background: rgba(255,255,255,.03); }
.pd-card { border-color: rgba(255,217,160,.25); }
.pd-step-head { display: flex; gap: 4px; align-items: center; }
.pd-step-head select { flex: 1; min-width: 0; }
.pd-chip { white-space: nowrap; display: inline-flex; align-items: center; gap: 3px; border: 1px solid var(--line); border-radius: 4px; padding: 0 2px 0 0; height: 24px; }
.pd-chip button { height: 20px !important; padding: 0 4px !important; }
.pd-count { display: inline-flex; flex-direction: column; align-items: center; }
.pd-count small { font-size: 10px; color: var(--dim); line-height: 1; }
.pd-count input { padding: 2px 2px !important; }
.pd-budget { border-collapse: collapse; width: 100%; margin: 4px 0; font-size: 11px; }
.pd-budget th { color: var(--dim); font-weight: normal; text-align: right; }
.pd-budget td { text-align: right; padding: 0 4px; }
.pd-budget td:first-child, .pd-budget th:first-child { text-align: left; }
.pd-rect { display: grid; grid-template-columns: 1fr 1fr auto 1fr auto 1fr 22px; gap: 3px; align-items: center; margin: 2px 0; }
.pd-rect input { width: 100%; padding: 2px 3px !important; }
.pd-rect button { width: 22px; padding: 0 !important; }
.pd-pickbar { left: 50%; transform: translateX(-50%); top: 44px; padding: 6px 10px; border-radius: 6px; display: flex; gap: 8px; align-items: center; z-index: 12; max-width: min(640px, 92vw); white-space: normal; background: var(--bg2); border-color: rgba(127,208,255,.6); }
.pd-zlabel { color: #fff; border: 1px solid; background: rgba(10,12,18,.5); }
.pd-spotlabel { transform: translate(-50%, -50%); padding: 0 4px; border: 1px solid #ffb347; color: #ffe0b0; font-size: 11px; line-height: 16px; border-radius: 9px; }
.pd-spotlabel[data-verb="sit"] { border-color: #8fd16a; color: #dff5cf; }
.pd-spotlabel[data-verb="talk"] { border-color: #6fc3ff; color: #d5eeff; }
.pd-spotlabel.on { background: #fff; color: #111; }
.pd-spotlabel.off { opacity: .35; }
.pd-spotglyph { display: inline-block; min-width: 16px; text-align: center; border: 1px solid #ffb347; border-radius: 8px; font-size: 11px; line-height: 14px; flex: none; }
.pd-mix { max-width: 340px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.pd-zrow { display: flex !important; align-items: center; gap: 6px; width: 100%; text-align: left; }
.pd-zrow small { margin-left: auto; }
.pd-swatch { width: 12px; height: 12px; border-radius: 3px; flex: none; }
.pd-preview { display: inline-flex; gap: 2px; align-items: center; flex: none; }
.pd-preview button { height: 20px; padding: 0 5px; }
.pd-preview button.ok { color: var(--ok); }
.pd-preview button.bad { color: var(--bad); }
.pd-preview > .dim { margin: 0 4px; }
.pd-bottom > span:nth-child(2) { overflow: hidden; text-overflow: ellipsis; min-width: 0; }
.pd-check { max-height: 50vh; }
.pd-check .pd-detail { font-size: 11px; padding-left: 14px; cursor: default; }
.pd-finding { cursor: pointer; }
.pd-help-line { font-size: 11px; margin-top: 2px; }
.pd-card .pd-row, .pd-step .pd-row { grid-template-columns: 56px 1fr; }
.pd-card .pd-chips select { width: 44px; }
.pd-rect input, .pd-count input, .pd-card input[type=number] { -moz-appearance: textfield; }
.pd-rect input::-webkit-inner-spin-button, .pd-count input::-webkit-inner-spin-button, .pd-card input::-webkit-inner-spin-button { -webkit-appearance: none; margin: 0; }
.pd-count { flex: 1; min-width: 0; }
.pd-count input { width: 100% !important; text-align: center; }
.pd-sepline { border-top: 2px solid rgba(255,217,160,.25); margin: 12px 0 6px; }
.pd-npchead { display: flex; gap: 8px; align-items: center; margin: 4px 0; }
.pd-npchead select { width: 100%; }
/* narrow panes (the app's side pane is ~570 px): the inspector becomes a sheet under the map */
@media (max-width: 700px) {
  .pd-right:not(.ws-right) { top: auto; left: 58px; right: 0; bottom: 26px; width: auto; height: 44vh; border-width: 1px 0 0; }
  .pd-right:not(.ws-right).collapsed { width: auto; height: 28px; }
  .pd-help { bottom: calc(44vh + 30px); }
  .pd-issues { bottom: calc(44vh + 26px); }
}
/* narrow panes (the app's side pane is ~570 px): last, so it wins over the base rules */
@media (max-width: 1000px) { .pd-help { right: 8px; } }
@media (max-width: 640px) { .pd-right { width: 230px; } .pd-top { gap: 1px; padding: 0 4px; } .pd .pd-port { max-width: 110px; } .pd-top button { padding: 2px 3px; } .pd-help { left: 8px; right: 8px; width: auto; } }
.pd-pickbar .acc { white-space: nowrap; }
`;

type Attrs = Record<string, string | number | boolean | undefined>;

export function el<K extends keyof HTMLElementTagNameMap>(tag: K, attrs: Attrs = {}, ...kids: (Node | string | null | undefined | false)[]): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === undefined || v === false) continue;
    if (k === 'class') e.className = String(v);
    else if (k === 'text') e.textContent = String(v);
    else if (k === 'title') e.title = String(v);
    else if (v === true) e.setAttribute(k, '');
    else e.setAttribute(k, String(v));
  }
  for (const k of kids) if (k !== null && k !== undefined && k !== false) e.append(k);
  return e;
}

export function button(text: string, onClick: () => void, attrs: Attrs = {}): HTMLButtonElement {
  const b = el('button', { type: 'button', ...attrs }, text);
  b.addEventListener('click', (e) => {
    e.preventDefault();
    onClick();
  });
  return b;
}

export function row(label: string, ...ctl: (Node | string)[]): HTMLDivElement {
  return el('div', { class: 'pd-row' }, el('label', { title: label }, label), el('div', { class: 'ctl' }, ...ctl));
}

export interface Option<T> {
  value: T;
  label: string;
}

export function select<T extends string | number>(options: Option<T>[], value: T | undefined, onChange: (v: T) => void): HTMLSelectElement {
  const s = el('select');
  options.forEach((o, i) => {
    const opt = el('option', { value: String(i) }, o.label);
    if (o.value === value) opt.selected = true;
    s.append(opt);
  });
  s.addEventListener('change', () => onChange(options[Number(s.value)].value));
  return s;
}

/** Registry -> options ({id, label, ready?}); styles not ready get "（待制作）". */
export function regOptions<T extends string | number>(reg: readonly { readonly id: T; readonly label: string; readonly ready?: boolean }[]): Option<T>[] {
  return reg.map((r) => ({ value: r.id, label: `${r.label}${r.ready === false ? '（待制作）' : ''}` }));
}

export function numberInput(value: number, onChange: (v: number) => void, opts: { min?: number; max?: number; step?: number } = {}): HTMLInputElement {
  const i = el('input', { type: 'number', value, min: opts.min, max: opts.max, step: opts.step ?? 1 });
  i.addEventListener('change', () => {
    const v = Number(i.value);
    if (i.value.trim() !== '' && Number.isFinite(v)) onChange(v);
  });
  i.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') i.blur();
  });
  return i;
}

export function textInput(value: string, onChange: (v: string) => void, attrs: Attrs = {}): HTMLInputElement {
  const i = el('input', { type: 'text', value, ...attrs });
  i.addEventListener('change', () => onChange(i.value));
  i.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') i.blur();
  });
  return i;
}

export function checkbox(label: string, checked: boolean, onChange: (v: boolean) => void): HTMLLabelElement {
  const c = el('input', { type: 'checkbox' });
  c.checked = checked;
  c.addEventListener('change', () => onChange(c.checked));
  return el('label', {}, c, label);
}

/** ◀ value ▶ stepper (wraps within min..max). */
export function stepper(value: number, min: number, max: number, onChange: (v: number) => void): HTMLSpanElement {
  const v = el('span', { style: 'min-width:22px;text-align:center;display:inline-block' }, String(value));
  const go = (d: number) => onChange(((value - min + d + (max - min + 1)) % (max - min + 1)) + min);
  return el('span', { style: 'display:flex;align-items:center;gap:2px' }, button('◀', () => go(-1), { title: '上一个' }), v, button('▶', () => go(1), { title: '下一个' }));
}

export function isTyping(t: EventTarget | null): boolean {
  const e = t as HTMLElement | null;
  return !!e && (e.isContentEditable || e.tagName === 'INPUT' || e.tagName === 'TEXTAREA' || e.tagName === 'SELECT');
}
