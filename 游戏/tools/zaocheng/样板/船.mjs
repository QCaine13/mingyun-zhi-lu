// 船和炮的样图：十种船各一条收帆、一条张帆（木排没有帆，两条一样），岸上摆炮。只用来看图和给测试当凭据，不是城。
// 运行：node tools/zaocheng/样板/船.mjs   先写到 src/content/ports/style-test-ships.json，拍完照挪回本目录
import { 开城 } from '../ku.mjs';
const 城 = 开城({ id: 'style-test-ships', 名: '船样', 样式: 'northern', 宽: 76, 深: 66, 底: 4, 地: 'Q', 边: { south: 'water' }, 说明: '十种船的样图：上半收帆，下半张帆。不是城。' });
城.铺(0, 10, 76, 56, '~');
const 船们 = [['fluyt', 16, 4.6, 10, 16], ['indiaman', 20, 6, 32, 16], ['bezaisen', 14, 4.6, 53, 16], ['kaag', 7, 2.4, 68, 16], ['galley', 20, 3.2, 12, 27], ['tartana', 11, 3.2, 32, 27], ['gondola', 7, 1, 46, 27], ['wasen', 6, 1.5, 58, 27], ['raft', 12, 3.4, 68, 28], ['padewakang', 12, 3.8, 32, 34]];
for (const [k, l, b, x, z] of 船们) for (const [i, sails] of ['furled', 'set'].entries()) 城.船(`${k}-${sails}`, x, z + i * 25, l, b, k, { sails });
城.楼('peng', null, 'house', 2, 0, 5, 4, 1).点('kan', 'look-out', '看船', 20, 8);
城.摆多('cannon', [[14, 5], [17, 5, { rot: 90 }], [20, 5, { rot: 180 }], [23, 5, { rot: 270 }]]);
城.块('matou', '码头', ['quay'], [[0, 6, 76, 4]]).泊(38, 9).生(38, 7);
城.写();
