// Animated layer (G3): vertex animation of merged kit geometry (see the ANIMATED PARTS notes in
// src/port/kit.ts). One shader patch for the main (Lambert), sun-shadow (depth) and lantern-shadow
// (distance) programs of animated meshes, so a part and its shadows move together. Everything is a
// pure function of the shared uniforms uSimTime / uWind and the per-vertex attributes: same simTime,
// same pose. The patch composes with the occlusion cut-away patch on the main material.
import * as THREE from 'three';

export interface AnimUniforms {
  /** simulation clock (seconds), from PortView.simTime */
  uSimTime: { value: number };
  /** wind: x, z = unit direction on the ground (where it blows to), y unused, w: strength 0..1 */
  uWind: { value: THREE.Vector4 };
}

/** Default wind: a moderate breeze from the sea (blowing north-east). */
export const DEFAULT_WIND = { dirX: 0.6, dirZ: -0.8, strength: 0.5 };

export function createAnimUniforms(): AnimUniforms {
  return { uSimTime: { value: 0 }, uWind: { value: new THREE.Vector4(DEFAULT_WIND.dirX, 0, DEFAULT_WIND.dirZ, DEFAULT_WIND.strength) } };
}

/** Set the wind (direction normalised on the ground, strength clamped to 0..1). */
export function setWindUniform(u: AnimUniforms, w: { dirX: number; dirZ: number; strength: number }): void {
  const l = Math.hypot(w.dirX, w.dirZ) || 1;
  u.uWind.value.set(w.dirX / l, 0, w.dirZ / l, Math.min(1, Math.max(0, w.strength)));
}

const pars = /* glsl */ `
attribute vec3 animPivot;
attribute vec3 animAxis;
attribute vec4 animParams; // code (+16 follows wind), amplitude or max angle, frequency, phase
attribute float animWeight;
uniform float uSimTime;
uniform vec4 uWind;
vec3 animRot(vec3 v, vec3 k, float a) {
  float c = cos(a), s = sin(a);
  return v * c + cross(k, v) * s + k * dot(k, v) * (1.0 - c);
}
float animKind() { return animParams.x > 15.5 ? animParams.x - 16.0 : animParams.x; }
float animStrength() { return animParams.x > 15.5 ? 0.35 + 0.65 * uWind.w : 1.0; }
float animPhase() { return animParams.w - (animParams.x > 15.5 ? dot(animPivot.xz, uWind.xz) * 0.6 : 0.0); }
// rotation angle of sway / rotate parts (0 for the others)
float animAngle() {
  float k = animKind();
  float w2 = 6.2831853 * animParams.z;
  float ph = animPhase();
  if (k > 0.5 && k < 1.5) return animParams.y * animStrength() * animWeight * (sin(w2 * uSimTime + ph) + 0.3 * sin(w2 * 2.17 * uSimTime + ph * 1.3)) / 1.3;
  if (k > 2.5 && k < 3.5) return w2 * uSimTime + ph;
  return 0.0;
}
vec3 animPosition(vec3 p) {
  float k = animKind();
  if (k < 0.5) return p;
  float w2 = 6.2831853 * animParams.z;
  float ph = animPhase();
  if (k < 1.5 || (k > 2.5 && k < 3.5)) return animPivot + animRot(p - animPivot, animAxis, animAngle());
  if (k < 2.5) return p + animAxis * animParams.y * animStrength() * animWeight * sin(w2 * uSimTime + ph - animWeight * 4.5);
  if (k < 4.5) return p + animAxis * animParams.y * animStrength() * animWeight * sin(w2 * uSimTime + ph);
  return p;
}
vec3 animNormal(vec3 n) {
  float k = animKind();
  if ((k > 0.5 && k < 1.5) || (k > 2.5 && k < 3.5)) return animRot(n, animAxis, animAngle());
  return n;
}
`;

// flipbook: shift the map UVs to frame floor(simTime * fps + phase) of a horizontal strip
// (the emissive / alpha maps step with the colour map: a flame's glow follows its frame)
const uvMain = /* glsl */ `
float animFrameShift = (animKind() > 4.5 && animKind() < 5.5) ? floor(mod(uSimTime * animParams.z + animParams.w, animParams.y)) / animParams.y : 0.0;
#ifdef USE_MAP
vMapUv.x += animFrameShift;
#endif
#ifdef USE_EMISSIVEMAP
vEmissiveMapUv.x += animFrameShift;
#endif
#ifdef USE_ALPHAMAP
vAlphaMapUv.x += animFrameShift;
#endif
`;

/** Program cache key part of every animated program (bump when the GLSL changes). */
export const ANIM_KEY = 'anim-v2';

function patch(shader: THREE.WebGLProgramParametersWithUniforms, u: AnimUniforms, withNormal: boolean): void {
  Object.assign(shader.uniforms, u);
  let vs = shader.vertexShader.replace('#include <common>', `#include <common>\n${pars}`);
  if (withNormal) vs = vs.replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nobjectNormal = animNormal(objectNormal);');
  vs = vs.replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed = animPosition(transformed);');
  vs = vs.replace('#include <uv_vertex>', `#include <uv_vertex>\n${uvMain}`);
  shader.vertexShader = vs;
}

/** Adds vertex animation to a (possibly already patched) main material. */
export function applyAnimation(mat: THREE.Material, u: AnimUniforms): void {
  const prev = mat.onBeforeCompile;
  const prevKey = mat.customProgramCacheKey.bind(mat);
  mat.onBeforeCompile = (shader, renderer) => {
    prev.call(mat, shader, renderer);
    patch(shader, u, true);
  };
  mat.customProgramCacheKey = () => `${prevKey()}|${ANIM_KEY}`;
}

/**
 * Shadow materials for an animated mesh: the sun's depth material and the lanterns' distance
 * material, displaced like the main program. three copies map / alphaTest from the main material
 * onto custom shadow materials at render time (WebGLShadowMap.getDepthMaterial), so cut-outs keep
 * their alpha in the shadow too.
 */
export function animatedShadowMaterials(main: THREE.Material & { map?: THREE.Texture | null; alphaTest: number }, u: AnimUniforms): { depth: THREE.MeshDepthMaterial; distance: THREE.MeshDistanceMaterial } {
  const depth = new THREE.MeshDepthMaterial({ map: main.map ?? null, alphaTest: main.alphaTest, side: THREE.DoubleSide });
  const distance = new THREE.MeshDistanceMaterial({ map: main.map ?? null, alphaTest: main.alphaTest, side: THREE.DoubleSide });
  for (const m of [depth, distance]) {
    m.onBeforeCompile = (shader) => patch(shader, u, false);
    m.customProgramCacheKey = () => ANIM_KEY;
  }
  return { depth, distance };
}
