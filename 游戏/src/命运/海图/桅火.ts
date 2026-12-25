// 桅尖上的蓝火：风暴夜里从主桅顶和旁边的桅杆上蹿出来，不烧帆布。闽南水手说是妈祖点的灯。
// 火苗和光晕一开始就挂在场景里，平时不画：开船时才造，画面会顿一下。
import * as THREE from 'three';
import { PixCore as Pix, hex, type RGB } from '../../art/pixcore.ts';
import { toTexture } from '../../art/pixel.ts';

const 宽 = 13, 高 = 26, 帧 = 4, 密 = 76;
/** 火苗往上蹿，尖头分个小叉；里头白，外头蓝 */
function 画(): Pix {
  const p = new Pix(宽 * 帧, 高), 火: RGB[] = ['#1f4fb8', '#3f8cf0', '#8fd0ff', '#f2fbff'].map(hex);
  for (let f = 0; f < 帧; f++) {
    const 偏 = [0, 1, -0.4, -1][f], 长 = [22, 24, 20, 23][f];
    for (let y = 0; y < 高; y++) {
      const t = (高 - 1 - y) / 长; if (t > 1) continue;
      const 中 = 6 + 偏 * t * t * 2.2, 半 = 4.4 * Math.sqrt(1 - t) * (0.42 + 0.58 * Math.min(1, t * 5));
      for (let x = 0; x < 宽; x++) { const d = Math.abs(x - 中) / Math.max(0.45, 半); if (d <= 1) p.put(f * 宽 + x, y, 火[d < 0.36 && t < 0.62 ? 3 : d < 0.66 && t < 0.84 ? 2 : d < 0.9 ? 1 : 0]); }
    }
    const [a, b] = [[2, 9], [10, 7], [3, 6], [10, 10]][f]; for (let i = 0; i < 3; i++) p.put(f * 宽 + a, b - i, 火[i ? 1 : 2]); // 迸出来的小火星
  }
  return p;
}

export class 桅火 {
  readonly 组 = new THREE.Group();
  private 图 = toTexture(画()); private 钟 = 0;
  private 辉强 = { value: 0 };
  private 苗: THREE.Mesh[]; private 辉: THREE.Mesh[];
  /** 大: 每根桅杆上的火多大，头一个是主桅 */
  constructor(大: readonly number[]) {
    this.图.repeat.set(1 / 帧, 1);
    const 苗质 = new THREE.MeshBasicMaterial({ map: this.图, alphaTest: 0.5, color: new THREE.Color(1.5, 1.6, 1.85) }), 苗形 = new THREE.PlaneGeometry(宽 / 密, 高 / 密).translate(0, 高 / 密 / 2 - 0.03, 0.02);
    const 辉质 = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { k: this.辉强 },
      vertexShader: 'varying vec2 u; void main() { u = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: 'uniform float k; varying vec2 u; void main() { float d = max(0.0, 1.0 - length(u)); gl_FragColor = vec4(vec3(0.16, 0.38, 0.85) * d * d * d * k, 1.0); }',
    });
    this.苗 = 大.map((s) => { const m = new THREE.Mesh(苗形, 苗质); m.scale.setScalar(s); m.renderOrder = 4; return m; });
    this.辉 = 大.map((s) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(2.6 * s, 2.6 * s).translate(0, 0.12, 0.03), 辉质); m.renderOrder = 5; return m; });
    this.组.add(...this.苗, ...this.辉); this.组.visible = false; this.组.name = '桅火';
  }
  /** 亮 0..1；处: 每根桅尖在场景里的位置 */
  更(dt: number, 亮: number, 处: readonly THREE.Vector3[], 机: THREE.Camera): void {
    this.组.visible = 亮 > 0.02; if (!this.组.visible) return;
    this.钟 += dt; this.图.offset.x = Math.floor(this.钟 * 10) % 帧 / 帧;
    this.辉强.value = 亮 * (0.85 + 0.1 * Math.sin(this.钟 * 11) + 0.05 * Math.sin(this.钟 * 23));
    this.苗.forEach((m, i) => { const p = 处[i]; if (!p) return; m.position.copy(p); m.quaternion.copy(机.quaternion); m.scale.y = m.scale.x * (0.3 + 0.7 * 亮); this.辉[i].position.copy(p); this.辉[i].quaternion.copy(机.quaternion); });
  }
}
