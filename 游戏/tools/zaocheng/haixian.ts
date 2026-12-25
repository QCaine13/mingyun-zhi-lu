// 算出大海图上要画的航线，存成 src/命运/地图/海线.json：本体里每条能搭客的海路一条折线（经纬度）。
// 改了 ../世界/经济本体.mjs 的“路”、小城.ts 的“站”或 航线.ts 的走法以后重跑：node tools/zaocheng/haixian.ts
import { execFile } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { loadWorld } from '../world/load.ts';
import { 方案 } from '../../src/命运/城.ts';
import { 泊水 } from '../../src/命运/海图/小城.ts';
import { 找路 } from '../../src/命运/海图/航线.ts';

const 本体 = ((await import(new URL('../../../世界/经济本体.mjs', import.meta.url).href)) as { default: { 路: Record<string, { 连着: string[]; 走: string; 不搭客?: boolean }> } }).default;
const 要 = Object.entries(本体.路).filter(([, q]) => q.走 === '海' && !q.不搭客), 份 = process.argv[2]?.split('/').map(Number);
if (份) {
  const { world } = loadWorld(), 出: Record<string, number[][]> = {};
  for (const [i, [名, { 连着: [a, b] }]] of 要.entries()) {
    if (i % 份[1] !== 份[0]) continue;
    const 路 = 找路(world, 泊水(world, 方案[a].港), 泊水(world, 方案[b].港));
    if (!路) throw new Error(`${名} 找不到航线`);
    // 过了 180 度线经度接着往下数（181、182……），画的人再挪回来；四舍五入后挨着的两点可能变成同一点，只留一个
    出[名] = 路.map((p) => [p.x / 8 - 180, 90 - p.z / 8].map((v) => +v.toFixed(2))).filter((p, i, 们) => !i || p.join() !== 们[i - 1].join());
  }
  process.stdout.write(JSON.stringify(出));
} else {
  const n = 6, 我 = fileURLToPath(import.meta.url);
  const 片 = await Promise.all(Array.from({ length: n }, (_, i) => new Promise<Record<string, number[][]>>((成, 败) => execFile(process.execPath, ['--no-warnings', 我, `${i}/${n}`], { maxBuffer: 1 << 26 }, (e, 出) => (e ? 败(e) : 成(JSON.parse(出)))))));
  const 全 = Object.assign({}, ...片) as Record<string, number[][]>;
  writeFileSync(new URL('../../src/命运/地图/海线.json', import.meta.url), `{\n${要.map(([名]) => ` ${JSON.stringify(名)}: ${JSON.stringify(全[名])}`).join(',\n')}\n}\n`);
  console.log(`画好 ${要.length} 条航线`);
}
