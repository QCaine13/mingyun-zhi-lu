// Paints the shared prop atlas (layout: ./propAtlasLayout.ts). DOM-free (PixCore), so the same
// pixels go into the game texture (src/art/placeholder.ts) and into public/props/*.png
// (tools/prop-check/atlases.ts). Original pixel art; restrained ramps; deterministic.
import { PixCore, type RGB, clamp01, hex, pick, ramp } from './pixcore.ts';
import { PROP_ATLAS, PROP_ATLAS_H, PROP_ATLAS_W, type PropAtlasRegion } from './propAtlasLayout.ts';

type Cell = (put: (x: number, y: number, c: RGB) => void, w: number, h: number, variant: number) => void;

const LINEN = ramp('#9a958a', '#b9b4a8', '#d2cec2', '#e6e2d6', '#f4f1e8');
const WOOD = ramp('#2f1d17', '#46291e', '#5e3826', '#764832', '#8d5a3f');
const IRON = ramp('#141418', '#22232a', '#35373f', '#4c4f58', '#686b74');
const GOLD = ramp('#6a4a10', '#a77d22', '#d9b04a');
const RED = ramp('#5a1812', '#8a2a1e', '#b8402a');
const GREEN = ramp('#14331f', '#1f5236', '#2f7a4c');
const CREAM = hex('#ece3cc');
const ROPE = ramp('#4a3b28', '#6b5638', '#8e774f', '#b09a6c');
const WOOL = ramp('#6a6252', '#857c69', '#9f9581', '#b8ad96', '#cbc0a6');
const BURLAP = ramp('#5c4a30', '#7d6643', '#9c8458', '#b9a06e', '#cfb789');

// washing: neutral light cloth (tinted per placement) with folds and a dark peg line
const laundry: Cell = (put, w, h, v) => {
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      let inside = true;
      if (v === 0) inside = y < 4 ? true : x >= 2 && x < w - 2; // shirt: sleeves at the top
      if (v === 2) inside = x >= Math.max(0, 2 - Math.floor(y / 4)) && x < w - Math.max(0, 2 - Math.floor(y / 4)); // smock widening
      if (v === 3) inside = y < h - 3 || (x + y) % 3 !== 0; // cloth with a frayed hem
      if (v === 4) inside = y < 5 || x < 4 || x >= w - 4; // trousers: two legs
      if (v === 5) inside = y >= 2 && x >= 1 && x < w - 1; // apron
      if (v === 1 && y >= h - 1 && x % 2) inside = false; // sheet hem
      if (!inside) continue;
      let t = 0.72 - (x % 4 === 3 ? 0.18 : 0) + (x % 4 === 0 ? 0.08 : 0) - y * 0.012;
      if (y === 0) t = 0.2; // pegged edge
      if (v === 0 && y >= 4 && (x === 2 || x === w - 3)) t -= 0.15;
      if (v === 1 && y % 5 === 4) t -= 0.1; // a woven stripe
      put(x, y, pick(LINEN, clamp01(t), x, y, 0.4));
    }
};

// bunting pennant: a triangle, light (tinted) with a darker border band
const bunting: Cell = (put, w, h) => {
  for (let y = 0; y < h; y++) {
    const half = (w / 2) * (1 - y / h);
    for (let x = 0; x < w; x++) {
      const dx = Math.abs(x + 0.5 - w / 2);
      if (dx > half + 0.2) continue;
      const edge = y === 0 || dx > half - 1;
      put(x, y, edge ? LINEN[1] : pick(LINEN, 0.85 - y * 0.03, x, y, 0.4));
    }
  }
};

// shop boards (original icons, painted gold on a dark framed board)
const ICONS: string[][] = [
  ['  ####   ', ' #++++## ', ' #++++# #', ' #++++# #', ' #++++## ', '  ####   '], // tavern: tankard
  ['#        ', '#  ###   ', '#######++', '#########', '#       #', '#       #'], // inn: bed
  ['    #    ', '#########', ' #     # ', '###   ###', '###   ###', '    #    '], // bank: scales
  ['   ###   ', '    #    ', ' # # # # ', '  # # #  ', '   ###   ', '    #    '], // harbour: anchor
  ['   ##    ', '  #  #   ', ' ######  ', ' #++++#  ', ' #++++#  ', ' ######  '], // shop: basket
  [' ####    ', ' #####   ', '  ##     ', '   ##    ', '    ##   ', '     ##  '], // guild: hammer
  ['  #   #  ', ' ### ### ', '#+++#+++#', '#+++#+++#', ' ### ### ', '  #   #  '], // market: fruit
  ['    #    ', '   ##    ', '  ###    ', ' ####    ', '#########', ' ####### '], // shipyard: hull
];
const signs: Cell = (put, w, h, v) => {
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const rim = x === 0 || y === 0 || x === w - 1 || y === h - 1;
      put(x, y, rim ? WOOD[0] : (x + y * 3) % 7 === 0 ? WOOD[2] : WOOD[3]);
    }
  ICONS[v % ICONS.length].forEach((row, ry) =>
    [...row].forEach((ch, rx) => {
      if (ch === '#') put(rx + 2, ry + 2, GOLD[1]);
      if (ch === '+') put(rx + 2, ry + 2, GOLD[2]);
    }),
  );
};

const flagIberian: Cell = (put, w, h) => {
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      if (x > w - 5 && Math.abs(y + 0.5 - h / 2) < (x - (w - 5)) * 0.9) continue; // swallowtail
      const q = (x < w / 2 ? 0 : 1) + (y < h / 2 ? 0 : 1);
      let c: RGB = q % 2 ? CREAM : RED[2];
      if (Math.abs(x + 0.5 - 6) < 1 || Math.abs(y + 0.5 - h / 2) < 1) c = GOLD[2];
      if ((x + y) % 7 === 0) c = [c[0] * 0.85, c[1] * 0.85, c[2] * 0.85];
      put(x, y, c);
    }
};
const flagArabian: Cell = (put, w, h) => {
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      if (x > w - 5 && Math.abs(y + 0.5 - h / 2) < (x - (w - 5)) * 0.9) continue;
      let c: RGB = y < 2 || y >= h - 2 ? GOLD[1] : GREEN[2];
      const d = Math.hypot(x + 0.5 - 7, y + 0.5 - h / 2);
      const a = Math.atan2(y + 0.5 - h / 2, x + 0.5 - 7);
      if (d < 2.4 + Math.abs(Math.cos(a * 4)) * 0.9) c = CREAM;
      if (d < 1.1) c = RED[2];
      put(x, y, c);
    }
};

// original design: crimson field, cream hoist band, cream ring (matches the openings atlas flag.sw)
const flagSwahili: Cell = (put, w, h) => {
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      if (x > w - 5 && Math.abs(y + 0.5 - h / 2) < (x - (w - 5)) * 0.9) continue;
      let c: RGB = x < 3 ? CREAM : RED[2];
      const d = Math.hypot(x + 0.5 - 9, y + 0.5 - h / 2);
      if (d > 1.7 && d < 2.9) c = CREAM;
      if ((x + y) % 7 === 0) c = [c[0] * 0.88, c[1] * 0.88, c[2] * 0.88];
      put(x, y, c);
    }
};

// original design: deep red field, saffron hoist triangle, cream disc (matches the openings atlas flag.in)
const flagIndian: Cell = (put, w, h) => {
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      if (x > w - 5 && Math.abs(y + 0.5 - h / 2) < (x - (w - 5)) * 0.9) continue;
      let c: RGB = RED[1];
      if (x < 5 - Math.abs(y + 0.5 - h / 2)) c = [217, 138, 42];
      if (Math.hypot(x + 0.5 - 10, y + 0.5 - h / 2) < 2) c = CREAM;
      if ((x + y) % 7 === 0) c = [c[0] * 0.88, c[1] * 0.88, c[2] * 0.88];
      put(x, y, c);
    }
};

// original design: a square of patterned raffia cloth with a red border (matches flag.sa)
const flagSahel: Cell = (put, w, h) => {
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      if (x > w - 3 && y % 3 === 2) continue;
      let c: RGB = Math.abs((x % 6) - 3) + Math.abs((y % 6) - 3) <= 1 ? [74, 42, 24] : [169, 140, 90];
      if (y < 1 || y >= h - 1 || x < 1) c = RED[1];
      put(x, y, c);
    }
};

// smoked fish on a cord (forest coast drying racks): three split fish, head up, dark smoked brown
const driedFish: Cell = (put, w, h, v) => {
  for (let y = 0; y < h; y++) put(Math.floor(w / 2), y, [70, 58, 40]);
  for (let k = 0; k < 3; k++) {
    const y0 = 1 + k * 4 + (v ? 1 : 0);
    for (let y = 0; y < 4; y++)
      for (let x = 0; x < w; x++) {
        const half = y === 0 ? 1 : y === 3 ? 1.5 : 2.6;
        if (Math.abs(x + 0.5 - w / 2) > half) continue;
        const edge = Math.abs(x + 0.5 - w / 2) > half - 1;
        const base: RGB = v ? [120, 92, 60] : [104, 80, 58];
        put(x, y0 + y, edge ? [base[0] * 0.6, base[1] * 0.6, base[2] * 0.6] : y === 1 && x % 2 ? [176, 150, 112] : base);
      }
  }
};

// spice cargo of the Malabar coast: woven basket heaped with black pepper, one with turmeric /
// ginger, a tied jute sack (12 x 10 cells, ground line at the bottom)
const baskets: Cell = (put, w, h, v) => {
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const cx = x + 0.5 - w / 2;
      if (v < 2) {
        // basket: tapering woven body in the lower 6 rows, a heaped mound above
        const body = y >= 4 && Math.abs(cx) < 4.6 - (y - 4) * 0.18;
        const mound = y < 4 && (cx / 4.2) ** 2 + ((y - 4) / 3.2) ** 2 < 1;
        if (body) {
          const weave = (x + y) % 2 === 0;
          put(x, y, pick(BURLAP, clamp01((weave ? 0.62 : 0.42) - (y === 4 ? 0.25 : 0)), x, y, 0.3));
        } else if (mound) {
          const t = 0.45 - cx * 0.03 + ((x * 7 + y * 3) % 5 === 0 ? 0.25 : 0);
          put(x, y, v === 0 ? ([[34, 26, 22], [48, 36, 28], [66, 50, 36]] as RGB[])[Math.min(2, Math.floor(clamp01(t) * 3))] : ([[150, 98, 20], [196, 132, 30], [222, 168, 52]] as RGB[])[Math.min(2, Math.floor(clamp01(t) * 3))]);
        }
      } else {
        const body = (cx / (w / 2 - 0.4)) ** 2 + ((y + 0.5 - h / 2 - 0.6) / (h / 2 - 0.5)) ** 2 < 1;
        const neck = y < 3 && Math.abs(cx) < 1.4;
        if (!body && !neck) continue;
        let t = 0.55 - cx * 0.04 + ((x * 3 + y) % 4 === 0 ? -0.1 : 0);
        if (neck && y === 2) t = 0.15;
        put(x, y, pick(BURLAP, clamp01(t), x, y, 0.4));
      }
    }
};

// cargo: grain sack, wool bale, roped sack, small crate (each a 12 x 10 cell, ground line at the bottom)
const cargo: Cell = (put, w, h, v) => {
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const cx = x + 0.5 - w / 2;
      const cy = y + 0.5 - h / 2;
      if (v === 0 || v === 2) {
        // sack: rounded body, tied neck at the top
        const body = (cx / (w / 2 - 0.3)) ** 2 + ((cy - 0.8) / (h / 2 - 0.6)) ** 2 < 1;
        const neck = y < 3 && Math.abs(cx) < 1.6;
        if (!body && !neck) continue;
        let t = 0.62 - cx * 0.05 - cy * 0.03 + ((x * 3 + y) % 5 === 0 ? -0.1 : 0);
        if (neck && y === 2) t = 0.2;
        if (v === 2 && (y === 4 || Math.abs(cx) < 0.6)) t = 0.15; // rope round the sack
        put(x, y, pick(BURLAP, clamp01(t), x, y, 0.4));
      } else if (v === 1) {
        // bale: squarish, two cords, fibrous texture
        if (x < 1 || x > w - 2 || y < 1) continue;
        // mid-tone wool (a full-bright bale reads as a blank card), darker rim, burlap cords
        const rim = x === 1 || x === w - 2 || y === 1 || y === h - 1;
        const t = 0.42 + ((x + y * 2) % 4 === 0 ? -0.12 : 0) + ((x * 5 + y) % 7 === 0 ? 0.08 : 0) - cy * 0.04 - (rim ? 0.16 : 0);
        if (x === 4 || x === w - 5) put(x, y, pick(BURLAP, 0.15, x, y, 0.3));
        else put(x, y, pick(WOOL, clamp01(t + 0.2), x, y, 0.4));
      } else {
        // crate
        if (x < 1 || x > w - 2 || y < 1) continue;
        const border = x < 2 || x > w - 3 || y < 2 || y > h - 2;
        put(x, y, pick(WOOD, border ? 0.9 : y % 3 === 0 ? 0.35 : 0.65, x, y, 0.3));
      }
    }
};

const wheel: Cell = (put, w) => {
  const r = w / 2;
  for (let y = 0; y < w; y++)
    for (let x = 0; x < w; x++) {
      const dx = x + 0.5 - r;
      const dy = y + 0.5 - r;
      const d = Math.hypot(dx, dy);
      if (d > r) continue;
      if (d > r - 1.5) put(x, y, d > r - 0.7 ? IRON[2] : WOOD[2]);
      else if (d < 1.6) put(x, y, IRON[3]);
      else if (Math.abs(dx) < 0.6 || Math.abs(dy) < 0.6 || Math.abs(Math.abs(dx) - Math.abs(dy)) < 0.6) put(x, y, WOOD[3]);
    }
};

const anchor: Cell = (put, w, h) => {
  const cx = w / 2 - 0.5;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const dx = x - cx;
      const ring = y < 4 && Math.abs(Math.hypot(dx, y - 1.6) - 1.4) < 0.7;
      const shank = Math.abs(dx) < 0.8 && y >= 3 && y < h - 2;
      const stock = y === 5 && Math.abs(dx) < 4.5;
      const arm = y >= h - 6 && Math.abs(Math.hypot(dx, y - (h - 9)) - 6) < 0.9 && y > h - 8;
      const fluke = y >= h - 7 && y < h - 3 && Math.abs(Math.abs(dx) - 5.5) < 1.2;
      if (stock) put(x, y, WOOD[3]);
      else if (ring || shank || arm || fluke) put(x, y, IRON[ring ? 3 : (x + y) % 3 === 0 ? 3 : 2]);
    }
};

const ropeCoil: Cell = (put, w, h) => {
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const cx = (x + 0.5 - w / 2) / (w / 2);
      if (Math.abs(cx) > 1 - (y === 0 || y === h - 1 ? 0.15 : 0)) continue;
      const turn = (x + (y % 2) * 2) % 4;
      put(x, y, ROPE[turn === 0 ? 0 : turn === 1 ? 3 : 2]);
    }
};

const net: Cell = (put, w, h) => {
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const sag = Math.round(Math.sin(((x + 0.5) / w) * Math.PI) * 2);
      if (y < sag) continue;
      const knotRow = (y - sag) % 3 === 0;
      const knotCol = (x + Math.floor((y - sag) / 3)) % 3 === 0;
      if (y === sag) put(x, y, ROPE[1]); // head rope
      else if (knotRow && knotCol) put(x, y, ROPE[2]);
      else if (knotRow || knotCol) put(x, y, (x + y) % 2 ? ROPE[1] : ROPE[0]);
      if (y === sag + 1 && x % 6 === 3) {
        put(x, y, hex('#c9a46a')); // cork floats
        put(x + 1, y, hex('#a7844e'));
      }
    }
};

const treadwheel: Cell = (put, w) => {
  const r = w / 2;
  for (let y = 0; y < w; y++)
    for (let x = 0; x < w; x++) {
      const dx = x + 0.5 - r;
      const dy = y + 0.5 - r;
      const d = Math.hypot(dx, dy);
      if (d > r) continue;
      const a = Math.atan2(dy, dx);
      if (d > r - 3) {
        // rim with treads (slats)
        const slat = Math.floor(((a + Math.PI) / (Math.PI * 2)) * 36) % 2 === 0;
        put(x, y, d > r - 1 ? WOOD[1] : slat ? WOOD[3] : WOOD[2]);
      } else if (d < 2.2) put(x, y, IRON[2]);
      else if (Math.abs(Math.sin(a * 4)) < 0.9 / Math.max(1, d * 0.35)) put(x, y, WOOD[2]); // eight spokes
    }
};

const PAINTERS: Record<string, Cell> = {
  laundry,
  bunting,
  'shop-signs': signs,
  'flag-iberian': flagIberian,
  'flag-arabian': flagArabian,
  'flag-swahili': flagSwahili,
  'flag-indian': flagIndian,
  'flag-sahel': flagSahel,
  cargo,
  wheel,
  anchor,
  'rope-coil': ropeCoil,
  net,
  treadwheel,
  baskets,
  'dried-fish': driedFish,
};

function paintRegion(target: PixCore, r: PropAtlasRegion, painter: Cell, ox: number, oy: number): void {
  for (let v = 0; v < r.variants; v++) {
    const x0 = ox + v * (r.w + 1);
    painter((x, y, c) => {
      if (x >= 0 && y >= 0 && x < r.w && y < r.h) target.put(x0 + x, oy + y, c);
    }, r.w, r.h, v);
  }
}

/** The whole atlas texture (transparent where nothing is painted). */
export function paintPropAtlas(): PixCore {
  const p = new PixCore(PROP_ATLAS_W, PROP_ATLAS_H);
  for (const [id, r] of Object.entries(PROP_ATLAS)) paintRegion(p, r, PAINTERS[id], r.x, r.y);
  return p;
}

/** One region as its own strip image (public/props/<id>.png). */
export function paintPropAtlasStrip(id: string): PixCore {
  const r = PROP_ATLAS[id];
  if (!r || !PAINTERS[id]) throw new Error(`no prop atlas "${id}"`);
  const p = new PixCore(r.variants * r.w + (r.variants - 1), r.h);
  paintRegion(p, r, PAINTERS[id], 0, 0);
  return p;
}
