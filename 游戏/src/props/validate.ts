// Validation of prop definition files: everything that can be checked without building geometry.
// validatePropDef(raw) returns the normalised definition or every problem, each naming the field
// (`parts[2].size`, `animation[0].part` …). Pure: importable from plain node and the browser.
import { REF_ID_RE } from '../port/layout.ts';
import { PROP_ATLAS } from '../art/propAtlasLayout.ts';
import { PERIODS, PLACEMENT_KINDS, PROP_CATEGORIES, PROP_TYPES, STYLES, ids, propInfo, type PropParamSpec } from '../port/styles.ts';
import {
  DECAL_NORMALS,
  DEF_LIMITS,
  EMITTER_KINDS,
  FLIPBOOK_MATERIALS,
  PART_SHAPES,
  PIVOTS,
  PROP_BUDGETS,
  PROP_DEF_FORMAT,
  PROP_MATERIALS,
  PROP_MOTIONS,
  ATLAS_SIZED_SHAPES,
  CELL_PARAMS,
  PropDefError,
  type PlacementDef,
  type PropAnimation,
  type PropDef,
  type PropPart,
  type StyleOverride,
} from './types.ts';

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);
const HEX = /^#[0-9a-f]{6}$/;
/** keys of a port prop record that a definition parameter may not use */
export const RESERVED_PARAM_IDS = ['type', 'id', 'x', 'z', 'rot', 'attach', 'span', 'format', 'w', 'd'] as const;
const TOP_KEYS = ['format', 'id', 'label', 'category', 'builder', 'placement', 'traits', 'params', 'parts', 'animation', 'styles', 'budget', 'showAt', 'glyph', 'sound', 'notes'];
const PART_COMMON = ['id', 'shape', 'material', 'atlas', 'at', 'yaw', 'tint'];
/** ready styles: a definition must cover each (or say "any") */
export const readyStyles = (): string[] => STYLES.filter((s) => s.ready).map((s) => s.id);
const CORE_IDS: readonly string[] = PROP_TYPES.map((p) => p.id);

/** Validates raw JSON; returns the normalised definition (defaults filled in) or the problems. */
export function checkPropDef(raw: unknown): { def?: PropDef; problems: string[]; notices: string[] } {
  const p: string[] = [];
  if (!isObj(raw)) return { problems: ['definition must be a JSON object'], notices: [] };
  for (const k of Object.keys(raw)) if (!TOP_KEYS.includes(k)) p.push(`"${k}" is not a field of a prop definition (fields: ${TOP_KEYS.join(', ')})`);

  const num = (o: Obj, k: string, where: string, lim: { min: number; max: number }, opt: { int?: boolean; optional?: boolean } = {}): number | undefined => {
    const v = o[k];
    if (v === undefined) {
      if (!opt.optional) p.push(`${where}.${k} is required (a number ${lim.min}..${lim.max})`);
      return undefined;
    }
    if (typeof v !== 'number' || !Number.isFinite(v)) return void p.push(`${where}.${k} must be a number ${lim.min}..${lim.max}`), undefined;
    if (opt.int && !Number.isInteger(v)) p.push(`${where}.${k} must be an integer`);
    if (v < lim.min || v > lim.max) p.push(`${where}.${k} ${v} is out of range ${lim.min}..${lim.max}`);
    return v;
  };
  const oneOf = <T>(o: Obj, k: string, where: string, allowed: readonly T[], optional = false): T | undefined => {
    const v = o[k];
    if (v === undefined && optional) return undefined;
    if (!(allowed as readonly unknown[]).includes(v)) return void p.push(`${where}.${k} must be one of ${allowed.join('|')}${v === undefined ? '' : ` (got ${JSON.stringify(v)})`}`), undefined;
    return v as T;
  };
  const pair = (o: Obj, k: string, where: string, lim: { min: number; max: number }, ordered: boolean, int = false): [number, number] | undefined => {
    const v = o[k];
    if (!Array.isArray(v) || v.length !== 2 || !v.every((n) => typeof n === 'number' && Number.isFinite(n))) return void p.push(`${where}.${k} must be [min, max] numbers ${lim.min}..${lim.max}`), undefined;
    if (v.some((n) => n < lim.min || n > lim.max)) p.push(`${where}.${k} ${JSON.stringify(v)} is out of range ${lim.min}..${lim.max}`);
    if (int && !v.every(Number.isInteger)) p.push(`${where}.${k} must be integers`);
    if (ordered && v[0] > v[1]) p.push(`${where}.${k} must be [min, max] with min <= max`);
    return [v[0], v[1]];
  };

  if (raw.format !== PROP_DEF_FORMAT) p.push(`format must be ${PROP_DEF_FORMAT}`);
  const id = typeof raw.id === 'string' && REF_ID_RE.test(raw.id) ? raw.id : (p.push(`id must match ${REF_ID_RE.source} (lowercase a-z, 0-9, "-")`), 'invalid');
  const label = typeof raw.label === 'string' && raw.label.trim() ? raw.label : (p.push('label must be a non-empty string (the zh display name)'), id);
  const category = oneOf(raw, 'category', 'definition', ids(PROP_CATEGORIES)) ?? 'clutter';
  const builder = raw.builder === undefined ? 'parts' : raw.builder;
  const code = typeof builder === 'string' && builder.startsWith('code:') ? builder.slice(5) : null;
  if (builder !== 'parts' && code === null) p.push(`builder must be "parts" or "code:<core type>" (got ${JSON.stringify(builder)})`);
  if (code !== null) {
    if (!CORE_IDS.includes(code)) p.push(`builder "${String(builder)}" names no code builder (code builders: ${CORE_IDS.join(', ')})`);
    else if (code !== id) p.push(`builder "code:${code}" belongs to the core type ${code}; a definition may only use its own code builder (code:${id} does not exist)`);
  } else if (CORE_IDS.includes(id)) p.push(`id "${id}" is a code-core prop type: its definition must use "builder": "code:${id}"`);

  // ---- placement ----
  let placement: PlacementDef = { kind: 'cell' };
  if (!isObj(raw.placement)) p.push(`placement must be {kind, …} with kind ${ids(PLACEMENT_KINDS).join('|')}`);
  else {
    const pl = raw.placement;
    const kind = oneOf(pl, 'kind', 'placement', ids(PLACEMENT_KINDS));
    const allowed: Record<string, string[]> = { cell: ['rotatable'], rect: ['w', 'd', 'rotatable'], 'free-water': [], wall: [], roof: ['rotatable'], span: ['minLength', 'maxLength', 'anchors'] };
    if (kind) for (const k of Object.keys(pl)) if (k !== 'kind' && !allowed[kind].includes(k)) p.push(`placement.${k} is not a field of a ${kind} placement (fields: ${allowed[kind].join(', ') || 'none'})`);
    const rot = () => {
      if (pl.rotatable !== undefined && typeof pl.rotatable !== 'boolean') p.push('placement.rotatable must be a boolean');
      return pl.rotatable === undefined ? {} : { rotatable: pl.rotatable === true };
    };
    if (kind === 'cell') placement = { kind, ...rot() };
    else if (kind === 'roof') placement = { kind, ...rot() };
    else if (kind === 'rect') placement = { kind, w: num(pl, 'w', 'placement', DEF_LIMITS.rectSide, { int: true }) ?? 1, d: num(pl, 'd', 'placement', DEF_LIMITS.rectSide, { int: true }) ?? 1, ...rot() };
    else if (kind === 'free-water' || kind === 'wall') placement = { kind };
    else if (kind === 'span') {
      const minLength = num(pl, 'minLength', 'placement', DEF_LIMITS.spanLength) ?? 1;
      const maxLength = num(pl, 'maxLength', 'placement', DEF_LIMITS.spanLength) ?? 1;
      if (minLength > maxLength) p.push(`placement.minLength ${minLength} must be <= maxLength ${maxLength}`);
      const an = pl.anchors;
      const anchors: ('wall' | 'pole')[] = [];
      if (!Array.isArray(an) || !an.length || an.some((a) => a !== 'wall' && a !== 'pole') || new Set(an).size !== an.length) p.push('placement.anchors must be a non-empty list of "wall" | "pole" without repeats');
      else anchors.push(...(an as ('wall' | 'pole')[]));
      placement = { kind, minLength, maxLength, anchors };
    }
  }
  const pk = placement.kind;
  const anchored = pk === 'wall' || pk === 'roof' || pk === 'span';

  // ---- traits ----
  let traits: PropDef['traits'] = { surface: 'land', blocks: false, occluderHeight: null };
  if (!isObj(raw.traits)) p.push('traits must be {surface: land|water, blocks: boolean, occluderHeight: number|null}');
  else {
    const t = raw.traits;
    for (const k of Object.keys(t)) if (!['surface', 'blocks', 'occluderHeight'].includes(k)) p.push(`traits.${k} is not a trait (surface, blocks, occluderHeight)`);
    const surface = oneOf(t, 'surface', 'traits', ['land', 'water'] as const) ?? 'land';
    if (typeof t.blocks !== 'boolean') p.push('traits.blocks must be a boolean');
    const oh = t.occluderHeight === null ? null : (num(t, 'occluderHeight', 'traits', DEF_LIMITS.occluderHeight) ?? null);
    traits = { surface, blocks: t.blocks === true, occluderHeight: oh };
    if (pk === 'free-water' && (surface !== 'water' || traits.blocks)) p.push('a free-water placement needs traits.surface "water" and blocks false (it floats and occupies no cell)');
    if (anchored && (traits.blocks || traits.occluderHeight !== null || surface !== 'land'))
      p.push(`a ${pk} placement occupies no cell: traits must be {surface: "land", blocks: false, occluderHeight: null} (the walk map and the visibility analysis ignore it)`);
  }

  // ---- params ----
  const params: PropParamSpec[] = [];
  if (raw.params !== undefined) {
    if (!Array.isArray(raw.params) || raw.params.length > DEF_LIMITS.params) p.push(`params must be an array of at most ${DEF_LIMITS.params} parameter specs`);
    else
      raw.params.forEach((s, i) => {
        const w = `params[${i}]`;
        if (!isObj(s)) return void p.push(`${w} must be {id, label, type, …}`);
        for (const k of Object.keys(s)) if (!['id', 'label', 'type', 'min', 'max', 'values', 'valueLabels', 'default', 'defaultBy', 'write'].includes(k)) p.push(`${w}.${k} is not a field of a parameter`);
        const pid = typeof s.id === 'string' && /^[a-z][a-zA-Z0-9]{0,31}$/.test(s.id) ? s.id : (p.push(`${w}.id must be a camelCase name (letters/digits, starting lowercase)`), `p${i}`);
        if ((RESERVED_PARAM_IDS as readonly string[]).includes(pid)) p.push(`${w}.id "${pid}" is reserved (a port prop field: ${RESERVED_PARAM_IDS.join(', ')})`);
        if (params.some((q) => q.id === pid)) p.push(`${w}.id "${pid}" is declared twice`);
        const plabel = typeof s.label === 'string' && s.label ? s.label : (p.push(`${w}.label must be a non-empty string`), pid);
        const type = oneOf(s, 'type', w, ['int', 'number', 'enum'] as const) ?? 'number';
        const write = oneOf(s, 'write', w, ['always', 'non-default'] as const) ?? 'always';
        let spec: PropParamSpec;
        if (type === 'enum') {
          const vals = s.values;
          if (!Array.isArray(vals) || vals.length < 2 || !vals.every((v) => typeof v === 'string' || typeof v === 'number') || new Set(vals).size !== vals.length) p.push(`${w}.values must be 2+ distinct strings / numbers`);
          const values = Array.isArray(vals) ? (vals as (string | number)[]) : [];
          if (!values.includes(s.default as string | number)) p.push(`${w}.default must be one of its values`);
          spec = { id: pid, label: plabel, type, values, default: s.default as string | number, write };
          if (s.valueLabels !== undefined) {
            const vl = s.valueLabels;
            if (!Array.isArray(vl) || vl.length !== values.length || !vl.every((x) => typeof x === 'string' && x.trim() !== '')) p.push(`${w}.valueLabels must be ${values.length} non-empty strings, one zh label per value (same order as values)`);
            else spec = { ...spec, valueLabels: [...(vl as string[])] };
          }
        } else {
          if (s.valueLabels !== undefined) p.push(`${w}.valueLabels: only an enum parameter has value labels`);
          const min = typeof s.min === 'number' ? s.min : (p.push(`${w}.min must be a number`), 0);
          const max = typeof s.max === 'number' ? s.max : (p.push(`${w}.max must be a number`), 0);
          if (min > max) p.push(`${w}: min ${min} must be <= max ${max}`);
          const def = typeof s.default === 'number' ? s.default : (p.push(`${w}.default must be a number`), min);
          if (def < min || def > max || (type === 'int' && !Number.isInteger(def))) p.push(`${w}.default ${def} must be ${type === 'int' ? 'an integer ' : ''}within ${min}..${max}`);
          spec = { id: pid, label: plabel, type, min, max, default: def, write };
        }
        if (s.defaultBy !== undefined) {
          const db = s.defaultBy;
          if (!isObj(db) || typeof db.param !== 'string' || !isObj(db.values) || !Object.values(db.values).every((v) => typeof v === 'number')) p.push(`${w}.defaultBy must be {param, values: {<value>: number}}`);
          else spec = { ...spec, defaultBy: { param: db.param, values: db.values as Record<string, number> } };
        }
        params.push(spec);
      });
    for (const [i, s] of params.entries()) if (s.defaultBy && !params.some((q) => q.id === s.defaultBy?.param && q.type === 'enum')) p.push(`params[${i}].defaultBy.param "${s.defaultBy.param}" must name an enum parameter of this definition`);
  }

  // ---- parts ----
  const parts: PropPart[] = [];
  if (raw.parts !== undefined && (!Array.isArray(raw.parts) || raw.parts.length > DEF_LIMITS.parts)) p.push(`parts must be an array of at most ${DEF_LIMITS.parts} parts`);
  const rawParts = Array.isArray(raw.parts) ? raw.parts : [];
  const partOf = (s: unknown, w: string): PropPart | null => {
    if (!isObj(s)) return void p.push(`${w} must be {id, shape, …}`), null;
    const shape = PART_SHAPES.find((q) => q.id === s.shape);
    const pid = typeof s.id === 'string' && REF_ID_RE.test(s.id) ? s.id : (p.push(`${w}.id must match ${REF_ID_RE.source}`), `part-${w}`);
    if (!shape) return void p.push(`${w} (${pid}).shape must be one of ${ids(PART_SHAPES).join('|')}`), null;
    const wp = `${w} (${pid})`;
    const fields: readonly string[] = shape.fields;
    for (const k of Object.keys(s)) if (!PART_COMMON.includes(k) && !fields.includes(k)) p.push(`${wp}: "${k}" is not a field of a ${shape.id} part (its fields: ${[...PART_COMMON, ...fields].join(', ')})`);
    // atlas parts take their size from the atlas cell (ATLAS_RULES in ./types.ts)
    const byCell = (k: string) => s.atlas !== undefined && ((k === 'size' && ATLAS_SIZED_SHAPES.includes(shape.id)) || (k === 'height' && shape.id === 'cards-along'));
    for (const k of shape.required) if (s[k] === undefined && !byCell(k)) p.push(`${wp}: a ${shape.id} part needs "${k}"`);
    const pl = (shape as { placements?: readonly string[] }).placements;
    if (pl && !pl.includes(pk)) p.push(`${wp}: a ${shape.id} part only works in a ${pl.join(' / ')} placement (this definition is ${pk})`);
    const part: PropPart = { id: pid, shape: shape.id };
    if (shape.geometry) {
      if ((s.material === undefined) === (s.atlas === undefined)) p.push(`${wp} needs exactly one of material (a MAT_DEFS key) or atlas (public/props/<atlas>.png)`);
      if (s.material !== undefined) part.material = oneOf(s, 'material', wp, PROP_MATERIALS);
      if (s.atlas !== undefined) {
        if (typeof s.atlas !== 'string' || !REF_ID_RE.test(s.atlas)) p.push(`${wp}.atlas must be an atlas id (file public/props/<atlas>.png, ${REF_ID_RE.source})`);
        else if (!PROP_ATLAS[s.atlas]) p.push(`${wp}.atlas "${s.atlas}" is not a region of the prop atlas (src/art/propAtlasLayout.ts: ${Object.keys(PROP_ATLAS).join(', ')})`);
        else part.atlas = s.atlas;
      }
    } else if (s.material !== undefined || s.atlas !== undefined) p.push(`${wp}: a ${shape.id} part has no material or atlas`);
    if (s.at !== undefined) {
      const a = s.at;
      if (!Array.isArray(a) || a.length !== 3 || !a.every((n) => typeof n === 'number' && Number.isFinite(n))) p.push(`${wp}.at must be [x, y, z] numbers`);
      else if (a.some((n) => n < DEF_LIMITS.at.min || n > DEF_LIMITS.at.max)) p.push(`${wp}.at ${JSON.stringify(a)} is out of range ${DEF_LIMITS.at.min}..${DEF_LIMITS.at.max} per axis`);
      else part.at = [a[0], a[1], a[2]];
    }
    if (s.yaw !== undefined) part.yaw = oneOf(s, 'yaw', wp, [0, 90, 180, 270]);
    if (s.pitch !== undefined) part.pitch = num(s, 'pitch', wp, DEF_LIMITS.pitch);
    if (s.roll !== undefined) part.roll = num(s, 'roll', wp, DEF_LIMITS.roll);
    if (s.tint !== undefined) {
      if (typeof s.tint !== 'string' || !HEX.test(s.tint)) p.push(`${wp}.tint must be "#rrggbb" (lowercase hex)`);
      else part.tint = s.tint;
    }
    // shape fields
    if (s.size !== undefined) {
      const n = shape.id === 'box' ? 3 : 2;
      const v = s.size;
      if (!Array.isArray(v) || v.length !== n || !v.every((x) => typeof x === 'number' && Number.isFinite(x))) p.push(`${wp}.size must be [${n === 3 ? 'w, h, d' : 'w, h'}] numbers ${DEF_LIMITS.size.min}..${DEF_LIMITS.size.max}`);
      else if (v.some((x) => x < DEF_LIMITS.size.min || x > DEF_LIMITS.size.max)) p.push(`${wp}.size ${JSON.stringify(v)} is out of range ${DEF_LIMITS.size.min}..${DEF_LIMITS.size.max}`);
      else part.size = [...v];
    }
    if (s.radius !== undefined) part.radius = num(s, 'radius', wp, shape.id === 'light' ? DEF_LIMITS.lightRadius : DEF_LIMITS.radius);
    if (s.topRadius !== undefined) {
      part.topRadius = num(s, 'topRadius', wp, { min: 0, max: DEF_LIMITS.radius.max });
      if (s.pitch !== undefined || s.roll !== undefined) p.push(`${wp}: a cylinder with topRadius cannot be tilted (pitch / roll)`);
    }
    if (s.height !== undefined) part.height = shape.id === 'cards-along' ? pair(s, 'height', wp, DEF_LIMITS.size, true) : num(s, 'height', wp, DEF_LIMITS.size);
    if (s.segments !== undefined) part.segments = shape.id === 'cloth' ? pair(s, 'segments', wp, { min: 1, max: 16 }, false, true) : num(s, 'segments', wp, DEF_LIMITS.segments, { int: true });
    if (s.capMaterial !== undefined) part.capMaterial = oneOf(s, 'capMaterial', wp, PROP_MATERIALS);
    if (s.normal !== undefined) {
      part.normal = oneOf(s, 'normal', wp, ids(DECAL_NORMALS));
      if (part.normal === 'out' && pk !== 'wall') p.push(`${wp}.normal "out" (the wall normal) needs a wall placement`);
    }
    if (s.sag !== undefined) part.sag = num(s, 'sag', wp, DEF_LIMITS.sag);
    if (s.thickness !== undefined) part.thickness = num(s, 'thickness', wp, DEF_LIMITS.thickness);
    if (s.spacing !== undefined) part.spacing = pair(s, 'spacing', wp, DEF_LIMITS.spacing, true);
    if (s.seedVariants !== undefined) part.seedVariants = num(s, 'seedVariants', wp, DEF_LIMITS.seedVariants, { int: true });
    if (s.count !== undefined) part.count = num(s, 'count', wp, DEF_LIMITS.count, { int: true });
    if (s.emitter !== undefined) part.emitter = oneOf(s, 'emitter', wp, ids(EMITTER_KINDS));
    if (s.rate !== undefined) part.rate = num(s, 'rate', wp, DEF_LIMITS.rate);
    if (s.color !== undefined) {
      if (typeof s.color !== 'string' || !HEX.test(s.color)) p.push(`${wp}.color must be "#rrggbb" (lowercase hex)`);
      else part.color = s.color;
    }
    if (s.intensity !== undefined) part.intensity = num(s, 'intensity', wp, DEF_LIMITS.intensity);
    if (s.pool !== undefined) {
      if (typeof s.pool !== 'boolean') p.push(`${wp}.pool must be a boolean (true = joins the lantern light pool)`);
      else part.pool = s.pool;
    }
    // atlas cards are exactly their cell
    const region = part.atlas ? PROP_ATLAS[part.atlas] : undefined;
    if (region) {
      const cw = region.w / 16;
      const ch = region.h / 16;
      if (ATLAS_SIZED_SHAPES.includes(shape.id) && part.size && (Math.abs(part.size[0] - cw) > 1e-9 || Math.abs(part.size[1] - ch) > 1e-9))
        p.push(`${wp}.size ${JSON.stringify(part.size)} must equal its atlas cell ${part.atlas}: [${cw}, ${ch}] (texels / 16), or be omitted`);
      if (shape.id === 'cards-along' && s.height !== undefined) p.push(`${wp}.height is not allowed on an atlas part: each card is its atlas cell, ${cw} x ${ch} (omit height)`);
    }
    return part;
  };
  rawParts.forEach((s, i) => {
    const part = partOf(s, `parts[${i}]`);
    if (!part) return;
    if (parts.some((q) => q.id === part.id)) p.push(`parts[${i}].id "${part.id}" is used by more than one part`);
    parts.push(part);
  });
  const partIds = parts.map((q) => q.id);

  // ---- animation ----
  const animation: PropAnimation[] = [];
  if (raw.animation !== undefined && !Array.isArray(raw.animation)) p.push('animation must be an array of {part, motion, …}');
  (Array.isArray(raw.animation) ? raw.animation : []).forEach((a, i) => {
    const w = `animation[${i}]`;
    if (!isObj(a)) return void p.push(`${w} must be {part, motion, …}`);
    const part = parts.find((q) => q.id === a.part);
    if (!part) return void p.push(`${w}.part "${String(a.part)}" is not a part of this definition (parts: ${partIds.join(', ') || 'none'})`);
    const motion = PROP_MOTIONS.find((m) => m.id === a.motion);
    if (!motion) return void p.push(`${w}.motion must be one of ${ids(PROP_MOTIONS).join('|')}`);
    const wm = `${w} (${part.id} ${motion.id})`;
    const fields: readonly string[] = motion.fields;
    for (const k of Object.keys(a)) if (k !== 'part' && k !== 'motion' && !fields.includes(k)) p.push(`${wm}: "${k}" is not a field of ${motion.id} (its fields: ${fields.join(', ')})`);
    for (const k of motion.required) if (a[k] === undefined) p.push(`${wm} needs "${k}"`);
    if (animation.some((q) => q.part === part.id)) p.push(`${wm}: part ${part.id} already has a motion (one motion per part; animated scopes do not nest)`);
    if (part.shape === 'emitter' || part.shape === 'light') p.push(`${wm}: a ${part.shape} part has no geometry to move`);
    const an: PropAnimation = { part: part.id, motion: motion.id };
    if (a.amplitude !== undefined) an.amplitude = num(a, 'amplitude', wm, DEF_LIMITS.amplitude);
    if (a.frequency !== undefined) an.frequency = num(a, 'frequency', wm, DEF_LIMITS.frequency);
    if (a.pivot !== undefined) an.pivot = oneOf(a, 'pivot', wm, ids(PIVOTS));
    if (a.axis !== undefined) an.axis = oneOf(a, 'axis', wm, ['x', 'y', 'z'] as const);
    if (motion.id === 'sway' && an.axis === 'y') p.push(`${wm}.axis must be horizontal (x or z): a sway swings about a horizontal axis`);
    if (a.followsWind !== undefined) {
      if (typeof a.followsWind !== 'boolean') p.push(`${wm}.followsWind must be a boolean`);
      else an.followsWind = a.followsWind;
    }
    if (a.frames !== undefined) an.frames = num(a, 'frames', wm, DEF_LIMITS.frames, { int: true });
    if (a.fps !== undefined) an.fps = num(a, 'fps', wm, DEF_LIMITS.fps);
    if (motion.id === 'flipbook') {
      if (!['card', 'cross-card', 'decal'].includes(part.shape)) p.push(`${wm}: a flipbook plays on a card, cross-card or decal part (not ${part.shape})`);
      if (part.atlas !== undefined) p.push(`${wm}: a flipbook cannot step atlas cells (the animated layer steps whole-texture frames): give part ${part.id} a flipbook material (${FLIPBOOK_MATERIALS.join(', ')})`);
      if (part.material !== undefined && !FLIPBOOK_MATERIALS.includes(part.material)) p.push(`${wm}: a flipbook needs a frame-strip texture: an atlas or one of the flipbook materials ${FLIPBOOK_MATERIALS.join(', ')} (part ${part.id} uses ${part.material})`);
    }
    animation.push(an);
  });

  // ---- styles ----
  let styles: PropDef['styles'] = 'any';
  const ready = readyStyles();
  if (raw.styles === 'any') styles = 'any';
  else if (!isObj(raw.styles)) p.push(`styles must be "any" (deliberately the same everywhere) or an object with an entry per ready style (${ready.join(', ')})`);
  else {
    const out: Record<string, StyleOverride> = {};
    for (const [st, o] of Object.entries(raw.styles)) {
      const w = `styles.${st}`;
      if (!(ids(STYLES) as string[]).includes(st)) {
        p.push(`${w}: "${st}" is not a style (styles: ${ids(STYLES).join(', ')})`);
        continue;
      }
      if (!isObj(o)) {
        p.push(`${w} must be an override object ({} = the default look fits this style)`);
        continue;
      }
      for (const k of Object.keys(o)) if (!['tints', 'parts', 'occluderHeight', 'absent'].includes(k)) p.push(`${w}.${k} is not an override field (tints, parts, occluderHeight, absent)`);
      const so: StyleOverride = {};
      if (o.tints !== undefined) {
        if (!isObj(o.tints)) p.push(`${w}.tints must be {<part id>: ["#rrggbb", …]}`);
        else {
          so.tints = {};
          for (const [pid, cs] of Object.entries(o.tints)) {
            if (!partIds.includes(pid)) p.push(`${w}.tints.${pid}: no part "${pid}" (parts: ${partIds.join(', ') || 'none'})`);
            if (!Array.isArray(cs) || !cs.length || cs.length > DEF_LIMITS.tints || !cs.every((c) => typeof c === 'string' && HEX.test(c))) p.push(`${w}.tints.${pid} must be 1..${DEF_LIMITS.tints} colours "#rrggbb"`);
            else so.tints[pid] = [...(cs as string[])];
          }
        }
      }
      if (o.parts !== undefined) {
        if (!isObj(o.parts)) p.push(`${w}.parts must be {<part id>: {<field>: value}}`);
        else {
          so.parts = {};
          for (const [pid, patch] of Object.entries(o.parts)) {
            const base = parts.find((q) => q.id === pid);
            if (!base) {
              p.push(`${w}.parts.${pid}: no part "${pid}" (parts: ${partIds.join(', ') || 'none'})`);
              continue;
            }
            if (!isObj(patch) || 'id' in patch || 'shape' in patch) {
              p.push(`${w}.parts.${pid} must be an object of shape fields (not id / shape)`);
              continue;
            }
            // the overridden part must itself be a valid part
            if (partOf({ ...base, ...patch }, `${w}.parts.${pid}`)) so.parts[pid] = { ...(patch as Partial<PropPart>) };
          }
        }
      }
      if (o.occluderHeight !== undefined) {
        so.occluderHeight = num(o, 'occluderHeight', w, DEF_LIMITS.occluderHeight);
        if (traits.occluderHeight === null) p.push(`${w}.occluderHeight: the prop is not an occluder (traits.occluderHeight is null)`);
      }
      if (o.absent !== undefined) {
        if (o.absent !== true) p.push(`${w}.absent must be true (or omitted)`);
        else so.absent = true;
      }
      out[st] = so;
    }
    for (const st of ready) if (!(st in out)) p.push(`styles must cover every ready style: no entry for "${st}" (use {} if the default look fits it, or "styles": "any")`);
    styles = out;
  }

  // ---- budget, showAt, glyph, sound, notes ----
  let budget: PropDef['budget'];
  if (raw.budget !== undefined) {
    if (!isObj(raw.budget)) p.push('budget must be {triangles}');
    else {
      for (const k of Object.keys(raw.budget)) if (k !== 'triangles') p.push(`budget.${k} is not a budget field (triangles)`);
      const t = num(raw.budget, 'triangles', 'budget', { min: 1, max: PROP_BUDGETS.large }, { int: true });
      if (t !== undefined) budget = { triangles: t };
    }
  } else if (code === null) p.push(`budget is required for a parts definition: {triangles} (small <= ${PROP_BUDGETS.small}, medium <= ${PROP_BUDGETS.medium}, large <= ${PROP_BUDGETS.large})`);
  let showAt: string[] | undefined;
  if (raw.showAt !== undefined) {
    const s = raw.showAt;
    if (!Array.isArray(s) || !s.length || s.some((x) => !(ids(PERIODS) as unknown[]).includes(x)) || new Set(s).size !== s.length) p.push(`showAt must be a non-empty list of ${ids(PERIODS).join('|')} without repeats (omit = always)`);
    else showAt = ids(PERIODS).filter((x) => s.includes(x));
  }
  let glyph: string | undefined;
  if (raw.glyph !== undefined) {
    if (code === null) p.push('glyph: only code-core definitions keep a glyph of their own; other types use their category glyph');
    else glyph = String(raw.glyph);
  }
  let sound: PropDef['sound'];
  if (raw.sound !== undefined) {
    const s = raw.sound;
    if (!isObj(s) || typeof s.loop !== 'string' || !REF_ID_RE.test(s.loop) || typeof s.radius !== 'number' || s.radius < 1 || s.radius > 32) p.push('sound (reserved, not implemented) must be {loop: <sound id>, radius: 1..32}');
    else sound = { loop: s.loop, radius: s.radius };
  }
  let notes: string | undefined;
  if (raw.notes !== undefined) {
    if (typeof raw.notes !== 'string' || raw.notes.length > DEF_LIMITS.notes) p.push(`notes must be a string of at most ${DEF_LIMITS.notes} chars`);
    else notes = raw.notes;
  }

  // ---- builder-specific rules ----
  if (code === null) {
    if (!parts.some((q) => PART_SHAPES.find((s) => s.id === q.shape)?.geometry)) p.push('a parts definition needs at least one geometry part (box, cylinder, card, …)');
  } else {
    if (parts.length) p.push(`a code builder (${String(builder)}) has no parts: its geometry is code`);
    if (animation.length) p.push(`a code builder (${String(builder)}) has no animation entries: its motion is code`);
  }
  const def: PropDef = { format: 1, id, label, category, builder: String(builder), placement, traits, params, parts, animation, styles };
  if (budget) def.budget = budget;
  if (showAt) def.showAt = showAt;
  if (glyph !== undefined) def.glyph = glyph;
  if (sound) def.sound = sound;
  if (notes !== undefined) def.notes = notes;
  if (code !== null && code === id && CORE_IDS.includes(id)) p.push(...coreMismatches(def));
  // the cell parameter (icon / variant) of atlas parts
  const cellParams = parts.some((q) => q.atlas) ? params.filter((q) => CELL_PARAMS.includes(q.id)) : [];
  if (cellParams.length > 1) p.push(`params: give at most one of ${CELL_PARAMS.join(' / ')} (it picks the atlas cell of every atlas part)`);
  for (const q of cellParams) {
    if (q.id === 'icon' && q.type !== 'enum') p.push('params icon picks an atlas cell by the index of its value: it must be an enum');
    if (q.id === 'variant' && q.type !== 'int') p.push('params variant picks an atlas cell by its value: it must be an int');
    const cells = q.type === 'enum' ? (q.values ?? []).length : (q.max ?? 0) + 1;
    for (const part of parts) {
      const r = part.atlas ? PROP_ATLAS[part.atlas] : undefined;
      if (r && r.variants > 1 && cells > r.variants) p.push(`params ${q.id} picks among ${cells} cells, but atlas ${part.atlas} of part ${part.id} has ${r.variants}`);
    }
  }
  const notices: string[] = [];
  if (showAt) notices.push(`showAt [${showAt.join(', ')}] is not implemented by the part builder yet: the prop shows at every time of day`);
  return p.length ? { problems: p, notices } : { def, problems: [], notices };
}

/** A code-core definition must agree with its core entry (styles.ts PROP_TYPES and the core parameters). */
function coreMismatches(def: PropDef): string[] {
  const c = propInfo(def.id);
  const out: string[] = [];
  // key order does not matter (canonical: keys sorted)
  const canon = (v: unknown): string => (Array.isArray(v) ? `[${v.map(canon).join(',')}]` : v !== null && typeof v === 'object' ? `{${Object.keys(v).sort().filter((k) => (v as Obj)[k] !== undefined).map((k) => `${JSON.stringify(k)}:${canon((v as Obj)[k])}`).join(',')}}` : JSON.stringify(v));
  const same = (what: string, a: unknown, b: unknown) => {
    if (canon(a) !== canon(b)) out.push(`${what} must match the code core (${JSON.stringify(b)}; the file says ${JSON.stringify(a)})`);
  };
  same('label', def.label, c.label);
  same('category', def.category, c.category);
  same('glyph', def.glyph, c.glyph);
  same('placement', def.placement, { kind: c.placement });
  same('traits', def.traits, { surface: c.surface, blocks: c.blocks, occluderHeight: c.occluderHeight });
  same('params', def.params, c.params);
  const styles = def.styles === 'any' ? {} : def.styles;
  const occ: Record<string, number> = {};
  for (const [st, o] of Object.entries(styles)) if (o.occluderHeight !== undefined) occ[st] = o.occluderHeight;
  same('per-style occluderHeight', occ, c.occluderByStyle);
  return out;
}

/** Validates raw JSON and returns the normalised definition; throws PropDefError listing every problem. */
export function validatePropDef(raw: unknown): PropDef {
  const r = checkPropDef(raw);
  if (!r.def) throw new PropDefError(r.problems);
  return r.def;
}
