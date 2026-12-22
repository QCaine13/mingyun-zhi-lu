// N4 stand-in poses (src/render/crowdPose.ts): work beat, turn-taking talk, sitting crop, scatter
// hop, and standing turns without a pop.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { HOP, SIT, TALK, TURN_TIME, TurnMemory, WORK, poseOf, type PoseInput } from '../src/render/crowdPose.ts';

const agent = (o: Partial<PoseInput>): PoseInput => ({ id: 'a', look: 0, kind: 'person', action: 'stand', moving: false, ...o });

test('work: a visible beat - wind-up stretches, the strike squashes and leans in, then rests', () => {
  const at = (ph: number, face: 'down' | 'left' = 'left') => poseOf(agent({ action: 'work', actionPhase: ph }), face, 0);
  assert.ok(at(0.45).sy > 1.02, 'wind-up stretches');
  const hit = at(WORK.strike[1]);
  assert.ok(Math.abs(hit.sy - (1 - WORK.squash)) < 1e-9, 'strike squashes fully');
  assert.ok(hit.lean < -0.1, 'facing left: leans left into the blow');
  assert.ok(at(WORK.strike[1], 'down').sx > 1.05, 'facing the camera: widens instead');
  assert.deepEqual(at(0), at(1 - 1e-12 + 1e-12), 'periodic');
  assert.ok(Math.abs(at(0.999).sy - 1) < 0.01, 'recovers by the end of the beat');
  // walking while "working" (on the way to the spot) is a plain walk
  assert.equal(poseOf(agent({ action: 'work', moving: true, actionPhase: 0.6 }), 'left', 0).sy, 1);
});

test('talk: partners take turns - never both gesturing at once; a lone talker stands still', () => {
  const a = agent({ id: 'ana', action: 'talk', talkingTo: ['bea'] });
  const b = agent({ id: 'bea', action: 'talk', talkingTo: ['ana'] });
  let aMoved = 0;
  let bMoved = 0;
  for (let t = 0; t < 10; t += 0.01) {
    const pa = poseOf(a, 'right', t);
    const pb = poseOf(b, 'left', t);
    const ma = pa.sy !== 1 || pa.lean !== 0;
    const mb = pb.sy !== 1 || pb.lean !== 0;
    assert.ok(!(ma && mb), `both move at t=${t}`);
    aMoved += +ma;
    bMoved += +mb;
  }
  assert.ok(aMoved > 300 && bMoved > 300, 'both get turns');
  // a three-way group rotates through all three
  const ids = ['c', 'a', 'b'];
  const speakers = new Set<string>();
  for (let k = 0; k < 3; k++)
    for (const id of ids) {
      const p = poseOf(agent({ id, action: 'talk', talkingTo: ids.filter((x) => x !== id) }), 'down', (k + 0.15) * TALK.turn);
      if (p.sy !== 1) speakers.add(id);
    }
  assert.equal(speakers.size, 3);
  assert.equal(poseOf(agent({ action: 'talk', talkingTo: [] }), 'down', 0.15).sy, 1);
});

test('sit: legs cropped, the rest shortened and seated; scatter: birds hop, people do not', () => {
  const s = poseOf(agent({ action: 'sit' }), 'down', 3);
  assert.equal(s.crop, SIT.crop);
  assert.equal(s.sy, SIT.sy);
  assert.equal(s.seat, SIT.seat);
  const hops = [0, 0.04, 0.08, 0.12].map((t) => poseOf(agent({ kind: 'animal', moving: true, reaction: 'scatter' }), 'left', t).dy);
  assert.ok(Math.max(...hops) > HOP.height * 0.5 && Math.min(...hops) >= 0);
  assert.equal(poseOf(agent({ moving: true, reaction: 'scatter' }), 'left', 0.04).dy, 0);
});

test('turns: a standing half turn passes through a side facing; walkers and clock jumps snap', () => {
  const m = new TurnMemory();
  assert.equal(m.facing('a', 0, 'down', true, 0).face, 'down');
  assert.equal(m.facing('a', 0, 'down', true, 0.05).face, 'down');
  const mid = m.facing('a', 0, 'up', true, 0.1);
  assert.ok(mid.face === 'left' || mid.face === 'right', 'in-between facing');
  assert.equal(m.facing('a', 0, 'up', true, 0.1 + TURN_TIME / 2).face, mid.face);
  assert.equal(m.facing('a', 0, 'up', true, 0.1 + TURN_TIME + 0.01).face, 'up');
  // a quarter turn narrows briefly
  const q = m.facing('a', 0, 'left', true, 0.4);
  assert.equal(q.face, 'left');
  assert.ok(q.sx < 0.9);
  assert.equal(m.facing('a', 0, 'left', true, 0.4 + TURN_TIME).sx, 1);
  // walking: no in-between
  assert.equal(m.facing('a', 0, 'right', false, 0.6).face, 'right');
  // a jump in the clock (replay / screenshot) snaps: the image is a function of the sim state
  const fresh = new TurnMemory();
  fresh.facing('b', 0, 'down', true, 0);
  assert.equal(fresh.facing('b', 0, 'up', true, 5).face, 'up');
  assert.equal(new TurnMemory().facing('b', 0, 'up', true, 5).face, 'up');
});
