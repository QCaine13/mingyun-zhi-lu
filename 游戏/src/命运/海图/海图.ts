// 大地图：真实的海岸，活的海，立体的山，一棵棵树，走兽飞鸟，像摆件一样的小城和船。没有迷雾。
import * as THREE from 'three';
import type { ArtSet } from '../../art/placeholder.ts';
import { pixCanvas } from '../../art/pixel.ts';
import { DioramaCamera } from '../../render/camera.ts';
import { Lighting } from '../../render/lighting.ts';
import type { Post } from '../../render/post.ts';
import { DeepSeaBackdrop } from '../../sea/seaWater.ts';
import { hash2, lonLatToScene, parseTileId, tileCoordsOf, tileOffset, TILE_UNITS, TILES_HIGH, TILES_WIDE } from '../../sea/coords.ts';
import type { LonLat } from '../../world/grid.ts';
import { Kind, 地面高, type 地料, type 面 } from './地.ts';
import { 地质 } from './地面.ts';
import { 净取 } from './岸式.ts';
import { 兽种, 树种, type 兽名 } from './气候.ts';
import { 沙洲图 } from './画.ts';
import { 云图, 云样, 兽图, 树图, 物图, 物序, 鸟图, type 格法 } from './图集.ts';
import { 造山 } from './山.ts';
import { 借形, 还形 } from './借形.ts';
import { 云处, 云数, 受云影 } from './云影.ts';
import { 海面, 风暴处, 大浪处, 大浪亮, 火照处 } from './海.ts';
import { 桅火 } from './桅火.ts';
import { 船影, 城影, 月补 } from './小影.ts';
import type { 船种 } from './路船.ts';
import { 城样们, 站 } from './小城.ts';
import 位表 from './城位.json';
import 岛表 from './岛位.json';
import { 岛们, type 海物 } from './见闻.ts';
import { 风暴深, type 风暴 } from './天候.ts';

const 时钟 = { value: 0 }, 风向 = { value: new THREE.Vector2(0.7, 0.7) };
const 块宽 = 10;
const 岛位 = 岛表 as unknown as Record<string, [number, number, number, number]>;
const 城位: Record<string, [number, number, number]> = { ...(位表 as unknown as Record<string, [number, number, number]>), ...Object.fromEntries(Object.entries(岛位).map(([id, [a, b, h]]) => [`岛:${id}`, [a, b, h]])) };
/** 地比村子还小的岛（和比城还窄的那霸），画一圈沙洲垫着；这几处也不让船开上去 */
const 沙洲们 = [...Object.entries(岛位), ...Object.entries(位表 as unknown as typeof 岛位)].filter(([, q]) => q[3]).map(([id, [经, 纬, , 半]]) => ({ id, 经, 纬, 半, 块: tileCoordsOf([经, 纬]).id }));
export { 月补 };
export const 仰 = 40;

function 贴(c: HTMLCanvasElement): THREE.CanvasTexture { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; return t; }
/** 烤好的图集（public/haitu，由 tools/shengling 生成），全游戏只取一次 */
const 图库 = new Map<string, { 图: THREE.Texture; 好: Promise<void> }>();
function 取图(名: string): { 图: THREE.Texture; 好: Promise<void> } {
  let q = 图库.get(名); if (q) return q;
  let 成!: () => void; const 好 = new Promise<void>((r) => { 成 = r; }), 址 = new URL(`haitu/${名}.webp`, new URL(import.meta.env.BASE_URL, location.href)).href;
  const 图 = new THREE.TextureLoader().load(址, () => 成(), undefined, () => { console.error('海图', 址, '取不到'); 成(); });
  图.colorSpace = THREE.SRGBColorSpace; 图.magFilter = THREE.LinearFilter; 图.minFilter = THREE.LinearMipmapLinearFilter; 图.generateMipmaps = true;
  图库.set(名, (q = { 图, 好 })); return q;
}
/** 牌片：脚底（水线）在原点，牌面正对镜头 */
function 牌形(f: 格法, 倍 = 1): THREE.BufferGeometry {
  const w = f.宽 / f.密 * 倍, h = f.高 / f.密 * 倍, g = new THREE.PlaneGeometry(w, h); g.translate(0, h / 2 - f.底 / f.密 * 倍, 0); g.rotateX(-THREE.MathUtils.degToRad(仰));
  const n = g.getAttribute('normal'); for (let i = 0; i < n.count; i++) n.setXYZ(i, -0.2, 0.8, 0.56); // 统一受光，像素不会一片黑
  return g;
}
/** 镜头拉远时：x 小东西放大几倍（动物一直认得出）、y 树藏起几成、z 剩下的树放大几倍 */
const 远近 = { value: new THREE.Vector3(1, 0, 1) };
/** 兽的走与停：走一段、低头吃一会儿、抬头望一会儿，再走回来 */
const 踱 = /* glsl */ `
  float ph = fract(uT * 0.046 + iG.z * 7.0), hf = fract(ph * 2.0), zou = step(hf, 0.34), xi = ph < 0.5 ? 1.0 : -1.0, k = min(1.0, hf / 0.34);
  float ce = (k * 2.0 - 1.0) * 0.4 * xi; bei = uY.x * smoothstep(uY.y * 1.25 - 0.12, uY.y * 1.25 + 0.001, fract(iG.z * 7.31));`;
/** 从图集里取一格的材质。动：0 不动，1 随风摇，2 走兽，3 飞鸟 */
function 牌质(名: string, 文: string, f: 格法, 行: number, 动: 0 | 1 | 2 | 3): { 质: THREE.MeshLambertMaterial; 好: Promise<void> } {
  const { 图, 好 } = 取图(文), 质 = new THREE.MeshLambertMaterial({ map: 图, alphaTest: 0.42 }); 质.name = 名; 质.alphaToCoverage = true;
  const 改 = (s: { vertexShader: string; fragmentShader: string; uniforms: Record<string, THREE.IUniform> }) => {
    s.uniforms.uT = 时钟; s.uniforms.uW = 风向; s.uniforms.uY = 远近;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 iG; uniform float uT; uniform vec2 uW; uniform vec3 uY;')
      .replace('#include <uv_vertex>', `#include <uv_vertex>
  float hao = iG.x, mir = iG.y, bei = 1.0;
  ${动 === 2 ? `${踱} mir = xi; hao += zou > 0.5 ? floor(mod(uT * 2.4 + iG.z * 9.0, 4.0)) : hf > 0.8 ? 4.0 : 5.0;` : 动 === 3 ? 'bei = 1.0 + (uY.x - 1.0) * 0.6; hao += floor(fract(uT * (0.7 + iG.z * 0.5) + iG.z * 5.0) * 8.0);' : 动 === 1 ? 'bei = uY.z * smoothstep(uY.y - 0.12, uY.y + 0.001, fract(iG.z * 7.31));' : 'bei = uY.x;'}
  vec2 cel = vec2(mod(hao, ${f.列}.0), floor(hao / ${f.列}.0 + 0.001)), cu = vec2(mir > 0.0 ? uv.x : 1.0 - uv.x, uv.y);
  vMapUv = vec2((cel.x + cu.x) / ${f.列}.0, 1.0 - (cel.y + 1.0 - cu.y) / ${行}.0);`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
  transformed *= bei;
  ${动 === 1 ? 'transformed.xz += uW * uv.y * uv.y * (0.018 * sin(uT * 1.7 + iG.z * 20.0) + 0.012);' : 动 === 2 ? 'transformed.x += ce;' : ''}`);
  };
  质.onBeforeCompile = (s) => { 改(s); s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', 净取); };
  受云影(质);
  return { 质, 好 };
}
/** 树和兽脚下的一片软影子：太阳在画面前头，真影子都落在背后看不见，垫一片才踩得住地 */
const 脚影形 = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
const 脚影质 = new THREE.ShaderMaterial({ name: '海图:脚影', transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4, uniforms: { uT: 时钟, uY: 远近, uK: { value: 0.5 } },
  vertexShader: `attribute vec4 iP; attribute vec2 iQ; uniform float uT; uniform vec3 uY; varying vec2 vU;
void main() { vU = position.xz; vec3 iG = vec3(0.0, 0.0, iQ.y); float bei = 1.0; vec3 p = iP.xyz;
  if (iQ.x > 0.5) {${踱} p.x += ce * bei * iP.w; } else bei = uY.z * smoothstep(uY.y - 0.12, uY.y + 0.001, fract(iG.z * 7.31));
  vec2 r = iQ.x > 0.5 ? vec2(0.6, 0.24) : vec2(0.5, 0.26); p.xz += (position.xz * r + vec2(0.07, -0.03)) * bei * iP.w; p.y += 0.02; gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0); }`,
  fragmentShader: `uniform float uK; varying vec2 vU; void main() { float a = 1.0 - smoothstep(0.25, 1.0, length(vU)); if (a < 0.01) discard; gl_FragColor = vec4(0.01, 0.035, 0.04, a * uK); }` });
/** 每种兽画多大（模型单位 → 地图单位）：大象大些，羊和企鹅小些 */
const 兽大: Record<兽名, number> = { 水牛: 1.08, 象: 1.3, 虎: 1.12, 鹿: 1, 熊猫: 1.12, 骆驼: 1.12, 马: 1.08, 羊: 0.98, 狮: 1.12, 长颈鹿: 1.36, 袋鼠: 1.02, 驼羊: 0.98, 野牛: 1.16, 企鹅: 0.86, 白熊: 1.1 };
const 几何 = (m: 面) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(m.pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(m.nor, 3)); g.setIndex(new THREE.BufferAttribute(m.idx, 1)); g.computeBoundingSphere(); return g; };
const 数据图 = (d: Uint8Array, n: number, f: THREE.PixelFormat, 色 = false) => { const t = new THREE.DataTexture(d as Uint8Array<ArrayBuffer>, n, n, f, THREE.UnsignedByteType); t.magFilter = t.minFilter = THREE.LinearFilter; t.generateMipmaps = false; t.unpackAlignment = 1; t.colorSpace = 色 ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.needsUpdate = true; return t; };

/** 云的材质：隐 0..1 淡掉几成；乌 = 风暴的黑云，明暗拉开 */
function 云质(隐: { value: number }, 乌 = false): THREE.MeshBasicMaterial {
  const m = new THREE.MeshBasicMaterial({ map: 取图('yun').图, transparent: true, depthWrite: false, fog: false });
  m.onBeforeCompile = (s) => { s.uniforms.uHide = 隐; s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uHide;').replace('#include <map_fragment>', `#include <map_fragment>\ndiffuseColor.a *= 1.0 - uHide; { float l = dot(sampledDiffuseColor.rgb, vec3(0.333)); ${乌 ? 'diffuseColor.rgb = diffuse * mix(vec3(0.045, 0.055, 0.085), vec3(0.24, 0.27, 0.33), smoothstep(0.42, 0.98, l));' : 'diffuseColor.rgb = diffuse * mix(vec3(0.36, 0.46, 0.62), vec3(1.0), smoothstep(0.4, 0.92, l));'} }`); };
  m.customProgramCacheKey = () => `海图云${乌}`;
  return m;
}
/** 一朵云的牌：从图集里取第 k 朵 */
function 云形(k: number, 大: number): THREE.BufferGeometry { const g = new THREE.PlaneGeometry(大, 大 * 云图.高 / 云图.宽), u = g.getAttribute('uv'), 行 = 云样 / 云图.列; for (let i = 0; i < u.count; i++) u.setXY(i, ((k % 云图.列) + u.getX(i)) / 云图.列, 1 - (Math.floor(k / 云图.列) + 1 - u.getY(i)) / 行); return g; }
/** 水下的黑影：边上不齐的一团 */
const 水影形 = (): THREE.BufferGeometry => { const g = new THREE.CircleGeometry(1, 22).rotateX(-Math.PI / 2), p = g.getAttribute('position'); for (let i = 1; i < p.count; i++) { const a = Math.atan2(p.getZ(i), p.getX(i)), k = 0.86 + 0.12 * Math.sin(a * 3 + 1) + 0.07 * Math.sin(a * 5); p.setXYZ(i, p.getX(i) * k, 0, p.getZ(i) * k); } return g; };
const 物数 = 48;

interface 块 { id: string; tx: number; ty: number; 料: Pick<地料, 'frame' | 'side' | 'kind'>; 组: THREE.Group; 海: 海面; 段: { 物: THREE.Object3D; x: number; z: number }[]; 用: number; 扔: () => void }
export interface 船况 { x: number; z: number; 航: number; 速: number }
export interface 路人船 { 影: 船影; 经: number; 纬: number; 航: number; 速: number; /** 冲着你来的：怎么开由 拦路.ts 管 */ 冲?: true }

export class 大海图 {
  readonly scene = new THREE.Scene();
  readonly cam: DioramaCamera;
  readonly 光: Lighting;
  readonly 船: 船影;
  readonly 路船: 路人船[] = [];
  风 = { x: 0.8, z: 0.6, k: 0.5 };
  /** 浪往哪边推：一趟里不变（浪纹铺在全球坐标上，方向一动整片海都会滑走） */
  浪向 = { x: 0.8, z: 0.6 };
  时 = 0;
  /** 玩家把镜头拉远拉近了几倍，1 是平常 */ 望 = 1;
  /** 镜头最远能拉多远：竖着的屏幕本来就看得深，收着点，免得看到还没装的海 */ private get 最远(): number { return 110 / THREE.MathUtils.clamp(1.25 / this.cam.camera.aspect, 1, 1.8); }
  缩(倍: number): void { this.望 = Math.min(2, this.最远 / 40, Math.max(0.4, this.望 * 倍)); }
  /** 画面里看得到离船多远（场景单位），和它比平常大几倍：云、雨、鸟都照着铺开 */
  远 = 24; private 域 = 1;
  private 量远(): void {
    const 机 = this.cam.camera, v = new THREE.Vector3(); let r = 0;
    for (const [x, y] of [[-1, 1], [1, 1], [-1, -1], [1, -1]]) { v.set(x, y, 0.5).unproject(机).sub(机.position); const t = -机.position.y / Math.min(-1e-3, v.y); r = Math.max(r, Math.abs(机.position.x + v.x * t - this.焦.x), Math.abs(机.position.z + v.z * t - this.焦.z)); }
    const 旧 = this.域; this.远 = Math.min(110, r + 3); this.域 = Math.max(1, this.远 / 28);
    const k = this.域 / 旧, p = this.焦; if (Math.abs(k - 1) > 1e-4) for (const c of this.云) { c.x = p.x + (c.x - p.x) * k; c.z = p.z + (c.z - p.z) * k; }
  }
  private 工 = new Worker(new URL('./地工.ts', import.meta.url), { type: 'module' });
  private 块们 = new Map<string, 块>(); private 等们 = new Map<string, { 好: Promise<void>; 成: () => void }>();
  private ctx = 0; private cty = 0; private 序 = 0;
  private 底 = new DeepSeaBackdrop();
  /** 夜里的月光：地图要一直看得清 */
  private 月 = new THREE.HemisphereLight('#c2cde8', '#464f68', 0);
  private 树 = 牌质('海图:树', 'shu', 树图, 2, 1); private 兽 = 牌质('海图:兽', 'shou', 兽图, 8, 2); private 鸟 = 牌质('海图:鸟', 'niao', 鸟图, 2, 3); private 物 = 牌质('海图:物', 'wu', 物图, 6, 0);
  private 沙质 = [false, true].map((荒) => { const m = new THREE.MeshLambertMaterial({ map: 贴(pixCanvas(沙洲图(荒))), alphaTest: 0.5 }); m.alphaToCoverage = true; m.name = '海图:沙洲'; 受云影(m); return m; }); private 沙形 = new THREE.PlaneGeometry(2.56, 2.2).rotateX(-Math.PI / 2);
  private 树形 = 牌形(树图); private 兽形 = 牌形(兽图);
  private 云: { 牌: THREE.Mesh; x: number; z: number; 大: number; 快: number; 隐: { value: number } }[] = [];
  private 鸟网: THREE.InstancedMesh; private 鸟影: THREE.InstancedMesh; private 物网: THREE.InstancedMesh; private 影网: THREE.InstancedMesh;
  private 城牌 = new Map<string, 城影>();
  readonly 城们: { id: string; 名: string; 处: LonLat; 样: string; 牌: THREE.Mesh | null; 块: string; 顶: number; x: number; z: number }[] = [];
  private 偏 = { x: 0, z: 0 }; private 山疏 = false;
  private 光记 = new Map<城影, number>(); private 急拍 = true; private 焦 = new THREE.Vector3(); private 轮 = 0;

  constructor(readonly art: ArtSet, private renderer: THREE.WebGLRenderer, private post: Post, 船种名: 船种, private 地址 = new URL('world/', new URL(import.meta.env.BASE_URL, location.href)).href) {
    this.cam = new DioramaCamera(innerWidth / Math.max(1, innerHeight));
    this.cam.setZoomRange(14, this.最远); this.cam.envOverride = 'auto'; this.cam.setPitch(仰, true); this.cam.setDistance(40, true);
    this.光 = new Lighting(this.scene, [], [], []); this.光.setTime('day', true);
    this.scene.add(this.底.mesh, this.月);
    this.船 = new 船影(art, 船种名); this.scene.add(this.船.牌);
    // 云
    for (let i = 0; i < 云数; i++) {
      const 大 = [5, 4.3, 3.6, 2.9][i % 4], 隐 = { value: 0 }, 牌 = new THREE.Mesh(云形(i % 云样, 大), 云质(隐)); 牌.renderOrder = 5;
      this.scene.add(牌);
      this.云.push({ 牌, x: (hash2(i, 1, 200) - 0.5) * 56, z: (hash2(i, 2, 200) - 0.5) * 44, 大, 快: 0.25 + 0.2 * hash2(i, 3, 200), 隐 });
    }
    const 群 = (n: number, g: THREE.BufferGeometry, m: THREE.Material) => { const q = new THREE.InstancedMesh(g, m, n); g.setAttribute('iG', new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3)); q.frustumCulled = false; this.scene.add(q); return q; };
    this.鸟网 = 群(26, 牌形(鸟图, 0.52), this.鸟.质);
    const 点 = new THREE.CircleGeometry(0.1, 10).scale(1, 0.4, 1); 点.rotateX(-Math.PI / 2);
    this.鸟影 = 群(26, 点, new THREE.MeshBasicMaterial({ color: '#0b1a26', transparent: true, opacity: 0.42, depthWrite: false }));
    this.物网 = 群(物数, 牌形(物图), this.物.质);
    this.影网 = 群(物数, 水影形(), new THREE.MeshBasicMaterial({ color: '#0a2036', transparent: true, opacity: 0.34, depthWrite: false })); this.影网.renderOrder = 1; this.树.质.color.set('#dde3d6'); this.兽.质.color.set('#eeeeea'); this.鸟.质.color.set('#e2e5e8');
    const 鸟格 = this.鸟网.geometry.getAttribute('iG'); for (let i = 0; i < 26; i++) 鸟格.setXYZ(i, i >= 20 ? 鸟图.帧 : 0, 1, hash2(i, 5, 201));
    for (const [id, 名, 经, 纬, 样] of 站) this.城们.push({ id, 名, 处: [经, 纬], 样, 牌: null, 块: tileCoordsOf([城位[id][0], 城位[id][1]]).id, 顶: 1, x: 0, z: 0 });
    for (const [id, q] of Object.entries(岛们)) if (q.样) this.城们.push({ id: `岛:${id}`, 名: q.名, 处: q.处, 样: q.样, 牌: null, 块: tileCoordsOf([岛位[id][0], 岛位[id][1]]).id, 顶: 2.1, x: 0, z: 0 });
    this.造风暴(); this.scene.add(this.桅火.组);
    this.工.onmessage = ({ data }: MessageEvent<{ 块: string; 料?: 地料; 错?: string }>) => { if (data.料) { this.待装.push({ id: data.块, 步: this.装步(data.块, data.料) }); if (this.急) this.赶装(1e9); } else { console.error('海图', data.块, data.错); this.装好(data.块); } };
  }

  private 船库 = new Map<string, 船影>(); // 每种船只造一次，下趟接着用
  /** 冲着你来的那条船。和过路的船同种也不共用一张牌 */
  来船(种: 船种, 经: number, 纬: number, 航: number): 路人船 { const 键 = `冲:${种}`; let q = this.船库.get(键); if (!q) this.船库.set(键, (q = new 船影(this.art, 种))); this.scene.add(q.牌); const 船: 路人船 = { 影: q, 经, 纬, 航, 速: 0, 冲: true }; this.路船.push(船); return 船; }
  去船(船: 路人船): void { const i = this.路船.indexOf(船); if (i >= 0) { this.scene.remove(船.影.牌); this.路船.splice(i, 1); } }
  加路船(种: 船种, 经: number, 纬: number, 航: number, 速 = 0.25): void { let q = this.船库.get(种); if (!q) this.船库.set(种, (q = new 船影(this.art, 种))); this.scene.add(q.牌); this.路船.push({ 影: q, 经, 纬, 航, 速 }); }

  /** 经纬度 → 场景坐标 */
  到景(ll: LonLat): { x: number; z: number } { return lonLatToScene(ll, this.ctx, this.cty); }
  到经纬(x: number, z: number): LonLat { return [(((this.ctx * TILE_UNITS + x) / 8 + 720) % 360) - 180, 90 - (this.cty * TILE_UNITS + z) / 8]; }

  private 要(id: string): Promise<void> | null {
    const b = this.块们.get(id); if (b) { b.用 = ++this.序; return null; }
    let w = this.等们.get(id);
    if (!w) { let 成!: () => void; const 好 = new Promise<void>((r) => { 成 = r; }); this.等们.set(id, (w = { 好, 成 })); this.工.postMessage({ 地址: this.地址, 块: id }); }
    return w.好;
  }
  // 一块海图有几百样东西，一口气装完要卡一下：开着船的时候每帧只装几毫秒，分十来帧装完；还没出海、幕布拉着的时候才一口气装
  private 待装: { id: string; 步: Generator<true | undefined> }[] = []; private 急 = 0; private 废: (() => void)[] = []; private 新城: 城影[] = [];
  private 装好(id: string): void { this.等们.get(id)?.成(); this.等们.delete(id); }
  private 赶装(毫秒: number): void {
    const 止 = performance.now() + 毫秒;
    for (let 头; (头 = this.待装[0]) && performance.now() < 止;) { const q = 头.步.next(); if (q.done) { this.待装.shift(); this.装好(头.id); } else if (q.value && !this.急) return; } // 交出 true：这一帧到此为止
    if (!this.待装.length) while (this.废.length && performance.now() < 止) this.废.pop()!();
  }
  private 近块(ll: LonLat, 远: number): string[] {
    const { tx, ty } = tileCoordsOf(ll), p = this.到景(ll), 出: string[] = [];
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const y = ty + dy, x = (tx + dx + TILES_WIDE) % TILES_WIDE; if (y < 0 || y >= TILES_HIGH) continue;
      const o = tileOffset(x, y, this.ctx, this.cty);
      if (Math.max(o.x - p.x, 0, p.x - o.x - TILE_UNITS) <= 远 && Math.max(o.z - p.z, 0, p.z - o.z - TILE_UNITS) <= 远) 出.push(`${x}-${y}`);
    }
    return 出;
  }
  async 备好(ll: LonLat): Promise<void> { this.急++; try { this.赶装(1e9); await this.备(ll); } finally { this.急--; } }
  private 花开: boolean | null = null;
  /** 花树只在春天开花；别的季节，图集里它那两格换成阔叶树的样子。山上的树不用重种 */
  设季(季: number): void {
    const 开 = 季 % 4 === 0, 头回 = this.花开 === null; if (this.花开 === 开) return; this.花开 = 开; if (头回 && 开) return; // 图集本来就画着花
    void this.树.好.then(() => {
      const 图 = this.树.质.map!, 原 = (图.userData.原 ??= 图.image) as HTMLImageElement; if (this.花开 !== 开 || !原?.width) return;
      const { 宽, 高, 列, 帧 } = 树图, 布 = document.createElement('canvas'); 布.width = 原.width; 布.height = 原.height;
      const 笔 = 布.getContext('2d')!, 格 = (种: (typeof 树种)[number], k: number) => { const i = 树种.indexOf(种) * 帧 + k; return [(i % 列) * 宽, Math.floor(i / 列) * 高] as const; };
      笔.drawImage(原, 0, 0);
      if (!开) for (let k = 0; k < 帧; k++) { const [x, y] = 格('花树', k), [u, v] = 格('阔叶', k); 笔.clearRect(x, y, 宽, 高); 笔.drawImage(原, u, v, 宽, 高, x, y, 宽, 高); }
      图.image = 布; 图.needsUpdate = true;
    });
  }
  private async 备(ll: LonLat): Promise<void> { this.移心(ll); this.cam.setDistance(40 * this.望, true); this.cam.snap(this.焦.set(this.到景(ll).x, 0.3, this.到景(ll).z)); this.量远(); await Promise.all([this.树.好, this.兽.好, this.鸟.好, this.物.好, 取图('yun').好, ...this.近块(ll, Math.max(34, this.远 + 4)).map((id) => this.要(id))]); this.急拍 = true; }

  private 移心(ll: LonLat): boolean {
    const { tx, ty } = tileCoordsOf(ll); if (tx === this.ctx && ty === this.cty) return false;
    const 旧 = this.到景(ll); this.ctx = tx; this.cty = ty; const 新 = this.到景(ll), dx = 新.x - 旧.x, dz = 新.z - 旧.z;
    for (const c of this.云) { c.x += dx; c.z += dz; } for (const c of this.乌云) { c.x += dx; c.z += dz; }
    for (const b of this.块们.values()) { const o = tileOffset(b.tx, b.ty, tx, ty); b.组.position.set(o.x, 0, o.z); }
    return true;
  }

  private *装步(id: string, 料: 地料): Generator<true | undefined> {
    const { tx, ty } = parseTileId(id), 组 = new THREE.Group(), 段: 块['段'] = [], f = 料.frame;
    const 图 = 数据图(料.tex, 料.texSide, THREE.RGBAFormat, true), 岸 = 数据图(料.岸图, 料.岸图边, THREE.RGBAFormat), 深 = 数据图(料.depth, 料.depthSide, THREE.RedFormat);
    const 质 = 地质(图, 岸, { x: f.cellX0, y: f.cellY0 }, 时钟), 扔: { dispose(): void }[] = [图, 岸, 深, 质], 形们: THREE.BufferGeometry[] = [];
    for (const t of [图, 岸, 深]) { yield; this.renderer.initTexture(t); }
    for (const b of 料.blocks) { yield; const g = 几何(b.面), m = new THREE.Mesh(g, 质); m.receiveShadow = true; 组.add(m); 段.push({ 物: m, x: (b.bx + 0.5) * 8, z: (b.bz + 0.5) * 8 }); 扔.push(g); }
    const 海 = new 海面({ frame: f, 岸图: 岸, depth: 深 });
    组.add(海.sea); 扔.push(海);
    const 空: [number, number, number, number][] = []; // 城脚下不长树、不立山
    // 小城：站在离港口最近的陆地上
    for (const c of this.城们) {
      const [经, 纬度, 地高] = 城位[c.id], x = (经 - f.west) * 8, z = (f.north - 纬度) * 8;
      const 样 = 城样们[c.样], 半宽 = 样.宽 * 样.比 * 0.56, 半深 = (样.深 * 0.62 + 4) * 样.比;
      if (x > -半宽 && x < TILE_UNITS + 半宽 && z > -半深 && z < TILE_UNITS + 半深) 空.push([x, z, 半宽, 半深]);
      if (c.块 !== id) continue;
      let 影 = this.城牌.get(c.样); if (!影) { yield true; this.城牌.set(c.样, (影 = new 城影(this.art, 城样们[c.样]))); yield true; this.新城.push(影); yield true; yield true; } // 造一座、拍一张都不轻，各占一帧
      const 牌 = new THREE.Mesh(影.牌.geometry, 影.牌.material); 牌.renderOrder = 1;
      const y = Math.max(0.02, 料.高边 ? 地面高(料, x, z + 半深 * 0.3) : Math.min(地高, 0.1)); c.x = x; c.z = z; c.顶 = y + 样.高 * 影.比; c.牌 = 牌;
      牌.position.set(c.x, y + 影.心高 * 影.比, c.z); 牌.quaternion.copy(this.cam.camera.quaternion); 组.add(牌);
    }
    for (const q of 沙洲们) if (q.块 === id) { const m = new THREE.Mesh(this.沙形, this.沙质[岛们[q.id] && !岛们[q.id].样 ? 1 : 0]); m.scale.setScalar(q.半); m.position.set((q.经 - f.west) * 8, 0.05, (f.north - q.纬) * 8); m.receiveShadow = true; m.renderOrder = 1; 组.add(m); }
    // 山、树、兽按 10×10 的小段分开，看不见的不画
    const 分 = (d: Float32Array, 步: number) => { const m = new Map<string, number[]>(); for (let i = 0; i < d.length; i += 步) { if (空.some(([x, z, a, b]) => Math.abs(d[i] - x) < a && d[i + 2] - z < b * 0.8 && z - d[i + 2] < b * 0.75)) continue; const k = `${Math.floor(d[i] / 块宽)},${Math.floor(d[i + 2] / 块宽)}`; let a = m.get(k); if (!a) m.set(k, (a = [])); for (let j = 0; j < 步; j++) a.push(d[i + j]); } return m; };
    const 放 = (k: string, o: THREE.Object3D) => { const [a, b] = k.split(',').map(Number); 组.add(o); 段.push({ 物: o, x: (a + 0.5) * 块宽, z: (b + 0.5) * 块宽 }); };
    for (const [k, a] of 分(料.山, 8)) { yield; for (const o of 造山(a)) { 放(k, o); 扔.push(o as THREE.InstancedMesh); if (o.castShadow) 形们.push(o.userData.细, o.userData.疏); } }
    const m4 = new THREE.Matrix4(), 影们: { P: number[]; Q: number[] }[] = Array.from({ length: 4 }, () => ({ P: [], Q: [] }));
    const 垫 = (x: number, y: number, z: number, 大: number, 兽: boolean, 相: number) => { const q = 影们[(z >= 40 ? 2 : 0) + (x >= 40 ? 1 : 0)]; q.P.push(x, y, z, 大); q.Q.push(兽 ? 1 : 0, 相); };
    const 牌群 = (k: string, a: number[], 步: number, g0: THREE.BufferGeometry, t: { 质: THREE.Material }, 设: (i: number) => [number, number, number, number]) => {
      const n = a.length / 步, g = 借形(g0), 格 = new Float32Array(n * 3), q = new THREE.InstancedMesh(g, t.质, n);
      for (let i = 0; i < n; i++) { const [大, 种, 镜, 相] = 设(i * 步); 垫(a[i * 步], a[i * 步 + 1], a[i * 步 + 2], 大, 步 === 5, 相); m4.makeScale(大, 大, 大).setPosition(a[i * 步], a[i * 步 + 1], a[i * 步 + 2]); q.setMatrixAt(i, m4); 格.set([种, 镜, 相], i * 3); }
      g.setAttribute('iG', new THREE.InstancedBufferAttribute(格, 3)); q.computeBoundingSphere(); 放(k, q); 扔.push(q); 形们.push(g);
    };
    for (const [k, a] of 分(料.树, 6)) { yield; 牌群(k, a, 6, this.树形, this.树, (i) => [a[i + 3] * 0.64, a[i + 4] * 树图.帧 + (Math.floor(a[i + 5] * 97) % 树图.帧), a[i + 5] > 0.5 ? 1 : -1, a[i + 5]]); }
    for (const [k, a] of 分(料.兽, 5)) { yield; 牌群(k, a, 5, this.兽形, this.兽, (i) => [兽大[兽种[a[i + 3]]] * (0.94 + 0.12 * a[i + 4]), a[i + 3] * 兽图.帧, 1, a[i + 4]]); }
    for (const { 物 } of 段) { 物.updateMatrix(); 物.matrixAutoUpdate = false; } // 都是不动的
    yield;
    for (const { P, Q } of 影们) if (Q.length) { const g = new THREE.InstancedBufferGeometry().copy(脚影形 as unknown as THREE.InstancedBufferGeometry); g.instanceCount = Q.length / 2; g.setAttribute('iP', new THREE.InstancedBufferAttribute(new Float32Array(P), 4)); g.setAttribute('iQ', new THREE.InstancedBufferAttribute(new Float32Array(Q), 2)); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(P[0] < 40 ? 20 : 60, 0, P[2] < 40 ? 20 : 60), 31); const m = new THREE.Mesh(g, 脚影质); 组.add(m); 扔.push(g); }
    const o = tileOffset(tx, ty, this.ctx, this.cty); 组.position.set(o.x, 0, o.z); this.scene.add(组);
    this.块们.set(id, { id, tx, ty, 料: { frame: f, side: 料.side, kind: 料.kind }, 组, 海, 段, 用: ++this.序, 扔: () => { this.废.push(...形们.map((g) => () => 还形(g)), ...扔.map((d) => () => d.dispose())); } });
    if (this.块们.size > 14) { const 旧 = [...this.块们.values()].sort((a, b) => a.用 - b.用)[0]; this.scene.remove(旧.组); 旧.扔(); this.块们.delete(旧.id); for (const c of this.城们) if (c.块 === 旧.id) c.牌 = null; }
  }

  /** 这一点是不是能行船的水（按细海岸线） */
  是水(ll: LonLat, 没装好 = () => true): boolean {
    const { id } = tileCoordsOf(ll), b = this.块们.get(id); if (!b) return 没装好();
    for (const q of 沙洲们) if (q.块 === id && Math.hypot(q.经 - ll[0], q.纬 - ll[1]) * 8 < q.半 * 0.95) return false;
    const x = Math.floor((ll[0] - b.料.frame.west) * 120), y = Math.floor((b.料.frame.north - ll[1]) * 120);
    return b.料.kind[Math.max(0, Math.min(b.料.side - 1, y)) * b.料.side + Math.max(0, Math.min(b.料.side - 1, x))] === Kind.Sea;
  }

  尺寸(w: number, h: number): void { this.cam.camera.aspect = w / Math.max(1, h); this.cam.camera.updateProjectionMatrix(); this.cam.setZoomRange(14, this.最远); this.缩(1); }

  /** 画一帧。船位 = 主角的船；速 0..1 管尾浪长短，快 = 每秒走几个单位 */
  画(dt: number, 处: LonLat, 航: number, 速: number, 快 = 0): void {
    if (Math.abs(this.cam.camera.aspect - innerWidth / innerHeight) > 1e-3) this.尺寸(innerWidth, innerHeight);
    this.时 += dt; 时钟.value = this.时; 风向.value.set(this.风.x, this.风.z);
    const 换 = this.移心(处), p = this.到景(处);
    this.赶装(3);
    for (const id of this.近块(处, Math.max(48, this.远 + 26))) void this.要(id);
    if (快 > 1) void this.要(tileCoordsOf(this.到经纬(p.x + Math.sin(航) * 70, p.z - Math.cos(航) * 70)).id); // 前头的先备着
    { // 靠近城的时候，镜头往城那边偏一点
      let 近 = 1e9, ox = 0, oz = 0; for (const c of this.城们) { const w = this.城在(c.id); if (!w) continue; const d = Math.hypot(w.x - p.x, w.z - p.z); if (d < 近) { 近 = d; ox = w.x - p.x; oz = w.z - p.z; } }
      const k = 0.42 * (1 - THREE.MathUtils.smoothstep(近, 6, 18)), e = 换 ? 0 : Math.min(1, dt * 1.2); this.偏.x += (ox * k - this.偏.x) * e; this.偏.z += (oz * k - this.偏.z) * e;
    }
    this.焦.set(p.x + this.偏.x, 0.3, p.z + this.偏.z); if (换) this.cam.snap(this.焦); else this.cam.update(dt, this.焦);
    this.量远(); const 远 = this.远;
    { const d = this.cam.distance * (1.25 / THREE.MathUtils.clamp(this.cam.camera.aspect, 0.75, 1.25)) ** 0.35, k = THREE.MathUtils.smoothstep(d, 48, 105); 远近.value.set(THREE.MathUtils.clamp((d / 43) ** 0.62, 0.8, 1.7), 0.5 * k, 1 + 0.4 * k); }
    this.山疏 = this.cam.distance > (this.山疏 ? 56 : 62); // 拉远了山换成省一些的形状
    for (const b of this.块们.values()) for (const s of b.段) { const d = s.物.userData; if (d.疏) (s.物 as THREE.Mesh).geometry = this.山疏 ? d.疏 : d.细; s.物.visible = Math.abs(b.组.position.x + s.x - p.x) < 远 + 6 && Math.abs(b.组.position.z + s.z - p.z + 2) < 远 + 4; }
    const env = this.cam.env(), 机 = this.cam.camera, s = this.光.state;
    this.光.fogScale = env.fogScale * 1.3; this.光.setShadowExtent(Math.min(48, env.shadowExtent)); this.光.update(dt, this.焦, 机, this.时); this.光.invalidateShadows();

    const 夜 = Math.max(1 - THREE.MathUtils.smoothstep(s.sunI, 0.8, 2.4), 0.55 * (1 - THREE.MathUtils.smoothstep(s.sunI * s.sunDir.y, 0.5, 1.9))); this.月.intensity = 月补.value = 夜 * 3.4;
    // 光变了，眼前的小城重拍一张，每帧最多一座；没拍过的马上拍。船每帧拍，过路船轮着拍
    const 光值 = s.sunI + s.hemiI * 3 + s.windows * 7 + s.sunDir.x * 5, 自 = this.renderer.info.autoReset; this.renderer.info.autoReset = false; this.renderer.info.reset();
    const 眼前 = new Set([...this.新城.splice(0), ...this.城们.filter((c) => { const w = c.牌 && this.城在(c.id); return w && Math.abs(w.x - p.x) < 远 + 8 && Math.abs(w.z - p.z) < 远 + 8; }).map((c) => this.城牌.get(c.样)!)]);
    let 差 = this.急拍 ? -1 : 0.12, 该: 城影 | null = null;
    for (const c of 眼前) { const d = Math.abs(光值 - (this.光记.get(c) ?? 1e9)); if (d > 1e6 || 差 < 0) { this.光记.set(c, 光值); c.拍(this.renderer, 机, s); } else if (d > 差) { 差 = d; 该 = c; } }
    if (该) { this.光记.set(该, 光值); 该.拍(this.renderer, 机, s); } this.急拍 = false;
    this.船.蓝 = this.焰; this.船.摆(航, this.时, this.风, Math.max(this.风.k, this.天.深)); this.船.拍(this.renderer, 机, s); this.船.立(p.x, 0, p.z, 机);
    const 尾 = [{ x: p.x, z: p.z, fx: Math.sin(航), fz: -Math.cos(航), length: this.船.图长, speed: 速 }];
    this.路船.forEach((q, i) => {
      const nx = q.经 + Math.sin(q.航) * q.速 * dt / 8, ny = q.纬 + Math.cos(q.航) * q.速 * dt / 8;
      if (this.是水([nx + Math.sin(q.航) * 0.15, ny + Math.cos(q.航) * 0.15])) { q.经 = nx; q.纬 = ny; } else q.航 += dt * 0.8;
      const w = this.到景([q.经, q.纬]), 见 = Math.abs(w.x - p.x) < 远 + 3 && Math.abs(w.z - p.z) < 远 + 3; q.影.牌.visible = 见;
      if (!见) return;
      if (i % 3 === this.轮 % 3) { q.影.摆(q.航, this.时 + i * 9, this.风, this.风.k); q.影.拍(this.renderer, 机, s); }
      q.影.立(w.x, 0, w.z, 机); if (尾.length < 8) 尾.push({ x: w.x, z: w.z, fx: Math.sin(q.航), fz: -Math.cos(q.航), length: q.影.图长, speed: q.冲 ? Math.min(1, q.速 / 7) : q.速 * 1.6 });
    });
    this.轮++;
    this.底.update(s, p.x, p.z);
    for (const b of this.块们.values()) b.海.update(this.时, s, { toX: this.浪向.x, toZ: this.浪向.z, k: this.风.k }, 尾);
    this.照浪(dt, { x: Math.sin(航), z: -Math.cos(航) }, p, 机); this.刮(dt, p, s, 机); this.飘云(dt, p, s, 机); this.飞(dt, p); this.游(p);

    const v = new THREE.Vector3().copy(this.焦).applyMatrix4(机.matrixWorldInverse); this.post.focus = -v.z;
    const dof = this.post.settings.dof; if (!env.dof) this.post.settings.dof = false;
    // 地图上的景深放宽：近处远处都看得清，只有边缘微微虚
    const 镜 = (['prepMat', 'dofMat', 'compMat'] as const).map((k) => (this.post as unknown as Record<string, THREE.ShaderMaterial>)[k].uniforms), 原 = 镜.map((u) => [u.uRange.value, u.uScale.value]);
    for (const u of 镜) { u.uRange.value = 6; u.uScale.value = 13; }
    this.post.render(this.scene, 机, s); this.post.settings.dof = dof;
    镜.forEach((u, i) => { [u.uRange.value, u.uScale.value] = 原[i]; });
    this.账 = { calls: this.renderer.info.render.calls, tris: this.renderer.info.render.triangles, 块: this.块们.size }; this.renderer.info.autoReset = 自;
  }
  账 = { calls: 0, tris: 0, 块: 0 };

  /** 天上的事。风暴比屏幕还大：黑云和雨铺在船周围，哪儿在风暴里，哪儿就有 */
  天: { 暴们: 风暴[]; 深: number; 雨: number; 阴: number } = { 暴们: [], 深: 0, 雨: 0, 阴: 0 };
  /** 正扑过来的一道大浪（全球坐标；离：离船多远，过了船是负的） */
  大浪: { x: number; z: number; dx: number; dz: number; 离: number } | null = null;
  /** 夜有多深 0..1，只看钟点，风暴遮住的天不算 */ 夜 = 0;
  /** 桅尖上要不要亮起蓝火 */ 蓝火 = false;
  private 焰 = 0; private 桅火 = new 桅火([1, 0.7, 0.7]); private 尖: THREE.Vector3[] = [];
  /** 大浪和蓝火。白天的浪老远就看得见；夜里到了跟前才看得见，除非桅尖上有火 */
  private 照浪(dt: number, 向: { x: number; z: number }, p: { x: number; z: number }, 机: THREE.Camera): void {
    this.焰 += ((this.蓝火 ? 1 : 0) - this.焰) * Math.min(1, dt * 2.2); if (this.焰 < 0.004) this.焰 = 0;
    火照处.value.set(p.x + 向.x * 3, p.z + 向.z * 3, 15, this.焰);
    const q = this.大浪, 夹 = THREE.MathUtils.smoothstep;
    if (q) { const w = this.到景([(((q.x / 8) % 360) + 360) % 360 - 180, 90 - q.z / 8]), 近 = 1 - 夹(q.离, 2, 4.2), 现 = (1 - 夹(q.离, 10.5, 12.5)) * 夹(q.离, -4, -1.2); 大浪处.value.set(w.x, w.z, q.dx, q.dz); 大浪亮.value = 现 * Math.max(1 - this.夜, 近, this.焰); }
    else 大浪亮.value = 0;
    if (this.焰) this.船.桅尖(机, this.尖); this.桅火.更(dt, this.焰, this.尖, 机);
  }
  /** 船周围海上的东西（全球坐标） */
  海物: 海物[] = [];
  get 深(): number { return this.天.深; }
  private 乌云: { 牌: THREE.Mesh; x: number; z: number; 高: number; 隐: { value: number } }[] = []; private 雨!: THREE.Mesh; private 电 = 0;
  private 造风暴(): void {
    for (let i = 0; i < 34; i++) {
      const 隐 = { value: 1 }, 牌 = new THREE.Mesh(云形(i % 云样, [8.6, 7.2, 6, 5][i % 4]), 云质(隐, true)); 牌.renderOrder = 6; 牌.visible = false; this.scene.add(牌);
      this.乌云.push({ 牌, x: (hash2(i, 1, 401) - 0.5) * 72, z: (hash2(i, 2, 401) - 0.5) * 60, 高: 3.2 + (i % 3) * 0.7, 隐 });
    }
    // 雨：一根根斜线，在着色器里往下落；跟着船铺开，风暴里密，外头疏
    const n = 1900, pos: number[] = [], 籽: number[] = [];
    for (let i = 0; i < n; i++) { const x = hash2(i, 1, 400) * 56, z = hash2(i, 2, 400) * 48, s = hash2(i, 3, 400); for (const [u, v] of [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]]) { pos.push(x, v, z); 籽.push(u, s); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(籽, 2));
    this.雨 = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uT: 时钟, uF: { value: new THREE.Vector4() }, uK: { value: 0 }, uS: { value: 1 }, uB: { value: 1 }, uGale: 风暴处, uW: 风向 },
      vertexShader: 'uniform float uT, uK, uS; uniform vec4 uF, uGale; uniform vec2 uW; varying float vK; void main() { float f = fract(uT * 1.5 + uv.y * 13.0); vec2 b = uF.xy + mod(position.xz * uS - uF.zw - uF.xy + vec2(28.0, 24.0) * uS, vec2(56.0, 48.0) * uS) - vec2(28.0, 24.0) * uS; float g = uGale.w * (1.0 - smoothstep(uGale.z * 0.35, uGale.z, distance(b, uGale.xy))); float k = max(uK, smoothstep(0.02, 0.4, g)); float y = (1.0 - f) * 3.6 + position.y * (0.38 + 0.25 * k); vec3 p = vec3(b.x + uv.x * 0.035 * uS - y * uW.x * 0.75, y, b.y - y * uW.y * 0.5); vK = step(0.02, f) * step(fract(uv.y * 7.31), k) * (0.55 + 0.45 * k); gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0); }',
      fragmentShader: 'uniform float uB; varying float vK; void main() { if (vK < 0.01) discard; gl_FragColor = vec4(vec3(0.62, 0.72, 0.82) * uB, 0.55 * vK); }' }));
    this.雨.frustumCulled = false; this.雨.renderOrder = 7; this.雨.visible = false; this.scene.add(this.雨);
  }
  private 刮(dt: number, p: { x: number; z: number }, s: Lighting['state'], 机: THREE.Camera): void {
    const 们 = this.天.暴们.map((b) => { const w = this.到景([(((b.x / 8) % 360) + 360) % 360 - 180, 90 - b.z / 8]); return { ...b, x: w.x, z: w.z, 离: Math.hypot(w.x - p.x, w.z - p.z) - b.半径 }; }).filter((b) => b.离 < 42 * this.域).sort((a, b) => a.离 - b.离), 近 = 们[0];
    if (近) 风暴处.value.set(近.x, 近.z, 近.半径, 近.强); else 风暴处.value.w = 0;
    if (this.电 <= 0 && 近 && 近.离 < 14 && Math.random() < dt * 0.35 * 近.强) this.电 = 0.3; this.电 = Math.max(0, this.电 - dt);
    const 闪 = this.电 > 0.22 || (this.电 > 0.06 && this.电 < 0.13) ? 1 : 0, 亮 = (0.05 * s.sunI + 0.12 * s.hemiI + 0.03) * (1 + 闪 * 2.2), v = new THREE.Vector3(), X = 36, Z = 30, 夹 = THREE.MathUtils.clamp, 余 = this.域 - 1;
    const 心 = 近 ? { x: p.x + 夹(近.x - p.x, -余 * X, 余 * X), z: p.z + 夹(近.z - p.z, -余 * Z, 余 * Z) } : p; // 镜头拉远了，黑云就聚到风暴那边去，不摊薄
    for (const c of this.乌云) {
      c.x -= X * 2 * Math.round((c.x - 心.x) / (X * 2)); c.z -= Z * 2 * Math.round((c.z - 心.z) / (Z * 2));
      let 浓 = 0; for (const b of 们) { const dx = c.x - b.x, dz = c.z - b.z, d = Math.hypot(dx, dz) || 1, k = 风暴深(b, c), 旋 = b.北 ? 1 : -1; 浓 = Math.max(浓, k); c.x += ((dz * 旋 - dx * 0.2) / d) * k * 3.2 * dt; c.z += ((-dx * 旋 - dz * 0.2) / d) * k * 3.2 * dt; } // 跟着风暴打转
      if (浓 < 0.02) { c.牌.visible = false; continue; }
      c.牌.position.set(c.x, c.高, c.z); c.牌.quaternion.copy(机.quaternion); v.copy(c.牌.position).project(机);
      const 让 = Math.max(0, 1 - Math.hypot(v.x * 1.15, v.y * 1.05) / 0.5), 边 = Math.max(0, Math.max(Math.abs((c.x - 心.x) / X), Math.abs((c.z - 心.z) / Z)) - 0.85) / 0.15; // 别把船盖住
      c.隐.value = Math.min(1, Math.max(让 * 2.4, 边, 1 - 浓 * 2.6)); c.牌.visible = c.隐.value < 0.99; (c.牌.material as THREE.MeshBasicMaterial).color.setRGB(亮 * 0.86, 亮 * 0.93, 亮 * 1.05);
    }
    this.雨.visible = !!近 || this.天.雨 > 0.03; const u = (this.雨.material as THREE.ShaderMaterial).uniforms;
    const 幅 = Math.ceil(this.域 - 0.05); u.uS.value = 幅; (u.uF.value as THREE.Vector4).set(p.x, p.z, -((this.ctx * TILE_UNITS) % (56 * 幅)), -((this.cty * TILE_UNITS) % (48 * 幅))); u.uK.value = this.天.雨 * 0.8; u.uB.value = 0.35 + 0.65 * Math.min(1, s.hemiI * 0.5 + s.sunI * 0.2);
    this.月.intensity += 闪 * 1.2 * (近?.强 ?? 0);
  }

  private 飘云(dt: number, p: { x: number; z: number }, s: Lighting['state'], 机: THREE.Camera): void {
    const v = new THREE.Vector3(), 亮 = new THREE.Color().copy(s.sun).multiplyScalar(0.12 * s.sunI + 0.02).add(new THREE.Color().copy(s.sky).multiplyScalar(0.17 * s.hemiI));
    { const l = 亮.r * 0.3 + 亮.g * 0.55 + 亮.b * 0.15; 亮.lerp(new THREE.Color(l * 1.5 + 0.045, l * 1.56 + 0.052, l * 1.7 + 0.068), 0.75 * Math.min(1, 月补.value / 2.5)); } // 月夜的云是灰蓝的，不是宝蓝
    this.云.forEach((c, i) => {
      c.x += this.风.x * c.快 * dt; c.z += this.风.z * c.快 * dt * 0.7;
      const X = 30 * this.域, Z = 25 * this.域, 片 = this.域 ** 0.6; if (c.x > p.x + X) c.x -= X * 2; if (c.x < p.x - X) c.x += X * 2; if (c.z > p.z + Z) c.z -= Z * 2; if (c.z < p.z - Z) c.z += Z * 2;
      const 高 = 3.4 + (i % 3) * 0.6; c.牌.scale.setScalar(片); c.牌.position.set(c.x, 高, c.z); c.牌.quaternion.copy(机.quaternion); (c.牌.material as THREE.MeshBasicMaterial).color.copy(亮);
      const 乌 = Math.min(1, this.天.深 * 2.2); // 进了风暴，白云就没了
      v.set(c.x, 高, c.z).project(机); // 飘到船头上就让开，边上的也淡一点
      const 让 = Math.max(0, 1 - Math.hypot(v.x * 1.25, v.y * 1.1) / 0.75), 边 = Math.max(0, Math.max(Math.abs((c.x - p.x) / X), Math.abs((c.z - p.z) / Z)) - 0.85) / 0.15;
      c.隐.value = Math.min(1, Math.max(让 * 2.2, 边, 乌)); c.牌.visible = c.隐.value < 0.99;
      const t = 高 / Math.max(0.35, s.sunDir.y); 云处.value[i].set(c.x - s.sunDir.x * t, c.z - s.sunDir.z * t, c.大 * 0.44 * 片, 0.36 * Math.min(1, s.sunI / 2.5) * (1 - Math.max(边, 乌)));
    });
  }
  private 飞(_dt: number, p: { x: number; z: number }): void {
    const m = new THREE.Matrix4(), 格 = this.鸟网.geometry.getAttribute('iG') as THREE.InstancedBufferAttribute, 圈 = 64 * Math.ceil(this.域 - 0.05);
    for (let i = 0; i < 26; i++) {
      const 鹤 = i >= 20, 群 = 鹤 ? 9 : Math.floor(i / 5), a = hash2(i, 7, 202), b = hash2(i, 8, 202); let x: number, z: number, y: number, 右: boolean;
      if (鹤) { const k = i - 20, t = ((this.时 * 1.1 + 圈 / 2 - 2) % 圈) - 圈 / 2, 列 = Math.ceil(k / 2) * (k % 2 ? 1 : -1); x = p.x + t - Math.abs(列) * 0.55; z = p.z - 5 + 列 * 0.42 + Math.sin(this.时 * 0.2) * 1.5; y = 3.4; 右 = true; } // 排成人字的鹤
      else { const 心 = [[0, 0, 2.6], [7, -4, 3], [31, 13, 2.4], [52, 27, 3.4]][群], w = (0.32 + a * 0.18) * (群 % 2 ? -1 : 1), t = this.时 * w + i * 1.9, R = 心[2] * (0.45 + b * 0.8);
        const GX = this.ctx * TILE_UNITS + p.x, GZ = this.cty * TILE_UNITS + p.z, 近 = (g: number, 心: number) => 心 + 圈 * Math.round((g - 心) / 圈) - g; // 每群鸟有自己的海域，只在画外换地方
        const gx = 群 ? p.x + 近(GX, 心[0]) - 心[0] : p.x, gz = 群 ? p.z + 近(GZ, 心[1]) - 心[1] : p.z; x = gx + 心[0] + Math.cos(t) * R; z = gz + 心[1] + Math.sin(t) * R * 0.7; y = 1.7 + a * 1.1 + Math.sin(this.时 * 0.7 + i) * 0.2; 右 = -Math.sin(t) * w > 0; }
      m.makeTranslation(x, y, z); this.鸟网.setMatrixAt(i, m); 格.setY(i, 右 ? 1 : -1); m.makeTranslation(x + y * 0.35, 0.03, z - y * 0.25); this.鸟影.setMatrixAt(i, m);
    }
    格.needsUpdate = true; this.鸟网.instanceMatrix.needsUpdate = this.鸟影.instanceMatrix.needsUpdate = true;
  }
  /** 海里的东西：一群有好几只，各有各的节拍浮上来 */
  private 游(p: { x: number; z: number }): void {
    const m = new THREE.Matrix4(), 物格 = this.物网.geometry.getAttribute('iG') as THREE.InstancedBufferAttribute; let 物 = 0, 影 = 0;
    for (const q of this.海物) {
      if (q.种 === '岛') continue;
      const w = this.到景([(((q.x / 8) % 360) + 360) % 360 - 180, 90 - q.z / 8]); if (Math.abs(w.x - p.x) > this.远 + 5 || Math.abs(w.z - p.z) > this.远 + 3) continue;
      let 籽 = 0; for (const c of q.id) 籽 = (籽 * 31 + c.charCodeAt(0)) % 9973;
      const 镜 = Math.sin(q.向) >= 0 ? 1 : -1;
      if (q.种 === '鲸' || q.种 === '海豚') {
        const 鲸 = q.种 === '鲸', 只 = 鲸 ? 2 + (籽 % 2) : 5 + (籽 % 4), 期 = 鲸 ? 12 : 3.4;
        for (let i = 0; i < 只; i++) {
          const a = hash2(籽, i, 203), b = hash2(籽, i, 204), 相 = this.时 / 期 + a * 3, f = 相 - Math.floor(相), 散 = 鲸 ? 7 : 4; let x = w.x + (a - 0.5) * 散; const z = w.z + (b - 0.5) * 散 * 0.8;
          if (q.现 < 0.4 || f > (鲸 ? 0.74 : 0.5)) continue; x += 镜 * f * (鲸 ? 1.8 : 2.4); if (!this.是水(this.到经纬(x, z))) continue;
          if (鲸) { // 浮上来，喷水，再浮一会儿，竖起尾巴沉下去
            if (物 >= 物数) break; const 升 = Math.min(1, f / 0.08, (0.74 - f) / 0.08), 式 = f < 0.14 ? '鲸背' : f < 0.36 ? '鲸喷' : f < 0.56 ? '鲸背' : '鲸尾', 大 = 1.05 + a * 0.3;
            m.makeScale(大, 大 * Math.max(0.2, 升), 大).setPosition(x, 0.01, z); this.物网.setMatrixAt(物, m); 物格.setXYZ(物++, 物序.indexOf(式) * 4 + (Math.floor(this.时 * 5) % 4), 镜, 0);
            if (影 < 物数) { m.makeScale(大 * 1.05, 1, 大 * 0.4).setPosition(x, 0.02, z + 0.12); this.影网.setMatrixAt(影++, m); }
          } else if (物 < 物数) { const u = f / 0.5; m.makeScale(0.78, 0.78, 0.78).setPosition(x, Math.sin(u * Math.PI) * 0.22 - 0.06, z); this.物网.setMatrixAt(物, m); 物格.setXYZ(物++, 物序.indexOf(u < 0.5 ? '豚起' : '豚落') * 4 + (Math.floor(this.时 * 6) % 4), 镜, 0); }
        }
        continue;
      }
      if (物 >= 物数) continue;
      const 大 = q.种 === '浮冰' ? 1.15 + (籽 % 5) * 0.16 : q.种 === '沉船' ? 1.1 : q.种 === '货箱' ? 0.85 : q.种 === '龙涎' ? 0.8 : q.种 === '海龟' ? 0.95 : 1, 现 = q.种 === '沉船' ? 1 : q.现; if (现 < 0.3) continue;
      const 沉 = q.种 === '沉船' || q.种 === '浮冰'; m.makeScale(大, 大 * 现, 大).setPosition(w.x, 沉 ? 0 : Math.sin(this.时 * 1.3 + 籽) * 0.03, w.z); this.物网.setMatrixAt(物, m); 物格.setXYZ(物++, 物序.indexOf(q.种 as never) * 4 + (Math.floor(this.时 * (q.种 === '飞鱼' || q.种 === '鱼群' ? 5 : 2) + 籽) % 4), 镜, 0);
      if (q.种 === '鱼群' || q.种 === '沉船') { m.makeScale(大 * (q.种 === '鱼群' ? 1.15 : 0.9), 1, 大 * (q.种 === '鱼群' ? 0.62 : 0.5)).setPosition(w.x, 0.02, w.z); if (影 < 物数) this.影网.setMatrixAt(影++, m); } // 水底下的黑影
    }
    m.makeScale(0, 0, 0); for (let i = 物; i < 物数; i++) this.物网.setMatrixAt(i, m); for (let i = 影; i < 物数; i++) this.影网.setMatrixAt(i, m);
    物格.needsUpdate = this.物网.instanceMatrix.needsUpdate = this.影网.instanceMatrix.needsUpdate = true;
  }
  /** 场景里一点 → 屏幕 */
  投(x: number, y: number, z: number): { x: number; y: number; 见: boolean } { const v = new THREE.Vector3(x, y, z).project(this.cam.camera); return { x: (v.x * 0.5 + 0.5) * innerWidth, y: (-v.y * 0.5 + 0.5) * innerHeight, 见: v.z < 1 && Math.abs(v.x) < 1.05 && Math.abs(v.y) < 1.05 }; }
  城在(id: string): { x: number; y: number; z: number } | null { const c = this.城们.find((q) => q.id === id); const b = c?.牌 && this.块们.get(c.块); return b ? { x: b.组.position.x + c!.x, y: c!.顶, z: b.组.position.z + c!.z } : null; }
}
