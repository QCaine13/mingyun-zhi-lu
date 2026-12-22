// 云的影子：云在哪，海面和地上就暗到哪。所有材质共用一份云的位置。
import * as THREE from 'three';

export const 云数 = 10;
/** x z 半径 浓淡 */
export const 云处 = { value: Array.from({ length: 云数 }, () => new THREE.Vector4(-9999, 0, 1, 0)) };
export const 云影式 = /* glsl */ `
uniform vec4 uYun[${云数}];
float yunHash(vec2 p) { return fract(sin(dot(p, vec2(41.7, 289.3))) * 23758.5453); }
float yunShade(vec2 p) {
  vec2 g = floor(p * 15.0) / 15.0; float s = 0.0;
  for (int i = 0; i < ${云数}; i++) {
    vec2 d = (g - uYun[i].xy) / vec2(uYun[i].z, uYun[i].z * 0.52);
    float a = atan(d.y, d.x);
    float e = 1.0 - length(d) * (1.0 + 0.09 * sin(a * 5.0 + uYun[i].z * 9.0) + 0.06 * sin(a * 9.0));
    s = max(s, step(0.0, e + (yunHash(floor(p * 15.0)) - 0.5) * 0.09) * uYun[i].w);
  }
  return 1.0 - s;
}`;
export function 受云影(m: THREE.Material): void {
  const 前 = m.onBeforeCompile;
  m.onBeforeCompile = (s, r) => {
    前.call(m, s, r);
    s.uniforms.uYun = 云处;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vYunP;').replace('#include <begin_vertex>', `#include <begin_vertex>
#ifdef USE_INSTANCING
  vYunP = (modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xz + position.xz * 0.5;
#else
  vYunP = (modelMatrix * vec4(position, 1.0)).xz;
#endif`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec2 vYunP;${云影式}`).replace('#include <opaque_fragment>', 'outgoingLight *= yunShade(vYunP);\n#include <opaque_fragment>');
  };
  const 名 = m.name;
  m.customProgramCacheKey = () => `海图云影:${名}`;
}
