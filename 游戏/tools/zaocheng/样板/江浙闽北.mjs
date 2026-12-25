// 福州、宁波的房子样图：防火墙高出屋顶、灰瓦白墙。只用来看图，不是城。
// 运行：node tools/zaocheng/样板/江浙闽北.mjs   先写到 src/content/ports/style-test-huoqiang.json，拍完照挪回本目录
import { 开城 } from '../ku.mjs';
const 城 = 开城({ id: 'style-test-huoqiang', 名: '火墙样', 样式: 'chinese', 宽: 60, 深: 46, 底: 2, 地: 'g', 边: { south: 'water' }, 说明: '高出屋顶的防火墙样板，上排宁波马头墙，下排福州马鞍墙' });
城.铺(0, 15, 60, 5, 'c').铺(0, 34, 60, 5, 'c').铺(0, 39, 60, 7, '~');
for (const [i, [瓦, z]] of [['slate', 0], ['plastered', 20]].entries()) {
  城.楼(`da${i}`, '大宅', 'house', 1, z + 2, 9, 8, 1, { roof: 'gable', wall: 'whitewash', roofTile: 瓦, features: ['crenellated'] });
  城.楼(`h${i}`, '住家', 'house', 13, z + 8, 4, 4, 1, { roof: 'gable', wall: 'whitewash', roofTile: 瓦, features: ['crenellated'], variant: 1 });
  城.楼(`hh${i}`, '楼房', 'house', 19, z + 8, 5, 4, 2, { roof: 'gable', wall: 'whitewash', roofTile: 瓦, features: ['crenellated'], variant: 6 });
  城.楼(`s${i}`, '布铺', 'shop', 26, z + 8, 4, 4, 2, { roof: 'gable', wall: 'whitewash', roofTile: 瓦, features: ['crenellated'], variant: 3 });
  城.楼(`t${i}`, '酒楼', 'tavern', 32, z + 8, 6, 4, 2, { roof: 'gable', wall: 'timber', roofTile: 瓦, features: ['crenellated'], variant: 4 });
  城.楼(`w${i}`, '木行栈', 'warehouse', 40, z + 7, 6, 5, 1, { roof: 'gable', wall: 'whitewash', roofTile: 瓦, features: ['crenellated'], variant: 1 });
  城.楼(`g${i}`, '会馆', 'guild', 48, z + 4, 9, 8, 1, { roof: 'gable', wall: 'whitewash', roofTile: 瓦, features: ['crenellated'], variant: 1 });
}
城.点('kan', 'look-out', '看', 30, 17).块('matou', '码头', ['quay'], [[0, 34, 60, 5]]).泊(30, 38).生(30, 17);
城.写();
