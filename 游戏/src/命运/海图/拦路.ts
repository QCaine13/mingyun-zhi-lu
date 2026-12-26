// 一条没挂旗的船从前头压过来：追得上就要说话，躲得开就过去了。赢过的那位不拦你，只是凑过来打个招呼。
import { 是海, 点到, 到点, 距, 躲, 敞, 北界, 南界, type 点 } from './航线.ts';
import { 差经 } from './天候.ts';
import type { World } from '../../world/world.ts';
import type { 航行 } from './航行.ts';
import type { 大海图, 路人船 } from './海图.ts';
import type { 船长型 } from '../单挑/船长们.ts';

export interface 拦事 {
  /** 这会儿、这片海该不该遇见谁 */ 挑: () => 船长型 | null; /** 已经赢过他 */ 熟: (人: 船长型) => boolean;
  /** 来了（只叫一次） */ 来了: (人: 船长型, 熟: boolean) => void; /** 追上了 */ 追上: (人: 船长型) => void; /** 熟人到了跟前 */ 招呼: (人: 船长型) => void; /** 躲开了 */ 甩开: (人: 船长型) => void;
}
const 慢 = 6.5, 追多久 = 18, 拉开 = 40, 贴着 = 4.4;

export class 拦路 {
  private 船: 路人船 | null = null; 人: 船长型 | null = null; 熟 = false; private 段: '没' | '追' | '旁' | '走' = '没'; private 时 = 0; private 掷钟 = 6; private 绕 = 1; private 掌过 = false;
  private 图: 大海图; private 世界: World; private 程: 航行; private 事: 拦事;
  constructor(图: 大海图, 世界: World, 程: 航行, 事: 拦事) { this.图 = 图; this.世界 = 世界; this.程 = 程; this.事 = 事; }

  /** 正冲着你来 */ get 追着(): boolean { return this.段 === '追' && !this.熟; }
  /** 就在旁边的熟人，能喊话 */ get 旁边(): 船长型 | null { return this.段 === '旁' ? this.人 : null; }
  /** 牌子写在船头上：场景里哪儿 */
  get 在(): { x: number; z: number; 名: string; 点: 点 } | null { return this.船 && this.段 !== '走' ? { ...this.图.到景([this.船.经, this.船.纬]), 名: this.熟 ? this.人!.名 : '没挂旗的船', 点: 点到([this.船.经, this.船.纬]) } : null; }

  /** 哪儿都开阔、没风暴、离港远，才会遇见 */
  private 合适(): boolean {
    const 程 = this.程; if (程.天气.深 > 0.05 || 程.近港 || 程.泊着 || 程.速 < 2 || 敞(this.世界, 程.处) < 0.45) return false;
    return 程.港们.every((g) => 距(g.点, 程.处) > 16) && (!程.终 || 距(程.终.点, 程.处) > 34);
  }
  /** 从船头两侧四十度上下压过来，船越快，来得越远：照直开，多半四到八秒碰上；头三秒里转舵、把他甩到船尾，多半躲得开 */
  来(人: 船长型): boolean {
    const { 程, 世界: w } = this;
    const 左 = Math.random() < 0.5 ? -1 : 1;
    for (let i = 0; i < 14; i++) {
      const a = 程.航 + (i % 2 ? -左 : 左) * (0.56 + (i % 7) * 0.045), R = 25 + Math.min(慢, 程.本速) * 1.4 - (i % 4), p = { x: 程.处.x + Math.sin(a) * R, z: 程.处.z - Math.cos(a) * R }; let 通 = p.z > 北界 && p.z < 南界;
      for (let k = 0; 通 && k <= 12; k++) { const x = 程.处.x + (p.x - 程.处.x) * (k / 12), z = 程.处.z + (p.z - 程.处.z) * (k / 12); 通 = [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]].every(([dx, dz]) => 是海(w, x + dx!, z + dz!)); }
      if (!通) continue;
      const [经, 纬] = 到点(p); this.收(); this.人 = 人; this.熟 = this.事.熟(人); this.船 = this.图.来船(人.船, 经, 纬, a + Math.PI); this.段 = '追'; this.时 = 0; this.掌过 = false; 程.拦速 = 慢; this.事.来了(人, this.熟); return true;
    }
    return false;
  }
  收(): void { if (this.船) this.图.去船(this.船); this.船 = null; this.人 = null; this.段 = '没'; this.程.拦速 = 0; this.程.守航 = false; }
  /** 话说完了、架打完了：各走各的 */
  散(): void { if (!this.船) return; this.段 = '走'; this.时 = 0; this.程.拦速 = 0; this.程.守航 = false; this.船.航 = this.程.航 + 2.4; this.船.速 = 4; }

  走(dt: number): void {
    const { 程, 船 } = this; this.时 += dt;
    if (!船) { if ((this.掷钟 -= dt) > 0) return; this.掷钟 = 1; if (Math.random() > 1 / 14) return; const 人 = this.合适() ? this.事.挑() : null; if (人) this.来(人); return; }
    const p = 点到([船.经, 船.纬]), 离 = 距(p, 程.处), 向 = Math.atan2(差经(程.处.x - p.x), p.z - 程.处.z), 催 = 程.催 ? 2.4 : 1;
    const 转 = (到: number, 快: number) => { const d = Math.atan2(Math.sin(到 - 船.航), Math.cos(到 - 船.航)); 船.航 += d * Math.min(1, dt * 快); };
    const 水 = (q: 点) => 是海(this.世界, q.x, q.z);
    if (this.段 === '走') { if (离 > 46 || this.时 > 30) this.收(); return; }
    if (this.段 === '旁') { // 并着船头走一小段，再各走各的
      const 边 = { x: 程.处.x + Math.cos(程.航) * 4.6 * this.绕, z: 程.处.z + Math.sin(程.航) * 4.6 * this.绕 }, dx = 差经(边.x - p.x), dz = 边.z - p.z, 差 = Math.hypot(dx, dz); 转(差 > 1.2 ? Math.atan2(dx, -dz) : 程.航, 2.4); 船.速 = Math.min(程.速 * 1.1 + 2, 差 * 1.6 + 程.速 * 0.7);
      if (this.时 > 16 || 离 > 14 || 程.近港) this.散(); return;
    }
    // 先慢慢提起速来，留出工夫给人看清、转舵。迎着你要去的地方开，不是跟在后头。
    // 你动了舵、把他甩到船尾，他就再也追不上，过了十二秒越落越远：躲不躲得开，看的是转得及不及时，不是谁的船快
    if ((程.转 || 程.舵) && !this.熟) this.掌过 = 程.守航 = true; const 船尾 = Math.cos(向 + Math.PI - 程.航) < 0;
    const 本 = Math.max(4, Math.min(慢, 程.本速)) * (!this.掌过 ? 1.15 : this.时 >= 12 ? 0.8 : 船尾 ? 0.92 : 1.15) * 催, 提 = Math.min(1, 0.1 + this.时 / 6), 赶 = Math.min(2.5, 离 / (本 + 程.速 + 0.1)), 前 = { x: 程.处.x + Math.sin(程.航) * 程.速 * 赶, z: 程.处.z - Math.cos(程.航) * 程.速 * 赶 };
    转(躲(p, 离 < 7 ? 向 : Math.atan2(差经(前.x - p.x), p.z - 前.z), 水, Math.min(3.2, 离)), 2.2); 船.速 = this.熟 ? 本 * 提 * 1.15 : 本 * 提;
    if (离 < (this.熟 ? 7 : 贴着)) { if (this.熟) { this.段 = '旁'; this.时 = 0; this.绕 = Math.sin(向 + Math.PI - 程.航) > 0 ? 1 : -1; 程.拦速 = 0; this.事.招呼(this.人!); } else { 船.速 = 0; this.事.追上(this.人!); } return; }
    if (this.时 > 追多久 || 离 > 拉开 || 程.近港) { const 人 = this.人!, 熟 = this.熟; this.散(); if (!熟) this.事.甩开(人); }
  }
}
