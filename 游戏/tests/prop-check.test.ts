// prop:check offline part (tools/prop-check): structure + byte stability, regional coverage,
// atlases, ports using the type, geometry checks 2-5 (built in node); the live checks are reported
// as not implemented, never passed.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { copyFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { formatPropDef } from '../src/props/format.ts';
import { validatePropDef } from '../src/props/validate.ts';
import { NOT_IMPLEMENTED, checkProp, summarize } from '../tools/prop-check/check.ts';
import { BUOY, SHOP_SIGN } from './fixtures/prop-defs.ts';

test('prop check: pass, formatting, coverage, atlases, ports; todo steps are never passed', (t) => {
  const root = mkdtempSync(join(tmpdir(), 'prop-check-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const props = join(root, 'props');
  const ports = join(root, 'ports');
  const atlas = join(root, 'atlas');
  for (const d of [props, ports, atlas]) mkdirSync(d);
  const opts = { propsDir: props, portsDir: ports, atlasDir: atlas };
  writeFileSync(join(props, 'shop-sign.json'), formatPropDef(validatePropDef(SHOP_SIGN)));
  const r = checkProp('shop-sign', opts);
  assert.equal(r.pass, true);
  const st = Object.fromEntries(r.steps.map((s) => [s.name, s.status]));
  assert.deepEqual(st, { '1-structure': 'pass', '6-regions': 'pass', atlases: 'pass', 'budget-declared': 'pass', ports: 'pass', '2-texel-density': 'pass', '3-footprint': 'pass', '4-budget': 'pass', '5-motion': 'pass', ...Object.fromEntries(NOT_IMPLEMENTED.map((s) => [s.name, 'todo'])) });
  assert.match(summarize(r, 20, 'en'), /PASS shop-sign .*1 live check\(s\) NOT IMPLEMENTED \(not passed\)/);
  assert.match(summarize(r), /PASS shop-sign .*离线检查通过；1 项在线检查未实现（不算通过）/);
  assert.ok(r.steps.every((s) => s.en && s.detail), 'every step in both languages');
  assert.match(summarize(r), /TODO 7-9-live/);
  // not canonical -> structure fails
  writeFileSync(join(props, 'buoy.json'), JSON.stringify(BUOY));
  assert.match(checkProp('buoy', opts).steps[0].en, /not in canonical formatting/);
  assert.equal(checkProp('buoy', opts).pass, false);
  // an atlas part needs its PNG
  // (a region of the shared prop atlas, at its cell size: 14 x 10 texels = 0.875 x 0.625)
  const withAtlas = validatePropDef({ ...SHOP_SIGN, parts: [{ id: 'board', shape: 'card', atlas: 'shop-signs', size: [0.875, 0.625] }], animation: [], styles: 'any' });
  writeFileSync(join(props, 'shop-sign.json'), formatPropDef(withAtlas));
  assert.match(checkProp('shop-sign', opts).steps.find((s) => s.name === 'atlases')?.en ?? '', /missing public\/props\/shop-signs\.png/);
  copyFileSync(fileURLToPath(new URL('../public/props/shop-signs.png', import.meta.url)), join(atlas, 'shop-signs.png'));
  assert.equal(checkProp('shop-sign', opts).pass, true);
  // invalid file -> structure fails with its problems; missing file -> clear failure
  writeFileSync(join(props, 'bad.json'), '{"format": 1, "id": "bad"}');
  const b = checkProp('bad', opts);
  assert.equal(b.pass, false);
  assert.ok((b.problems ?? []).some((p) => /placement must be/.test(p)));
  assert.match(checkProp('nope', opts).steps[0].en, /no definition file/);
});
