// 烤图：node tools/shengling/kao.ts [兽 树 物 鸟 云]。要装 cwebp。结果写进 public/haitu/*.webp
import { spawnSync } from 'node:child_process';
import { mkdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { 兽图, 树图, 物图, 鸟图, 云图 } from '../../src/命运/海图/图集.ts';
import { 成png, 拼, 渗 } from './diao.ts';
import { 名单, 拍云, 拍兽, 拍树, 拍物, 拍鸟 } from './pai.ts';

const 处 = fileURLToPath(new URL('../../public/haitu/', import.meta.url)); mkdirSync(处, { recursive: true });
const 类们 = { 兽: [拍兽, 兽图, 'shou'], 树: [拍树, 树图, 'shu'], 物: [拍物, 物图, 'wu'], 鸟: [拍鸟, 鸟图, 'niao'], 云: [拍云, 云图, 'yun'] } as const;
for (const [类, [拍法, 格, 名]] of Object.entries(类们)) {
  if (process.argv.length > 2 && !process.argv.includes(类)) continue;
  const t = Date.now(), 图 = 拼(名单[类].flatMap((k) => Array.from({ length: 格.帧 }, (_, i) => 渗((拍法 as (n: string, f: number) => ReturnType<typeof 拍兽>)(k, i), 类 === '云' ? 10 : 4))), 格.列), 稿 = join(tmpdir(), `haitu-${名}.png`), 出 = join(处, `${名}.webp`);
  writeFileSync(稿, 成png(图)); const r = spawnSync('cwebp', [...(类 === '云' ? ['-q', '88', '-alpha_q', '100', '-exact'] : ['-lossless', '-exact', '-z', '9']), '-quiet', 稿, '-o', 出]); rmSync(稿); if (r.status) throw new Error(String(r.stderr));
  console.log(类, `${图.宽}×${图.高}`, `${Math.round(statSync(出).size / 1024)} KB`, `${((Date.now() - t) / 1000).toFixed(1)} 秒`);
}
