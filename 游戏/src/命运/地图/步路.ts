import type { PortLayout } from '../../port/layout.ts';
import { walkGraph } from '../../port/analyze.ts';

/** 从人站的地方走到某一点的路，一格一步；走不到返回 null */
export class 步路 {
  private 图: ReturnType<typeof walkGraph>; private L: PortLayout;
  constructor(L: PortLayout) { this.L = L; this.图 = walkGraph(L); }
  private 近格(x: number, z: number): number | null {
    let 佳: number | null = null, 近 = 9;
    for (let j = -4; j <= 4; j++) for (let i = -4; i <= 4; i++) { const a = Math.floor(x) + i, b = Math.floor(z) + j; if (a < 0 || b < 0 || a >= this.L.width || b >= this.L.depth || !this.图.walkable[b * this.L.width + a]) continue; const d = Math.hypot(a + 0.5 - x, b + 0.5 - z); if (d < 近) [佳, 近] = [b * this.L.width + a, d]; }
    return 佳;
  }
  走(从: readonly [number, number], 到: readonly [number, number]): [number, number][] | null {
    const W = this.L.width, 起 = this.近格(...从), 终 = this.近格(...到); if (起 === null || 终 === null) return null;
    const 来 = new Int32Array(W * this.L.depth).fill(-1), 队 = [起]; 来[起] = 起;
    for (let h = 0; h < 队.length && 来[终] < 0; h++) for (const [d, dx, dz] of [[0, 1, 0], [1, -1, 0], [2, 0, 1], [3, 0, -1]] as const) { const k = 队[h], x = k % W, z = (k - x) / W; if (!this.图.connected(x, z, d)) continue; const n = (z + dz) * W + x + dx; if (来[n] < 0) { 来[n] = k; 队.push(n); } }
    if (来[终] < 0) return null;
    const 出: [number, number][] = []; for (let k = 终; ; k = 来[k]) { 出.push([(k % W) + 0.5, Math.floor(k / W) + 0.5]); if (k === 起) break; }
    return 出.reverse();
  }
}
