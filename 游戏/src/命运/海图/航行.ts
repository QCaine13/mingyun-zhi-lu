// 一趟航行。键盘像开船一样：上加速，下减速、停船，左右转舵；也可以按住海面，船朝那边开。
// 有去处时船自己沿着航线走，遇上风暴会绕，松了舵它再找回航线。没有去处就是自由航行：松手后船照原来的方向和快慢一直开。
import * as THREE from 'three';
import type { World } from '../../world/world.ts';
import { 找路, 是海, 点到, 到点, 距, 近水, 长, 躲, 挪, 翻段, 接回, 敞, 外海速, 起航向, 前头撞, 北界, 南界, type 点 } from './航线.ts';
import type { 大海图 } from './海图.ts';
import { hash2 } from '../../sea/coords.ts';
import { 海上的船 } from './路船.ts';
import { 差经, type 天候, type 海况 } from './天候.ts';
import type { 海物, 见闻册 } from './见闻.ts';

export interface 船事 {
  说: (句: string) => void; 丢货: () => string | null;
  /** 时间走到了世界的第几季（只在跨季时叫一次） */ 换季: (第几季: number) => void;
  /** 看清了一样东西。每样只叫一次 */ 见: (物: 海物) => void;
  /** 这样东西已经捞过、网过了 */ 用过: (id: string) => boolean;
  /** 浪平在船上：大浪到了船边就矮下去 */ 压浪?: () => boolean; /** 星盘在怀里：风暴推不歪船 */ 不偏?: () => boolean;
}
export interface 去处 { 点: 点; /** 城的港口 id；海上随手点的地方没有 */ 港?: string }
export interface 航单 {
  处: 点; 航?: number; 到: 去处 | null;
  /** 开船的时刻：世界第几季 ＋ 这一季过了几成 */ T: number;
  /** 走商路：说好了走几季，到了就是几季。自由航行不写，时间一直走 */ 几季?: number;
  /** 海上的钟点 */ 时?: number;
  /** 帆张了几成，0 是停着 */ 帆?: number;
}
const 每季秒 = 40; // 自由航行时，一季在海上过多少秒
const 浪远 = 12, 浪速 = 3.2; // 大浪从多远起、每秒推近多少：从看见到扑上来，将近四秒，够把船头掉过去

export class 航行 {
  处: 点; 航 = 0; 速 = 0; 走了 = 0; T: number; 时: number;
  /** 到了哪座港 */ 到了: string | null = null;
  /** 按住海面：船头朝这边 */ 舵: { x: number; y: number } | null = null; 催 = false;
  /** 键盘：转 −1 往左、1 往右；加 1 加速、−1 减速 */ 转 = 0; 加 = 0;
  /** 帆张了几成：松手也不变，收到 0 就是下了锚 */ 帆 = 1; private 转速 = 0; private 收着 = false;
  get 泊着(): boolean { return this.帆 === 0; } set 泊着(停: boolean) { this.帆 = 停 ? 0 : 1; }
  /** 有船冲着来的时候，两边都放慢些，看得清、躲得及；0 是照常 */ 拦速 = 0; /** 正躲着人：松了舵也照着你给的方向开，躲开了再自己找回航线 */ 守航 = false; /** 满帆、不催的时候这会儿开多快 */ 本速 = 6;
  终: 去处 | null = null; 几季: number | null;
  /** 眼前的天 */ 天气: 海况;
  /** 够得着的东西、进得去的港 */ 近物: 海物 | null = null; 近港: string | null = null;
  private 路: 点[] = []; private 段 = 0; private 全长 = 1; private 偏 = false; private 快 = 10; private 预计 = 1; private 起T: number;
  private 淋 = 0; private 丢过 = 0; private 换 = 0; private 重算 = 0; private 瞧 = 0; private 绕歇 = 0; private 报过 = new Set<string>(); private 冰 = 0;
  /** 风暴里扑过来的一道大浪：往哪边走，离船还有多远。船头迎上去，它就从两边分开 */
  大浪: { dx: number; dz: number; 离: number; 过: boolean } | null = null; private 浪数 = 0;
  /** 夜有多深 0..1，只看钟点：风暴遮黑的白天不算夜 */ 夜 = 0;
  private 见过 = new Set<string>(); private 物们: 海物[] = [];
  private 锚: 点 = { x: 0, z: 0 }; private 困 = 0;

  readonly 图: 大海图; readonly 世界: World; readonly 天: 天候; readonly 册: 见闻册; readonly 港们: readonly { 港: string; 点: 点 }[]; private 事: 船事;

  constructor(图: 大海图, 世界: World, 天: 天候, 册: 见闻册, 港们: readonly { 港: string; 点: 点 }[], 单: 航单, 事: 船事) {
    this.图 = 图; this.世界 = 世界; this.天 = 天; this.册 = 册; this.港们 = 港们; this.事 = 事;
    this.处 = { ...单.处 }; this.T = this.起T = 单.T; this.几季 = 单.几季 ?? null; this.时 = 单.时 ?? 8.5;
    if (单.到) this.去(单.到, false); this.航 = 单.航 ?? (this.路.length ? 起航向(this.路) : this.朝海());
    if (this.几季) { this.快 = 外海速(this.全长, this.几季); this.预计 = Math.min(this.全长, 52) / 5 + Math.max(0, this.全长 - 52) / this.快; }
    this.帆 = 单.帆 ?? 1;
    this.天气 = 天.看(this.处, this.T); 图.浪向 = this.浪(); 图.风.x = this.天气.风.x; 图.风.z = this.天气.风.z;
    this.放路船(); this.瞭望();
  }
  /** 商路走到一半，不照说好的走了，改成自己开。留终：还是去那儿，只是时间照实走 */
  转自由(留终 = false): void { this.几季 = null; this.快 = 10; if (!留终) { this.终 = null; this.路 = []; } }
  /** 从别处回到海上（刚打完一架），船还停着：先把海画一遍 */
  重画(): void { this.图.画(0, 到点(this.处), this.航, 0, 0); }
  /** 在岸边等风暴过去 */
  等风(): void {
    if (this.几季) this.转自由(true);
    for (let i = 0; i < 60 && this.天.看(this.处, this.T).深 > 0.02; i++) { const 前 = Math.floor(this.T); this.T += 0.02; if (Math.floor(this.T) > 前) this.事.换季(Math.floor(this.T)); }
    this.天气 = this.天.看(this.处, this.T); this.速 = 0; this.淋 = 0; this.大浪 = null;
  }
  /** 在岛上住几季再走 */
  住(季: number): void {
    if (this.几季) this.转自由(true); const 到 = this.T + 季;
    for (let k = Math.floor(this.T) + 1; k <= 到; k++) { this.T = k; this.事.换季(k); }
    this.T = 到; this.天气 = this.天.看(this.处, this.T); this.速 = 0; this.淋 = 0; this.大浪 = null;
  }
  /** 眼下打算走的路，海图上画出来 */
  前路(): [number, number][] { return this.终 ? [this.处, ...this.路.slice(this.段 + 1)].map((p) => [p.x / 8 - 180, 90 - p.z / 8]) : []; }
  /** 定个去处，船自己找路；null 就是自己开。找不到路返回 false */
  去(到: 去处 | null, 转 = true): boolean {
    if (转 && this.几季) this.转自由();
    if (!到) { this.终 = null; this.路 = []; return true; }
    const w = this.世界, 从 = 是海(w, this.处.x, this.处.z) ? this.处 : 近水(w, 到点(this.处), 0), 路 = 找路(w, 从, 到.点); if (!路 && 转) return false;
    this.路 = 路 ?? [this.处, 到.点]; this.段 = 0; this.偏 = false; this.全长 = Math.max(1, this.走了 + 长(this.路)); this.终 = { ...到, 点: this.路.at(-1)! }; this.泊着 = false; return true;
  }
  private 浪(): 点 { const l = Math.hypot(this.天气.风.x, this.天气.风.z) || 1; return { x: this.天气.风.x / l, z: this.天气.风.z / l }; }
  /** 出港时船头朝开阔的那一边 */
  private 朝海(): number { let 最 = -1, 向 = 0; for (let i = 0; i < 24; i++) { const a = (i / 24) * Math.PI * 2; let d = 0; while (d < 40 && 是海(this.世界, this.处.x + Math.sin(a) * d, this.处.z - Math.cos(a) * d)) d++; if (d > 最) { 最 = d; 向 = a; } } return 向; }

  private 放路船(): void {
    for (const q of this.图.路船.splice(0)) this.图.scene.remove(q.影.牌);
    this.添路船([...new Set([...海上的船(到点(this.处)), ...(this.终 ? 海上的船(到点(this.终.点)) : [])])]);
  }
  private 添路船(们: ReturnType<typeof 海上的船>): void { for (const 种 of 们) { this.图.加路船(种, 0, 0, 0, 0.25 + Math.random() * 0.35); this.图.路船.at(-1)!.纬 = 89; } }
  /** 走远了的船，换到前方去再遇见；开到了别的海，换成那片海上的船 */
  private 遇船(): void {
    const 合 = 海上的船(到点(this.处)), 有 = new Set(this.图.路船.filter((q) => !q.冲).map((q) => q.影.种)), 缺 = 合.filter((种) => !有.has(种));
    if (缺.length) { for (let i = this.图.路船.length - 1; i >= 0; i--) { const q = this.图.路船[i]; if (!q.冲 && !合.includes(q.影.种) && 距(点到([q.经, q.纬]), this.处) > 34) { this.图.scene.remove(q.影.牌); this.图.路船.splice(i, 1); } } this.添路船(缺); }
    for (const q of this.图.路船) {
      if (q.冲 || 距(点到([q.经, q.纬]), this.处) < 34) continue;
      if (!合.includes(q.影.种) || Math.random() > 0.12) continue;
      const a = this.航 + (Math.random() - 0.5) * 1.5, R = 24 + Math.random() * 8, p = { x: this.处.x + Math.sin(a) * R, z: this.处.z - Math.cos(a) * R };
      if (this.天.深(p, this.T) > 0.2) continue; // 别的船也躲风暴
      if ([[0, 0], [2, 0], [-2, 0], [0, 2], [0, -2]].every(([dx, dz]) => 是海(this.世界, p.x + dx, p.z + dz)) && this.图.路船.every((o) => o === q || 距(点到([o.经, o.纬]), p) > 6)) { [q.经, q.纬] = 到点(p); q.航 = Math.random() * 6.283; }
    }
  }

  /** 船周围有什么、哪座港够得着 */
  private 瞭望(): void {
    this.物们 = this.册.附近(this.处, this.T, Math.max(34, Math.min(80, this.图.远 + 6))).filter((q) => !this.事.用过(q.id));
    let 近 = 6.5; this.近物 = null; let 港近 = 4.2; this.近港 = null;
    for (const q of this.物们) {
      const d = 距(q, this.处); if (d < 11 && q.现 > 0.6 && !this.见过.has(q.id)) { this.见过.add(q.id); this.事.见(q); }
      if (d < 近 && q.现 > 0.4 && (q.种 === '鱼群' || q.种 === '货箱' || q.种 === '龙涎' || q.种 === '沉船' || q.种 === '岛')) { 近 = d; this.近物 = q; }
    }
    for (const g of this.港们) { const d = 距(g.点, this.处); if (d < 港近) { 港近 = d; this.近港 = g.港; } }
  }

  /** 前头有风暴挡着航线：绕开它。绕不开就告诉你 */
  private 避风(): void {
    if (!this.终 || this.天气.深 > 0.3) return;
    const 季每 = this.几季 ? this.几季 / this.全长 : 1 / (每季秒 * 10), 撞 = 前头撞(this.路, this.段, this.处, 110, (p, 走) => this.天.深(p, this.T + 走 * 季每)); if (撞 === null) return;
    this.绕歇 = 5;
    // 只重找风暴这一截：接到航线上风暴那头的一个转角
    let i = this.段 + 1, 走 = 距(this.处, this.路[i]); while (i < this.路.length - 1 && 走 < 撞 + 110) { i++; 走 += 距(this.路[i], this.路[i - 1]); }
    const w = this.世界, 圈 = this.天.扫过(this.T, this.T + (撞 + 50) * 季每).filter((c) => Math.hypot(差经(c.x - this.处.x), c.z - this.处.z) < 260), 从 = 是海(w, this.处.x, this.处.z) ? this.处 : 近水(w, 到点(this.处), 0);
    const 新 = 找路(w, 从, this.路[i], 圈), 名 = this.天.风暴们(this.T).map((b) => ({ b, d: Math.hypot(差经(b.x - this.处.x), b.z - this.处.z) })).sort((a, b) => a.d - b.d)[0]?.b.id ?? '', 头 = !this.报过.has(名); this.报过.add(名);
    if (新 && 长(新) < 走 * 1.7 + 50 && 前头撞(新, 0, this.处, 撞 + 60, (p, s) => this.天.深(p, this.T + s * 季每)) === null) {
      const 移 = Math.round((新.at(-1)!.x - this.路[i].x) / 2880) * 2880; this.路 = [...新, ...this.路.slice(i + 1).map((p) => ({ x: p.x + 移, z: p.z }))]; this.段 = 0; this.全长 = Math.max(1, this.走了 + 长(this.路)); this.终.点 = this.路.at(-1)!;
      if (头) this.事.说('前头黑云压海。船老大转了舵，绕着走。');
    } else if (头) this.事.说('风暴横在前头，绕不过去。想换条路，就自己掌舵。');
  }

  /** 大浪推近一步。到了船边，看船头是不是迎着它 */
  private 扑(q: NonNullable<航行['大浪']>, dt: number): void {
    q.离 -= 浪速 * dt; if (q.离 < -4) this.大浪 = null;
    if (q.过 || q.离 > 0) return; q.过 = true;
    if (this.天气.深 < 0.3) return; // 已经从风暴里出来了
    if (-(Math.sin(this.航) * q.dx - Math.cos(this.航) * q.dz) > 0.7) { this.事.说('船头顶了上去，浪从两边分开了。'); return; }
    if (this.事.压浪?.()) { this.事.说('大浪到了船边，自己矮了下去。'); return; }
    const 头 = !this.丢过++, 物 = this.事.丢货(); this.事.说(`${物 ? `大浪扑上甲板，卷走了一箱${物}。` : '大浪扑上甲板，好在舱里没货。'}${头 ? '船头迎着浪，才顶得住。' : ''}`);
  }

  走(dt: number): void {
    if (this.舵 && this.泊着) this.泊着 = false;
    if (this.加) { this.帆 = Math.min(1, Math.max(0, this.帆 + this.加 * dt * 0.9)); this.收着 = this.加 < 0; } // 一秒出头，从停船到满帆
    else if (this.收着) { this.收着 = false; if (this.帆 < 0.15) this.帆 = 0; } // 收帆收到差不多了，就是想停
    const 掌 = !!this.舵 || !!this.转, 满 = this.帆;
    if ((掌 || 满 < 1) && this.几季 && this.T >= this.起T + this.几季 - 2e-4) this.转自由(true); // 在外头逛得太久，说好的日子早过了
    const 图 = this.图, w = this.世界, 自由 = !this.几季, 剩 = this.终 ? 距(this.处, this.终.点) : 1e9;
    // 时间。商路说好几季就是几季：绕路、磨蹭都不多算，按着快走也不少算
    const 前T = Math.floor(this.T), 快进 = dt * (this.催 ? 2.4 : 1), 走前 = this.T;
    this.T = 自由 ? this.T + 快进 / 每季秒 : Math.min(this.起T + this.几季! - 1e-4, this.T + (快进 / this.预计) * this.几季!);
    this.时 = (this.时 + (this.T - 走前) * (自由 ? 15 : this.全长 < 15 ? 8 / this.几季! : 24)) % 24;
    if (Math.floor(this.T) > 前T) this.事.换季(Math.floor(this.T));

    const h = (this.天气 = this.天.看(this.处, this.T)), 变 = Math.min(1, dt * 0.8); 图.风.x += (h.风.x - 图.风.x) * 变; 图.风.z += (h.风.z - 图.风.z) * 变; 图.风.k += (Math.min(1, 0.22 + h.力 * 0.42) - 图.风.k) * 变;
    // 顺风快，顶风慢；没风就挪不动；风暴里得收帆
    const 风长 = h.力 || 1, 顺 = (Math.sin(this.航) * h.风.x - Math.cos(this.航) * h.风.z) / 风长, 流 = Math.sin(this.航) * h.流.x - Math.cos(this.航) * h.流.z, 阶 = THREE.MathUtils.smoothstep;
    const 敞着 = 敞(w, this.处), 催 = this.催 ? 2.4 : 1;
    let 想快: number;
    if (自由) {
      const 帆 = (0.72 + 0.4 * Math.min(1, h.力 / 0.6)) * (0.62 + 0.38 * 阶(顺, -0.95, -0.2) + 0.12 * 阶(顺, 0.3, 1));
      想快 = ((3.4 + (this.快 - 3.4) * 敞着) * 帆 + 流 * 1.2) * (this.近物 && !this.催 ? 0.6 : 1) * (1 - 0.5 * h.深) * 催 * 满;
      if (this.终) 想快 = Math.min(想快, 2.4 + 剩 * 0.5);
    } else { // 商路：离港、进港慢，外海快；风只帮一点点忙，几季到是说好的
      const 岸慢 = 阶(Math.min(this.走了 + 3, 剩), 1, 26);
      想快 = (2.4 + (5.6 + (this.快 - 8) * (this.快 > 8 ? 敞着 : 0)) * 岸慢) * (1 + 0.14 * 顺 * Math.min(1, h.力) + 流 * 0.08) * (1 - 0.45 * h.深) * 催 * 满;
    }
    if (满 > 0.05) this.本速 = 想快 / 催 / 满;
    if (this.拦速) 想快 = Math.min(想快, this.拦速 * 催 * 满);
    this.速 += (Math.min(32, Math.max(0, 想快)) - this.速) * Math.min(1, dt * (满 ? 1.6 : 2.4)); if (!满 && this.速 < 0.05) this.速 = 0;

    // 往哪开。图块还没装好的地方，先按粗的海岸线认水
    const 水 = (p: 点) => p.z > 北界 && p.z < 南界 && 图.是水(到点(p), () => 是海(w, p.x, p.z));
    let 向: number;
    if (this.舵) { 向 = Math.atan2(this.舵.x, this.舵.y); this.偏 = true; }
    else if (this.转) { 向 = this.航; this.偏 = true; this.重算 = 1.2; } // 松了舵，过一会儿才自己找回航线
    else if (!this.终 || !满 || this.守航) 向 = this.航;
    else {
      if (this.偏 && (this.重算 -= dt) <= 0) { // 松手了：从这儿重新找一条路
        this.重算 = 0.6; const 新 = 接回(w, this.路, this.段, this.处) ?? 找路(w, 是海(w, this.处.x, this.处.z) ? this.处 : 近水(w, 到点(this.处), 0), this.终.点);
        if (新) { this.路 = 新; this.段 = 0; this.偏 = false; this.全长 = Math.max(1, this.走了 + 长(新)); this.终.点 = 新.at(-1)!; }
      }
      if ((this.绕歇 -= dt) <= 0 && !this.偏) { this.绕歇 = 1; this.避风(); }
      this.段 = 翻段(w, this.路, this.段, this.处);
      const q = this.路[this.段 + 1]; 向 = 躲(this.处, Math.atan2(差经(q.x - this.处.x), this.处.z - q.z), 水, Math.min(3.2, 剩));
    }
    this.转速 += (this.转 * (满 ? 1.5 : 1) - this.转速) * Math.min(1, dt * 6); this.航 += this.转速 * dt; // 舵有一点惯性；停着也能原地掉头
    const 差 = this.转 ? 0 : Math.atan2(Math.sin(向 - this.航), Math.cos(向 - this.航)); this.航 += 差 * Math.min(1, dt * (this.舵 ? 3 : 2.6 + this.速 * 0.25));

    const 步 = Math.max(1, Math.ceil((this.速 * dt) / 0.12)), l = (this.速 * dt) / 步;
    for (let i = 0; i < 步 && l > 0; i++) {
      const p = 挪(this.处, this.航, l, 水);
      if (!p) { this.速 *= 0.8; break; }
      if ((!this.终 || this.守航) && !掌) { const a = Math.atan2(p.x - this.处.x, this.处.z - p.z); this.航 += Math.atan2(Math.sin(a - this.航), Math.cos(a - this.航)) * 0.06; } // 没人掌舵，擦着岸就顺着岸走
      this.处 = p; this.走了 += l;
    }
    // 风和流推着船横走：平常只是一点点，风暴里推得动一条大船
    if (自由 || h.深 > 0.2) {
      const 推 = this.泊着 ? 0 : (0.25 + (this.事.不偏?.() ? 0 : 2.2 * h.深)) * dt, dx = h.风.x * 推 + (自由 && !this.泊着 ? h.流.x * dt : 0), dz = h.风.z * 推 + (自由 && !this.泊着 ? h.流.z * dt : 0), p = { x: this.处.x + dx, z: this.处.z + dz };
      if (水({ x: p.x + dx * 3, z: p.z + dz * 3 }) && 水(p) && 是海(w, p.x, p.z)) this.处 = p;
    }
    if (!this.终) this.处.x = ((this.处.x % 2880) + 2880) % 2880;
    if ((this.处.z < 北界 + 3 || this.处.z > 南界 - 3) && (this.冰 -= dt) <= 0) { this.冰 = 25; this.事.说('前头全是冰，船过不去了。'); }

    // 卡在湾里出不来：松手三秒还没挪窝，就从最近的开阔水面重新走
    if (掌 || 满 < 0.4 || !this.终 || 距(this.处, this.锚) > 1.2) { this.锚 = this.处; this.困 = 0; }
    else if ((this.困 += dt) > 3) { this.困 = 0; this.处 = 近水(w, 到点(this.处)); this.偏 = true; this.重算 = 0; }

    // 风暴
    if (!this.终) for (const b of this.天.风暴们(this.T)) if (!this.报过.has(b.id) && Math.hypot(差经(b.x - this.处.x), b.z - this.处.z) < b.半径 + 22 && b.强 > 0.35) { this.报过.add(b.id); this.事.说('天边黑了一大片，风也变了。是风暴。'); }
    if (h.深 > 0.45) this.淋 += dt; else this.淋 = Math.max(0, this.淋 - dt * 0.3);
    if (!this.大浪 && this.淋 > (this.浪数 ? 4 : 1) && (自由 || !this.丢过)) { // 大体顺着风来，偏一点
      const a = Math.atan2(h.风.x, -h.风.z) + (hash2(++this.浪数, Math.floor(this.起T * 997), 71) - 0.5) * 2; this.淋 = 0; this.大浪 = { dx: Math.sin(a), dz: -Math.cos(a), 离: 浪远, 过: false };
    }
    if (this.大浪) this.扑(this.大浪, dt);
    if ((this.换 += dt) > 0.4) { this.换 = 0; this.遇船(); }
    if ((this.瞧 -= dt) <= 0) { this.瞧 = 0.2; this.瞭望(); }

    // 昼夜；阴天和风暴里天色发暗
    const 高 = Math.sin(((this.时 - 6) / 12) * Math.PI) * 50 + 14, 晴光 = 0.2 + 0.8 * 阶(高, -26, 22), 浪 = this.大浪, 光 = 晴光 * (1 - 0.4 * h.深 - 0.16 * h.阴 * (1 - h.深)); // 夜短一些，也不黑透
    图.光.setContinuousDaylight({ sunElevationDeg: 高, light: 光, phase: 晴光 > 0.6 ? 'day' : 晴光 > 0.24 ? (this.时 < 12 ? 'dawn' : 'dusk') : 'night' }, this.时);
    图.cam.setDistance((40 + 14 * (自由 ? 敞着 * 0.8 + 0.2 : 阶(Math.min(this.走了 + 3, 剩), 1, 26))) * 图.望, false);
    图.天 = { 暴们: this.天.风暴们(this.T).filter((b) => Math.hypot(差经(b.x - this.处.x), b.z - this.处.z) < b.半径 + 110), 深: h.深, 雨: h.雨, 阴: h.阴 }; 图.海物 = this.物们;
    图.夜 = this.夜 = 1 - 阶(晴光, 0.36, 0.62); 图.大浪 = 浪 && { x: this.处.x - 浪.dx * 浪.离, z: this.处.z - 浪.dz * 浪.离, dx: 浪.dx, dz: 浪.dz, 离: 浪.离 };
    图.画(dt, 到点(this.处), this.航, Math.min(1, this.速 / 7), this.速);
    if (this.终 && 距(this.处, this.终.点) < 1.5) { if (this.终.港) this.到了 = this.终.港; else { this.终 = null; this.路 = []; this.泊着 = true; this.事.说('到了你点的地方，船停下来了。'); } }
  }
}
