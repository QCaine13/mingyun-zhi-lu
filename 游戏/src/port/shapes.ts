// Styles whose roofs, crowns and towers are listed piece by piece as plain numbers: the kit
// (build/styles/<id>.ts) draws the list, heights.ts measures the same list, so they cannot drift apart.
// english.ts was the first to work this way; every style added after it does too.
import type { Building } from './layout.ts';
import type { EnMass } from './englishShape.ts';
import type { StyleHeights } from './heights.ts';
import { frenchShape } from './frenchShape.ts';
import { italianShape } from './italianShape.ts';
import { japaneseShape } from './japaneseShape.ts';
import { koreanShape } from './koreanShape.ts';
import { malayShape } from './malayShape.ts';
import { newworldShape } from './newworldShape.ts';
import { northernShape } from './northernShape.ts';
import { ottomanShape } from './ottomanShape.ts';
import { ryukyuanShape } from './ryukyuanShape.ts';

/** same primitives as the English kit (box / drum or cone / dome); `role` is the kit's own business */
export type Mass = EnMass extends infer M ? (M extends { role: unknown } ? Omit<M, 'role'> & { role: string } : never) : never;
export interface Square { x0: number; x1: number; z0: number; z1: number; side: number; crown: 'belfry' | 'battlements' }
export interface Shape {
  /** the generic numbers (roof pitch, eaves, parapets): the roof under the masses is measured with these */
  heights: StyleHeights;
  /** adjust the building before construction (the kit's `prepare` must be this same function) */
  prepare(b: Building): Building;
  /** everything that stands on (or beside) the plain walls and roof. `tw` is set for tower-proportioned buildings: a belfry tower is its walls (footprint box to the eaves) plus these pieces */
  masses(b: Building, ch: { ornament: number }, tw: Square | null, base: number): Mass[];
}
export const SHAPES = { northern: northernShape, italian: italianShape, ottoman: ottomanShape, japanese: japaneseShape, french: frenchShape, korean: koreanShape, ryukyuan: ryukyuanShape, malay: malayShape, newworld: newworldShape } as const satisfies Record<string, Shape>;
