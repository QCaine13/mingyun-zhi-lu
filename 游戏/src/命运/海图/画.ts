// 大地图上的小东西：树、兽、鸟、鲸、云。全部用代码画成像素图，墨线勾边，光从左上来。
import { bayer, hex, PixCore, ramp, rng, type Ramp, type RGB } from '../../art/pixcore.ts';

const 墨: RGB = hex('#1a1614');
type 笔 = PixCore;

/** 给不透明的像素外面勾一圈墨线 */
function 勾(p: 笔, 色: RGB = 墨): 笔 {
  const 要: [number, number][] = [];
  for (let y = 0; y < p.h; y++) for (let x = 0; x < p.w; x++) if (!p.alpha(x, y) && (p.alpha(x - 1, y) || p.alpha(x + 1, y) || p.alpha(x, y - 1) || p.alpha(x, y + 1))) 要.push([x, y]);
  for (const [x, y] of 要) p.put(x, y, 色);
  return p;
}
/** 一团叶子：圆，边缘毛糙，左上亮右下暗，带几撮高光 */
function 团(p: 笔, cx: number, cy: number, rx: number, ry: number, r: Ramp, 种: number, 毛 = 0.16): void {
  const g = rng(种), 波 = Array.from({ length: 5 }, () => g() * 6.28);
  for (let y = Math.floor(cy - ry - 2); y <= cy + ry + 2; y++) for (let x = Math.floor(cx - rx - 2); x <= cx + rx + 2; x++) {
    const dx = (x + 0.5 - cx) / rx, dy = (y + 0.5 - cy) / ry, a = Math.atan2(dy, dx);
    if (Math.hypot(dx, dy) > 1 + 毛 * (Math.sin(a * 5 + 波[0]) * 0.5 + Math.sin(a * 9 + 波[1]) * 0.5)) continue;
    const 簇 = Math.sin(x * 1.5 + 波[2] + Math.sin(y * 1.1 + 波[4]) * 1.6) * Math.sin(y * 1.7 + 波[3]);
    const v = 0.56 - dx * 0.24 - dy * 0.42 + 簇 * 0.15, t = Math.max(0, Math.min(r.length - 1.001, v * (r.length - 1))), i = Math.floor(t);
    p.put(x, y, t - i > bayer(x, y) * 0.5 + 0.25 ? r[i + 1] : r[i]);
  }
}
const 线 = (p: 笔, x0: number, y0: number, x1: number, y1: number, c: RGB, 粗 = 1) => {
  const n = Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0))) || 1;
  for (let i = 0; i <= n; i++) for (let k = 0; k < 粗; k++) p.put(Math.round(x0 + (x1 - x0) * i / n) + k, Math.round(y0 + (y1 - y0) * i / n), c);
};
const 干色 = ramp('#38241b', '#5a3b2a', '#7d5639', '#a0744b'), 白干 = ramp('#6f6558', '#9a8f7d', '#c3b89f');
const 干 = (p: 笔, x: number, 上: number, 下: number, 粗: number, r: Ramp = 干色) => { for (let y = 上; y <= 下; y++) for (let k = 0; k < 粗; k++) p.put(x + k, y, r[k === 0 ? Math.min(r.length - 1, 2 + (y % 3 === 0 ? 1 : 0)) : k === 粗 - 1 ? 0 : 1]); };

const 叶 = {
  绿: ramp('#17301f', '#214627', '#2f6130', '#437d38', '#5f9a43', '#86b855', '#aed070'),
  深: ramp('#10261d', '#183926', '#225030', '#30693a', '#458347', '#649f58', '#87b96c'),
  竹: ramp('#1f3d20', '#2f5a2a', '#477a34', '#659a42', '#88b754', '#b0d272'),
  松: ramp('#142a26', '#1d3f34', '#2a5742', '#3b7050', '#548a60', '#78a677'),
  黄: ramp('#3b3a19', '#565522', '#77742d', '#99933c', '#b9b052', '#d5cb74'),
  花: ramp('#6d2f4a', '#9a4563', '#c5627e', '#e08aa0', '#f1b3c0', '#fbd8dd'),
  雪: ramp('#1c3533', '#2c4d47', '#6f8f92', '#a9c0c8', '#d3e0e6', '#f3f8fa'),
};
export const 树宽 = 32, 树高 = 40;

const 画树: Record<string, (p: 笔) => void> = {
  椰(p) {
    for (let y = 10; y <= 38; y++) { const x = 13 + Math.round(((38 - y) / 28) ** 1.6 * 5); p.put(x, y, 干色[y % 3 ? 2 : 3]); p.put(x + 1, y, 干色[y % 3 ? 1 : 0]); }
    const 冠: [number, number, number][] = [[-13, 5, 0], [-11, -2, 1], [-6, -7, 2], [3, -8, 2], [10, -4, 1], [12, 4, 0], [-7, 10, 0], [7, 10, 0]];
    for (const [dx, dy, k] of 冠) for (let t = 0; t <= 1; t += 0.05) {
      const x = 19 + dx * t, y = 10 + dy * t - Math.sin(t * 3.1) * 3.4 + t * t * 3;
      p.put(Math.round(x), Math.round(y), 叶.绿[3 + k + (t < 0.6 ? 1 : 0)]);
      if (t > 0.18) { p.put(Math.round(x), Math.round(y) + 1, 叶.绿[2 + k]); if (Math.round(t * 20) % 2 && t < 0.9) p.put(Math.round(x), Math.round(y) + 2, 叶.绿[1 + k]); }
    }
    for (const [x, y] of [[18, 12], [20, 12], [19, 13]]) p.put(x, y, hex('#8a5a2c'));
  },
  榕(p) {
    干(p, 14, 22, 38, 4); for (const x of [8, 11, 20, 23]) 干(p, x, 23, 37, 1);
    团(p, 16, 17, 14, 8, 叶.深, 1); 团(p, 9, 15, 7, 5.5, 叶.深, 2); 团(p, 22, 14, 7.5, 6, 叶.深, 3); 团(p, 15, 11, 8, 5.5, 叶.绿, 4);
  },
  竹(p) {
    团(p, 16, 13, 10, 11, 叶.竹.slice(0, 4), 81, 0.2); 团(p, 9, 19, 6, 7, 叶.竹.slice(0, 4), 82, 0.2); 团(p, 23, 20, 6, 7, 叶.竹.slice(0, 4), 83, 0.2);
    for (let y = 24; y <= 38; y++) for (let x = 11; x <= 21; x++) p.put(x, y, 叶.竹[0]);
    for (const [x, 上, 斜] of [[8, 9, -2], [12, 4, -1], [16, 2, 0], [20, 5, 2], [23, 10, 3]]) {
      for (let y = 上; y <= 38; y++) { const X = Math.round(x + 斜 * (38 - y) / 30 * -1 * -1 * 1.4); p.put(X, y, y % 6 === 0 ? 叶.竹[1] : 叶.竹[4]); }
      const X = x + 斜 * 1.3;
      for (let k = 0; k < 8; k++) { const y = 上 + k * 2.6, w = 3 + (k % 3); 线(p, X, y, X - w, y + 2.4, 叶.竹[3 + (k % 2)]); 线(p, X, y + 1, X + w, y + 3.2, 叶.竹[2 + (k % 3)]); p.put(Math.round(X) - 1, Math.round(y), 叶.竹[5]); }
    }
  },
  阔叶(p) { 干(p, 15, 25, 38, 3); 团(p, 16, 20, 10.5, 9, 叶.绿, 11); 团(p, 10, 19, 6, 5.5, 叶.绿, 12); 团(p, 21, 16, 6.5, 6, 叶.绿, 13); 团(p, 15, 12, 7.5, 6, 叶.绿, 14); },
  雨树(p) { 干(p, 15, 14, 38, 2, 白干); 线(p, 15, 20, 9, 14, 白干[1]); 线(p, 16, 18, 22, 13, 白干[0]); 团(p, 16, 10, 13, 5, 叶.深, 21); 团(p, 11, 7, 7, 4, 叶.绿, 22); 团(p, 21, 7, 6.5, 4, 叶.绿, 23); 团(p, 16, 30, 7, 4, 叶.深, 24); },
  松(p) { // 黄山松那样一层一层的平冠
    for (let y = 10; y <= 38; y++) { const x = 15 + Math.round(Math.sin(y * 0.22) * 2.2); p.put(x, y, 干色[2]); p.put(x + 1, y, 干色[1]); if (y > 24) p.put(x + 2, y, 干色[0]); }
    团(p, 10, 24, 8, 3.2, 叶.松, 31, 0.1); 团(p, 22, 19, 7.5, 3.1, 叶.松, 32, 0.1); 团(p, 11, 14, 7, 3, 叶.松, 33, 0.1); 团(p, 17, 8, 7, 3.4, 叶.松, 34, 0.1);
  },
  杉(p) { 杉样(p, 叶.松); },
  雪杉(p) { 杉样(p, 叶.雪); },
  柏(p) { 干(p, 15, 33, 38, 2); 团(p, 16, 20, 4.6, 14.5, 叶.深, 41, 0.12); },
  合欢(p) { 线(p, 16, 38, 15, 22, 干色[1], 2); 线(p, 15, 24, 7, 15, 干色[1]); 线(p, 16, 24, 25, 14, 干色[0]); 线(p, 16, 26, 17, 14, 干色[1]); 团(p, 16, 13, 14.5, 3.4, 叶.黄, 51, 0.1); 团(p, 12, 10.5, 8, 2.6, 叶.黄, 52, 0.1); },
  枣椰(p) {
    干(p, 15, 12, 38, 2);
    for (const [dx, dy] of [[-9, 4], [-9, -2], [-5, -6], [0, -8], [6, -6], [10, -1], [9, 5], [-5, 8], [5, 8]]) for (let t = 0; t <= 1; t += 0.07) { const x = 16 + dx * t, y = 12 + dy * t - Math.sin(t * 3.1) * 2; p.put(Math.round(x), Math.round(y), 叶.绿[4 - (dy > 0 ? 1 : 0)]); p.put(Math.round(x), Math.round(y) + 1, 叶.绿[2]); }
    for (const [x, y] of [[14, 14], [17, 14], [15, 15]]) p.put(x, y, hex('#c06a2a'));
  },
  灌木(p) { 团(p, 12, 34, 5.5, 4, 叶.黄, 61); 团(p, 20, 35, 5, 3.4, 叶.绿, 62); },
  花树(p) { 干(p, 15, 24, 38, 2); 线(p, 15, 28, 10, 22, 干色[1]); 线(p, 16, 27, 21, 21, 干色[0]); 团(p, 16, 18, 10, 7.5, 叶.花, 71); 团(p, 10, 17, 5.5, 5, 叶.花, 72); 团(p, 20, 13, 6.5, 5, 叶.花, 73); },
};
function 杉样(p: 笔, r: Ramp): void {
  干(p, 15, 32, 38, 2);
  for (let k = 0; k < 5; k++) { const 顶 = 3 + k * 6, 底 = 顶 + 9; for (let y = 顶; y < 底; y++) { const w = (y - 顶) * (0.62 + k * 0.13) + 0.6; for (let x = Math.round(16 - w); x <= Math.round(15 + w); x++) { const v = (x - 16) / (w + 0.01), 亮 = r.length - 2 - Math.round((v + 1) * 1.1) - (y > 底 - 3 ? 1 : 0); p.put(x, y, r[Math.max(0, 亮 - (((x * 3 + y) % 5) === 0 ? 1 : 0))]); } } }
}

// ── 鸟兽：用字画格子。一个字母一种颜色，点是空 ──
const 色: Record<string, string> = {
  k: '#1a1614', g: '#6c6f78', G: '#8f939c', d: '#4b4e57', w: '#f4f0e4', W: '#cfd0cc', o: '#d8792c', O: '#b05a20', y: '#e6b64a', Y: '#c8913a', b: '#8a5a34', B: '#5f3c25', n: '#3b2a24', t: '#c79a62', T: '#a67a48', r: '#c4483a', p: '#e7a7a0', s: '#e6d3a4', S: '#c9b17c', u: '#3f6784', U: '#2c4a63', l: '#7fb0c4', e: '#a9b7ad', m: '#77705f',
};
type 帧 = string[];
const 兽图: Record<string, 帧[]> = {
  水牛: [[
    '...................WW...',
    '..................W..W..',
    '....ddddddddddddd..Wd.W.',
    '..ddgggggggggggggdddgdW.',
    '.dggggggggggggggggggggd.',
    '.dgggggggggggggggggggkgg',
    'ddgggggggggggggggggggggm',
    'd.ggggggggggggggggd.dmm.',
    'd.dgggggggggggggggd.....',
    '..ddddddddddddddddd.....',
    '..dd.dd......dd.dd......',
    '..dd.dd......dd.dd......',
    '..dd..dd.....dd..dd.....',
    '..nn..nn.....nn..nn.....']],
  象: [[
    '......GGGGGGGG..........',
    '....GGggggggggGG.GGGG...',
    '...GggggggggggggGGggggG.',
    '..GggggggggggggggdGGggkg',
    '..ggggggggggggggdGGGggggg',
    '.dggggggggggggggdGGGggwgg',
    '.dgggggggggggggggdGGdwwgg',
    'd.gggggggggggggggggdd..gg',
    'd.ggggggggggggggggg....gg',
    '..gggdgggggggggggdg....gg',
    '..ggg.dgg....ggd.gg...gg.',
    '..ggg..gg....gg..gg...g..',
    '..ggg..gg....gg..gg......',
    '..ddd..dd....dd..dd......']],
  虎: [[
    '...................ok.ok',
    '.................kooooo.',
    '.n....oookoookoooookook.',
    'n...ooookoookoookooooowk',
    'n..kookoookoookoookoowww',
    '.nooookoookoookoookoow..',
    '..okoowwowwowwwookoo....',
    '..ook.wwwwwwwww.okoo....',
    '..oo.oo.......oo.oo.....',
    '..ko..ok......ko..ok....',
    '..ww..ww......ww..ww....']],
  鹿: [[
    '..............b.b.b.b...',
    '..............b.bbb.b...',
    '...............bb.bb....',
    '................btb.....',
    '...............bttttk...',
    '................tttttn..',
    '.....tttttttttttttt.....',
    '...wttwttwttwtttttt.....',
    '...wtttwttwtttttttT.....',
    '....tTTTTTTTTTTTTT......',
    '....tT.tT.....tT.tT.....',
    '....t...t.....t...t.....',
    '....t...t.....t...t.....',
    '....n...n.....n...n.....']],
  熊猫: [[
    '...............nn...nn..',
    '...............nwwwwwn..',
    '.....wwwwwwwnnnwwwwwww..',
    '...wwwwwwwwwnnnwnnwnnw..',
    '..wwwwwwwwwwnnnwnkwkn w.',
    '..wwwwwwwwwwnnnwwwnwww..',
    '..WwwwwwwwwwnnnnwwwwW...',
    '..nnWwwwwwWWnnnn........',
    '..nnnn.....nnnnn........',
    '..nnnn.....nnn.nn.......']],
  骆驼: [[
    '......t....t............',
    '.....ttt..ttt.......tt..',
    '....ttttttttttt....ttkt.',
    '...tttttttttttttt..ttttt',
    '..tttttttttttttttt.tt.T.',
    '..tttttttttttttttt.tT...',
    '.T.ttttttttttttttttt....',
    '.T.TtttttttttttttTT.....',
    '...tT.tT.....tT.tT......',
    '...t...t.....t...t......',
    '...t...t.....t...t......',
    '...t...t.....t...t......',
    '...B...B.....B...B......']],
  马: [[
    '.................n.n....',
    '................nbbb....',
    '...............nbbbkb...',
    '..............nnbbbbbb..',
    '.n..bbbbbbbbbnnbbb..BB..',
    'n.bbbbbbbbbbbbbbbb......',
    'n.bbbbbbbbbbbbbbb.......',
    'n.bbbbbbbbbbbbbbB.......',
    '..bBBBBBBBBBBBBb........',
    '..bb.bB......bb.bB......',
    '..b...b......b...b......',
    '..b...b......b...b......',
    '..n...n......n...n......']],
  羊: [[
    '................SS......',
    '....wwwwwwwwww.SssSs....',
    '..wwWwwwWwwwWwwwsskss...',
    '..wwwwWwwwWwwwwwssssn...',
    '..wWwwwwWwwwWwwww.......',
    '..wwwWwwwwWwwwww........',
    '...WWwWWWwWWWwW.........',
    '...nn.nn...nn.nn........',
    '...n...n...n...n........']],
  狮: [[
    '................BBBBB...',
    '...............BBYYYBB..',
    '.n.............BYYkYYB..',
    'Y..yyyyyyyyyyyBBYYYYYn..',
    'Y.yyyyyyyyyyyyBBBYYwwB..',
    '.YyyyyyyyyyyyyyBBBBBB...',
    '..yyyyyyyyyyyyyyBBBB....',
    '..yYYYYYYYYYYYYyy.......',
    '..yy.yY......yy.yY......',
    '..yy..yy.....yy..yy.....']],
  长颈鹿: [[
    '................B.B.....',
    '................yyyk....',
    '...............Byyyyy...',
    '...............ByB......',
    '...............yyy......',
    '..............ByB.......',
    '..............yyy.......',
    '..............yBy.......',
    '.............Byyy.......',
    '....yyByyByyByyB........',
    '...yByyByyByyByy........',
    '...yyByyByyByyyy........',
    '..B.yyyyyyyyyyy.........',
    '....yy.yy...yy.yy.......',
    '....y...y...y...y.......',
    '....y...y...y...y.......',
    '....y...y...y...y.......',
    '....n...n...n...n.......']],
  袋鼠: [[
    '...............t.t......',
    '...............tttt.....',
    '..............ttktt.....',
    '..............tttttn....',
    '.............ttt........',
    '............tttt........',
    '..........tttttt.tt.....',
    '.........ttttttttt......',
    '........ttttttsss.......',
    '.......tttttttss........',
    '......ttttttttt.........',
    'T...TTttttttttt.........',
    '.TTTTT..TTTttt..........',
    '...........TTTTTT.......']],
  驼羊: [[
    '...............s.s......',
    '...............sss......',
    '...............sskss....',
    '...............ssss.....',
    '..............sss.......',
    '..............sss.......',
    '...ssssssssssssss.......',
    '..rryyrryyrrsssss.......',
    '..ssssssssssssss........',
    '..Sssssssssssss.........',
    '...SS.SS...SS.SS........',
    '...S...S...S...S........',
    '...S...S...S...S........']],
  野牛: [[
    '.........BBBBBBB........',
    '......BBBBBBBBBBBB.W....',
    '...bbbBBBBBBBBBBBBBW....',
    '..bbbbbBBBBBBBBnBBBBB...',
    '.nbbbbbbBBBBBBnnBBkBB...',
    '.n.bbbbbbBBBBBnnnBBBB...',
    '.n.bbbbbbbBBBBnnnnBB....',
    '...bbbbbbbbbBBBnnnn.....',
    '...bb.bb....BB.BBn......',
    '...bb.bb....BB.BB.......',
    '...nn.nn....nn.nn.......']],
  企鹅: [[
    '...nnn......nnn.........',
    '..nnnnn....nnnnn........',
    '..nnwkoo...nnwkoo.......',
    '..nnyw.....nnyw...nnn...',
    '.nnwwwn...nnwwwn.nnnnn..',
    '.nnwwwwn..nnwwwwnnnwkoo.',
    '.nnwwwwn..nnwwwwnnnyw...',
    '.nnwwwwn..nnwwwwnnwwwn..',
    '..nwwww....nwwww.nwwwwn.',
    '..nwww.....nwww..nwwww..',
    '..oo.oo....oo.oo.oo.oo..']],
  白熊: [[
    '......wwwwwwwww.........',
    '....wwwwwwwwwwwww.W.W...',
    '...wwwwwwwwwwwwwwwwwww..',
    '..wwwwwwwwwwwwwwwwwkwww.',
    '..wwwwwwwwwwwwwwwwwwwwnn',
    '..WwwwwwwwwwwwwwwwWWWW..',
    '..WwwwwwwwwwwwwwwW......',
    '..WWWWWWWWWWWWWWW.......',
    '..www.www....www.www....',
    '..WWW..WWW...WWW..WWW...']],
};
export const 兽宽 = 28, 兽高 = 22;
const 飞图: Record<string, 帧[]> = { // 鸥：翅膀上、平、下、平
  鸥: [
    ['W...........W', 'wW.........Ww', '.wwW.....Www.', '..wwww.wwww..', '....wwwwwyy..', '.....wwww....', '....Ww.......'],
    ['.............', '.............', 'kWww.....wwWk', '.WwwwwwwwwwW.', '....wwwwwyy..', '.....wwww....', '....Ww.......'],
    ['.............', '.............', '.............', '...wwwwwww...', '..Wwwwwwwyy..', '.wW.wwww.Ww..', 'kW..Ww....Wk.'],
  ],
  鹤: [
    ['..n.............n....', '..nw...........wn....', '...www.......www.....', '....wwww...www.......', '......wwwwwwwww..r...', 'kk..wwwwwwwww.wwwwyy.', '..kkkwwww............'],
    ['.....................', 'nn...............nn..', '.nwww.........wwwn...', '...wwwwww..wwwww.....', '......wwwwwwwww..r...', 'kk..wwwwwwwww.wwwwyy.', '..kkkwwww............'],
    ['.....................', '.....................', '.....................', '......wwwwwwwww..r...', 'kk..wwwwwwwww.wwwwyy.', '..kkwww.ww.www.......', '.nnw........wwnn.....'],
  ],
};
function 描(p: 笔, 帧: 帧, x0: number, y0: number): void { 帧.forEach((行, y) => [...行].forEach((c, x) => { if (c !== '.' && c !== ' ') p.put(x0 + x, y0 + y, hex(色[c])); })); }

/** 云：一堆圆叠出的积云，底平顶鼓，四层明暗 */
export function 画云(w: number, h: number, 种: number, 乌 = false): 笔 {
  const p = new PixCore(w, h), g = rng(种), 球: [number, number, number][] = [];
  const 峰 = 0.35 + g() * 0.3; // 最高的一堆偏在哪边
  const 廓 = (u: number) => Math.exp(-(((u - 峰) / 0.2) ** 2)) * 0.42 + Math.exp(-(((u - 峰 - 0.28) / 0.16) ** 2)) * 0.2 + Math.exp(-(((u - 峰 + 0.27) / 0.13) ** 2)) * 0.18 + 0.1;
  for (let i = 0; i < 26; i++) {
    const u = 0.1 + 0.8 * g(), 顶 = 廓(u), R = h * (0.085 + 0.075 * g() + 顶 * 0.12), up = Math.sqrt(g());
    球.push([w * u, h * 0.78 - R * 0.6 - Math.max(0, 顶 * h * 1.25 - R) * up, R]);
  }
  for (let u = 0.12; u < 0.89; u += 0.055) 球.push([w * u, h * (0.7 - 廓(u) * 0.12 * g()), h * (0.1 + 0.05 * g())]); // 平平的云底
  const r = 乌 ? ramp('#2c3140', '#3b4152', '#4e5567', '#666e80', '#838b9a') : ramp('#6f89ad', '#93aac6', '#b9cadc', '#dde7ef', '#f6f9fb', '#ffffff');
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let 顶 = -1, 亮 = 0;
    for (const [cx, cy, R] of 球) { const dx = x + 0.5 - cx, dy = y + 0.5 - cy, d = R * R - dx * dx - dy * dy; if (d > 0 && y < h * 0.8) { const z = Math.sqrt(d) * 0.9 + cy * 0.22; if (z > 顶) { 顶 = z; 亮 = (-dx * 0.42 - dy * 0.72 + Math.sqrt(d) * 0.5) / R; } } }
    if (顶 < 0) continue;
    const v = Math.max(0, Math.min(0.999, 0.44 + 亮 * 0.62 - (y / h - 0.5) * 0.7)) * (r.length - 1), i = Math.floor(v);
    p.put(x, y, v - i > bayer(x, y) ? r[i + 1] : r[i]);
  }
  return p;
}

export interface 图集 { 像: PixCore; 列: number; 行: number }
const 拼 = (件: 笔[], w: number, h: number, 列: number): 图集 => {
  const 行 = Math.ceil(件.length / 列), 像 = new PixCore(列 * w, 行 * h);
  件.forEach((q, k) => { const X = (k % 列) * w, Y = Math.floor(k / 列) * h; for (let y = 0; y < Math.min(h, q.h); y++) for (let x = 0; x < Math.min(w, q.w); x++) if (q.alpha(x, y)) 像.put(X + x, Y + y, q.get(x, y)); });
  return { 像, 列, 行 };
};
export function 树图(名: readonly string[]): 图集 { return 拼(名.map((k) => { const p = new PixCore(树宽, 树高); 画树[k](p); return 勾(p); }), 树宽, 树高, 8); }
/** 每种兽两帧：站着；低头或抬脚（把腿往里收一格） */
export function 兽图集(名: readonly string[]): 图集 {
  return 拼(名.flatMap((k) => { const f = 兽图[k][0]; return [0, 1].map((步) => { const p = new PixCore(兽宽, 兽高), 腿 = f.length - 3; const g = 步 ? f.map((行, y) => y < 腿 ? 行 : [...行].map((_, x) => 行[x + (Math.floor(x / 3) % 2 ? 1 : -1)] ?? '.').join('')) : f; 描(p, g, 1, 兽高 - 1 - f.length); return 勾(p); }); }), 兽宽, 兽高, 8);
}
export const 鸟宽 = 24, 鸟高 = 10;
export const 鸟图 = (): 图集 => 拼(['鸥', '鹤'].flatMap((k) => [0, 1, 2, 1].map((i) => { const p = new PixCore(鸟宽, 鸟高); 描(p, 飞图[k][i], k === '鸥' ? 5 : 1, 2); return 勾(p, hex('#3a4250')); })), 鸟宽, 鸟高, 4);

// ── 海上漂着的、浮上来的、沉下去的。每样两帧 ──
export const 物宽 = 40, 物高 = 30;
export const 物序 = ['沉船', '货箱', '鱼群', '飞鱼', '海龟', '浮冰', '鲸背', '鲸喷', '鲸尾', '豚起', '豚落'] as const;
const 大鱼: 帧 = ['...WWWW....', '.WWllllW..u', 'WkllllllWuu', '.WWllllW..u', '...WWW.....'], 翅鱼: 帧 = ['....llW.....', '...lWWl.....', '...lWl....u.', '.uUUUUUUuuu.', 'ukUuuuuuu.u.', '..WWWWW.....'];
const 鲸身 = (p: 笔) => { // 长长的背，头朝右，后头一个小鳍
  const 皮 = ramp('#16222f', '#27394a', '#3f5870', '#6d889b');
  for (let x = 3; x < 38; x++) { const t = (x - 3) / 34, 顶 = Math.round(25 - 9.5 * Math.pow(Math.sin(Math.PI * Math.pow(t, 0.72)), 0.75)) - (x === 11 || x === 12 ? 2 : x === 10 || x === 13 ? 1 : 0); for (let y = 顶; y < 25; y++) p.put(x, y, 皮[y - 顶 < 1 ? 3 : y - 顶 < 3 ? 2 : (x * 3 + y * 5) % 11 === 0 ? 2 : y > 22 ? 0 : 1]); }
  p.put(33, 21, hex('#f3efe2')); p.put(34, 21, hex('#0c1219'));
};
const 豚身 = (p: 笔, 势: number) => { // 弓着身子跃出水面：背深肚白，尖嘴，背上一片鳍
  const 皮 = ramp('#33485c', '#54718a', '#86a3b6'), 肚 = hex('#eef4f2');
  for (let i = 0; i <= 60; i++) { const t = i / 60, x = 6 + t * 27, y = 21 - Math.sin(Math.PI * (0.16 + t * 0.7)) * 11 - 势 * (t - 0.5) * 9, 厚 = 0.6 + 6.2 * Math.pow(Math.sin(Math.PI * Math.min(1, t * 0.86 + 0.08)), 0.9); for (let k = -厚 / 2; k <= 厚 / 2; k++) p.put(Math.round(x), Math.round(y + k), k > 厚 * 0.14 ? 肚 : 皮[k < -厚 * 0.28 ? 2 : k < 0 ? 1 : 0]); if (t > 0.45 && t < 0.58) for (let k = 0; k < 4 - (t - 0.45) * 26; k++) p.put(Math.round(x) - 1, Math.round(y - 厚 / 2 - k), 皮[0]); if (i === 0) for (const [a, b] of [[-1, -1], [-2, -2], [-3, -3], [-1, 1], [-2, 2], [-3, 2]]) p.put(Math.round(x) + a, Math.round(y) + b, 皮[0]); if (i === 60) { p.put(Math.round(x) + 1, Math.round(y), 皮[1]); p.put(Math.round(x) + 2, Math.round(y), 皮[1]); p.put(Math.round(x) - 3, Math.round(y) - 1, hex('#0c1219')); } }
};
const 画物: Record<(typeof 物序)[number], (p: 笔, f: number) => void> = {
  沉船(p) { // 船身斜插在浅水里，露着船尾、几根肋骨和半截桅杆
    const 木 = ramp('#2a1d16', '#4a3324', '#6b4b33', '#8d6844');
    for (let x = 5; x < 24; x++) { const 顶 = 12 + Math.round((x - 5) * 0.55); for (let y = 顶; y < 26; y++) p.put(x, y, 木[(y - 顶) % 4 === 0 ? 0 : x % 7 === 3 ? 1 : 2 - (y > 21 ? 1 : 0)]); p.put(x, 顶, 木[3]); }
    for (const [x, h] of [[26, 7], [29, 6], [32, 4]]) 线(p, x, 25, x + 1, 25 - h, 木[1], 2);
    线(p, 17, 19, 25, 2, 木[1], 2); 线(p, 18, 9, 29, 6, 木[2]); // 桅杆和歪了的横桁
    for (let i = 0; i < 8; i++) for (let j = 0; j < 7 - (i % 3); j++) if ((i * 3 + j) % 5) p.put(20 + i, 9 + j - Math.floor(i / 4), hex(j > 4 ? '#b9ad92' : '#d6cbb0')); // 破帆
    p.put(9, 17, hex('#1a1614')); p.put(10, 17, hex('#1a1614')); p.put(9, 18, hex('#1a1614')); p.put(10, 18, hex('#1a1614'));
  },
  货箱(p, f) {
    const y = 13 + f; 描(p, ['.kkkkkkkkkk.', 'kttTttttTttk', 'kTbbbbbbbbTk', 'ktTttbtttTtk', 'ktttTtttttTk', 'kTbbbbbbbbTk', 'kBBBBBBBBBBk'], 13, y);
    for (let x = 9; x < 30; x++) if ((x + f * 2) % 5 < 3) p.put(x, 21 + ((x + f) % 3 === 0 ? 1 : 0), hex('#e8efe9'));
  },
  鱼群(p, f) { // 水面一片翻白，几条跃出来
    for (let i = 0; i < 46; i++) { const a = i * 2.4, R = 3 + (i % 9) * 2, x = Math.round(20 + Math.cos(a) * R), y = Math.round(20 + Math.sin(a) * R * 0.42); if ((i + f) % 3) { p.put(x, y, hex(i % 4 ? '#e8efe9' : '#9cc4d0')); if (i % 2) p.put(x + 1, y, hex('#9cc4d0')); } }
    for (const [i, [x, y]] of [[2, 14], [12, 7], [23, 11], [29, 17], [15, 18]].entries()) if ((i + f) % 2) { 描(p, 大鱼, x, y); }
  },
  飞鱼(p, f) { for (const [i, [x, y]] of [[1, 12], [14, 4], [26, 11], [9, 20]].entries()) { const h = (i + f) % 2 ? 0 : 3; 描(p, 翅鱼, x, y - h + 1); for (let k = 0; k < 5; k++) p.put(x - 1 + k * 3, 28 - (i % 2), hex(k % 2 ? '#e8efe9' : '#9cc4d0')); } },
  海龟(p, f) {
    描(p, f ? ['.......mmmm.......', '....mmYmmYmmm.....', '..mmYmmmYmmmmm.ee.', '..mmmmYmmmYmmmeeke', '.eemmmmmmmmmm..ee.', 'ee...ww....ee.....', '...........eee....'] : ['.......mmmm.......', '....mmYmmYmmm.....', 'eemmYmmmYmmmmm.ee.', '.emmmmYmmmYmmmeeke', '...mmmmmmmmmm..ee.', '....eew...ee......', '...ee....ww.......'], 11, 15);
    for (let x = 8; x < 32; x++) if ((x + f * 3) % 6 < 2) p.put(x, 23, hex('#cfe3e4'));
  },
  豚起(p) { 豚身(p, 1); }, 豚落(p) { 豚身(p, -1); },
  鲸背(p) { 鲸身(p); },
  鲸喷(p, f) {
    鲸身(p); const 白 = hex('#f3f8f6'), 淡 = hex('#a9ced9'); // 水柱往两边散开
    for (let y = 1; y < 15; y++) { const 开 = Math.round((14 - y) * (14 - y) * 0.035); for (const x of [29 - 开, 30 + 开, 29, 30]) if ((y + x + f) % 4) p.put(x, y, y % 3 ? 白 : 淡); if (y < 6) for (let k = -开; k <= 开; k += 2) if ((k + y + f) & 1) p.put(30 + k, y + 1, 淡); }
  },
  鲸尾(p) { // 尾巴竖起来，两片叶子往外翻
    const 皮 = ramp('#16222f', '#27394a', '#3f5870', '#6d889b');
    for (let y = 9; y < 25; y++) { const w = 1.6 + (y - 9) * 0.22; for (let x = Math.round(20 - w); x <= Math.round(20 + w); x++) p.put(x, y, 皮[x < 20 - w * 0.3 ? 2 : 1]); }
    for (let i = 0; i < 13; i++) for (const s of [-1, 1]) { const 高 = Math.round(8 - Math.sin((i / 12) * 2.5) * 4.5), 厚 = Math.max(1, Math.round(4.2 - i * 0.28)); for (let k = 0; k < 厚; k++) p.put(20 + s * i, 高 + k, 皮[k === 0 ? 3 : s < 0 ? 2 : 1]); }
  },
  浮冰(p) { // 一大一小两块，顶上斜着削平，迎光面白，背光面蓝，水线上一道化出来的凹槽
    const 冰 = ramp('#5f8fae', '#8fb9cd', '#c3dfe8', '#f6fcfd');
    for (const [左, 右, 顶左, 顶右, 棱] of [[4, 25, 11, 4, 15], [24, 37, 17, 14, 32]] as const) for (let x = 左; x < 右; x++) {
      const t = (x - 左) / (右 - 左 - 1), 边 = Math.round(Math.max(0, 0.16 - t) * 36 + Math.max(0, t - 0.8) * 46), 顶 = Math.round(顶左 + (顶右 - 顶左) * Math.min(1, t * 1.35)) + 边 + ([0, 1, 0, 0, 2, 1][x % 6]);
      const 面 = x < 棱 + Math.round(Math.sin(x * 1.7)); for (let y = 顶; y < 25; y++) { const 缝 = (x * 2 + y * 3) % 23 === 0 || (x - y + 40) % 17 === 0; p.put(x, y, 冰[y > 22 ? 0 : y - 顶 < 2 ? 3 : 面 ? (缝 ? 1 : bayer(x, y) > (y - 顶) / 20 ? 3 : 2) : 缝 ? 0 : 1]); }
    }
  },
};
const 沫线 = (p: 笔, f: number, 左: number, 右: number, y0: number) => { for (let x = 左; x < 右; x++) { const y = y0 + ((x + f * 2) % 7 < 4 ? 0 : 1); if ((x + f) % 5) p.put(x, y, hex((x + f) % 3 ? '#e8efe9' : '#9cc4d0')); if ((x + f * 3) % 6 < 2) p.put(x, y + 1, hex('#7fb0c4')); } };
export const 物图 = (): 图集 => 拼(物序.flatMap((k) => [0, 1].map((f) => { const p = new PixCore(物宽, 物高); 画物[k](p, f); if (k === '豚起' || k === '豚落') { const q = 勾(p); for (let i = 0; i < 9; i++) q.put((k === '豚起' ? 4 : 27) + i, 27 - ((i * 5 + f * 3) % 4), hex(i % 2 ? '#e8efe9' : '#9cc4d0')); return q; } if (!['沉船', '浮冰', '鲸背', '鲸喷', '鲸尾'].includes(k)) return p; const q = 勾(p); 沫线(q, f, k === '鲸尾' ? 12 : k === '沉船' ? 2 : 1, k === '鲸尾' ? 29 : k === '沉船' ? 37 : 39, 25); return q; })), 物宽, 物高, 4);
/** 小岛脚下的沙洲：平铺在水面上，外圈是浅水，中间长草 */
export function 沙洲图(荒: boolean): 笔 {
  const n = 84, p = new PixCore(n, n), 沙 = ramp('#b79a63', '#d8bf88', '#ecdcae'), 草 = ramp('#3f6b35', '#558540', '#76a24e');
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const dx = (x + 0.5) / n * 2 - 1, dy = (y + 0.5) / n * 2 - 1, a = Math.atan2(dy, dx), d = Math.hypot(dx, dy) * (1 + 0.07 * Math.sin(a * 3 + 1) + 0.05 * Math.sin(a * 7)), b = bayer(x, y);
    if (d < (荒 ? 0.42 : 0.6) + b * 0.06) p.put(x, y, 草[b > 0.66 ? 2 : b > 0.25 ? 1 : 0]); else if (d < 0.78) p.put(x, y, 沙[d > 0.73 ? 0 : b > 0.5 ? 2 : 1]);
    else if (d < 0.84) p.put(x, y, hex('#e8f3ec')); else if (d < 0.99 && b > (d - 0.84) * 6.5) p.put(x, y, hex('#5fb3ac'));
  }
  return p;
}
