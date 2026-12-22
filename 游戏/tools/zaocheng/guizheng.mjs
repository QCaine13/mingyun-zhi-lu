// 把一份港口 JSON 按标准格式重存（内容不变）：node tools/zaocheng/guizheng.mjs <id…>
import { readFileSync, writeFileSync } from 'node:fs';
import { parsePort, formatPort } from '../../src/port/format.ts';
import { syncNpcRegistry, syncPropRegistry } from '../contentFiles.ts';
syncPropRegistry(); syncNpcRegistry();
for (const id of process.argv.slice(2)) { const p = new URL(`../../src/content/ports/${id}.json`, import.meta.url), 前 = readFileSync(p, 'utf8'), 后 = formatPort(parsePort(前)); if (前 !== 后) writeFileSync(p, 后); console.log(id, 前 === 后 ? '本来就合格' : '重存了'); }
