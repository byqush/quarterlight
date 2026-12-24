// Somebody is built in: blocks or a thing appear where they stand. The browser looks for a way out, and the server has to let them take one instead of
// pulling them back into the rock. The real body, the real check and the real answer of the server, without a browser. Owner: L03.
import test from 'node:test';
import assert from 'node:assert/strict';
import { bench } from './bench.js';

const FLOOR = 4;
const yard = () => bench({ rules: { gravity: 24 }, build: w => w.box(0, 0, 0, 127, FLOOR - 1, 127, 'core:stone') });
/** Blocks are there on both sides at once, as with a good line. */
function wall(b, from, to) { b.tools.box(...from, ...to, 'core:stone'); b.them._move.excuse(); }
const free = b => b.room.space.fits(b.them.x, b.them.y + 0.01, b.them.z);
const told = b => b.sent.filter(m => m.type === 'notice').length;
/** Out, on both sides at the same place, after one refusal at most, and able to walk away. */
function out(b, what) {
  assert.ok(b.refused.length <= 1, `${what}: ${b.refused.length} refusals`);
  assert.ok(free(b), `${what}: still inside, at ${b.them.y}`);
  const { z } = b.p, n = b.refused.length;
  b.run(1, { forward: 1 });
  assert.ok(z - b.p.z > 3 && Math.abs(b.p.z - b.them.z) < 0.5, `${what}: does not get away`);
  assert.equal(b.refused.length, n, `${what}: walks on without a refusal`);
}

test('a solid block over somebody who stands there lets them out on top, whatever its height', () => {
  for (const h of [3, 4, 5, 6, 7, 8, 10, 20]) {
    const b = yard();
    b.at(64.5, FLOOR, 64.5); b.run(0.5);
    wall(b, [50, FLOOR, 50], [80, FLOOR + h - 1, 80]);
    b.run(1);
    assert.ok(Math.abs(b.p.y - FLOOR - h) < 0.05, `${h} high: ${b.p.y}`);
    assert.equal(told(b), b.refused.length, 'and says so where it was not a mere step');
    out(b, `${h} high`);
  }
});

test('a block over somebody who walks, with the hole where they were a moment ago', () => {
  for (const lag of [0.4, 0.5]) for (const h of [3, 5, 9]) {
    const b = yard();
    b.at(64.5, FLOOR, 80); b.run(1.2, { forward: 1 });
    const hole = Math.floor(b.trail.findLast(r => r.t <= b.now - lag * 1000).z), z = Math.floor(b.p.z);
    wall(b, [58, FLOOR, z - 7], [71, FLOOR + h - 1, z + 7]);
    b.tools.box(64, FLOOR, hole, 64, FLOOR + 1, hole, null);
    b.run(3, { forward: 1 });
    assert.ok(b.refused.length <= 1, `lag ${lag}, ${h} high: ${b.refused.length} refusals`);
    assert.ok(free(b));
  }
});

test('a ceiling that comes down to the knees lets one out through the top', () => {
  const b = yard();
  b.at(64.5, FLOOR, 64.5); b.run(0.5);
  wall(b, [50, FLOOR + 1, 50], [80, FLOOR + 3, 80]);
  b.run(1);
  out(b, 'a ceiling');
});

test('a thing as big as a house lets one out as well, and nobody is put behind a wall by it', () => {
  const b = yard();
  b.tools.box(62, FLOOR, 40, 62, FLOOR + 20, 90, 'core:stone'); b.tools.box(66, FLOOR, 40, 66, FLOOR + 20, 90, 'core:stone');
  b.at(64.5, FLOOR, 64.5); b.run(0.5);
  for (const c of [b.app.physics.colliders, b.room.colliders]) c.set('prop:big', [{ c: [64.5, FLOOR + 2, 64.5], h: [2, 2, 20], yaw: 0 }], { kind: 'prop', id: 'big' });
  b.run(1);
  assert.ok(b.p.x > 63 && b.p.x < 66);
  out(b, 'a thing');
});

test('where nothing is free far and wide, whoever tries to walk is back at the start after a moment; whoever waits is left alone', () => {
  for (const [what, low, high] of [['rock', 0, 60], ['a crack', 1, 9]]) {
    const b = yard();
    b.at(30.5, FLOOR, 30.5); b.run(0.5);
    wall(b, [20, FLOOR + low, 20], [40, FLOOR + high, 40]);
    b.run(3);
    assert.equal(b.sent.filter(m => m.type === 'respawn').length, 0, what);
    b.run(2, { forward: 1 });
    assert.equal(b.sent.filter(m => m.type === 'respawn').length, 1, what);
    assert.ok(Math.hypot(b.them.x - 64, b.them.z - 64) < 6, what);
    assert.deepEqual(b.refused, []);
  }
});

test('being let out is for those who are inside something: a step through a wall is refused as ever', () => {
  const b = yard();
  b.tools.box(50, FLOOR, 60, 80, FLOOR + 5, 60, 'core:stone');
  b.at(64.5, FLOOR, 61.4);
  b.cheat([{ x: 64.5, y: FLOOR, z: 58.5, mode: 'walk' }, { x: 64.5, y: FLOOR, z: 60.5, mode: 'walk' }]);
  assert.equal(b.refused.length, 2);
  assert.deepEqual([b.them.x, b.them.y, b.them.z], [64.5, FLOOR, 61.4]);
  assert.equal(told(b), 0);
});
