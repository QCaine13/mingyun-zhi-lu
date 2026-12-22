// Monospace map of a layout for LLM agents and logs. One char per cell, with rulers + legend.
import { DEFAULT_BOAT_KIND, LEVEL_CHARS, anchorText, isBoatProp, propFootprint, spanEndPoint, spotPlace, type PortLayout, type Spot } from './layout.ts';
import { GROUND_TYPES, PROP_CATEGORIES, PROP_TYPES, propInfo, propTraits, propTypes } from './styles.ts';

export interface TextMapOptions {
  /** 'ground' (default): legend chars; 'levels': base-36 level, '~' for water; 'objects': buildings/props/npcs/stairs/spawn over ground */
  /** 'zones': one letter per zone touching the region (first zone wins where they overlap) over ground */
  layer?: 'ground' | 'levels' | 'objects' | 'zones';
  /** sub-rectangle to print (clipped to the grid); rulers keep absolute coordinates */
  region?: { x: number; z: number; w: number; d: number };
}

const GROUND_CHAR = new Map<string, string>(GROUND_TYPES.map((g) => [g.id, g.char]));
/** marks of props without a cell: a wall prop at the cell in front of its wall, a span along its line */
const WALL_MARK = "'";
const SPAN_MARK = '"';
/** activity spot (phase N4): on the cell its agent stands on, only over plain ground */
const SPOT_MARK = '°';

/** How a spot is placed, for legends: "at 5,12", "beside prop stall-1 (south)", "before inn south wall t 0.5". */
export function spotWhere(s: Spot): string {
  if (s.prop) return `beside prop ${s.prop.id ?? `at ${s.prop.at?.[0]},${s.prop.at?.[1]}`}${s.prop.side ? ` (${s.prop.side})` : ''}`;
  if (s.building) return `before ${s.building.id} ${s.building.side} wall${s.building.t !== undefined ? ` t ${s.building.t}` : ''}`;
  return `at ${s.x},${s.z}`;
}
const STAIR_GLYPH: Record<string, string> = { '+x': '>', '-x': '<', '+z': 'v', '-z': '^' };
const SIDE_ABBR: Record<string, string> = { north: 'N', south: 'S', east: 'E', west: 'W' };

/**
 * Building letters, one char each: A-Z, a-z, 0-9 (skipping chars that mean something else on the
 * map), then Greek and Cyrillic letters that do not look like Latin ones (~130 in all). Letters are
 * assigned only to the buildings inside the printed region, so a region map never runs out unless
 * it shows more buildings than that; any further building prints as '+' and the legend says so.
 */
export function letterPool(): string[] {
  const reserved = new Set<string>(['N', '@', '+', WALL_MARK, SPAN_MARK, SPOT_MARK, ...GROUND_TYPES.map((g) => g.char), ...PROP_TYPES.map((p) => p.glyph), ...PROP_CATEGORIES.map((c) => c.glyph)]);
  const ascii = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  const greek = 'αβγδεζηθλμξπρσφψωΓΔΘΛΞΠΣΦΨΩ';
  const cyrillic = 'бгджзилпфцчшщъыэюяђћљњџБГДЖЗИЛПФЦЧШЩЭЮЯЂЉЊЋЏ';
  return [...new Set([...ascii + greek + cyrillic])].filter((c) => !reserved.has(c));
}

export function renderTextMap(L: PortLayout, opts: TextMapOptions = {}): string {
  const layer = opts.layer ?? 'ground';
  const r = opts.region ?? { x: 0, z: 0, w: L.width, d: L.depth };
  const x0 = Math.max(0, r.x);
  const z0 = Math.max(0, r.z);
  const x1 = Math.min(L.width, r.x + r.w);
  const z1 = Math.min(L.depth, r.z + r.d);
  if (x1 <= x0 || z1 <= z0) return `(empty region ${r.x},${r.z} ${r.w}x${r.d} on a ${L.width}x${L.depth} grid)\n`;

  // base grid
  const grid: string[][] = [];
  for (let z = 0; z < L.depth; z++) {
    const row: string[] = [];
    for (let x = 0; x < L.width; x++) {
      const t = L.ground[z][x];
      row.push(layer === 'levels' ? (t === 'water' ? '~' : LEVEL_CHARS[L.levels[z][x]]) : (GROUND_CHAR.get(t) ?? '?'));
    }
    grid.push(row);
  }
  const put = (x: number, z: number, c: string) => {
    if (x >= 0 && z >= 0 && x < L.width && z < L.depth) grid[z][x] = c;
  };

  const legend: string[] = [];
  if (layer === 'objects') {
    const pool = letterPool();
    const inRegion = (b: PortLayout['buildings'][number]) => b.x < x1 && b.x + b.w > x0 && b.z < z1 && b.z + b.d > z0;
    let n = 0;
    let unlettered = 0;
    for (const b of L.buildings) {
      if (!inRegion(b)) continue;
      const letter = pool[n++];
      if (letter === undefined) unlettered++;
      for (let z = b.z; z < b.z + b.d; z++) for (let x = b.x; x < b.x + b.w; x++) put(x, z, letter ?? '+');
      if (letter !== undefined) legend.push(`${letter} ${b.id}${b.name ? ` "${b.name}"` : ''} ${b.kind} ${b.w}x${b.d}@${b.x},${b.z} door=${SIDE_ABBR[b.door]}${b.style ? ` style=${b.style}` : ''}`);
    }
    if (unlettered) legend.push(`+ ${unlettered} more building(s) (out of letters: print a smaller region)`);
    // props: cell / rect props on every cell they occupy, boats over their hull, other free props
    // at their centre cell — each with its type's glyph (the code core's own, else its category's,
    // so several types may share one: the legend lists them); wall props as ' on the cell in front
    // of their wall and span props as " along their line, both only over plain ground (never over
    // a building or another object); roof props are listed only. Anchored props are listed below.
    const used = new Set<string>();
    const kinds = new Map<string, number>(); // boats by kind
    const ground = (x: number, z: number) => x >= 0 && z >= 0 && x < L.width && z < L.depth && grid[z][x] === GROUND_CHAR.get(L.ground[z][x]);
    const anchored: string[] = [];
    let walls = 0;
    let spans = 0;
    for (const p of L.props) {
      const g = propInfo(p.type).glyph;
      const fp = propTraits(p.type).footprint;
      if (fp === 'wall' || fp === 'roof' || fp === 'span') {
        const inReg = p.x >= x0 && p.x < x1 && p.z >= z0 && p.z < z1;
        if (fp === 'span' && p.span) {
          const [a0, a1] = [spanEndPoint(L, p.span[0]), spanEndPoint(L, p.span[1])];
          if (a0 && a1) {
            const n = Math.max(1, Math.ceil(Math.hypot(a1.x - a0.x, a1.z - a0.z) * 2));
            let shown = false;
            for (let k = 0; k <= n; k++) {
              const cx = Math.floor(a0.x + ((a1.x - a0.x) * k) / n);
              const cz = Math.floor(a0.z + ((a1.z - a0.z) * k) / n);
              if (cx >= x0 && cx < x1 && cz >= z0 && cz < z1) shown = true;
              if (ground(cx, cz)) put(cx, cz, SPAN_MARK);
            }
            if (shown) spans++;
            if (shown) anchored.push(`  ${p.id ?? '(no id)'} ${p.type} span ${anchorText(p.span[0])} -> ${anchorText(p.span[1])} (${+Math.hypot(a1.x - a0.x, a1.z - a0.z).toFixed(2)}u)`);
          }
          continue;
        }
        if (!inReg || !p.attach) continue;
        if (fp === 'wall') {
          walls++;
          if (ground(p.x, p.z)) put(p.x, p.z, WALL_MARK);
        }
        anchored.push(`  ${p.id ?? '(no id)'} ${p.type} on ${anchorText(p.attach)}`);
        continue;
      }
      used.add(p.type);
      if (isBoatProp(p)) {
        // boats: drawn over their hull extent
        kinds.set(p.kind, (kinds.get(p.kind) ?? 0) + 1);
        const hl = p.length / 2;
        const hb = p.beam / 2;
        const [ex, ez] = p.heading === 'x' ? [hl, hb] : [hb, hl];
        for (let z = Math.floor(p.z - ez); z <= Math.floor(p.z + ez - 1e-6); z++)
          for (let x = Math.floor(p.x - ex); x <= Math.floor(p.x + ex - 1e-6); x++) put(x, z, g);
        continue;
      }
      const f = propFootprint(p) ?? { x: Math.floor(p.x), z: Math.floor(p.z), w: 1, d: 1 };
      for (let z = f.z; z < f.z + f.d; z++) for (let x = f.x; x < f.x + f.w; x++) put(x, z, g);
    }
    for (const s of L.stairs) put(s.x, s.z, STAIR_GLYPH[s.rise]);
    const spotLines: string[] = [];
    for (const sp of L.spots) {
      const at = spotPlace(sp, L);
      if (typeof at === 'string' || at.x < x0 || at.x >= x1 || at.z < z0 || at.z >= z1) continue;
      if (ground(at.x, at.z)) put(at.x, at.z, SPOT_MARK);
      spotLines.push(`  ${SPOT_MARK} ${sp.id}${sp.label ? ` "${sp.label}"` : ''} ${sp.kind} on ${at.x},${at.z} facing ${at.facing} (${spotWhere(sp)})`);
    }
    for (const n of L.npcs) put(n.x, n.z, 'N');
    put(Math.floor(L.spawn.x), Math.floor(L.spawn.z), '@');
    const kindNote = [...kinds.keys()].some((k) => k !== DEFAULT_BOAT_KIND) ? ` (${[...kinds].map(([k, n]) => `${n} ${k}`).join(', ')})` : '';
    const glyphs = propTypes().filter((p) => used.has(p.id)).map((p) => `${p.glyph} ${p.id}${p.id === 'boat' ? kindNote : ''}`);
    if (walls) glyphs.push(`${WALL_MARK} wall prop (in front of its wall)`);
    if (spans) glyphs.push(`${SPAN_MARK} span prop (its line)`);
    if (L.stairs.length) glyphs.push('^v<> stairs (uphill)');
    if (spotLines.length) glyphs.push(`${SPOT_MARK} spot`);
    if (L.npcs.length) glyphs.push('N npc');
    glyphs.push('@ spawn');
    legend.push(glyphs.join('  '));
    if (anchored.length) legend.push(`wall / roof / span props (${anchored.length}):`, ...anchored);
    if (spotLines.length) legend.push(`spots (${spotLines.length}):`, ...spotLines);
    // named characters (fixed NPCs with a label) inside the printed region
    const named = L.npcs.filter((n) => n.label && n.x >= x0 && n.x < x1 && n.z >= z0 && n.z < z1);
    if (named.length) legend.push(`named npcs (${named.length}):`, ...named.map((n) => `  N ${n.id} "${n.label}" ${n.archetype ?? 'sailor'} at ${n.x},${n.z}`));
    // named props (id + zh label) inside the printed region
    const namedProps = L.props.filter((q) => q.label && q.x >= x0 && q.x < x1 && q.z >= z0 && q.z < z1);
    if (namedProps.length) legend.push(`named props (${namedProps.length}):`, ...namedProps.map((q) => `  ${q.id} "${q.label}" ${q.type} at ${Math.floor(q.x)},${Math.floor(q.z)}`));
  }
  if (layer === 'zones') {
    const pool = letterPool();
    const shown = L.zones.filter((zn) => zn.rects.some((r) => r.x < x1 && r.x + r.w > x0 && r.z < z1 && r.z + r.d > z0));
    const marked = new Set<string>();
    shown.forEach((zn, i) => {
      const letter = pool[i] ?? '+';
      for (const r of zn.rects)
        for (let z = r.z; z < r.z + r.d; z++)
          for (let x = r.x; x < r.x + r.w; x++) {
            if (marked.has(`${x},${z}`)) continue;
            marked.add(`${x},${z}`);
            put(x, z, letter);
          }
      legend.push(`${letter} ${zn.id} "${zn.label}"${zn.tags.length ? ` [${zn.tags.join(',')}]` : ''} ${zn.rects.map((r) => `${r.w}x${r.d}@${r.x},${r.z}`).join(' + ')}`);
    });
    if (!L.zones.length) legend.push('(no zones)');
  }
  const groundLegend = GROUND_TYPES.map((g) => `${g.char} ${g.id}`).join('  ');
  if (layer === 'levels') legend.push(`level 0-9a-z (x${L.elevationStep} world units), ~ water`);
  else legend.push(groundLegend);

  // rulers: ones digit every column, tens digit at multiples of 10, hundreds digit at multiples of
  // 100 (each also at the first column), so every column number reads top-down unambiguously
  const lw = String(z1 - 1).length;
  const pad = ' '.repeat(lw + 1);
  const hundreds: string[] = [];
  const tens: string[] = [];
  const ones: string[] = [];
  for (let x = x0; x < x1; x++) {
    hundreds.push(x % 100 === 0 || x === x0 ? String(Math.floor(x / 100)) : ' ');
    tens.push(x % 10 === 0 || x === x0 ? String(Math.floor(x / 10) % 10) : ' ');
    ones.push(String(x % 10));
  }
  const out: string[] = [];
  out.push(`${L.name} ${L.width}x${L.depth} [${layer}]${opts.region ? ` region ${x0},${z0} ${x1 - x0}x${z1 - z0}` : ''}`);
  if (x1 - 1 >= 100) out.push(pad + hundreds.join(''));
  if (x1 - x0 > 10 || x0 >= 10) out.push(pad + tens.join(''));
  out.push(pad + ones.join(''));
  for (let z = z0; z < z1; z++) out.push(`${String(z).padStart(lw)} ${grid[z].slice(x0, x1).join('')}`);
  out.push(...legend);
  return out.join('\n') + '\n';
}
