// 《命运之路》入口：走进城里，铺子门口挂着价牌，码头上有人带来远方的消息，栈桥尽头上船。
// 价格由 ../世界 的经济算出来；这里只负责让人看见，不解释怎么算。
import 本体 from '../../世界/经济本体.mjs';
import { 起始, 补齐, 过一季, 分步过一季, 标价, 年份, 活货 } from '../../世界/经济.mjs';
import { App } from './game/app';
import { doorCell } from './port/layout';
import { 城们, 摆着 } from './命运/城';
import { 旧事人, 旧事们 } from './命运/旧事';
import { 室内层 } from './命运/室内/室内';
import { 时辰, 季话, 坐到, 可坐, 季有几天 } from './命运/时日';
import { 火把 } from './命运/火把';
import { 招牌 } from './命运/招牌';
import { 要挂 } from './命运/店标';
import { 铺行, 行当 } from './命运/行当';
import { 办事, 岛上事, 路上事, 水下事, type 答复 } from './命运/轶闻/轶闻';
import { 还有剑 } from './命运/轶闻/传奇';
import { 有蓝火, 压得住浪, 不偏航, 有人认得, 看得见影子, 不空手, 多潜一会儿 } from './命运/本事';
import { 记得, type 孤册 } from './命运/轶闻/孤品';
import { 串味, 件价, 是货, 最贱, 浪卷 } from './命运/舱';
import 物件本体 from '../../世界/物件本体.mjs';
import { 档案 } from './命运/存档';
import { 补身, type 带着的 } from './命运/身上';
import { 图 } from './命运/物件';
import { 地图层 } from './命运/地图/地图层';
import { 店处 } from './命运/地图/店处';
import { 步路 } from './命运/地图/步路';
import { 找程 } from './命运/地图/航程';
import { 声场 } from './命运/声/声场';
import { 城声, 屋处, 海声, 离水图, 脚下, 选曲, type 处名 } from './命运/声/选曲';
import type { 响名 } from './命运/声/合成';
import type { 大海图 } from './命运/海图/海图';
import type { 船长室 } from './命运/船长室/船长室';
import type { 单挑场, 斗果 } from './命运/单挑/单挑场';
import type { 船长型 } from './命运/单挑/船长们';
import { 该遇, 遇过, 赢过, 要什么, 交货, 有旗, 让路话, 太穷话, 赢账, 输账, type 武册 } from './命运/单挑/遇船';
import type { 拦路 } from './命运/海图/拦路';
import type { 航行, 航单 } from './命运/海图/航行';
import { 天话, 差经, type 天候 } from './命运/海图/天候';
import { 初见, 岛们, 名沉船, type 海物, type 见闻册 } from './命运/海图/见闻';
import { 靠岸 } from './命运/海图/靠岸';
import type { World } from './world/world';
import { 清晰度 } from './命运/海图/清晰';
import './命运/界面.css';

interface 我型 { 在: string; 银: number; 舱: { 物: string; 本: number; /** 替人带的，不是货 */ 托?: string; /** 串了龙涎香的味 */ 味?: true }[]; /** 每桩轶闻走到哪一步 */ 事迹?: Record<string, { 步: string; 季: number }>; 记: Record<string, Record<string, number>>; 前: Record<string, number>; 会航?: boolean; /** 海图上插了旗、打算去的城 */ 往?: string; 时?: { 天: number; 刻: number; 过: number };
  /** 正在自由航行：船在哪、第几季出的港 */ 海?: { 处: [number, number]; 航: number; T: number; 时: number; 起: number; /** 帆张了几成 */ 帆?: number; 到?: { 点: [number, number]; 港?: string } };
  /** 这一局的天气种子 */ 天种?: number; 会游?: boolean; /** 海上镜头拉远拉近了几倍 */ 望?: number;
  /** 海上见过的、听说过的（听:…），在经纬哪儿 */ 见?: Record<string, [number, number]>; /** 捞过、网过的 */ 用?: string[]; /** 舱面上几网鱼 */ 鱼?: number; /** 岛上哪一样在第几季换过 */ 岛换?: Record<string, number>;
  /** 身上三处带着什么、船长室里挂着什么（见 命运/身上.ts） */ 身?: 带着的['身']; 挂?: string[]; /** 孤品：买过、送过、听说过（见 命运/轶闻/孤品.ts） */ 孤?: 孤册; /** 单挑：见 命运/单挑/遇船.ts */ 武?: 武册 }
// ?档=名字 另开一份存档（试验时不碰玩家的进度）
const 舱位 = 6, 存处 = `命运之路-存档-${new URLSearchParams(location.search).get('档') ?? '1'}`;
// ?快=20 让一天走得快些（试验用）；一天多长写在 命运/时日.ts
const 快 = Number(new URLSearchParams(location.search).get('快')) || 1;
const 等 = (毫秒: number) => new Promise((r) => setTimeout(r, 毫秒));
const 造 = <K extends keyof HTMLElementTagNameMap>(名: K, 类: string, 爹: HTMLElement, 内 = ''): HTMLElementTagNameMap[K] => { const e = document.createElement(名); e.className = 类; e.innerHTML = 内; 爹.appendChild(e); return e; };
const 像 = (名: string) => `<img src="${图(名)}" alt="" draggable="false">`;
const 箭 = (比: number) => { const d = Math.log(比); return Math.abs(d) < 0.05 ? '' : `<i class="${d > 0 ? '涨' : '跌'}">${(d > 0 ? '▲' : '▼').repeat(Math.abs(d) > 0.45 ? 2 : 1)}</i>`; };

const 档案柜 = new 档案<世型, 我型>(存处, localStorage);
function 读档(): { 世: 世型; 我: 我型 } | null {
  if (new URLSearchParams(location.search).has('new')) return null;
  try { // 早先的存档里把省名、海岸名当成了城名，读的时候换过来
    const d = 档案柜.读((文) => 文.replaceAll('"福建"', '"泉州"').replaceAll('"科罗曼德"', '"马德拉斯"')); return d && 城们[d.我?.在] ? d : null; } catch { return null; }
}

async function 开场(): Promise<void> {
  const 层 = 造('div', '层', document.body), 幕 = 造('div', '幕', document.body, '<p>命运之路</p>');
  await 等(30);
  const 档 = 读档();
  const 世 = 档 ? 补齐(本体, 档.世) : 起始(本体, (Date.now() % 100000) + 1);
  const 我: 我型 = 档?.我 ?? { 在: '泉州', 银: 60, 舱: [], 记: {}, 前: {} }; 补身(我);
  let 存坏 = false, 在海 = false, 算着: ReturnType<typeof 分步过一季> | null = null, 欠季 = 0;
  /** 把世界往前推到该到的那一季，最多算这么几毫秒；没算完，下一帧接着算 */
  const 慢结 = (毫秒: number) => {
    const 止 = performance.now() + 毫秒;
    while (算着 || 世.季 < 欠季) { if (!算着) { for (const 物 of 活货(本体)) 我.前[物] = 价(物); 算着 = 分步过一季(本体, 世); } if (算着!.next().done) { 算着 = null; 天 = 0; } if (performance.now() > 止) return; }
  };
  const 结到 = (季: number) => { 欠季 = Math.max(欠季, 季); 慢结(Infinity); };
  /** 自由航行时只存人和船（见 命运/存档.ts），别的时候全存 */
  const 存 = () => {
    我.时 = { 天, 刻, 过: Math.round(走过) };
    try { if (在海) 档案柜.轻存(我); else { 结到(0); 档案柜.全存(世, 我); } 存坏 = false; } catch (e) { console.error(e); if (!存坏) { 存坏 = true; setTimeout(() => 说('浏览器里存不下了，这一趟的进度没有记住。'), 1200); } }
  };
  我.天种 ??= Math.floor(Math.random() * 65000) + 1;
  const 价 = (物: string) => 标价(本体, 世.价[我.在][物]);

  const app = await App.create(document.getElementById('app') as HTMLCanvasElement, 城们[我.在].港);
  const { input, cam, player } = app;
  app.occlusionFade = true; // 人走到屋檐、树、船后面时，挡住的东西自己让开
  let 刻 = 我.时?.刻 ?? 1, 走过 = 我.时?.过 ?? 0, 天 = 我.时?.天 ?? 0; // 第几个时辰、这个时辰走了多久、这一季第几天
  app.view.lighting.setTime(时辰[刻].名, true);
  const 火 = new 火把(app.view.scene), 匾 = new 招牌(app);
  匾.挂(城们[我.在]);
  const 声 = new 声场(层);

  // ── 常驻的只有三样：在哪、多少银子、舱里有什么 ──
  const 时地 = 造('div', '时地', 层), 船舱 = 造('div', '船舱', 层), 话 = 造('div', '话', 层);
  话.setAttribute('role', 'status');
  let 话钟 = 0;
  const 说 = (句: string, 响: 响名 = '信') => { 声.响(响); 话.textContent = 句; 话.classList.add('亮'); clearTimeout(话钟); 话钟 = window.setTimeout(() => 话.classList.remove('亮'), 5200); };
  /** 牌子（底边中点在 x, y）是不是压在正亮着的那句话上：是就先隐去，等话说完 */
  const 压话 = (元: HTMLElement, x: number, y: number) => {
    if (!话.classList.contains('亮')) return false;
    const r = 话.getBoundingClientRect(), 半 = 元.offsetWidth / 2;
    return x + 半 > r.left - 6 && x - 半 < r.right + 6 && y > r.top - 6 && y - 元.offsetHeight < r.bottom + 6;
  };

  // ── 挂在世界里的牌子：铺子、客栈、其他具名公共建筑、带消息的人、栈桥 ──
  type 牌 = { 元: HTMLElement; 处: () => [number, number, number] | null; 近: number; 远: number; 做?: () => void; 距: number; 行?: { 物: string; 元: HTMLElement }[]; 指?: number; /** 带信人的 id */ 闻?: string; /** 人走远了 */ 走开?: () => void };
  const 可入类 = new Set(['tavern', 'inn', 'shipyard', 'bank', 'guild', 'harbor', 'palace', 'temple', 'warehouse', 'shop', 'market']);
  let 牌们: 牌[] = [], 忙 = true, 在屋 = false, 切幕 = false, 面前: 牌 | null = null;
  const 门 = (id: string): [number, number, number] | null => {
    const b = app.layout.buildings.find((q) => q.id === id);
    if (!b) return null;
    const x = b.x + b.w / 2, z = b.z + b.d;
    return [x, app.view.walk.heightAt(x, z + 0.6) ?? 1.5, z + 0.6];
  };
  const 找门口 = (b: { x: number; z: number; w: number; d: number; door: 'north' | 'south' | 'east' | 'west' }): [number, number, number] | null => {
    const dc = doorCell(b);
    for (const [ox, oz] of [[0, 0], [0, 1], [0, -1], [1, 0], [-1, 0]]) {
      const x = dc.x + 0.5 + ox, z = dc.z + 0.5 + oz;
      const h = app.view.walk.heightAt(x, z);
      if (h !== null) return [dc.x + 0.5, h, dc.z + 0.5];
    }
    return null;
  };
  const 买 = (物: string): { ok: boolean; 话?: string } => {
    const p = 价(物);
    if (切幕 || (忙 && !在屋)) return { ok: false };
    if (我.舱.length >= 舱位) { 说('船舱满了。', '闷'); return { ok: false, 话: '船舱满了。' }; }
    if (世.存货[我.在][物] < 1) { 说('这一季卖光了。', '闷'); return { ok: false, 话: '这一季卖光了。' }; }
    if (我.银 < p) { 说('银子不够。', '闷'); return { ok: false, 话: '银子不够。' }; }
    我.银 -= p; 世.存货[我.在][物] -= 1; 我.舱.push({ 物, 本: p }); 存(); 画舱(); 声.响('买');
    return { ok: true };
  };
  /** 没有价牌的，点一下只说说它：是什么，听说谁想要 */
  const 不卖话 = (件: 我型['舱'][number]): string => {
    if (件.托) return `${物件本体[件.物]?.话 ?? ''}没有市价，铺子里不收。`;
    const 谁 = 记得(世, 我).filter((q) => q.物 === 件.物), 这 = 谁.find((q) => q.城 === 我.在 && !在海);
    return `${件.物}。${物件本体[件.物]?.话 ?? ''}${这 ? `送到${这.门}去。` : 谁.length ? `听说${谁.map((q) => q.城).join('、')}有人想要。` : '没有价牌，得找到想要它的人。'}`;
  };
  const 卖 = (i: number): { ok: boolean; 话?: string } => {
    if (切幕 || (忙 && !在屋) || !我.舱[i]) return { ok: false };
    if (!是货(我.舱[i].物)) { const 句 = 不卖话(我.舱[i]); 说(句, 我.舱[i].托 ? '闷' : '信'); return { ok: false, 话: 句 }; }
    const [件] = 我.舱.splice(i, 1), { 物 } = 件;
    我.银 += 件价(件, 价(物)); 世.存货[我.在][物] += 1; 存(); 画舱(); 声.响('卖');
    return { ok: true };
  };

  const 指 = (q: 牌, i: number) => { q.指 = i; q.行?.forEach((行, k) => 行.元.classList.toggle('指', k === i)); };
  const 看缺 = () => { for (const q of 牌们) for (const 行 of q.行 ?? []) 行.元.classList.toggle('缺', 世.存货[我.在][行.物] < 1); };

  function 画舱(): void {
    看缺(); app.setTreeSeason((世.季 % 4) as 0 | 1 | 2 | 3);
    时地.innerHTML = `<b>${我.在}</b><span>${年份(本体, 世)}年 ${季话(世.季, 天)}</span>`;
    船舱.innerHTML = `<div class="银">${像('银')}<b>${我.银}</b></div>`;
    for (let i = 0; i < 舱位; i++) {
      const 件 = 我.舱[i], e = 造('button', 件 ? '格' : '格 空', 船舱, 件 ? 像(件.物) : '');
      if (!件) { e.disabled = true; e.setAttribute('aria-label', '空舱'); continue; }
      if (!是货(件.物)) { e.setAttribute('aria-label', `${件.物}，${件.托 ? '替人带的' : '没有价牌'}`); 造('em', '', e, 件.物); e.onclick = () => 卖(i); continue; }
      const p = 件价(件, 价(件.物));
      if (p > 件.本) e.classList.add('赚');
      e.setAttribute('aria-label', `卖掉${件.物}，${p}两`);
      造('em', '', e, `${件.物} ${p}`);
      e.onclick = () => 卖(i);
    }
  }

  function 挂牌(): void {
    for (const q of 牌们) q.元.remove();
    牌们 = []; 面前 = null;
    const 城 = 城们[我.在];
    for (const [楼, 货] of Object.entries(城.铺)) { // 一家铺子一块牌，走近或点击进屋
      const 栋 = app.layout.buildings.find((b) => b.id === 楼), 元 = 造('div', `牌 铺 有匾${匾.挡着.has(楼) ? ' 挡' : ''}${货.length > 1 ? ' 多' : ''}${货.length > 4 ? ' 很多' : ''}`, 层, `<strong>${栋?.name ?? '铺子'}<small>${楼 === 城.名产 ? '名产作坊' : 行当[铺行(货)[0]].卖}</small></strong>`), q: 牌 = { 元, 处: () => { const p = 门(楼); return p && [p[0], p[1] + 3.3, p[2]]; }, 近: 3.6, 远: 15, 做: () => void 进屋(楼), 距: 99, 行: [] };
      元.onclick = (e) => { if (!(e.target as Element).closest('button')) void 进屋(楼); }; // 店名和底下的“进入”也点得动
      货.forEach((物, i) => {
        const 行 = 造('button', '货', 元, `${像(物)}<span>${物}</span><b>${价(物)}</b>${箭(价(物) / (我.前[物] ?? 价(物))) || '<i></i>'}`);
        行.setAttribute('aria-label', `进入${栋?.name || '铺子'}，查看${物}（${价(物)}两）`);
        行.onclick = () => { 指(q, i); void 进屋(楼); };
        行.onpointerenter = () => 指(q, i);
        q.行!.push({ 物, 元: 行 });
      });
      指(q, 0); 牌们.push(q);
    }
    { const 栈名 = app.layout.buildings.find((b) => b.id === 城.栈)?.name || '客栈', 元 = 造('button', `牌 小 有匾${匾.挡着.has(城.栈) ? ' 挡' : ''}`, 层, `${像('月')}<span>${栈名}</span>`); 元.setAttribute('aria-label', `进入${栈名}`); 元.onclick = () => void 进屋(城.栈); 牌们.push({ 元, 处: () => { const p = 门(城.栈); return p && [p[0], p[1] + 3.3, p[2]]; }, 近: 3.4, 远: 10, 做: () => void 进屋(城.栈), 距: 99 }); }
    const 已挂 = new Set([...Object.keys(城.铺), 城.栈]);
    for (const b of app.layout.buildings) {
      if (!b.name || 已挂.has(b.id) || !可入类.has(b.kind)) continue;
      const 点 = 找门口(b);
      if (!点) continue;
      const 元 = 造('button', 要挂(b, 城) ? `牌 入 有匾${匾.挡着.has(b.id) ? ' 挡' : ''}` : '牌 入', 层, `<span>${b.name}</span><small>进入</small>`);
      元.setAttribute('aria-label', `进入${b.name}`);
      元.onclick = () => void 进屋(b.id);
      牌们.push({ 元, 处: () => [点[0], 点[1] + (要挂(b, 城) ? 3.3 : 2.3), 点[2]], 近: 3.8, 远: 12, 做: () => void 进屋(b.id), 距: 99 });
    }
    for (const [来, 人] of Object.entries(城.信)) {
      const 闻 = 世.听闻[我.在][来];
      if (!闻) continue;
      // 只说用得上的：那边贵的，得是这儿买得到的；这儿贵的，得是那边买得到的
      const 有用 = (k: string) => 闻.价[k] > 世.价[我.在][k] ? 摆着(我.在).includes(k) : (城们[来] ? 摆着(来).includes(k) : !本体.物[k].不远运), 可说 = 活货(本体).filter(有用);
      const [物, 差] = (可说.length ? 可说 : 活货(本体)).map((k): [string, number] => [k, 闻.价[k] / 世.价[我.在][k]]).sort((a, b) => Math.abs(Math.log(b[1])) - Math.abs(Math.log(a[1])))[0];
      const 旧 = 世.季 - 闻.季, 句 = `${来}的${物}，${差 > 1.6 ? '比这儿贵得多' : 差 > 1 ? '比这儿贵些' : 差 > 0.6 ? '比这儿便宜些' : '便宜得很'}。${旧 >= 6 ? '不过那是一年多前的事了。' : 旧 >= 3 ? '这是我动身前听说的。' : ''}`;
      const 元 = 造('div', '信', 层, `<span>${来}</span>${像(物)}${箭(差) || '<i>＝</i>'}<p>${句}</p>`);
      牌们.push({ 元, 处: () => { const a = app.view.agents.find((q) => q.id === 人); return a?.present ? [a.x, a.y + 2.5, a.z] : null; }, 近: 3.6, 远: 14, 距: 99, 闻: 人 });
    }
    const 旧 = 旧事们[我.在];
    if (旧 && app.view.agents.some((q) => q.id === 旧事人)) { // 安静角落里的人：按一下听一句，走开了再来就从头说
      let 段 = -1;
      const 元 = 造('button', '牌 旧', 层), 写 = (i: number) => { 段 = i; 元.classList.toggle('说', i >= 0); 元.innerHTML = i < 0 ? `<span>${旧.谁}</span><small>听一听</small>` : `<p>${旧.话[i]}</p><small>${i < 旧.话.length - 1 ? '接着听' : '点点头，走开'}</small>`; };
      const 听下去 = () => { 写(段 + 1 < 旧.话.length ? 段 + 1 : -1); if (段 >= 0) 声.响('信'); };
      写(-1); 元.onclick = 听下去;
      牌们.push({ 元, 处: () => { const a = app.view.agents.find((q) => q.id === 旧事人); return a?.present ? [a.x, a.y + 2.5, a.z] : null; }, 近: 3.4, 远: 11, 距: 99, 做: 听下去, 走开: () => { if (段 >= 0) 写(-1); } });
    }
    const 泊 = app.layout.spots.find((s) => s.kind === 'berth') as { x: number; z: number } | undefined, 下一程 = 我.往 ? 找程(我.在, 我.往, (名) => 本体.路[名].连着.includes(我.在) && 世.事.some((事) => 事.处 === 名 && !!本体.事[事.类].阻断))?.[0]?.到 /* 和海图同一个走法：眼前打仗的路绕开 */ : undefined;
    if (泊) {
      const 元 = 造('div', '渡', 层), 去处 = Object.entries(本体.路).filter(([, 路]) => 路.连着.includes(我.在)).map(([名, 路]) => ({ 名, 路, 到: 路.连着.find((d) => d !== 我.在)! })).filter((q) => 城们[q.到] && q.路.走 === '海' && !q.路.不搭客);
      if (去处.length > 3) 元.classList.add('多');
      for (const { 名, 路, 到 } of 去处) {
        const 断 = 世.事.some((事) => 事.处 === 名 && 本体.事[事.类].阻断), e = 造('button', 断 ? '断' : 到 === 下一程 ? '旗' : '', 元, `${像(城.外港?.牲口 ?? '船')}<b>${到 === 下一程 ? '⚑ ' : ''}${到}</b><small>${断 ? '在打仗' : '●'.repeat(路.几季)}</small>`);
        e.setAttribute('aria-label', 断 ? `${到}，在打仗，去不了` : `去${到}，走${路.几季}季`);
        e.disabled = 断;
        e.onclick = () => void 出海(到, 路.几季);
      }
      { const e = 造('button', '自由', 元, `${像('地图册')}<b>自由出海</b>`); e.setAttribute('aria-label', '自由出海，自己掌舵'); e.onclick = () => void 自由出海(); }
      if (!城.外港) /* 船停在外港的城，人够不着船 */ { const e = 造('button', '舱', 元, `${像('船')}<b>船长室</b>`); e.setAttribute('aria-label', '上船，进船长室'); e.onclick = () => void 进舱(); }
      牌们.push({ 元, 处: () => [泊.x + 0.5, (app.view.walk.heightAt(泊.x + 0.5, 泊.z + 0.5) ?? 1) + 1.7, 泊.z + 0.5], 近: 2.1, 远: 13, 距: 99 });
    }
  }

  const 事话 = (前事: Set<string>): string | null => {
    for (const 事 of 世.事) {
      if (前事.has(`${事.类}|${事.处}`)) continue;
      const 定 = 本体.事[事.类], 路 = 本体.路[事.处], 那头 = 路?.连着.find((d) => d !== 我.在);
      if (事.处 === 我.在) return 定.毁存货 ? '昨夜仓房起了火，存货烧掉大半。' : 定.减口 ? '城里闹起了瘟疫。' : 定.减产 ? '天一直不下雨，田里没有收成。' : null;
      if (路?.连着.includes(我.在)) return 路.走 === '海' ? `往${那头}的海上打起来了，船过不去。` : `往${那头}的路上打起来了，商队过不去。`;
    }
    return null;
  };
  function 过季(n: number): string | null {
    let 句: string | null = null;
    for (let i = 0; i < n; i++) {
      for (const 物 of 活货(本体)) 我.前[物] = 价(物);
      const 前事 = new Set(世.事.map((事) => `${事.类}|${事.处}`));
      过一季(本体, 世);
      句 = 事话(前事) ?? 句;
    }
    return 染话() ?? 句;
  }
  /** 龙涎香同舱走了一程，染了谁 */
  const 染话 = (): string | null => { const 染 = 串味(我.舱); return 染.length ? `${染.join('和')}串了龙涎香的味，卖不上价了。` : null; };
  const 涨落话 = (旧: Record<string, number> | undefined): string | null => {
    if (!旧) return null;
    const [物, 比] = 摆着(我.在).map((k): [string, number] => [k, 价(k) / (旧[k] ?? 价(k))]).sort((a, b) => Math.abs(Math.log(b[1])) - Math.abs(Math.log(a[1])))[0];
    return 比 > 1.7 ? `你走的这阵子，${物}贵了快一倍。` : 比 > 1.2 ? `你走的这阵子，${物}涨了价。` : 比 < 0.6 ? `你走的这阵子，${物}便宜了一半。` : 比 < 0.83 ? `你走的这阵子，${物}跌了价。` : null;
  };

  const 定时 = (i: number, 立刻 = false) => { 刻 = i; 走过 = 0; app.view.lighting.setTime(时辰[i].名, 立刻, 时辰[i].变 / 快); };
  /** 天亮了：过了一天；攒满三天就换季 */
  const 过天 = (): string | null => { 天 = (天 + 1) % 季有几天; if (天) return null; 声.响('季'); return 过季(1); };
  const 合幕 = async (句: string, 速 = false) => {
    切幕 = true; 忙 = true; input.stick = null; input.enabled = false;
    幕.classList.toggle('速', 速);
    幕.innerHTML = `<p>${句}</p>`; 幕.classList.remove('开');
    await 等(速 ? 250 : Math.max(900, 句.length * 85));
  };
  async function 落幕(句: string, 其间: () => Promise<string | null | void> | string | null | void, 速 = false): Promise<void> {
    await 合幕(句, 速);
    let 后话: string | null = null;
    try {
      后话 = (await 其间()) ?? null;
      await 等(速 ? 180 : 900);
      挂牌(); 画舱(); 存();
    } catch (e) { // 出了岔子也要把幕拉开，不能把人关在黑屏里
      console.error(e); 后话 = '风向不对，这一趟没走成。';
    } finally {
      幕.classList.add('开');
      切幕 = false;
      input.enabled = !在屋;
      忙 = 在屋;
    }
    if (后话 && !在屋) setTimeout(() => 说(后话!), 900);
  }
  const 歇 = () => (忙 || 切幕) ? undefined : 落幕('住了一季。', () => { const 句 = 过季(1); 定时(1, true); return 句; });
  const 室内 = new 室内层({
    本体, 世, 我,
    价: (城, 物) => 标价(本体, 世.价[城][物]),
    仓位: 舱位,
    年季文: () => `${年份(本体, 世)}年 ${季话(世.季, 天)}`,
    买, 卖,
    扣银: (两) => { if (我.银 < 两) return false; 我.银 -= 两; return true; },
    办事: (键) => { const 前 = 我.舱.length, 复 = 办事(键, { 我, 世, 季: 世.季, 仓位: 舱位 }); if (!复) return null; if (我.舱.length !== 前) 声.响(我.舱.length > 前 ? '买' : '卖'); 画舱(); 穿(); 存(); return 复; },
    歇一季: async () => {
      let 句: string | null = null;
      声.响('季'); await 合幕('住了一季。');
      try { 句 = 过季(1); 定时(1, true); 挂牌(); 画舱(); 存(); await 等(600); }
      finally { 幕.classList.add('开'); 切幕 = false; }
      return 句;
    },
    可坐: () => 可坐(刻).map((到) => { const q = 坐到(刻, 天, 到); return { 到: 时辰[到].名, 题: `坐到${到 === 刻 ? '明天这时候' : 时辰[到].叫}`, 注: q.换季 ? `明天，入${'春夏秋冬'[(世.季 + 1) % 4]}了` : q.隔天 ? '明天' : '今天' }; }),
    消磨: async (名) => {
      const 到 = 时辰.findIndex((q) => q.名 === 名);
      let 句: string | null = null;
      声.响('更'); await 合幕(时辰[到].坐);
      try { if (坐到(刻, 天, 到).隔天) 句 = 过天(); 定时(到, true); 挂牌(); 画舱(); 存(); await 等(600); }
      finally { 幕.classList.add('开'); 切幕 = false; }
      return 句;
    },
    落幕,
    进屋态: (开) => { 在屋 = 开; 声.挪(开 ? document.querySelector<HTMLElement>('.室顶右') : null); if (!开) { 屋 = null; 声.响('门'); } 层.classList.toggle('室内', 开); if (开) 话.classList.remove('亮'); },
    画舱, 存,
  });
  const 进屋 = async (楼id: string): Promise<void> => {
    if (在屋 || 切幕) return;
    const b = app.layout.buildings.find((q) => q.id === 楼id);
    if (!b) return;
    声.响('门'); 屋 = 屋处(b.id === 城们[我.在].栈 ? 'inn' : b.kind);
    await 室内.进入(我.在, { id: b.id, kind: b.id === 城们[我.在].栈 ? 'inn' : b.kind, name: b.name ?? '', style: b.style }, app.layout.style, 城们[我.在].铺[b.id] ?? [], 时辰[刻].名); // 加的斯的客栈开在酒馆里，也要能住下
  };
  // ── 出海：真的开过去。海图第一次用到时才装进来 ──
  let 海: { 图: 大海图; 世界: World; 航行: typeof 航行; 拦路: typeof 拦路; 天: 天候; 册: 见闻册; 港们: { 港: string; 点: { x: number; z: number } }[] } | null = null, 航程: 航行 | null = null, 拦着: 拦路 | null = null, 靠着 = false;
  const 备海 = async () => {
    if (海) return 海;
    const [a, b, c, d, e, { loadBrowserWorld }, f] = await Promise.all([import('./命运/海图/海图'), import('./命运/海图/航行'), import('./命运/海图/天候'), import('./命运/海图/见闻'), import('./命运/海图/小城'), import('./world/browser'), import('./命运/海图/拦路')]);
    const 世界 = await loadBrowserWorld(new URL('world/', new URL(import.meta.env.BASE_URL, location.href)));
    return (海 = { 图: new a.大海图(app.art, app.renderer, app.post, '福船'), 世界, 航行: b.航行, 拦路: f.拦路, 天: new c.天候(世界, 本体.天气, 我.天种!), 册: new d.见闻册(世界, 我.天种!), 港们: Object.values(城们).map((q) => ({ 港: q.港, 点: e.泊水(世界, q.港) })) });
  };
  const 港城 = (港: string) => Object.keys(城们).find((名) => 城们[名].港 === 港)!;
  /** 从这座城过去，照商路最快也要几季：自己开也不能更快做成买卖 */
  const 最少季 = (到: string, 远: number) => 到 === 我.在 ? 0 : 找程(我.在, 到)?.reduce((n, q) => n + 本体.路[q.路].几季, 0) ?? Math.max(1, Math.round(远 / 226));
  const 封港 = (到: string) => 到 !== 我.在 && 世.事.some((事) => { const 路 = 本体.路[事.处]; return !!路 && 本体.事[事.类].阻断 && 路.走 === '海' && 路.连着.includes(我.在) && 路.连着.includes(到); });
  const 海清 = new 清晰度(devicePixelRatio || 1); // 海图照屏幕原生精度画，慢了自己降
  let 缩海: ((倍: number) => void) | null = null, 停船: (() => void) | null = null; const 触屏 = matchMedia('(pointer: coarse)').matches;
  /** 在海上，一直到进了哪座港。商：照商路走，说好几季就是几季；没有就是自由航行（我.海 里有上回开到哪儿，接着开） */
  async function 过海(商: { 到: string; n: number } | null): Promise<string> {
    const { 图: 海图, 世界, 航行: 造航, 拦路: 造拦, 天: 天候们, 册, 港们 } = await 备海(), 起 = 我.海?.起 ?? 世.季, 点们 = new Map(港们.map((q) => [q.港, q.点])), 出 = 点们.get(城们[我.在].港)!;
    const 续 = 我.海, 单: 航单 = 续 ? { 处: { x: 续.处[0], z: 续.处[1] }, 航: 续.航, T: 续.T, 时: 续.时, 到: 续.到 ? { 点: { x: 续.到.点[0], z: 续.到.点[1] }, 港: 续.到.港 } : null, 帆: 续.帆 } : { 处: 出, T: 世.季 + 天 / 季有几天, 到: 商 && { 点: 点们.get(城们[商.到].港)!, 港: 城们[商.到].港 }, 几季: 商?.n };
    let 显季 = Math.floor(单.T), 商着 = !!商, 天文 = '', 该问 = false;
    const 写时地 = () => { 海图.设季(显季); 时地.innerHTML = `<b>海上</b><span>${年份(本体, { ...世, 季: 显季 })}年 ${'春夏秋冬'[显季 % 4]}</span><span class="天">${天文}</span>`; };
    const 记住 = () => { if (商着) return; 我.海 = { 处: [+程.处.x.toFixed(2), +程.处.z.toFixed(2)], 航: 程.航, T: 程.T, 时: 程.时, 帆: +程.帆.toFixed(2), 起, ...(程.终 ? { 到: { 点: [程.终.点.x, 程.终.点.z] as [number, number], 港: 程.终.港 } } : {}) }; 存(); };
    const 经纬 = (p: { x: number; z: number }): [number, number] => [+((((p.x / 8) % 360) + 360) % 360 - 180).toFixed(2), +(90 - p.z / 8).toFixed(2)], 见 = (我.见 ??= {});
    const 用掉 = (id: string) => { const 旧 = 我.用 ?? []; 我.用 = [...旧.filter((q) => q.startsWith('沉')), ...旧.filter((q) => !q.startsWith('沉')).slice(-40), id]; };
    const 程: 航行 = new 造航(海图, 世界, 天候们, 册, 港们, 单, {
      说, 换季: (季) => { 该问 = true; 显季 = 季; if (!商着) 欠季 = Math.max(欠季, 季); 写时地(); },
      丢货: () => { const 件 = 浪卷(我.舱, Math.random()); 画舱(); 写时地(); return 件?.物 ?? null; },
      用过: (id) => !!我.用?.includes(id) && !还有剑(我, id), 压浪: () => 压得住浪(我), 不偏: () => 不偏航(我),
      见: (q) => {
        if (q.种 === '岛' || q.种 === '沉船') { const 头 = !(q.id in 见); 见[q.id] = 经纬(q); delete 见[`听:${q.id}`]; if (头) { 说(q.种 === '岛' ? `前头有座岛。${q.名}。` : 初见.沉船); return; } }
        if (q.种 !== '岛' && !(`初:${q.种}` in 见)) { 见[`初:${q.种}`] = 经纬(q); 说(初见[q.种]); }
      },
    });
    海清.歇(); 海图.望 = 1; 海图.缩(我.望 ?? 1); await 海图.备好([单.处.x / 8 - 180, 90 - 单.处.z / 8]);
    const 名牌 = [...Object.entries(城们).map(([名, c]) => ({ id: c.港, 名, 元: 造('div', '城名', 层, `<b>${c.外港?.名 ?? 名}</b><i>▲</i>`) })), ...Object.entries(岛们).map(([id, q]) => ({ id: `岛:${id}`, 名: q.名, 元: 造('div', '城名 岛', 层, `<b>${q.名}</b><i>▲</i>`) })), { id: '', 名: '', 元: 造('div', '城名', 层, '<b>⚑</b><i>▲</i>') }];
    const 催 = 造('button', '催', 层, '▸▸'), 泊钮 = 造('button', '泊钮', 层), 舱钮 = 造('button', '泊钮 舱钮', 层, '船长室'), 手边 = 造('div', '手边', 层); 舱钮.onclick = () => { 舱钮.blur(); void 进舱(); }; 催.setAttribute('aria-label', '按住，走快些');
    const 望钮 = 造('div', '望钮', 层), 缩 = (倍: number) => { if (地图.开着 || 靠着) return; 海图.缩(倍); 我.望 = +海图.望.toFixed(2); }, 旧滚 = input.wheelHandler; input.wheelHandler = (dy) => 缩(Math.exp(dy * 0.0012)); 缩海 = 缩;
    for (const [字, 名, 倍] of [['＋', '放大', 0.8], ['－', '缩小', 1.25]] as const) { const b = 造('button', '', 望钮, 字); b.setAttribute('aria-label', 名); b.onclick = () => { b.blur(); 缩(倍); }; }
    const 键 = (e: KeyboardEvent) => { if (e.type === 'keydown' && !e.metaKey && !e.ctrlKey && /^(Equal|Minus|NumpadAdd|NumpadSubtract)$/.test(e.code)) 缩(/Equal|Add/.test(e.code) ? 0.9 : 1.11); else if (e.code === 'Space') { 程.催 = e.type === 'keydown' && !靠着; if (!靠着) e.preventDefault(); } else if (e.code === 'Enter' && e.type === 'keydown' && !e.repeat && !地图.开着 && !靠着) { e.preventDefault(); 手边.querySelector('button')?.click(); } };
    催.onpointerdown = (e) => { 催.setPointerCapture(e.pointerId); 程.催 = true; }; 催.onpointerup = 催.onpointercancel = () => { 程.催 = false; };
    泊钮.onclick = () => { 泊钮.blur(); if (程.几季) { 程.转自由(); 说('不照航线走了。去哪儿，由你。'); } else if (程.泊着) 程.泊着 = false; else { 程.去(null); 程.泊着 = true; } };
    addEventListener('keydown', 键); addEventListener('keyup', 键);
    if (续) 结到(Math.floor(续.T)); // 小的那份存档里，世界还停在出港那一季
    if (!商着) { 存(); 在海 = true; 记住(); }
    let 抵 = '', 存钟 = 0, 字钟 = 0, 手边是 = '';
    /** 船满时碰见龙涎香，扔哪一箱：眼下最不值钱的那箱货。舱里没有一箱是货就没得扔 */
    const 该扔 = (q: 海物) => (q.种 === '龙涎' && 我.舱.length >= 舱位 ? 最贱(我.舱, 价) : null);
    /** 海上、岛上碰见的事：东西和银子只在轶闻里动，这里把画面跟上 */
    const 手 = () => ({ 我, 世, 季: Math.floor(程.T), 仓位: 舱位 });
    const 海上办 = (键: string): 答复 => { const 前 = 我.舱.length, 复 = 办事(键, 手()) ?? { 答: '没有回应。' }; if (复.住) 程.住(复.住); 声.响(我.舱.length > 前 || 复.得 ? '买' : '卖'); 上秤(); return 复; };
    /** 弹出一句话，等人看完 */
    const 念 = async (名: string, 复: 答复) => { const { 喊话 } = await import('./命运/单挑/喊话'); await 喊话(层, { 名 }, [复.答], [复.得 ? { 键: '好', 字: `收下${复.得}`, 图: 复.得 } : { 键: '好', 字: '好' }]); };
    const 路上 = async () => {
      const 问 = 路上事(手()); if (!问) return; if (程.天气.雨 > 0.3) { 说('下雨了。水手们把桶全搬上甲板接水。'); return; }
      歇手(); try { const { 喊话 } = await import('./命运/单挑/喊话'), 选 = await 喊话(层, { 名: '船老大' }, [问.句], 问.选.map((q) => ({ 键: q.办, 字: q.字 }))); await 念('船老大', 海上办(选)); } catch (e) { console.error(e); } finally { 动身(); }
    };
    const 捞 = (q: 海物) => {
      const 剑 = q.种 === '沉船' ? 水下事(q.id, 手()) : null; if (剑) { 声.响('买'); 上秤(); 歇手(); void 念(q.名 ?? '沉船', 剑).finally(动身); return; }
      let { 话: 句, 有 } = 册.捞(q.id); const 扔 = 该扔(q); if (有 === 0 && 不空手(我)) ({ 话: 句, 有 } = 多潜一会儿(q.id)); if (扔) 我.舱.splice(我.舱.indexOf(扔), 1);
      if (typeof 有 === 'string' && 我.舱.length >= 舱位) { 说(是货(有) ? `${q.名 ? `${q.名}。` : ''}${句}有一箱${有}，可船舱满了。` : `是${有}！可船舱满了，一样也扔不得。`, '闷'); return; }
      用掉(q.id); 手边是 = ''; if (typeof 有 === 'string') 我.舱.push({ 物: 有, 本: 0 }); else 我.银 += 有;
      画舱(); 写时地(); 记住(); 说(`${q.名 ? `${q.名}。` : ''}${句}${typeof 有 === 'string' ? (是货(有) ? `捞上来一箱${有}。` : '') : 有 ? `数了数，值${有}两。` : ''}`, 有 ? '买' : '闷');
    };
    停船 = () => { 程.舵 = null; 程.转 = 程.加 = 0; 程.催 = false; };
    const 上岛 = async (q: 海物) => {
      const id = q.id.slice(2), 岛 = 岛们[id], 换 = (我.岛换 ??= {}), 季 = () => Math.floor(程.T);
      靠着 = true; 程.舵 = null; 程.转 = 程.加 = 0; 程.催 = false; 程.速 = 0; input.stick = null; input.enabled = false; 声.响('门');
      try {
        await 靠岸(层, 岛, {
          第几句: 季(), 舱里: (物) => 我.舱.some((件) => 件.物 === 物), 换过: (i) => 换[`${id}:${i}`] === 季(),
          换: (i) => { const [给, 得] = 岛.换![i], k = 我.舱.findIndex((件) => 件.物 === 给); if (k < 0) return; const [旧] = 我.舱.splice(k, 1, { 物: 得, 本: 0 }); 我.舱[k].本 = 旧.本; 换[`${id}:${i}`] = 季(); 声.响('买'); 画舱(); 写时地(); 记住(); },
          听过: 换[`${id}:听`] === 季(),
          打听: () => {
            换[`${id}:听`] = 季(); const 那 = 册.打听(程.处, (k) => k in 见 || `听:${k}` in 见); if (!那) return null; 见[`听:${那.id}`] = 经纬(那); 记住();
            const dx = 差经(那.x - 程.处.x), dz = 那.z - 程.处.z, 向 = ['北', '东北', '东', '东南', '南', '西南', '西', '西北'][Math.round((Math.atan2(dx, -dz) / (Math.PI * 2)) * 8 + 8) % 8];
            return `往${向}去，${那.种 === '岛' ? `有座岛叫${那.名}` : `听说沉着一条船，${那.名}`}。给你标在海图上了。`;
          },
          风暴里: 程.天气.深 > 0.05, 等风: () => 程.等风(),
          岛上: () => { const 们 = 岛上事({ 岛: id, 季: 季(), 我, 世 }); return { 景: 们.flatMap((k) => k.景 ?? []), 露面: 们.find((k) => k.露面)?.露面, 项: 们.flatMap((k) => k.话题).map((t) => ({ 题: t.题, 签: t.签, 露面: t.露面, 做: () => (t.办 ? 海上办(t.办) : { 答: t.答 }) })) }; },
        });
      } finally { 靠着 = false; input.enabled = true; 手边是 = ''; }
    };
    // ── 没挂旗的船：躲得开就躲，躲不开就说话、交货、亮旗，或者拔剑 ──
    const 上秤 = () => { 画舱(); 穿(); 写时地(); 记住(); }, 歇手 = () => { 靠着 = true; 话.classList.remove('亮'); 停船?.(); 程.速 = 0; input.stick = null; input.enabled = false; }, 动身 = () => { 拦.散(); 靠着 = false; input.stick = null; input.enabled = true; 手边是 = ''; };
    const 拦下 = async (人: 船长型) => {
      歇手(); 声.响('门');
      try {
        const { 喊话 } = await import('./命运/单挑/喊话'), 要 = 要什么(我, 价), 旗 = 有旗(我, 人), 季 = Math.floor(程.T), 好 = [{ 键: '好', 字: '好' }];
        const 选 = await 喊话(层, 人, 要 ? [人.话.拦] : [人.话.拦, 太穷话(人)], [要 ? ('物' in 要 ? { 键: '交', 字: `交出一箱${要.物}`, 图: 要.物 } : { 键: '交', 字: `给他${要.银}两银子` }) : { 键: '走', 字: '开船' }, ...(旗 ? [{ 键: '旗', 字: `亮出${旗}的旗` }] : []), { 键: '打', 字: '拔剑', 红: true }]);
        遇过(我, 季);
        if (选 === '交') { 交货(我, 季, 价); 声.响('卖'); 上秤(); await 喊话(层, 人, [人.话.交], 好); }
        else if (选 === '旗') { 声.响('旗'); await 喊话(层, 人, [让路话(人, 旗!)], 好); }
        else if (选 === '打') { const 果 = await 打一架(人), 账 = 果 === '赢' ? 赢账(我, 人, Math.random(), 价) : 果 ? 输账(我, 人, 果 === '输', 价) : ''; 上秤(); if (账) await 喊话(层, 人, [账], 好); }
        记住();
      } catch (e) { console.error(e); } finally { 动身(); }
    };
    const 再比 = async (人: 船长型) => { 歇手(); try { await 打一架(人, '友'); 记住(); } finally { 动身(); } };
    const 拦: 拦路 = new 造拦(海图, 世界, 程, {
      挑: () => 该遇(我, Math.floor(程.T), ...经纬(程.处)), 熟: (人) => 赢过(我, 人.名) > 0 || 有人认得(我),
      来了: (人, 熟) => { 遇过(我, Math.floor(程.T)); if (!熟) void import('./命运/单挑/喊话').then((m) => m.备像(人)).catch(() => {}); 说(熟 ? (赢过(我, 人.名) > 0 ? '前头那条船朝你打旗号，是认得的人。' : '前头有条船没挂旗，直冲过来，看清了你腰里的铳，帆又落下了一半。') : '前头有条船没挂旗，直冲着这边来。\n不想碰上，就转舵躲开。', '亮下'); },
      追上: (人) => void 拦下(人), 甩开: () => 说('那条船追了一阵，越落越远，掉头走了。'),
      招呼: (人) => {
        if (赢过(我, 人.名) <= 0) { 说('“寒鸦？霍金斯的船？”那人把帆转开了。“过去，过去。”'); 记住(); 拦.散(); return; } // 只是认得这支铳，不熟
        let 那话 = ''; const 那 = 册.打听(程.处, (k) => k in 见 || `听:${k}` in 见); if (那 && 那.种 === '沉船' && Math.hypot(差经(那.x - 程.处.x), 那.z - 程.处.z) < 420) { 见[`听:${那.id}`] = 经纬(那); 那话 = `\n他还说起一条沉船，${那.名}，给你标在海图上了。`; }
        说(人.话.熟 + 那话); 记住();
      },
    });
    const 拦牌 = 造('div', '城名 拦', 层, '<b></b><i>▲</i>');
    try {
      app.setDprOverride(海清.值);
      await new Promise<void>((成, 败) => {
        const 进港 = (名: string) => { 慢结(Infinity); if (封港(名)) { 说(`${名}外头在打仗，港口封着，进不去。`, '闷'); return false; } 抵 = 名; 成(); return true; };
        const 看手边 = () => {
          const q = 程.近物, 港 = 程.几季 ? null : 程.近港, 友 = 拦.旁边, 是 = `${友?.名 ?? ''}${港 ?? ''}|${q && !(q.种 === '鱼群' && (我.鱼 ?? 0) >= 3) ? q.id : ''}`; if (是 === 手边是) return; 手边是 = 是; 手边.replaceChildren();
          if (港) { const 名 = 港城(港), b = 造('button', '', 手边, `进港 · ${城们[名].外港?.名 ?? 名}`); b.onclick = () => { b.blur(); 进港(名); }; }
          if (友) { const b = 造('button', '', 手边, `和${友.名}比一场`); b.onclick = () => { b.blur(); void 再比(友); }; }
          if (!q || 是.endsWith('|')) return;
          const 扔 = 该扔(q), b = 造('button', '', 手边, q.种 === '岛' ? `靠岸 · ${q.名}` : q.种 === '鱼群' ? '撒网' : q.种 === '货箱' || q.种 === '龙涎' ? (扔 ? `扔下一箱${扔.物}，捞上来` : '捞上来') : '下水看看');
          b.onclick = () => { b.blur(); if (q.种 === '岛') void 上岛(q); else if (q.种 === '鱼群') { 我.鱼 = (我.鱼 ?? 0) + 1; 用掉(q.id); 手边是 = ''; 记住(); 说(我.鱼 >= 3 ? '又是一网。舱面上堆不下了，到港卖掉。' : '一网上来，沉甸甸的。到港能换几两银子。', '买'); } else 捞(q); };
        };
        let 变了 = false; app.onResize = () => { 变了 = true; };
        app.externalTick = (dt) => {
          try {
            if (抵) return;
            声.环境(海声(程.速, 海图.风.k, 海图.深), 0, 地图.开着 ? 0.45 : 1); 声.配([]);
            if (地图.开着 || 靠着) { if (变了) { 变了 = false; 程.重画(); } return; } // 看图、上岸的时候船停着；窗口一变画布就空了，补画一帧
            变了 = false;
            const a = input.axis(), 按 = a === input.stick; 程.舵 = 按 ? a : null; 程.转 = 按 ? 0 : a.x; 程.加 = 按 ? 0 : a.y; // 按住海面朝那边开；键盘是上加速、下减速、左右转舵
            const 清 = document.hasFocus() ? 海清.记(dt) : null; if (清) app.setDprOverride(清);
            { // 怀里揣着香灰袋，风暴夜里桅尖就亮起蓝火
              const 亮 = 有蓝火(我) && 程.夜 > 0.5 && 程.天气.深 > (海图.蓝火 ? 0.25 : 0.35); if (亮 && !('初:桅火' in 见)) { 见['初:桅火'] = 经纬(程.处); 说('桅尖上蹿出一团蓝火。老水手跪下了：是妈祖点的灯。'); } 海图.蓝火 = 亮;
              if (不偏航(我) && 程.天气.深 > 0.35 && !('初:星盘' in 见)) { 见['初:星盘'] = 经纬(程.处); 说('风把船往一边推。你照着星盘压住舵，船没有偏。'); }
            }
            程.走(dt); 拦.走(dt); if (靠着) return;
            if (该问 && !拦.追着 && !抵) { 该问 = false; void 路上(); if (靠着) return; }
            慢结(2.5);
            if (商着 && !程.几季) { 商着 = false; 存(); 在海 = true; 欠季 = Math.floor(程.T); 记住(); } // 离开了商路：过掉的日子算数，往后照实走
            if ((存钟 += dt) > 4) { 存钟 = 0; 记住(); }
            if ((字钟 -= dt) <= 0) { 字钟 = 0.5; const 新 = 天话(程.天气); if (新 !== 天文) { 天文 = 新; 写时地(); } }
            const 泊字 = 程.几季 ? '离开航线' : 程.泊着 ? '起锚' : '下锚'; if (泊钮.textContent !== 泊字) 泊钮.textContent = 泊字;
            看手边();
            const 终 = 程.终;
            for (const q of 名牌) {
              const 旗 = !q.id, 去 = 旗 ? !!终 && !终.港 : 终?.港 === q.id;
              if (q.id.startsWith('岛') && !(q.id in 见)) { q.元.classList.remove('见'); continue; }
              const w = 旗 ? (终 && !终.港 ? { ...海图.到景(经纬(终.点)), y: 0.6 } : null) : 海图.城在(q.id), s = w && 海图.投(w.x, w.y + (q.id.startsWith('岛') ? 0.8 : 0), w.z); // 岛上房子矮，牌子抬高些
              q.元.classList.toggle('去', 去); q.元.classList.toggle('见', !!s?.见 || 去); q.元.classList.toggle('远', !s?.见);
              if (s?.见) {
                const x = Math.max(60, Math.min(innerWidth - 60, s.x)), y = Math.min(船舱.offsetTop - 8, Math.max(40, s.y));
                q.元.classList.toggle('避', 压话(q.元, x, y));
                q.元.style.transform = `translate(${Math.round(x)}px,${Math.round(y)}px) translate(-50%,-100%)`;
              } else q.元.classList.remove('避');
              if (!s?.见 && 去) { // 目的地还在画外：在画边上指个方向
                const g = 终!.点, 角 = Math.atan2(差经(g.x - 程.处.x), 程.处.z - g.z), k = Math.min((innerWidth / 2 - 74) / Math.max(1e-3, Math.abs(Math.sin(角))), (innerHeight / 2 - 92) / Math.max(1e-3, Math.abs(Math.cos(角))));
                q.元.style.transform = `translate(${Math.round(innerWidth / 2 + Math.sin(角) * k)}px,${Math.round(innerHeight / 2 - Math.cos(角) * k)}px) translate(-50%,-50%)`;
                (q.元.lastElementChild as HTMLElement).style.transform = `rotate(${角}rad)`;
              }
            }
            { // 那条船头上的牌子；还在画外就在画边上指个方向
              const w = 拦.在, s = w && 海图.投(w.x, 1.3, w.z), b = 拦牌.firstElementChild!; 拦牌.classList.toggle('见', !!w); 拦牌.classList.toggle('去', 拦.追着); 拦牌.classList.toggle('远', !!s && !s.见);
              if (w && s) {
                const 名 = 拦.人 && 赢过(我, 拦.人.名) > 0 ? w.名 : '没挂旗的船'; if (b.textContent !== 名) b.textContent = 名;
                const 角 = Math.atan2(差经(w.点.x - 程.处.x), 程.处.z - w.点.z), 旁 = Math.min(150, innerWidth * 0.22), k = Math.min((innerWidth / 2 - 旁) / Math.max(1e-3, Math.abs(Math.sin(角))), (innerHeight / 2 - 110) / Math.max(1e-3, Math.abs(Math.cos(角))));
                拦牌.style.transform = s.见 ? `translate(${Math.round(Math.max(旁, Math.min(innerWidth - 旁, s.x)))}px,${Math.round(Math.max(44, s.y))}px) translate(-50%,-100%)` : `translate(${Math.round(innerWidth / 2 + Math.sin(角) * k)}px,${Math.round(innerHeight / 2 - Math.cos(角) * k)}px) translate(-50%,-50%)`;
                (拦牌.lastElementChild as HTMLElement).style.transform = `rotate(${角}rad)`;
              }
            }
            if (程.到了) { const 名 = 港城(程.到了); 程.到了 = null; if (商着) { 抵 = 名; 成(); } else if (!进港(名)) { 程.去(null); 程.泊着 = true; } }
          } catch (e) { 败(e as Error); }
        };
        航程 = 程; 拦着 = 拦; 层.classList.add('海上'); 写时地(); input.enabled = true; 幕.classList.add('开');
        if (商 && !我.会航) { 我.会航 = true; setTimeout(() => 说(触屏 ? '船自己认得路。\n按住海面，就由你掌舵。' : '船自己认得路。\n想自己来：↑加速，↓减速，←→转舵。'), 1500); }
        if (!商 && !我.会游) { 我.会游 = true; setTimeout(() => 说(触屏 ? '按住海面掌舵，松手船就一直往前开。\n想去远处，摊开地图点一下。' : '↑加速，↓减速、停船，←→转舵。\n想去远处，摊开地图点一下。'), 1500); }
      });
      // 结账：商路说好几季就是几季；自己开的照实算，但到别的城不会比商路快
      const 前季 = Math.floor(程.T), 原天 = 天; 结到(商着 ? 起 + 商!.n : Math.max(前季, 起 + 最少季(抵, Math.hypot(差经(程.处.x - 出.x), 程.处.z - 出.z))));
      if (商着) 天 = 原天; else if (世.季 === 前季) 天 = Math.min(季有几天 - 1, Math.floor((程.T - 前季) * 季有几天 + 1e-6));
      const 外 = 城们[抵].外港; await 合幕(外 ? `${外.名}到了。${外.进城}` : `${抵}到了。`);
      return 抵;
    } finally {
      在海 = false; 慢结(Infinity); app.externalTick = null; app.onResize = null; app.setDprOverride(null); 航程 = null; 靠着 = false; input.stick = null; 层.classList.remove('海上'); 话.classList.remove('亮');
      for (const q of 名牌) q.元.remove(); 催.remove(); 望钮.remove(); input.wheelHandler = 旧滚; 缩海 = null; 停船 = null; 泊钮.remove(); 舱钮.remove(); 手边.remove(); 拦.收(); 拦着 = null; 拦牌.remove(); 层.querySelector('.岸外')?.remove(); 层.querySelector('.喊话')?.remove(); removeEventListener('keydown', 键); removeEventListener('keyup', 键);
    }
  }
  const 启程话 = (到: string) => 城们[我.在].外港?.出城 ?? `开船，往${到}。`;
  const 远行 = async (商: { 到: string; n: number } | null): Promise<string | null> => {
    let 到: string;
    try { 到 = await 过海(商); } catch (e) { // 海图开不出来，商路也照样能到；自己开的退回港里
      console.error(e); if (商 && !我.海) { 到 = 商.到; await 合幕(启程话(到)); 结到(世.季 + 商.n); } else { 到 = 我.在; await 合幕('风向不对，船退回了港里。'); }
    }
    delete 我.海; const 鱼银 = (我.鱼 ?? 0) * (3 + (世.季 % 2)); 我.银 += 鱼银; delete 我.鱼;
    我.在 = 到; 旗店 = null; if (我.往 === 到) delete 我.往; await app.loadPort(城们[到].港); 定时(1, true); 匾.挂(城们[到]);
    const 旧 = 我.记[到];
    我.前 = 旧 ? { ...旧 } : Object.fromEntries(活货(本体).map((k) => [k, 价(k)])); // 箭头跟你上次来时比
    return (鱼银 ? `鲜鱼一上岸就抢光了，卖了${鱼银}两。` : '') + (染话() ?? 涨落话(旧) ?? 事话(new Set()) ?? '') || null;
  };
  const 记价 = () => { 我.记[我.在] = Object.fromEntries(活货(本体).map((k) => [k, 价(k)])); };
  const 出海 = (到: string, n: number) => 忙 ? undefined : 落幕(启程话(到), () => {
    存(); // 照商路走时在海上刷新，就还在出发的码头
    记价(); return 远行({ 到, n });
  });
  const 自由出海 = () => 忙 ? undefined : 落幕(城们[我.在].外港?.出城 ?? '解缆，出海。', () => { 记价(); return 远行(null); });

  // ── 地图：城里的和海上的。看图时世界停住 ──
  let 旗店: string | null = null, 路图: { 布局: unknown; 步: 步路 } | null = null, 指处: [number, number] | null = null, 指钟 = 0;
  const 指路 = 造('div', '指路', 层, '<span></span><i>▲</i>');
  const 地图 = new 地图层({
    app, 世, 我,
    取海: async () => 海?.世界 ?? (await import('./world/browser')).loadBrowserChart(new URL('world/', new URL(import.meta.env.BASE_URL, location.href))),
    船: () => 航程 && { 处: [(((航程.处.x / 8) % 360) + 360) % 360 - 180, 90 - 航程.处.z / 8], 航: 航程.航, 去: 航程.终?.港 ? 港城(航程.终.港) : null, 前路: 航程.前路() },
    风暴: () => 航程 ? 航程.天.风暴们(航程.T).filter((b) => Math.hypot(差经(b.x - 航程!.处.x), b.z - 航程!.处.z) < b.半径 + 130).map((b) => ({ 经: (((b.x / 8) % 360) + 360) % 360 - 180, 纬: 90 - b.z / 8, 半: b.半径 / 8, 强: b.强 })) : [],
    海上记: () => Object.entries(我.见 ?? {}).filter(([k]) => !k.startsWith('初')).map(([k, [经, 纬]]) => { const 听说 = k.startsWith('听:'), id = 听说 ? k.slice(2) : k, 岛 = id.startsWith('岛:'); return { id, 经, 纬, 听说, 种: 岛 ? '岛' as const : '沉船' as const, 名: (岛 ? 岛们[id.slice(2)] : 名沉船[id.slice(2)])?.名 ?? '沉船', 空: !!我.用?.includes(id) && !还有剑(我, id) }; }).concat(看得见影子(我) ? Object.entries(名沉船).filter(([id]) => !(`沉:${id}` in (我.见 ?? {})) && !(`听:沉:${id}` in (我.见 ?? {}))).map(([id, q]) => ({ id: `沉:${id}`, 经: q.处[0], 纬: q.处[1], 听说: true, 种: '沉船' as const, 名: '水下的影子', 空: false, 影: true })) : []),
    驶: async (去) => {
      if (!航程 || !海) return; const { 近水 } = await import('./命运/海图/航线');
      const 成 = '城' in 去 ? 航程.去({ 点: 海.港们.find((q) => q.港 === 城们[去.城].港)!.点, 港: 城们[去.城].港 }) : 航程.去({ 点: 近水(海.世界, 去.点, 0) }); 说(成 ? '船掉头，照着海图开过去。' : '那儿船开不过去。', 成 ? '旗' : '闷');
    },
    旗店: () => 旗店, 插店: (id) => { 旗店 = id; 指钟 = 0; if (id) 声.响('旗'); }, 插城: (城) => { if (城) 声.响('旗'); if (城) 我.往 = 城; else delete 我.往; 存(); 挂牌(); },
    开合: (开) => { 声.响(开 ? '展图' : '收图'); input.stick = null; input.enabled = !开; if (航程) 航程.催 = false; else 忙 = 开 || !!舱室?.开着; },
  });
  const 开图 = 造('button', '开图', 层, `${像('地图册')}<span>地图</span>`); 开图.setAttribute('aria-label', '打开地图（M）');
  const 看图 = () => { const 在舱 = !!舱室?.开着; if (在舱 ? 换屋 || 地图.开着 : 靠着) return; if (在舱 || 航程 || (!忙 && !切幕 && !在屋)) { 慢结(Infinity); 地图.开(在舱); } };
  开图.onclick = () => { 开图.blur(); 看图(); }; input.on('m', 看图);

  // ── 船长室：船上能走进去的一间。码头和海上都进得去，进去的时候外头停着 ──
  let 舱室: 船长室 | null = null, 舱后: ((dt: number) => void) | null = null, 换屋 = false;
  const 拉幕 = async (中: () => void | Promise<void>) => { 换屋 = true; 幕.classList.add('速'); 幕.innerHTML = ''; 幕.classList.remove('开'); await 等(260); try { await 中(); } finally { 幕.classList.add('开'); 换屋 = false; } };
  const 窗外 = () => {
    if (!航程 || !海) return { 时辰: 时辰[刻].名, 暴: 0, 速: 0, 港: true, 蓝火: false };
    return { 时辰: 航程.夜 > 0.55 ? 'night' as const : 航程.夜 > 0.02 ? (航程.时 < 12 ? 'dawn' as const : 'dusk' as const) : 'day' as const, 暴: 航程.天气.深, 速: 航程.泊着 ? 0 : Math.min(1, 航程.速 / 8), 港: false, 蓝火: 海.图.蓝火 };
  };
  async function 进舱(): Promise<void> {
    if (换屋 || 在屋 || 地图.开着 || 舱室?.开着 || !幕.classList.contains('开') || (航程 ? 靠着 : 忙 || 切幕)) return; // 一整趟航行都算“切幕”，海上只看幕布拉开没有
    if (航程) { 靠着 = true; 停船?.(); } else 忙 = true;
    input.stick = null; input.enabled = false; 声.响('门');
    try {
      await 拉幕(async () => {
        const { 船长室: 造室 } = await import('./命运/船长室/船长室');
        舱室 ??= new 造室(app, 层, 我, { 说, 响: (名) => 声.响(名), 存: () => { 穿(); if (!航程 || 在海) 存(); }, 看图, 出: () => void 出舱(), 练: () => void 练手() }); 穿();
        舱后 = app.externalTick; 舱室.进();
        app.externalTick = (dt) => { 声.环境(航程 && 海 ? 海声(0, 海.图.风.k, 航程.天气.深) : 城声(1, app.view.lighting.state.lantern, 0), 1, 地图.开着 ? 0.45 : 1); if (!地图.开着) 舱室!.走(dt, 窗外()); };
        await 等(120);
      });
      input.enabled = true;
    } catch (e) { console.error(e); 还舱(); 说('舱门卡住了，待会儿再试。'); }
  }
  // ── 单挑：海上拔了剑，或者在船长室里跟船老大练手。打的时候外头全停着 ──
  let 斗场: 单挑场 | null = null, 斗着 = false;
  /** 打完才回来。打不起来（图没装上）就算没打：返回 null */
  async function 打一架(人: 船长型, 式: '真' | '友' | '练' = '真'): Promise<斗果 | null> {
    if (斗着) return null; 斗着 = true; const 后 = app.externalTick, 能按 = input.enabled; input.stick = null; input.enabled = false; let 果: 斗果 | null = null;
    try {
      let 等着: Promise<斗果> | null = null;
      await 拉幕(async () => {
        const { 单挑场: 造场 } = await import('./命运/单挑/单挑场'); 斗场 ??= new 造场(app, 层, (名, 量) => 声.响(名, 量)); const 外 = 窗外(), 深 = 航程?.天气.深 ?? 0;
        await 斗场.备({ 人, 我, 练: 式 === '练', 友: 式 === '友', 天: { 时辰: 外.时辰, 暴: 深, 雨: 航程?.天气.雨 ?? 0 }, 种: Math.floor(Math.random() * 1e9), 会: (我.武 ??= {}).会 ??= [] });
        app.externalTick = (dt) => { 声.环境(海声(0, 海?.图.风.k ?? 0.3, 深), 0, 1); 斗场!.走(dt); }; 等着 = 斗场.开(); await 等(140);
      });
      果 = await 等着!; await 拉幕(() => { 斗场!.离(); app.externalTick = 后; if (航程 && !舱室?.开着) 航程.重画(); });
    } catch (e) { console.error(e); 斗场?.离(); app.externalTick = 后; } finally { 斗着 = false; input.stick = null; input.enabled = 能按; }
    return 果;
  }
  /** 在船长室里跟船老大练：都拿木棍，不赌输赢。赢得多了，他就认真些 */
  const 练手 = async () => { if (换屋 || 斗着) return; const { 船老大 } = await import('./命运/单挑/船长们'), 果 = await 打一架(船老大(我.武?.练 ?? 0), '练'); if (果 === '赢') (我.武 ??= {}).练 = (我.武?.练 ?? 0) + 1; if (果 && (!航程 || 在海)) 存(); };
  /** 身上换了护具，城里、船长室里走路的样子也跟着换 */
  let 穿着 = '红披风'; const 穿 = () => { const 护 = 我.身?.身 ?? ''; if (护 === 穿着 && !舱室) return; 穿着 = 护; void import('./命运/单挑/甲板').then(({ 更衣 }) => 更衣(app, 护, [player, ...(舱室 ? [舱室.人] : [])])).catch((e) => console.error(e)); };
  /** 把船和城还回原样 */
  const 还舱 = () => { if (舱室?.开着) { 舱室.离(); app.externalTick = 舱后; 舱后 = null; } input.stick = null; input.enabled = true; if (航程) 靠着 = false; else 忙 = false; };
  const 出舱 = async () => { if (换屋 || !舱室?.开着) return; input.stick = null; input.enabled = false; 声.响('门'); await 拉幕(还舱); };
  /** 插了旗的店：主角身边挂一块小牌，箭头顺着街指过去；到门口就收起来 */
  const 引路 = (dt: number): void => {
    const 处 = 旗店 ? 店处(app.layout, 旗店) : null, 离 = 处 ? Math.hypot(处[0] - player.pos.x, 处[1] - player.pos.z) : 0;
    if (处 && 离 < 2.4) 旗店 = null;
    指路.classList.toggle('见', !!旗店 && !!处 && !忙); if (!旗店 || !处 || 忙) return;
    if ((指钟 -= dt) <= 0) {
      指钟 = 0.3; if (路图?.布局 !== app.layout) 路图 = { 布局: app.layout, 步: new 步路(app.layout) };
      const 路 = 路图.步.走([player.pos.x, player.pos.z], 处); 指处 = 路 ? 路[Math.min(路.length - 1, 5)] : 处;
      指路.firstElementChild!.textContent = 旗店 === '码头' ? '码头' : app.layout.buildings.find((b) => b.id === 旗店)?.name ?? '';
    }
    const a = app.projectWorldToScreen(player.pos.x, player.pos.y + 0.6, player.pos.z), b = app.projectWorldToScreen(指处![0], player.pos.y + 0.6, 指处![1]), 角 = Math.atan2(b.x - a.x, a.y - b.y);
    指路.style.transform = `translate(${Math.round(a.x + Math.sin(角) * 150)}px,${Math.round(a.y - 30 - Math.cos(角) * 120)}px) translate(-50%,-50%)`;
    (指路.lastElementChild as HTMLElement).style.transform = `rotate(${角}rad)`;
  };

  // ── 走路：键盘，或者按住画面往那边走 ──
  const 画布 = app.renderer.domElement;
  画布.style.touchAction = 'none';
  const 牵 = (e: PointerEvent) => {
    if (舱室?.开着) { input.stick = 舱室.牵(e); return; }
    if (航程) { const 船 = 海!.图.到景([航程.处.x / 8 - 180, 90 - 航程.处.z / 8]), s = 海!.图.投(船.x, 0.4, 船.z), x = e.clientX - s.x, y = (s.y - e.clientY) * 1.3, d = Math.hypot(x, y); input.stick = d < 30 ? null : { x: x / d, y: y / d }; return; } // 海上：往船的哪边按，就往哪边开
    const p = app.projectWorldToScreen(player.pos.x, player.pos.y + 0.8, player.pos.z), dx = e.clientX - p.x, dy = (p.y - e.clientY) * 1.5, d = Math.hypot(dx, dy);
    input.stick = d < 26 || 忙 ? null : { x: dx / d, y: dy / d };
  };
  const 指们 = new Map<number, [number, number]>(); let 捏 = 0; // 海上两根手指一捏，拉远拉近；捏的时候不掌舵
  const 指距 = () => { const [a, b] = [...指们.values()]; return Math.hypot(a[0] - b[0], a[1] - b[1]); };
  画布.addEventListener('pointerdown', (e) => { 画布.setPointerCapture(e.pointerId); 指们.set(e.pointerId, [e.clientX, e.clientY]); if (缩海 && 指们.size === 2) { 捏 = 指距(); input.stick = null; } else if (!捏) 牵(e); });
  画布.addEventListener('pointermove', (e) => { if (!e.buttons) return; if (指们.has(e.pointerId)) 指们.set(e.pointerId, [e.clientX, e.clientY]); if (!捏) 牵(e); else if (指们.size === 2) { const d = 指距(); if (d > 20) { 缩海?.(捏 / d); 捏 = d; } } });
  for (const 名 of ['pointerup', 'pointercancel'] as const) 画布.addEventListener(名, (e) => { 指们.delete(e.pointerId); if (!指们.size) 捏 = 0; input.stick = null; });
  input.on('q', () => { if (!忙) cam.rotate(-1); }); input.on('e', () => { if (!忙) cam.rotate(1); });
  for (const 键 of ['space', 'enter']) input.on(键, () => { if (!忙 && !(document.activeElement instanceof HTMLButtonElement)) 面前?.做?.(); });
  for (const i of [0, 1, 2, 3, 4, 5, 6]) input.on(`${i + 1}`, () => { const 行 = 面前?.行?.[i]; if (!忙 && 行) { 指(面前!, i); 买(行.物); } }); // 数字键直接买第几样

  // ── 声音：离水多远、踩着什么、火把旺不旺，每帧告诉它一声 ──
  let 屋: 处名 | null = null, 水图: { 布局: unknown; 图: Uint8Array } | null = null, 步相 = 0, 步处 = [0, 0], 火着 = false;
  const 近闻 = new Map<string, number>(); // 走到带信人跟前响一声；同一个人半分钟内不再响
  const 听 = (): void => {
    const L = app.layout, x = player.pos.x, z = player.pos.z; if (水图?.布局 !== L) 水图 = { 布局: L, 图: 离水图(L) };
    const 离 = 水图.图[Math.min(L.depth - 1, Math.max(0, Math.floor(z))) * L.width + Math.min(L.width - 1, Math.max(0, Math.floor(x)))];
    声.环境(城声(离, app.view.lighting.state.lantern, 在屋 ? 0 : 火.旺度 * 0.32), 在屋 ? 1 : 0, 切幕 ? 0.15 : 地图.开着 ? 0.45 : 1);
    声.配(选曲(我.在, 时辰[刻].名, (在屋 && 屋) || '街'));
    if (火.旺度 > 0.3 !== 火着) { 火着 = !火着; if (火着 && !切幕 && !在屋) 声.响('点火'); }
    // 一个来回两步；顶着墙走不动就不响
    const 相 = player.stepPhase, 动 = Math.hypot(x - 步处[0], z - 步处[1]);
    if (player.moving && 动 > 0.004 && 动 < 1 && Math.floor(相 * 2) !== Math.floor(步相 * 2)) 声.步(脚下(L, x, z));
    步相 = player.moving ? 相 : 0; 步处 = [x, z];
  };

  app.beforeRender.add((dt) => {
    听(); 火.更(dt, player, cam.yaw, app.view.lighting.state.lantern, app.view.lighting.nearestLanternDistance(player.pos)); 匾.更(app.view.lighting.state.lantern);
    层.classList.toggle('背面', Math.cos(cam.yaw) < 0.5); // 转到楼背后就看不见匾，改由小牌子报店名
    if (!忙 && (走过 += dt * 快) > 时辰[刻].秒) {
      const 下 = (刻 + 1) % 时辰.length;
      定时(下);
      if (下 === 0) { const 句 = 过天(); 挂牌(); 画舱(); if (句) 说(句); }
      存();
    }
    引路(dt);
    let 最近: 牌 | null = null;
    for (const q of 牌们) {
      const p = q.处(), s = p && app.projectWorldToScreen(p[0], p[1], p[2]);
      q.距 = p ? Math.hypot(p[0] - player.pos.x, p[2] - player.pos.z) : 99;
      const 见 = !!s?.visible && q.距 < q.远;
      q.元.classList.toggle('见', 见);
      if (q.走开 && q.距 > q.近 + 1.5) q.走开();
      if (!见 || !s) { q.元.classList.remove('近'); continue; }
      if (q.闻 && q.距 < q.近 && !q.元.classList.contains('近') && !忙 && performance.now() - (近闻.get(q.闻) ?? -1e9) > 30000) { 近闻.set(q.闻, performance.now()); 声.响('信'); }
      q.元.classList.toggle('近', q.距 < q.近);
      let { x, y } = s;
      if (q.距 < q.近) {
        if (!q.做 && q.元.className.startsWith('渡')) ({ x, y } = app.projectWorldToScreen(player.pos.x, player.pos.y + 2.6, player.pos.z)); // 去处的木牌跟在头顶，不挡脸
        const 半 = q.元.offsetWidth / 2 + 6; // 走近了看的牌子不许出屏
        x = Math.max(半, Math.min(innerWidth - 半, x));
        y = Math.max(q.元.offsetHeight + 6, y);
      }
      y = Math.min(y, 船舱.offsetTop - 8); // 不压在船舱格子上
      q.元.classList.toggle('避', q.距 >= q.近 && 压话(q.元, x, y));
      q.元.style.transform = `translate(${Math.round(x)}px,${Math.round(y)}px) translate(-50%,-100%)`;
      if (q.距 < q.近 && q.做 && (!最近 || q.距 < 最近.距)) 最近 = q;
    }
    if (最近 !== 面前) { 面前?.元.classList.remove('选'); 最近?.元.classList.add('选'); 面前 = 最近; }
  });

  if (!档) for (const 物 of 活货(本体)) 我.前[物] = 价(物);
  挂牌(); 画舱(); 穿(); app.start();
  await 等(700);
  if (我.海) void 落幕('海上，接着开。', () => 远行(null)); else { 幕.classList.add('开'); 忙 = false; }
  if (import.meta.env.DEV) Object.assign(window, { 命运: { app, 世, 我, 买, 卖, 歇, 出海, 自由出海, 进屋, 挂牌, 说, 声, 地图, 匾, 城们, 定时, 去城: async (城: string) => { 我.在 = 城; await app.loadPort(城们[城].港); 匾.挂(城们[城]); 挂牌(); 画舱(); }, get 在屋() { return 在屋; }, get 航程() { return 航程; }, get 海图() { return 海?.图; }, 进舱, 出舱, get 拦路() { return 拦着; }, get 舱室() { return 舱室; }, 打一架, get 斗场() { return 斗场; } } });
}

开场().catch((e) => { console.error(e); const p = document.querySelector('.幕 p'); if (p) p.textContent = '没能打开这座城，请刷新再试。'; });
