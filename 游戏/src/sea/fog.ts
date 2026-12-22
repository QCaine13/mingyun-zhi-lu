// Multi-tile "Fog of the unknown" driven by real Voyage Discovery:
// - 88x88 R8 mask per 80x80 tile (4-cell blurred halo around boundaries so tiles seam smoothly).
// - Cloud billows & drift use global coordinates (vLocalXZ + uGlobalOrigin) so adjacent tiles match
//   continuously across borders and remain rock-steady under floating-origin shifts.
// - fadeUnderFog patches terrain / sea / landmark materials using tile-local xz coordinates.
import * as THREE from 'three';
import type { LightState } from '../render/lighting.ts';
import type { Discovery } from '../sail/discovery.ts';
import { FINE_PER_UNIT, type Frame } from './coords.ts';

const MARGIN = 4;

/** Compute normalized fog bytes into `out` (length = n * n, n = frame.units + MARGIN * 2). */
function computeFogBytes(f: Frame, discovery: Discovery, raw: Float32Array, tmp: Float32Array, out: Uint8Array): void {
  const n = f.units + MARGIN * 2;
  const W = Math.round(360 * 8); // 2880 cells wide (1/8°)
  const H = Math.round(180 * 8); // 1440 cells tall
  for (let cy = 0; cy < n; cy++) {
    const gy = f.cellY0 + cy - MARGIN;
    for (let cx = 0; cx < n; cx++) {
      if (gy < 0 || gy >= H) {
        raw[cy * n + cx] = 0;
        continue;
      }
      const gx = (((f.cellX0 + cx - MARGIN) % W) + W) % W;
      raw[cy * n + cx] = discovery.has([gx, gy]) ? 0 : 1;
    }
  }
  const R = 2;
  for (let pass = 0; pass < 2; pass++) {
    for (let y = 0; y < n; y++) {
      for (let x = 0; x < n; x++) {
        let s = 0;
        let c = 0;
        for (let k = -R; k <= R; k++) {
          if (x + k >= 0 && x + k < n) {
            s += raw[y * n + x + k];
            c++;
          }
        }
        tmp[y * n + x] = s / c;
      }
    }
    for (let y = 0; y < n; y++) {
      for (let x = 0; x < n; x++) {
        let s = 0;
        let c = 0;
        for (let k = -R; k <= R; k++) {
          if (y + k >= 0 && y + k < n) {
            s += tmp[(y + k) * n + x];
            c++;
          }
        }
        raw[y * n + x] = s / c;
      }
    }
  }
  for (let i = 0; i < n * n; i++) out[i] = Math.round(raw[i] * 255);
}

/** GLSL snippet: smooth unknown fraction at tile-local xz (0..units). */
export const fogChunk = (units: number) => /* glsl */ `
uniform sampler2D uFogMask;
float fogUnknown(vec2 localXZ) {
  vec2 uv = (localXZ + ${MARGIN.toFixed(1)}) / ${(units + MARGIN * 2).toFixed(1)};
  return texture2D(uFogMask, uv).r;
}`;

const vs = /* glsl */ `
varying vec2 vLocalXZ;
#include <fog_pars_vertex>
void main() {
  vLocalXZ = position.xz;
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vec4 mvPosition = viewMatrix * wp;
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`;

const fs = (units: number) => /* glsl */ `
#include <fog_pars_fragment>
${fogChunk(units)}
uniform float uTime, uReach, uShade, uAmbient;
uniform vec3 uTint;
uniform vec2 uDrift;
uniform vec2 uGlobalOrigin;
varying vec2 vLocalXZ;
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float vnoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
void main() {
  float G = ${(FINE_PER_UNIT / 2).toFixed(1)};
  vec2 localP = (floor(vLocalXZ * G) + 0.5) / G;
  vec2 globalP = localP + uGlobalOrigin;
  vec2 d = uDrift * uTime;
  float n = vnoise(globalP * 0.7 + d) * 0.6 + vnoise(globalP * 2.1 - d * 1.7) * 0.4;
  vec2 warp = (vec2(vnoise(globalP * 0.35 + d), vnoise(globalP * 0.35 - d + 7.0)) - 0.5) * 2.4;
  float m = fogUnknown(localP + warp);
  float a = m + (n - 0.5) * 0.75 + uReach;
  if (a < 0.5) discard;
  float puff = vnoise(globalP * 1.3 + d * 1.3 + 3.0);
  float lit = puff < 0.38 ? 0.8 : puff < 0.68 ? 0.92 : 1.04;
  float rim = a < 0.6 ? 0.86 : 1.0;
  gl_FragColor = vec4(uTint * lit * rim * uShade * uAmbient, 1.0);
  #include <fog_fragment>
}`;

export class FogBank {
  readonly group = new THREE.Group();
  readonly mask: THREE.DataTexture;
  private readonly raw: Float32Array;
  private readonly tmp: Float32Array;
  private readonly data: Uint8Array;
  private mats: THREE.ShaderMaterial[] = [];
  private geos: THREE.BufferGeometry[] = [];

  constructor(
    private readonly f: Frame,
    discovery: Discovery,
  ) {
    const n = f.units + MARGIN * 2;
    this.raw = new Float32Array(n * n);
    this.tmp = new Float32Array(n * n);
    this.data = new Uint8Array(n * n);
    computeFogBytes(f, discovery, this.raw, this.tmp, this.data);
    this.mask = new THREE.DataTexture(this.data, n, n, THREE.RedFormat, THREE.UnsignedByteType);
    this.mask.magFilter = THREE.LinearFilter;
    this.mask.minFilter = THREE.LinearFilter;
    this.mask.generateMipmaps = false;
    this.mask.flipY = false;
    this.mask.unpackAlignment = 1;
    this.mask.colorSpace = THREE.NoColorSpace;
    this.mask.needsUpdate = true;

    this.group.name = 'fog-bank';
    const layers = [
      { y: 0.25, reach: 0.1, shade: 0.78 },
      { y: 0.7, reach: 0.0, shade: 0.9 },
      { y: 1.15, reach: -0.12, shade: 1.0 },
    ];
    for (const L of layers) {
      const mat = new THREE.ShaderMaterial({
        vertexShader: vs,
        fragmentShader: fs(f.units),
        fog: true,
        uniforms: THREE.UniformsUtils.merge([
          THREE.UniformsLib.fog,
          {
            uFogMask: { value: this.mask },
            uTime: { value: 0 },
            uReach: { value: L.reach },
            uShade: { value: L.shade },
            uAmbient: { value: 1 },
            uTint: { value: new THREE.Color() },
            uDrift: { value: new THREE.Vector2(0.02, 0.01) },
            uGlobalOrigin: { value: new THREE.Vector2(f.cellX0, f.cellY0) },
          },
        ]),
      });
      // Exact tile footprint [0..80] so neighboring tiles never double-stack coplanar fog planes
      const geo = new THREE.PlaneGeometry(f.units, f.units);
      geo.rotateX(-Math.PI / 2);
      geo.translate(f.units / 2, L.y, f.units / 2);
      const m = new THREE.Mesh(geo, mat);
      m.name = `fog:${L.y}`;
      this.group.add(m);
      this.mats.push(mat);
      this.geos.push(geo);
    }
  }

  refresh(discovery: Discovery): void {
    computeFogBytes(this.f, discovery, this.raw, this.tmp, this.data);
    this.mask.needsUpdate = true;
  }

  update(t: number, s: LightState, windTo: { x: number; z: number }, night = 0): void {
    for (const m of this.mats) {
      m.uniforms.uTime.value = t;
      (m.uniforms.uTint.value as THREE.Color).copy(s.fog).lerp(new THREE.Color(1, 1, 1), 0.55 * (1 - 0.55 * night));
      m.uniforms.uAmbient.value = (0.55 + s.hemiI * 0.12 + Math.max(0, s.sunDir.y) * s.sunI * 0.04) * (1 - 0.35 * night);
      (m.uniforms.uDrift.value as THREE.Vector2).set(windTo.x * 0.03, windTo.z * 0.03);
    }
  }

  dispose(): void {
    this.mask.dispose();
    for (const m of this.mats) m.dispose();
    for (const g of this.geos) g.dispose();
  }
}

/** Patch a material in tile-local space so unknown areas fade smoothly into the fog color. */
export function fadeUnderFog(mat: THREE.Material, mask: THREE.Texture, units: number, tint: { value: THREE.Color }): void {
  const prev = mat.onBeforeCompile;
  mat.onBeforeCompile = (s, r) => {
    prev.call(mat, s, r);
    s.uniforms.uFogMask = { value: mask };
    s.uniforms.uFogTint = tint;
    const own = !s.vertexShader.includes('#include <begin_vertex>');
    const v = own ? 'vLocalXZ' : 'vFogLocalXZ';
    if (!own) {
      s.vertexShader = s.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec2 vFogLocalXZ;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvFogLocalXZ = transformed.xz;');
    }
    const decl = `${own ? '' : 'varying vec2 vFogLocalXZ;\n'}uniform vec3 uFogTint;\n${fogChunk(units)}`;
    s.fragmentShader = (s.fragmentShader.includes('#include <common>')
      ? s.fragmentShader.replace('#include <common>', `#include <common>\n${decl}`)
      : s.fragmentShader.replace('#include <fog_pars_fragment>', `#include <fog_pars_fragment>\n${decl}`)
    ).replace('#include <fog_fragment>', `#include <fog_fragment>\ngl_FragColor.rgb = mix(gl_FragColor.rgb, uFogTint, smoothstep(0.35, 0.8, fogUnknown(${v})));`);
  };
  const prevKey = mat.customProgramCacheKey.bind(mat);
  mat.customProgramCacheKey = () => `${prevKey()}|fogfade-local-v1`;
}
