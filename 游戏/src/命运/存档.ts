// 存档分两份。
// 大的一份：世界和人都在里面，写一遍要几十毫秒，画面会顿一下，所以只在港里写。
// 小的一份：海上只记人和船。世界还是出港时那一份，读回来照样再过几季就到了（掷骰子的种子在世界里，过出来是一样的）。

export interface 仓库 { getItem(键: string): string | null; setItem(键: string, 值: string): void; removeItem(键: string): void }
type 有季 = { 季: number; 种子: number };

/** 小数留五位有效数字，存档小一半；整数（种子、季）一位也不能动 */
export const 短 = (_: string, v: unknown): unknown => typeof v === 'number' && !Number.isInteger(v) ? +v.toPrecision(5) : v;

// 路上的信、各城的听闻里有几千张价目表，照原样写要四百多万字，浏览器给网页留的地方装不下（手机上更小）。
// 所以价目表另有写法：货名只在 货序 里写一回，两个价钱合起来压成三个字。留的还是五位有效数字，读回来和不压一模一样。
// （口耳相传时每个人说的都有点走样，所以没有两张表是一样的，合并重复的那条路走不通。）
const 字底 = 0x4e00, 字宽 = 1 << 14; // 只用常用汉字那一段，存进 JSON 不必转义
const 十 = Array.from({ length: 23 }, (_, i) => 10 ** i);
type 价表 = Record<string, number>;

function 压价(价: 价表, 货序: string[][], 查: Map<string, number>): string | null {
  const 名 = Object.keys(价), 键 = 名.join(); let 第 = 查.get(键);
  if (第 === undefined) { if (货序.length >= 字宽) return null; 查.set(键, 第 = 货序.length); 货序.push(名); }
  let 文 = String.fromCharCode(字底 + 第); const 码们: number[] = [];
  for (const 物 of 名) {
    const v = 价[物]; if (typeof v !== 'number' || !(v >= 0) || v >= 1e5) return null; // 压不了的照原样写
    let 码 = 0;
    if (v > 0) { const t = v.toExponential(4), 幂 = +t.slice(7) - 4; if (幂 < -22) return null; 码 = 1 + (幂 + 22) * 90000 + (+t[0]! * 10000 + +t.slice(2, 6) - 10000); }
    码们.push(码); // 一个码不到 21 位，一个字装 14 位
  }
  for (let i = 0; i < 码们.length; i += 2) {
    const a = 码们[i]!, b = 码们[i + 1];
    if (b === undefined) { 文 += String.fromCharCode(字底 + (a >> 14), 字底 + (a & (字宽 - 1))); break; }
    文 += String.fromCharCode(字底 + (a >> 7), 字底 + ((a & 127) << 7 | b >> 14), 字底 + (b & (字宽 - 1)));
  }
  return 文;
}
/** 紧：两个价三个字；不紧是从前的写法，一个价两个字 */
function 展价(文: string, 货序: string[][], 紧: boolean): 价表 {
  const 价: 价表 = {}, 名 = 货序[文.charCodeAt(0) - 字底]!; let i = 1, 留 = -1; const 取 = () => 文.charCodeAt(i++) - 字底;
  for (const [第, 物] of 名.entries()) {
    let 码: number;
    if (留 >= 0) { 码 = 留; 留 = -1; }
    else if (紧 && 第 + 1 < 名.length) { const 甲 = 取(), 乙 = 取(), 丙 = 取(); 码 = 甲 * 128 + (乙 >> 7); 留 = (乙 & 127) * 字宽 + 丙; }
    else 码 = 取() * 字宽 + 取();
    if (!码) { 价[物] = 0; continue; }
    const 数 = (码 - 1) % 90000 + 10000, 幂 = Math.floor((码 - 1) / 90000) - 22; 价[物] = 幂 < 0 ? 数 / 十[-幂]! : 数 * 十[幂]!;
  }
  return 价;
}
/** 世界里每一条传来传去的行情 */
function* 行情们(世: unknown): Generator<{ 价: 价表 | string }> {
  const { 信, 听闻 } = 世 as { 信?: { 闻?: Record<string, { 价: 价表 }> }[]; 听闻?: Record<string, Record<string, { 价: 价表 }>> };
  for (const 封 of 信 ?? []) yield* Object.values(封.闻 ?? {});
  for (const 听 of Object.values(听闻 ?? {})) yield* Object.values(听);
}

export class 档案<世型 extends 有季, 我型> {
  /** 大的那份里，世界走到哪儿了。小的那份要对得上它才作数 */
  private 底: 有季 | null = null;
  private 处: string; private 仓: 仓库;
  constructor(处: string, 仓: 仓库) { this.处 = 处; this.仓 = 仓; }

  /** 改文：旧存档里的老地名换成新的 */
  读(改文: (文: string) => string = (文) => 文): { 世: 世型; 我: 我型 } | null {
    const { 货序, 紧, ...大 } = (JSON.parse(改文(this.仓.getItem(this.处) ?? 'null')) ?? {}) as { 世: 世型; 我: 我型; 货序?: string[][]; 紧?: 1 }; if (!大.世) return null;
    for (const 闻 of 行情们(大.世)) if (typeof 闻.价 === 'string') 闻.价 = 展价(闻.价, 货序!, !!紧);
    this.底 = { 季: 大.世.季, 种子: 大.世.种子 };
    try {
      const 小 = JSON.parse(this.仓.getItem(`${this.处}-海`) ?? 'null') as { 底: 有季; 我: 我型 } | null;
      if (小?.我 && 小.底.季 === 大.世.季 && 小.底.种子 === 大.世.种子) 大.我 = 小.我;
    } catch { /* 小的那份坏了，就从出港的时候接着来 */ }
    return 大;
  }
  /** 在港里：全写下来。写不下会抛错，那时原来的两份都还在 */
  全存(世: 世型, 我: 我型): void {
    const 货序: string[][] = [], 查 = new Map<string, number>(), 压好 = new Map<unknown, string>();
    for (const 闻 of 行情们(世)) { const 文 = 压价(闻.价 as 价表, 货序, 查); if (文) 压好.set(闻.价, 文); }
    this.仓.setItem(this.处, JSON.stringify({ 世, 我, 货序, 紧: 1 }, (键, v) => (键 === '价' && 压好.get(v)) || 短(键, v))); this.底 = { 季: 世.季, 种子: 世.种子 }; this.仓.removeItem(`${this.处}-海`);
  }
  /** 在海上：只写人和船 */
  轻存(我: 我型): void { if (this.底) this.仓.setItem(`${this.处}-海`, JSON.stringify({ 底: this.底, 我 }, 短)); }
}
