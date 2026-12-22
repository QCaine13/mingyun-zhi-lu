// The definition-file half of the runtime prop registry. The code core lives in
// src/port/styles.ts (PROP_TYPES); setPropDefs() adds the validated definition files on top
// (styles.ts setFilePropTypes) so propInfo / propTraits / validateLayout see the merged table.
// Who calls setPropDefs:
//  - browser: src/props/bundled.ts (import.meta.glob of src/content/props/*.json, at module load);
//  - node: tools/contentFiles.ts syncPropRegistry() (MCP tools, port:check, prop:check, the dev server).
// Pure: no fs, no import.meta.glob.
import { PROP_CATEGORIES, setFilePropTypes, type PropTypeInfo } from '../port/styles.ts';
import type { PropDef } from './types.ts';

let defs: ReadonlyMap<string, PropDef> = new Map();

/** Registry entry of a (validated) definition. */
export function defToInfo(d: PropDef): PropTypeInfo {
  const pl = d.placement;
  const occ: Record<string, number> = {};
  if (d.styles !== 'any') for (const [st, o] of Object.entries(d.styles)) if (o.occluderHeight !== undefined) occ[st] = o.occluderHeight;
  const footprint = pl.kind === 'free-water' ? 'free' : pl.kind;
  return {
    id: d.id,
    label: d.label,
    glyph: d.glyph ?? PROP_CATEGORIES.find((c) => c.id === d.category)?.glyph ?? '?',
    category: d.category,
    placement: pl.kind,
    builder: d.builder,
    rotatable: (pl.kind === 'cell' || pl.kind === 'rect' || pl.kind === 'roof') && pl.rotatable !== false,
    ...(pl.kind === 'rect' ? { size: [pl.w, pl.d] as const } : {}),
    ...(pl.kind === 'span' ? { spanLength: [pl.minLength, pl.maxLength] as const, spanAnchors: [...pl.anchors] } : {}),
    footprint,
    surface: d.traits.surface,
    blocks: d.traits.blocks,
    occluderHeight: d.traits.occluderHeight,
    params: d.params,
    occluderByStyle: occ,
    ...(d.styles !== 'any' && Object.values(d.styles).some((o) => o.absent) ? { absentIn: Object.entries(d.styles).filter(([, o]) => o.absent).map(([st]) => st) } : {}),
    source: 'file',
  };
}

/**
 * Replaces the definition library (pass only validated definitions — checkPropDef / parsePropDef).
 * Cell / rect / roof placements are rotatable unless the definition says `"rotatable": false`.
 */
export function setPropDefs(list: readonly PropDef[]): void {
  defs = new Map(list.map((d) => [d.id, d]));
  setFilePropTypes(list.map(defToInfo));
}

/** The definition of a type (code-core types have one when their file is loaded), or undefined. */
export const propDef = (id: string): PropDef | undefined => defs.get(id);
/** Every loaded definition, by id. */
export const propDefs = (): PropDef[] => [...defs.values()].sort((a, b) => (a.id < b.id ? -1 : 1));
