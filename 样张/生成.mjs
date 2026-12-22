// 把本体和算法合进一个能直接打开的网页：node 样张/生成.mjs
import { readFileSync as 读, writeFileSync as 写 } from 'node:fs';
const 处 = (名) => new URL(名, import.meta.url);
const 本体 = 读(处('../世界/经济本体.mjs'), 'utf8').replace('export default', 'const 本体 =');
const 算法 = 读(处('../世界/经济.mjs'), 'utf8').replaceAll('export ', '');
const 图 = (名) => `'data:image/png;base64,${读(处('../世界/地图/' + 名 + '.png')).toString('base64')}'`;
const 填 = { '/*经济*/': 本体 + '\n' + 算法, '/*图*/null': `{ 海陆: ${图('海陆')}, 风: ${图('风')} }`, '/*画*/': 读(处('./画.js'), 'utf8'), '/*海*/': 读(处('./海.js'), 'utf8') };
写(处('./试玩.html'), Object.entries(填).reduce((页, [处所, 文]) => 页.replace(处所, () => 文), 读(处('./试玩.模板.html'), 'utf8')));
// 页面里的脚本有语法错就当场报出来
const { Script } = await import('node:vm');
new Script(读(处('./试玩.html'), 'utf8').match(/<script[^>]*>([\s\S]*)<\/script>/)[1], { filename: '试玩.html' });
