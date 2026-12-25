// 大海图的清晰度：先照屏幕的原生精度画（上限 2 倍），机器跟不上就降一档。只看帧的快慢，不碰画面。

const 档 = [2, 1.5, 1];
/** 一口气看多少帧；慢过这么多毫秒算慢帧；慢帧过了几成就降档。60 赫兹的屏幕上，一帧画 20 毫秒会变成快一帧慢一帧，慢的只占两三成，看着却一直在抖 */
const 看 = 90, 慢 = 23, 几成 = 0.15;

export class 清晰度 {
  private 级 = 0; private 等 = 0; private 帧: number[] = []; private 首: { 级: number; 均: number } | null = null; private 连 = 0; private 停 = false;
  /** 顶：屏幕本身一个点几个像素 */
  private 顶: number;
  constructor(顶: number) { this.顶 = 顶; while (this.级 < 档.length - 1 && 档[this.级 + 1] >= 顶) this.级++; }
  get 值(): number { return Math.min(this.顶, 档[this.级]); }
  /** 刚出海、正装着地块，头几帧不算 */
  歇(几帧 = 120): void { this.等 = 几帧; this.帧 = []; }
  /** 记一帧（秒）；要换档就返回新的清晰度 */
  记(dt: number): number | null {
    if (this.停) return null;
    if (this.等 > 0) { this.等--; return null; }
    this.帧.push(Math.min(100, dt * 1000)); if (this.帧.length < 看) return null;
    const 均 = this.帧.reduce((a, b) => a + b, 0) / 看, 卡 = this.帧.filter((t) => t > 慢).length / 看 > 几成; this.帧 = [];
    if (!卡) { this.连 = 0; return null; }
    if (++this.连 < 3) return null; // 连着三回都卡才算：别的程序忙一阵子不算
    this.连 = 0;
    if (this.级 < 档.length - 1) { this.首 ??= { 级: this.级, 均 }; this.级++; this.歇(40); return this.值; }
    this.停 = true; // 到底了还慢。比起头快了，就留在这里；一点没快，说明不是画得太细的缘故（省电模式锁了帧），退回去
    if (!this.首 || 均 < this.首.均 * 0.92) return null;
    this.级 = this.首.级; return this.值;
  }
}
