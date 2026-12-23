// 法式房子的样图：每种房子一栋，只用来看图，不是城。
// 运行：node tools/zaocheng/样板/法国.mjs   先写到 src/content/ports/style-test-french.json，拍完照挪回本目录
import { 开城 } from '../ku.mjs';
const 城 = 开城({ id: 'style-test-french', 名: '法样', 样式: 'french', 宽: 64, 深: 70, 底: 2, 地: 'g', 边: { south: 'water' }, 说明: '法国建筑样板：每种房子一栋，供截图。不是城。' });
城.铺(0, 17, 64, 5, 'c').铺(0, 36, 64, 4, 'c').铺(0, 54, 64, 4, 'c').铺(0, 58, 64, 12, '~');
城.楼('notre', '大教堂', 'temple', 2, 2, 10, 14, 1, { floorHeight: 5, wall: 'stone', features: ['belltower'] });
城.楼('dome', '圆顶教堂', 'temple', 15, 6, 9, 9, 1, { floorHeight: 5, roof: 'dome', wall: 'stone', variant: 2 });
城.楼('gong', '王宫', 'palace', 27, 7, 16, 8, 2, { floorHeight: 3.2, roof: 'hip', wall: 'stone', variant: 2 });
城.楼('zhong', '钟楼', 'landmark', 46, 10, 4, 4, 5, { floorHeight: 2.8, roof: 'flat', wall: 'stone', features: ['belltower'] });
城.楼('xiao', '堂区教堂', 'temple', 53, 6, 7, 9, 1, { floorHeight: 5, wall: 'stone', features: ['belltower'], variant: 1 });
[['h1', 'house', 4, 3, 'stone', 'gable', 0], ['h2', 'shop', 5, 3, 'plaster', 'gable', 1], ['h3', 'shop', 4, 4, 'stone', 'gable', 6], ['h4', 'house', 4, 3, 'timber', 'gable', 3], ['h5', 'tavern', 5, 2, 'timber', 'gable', 4], ['h6', 'tavern', 6, 3, 'plaster', 'hip', 10], ['h7', 'inn', 7, 3, 'stone', 'hip', 3], ['h8', 'shop', 5, 3, 'brick', 'gable', 13], ['h9', 'house', 7, 2, 'brick', 'hip', 8]].reduce((x, [id, kind, w, f, wall, roof, variant]) => { 城.楼(id, id, kind, x, 29, w, 5, f, { wall, roof, variant }); return x + w + (x > 28 ? 2 : 0); }, 2);
城.楼('bank', '钱庄', 'bank', 2, 47, 6, 5, 2, { floorHeight: 2.8, roof: 'hip', wall: 'stone', variant: 1 });
城.楼('market', '交易所', 'market', 10, 47, 8, 5, 2, { roof: 'hip', wall: 'stone', variant: 6 });
城.楼('ware', '石仓', 'warehouse', 20, 46, 6, 6, 3, { wall: 'stone', variant: 2 });
城.楼('harbor', '海关', 'harbor', 28, 47, 6, 5, 2, { roof: 'hip', wall: 'plaster', variant: 5 });
城.楼('bao', '城堡', 'landmark', 38, 43, 10, 8, 2, { floorHeight: 3, roof: 'flat', wall: 'stone', features: ['crenellated'], variant: 1 });
城.楼('yard', '船厂', 'shipyard', 52, 46, 8, 6, 1, { floorHeight: 3.4, variant: 0 });
for (const b of 城.buildings) if (!['h4', 'h5', 'ware', 'yard'].includes(b.id)) b.roofTile = 'slate';
城.点('kan', 'look-out', '看', 30, 38).块('matou', '码头', ['quay'], [[0, 54, 64, 4]]).泊(30, 57).生(30, 38);
城.写();
