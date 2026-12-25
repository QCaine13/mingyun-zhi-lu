// 把“平常年景”算好存下来：先让市场跑六百季找到平衡，压短了写进 静底.mjs，开局、测试、量平都从那儿起步。
// 动了本体里的地、路、技术、想要以后跑一次：node 世界/算底.mjs（调平.mjs --写 会自己接着跑）。忘了跑也不会错，只是开局要多等几秒，平衡.test.mjs 会提醒。
import { writeFileSync } from 'node:fs';
import 本体 from './经济本体.mjs';
import { 从头跑, 指纹 } from './经济.mjs';
import { 打包 } from './打包.mjs';
const { 世, 册 } = 打包(从头跑(本体), { 合并: true }), 短 = (_, v) => (typeof v === 'number' && !Number.isInteger(v) ? +v.toPrecision(5) : v);
const 文 = `// 算底.mjs 算出来的，别手改\nexport default ${JSON.stringify({ 指纹: 指纹(本体), 册, 世: JSON.stringify(世, 短) })};\n`;
writeFileSync(new URL('./静底.mjs', import.meta.url), 文); console.log(`写好了：${Object.keys(本体.地).length} 座城，${Math.round(文.length / 1000)} 千字`);
