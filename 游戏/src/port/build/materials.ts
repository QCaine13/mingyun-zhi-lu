// Material table: every key the kit can emit geometry into. Materials are created lazily, so
// only materials that actually received geometry exist (one draw call each per pass).
import * as THREE from 'three';
import type { ArtSet } from '../../art/placeholder';
import { applyAnimation, createAnimUniforms } from '../../render/animation';
import { applyOcclusion, createOcclusionUniforms } from '../../render/occlusion';

type Kind = 'solid' | 'decal' | 'cut' | 'openings' | 'openingsLit' | 'glass' | 'trees' | 'sail' | 'flame';
interface MatDef {
  tex: keyof ArtSet;
  kind?: Kind;
  /** false = does not cast shadows (decals, lamp heads) */
  cast?: boolean;
}

const M = <T extends Record<string, MatDef>>(t: T) => t;
export const MAT_DEFS = M({
  // ground
  cobble: { tex: 'cobble' },
  quay: { tex: 'quay' },
  wallDry: { tex: 'wallDry' },
  wallWet: { tex: 'wallWet' },
  grass: { tex: 'grass' },
  sand: { tex: 'sand' },
  grassSide: { tex: 'grassSide' },
  sandSide: { tex: 'sandSide' },
  earth: { tex: 'earth' },
  earthSide: { tex: 'earthSide' },
  flagstone: { tex: 'flagstone' },
  calcada: { tex: 'calcada' },
  brickpave: { tex: 'brickpave' },
  // building surfaces
  plaster: { tex: 'plaster' },
  sandstone: { tex: 'sandstone' },
  clapboard: { tex: 'clapboard' },
  timber: { tex: 'timber' },
  terracotta: { tex: 'terracotta' },
  slate: { tex: 'slate' },
  limewash: { tex: 'limewash' },
  ashlar: { tex: 'ashlar' },
  brick: { tex: 'brick' },
  adobe: { tex: 'adobe' },
  canal: { tex: 'canal' },
  glazed: { tex: 'glazed' },
  screed: { tex: 'screed' },
  pavers: { tex: 'pavers' },
  shutter: { tex: 'shutter' },
  lattice: { tex: 'lattice' },
  azulejo: { tex: 'azulejo' },
  zellige: { tex: 'zellige' },
  // Swahili coast (styles/swahili.ts)
  coralRag: { tex: 'coralRag' },
  bedrock: { tex: 'bedrock' },
  coralLime: { tex: 'coralLime' },
  salt: { tex: 'salt' },
  makuti: { tex: 'makuti' },
  mat: { tex: 'mat' },
  // Malabar coast (styles/indian.ts)
  laterite: { tex: 'laterite' },
  panTile: { tex: 'panTile' },
  copper: { tex: 'copper' },
  teakPanel: { tex: 'teakPanel' },
  // forest coast (styles/sahel.ts)
  daub: { tex: 'daub' },
  palmRib: { tex: 'palmRib' },
  palisade: { tex: 'palisade' },
  // southern Fujian (styles/chinese.ts)
  cnBrick: { tex: 'cnBrick' },
  cnRubble: { tex: 'cnRubble' },
  granite: { tex: 'granite' },
  cnTile: { tex: 'cnTile' },
  cnTileGrey: { tex: 'cnTileGrey' },
  // London (styles/english.ts)
  enBrick: { tex: 'enBrick' },
  /** neutral light wood: the base for TINTED woodwork (the dark `timber` beam is not tintable) */
  wood: { tex: 'wood' },
  pool: { tex: 'pool', cast: false },
  railing: { tex: 'railing', kind: 'cut' },
  // openings atlas: unlit / lit (emissive follows time of day); `ornament` = same atlas, casts shadows
  open: { tex: 'openings', kind: 'openings', cast: false },
  openLit: { tex: 'openings', kind: 'openingsLit', cast: false },
  ornament: { tex: 'openings', kind: 'cut' },
  // props
  crate: { tex: 'crate' },
  barrelSide: { tex: 'barrelSide' },
  barrelLid: { tex: 'barrelLid' },
  iron: { tex: 'iron' },
  lanternIron: { tex: 'iron', cast: false },
  lanternGlass: { tex: 'lanternGlass', kind: 'glass', cast: false },
  awningRed: { tex: 'awningRed', kind: 'cut' },
  awningBlue: { tex: 'awningBlue', kind: 'cut' },
  awningGreen: { tex: 'awningGreen', kind: 'cut' },
  hull: { tex: 'hull' },
  deck: { tex: 'deck' },
  canvas: { tex: 'plaster' },
  trees: { tex: 'trees', kind: 'trees' },
  /** tropical trees: a second atlas (art/trees2.ts) */
  trees2: { tex: 'trees2', kind: 'trees' },
  shipHull: { tex: 'shipHull' },
  /** sails: thin double-sided geometry */
  sail: { tex: 'sailcloth', kind: 'sail' },
  /** flipbooks (animated only): fountain water, brazier flame (emissive, follows the lantern level) */
  poolFlip: { tex: 'waterStrip', cast: false },
  flame: { tex: 'flameStrip', kind: 'flame', cast: false },
  /** atlas parts of prop definitions: one texture for all of them (src/art/propAtlasLayout.ts) */
  propAtlas: { tex: 'propAtlas', kind: 'cut' },
});
export type MatKey = keyof typeof MAT_DEFS;

/** Trees are two crossed cards: drop the one seen nearly edge-on, which would show as a vertical blade. */
function hideEdgeOn(m: THREE.MeshLambertMaterial): void {
  const prev = m.onBeforeCompile;
  const key = m.customProgramCacheKey.bind(m);
  m.onBeforeCompile = (shader, renderer) => {
    prev.call(m, shader, renderer);
    shader.fragmentShader = shader.fragmentShader.replace('#include <alphatest_fragment>', '#include <alphatest_fragment>\n  if (abs(dot(normalize(vNormal), normalize(vViewPosition))) < 0.4) discard;');
  };
  m.customProgramCacheKey = () => `${key()}|edge`;
}

const DECAL_OFFSET = { polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 };

export class Materials {
  private cache = new Map<MatKey, THREE.MeshLambertMaterial>();
  private animCache = new Map<MatKey, THREE.MeshLambertMaterial>();
  /** occluder cut-away uniforms shared by every material of this port (off until a game view turns them on) */
  readonly occlusion = createOcclusionUniforms();
  /** simulation clock + wind of this port's animated materials (main, depth and distance programs) */
  readonly anim = createAnimUniforms();
  constructor(private art: ArtSet) {}

  get(key: MatKey): THREE.MeshLambertMaterial {
    let m = this.cache.get(key);
    if (m) return m;
    m = this.create(key);
    this.cache.set(key, m);
    return m;
  }

  /** Every copy of a glowing material that is in use: the still one, and the swaying one if a hanging lamp made it. */
  glowing(key: MatKey): THREE.MeshLambertMaterial[] {
    const swaying = this.animCache.get(key);
    return swaying ? [this.get(key), swaying] : [this.get(key)];
  }

  /** The animated variant of a material (vertex animation on top of the cut-away patch). */
  getAnimated(key: MatKey): THREE.MeshLambertMaterial {
    let m = this.animCache.get(key);
    if (m) return m;
    m = this.create(key);
    m.name = `${key}~anim`;
    applyAnimation(m, this.anim);
    this.animCache.set(key, m);
    return m;
  }

  private create(key: MatKey): THREE.MeshLambertMaterial {
    let m: THREE.MeshLambertMaterial;
    const d: MatDef = MAT_DEFS[key];
    const map = this.art[d.tex];
    const p: THREE.MeshLambertMaterialParameters = { map, vertexColors: true };
    switch (d.kind) {
      case 'sail':
        Object.assign(p, { side: THREE.DoubleSide, shadowSide: THREE.DoubleSide });
        break;
      case 'cut':
      case 'trees':
        Object.assign(p, { side: THREE.DoubleSide, alphaTest: 0.5 });
        break;
      case 'openings':
        Object.assign(p, DECAL_OFFSET, { alphaTest: 0.5 });
        break;
      case 'openingsLit':
        Object.assign(p, DECAL_OFFSET, { alphaTest: 0.5, emissiveMap: this.art.openingsEmissive, emissive: new THREE.Color(0xffffff), emissiveIntensity: 0 });
        break;
      case 'flame':
        Object.assign(p, { side: THREE.DoubleSide, alphaTest: 0.5, emissiveMap: this.art.flameEmissive, emissive: new THREE.Color(0xffffff) });
        break;
      case 'glass':
        Object.assign(p, { emissiveMap: this.art.lanternEmissive, emissive: new THREE.Color(0xffffff), emissiveIntensity: 0 });
        break;
    }
    m = new THREE.MeshLambertMaterial(p);
    m.name = key;
    if (d.kind === 'flame') {
      // embers by day, a full flame once the lanterns are lit: follows the lantern glass, whose
      // emissiveIntensity the lighting sets every frame (0 by day .. 3.2 at night)
      const glass = this.get('lanternGlass');
      Object.defineProperty(m, 'emissiveIntensity', { get: () => 0.45 + glass.emissiveIntensity * 0.75, set: () => {}, configurable: true });
    }
    applyOcclusion(m, this.occlusion);
    if (d.kind === 'trees') hideEdgeOn(m);
    return m;
  }

  casts(key: MatKey): boolean {
    return (MAT_DEFS[key] as MatDef).cast !== false;
  }

  /** alpha-cut materials need matching depth materials so their shadows keep the cutout */
  isCutout(key: MatKey): boolean {
    const k = (MAT_DEFS[key] as MatDef).kind;
    return k === 'cut' || k === 'trees';
  }
}
