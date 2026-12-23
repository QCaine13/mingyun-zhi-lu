// 夜里主角手上的火把：一到夜里自己点着，天亮自己灭。不用买、不用切换。
// 灯一直挂在场景里，白天只是亮度为零：中途增减灯会让所有材质重编译，画面要卡一下。
import * as THREE from 'three';
import { PixCore as Pix, hex, type RGB } from '../art/pixcore.ts';
import { toTexture } from '../art/pixel.ts';
import { screenFacing, type Character } from '../character.ts';

const 宽 = 12, 高 = 30, 帧 = 4;
function 画(): Pix {
  const p = new Pix(宽 * 帧, 高), 火: RGB[] = ['#c8441c', '#f0842a', '#ffc24e', '#fff1b0'].map(hex), 木: RGB[] = ['#3a2216', '#5e3a22', '#7d5230'].map(hex), 布 = hex('#8a6a3c');
  for (let f = 0; f < 帧; f++) {
    const x0 = f * 宽, 偏 = [0, 1, 0, -1][f], 长 = [11, 12, 10, 12][f];
    for (let y = 16; y < 高; y++) for (let x = 5; x <= 6; x++) p.put(x0 + x, y, 木[y > 26 ? 0 : x - 4]);
    for (let y = 13; y < 17; y++) for (let x = 4; x <= 7; x++) p.put(x0 + x, y, (x + y) % 3 ? 布 : 木[0]);
    for (let y = 0; y < 15; y++) { // 火苗：下宽上尖，尖头左右晃
      const t = (14 - y) / 长; if (t > 1) continue;
      const 中 = 5.5 + 偏 * t * 1.6, 半 = 4 * Math.sqrt(1 - t) * (0.55 + 0.45 * Math.min(1, t * 4));
      for (let x = 0; x < 宽; x++) { const d = Math.abs(x - 中) / Math.max(0.4, 半); if (d <= 1) p.put(x0 + x, y, 火[d < 0.35 && t < 0.55 ? 3 : d < 0.62 && t < 0.75 ? 2 : d < 0.86 ? 1 : 0]); }
    }
  }
  return p;
}

// 灯比火苗高、比人靠前：照得匀，人脸和身边的墙不会白成一片
const 亮度 = 30, 照 = 17;
export class 火把 {
  readonly 光 = new THREE.PointLight('#ffb061', 0, 照, 1.15);
  readonly 板: THREE.Mesh;
  private 图: THREE.Texture; private 钟 = 0; private 旺 = 0; private 让 = 1;
  constructor(场: THREE.Scene) {
    this.图 = toTexture(画()); this.图.repeat.set(1 / 帧, 1);
    const 面 = new THREE.PlaneGeometry(0.44, 1.1); 面.translate(0, 0.2, 0);
    this.板 = new THREE.Mesh(面, new THREE.MeshBasicMaterial({ map: this.图, alphaTest: 0.5, side: THREE.DoubleSide, color: new THREE.Color(1.5, 1.4, 1.25) }));
    this.板.visible = false; this.光.name = '火把'; this.板.name = '火把';
    场.add(this.光, this.板);
  }
  /** 火苗多旺 0..1，给声音用 */
  get 旺度(): number { return this.旺; }
  /** 灯: 街灯现在多亮（0 白天，1 夜里）；黄昏和清晨看得清路，不点。离灯: 最近的街灯有多远，走到灯下火把就收着点，免得照得发白 */
  更(dt: number, 人: Character, 角: number, 灯: number, 离灯: number): void {
    const 要 = THREE.MathUtils.smoothstep(灯, 0.66, 0.95);
    this.旺 += (要 - this.旺) * Math.min(1, dt * 3); this.钟 += dt; this.让 += (0.22 + 0.78 * THREE.MathUtils.smoothstep(离灯, 2, 9) - this.让) * Math.min(1, dt * 2.5);
    this.板.visible = this.旺 > 0.05;
    const 晃 = 1 + Math.sin(this.钟 * 8.7) * 0.05 + Math.sin(this.钟 * 17.3 + 1) * 0.035;
    this.光.intensity = 亮度 * this.旺 * this.让 * 晃;
    // 举在哪只手：正面看在左，背面看在右；侧身就在身前
    const 向 = screenFacing(人.facing, 角), 横 = { down: -0.52, up: 0.52, left: -0.46, right: 0.46 }[向], 前 = 向 === 'up' ? -0.06 : 0.06;
    const 右 = [Math.cos(角), -Math.sin(角)], 朝 = [Math.sin(角), Math.cos(角)], 颠 = 人.moving ? Math.abs(Math.sin(this.钟 * 9)) * 0.05 : 0;
    this.板.position.set(人.pos.x + 右[0] * 横 + 朝[0] * 前, 人.pos.y + 1.12 + 颠, 人.pos.z + 右[1] * 横 + 朝[1] * 前);
    this.板.rotation.y = 角; this.板.scale.setScalar(0.4 + 0.6 * this.旺);
    this.图.offset.x = Math.floor(this.钟 * 9) % 帧 / 帧;
    this.光.position.set(人.pos.x + 右[0] * 横 + 朝[0] * 1.8, 人.pos.y + 3.4, 人.pos.z + 右[1] * 横 + 朝[1] * 1.8);
  }
}
