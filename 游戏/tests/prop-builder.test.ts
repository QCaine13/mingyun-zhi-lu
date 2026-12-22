// The part builder (src/port/build/propDef.ts) in node: every catalogue definition builds in every
// style it declares, deterministically, within its declared triangle budget, and atlas parts of all
// props share ONE animated material (propAtlas~anim; still parts carry a zero-amplitude sway).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { PROP_MATERIALS, type PropPart } from '../src/props/types.ts';
import { partBounds } from '../src/props/orient.ts';
import { renderPropPreview } from '../tools/port-mcp/propPreview.ts';
import { buildStage } from '../tools/port-mcp/propStage.ts';
import { callTool } from '../tools/port-mcp/tools.ts';
import { syncPropRegistry } from '../tools/contentFiles.ts';
import { validatePropDef } from '../src/props/validate.ts';
import { PROP_ATLAS, atlasCellUV } from '../src/art/propAtlasLayout.ts';
import { measure } from '../tools/prop-check/geometry.ts';

const DIR = fileURLToPath(new URL('../src/content/props/', import.meta.url));
const parts = readdirSync(DIR)
  .filter((f) => f.endsWith('.json'))
  .map((f) => validatePropDef(JSON.parse(readFileSync(DIR + f, 'utf8'))))
  .filter((d) => d.builder === 'parts');

test('catalogue definitions build deterministically within budget, atlas parts in one material', () => {
  assert.ok(parts.length >= 10, 'the ten catalogue props are parts definitions');
  const known = new Set<string>(PROP_MATERIALS);
  for (const d of parts) {
    // styles where the prop is absent build nothing
    const styles = d.styles === 'any' ? ['iberian'] : Object.entries(d.styles).filter(([, o]) => !o.absent).map(([k]) => k);
    for (const st of styles) {
      const a = measure(d, st, d.placement.kind === 'span' ? 4 : undefined);
      const b = measure(d, st, d.placement.kind === 'span' ? 4 : undefined);
      assert.deepEqual(a, b, `${d.id} ${st}: same build twice`);
      assert.ok(a.triangles > 0, `${d.id} ${st}: has geometry`);
      assert.ok(a.triangles <= (d.budget?.triangles ?? Infinity), `${d.id} ${st}: ${a.triangles} triangles within ${d.budget?.triangles}`);
      assert.deepEqual(a.report.problems, [], `${d.id} ${st}: builder problems`);
      for (const m of a.materials) assert.ok(known.has(m.replace(/~anim$/, '')), `${d.id}: material ${m}`);
      assert.ok(!a.materials.includes('propAtlas'), `${d.id}: atlas parts go to propAtlas~anim, never a second static atlas mesh`);
    }
  }
});

test('prop atlas cells lie inside the atlas and do not overlap', () => {
  const cells: [number, number, number, number, string][] = [];
  for (const [id, r] of Object.entries(PROP_ATLAS))
    for (let v = 0; v < r.variants; v++) {
      const uv = atlasCellUV(r, v);
      assert.ok(uv.u0 >= 0 && uv.u1 <= 1 && uv.v0 >= 0 && uv.v1 <= 1, `${id}[${v}] inside`);
      cells.push([uv.u0, uv.u1, uv.v0, uv.v1, `${id}[${v}]`]);
    }
  for (let i = 0; i < cells.length; i++)
    for (let j = i + 1; j < cells.length; j++) {
      const [a, b] = [cells[i], cells[j]];
      const overlap = a[0] < b[1] && b[0] < a[1] && a[2] < b[3] && b[2] < a[3];
      assert.ok(!overlap, `${a[4]} overlaps ${b[4]}`);
    }
});

test('tilted parts are built in the partAxes frame: built bounds = partBounds()', () => {
  const base = parts.find((d) => d.placement.kind === 'cell')!;
  const tilted: PropPart[] = [
    { id: 'jib', shape: 'box', material: 'timber', at: [0.1, 0.5, -0.2], yaw: 90, pitch: 35, size: [0.14, 0.14, 1.2] },
    { id: 'drum', shape: 'cylinder', material: 'timber', at: [-0.3, 0.6, 0], roll: 90, radius: 0.3, height: 0.5, segments: 32 },
    { id: 'board', shape: 'card', material: 'plaster', at: [0, 0.2, 0.3], pitch: -40, roll: 20, size: [0.6, 0.4] },
  ] as PropPart[];
  for (const part of tilted) {
    const def = validatePropDef({ ...JSON.parse(JSON.stringify(base)), parts: [part], animation: [], budget: { triangles: 200 }, styles: 'any', params: [] });
    const m = measure(def, 'iberian');
    const b = partBounds(part)!;
    // a 32-sided cylinder's polygon sits inside its circle: compare with a small tolerance
    for (let k = 0; k < 3; k++) {
      assert.ok(Math.abs(m.min[k] - b.min[k]) < 0.01, `${part.id} min[${k}] ${m.min[k]} vs ${b.min[k]}`);
      assert.ok(Math.abs(m.max[k] - b.max[k]) < 0.01, `${part.id} max[${k}] ${m.max[k]} vs ${b.max[k]}`);
    }
  }
});

test('preview_prop renders every catalogue definition offline; the animate_prop stage validates', async () => {
  syncPropRegistry(undefined, true);
  for (const d of parts) {
    const r = renderPropPreview(d);
    assert.ok(r.png.length > 1000 && r.png.subarray(1, 4).toString('ascii') === 'PNG', d.id);
    assert.match(r.text, new RegExp(`^${d.id} \\(`));
    assert.doesNotMatch(r.text, /PROBLEMS/, d.id);
    if (d.placement.kind === 'free-water') continue;
    // stage it in the first style where it exists (temple-tank is absent outside the Malabar coast)
    const style = d.styles === 'any' ? 'iberian' : (Object.entries(d.styles).find(([, o]) => !o.absent)?.[0] ?? 'iberian');
    const st = buildStage(d, { style: style as never });
    assert.ok(st.layout.props.some((p) => p.type === d.id), `${d.id} staged`);
  }
  const res = await callTool('preview_prop', { id: 'treadwheel-crane' });
  assert.ok(!res.isError);
  assert.equal(res.content[0].type, 'image');
});

test('preview_prop / animate_prop: every ready style; the default is the first style where the prop exists', async () => {
  syncPropRegistry(undefined, true);
  const textOf = (r: { content: { type: string; text?: string }[] }) => r.content.filter((c) => c.type === 'text').map((c) => c.text).join('\n');
  // temple-tank is absent outside indian: the default must not preview an empty stage
  const tank = await callTool('preview_prop', { id: 'temple-tank' });
  assert.ok(!tank.isError, textOf(tank));
  assert.match(textOf(tank), /^temple-tank \(indian, rect\): [1-9]\d* triangles/);
  for (const style of ['iberian', 'arabian', 'swahili', 'indian', 'sahel']) {
    const r = await callTool('preview_prop', { id: 'treadwheel-crane', style });
    assert.ok(!r.isError, `${style}: ${textOf(r)}`);
    assert.match(textOf(r), new RegExp(`^treadwheel-crane \\(${style},`));
  }
  const absent = await callTool('preview_prop', { id: 'temple-tank', style: 'arabian' });
  assert.match(textOf(absent), /absent in arabian/);
  // animate_prop refuses a style where the prop is absent before it needs the dev server
  const anim = await callTool('animate_prop', { id: 'temple-tank', style: 'swahili' });
  assert.ok(anim.isError);
  assert.match(textOf(anim), /absent in swahili/);
  assert.ok((await callTool('preview_prop', { id: 'treadwheel-crane', style: 'northern' })).isError, 'styles without a kit are refused');
});
