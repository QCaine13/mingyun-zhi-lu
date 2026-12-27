// 室内场景控制器：转场进屋、背景 + 多人物立绘舞台、打字机对话栏、四套独立交互弹窗
import 物件本体 from '../../../../世界/物件本体.mjs';
import { 图 } from '../物件';
import { 件价, 是货 } from '../舱';
import { 构室, 算请客情报 } from './人物';
import { 取背景图, 取立绘图 } from './画境';
import { 灯影 } from './灯影';
import type { 答复 } from '../轶闻/轶闻.ts';
import { 辨功能, 楼风格, 规风格 } from './主题';
import type {
  表情型,
  室本体,
  室内人物,
  室境,
  室世态,
  室玩家,
  时辰型,
  推演境,
} from './类型';
import './室内.css';

export interface 室内宿主 {
  本体: 室本体;
  世: 室世态;
  我: 室玩家;
  价: (城: string, 物: string) => number;
  仓位: number;
  年季文: () => string;
  买: (物: string) => { ok: boolean; 话?: string };
  卖: (舱序: number) => { ok: boolean; 话?: string };
  扣银: (两: number) => boolean;
  /** 话题上写了「办」的那件事：做了，回一句话 */
  办事: (键: string) => 答复 | null;
  歇一季: () => Promise<string | null>;
  /** 能坐到什么时候，由近到远 */
  可坐: () => { 到: 时辰型; 题: string; 注: string }[];
  /** 坐到那个时辰；返回这中间出的事 */
  消磨: (到: 时辰型) => Promise<string | null>;
  落幕: (句: string, 其间: () => Promise<void> | void, 速?: boolean) => Promise<void>;
  进屋态: (开: boolean) => void;
  画舱: () => void;
  存: () => void;
}

type 弹窗种 = '买卖' | '交谈' | '请客' | '消磨' | '投宿' | null;

const 造 = <K extends keyof HTMLElementTagNameMap>(
  名: K,
  类: string,
  爹: HTMLElement,
  内 = '',
): HTMLElementTagNameMap[K] => {
  const e = document.createElement(名);
  e.className = 类;
  e.innerHTML = 内;
  爹.appendChild(e);
  return e;
};

const 箭 = (比: number): string => {
  const d = Math.log(比);
  if (Math.abs(d) < 0.05) return '';
  return `<i class="${d > 0 ? '涨' : '跌'}">${(d > 0 ? '▲' : '▼').repeat(Math.abs(d) > 0.45 ? 2 : 1)}</i>`;
};

const 址全 = (s: string): string => (/^(data:|https?:|\/)/.test(s) ? s : `${import.meta.env.BASE_URL}${s}`);

const 减动 = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

export class 室内层 {
  private readonly 根: HTMLDivElement;
  private readonly 背景框: HTMLDivElement;
  private readonly 背景元: HTMLImageElement;
  private readonly 灯: 灯影;
  private readonly 匾元: HTMLDivElement;
  private readonly 态元: HTMLDivElement;
  private readonly 舞台元: HTMLDivElement;
  private readonly 左槽元: HTMLDivElement;
  private readonly 右槽元: HTMLDivElement;
  private readonly 名单元: HTMLDivElement;
  private readonly 名牌元: HTMLDivElement;
  private readonly 文元: HTMLParagraphElement;
  private readonly 续元: HTMLSpanElement;
  /** 刚到手的那样东西 */
  private readonly 得元: HTMLDivElement;
  private readonly 行元: HTMLDivElement;
  private readonly 窗罩: HTMLDivElement;
  private readonly 窗元: HTMLDivElement;

  private 境: 室境 | null = null;
  private 推演: 推演境 | null = null;
  private 人序 = 0;
  private 客序: number | null = null;
  private 表情: 表情型 = '平常';
  private 弹窗: 弹窗种 = null;
  private 全文 = '';
  private 打字钟 = 0;
  private 打完 = true;
  private 已聊 = new Set<string>();
  private 在屋 = false;
  private 忙 = false;
  private 键监听: ((e: KeyboardEvent) => void) | null = null;

  constructor(private readonly 宿主: 室内宿主) {
    this.根 = 造('div', '室', document.body);
    this.根.setAttribute('role', 'dialog');
    this.根.setAttribute('aria-modal', 'true');
    this.背景框 = 造('div', '背景框', this.根);
    this.背景元 = 造('img', '背景', this.背景框);
    this.背景元.alt = '';
    造('div', '夜色', this.背景框);
    this.灯 = new 灯影(this.背景框);
    造('div', '晕', this.根);

    const 顶 = 造('div', '室顶', this.根);
    this.匾元 = 造('div', '室匾', 顶);
    const 顶右 = 造('div', '室顶右', 顶);
    this.态元 = 造('div', '室态', 顶右);
    const 退 = 造('button', '', 顶右, '离开 [Esc]');
    退.onclick = () => void this.退出();

    this.舞台元 = 造('div', '室舞台', this.根);
    this.左槽元 = 造('div', '室槽 室左', this.舞台元);
    this.右槽元 = 造('div', '室槽 室右', this.舞台元);
    this.名单元 = 造('div', '室名单', this.根);

    const 底 = 造('div', '室底', this.根);
    const 话框 = 造('div', '室话框', 底);
    this.名牌元 = 造('div', '室名牌', 话框);
    this.文元 = 造('p', '室文', 话框);
    this.续元 = 造('span', '室续', 话框);
    this.得元 = 造('div', '室得', 话框);
    话框.onclick = () => this.瞬显();
    this.行元 = 造('div', '室行', 底);

    this.窗罩 = 造('div', '室窗罩', document.body);
    this.窗元 = 造('div', '室窗', this.窗罩);
    this.窗罩.onclick = (e) => {
      if (e.target === this.窗罩) this.关窗();
    };
  }

  get 开着(): boolean {
    return this.在屋;
  }

  async 进入(
    城: string,
    楼: { id: string; kind: string; name: string; style?: string },
    港风格: string,
    货架: string[],
    时辰: 时辰型,
  ): Promise<void> {
    if (this.在屋 || this.忙) return;
    this.忙 = true;
    const 风格 = 楼风格(城, 楼, 规风格(港风格));
    const 功能 = 辨功能(楼.kind, 货架.length > 0, 楼.name);
    const 推: 推演境 = {
      城,
      楼,
      港风格: 风格,
      功能,
      货架,
      时辰,
      本体: this.宿主.本体,
      世: this.宿主.世,
      我: this.宿主.我,
      标价: this.宿主.价,
    };
    const 境 = 构室(推);
    this.推演 = 推;
    this.境 = 境;
    this.人序 = 0;
    this.客序 = null;
    this.表情 = '平常';
    this.已聊.clear();

    await this.宿主.落幕(境.楼名, () => {
      this.在屋 = true;
      this.宿主.进屋态(true);
      this.铺背景(境);
      this.根.classList.add('开');
      this.挂键();
      this.画顶栏();
      this.画行动();
      const 人 = this.当前人();
      this.说(人.招呼, '平常');
    }, true);
    this.忙 = false;
  }

  async 退出(): Promise<void> {
    if (!this.在屋 || this.忙) return;
    this.忙 = true;
    this.关窗();
    this.停打字();
    await this.宿主.落幕(this.境?.城 ?? '', () => {
      this.卸键();
      this.在屋 = false;
      this.根.classList.remove('开');
      this.境 = null;
      this.推演 = null;
      this.宿主.进屋态(false);
    }, true);
    this.忙 = false;
  }

  private 当前人(): 室内人物 {
    return this.境!.人物们[this.人序] ?? this.境!.人物们[0]!;
  }

  private 挂键(): void {
    this.卸键();
    this.键监听 = (e: KeyboardEvent) => {
      if (!this.在屋) return;
      if (e.code === 'Escape') {
        e.preventDefault();
        if (this.弹窗) this.关窗();
        else void this.退出();
      } else if ((e.code === 'Space' || e.code === 'Enter') && !this.弹窗 && !(document.activeElement instanceof HTMLButtonElement)) {
        if (!this.打完) {
          e.preventDefault();
          this.瞬显();
        }
      }
    };
    addEventListener('keydown', this.键监听);
  }

  private 卸键(): void {
    if (this.键监听) {
      removeEventListener('keydown', this.键监听);
      this.键监听 = null;
    }
  }

  private 画顶栏(): void {
    if (!this.境) return;
    this.匾元.innerHTML = `<b>${this.境.楼名}</b><span>${this.境.城} · ${this.境.功能}</span>`;
    this.态元.innerHTML = `<img src="${图('银')}" alt=""><b>${this.宿主.我.银} 两</b><span>· 舱 ${this.宿主.我.舱.length}/${this.宿主.仓位}</span><span>· ${this.宿主.年季文()}</span>`;
  }

  private 造人元(人: 室内人物, 序: number, 亮: boolean, 可关 = false): HTMLButtonElement {
    const 按 = document.createElement('button');
    按.type = 'button';
    按.className = 亮 ? '室人 亮' : '室人 暗';
    按.setAttribute('aria-label', 可关 ? `结束与${人.名}交谈` : `与${人.名}交谈`);
    const 图元 = document.createElement('img');
    图元.src = 址全(取立绘图(人.立绘, 亮 ? this.表情 : '平常'));
    图元.classList.toggle('插画', 人.立绘.方式 === '图片');
    图元.alt = 人.名;
    图元.draggable = false;
    按.appendChild(图元);
    // 右边的客人名单上有名字，头顶不再挂牌，免得和名单叠在一起
    if (序 === 0 && this.客序 !== null) {
      造('span', '室人标', 按, `<em class="称">${人.称呼}</em>${人.名字}`);
    }
    按.onclick = () => {
      if (序 === 0) {
        if (this.人序 === 0 && this.客序 === null) return;
        this.人序 = 0;
        this.客序 = null;
        this.说(人.招呼, '平常');
      } else if (可关) {
        this.人序 = 0;
        this.客序 = null;
        const 主 = this.境!.人物们[0]!;
        this.说(主.招呼, '平常');
      }
    };
    return 按;
  }

  private 画舞台(): void {
    if (!this.境) return;
    this.左槽元.innerHTML = '';
    this.右槽元.innerHTML = '';
    const 主 = this.境.人物们[0]!;
    this.左槽元.appendChild(this.造人元(主, 0, this.人序 === 0));

    if (this.客序 !== null && this.境.人物们[this.客序]) {
      const 客 = this.境.人物们[this.客序]!;
      this.右槽元.classList.add('有');
      this.右槽元.appendChild(this.造人元(客, this.客序, this.人序 === this.客序, true));
    } else {
      this.右槽元.classList.remove('有');
    }

    const 客们 = this.境.人物们.slice(1);
    if (!客们.length) {
      this.名单元.classList.remove('开');
      this.名单元.innerHTML = '';
      return;
    }
    this.名单元.classList.add('开');
    this.名单元.innerHTML = '<div class="室名单题">在场人物</div>';
    客们.forEach((人, idx) => {
      const i = idx + 1;
      const 选 = this.客序 === i;
      const 项 = 造('button', 选 ? '室名项 选' : '室名项', this.名单元);
      项.type = 'button';
      项.innerHTML = `<i>◆</i><em class="称">${人.称呼}</em><span>${人.名字}</span>`;
      项.onclick = () => {
        if (this.客序 === i && this.人序 === i) {
          this.客序 = null;
          this.人序 = 0;
          this.说(主.招呼, '平常');
        } else {
          this.客序 = i;
          this.人序 = i;
          this.说(人.招呼, '平常');
        }
      };
    });
  }

  private 画行动(): void {
    if (!this.境) return;
    this.行元.innerHTML = '';
    for (const 动 of this.境.行动) {
      const 类 = 动.种 === '买卖' || 动.种 === '请客' ? '主' : 动.种 === '离开' ? '退' : '';
      const 按 = 造('button', 类, this.行元, 动.名);
      按.type = 'button';
      按.onclick = () => {
        if (动.种 === '离开') void this.退出();
        else this.开窗(动.种);
      };
    }
  }

  private 停打字(): void {
    if (this.打字钟) {
      clearInterval(this.打字钟);
      this.打字钟 = 0;
    }
  }

  private 瞬显(): void {
    if (this.打完) return;
    this.停打字();
    this.文元.textContent = this.全文;
    this.打完 = true;
    this.续元.textContent = '';
  }

  private 说(句: string, 情: 表情型 = '谈'): void {
    if (!this.境) return;
    const 人 = this.当前人();
    this.表情 = 情;
    this.名牌元.className = 人.重要 ? '室名牌 重' : '室名牌';
    this.名牌元.innerHTML = `<span class="称标">${人.称呼}</span><b>${人.名字}</b><small>${人.衔}</small>`;
    this.画舞台();
    this.得元.replaceChildren();
    this.停打字();
    this.全文 = 句;
    if (减动() || 句.length <= 2) {
      this.文元.textContent = 句;
      this.打完 = true;
      this.续元.textContent = '';
      return;
    }
    this.打完 = false;
    this.文元.textContent = '';
    this.续元.textContent = '点击续看';
    let i = 0;
    this.打字钟 = window.setInterval(() => {
      i += 2;
      if (i >= this.全文.length) {
        this.瞬显();
      } else {
        this.文元.textContent = this.全文.slice(0, i);
      }
    }, 26);
  }

  private 开窗(种: Exclude<弹窗种, null>): void {
    if (!this.境) return;
    this.弹窗 = 种;
    this.窗罩.classList.add('开');
    this.画窗();
  }

  private 关窗(): void {
    this.弹窗 = null;
    this.窗罩.classList.remove('开');
    this.窗元.innerHTML = '';
  }

  private 画窗(): void {
    if (!this.境 || !this.弹窗) return;
    this.窗元.innerHTML = '';
    const 头 = 造('div', '室窗头', this.窗元);
    const 标表: Record<Exclude<弹窗种, null>, string> = {
      买卖: `${this.境.楼名} · 买卖货物`,
      交谈: `与 ${this.当前人().名} 交谈`,
      请客: `${this.境.楼名} · 请客打听消息`,
      消磨: `${this.境.楼名} · 坐到什么时候`,
      投宿: `${this.境.楼名} · 住店歇息`,
    };
    造('h3', '', 头, 标表[this.弹窗]);
    const 关 = 造('button', '', 头, '关闭');
    关.type = 'button';
    关.onclick = () => this.关窗();

    if (this.弹窗 === '买卖') this.画买卖窗();
    else if (this.弹窗 === '交谈') this.画交谈窗();
    else if (this.弹窗 === '请客') this.画请客窗();
    else if (this.弹窗 === '消磨') this.画消磨窗();
    else if (this.弹窗 === '投宿') this.画投宿窗();
  }

  /** 时辰变了：屋里的光、人和行动都重来一遍 */
  private 铺背景(境: 室境): void {
    const 画 = 境.背景.方式 === '图片' ? 境.背景 : null;
    this.背景元.src = 址全(取背景图(境.背景, 境.时辰));
    this.背景框.className = `背景框${画 ? ' 插画' : ''}${画?.角度 ? ` 角度${画.角度}` : ''}`;
    this.背景元.classList.toggle('插画', !!画);
    this.根.dataset.time = 境.时辰;
    if (画) void this.灯.点(画.址, this.背景元, 境.时辰);
    else this.灯.清();
  }

  private 换时辰(时辰: 时辰型, 话: string): void {
    if (!this.在屋 || !this.推演) return;
    this.推演.时辰 = 时辰;
    this.境 = 构室(this.推演);
    this.铺背景(this.境);
    this.画顶栏();
    this.画行动();
    this.人序 = 0;
    this.客序 = null;
    this.说(话, '笑');
  }

  private 画消磨窗(): void {
    const 表 = 造('div', '室卡表', this.窗元);
    for (const 项 of this.宿主.可坐()) {
      const 卡 = 造('button', '室卡', 表);
      卡.type = 'button';
      造('div', '', 卡, `<b>${项.题}</b>`);
      造('span', '室价签', 卡, 项.注);
      卡.onclick = () => {
        this.关窗();
        void this.宿主.消磨(项.到).then((事) =>
          this.换时辰(项.到, 事 ? `您坐着的工夫，外头出了事——${事}` : { dawn: '天亮了，码头上已经有人卸货。', day: '日头正好，出门做买卖吧。', dusk: '太阳快落了，街上正点灯。', night: '外头全黑了，出门记得举好火把。' }[项.到]),
        );
      };
    }
  }

  private 画买卖窗(): void {
    const 境 = this.境!;
    const 双 = 造('div', '室买双栏', this.窗元);
    const 左 = 造('div', '', 双);
    造('p', '室栏题', 左, '本店货架');
    const 满 = this.宿主.我.舱.length >= this.宿主.仓位;

    for (const 物 of 境.货架) {
      const 价 = this.宿主.价(境.城, 物);
      const 存 = Math.floor(this.宿主.世.存货[境.城]?.[物] ?? 0);
      const 前 = this.宿主.我.前[物] ?? 价;
      const 级 = this.宿主.本体.物[物]?.级 ?? '货物';
      const 项 = 造('div', '室货项', 左);
      const img = document.createElement('img');
      img.src = 图(物);
      img.alt = '';
      项.appendChild(img);
      造('div', '名', 项, `<b>${物}</b><small>${级} · 存 ${存}</small>`);
      造('div', '价', 项, `${价} 两${箭(价 / 前)}`);
      const 买按 = 造('button', '', 项, '买');
      买按.type = 'button';
      买按.disabled = 存 < 1 || 满 || this.宿主.我.银 < 价;
      买按.onclick = () => {
        const res = this.宿主.买(物);
        this.画顶栏();
        this.画买卖更新();
        this.人序 = 0;
        this.说(res.ok ? `承惠！这箱「${物}」归您了。` : (res.话 ?? '买不了。'), res.ok ? '笑' : '平常');
      };
    }

    const 右 = 造('div', '', 双);
    造('p', '室栏题', 右, `我的船舱（${this.宿主.我.舱.length}/${this.宿主.仓位}）`);
    if (!this.宿主.我.舱.length) {
      造('div', '室空', 右, '船舱空着，可以买点好货带上路。');
      return;
    }
    this.宿主.我.舱.forEach((件, i) => {
      if (!是货(件.物)) {
        const 项 = 造('div', '室货项', 右);
        项.innerHTML = `<img src="${图(件.物)}" alt=""><div class="名"><b>${件.物}</b><small>${件.托 ? '替人带的，不卖' : '没有价牌，得找想要的人'}</small></div>`;
        return;
      }
      const 价 = 件价(件, this.宿主.价(境.城, 件.物));
      const 盈 = 价 - 件.本;
      const 项 = 造('div', '室货项', 右);
      const img = document.createElement('img');
      img.src = 图(件.物);
      img.alt = '';
      项.appendChild(img);
      造('div', '名', 项, `<b>${件.物}</b><small>${件.味 ? '串了香味 · ' : ''}本 ${件.本} 两</small>`);
      造('div', '价', 项, `${价} 两${盈 > 0 ? `<i class="跌">+${盈}</i>` : 盈 < 0 ? `<i class="涨">${盈}</i>` : ''}`);
      const 卖按 = 造('button', '卖', 项, '卖');
      卖按.type = 'button';
      卖按.onclick = () => {
        const res = this.宿主.卖(i);
        this.画顶栏();
        this.画买卖更新();
        this.人序 = 0;
        this.说(
          res.ok
            ? 盈 > 0
              ? `好眼光！这箱「${件.物}」您赚了 ${盈} 两。`
              : `成！这箱「${件.物}」收下了。`
            : (res.话 ?? '卖不了。'),
          res.ok ? '笑' : '平常',
        );
      };
    });
  }

  private 画买卖更新(): void {
    if (this.弹窗 === '买卖') this.画窗();
  }

  private 画交谈窗(): void {
    const 人 = this.当前人();
    const 表 = 造('div', '室卡表', this.窗元);
    if (!人.话题.length) 造('div', '室空', 表, '这会儿没有别的话了。');
    for (const 题 of 人.话题) {
      const 键 = `${人.id}:${题.id}`;
      const 聊过 = this.已聊.has(键);
      const 卡 = 造('button', '室卡', 表);
      卡.type = 'button';
      造('div', '', 卡, `<b><span class="室标">${题.标}</span>${题.题}</b>${聊过 ? '<small>已听过</small>' : ''}`);
      造('span', '室价签', 卡, 题.签 ?? '▸');
      卡.onclick = () => {
        this.关窗();
        if (题.办) { this.办(题.办); return; }
        this.已聊.add(键);
        this.说(题.答, 题.表情 ?? '谈');
      };
    }
  }

  /** 做一件事：屋里的人和能问的话跟着变，说话的人不换 */
  private 办(键: string): void {
    const 复 = this.宿主.办事(键), 旧 = this.当前人();
    if (!复 || !this.推演) return;
    const 新 = 构室(this.推演), i = 新.人物们.findIndex((q) => q.id === 旧.id);
    if (i >= 0) { this.境 = 新; if (this.客序 !== null) this.客序 = i; this.人序 = i; }
    this.画顶栏();
    this.说(复.答, 复.表情 ?? '谈');
    if (复.得) { const 件 = 物件本体[复.得]; this.得元.innerHTML = `<img src="${图(复.得)}" alt="" draggable="false"><div><b>${件 ? 复.得 : `一箱${复.得}`}</b>${件 ? `<small>${件.话}</small>` : ''}</div>`; }
  }

  private 画请客窗(): void {
    const 境 = this.境!;
    const 表 = 造('div', '室卡表', this.窗元);
    for (const 档 of 境.请客菜单) {
      const 够 = this.宿主.我.银 >= 档.价;
      const 卡 = 造('button', '室卡', 表);
      卡.type = 'button';
      卡.disabled = !够;
      造('div', '', 卡, `<b><span class="室标">${档.饮品}</span>${档.名}</b><small>${档.说}</small>`);
      造('span', '室价签', 卡, `${档.价} 两`);
      卡.onclick = () => {
        if (!this.宿主.扣银(档.价)) return;
        this.宿主.画舱();
        this.宿主.存();
        this.画顶栏();
        const 情 = 算请客情报(this.推演!, 档.档);
        this.关窗();
        this.人序 = 0;
        this.说(情.句, 情.表情);
      };
    }
  }

  private 画投宿窗(): void {
    const 盒 = 造('div', '室投宿', this.窗元);
    造('p', '', 盒, `现在是 ${this.宿主.年季文()}。在${this.境!.楼名}住上一季，全城行市与天气都会翻新。`);
    const 排 = 造('div', '室投宿按钮', 盒);
    const 住 = 造('button', '主', 排, '住一季');
    住.type = 'button';
    住.onclick = () => {
      this.关窗();
      void (async () => {
        const 事 = await this.宿主.歇一季();
        this.换时辰('day', 事 ? `一夜换了新季——${事}` : `一觉醒来，已经是 ${this.宿主.年季文()}。祝客官这一季好买卖！`);
      })();
    };
    const 消 = 造('button', '次', 排, '再坐会儿');
    消.type = 'button';
    消.onclick = () => this.关窗();
  }
}
