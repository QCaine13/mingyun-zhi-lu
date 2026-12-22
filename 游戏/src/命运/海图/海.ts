// 海面与河面：引自引擎的 sea/seaWater.ts，去掉迷雾，加上翻白的浪花、云影、热带的浅绿海水、多条船的尾迹。
import * as THREE from 'three';
import type { LightState } from '../../render/lighting.ts';
import { FINE_PER_UNIT } from '../../sea/coords.ts';
import { DEPTH_MARGIN, type 地料 } from './地.ts';
import { 云处, 云影式 } from './云影.ts';

export const 船数 = 8;
/** 风暴：x z 半径 强弱 */
export const 风暴处 = { value: new THREE.Vector4(0, 0, 1, 0) };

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
uniform sampler2D uShore;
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
uniform float uTrop;
uniform vec4 uGale;
uniform float uRiver;
varying vec3 vWorld;
varying vec2 vLocalXZ;
${云影式}
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float vnoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
float waves(vec2 p, float t, float k) {
  float h = sin(p.y * 1.35 + t * 0.9 + sin(p.x * 0.35 + t * 0.2) * 1.4) * (0.3 + 0.25 * k);
  h += sin(p.y * 2.9 - t * 1.3 + p.x * 0.55) * 0.22;
  h += (vnoise(p * vec2(0.9, 2.2) + vec2(t * 0.25, -t * 0.15)) - 0.5) * 0.7;
  return h;
}
float bayer4(vec2 c) {
  vec2 m = mod(floor(c), 4.0);
  float b = m.x + m.y * 4.0;
  return (b < 0.5 ? 0.0 : b < 1.5 ? 8.0 : b < 2.5 ? 2.0 : b < 3.5 ? 10.0 : b < 4.5 ? 12.0 : b < 5.5 ? 4.0 : b < 6.5 ? 14.0 : b < 7.5 ? 6.0
        : b < 8.5 ? 3.0 : b < 9.5 ? 11.0 : b < 10.5 ? 1.0 : b < 11.5 ? 9.0 : b < 12.5 ? 15.0 : b < 13.5 ? 7.0 : b < 14.5 ? 13.0 : 5.0) / 16.0 + 1.0 / 32.0;
}

void main() {
  float gale = 1.0 - smoothstep(uGale.z * 0.45, uGale.z, distance(vWorld.xz, uGale.xy)); gale *= uGale.w;
  float wk = mix(uWindK, 1.0, gale);
  float T = ${FINE_PER_UNIT}.0;
  vec2 cellLocal = floor(vLocalXZ * T);
  vec2 pLocal = (cellLocal + 0.5) / T;
  vec2 cellGlobal = floor((vLocalXZ + uGlobalOrigin) * T);
  vec2 pGlobal = pLocal + uGlobalOrigin;
  float t = uTime;

  vec2 across = vec2(-uWindTo.y, uWindTo.x);
  vec2 q = vec2(dot(pGlobal, across), dot(pGlobal, -uWindTo)) * 2.2;
  float h = waves(q, t, wk);
  float e = 2.2 / T;
  float hx = waves(q + vec2(e, 0.0), t, wk) - h;
  float hz = waves(q + vec2(0.0, e), t, wk) - h;

  vec2 suv = pLocal / uTile;
  float shore = 32.0;
  float river = uRiver;
  if (all(greaterThanEqual(suv, vec2(0.0))) && all(lessThan(suv, vec2(1.0)))) {
    vec4 s = texture2D(uShore, suv);
    shore = s.r * 255.0 / 8.0;
    river = max(river, step(0.5, s.g));
  }
  vec2 duv = (pLocal + uDepthMargin) / uDepthCells;
  float dc = texture2D(uDepth, duv).r * 255.0 / 63.0;
  dc = clamp(dc + (bayer4(cellGlobal) - 0.5) * 0.55, 0.0, 4.0);
  float band5 = floor(dc + 0.5);

  vec3 base = band5 < 0.5 ? mix(uMid, uLight, 0.6) * vec3(0.98, 1.1, 1.02)
            : band5 < 1.5 ? mix(uMid, uLight, 0.3) * vec3(1.0, 1.05, 1.02)
            : band5 < 2.5 ? uMid
            : band5 < 3.5 ? mix(uMid, uDeep, 0.6)
            : uDeep * vec3(0.86, 0.88, 0.97);
  float shallow = (1.0 - smoothstep(2.0, 10.0, shore)) * (1.0 - river);
  base = mix(base, mix(uMid, uLight, 0.75), shallow * 0.6);

  float sw = floor(clamp(h * 0.8 + 0.5, 0.0, 0.999) * 3.0) - 1.0;
  vec3 col = base * (1.0 + sw * 0.075);
  if (river > 0.5) col = mix(uMid, uLight, 0.35);
  float crest = step(0.9 - 0.1 * wk, fract(h * 1.6 + q.y * 0.12 - t * 0.05)) * step(0.1, hz);
  col = mix(col, uLight * 1.05, crest * (0.45 + 0.4 * wk) * (1.0 - river));

  // 热带的浅水是绿松石色
  vec3 turq = mix(vec3(0.05, 0.36, 0.40), vec3(0.16, 0.58, 0.55), 1.0 - smoothstep(1.0, 7.0, shore));
  turq *= clamp(dot(uMid, vec3(0.2126, 0.7152, 0.0722)) * 9.0, 0.22, 1.0);
  col = mix(col, turq, uTrop * (1.0 - smoothstep(4.0, 15.0, shore + (bayer4(cellGlobal) - 0.5) * 5.0)) * 0.72 * (1.0 - river));

  // 浪花：一道道弯弯的白浪，生出来、铺开、散掉
  if (river < 0.5 && shore > 5.0) {
    for (int k = 0; k < 2; k++) {
      float fk = float(k);
      vec2 g = vec2(dot(pGlobal, across), dot(pGlobal, uWindTo) - t * (0.10 + 0.05 * fk)) * vec2(0.62, 1.0) * (1.0 + fk * 0.45) + fk * 17.3;
      vec2 id = floor(g); vec2 f = fract(g) - 0.5;
      float rnd = hash(id + 3.7), life = fract(t * (0.10 + 0.05 * rnd) + rnd);
      if (rnd < 0.1 + 0.42 * wk) {
        f -= (vec2(hash(id + 9.1), hash(id + 5.3)) - 0.5) * 0.4;
        float w = 0.08 + 0.17 * smoothstep(0.0, 0.45, life);
        float bend = f.y + f.x * f.x * 2.6;                       // 弯的浪头
        float edge = 1.0 - abs(f.x) / w;
        float thick = (0.055 * edge) * sin(life * 3.1416);
        float br = bayer4(cellGlobal);
        if (edge > 0.0 && abs(bend) < thick) col = mix(col, uFoam * uAmbient * 0.86, step(life, 0.55 + br * 0.45) * 0.9);
        else if (edge > 0.0 && bend < 0.0 && bend > -0.17 * edge * smoothstep(0.1, 0.7, life)) col = mix(col, uFoam * uAmbient, step(0.72 + life * 0.25, br) * 0.6);
        else if (edge > 0.1 && bend > 0.0 && bend < thick + 0.05) col *= 0.86; // 浪头底下的暗边
      }
    }
  }
  col *= yunShade(vWorld.xz);
  col = mix(col, vec3(dot(col, vec3(0.3, 0.5, 0.2))) * vec3(0.5, 0.62, 0.72), gale * 0.7);

  col *= uAmbient + uSunI * max(uSunDir.y, 0.0) * 0.18;

  vec2 nxz = -hx * 7.0 * across + hz * 7.0 * uWindTo;
  vec3 n = normalize(vec3(nxz.x, 1.0, nxz.y));
  vec3 V = normalize(cameraPosition - vWorld);
  vec3 R = reflect(-V, n);
  float spec = pow(max(dot(R, normalize(uSunDir)), 0.0), 140.0);
  float sparkle = step(0.72, spec * (0.6 + vnoise(pGlobal * 3.0 + t * 1.7)));
  col += uSunColor * sparkle * uGlint * 0.3 * (1.0 - river);

  // 船底的影子、船头的浪、船尾拖出的人字浪
  if (uRiver < 0.5) {
    vec2 pw = (floor(vWorld.xz * T * 2.0) + 0.5) / (T * 2.0);
    for (int i = 0; i < ${船数}; i++) {
      vec2 rel = pw - uShip[i].xy;
      float L = uShipSize[i].x, sp = uShipSize[i].y;
      if (L <= 0.0 || dot(rel, rel) > L * L * 14.0) continue;
      vec2 fw = uShip[i].zw;
      float along = dot(rel, fw), side = dot(rel, vec2(-fw.y, fw.x));
      float hull = pow(along / (L * 0.5), 2.0) + pow(side / (L * 0.17), 2.0);
      col *= 1.0 - 0.34 * step(hull, 1.0);
      col = mix(col, uFoam * uAmbient, step(1.0, hull) * step(hull, 1.35 + 0.25 * sin(t * 2.0 + along * 9.0)) * step(0.35, vnoise(pGlobal * 11.0 + t)) * 0.8);
      float back = -along - L * 0.3, wl = L * (1.0 + 2.2 * sp);
      if (back > 0.0 && back < wl) {
        float fade = 1.0 - back / wl;
        float arm = abs(abs(side) - back * 0.3 - L * 0.08);
        float a = step(arm, 0.03 + 0.035 * fade) * step(0.62 - 0.4 * fade, vnoise(pGlobal * 9.0 - fw * t * 2.0));
        float c = step(abs(side), L * 0.05 + back * 0.05) * step(0.62 - 0.35 * fade, vnoise(pGlobal * 8.0 + fw * t * 1.5));
        col = mix(col, uFoam * uAmbient, max(a, c * 0.75) * (0.35 + 0.65 * fade) * (0.4 + 0.6 * sp));
      }
    }
  }

  float pulse = sin(t * 1.6 + pGlobal.x * 1.7 + pGlobal.y * 1.1) * 0.5 + 0.5;
  float foam1 = step(shore, 1.2 + pulse * 1.0);
  float ring = abs(shore - (3.5 + pulse * 2.0));
  float foam2 = step(ring, 0.6) * step(0.45, vnoise(pGlobal * 4.0 + t * 0.6));
  col = mix(col, uFoam * uAmbient * 0.85, max(foam1, foam2 * 0.7) * (1.0 - river));

  gl_FragColor = vec4(col, 1.0);
  #include <fog_fragment>
}`;

const 月海深 = new THREE.Color('#143566'), 月海 = new THREE.Color('#1f4d84');
export class 海面 {
  readonly sea: THREE.Mesh;
  readonly river: THREE.Mesh;
  readonly material: THREE.ShaderMaterial;
  readonly riverMaterial: THREE.ShaderMaterial;
  private readonly seaGeo: THREE.BufferGeometry;

  constructor(terrain: { frame: 地料['frame']; shore: THREE.Texture; depth: THREE.Texture; river: THREE.BufferGeometry }, 热: number) {
    const units = terrain.frame.units;
    const uniforms = THREE.UniformsUtils.merge([
      THREE.UniformsLib.fog,
      {
        uTime: { value: 0 },
        uShore: { value: terrain.shore },
        uDepth: { value: terrain.depth },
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
        uTrop: { value: 热 },
        uGale: 风暴处,
        uRiver: { value: 0 },
      },
    ]);
    this.material = new THREE.ShaderMaterial({ vertexShader, fragmentShader, fog: true, uniforms });
    this.riverMaterial = new THREE.ShaderMaterial({
      vertexShader,
      fragmentShader,
      fog: true,
      uniforms: { ...uniforms, uRiver: { value: 1 } },
    });
    for (const m of [this.material, this.riverMaterial]) m.uniforms.uYun = 云处;
    this.seaGeo = new THREE.PlaneGeometry(units, units);
    this.seaGeo.rotateX(-Math.PI / 2);
    this.seaGeo.translate(units / 2, 0, units / 2);
    this.sea = new THREE.Mesh(this.seaGeo, this.material);
    this.sea.name = 'sea';
    this.river = new THREE.Mesh(terrain.river, this.riverMaterial);
    this.river.name = 'rivers';
    this.river.receiveShadow = false;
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
    this.riverMaterial.dispose();
  }
}

