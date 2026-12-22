import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parsePort } from '../src/port/format.ts';
import type { PortLayout } from '../src/port/layout.ts';
import { applyOps, createPort } from '../src/port/ops.ts';
import { makeWalkMap, stepMove, type Body, type Walkable } from '../src/port/walk.ts';

const SPEED = 3.4;
const FPS = [15, 24, 30, 60, 144, 240];

/** Walk `body` toward (tx, tz) for up to `seconds` at the given fps; returns the final body. */
function walk(world: Walkable, start: Body, dirX: number, dirZ: number, fps: number, seconds: number, others: Body[] = []): Body {
  const b = { ...start };
  const dt = 1 / fps;
  const l = Math.hypot(dirX, dirZ);
  for (let t = 0; t < seconds; t += dt) {
    const p = stepMove(b, (dirX / l) * SPEED * dt, (dirZ / l) * SPEED * dt, world, others);
    b.x = p.x;
    b.y = p.y;
    b.z = p.z;
  }
  return b;
}

/** 12 x 6 cobble strip at level 0 with a raised plateau east of x = 6. */
function plateau(levels: number, stairs?: { rise: '+x' | '+z' | '-x' | '-z'; height: number; x?: number; z?: number }): PortLayout {
  let L = createPort({ name: 't', width: 12, depth: 8, ground: 'cobble', level: 0 });
  L = applyOps(L, [{ op: 'setSpawn', x: 1.5, z: 3.5 }]);
  L = applyOps(L, [{ op: 'paint', rect: { x: 7, z: 0, w: 5, d: 8 }, level: levels }]);
  if (stairs) L = applyOps(L, [{ op: 'addStairs', stairs: { x: stairs.x ?? 6, z: stairs.z ?? 3, rise: stairs.rise, height: stairs.height } }]);
  return L;
}

test('makeWalkMap matches buildPort rules: water, buildings, cell props block; boats do not', () => {
  const L = parsePort(readFileSync(new URL('../src/content/ports/sample-dock.json', import.meta.url), 'utf8'));
  const w = makeWalkMap(L);
  for (const b of L.buildings) assert.equal(w.heightAt(b.x + 0.5, b.z + 0.5), null, `building ${b.id}`);
  for (const p of L.props) {
    if (p.type === 'boat') continue;
    assert.equal(w.heightAt(p.x + 0.5, p.z + 0.5), null, `${p.type} at ${p.x},${p.z}`);
  }
  assert.equal(w.heightAt(-0.5, 3), null);
  assert.equal(w.isWater(-1, 3), true);
  assert.equal(w.isWater(0, 19), true);
  assert.equal(w.heightAt(L.spawn.x, L.spawn.z), L.elevation[Math.floor(L.spawn.z)][Math.floor(L.spawn.x)]);
  // stairs interpolate along the rise
  const s = L.stairs[0];
  const base = L.elevation[s.z][s.x];
  assert.equal(w.heightAt(s.x + 0.25, s.z + 0.5), base + s.height * 0.25);
});

for (const rise of ['+x', '+z'] as const) {
  test(`stairs height 1.0 (rise ${rise}) are climbable and descendable at ${FPS.join('/')} fps`, () => {
    // level 4 * 0.25 = 1.0 plateau; stairs on the low cell next to it
    const L =
      rise === '+x'
        ? plateau(4, { rise: '+x', height: 1.0 })
        : (() => {
            let M = createPort({ name: 't', width: 8, depth: 12, ground: 'cobble', level: 0 });
            M = applyOps(M, [{ op: 'setSpawn', x: 3.5, z: 1.5 }, { op: 'paint', rect: { x: 0, z: 7, w: 8, d: 5 }, level: 4 }, { op: 'addStairs', stairs: { x: 3, z: 6, rise: '+z', height: 1.0 } }]);
            return M;
          })();
    const w = makeWalkMap(L);
    const start: Body = rise === '+x' ? { x: 3.5, y: 0, z: 3.5, radius: 0.3 } : { x: 3.5, y: 0, z: 3.5, radius: 0.3 };
    for (const fps of FPS) {
      const up = walk(w, start, rise === '+x' ? 1 : 0, rise === '+z' ? 1 : 0, fps, 2.5);
      assert.ok((rise === '+x' ? up.x : up.z) > 8.5, `${fps} fps: stopped at ${up.x.toFixed(2)},${up.z.toFixed(2)}`);
      assert.equal(up.y, 1.0);
      const down = walk(w, up, rise === '+x' ? -1 : 0, rise === '+z' ? -1 : 0, fps, 4);
      assert.ok((rise === '+x' ? down.x : down.z) < 3, `${fps} fps descend: stopped at ${down.x.toFixed(2)},${down.z.toFixed(2)}`);
      assert.equal(down.y, 0);
    }
  });
}

test('a 2-level ledge (0.5) without stairs blocks at every frame rate; a 1-level step (0.25) does not', () => {
  for (const fps of FPS) {
    const ledge = makeWalkMap(plateau(2));
    const b = walk(ledge, { x: 3.5, y: 0, z: 3.5, radius: 0.3 }, 1, 0, fps, 2);
    assert.ok(b.x < 7 - 0.29 && b.x > 6.5, `${fps} fps: x ${b.x}`);
    assert.equal(b.y, 0);
    // and from above it is a drop that cannot be walked down either
    const top = walk(ledge, { x: 9.5, y: 0.5, z: 3.5, radius: 0.3 }, -1, 0, fps, 2);
    assert.ok(top.x >= 7.3 - 1e-9, `${fps} fps: walked off the ledge to x ${top.x}`);
    const step = makeWalkMap(plateau(1));
    const s = walk(step, { x: 3.5, y: 0, z: 3.5, radius: 0.3 }, 1, 0, fps, 2.5);
    assert.ok(s.x > 9, `${fps} fps: 0.25 step not climbed (x ${s.x})`);
  }
});

test('stairs cannot be left sideways where the drop exceeds the step limit', () => {
  const L = plateau(4, { rise: '+x', height: 1.0 });
  const w = makeWalkMap(L);
  // standing high on the stairs (x 6.85 => height 0.85), walking south onto the level-0 cell
  for (const fps of FPS) {
    const b = walk(w, { x: 6.85, y: 0.85, z: 3.5, radius: 0.3 }, 0, 1, fps, 1.5);
    assert.ok(b.z < 4 - 0.17, `${fps} fps: z ${b.z}`);
  }
});

test('never enters buildings, props or water at any frame rate, in any direction', () => {
  let L = createPort({ name: 't', width: 14, depth: 14, ground: 'cobble', level: 2 });
  L = applyOps(L, [
    { op: 'setSpawn', x: 7.5, z: 7.5 },
    { op: 'paint', rect: { x: 0, z: 0, w: 14, d: 2 }, ground: 'water' },
    { op: 'addBuilding', building: { x: 10, z: 5, w: 3, d: 4, floors: 1, roof: 'flat', wall: 'stone' } },
    { op: 'addProp', prop: { type: 'barrel', x: 4, z: 7 } },
    { op: 'addProp', prop: { type: 'lantern', x: 7, z: 11 } },
  ]);
  const w = makeWalkMap(L);
  const r = 0.3;
  const clear = (b: Body) => {
    for (const [px, pz] of [[-r, -r * 0.6], [r, -r * 0.6], [-r, r * 0.6], [r, r * 0.6], [0, 0]]) if (w.heightAt(b.x + px, b.z + pz) === null) return false;
    return true;
  };
  for (const fps of FPS)
    for (let a = 0; a < 16; a++) {
      const ang = (a / 16) * Math.PI * 2;
      const b = walk(w, { x: 7.5, y: 0.5, z: 7.5, radius: r }, Math.cos(ang), Math.sin(ang), fps, 3);
      assert.ok(clear(b), `${fps} fps dir ${a}: ended inside an obstacle at ${b.x},${b.z}`);
    }
});

test('other bodies block approach but never trap', () => {
  const L = createPort({ name: 't', width: 10, depth: 6, ground: 'cobble', level: 2 });
  const w = makeWalkMap(L);
  const npc: Body = { x: 6, y: 0.5, z: 3, radius: 0.3 };
  const b = walk(w, { x: 2, y: 0.5, z: 3, radius: 0.3 }, 1, 0, 60, 2, [npc]);
  assert.ok(b.x <= 6 - 0.6 + 1e-9 && b.x > 5.3, `x ${b.x}`);
  const away = walk(w, b, -1, 0, 60, 0.5, [npc]);
  assert.ok(away.x < b.x - 1);
});
