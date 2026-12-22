// Stylised pixel water: banded/quantised waves snapped to the 16 texel/unit grid, moving
// sun/moon glints, warm lantern reflection streaks, animated foam against the quay.
import * as THREE from 'three';
import { TEXELS_PER_UNIT } from '../art/pixel';
import type { PortLayout } from '../port/layout';
import type { LightState } from './lighting';

const MAX_LANTERNS = 16;
const MARGIN = 48;

/** Largest shore-field texture side; bigger maps lower the field's resolution (not the wave grid's). */
export const MAX_SHORE_TEXELS = 2048;

/** Shore-field texels per world unit for a layout: 16, lowered so neither side exceeds MAX_SHORE_TEXELS. */
export function shoreResolution(L: Pick<PortLayout, 'width' | 'depth'>): number {
  return Math.max(1, Math.min(TEXELS_PER_UNIT, Math.floor(MAX_SHORE_TEXELS / Math.max(L.width, L.depth))));
}

/**
 * Distance from every water texel to the nearest land (in 16-per-unit texels, capped at 32,
 * encoded x8 in the red channel). Sides whose edge is `land` count as land beyond the grid.
 */
function shoreField(L: PortLayout): THREE.DataTexture {
  const S = shoreResolution(L);
  const k = TEXELS_PER_UNIT / S; // field texel -> 16-per-unit texels
  const w = L.width * S;
  const h = L.depth * S;
  const INF = 1e6;
  const d = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    const row = L.ground[Math.floor(y / S)];
    for (let x = 0; x < w; x++) d[y * w + x] = row[Math.floor(x / S)] === 'water' ? INF : 0;
  }
  // two-pass chamfer distance transform
  const a = 1;
  const b = Math.SQRT2;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      let v = d[i];
      if (v === 0) continue;
      if (x > 0) v = Math.min(v, d[i - 1] + a);
      if (y > 0) v = Math.min(v, d[i - w] + a);
      if (x > 0 && y > 0) v = Math.min(v, d[i - w - 1] + b);
      if (x < w - 1 && y > 0) v = Math.min(v, d[i - w + 1] + b);
      d[i] = v;
    }
  for (let y = h - 1; y >= 0; y--)
    for (let x = w - 1; x >= 0; x--) {
      const i = y * w + x;
      let v = d[i];
      if (v === 0) continue;
      if (x < w - 1) v = Math.min(v, d[i + 1] + a);
      if (y < h - 1) v = Math.min(v, d[i + w] + a);
      if (x < w - 1 && y < h - 1) v = Math.min(v, d[i + w + 1] + b);
      if (x > 0 && y < h - 1) v = Math.min(v, d[i + w - 1] + b);
      d[i] = v;
    }
  const data = new Uint8Array(w * h);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      // land beyond a `land` edge repeats the edge cell (src/port/build/ground.ts edgeLookups), so the
      // grid's own edge cells already are the nearest land of that extension: nothing to add here
      const v = d[y * w + x];
      data[y * w + x] = Math.min(255, Math.round(Math.min(v * k, 32) * 8));
    }
  const tex = new THREE.DataTexture(data, w, h, THREE.RedFormat, THREE.UnsignedByteType);
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.colorSpace = THREE.NoColorSpace;
  tex.flipY = false;
  tex.unpackAlignment = 1;
  tex.needsUpdate = true;
  return tex;
}

const vertexShader = /* glsl */ `
#include <fog_pars_vertex>
varying vec3 vWorld;
void main() {
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorld = wp.xyz;
  vec4 mvPosition = viewMatrix * wp;
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`;

const fragmentShader = /* glsl */ `
#include <fog_pars_fragment>
#define MAX_L ${MAX_LANTERNS}
uniform float uTime;
uniform sampler2D uShore;
uniform vec2 uGrid;
uniform vec3 uDeep, uMid, uLight, uFoam, uSunColor, uSunDir, uLanternColor;
uniform float uSunI, uGlint, uLanternLevel, uAmbient;
uniform vec3 uLanterns[MAX_L];
uniform int uLanternCount;
uniform vec4 uLandEdge; // north, south, east, west: 1 = land beyond the grid
uniform float uAnyLand;
uniform vec2 uViewRight;  // camera right on the ground (unit xz)
uniform vec2 uViewToward; // toward the viewer on the ground (unit xz)
varying vec3 vWorld;

float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float vnoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
// wave height field; long horizontal swells + chop
float waves(vec2 p, float t) {
  float h = sin(p.y * 1.35 + t * 0.9 + sin(p.x * 0.35 + t * 0.2) * 1.4) * 0.45;
  h += sin(p.y * 2.9 - t * 1.3 + p.x * 0.55) * 0.22;
  h += (vnoise(p * vec2(0.9, 2.2) + vec2(t * 0.25, -t * 0.15)) - 0.5) * 0.7;
  return h;
}

void main() {
  float T = 16.0;
  vec2 p = (floor(vWorld.xz * T) + 0.5) / T;           // snap to the art's texel grid
  float t = uTime;
  // the swells are laid out in the camera's frame (q.x = across the screen, q.y = toward the
  // viewer), so the sea reads the same from every yaw; at yaw 0 q == p
  vec2 q = vec2(dot(p, uViewRight), dot(p, uViewToward));
  float h = waves(q, t);
  float e = 1.0 / T;
  float hx = waves(q + vec2(e, 0.0), t) - h;
  float hz = waves(q + vec2(0.0, e), t) - h;

  // shore distance (texels) from the precomputed field. Outside the grid the world continues as
  // ground.ts builds it: beyond a land side every row/column repeats its edge cell (clamped lookup),
  // beyond a water side it is open sea.
  vec2 suv = p / uGrid;
  float shore = 32.0;
  if (all(greaterThanEqual(suv, vec2(0.0))) && all(lessThan(suv, vec2(1.0)))) shore = texture2D(uShore, suv).r * 255.0 / 8.0;
  else if (uAnyLand > 0.5) {
    vec2 cp = clamp(p, vec2(0.0), uGrid - vec2(1e-3));
    float s0 = texture2D(uShore, cp / uGrid).r * 255.0 / 8.0;
    // distance travelled beyond water sides (beyond land sides the extension repeats the edge)
    float ox = p.x < 0.0 ? (uLandEdge.w > 0.5 ? 0.0 : -p.x) : p.x > uGrid.x ? (uLandEdge.z > 0.5 ? 0.0 : p.x - uGrid.x) : 0.0;
    float oz = p.y < 0.0 ? (uLandEdge.x > 0.5 ? 0.0 : -p.y) : p.y > uGrid.y ? (uLandEdge.y > 0.5 ? 0.0 : p.y - uGrid.y) : 0.0;
    if (ox == 0.0 && oz == 0.0 && s0 < 0.01) discard; // the extended land (terrain skirt) is here
    shore = min(32.0, s0 + length(vec2(ox, oz)) * T);
  }

  // banded colour (3 bands), lighter in the shallows
  float shallow = 1.0 - smoothstep(2.0, 20.0, shore);
  float band = floor(clamp(h * 1.25 + 0.55 + shallow * 0.35, 0.0, 0.999) * 3.0);
  vec3 col = band < 0.5 ? uDeep : band < 1.5 ? uMid : mix(uMid, uLight, 0.65);
  // thin crest highlights on the swell fronts
  float crest = step(0.86, fract(h * 1.6 + q.y * 0.12 - t * 0.05)) * step(0.1, hz);
  col = mix(col, uLight, crest * 0.8);

  // diffuse-ish lighting from sun/sky
  col *= uAmbient + uSunI * max(uSunDir.y, 0.0) * 0.18;

  // sun / moon glints: mirror reflection off the quantised wave normal, binarised
  vec2 nxz = -hx * 7.0 * uViewRight - hz * 7.0 * uViewToward;
  vec3 n = normalize(vec3(nxz.x, 1.0, nxz.y));
  vec3 V = normalize(cameraPosition - vec3(p.x, 0.0, p.y));
  vec3 R = reflect(-V, n);
  float spec = pow(max(dot(R, normalize(uSunDir)), 0.0), 90.0);
  float sparkle = step(0.55, spec * (0.6 + vnoise(p * 3.0 + t * 1.7)));
  col += uSunColor * sparkle * uGlint;

  // lantern reflections: broken streaks running from each lamp toward the viewer
  vec3 lamp = vec3(0.0);
  vec2 camF = cameraPosition.xz;
  for (int i = 0; i < MAX_L; i++) {
    if (i >= uLanternCount) break;
    vec3 L = uLanterns[i];
    vec2 dir = normalize(camF - L.xz);
    vec2 rel = p - L.xz;
    float along = dot(rel, dir);
    float perp = abs(dot(rel, vec2(-dir.y, dir.x)));
    float wdt = 0.16 + along * 0.05;
    float s = exp(-perp * perp / (wdt * wdt)) * exp(-max(along, 0.0) * 0.22) * step(0.0, along);
    float brk = step(0.35, fract(along * 1.7 + h * 1.4 - t * 0.35));
    float pool = exp(-dot(rel, rel) * 0.15) * 0.1;
    lamp += uLanternColor * (s * (0.25 + brk) * 1.3 + pool);
  }
  col += lamp * uLanternLevel;

  // foam: a crisp line hugging the quay plus a pulsing, broken second ring
  float pulse = sin(t * 1.6 + p.x * 1.7 + p.y * 1.1) * 0.5 + 0.5;
  float foam1 = step(shore, 1.2 + pulse * 1.3);
  float ring = abs(shore - (3.5 + pulse * 2.0));
  float foam2 = step(ring, 0.6) * step(0.45, vnoise(p * 4.0 + t * 0.6));
  vec3 foamCol = uFoam * uAmbient * 0.8 + lamp * 0.25;
  col = mix(col, foamCol, max(foam1, foam2 * 0.75));

  gl_FragColor = vec4(col, 1.0);
  #include <fog_fragment>
}`;

const geometryFor = (L: PortLayout) => {
  const geo = new THREE.PlaneGeometry(L.width + MARGIN * 2, L.depth + MARGIN * 2);
  geo.rotateX(-Math.PI / 2);
  geo.translate(L.width / 2, 0, L.depth / 2);
  return geo;
};

/** Cache key of everything the shore field depends on. */
const shoreKey = (L: PortLayout) => `${L.width}x${L.depth}|${L.edges.north}${L.edges.south}${L.edges.east}${L.edges.west}|${L.ground.map((r) => r.join(',')).join(';')}`;

export class Water {
  readonly mesh: THREE.Mesh;
  readonly material: THREE.ShaderMaterial;
  private lanterns: readonly THREE.Vector3[] = [];
  private key = '';
  private size = '';
  /** ms spent building the shore field in the last setLayout (0 when it was cached) */
  lastShoreMs = 0;

  constructor(L: PortLayout, lanterns: readonly THREE.Vector3[]) {
    const lamps = Array.from({ length: MAX_LANTERNS }, () => new THREE.Vector3());
    this.material = new THREE.ShaderMaterial({
      vertexShader,
      fragmentShader,
      fog: true,
      uniforms: THREE.UniformsUtils.merge([
        THREE.UniformsLib.fog,
        {
          uTime: { value: 0 },
          uShore: { value: null },
          uGrid: { value: new THREE.Vector2() },
          uLandEdge: { value: new THREE.Vector4() },
          uAnyLand: { value: 0 },
          uViewRight: { value: new THREE.Vector2(1, 0) },
          uViewToward: { value: new THREE.Vector2(0, 1) },
          uDeep: { value: new THREE.Color() },
          uMid: { value: new THREE.Color() },
          uLight: { value: new THREE.Color() },
          uFoam: { value: new THREE.Color() },
          uSunColor: { value: new THREE.Color() },
          uSunDir: { value: new THREE.Vector3(0, 1, 0) },
          uSunI: { value: 1 },
          uGlint: { value: 1 },
          uAmbient: { value: 1 },
          uLanternColor: { value: new THREE.Color('#ffa65a') },
          uLanternLevel: { value: 0 },
          uLanterns: { value: lamps },
          uLanternCount: { value: 0 },
        },
      ]),
    });
    this.mesh = new THREE.Mesh(new THREE.BufferGeometry(), this.material);
    this.mesh.name = 'water';
    this.mesh.receiveShadow = false;
    this.mesh.castShadow = false;
    this.setLayout(L, lanterns);
  }

  /** New layout: rebuilds the plane if the size changed and the shore field if ground/edges changed. */
  setLayout(L: PortLayout, lanterns: readonly THREE.Vector3[]): void {
    const u = this.material.uniforms;
    const size = `${L.width}x${L.depth}`;
    if (size !== this.size) {
      this.mesh.geometry.dispose();
      this.mesh.geometry = geometryFor(L);
      this.size = size;
    }
    const key = shoreKey(L);
    this.lastShoreMs = 0;
    if (key !== this.key) {
      const t0 = performance.now();
      (u.uShore.value as THREE.Texture | null)?.dispose();
      // UniformsUtils.merge clones values; textures must be assigned after
      u.uShore.value = shoreField(L);
      this.key = key;
      this.lastShoreMs = performance.now() - t0;
    }
    (u.uGrid.value as THREE.Vector2).set(L.width, L.depth);
    const e = L.edges;
    (u.uLandEdge.value as THREE.Vector4).set(+(e.north === 'land'), +(e.south === 'land'), +(e.east === 'land'), +(e.west === 'land'));
    u.uAnyLand.value = Object.values(e).includes('land') ? 1 : 0;
    this.lanterns = lanterns;
    u.uLanternCount.value = Math.min(MAX_LANTERNS, lanterns.length);
    this.feedLanterns(null);
  }

  private order: number[] = [];
  /** Uploads the MAX_LANTERNS lanterns nearest to `focus` (the first ones when focus is null). */
  private feedLanterns(focus: THREE.Vector3 | null): void {
    const lamps = this.material.uniforms.uLanterns.value as THREE.Vector3[];
    const L = this.lanterns;
    const n = Math.min(MAX_LANTERNS, L.length);
    if (!focus || L.length <= MAX_LANTERNS) {
      for (let i = 0; i < n; i++) lamps[i].copy(L[i]);
      return;
    }
    const d = (p: THREE.Vector3) => (p.x - focus.x) ** 2 + (p.z - focus.z) ** 2;
    const o = this.order;
    o.length = L.length;
    for (let i = 0; i < L.length; i++) o[i] = i;
    o.sort((a, b) => d(L[a]) - d(L[b]) || a - b);
    for (let i = 0; i < n; i++) lamps[i].copy(L[o[i]]);
  }

  /** `yaw`: camera yaw (radians; 0 = looking north) the swells are laid out for. */
  update(time: number, s: LightState, focus?: THREE.Vector3, yaw = 0): void {
    const u = this.material.uniforms;
    (u.uViewRight.value as THREE.Vector2).set(Math.cos(yaw), -Math.sin(yaw));
    (u.uViewToward.value as THREE.Vector2).set(Math.sin(yaw), Math.cos(yaw));
    u.uTime.value = time;
    (u.uDeep.value as THREE.Color).copy(s.waterDeep);
    (u.uMid.value as THREE.Color).copy(s.waterMid);
    (u.uLight.value as THREE.Color).copy(s.waterLight);
    (u.uFoam.value as THREE.Color).copy(s.foam);
    (u.uSunColor.value as THREE.Color).copy(s.sun);
    (u.uSunDir.value as THREE.Vector3).copy(s.sunDir);
    u.uSunI.value = s.sunI;
    u.uGlint.value = s.glint;
    u.uAmbient.value = 0.6 + s.hemiI * 0.13;
    u.uLanternLevel.value = s.lantern;
    this.feedLanterns(focus ?? null);
  }

  dispose(): void {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    (this.material.uniforms.uShore.value as THREE.Texture | null)?.dispose();
    this.material.dispose();
  }
}
