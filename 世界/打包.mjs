// 把一个世界压成短文、再原样展开。存档（游戏/src/命运/存档.ts）和“平常年景”（静底.mjs）共用这一套。
// 占地方的是价钱：各城的听闻、路上的信里有上万张价目表，浏览器给网页留的地方装不下它们的原样。
// 所以名字（货、城、路）只写一回，后面用一个字指它；价钱也变成字：
//   三位有效数字以内的一个字（传来传去的行情都是这样，见 经济.mjs 的“三位”），别的留五位有效数字，两个价三个字。
// 压不了的（没见过的写法、太大太小的数）照原样留着，展开时认得出来。
const 字底 = 0x4e00, 字宽 = 1 << 14, 季零 = 8192; // 只用常用汉字那一段，存进 JSON 不必转义
const 十 = Array.from({ length: 23 }, (_, i) => 10 ** i);
const 字 = (数) => String.fromCharCode(字底 + 数);
const 乘十 = (数, 幂) => (幂 < 0 ? 数 / 十[-幂] : 数 * 十[幂]);

/** 一串名字，每个只记一回 */
const 名册 = (名们 = []) => { const 查 = new Map(名们.map((名, i) => [名, i])); return { 名们, 号: (名) => { let i = 查.get(名); if (i === undefined) { 查.set(名, i = 名们.length); 名们.push(名); } return i; } }; };

const 五位码 = (v) => { // 不到 21 位，两个字
  if (typeof v !== 'number' || !(v >= 0) || v >= 1e5) return null; if (!v) return 0;
  const t = v.toExponential(4), 幂 = +t.slice(7) - 4; return 幂 < -22 ? null : 1 + (幂 + 22) * 90000 + (+t[0] * 10000 + +t.slice(2, 6) - 10000);
};
const 五位数 = (码) => (码 ? 乘十((码 - 1) % 90000 + 10000, Math.floor((码 - 1) / 90000) - 22) : 0);
const 三位码 = (v) => { // 正好是三位有效数字的，一个字
  if (!(v >= 0) || v >= 1e5) return null; if (!v) return 0;
  const 幂 = Math.floor(Math.log10(v) + 1e-9) - 2, 头 = Math.round(乘十(v, -幂)); return 幂 < -12 || 头 < 100 || 头 > 999 || 乘十(头, 幂) !== v ? null : 1 + (幂 + 12) * 900 + 头 - 100;
};
const 三位数 = (码) => (码 ? 乘十((码 - 1) % 900 + 100, Math.floor((码 - 1) / 900) - 12) : 0);

/** 一张价目表：头一个字说是哪几样货（加 8192 表示后面一个价一个字） */
function 压价(价, 货序) {
  const 名 = Object.keys(价), 第 = 货序.号(名.join('\n')); if (第 >= 季零) return null;
  const 细 = 名.map((物) => 三位码(价[物])); if (!细.includes(null)) return 字(第 + 季零) + 细.map(字).join('');
  const 码们 = 名.map((物) => 五位码(价[物])); if (码们.includes(null)) return null;
  let 文 = 字(第);
  for (let i = 0; i < 码们.length; i += 2) {
    const a = 码们[i], b = 码们[i + 1];
    文 += b === undefined ? 字(a >> 14) + 字(a & (字宽 - 1)) : 字(a >> 7) + 字((a & 127) << 7 | b >> 14) + 字(b & (字宽 - 1));
  }
  return 文;
}
/** 从 i 起展开一张，回 [价, 下一张从哪儿起]。疏：最早的写法，一个价两个字 */
export function 展价(文, 货序, i = 0, 疏 = false) {
  const 价 = {}, 取 = () => 文.charCodeAt(i++) - 字底, 头 = 取(), 名 = 货序[头 % 季零]; let 留 = -1;
  if (头 >= 季零) for (const 物 of 名) 价[物] = 三位数(取());
  else for (const [第, 物] of 名.entries()) {
    if (留 >= 0) { 价[物] = 五位数(留); 留 = -1; }
    else if (!疏 && 第 + 1 < 名.length) { const 甲 = 取(), 乙 = 取(), 丙 = 取(); 价[物] = 五位数(甲 * 128 + (乙 >> 7)); 留 = (乙 & 127) * 字宽 + 丙; }
    else 价[物] = 五位数(取() * 字宽 + 取());
  }
  return [价, i];
}

const 恰是 = (件, 键们) => { const 有 = Object.keys(件); return 有.length === 键们.length && 键们.every((键, i) => 有[i] === 键); };
const 季字 = (季) => (Number.isInteger(季) && 季 >= -季零 && 季 < 季零 ? 字(季 + 季零) : null);

/** 合并：一模一样的价目表只写一回（平常年景里满世界都在传同几张；乱世里口口走样，没有两张一样的） */
export function 打包(世, { 合并 = false } = {}) {
  const 货序 = 名册(), 名 = 名册(), 表 = 合并 ? 名册() : null, 包 = { ...世 }, 压好 = new Map();
  const 压表 = (价) => { let 文 = 压好.get(价); if (文 === undefined) 压好.set(价, 文 = 压价(价, 货序)); return 文 !== null && 表 ? 字(表.号(文)) : 文; };
  const 压闻 = (闻们) => { // 一个人听来的各城行情：城、季、价目表，一条接一条
    let 文 = ''; for (const [地, 闻] of Object.entries(闻们)) { const 季 = 恰是(闻, ['价', '季']) && 季字(闻.季), 价 = 季 && 压表(闻.价); if (!价) return 闻们; 文 += 字(名.号(地)) + 季 + 价; } return 文;
  };
  if (世.信) 包.信 = 世.信.map((信) => (信.闻 ? { ...信, 闻: 压闻(信.闻) } : 信));
  if (世.听闻) 包.听闻 = Object.fromEntries(Object.entries(世.听闻).map(([地, 听]) => [地, 压闻(听)]));
  for (const 键 of ['价', '常价', '存货']) if (世[键]) 包[键] = Object.fromEntries(Object.entries(世[键]).map(([地, 价]) => [地, 压价(价, 货序) ?? 价]));
  const 两字 = (量) => { const 码 = 五位码(量); return 码 === null ? null : 字(码 >> 14) + 字(码 & (字宽 - 1)); };
  const 串 = (件们, 写) => { let 文 = ''; for (const 件 of 件们) { const 一 = 写(件); if (一 === null) return null; 文 += 一; } return 文; };
  if (世.在途) 包.在途 = 串(世.在途, (件) => { const 量 = 恰是(件, ['路', '到', '物', '量', '到季']) && 两字(件.量), 季 = 季字(件.到季); return 量 && 季 ? 字(名.号(件.路)) + 字(名.号(件.到)) + 字(名.号(件.物)) + 量 + 季 : null; }) ?? 世.在途;
  if (世.船队) 包.船队 = 串(Object.entries(世.船队), ([键, 量]) => { const 段 = 键.split('>'), 文 = 两字(量); return 文 && 段.length === 3 ? 段.map((n) => 字(名.号(n))).join('') + 文 : null; }) ?? 世.船队;
  return { 世: 包, 册: { 货序: 货序.名们.map((s) => (s ? s.split('\n') : [])), 名: 名.名们, ...(表 && { 表: 表.名们 }) } };
}

/** 打包的反面。会就地改 世 */
export function 拆包(世, { 货序, 名, 表 }) {
  const 码 = (文, i) => 文.charCodeAt(i) - 字底, 双 = (文, i) => 五位数(码(文, i) * 字宽 + 码(文, i + 1));
  const 展表 = 表?.map((文) => 展价(文, 货序)[0]); // 同一张表大家共用：没有人会改听来的价目表，添新货时除外（见 经济.mjs 的“补齐”，添两回也一样）
  const 展闻 = (文) => { if (typeof 文 !== 'string') return 文; const 闻们 = {}; for (let i = 0; i < 文.length;) { const 地 = 名[码(文, i)], 季 = 码(文, i + 1) - 季零; let 价; i += 2; if (展表) 价 = 展表[码(文, i++)]; else [价, i] = 展价(文, 货序, i); 闻们[地] = { 价, 季 }; } return 闻们; };
  for (const 信 of 世.信 ?? []) if (信.闻 !== undefined) 信.闻 = 展闻(信.闻);
  for (const 地 in 世.听闻) 世.听闻[地] = 展闻(世.听闻[地]);
  for (const 键 of ['价', '常价', '存货']) for (const 地 in 世[键]) if (typeof 世[键][地] === 'string') 世[键][地] = 展价(世[键][地], 货序)[0];
  if (typeof 世.在途 === 'string') { const 文 = 世.在途; 世.在途 = []; for (let i = 0; i < 文.length; i += 6) 世.在途.push({ 路: 名[码(文, i)], 到: 名[码(文, i + 1)], 物: 名[码(文, i + 2)], 量: 双(文, i + 3), 到季: 码(文, i + 5) - 季零 }); }
  if (typeof 世.船队 === 'string') { const 文 = 世.船队; 世.船队 = {}; for (let i = 0; i < 文.length; i += 5) 世.船队[[0, 1, 2].map((k) => 名[码(文, i + k)]).join('>')] = 双(文, i + 3); }
  return 世;
}
