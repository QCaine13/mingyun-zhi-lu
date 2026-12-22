// Style registry: StyleId -> kit. Styles without a kit (registry `ready: false`) fall back to Iberian.
// Adding a style = one module in this folder + one entry here + `ready: true` in port/styles.ts.
import type { StyleId } from '../../layout';
import type { StyleKit } from '../types';
import { arabian } from './arabian';
import { chinese } from './chinese';
import { english } from './english';
import { iberian } from './iberian';
import { indian } from './indian';
import { sahel } from './sahel';
import { swahili } from './swahili';

const KITS: Partial<Record<StyleId, StyleKit>> = { iberian, arabian, swahili, indian, sahel, chinese, english };

export const FALLBACK_STYLE: StyleId = 'iberian';

export function styleKit(id: StyleId): StyleKit {
  return KITS[id] ?? iberian;
}

/** ids that have a dedicated kit (must equal the registry's `ready` styles; checked in the browser test hook) */
export const KIT_IDS = Object.keys(KITS) as StyleId[];
