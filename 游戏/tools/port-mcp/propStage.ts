// animate_prop's stage: a small throw-away port holding ONE placed copy of a prop definition (and
// what its placement needs: a host building for wall / roof props, poles or two facing walls for a
// span), two lanterns for the night shot, the hero parked in a corner. The tool writes it as
// <ports>/prop-stage.json, asks the dev server's app tab for the shots, and deletes it again.
import { applyOps, createPort, type PortOp } from '../../src/port/ops.ts';
import type { PortLayout, StyleId } from '../../src/port/layout.ts';
import type { PropDef } from '../../src/props/types.ts';

export const STAGE_ID = 'prop-stage';

export interface Stage {
  layout: PortLayout;
  /** view target (cell coordinates, floats) */
  focus: { x: number; z: number };
  /** where the hero stands (out of the way) */
  hero: { x: number; z: number };
  /** a short description of the set-up */
  setup: string;
}

export function buildStage(def: PropDef, opts: { style: StyleId; params?: Record<string, unknown>; rot?: number; spanLength?: number; h?: number }): Stage {
  const L0 = createPort({ name: '道具预览台（临时）', width: 26, depth: 22, ground: 'cobble', style: opts.style });
  // the spawn (centre by default) moves to the hero's corner, out of the prop's way
  const ops: PortOp[] = [{ op: 'setSpawn', x: 1, z: 20 }];
  const params = opts.params ?? {};
  const pl = def.placement;
  // everything below is laid out for an 18 x 16 plot, shifted into the middle of the 26 x 22 stage
  // (cobbles all round, no sky or water at the edges of the shots)
  const DX = 4;
  const DZ = 3;
  const house = (id: string, x: number, z: number, w: number, d: number, floors = 2) =>
    ({ op: 'addBuilding', building: { id, kind: 'house', x: x + DX, z: z + DZ, w, d, floors, roof: 'gable', wall: 'plaster', door: 'north' } }) as unknown as PortOp;
  const shift = (f: Record<string, unknown>): Record<string, unknown> => {
    const o: Record<string, unknown> = { ...f };
    if (typeof o.x === 'number') o.x += DX;
    if (typeof o.z === 'number') o.z += DZ;
    if (Array.isArray(o.span)) o.span = (o.span as Record<string, unknown>[]).map((a) => ('building' in a ? a : { ...a, x: (a.x as number) + DX, z: (a.z as number) + DZ }));
    return o;
  };
  const prop = (fields: Record<string, unknown>) => ({ op: 'addProp', prop: { type: def.id, ...params, ...shift(fields) } }) as unknown as PortOp;
  let focus = { x: 9, z: 8 };
  let setup = '';
  switch (pl.kind) {
    case 'cell':
      ops.push(prop({ x: 9, z: 8, ...(opts.rot ? { rot: opts.rot } : {}) }));
      focus = { x: 9.5, z: 8.5 };
      setup = `cell prop at 13,11${opts.rot ? ` rot ${opts.rot}` : ''}`;
      break;
    case 'rect': {
      const turned = opts.rot === 90 || opts.rot === 270;
      const w = turned ? pl.d : pl.w;
      const d = turned ? pl.w : pl.d;
      ops.push(prop({ x: 8, z: 7, ...(opts.rot ? { rot: opts.rot } : {}) }));
      focus = { x: 8 + w / 2, z: 7 + d / 2 };
      setup = `${pl.w}x${pl.d} rect prop at 12,10${opts.rot ? ` rot ${opts.rot}` : ''}`;
      break;
    }
    case 'wall':
    case 'roof': {
      ops.push(house('host', 6, 3, 6, 4));
      const h = opts.h ?? (pl.kind === 'wall' ? 2.4 : 5.4);
      ops.push(prop({ attach: { building: 'host', side: pl.kind === 'wall' ? 'south' : 'roof', t: 0.5, h } }));
      focus = { x: 9, z: pl.kind === 'wall' ? 7.5 : 5 };
      setup = `${pl.kind} prop on a 6x4 two-floor house (${pl.kind === 'wall' ? 'south wall' : 'roof'}, t 0.5, h ${h})`;
      break;
    }
    case 'span': {
      const len = Math.round(Math.min(pl.maxLength, Math.max(pl.minLength, opts.spanLength ?? 5)));
      const h = opts.h ?? 3;
      const x0 = Math.floor(9 - len / 2);
      if (pl.anchors.includes('pole')) {
        ops.push(prop({ span: [{ x: x0, z: 9, h }, { x: x0 + len, z: 9, h }] }));
        setup = `span of ${len} between two poles (h ${h})`;
      } else {
        // two houses whose facing walls are len apart
        ops.push(house('span-w', x0 - 4, 7, 4, 4), house('span-e', x0 + len, 7, 4, 4));
        ops.push(prop({ span: [{ building: 'span-w', side: 'east', t: 0.6, h }, { building: 'span-e', side: 'west', t: 0.6, h }] }));
        setup = `span of ${len} between two house walls (h ${h})`;
      }
      focus = { x: x0 + len / 2 + 0.5, z: 9.5 };
      break;
    }
    case 'free-water':
      throw new Error('animate_prop: free-water definitions (boats) are not staged yet — use screenshot_port on a port with water');
  }
  const lx = Math.round(focus.x);
  const lz = Math.min(14, Math.round(focus.z) + 3);
  ops.push({ op: 'addProp', prop: shift({ type: 'lantern', x: lx - 3, z: lz }) } as unknown as PortOp, { op: 'addProp', prop: shift({ type: 'lantern', x: lx + 3, z: lz }) } as unknown as PortOp);
  const layout = applyOps(L0, ops);
  return { layout, focus: { x: focus.x + DX, z: focus.z + DZ }, hero: { x: 1.5, z: 20.5 }, setup };
}
