import { doorCell, type PortLayout } from '../../port/layout.ts';

/** 插了旗的那家店（或码头）门口在哪 */
export function 店处(L: PortLayout, id: string): [number, number] | null {
  if (id === '码头') { const s = L.spots.find((q) => q.kind === 'berth'); return s?.x !== undefined && s.z !== undefined ? [s.x + 0.5, s.z + 0.5] : null; }
  const b = L.buildings.find((q) => q.id === id); if (!b) return null; const d = doorCell(b); return b.door === 'south' ? [b.x + b.w / 2, b.z + b.d + 0.6] : [d.x + 0.5, d.z + 0.5];
}
