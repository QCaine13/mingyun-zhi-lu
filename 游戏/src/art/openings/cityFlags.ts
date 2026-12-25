// Flags of single cities that share a building kit with another country's city (styles/index.ts portKit).
// Same format as art/atlas.ts. Simplified designs from general knowledge, not exact copies of real flags.
import { hex } from '../pixel';
import type { Openings } from './italian';

const RED = ['#b23228', '#a02a22'], WHITE = ['#ece8dc', '#dcd6c6'], BLUE = ['#2f5f94', '#28527f'], GOLD = ['#e0b544', '#c99a35'], GREEN = ['#2f7a4c', '#28693f'], BLACK = ['#2a2a2e', '#222226'];
/** a flag from a picker: which cloth at (x, y); a slight weave as in the older flags */
const flag = (at: (x: number, y: number) => string[]): Openings[string] => [24, 14, (c, _e, w, h) => {
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) c.set(x, y, hex(at(x, y)[(x + y) % 5 === 0 ? 1 : 0]));
}];
const cross = (x: number, y: number, cx: number, cy: number) => (x === cx && Math.abs(y - cy) < 2) || (y === cy && Math.abs(x - cx) < 2);

export const cityFlags: Openings = {
  // Livorno, the Grand Duke of Tuscany's port: white field, red cross with knobbed ends
  'flag.livorno': flag((x, y) => {
    const dx = Math.abs(x - 11.5), dy = Math.abs(y - 6.5);
    return (dx < 1 && dy < 5) || (dy < 1 && dx < 5) || (dx < 2 && dy > 3.4 && dy < 5) || (dy < 2 && dx > 3.4 && dx < 5) ? RED : WHITE;
  }),
  // Stockholm: blue with a yellow cross set towards the hoist
  'flag.stockholm': flag((x, y) => ((x > 6 && x < 10) || (y > 5 && y < 8) ? GOLD : BLUE)),
  // Marseille: a blue cross on white
  'flag.marseille': flag((x, y) => ((x > 9 && x < 14) || (y > 4 && y < 9) ? BLUE : WHITE)),
  // Rotterdam: green, white, green
  'flag.rotterdam': flag((_x, y) => (y > 4 && y < 9 ? WHITE : GREEN)),
  // Middelburg: the gold castle of its arms on red
  'flag.middelburg': flag((x, y) => { const d = Math.abs(x - 11.5); return (y > 6 && y < 12 && d < 6 && !(y > 8 && d < 1)) || (y > 3 && y < 7 && (d < 1.6 || (d > 3.6 && d < 6))) ? GOLD : RED; }),
  // Barcelona: St George's cross and the red and gold bars, quartered
  'flag.barcelona': flag((x, y) => { const a = x < 12, b = y < 7; return a === b ? ((a ? x > 4 && x < 7 : x > 16 && x < 19) || (b ? y === 3 : y === 10) ? RED : WHITE) : Math.floor((a ? x : x - 12) / 1.7) % 2 ? RED : GOLD; }),
  // Genoa: St George's red cross on white, thicker than Marseille's
  'flag.genoa': flag((x, y) => ((x > 9 && x < 14) || (y > 4 && y < 9) ? RED : WHITE)),
  // Denmark and Norway: red with a white cross set towards the hoist
  'flag.denmark': flag((x, y) => ((x > 6 && x < 10) || (y > 5 && y < 8) ? WHITE : RED)),
  // Ducal Prussia: a black eagle on white
  'flag.prussia': flag((x, y) => { const d = Math.abs(x - 11.5); return (d < 1.6 && y > 1 && y < 12) || (y > 2 && y < 8 && d < 7 && d > 1.6 && y > 1.2 + d * 0.35 && !(y > 5 && Math.floor(d) % 2 === 0)) || (y > 9 && y < 12 && d < 3.6) ? BLACK : WHITE; }),
  // Ryukyu: the king's three commas on white, for the tribute ships at Fuzhou
  'flag.ryukyu': flag((x, y) => { const dx = x - 11.5, dy = (y - 6.5) * 1.05, r = Math.hypot(dx, dy); const a = (((Math.atan2(dy, dx) * 1.5) / Math.PI + r * 0.16) % 1 + 1) % 1; return r < 6 && r > 0.8 && a < 0.62 ? RED : WHITE; }),
  // Danzig: red, two white crosses under a crown near the hoist
  'flag.danzig': flag((x, y) => (cross(x, y, 6, 11) || cross(x, y, 6, 7) ? WHITE : (y === 4 && x > 3 && x < 9) || (y === 3 && x % 2 === 0 && x > 3 && x < 9) ? GOLD : RED)),
};
