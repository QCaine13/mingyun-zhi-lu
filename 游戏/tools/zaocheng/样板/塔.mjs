// 四种中式塔：泉州石塔、福州乌塔、福州白塔、宁波木檐塔。只用来看图，不是城。
// 运行：node tools/zaocheng/样板/塔.mjs   先写到 src/content/ports/style-test-ta.json，拍完照挪回本目录
import { 开城 } from '../ku.mjs';
const 城 = 开城({ id: 'style-test-ta', 名: '塔样', 样式: 'chinese', 宽: 40, 深: 24, 底: 2, 地: 'g', 边: { south: 'water' }, 说明: '中式塔样板，从左到右：花岗石、深色石、白灰、砖身木檐' });
城.铺(0, 12, 40, 6, 'c').铺(0, 18, 40, 6, '~');
for (const [i, [wall, roofTile]] of [['stone', 'terracotta'], ['stone', 'slate'], ['whitewash', 'slate'], ['brick', 'slate']].entries()) 城.楼(`ta-${i}`, null, 'landmark', 3 + i * 10, 6, 4, 4, 5, { roof: 'hip', wall, roofTile, features: ['belltower'], floorHeight: 2.4, variant: 11 });
城.点('kan', 'look-out', '看', 20, 14).块('matou', '码头', ['quay'], [[0, 13, 40, 4]]).泊(20, 17).生(20, 14);
城.写();
