// The animated layer's builder API (src/port/kit.ts): attributes, scope rules, phase, emitters.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ANIM_CODE, ANIM_SUFFIX, ANIM_WIND, Kit, animPhase, box, type V3 } from '../src/port/kit.ts';

// attributes are float32: compare against float32-rounded expectations
const f32 = Math.fround;

test('animated geometry carries pivot / axis / params / weight; static geometry does not', () => {
  const k = new Kit();
  box(k.get('iron'), [0, 0, 0], [1, 1, 1]);
  k.animated({ kind: 'sway', pivot: [5, 2, 3], axis: [1, 0, 0], amplitude: 0.1, frequency: 0.3, followsWind: true }, () => box(k.get('ornament'), [4.5, 0, 2.5], [5.5, 2, 3.5]));
  assert.deepEqual([...k.parts.keys()].sort(), ['iron', `ornament${ANIM_SUFFIX}`]);
  const stat = k.parts.get('iron')!.build();
  assert.equal(stat.getAttribute('animParams'), undefined);
  const g = k.parts.get(`ornament${ANIM_SUFFIX}`)!.build();
  const n = g.getAttribute('position').count;
  assert.ok(n > 0);
  for (const name of ['animPivot', 'animAxis', 'animParams', 'animWeight']) assert.equal(g.getAttribute(name).count, n, name);
  const piv = g.getAttribute('animPivot');
  const par = g.getAttribute('animParams');
  for (let i = 0; i < n; i++) {
    assert.deepEqual([piv.getX(i), piv.getY(i), piv.getZ(i)], [5, 2, 3]);
    assert.equal(par.getX(i), ANIM_CODE.sway + ANIM_WIND);
    assert.ok(par.getY(i) > 0, 'sway angle');
    assert.equal(par.getZ(i), f32(0.3));
    assert.equal(par.getW(i), f32(animPhase([5, 2, 3])));
  }
  // flutter: weight 0 on the fixed edge, 1 on the free edge
  const f = new Kit();
  f.animated({ kind: 'flutter', pivot: [0, 0, 0], along: [1, 0, 0], normal: [0, 0, 1], amplitude: 0.2, frequency: 1 }, () =>
    f.get('ornament').quad([0, 0, 0], [2, 0, 0], [2, 1, 0], [0, 1, 0], [[0, 0], [1, 0], [1, 1], [0, 1]], [0, 0, 1]),
  );
  const fg = f.parts.get(`ornament${ANIM_SUFFIX}`)!.build();
  const pos = fg.getAttribute('position');
  const w = fg.getAttribute('animWeight');
  for (let i = 0; i < pos.count; i++) assert.equal(w.getX(i), f32(pos.getX(i) / 2));
  // bounds grow by the amplitude
  assert.ok(fg.boundingBox!.max.z >= 0.2 - 1e-9);
});

test('animated scopes refuse to nest, and geometry fetched outside a scope stays static', () => {
  const k = new Kit();
  assert.throws(
    () => k.animated({ kind: 'bob', pivot: [0, 0, 0], amplitude: 0.1, frequency: 1 }, () => k.animated({ kind: 'bob', pivot: [1, 0, 0], amplitude: 0.1, frequency: 1 }, () => {})),
    /do not nest/,
  );
  // the failed outer scope did not leave the kit in animated mode
  box(k.get('iron'), [0, 0, 0], [1, 1, 1]);
  assert.ok(k.parts.has('iron'));
  const g = k.get('timber');
  k.animated({ kind: 'bob', pivot: [0, 0, 0], amplitude: 0.1, frequency: 1 }, () => box(g, [0, 0, 0], [1, 1, 1]));
  assert.ok(!k.parts.has(`timber${ANIM_SUFFIX}`));
});

test('phase depends only on the pivot position (and the kit phase origin), not on build order', () => {
  const pivots: V3[] = [[1, 0, 2], [7.5, 3, -4], [20, 0.5, 11]];
  const build = (order: number[]) => {
    const k = new Kit();
    for (const i of order) {
      const p = pivots[i];
      k.animated({ kind: 'sway', pivot: p, axis: [0, 0, 1], amplitude: 0.05, frequency: 0.2 }, () => box(k.get('trees'), [p[0], p[1], p[2]], [p[0] + 1, p[1] + 1, p[2] + 1]));
    }
    const g = k.parts.get(`trees${ANIM_SUFFIX}`)!.build();
    const piv = g.getAttribute('animPivot');
    const par = g.getAttribute('animParams');
    const byPivot = new Map<string, number>();
    for (let i = 0; i < piv.count; i++) byPivot.set(`${piv.getX(i)},${piv.getY(i)},${piv.getZ(i)}`, par.getW(i));
    return byPivot;
  };
  const a = build([0, 1, 2]);
  const b = build([2, 0, 1]);
  assert.deepEqual([...a.entries()].sort(), [...b.entries()].sort());
  for (const p of pivots) assert.equal(a.get(p.map(f32).join(',')), f32(animPhase(p)));
  assert.equal(animPhase([3, 1, 2]), animPhase([3, 1, 2]));
  assert.notEqual(animPhase([3, 1, 2]), animPhase([3, 1, 2.5]));
  // local geometry (a ship): the phase follows the world position given by phaseOrigin
  const k = new Kit();
  k.phaseOrigin = [100, 0, 50];
  k.animated({ kind: 'bob', pivot: [1, 2, 3], amplitude: 0.1, frequency: 1 }, () => box(k.get('sail'), [0, 0, 0], [1, 1, 1]));
  const w = k.parts.get(`sail${ANIM_SUFFIX}`)!.build().getAttribute('animParams').getW(0);
  assert.equal(w, f32(animPhase([101, 2, 53])));
});

test('emitters come out in one order whatever order they were registered in', () => {
  const list = [
    { at: [3, 1, 2] as V3, kind: 'smoke' as const, rate: 3 },
    { at: [1, 5, 2] as V3, kind: 'sparks' as const, rate: 4 },
    { at: [3, 1, 2] as V3, kind: 'sparks' as const, rate: 4 },
    { at: [-2, 0, 9] as V3, kind: 'steam' as const, rate: 1 },
    { at: [1, 0, 2] as V3, kind: 'smoke' as const, rate: 2 },
  ];
  const run = (order: number[]) => {
    const k = new Kit();
    for (const i of order) k.emit(list[i]);
    return k.emitters;
  };
  const a = run([0, 1, 2, 3, 4]);
  assert.deepEqual(run([4, 3, 2, 1, 0]), a);
  assert.deepEqual(run([2, 4, 0, 3, 1]), a);
  assert.deepEqual(a.map((e) => e.at[0]), [-2, 1, 1, 3, 3]);
});
