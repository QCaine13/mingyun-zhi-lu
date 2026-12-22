// Doors, windows, signs and the flag of the japanese kit (styles/japanese.ts). Same format as art/atlas.ts:
// id -> [width, height, draw]; 16 texels = 1 world unit; `c` is the colour, `e` the lit-window mask.
// Every id starts with `jp.` (or is `flag.jp`), so the packer puts this kit after the older ones.
import { type Pix, type RGB, clamp01, hex, pick, ramp } from '../pixel';

type Draw = (c: Pix, e: Pix, w: number, h: number) => void;
export type Openings = Record<string, [w: number, h: number, draw: Draw]>;

/** signboard characters, 14x14 (# full, + half), drawn once from a system font and stored */
const CHARS: Record<string, string> = {
  漆: '............../..#+...+#+.#../..##+########./....+.####+.../+#++.+###+##+./.###.#.##+.##./..+#..+###+.../..#+.+###+###+/.##.+##+#+###./.##..+#+##+.../.+#.###+####../.##.#+.+#++#+./.##...+##+.#../.......##.....',
  銅: '...#+........./...##..######./..##.##.....#./..#..+++++#+#./.+####+.....#./.#.#+...+.+.#./...#+#..#+#.#./.######.#.#.#./.+.#++..#.#.#./..###+..###.#./..###.+.#...#./.+###++...+##./.++........#+./..............',
  刀: '............../..........#+../.+##########+./.....##...##../.....##...##../.....##...##../.....##...##../....+#+...##../....##...+##../....#+...##+../...##....##.../..##...####.../.#......##..../..............',
  米: '............../......##....../..+...##.+#.../...#+.##.##+../...##.##.#..../...#+.##+..#../.############./....####+...../....####+#..../...##.##.##.../...#..##.+##+./..#...##..###./.+....##...+../......##......',
  糸: '............../......###...../.....##+..#.../....##...###../....######+.../......##++#+../....+##...###./...######++##./.......##...../....##+##.#+../...##+.##..##./..++..###..+#./......+##...../..............',
  唐: '......##....../..+...##...#+./..###########./..##..##..#.../..##########../..##..##..###+/..##..##..##../..##########../..#+..##..#.../..#+########../..#.#+....##../.++.#+....##../.+..########../....#.........',
  蘭: '............../.....#..+#.+#./.#############/.....#..+#..../..#++#+.#++##./..####+.####../..#..#+.#..#../..#...+++++#../..#+########../..#.######+#../..#.######+#../..#.#+##...#../..#.##+#+#+#../..#...++..+#..',
  茶: '............../....##...##.../....##...##.#./.+############/....##...##.../....++###+..../.....##..#+.../....##.##.####/..+#...##.###./...#########+./....##.##...../...##..##.##../..+#..+##..##./..+...##...#+.',
  酒: '...........+#./..#++++#+#+##+/..##..+#+#..../....#++#+#.#+./.#++#########./.##+##+#+#.##./...+##+#+#.##./..#.###.+####./.##.##...+###./.+#.#########./.+#.##.....##./.##.#########./.##.##.....##./..............',
  宿: '......##....../......##....../..##########+./.##.#.....##+./.##+##.....#../...##+#######./..##+...#...../.+##+.######../.++#+.##..##../..+#+.######../..+#+.##..##../..+#+.##..##../..+#+.######../..+#..#+..##..',
  藥: '.....#..+#..+./.############+/.....#.++#..../...#.+.++.#+../..#.#####++.+./.+##+#+.####../..++.####.+.../.+#+#######+#./.....++#+...#./.############./....+###++..../...##.+#.##+../.++...+#..+#+./..............',
  両: '...........++./.############./.......#....../..###########./..#....#...#../..#.#..#.#.#../..#.#..#.#.#../..#.#..#.#.#../..#.#..#.#.#../..#.######.#../..#.#....#.#../..#......++#../..+.......##../..............',
  湯: '......#...#.../..+#..#####+../...#+.#...#.../......#...#.../.#+.+.#####.../..#+..+....#../...#.+#+++++../..+#.#######../.+#+++.#+#+#../..#...#.#++#../..#..#.+#.##../..#...+#++#+../..#..++..##.../..............',
};

const WOOD = ramp('#17100c', '#281a13', '#3d291d', '#573b29', '#745138', '#91694a');
const PAPER = ramp('#8b8069', '#b5a98d', '#d3c8ac', '#e8dfc8', '#f5efdf');
const WHITE = ramp('#a19c90', '#c5c1b5', '#dedbd0', '#efece3', '#faf8f1');
const TILE = ramp('#14161a', '#22252b', '#33373f', '#474c55');
const WARM = ramp('#6b2e10', '#c2621f', '#f2a142', '#ffd58a');
const IRON = ramp('#111216', '#23252b', '#3d4048', '#5c606a');
const GOLD = ramp('#6a4a10', '#a77d22', '#d9b04a');
const DARK = hex('#0e0b0a');
const INK = hex('#181310');
const rim = (x: number, y: number, w: number, h: number) => Math.min(x, y, w - 1 - x, h - 1 - y);
const each = (f: (c: Pix, e: Pix, x: number, y: number, w: number, h: number) => void): Draw => (c, e, w, h) => {
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) f(c, e, x, y, w, h);
};
/** warm room light behind paper or bars */
const glow = (e: Pix, x: number, y: number, v: number) => e.set(x, y, pick(WARM, clamp01(v), x, y, 0.4));
const wood = (x: number, y: number, v: number): RGB => pick(WOOD, clamp01(v), x, y, 0.3);

/** upright bars two texels apart in a frame, a dark room behind: the lattice of a town house */
const bars = (rails: number[]) => each((c, e, x, y, w, h) => {
  if (rim(x, y, w, h) === 0) return c.set(x, y, wood(x, y, y === 0 ? 0.85 : 0.5));
  if (rails.includes(y) || y === h - 2) return c.set(x, y, wood(x, y, 0.7));
  if (x % 3 !== 0) return c.set(x, y, WOOD[x % 3 === 1 ? 4 : 2]);
  c.set(x, y, DARK);
  glow(e, x, y, 0.85 - y * 0.015);
});
/** paper panels in a fine frame, boarded at the foot */
const paper = (leaf: number, foot: number) => each((c, e, x, y, _w, h) => {
  const lx = x % leaf;
  if (y === 0 || y === h - 1 || lx === 0 || lx === leaf - 1) return c.set(x, y, wood(x, y, y === 0 ? 0.8 : 0.45));
  if (y >= h - foot) return c.set(x, y, wood(x, y, y === h - foot ? 0.85 : lx === 1 ? 0.65 : 0.5));
  if (lx % 5 === 0 || y % 6 === 0) return c.set(x, y, WOOD[3]);
  c.set(x, y, pick(PAPER, clamp01(0.95 - y * 0.012), x, y, 0.35));
  glow(e, x, y, 0.62 - Math.abs(lx - leaf / 2) * 0.03 - y * 0.012);
});

/** open shop: a raised matted floor, goods on shelves behind */
const shop = (kind: number) => each((c, e, x, y, w, h) => {
  const floor = h - 9;
  if (y < 2 || x < 2 || x >= w - 2) return c.set(x, y, wood(x, y, y === 0 || x === 0 ? 0.9 : 0.4));
  if (y >= floor) return c.set(x, y, y < floor + 2 ? pick(PAPER, 0.42, x, y, 0.4) : wood(x, y, y === floor + 2 ? 0.95 : (x - 2) % 9 === 0 ? 0.25 : 0.55));
  const gx = x - 2, gy = y - 2, row = Math.floor(gy / 7), ly = gy % 7, cell = Math.floor(gx / 7), lx = gx % 7;
  let col: RGB = hex('#3b2618'), lit: RGB = pick(WARM, clamp01(0.55 - row * 0.12), x, y, 0.4);
  const put = (k: RGB) => { col = k; lit = [Math.min(255, k[0] * 1.1), k[1] * 0.75, k[2] * 0.45]; };
  if (ly === 6) put(WOOD[5]);
  else if (kind === 0) { // bolts of silk
    const cols = ['#c3473a', '#e0c169', '#4b6f9b', '#e8dfc8', '#6f8f5c', '#8a5a8c'].map(hex);
    if (lx < 6 && ly > 0) put(ly % 2 ? cols[(cell * 2 + row + (ly >> 1)) % 6] : cols[(cell + row * 3 + (ly >> 1)) % 6]);
  } else if (kind === 1) { // black and red lacquer with gold, a blue and white dish
    if (lx > 0 && lx < 6 && ly > 1) put((cell + row) % 3 === 2 ? (Math.hypot(lx - 3, ly - 4) < 1.2 ? hex('#4c74ac') : hex('#e8ebe6')) : (lx + ly * 2) % 5 === 0 ? GOLD[2] : (cell + row) % 2 ? hex('#a5281c') : hex('#241617'));
  } else if (kind === 2) { // blades on racks, pots and copper bars
    if (row === 0 && (ly === 2 || ly === 4) && lx < 6) put(lx < 2 ? hex('#7a2a20') : hex('#d5dde0'));
    if (row === 1 && ly > 2 && lx > 0 && lx < 6) put(ly % 2 ? hex('#c8743c') : hex('#8d4720'));
    if (row === 2 && ly > 1 && lx > 0 && lx < 6) put(lx === 2 ? hex('#6d727a') : hex('#33363d'));
  } else { // straw bales and measures of rice
    if (row > 0 && Math.hypot(lx - 3, ly - 3) < 3.6) put(lx === 1 || lx === 5 ? hex('#8a6a34') : (lx + ly) % 3 ? hex('#d3b56a') : hex('#b5944c'));
    if (row === 0 && ly > 2 && lx < 5) put(ly === 3 ? hex('#f1ebda') : hex('#9a7046'));
  }
  c.set(x, y, col);
  e.set(x, y, lit);
});

/** shop curtain: four strips, a pale mark in the middle */
const noren = (ground: string, mark: string, form: number) => each((c, _e, x, y, w, h) => {
  const s = w / 4;
  if (y === 0) return c.set(x, y, WOOD[4]);
  if (y > 3 && x % s === s - 1) return;
  if (y === h - 1 && Math.floor(x / s) % 2) return;
  const g = hex(ground), k = 0.86 + ((x % s) / s) * 0.22, d = Math.hypot(x + 0.5 - w / 2, y - h / 2);
  const on = form === 0 ? d < 3.6 && d > 2.1 : form === 1 ? Math.abs(x + 0.5 - w / 2) + Math.abs(y - h / 2) < 4 && Math.abs(y - h / 2) > 0.6 : form === 2 ? d < 3.4 : Math.abs(x + 0.5 - w / 2) < 4 && y % 3 === 0;
  c.set(x, y, on ? hex(mark) : [Math.min(255, g[0] * k), Math.min(255, g[1] * k), Math.min(255, g[2] * k)]);
});

const board = (ch: string): Draw => (c, _e, w, h) => {
  each((k, _x, x, y) => k.set(x, y, rim(x, y, w, h) === 0 ? WOOD[y === 0 || x === 0 ? 4 : 1] : pick(ramp('#b98d57', '#cfa66d', '#dfbc86'), 0.6 + Math.sin(x * 1.9 + Math.sin(y * 0.4)) * 0.3, x, y, 0.3)))(c, c, w, h);
  CHARS[ch].split('/').forEach((row, y) => [...row].forEach((v, x) => { if (v !== '.') c.put(x + 1, y + 3, v === '#' ? INK : hex('#6d4f30')); }));
};

/** paper lantern; `red` for a drinking house, else white with a mark */
const lantern = (red: boolean) => each((c, e, x, y, w, h) => {
  const dx = x + 0.5 - w / 2, dy = y + 0.5 - h / 2;
  if (y < 2 || y >= h - 2) { if (Math.abs(dx) < 3) c.set(x, y, WOOD[1]); return; }
  if (Math.abs(dx) > (w / 2) * Math.sqrt(Math.max(0, 1 - (dy / (h / 2 + 1)) ** 2))) return;
  const v = clamp01(0.95 - Math.abs(dx) * 0.1 - (y % 3 === 0 ? 0.18 : 0)), mark = !red && Math.abs(Math.hypot(dx, dy) - 2.2) < 0.7;
  c.set(x, y, mark ? INK : pick(red ? ramp('#6e1510', '#a32a1a', '#cc4023', '#e2663a') : PAPER, v, x, y, 0.25));
  e.set(x, y, mark ? hex('#3a1a08') : red ? [255 * (0.6 + v * 0.4), 80 + v * 80, 30 + v * 30] : [255 * (0.65 + v * 0.35), 120 + v * 90, 50 + v * 70]);
});

export const japaneseOpenings: Openings = {
  // sliding house door: bars above, a boarded foot, two leaves
  'jp.door': [22, 31, each((c, e, x, y, w, h) => {
    const lx = x % 11;
    if (y < 2 || x === 0 || x === w - 1) return c.set(x, y, wood(x, y, y === 0 ? 0.9 : 0.45));
    if (lx === 0 || lx === 10 || y === 2 || y === h - 1 || y === 13 || y === 21) return c.set(x, y, wood(x, y, 0.72));
    if (y > 21) return c.set(x, y, wood(x, y, lx % 3 === 0 ? 0.25 : 0.5));
    if (lx % 2 === 0) return c.set(x, y, WOOD[4]);
    c.set(x, y, PAPER[y < 8 ? 1 : 0]);
    glow(e, x, y, 0.85 - y * 0.02);
  })],
  // gate of an office or a temple: two heavy leaves, iron straps and studs
  'jp.gate': [36, 34, each((c, _e, x, y, w, h) => {
    const fx = Math.min(x, w - 1 - x);
    if (y < 3 || fx < 3) return c.set(x, y, wood(x, y, y === 0 || fx === 0 ? 0.85 : y === 2 || fx === 2 ? 0.1 : 0.55));
    if (fx === 17) return c.set(x, y, WOOD[0]);
    if (y === 8 || y === 9 || y === 25 || y === 26) return c.set(x, y, (fx - 3) % 4 === 1 && y % 17 === 8 ? GOLD[2] : IRON[y % 17 === 8 ? 2 : 1]);
    if (y > h - 4) return c.set(x, y, IRON[y === h - 3 ? 3 : 1]);
    c.set(x, y, wood(x, y, (fx - 3) % 5 === 0 ? 0.22 : 0.58 + ((Math.floor(fx / 5) * 3) % 2) * 0.12));
    if (fx === 15 && y > 15 && y < 19) c.set(x, y, GOLD[y === 16 ? 2 : 1]);
  })],
  // store-house door: stepped plaster rebates round a dark iron-bound leaf
  'jp.kura': [30, 32, each((c, _e, x, y, w, h) => {
    const m = Math.min(x, y, w - 1 - x);
    if (m < 6) return c.set(x, y, m % 2 ? WHITE[x < w / 2 ? 1 : 2] : m === 0 ? WHITE[4] : TILE[2]);
    const lx = x - 6;
    c.set(x, y, lx === 8 || lx === 9 ? WOOD[0] : (y - 6) % 7 === 0 ? IRON[2] : lx % 4 === 0 ? WOOD[1] : wood(x, y, 0.62));
    if ((y - 6) % 7 === 0 && lx % 3 === 1) c.set(x, y, IRON[3]);
    if (y > 17 && y < 22 && lx > 6 && lx < 11) c.set(x, y, IRON[y === 18 ? 3 : 1]);
    if (y === h - 1) c.set(x, y, TILE[0]);
  })],
  'jp.koshi': [30, 25, bars([8, 16])],
  'jp.barred': [20, 14, bars([7])],
  'jp.shoji': [32, 28, paper(16, 8)],
  'jp.shojiLow': [32, 20, paper(16, 4)],
  // low upstairs window: thick plastered bars
  'jp.mushiko': [30, 11, each((c, e, x, y, w, h) => {
    const m = rim(x, y, w, h);
    if (m === 0) return c.set(x, y, WHITE[y === 0 || x === 0 ? 4 : 1]);
    if ((x - 1) % 4 < 2) return c.set(x, y, WHITE[(x - 1) % 4 ? 2 : 3]);
    c.set(x, y, DARK);
    glow(e, x, y, 0.75 - y * 0.03);
  })],
  // store-house window: thick shutters standing open
  'jp.kuraWin': [22, 14, each((c, e, x, y, w, h) => {
    const m = rim(x, y, w, h), fx = Math.min(x, w - 1 - x);
    if (fx < 6) return c.set(x, y, m === 0 ? WHITE[4] : m === 1 ? TILE[2] : WHITE[2]);
    if (y < 2 || y > h - 3 || fx < 7) return c.set(x, y, WHITE[y === 0 ? 4 : 1]);
    if (x % 3 === 0) return c.set(x, y, IRON[2]);
    c.set(x, y, DARK);
    glow(e, x, y, 0.6);
  })],
  // the Dutch houses on Dejima: small panes, green shutters
  'jp.dutch': [25, 19, each((c, e, x, y, w, h) => {
    const fx = Math.min(x, w - 1 - x);
    if (fx < 6) return c.set(x, y, fx === 0 || y === 0 ? hex('#5fa07c') : fx === 5 || y === h - 1 ? hex('#1d3b2e') : hex(y % 3 ? '#3c7459' : '#2d5a45'));
    const lx = x - 6;
    if (y === 0 || y === h - 1 || lx % 4 === 0 || y % 5 === 4 || y === 9) return c.set(x, y, WHITE[y === h - 1 ? 2 : 3]);
    c.set(x, y, pick(ramp('#16202c', '#2b3f55', '#56718a'), clamp01(0.8 - y * 0.04), x, y, 0.3));
    glow(e, x, y, 0.9 - y * 0.02);
  })],
  'jp.dutchDoor': [20, 32, each((c, e, x, y, w) => {
    const fx = Math.min(x, w - 1 - x);
    if (fx === 0 || y === 0) return c.set(x, y, WHITE[4]);
    if (y < 7) { if (x % 4 === 0 || y === 6) return c.set(x, y, WHITE[3]); c.set(x, y, hex('#2b3f55')); return glow(e, x, y, 0.8); }
    const m = Math.min(fx - 2, 8 - fx, (y - 7) % 12, 11 - ((y - 7) % 12));
    c.set(x, y, hex(fx === 9 ? '#1a3328' : m < 1 ? '#2d5a45' : m === 1 ? '#5fa07c' : '#3c7459'));
    if (y === 20 && x === 8) c.set(x, y, GOLD[2]);
  })],
  'jp.shop0': [32, 30, shop(0)],
  'jp.shop1': [32, 30, shop(1)],
  'jp.shop2': [32, 30, shop(2)],
  'jp.shop3': [32, 30, shop(3)],
  'jp.noren0': [32, 13, noren('#2a4270', '#ece8dc', 0)],
  'jp.noren1': [32, 13, noren('#a8502a', '#f0e4cc', 1)],
  'jp.noren2': [32, 13, noren('#e2dac6', '#2a3a5c', 2)],
  'jp.noren3': [32, 13, noren('#4d3a2c', '#e6d9b8', 3)],
  'jp.lantern': [12, 17, lantern(true)],
  'jp.chochin': [11, 15, lantern(false)],
  // sea-slug wall: square black tiles set cornerwise in raised white joints (repeats every 16)
  'jp.namako': [16, 16, each((c, _e, x, y) => {
    const a = (x + y) % 8, b = (x - y + 16) % 8;
    c.set(x, y, a === 0 || b === 0 ? WHITE[4] : a === 1 || b === 7 ? WHITE[1] : pick(TILE, a > 4 ? 0.75 : 0.5, x, y, 0.3));
  })],
  // carved pendant under a gable peak
  'jp.gegyo': [14, 11, each((c, _e, x, y, w) => {
    const dx = Math.abs(x + 0.5 - w / 2);
    if (dx < 6.5 - y * 0.55 && !(y > 4 && dx > 2 && dx < 3)) c.set(x, y, dx < 1 && y > 1 && y < 5 ? GOLD[2] : WOOD[y === 0 ? 5 : 3]);
  })],
  // office curtain: dark field with pale rings
  'jp.maku': [32, 11, each((c, _e, x, y, _w, h) => {
    if (y > h - 3 && (x % 16 < 3 || x % 16 > 12) && y === h - 1) return;
    const d = Math.hypot((x % 16) - 7.5, y - 5);
    c.set(x, y, y === 0 ? WHITE[3] : (d < 3.6 && d > 2.2) || d < 1 ? WHITE[4] : hex((x % 8) < 2 ? '#30264f' : '#41346b'));
  })],
  // straw rope with paper streamers
  'jp.rope': [32, 13, each((c, _e, x, y) => {
    const sag = Math.round(Math.sin((x / 31) * Math.PI) * 2);
    if (y >= sag && y < sag + 4) c.set(x, y, hex((x + y * 2) % 5 < 2 ? '#a88745' : '#d8ba74'));
    else if (x % 8 > 2 && x % 8 < 6 && y >= sag + 4 && y < sag + 10 && (x % 8) - 3 >= (y & 2) / 2 && (x % 8) - 4 <= (y & 2) / 2) c.set(x, y, WHITE[4]);
  })],
  'jp.bell': [16, 20, each((c, _e, x, y, w, h) => {
    const dx = Math.abs(x + 0.5 - w / 2), half = y < 3 ? 1.6 : y < 6 ? 4 + (y - 3) : 7 + (y > h - 4 ? 0.8 : 0);
    if (dx > half) return;
    const V = ramp('#1d2a26', '#2f4a40', '#4b6e5e', '#73988a');
    c.set(x, y, y === 9 || y === 15 || y === h - 1 ? V[3] : pick(V, clamp01(0.75 - (x / w) * 0.6 + (dx < 1 ? 0.15 : 0)), x, y, 0.3));
  })],
  'jp.goods': [20, 11, each((c, _e, x, y) => {
    const k = Math.floor(x / 5), lx = x % 5;
    if (lx === 4 || y === 0 || y === 10) return c.set(x, y, WOOD[4]);
    c.set(x, y, k === 0 ? hex((lx + y) % 3 ? '#d9833a' : '#b2602a') : k === 1 ? hex(y % 3 ? '#a9bcc2' : '#5e737d') : k === 2 ? hex((lx * 2 + y) % 4 ? '#6d8f45' : '#e8ead8') : hex(y % 4 < 2 ? '#a5281c' : '#241617'));
  })],
  'jp.sign.lacquer': [16, 20, board('漆')],
  'jp.sign.copper': [16, 20, board('銅')],
  'jp.sign.sword': [16, 20, board('刀')],
  'jp.sign.rice': [16, 20, board('米')],
  'jp.sign.silk': [16, 20, board('糸')],
  'jp.sign.tang': [16, 20, board('唐')],
  'jp.sign.dutch': [16, 20, board('蘭')],
  'jp.sign.tea': [16, 20, board('茶')],
  'jp.sign.sake': [16, 20, board('酒')],
  'jp.sign.inn': [16, 20, board('宿')],
  'jp.sign.drug': [16, 20, board('藥')],
  'jp.sign.money': [16, 20, board('両')],
  'jp.sign.bath': [16, 20, board('湯')],
  // Original design (a white field with a dark ring), not an exact copy of a real flag.
  'flag.jp': [24, 14, each((c, _e, x, y) => c.set(x, y, Math.abs(Math.hypot(x - 11.5, y - 6.5) - 3.6) < 0.9 ? hex('#2a2a34') : hex('#ece8dc')))],
};
