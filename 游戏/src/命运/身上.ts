// 身上的三处：手里、身上、怀里，各带一样，不占船舱。换下来的挂在船长室墙上。
// 东西是什么写在 ../../../世界/物件本体.mjs；这里只管带着哪几样（纯 Node 可导入）
import 物件本体, { type 随身型, type 托付型 } from '../../../世界/物件本体.mjs';

export type 处 = '手' | '身' | '怀';
export const 三处: readonly 处[] = ['手', '身', '怀'];
export interface 带着的 {
  /** 身上三处带着什么。老存档里没有，读进来时由 补身 补上 */
  身?: Partial<Record<处, string>>;
  /** 挂在船长室墙上的 */
  挂?: string[];
}

/** 孤品和大件的托付占船舱，不在身上，也不挂墙 */
const 随身 = (名: string): 随身型 | (托付型 & { 处: '怀' }) | undefined => { const 件 = 物件本体[名]; return !件 || 件.类 === '孤品' || 件.处 === undefined ? undefined : 件; };

/** 开局就有的两样。只看有没有“身”这一栏：空着的一格是玩家自己摘下来的，不替他戴回去 */
export function 补身(我: 带着的): void {
  我.身 ??= { 手: '旧腰剑', 身: '红披风' };
  我.挂 ??= [];
}
export const 有件 = (我: 带着的, 名: string): boolean => Object.values(我.身 ?? {}).includes(名) || !!我.挂?.includes(名);
/** 这会儿就带在身上：传奇的本事，带着才管用（见 本事.ts） */
export const 带着 = (我: 带着的, 名: string): boolean => Object.values(我.身 ?? {}).includes(名);

/** 到手一样。那一处空着就带上，不空就送进船长室（传奇上墙，托付收在枕头底下）；已经有了返回 false，什么也不改 */
export function 得件(我: 带着的, 名: string): boolean {
  const 件 = 随身(名); if (!件 || 有件(我, 名)) return false;
  补身(我);
  if (我.身![件.处]) 我.挂!.push(名); else 我.身![件.处] = 名;
  return true;
}
/** 从墙上取下来带着；原来带的那样挂回墙上 */
export function 带上(我: 带着的, 名: string): boolean {
  const i = 我.挂?.indexOf(名) ?? -1, 件 = 随身(名); if (i < 0 || !件) return false;
  const 旧 = 我.身?.[件.处]; 我.挂!.splice(i, 1); if (旧) 我.挂!.push(旧);
  (我.身 ??= {})[件.处] = 名; return true;
}
/** 兵器、护具离了身（卖了、叫人拿走了、沉了）。手里换回旧腰剑，身上换回红披风：这两样谁也拿不走 */
export function 失件(我: 带着的, 名: string): boolean {
  const 件 = 随身(名); return !!件 && 名 !== '旧腰剑' && (件.类 === '兵器' || 件.类 === '护具') && 离身(我, 名);
}
/** 托付的东西交到了人家手里，或者把传奇还给了该得的人。旧腰剑和红披风不给人 */
export function 交出(我: 带着的, 名: string): boolean { const 类 = 随身(名)?.类; return 名 !== '红披风' && (类 === '托付' || 类 === '传奇') && 离身(我, 名); }
function 离身(我: 带着的, 名: string): boolean {
  const 件 = 随身(名); if (!件) return false;
  const i = 我.挂?.indexOf(名) ?? -1; if (i >= 0) { 我.挂!.splice(i, 1); return true; }
  if (我.身?.[件.处] !== 名) return false;
  delete 我.身[件.处]; if (件.处 === '怀') return true; const 底 = 件.处 === '手' ? '旧腰剑' : '红披风', k = 我.挂?.indexOf(底) ?? -1;
  if (k >= 0) { 我.挂!.splice(k, 1); 我.身[件.处] = 底; } return true;
}
/** 只有怀里的能空着：手里和身上的画在小人身上，有别的换才换得下来 */
export function 挂回(我: 带着的, 处: 处): boolean {
  const 名 = 我.身?.[处]; if (!名 || 处 !== '怀') return false;
  delete 我.身![处]; (我.挂 ??= []).push(名); return true;
}
