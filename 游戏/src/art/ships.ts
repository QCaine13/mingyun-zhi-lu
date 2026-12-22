// Ship surfaces: tintable hull planking with wales, and sailcloth with panel seams.
import { Pix, clamp01, pick, ramp, rng, valueNoise } from './pixel';

/** Neutral mid-brown carvel planking (tinted per ship: tarred, oiled teak, painted strakes). v = world height. */
export function shipHull(): Pix {
  const S = 32;
  const p = new Pix(S, S);
  const pal = ramp('#3b3632', '#56504a', '#706962', '#8a837a', '#a39b90', '#bab2a6');
  const n = valueNoise(S, 4, 311);
  for (let y = 0; y < S; y++) {
    const strake = Math.floor(y / 4);
    const ly = y % 4;
    const wale = y % 16 >= 12; // a thicker, darker wale every unit
    const butt = Math.floor(rng(strake * 13 + 5)() * S);
    for (let x = 0; x < S; x++) {
      let v = 0.5 + (rng(strake * 7 + Math.floor((x + butt) / 16))() - 0.5) * 0.18 + (n(x, y) - 0.5) * 0.1;
      if (wale) v -= 0.22;
      if (ly === 3) v -= 0.25; // seam shadow
      if (ly === 0) v += 0.1;
      if ((x + butt) % 16 === 0) v -= 0.2; // plank butt
      if (wale && ly === 0 && y % 16 === 12) v += 0.18;
      p.set(x, y, pick(pal, clamp01(v), x, y, 0.4));
    }
  }
  return p;
}

/** Off-white sailcloth: vertical cloths sewn every half unit, faint weathering. */
export function sailcloth(): Pix {
  const S = 32;
  const p = new Pix(S, S);
  const pal = ramp('#8f877a', '#aaa293', '#c2baa9', '#d6cfbe', '#e6e0d0', '#f1ecdf');
  const n = valueNoise(S, 4, 321);
  const m = valueNoise(S, 8, 322);
  for (let y = 0; y < S; y++)
    for (let x = 0; x < S; x++) {
      let v = 0.68 + (n(x, y) - 0.5) * 0.18 + (m(x, y) - 0.5) * 0.08;
      if (x % 8 === 0) v -= 0.16; // seam
      if (x % 8 === 1) v += 0.05;
      if (y % 16 === 15) v -= 0.06; // reef band
      p.set(x, y, pick(pal, clamp01(v), x, y, 0.4));
    }
  return p;
}
