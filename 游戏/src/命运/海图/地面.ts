// 地面的材质：底色之上再长草、铺沙、划田、流河。细节都在着色器里现画，拉近了还是清楚的，拉远了自己淡掉。
import * as THREE from 'three';
import { rng } from '../../art/pixcore.ts';
import { TILE_UNITS } from '../../sea/coords.ts';
import { 受云影 } from './云影.ts';
import { 噪式, 岸式, 色 } from './岸式.ts';
import { 月补 } from './小影.ts';

/** 铺满地面的细纹理，可以无缝平铺：红 = 草叶，绿 = 沙粒，蓝 = 土块 */
function 细纹(): THREE.DataTexture {
  const n = 256, 草 = new Float32Array(n * n).fill(0.5), 沙 = new Float32Array(n * n).fill(0.5), 土 = new Float32Array(n * n).fill(0.5), g = rng(77), 位 = (x: number, y: number) => ((y % n) + n) % n * n + ((x % n) + n) % n;
  for (let i = 0; i < 1500; i++) { // 一撮一撮的草：根暗、梢亮
    const x = g() * n, y = g() * n, 几 = 3 + Math.floor(g() * 4), 亮 = 0.62 + g() * 0.38;
    for (let k = 0; k < 几; k++) { const 斜 = (k - (几 - 1) / 2) * 0.42 + (g() - 0.5) * 0.3, 高 = 4 + g() * 4, x0 = x + (k - 几 / 2) * 1.3; for (let t = 0; t <= 高; t += 0.5) { const o = 位(Math.round(x0 + 斜 * t), Math.round(y - t)), v = 0.22 + (亮 - 0.22) * (t / 高); 草[o] = 草[o] * 0.25 + v * 0.75; } }
  }
  for (let i = 0; i < 5200; i++) { const o = 位(Math.floor(g() * n), Math.floor(g() * n)); 沙[o] = 0.5 + (g() - 0.5) * 0.9; }
  for (let i = 0; i < 520; i++) { const x = g() * n, y = g() * n, r = 2 + g() * 5, v = (g() - 0.5) * 0.7; for (let b = -8; b <= 8; b++) for (let a = -8; a <= 8; a++) { const d = Math.hypot(a, b * 1.5) / r; if (d < 1) 土[位(Math.floor(x + a), Math.floor(y + b))] += v * (1 - d * d) * 0.6; } }
  const d = new Uint8Array(n * n * 4); for (let i = 0; i < n * n; i++) d.set([草[i], 沙[i], 土[i], 1].map((v) => Math.max(0, Math.min(255, v * 255))), i * 4);
  const t = new THREE.DataTexture(d, n, n); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t;
}
let 纹: THREE.DataTexture | null = null;

export function 地质(底色: THREE.Texture, 岸图: THREE.Texture, 原: { x: number; y: number }, 时钟: { value: number }): THREE.MeshLambertMaterial {
  const m = new THREE.MeshLambertMaterial(); m.name = '海图:地'; m.alphaToCoverage = true;
  const 自 = { uO: { value: new THREE.Vector2(原.x, 原.y) }, uDi: { value: 底色 }, uAn: { value: 岸图 }, uAnN: { value: (岸图.image as { width: number }).width }, uXi: { value: (纹 ??= 细纹()) }, uMoon: 月补, uT: 时钟 };
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, 自);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vL;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvL = position.xz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
uniform float uMoon, uT; uniform vec2 uO; uniform sampler2D uDi, uXi; varying vec2 vL;${噪式}${岸式}`)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += (diffuseColor.rgb + 0.02) * vec3(0.66, 0.74, 0.86) * uMoon * 0.26;') // 月夜的地面也要看得清
      .replace('#include <map_fragment>', `
vec2 g = vL + uO; vec4 an = anTu(vL / ${TILE_UNITS}.0, g);
float px = max(fwidth(vL.x), 1e-4), jin = 1.0 - smoothstep(0.02, 0.055, px), aa = max(fwidth(an.x), 0.02);
if (an.x > aa) discard;
diffuseColor.a = clamp(0.5 - an.x / aa, 0.0, 1.0);
vec4 di = texture2D(uDi, vL / ${TILE_UNITS}.0); vec3 xi = texture2D(uXi, g * 0.25).rgb - 0.5; float n1 = nz(g * 5.0), n2 = nz(g * 1.7 + 50.0);
vec3 c = di.rgb * (1.0 + xi.r * 0.62 * di.a + xi.b * 0.3 + (n2 - 0.5) * 0.12);
// 田：弯弯的田埂，一块一个颜色，里头一垄一垄
float tian = an.z * smoothstep(-4.2, -5.6, an.x); // 田不铺到沙滩上
if (tian > 0.2) {
  // 一大片一个朝向，片与片之间是树篱、水渠；行有宽窄，块有长短，免得像砖墙
  vec2 nq = vec2(nz(g * 0.9), nz(g * 0.9 + 31.0)) - 0.5, pq = g / vec2(4.6, 3.4) + nq * 0.35, pi2 = floor(pq), pf = abs(fract(pq) - 0.5); float ph = hN(pi2 + 5.0), jiao = (ph - 0.5) * 1.5, pe = (0.5 - max(pf.x, pf.y)) * 3.6;
  vec2 w = mat2(cos(jiao), sin(jiao), -sin(jiao), cos(jiao)) * (g + nq * 0.75) + ph * 40.0; float gao = 0.36 + 0.2 * hN(pi2 + 77.0), hang = floor(w.y / gao), kuan = 0.5 + 0.75 * hN(vec2(hang, 13.0 + ph * 50.0)), u = w.x + hN(vec2(hang, 3.0)) * 0.9, lie = floor(u / kuan);
  vec2 ce = vec2(u - lie * kuan, w.y - hang * gao); float e = min(min(min(ce.x, kuan - ce.x), min(ce.y, gao - ce.y)), max(0.0, pe - 0.02)), r1 = hN(vec2(lie, hang) + 7.0), r2 = hN(vec2(hang, lie) + 19.0), shui = step(0.5, an.w) * step(r1, 0.3);
  vec3 f = an.w > 0.5 ? (r1 < 0.3 ? ${色('#5f9d96')} : r1 < 0.66 ? ${色('#7fb04a')} : r1 < 0.86 ? ${色('#9cbd55')} : ${色('#c6bb5c')}) : (r1 < 0.34 ? ${色('#d0b955')} : r1 < 0.6 ? ${色('#a9b957')} : r1 < 0.82 ? ${色('#86a64a')} : ${色('#a98452')});
  float d = r2 < 0.5 ? ce.x : ce.y, lg = 1.0 - smoothstep(0.012, 0.03, px); f *= 1.0 + sin(d * 6.2832 * 17.0) * 0.12 * lg * (1.0 - shui * 0.5) + xi.r * 0.2;
  f += shui * 0.1 * smoothstep(0.55, 0.8, nz(g * vec2(3.0, 9.0) + uT * 0.12)); // 水田映着天光
  float geng = 1.0 - smoothstep(0.014 + 0.012 * n1, 0.03 + px * 1.5, e); f = mix(f, di.rgb * 0.62, geng * 0.85); f *= 1.0 - 0.2 * smoothstep(0.05, 0.02, ce.y) * (1.0 - geng);
  c = mix(c, f, smoothstep(0.46, 0.54, tian + (n1 - 0.5) * 0.14) * step(r2, 0.9));
}
// 沙滩：外头湿、里头干，草边不齐
float sha = di.a * smoothstep(-3.6, -2.5, an.x + (n1 - 0.5) * 2.2 + (nz(g * 14.0) - 0.5) * 0.8);
c = mix(c, c * 0.72, di.a * smoothstep(-4.6, -3.2, an.x + (n1 - 0.5) * 2.2) * (1.0 - sha));
vec3 sa = mix(${色('#e9d3a2')}, ${色('#c9a977')}, smoothstep(-1.7, -0.5, an.x)) * (1.0 + xi.g * 0.3 * jin + (n2 - 0.5) * 0.16);
sa *= 1.0 - 0.52 * min(1.0, uMoon * 0.5); // 月夜的沙滩别白得发光
c = mix(c, sa, sha);
c = mix(c, vec3(0.62, 0.78, 0.86), (1.0 - di.a) * smoothstep(-1.4, -0.2, an.x) * 0.7); // 冰岸：一道蓝边
// 河与湖
if (an.y < 2.4) {
  c = mix(c, mix(${色('#8f7a4e')}, c, 0.35), (1.0 - smoothstep(0.3, 1.5, an.y + (n1 - 0.5) * 0.8)) * 0.8);
  float r = smoothstep(0.12, -0.12, an.y); vec3 he = mix(${色('#4fa3ad')}, ${色('#2f7f98')}, smoothstep(-0.2, -1.6, an.y)) * (1.0 + (nz(g * vec2(9.0, 16.0) + uT * 0.25) - 0.5) * 0.24 * jin);
  he = mix(he, ${色('#1d5a70')}, smoothstep(-0.55, -0.1, an.y) * 0.5); c = mix(c, he, r);
}
diffuseColor.rgb = mix(vec3(dot(c, vec3(0.3, 0.55, 0.15))), c, 0.9) * vec3(1.08, 1.0, 0.98);`);
  };
  受云影(m);
  return m;
}
