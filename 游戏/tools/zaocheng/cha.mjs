// 验一座城：node tools/zaocheng/cha.mjs <港口 id> [--现场]
// 离线：布局检查、人物验收、和 城.ts 的约定（铺子楼、客栈、带信人、上船点都在）。--现场 再加开着页面的检查（要开发服务器）。
import { execFile } from 'node:child_process';
import { mkdirSync, readFileSync, rmdirSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { coverageReport, hiddenMap, walkGraph } from '../../src/port/analyze.ts';
import { parsePort } from '../../src/port/format.ts';
import { syncNpcRegistry, syncPropRegistry } from '../contentFiles.ts';
import { 方案 } from '../../src/命运/城.ts';
const id = process.argv[2], 现场 = process.argv.includes('--现场');
if (!id) { console.error('用法：node tools/zaocheng/cha.mjs <港口 id> [--现场]'); process.exit(2); }
const 根 = new URL('../../', import.meta.url).pathname, 跑 = (参) => new Promise((r) => execFile('node', 参, { cwd: decodeURIComponent(根), maxBuffer: 1 << 26, timeout: 170000 }, (e, o, x) => r({ 码: e ? (e.code ?? 1) : 0, 出: o + x })));
const 图 = JSON.parse(readFileSync(new URL(`../../src/content/ports/${id}.json`, import.meta.url), 'utf8')), 错 = [];
const [名, 城] = Object.entries(方案).find(([, c]) => c.港 === id) ?? [];
if (!城) 错.push(`城.ts 里没有港口 ${id}`);
else {
  const 楼 = new Map(图.buildings.map((b) => [b.id, b])), 人 = new Set(图.npcs.map((n) => n.id));
  for (const k of [...Object.keys(城.铺), 城.栈]) { const b = 楼.get(k); if (!b) 错.push(`${名} 缺楼 ${k}`); else if (b.door !== 'south') 错.push(`${k} 的门不朝南，牌子会挂错地方`); }
  for (const k of Object.values(城.信)) if (!人.has(k)) 错.push(`${名} 缺带信人 ${k}`);
  if (图.spots.filter((s) => s.kind === 'berth').length !== 1) 错.push('上船点（berth）要正好一个');
}
console.log(错.length ? `约定 不过\n  ${错.join('\n  ')}` : '约定 过');
// 现场检查一次只让一个人跑（页面忙不过来会超时）；超时是“没查成”，不是毛病，自动再试两次
const 锁 = join(tmpdir(), 'zaocheng-cha.lock'), 歇 = (ms) => new Promise((r) => setTimeout(r, ms));
async function 查现场() {
  for (let i = 0; ; i++) { try { mkdirSync(锁); break; } catch { try { if (Date.now() - statSync(锁).mtimeMs > 400000) rmdirSync(锁); } catch { /* 刚好被别人放开 */ } if (i > 600) return { 码: 1, 出: 'SKIP 排队太久，没查成' }; await 歇(1000); } }
  try { let r; for (let i = 0; i < 3; i++) { r = await 跑(['tools/port-check/cli.ts', id, '--dev-url', 'http://localhost:5198', '--require-live']); if (!/timed out|not available/.test(r.出)) break; await 歇(4000); } return r; } finally { rmdirSync(锁); }
}
const [布, 人长, 人短] = await Promise.all([跑(['tools/port-check/cli.ts', id, '--offline']), 跑(['tools/npc-check/cli.ts', id, '--acceptance']), 跑(['tools/npc-check/cli.ts', id])]);
// 总检查用的是短的那种，种子不同，两种都要过
const 人物 = 人长.码 ? 人长 : 人短.码 ? 人短 : 人长;
syncPropRegistry(); syncNpcRegistry();
try {
  const L = parsePort(JSON.stringify(图)), 密 = coverageReport(L), W = walkGraph(L), 到 = W.reach(Math.floor(L.spawn.x), Math.floor(L.spawn.z)), 比 = (eye) => { const h = hiddenMap(L, 0, eye).hidden; let a = 0, n = 0; for (let k = 0; k < h.length; k++) if (到[k]) { n++; a += h[k]; } return `${((a / n) * 100).toFixed(0)}%`; };
  console.log(`密度 楼占地 ${(密.coverage * 100).toFixed(0)}%（≤25），最密一窗 ${((密.worst?.coverage ?? 0) * 100).toFixed(0)}%（≤40，在 ${密.worst?.x},${密.worst?.z} 起 16×16），挡脚 ${比(0)}（≤25），挡人 ${比(1)}（16 以下现场才稳过）`);
} catch (e) { console.log('密度 没算出来：', e.message.slice(0, 200)); }
console.log(人物.出.split('\n').find((l) => /budget/.test(l))?.trim().slice(0, 200) ?? '');
const 活 = 现场 ? await 查现场() : null;
const 挑 = (s) => s.split('\n').filter((l) => /FAIL|SKIP|^\s*- \[|rror/.test(l)).map((l) => l.slice(0, 420)).join('\n');
for (const [n, r] of [['布局', 布], ['人物', 人物], ['现场', 活]]) if (r) console.log(`${n} ${r.码 ? (/timed out|排队太久/.test(r.出) ? '没查成（页面忙，等会儿再跑）' : '不过') : '过'}${r.码 ? `\n${挑(r.出) || r.出.slice(-1500)}` : ''}`);
process.exitCode = 错.length || 布.码 || 人物.码 || 活?.码 ? 1 : 0;
