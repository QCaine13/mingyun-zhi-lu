// 朝鲜房子的样图：每种房子一栋，只用来看图，不是城。
// 运行：node tools/zaocheng/样板/朝鲜.mjs   先写到 src/content/ports/style-test-korean.json，拍完照挪回本目录
import { 开城 } from '../ku.mjs';
const 城 = 开城({ id: 'style-test-korean', 名: '朝样', 样式: 'korean', 宽: 60, 深: 62, 底: 2, 地: 'g', 边: { south: 'water' }, 说明: '朝鲜建筑样板：每种房子一栋，供截图。不是城。' });
城.铺(0, 13, 60, 4, 'e').铺(0, 25, 60, 4, 'e').铺(0, 36, 60, 4, 'e').铺(0, 47, 60, 5, 'e').铺(0, 52, 60, 10, '~');
const 草 = { roofTile: 'plastered', wall: 'adobe', floorHeight: 2.1, roof: 'hip' }, 瓦 = { roofTile: 'slate', wall: 'plaster', floorHeight: 2.4 }, 官 = { roofTile: 'slate', wall: 'plaster', floorHeight: 3, roof: 'hip' };
// 官家和寺庙
城.楼('gaek', '客舍', 'palace', 2, 6, 15, 6, 1, 官);
城.楼('si', '寺', 'temple', 20, 6, 8, 6, 1, { ...官, floorHeight: 3.2, variant: 1 });
城.楼('ting', '永嘉台', 'landmark', 32, 6, 6, 5, 1, { ...官, floorHeight: 4 });
城.楼('men', '镇城门', 'landmark', 42, 6, 8, 5, 1, { ...官, floorHeight: 3.4, features: ['crenellated'] });
城.楼('jiao', '四角亭', 'landmark', 53, 7, 4, 4, 1, { ...官, floorHeight: 3, roof: 'dome' });
// 草家
[['c1', '草家一', 'house', 4, 3, 0], ['c2', '草家二', 'house', 5, 4, 1], ['c3', '酒幕', 'tavern', 6, 4, 2], ['c4', '米铺', 'shop', 5, 4, 3], ['c5', '草家三', 'house', 3, 4, 4], ['c6', '客栈', 'inn', 7, 4, 5], ['c7', '草家四', 'house', 6, 3, 7], ['c8', '草亭', 'landmark', 4, 4, 0]].reduce((x, [id, 名, kind, w, d, variant]) => { 城.楼(id, 名, kind, x, 24 - d, w, d, 1, { ...草, variant, features: id === 'c2' || id === 'c7' ? ['chimney'] : [] }); return x + w + 2; }, 2);
// 瓦屋
[['w1', '瓦屋一', 'house', 5, 4, 'gable', 0], ['w2', '布铺', 'shop', 6, 4, 'gable', 1], ['w3', '瓷器集市', 'market', 8, 5, 'hip', 2], ['w4', '当铺', 'bank', 5, 4, 'hip', 3], ['w5', '客栈', 'inn', 7, 4, 'hip', 4], ['w6', '商馆', 'guild', 7, 5, 'hip', 5], ['w7', '旧瓦屋', 'house', 4, 4, 'gable', 6]].reduce((x, [id, 名, kind, w, d, roof, variant]) => { 城.楼(id, 名, kind, x, 35 - d, w, d, 1, { ...瓦, roof, variant, ...(id === 'w6' ? { floorHeight: 2.8 } : {}), ...(id === 'w7' ? { roofTile: 'terracotta', wall: 'stone', features: ['chimney'] } : {}) }); return x + w + 2; }, 2);
// 码头边和倭馆
城.楼('cang', '仓', 'warehouse', 2, 41, 6, 5, 1, { ...瓦, wall: 'stone', floorHeight: 2.8, roof: 'gable', variant: 1 });
城.楼('guan', '水营', 'harbor', 11, 41, 7, 5, 1, { ...官, variant: 2 });
城.楼('chuan', '船厂', 'shipyard', 21, 40, 7, 6, 1, { ...草, floorHeight: 2.8, variant: 0 });
城.楼('wo1', '漆器铺', 'shop', 34, 42, 5, 4, 2, { wall: 'timber', floorHeight: 2.1, variant: 0 });
城.楼('wo2', '铜铺', 'shop', 39, 42, 5, 4, 2, { wall: 'timber', floorHeight: 2.1, variant: 1 });
城.楼('wo3', '倭馆客栈', 'inn', 45, 42, 6, 4, 2, { wall: 'timber', floorHeight: 2.1, variant: 2 });
城.楼('wo4', '对马人的家', 'house', 53, 42, 4, 4, 1, { wall: 'timber', floorHeight: 2.4, variant: 3 });
// 小件
城.摆多('gate', [[24, 15], [25, 15]]);
for (let x = 30; x <= 40; x++) if (x !== 35) 城.摆(x === 30 || x === 40 ? 'tower' : 'wall', x, 38);
城.摆('gate', 35, 38);
城.摆多('lantern', [[8, 14], [19, 26], [36, 26], [16, 48], [44, 48], [30, 14]]).摆多('stall', [[24, 26], [26, 26], [28, 26]]).摆多('jars', [[46, 26], [8, 38]]).摆('well', 14, 26).摆('fountain', 30, 27);
城.摆多('tree', [[18, 9, { variant: 0 }], [29, 8, { variant: 1 }], [40, 9, { variant: 2 }], [51, 10, { variant: 3 }], [58, 9, { variant: 4 }], [58, 20, { variant: 2 }], [58, 32, { variant: 1 }]]);
for (let x = 0; x < 8; x++) 城.摆('balustrade', x, 51);
城.船('chuan1', 20, 57, 9, 3, 'junk').点('kan', 'look-out', '看', 30, 49).块('matou', '码头', ['quay'], [[0, 47, 60, 5]]).泊(30, 50).生(30, 49);
城.写();
