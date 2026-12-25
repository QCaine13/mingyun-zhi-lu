// 地面和海面共用的着色器零件：噪声、岸线、不发碎的贴图取色。岸线两边都用同一条，浪花才贴得住沙滩。
import * as THREE from 'three';

/** 整数散列的噪声：坐标再大也不出条纹 */
export const 噪式 = /* glsl */ `
float hN(vec2 p) { ivec2 q = ivec2(floor(p)) + 100000; uint h = uint(q.x) * 374761393u + uint(q.y) * 668265263u; h = (h ^ (h >> 13u)) * 1274126177u; return float((h ^ (h >> 16u)) & 65535u) / 65535.0; }
float nz(vec2 p) { vec2 i = floor(p), f = p - i; f = f * f * (3.0 - 2.0 * f); return mix(mix(hN(i), hN(i + vec2(1.0, 0.0)), f.x), mix(hN(i + vec2(0.0, 1.0)), hN(i + vec2(1.0, 1.0)), f.x), f.y); }`;
/** 岸图取样（三次样条，岸线是弯的不是折的）。返回：离海岸、离河岸（细像素）、田、水田 */
export const 岸式 = /* glsl */ `
uniform sampler2D uAn; uniform float uAnN;
vec4 anTu(vec2 uv, vec2 g) {
  if (uAnN < 2.0) return vec4(32.0, 4.0, 0.0, 0.0);
  vec2 p = uv * uAnN - 0.5, i = floor(p), f = p - i, q = 1.0 - f, w0 = q * q * q / 6.0, w3 = f * f * f / 6.0, w1 = 2.0 / 3.0 - f * f * (1.0 - 0.5 * f), w2 = 1.0 - w0 - w1 - w3, a = w0 + w1, b = w2 + w3;
  vec2 u0 = (i - 0.5 + w1 / a) / uAnN, u1 = (i + 1.5 + w3 / b) / uAnN;
  vec4 m = (texture2D(uAn, u0) * a.x + texture2D(uAn, vec2(u1.x, u0.y)) * b.x) * a.y + (texture2D(uAn, vec2(u0.x, u1.y)) * a.x + texture2D(uAn, u1) * b.x) * b.y;
  float cu = (nz(g * 4.3) - 0.5) * 1.0 + (nz(g * 11.0) - 0.5) * 0.55; // 岸线自己的小弯小角
  return vec4(m.r * 40.0 - 8.0 + cu, m.g * 8.0 - 4.0 + cu * 0.5, m.b, m.a);
}`;
/** 像素图放大时边缘干净、缩小时用小图，怎么缩放都不闪不碎。替掉 <map_fragment> */
export const 净取 = /* glsl */ `
{ vec2 tz = vec2(textureSize(map, 0)), tp = vMapUv * tz, fw = max(fwidth(tp), vec2(1e-4)), sm = floor(tp + 0.5);
  diffuseColor *= textureGrad(map, (sm + clamp((tp - sm) / fw, -0.5, 0.5)) / tz, dFdx(vMapUv) * 0.75, dFdy(vMapUv) * 0.75); }`;
/** 十六进制颜色 → 着色器里的线性颜色 */
export const 色 = (h: string): string => { const c = new THREE.Color(h); return `vec3(${c.r.toFixed(4)}, ${c.g.toFixed(4)}, ${c.b.toFixed(4)})`; };
