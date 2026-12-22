// Small pictures for the workshop: material swatches (a crop of the kit texture), atlas cells (a
// crop of the shared prop atlas) and library thumbnails (the definition built by the real part
// builder on a stage and rendered offscreen by the screenshot renderer).
import type { ArtSet } from '../../art/placeholder';
import { PROP_ATLAS, PROP_ATLAS_H, PROP_ATLAS_W } from '../../art/propAtlasLayout';
import { MAT_DEFS } from '../../port/build/materials';
import type { PropDef } from '../../props/types';
import { renderPortImage } from '../../game/screenshot';
import { buildStage } from './stage';

const swatchCache = new Map<string, string>();

function imageOf(tex: unknown): CanvasImageSource | null {
  const img = (tex as { image?: unknown } | undefined)?.image;
  return img && typeof img === 'object' && ('width' in (img as object)) ? (img as CanvasImageSource) : null;
}

/** Data URL of a 32x32 swatch of a kit material (a 16-texel crop scaled up), or '' if unknown. */
export function materialSwatch(art: ArtSet, key: string): string {
  const hit = swatchCache.get(`m:${key}`);
  if (hit !== undefined) return hit;
  let url = '';
  const def = (MAT_DEFS as Record<string, { tex: keyof ArtSet }>)[key];
  const img = def ? imageOf(art[def.tex]) : null;
  if (img) {
    const c = document.createElement('canvas');
    c.width = c.height = 32;
    const g = c.getContext('2d')!;
    g.imageSmoothingEnabled = false;
    const w = Math.min(16, (img as { width: number }).width);
    const h = Math.min(16, (img as { height: number }).height);
    try {
      g.drawImage(img, 0, 0, w, h, 0, 0, 32, 32);
      url = c.toDataURL();
    } catch {
      url = '';
    }
  }
  swatchCache.set(`m:${key}`, url);
  return url;
}

/** Data URL of one cell of an atlas region (scaled to fit 40 px), or ''. */
export function atlasCell(art: ArtSet, atlas: string, cell: number): string {
  const k = `a:${atlas}:${cell}`;
  const hit = swatchCache.get(k);
  if (hit !== undefined) return hit;
  let url = '';
  const r = PROP_ATLAS[atlas];
  const img = imageOf(art.propAtlas);
  if (r && img) {
    const s = Math.max(1, Math.floor(40 / Math.max(r.w, r.h)));
    const c = document.createElement('canvas');
    c.width = r.w * s;
    c.height = r.h * s;
    const g = c.getContext('2d')!;
    g.imageSmoothingEnabled = false;
    const sx = (img as { width: number }).width / PROP_ATLAS_W;
    const sy = (img as { height: number }).height / PROP_ATLAS_H;
    try {
      g.drawImage(img, (r.x + (cell % r.variants) * (r.w + 1)) * sx, r.y * sy, r.w * sx, r.h * sy, 0, 0, c.width, c.height);
      url = c.toDataURL();
    } catch {
      url = '';
    }
  }
  swatchCache.set(k, url);
  return url;
}

const thumbs = new Map<string, Promise<string>>();
let queue: Promise<unknown> = Promise.resolve();

/** Object URL of a library thumbnail (rendered one at a time; cached per definition content). Needs the definition registered. */
export function thumbnail(art: ArtSet, def: PropDef): Promise<string> {
  const key = JSON.stringify(def);
  let p = thumbs.get(key);
  if (p) return p;
  p = queue.then(async () => {
    const st = buildStage(def, { style: 'iberian' });
    if (st.index < 0) return '';
    const blob = await renderPortImage(art, st.layout, { width: 192, height: 144, time: 'day', view: { x: st.focus.x, z: st.focus.z, zoom: 4, yaw: 0 } });
    return URL.createObjectURL(blob);
  }).catch(() => '');
  queue = p;
  thumbs.set(key, p);
  return p;
}
