// 天津、旅顺、广州、台湾府要用的几种地方房子：北方青砖硬山、岭南镬耳屋、茅草房、多层楼阁、鼓楼、光塔。只用来看图，不是城。
// 运行：node tools/zaocheng/样板/北方岭南.mjs   先写到 src/content/ports/style-test-beifang.json，拍完照挪回本目录
import { 开城 } from '../ku.mjs';
const 城 = 开城({ id: 'style-test-beifang', 名: '北方岭南样', 样式: 'chinese', 宽: 64, 深: 82, 底: 2, 地: 'e', 边: { south: 'water' }, 说明: '地方房子样板，从北往南四排：多层楼阁和光塔；北方青砖硬山和鼓楼；岭南镬耳屋；台湾的竹墙茅草房、旅顺的海草房' });
城.铺(0, 0, 64, 76, 'g').铺(0, 14, 64, 5, 'c').铺(0, 33, 64, 5, 'c').铺(0, 52, 64, 5, 'c').铺(0, 71, 64, 5, 'e').铺(0, 76, 64, 6, '~');

const 北 = { wall: 'brick', roofTile: 'slate', features: ['crenellated'] };
城.楼('bei-miao', '天后宫', 'temple', 1, 24, 8, 8, 1, { ...北, variant: 1 })
  .楼('bei-ya', '衙门', 'palace', 11, 24, 9, 8, 1, { ...北, roof: 'hip', variant: 0 })
  .楼('bei-zhai', '大宅', 'house', 22, 25, 7, 7, 1, { ...北, variant: 2 })
  .楼('bei-jia', '住家', 'house', 31, 28, 5, 4, 1, { ...北, variant: 5 })
  .楼('bei-ping', '平顶土房', 'house', 38, 28, 4, 4, 1, { ...北, roof: 'flat', variant: 3 })
  .楼('bei-pu', '布铺', 'shop', 44, 28, 5, 4, 2, { ...北, features: ['crenellated', 'sign'], variant: 1 })
  .楼('bei-gulou', '鼓楼', 'landmark', 51, 25, 7, 7, 2, { ...北, roof: 'hip', floorHeight: 3.1, variant: 0 })
  .楼('bei-cang', '粮仓', 'warehouse', 59, 27, 4, 5, 1, { ...北, variant: 6 });

const 南 = { wall: 'brick', roofTile: 'plastered', features: ['crenellated'] };
城.楼('nan-miao', '海神庙', 'temple', 1, 42, 8, 9, 1, { ...南, roofTile: 'glazed', variant: 1 })
  .楼('nan-hang', '洋行', 'guild', 11, 43, 8, 8, 1, { ...南, variant: 0 })
  .楼('nan-jia', '住家', 'house', 21, 47, 4, 4, 1, { ...南, variant: 1 })
  .楼('nan-lou', '楼房', 'house', 27, 47, 5, 4, 2, { ...南, variant: 6 })
  .楼('nan-pu', '瓷器铺', 'shop', 34, 47, 5, 4, 2, { ...南, features: ['crenellated', 'sign'], variant: 5 })
  .楼('nan-cha', '茶栈', 'warehouse', 41, 46, 4, 5, 1, { ...南, ridge: 'z', variant: 2 })
  .楼('nan-guan', '税馆', 'harbor', 47, 46, 6, 5, 1, { ...南, roof: 'hip', variant: 3 })
  .楼('nan-ta', '光塔', 'landmark', 53, 9, 4, 4, 5, { wall: 'plaster', roofTile: 'plastered', roof: 'dome', features: ['belltower'], floorHeight: 2.4, variant: 0 });

const 草 = { roofTile: 'plastered' };
城.楼('tai-jia', '竹屋', 'house', 1, 65, 5, 4, 1, { ...草, wall: 'adobe', variant: 0 })
  .楼('tai-jia2', '竹屋', 'house', 8, 65, 4, 4, 1, { ...草, wall: 'timber', variant: 3 })
  .楼('tai-pu', '米铺', 'shop', 14, 65, 5, 4, 1, { ...草, wall: 'adobe', features: ['sign'], variant: 4 })
  .楼('tai-cang', '糖仓', 'warehouse', 21, 64, 5, 5, 1, { ...草, wall: 'timber', ridge: 'z', variant: 1 })
  .楼('tai-chang', '船寮', 'shipyard', 28, 64, 7, 5, 1, { ...草, wall: 'timber', variant: 2 })
  .楼('hai-jia', '海草房', 'house', 38, 65, 5, 4, 1, { ...草, wall: 'stone', variant: 2 })
  .楼('hai-jia2', '海草房', 'house', 45, 65, 6, 4, 1, { ...草, wall: 'stone', variant: 4 })
  .楼('hai-jiu', '酒馆', 'tavern', 53, 65, 5, 4, 1, { ...草, wall: 'stone', variant: 1 })
  .楼('hai-cang', '渔仓', 'warehouse', 60, 64, 4, 5, 1, { ...草, wall: 'stone', ridge: 'z', variant: 0 });

城.楼('lou-hong', '镇海楼', 'landmark', 4, 7, 9, 6, 5, { roof: 'hip', wall: 'plaster', roofTile: 'glazed', floorHeight: 2.3, variant: 1 })
  .楼('lou-mu', '木楼', 'landmark', 18, 8, 6, 5, 3, { roof: 'hip', wall: 'timber', roofTile: 'slate', floorHeight: 2.6, variant: 2 })
  .楼('lou-si', '四层木楼', 'landmark', 29, 8, 5, 5, 4, { roof: 'hip', wall: 'timber', roofTile: 'slate', floorHeight: 2.4, variant: 4 })
  .楼('lou-bai', '白墙楼', 'landmark', 39, 8, 7, 5, 3, { roof: 'hip', wall: 'whitewash', roofTile: 'slate', floorHeight: 2.6, variant: 0 });
城.点('kan', 'look-out', '看', 32, 16).块('matou', '码头', ['quay'], [[0, 71, 64, 5]]).泊(32, 75).生(32, 54);
城.写();
