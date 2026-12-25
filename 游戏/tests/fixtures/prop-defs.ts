// Prop definitions used by the prop tests (never written into src/content/props).
import type { PropDef } from '../../src/props/types.ts';

type Raw = Omit<PropDef, 'builder' | 'params' | 'animation'> & Partial<Pick<PropDef, 'builder' | 'params' | 'animation'>>;
const def = (d: Raw) => d as unknown as Record<string, unknown>;

/** a hanging shop sign on a wall: bracket + swinging board */
export const SHOP_SIGN = def({
  format: 1,
  id: 'shop-sign',
  label: '店招',
  category: 'motion',
  placement: { kind: 'wall' },
  traits: { surface: 'land', blocks: false, occluderHeight: null },
  parts: [
    { id: 'bracket', shape: 'box', material: 'iron', at: [0, 0, 0.3], size: [0.06, 0.06, 0.6] },
    { id: 'board', shape: 'card', material: 'ornament', at: [0, -0.35, 0.5], size: [0.6, 0.5] },
  ],
  animation: [{ part: 'board', motion: 'sway', amplitude: 0.12, frequency: 0.4, pivot: 'top', axis: 'x', followsWind: true }],
  styles: { iberian: {}, arabian: { tints: { board: ['#c08040', '#3f5f7a'] } }, swahili: {}, indian: {}, sahel: {}, chinese: {}, english: {}, northern: {}, italian: {}, ottoman: {}, japanese: {}, french: {}, korean: {}, ryukyuan: {}, malay: {}, newworld: {} },
  budget: { triangles: 40 },
});

/** a laundry line between two walls or poles */
export const LAUNDRY_LINE = def({
  format: 1,
  id: 'laundry-line',
  label: '晾衣绳',
  category: 'motion',
  placement: { kind: 'span', minLength: 2, maxLength: 7, anchors: ['wall', 'pole'] },
  traits: { surface: 'land', blocks: false, occluderHeight: null },
  parts: [
    { id: 'rope', shape: 'catenary', material: 'timber', sag: 0.25, thickness: 0.04 },
    { id: 'cloth', shape: 'cards-along', material: 'canvas', spacing: [0.5, 0.9], height: [0.5, 0.9], seedVariants: 6 },
  ],
  animation: [{ part: 'cloth', motion: 'sway', pivot: 'top', amplitude: 0.1, frequency: 0.6, followsWind: true }],
  styles: {
    iberian: { tints: { cloth: ['#e8e1cf', '#c9d4e0', '#d8b0a0'] } },
    arabian: { tints: { cloth: ['#d8c39a', '#a85c3a', '#3f5f7a'] }, parts: { cloth: { height: [0.7, 1.2] } } },
    swahili: {},
    indian: {},
    sahel: {},
    english: {},
    northern: {},
    italian: {},
    ottoman: {},
    japanese: {}, french: {}, korean: {}, ryukyuan: {}, malay: {}, newworld: {},
    chinese: {},
  },
  budget: { triangles: 120 },
  showAt: ['dawn', 'day', 'dusk'],
  notes: '阿尔法玛巷子：两侧房屋二层窗下。',
});

/** a 2x2 treadwheel crane (rect, rotatable, blocking, tall) */
export const CRANE = def({
  format: 1,
  id: 'treadwheel-crane',
  label: '踏轮起重机',
  category: 'harbor',
  placement: { kind: 'rect', w: 2, d: 1 },
  traits: { surface: 'land', blocks: true, occluderHeight: 4 },
  params: [{ id: 'load', label: '吊货', type: 'enum', values: ['none', 'net', 'barrel'], default: 'none', write: 'non-default' }],
  parts: [
    { id: 'frame', shape: 'box', material: 'timber', at: [0, 0, 0], size: [1.8, 3.6, 0.8] },
    { id: 'wheel', shape: 'cylinder', material: 'timber', at: [0, 1.2, 0], radius: 1.1, height: 0.4 },
  ],
  animation: [{ part: 'wheel', motion: 'rotate', frequency: 0.05, axis: 'z' }],
  styles: 'any',
  budget: { triangles: 600 },
});

/** a roof banner */
export const BANNER = def({
  format: 1,
  id: 'banner',
  label: '塔楼旗帜',
  category: 'motion',
  placement: { kind: 'roof' },
  traits: { surface: 'land', blocks: false, occluderHeight: null },
  parts: [
    { id: 'pole', shape: 'box', material: 'timber', size: [0.08, 1.5, 0.08] },
    { id: 'flag', shape: 'cloth', material: 'canvas', at: [0.4, 1.2, 0], size: [0.8, 0.5], segments: [4, 2] },
  ],
  animation: [{ part: 'flag', motion: 'flutter', amplitude: 0.3, frequency: 0.85, pivot: 'left', followsWind: true }],
  styles: { iberian: {}, arabian: { tints: { flag: ['#2f6f4f'] } }, swahili: {}, indian: {}, sahel: {}, chinese: {}, english: {}, northern: {}, italian: {}, ottoman: {}, japanese: {}, french: {}, korean: {}, ryukyuan: {}, malay: {}, newworld: {} },
  budget: { triangles: 60 },
});

/** a floating buoy */
export const BUOY = def({
  format: 1,
  id: 'buoy',
  label: '浮桶',
  category: 'motion',
  placement: { kind: 'free-water' },
  traits: { surface: 'water', blocks: false, occluderHeight: null },
  parts: [{ id: 'body', shape: 'cylinder', material: 'barrelSide', capMaterial: 'barrelLid', radius: 0.3, height: 0.6 }],
  animation: [{ part: 'body', motion: 'bob', amplitude: 0.05, frequency: 0.4 }],
  styles: 'any',
  budget: { triangles: 40 },
});

/** a brazier on a cell: bowl, flipbook flame, sparks */
export const BRAZIER = def({
  format: 1,
  id: 'brazier',
  label: '火盆',
  category: 'light',
  placement: { kind: 'cell' },
  traits: { surface: 'land', blocks: true, occluderHeight: null },
  parts: [
    { id: 'bowl', shape: 'cylinder', material: 'iron', radius: 0.3, height: 0.9, segments: 8 },
    { id: 'flame', shape: 'cross-card', material: 'flame', at: [0, 0.9, 0], size: [0.5, 0.75] },
    { id: 'sparks', shape: 'emitter', at: [0, 1.4, 0], emitter: 'sparks', rate: 4 },
    { id: 'glow', shape: 'light', at: [0, 1.2, 0], color: '#ffb060', intensity: 1.5, radius: 6 },
  ],
  animation: [{ part: 'flame', motion: 'flipbook', frames: 6, fps: 9 }],
  styles: { iberian: {}, arabian: { tints: { bowl: ['#c89048'] } }, swahili: {}, indian: {}, sahel: {}, chinese: {}, english: {}, northern: {}, italian: {}, ottoman: {}, japanese: {}, french: {}, korean: {}, ryukyuan: {}, malay: {}, newworld: {} },
  budget: { triangles: 60 },
});

export const ALL_TEST_DEFS = [SHOP_SIGN, LAUNDRY_LINE, CRANE, BANNER, BUOY, BRAZIER];
