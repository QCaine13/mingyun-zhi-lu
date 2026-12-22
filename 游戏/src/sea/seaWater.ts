// Stylised pixel ocean & rivers per 80x80 tile (no inter-tile Z-fighting) plus a single
// deep-sea backdrop plane beneath (y = -0.02) for distant horizon coverage.
import * as THREE from 'three';
import type { LightState } from '../render/lighting.ts';
import { FINE_PER_UNIT } from './coords.ts';
import { fadeUnderFog } from './fog.ts';
import { DEPTH_MARGIN, type Terrain } from './terrain.ts';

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
uniform vec4 uShip;
uniform vec2 uShipSize;
uniform float uRiver;
varying vec3 vWorld;
varying vec2 vLocalXZ;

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
  float T = ${FINE_PER_UNIT}.0;
  vec2 cellLocal = floor(vLocalXZ * T);
  vec2 pLocal = (cellLocal + 0.5) / T;
  vec2 cellGlobal = floor((vLocalXZ + uGlobalOrigin) * T);
  vec2 pGlobal = pLocal + uGlobalOrigin;
  float t = uTime;

  vec2 across = vec2(-uWindTo.y, uWindTo.x);
  vec2 q = vec2(dot(pGlobal, across), dot(pGlobal, -uWindTo)) * 2.2;
  float h = waves(q, t, uWindK);
  float e = 2.2 / T;
  float hx = waves(q + vec2(e, 0.0), t, uWindK) - h;
  float hz = waves(q + vec2(0.0, e), t, uWindK) - h;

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
  float crest = step(0.9 - 0.1 * uWindK, fract(h * 1.6 + q.y * 0.12 - t * 0.05)) * step(0.1, hz);
  col = mix(col, uLight * 1.05, crest * (0.45 + 0.4 * uWindK) * (1.0 - river));

  // Subtle downwind drifting cloud shadows across open water
  float cloud = smoothstep(0.62, 0.88, vnoise(pGlobal * 0.14 - uWindTo * t * 0.04));
  col *= 1.0 - 0.12 * cloud * (1.0 - river);

  col *= uAmbient + uSunI * max(uSunDir.y, 0.0) * 0.18;

  vec2 nxz = -hx * 7.0 * across + hz * 7.0 * uWindTo;
  vec3 n = normalize(vec3(nxz.x, 1.0, nxz.y));
  vec3 V = normalize(cameraPosition - vWorld);
  vec3 R = reflect(-V, n);
  float spec = pow(max(dot(R, normalize(uSunDir)), 0.0), 140.0);
  float sparkle = step(0.72, spec * (0.6 + vnoise(pGlobal * 3.0 + t * 1.7)));
  col += uSunColor * sparkle * uGlint * 0.3 * (1.0 - river);

  // Ship hull shadow and Kelvin wake in shared floating-origin world space
  if (uRiver < 0.5) {
    vec2 pWorldSnap = (floor(vWorld.xz * T) + 0.5) / T;
    vec2 rel = pWorldSnap - uShip.xy;
    vec2 fw = uShip.zw;
    float along = dot(rel, fw);
    float side = dot(rel, vec2(-fw.y, fw.x));
    float L = uShipSize.x;
    float sp = uShipSize.y;
    float hull = (along / (L * 0.5)) * (along / (L * 0.5)) + (side / (L * 0.16)) * (side / (L * 0.16));
    col *= 1.0 - 0.28 * step(hull, 1.0);
    float back = -along - L * 0.35;
    float wakeLen = L * (0.9 + 1.4 * sp);
    if (back > 0.0 && back < wakeLen) {
      float fade = 1.0 - back / wakeLen;
      float arm = abs(abs(side) - back * 0.34 - L * 0.06);
      float armFoam = step(arm, 0.035 + 0.02 * fade) * step(0.45, vnoise(pGlobal * 9.0 - fw * t * 2.0));
      float centre = step(abs(side), 0.045 + back * 0.035) * step(0.5 - 0.25 * fade, vnoise(pGlobal * 7.0 + fw * t * 1.5));
      col = mix(col, uFoam * uAmbient, max(armFoam * 0.7, centre * 0.55) * fade * (0.4 + 0.6 * sp));
    }
    float bow = along - L * 0.42;
    if (abs(bow) < 0.12 && abs(side) < L * 0.2) {
      col = mix(col, uFoam * uAmbient, 0.6 * sp * step(0.4, vnoise(pGlobal * 10.0 + t * 3.0)));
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

export class SeaWater {
  readonly sea: THREE.Mesh;
  readonly river: THREE.Mesh;
  readonly material: THREE.ShaderMaterial;
  readonly riverMaterial: THREE.ShaderMaterial;
  private readonly seaGeo: THREE.BufferGeometry;

  constructor(
    terrain: Terrain,
    fog?: { mask: THREE.Texture; tint: { value: THREE.Color } },
  ) {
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
        uShip: { value: new THREE.Vector4(-999, -999, 1, 0) },
        uShipSize: { value: new THREE.Vector2(1.8, 0.7) },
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
    if (fog) {
      fadeUnderFog(this.material, fog.mask, units, fog.tint);
      fadeUnderFog(this.riverMaterial, fog.mask, units, fog.tint);
    }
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
    ship: { x: number; z: number; fx: number; fz: number; length: number; speed: number },
  ): void {
    const u = this.material.uniforms;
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
    (u.uWindTo.value as THREE.Vector2).set(wind.toX, wind.toZ);
    u.uWindK.value = wind.k;
    (u.uShip.value as THREE.Vector4).set(ship.x, ship.z, ship.fx, ship.fz);
    (u.uShipSize.value as THREE.Vector2).set(ship.length, ship.speed);
  }

  dispose(): void {
    this.seaGeo.dispose();
    this.material.dispose();
    this.riverMaterial.dispose();
  }
}

/** Single large deep-sea plane underneath tiles (y = -0.02) so distant horizon never shows clear void. */
export class DeepSeaBackdrop {
  readonly mesh: THREE.Mesh;
  private readonly geo: THREE.PlaneGeometry;
  private readonly mat: THREE.MeshBasicMaterial;

  constructor() {
    this.geo = new THREE.PlaneGeometry(1400, 1400);
    this.geo.rotateX(-Math.PI / 2);
    this.mat = new THREE.MeshBasicMaterial({ color: '#173f58' });
    this.mat.name = 'sea:deepBackdrop';
    this.mesh = new THREE.Mesh(this.geo, this.mat);
    this.mesh.position.y = -0.02;
    this.mesh.name = 'sea-backdrop';
  }

  update(s: LightState, centerX: number, centerZ: number): void {
    this.mesh.position.set(centerX, -0.02, centerZ);
    const ambient = 0.6 + s.hemiI * 0.13 + s.sunI * Math.max(s.sunDir.y, 0) * 0.18;
    this.mat.color.copy(s.waterDeep).multiplyScalar(0.86 * ambient);
  }

  dispose(): void {
    this.geo.dispose();
    this.mat.dispose();
  }
}
