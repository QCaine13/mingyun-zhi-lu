// Where the workshop shows a prop: a small neutral stage (the prop alone on a cobbled tile, with
// what its placement needs — a host house for wall / roof props, two poles or two facing houses for
// a span, a pond for water props) and a spot for the hero as a scale figure; and "try it in a port":
// the nearest place around a point where the prop validates. Pure (ops + validation): the caller
// registers the draft definition first (the validator reads the prop registry).
import { applyOps, createPort, type PortOp } from '../../port/ops.ts';
import type { PortLayout, StyleId } from '../../port/layout.ts';
import type { PropDef } from '../../props/types.ts';
import { tryOps } from '../edit.ts';

export interface Stage {
  layout: PortLayout;
  /** camera target (world, cell units) */
  focus: { x: number; z: number };
  /** the hero's feet (scale figure) */
  hero: { x: number; z: number };
  /** index of the staged prop in layout.props */
  index: number;
  /** why the prop could not be staged (the stage then shows only the ground), else null */
  problem: string | null;
}

export const STAGE_W = 14;
export const STAGE_D = 12;

/** The stage for a definition; `params` / `rot` / `h` as a placed prop would carry them. */
export function buildStage(def: PropDef, opts: { style: StyleId; params?: Record<string, unknown>; rot?: number }): Stage {
  let L = createPort({ name: '道具工坊转台', width: STAGE_W, depth: STAGE_D, ground: 'cobble', style: opts.style });
  const base: PortOp[] = [{ op: 'setSpawn', x: 1.5, z: STAGE_D - 1.5 }];
  const pl = def.placement;
  const house = (id: string, x: number, z: number, w: number, d: number): PortOp => ({ op: 'addBuilding', building: { id, kind: 'house', x, z, w, d, floors: 2, roof: 'gable', wall: 'plaster', door: 'north' } });
  const params = opts.params ?? {};
  let prop: Record<string, unknown>;
  let focus = { x: 7, z: 6 };
  let hero = { x: 5.5, z: 6.5 };
  switch (pl.kind) {
    case 'rect':
      prop = { x: 6, z: 5, ...(opts.rot ? { rot: opts.rot } : {}) };
      focus = { x: 7, z: 6 };
      hero = { x: 4.6, z: 6.6 };
      break;
    case 'wall':
    case 'roof':
      base.push(house('host', 4, 2, 6, 4));
      prop = { attach: { building: 'host', side: pl.kind === 'wall' ? 'south' : 'roof', t: 0.5, h: pl.kind === 'wall' ? 2.4 : 5.4 } };
      focus = { x: 7, z: pl.kind === 'wall' ? 6 : 4 };
      hero = { x: 5.5, z: 7.5 };
      break;
    case 'span': {
      const len = Math.round(Math.min(pl.maxLength, Math.max(pl.minLength, 4)));
      const x0 = Math.floor(7 - len / 2);
      if (pl.anchors.includes('pole')) prop = { span: [{ x: x0, z: 6, h: 3 }, { x: x0 + len, z: 6, h: 3 }] };
      else {
        base.push(house('span-w', x0 - 3, 4, 3, 4), house('span-e', x0 + len, 4, 3, 4));
        prop = { span: [{ building: 'span-w', side: 'east', t: 0.5, h: 2.6 }, { building: 'span-e', side: 'west', t: 0.5, h: 2.6 }] };
      }
      focus = { x: x0 + len / 2 + 0.5, z: 6.5 };
      hero = { x: x0 + len / 2 + 0.5, z: 8.5 };
      break;
    }
    case 'free-water':
      base.push({ op: 'paint', rect: { x: 4, z: 3, w: 6, d: 6 }, ground: 'water', level: 0 });
      prop = { x: 7, z: 6 };
      focus = { x: 7, z: 6 };
      hero = { x: 3.5, z: 6.5 };
      break;
    default:
      prop = { x: 6, z: 5, ...(opts.rot ? { rot: opts.rot } : {}) };
      focus = { x: 6.5, z: 5.5 };
      hero = { x: 4.8, z: 5.6 };
  }
  L = applyOps(L, base);
  const r = tryOps(L, [{ op: 'addProp', prop: { type: def.id, ...params, ...prop } as never }]);
  if (!r.ok) return { layout: L, focus, hero, index: -1, problem: r.problem };
  return { layout: r.layout, focus, hero, index: r.layout.props.length - 1, problem: null };
}

/**
 * The layout with one copy of the prop placed as close as possible to (cx, cz): cell / rect / water
 * props on the nearest cell where they validate; wall props on the nearest building wall; span props
 * between two poles 3 cells apart (or the two nearest facing walls when poles are not allowed).
 * Null if nothing within ~12 cells works.
 */
export function placeNear(L: PortLayout, def: PropDef, cx: number, cz: number, params: Record<string, unknown> = {}): { layout: PortLayout; at: { x: number; z: number } } | null {
  const pl = def.placement;
  const add = (fields: Record<string, unknown>) => tryOps(L, [{ op: 'addProp', prop: { type: def.id, ...params, ...fields } as never }]);
  const ring: [number, number][] = [];
  for (let r = 0; r <= 12; r++) for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) if (Math.max(Math.abs(dx), Math.abs(dz)) === r) ring.push([cx + dx, cz + dz]);
  if (pl.kind === 'wall' || pl.kind === 'roof') {
    const bs = [...L.buildings].sort((a, b) => Math.hypot(a.x + a.w / 2 - cx, a.z + a.d / 2 - cz) - Math.hypot(b.x + b.w / 2 - cx, b.z + b.d / 2 - cz)).slice(0, 12);
    for (const b of bs)
      for (const side of pl.kind === 'roof' ? ['roof'] : ['south', 'east', 'west', 'north'])
        for (const t of [0.5, 0.3, 0.7]) {
          const top = b.floors * b.floorHeight;
          const r = add({ attach: { building: b.id, side, t, h: pl.kind === 'roof' ? top + 1 : Math.min(2.4, top - 0.2) } });
          if (r.ok) return { layout: r.layout, at: { x: b.x + b.w / 2, z: b.z + b.d + 1 } };
        }
    return null;
  }
  if (pl.kind === 'span') {
    const len = Math.round(Math.min(pl.maxLength, Math.max(pl.minLength, 3)));
    if (pl.anchors.includes('pole'))
      for (const [x, z] of ring) {
        const r = add({ span: [{ x, z, h: 3 }, { x: x + len, z, h: 3 }] });
        if (r.ok) return { layout: r.layout, at: { x: x + len / 2, z: z + 1 } };
      }
    return null;
  }
  for (const [x, z] of ring) {
    const r = add(pl.kind === 'free-water' ? { x: x + 0.5, z: z + 0.5 } : { x, z });
    if (r.ok) return { layout: r.layout, at: { x: x + 0.5, z: z + 1.5 } };
  }
  return null;
}
