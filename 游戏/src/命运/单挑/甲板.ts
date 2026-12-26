// 单挑的地方：自家福船的甲板，从船尾往船头看。左右是船舷和海，右边靠着对面那条船，两船的人围着看。
// 船、木头、水手都是城里用的那一套；两个打架的人每一刻照 架势.ts 现画。
import * as THREE from 'three';
import type { App } from '../../game/app';
import { Character, createCutout, loadHeroSheet } from '../../character';
import { PixCore } from '../../art/pixcore';
import { Kit, box, cylinder, type Tint, type V3 } from '../../port/kit';
import { Materials, type MatKey } from '../../port/build/materials';
import { buildShip } from '../../port/build/ships';
import type { BoatProp } from '../../port/layout';
import { LightState } from '../../render/lighting';
import { setWindUniform } from '../../render/animation';
import { 船表 } from '../海图/小影';
import { 舷 } from './规则';
import { 幅, 拆身, 换装, 手牌, 摆, 脚, 势们, 折中, type 势, type 身子 } from './架势';
import type { 船长型, 刃形 } from './船长们';

export interface 甲板天 { 时辰: 'dawn' | 'day' | 'dusk' | 'night'; /** 风暴 0..1 */ 暴: number; /** 雨 0..1 */ 雨: number }
/** 船舷在哪儿；两个人隔多远；半步多长 */
const 边 = 4.35, 隔 = 0.74, 步长 = (边 - 0.5 - 隔) / 舷, 水面 = -1.9, 密 = 32;
const 天色 = { // 天顶、天边、海；日光；底光；日头在哪边
  dawn: ['#6d7fae', '#f2bd9c', '#35506e', '#ffdcc0', 3.1, '#c4b8cc', 2.1, [-7, 5, 6]], day: ['#4f92c8', '#d8ebec', '#1f6a88', '#fff3dc', 3.7, '#cfe0ea', 1.9, [-5, 9, 7]],
  dusk: ['#4c4a80', '#f0a070', '#2f4468', '#ffc091', 3.2, '#b4a4c0', 2.1, [-7, 5, 7]], night: ['#0a1228', '#243a62', '#0b1a30', '#8fa8f0', 1.15, '#6d7cae', 1.1, [-4, 8, 6]],
} as const;

const 海天 = /* glsl */ `
uniform float t, ye, bao; uniform vec3 tian, yuan, hai, eye; uniform mat4 inv; uniform vec2 ge; varying vec2 u;
float h1(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }
float nz(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h1(i), h1(i + vec2(1, 0)), f.x), mix(h1(i + vec2(0, 1)), h1(i + vec2(1, 1)), f.x), f.y); }
void main() {
  vec2 p = (floor(u * ge) + 0.5) / ge; vec4 q = inv * vec4(p * 2.0 - 1.0, 1.0, 1.0); vec3 d = normalize(q.xyz / q.w - eye), c;
  if (d.y > -0.004) {
    float k = d.y * 3.2, yun = nz(vec2(d.x * 7.0 + t * (0.01 + bao * 0.15), d.y * 26.0)) * 0.6 + nz(vec2(d.x * 17.0 + t * 0.02, d.y * 60.0)) * 0.4;
    c = mix(yuan, tian, smoothstep(0.0, 1.0, k)); c = mix(c, yuan * 1.12 + 0.03, smoothstep(0.54 - bao * 0.2, 0.68, yun) * 0.75);
    if (ye > 0.5 && bao < 0.3) c += step(0.988, h1(floor(p * ge))) * smoothstep(0.05, 0.3, k) * 0.6;
  } else {
    float s = (${水面.toFixed(2)} - eye.y) / d.y; vec2 w = eye.xz + d.xz * s; float yuanjin = smoothstep(14.0, 120.0, s);
    float a = nz(vec2(w.x * 0.55 + t * 0.12, w.y * 1.5 + t * (0.5 + bao * 0.8))) * 0.6 + nz(vec2(w.x * 1.5 - t * 0.2, w.y * 3.4 + t * 0.9)) * 0.4;
    c = mix(hai * 0.8, hai * 1.3, smoothstep(0.3, 0.7, a)); c = mix(c, yuan * 0.9, smoothstep(0.66 - bao * 0.08, 0.74, a) * 0.62);
    float bian = smoothstep(0.9, 0.0, abs(abs(w.x) - 4.75)) * smoothstep(-12.0, -9.0, w.y); c = mix(c, yuan * 1.15 + 0.06, bian * step(0.42, nz(vec2(w.x * 4.0 + t * 0.6, w.y * 3.0 + t * 1.6))) * 0.85); // 船边的白沫
    c = mix(c, yuan * 0.92, yuanjin);
  }
  c = mix(c, vec3(0.5, 0.56, 0.62) * (0.2 + 0.8 * (1.0 - ye)), bao * 0.35);
  gl_FragColor = vec4(c, 1.0);
}`;

/** 看热闹的人：照船长是哪儿的人来配 */
const 伙计们: [RegExp, string[]][] = [
  [/^jp/, ['jp-sailor', 'ry-sailor', 'jp-sailor', 'ry-sailor-2']], [/^min/, ['min-sailor', 'ry-sailor', 'mk-sailor-2', 'kr-sailor']], [/^mk/, ['mk-sailor-2', 'mk-sailor-3', 'ry-sailor', 'mk-sailor-2']], [/^in/, ['ar-sailor', 'sw-sailor', 'mk-sailor-3', 'sw-sailor-2']],
  [/^ot/, ['ar-sailor', 'wa-fisherman', 'af-sailor', 'it-sailor']], [/^ib/, ['ib-sailor', 'it-sailor', 'ib-sailor', 'af-sailor-2']], [/^nl/, ['nl-sailor', 'sailor', 'en-sailor-2', 'nl-sailor']], [/^en/, ['en-sailor', 'af-sailor', 'sailor-2', 'en-sailor-2']], [/./, ['sailor', 'af-sailor', 'sailor-3', 'en-sailor']],
];
const 自家 = ['min-sailor', 'min-sailor-2', 'mk-sailor', 'af-sailor'];
const 像素们 = new Map<string, Promise<{ w: number; h: number; px: Uint8ClampedArray }>>();
/** 一张小人图的像素 */
function 取图(名: string, 主: App): Promise<{ w: number; h: number; px: Uint8ClampedArray }> {
  let q = 像素们.get(名); if (!q) 像素们.set(名, (q = (async () => {
    const im = 名 === '主角' ? (主角原图(主) as CanvasImageSource & { width: number; height: number }) : await createImageBitmap(await (await fetch(`${import.meta.env.BASE_URL}sprites/npc/${名}.png`)).blob());
    const c = document.createElement('canvas'); c.width = im.width; c.height = im.height; const g = c.getContext('2d', { willReadFrequently: true })!; g.drawImage(im, 0, 0); return { w: c.width, h: c.height, px: g.getImageData(0, 0, c.width, c.height).data };
  })())); return q;
}
let 原: unknown = null;
const 主角原图 = (主: App) => (原 ??= 主.heroSheet.texture.image);
/** 主角换了护具，走路的图也跟着换：城里、船长室里看见的是同一个人 */
export async function 更衣(主: App, 护具: string, 人们: Character[]): Promise<void> {
  if (主.heroSheet.cols !== 9 || 主.heroSheet.frameW !== 64) return; // 试别的主角图时不换
  const 图 = 换装(await 取图('主角', 主), 护具), c = document.createElement('canvas'); c.width = 图.w; c.height = 图.h; c.getContext('2d')!.putImageData(new ImageData(new Uint8ClampedArray(图.px), 图.w, 图.h), 0, 0);
  主.heroSheet.texture.image = c; for (const 人 of 人们) ((人.mesh.material as THREE.MeshLambertMaterial).map!).needsUpdate = true;
}

/** 打架的一个人 */
export class 斗人 {
  readonly 牌: THREE.Mesh; private 纹: THREE.DataTexture; private 布 = new PixCore(幅.w, 幅.h); private 身!: 身子; private 盾?: PixCore; private 现: 势 = 势们.礼; private 差 = 1; 刃: 刃形 = '直剑'; private 上回 = '';
  /** 兵器尖在哪儿（世界里） */ readonly 尖 = new THREE.Vector3(); x = 0; 转 = 0; y = 0; private 向: 1 | -1;
  constructor(向: 1 | -1) {
    this.向 = 向; this.纹 = new THREE.DataTexture(new Uint8Array(幅.w * 幅.h * 4), 幅.w, 幅.h, THREE.RGBAFormat); this.纹.colorSpace = THREE.SRGBColorSpace; this.纹.magFilter = this.纹.minFilter = THREE.NearestFilter;
    this.牌 = createCutout(this.纹, 幅.w / 密, 幅.h / 密, -(向 > 0 ? 脚.x : 幅.w - 脚.x) / 密, -(幅.h - 脚.y) / 密);
  }
  async 扮(名: string, 主: App, 护具: string): Promise<void> { const 原图 = await 取图(名, 主); this.身 = 拆身(名 === '主角' ? 换装(原图, 护具, false) : 原图, 原图); this.盾 = 护具 === '藤牌' ? 手牌() : undefined; this.现 = 势们.礼; this.上回 = ''; this.转 = this.y = 0; this.牌.visible = true; }
  /** 往这个架势走。快：一秒走完几回 */
  动(dt: number, 往: 势, 快: number): void {
    this.差 += dt; if (this.差 < 1 / 24) return; const k = 1 - Math.exp(-快 * this.差); this.差 = 0; // 一秒二十四格，像翻手翻书
    this.现 = 折中(this.现, 往, k > 0.94 ? 1 : k); this.现.弧 = 往.弧; this.现.线 = 往.线; this.现.步 = 往.步; this.画();
  }
  private 画(): void {
    const q = this.现, 记 = `${this.刃}|${q.步}|${q.弧 ? 1 : 0}${q.线 ?? 0}|${[q.倾, q.蹲, q.前, q.手[0], q.手[1], q.角 / 3].map((v) => Math.round(v)).join()}`; if (记 === this.上回) return; this.上回 = 记;
    const [tx, ty] = 摆(this.布, this.身, q, this.刃, this.盾), 从 = this.布.data, 到 = this.纹.image.data as unknown as Uint8Array, W = 幅.w, H = 幅.h;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const a = (y * W + (this.向 > 0 ? x : W - 1 - x)) * 4, b = ((H - 1 - y) * W + x) * 4; 到[b] = 从[a]!; 到[b + 1] = 从[a + 1]!; 到[b + 2] = 从[a + 2]!; 到[b + 3] = 从[a + 3]!; }
    this.纹.needsUpdate = true; this.尖.set(((tx - 脚.x) / 密) * this.向, (脚.y - ty) / 密, 0);
  }
  立(): void { this.牌.position.set(this.x, this.y, 0); this.牌.rotation.z = this.转; }
}

interface 粒 { p: THREE.Vector3; v: THREE.Vector3; 命: number; 总: number; 大: number; 重: number; 色: THREE.Color; 涨: number }

export class 甲板 {
  readonly 我 = new 斗人(1); readonly 敌 = new 斗人(-1);
  private 景 = new THREE.Scene(); private 机 = new THREE.PerspectiveCamera(30, 1, 0.5, 200); private 态 = new LightState(); private 材: Materials; private app: App;
  private 日 = new THREE.DirectionalLight('#fff', 4); private 底 = new THREE.HemisphereLight('#fff', '#5a4632', 1.4); private 灯 = new THREE.PointLight('#ffb870', 0, 14, 1.4); private 迎 = new THREE.DirectionalLight('#ffd2a6', 0); private 灯芯 = new THREE.MeshBasicMaterial(); private 暗 = 1;
  private 外 = { t: { value: 0 }, ye: { value: 0 }, bao: { value: 0 }, tian: { value: new THREE.Color() }, yuan: { value: new THREE.Color() }, hai: { value: new THREE.Color() }, eye: { value: new THREE.Vector3() }, inv: { value: new THREE.Matrix4() }, ge: { value: new THREE.Vector2(400, 220) } };
  private 对船: THREE.Group | null = null; private 旁人: { 人: Character; 底: THREE.Vector3; 帮: '我' | '敌'; 跳: number; 相: number }[] = []; private 天: 甲板天 = { 时辰: 'day', 暴: 0, 雨: 0 };
  private 粒们: 粒[] = []; private 粒牌: THREE.InstancedMesh; private 雨线: THREE.LineSegments; private 星: THREE.Group; private 星命 = 0; private 时 = 0; private 震 = 0; private 心 = 0; private 近 = 1; private 静 = matchMedia('(prefers-reduced-motion: reduce)').matches; private 练 = false;

  constructor(app: App) {
    this.app = app; this.材 = new Materials(app.art); this.搭();
    const 幕布 = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ uniforms: this.外, depthTest: false, depthWrite: false, vertexShader: 'varying vec2 u; void main() { u = uv; gl_Position = vec4(position.xy, 1.0, 1.0); }', fragmentShader: 海天 })); 幕布.frustumCulled = false; 幕布.renderOrder = -10; this.景.add(幕布);
    this.日.castShadow = true; const s = this.日.shadow; s.mapSize.set(2048, 2048); Object.assign(s.camera, { left: -9, right: 9, top: 9, bottom: -7, near: 1, far: 34 }); s.camera.updateProjectionMatrix(); s.bias = -0.0006; s.normalBias = 0.03; s.radius = 2; this.日.target.position.set(0, 0.5, -1.5);
    this.灯.position.set(-1.7, 2.5, -2.3); this.迎.position.set(-3, 5, 12); this.迎.target.position.set(0, 1, 0); { const m = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.36, 0.28), this.灯芯); m.position.set(-1.72, 1.9, -3.06); this.景.add(m); } this.景.add(this.日, this.日.target, this.底, this.灯, this.迎, this.迎.target, this.我.牌, this.敌.牌);
    this.粒牌 = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial(), 160); this.粒牌.frustumCulled = false; this.粒牌.count = 0; this.景.add(this.粒牌);
    this.雨线 = new THREE.LineSegments(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(260 * 6), 3)), new THREE.LineBasicMaterial({ color: '#b8c8d4', transparent: true, opacity: 0.5 })); this.雨线.frustumCulled = false; this.雨线.visible = false; this.景.add(this.雨线);
    this.星 = new THREE.Group(); const 光 = new THREE.MeshBasicMaterial({ color: new THREE.Color(2, 1.9, 1.5), depthTest: false, transparent: true }); for (const [w, h] of [[0.5, 0.04], [0.04, 0.5], [0.12, 0.12]]) { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), 光); m.renderOrder = 9; this.星.add(m); } this.星.visible = false; this.景.add(this.星);
  }

  private 搭(): void {
    const 件 = new Kit(), 盒 = (料: MatKey, a: V3, b: V3, 色: Tint = [1, 1, 1], o?: Parameters<typeof box>[3]) => box(件.tinted(料, 色), a, b, o), 柱 = (料: MatKey, x: number, z: number, y0: number, y1: number, r: number, 色: Tint, r1 = r) => cylinder(件.tinted(料, 色), 件.tinted(料, 色), x, z, y0, y1, r, 10, 'world', 1, r1);
    const 骨: Tint = [0.42, 0.28, 0.18], 漆: Tint = [0.74, 0.24, 0.16], 绿: Tint = [0.3, 0.5, 0.36], 墙: Tint = [0.98, 0.86, 0.68], 桅: Tint = [0.66, 0.46, 0.32], 底面 = { skip: { bottom: false } };
    /** 一根绳：两片交叉的窄条，正着斜着都看得见 */
    const 绳 = (a: V3, b: V3, 半: number, 色: Tint = [0.3, 0.22, 0.16]) => { const g = 件.tinted('wood', 色); for (const [d, 面] of [[[半, 0, 0], [0, 0, 1]], [[0, 0, 半], [1, 0, 0]], [[0, 半, 0], [0, 0, 1]]] as [V3, V3][]) { const [x, y, z] = d; for (const 向 of [1, -1]) { const A: V3 = [a[0] - x * 向, a[1] - y, a[2] - z * 向], B: V3 = [a[0] + x * 向, a[1] + y, a[2] + z * 向], C: V3 = [b[0] + x * 向, b[1] + y, b[2] + z * 向], D: V3 = [b[0] - x * 向, b[1] - y, b[2] - z * 向]; g.quad(A, B, C, D, [[0, 0], [0.05, 0], [0.05, 1], [0, 1]], [面[0] * 向, 面[1], 面[2] * 向]); } } };
    件.tinted('deck', [0.82, 0.92, 1.06]).quadW([-边, 0, 15], [边, 0, 15], [边, 0, -5.6], [-边, 0, -5.6], [0, 0, -1], [1, 0, 0], 0, 0, [0, 1, 0]); // 木板顺着船身铺
    for (const s of [-1, 1]) { // 船舷：船板、立柱、红漆的扶手，外头一道绿
      const x0 = s < 0 ? -边 - 0.2 : 边, x1 = x0 + 0.2; 盒('shipHull', [x0, -2.2, -5.6], [x1, 0.56, 15], 墙, 底面); 盒('wood', [x0 - 0.07, 0.56, -5.6], [x1 + 0.07, 0.66, 15], 漆, 底面); 盒('wood', [s < 0 ? x0 - 0.05 : x1, 0.1, -5.6], [s < 0 ? x0 : x1 + 0.05, 0.4, 15], 绿, 底面);
      for (let z = -5.2; z < 15; z += 1.3) 盒('wood', [s < 0 ? x1 : x0 - 0.1, 0, z], [s < 0 ? x1 + 0.1 : x0, 0.56, z + 0.14], 骨);
      for (let i = 0; i < 4; i++) 绳([s * (边 + 0.08), 0.66, -5.2 + i * 0.75], [s * 0.2, 7.6, -3.3], 0.022); // 支索
    }
    // 主桅、帆：帆底高过人头，只在画面上头露一截
    柱('wood', 0, -3.3, 0, 11, 0.27, 桅, 0.2); for (const y of [0.5, 1.5, 2.6]) 柱('iron', 0, -3.3, y, y + 0.1, 0.29, [1.1, 1, 0.9]); 盒('wood', [-0.42, 0, -3.7], [0.42, 0.2, -2.9], 骨);
    for (let i = 0; i < 6; i++) { const y = 3.75 + i * 1.15; 盒('sail', [-3.2 + i * 0.06, y, -3.68], [3.7 - i * 0.12, y + 1.1, -3.64], i % 2 ? [1.12, 0.78, 0.5] : [1.18, 0.84, 0.55], 底面); 盒('wood', [-3.35 + i * 0.06, y - 0.05, -3.72], [3.85 - i * 0.12, y + 0.05, -3.58], [0.66, 0.46, 0.28], 底面); }
    // 船头楼：高一截的甲板，两道梯，前桅，红栏杆
    盒('shipHull', [-边 - 0.2, 0, -5.8], [边 + 0.2, 1.35, -5.6], 墙); 件.tinted('deck', [0.76, 0.84, 0.96]).quadW([-边 - 0.2, 1.36, -5.6], [边 + 0.2, 1.36, -5.6], [边 + 0.2, 1.36, -9.4], [-边 - 0.2, 1.36, -9.4], [0, 0, -1], [1, 0, 0], 0, 0, [0, 1, 0]); 盒('wood', [-边 - 0.2, 1.36, -5.75], [边 + 0.2, 1.46, -5.55], 漆);
    for (const x of [-边, -2.9, -1.2, 1.2, 2.9, 边 - 0.1]) 盒('wood', [x, 1.4, -5.72], [x + 0.1, 2.02, -5.62], 漆); for (const [a, b] of [[-边, -1.1], [1.2, 边]] as const) { 盒('wood', [a, 1.98, -5.74], [b, 2.08, -5.6], 漆, 底面); 盒('wood', [a, 1.7, -5.7], [b, 1.76, -5.64], 漆, 底面); }
    for (let i = 0; i < 5; i++) 盒('wood', [-0.9, 0, -5.6 + (4 - i) * -0.0 + (4 - i) * 0.24 - 0], [0.9, 0.27 * (i + 1), -5.36 + (4 - i) * 0.24], [0.6, 0.42, 0.28]);
    盒('wood', [-3.7, 0.0, -5.6], [-2.7, 1.1, -5.53], [0.5, 0.3, 0.2]); 盒('wood', [2.7, 0.0, -5.6], [3.7, 1.1, -5.53], [0.5, 0.3, 0.2]); for (const x of [-3.2, 3.2]) 盒('iron', [x + 0.3, 0.5, -5.55], [x + 0.38, 0.6, -5.48], [1.8, 1.6, 1.2]);
    盒('shipHull', [-边 - 0.2, 1.36, -9.5], [边 + 0.2, 2.3, -9.3], [0.42, 0.58, 0.46]); 盒('wood', [-边 - 0.3, 2.3, -9.55], [边 + 0.3, 2.42, -9.2], 漆); 柱('wood', 0.3, -7.6, 1.36, 9, 0.2, 桅, 0.14);
    for (let i = 0; i < 5; i++) { const y = 2.5 + i * 1.0; 盒('sail', [-1.9, y, -7.95], [2.7, y + 0.95, -7.91], i % 2 ? [1.08, 0.74, 0.48] : [1.14, 0.8, 0.52], 底面); 盒('wood', [-2.0, y - 0.05, -7.98], [2.8, y + 0.04, -7.86], [0.62, 0.43, 0.27], 底面); }
    // 甲板上的零碎：桶、箱、缆绳、炮
    for (const [x, z, r, h] of [[-3.75, -4.7, 0.34, 0.85], [-3.05, -4.95, 0.34, 0.85], [-3.5, -4.0, 0.3, 0.74]] as const) { cylinder(件.get('barrelSide'), 件.get('barrelLid'), x, z, 0, h, r, 10, 'decal', r * 2); }
    盒('crate', [2.95, 0, -5.1], [3.95, 0.9, -4.2], [1, 1, 1]); 盒('crate', [3.2, 0.9, -4.95], [3.9, 1.55, -4.3], [0.95, 0.9, 0.85]); 盒('crate', [2.1, 0, -5.2], [2.8, 0.66, -4.5], [0.9, 0.86, 0.8]);
    for (const [x, z] of [[-1.3, -4.4], [1.45, -4.3]] as const) for (let i = 0; i < 3; i++) 柱('mat', x, z, i * 0.09, i * 0.09 + 0.09, 0.42 - i * 0.05, [0.95 - i * 0.05, 0.78, 0.5]);
    盒('wood', [-1.82, 2.2, -3.34], [-0.2, 2.28, -3.26], 骨, 底面); 盒('wood', [-1.76, 0, -3.34], [-1.68, 2.24, -3.26], 骨); // 挂灯的架子
    盒('wood', [-1.89, 2.08, -3.23], [-1.55, 2.14, -2.89], 漆, 底面); 盒('wood', [-1.89, 1.66, -3.23], [-1.55, 1.72, -2.89], 漆, 底面);
    盒('wood', [边 - 0.1, 0.66, -3.5], [边 + 1.6, 0.74, -2.7], [0.72, 0.54, 0.36], 底面); // 搭过来的跳板
    for (const [键, g] of 件.parts) { const m = new THREE.Mesh(g.build(), this.材.get(键 as MatKey)); m.castShadow = m.receiveShadow = true; this.景.add(m); }
  }

  /** 摆好这一场：对面是谁、你穿着什么、天什么样 */
  async 布(对: 船长型, 护具: string, 天: 甲板天, 练 = false): Promise<void> {
    this.天 = 天; this.练 = 练; this.粒们.length = 0; this.震 = 0; this.心 = 0; this.近 = 1; this.星.visible = false;
    if (this.对船) { this.对船.traverse((o) => (o as THREE.Mesh).geometry?.dispose()); this.景.remove(this.对船); this.对船 = null; }
    if (!练) {
      const q = 船表[对.船], 长 = Math.max(12, q.长), 宽 = Math.max(3.4, q.宽); this.对船 = buildShip({ type: 'boat', x: 0, z: 0, length: 长, beam: 宽, heading: 'x', kind: q.kind, sails: 'set' } as unknown as BoatProp, q.味, this.材); this.对船.rotation.order = 'YXZ'; this.对船.rotation.y = Math.PI / 2; this.对船.position.set(边 + 1 + 宽 / 2, 水面, -5.2); this.景.add(this.对船);
    }
    for (const q of this.旁人.splice(0)) q.人.dispose();
    const 他家 = 练 ? ['ry-sailor-2', 'sailor'] : 伙计们.find(([r]) => r.test(对.小人))![1], 位: [string, number, number, '我' | '敌'][] = [
      ...自家.map((名) => (名 === 对.小人 ? 'sailor-3' : 名)).map((名, i): [string, number, number, '我' | '敌'] => [名, [-3.35, -2.35, -2.75, -3.7][i]!, [-2.5, -3.1, -4.1, -1.35][i]!, '我']), ...他家.map((名) => (名 === 对.小人 ? 'min-sailor' : 名)).map((名, i): [string, number, number, '我' | '敌'] => [名, [3.3, 2.35, 2.9, 3.75][i]!, [-2.4, -3.0, -3.7, -1.3][i]!, 练 ? '我' : '敌'])];
    const 址 = `${import.meta.env.BASE_URL}sprites/npc/`, 图们 = await Promise.all(位.map(([名]) => loadHeroSheet(名, 址))); await Promise.all([this.我.扮('主角', this.app, 护具), this.敌.扮(对.小人, this.app, '')]);
    位.forEach(([, x, z, 帮], i) => { const 人 = new Character(图们[i]!); 人.facing = i % 3 === 2 ? 'down' : x < 0 ? 'right' : 'left'; 人.pos.set(x, 0, z); this.景.add(人.mesh); this.旁人.push({ 人, 底: 人.pos.clone(), 帮, 跳: 0, 相: i * 1.7 }); });
    this.光();
  }
  private 光(): void {
    const 天 = this.天, 色 = 天色[天.时辰], 夜 = 天.时辰 === 'night', 灰 = new THREE.Color(夜 ? '#10161f' : '#566169'), k = 天.暴 * 0.7, u = this.外;
    u.ye.value = 夜 ? 1 : 0; u.bao.value = 天.暴; u.tian.value.set(色[0]).lerp(灰, k); u.yuan.value.set(色[1]).lerp(灰, k); u.hai.value.set(色[2]).lerp(灰, k * 0.6);
    this.日.color.set(色[3]); this.日.intensity = 色[4] * (1 - 0.6 * 天.暴); this.日.position.set(...(色[7] as unknown as [number, number, number])); this.底.color.set(色[5]); this.底.intensity = 色[6] * (1 - 0.25 * 天.暴); this.灯.intensity = 夜 ? 26 : 天.时辰 === 'day' ? 0 : 9; this.灯芯.color.setRGB(...(夜 ? [2.8, 1.7, 0.75] : 天.时辰 === 'day' ? [0.95, 0.74, 0.46] : [2, 1.25, 0.6]) as [number, number, number]); this.迎.intensity = 夜 ? 1.5 : 天.时辰 === 'day' ? 0 : 0.5; this.暗 = 夜 ? 0.32 : 天.时辰 === 'day' ? 1 : 0.7;
    Object.assign(this.态, { exposure: 1.06, bloom: 0.34, saturation: 1.02, contrast: 1.02, vignette: 0.26 }); this.态.lift.set(夜 ? '#1a2036' : '#1c1a24'); this.态.gain.set(夜 ? '#e6ecff' : '#fff6e8'); this.态.fog.copy(u.yuan.value);
  }

  // ── 出的事 ──
  喷(处: THREE.Vector3, 几: number, 色: [number, number, number][], 冲: number, o: { 上?: number; 向?: number; 重?: number; 命?: number; 大?: number; 涨?: number } = {}): void {
    for (let i = 0; i < 几 && this.粒们.length < 160; i++) { const a = Math.random() * 6.283, v = 冲 * (0.35 + Math.random() * 0.65), c = 色[Math.floor(Math.random() * 色.length)]!; this.粒们.push({ p: 处.clone(), v: new THREE.Vector3(Math.cos(a) * v + (o.向 ?? 0), Math.sin(a) * v * 0.8 + (o.上 ?? 0), (Math.random() - 0.3) * v * 0.4), 命: 0, 总: (o.命 ?? 0.35) * (0.6 + Math.random() * 0.8), 大: (o.大 ?? 1) / 16, 重: o.重 ?? 9, 色: new THREE.Color(...c).multiplyScalar(c[0] > 1.5 ? 1 : this.暗), 涨: o.涨 ?? 0 }); }
  }
  火花(大: number): void { const p = this.中点(1.45); this.喷(p, Math.round(14 * 大), [[6, 5, 2.4], [5, 3, 1], [3, 3, 3]], 4.5 * 大, { 上: 0.8 }); this.震 = Math.max(this.震, 0.06 * 大); }
  尘(谁: '我' | '敌', 大: number): void { const q = this[谁]; this.喷(new THREE.Vector3(q.x, 0.08, 0.1), Math.round(7 * 大), [[0.62, 0.52, 0.4], [0.5, 0.42, 0.33]], 1.1, { 上: 0.7, 向: 谁 === '我' ? 1.2 : -1.2, 重: 2, 命: 0.5, 涨: 1.2 }); this.震 = Math.max(this.震, 0.05 + 0.05 * 大); }
  硝烟(谁: '我' | '敌'): void { const 向 = 谁 === '我' ? 1 : -1, p = this.尖处(谁); p.x = this[谁].x + 向 * 0.98; p.y = 1.62; p.z = 0.3; this.喷(p, 10, [[7, 5, 2], [8, 7, 5]], 3, { 向: 向 * 5, 重: 0, 命: 0.12, 大: 1.6 }); this.喷(p, 22, [[0.72, 0.7, 0.68], [0.56, 0.55, 0.55], [0.85, 0.83, 0.8]], 1.5, { 上: 0.6, 向: 向 * 1.8, 重: -0.5, 命: 1.3, 大: 1.6, 涨: 2.6 }); this.震 = 0.16; }
  水花(x: number): void { const p = new THREE.Vector3(x, 水面 + 0.2, 0.3); this.喷(p, 46, [[0.95, 1, 1.05], [0.7, 0.85, 0.95], [0.5, 0.7, 0.82]], 2.1, { 上: 10.5, 重: 13, 命: 1.25, 大: 2.4 }); this.震 = 0.12; }
  刀光(谁: '我' | '敌'): void { this.星.position.copy(this.尖处(谁)); this.星.position.z = 0.4; this.星命 = 0.26; this.星.visible = true; }
  喝彩(谁: '我' | '敌', 多 = 1): void { for (const q of this.旁人) if (q.帮 === 谁 && Math.random() < 多) q.跳 = 0.5 + Math.random() * 0.25; }
  private 尖处(谁: '我' | '敌'): THREE.Vector3 { const q = this[谁]; return q.尖.clone().add(q.牌.position); }
  private 中点(y: number): THREE.Vector3 { return new THREE.Vector3((this.我.x + this.敌.x) / 2, y, 0.3); }

  /** 位：两个人中间在第几个半步；冲：各自往前扑出去多少 */
  走(dt: number, 位: number, 冲我: number, 冲敌: number, 近: number, 掉: { 谁: '我' | '敌'; k: number } | null): void {
    this.时 += dt; const t = this.时, 晃 = this.静 ? 0 : 1 + this.天.暴 * 2.4, 跟 = 1 - Math.exp(-dt * 9), 中 = 位 * 步长;
    for (const [q, 向, 冲] of [[this.我, -1, 冲我], [this.敌, 1, 冲敌]] as const) q.x += (中 + 向 * (隔 - 冲) - q.x) * (Math.abs(中 + 向 * 隔 - q.x) > 3 ? 1 : 跟);
    if (掉) { const q = this[掉.谁], 向 = 掉.谁 === '我' ? -1 : 1, k = 掉.k; q.x = 向 * (边 - 0.45 + 1.15 * Math.min(1, k)); q.y = 2.5 * k * (1.05 - k) * 1.9 - Math.max(0, k - 0.72) * 5.4; q.转 = -向 * Math.min(1.9, k * 2.1); if (k > 1.25) q.牌.visible = false; } else { this.我.y = this.敌.y = this.我.转 = this.敌.转 = 0; }
    this.我.立(); this.敌.立();
    for (const q of this.旁人) { q.跳 = Math.max(0, q.跳 - dt); q.人.pos.y = q.跳 > 0 ? Math.abs(Math.sin(q.跳 * 11)) * 0.2 : 0; q.人.update(0, 0); q.人.mesh.position.x = q.底.x + (this.静 ? 0 : Math.sin(t * 0.9 + q.相) * 0.012); }

    // 镜头：跟着两个人左右挪；快见分晓的时候凑近一点
    const a = innerWidth / Math.max(1, innerHeight), 机 = this.机; if (Math.abs(机.aspect - a) > 1e-3) { 机.aspect = a; 机.updateProjectionMatrix(); this.外.ge.value.set(Math.round(210 * a), 210); }
    this.近 += (近 - this.近) * (1 - Math.exp(-dt * 3)); const 半宽 = a > 1.25 ? 5.6 : a > 0.8 ? 4.3 : 2.75, 远 = Math.max(a > 1 ? 11 : 13, 半宽 / (Math.tan(Math.PI / 12) * a)) * this.近, 俯 = 0.235, 界 = Math.max(0, 边 + 1.2 - 半宽 * this.近); this.心 += (THREE.MathUtils.clamp(中, -界, 界) - this.心) * (1 - Math.exp(-dt * 4));
    this.震 *= Math.exp(-dt * 9); const 抖 = this.静 ? 0 : this.震, 高 = a > 1 ? 1.55 : 1.2; 机.position.set(this.心 + Math.sin(t * 71) * 抖, 高 + Math.sin(俯) * 远 + Math.sin(t * 57) * 抖, Math.cos(俯) * 远); 机.rotation.set(-俯, 0, (Math.sin(t * 0.72) * 0.007 + Math.sin(t * 1.13 + 1) * 0.004) * 晃); 机.updateMatrixWorld();
    this.外.t.value = t; this.外.eye.value.copy(机.position); this.外.inv.value.copy(机.matrixWorld).multiply(机.projectionMatrixInverse);
    if (this.对船) { this.对船.position.y = 水面 + Math.sin(t * 0.9) * 0.09 * 晃; this.对船.rotation.x = Math.sin(t * 0.7 + 1) * 0.012 * 晃; }
    this.材.anim.uSimTime.value = t; setWindUniform(this.材.anim, { dirX: 0.7, dirZ: -0.7, strength: 0.45 + this.天.暴 * 0.5 });

    // 星、粒、雨
    if (this.星命 > 0) { this.星命 -= dt; const k = Math.max(0, this.星命 / 0.26); this.星.scale.setScalar(0.4 + Math.sin(k * Math.PI) * 1.1); this.星.rotation.z = (1 - k) * 0.5; this.星.visible = this.星命 > 0; }
    const m = new THREE.Matrix4(); let n = 0; for (let i = this.粒们.length - 1; i >= 0; i--) { const q = this.粒们[i]!; if ((q.命 += dt) > q.总) { this.粒们.splice(i, 1); continue; } q.v.y -= q.重 * dt; if (q.重 <= 0) q.v.multiplyScalar(Math.exp(-dt * 1.8)); q.p.addScaledVector(q.v, dt); if (q.重 > 0 && q.重 < 11 && q.p.y < 0.03) { q.p.y = 0.03; q.v.multiplyScalar(0.4); } const s = q.大 * (1 + q.涨 * q.命) * (q.命 > q.总 * 0.7 ? 0.6 : 1); m.makeScale(s, s, 1).setPosition(Math.round(q.p.x * 32) / 32, Math.round(q.p.y * 32) / 32, q.p.z); this.粒牌.setMatrixAt(n, m); this.粒牌.setColorAt(n++, q.色); }
    this.粒牌.count = n; this.粒牌.instanceMatrix.needsUpdate = true; if (this.粒牌.instanceColor) this.粒牌.instanceColor.needsUpdate = true;
    if ((this.雨线.visible = this.天.雨 > 0.05)) { const p = this.雨线.geometry.getAttribute('position') as THREE.BufferAttribute, 几 = Math.round(260 * Math.min(1, this.天.雨 * 1.3)); for (let i = 0; i < 260; i++) { const x = ((i * 37.7) % 13) - 6.5 + this.心, z = ((i * 17.3) % 9) - 6, y = 6 - ((i * 0.61 + t * (9 + (i % 5))) % 7), l = i < 几 ? 0.42 : 0; p.setXYZ(i * 2, x, y, z); p.setXYZ(i * 2 + 1, x + l * 0.24, y + l, z); } p.needsUpdate = true; }

    const { post } = this.app, 深 = post.settings.dof; post.focus = 远; post.settings.dof = true; post.render(this.景, 机, this.态); post.settings.dof = 深;
  }
  /** 甲板上一点 → 屏幕 */
  投(x: number, y: number): { x: number; y: number } { const v = new THREE.Vector3(x, y, 0).project(this.机); return { x: (v.x * 0.5 + 0.5) * innerWidth, y: (0.5 - v.y * 0.5) * innerHeight }; }
  get 是练(): boolean { return this.练; }
}
