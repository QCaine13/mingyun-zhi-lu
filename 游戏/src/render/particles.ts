// Particle pool (G3): chimney smoke, steam, sparks. One pool per port, one draw call: every particle
// is an instance of a camera-facing square whose position, size and opacity are computed in the
// vertex shader from its emitter, its index and the shared simulation clock / wind - no per-particle
// CPU work, and the same simTime always gives the same picture. Opacity is an ordered (screen-space
// Bayer) dither, so particles stay opaque in the depth buffer (correct depth of field / bloom order)
// and read as pixel art. Particles never cast or receive shadows.
import * as THREE from 'three';
import type { AnimUniforms } from './animation';

export type EmitterKind = 'smoke' | 'steam' | 'sparks';

export interface EmitterSpec {
  at: readonly [number, number, number];
  kind: EmitterKind;
  /** particles per second */
  rate: number;
}

/** Most particles alive in one port. */
export const PARTICLE_CAP = 2000;

/** Per kind: lifetime (s), rise speed, size at birth / death (world units), drift with the wind, colour. */
const KINDS: Record<EmitterKind, { code: number; life: number; rise: number; size0: number; size1: number; drift: number; color: [number, number, number]; glow: number }> = {
  smoke: { code: 0, life: 5, rise: 0.55, size0: 0.125, size1: 0.38, drift: 0.45, color: [0.55, 0.53, 0.52], glow: 0 },
  steam: { code: 1, life: 2.4, rise: 0.8, size0: 0.1, size1: 0.35, drift: 0.3, color: [0.92, 0.93, 0.95], glow: 0 },
  sparks: { code: 2, life: 1.1, rise: 1.6, size0: 0.0625, size1: 0.0625, drift: 0.15, color: [1.0, 0.62, 0.22], glow: 4 },
};

const vertexShader = /* glsl */ `
#include <fog_pars_vertex>
attribute vec3 iEmitter;   // emitter position
attribute vec4 iParticle;  // kind, life, birth offset (s), seed (0..1)
attribute vec4 iShape;     // rise, size0, size1, drift
uniform float uSimTime;
uniform vec4 uWind;
uniform float uAmount;     // smoke / steam density (time of day), 0..1
varying float vAlpha;
varying float vKind;
float h1(float n) { return fract(sin(n * 91.3458) * 47453.5453); }
void main() {
  float life = iParticle.y;
  float t = uSimTime + iParticle.z;
  float age = mod(t, life);
  float cycle = floor(t / life);
  float u = age / life;
  float seed = iParticle.w + cycle * 0.618;
  vec3 jitter = vec3(h1(seed * 7.1) - 0.5, 0.0, h1(seed * 3.7) - 0.5);
  vec3 wind = vec3(uWind.x, 0.0, uWind.z) * (0.3 + uWind.w);
  vec3 p = iEmitter + jitter * (0.12 + 0.5 * u * iShape.w);
  if (iParticle.x > 1.5) {
    // sparks: thrown up and outwards, then falling
    p += vec3(jitter.x, 0.0, jitter.z) * age * 1.6 + vec3(0.0, iShape.x * age - 2.2 * age * age, 0.0);
  } else {
    p += vec3(0.0, iShape.x * age, 0.0) + wind * iShape.w * age * age * 0.25;
  }
  float size = mix(iShape.y, iShape.z, u);
  // beyond the focus distance (depth of field blurs it there) smoke / steam get smaller and sparser,
  // so a far chimney reads as a thin pixel trail instead of a soft blotch
  float far = iParticle.x > 1.5 ? 0.0 : smoothstep(26.0, 50.0, -(viewMatrix * vec4(p, 1.0)).z);
  size *= 1.0 - 0.4 * far;
  size = max(1.0, floor(size * 16.0 + 0.5)) / 16.0; // whole texels of the art (16 per unit)
  // camera-facing square
  vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
  vec3 up = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
  vec3 wp = p + (right * position.x + up * position.y) * size;
  vec4 mvPosition = viewMatrix * vec4(wp, 1.0);
  gl_Position = projectionMatrix * mvPosition;
  float density = iParticle.x > 1.5 ? 1.0 : uAmount;
  // only a share of the particles is alive at low density (stable choice per particle)
  float alive = step(h1(iParticle.w * 13.0 + 0.5), density);
  vAlpha = alive * (iParticle.x > 1.5 ? 1.0 - u : (1.0 - u) * smoothstep(0.0, 0.12, u) * 0.85 * (1.0 - 0.5 * far));
  vKind = iParticle.x;
  #include <fog_vertex>
}`;

const fragmentShader = /* glsl */ `
#include <fog_pars_fragment>
uniform vec3 uSmoke;
uniform vec3 uSteam;
uniform vec3 uSpark;
varying float vAlpha;
varying float vKind;
float bayer4(vec2 c) {
  ivec2 p = ivec2(mod(c, 4.0));
  int i = p.x + p.y * 4;
  float m[16] = float[16](0., 8., 2., 10., 12., 4., 14., 6., 3., 11., 1., 9., 15., 7., 13., 5.);
  return (m[i] + 0.5) / 16.0;
}
void main() {
  // pixel-art opacity: ordered dither in 2x2-pixel cells
  if (bayer4(floor(gl_FragCoord.xy / 2.0)) >= vAlpha) discard;
  gl_FragColor = vec4(vKind > 1.5 ? uSpark : vKind > 0.5 ? uSteam : uSmoke, 1.0);
  #include <fog_fragment>
}`;

export class ParticlePool {
  readonly mesh: THREE.Mesh;
  readonly material: THREE.ShaderMaterial;
  /** particles in the pool */
  readonly count: number;

  constructor(emitters: readonly EmitterSpec[], anim: AnimUniforms) {
    // order-independent: emitters sorted by position, so the pool does not depend on build order
    const list = [...emitters].sort((a, b) => a.at[0] - b.at[0] || a.at[2] - b.at[2] || a.at[1] - b.at[1]);
    const per = list.map((e) => Math.max(1, Math.round(e.rate * KINDS[e.kind].life)));
    const total = per.reduce((a, b) => a + b, 0);
    const scale = total > PARTICLE_CAP ? PARTICLE_CAP / total : 1;
    const em: number[] = [];
    const pa: number[] = [];
    const sh: number[] = [];
    list.forEach((e, k) => {
      const K = KINDS[e.kind];
      const n = Math.max(1, Math.floor(per[k] * scale));
      const base = Math.abs(Math.sin(e.at[0] * 12.9898 + e.at[1] * 4.1414 + e.at[2] * 78.233) * 43758.5453) % 1;
      for (let i = 0; i < n; i++) {
        em.push(e.at[0], e.at[1], e.at[2]);
        // births spread evenly over the lifetime, the start offset seeded by the emitter position
        pa.push(K.code, K.life, ((i / n + base) % 1) * K.life, (base + i * 0.7548776662) % 1);
        sh.push(K.rise, K.size0, K.size1, K.drift);
      }
    });
    this.count = em.length / 3;
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0], 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    g.setAttribute('iEmitter', new THREE.InstancedBufferAttribute(new Float32Array(em), 3));
    g.setAttribute('iParticle', new THREE.InstancedBufferAttribute(new Float32Array(pa), 4));
    g.setAttribute('iShape', new THREE.InstancedBufferAttribute(new Float32Array(sh), 4));
    g.instanceCount = this.count;
    this.material = new THREE.ShaderMaterial({
      vertexShader,
      fragmentShader,
      fog: true,
      uniforms: {
        ...THREE.UniformsUtils.merge([THREE.UniformsLib.fog]),
        uAmount: { value: 1 },
        uSmoke: { value: new THREE.Color(...KINDS.smoke.color) },
        uSteam: { value: new THREE.Color(...KINDS.steam.color) },
        uSpark: { value: new THREE.Color(...KINDS.sparks.color).multiplyScalar(KINDS.sparks.glow) },
      },
    });
    // the shared clock and wind objects themselves (not copies)
    this.material.uniforms.uSimTime = anim.uSimTime;
    this.material.uniforms.uWind = anim.uWind;
    this.mesh = new THREE.Mesh(g, this.material);
    this.mesh.name = 'particles';
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = false;
    this.mesh.receiveShadow = false;
    this.mesh.matrixAutoUpdate = false;
    this.mesh.visible = this.count > 0;
  }

  /**
   * Per frame: smoke / steam colour lit by the time of day (sky + sun), and density (`amount`,
   * 0..1: thick at dawn and dusk, thin at night).
   */
  setLight(sky: THREE.Color, skyI: number, sun: THREE.Color, sunI: number, sunUp: number, amount: number): void {
    const u = this.material.uniforms;
    const l = new THREE.Color().copy(sky).multiplyScalar(0.18 * skyI).add(new THREE.Color().copy(sun).multiplyScalar(0.12 * sunI * Math.max(0, sunUp)));
    (u.uSmoke.value as THREE.Color).setRGB(KINDS.smoke.color[0] * l.r, KINDS.smoke.color[1] * l.g, KINDS.smoke.color[2] * l.b);
    (u.uSteam.value as THREE.Color).setRGB(KINDS.steam.color[0] * l.r, KINDS.steam.color[1] * l.g, KINDS.steam.color[2] * l.b);
    u.uAmount.value = amount;
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    this.material.dispose();
  }
}
