// Layout of the shared prop atlas (pure data: node tools, tests and the part builder import it).
// Every `atlas` id a prop definition may name is a region of ONE texture (material 'propAtlas'),
// so atlas parts of every prop share one static and one animated draw call. A region holds
// `variants` equal cells side by side (w x h texels each, 1 texel gutter); a card shows one cell at
// exactly w/16 x h/16 world units. The same cells are written to public/props/<id>.png
// (tools/prop-check/atlases.ts) for the atlas-file check and for outside art tools.

export const PROP_ATLAS_W = 256;
export const PROP_ATLAS_H = 128;

export interface PropAtlasRegion {
  /** first cell, texels from the canvas top-left */
  x: number;
  y: number;
  /** one cell */
  w: number;
  h: number;
  variants: number;
  /** what it shows (for tools and the guide) */
  label: string;
  /** neutral light paint meant to be tinted per placement (styles.tints) */
  tintable?: boolean;
}

const R = (x: number, y: number, w: number, h: number, variants: number, label: string, tintable = false): PropAtlasRegion => ({ x, y, w, h, variants, label, ...(tintable ? { tintable } : {}) });

export const PROP_ATLAS: Readonly<Record<string, PropAtlasRegion>> = {
  // row 0
  laundry: R(0, 0, 10, 14, 6, 'washing on a line: shirt, sheet, smock, cloth, trousers, apron (tintable)', true),
  bunting: R(66, 0, 8, 10, 4, 'pennant flags for a bunting string (tintable)', true),
  'shop-signs': R(102, 0, 14, 10, 8, 'hanging shop boards: tavern, inn, bank, harbour, shop, guild, market, shipyard'),
  // row 1
  'flag-iberian': R(0, 16, 18, 11, 1, 'banner, Iberian (quartered with a cross)'),
  'flag-arabian': R(25, 16, 18, 11, 1, 'banner, Arabian (green field, star medallion)'),
  cargo: R(50, 16, 12, 10, 4, 'cargo: grain sack, wool bale, roped sack, small crate'),
  wheel: R(102, 16, 12, 12, 1, 'spoked cart wheel'),
  anchor: R(115, 16, 14, 18, 1, 'iron anchor'),
  'rope-coil': R(130, 16, 16, 8, 1, 'coiled rope seen from the side'),
  'flag-swahili': R(148, 16, 18, 11, 1, 'banner, Swahili coast (crimson field, cream ring; original design)'),
  'flag-sahel': R(186, 16, 18, 11, 1, 'banner, forest coast (patterned raffia cloth, red border; original design)'),
  'flag-indian': R(167, 16, 18, 11, 1, 'banner, Malabar coast (deep red field, saffron hoist, cream disc; original design)'),
  // row 2
  net: R(0, 36, 32, 22, 1, 'fishing net with cork floats (cut-out)'),
  treadwheel: R(33, 36, 40, 40, 1, 'treadwheel of a harbour crane (2.5 units across)'),
  'dried-fish': R(113, 36, 8, 14, 2, 'a string of three split, smoked fish hanging from a cord'),
  baskets: R(74, 36, 12, 10, 3, 'spice cargo: basket of black pepper, basket of turmeric / dried ginger, a tied jute sack'),
};

/** UVs (0..1, v up) of one cell of a region. */
export function atlasCellUV(r: PropAtlasRegion, variant: number): { u0: number; u1: number; v0: number; v1: number } {
  const i = ((Math.floor(variant) % r.variants) + r.variants) % r.variants;
  const x = r.x + i * (r.w + 1);
  return { u0: x / PROP_ATLAS_W, u1: (x + r.w) / PROP_ATLAS_W, v0: 1 - (r.y + r.h) / PROP_ATLAS_H, v1: 1 - r.y / PROP_ATLAS_H };
}

/** Size of a region's strip as written to public/props/<id>.png (cells + gutters). */
export const atlasStripSize = (r: PropAtlasRegion) => ({ w: r.variants * r.w + (r.variants - 1), h: r.h });
