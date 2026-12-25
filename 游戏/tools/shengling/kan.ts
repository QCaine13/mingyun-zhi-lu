// 看样：node tools/shengling/kan.ts 输出.png 兽|树|物|鸟 名字,名字(或 全) 帧,帧 放大 列
import { writeFileSync } from 'node:fs';
import { 拍兽, 拍树, 拍物, 拍鸟, 拍云, 名单 } from './pai.ts';
import { 拼, 成png, 空图 } from './diao.ts';
const [, , 出, 类 = '兽', 名 = '全', 帧 = '0', 倍 = '1', 列 = '8'] = process.argv, 名们 = 名 === '全' ? 名单[类] : 名.split(',');
const 图们 = 名们.flatMap((k) => 帧.split(',').map((i) => ({ 兽: 拍兽, 树: 拍树, 物: 拍物, 鸟: 拍鸟, 云: 拍云 })[类]!(k, +i)));
const 大 = 拼(图们, +列), n = +倍, 放 = 空图(大.宽 * n, 大.高 * n), 底 = 类 === '物' || 类 === '云' || 类 === '鸟' ? [40, 120, 150] : [96, 138, 70];
for (let y = 0; y < 放.高; y++) for (let x = 0; x < 放.宽; x++) { const i = (Math.floor(y / n) * 大.宽 + Math.floor(x / n)) * 4, a = 大.数[i + 3] / 255; for (let c = 0; c < 3; c++) 放.数[(y * 放.宽 + x) * 4 + c] = 大.数[i + c] * a + 底[c] * (1 - a); 放.数[(y * 放.宽 + x) * 4 + 3] = 255; }
writeFileSync(出, 成png(放));
