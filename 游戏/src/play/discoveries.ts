// Geographic discovery proximity check (anti-tunneling: radius >= 26 nm >> per-tick distance ~1.5 nm).
import { distanceNm, type LonLat } from '../world/grid.ts';
import { DISCOVERIES, type DiscoveryDef } from './catalog.ts';

export function checkDiscoveries(at: LonLat, alreadyFound: ReadonlySet<string>): DiscoveryDef[] {
  const fresh: DiscoveryDef[] = [];
  for (const d of DISCOVERIES) {
    if (alreadyFound.has(d.id)) continue;
    if (distanceNm(at, d.location) <= d.radiusNm) {
      fresh.push(d);
    }
  }
  return fresh;
}
