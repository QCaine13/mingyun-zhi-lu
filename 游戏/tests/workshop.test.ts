// The prop workshop's pure side: blanks and fresh parts validate, field editors come from the
// schema, the stage places every kind of definition, "try it in a port" finds a spot, undo works.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BLANKS, DefHistory, enumLabel, fieldSpec, motionFields, newDefinition, newMotion, newPart, nextPartId, shapeFields, shapesFor, zhProblem } from '../src/editor/workshop/model.ts';
import { buildStage, placeNear } from '../src/editor/workshop/stage.ts';
import { applyOps, createPort } from '../src/port/ops.ts';
import { applyPropDefOps } from '../src/props/ops.ts';
import { propDefs, setPropDefs } from '../src/props/registry.ts';
import { PART_SHAPES, PROP_MOTIONS } from '../src/props/types.ts';

// only the workshop's own definitions are registered (the fixtures follow the style list, which moves)
const LIB: never[] = [];
setPropDefs(LIB);

test('every blank validates; every shape a blank allows gets a fresh part that validates', () => {
  for (const b of BLANKS) {
    let d = newDefinition(`t-${b.kind}`, `测试${b.label}`, { blank: b.kind });
    assert.equal(d.placement.kind, b.kind);
    for (const s of shapesFor(b.kind)) {
      const part = newPart(d, s.id);
      d = applyPropDefOps(d, [{ op: 'addPart', part }]);
      assert.ok(d.parts.some((p) => p.id === part.id), `${b.kind}: ${s.id}`);
    }
    // every field of every shape has a zh editor
    for (const s of PART_SHAPES) for (const f of shapeFields(s.id)) assert.notEqual(fieldSpec(s.id, f).label, f, `${s.id}.${f} has a label`);
  }
  assert.equal(nextPartId(newDefinition('x', 'x', { blank: 'cell' }), 'body'), 'body-2');
});

test('fresh motions validate on a box; motion fields have zh labels', () => {
  const d = newDefinition('m', '动', { blank: 'cell' });
  for (const m of PROP_MOTIONS) {
    if (m.id === 'flipbook') continue;
    const r = applyPropDefOps(d, [{ op: 'setAnimation', part: 'body', animation: newMotion(m.id) as never }]);
    assert.equal(r.animation[0].motion, m.id);
    for (const f of motionFields(m.id)) assert.notEqual(f.spec.label, f.field);
  }
});

test('the stage holds every placement kind; placeNear finds a spot in a port', () => {
  for (const b of BLANKS) {
    const d = newDefinition(`stage-${b.kind}`, b.label, { blank: b.kind });
    setPropDefs([...LIB, d]);
    const st = buildStage(d, { style: 'iberian' });
    assert.equal(st.problem, null, `${b.kind}: ${st.problem}`);
    assert.equal(st.layout.props[st.index].type, d.id);
    const L = applyOps(createPort({ name: 'p', width: 20, depth: 16 }), [{ op: 'addBuilding', building: { id: 'h', x: 4, z: 3, w: 4, d: 3, floors: 2, roof: 'gable', wall: 'plaster' } }, { op: 'paint', rect: { x: 0, z: 13, w: 20, d: 3 }, ground: 'water', level: 0 }]);
    const r = placeNear(L, d, 10, 8);
    assert.ok(r, `placeNear ${b.kind}`);
    assert.equal(r!.layout.props.length, 1);
  }
  setPropDefs(LIB);
  assert.ok(propDefs().length === LIB.length);
});

test('undo / redo with coalescing; zh messages; enum labels when given', () => {
  let t = 0;
  const a = newDefinition('h', '甲', { blank: 'cell' });
  const h = new DefHistory(a, () => t);
  const b = applyPropDefOps(a, [{ op: 'updatePropDef', patch: { label: '乙' } }]);
  const c = applyPropDefOps(b, [{ op: 'updatePropDef', patch: { label: '丙' } }]);
  h.commit(b, '改', 'k');
  t = 500;
  h.commit(c, '改', 'k');
  assert.equal(h.current.label, '丙');
  assert.equal(h.undo()?.label, '甲', 'coalesced into one step');
  assert.equal(h.redo()?.label, '丙');
  assert.match(zhProblem('port lisbon would stop validating: props[3] (scratch-x) is inside a building'), /^会让港口 lisbon 里用到它的摆放变得无效/);
  assert.match(zhProblem('op[0] (addPart) failed:\n  - parts[1] (rope): a catenary part only works in a span placement (this definition is cell)'), /^「下垂的绳」只能用在「两点之间」/);
  assert.equal(enumLabel({ id: 'icon', label: '图案', type: 'enum', values: ['a', 'b'], default: 'a', write: 'always', valueLabels: ['甲', '乙'] }, 'b'), '乙');
  assert.equal(enumLabel({ id: 'icon', label: '图案', type: 'enum', values: ['a', 'b'], default: 'a', write: 'always' }, 'a'), 'a');
});
