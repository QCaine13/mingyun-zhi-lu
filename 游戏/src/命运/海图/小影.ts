// 小模型 → 像素牌：把城里那套真建筑、真船缩小，用三倍细的画布拍一张，再收成像素并勾墨线。
// 这样大地图上的城和船，跟走进城里看到的是同一批东西。
import * as THREE from 'three';
import type { ArtSet } from '../../art/placeholder.ts';
import { Materials } from '../../port/build/materials.ts';
import { buildShip, type ShipFlavor } from '../../port/build/ships.ts';
import { buildPort } from '../../port/buildPort.ts';
import type { BoatProp, PortLayout } from '../../port/layout.ts';
import type { 城样 } from './小城.ts';
import type { 船种 } from './路船.ts';
import { setWindUniform } from '../../render/animation.ts';
import type { LightState } from '../../render/lighting.ts';
import { 净取 } from './岸式.ts';

export const 密 = 76; // 每个地图单位几个像素
const 细 = 3;
/** 夜里给小模型补的月光，跟地图上的一样亮 */
export const 月补 = { value: 0 };
const 灯色 = new THREE.Color('#ffd9a0'), 火色 = new THREE.Color('#7fb4ff');
const 收质 = new THREE.ShaderMaterial({
  uniforms: { t: { value: null }, px: { value: new THREE.Vector2() } }, depthTest: false, depthWrite: false,
  vertexShader: 'varying vec2 u; void main() { u = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
  fragmentShader: `uniform sampler2D t; uniform vec2 px; varying vec2 u;
vec4 box(vec2 c) { vec4 s = vec4(0.0); for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec4 q = texture2D(t, c + vec2(x, y) * px / ${细}.0); s += vec4(q.rgb * q.a, q.a); } return s / 9.0; }
void main() {
  vec4 c = box(u);
  if (c.a > 0.24) { gl_FragColor = vec4(c.rgb / c.a, 1.0); return; } // 空处全是零，边上缩小时再除回来
  float e = max(max(box(u + vec2(px.x, 0.0)).a, box(u - vec2(px.x, 0.0)).a), max(box(u + vec2(0.0, px.y)).a, box(u - vec2(0.0, px.y)).a));
  gl_FragColor = vec4(0.011, 0.008, 0.007, 1.0) * step(0.24, e);
}`,
});
const 收景 = new THREE.Scene(), 收机 = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
收景.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), 收质));

/** 一张会随光线变的像素牌。宽 = 模型里多大一块（模型单位），比 = 模型单位缩成多少地图单位 */
export class 小影 {
  readonly 牌: THREE.Mesh;
  protected 夜灯 = 0; // 夜里自己带多少灯火：木头是暖色，光靠蓝月光会黑成一团
  private 亮顶 = { value: 0 }; // 夜里灯火照着的白帆别亮成一团光
  /** 桅尖蓝火照在船身上，0..1 */ 蓝 = 0;
  readonly 景 = new THREE.Scene();
  private 粗: THREE.WebGLRenderTarget; private 稿: THREE.WebGLRenderTarget;
  private 机: THREE.OrthographicCamera;
  private 日 = new THREE.DirectionalLight(0xffffff, 1); private 天 = new THREE.HemisphereLight(0xffffff, 0, 1); private 补 = new THREE.DirectionalLight(0xffffff, 0); private 月 = new THREE.HemisphereLight('#c2cde8', '#464f68', 0);
  constructor(readonly 宽: number, readonly 高: number, readonly 比: number, readonly 心高: number, private 切: number, 影 = false, private 常拍 = true) {
    const w = Math.max(8, Math.round(宽 * 比 * 密)), h = Math.max(8, Math.round(高 * 比 * 密));
    this.粗 = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, magFilter: THREE.LinearFilter, minFilter: THREE.LinearMipmapLinearFilter, generateMipmaps: true, depthBuffer: false });
    this.稿 = new THREE.WebGLRenderTarget(w * 细, h * 细, { type: THREE.HalfFloatType, magFilter: THREE.NearestFilter, minFilter: THREE.NearestFilter });
    this.机 = new THREE.OrthographicCamera(-宽 / 2, 宽 / 2, 高 / 2, -高 / 2, 0.1, 300);
    this.景.add(this.日, this.日.target, this.天, this.补, this.月);
    if (影) { const s = this.日.shadow, e = 宽 * 0.7; this.日.castShadow = true; s.mapSize.set(1024, 1024); Object.assign(s.camera, { left: -e, right: e, top: e, bottom: -e, near: 1, far: 200 }); s.camera.updateProjectionMatrix(); s.bias = -0.0008; s.normalBias = 0.06; }
    const 质 = new THREE.MeshBasicMaterial({ map: this.粗.texture, alphaTest: 0.4 }); 质.alphaToCoverage = true;
    质.onBeforeCompile = (q) => {
      q.uniforms.uDing = this.亮顶;
      q.fragmentShader = q.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uDing;').replace('#include <map_fragment>', `${净取}
diffuseColor.rgb /= max(diffuseColor.a, 0.01); diffuseColor.a = min(1.0, diffuseColor.a);
float mm = max(diffuseColor.r, max(diffuseColor.g, diffuseColor.b)); if (mm > 0.25) diffuseColor.rgb *= mix(1.0, (0.25 + 0.5 * (1.0 - exp((0.25 - mm) / 0.5))) / mm, uDing); diffuseColor.rgb *= 1.0 - 0.18 * uDing;`);
    };
    质.name = '海图:像素牌';
    this.牌 = new THREE.Mesh(new THREE.PlaneGeometry(宽 * 比, 高 * 比), 质);
    this.牌.renderOrder = 2;
  }
  拍(r: THREE.WebGLRenderer, 机: THREE.Camera, s: LightState): void {
    const 向 = 机.getWorldDirection(new THREE.Vector3());
    this.日.color.copy(s.sun); this.日.intensity = s.sunI; this.日.position.copy(s.sunDir).multiplyScalar(80); this.日.updateMatrixWorld(); this.日.target.updateMatrixWorld();
    this.天.color.copy(s.sky); this.天.groundColor.copy(s.ground); this.天.intensity = s.hemiI;
    this.月.intensity = 月补.value; this.亮顶.value = this.夜灯 ? Math.min(1, 月补.value) : 0;
    this.补.color.copy(s.sky); this.补.intensity = s.sunI * 0.22; if (this.夜灯 && 月补.value > 0) { this.补.color.lerp(灯色, Math.min(1, 月补.value / 1.5)); this.补.intensity += 月补.value * this.夜灯; } if (this.蓝 > 0) this.补.color.lerp(火色, 0.75 * this.蓝); this.补.position.copy(向).multiplyScalar(-40); this.补.updateMatrixWorld();
    this.机.position.set(0, this.心高, 0).addScaledVector(向, -120); this.机.quaternion.copy(机.quaternion); this.机.updateMatrixWorld();
    const 切 = r.clippingPlanes, 标 = r.getRenderTarget(), 色 = r.getClearColor(new THREE.Color()), a = r.getClearAlpha(), 自 = r.shadowMap.autoUpdate;
    r.clippingPlanes = [new THREE.Plane(new THREE.Vector3(0, 1, 0), -this.切)];
    r.shadowMap.autoUpdate = true;
    r.setClearColor(0, 0); r.setRenderTarget(this.稿); r.clear(); r.render(this.景, this.机);
    r.clippingPlanes = 切; r.shadowMap.autoUpdate = 自;
    收质.uniforms.t.value = this.稿.texture; 收质.uniforms.px.value.set(1 / this.粗.width, 1 / this.粗.height);
    r.setRenderTarget(this.粗); r.render(收景, 收机);
    r.setRenderTarget(标); r.setClearColor(色, a); if (!this.常拍) this.稿.dispose(); // 城只在光变时拍一张，大稿子用完就扔
  }
  /** 把牌立在地图上某点（牌面正对镜头） */
  立(x: number, y: number, z: number, 机: THREE.Camera): void { this.牌.position.set(x, y + this.心高 * this.比, z); this.牌.quaternion.copy(机.quaternion); }
}

// ── 船 ──
export const 船表: Record<船种, { kind: BoatProp['kind']; 味: ShipFlavor; 长: number; 宽: number; 图长: number }> = {
  福船: { kind: 'junk', 味: 'chinese', 长: 16, 宽: 5, 图长: 1.9 }, 戎克: { kind: 'junk', 味: 'chinese', 长: 10, 宽: 3.4, 图长: 1.15 }, 舢板: { kind: 'sampan', 味: 'chinese', 长: 6, 宽: 2, 图长: 0.75 },
  大帆船: { kind: 'nau', 味: 'iberian', 长: 18, 宽: 5.6, 图长: 2 }, 三桅船: { kind: 'caravel', 味: 'iberian', 长: 14, 宽: 4.4, 图长: 1.6 },
  阿拉伯帆船: { kind: 'caravel', 味: 'dhow', 长: 14, 宽: 4.2, 图长: 1.6 }, 印度帆船: { kind: 'pattamar', 味: 'malabar', 长: 13, 宽: 3.8, 图长: 1.45 }, 缝合船: { kind: 'mtepe', 味: 'swahili', 长: 11, 宽: 3.4, 图长: 1.2 }, 渔船: { kind: 'fishing', 味: 'dhow', 长: 8, 宽: 2.6, 图长: 0.9 },
  // 荷兰、意大利、日本的船自带样子和旗，味只是占位
  笛形船: { kind: 'fluyt', 味: 'iberian', 长: 16, 宽: 4.6, 图长: 1.75 }, 公司大船: { kind: 'indiaman', 味: 'iberian', 长: 20, 宽: 6, 图长: 2.2 },
  桨帆船: { kind: 'galley', 味: 'iberian', 长: 20, 宽: 3.2, 图长: 2.1 }, 塔坦船: { kind: 'tartana', 味: 'iberian', 长: 11, 宽: 3.2, 图长: 1.25 }, 弁才船: { kind: 'bezaisen', 味: 'iberian', 长: 14, 宽: 4.6, 图长: 1.6 },
};
export class 船影 extends 小影 {
  readonly 图长: number;
  private 模: THREE.Group; private 材: Materials;
  constructor(art: ArtSet, readonly 种: 船种) {
    const q = 船表[种], 框 = q.长 * 1.5;
    super(框, 框 * 1.05, q.图长 / q.长, q.长 * 0.32, 0.02);
    this.夜灯 = 2.2; this.图长 = q.图长; this.材 = new Materials(art);
    this.模 = buildShip({ type: 'boat', x: 0, z: 0, length: q.长, beam: q.宽, heading: 'x', kind: q.kind, sails: 'set' } as unknown as BoatProp, q.味, this.材);
    this.模.rotation.order = 'YXZ';
    for (const o of this.模.children) o.castShadow = o.receiveShadow = false;
    this.景.add(this.模);
  }
  /** 航向：北为 0，顺时针（弧度）。浪 0..1 */
  摆(航向: number, 时: number, 风去: { x: number; z: number }, 浪: number): void {
    const 转 = Math.PI / 2 - 航向;
    this.模.rotation.y = 转;
    const dx = 风去.x * Math.cos(转) - 风去.z * Math.sin(转), dz = 风去.x * Math.sin(转) + 风去.z * Math.cos(转);
    const b = 0.6 + 浪 * 2.2;
    this.模.position.y = Math.sin(时 * 1.1) * 0.12 * b;
    this.模.rotation.x = dz * 0.09 + Math.sin(时 * 0.9 + 1.3) * 0.035 * b; this.模.rotation.z = Math.sin(时 * 0.75) * 0.03 * b;
    this.材.anim.uSimTime.value = 时; setWindUniform(this.材.anim, { dirX: dx, dirZ: dz, strength: 0.4 + 浪 * 0.5 });
  }
  private 尖们: THREE.Vector3[] | null = null;
  /** 几根桅杆的尖头这会儿在场景里哪儿（主桅在前）。船在摇，拍完、立好以后再问 */
  桅尖(机: THREE.Camera, 出: THREE.Vector3[]): THREE.Vector3[] {
    if (!this.尖们) { // 从船模里找：最高的一处是主桅，前后离开它一截的地方再各找一处
      const 逆 = new THREE.Matrix4().copy(this.模.matrixWorld).invert(), 点: THREE.Vector3[] = [], m = new THREE.Matrix4();
      this.模.traverse((o) => { const p = (o as THREE.Mesh).isMesh ? (o as THREE.Mesh).geometry.getAttribute('position') : null; if (p) { m.multiplyMatrices(逆, o.matrixWorld); for (let i = 0; i < p.count; i++) 点.push(new THREE.Vector3().fromBufferAttribute(p, i).applyMatrix4(m)); } });
      const 高的 = (们: THREE.Vector3[]) => 们.reduce((a, b) => (b.y > a.y ? b : a), new THREE.Vector3(0, -1e9, 0)), 主 = 高的(点), 隔 = this.宽 * 0.13;
      this.尖们 = [主, 高的(点.filter((q) => q.x > 主.x + 隔)), 高的(点.filter((q) => q.x < 主.x - 隔))].filter((q) => q.y > 主.y * 0.45);
    }
    const 右 = new THREE.Vector3(1, 0, 0).applyQuaternion(机.quaternion), 上 = new THREE.Vector3(0, 1, 0).applyQuaternion(机.quaternion);
    出.length = 0; for (const q of this.尖们) { const v = q.clone().applyMatrix4(this.模.matrixWorld); v.y -= this.心高; 出.push(this.牌.position.clone().addScaledVector(右, v.dot(右) * this.比).addScaledVector(上, v.dot(上) * this.比)); }
    return 出;
  }
  override 拍(r: THREE.WebGLRenderer, 机: THREE.Camera, s: LightState): void { this.材.get('lanternGlass').emissiveIntensity = s.lantern * 3.2; super.拍(r, 机, s); }
}

// ── 小城：几栋最有代表性的房子拼成一个摆件 ──
export class 城影 extends 小影 {
  private 灯: THREE.MeshLambertMaterial[]; private 笼: THREE.MeshLambertMaterial[];
  constructor(art: ArtSet, 样: 城样) {
    const W = 样.宽 + 4, D = 样.深 + 4;
    super(W, 样.深 * 0.62 + 样.高 * 0.79 + 3, 样.比, 0, 0.55, true, false);
    (this as { 心高: number }).心高 = 样.高 * 0.5 - 样.深 * 0.02;
    const L = {
      format: 3, name: '小城', style: 样.风格, edges: { north: 'land', south: 'land', east: 'land', west: 'land' }, notes: '', width: W, depth: D,
      ground: Array.from({ length: D }, () => Array(W).fill('earth')), elevationStep: 0.25, elevation: Array.from({ length: D }, () => Array(W).fill(2)), stairs: [], npcs: [], zones: [], population: [], spots: [], spawn: { x: 1, z: 1 },
      buildings: 样.屋.map((b, i) => ({ id: `b${i}`, name: '', kind: 'house', floors: 1, floorHeight: 2.4, ridge: b.w >= b.d ? 'x' : 'z', features: [], roof: 'gable', roofTile: 'terracotta', wall: 'plaster', door: 'south', litWindows: true, variant: i, ...b, x: b.x + 2, z: b.z + 2 })),
      props: [],
    } as unknown as PortLayout;
    const 建 = buildPort(L, art);
    建.group.position.set(-W / 2, 0, -D / 2);
    // 只留房子：地面、野树都不要
    for (const o of [...建.group.children]) if (/^kit:(grass|earth|sand|cobble|flagstone|quay|quayTop|seabed|trees2?|cliff|bank|earthBank|flora|tuft)/.test(o.name)) 建.group.remove(o);
    this.景.add(建.group);
    this.灯 = 建.windowMaterials; this.笼 = 建.lanternMaterials;
  }
  override 拍(r: THREE.WebGLRenderer, 机: THREE.Camera, s: LightState): void {
    for (const m of this.灯) m.emissiveIntensity = s.windows * 2.4;
    for (const m of this.笼) m.emissiveIntensity = s.lantern * 3.2;
    super.拍(r, 机, s);
  }
}
