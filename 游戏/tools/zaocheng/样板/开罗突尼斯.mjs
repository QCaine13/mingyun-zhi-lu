// 样板港：arabian 里两种 1700 年前后的地方房子。上半（北）是开罗：roofTile 'slate'；下半（南）是突尼斯：roofTile 'glazed'。
// 凭一般知识画的。跑一遍写出 src/content/ports/style-test-cairo.json，拍完照把 json 挪回这个文件夹。
import { 开城 } from '../ku.mjs';
const 城 = 开城({ id: 'style-test-cairo', 名: '样板·开罗突尼斯', 样式: 'arabian', 宽: 76, 深: 66, 底: 2, 地: 'e', 边: { south: 'water' }, 说明: '样板港：开罗（石板瓦）和突尼斯（琉璃瓦）两种房子，没有进游戏。' });
城.铺(0, 60, 76, 3, 'Q').铺(0, 63, 76, 3, '~').铺(0, 9, 76, 4, 'f').铺(0, 22, 76, 4, 'e').铺(0, 41, 76, 4, 'f').铺(0, 52, 76, 3, 'f');
// —— 开罗 ——
const 开 = (id, 名, kind, x, z, w, d, f, o = {}) => 城.楼(id, 名, kind, x, z, w, d, f, { roof: 'flat', roofTile: 'slate', wall: 'stone', floorHeight: 2.6, features: [], ...o });
开('k-mosque', '苏丹清真寺', 'temple', 2, 0, 11, 10, 2, { roof: 'dome', features: ['belltower'], variant: 0, floorHeight: 2.9 });
开('k-gate', '祖韦拉门', 'landmark', 16, 5, 9, 5, 3, { features: ['crenellated', 'belltower'], wall: 'brick', variant: 1, floorHeight: 2.5 });
开('k-wikala', '商栈', 'inn', 28, 1, 9, 9, 3, { variant: 2 });
开('k-sabil', '水房学堂', 'landmark', 40, 6, 4, 4, 2, { features: ['arcade'], variant: 0, floorHeight: 2.9 });
开('k-palace', '贵人宅', 'palace', 47, 2, 9, 8, 2, { wall: 'brick', variant: 5, floorHeight: 2.9 });
开('k-mosque2', '小清真寺', 'temple', 59, 3, 7, 7, 2, { roof: 'dome', features: ['belltower'], wall: 'brick', variant: 6 });
开('k-tomb', '圣陵', 'landmark', 69, 5, 5, 5, 1, { variant: 4, floorHeight: 3.6 });
开('k-h1', null, 'house', 2, 17, 5, 5, 3, { variant: 0 });
开('k-shop1', '香料铺', 'shop', 7, 18, 6, 4, 3, { variant: 2, wall: 'brick' });
开('k-h2', null, 'house', 14, 17, 4, 5, 2, { variant: 7, wall: 'plaster' });
开('k-qasaba', '有顶的市街', 'market', 20, 15, 9, 7, 2, { variant: 1 });
开('k-tavern', '咖啡馆', 'tavern', 31, 18, 6, 4, 2, { variant: 3, wall: 'brick' });
开('k-h3', null, 'house', 37, 17, 3, 5, 3, { variant: 4 });
开('k-shop2', '布铺', 'shop', 41, 18, 5, 4, 2, { variant: 9, wall: 'plaster' });
开('k-bank', '钱庄', 'bank', 48, 16, 6, 6, 2, { variant: 6, floorHeight: 3 });
开('k-h4', null, 'house', 56, 15, 8, 7, 3, { variant: 11 });
开('k-ware', '货仓', 'warehouse', 66, 17, 7, 5, 2, { variant: 8, wall: 'adobe' });
// —— 突尼斯 ——
const 突 = (id, 名, kind, x, z, w, d, f, o = {}) => 城.楼(id, 名, kind, x, z, w, d, f, { roof: 'flat', roofTile: 'glazed', wall: 'whitewash', floorHeight: 2.6, features: [], ...o });
突('t-jami', '橄榄树清真寺', 'temple', 2, 29, 13, 12, 1, { features: ['belltower'], variant: 0, floorHeight: 3.6 });
突('t-zawiya', '圣人墓', 'temple', 18, 34, 8, 7, 1, { roof: 'hip', variant: 0, floorHeight: 3.3 });
突('t-mahrez', '白穹顶寺', 'temple', 29, 32, 9, 9, 1, { roof: 'dome', features: ['belltower'], variant: 0, floorHeight: 4 });
突('t-funduq', '客栈', 'inn', 41, 33, 8, 8, 2, { variant: 3 });
突('t-saint', '小圣墓', 'landmark', 52, 37, 4, 4, 1, { variant: 1, floorHeight: 3 });
突('t-dar1', '大宅', 'palace', 59, 32, 9, 9, 2, { variant: 4 });
突('t-minaret', '八角塔', 'landmark', 71, 37, 3, 3, 5, { features: ['belltower'], variant: 2 });
突('t-h1', null, 'house', 2, 47, 5, 5, 2, { variant: 0 });
突('t-h2', null, 'house', 7, 48, 4, 4, 1, { variant: 5 });
突('t-shop', '毡帽铺', 'shop', 12, 48, 6, 4, 2, { variant: 2 });
突('t-suq', '有顶的市街', 'market', 20, 47, 13, 5, 1, { variant: 1, floorHeight: 3.2 });
突('t-cafe', '咖啡馆', 'tavern', 35, 48, 5, 4, 1, { variant: 7, floorHeight: 3 });
突('t-h3', null, 'house', 41, 47, 6, 5, 2, { variant: 10 });
突('t-h4', null, 'house', 48, 47, 4, 5, 2, { variant: 12 });
突('t-tower', '老方塔', 'landmark', 54, 49, 3, 3, 5, { features: ['belltower'], variant: 0, wall: 'stone' });
突('t-office', '港务', 'harbor', 59, 48, 6, 4, 2, { variant: 9 });
突('t-ware', '货仓', 'warehouse', 67, 47, 7, 5, 1, { variant: 1, floorHeight: 3.2 });
城.点('kan', 'look-out', '看', 38, 44).块('matou', '码头', ['quay'], [[0, 60, 76, 3]]).泊(38, 62).生(38, 44);
城.写();
