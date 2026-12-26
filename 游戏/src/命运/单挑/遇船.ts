// 海上遇见拦路的船长：几时来、来的是谁，交货、亮旗、打赢打输各怎么结账。只算账，不碰画面。（纯 Node 可导入）
// 打架总能避开；输了也不会死，只丢货。替人带的、孤品、传奇谁也拿不走。
import 物件本体 from '../../../../世界/物件本体.mjs';
import { 失件, type 带着的 } from '../身上.ts';
import { 件价, 是货 } from '../舱.ts';
import { 护着 } from './兵器.ts';
import { 船长们, 找船长, type 船长型 } from './船长们.ts';

export interface 武册 { /** 下一回最早在第几季才会遇见 */ 歇?: number; /** 赢过谁、几回 */ 人?: Record<string, number>; /** 学会了哪几样 */ 会?: string[]; /** 赢过船老大几回 */ 练?: number }
export type 武人 = 带着的 & { 银: number; 舱: { 物: string; 本: number; 托?: string; 味?: true }[]; 武?: 武册 };
type 估 = (物: string) => number;

/** 开局先让人安安稳稳跑几趟；遇过一回，要隔这么久 */
const 起季 = 4, 隔 = 8;
/** 船满是几箱，和 main.ts 的舱位一样 */
const 舱位 = 6;
export const 赢过 = (我: 武人, 名: string): number => 我.武?.人?.[名] ?? 0;
/** 这片海是谁的地盘：小的海区写在前面，先挑它 */
export const 谁的海 = (经: number, 纬: number): 船长型 | null => 船长们.find((q) => q.海(经, 纬)) ?? null;
export const 该遇 = (我: 武人, 季: number, 经: number, 纬: number): 船长型 | null => (季 < Math.max(起季, 我.武?.歇 ?? 0) ? null : 谁的海(经, 纬));
/** 遇过了，记下来 */
export const 遇过 = (我: 武人, 季: number, 多 = 0): void => { (我.武 ??= {}).歇 = 季 + 隔 + 多; };

/** 最值钱的几箱货，值钱的在前 */
const 贵的 = (我: 武人, 价: 估) => 我.舱.filter((q) => 是货(q.物) && !q.托).sort((a, b) => 件价(b, 价(b.物)) - 件价(a, 价(a.物)));
const 卸 = (我: 武人, 件: 武人['舱'][number]) => { 我.舱.splice(我.舱.indexOf(件), 1); };
/** 几箱货说成一句：两箱一样的就说两箱 */
const 数箱 = (们: string[]): string => [...new Set(们)].map((物) => `${'一两三四五六'[们.filter((q) => q === 物).length - 1]}箱${物}`).join('和');

/** 他会要什么：最值钱的那箱货；舱里没货就要几两银子；都没有，他就算了 */
export function 要什么(我: 武人, 价: 估): { 物: string } | { 银: number } | null {
  const [头] = 贵的(我, 价); if (头) return { 物: 头.物 };
  return 我.银 >= 20 ? { 银: Math.max(5, Math.min(60, Math.round(我.银 * 0.15))) } : null;
}
/** 交出去。隔得久些才会再碰上 */
export function 交货(我: 武人, 季: number, 价: 估): void {
  const 要 = 要什么(我, 价); if (!要) return; if ('物' in 要) 卸(我, 贵的(我, 价)[0]!); else 我.银 -= 要.银; 遇过(我, 季, 4);
}
/** 你带着谁的旗，他认：赢过那位才有旗 */
export const 有旗 = (我: 武人, 人: 船长型): string | null => 人.认.find((名) => 赢过(我, 名) > 0) ?? null;
export const 让路话 = (人: 船长型, 旗主: string): string => `${人.名}眯起眼，看清了那面旗。“${旗主}的朋友？早说嘛。”他挥了挥手，叫人把帆转开。`;
export const 太穷话 = (人: 船长型): string => `${人.名}往你空空的船舱里看了一眼。“算了，你比我还难。走吧。”`;

/** 头一回赢：得一箱他的货，得一面旗，从此他不再拦你 */
export function 赢账(我: 武人, 人: 船长型, 掷: number, 价: 估): string {
  const 册 = ((我.武 ??= {}).人 ??= {}), 头 = !册[人.名]; 册[人.名] = (册[人.名] ?? 0) + 1; if (!头) return '';
  const 物 = 人.得[Math.min(人.得.length - 1, Math.floor(掷 * 人.得.length))]!, 旗 = `又解下自己的旗递过来。往后认得这面旗的人，都会让你过去。`;
  if (我.舱.length < 舱位) { 我.舱.push({ 物, 本: 0 }); return `${人.名}叫人搬来一箱${物}，${旗}`; }
  const 银 = Math.max(10, Math.round(价(物))); 我.银 += 银; return `你的舱满了，${人.名}就折了${银}两银子给你，${旗}`;
}
/** 输了、认了：先丢货，再丢手里的兵器，再丢银子。落水的时候身上穿着铁甲，铁甲就沉了 */
export function 输账(我: 武人, 人: 船长型, 落水: boolean, 价: 估): string {
  const 出: string[] = [], 护 = 护着(我), 箱 = 贵的(我, 价).slice(0, 落水 && 护.水 === '游' ? 1 : 2), 手 = 我.身?.手 ?? '';
  if (箱.length) { for (const 件 of 箱) 卸(我, 件); 出.push(`${人.名}搬走了${数箱(箱.map((q) => q.物))}。`); }
  else if (物件本体[手]?.类 === '兵器' && 失件(我, 手)) 出.push(`舱里没有货，${人.名}拿走了你的${手}。你又佩上了那把旧腰剑。`);
  else { const 银 = Math.round(我.银 * 0.2); if (银 > 0) { 我.银 -= 银; 出.push(`舱里没有货，${人.名}拿走了${银}两银子。`); } else 出.push(`${人.名}里里外外看了一圈，什么也没拿。`); }
  const 甲 = 我.身?.身 ?? ''; if (落水 && 护.水 === '沉' && 失件(我, 甲)) 出.push(`${甲}沉到海里去了。`);
  return 出.join('');
}
/** 熟人之间再比一场，什么也不赌 */
export const 比完话 = (人: 船长型, 果: '赢' | '输' | '认'): string => (果 === '赢' ? `“又是你！”${人.名}在水里抹了把脸，笑出声来。` : 果 === '输' ? `${人.名}亲手把你拉了上来。“这回算我的。下回再来。”` : `“那就留着，下回再比。”${人.名}把兵器收了起来。`);
export { 找船长 };
