// 室内场景核心类型定义（纯 Node 可导入，无 DOM 依赖）
import type { 带着的 } from '../身上.ts';
import type { 孤册 } from '../轶闻/孤品.ts';

export type 时辰型 = 'dawn' | 'day' | 'dusk' | 'night';

export type 功能型 =
  | '商铺'
  | '酒馆'
  | '客栈'
  | '船厂'
  | '货栈'
  | '钱庄'
  | '官署'
  | '庙堂';

export type 风格型 =
  | 'chinese'
  | 'japanese'
  | 'english'
  | 'northern'
  | 'french'
  | 'iberian'
  | 'italian'
  | 'ottoman'
  | 'arabian'
  | 'indian'
  | 'sahel'
  | 'swahili'
  | 'korean'
  | 'ryukyuan'
  | 'malay'
  | 'newworld';

export type 身份型 =
  | '掌柜'
  | '酒保'
  | '客栈主'
  | '船匠'
  | '仓管'
  | '账房'
  | '官吏'
  | '僧侣'
  | '水手'
  | '行商'
  | '名士';

export type 表情型 = '平常' | '笑' | '谈' | '肃' | '微醺';

export type 饮品子类 = '酒' | '茶' | '咖啡';

export type 窗型 = '格窗' | '障子' | '铅格' | '拱窗' | '花雕窗' | '彩窗';
export type 地面型 = '木板' | '青砖' | '榻榻米' | '棋盘格' | '花砖' | '地毯' | '夯土';
export type 屋顶型 = '梁椽' | '拱顶' | '平梁';

export type 背景来源 =
  | { 方式: '生成'; 风格: 风格型; 功能: 功能型; 子类?: 饮品子类; 货类?: string[]; 种子: number }
  /** 角度：同城两家铺子用同一张画时，第二家左右反过来、第三家凑近看 */
  | { 方式: '图片'; 址: string; 角度?: 1 | 2 };

export type 立绘来源 =
  | { 方式: '像素'; 风格: 风格型; 身份: 身份型; 种子: number; 女?: boolean; /** 老：花白头发、皱纹；疤：左眉上一道疤 */ 记号?: '老' | '疤' }
  | { 方式: '图片'; 址: string; 表情图?: Partial<Record<表情型, string>> };

/** 岛上那位露不露面：true 是他平常那张画像，写名字就是另一张 */
export type 露面型 = boolean | string;

export interface 话题项 {
  id: string;
  题: string;
  标: string;
  答: string;
  表情?: 表情型;
  /** 点下去要做一件事（见 轶闻/）；答话由那件事给 */
  办?: string;
  /** 右边的签：要收、要付多少银子 */
  签?: string;
  /** 在岛上：答这句话的，就是岛上那位有画像的人。写名字就是换那一张画 */
  露面?: 露面型;
}

export interface 请客档 {
  id: string;
  名: string;
  饮品: string;
  价: number;
  说: string;
  档: 1 | 2 | 3;
}

export interface 室内人物 {
  id: string;
  /** 称呼（如：神父、酒吧女郎、茶庄掌柜） */
  称呼: string;
  /** 名字（如：托马斯、玛格丽特、林伯安） */
  名字: string;
  /** 展示全名，默认 `${称呼} ${名字}` */
  名: string;
  衔: string;
  身份: 身份型;
  立绘: 立绘来源;
  重要?: boolean;
  招呼: string;
  话题: 话题项[];
}

export interface 室本体 {
  开始年: number;
  地: Record<
    string,
    { 板块: string; 人口: number; 学识: number; 出产: Record<string, number>; 掌握: string[]; 有?: string[] }
  >;
  技术: Record<string, { 做: string; 用: Record<string, number> }>;
  物: Record<
    string,
    {
      类?: string;
      级?: string;
      不远运?: boolean;
      出自?: string;
      出自谁手?: string;
      渴望?: { 谁: string; 缘由: string };
      引发?: string;
      伤痛?: string;
    }
  >;
  路: Record<string, { 连着: string[]; 走: string; 几季: number; 不搭客?: boolean }>;
  事: Record<string, { 落在: string; 减产?: Record<string, number>; 减口?: number; 毁存货?: number; 阻断?: number }>;
}

export interface 室世态 {
  季: number;
  人口: Record<string, number>;
  掌握: Record<string, string[]>;
  价: Record<string, Record<string, number>>;
  常价: Record<string, Record<string, number>>;
  存货: Record<string, Record<string, number>>;
  听闻: Record<string, Record<string, { 价: Record<string, number>; 季: number }>>;
  兴旺?: Record<string, number>;
  事: { 类: string; 处: string; 余: number }[];
}

export interface 室玩家 {
  在: string;
  银: number;
  /** 托：替人带的，写的是哪一桩轶闻；味：串了龙涎香的味。能不能当货卖，看 是货() */
  舱: { 物: string; 本: number; 托?: string; 味?: true }[];
  前: Record<string, number>;
  /** 每桩轶闻走到哪一步、哪一季走到的 */
  事迹?: Record<string, { 步: string; 季: number }>;
  /** 身上三处带着什么、船长室里挂着什么（见 ../身上.ts） */
  身?: 带着的['身'];
  挂?: string[];
  /** 这一局定了就不变的种子：天气、谁在哪季想要什么，都从它算 */
  天种?: number;
  /** 孤品：买过、送过、听说过（见 ../轶闻/孤品.ts） */
  孤?: 孤册;
  /** 海图上记下的岛和沉船（听:… 是听人说的），在经纬哪儿 */
  见?: Record<string, [number, number]>;
}

export interface 推演境 {
  城: string;
  楼: { id: string; kind: string; name: string; style?: string };
  港风格: 风格型;
  功能: 功能型;
  货架: string[];
  时辰: 时辰型;
  本体: 室本体;
  世: 室世态;
  我: 室玩家;
  标价: (城: string, 物: string) => number;
}

export interface 重要人物定义 {
  id: string;
  称呼: string;
  名字: string;
  名?: string;
  衔: string;
  身份: 身份型;
  立绘: 立绘来源;
  在哪: (境: 推演境) => boolean;
  招呼: (境: 推演境) => string;
  话题: (境: 推演境) => 话题项[];
}

export type 行动项 =
  | { 种: '买卖'; 名: string }
  | { 种: '请客'; 名: string }
  | { 种: '交谈'; 名: string }
  | { 种: '投宿'; 名: string }
  | { 种: '消磨'; 名: string }
  | { 种: '离开'; 名: string };

export interface 室境 {
  城: string;
  楼id: string;
  楼名: string;
  楼类: string;
  风格: 风格型;
  功能: 功能型;
  饮品子类?: 饮品子类;
  时辰: 时辰型;
  背景: 背景来源;
  人物们: 室内人物[];
  货架: string[];
  请客菜单: 请客档[];
  行动: 行动项[];
}
