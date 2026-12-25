// 门脸上的招牌：大号象形图标徽章为主，点缀简短的当地文字（非汉字港用古典英文/拉丁词）。
// 匾是真挂在楼上的（跟着楼一起让开、一起进夜色），样子随地方变。
import * as THREE from 'three';
import type { App } from '../game/app';
import type { Building } from '../port/layout';
import { buildingBase, doorCell } from '../port/layout';
import { CAMERA_PITCH_DEG } from '../render/camera';
import { applyOcclusion } from '../render/occlusion';
import { 城们, type 城型 } from './城';
import { 店图, 牌文, 要挂 } from './店标';
import { 图 } from './物件';

type 色 = { 底: string; 纹: string; 边: string; 字: string };
const 匾色: Record<string, 色> = {
  chinese: { 底: '#231512', 纹: '#33201a', 边: '#b8862f', 字: '#f3c766' }, // 黑漆金字
  japanese: { 底: '#b98a54', 纹: '#a87a47', 边: '#3b2718', 字: '#1f1510' }, // 白木墨字
  english: { 底: '#1f3b30', 纹: '#274a3c', 边: '#c79b45', 字: '#f7ecd0' },
  northern: { 底: '#22344f', 纹: '#2b4061', 边: '#c79b45', 字: '#f7ecd0' },
  french: { 底: '#33455c', 纹: '#3d5069', 边: '#cda64e', 字: '#f4ecd6' },
  iberian: { 底: '#f1e6cb', 纹: '#e6d7b4', 边: '#2f5f9a', 字: '#1f3d6b' }, // 花砖
  italian: { 底: '#efe0bd', 纹: '#e2cfa3', 边: '#8a3324', 字: '#5a1f17' },
  ottoman: { 底: '#174347', 纹: '#1f5358', 边: '#c99a48', 字: '#f6dfa0' },
  arabian: { 底: '#174347', 纹: '#1f5358', 边: '#c99a48', 字: '#f6dfa0' },
  indian: { 底: '#7a2c20', 纹: '#8c3829', 边: '#d9a441', 字: '#fdebc4' },
  sahel: { 底: '#7d4f2c', 纹: '#8d5c35', 边: '#3a2314', 字: '#fff0d2' },
  swahili: { 底: '#7d4f2c', 纹: '#8d5c35', 边: '#3a2314', 字: '#fff0d2' },
  korean: { 底: '#1d2a27', 纹: '#263733', 边: '#a8402c', 字: '#f3ead2' }, // 墨绿匾，丹青红边
  ryukyuan: { 底: '#7e2418', 纹: '#8e3022', 边: '#d0a044', 字: '#f7dfa0' }, // 朱漆金字
  malay: { 底: '#6a4a26', 纹: '#7a572f', 边: '#2e1d10', 字: '#fbeac4' }, // 烙了字的竹板
  newworld: { 底: '#ece4d0', 纹: '#dfd4ba', 边: '#3f4a3a', 字: '#26332c' }, // 刷白的木板，墨绿字
};
const 细 = 64, 匾高 = 0.88; // 一格多少像素；匾有多高

const 图片 = new Map<string, Promise<HTMLImageElement>>();
const 取图 = (名: string) => { let p = 图片.get(名); if (!p) 图片.set(名, (p = new Promise((成, 败) => { const i = new Image(); i.onload = () => 成(i); i.onerror = 败; i.src = 图(名); }))); return p; };

function 画星徽(g: CanvasRenderingContext2D, cx: number, cy: number, r: number): void {
  g.save();
  g.fillStyle = '#a82c1a';
  g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2); g.fill();
  g.strokeStyle = '#f2c968'; g.lineWidth = 2;
  g.stroke();
  g.fillStyle = '#ffe9a8';
  g.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const rad = i % 2 === 0 ? r * 0.62 : r * 0.28;
    const x = cx + Math.cos(a) * rad, y = cy + Math.sin(a) * rad;
    if (i === 0) g.moveTo(x, y); else g.lineTo(x, y);
  }
  g.closePath(); g.fill();
  g.restore();
}

function 画匾(
  文: string,
  是汉: boolean,
  案: string | null,
  名产: boolean,
  风: string,
  宽限: number,
): { 布: HTMLCanvasElement; 宽: number; 补: ((t: THREE.Texture) => void) | null } {
  const c = 匾色[风] ?? 匾色.english;
  const 图标区 = 案 ? 0.84 : 0;
  const 徽区 = 名产 ? 0.44 : 0;
  // 按文字估算自然宽度（英文紧凑衬线体；汉字 2–3 字经典宋体）
  const 估字宽 = 是汉 ? 文.length * 0.42 : Math.max(0.7, 文.length * 0.145);
  const 宽 = Math.min(Math.min(宽限, 2.55), Math.max(1.55, 图标区 + 估字宽 + 徽区 + 0.36));
  const 布 = document.createElement('canvas');
  布.width = Math.round(宽 * 细);
  布.height = Math.round(匾高 * 细);
  const g = 布.getContext('2d')!, W = 布.width, H = 布.height;

  // 木板底纹与鎏金边框铆钉
  g.fillStyle = c.底; g.fillRect(0, 0, W, H);
  g.fillStyle = c.纹; for (let y = 6; y < H; y += 9) g.fillRect(0, y, W, 3);
  g.fillStyle = c.边;
  g.fillRect(0, 0, W, 4); g.fillRect(0, H - 4, W, 4);
  g.fillRect(0, 0, 4, H); g.fillRect(W - 4, 0, 4, H);
  for (const [x, y] of [[6, 6], [W - 10, 6], [6, H - 10], [W - 10, H - 10]]) g.fillRect(x, y, 4, 4);

  const 边留 = 10;
  const 图框Size = 案 ? Math.round(H * 0.78) : 0;
  const 图X = 边留 + 2;
  const 图Y = Math.round((H - 图框Size) / 2);
  const 右端 = W - 边留 - (名产 ? Math.round(0.46 * 细) : 0);
  const 文左 = 案 ? 图X + 图框Size + 8 : 边留;
  const 文宽 = Math.max(16, 右端 - 文左);

  // 先画象形图标暖米色内框，突出主视觉
  if (案) {
    g.fillStyle = '#f6ebd0';
    g.fillRect(图X, 图Y, 图框Size, 图框Size);
    g.strokeStyle = c.边;
    g.lineWidth = 2;
    g.strokeRect(图X + 1, 图Y + 1, 图框Size - 2, 图框Size - 2);
  }

  // 文字点缀：英文用紧凑古典衬线体（支持自动缩小避免溢出），汉字用宋体
  g.fillStyle = c.字;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  let 字号 = 是汉 ? Math.round(H * 0.46) : Math.round(H * 0.34);
  const 字体 = (s: number) =>
    是汉
      ? `900 ${s}px "Songti SC", "Noto Serif CJK SC", "Source Han Serif SC", "SimSun", serif`
      : `700 ${s}px Georgia, "Times New Roman", serif`;
  g.font = 字体(字号);
  while (字号 > 11 && g.measureText(文).width > 文宽 - 6) {
    字号 -= 1;
    g.font = 字体(字号);
  }
  g.fillText(文, 文左 + 文宽 / 2, H / 2 + 1);

  if (名产) {
    画星徽(g, W - 边留 - Math.round(0.19 * 细), H / 2, Math.round(H * 0.19));
  }

  const 补 = 案
    ? (t: THREE.Texture) =>
        void 取图(案).then(
          (i) => {
            const 内 = Math.round(图框Size * 0.84);
            const ox = 图X + Math.round((图框Size - 内) / 2);
            const oy = 图Y + Math.round((图框Size - 内) / 2);
            g.imageSmoothingEnabled = false;
            g.drawImage(i, ox, oy, 内, 内);
            t.needsUpdate = true;
          },
          () => {},
        )
    : null;
  return { 布, 宽, 补 };
}

/** 楼在“让开”名册里的编号：盒子盖住楼的占地、中心又最近的那个 */
function 楼号(盒: Float32Array, b: Building): number {
  let 佳 = 0, 近 = 1.6;
  for (let i = 1; i * 6 < 盒.length; i++) {
    const [x0, , z0, x1, , z1] = 盒.subarray(i * 6, i * 6 + 6);
    if (x0 > b.x + 0.6 || x1 < b.x + b.w - 0.6 || z0 > b.z + 0.6 || z1 < b.z + b.d - 0.6) continue;
    const d = Math.hypot((x0 + x1) / 2 - b.x - b.w / 2, (z0 + z1) / 2 - b.z - b.d / 2);
    if (d < 近) [佳, 近] = [i, d];
  }
  return 佳;
}

export class 招牌 {
  private 组 = new THREE.Group(); private 面们: THREE.MeshLambertMaterial[] = [];
  constructor(private app: App) { this.组.name = '招牌'; }
  /** 站在店门前也看不清匾的店（树冠、船帆、前排的楼挡着）：这些店远处也要报店名 */
  readonly 挡着 = new Set<string>();
  /** 换了城、改了布局就重挂 */
  挂(城: 城型, 城名?: string): void {
    this.拆();
    const 名 = 城名 ?? Object.entries(城们).find(([, v]) => v === 城 || v.港 === 城.港)?.[0] ?? '';
    const { view, layout: L } = this.app, 盒 = view.port.occlusion.boxes, 遮 = view.port.occlusion.uniforms;
    const 要 = L.buildings.filter((b) => 要挂(b, 城)).map((b) => {
      const 底 = buildingBase(L, b);
      const 风 = b.style ?? L.style, 心 = b.door === 'south' ? doorCell(b).x + 0.5 : b.x + b.w / 2;
      const { 文, 汉 } = 牌文(b, 名, 城, 风);
      const 牌 = 画匾(文, 汉, 店图(b, 城), b.id === 城.名产, 风, Math.max(2.2, b.w + 0.1));
      const x = Math.max(b.x + 牌.宽 / 2 - 0.05, Math.min(b.x + b.w - 牌.宽 / 2 + 0.05, 心)); // 匾别伸出山墙
      return { b, 底, 风, 牌, x, 下: 底 + 2.42, 前: b.z + b.d, 号: 楼号(盒, b) };
    });
    // 屋檐、凉棚、回廊伸出来多远，匾就挂到多远：把每栋楼的面片扫一遍，取匾那一块最靠前的
    const 按号 = new Map(要.filter((q) => q.号).map((q) => [q.号, q]));
    view.port.group.traverse((o) => {
      const m = o as THREE.Mesh, 位 = m.isMesh ? m.geometry.getAttribute('position') : null, 号 = m.isMesh ? m.geometry.getAttribute('occluder') : null;
      if (!位 || !号) return;
      const 序 = m.geometry.index, n = 序 ? 序.count : 位.count;
      for (let i = 0; i < n; i += 3) {
        const a = 序 ? 序.getX(i) : i, q = 按号.get(Math.round(号.getX(a)));
        if (!q) continue;
        const v = [a, 序 ? 序.getX(i + 1) : i + 1, 序 ? 序.getX(i + 2) : i + 2], X = v.map((k) => 位.getX(k)), Y = v.map((k) => 位.getY(k)), Z = Math.max(...v.map((k) => 位.getZ(k)));
        if (Z <= q.前 || Z > q.b.z + q.b.d + 2.2) continue;
        if (Math.max(...X) < q.x - q.牌.宽 / 2 || Math.min(...X) > q.x + q.牌.宽 / 2 || Math.max(...Y) < q.下 || Math.min(...Y) > q.下 + 匾高) continue;
        q.前 = Z;
      }
    });
    for (const q of 要) {
      const 纹 = new THREE.CanvasTexture(q.牌.布); 纹.colorSpace = THREE.SRGBColorSpace; 纹.anisotropy = 4;
      const 面 = new THREE.MeshLambertMaterial({ map: 纹, emissiveMap: 纹, emissive: 0xffffff, emissiveIntensity: 0 }), 边 = new THREE.MeshLambertMaterial({ color: (匾色[q.风] ?? 匾色.english).边 }), 背 = new THREE.MeshLambertMaterial({ color: '#4a2f1c' });
      for (const m of [面, 边, 背]) applyOcclusion(m, 遮);
      q.牌.补?.(纹); this.面们.push(面);
      const 记号 = (g: THREE.BufferGeometry) => g.setAttribute('occluder', new THREE.BufferAttribute(new Float32Array(g.getAttribute('position').count).fill(q.号), 1));
      const 板 = new THREE.BoxGeometry(q.牌.宽, 匾高, 0.1); 记号(板);
      const 匾 = new THREE.Mesh(板, [边, 边, 边, 边, 面, 背]); 匾.position.set(q.x, q.下 + 匾高 / 2, q.前 + 0.08); 匾.castShadow = 匾.receiveShadow = true;
      this.组.add(匾);
      for (const s of [-1, 1]) { // 两根挑杆，从墙里伸出来吊住它
        const 深 = q.前 + 0.08 - (q.b.z + q.b.d) + 0.1, 杆 = new THREE.BoxGeometry(0.07, 0.07, 深); 记号(杆);
        const 挑 = new THREE.Mesh(杆, 背); 挑.position.set(q.x + s * (q.牌.宽 / 2 - 0.25), q.下 + 匾高 + 0.03, q.前 + 0.13 - 深 / 2); 挑.castShadow = true; this.组.add(挑);
      }
    }
    view.scene.add(this.组);
    this.查挡(要.map((q) => ({ id: q.b.id, x: q.x, y: q.下 + 匾高 / 2, z: q.前 + 0.14, 宽: q.牌.宽, 底: q.底 })));
  }
  /** 从默认镜头的位置（人站在门前三步）朝匾看过去，四个点里有两个以上被挡就算挡着 */
  private 查挡(匾们: { id: string; x: number; y: number; z: number; 宽: number; 底: number }[]): void {
    this.挡着.clear();
    const 线 = new THREE.Raycaster(), 俯 = THREE.MathUtils.degToRad(CAMERA_PITCH_DEG), 从 = new THREE.Vector3(), 点 = new THREE.Vector3(), 群 = this.app.view.port.group; 群.updateMatrixWorld(true);
    for (const q of 匾们) {
      从.set(q.x, q.底 + 1.2 + Math.sin(俯) * 27, q.z + 3 + Math.cos(俯) * 27); let 挡 = 0;
      for (const f of [-0.4, -0.13, 0.13, 0.4]) { 点.set(q.x + f * q.宽, q.y, q.z); 线.far = 点.distanceTo(从); 线.set(点, 从.clone().sub(点).normalize()); if (线.intersectObject(群, true).some((h) => h.object.visible)) 挡++; }
      if (挡 >= 2) this.挡着.add(q.id);
    }
  }
  /** 入夜后匾上的字自己带一点光，远远能认 */
  更(灯: number): void { for (const m of this.面们) m.emissiveIntensity = 0.05 + 灯 * 0.3; }
  private 拆(): void {
    this.组.removeFromParent();
    const 材 = new Set<THREE.Material>();
    for (const o of this.组.children as THREE.Mesh[]) { o.geometry.dispose(); for (const m of [o.material].flat()) 材.add(m); }
    for (const m of 材) { (m as THREE.MeshLambertMaterial).map?.dispose(); m.dispose(); }
    this.组.clear(); this.面们 = [];
  }
}
