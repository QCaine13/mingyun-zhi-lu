// 海面与河面：引自引擎的 sea/seaWater.ts，去掉迷雾，加上翻白的浪花、云影、热带的浅绿海水、多条船的尾迹。
// 不按格子取色：线条都按屏幕精度收边，拉远了细纹自己淡掉。河画在地面上（见 地面.ts）。
import * as THREE from 'three';
import type { LightState } from '../../render/lighting.ts';
import { DEPTH_MARGIN, type 地料 } from './地.ts';
import { 云处, 云影式 } from './云影.ts';
import { 噪式, 岸式 } from './岸式.ts';

export const 船数 = 8;
/** 风暴：x z 半径 强弱 */
export const 风暴处 = { value: new THREE.Vector4(0, 0, 1, 0) };
/** 扑过来的大浪：浪头中点 x z、往哪边走；多看得清 0..1 */
export const 大浪处 = { value: new THREE.Vector4(0, 0, 1, 0) }, 大浪亮 = { value: 0 };
/** 桅尖蓝火照着的一圈水：x z 半径 多亮 */
export const 火照处 = { value: new THREE.Vector4(0, 0, 1, 0) };

const vertexShader = /* glsl */ `
#include <fog_pars_vertex>
varying vec3 vWorld;
varying vec2 vLocalXZ;
void main() {
  vLocalXZ = position.xz;
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorld = wp.xyz;
  vec4 mvPosition = viewMatrix * wp;
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`;

const fragmentShader = /* glsl */ `
#include <fog_pars_fragment>
uniform float uTime;
uniform sampler2D uDepth;
uniform vec2 uTile;
uniform vec2 uGlobalOrigin;
uniform float uDepthCells;
uniform float uDepthMargin;
uniform vec3 uDeep, uMid, uLight, uFoam, uSunColor, uSunDir;
uniform float uSunI, uGlint, uAmbient;
uniform vec2 uWindTo;
uniform float uWindK;
uniform vec4 uShip[${船数}];
uniform vec2 uShipSize[${船数}];
uniform vec4 uGale, uLang, uHuo;
uniform float uLangK;
varying vec3 vWorld;
varying vec2 vLocalXZ;
${云影式}
${噪式}
${岸式}
float waves(vec2 p, float t, float k) {
  float h = sin(p.y * 1.35 + t * 0.9 + sin(p.x * 0.35 + t * 0.2) * 1.4) * (0.3 + 0.25 * k);
  h += sin(p.y * 2.9 - t * 1.3 + p.x * 0.55) * 0.22;
  h += (nz(p * vec2(0.9, 2.2) + vec2(t * 0.25, -t * 0.15)) - 0.5) * 0.7;
  return h;
}
// 碎沫：几层噪声转着角度叠
float sui(vec2 p) { return nz(p) * 0.45 + nz(mat2(0.8, 0.6, -0.6, 0.8) * p * 2.1 + 7.0) * 0.33 + nz(mat2(0.6, -0.8, 0.8, 0.6) * p * 4.3 + 3.0) * 0.22; }
// 一条细线：离线 d，线半宽 w，按屏幕精度收边
float xian(float d, float w, float px) { return 1.0 - smoothstep(max(0.0, w - px * 0.5), w + px * 0.9, d); }

void main() {
  vec2 pg = vLocalXZ + uGlobalOrigin;
  float px = max(fwidth(vLocalXZ.x), 1e-4); // 一个屏幕像素多宽（地图单位）
  float shore = anTu(vLocalXZ / uTile, pg).x;
  if (shore < -2.5) { gl_FragColor = vec4(vec3(0.42, 0.34, 0.2) * uAmbient * 0.8, 1.0); return; } // 压在陆地底下的
  shore = max(shore, 0.0);
  float gale = 1.0 - smoothstep(uGale.z * 0.45, uGale.z, distance(vWorld.xz, uGale.xy)); gale *= uGale.w;
  float wk = mix(uWindK, 1.0, gale), t = uTime;
  float jin = 1.0 - smoothstep(0.022, 0.06, px); // 离得近才画细纹

  vec2 across = vec2(-uWindTo.y, uWindTo.x), q = vec2(dot(pg, across), dot(pg, -uWindTo)) * 2.2;
  float h = waves(q, t, wk), e = 0.12, hx = waves(q + vec2(e, 0.0), t, wk) - h, hz = waves(q + vec2(0.0, e), t, wk) - h;

  // 水深：一层一层，边上弯弯的、软软的
  float dc = clamp(texture2D(uDepth, (vLocalXZ + uDepthMargin) / uDepthCells).r * 255.0 / 63.0 + (nz(pg * 1.3) - 0.5) * 0.5 + (nz(pg * 4.0) - 0.5) * 0.16, 0.0, 4.0) + 0.5;
  dc = floor(dc) + smoothstep(0.0, 0.34, fract(dc));
  vec3 c0 = mix(uMid, uLight, 0.6) * vec3(0.98, 1.1, 1.02), c1 = mix(uMid, uLight, 0.3) * vec3(1.0, 1.05, 1.02), c3 = mix(uMid, uDeep, 0.6), c4 = uDeep * vec3(0.86, 0.88, 0.97);
  vec3 col = mix(mix(mix(mix(c0, c1, clamp(dc - 1.0, 0.0, 1.0)), uMid, clamp(dc - 2.0, 0.0, 1.0)), c3, clamp(dc - 3.0, 0.0, 1.0)), c4, clamp(dc - 4.0, 0.0, 1.0));
  col = mix(col, mix(uMid, uLight, 0.75), (1.0 - smoothstep(2.0, 11.0, shore)) * 0.6);

  // 涌浪：宽宽的明暗，朝光的坡亮
  float sw = clamp(h * 0.8 + 0.5, 0.0, 1.0) * 3.0; sw = floor(sw) + smoothstep(0.3, 0.7, fract(sw)) - 1.5;
  col *= 1.0 + sw * 0.05 + clamp(hz, -0.3, 0.3) * 0.16;

  // 热带的浅水是绿松石色
  vec3 turq = mix(vec3(0.05, 0.36, 0.40), vec3(0.16, 0.58, 0.55), 1.0 - smoothstep(1.0, 7.0, shore));
  turq *= clamp(dot(uMid, vec3(0.2126, 0.7152, 0.0722)) * 9.0, 0.22, 1.0);
  float uTrop = 1.0 - smoothstep(18.0, 36.0, abs(90.0 - pg.y / 8.0));
  col = mix(col, turq, uTrop * (1.0 - smoothstep(3.0, 16.0, shore + (nz(pg * 3.0) - 0.5) * 5.0)) * 0.72);
  // 岸边透出水底的沙
  col = mix(col, vec3(0.62, 0.52, 0.34) * (0.35 + 0.65 * clamp(uAmbient, 0.0, 1.0)) * clamp(dot(uMid, vec3(0.2126, 0.7152, 0.0722)) * 9.0, 0.2, 1.0), (1.0 - smoothstep(0.0, 2.6, shore)) * 0.36);

  // 水面的细纹：弯弯的亮线，一片有一片没有
  if (jin > 0.01) {
    vec2 r = q * vec2(1.1, 2.9) + vec2(nz(q * 1.3 + t * 0.12), nz(q * 1.3 + 40.0 - t * 0.1)) * 0.85 + vec2(t * 0.1, t * 0.28);
    float a = abs(nz(r) - 0.5), pian = smoothstep(0.42, 0.72, nz(q * 0.42 + vec2(t * 0.05, 7.0)) + 0.16 * wk) * smoothstep(0.46, 0.74, nz(r * vec2(1.9, 0.9) + vec2(19.0, t * 0.15))); // 只留一小段一小段，不绕成圈
    float w = fwidth(a) + 1e-4;
    col = mix(col, uLight * 1.04, (1.0 - smoothstep(0.012, 0.012 + max(0.03, w * 1.5), a)) * pian * jin * (0.2 + 0.2 * wk) * (1.0 - 0.75 * gale)); // 风暴里雨丝和白浪已经够乱
    col *= 1.0 - (1.0 - smoothstep(0.02, 0.09, abs(nz(r + vec2(0.0, 0.55)) - 0.5))) * pian * jin * 0.09;
  }

  // 浪花：一道道弯弯的白浪，生出来、铺开、散掉
  if (shore > 5.0) {
    for (int k = 0; k < 2; k++) {
      float fk = float(k), bi = 1.0 + fk * 0.45;
      vec2 g = vec2(dot(pg, across), dot(pg, uWindTo) - t * (0.10 + 0.05 * fk)) * vec2(0.62, 1.0) * bi + fk * 17.3;
      vec2 id = floor(g); vec2 f = fract(g) - 0.5;
      float rnd = hN(id + 3.0), life = fract(t * (0.10 + 0.05 * rnd) + rnd);
      if (rnd < 0.06 + 0.34 * wk) {
        f -= (vec2(hN(id + 91.0), hN(id + 53.0)) - 0.5) * 0.4;
        float w = 0.08 + 0.17 * smoothstep(0.0, 0.45, life), edge = 1.0 - abs(f.x) / w, sheng = sin(life * 3.1416);
        if (edge > 0.0) {
          float mao = (nz(pg * 13.0 + fk * 9.0) - 0.5) * 0.045, bend = f.y + f.x * f.x * 1.5 + mao, thick = 0.02 * sqrt(edge) * sheng * (0.6 + 0.8 * nz(pg * 7.0 + 3.0));
          float tou = xian(abs(bend), thick, px * bi) * smoothstep(0.0, 0.012, thick);
          float wei = smoothstep(0.0, 0.02, -bend) * (1.0 - smoothstep(0.03, 0.19 * edge * smoothstep(0.1, 0.7, life) + 0.031, -bend)) * smoothstep(0.4 + life * 0.3, 0.75 + life * 0.3, nz(pg * 17.0 + 5.0) * 0.6 + nz(pg * 7.0) * 0.4); // 浪头后面拖着的碎沫
          col *= 1.0 - 0.16 * smoothstep(0.0, 0.02, bend) * (1.0 - smoothstep(thick + 0.02, thick + 0.09, bend)) * edge; // 浪头底下的暗边
          col = mix(col, mix(uLight * 1.1, uFoam * uAmbient, 0.72), max(tou * 0.78, wei * 0.55) * (1.0 - smoothstep(0.75, 1.0, life)));
        }
      }
    }
  }
  col *= yunShade(vWorld.xz);
  col = mix(col, vec3(dot(col, vec3(0.3, 0.5, 0.2))) * vec3(0.5, 0.62, 0.72), gale * 0.7);
  col *= uAmbient + uSunI * max(uSunDir.y, 0.0) * 0.18;

  vec2 nxz = (-hx * across + hz * uWindTo) * 8.5 / e * 0.12;
  vec3 n = normalize(vec3(nxz.x, 1.0, nxz.y)), V = normalize(cameraPosition - vWorld), R = reflect(-V, n);
  float spec = pow(max(dot(R, normalize(uSunDir)), 0.0), 140.0);
  col += uSunColor * smoothstep(0.62, 0.86, spec * (0.5 + 0.7 * nz(pg * 9.0 + t * 1.7))) * uGlint * 0.26 * (0.35 + 0.65 * jin);

  // 船底的影子、船头的浪、船尾拖出的人字浪
  vec2 pw = vWorld.xz;
  for (int i = 0; i < ${船数}; i++) {
    vec2 rel = pw - uShip[i].xy;
    float L = uShipSize[i].x, sp = uShipSize[i].y;
    if (L <= 0.0 || dot(rel, rel) > L * L * 14.0) continue;
    vec2 fw = uShip[i].zw;
    float along = dot(rel, fw), side = dot(rel, vec2(-fw.y, fw.x));
    float hull = pow(along / (L * 0.5), 2.0) + pow(side / (L * 0.17), 2.0);
    col *= 1.0 - 0.34 * (1.0 - smoothstep(0.9, 1.15, hull));
    float lang = 1.34 + 0.22 * sin(t * 2.0 + along * 9.0) + (nz(pg * 14.0 + t) - 0.5) * 0.3;
    col = mix(col, uFoam * uAmbient, smoothstep(0.95, 1.05, hull) * (1.0 - smoothstep(lang - 0.12, lang, hull)) * smoothstep(0.25, 0.5, nz(pg * 16.0 + t)) * 0.8);
    float back = -along - L * 0.3, wl = L * (1.0 + 2.2 * sp);
    if (back > 0.0 && back < wl) {
      float fade = 1.0 - back / wl, arm = abs(abs(side) - back * 0.3 - L * 0.08);
      float a = xian(arm, 0.022 + 0.034 * fade, px) * smoothstep(0.62 - 0.6 * fade, 0.95 - 0.5 * fade, sui(pg * 11.0 - fw * t * 2.0));
      float c = (1.0 - smoothstep(0.35, 1.0, abs(side) / (L * 0.065 + back * 0.055))) * smoothstep(0.55 - 0.4 * fade, 0.95 - 0.4 * fade, sui(pg * 9.0 + fw * t * 1.2));
      col = mix(col, uFoam * uAmbient, max(a * 0.85, c * 0.8) * (0.2 + 0.8 * fade) * (0.4 + 0.6 * sp));
    }
  }

  // 蓝火照亮的水：浪尖亮，浪谷还是黑的
  float huo = uHuo.w * (1.0 - smoothstep(uHuo.z * 0.2, uHuo.z, distance(vWorld.xz, uHuo.xy)));
  if (huo > 0.0) {
    float wen = sui(vec2(q.x * 0.9, q.y * 2.6) + vec2(t * 0.1, t * 0.34)), qi = 0.35 + 0.65 * smoothstep(-0.5, 0.6, h);
    col += huo * (vec3(0.012, 0.045, 0.10) * (0.5 + qi) + vec3(0.07, 0.21, 0.38) * qi * smoothstep(0.58, 0.67, wen) + vec3(0.14, 0.24, 0.30) * qi * smoothstep(0.7, 0.76, wen));
  }

  // 大浪：一堵弯弯的水墙推过来，朝船的那面是黑的，顶上翻着白，背后拖着碎沫
  if (uLangK > 0.01) {
    vec2 rl = vWorld.xz - uLang.xy;
    float si = dot(rl, vec2(-uLang.w, uLang.z)), al = dot(rl, uLang.zw) + si * si * 0.026 + (nz(vec2(si * 0.7, t * 0.5)) - 0.5) * 1.0, k = uLangK * (1.0 - smoothstep(4.5, 9.0, abs(si)));
    if (k > 0.01 && al > -4.0 && al < 2.0) {
      vec3 mo = mix(uFoam * uAmbient, vec3(0.62, 0.84, 1.0) * max(uAmbient, 0.75), min(1.0, huo * 1.4));
      float mian = smoothstep(-0.1, 0.12, al) * (1.0 - smoothstep(0.35, 1.3, al)), ya = (nz(vec2(si * 1.7, t * 0.8)) * 0.6 + nz(vec2(si * 4.6, t * 1.5)) * 0.26 + nz(vec2(si * 13.0, al * 5.0 - t * 2.4)) * 0.2 - 0.42) * 0.62, hou = 0.07 + 0.34 * nz(vec2(si * 1.3 + 30.0, t * 0.5));
      float ding = smoothstep(ya - hou * 1.7, ya - hou * 0.9, al) * (1.0 - smoothstep(ya + 0.02, ya + 0.07 + px, al)), wei = smoothstep(-3.6, -0.5, al) * (1.0 - smoothstep(-0.5, -0.1, al));
      col *= 1.0 - 0.62 * mian * k;
      col = mix(col, uLight * 1.05, wei * 0.3 * k);
      col = mix(col, mo, k * max(ding * (0.5 + 0.5 * smoothstep(0.36, 0.52, nz(vec2(si * 8.0, al * 14.0 + t * 2.0)))), wei * 0.75 * smoothstep(0.55 - 0.1 * al, 0.63 - 0.1 * al, sui(vec2(si * 3.4 + al * 0.6, al * 8.0 + t * 0.9)))));
    }
  }

  // 拍岸：贴着岸一圈白沫，外头还有一道一道推过来的浪
  float pulse = sin(t * 1.6 + pg.x * 1.7 + pg.y * 1.1) * 0.5 + 0.5, bian = max(fwidth(shore), 0.02);
  float kuan = 0.12 + pulse * 0.42, foam1 = 1.0 - smoothstep(kuan, kuan + max(0.3, bian * 1.5), shore + (nz(pg * 12.0 + t * 0.3) - 0.5) * 0.7);
  float tui = shore * 0.24 + t * 0.16 + nz(pg * 1.4) * 0.8, ring = abs(fract(tui) - 0.5);
  float foam2 = (1.0 - smoothstep(0.02, 0.02 + max(0.05, bian * 0.3), ring)) * smoothstep(0.38, 0.6, nz(pg * 5.0 + t * 0.4 + floor(tui))) * (1.0 - smoothstep(4.0, 9.5, shore));
  col = mix(col, uFoam * uAmbient * 0.9, max(foam1 * 0.86, foam2 * 0.6));

  gl_FragColor = vec4(col, 1.0);
  #include <fog_fragment>
}`;

const 月海深 = new THREE.Color('#17364f'), 月海 = new THREE.Color('#2a5876');
export class 海面 {
  readonly sea: THREE.Mesh;
  readonly material: THREE.ShaderMaterial;
  private readonly seaGeo: THREE.BufferGeometry;

  constructor(terrain: { frame: 地料['frame']; 岸图: THREE.Texture; depth: THREE.Texture }) {
    const units = terrain.frame.units;
    const uniforms = THREE.UniformsUtils.merge([
      THREE.UniformsLib.fog,
      {
        uTime: { value: 0 },
        uAnN: { value: (terrain.岸图.image as { width: number }).width },
        uTile: { value: new THREE.Vector2(units, units) },
        uGlobalOrigin: { value: new THREE.Vector2(terrain.frame.cellX0, terrain.frame.cellY0) },
        uDepthCells: { value: units + DEPTH_MARGIN * 2 },
        uDepthMargin: { value: DEPTH_MARGIN },
        uDeep: { value: new THREE.Color() },
        uMid: { value: new THREE.Color() },
        uLight: { value: new THREE.Color() },
        uFoam: { value: new THREE.Color() },
        uSunColor: { value: new THREE.Color() },
        uSunDir: { value: new THREE.Vector3(0, 1, 0) },
        uSunI: { value: 1 },
        uGlint: { value: 1 },
        uAmbient: { value: 1 },
        uWindTo: { value: new THREE.Vector2(0, 1) },
        uWindK: { value: 0.5 },
        uShip: { value: Array.from({ length: 船数 }, () => new THREE.Vector4(-999, -999, 1, 0)) },
        uShipSize: { value: Array.from({ length: 船数 }, () => new THREE.Vector2(0, 0)) },
      },
    ]);
    this.material = new THREE.ShaderMaterial({ vertexShader, fragmentShader, fog: true, uniforms });
    // 这几样不能进上头的 merge：它会复制一份。云和风暴各块共用；贴图的复制品没人回收，开过一块海漏一张
    Object.assign(this.material.uniforms, { uAn: { value: terrain.岸图 }, uDepth: { value: terrain.depth }, uYun: 云处, uGale: 风暴处, uLang: 大浪处, uLangK: 大浪亮, uHuo: 火照处 });
    this.seaGeo = new THREE.PlaneGeometry(units, units);
    this.seaGeo.rotateX(-Math.PI / 2);
    this.seaGeo.translate(units / 2, 0, units / 2);
    this.sea = new THREE.Mesh(this.seaGeo, this.material);
    this.sea.name = 'sea';
  }

  update(
    time: number,
    s: LightState,
    wind: { toX: number; toZ: number; k: number },
    ships: readonly { x: number; z: number; fx: number; fz: number; length: number; speed: number }[],
  ): void {
    const u = this.material.uniforms;
    u.uTime.value = time;
    (u.uDeep.value as THREE.Color).copy(s.waterDeep).lerp(s.waterMid, 0.38);
    (u.uMid.value as THREE.Color).copy(s.waterMid);
    { // 夜里的海也要看得清：往月光蓝里靠
      const 暗 = 1 - THREE.MathUtils.smoothstep(s.waterMid.g, 0.02, 0.1);
      (u.uDeep.value as THREE.Color).lerp(月海深, 暗 * 0.6); (u.uMid.value as THREE.Color).lerp(月海, 暗 * 0.6);
    }
    (u.uLight.value as THREE.Color).copy(s.waterLight);
    (u.uFoam.value as THREE.Color).copy(s.foam);
    (u.uSunColor.value as THREE.Color).copy(s.sun);
    (u.uSunDir.value as THREE.Vector3).copy(s.sunDir);
    u.uSunI.value = s.sunI;
    u.uGlint.value = s.glint;
    u.uAmbient.value = 0.6 + s.hemiI * 0.13;
    (u.uWindTo.value as THREE.Vector2).set(wind.toX, wind.toZ);
    u.uWindK.value = wind.k;
    for (let i = 0; i < 船数; i++) {
      const q = ships[i];
      if (q) (u.uShip.value as THREE.Vector4[])[i].set(q.x, q.z, q.fx, q.fz);
      (u.uShipSize.value as THREE.Vector2[])[i].set(q ? q.length : 0, q ? q.speed : 0);
    }
  }

  dispose(): void {
    this.seaGeo.dispose();
    this.material.dispose();
  }
}

