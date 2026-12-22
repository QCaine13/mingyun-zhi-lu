// 一趟航行：船自己沿着航线走；按住海面就由你掌舵，松手它再找回航线。风暴看得见，也绕得开。
import * as THREE from 'three';
import type { World } from '../../world/world.ts';
import { 找路, 是海, 点到, 到点, 距, 近水, 长, 躲, 挪, 翻段, 接回, 敞, 外海速, type 点, 起航向 } from './航线.ts';
import type { LonLat } from '../../world/grid.ts';
import { hash2 } from '../../sea/coords.ts';
import type { 大海图 } from './海图.ts';
import type { 船种 } from './小影.ts';
import 位表 from './城位.json';

const 城位 = 位表 as unknown as Record<string, [number, number, number]>;
export type 天气表 = Record<string, { 范围: [number, number, number, number]; 月: number[]; 常见: number }>;

export interface 船事 { 说: (句: string) => void; 丢货: () => string | null; 换季: (第几季: number) => void }
export class 航行 {
  处: 点; 航 = 0; 速 = 0; 走了 = 0; 到了 = false;
  舵: { x: number; y: number } | null = null; 催 = false;
  private 路: 点[]; private 段 = 0; private 全长: number; private 偏 = false; private 终: 点; private 起季: number;
  private 暴点: 点 | null = null; private 报过 = false; private 淋 = 0; private 丢过 = false; private 季 = 0; private 换 = 0; private 重算 = 0;

  constructor(readonly 图: 大海图, readonly 世界: World, 从: string, readonly 到城: string, 季: number, readonly 几季: number, 天气: 天气表, private 事: 船事) {
    this.起季 = 季; this.处 = 近水(世界, [城位[从][0], 城位[从][1]]); this.终 = 近水(世界, [城位[到城][0], 城位[到城][1]]);
    this.路 = 找路(世界, this.处, this.终) ?? [this.处, this.终]; this.全长 = 长(this.路); this.快 = 外海速(this.全长, 几季);
    this.航 = 起航向(this.路);
    const 夏 = Math.cos(((this.月(0.3) - 7) / 6) * Math.PI) >= 0 ? 1 : -1; 图.浪向 = { x: 0.8 * 夏, z: -0.6 * 夏 }; 图.风.x = 0.6 * 夏; 图.风.z = -0.5 * 夏;
    this.设风暴(天气); this.放路船();
  }
  目标(): { x: number; z: number } { return this.终; }
  /** 现在是几月（1..12），从出发的季节往后数 */
  月(进 = this.进()): number { return Math.floor((2 + 3 * ((this.起季 % 4) + 进 * this.几季)) % 12) + 1; }
  /** 走到几成了：只进不退，绕路时天色不会倒流 */
  进(): number { return (this.顶 = Math.max(this.顶, Math.min(1, 1 - this.剩() / this.全长))); }
  private readonly 快: number; private 顶 = 0; private 锚: 点 = { x: 0, z: 0 }; private 困 = 0;
  private 剩(): number { let s = 距(this.处, this.路[Math.min(this.段 + 1, this.路.length - 1)]); for (let i = this.段 + 2; i < this.路.length; i++) s += 距(this.路[i], this.路[i - 1]); return s; }

  /** 沿路看过去：到那片海时正好是风暴月份，就可能撞上一场 */
  private 设风暴(天气: 天气表): void {
    let 走 = 0; const 候: 点[] = [];
    for (let i = 1; i < this.路.length; i++) { const a = this.路[i - 1], b = this.路[i], L = 距(a, b); for (let d = 0; d < L; d += 6) {
      const p = { x: a.x + ((b.x - a.x) * d) / L, z: a.z + ((b.z - a.z) * d) / L }, 进 = (走 + d) / this.全长, [lon, lat] = 到点(p); if (进 < 0.12 || 进 > 0.88) continue;
      for (const [名, q] of Object.entries(天气)) if (lon > q.范围[0] && lon < q.范围[2] && lat > q.范围[1] && lat < q.范围[3] && q.月.includes(this.月(进)) && hash2(this.起季, 名.length * 7 + q.月[0], 501) < q.常见) 候.push(p);
    } 走 += L; }
    // 要有绕的余地：四周都得是开阔的海
    const 宽 = 候.filter((p) => Array.from({ length: 12 }, (_, i) => 是海(this.世界, p.x + Math.cos(i * 0.5236) * 13, p.z + Math.sin(i * 0.5236) * 13)).filter(Boolean).length >= 10);
    if (宽.length) { this.暴点 = 宽[Math.floor(hash2(this.起季, 3, 502) * 宽.length)]; const [经, 纬] = 到点(this.暴点); this.图.暴 = { 经, 纬, 半径: 8, 强: 1 }; } else this.图.暴 = null;
  }

  private 种们([lon, lat]: LonLat): 船种[] { return lat > 30 && lon > 5 && lon < 42 ? ['阿拉伯帆船', '三桅船', '渔船'] : lon > 98 ? ['戎克', '福船', '舢板', '大帆船'] : lon > 60 ? ['印度帆船', '阿拉伯帆船', '大帆船', '渔船'] : lon > 30 ? ['阿拉伯帆船', '缝合船', '大帆船'] : ['大帆船', '三桅船', '渔船']; }
  private 放路船(): void {
    for (const q of this.图.路船.splice(0)) this.图.scene.remove(q.影.牌);
    for (const 种 of [...new Set([...this.种们(到点(this.处)), ...this.种们(到点(this.终))])]) { this.图.加路船(种, 0, 0, 0, 0.25 + Math.random() * 0.35); this.图.路船.at(-1)!.纬 = 89; }
  }
  /** 走远了的船，换到前方去再遇见 */
  private 遇船(): void {
    const 合 = this.种们(到点(this.处));
    for (const q of this.图.路船) {
      if (距(点到([q.经, q.纬]), this.处) < 34) continue;
      if (!合.includes(q.影.种) || Math.random() > 0.05) { continue; }
      const a = this.航 + (Math.random() - 0.5) * 1.5, R = 24 + Math.random() * 8, p = { x: this.处.x + Math.sin(a) * R, z: this.处.z - Math.cos(a) * R };
      if ([[0, 0], [2, 0], [-2, 0], [0, 2], [0, -2]].every(([dx, dz]) => 是海(this.世界, p.x + dx, p.z + dz)) && this.图.路船.every((o) => o === q || 距(点到([o.经, o.纬]), p) > 6)) { [q.经, q.纬] = 到点(p); q.航 = Math.random() * 6.283; }
    }
  }

  走(dt: number): void {
    const 图 = this.图, w = this.世界, 剩 = 距(this.处, this.终), 出 = this.走了;
    // 风：夏天从西南来，冬天从东北来
    const 夏 = Math.cos(((this.月() - 7) / 6) * Math.PI); 图.风.x += (0.55 * 夏 + 0.35 * Math.sin(图.时 * 0.05) - 图.风.x) * dt * 0.5; 图.风.z += (-0.6 * 夏 + 0.2 * Math.cos(图.时 * 0.07) - 图.风.z) * dt * 0.5; 图.风.k = 0.42 + 0.14 * Math.sin(图.时 * 0.09);
    const 顺 = Math.sin(this.航) * 图.风.x - Math.cos(this.航) * 图.风.z;
    // 离港、进港慢，外海快
    const 岸慢 = THREE.MathUtils.smoothstep(Math.min(出 + 3, 剩), 1, 26), 敞着 = this.快 > 8 ? 敞(w, this.处) : 0,
      想快 = Math.min(32, (2.4 + (5.6 + (this.快 - 8) * 敞着) * 岸慢) * (1 + 0.14 * 顺) * (1 - 0.45 * 图.深) * (this.催 ? 2.4 : 1));
    this.速 += (想快 - this.速) * Math.min(1, dt * 1.6);

    // 往哪开
    const 水 = (p: 点) => 图.是水(到点(p));
    let 向: number;
    if (this.舵) { 向 = Math.atan2(this.舵.x, this.舵.y); this.偏 = true; }
    else {
      if (this.偏 && (this.重算 -= dt) <= 0) { // 松手了：从这儿重新找一条路
        this.重算 = 0.6; const 新 = 接回(w, this.路, this.段, this.处) ?? 找路(w, 是海(w, this.处.x, this.处.z) ? this.处 : 近水(w, 到点(this.处), 0), this.终);
        if (新) { this.路 = 新; this.段 = 0; this.偏 = false; this.全长 = Math.max(1, this.走了 + 长(新)); }
      }
      this.段 = 翻段(w, this.路, this.段, this.处);
      const q = this.路[this.段 + 1]; 向 = 躲(this.处, Math.atan2(q.x - this.处.x, this.处.z - q.z), 水, Math.min(3.2, 剩));
    }
    const 差 = Math.atan2(Math.sin(向 - this.航), Math.cos(向 - this.航)); this.航 += 差 * Math.min(1, dt * (this.舵 ? 3 : 2.6 + this.速 * 0.25));

    const 步 = Math.max(1, Math.ceil((this.速 * dt) / 0.12)), l = (this.速 * dt) / 步;
    for (let i = 0; i < 步; i++) {
      const p = 挪(this.处, this.航, l, 水);
      if (!p) { this.速 *= 0.8; break; }
      this.处 = p; this.走了 += l;
    }

    // 卡在湾里出不来：松手三秒还没挪窝，就从最近的开阔水面重新走
    if (this.舵 || 距(this.处, this.锚) > 1.2) { this.锚 = this.处; this.困 = 0; }
    else if ((this.困 += dt) > 3) { this.困 = 0; this.处 = 近水(w, 到点(this.处)); this.偏 = true; this.重算 = 0; }

    // 风暴
    if (this.暴点) {
      const d = 距(this.处, this.暴点);
      if (!this.报过 && d < 27) { this.报过 = true; this.事.说('前头黑云压海。按住海面，绕开它。'); }
      if (图.深 > 0.45) this.淋 += dt;
      if (this.淋 > 1.6 && !this.丢过) { this.丢过 = true; const 物 = this.事.丢货(); this.事.说(物 ? `大浪扑上甲板，卷走了一箱${物}。` : '大浪扑上甲板，好在舱里没货。'); }
    }
    const 季 = Math.min(this.几季 - 1, Math.floor(this.进() * this.几季)); if (季 > this.季) { this.季 = 季; this.事.换季(this.起季 + 季); }
    if ((this.换 += dt) > 0.4) { this.换 = 0; this.遇船(); }

    // 昼夜：一季走一天
    const 时 = (8.5 + this.进() * this.几季 * 24) % 24, 高 = Math.sin(((时 - 6) / 12) * Math.PI) * 50 + 14, 光 = 0.2 + 0.8 * THREE.MathUtils.smoothstep(高, -26, 22); // 夜短一些，也不黑透
    图.光.setContinuousDaylight({ sunElevationDeg: 高, light: 光, phase: 光 > 0.6 ? 'day' : 光 > 0.24 ? (时 < 12 ? 'dawn' : 'dusk') : 'night' }, 时);
    图.cam.setDistance(22 + 11 * 岸慢, false);
    图.画(dt, 到点(this.处), this.航, Math.min(1, this.速 / 7), this.速);
    if (距(this.处, this.终) < 1.5) this.到了 = true;
  }
}
