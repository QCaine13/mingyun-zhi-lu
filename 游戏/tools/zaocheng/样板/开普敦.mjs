// 开普敦的房子样图（1700 年前后）：草顶白墙的住家、公司长屋、教堂、水磨坊、城堡。只用来看图，不是城。
// 运行：node tools/zaocheng/样板/开普敦.mjs   先写到 src/content/ports/style-test-kaipu.json，拍完照挪回本目录
import { 开城 } from '../ku.mjs';
const 城 = 开城({ id: 'style-test-kaipu', 名: '开普敦样', 样式: 'northern', 宽: 64, 深: 70, 底: 2, 地: 'g', 边: { south: 'water' }, 说明: '开普敦的房子样板：每种一栋，供截图。不是城。' });
城.铺(0, 17, 64, 4, 'e').铺(0, 29, 64, 4, 'e').铺(0, 42, 64, 4, 'e').铺(0, 60, 64, 4, 'c').铺(0, 64, 64, 6, '~');
const 开普 = { wall: 'whitewash', roofTile: 'plastered' };
const 房 = (id, 名, kind, x, z, w, d, f = 1, o = {}) => 城.楼(id, 名, kind, x, z, w, d, f, { ...开普, floorHeight: 2.6, ...o });
房('jiao', '教堂', 'temple', 2, 7, 7, 10, 1, { floorHeight: 3.6, variant: 0 });
房('jiao2', '教堂（钟架）', 'temple', 12, 7, 8, 10, 1, { floorHeight: 3.6, features: ['belltower'], variant: 1 });
房('yuan', '酒庄大屋', 'palace', 23, 11, 15, 6, 1, { floorHeight: 2.9, variant: 0 });
房('cang', '酒窖', 'warehouse', 41, 12, 12, 5, 1, { floorHeight: 2.8, variant: 1 });
房('mo', '水磨坊', 'landmark', 55, 12, 7, 5, 1, { floorHeight: 3, variant: 0 });
房('h1', null, 'house', 2, 24, 7, 5, 1, { variant: 0 }); 房('h2', null, 'house', 11, 24, 9, 5, 1, { variant: 1 }); 房('h3', '酒馆', 'tavern', 22, 24, 8, 5, 1, { variant: 2 }); 房('h4', null, 'house', 32, 25, 4, 4, 1, { variant: 3 });
房('h5', '铺子', 'shop', 38, 24, 6, 5, 1, { variant: 4 }); 房('h6', null, 'house', 46, 23, 5, 6, 1, { variant: 5 }); 房('h7', '客栈', 'inn', 53, 24, 9, 5, 2, { variant: 6 });
房('nu', '公司长屋（1679）', 'warehouse', 2, 36, 20, 6, 1, { floorHeight: 3, variant: 0 }); 房('yi', '医院', 'guild', 25, 36, 16, 6, 1, { floorHeight: 3, variant: 1 });
房('h8', null, 'house', 44, 37, 7, 5, 1, { roof: 'hip', variant: 2 }); 房('h9', null, 'house', 54, 37, 8, 5, 1, { variant: 7 });
城.楼('bao', '好望堡', 'landmark', 6, 48, 18, 10, 1, { wall: 'stone', roof: 'flat', floorHeight: 3.4, features: ['crenellated', 'belltower'], variant: 0 });
城.楼('bao2', '小堡', 'landmark', 31, 51, 9, 7, 1, { wall: 'stone', roof: 'flat', floorHeight: 2.8, features: ['crenellated', 'belltower'], variant: 1 });
城.楼('he', '荷兰砖房（比一比）', 'house', 45, 52, 4, 6, 3, { wall: 'brick', variant: 0 }); 城.楼('ha', '海关', 'harbor', 52, 53, 8, 5, 2, { wall: 'plaster', roof: 'hip', variant: 0 });
城.点('kan', 'look-out', '看', 30, 61).块('matou', '码头', ['quay'], [[0, 60, 64, 4]]).泊(30, 63).生(30, 61);
城.写();
