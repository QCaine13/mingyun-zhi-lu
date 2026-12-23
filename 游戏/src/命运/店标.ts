// 哪些楼挂招牌、招牌上画什么。招牌（招牌.ts）和地图（地图/）共用。纯计算，不碰画面。
import type { 城型 } from './城.ts';
import { 行当, 铺行 } from './行当.ts';

const 挂类 = new Set(['shop', 'market', 'warehouse', 'bank', 'shipyard', 'tavern', 'inn']);
const 类图: Record<string, string> = { tavern: '葡萄酒', inn: '月', bank: '银', shipyard: '船' };
/** 这栋楼该不该挂招牌：做买卖的、住人的都挂；寺庙、官府、城堡不挂 */
export const 要挂 = (b: { id: string; kind: string; name?: string }, 城: 城型) => !!b.name && (b.id in 城.铺 || b.id === 城.栈 || (挂类.has(b.kind) && !b.name.includes('堡')));
/** 招牌上、地图上用的小图案：有货的看行当，没货的看是什么店 */
export const 店图 = (b: { id: string; kind: string; name?: string }, 城: 城型): string | null => {
  const 货 = 城.铺[b.id];
  if (货?.length) return b.id === 城.名产 ? 货[0] : 行当[铺行(货)[0]].图;
  if (b.id === 城.栈) return '月';
  const 名 = b.name ?? '';
  return 名.includes('咖啡') && b.kind === 'tavern' ? '咖啡' : /茶/.test(名) && b.kind === 'tavern' ? '茶' : 名.includes('骡') ? null : 类图[b.kind] ?? null;
};
