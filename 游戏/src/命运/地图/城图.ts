// 港口地图：照着城的布局画一张手绘平面图。一格八个像素，街、水、台阶、屋顶、树、船都是真位置。
import type { PortLayout } from '../../port/layout.ts';
import { propFootprint } from '../../port/layout.ts';
import { hash2 } from '../../sea/coords.ts';

export const 格 = 8;
const 地色: Record<string, string> = { water: '#8fb3ad', quay: '#cdbd98', cobble: '#d6c69f', grass: '#a9b070', sand: '#e4d09a', earth: '#cfb27e', flagstone: '#ddd0ac', calcada: '#e0d6b8', brickpave: '#cda983' };
const 墨 = '#3f2815';
/** 屋顶按用处分色：做买卖的红，吃住的金，官署寺庙青灰，船厂褐，民居淡 */
const 顶色 = (类: string): [string, string] => ['shop', 'market', 'warehouse', 'bank'].includes(类) ? ['#c8613c', '#a34728'] : ['tavern', 'inn'].includes(类) ? ['#dda63e', '#b98128'] : 类 === 'shipyard' ? ['#93683f', '#74502e'] : 类 === 'house' ? ['#c7ae85', '#b0966c'] : ['#7487a0', '#5a6c85'];

export function 画城图(L: PortLayout): HTMLCanvasElement {
  const 布 = document.createElement('canvas'), W = L.width, D = L.depth; 布.width = W * 格; 布.height = D * 格;
  const g = 布.getContext('2d')!, 块 = (色: string, x: number, y: number, w: number, h: number) => { g.fillStyle = 色; g.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h)); };
  const 水 = (x: number, z: number) => x < 0 || z < 0 || x >= W || z >= D || L.ground[z][x] === 'water', 高 = (x: number, z: number) => L.elevation[z]?.[x] ?? 0;
  let 顶 = 1; for (const 行 of L.elevation) for (const h of 行) 顶 = Math.max(顶, h);
  for (let z = 0; z < D; z++) for (let x = 0; x < W; x++) {
    const 类 = L.ground[z][x], X = x * 格, Y = z * 格, 乱 = hash2(x, z, 11);
    块(地色[类] ?? '#d6c69f', X, Y, 格, 格);
    if (类 === 'water') { if (乱 < 0.16) { 块('#6f9894', X + 1, Y + 3, 3, 1); 块('#6f9894', X + 4, Y + 4, 3, 1); } continue; }
    g.globalAlpha = Math.min(0.3, (高(x, z) / 顶) * 0.3); 块('#fff6dc', X, Y, 格, 格); g.globalAlpha = 1; // 越高越亮
    if (类 === 'grass') { if (乱 < 0.4) 块('#8a9455', X + 乱 * 14, Y + 3, 1, 2); }
    else if (乱 < 0.3) 块('#00000018', X + 乱 * 20, Y + 2 + (乱 * 90) % 4, 2, 1);
  }
  // 台地的边：往南、往两侧掉下去的地方画一道短线，像老地图上的坡
  for (let z = 0; z < D; z++) for (let x = 0; x < W; x++) {
    if (水(x, z)) continue;
    const X = x * 格, Y = z * 格, h = 高(x, z), 阶 = L.stairs.some((s) => s.x === x && s.z === z);
    const 掉 = (dx: number, dz: number) => !水(x + dx, z + dz) && h - 高(x + dx, z + dz) > 0.35 && !阶 && !L.stairs.some((s) => s.x === x + dx && s.z === z + dz);
    if (掉(0, 1)) { 块('#7a5c38', X, Y + 格 - 2, 格, 2); for (let i = 1; i < 格; i += 3) 块('#7a5c38', X + i, Y + 格, 1, 3); }
    if (掉(1, 0)) 块('#7a5c38', X + 格 - 1, Y, 1, 格);
    if (掉(-1, 0)) 块('#7a5c38', X, Y, 1, 格);
    if (掉(0, -1)) 块('#7a5c38', X, Y, 格, 1);
    // 岸线
    if (水(x, z + 1)) { 块(墨, X, Y + 格 - 1, 格, 1); 块('#6f9894', X, Y + 格, 格, 2); }
    if (水(x, z - 1)) 块(墨, X, Y, 格, 1);
    if (水(x + 1, z)) 块(墨, X + 格 - 1, Y, 1, 格);
    if (水(x - 1, z)) 块(墨, X, Y, 1, 格);
  }
  for (const s of L.stairs) for (let i = 0; i < 格; i += 2) s.rise.endsWith('z') ? 块(i % 4 ? '#f1e5c4' : '#a58a5f', s.x * 格, s.z * 格 + i, 格, 2) : 块(i % 4 ? '#f1e5c4' : '#a58a5f', s.x * 格 + i, s.z * 格, 2, 格);
  // 墙、门楼、水井这类占地方的东西；船；树放在屋顶后面画
  for (const p of L.props) {
    if (p.type === 'boat') { // 船：一头尖的船身加一根桅
      const 长 = (p.length ?? 6) * 格 / 2, 宽 = Math.max(3, (p.beam ?? 2) * 格 / 2), 横 = p.heading === 'x';
      for (let i = -长; i < 长; i++) { const b = 宽 * (i < 0 ? 1 - Math.abs(i / 长) ** 5 * 0.45 : 1 - (i / 长) ** 2.4) + 0.5; 横 ? (块(墨, p.x * 格 + i, p.z * 格 - b - 1, 1, b * 2 + 2), 块('#b98a55', p.x * 格 + i, p.z * 格 - b + 1, 1, b * 2 - 2)) : (块(墨, p.x * 格 - b - 1, p.z * 格 + i, b * 2 + 2, 1), 块('#b98a55', p.x * 格 - b + 1, p.z * 格 + i, b * 2 - 2, 1)); }
      if (长 > 16) for (const t of [-0.35, 0.25]) 横 ? 块('#f3e8cf', p.x * 格 + 长 * t, p.z * 格 - 宽 * 0.9, 4, 宽 * 1.8) : 块('#f3e8cf', p.x * 格 - 宽 * 0.9, p.z * 格 + 长 * t, 宽 * 1.8, 4);
      continue;
    }
    const 占 = propFootprint(p); if (!占) continue;
    const X = 占.x * 格, Y = 占.z * 格, w = 占.w * 格, h = 占.d * 格;
    if (p.type === 'wall' || p.type === 'balustrade') { const 细 = p.type === 'wall' ? 0 : 3; 块(墨, X, Y + 细, w, h - 细 * 2); 块('#a89c85', X, Y + 1 + 细, w, h - 2 - 细 * 2); if (!细) 块('#c7bca3', X + 1, Y + 1, 3, 3); }
    else if (p.type === 'tower' || p.type === 'gate') { 块(墨, X - 1, Y - 1, w + 2, h + 2); 块(p.type === 'tower' ? '#a89c85' : '#8a6a45', X + 1, Y + 1, w - 2, h - 2); }
    else if (p.type === 'well' || p.type === 'fountain') { 块(墨, X + 1, Y + 1, w - 2, h - 2); 块('#8fb3ad', X + 3, Y + 3, w - 6, h - 6); }
    else if (p.type === 'stall') { 块(墨, X, Y + 1, w, h - 2); for (let i = 1; i < w - 1; i += 2) 块(i % 4 === 1 ? '#c8613c' : '#f3e8cf', X + i, Y + 2, 2, h - 4); }
  }
  for (const b of L.buildings) {
    const X = b.x * 格, Y = b.z * 格, w = b.w * 格, h = b.d * 格, [亮, 暗] = 顶色(b.kind), 墙 = Math.min(6, h * 0.24);
    块('#3f281540', X + 3, Y + 3, w, h); 块(墨, X - 1, Y - 1, w + 2, h + 2);
    块(亮, X, Y, w, h - 墙); 块('#f0e2c0', X, Y + h - 墙, w, 墙); 块(墨, X, Y + h - 墙 - 1, w, 1);
    if (b.roof === 'gable' || b.roof === 'hip' || b.roof === 'shed') {
      const 横 = b.ridge === 'x' || b.roof === 'shed'; // 屋脊一边受光一边背光
      横 ? 块(暗, X, Y + (h - 墙) / 2, w, (h - 墙) / 2 - 1) : 块(暗, X + w / 2, Y, w / 2, h - 墙 - 1);
      横 ? 块('#fff0cf', X, Y + (h - 墙) / 2 - 1, w, 1) : 块('#fff0cf', X + w / 2 - 1, Y, 1, h - 墙 - 1);
      for (let i = 3; i < (横 ? w : h - 墙 - 1); i += 4) 横 ? 块('#00000022', X + i, Y, 1, h - 墙 - 1) : 块('#00000022', X, Y + i, w, 1);
    } else if (b.roof === 'dome') { const r = Math.min(w, h - 墙) / 2 - 1, cx = X + w / 2, cy = Y + (h - 墙) / 2; 块(暗, X, Y, w, h - 墙 - 1); for (let y = -r; y < r; y++) { const c = Math.sqrt(r * r - y * y); 块(亮, cx - c, cy + y, c * 2, 1); } 块('#fff0cf', cx - r * 0.5, cy - r * 0.5, 3, 3); }
    else { 块(暗, X + 2, Y + 2, w - 4, h - 墙 - 5); 块(亮, X + 3, Y + 3, w - 6, h - 墙 - 7); }
    块('#5a3a20', X + w / 2 - 2, Y + h - 墙 + 1, 3, 墙 - 1);
  }
  for (const p of L.props) if (p.type === 'tree') { const cx = (p.x + 0.5) * 格, cy = (p.z + 0.5) * 格; for (const [r, 色, o] of [[6, 墨, 0], [5, '#6d8045', 0], [3, '#8fa35a', -1]] as const) for (let y = -r; y <= r; y++) { const c = Math.sqrt(r * r + 1 - y * y); 块(色, cx - c + o, cy + y + o, c * 2, 1); } }
  // 罩一层纸的旧色，四边深一点
  const 旧 = g.createRadialGradient(布.width / 2, 布.height / 2, 布.height * 0.35, 布.width / 2, 布.height / 2, 布.width * 0.68);
  旧.addColorStop(0, '#f0d9a000'); 旧.addColorStop(1, '#6b401c55'); g.fillStyle = 旧; g.fillRect(0, 0, 布.width, 布.height);
  return 布;
}
