// 从一座城到另一座城怎么走最快：在能搭船的海路上找季数最少的走法。
import 本体 from '../../../../世界/经济本体.mjs';

export type 段 = { 路: string; 到: string };
export function 找程(从: string, 到: string, 断: (路: string) => boolean = () => false): 段[] | null {
  const 费 = new Map([[从, 0]]), 来 = new Map<string, { 路: string; 从: string }>(), 定 = new Set<string>();
  for (;;) {
    const 城 = [...费].filter(([k]) => !定.has(k)).sort((a, b) => a[1] - b[1])[0]?.[0];
    if (城 === undefined) return null;
    if (城 === 到) break;
    定.add(城);
    for (const [名, 路] of Object.entries(本体.路)) {
      if (路.走 !== '海' || 路.不搭客 || !路.连着.includes(城) || 断(名)) continue;
      const 那 = 路.连着.find((d) => d !== 城)!, 新 = 费.get(城)! + 路.几季 + 0.01; // 一样快就少换一次船
      if (新 < (费.get(那) ?? Infinity)) { 费.set(那, 新); 来.set(那, { 路: 名, 从: 城 }); }
    }
  }
  const 出: 段[] = [];
  for (let 城 = 到; 城 !== 从;) { const q = 来.get(城)!; 出.unshift({ 路: q.路, 到: 城 }); 城 = q.从; }
  return 出;
}
