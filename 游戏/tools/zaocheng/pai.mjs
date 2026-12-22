// 给一座城拍照（要开着开发服务器，并且有一个打开的页面）。几个人同时拍会自动排队。
// node tools/zaocheng/pai.mjs <港口 id> <存到.png> [--看=x,z[,zoom]] [--时=dawn|day|dusk|night] [--人=x,z] [--大=1400x900]
import { mkdirSync, rmdirSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
const [id, 存] = process.argv.slice(2), 参 = (名) => process.argv.find((a) => a.startsWith(`--${名}=`))?.slice(名.length + 3);
if (!id || !存) { console.error('用法：node tools/zaocheng/pai.mjs <港口 id> <存到.png> [--看=x,z,zoom] [--时=day] [--人=x,z]'); process.exit(2); }
const 数 = (s) => s?.split(/[,x]/).map(Number), 看 = 数(参('看')), 人 = 数(参('人')), 大 = 数(参('大')) ?? [1400, 900];
const 单 = { time: 参('时') ?? 'day', width: 大[0], height: 大[1], ...(看 ? { view: { x: 看[0], z: 看[1], ...(看[2] ? { zoom: 看[2] } : {}) } } : {}), ...(人 ? { hero: { x: 人[0], z: 人[1] } } : {}) };
const 锁 = join(tmpdir(), 'zaocheng-pai.lock'), 等 = (ms) => new Promise((r) => setTimeout(r, ms));
for (let i = 0; ; i++) { try { mkdirSync(锁); break; } catch { try { if (Date.now() - statSync(锁).mtimeMs > 60000) rmdirSync(锁); } catch { /* 刚好被别人放开 */ } if (i > 300) { console.error('排队太久'); process.exit(1); } await 等(500); } }
try {
  for (let i = 0; i < 6; i++) {
    const r = await fetch(`http://localhost:5198/__ports/${id}/screenshot`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(单) }).catch((e) => ({ ok: false, status: 0, text: async () => String(e) }));
    if (r.ok) { writeFileSync(存, Buffer.from(await r.arrayBuffer())); console.log('好', 存); process.exitCode = 0; break; }
    console.error(r.status, (await r.text()).slice(0, 600)); process.exitCode = 1; if (r.status >= 400 && r.status < 500) break; // 图本身有错，重拍也没用
    await 等(2500); // 页面正在重新载入，等一等
  }
} finally { rmdirSync(锁); }
