// 船长室的样子：福船尾楼里的一间小屋。后墙一排窗看得见海，墙上十二枚钉子，窗前一张摊着海图的桌子。
// 和城里用同一套材质、同一条后期；只在进屋时画，不进城里和海图的场景。
import * as THREE from 'three';
import type { App } from '../../game/app';
import { Character, moveCharacter, worldFacing } from '../../character';
import { PixCore as Pix, hex, type RGB } from '../../art/pixcore';
import { toTexture } from '../../art/pixel';
import { Kit, box, type Tint, type V3 } from '../../port/kit';
import { Materials, type MatKey } from '../../port/build/materials';
import { DioramaCamera } from '../../render/camera';
import { LightState } from '../../render/lighting';
import { 传奇钉 } from '../../../../世界/物件本体.mjs';
import { 图 } from '../物件';

const 宽 = 10, 深 = 6, 高 = 3;
const 窗 = { x0: 3.4, x1: 6.6, y0: 1.02, y1: 2.42 };
/** 十二枚钉子：窗两边各六枚，上下两排。位置定了就不动，见 世界/物件本体.mjs */
export const 钉处 = (i: number): V3 => { const 列 = i % 6; return [列 < 3 ? 0.72 + 列 * 0.92 : 7.44 + (列 - 3) * 0.92, i < 6 ? 2.42 : 1.42, 0.1]; };
export const 桌 = { x: 5, z: 2.05 }, 门口 = { x: 5, z: 5.35 }, 架 = { x: 9.2, z0: 1.4, z1: 3.6 }, 箱 = { x: 9.1, z: 4.4 }, 枕 = { x: 1.55, z: 3.5 };
/** 走不进去的地方：桌、铺、箱、兵器架、神龛 */
const 挡: [number, number, number, number][] = [[3.85, 1.5, 6.15, 2.6], [0, 3.05, 1.72, 5.45], [8.35, 4.35, 10, 5.5], [9.2, 1.3, 10, 3.7], [0, 1.05, 0.85, 2.35]];
const 地 = { heightAt: (x: number, z: number): number | null => (x < 0.12 || x > 宽 - 0.12 || z < 0.42 || z > 深 - 0.12 || 挡.some(([a, b, c, d]) => x > a && x < c && z > b && z < d) ? null : 0) };

/** 窗外这会儿什么样 */
export interface 窗外 { 时辰: 'dawn' | 'day' | 'dusk' | 'night'; /** 风暴 0..1 */ 暴: number; /** 船开得多快 0..1，拖出尾浪 */ 速: number; /** 靠在港里，看得见对岸 */ 港: boolean; /** 桅尖亮着蓝火 */ 蓝火: boolean }
const 天色 = { // 天顶、天边、海；照进来的光；屋里的底光
  dawn: ['#6d7fae', '#f0b89a', '#3d5a78', '#ffc9a0', 3.3, '#b8a6b4', 2.1], day: ['#5c9ccc', '#d4e6e4', '#2b7490', '#fff1d4', 4, '#cfc8ba', 2.5],
  dusk: ['#4c4a80', '#ee8c58', '#33446a', '#ff9c58', 3.6, '#a48c9c', 1.9], night: ['#0a1228', '#1e3054', '#0b1a30', '#7f9cf0', 1.5, '#6d7cae', 1.45],
} as const;

const 窗景 = /* glsl */ `
uniform float t, roll, ye, bao, su, gang, huo; uniform vec3 tian, yuan, hai; varying vec2 u;
float h1(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }
float nz(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h1(i), h1(i + vec2(1, 0)), f.x), mix(h1(i + vec2(0, 1)), h1(i + vec2(1, 1)), f.x), f.y); }
void main() {
  vec2 px = vec2(140.0, 70.0), p = (floor(u * px) + 0.5) / px; float hz = 0.56 + (p.x - 0.5) * roll + sin(t * 0.55) * 0.02 * (1.0 + bao * 2.0); vec3 c;
  if (p.y > hz) {
    float k = (p.y - hz) / 0.44, yun = nz(vec2(p.x * 5.0 + t * (0.02 + bao * 0.3), p.y * 13.0)) * 0.6 + nz(vec2(p.x * 12.0 + t * 0.05, p.y * 26.0)) * 0.4;
    c = mix(yuan, tian, smoothstep(0.0, 0.9, k)); c = mix(c, yuan * 1.12, smoothstep(0.55 - bao * 0.2, 0.68, yun) * 0.7);
    if (ye > 0.5 && bao < 0.3) c += step(0.985, h1(floor(p * px))) * smoothstep(0.1, 0.4, k) * 0.5;
    float shan = 0.05 + 0.07 * nz(vec2(p.x * 4.0, 2.0)) + 0.025 * nz(vec2(p.x * 16.0, 5.0)); float lou = step(0.62, h1(vec2(floor(p.x * 46.0), 3.0))) * step(abs(p.x - 0.34), 0.17) * (0.018 + 0.02 * h1(vec2(floor(p.x * 46.0), 7.0)));
    if (gang > 0.5 && p.y - hz < shan) c = mix(yuan * 0.5, tian * vec3(0.32, 0.5, 0.36), 0.7); if (gang > 0.5 && p.y - hz < lou) { c = mix(yuan * 0.62, vec3(0.32, 0.12, 0.07), p.y - hz > lou - 0.014 ? 0.75 : 0.1); if (ye > 0.5 && fract(p.x * 23.0) > 0.5) c = vec3(1.2, 0.7, 0.25); }
  } else {
    float d = (hz - p.y) / hz, q = 1.0 / (d + 0.07), w = nz(vec2((p.x - 0.5) * q * 5.0, q * 2.4 + t * (0.5 + su * 1.4 + bao)));
    c = mix(hai * 1.25, hai * 0.8, smoothstep(0.0, 0.8, d)); c = mix(c, yuan * 0.85, smoothstep(0.68 - bao * 0.05, 0.8, w) * (0.5 - 0.42 * d)); c *= 1.0 - 0.28 * smoothstep(0.46, 0.24, w);
    float bai = max(bao * 0.8, 0.0) * smoothstep(0.72, 0.8, w); float wei = abs(p.x - 0.5) - 0.03 - d * 0.2;
    bai = max(bai, su * smoothstep(0.05, 0.0, abs(wei)) * step(0.42, nz(vec2(p.x * 40.0, q * 6.0 + t * 3.0)))); bai = max(bai, su * 0.6 * step(wei, 0.0) * step(0.62, nz(vec2(p.x * 34.0, q * 7.0 + t * 3.6))));
    c = mix(c, yuan * 1.1 + 0.05, bai);
  }
  if (bao > 0.1) c = mix(c, vec3(0.65, 0.72, 0.8) * (0.25 + 0.75 * (1.0 - ye)), step(0.955, h1(vec2(floor(p.x * px.x + p.y * 16.0), floor(p.y * 9.0 + t * 7.0)))) * 0.45 * bao);
  c += vec3(0.05, 0.16, 0.36) * huo * (0.75 + 0.25 * sin(t * 9.0));
  gl_FragColor = vec4(c, 1.0);
}`;

/** 桌上的海图：海岸、岛和几道罗盘线 */
function 画海图(): Pix {
  const w = 54, h = 30, p = new Pix(w, h), 纸: RGB[] = ['#a98e5c', '#cdb37e', '#e2cc9a', '#eedcb2'].map(hex), 墨 = hex('#5a3a22'), 红 = hex('#a83a28'), 陆 = hex('#b79a62');
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const 边 = Math.min(x, y, w - 1 - x, h - 1 - y), 岸 = x - 13 - Math.sin(y * 0.42) * 4 - Math.sin(y * 1.1) * 1.4, 岛 = Math.hypot((x - 33) / 1.2, y - 17 + (x - 33) * 0.5) - 3.4;
    p.put(x, y, 边 === 0 ? 纸[0] : (岸 < 0 && 岸 > -1.1) || (岛 < 0 && 岛 > -1) ? 墨 : 岸 < 0 || 岛 < 0 ? 陆 : 边 < 2 ? 纸[1] : 纸[(x * 7 + y * 13) % 11 === 0 ? 1 : (x + y) % 5 === 0 ? 2 : 3]);
    if (边 > 2 && 岸 > 1 && 岛 > 1 && (x - 44) % 1 === 0 && (Math.abs(y - 8 - (x - 44) * 0.5) < 0.5 || Math.abs(y - 8 + (x - 44) * 0.36) < 0.5 || x === 44) && (x + y) % 3) p.put(x, y, 纸[0]);
  }
  for (const [x, y] of [[44, 8], [43, 8], [45, 8], [44, 7], [44, 9], [44, 5], [44, 6]]) p.put(x, y, 红);
  for (let i = 0; i < 9; i++) if (i % 3 !== 2) p.put(19 + i * 2, 21 - Math.round(Math.sin(i * 0.4) * 3), 红);
  return p;
}

export class 舱房 {
  readonly 人: Character;
  private 景 = new THREE.Scene(); private 机: DioramaCamera; private 态 = new LightState();
  private 日 = new THREE.DirectionalLight('#fff', 4); private 底 = new THREE.HemisphereLight('#fff', '#4a3524', 1.4); private 灯 = new THREE.PointLight('#ffc07a', 10, 16, 1.3); private 迎 = new THREE.DirectionalLight('#ffe6c8', 1);
  private 吊 = new THREE.Group(); private 时 = 0; private 外 = { t: { value: 0 }, roll: { value: 0 }, ye: { value: 0 }, bao: { value: 0 }, su: { value: 0 }, gang: { value: 0 }, huo: { value: 0 }, tian: { value: new THREE.Color() }, yuan: { value: new THREE.Color() }, hai: { value: new THREE.Color() } };
  private 挂着 = new Map<string, THREE.Mesh>(); private 托箱 = new Map<string, THREE.Mesh>(); private 材: Materials; private 静 = matchMedia('(prefers-reduced-motion: reduce)').matches;
  private 点 = new THREE.Vector3(); private 焦 = new THREE.Vector3();

  private app: App;
  constructor(app: App) {
    this.app = app; this.材 = new Materials(app.art); this.景.background = new THREE.Color('#050304');
    Object.assign(this.态, { exposure: 1.12, bloom: 0.32, saturation: 0.94, contrast: 1, vignette: 0.32 }); this.态.lift.set('#241d2c'); this.态.gain.set('#fff1de'); this.态.fog.set('#050304');
    this.机 = new DioramaCamera(innerWidth / Math.max(1, innerHeight)); this.机.setZoomRange(8, 40); this.机.setPitch(27, true);
    this.搭();
    const 外板 = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 2.1), new THREE.ShaderMaterial({ uniforms: this.外, vertexShader: 'varying vec2 u; void main() { u = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fragmentShader: 窗景 })); 外板.position.set(5, 1.42, -0.5); this.景.add(外板);
    this.日.castShadow = true; const s = this.日.shadow; s.mapSize.set(1024, 1024); Object.assign(s.camera, { left: -6, right: 6, top: 5, bottom: -5, near: 0.5, far: 22 }); s.camera.updateProjectionMatrix(); s.bias = -0.0006; s.normalBias = 0.03; s.radius = 2;
    this.日.position.set(3.4, 6.4, -7.6); this.日.target.position.set(5, 1.1, 1.4);
    this.灯.castShadow = true; this.灯.shadow.mapSize.set(512, 512); this.灯.shadow.bias = -0.004; this.灯.shadow.normalBias = 0.03; this.灯.shadow.camera.near = 0.25; this.灯.shadow.radius = 2.5;
    this.迎.position.set(6.5, 5, 12); this.迎.target.position.set(5, 0.8, 2); // 镜头这边补一点光，人背着窗也看得清
    this.景.add(this.日, this.日.target, this.底, this.迎, this.迎.target);
    this.人 = new Character(app.heroSheet); this.景.add(this.人.mesh);
  }

  /** 一件东西的像素图，做成挂得住、投得出影子的一片 */
  private 牌(名: string, 大: number): THREE.Mesh {
    const t = new THREE.TextureLoader().load(图(名)); t.colorSpace = THREE.SRGBColorSpace; t.magFilter = t.minFilter = THREE.NearestFilter; t.generateMipmaps = false;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(大, 大), new THREE.MeshLambertMaterial({ map: t, alphaTest: 0.5, side: THREE.DoubleSide })); m.castShadow = m.receiveShadow = true;
    m.customDistanceMaterial = new THREE.MeshDistanceMaterial({ map: t, alphaTest: 0.5, side: THREE.DoubleSide }); return m;
  }
  /** 墙上挂着哪几样（名 → 第几枚钉子） */
  摆墙(们: Map<string, number>, 托着: string | undefined, 架上: Map<string, number> = new Map()): void {
    for (const [名, m] of this.挂着) m.visible = 们.has(名) || 架上.has(名);
    for (const [名, i] of 架上) { let m = this.挂着.get(名); if (!m) { m = this.牌(名, 0.92); this.景.add(m); this.挂着.set(名, m); } m.position.set(9.26, 0.94, 1.5 + i * 0.29); m.rotation.set(0, -0.5, -Math.PI / 4); m.visible = true; }
    for (const [名, i] of 们) { let m = this.挂着.get(名); if (!m) { m = this.牌(名, 0.84); this.景.add(m); this.挂着.set(名, m); } const [x, y, z] = 钉处(i); m.position.set(x, y - 0.34, z + 0.05); m.visible = true; }
    // 替人带的大件搁在床边：带的是什么就画什么
    for (const [名, m] of this.托箱) m.visible = 名 === 托着;
    if (托着 && !this.托箱.has(托着)) { const m = this.牌(托着, 0.8); m.position.set(2.05, 0.36, 4.7); this.景.add(m); this.托箱.set(托着, m); }
  }

  private 搭(): void {
    const 件 = new Kit(), 盒 = (料: MatKey, a: V3, b: V3, 色: Tint = [1, 1, 1], o?: Parameters<typeof box>[3]) => box(件.tinted(料, 色), a, b, o);
    const 墙: Tint = [0.98, 0.88, 0.72], 骨: Tint = [0.4, 0.27, 0.18], 漆: Tint = [0.7, 0.24, 0.17], 桌木: Tint = [0.5, 0.31, 0.19], 铜: Tint = [0.95, 0.68, 0.26];
    盒('deck', [-0.2, -0.3, -0.2], [宽 + 0.2, 0, 深], [0.95, 1.0, 0.92]); // 甲板
    盒('wood', [-0.2, -0.34, 深], [宽 + 0.2, 0.02, 深 + 0.14], 骨);
    // 后墙：窗洞上下左右四块
    for (const [a, b, c, d] of [[0, 0, 窗.x0, 高], [窗.x1, 0, 宽, 高], [窗.x0, 0, 窗.x1, 窗.y0], [窗.x0, 窗.y1, 窗.x1, 高]]) 盒('shipHull', [a, b, -0.16], [c, d, 0], 墙);
    盒('shipHull', [-0.2, 0, -0.16], [0, 高, 深], 墙); 盒('shipHull', [宽, 0, -0.16], [宽 + 0.2, 高, 深], 墙);
    for (const x of [0, 3.02, 6.76, 宽 - 0.22]) 盒('wood', [x, 0, 0], [x + 0.22, 高, 0.12], 骨); // 肋骨
    for (const z of [1.7, 3.5, 5.3]) { 盒('wood', [0, 0, z], [0.12, 高, z + 0.2], 骨); 盒('wood', [宽 - 0.12, 0, z], [宽, 高, z + 0.2], 骨); }
    盒('wood', [-0.2, 高 - 0.02, -0.16], [宽 + 0.2, 高 + 0.2, 0.2], 骨); 盒('wood', [0, 0, 0], [宽, 0.16, 0.06], 骨);
    盒('wood', [-0.2, 高 - 0.02, 0.2], [0.14, 高 + 0.2, 深], 骨); 盒('wood', [宽 - 0.14, 高 - 0.02, 0.2], [宽 + 0.2, 高 + 0.2, 深], 骨);
    // 窗：红漆框，四扇，每扇一道横档
    盒('wood', [窗.x0 - 0.12, 窗.y0 - 0.12, 0], [窗.x1 + 0.12, 窗.y0, 0.22], 漆, { skip: { bottom: false } }); 盒('wood', [窗.x0 - 0.12, 窗.y1, 0], [窗.x1 + 0.12, 窗.y1 + 0.12, 0.1], 漆, { skip: { bottom: false } });
    for (let i = 0; i <= 4; i++) { const x = 窗.x0 + ((窗.x1 - 窗.x0) * i) / 4, r = i % 4 ? 0.045 : 0.07; 盒('wood', [x - r, 窗.y0, -0.1], [x + r, 窗.y1, 0.06], 漆); }
    盒('wood', [窗.x0, 1.98, -0.08], [窗.x1, 2.04, 0.02], 漆, { skip: { bottom: false } });
    // 钉子
    盒('wood', [0.3, 2.44, 0], [2.98, 2.54, 0.05], 骨, { skip: { bottom: false } }); 盒('wood', [0.3, 1.44, 0], [2.98, 1.54, 0.05], 骨, { skip: { bottom: false } });
    盒('wood', [7.02, 2.44, 0], [9.7, 2.54, 0.05], 骨, { skip: { bottom: false } }); 盒('wood', [7.02, 1.44, 0], [9.7, 1.54, 0.05], 骨, { skip: { bottom: false } });
    for (let i = 0; i < 传奇钉; i++) { const [x, y] = 钉处(i); 盒('iron', [x - 0.03, y + 0.04, 0.04], [x + 0.03, y + 0.1, 0.15], [1.5, 1.45, 1.4], { skip: { bottom: false } }); 盒('iron', [x - 0.05, y + 0.02, 0.14], [x + 0.05, y + 0.12, 0.17], [2.4, 2.3, 2.1], { skip: { bottom: false } }); }
    // 席子、桌子
    盒('mat', [3.1, 0, 1.2], [6.9, 0.02, 3.5], [0.95, 0.5, 0.36]);
    盒('wood', [3.9, 0.78, 1.55], [6.1, 0.88, 2.55], 桌木, { skip: { bottom: false } }); 盒('wood', [4.0, 0.64, 1.65], [6.0, 0.78, 2.47], [0.5, 0.32, 0.22]);
    for (const x of [4.02, 5.86]) for (const z of [1.66, 2.36]) 盒('wood', [x, 0, z], [x + 0.12, 0.66, z + 0.12], 桌木);
    盒('wood', [4.06, 0.88, 1.72], [4.3, 0.98, 1.96], 铜); 盒('iron', [4.1, 0.98, 1.76], [4.26, 1.0, 1.92], [0.5, 0.5, 0.46]); // 罗盘
    盒('iron', [5.78, 0.88, 2.24], [5.98, 0.93, 2.4], [0.6, 0.6, 0.7]); 盒('wood', [5.72, 0.88, 1.7], [5.98, 0.98, 1.92], [0.5, 0.16, 0.12]); 盒('canvas', [5.74, 0.98, 1.72], [5.96, 1.02, 1.9], [0.95, 0.88, 0.7]); // 砚台、针路簿
    // 铺位
    盒('wood', [0.12, 0, 3.15], [1.62, 0.5, 5.3], 桌木); 盒('wood', [0.12, 0, 3.08], [1.66, 0.86, 3.2], 骨); 盒('wood', [1.54, 0, 3.15], [1.66, 0.66, 3.6], 骨); 盒('wood', [1.54, 0, 4.9], [1.66, 0.66, 5.34], 骨); 盒('wood', [0.12, 0, 5.26], [1.66, 0.66, 5.38], 骨);
    盒('canvas', [0.2, 0.5, 3.2], [1.52, 0.62, 5.26], [0.86, 0.8, 0.68]); 盒('canvas', [0.18, 0.56, 3.85], [1.56, 0.7, 5.24], [0.22, 0.34, 0.56]); 盒('canvas', [0.18, 0.6, 3.82], [1.56, 0.73, 4.05], [0.8, 0.74, 0.62]); 盒('canvas', [0.42, 0.62, 3.28], [1.3, 0.78, 3.66], [0.74, 0.3, 0.22]);
    // 神龛：红布小桌，一尊像，一只香炉
    盒('wood', [0.12, 0, 1.2], [0.7, 0.72, 2.2], 桌木); 盒('canvas', [0.12, 0.72, 1.16], [0.76, 0.76, 2.24], [0.72, 0.13, 0.1]); 盒('canvas', [0.7, 0.42, 1.18], [0.74, 0.74, 2.22], [0.72, 0.13, 0.1]);
    盒('wood', [0.12, 0.76, 1.36], [0.44, 1.52, 1.42], 漆); 盒('wood', [0.12, 0.76, 1.98], [0.44, 1.52, 2.04], 漆); 盒('wood', [0.1, 1.52, 1.28], [0.52, 1.62, 2.12], 漆); 盒('wood', [0.1, 1.62, 1.36], [0.46, 1.7, 2.04], 铜); 盒('wood', [0.1, 0.76, 1.4], [0.16, 1.52, 2.0], [0.3, 0.1, 0.08]);
    盒('canvas', [0.2, 0.78, 1.58], [0.36, 1.12, 1.82], [0.5, 0.16, 0.2]); 盒('canvas', [0.21, 1.12, 1.62], [0.35, 1.28, 1.78], [0.98, 0.82, 0.66]); 盒('wood', [0.19, 1.28, 1.6], [0.37, 1.36, 1.8], 铜);
    盒('wood', [0.5, 0.76, 1.6], [0.68, 0.88, 1.8], 铜); for (const z of [1.65, 1.7, 1.75]) 盒('wood', [0.58, 0.88, z], [0.595, 1.12, z + 0.015], [0.8, 0.4, 0.3]);
    // 箱子、兵器架
    盒('wood', [8.45, 0, 4.45], [9.75, 0.56, 5.35], [0.56, 0.36, 0.25]); 盒('wood', [8.42, 0.56, 4.42], [9.78, 0.7, 5.38], [0.66, 0.43, 0.3]); for (const x of [8.62, 9.42]) 盒('iron', [x, 0, 4.42], [x + 0.14, 0.72, 5.39], [1.5, 1.3, 1.0]); 盒('wood', [9.0, 0.42, 5.36], [9.2, 0.62, 5.42], 铜);
    for (const z of [1.4, 3.5]) 盒('wood', [9.5, 0, z], [9.66, 1.35, z + 0.12], 桌木); for (const y of [0.5, 1.15]) 盒('wood', [9.44, y, 1.34], [9.62, y + 0.1, 3.68], 桌木, { skip: { bottom: false } });
    for (let i = 0; i < 8; i++) 盒('iron', [9.32, 1.18, 1.56 + i * 0.25], [9.46, 1.22, 1.6 + i * 0.25], [1.6, 1.5, 1.4], { skip: { bottom: false } });
    for (const [键, g] of 件.parts) { const m = new THREE.Mesh(g.build(), this.材.get(键 as MatKey)); m.castShadow = m.receiveShadow = true; this.景.add(m); }
    const 图片 = new THREE.Mesh(new THREE.PlaneGeometry(1.32, 0.74).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ map: toTexture(画海图()) })); 图片.position.set(5.02, 0.89, 2.06); 图片.rotation.y = 0.05; 图片.receiveShadow = true; this.景.add(图片);
    // 吊灯：挂在梁上，跟着船晃
    const 灯件 = new Kit(), 灯盒 = (料: MatKey, a: V3, b: V3, 色: Tint) => box(灯件.tinted(料, 色), a, b, { skip: { bottom: false } });
    灯盒('iron', [-0.012, -0.62, -0.012], [0.012, 0, 0.012], [1.2, 1.1, 1]); 灯盒('wood', [-0.15, -0.68, -0.15], [0.15, -0.62, 0.15], 铜); 灯盒('wood', [-0.15, -1.06, -0.15], [0.15, -1.0, 0.15], 铜);
    for (const [键, g] of 灯件.parts) this.吊.add(new THREE.Mesh(g.build(), this.材.get(键 as MatKey)));
    this.吊.add(new THREE.Mesh(new THREE.BoxGeometry(0.21, 0.32, 0.21).translate(0, -0.84, 0), new THREE.MeshBasicMaterial({ color: new THREE.Color(2.6, 1.6, 0.7) }))); this.吊.position.set(6.5, 高 + 0.1, 2.9); this.灯.position.set(0, -0.84, 0); this.吊.add(this.灯); this.景.add(this.吊);
  }

  /** 人站到门口 */
  进门(): void { this.人.pos.set(门口.x, 0, 门口.z - 0.55); this.人.facing = 'up'; this.人.update(0, 0); this.对(); this.机.snap(this.焦); }
  /** 竖屏看不全一整间，镜头跟着人左右挪 */
  private 对(): void {
    const a = innerWidth / Math.max(1, innerHeight); if (Math.abs(this.机.camera.aspect - a) > 1e-3) { this.机.camera.aspect = a; this.机.camera.updateProjectionMatrix(); }
    this.机.setDistance(a > 1.2 ? 15.6 : a > 0.9 ? 14 : 12, true); const 跟 = THREE.MathUtils.clamp(1.35 - a, 0, 0.8);
    this.焦.set(5 + (this.人.pos.x - 5) * 跟, 1.12, 2.7 + (this.人.pos.z - 3) * 0.08);
  }

  走(dt: number, 往: { x: number; y: number }, 外: 窗外): void {
    this.时 += dt; const 人 = this.人, 动 = !!(往.x || 往.y), t = this.时, 晃 = this.静 ? 0 : (外.港 ? 0.35 : 1) + 外.暴 * 2.6;
    人.moving = 动; if (动) { const l = Math.hypot(往.x, 往.y), dx = 往.x / l, dz = -往.y / l; moveCharacter(人, dx * 3.4 * dt, dz * 3.4 * dt, 地, []); 人.facing = worldFacing(dx, dz); }
    人.update(dt, 0); this.对(); this.机.update(dt, this.焦);
    const 滚 = (Math.sin(t * 0.72) * 0.006 + Math.sin(t * 1.13 + 1) * 0.003) * 晃; this.机.camera.rotateZ(滚); this.机.camera.updateMatrixWorld();
    this.吊.rotation.z = -Math.sin(t * 0.72 - 0.5) * 0.045 * 晃; this.吊.rotation.x = Math.sin(t * 0.9) * 0.02 * 晃;

    const 色 = 天色[外.时辰], 夜 = 外.时辰 === 'night', u = this.外, 灰 = new THREE.Color(夜 ? '#10161f' : '#5a666e'), k = 外.暴 * 0.75;
    u.t.value = t; u.roll.value = -滚 * 9; u.ye.value = 夜 ? 1 : 0; u.bao.value = 外.暴; u.su.value = 外.速; u.gang.value = 外.港 ? 1 : 0; u.huo.value = 外.蓝火 ? 1 : 0;
    u.tian.value.set(色[0]).lerp(灰, k); u.yuan.value.set(色[1]).lerp(灰, k); u.hai.value.set(色[2]).lerp(灰, k * 0.7);
    this.日.color.set(色[3]); this.日.intensity = 色[4] * (1 - 0.65 * 外.暴); if (外.蓝火) { this.日.color.lerp(new THREE.Color('#6aa8ff'), 0.7); this.日.intensity += 1.6 + 0.5 * Math.sin(t * 9); }
    this.底.color.set(色[5]); this.底.intensity = 色[6] * (1 - 0.3 * 外.暴); this.迎.color.set(色[5]); this.迎.intensity = 色[6] * (夜 ? 0.62 : 0.3); this.灯.intensity = (夜 ? 17 : 外.时辰 === 'day' ? 6 + 8 * 外.暴 : 12) * (1 + 0.05 * Math.sin(t * 8.3) + 0.03 * Math.sin(t * 17.1));

    const { post } = this.app, dof = post.settings.dof; this.点.copy(人.pos).setY(0.9).applyMatrix4(this.机.camera.matrixWorldInverse); post.focus = -this.点.z; post.settings.dof = false;
    post.render(this.景, this.机.camera, this.态); post.settings.dof = dof;
  }
  /** 屋里一点 → 屏幕 */
  投(x: number, y: number, z: number): { x: number; y: number } { const v = this.点.set(x, y, z).project(this.机.camera); return { x: (v.x * 0.5 + 0.5) * innerWidth, y: (0.5 - v.y * 0.5) * innerHeight }; }
}
