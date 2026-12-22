// Post chain: scene (MSAA, HDR, depth texture) -> half-res colour+depth prepass -> half-res DoF gather (focus locked to the
// character's view depth) -> full-res composite -> UnrealBloom (additive, in place) ->
// grade + vignette + ACES + sRGB to screen. Full resolution; only the art is low-res.
import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import type { LightState } from './lighting';

const quadVS = /* glsl */ `
varying vec2 vUv;
void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;

// circle of confusion in full-res pixels from scene depth
const cocChunk = /* glsl */ `
#include <packing>
uniform sampler2D tDepth;
uniform float uNear, uFar, uFocus, uRange, uScale, uMaxCoc;
float viewDepth(vec2 uv) { return -perspectiveDepthToViewZ(texture2D(tDepth, uv).x, uNear, uFar); }
float cocAt(float d) { return min(uMaxCoc, max(0.0, abs(d - uFocus) - uRange) / d * uScale); }
`;

// half-res prepass: colour (bilinear 2x2 average) + linear view depth in alpha
const prepFS = /* glsl */ `
${cocChunk}
uniform sampler2D tColor;
varying vec2 vUv;
void main() { gl_FragColor = vec4(texture2D(tColor, vUv).rgb, viewDepth(vUv)); }`;

// half-res gather; reads only the prepass texture (one fetch per tap)
const dofFS = /* glsl */ `
uniform sampler2D tPrep;
uniform float uFocus, uRange, uScale, uMaxCoc;
uniform vec2 uTexel; // half-res texel size
varying vec2 vUv;
#define N 16
float cocAt(float d) { return min(uMaxCoc, max(0.0, abs(d - uFocus) - uRange) / d * uScale); }
void main() {
  vec4 c0s = texture2D(tPrep, vUv);
  float d0 = c0s.a;
  float c0 = cocAt(d0) * 0.5;          // in half-res pixels
  float R = uMaxCoc * 0.5;
  vec3 acc = c0s.rgb;
  float tot = 1.0;
  float ga = 2.39996323;
  for (int i = 1; i < N; i++) {
    float fi = float(i);
    float r = sqrt(fi / float(N)) * R;
    vec4 s = texture2D(tPrep, vUv + vec2(cos(fi * ga), sin(fi * ga)) * r * uTexel);
    float cs = cocAt(s.a) * 0.5;
    // a background sample may not spread over a nearer (sharper) centre
    if (s.a > d0) cs = min(cs, c0 * 2.0);
    float m = smoothstep(r - 0.75, r + 0.75, cs);
    acc += mix(acc / tot, s.rgb, m);
    tot += 1.0;
  }
  gl_FragColor = vec4(acc / tot, c0 * 2.0);
}`;

const compFS = /* glsl */ `
${cocChunk}
uniform sampler2D tColor, tBlur;
uniform float uDof;
varying vec2 vUv;
void main() {
  vec3 sharp = texture2D(tColor, vUv).rgb;
  vec4 blur = texture2D(tBlur, vUv);
  float c = max(cocAt(viewDepth(vUv)), blur.a * 0.6);
  float t = uDof * smoothstep(0.75, 3.0, c);
  gl_FragColor = vec4(mix(sharp, blur.rgb, t), 1.0);
}`;

const finalFS = /* glsl */ `
#include <tonemapping_pars_fragment>
uniform sampler2D tColor;
uniform float uExposure, uSaturation, uContrast, uVignette, uGrade;
uniform vec3 uLift, uGain;
uniform vec2 uAspect;
varying vec2 vUv;
void main() {
  vec3 c = texture2D(tColor, vUv).rgb * uExposure;
  if (uGrade > 0.5) {
    // lift/gain split-tone in linear light, then saturation
    float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
    c = c * uGain + uLift * 0.22 * (1.0 - smoothstep(0.0, 0.35, l));
    l = dot(c, vec3(0.2126, 0.7152, 0.0722));
    c = max(mix(vec3(l), c, uSaturation), 0.0);
    vec2 q = (vUv - 0.5) * uAspect;
    float v = smoothstep(0.95, 0.25, length(q));
    c *= mix(1.0, v, uVignette);
  }
  c = ACESFilmicToneMapping(c);
  if (uGrade > 0.5) c = clamp((c - 0.5) * uContrast + 0.5, 0.0, 1.0);
  gl_FragColor = vec4(c, 1.0);
  #include <colorspace_fragment>
}`;

export interface PostSettings {
  bloom: boolean;
  dof: boolean;
  grade: boolean;
}

export class Post {
  readonly settings: PostSettings = { bloom: true, dof: true, grade: true };
  private sceneRT: THREE.WebGLRenderTarget;
  private dofRT: THREE.WebGLRenderTarget;
  private prepRT: THREE.WebGLRenderTarget;
  private prepMat: THREE.ShaderMaterial;
  private compRT: THREE.WebGLRenderTarget;
  private bloom: UnrealBloomPass;
  private dofMat: THREE.ShaderMaterial;
  private compMat: THREE.ShaderMaterial;
  private finalMat: THREE.ShaderMaterial;
  private quad = new FullScreenQuad();
  /** DoF focus distance (view-space depth of the character) */
  focus = 25;
  private w = 1;
  private h = 1;

  constructor(private renderer: THREE.WebGLRenderer) {
    const depth = new THREE.DepthTexture(1, 1, THREE.UnsignedIntType);
    this.sceneRT = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 2, depthTexture: depth });
    this.sceneRT.texture.name = 'post.scene';
    this.dofRT = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false });
    this.prepRT = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false });
    this.compRT = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false });
    this.bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.5, 0.35, 0.95);

    const cocUniforms = () => ({
      tDepth: { value: depth },
      uNear: { value: 1 },
      uFar: { value: 100 },
      uFocus: { value: 25 },
      uRange: { value: 1.5 },
      uScale: { value: 30 },
      uMaxCoc: { value: 14 },
    });
    this.prepMat = new THREE.ShaderMaterial({
      vertexShader: quadVS,
      fragmentShader: prepFS,
      uniforms: { ...cocUniforms(), tColor: { value: this.sceneRT.texture } },
      depthTest: false,
      depthWrite: false,
    });
    this.dofMat = new THREE.ShaderMaterial({
      vertexShader: quadVS,
      fragmentShader: dofFS,
      uniforms: { ...cocUniforms(), tPrep: { value: this.prepRT.texture }, uTexel: { value: new THREE.Vector2() } },
      depthTest: false,
      depthWrite: false,
    });
    this.compMat = new THREE.ShaderMaterial({
      vertexShader: quadVS,
      fragmentShader: compFS,
      uniforms: { ...cocUniforms(), tColor: { value: this.sceneRT.texture }, tBlur: { value: this.dofRT.texture }, uDof: { value: 1 } },
      depthTest: false,
      depthWrite: false,
    });
    this.finalMat = new THREE.ShaderMaterial({
      vertexShader: quadVS,
      fragmentShader: finalFS,
      uniforms: {
        tColor: { value: this.compRT.texture },
        toneMappingExposure: { value: 1 },
        uExposure: { value: 1 },
        uSaturation: { value: 1 },
        uContrast: { value: 1 },
        uVignette: { value: 0.3 },
        uGrade: { value: 1 },
        uLift: { value: new THREE.Color() },
        uGain: { value: new THREE.Color(1, 1, 1) },
        uAspect: { value: new THREE.Vector2(1, 1) },
      },
      depthTest: false,
      depthWrite: false,
    });
  }

  setSize(cssW: number, cssH: number, dpr: number): void {
    const w = Math.max(1, Math.floor(cssW * dpr));
    const h = Math.max(1, Math.floor(cssH * dpr));
    this.w = w;
    this.h = h;
    this.sceneRT.setSize(w, h);
    const hw = Math.ceil(w / 2);
    const hh = Math.ceil(h / 2);
    this.dofRT.setSize(hw, hh);
    this.prepRT.setSize(hw, hh);
    this.compRT.setSize(w, h);
    this.bloom.setSize(hw, hh); // bloom mip chain starts at quarter res
    (this.dofMat.uniforms.uTexel.value as THREE.Vector2).set(1 / hw, 1 / hh);
    const a = cssW / cssH;
    (this.finalMat.uniforms.uAspect.value as THREE.Vector2).set(a > 1 ? a : 1, a > 1 ? 1 : 1 / a);
    // CoC is specified in full-res pixels; keep the look independent of DPR
    for (const m of [this.prepMat, this.dofMat, this.compMat]) {
      m.uniforms.uScale.value = 34 * dpr * (cssH / 900);
      m.uniforms.uMaxCoc.value = 13 * dpr * (cssH / 900);
    }
  }

  get pixelSize() {
    return { w: this.w, h: this.h };
  }

  /** `output`: where the graded image goes (null = the canvas). */
  render(scene: THREE.Scene, camera: THREE.PerspectiveCamera, s: LightState, output: THREE.WebGLRenderTarget | null = null): void {
    const r = this.renderer;
    r.setRenderTarget(this.sceneRT);
    r.clear();
    r.render(scene, camera);

    for (const m of [this.prepMat, this.dofMat, this.compMat]) {
      m.uniforms.uNear.value = camera.near;
      m.uniforms.uFar.value = camera.far;
      m.uniforms.uFocus.value = this.focus;
    }
    const useIntermediate = this.settings.dof || this.settings.bloom;
    if (useIntermediate) {
      if (this.settings.dof) {
        this.quad.material = this.prepMat;
        r.setRenderTarget(this.prepRT);
        this.quad.render(r);
        this.quad.material = this.dofMat;
        r.setRenderTarget(this.dofRT);
        this.quad.render(r);
      }
      this.compMat.uniforms.uDof.value = this.settings.dof ? 1 : 0;
      this.quad.material = this.compMat;
      r.setRenderTarget(this.compRT);
      this.quad.render(r);

      if (this.settings.bloom) {
        this.bloom.strength = s.bloom;
        this.bloom.render(r, null as unknown as THREE.WebGLRenderTarget, this.compRT, 0, false);
      }
      this.finalMat.uniforms.tColor.value = this.compRT.texture;
    } else {
      this.finalMat.uniforms.tColor.value = this.sceneRT.texture;
    }

    const u = this.finalMat.uniforms;
    u.uExposure.value = s.exposure;
    u.uSaturation.value = s.saturation;
    u.uContrast.value = s.contrast;
    u.uVignette.value = s.vignette;
    u.uGrade.value = this.settings.grade ? 1 : 0;
    (u.uLift.value as THREE.Color).copy(s.lift);
    (u.uGain.value as THREE.Color).copy(s.gain);
    this.quad.material = this.finalMat;
    r.setRenderTarget(output);
    this.quad.render(r);
  }

  dispose(): void {
    this.sceneRT.depthTexture?.dispose();
    for (const rt of [this.sceneRT, this.dofRT, this.prepRT, this.compRT]) rt.dispose();
    for (const m of [this.prepMat, this.dofMat, this.compMat, this.finalMat]) m.dispose();
    this.bloom.dispose();
    this.quad.dispose();
  }
}
