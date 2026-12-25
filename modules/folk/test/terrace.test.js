// A quarter of an hour at the railing where everybody arrives, without a picture: nobody changes their coat, nobody is gone or there from one picture to the next, also when real
// players fill the terrace and leave it again, and with less movement nobody leaves the ground.
import test from 'node:test';
import assert from 'node:assert/strict';
import { chance, lookOf } from '../client/terrace/looks.js';
import { createPose } from '../client/terrace/moves.js';
import { createPlays } from '../client/terrace/plays.js';
import { crowd, nextJump } from '../server/terrace/cues.js';
import { CUE, FULL } from '../shared/defs/life.js';

const HOME = { x: 284, y: 56, z: 192, yaw: 0 }, BENCH = { x: 298.4, y: 56, z: 187, yaw: 0.4 }, HZ = 20, START = 1.7981e12;

/** Runs the terrace for so many seconds. crowded: s -> how many real players stand there. each(now, before): both id -> { x, y, z, there, coat }. */
function terrace(seconds, { calm = false, crowded = () => 1, each }) {
  let now = new Map(), before = new Map(), ms = START;
  const casts = new Map(), state = { [CUE]: null, [FULL]: [0, 0] };
  const stage = {
    pose: createPose(), eye: { x: HOME.x, y: HOME.y + 2, z: HOME.z }, distance: () => 5, sees: () => true, bodies: { thing() {} },
    cast(part, n, only = null, place = null, beside = null) { const id = `${part}.${n}`; if (!casts.has(id)) casts.set(id, { id, look: lookOf(id, () => 0, only, beside, place), own: chance(id, 'own') }); return casts.get(id); },
    show(id, look, x, y, z, yaw, { there = 1 }) { assert.ok(!now.has(id), `${id} is there twice`); const p = { x, y, z, yaw, there, coat: look.coat }; if (there > 0) now.set(id, p); return { x, y, z, yaw, here: there }; },
  };
  const plays = createPlays({ folk: { mark: () => HOME, calm: () => calm }, app: { store: { get: () => state }, props: { all: () => [BENCH] } }, stage, chance });
  for (let i = 0; i < seconds * HZ; i++, ms += 1000 / HZ) {
    const s = i / HZ;
    if (i % (HZ * 78) === HZ * 20) state[CUE] = nextJump(state[CUE], ms);
    if (i % (HZ * 2) === 0) state[FULL] = crowd(state[FULL], crowded(s), ms);
    [now, before] = [before, now]; now.clear();
    plays.show(ms, 2);
    each(now, before, s);
  }
}

/** Nobody jumps from place to place, comes out of nothing or goes into it. */
function steady(now, before, s) {
  for (const [id, p] of now) {
    const q = before.get(id), far = q && Math.hypot(p.x - q.x, p.y - q.y, p.z - q.z);
    if (q) { assert.equal(p.coat, q.coat); assert.ok(far < (id.startsWith('rest') ? 1.6 : 0.75), `${id} jumps ${far.toFixed(2)} m after ${s} s`); }
    else if (before.size) assert.ok(p.there < 0.3 || p.y < HOME.y - 3, `${id} is suddenly there after ${s} s, at ${(p.x - HOME.x).toFixed(1)} ${(p.y - HOME.y).toFixed(1)} ${(p.z - HOME.z).toFixed(1)}`);
  }
  for (const [id, q] of before) if (!now.has(id)) assert.ok(q.there < 0.3, `${id} is suddenly gone after ${s} s, from ${(q.x - HOME.x).toFixed(1)} ${(q.y - HOME.y).toFixed(1)} ${(q.z - HOME.z).toFixed(1)}`);
}

test('a quarter of an hour at the railing: nobody changes their coat, nobody is suddenly gone or there', () => {
  let most = 0, high = 0;
  terrace(900, { each(now, before, s) { steady(now, before, s); most = Math.max(most, now.size); for (const p of now.values()) high = Math.max(high, p.y - HOME.y); } });
  assert.ok(most >= 6, `${most} people`);
  assert.ok(high > 10, 'and somebody flew');
});

test('nor when real players fill the terrace and leave it again, whenever that is', () => {
  for (const [from, long] of [[50, 6], [90, 20], [150, 60], [230, 12], [300, 200]]) terrace(620, { crowded: s => (s > from && s < from + long ? 9 : 1), each: steady });
});

test('with less movement nobody leaves the ground, and nobody is suddenly gone', () => {
  let high = 0;
  terrace(400, { calm: true, each(now, before, s) { steady(now, before, s); for (const [id, p] of now) if (p.y - HOME.y > high) high = p.y - HOME.y; } });
  assert.ok(high < 0.001, `${high} m`);
});
