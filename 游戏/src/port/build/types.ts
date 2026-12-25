// Contracts between the port builder, the shared building pipeline and the style modules.
import type * as THREE from 'three';
import type { TreeSpriteId } from '../../art/trees';
import type { Geo, Kit, Tint } from '../kit';
import type { Building, BuildingKind, CellProp, CellType, FeatureId, PortLayout, RoofType, Side, StyleId, TreeVariant } from '../layout';
import type { Face } from './geom';
import type { MatKey, Materials } from './materials';
import type { ShipFlavor } from './ships';
import type { variantChoices } from './seed';

export const WHITE: Tint = [1, 1, 1];

/** shared species (variants 6.., art/trees2.ts): the same tree in every style; tropical ones, then the Japanese cherry and maple, the willow, two broadleaves of trees.ts for styles whose own six are southern, and the East Asian pine */
export const SHARED_SPRITES = ['coconut', 'oilpalm', 'mangrove', 'kapok', 'baobab', 'banana', 'areca', 'sakura', 'maple', 'willow', 'poplar', 'broadleaf', 'redpine'] as const;
/** A style's tree sprite for a variant: its own six (0..5), the shared species from 6. */
export const treeOf = (own: readonly string[], v: number): string => (v >= 6 ? SHARED_SPRITES[v - 6] : own[v]) as string;


/** Port-wide build context. `cell`/`elev` see through land edges (clamped), water elsewhere. */
export interface PortCtx {
  L: PortLayout;
  kit: Kit;
  mats: Materials;
  K(m: MatKey, tint?: Tint): Geo;
  inGrid(x: number, z: number): boolean;
  cell(x: number, z: number): CellType;
  elev(x: number, z: number): number;
  buildingAt(x: number, z: number): Building | undefined;
  propAt(x: number, z: number): CellProp | undefined;
  lanterns: THREE.Vector3[];
  /** the flag registered for this one building (styles/index.ts OWN_FLAG), if any */
  ownFlag?: string;
  /** adds a camera-facing tree billboard (merged into one mesh) */
  tree(x: number, z: number, y: number, sprite: TreeSpriteId, flip?: boolean): void;
  /** the port-level style kit */
  port: StyleKit;
}

export interface Surface {
  mat: MatKey;
  tint: Tint;
}

/** Per-building context handed to style parts. */
export interface BCtx {
  P: PortCtx;
  b: Building;
  S: StyleKit;
  r: () => number;
  ch: ReturnType<typeof variantChoices>;
  x0: number;
  x1: number;
  z0: number;
  z1: number;
  base: number;
  fh: number;
  floors: number;
  /** top of the walls (eave line) */
  H: number;
  F: Record<Side, Face>;
  /** the façade the camera sees (south) */
  front: Face;
  doorF: Face;
  wall: Surface;
  trim: Surface;
  /** explicit features + features the kind implies in this style */
  feats: Set<FeatureId>;
  /** ground-floor recess depth on the front (arcade), 0 = none */
  arcade: number;
  /** wall top including any parapet */
  parapetTop: number;
  /** highest roof point, set by the roof builder */
  roofTop: number;
  /** ridge info for chimneys etc. (null for flat roofs / domes) */
  ridge: { y: number; alongX: boolean; a0: number; a1: number; cm: number } | null;
  /** window column centres on the front face (filled by the openings part, used by balconies etc.) */
  cols: number[];
  /** arcade bay centres on the front (set by arcadeFront) */
  arcadeCols: number[];
  /** door position along its face (the arcade may snap it onto a bay centre) */
  doorT: number;
  K(m: MatKey, tint?: Tint): Geo;
}

export type Part = (c: BCtx) => void;

/** Where a tower-proportioned building puts its crown (belfry + spire / turreted parapet). */
export interface TowerPlan {
  /** crown square (side = the footprint's short side) at the front end of an elongated footprint */
  x0: number;
  x1: number;
  z0: number;
  z1: number;
  side: number;
  crown: 'belfry' | 'battlements';
}

/** One style's building vocabulary. Records are exhaustive: appending a registry id is a compile error until every style handles it. */
export interface StyleParts {
  /** wall + trim surfaces for the designer's wall choice */
  surfaces(b: Building, ch: BCtx['ch']): { wall: Surface; trim: Surface };
  /** features each kind implies in this style */
  kindFeatures: Partial<Record<BuildingKind, FeatureId[]>>;
  /** adjust the building before construction (e.g. force a gable end toward the camera) */
  prepare?(b: Building): Building;
  shell: Part;
  openings: Part;
  roof: Record<RoofType, Part>;
  features: Record<FeatureId, Part>;
  kinds: Record<BuildingKind, Part>;
  /**
   * Tower-proportioned buildings with `belltower` / `crenellated` (see common.ts towerPlan): the whole
   * building (shaft, openings, crown). Replaces shell, openings, roof, those two features and the kind
   * dressing; the designer's roof choice is ignored for such towers.
   */
  tower: (c: BCtx, t: TowerPlan) => void;
}

export interface StyleKit {
  id: StyleId;
  parts: StyleParts;
  lantern(P: PortCtx, cx: number, cz: number, h: number): void;
  cityWall(P: PortCtx, x: number, z: number, h: number): void;
  tower(P: PortCtx, x: number, z: number, h: number): void;
  fountain(P: PortCtx, cx: number, cz: number, h: number): void;
  well(P: PortCtx, cx: number, cz: number, h: number): void;
  jars(P: PortCtx, cx: number, cz: number, h: number, seed: number): void;
  /** low parapet on cell (x, z) (see props.ts balustrade) */
  balustrade(P: PortCtx, x: number, z: number, h: number): void;
  /** walk-through gate arch on cell (x, z) of a wall line (see props.ts gateArch) */
  gate(P: PortCtx, x: number, z: number, h: number): void;
  /** market stall (optional: styles without one use the shared striped-awning stall in props.ts) */
  stall?(P: PortCtx, cx: number, cz: number, h: number): void;
  /** hull / rig flavour of this style's ships (ships.ts) */
  shipFlavor: ShipFlavor;
  /** flag flown by the local ships when the kit borrows another kit's hulls (junks keep their own) */
  shipFlag?: string;
  /** atlas id of this style's flag (tower props, harbour offices) */
  flag: string;
  treeSprite(v: TreeVariant): TreeSpriteId;
  /** trees scattered on land beyond `land` edges */
  wildTrees: TreeSpriteId[];
  /** what paved edge cells turn into a few cells beyond a `land` edge */
  country: Exclude<CellType, 'water'>;
  /** colour of the bare earth here, multiplied over the shared brown (red laterite, say) */
  soil?: Tint;
  /** the same for sand (white coral beaches) */
  sand?: Tint;
  /** what a drop of half a level or more shows under soft ground (default: a dressed-stone wall) */
  cliff?: {
    mat: MatKey;
    tint?: Tint;
    /** bare earth higher than this shows the stone on top as well: a rock dome */
    above?: number;
  };
}
