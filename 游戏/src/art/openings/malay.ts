// Doors, windows, signs and the flag of the malay kit (styles/malay.ts). Same format as openings/japanese.ts.
// Every id starts with `ma.` (or is the flag), so the packer puts this kit after everything before it.
// The atlas is nearly full: the kit borrows its doors and barred windows, only the streamer is its own.
import { type Pix, hex } from '../pixel';

export const malayOpenings: Record<string, [w: number, h: number, draw: (color: Pix, emissive: Pix) => void]> = {
  // a long plain strip of madder-dyed cloth with a frayed swallow tail: no country's flag
  'flag.malay': [28, 9, (c) => {
    for (let y = 0; y < 9; y++) for (let x = 0; x < 28; x++) {
      if (x > 27 - Math.max(0, 6 - Math.abs(y - 4) * 1.7)) continue;
      c.set(x, y, hex(y === 0 || y === 8 ? '#7c3324' : (x * 3 + y * 5) % 11 === 0 ? '#93402d' : '#a84a34'));
    }
  }],
};
