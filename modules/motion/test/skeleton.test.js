// What all parts rely on: the bench itself, lines, springs, fields on both sides, and the claims of the guard.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Colliders } from '../../../shared/physics.js';
import { pathOf } from '../shared/defs/lines.js';
import { bench } from './bench.js';

const floor = ({ box }) => box(0, 0, 0, 127, 3, 127, 'core:stone');
const near = (a, b, e = 0.05, what = '') => assert.ok(Math.abs(a - b) <= e, `${what} ${a} is not near ${b}`);

test('walking, sprinting, sliding, jumping and plain gliding are honest', () => {
  const b = bench({ build(w) { floor(w); w.box(60, 4, 60, 68, 40, 68, 'core:stone'); } });
  b.at(20.5, 4, 100.5);
  b.run(2, { forward: 1, sprint: true });
  assert.ok(b.p.z < 86, `ran to ${b.p.z}`);
  b.run(0.6, { forward: 1, crouch: true }); b.run(0.5, { forward: 1, sprint: true, jump: true });
  b.at(64.5, 41, 64.5);
  b.run(1.2, { forward: 1, sprint: true }); b.run(4, { forward: 1, jump: true });
  assert.equal(b.p.mode, 'glide');
  b.run(6, { forward: 1, jump: true }, p => { p.pitch = -0.3; });
  assert.deepEqual(b.refused, []);
});

test('the check still refuses what nobody can do', () => {
  const b = bench({ build: floor });
  b.at(20, 4, 20);
  b.cheat(Array.from({ length: 40 }, (_, i) => ({ x: 20 + i, y: 4, z: 20, mode: 'walk' })));
  assert.ok(b.refused.length > 0);
  const c = bench({ build: floor });
  c.at(20, 4, 20);
  c.cheat(Array.from({ length: 80 }, () => ({ x: 20, y: 9, z: 20, mode: 'air' })));
  assert.ok(c.refused.some(r => r.why === 'hover' || r.why === 'rise'));
});

test('lines: nearest point, direction, ends and circles', () => {
  const c = new Colliders(), at = {}, out = {};
  c.line('a', [[0, 5, 0], [10, 5, 0], [10, 5, 10]], { kind: 'rail' });
  c.line('b', [[0, 9, 0], [10, 9, 0]], { kind: 'wire' });
  assert.equal(c.lineNear(4, 5.5, 0.2, 1, at).line.id, 'a');
  near(at.s, 4); near(at.y, 5);
  assert.equal(c.lineNear(4, 5.5, 0.2, 1, at, 'wire'), null);
  c.lineNear(4, 5, 0, 1, at).line.at(15, out);
  near(out.x, 10); near(out.z, 5); near(out.tz, 1);
  c.lines.get('a').at(99, out); near(out.z, 10);
  c.line('ring', [[0, 0, 0], [4, 0, 0], [4, 0, 4], [0, 0, 4]], { closed: true });
  c.lines.get('ring').at(17, out); near(out.x, 1); near(out.z, 0);
  c.remove('a'); c.clear();
  assert.equal(c.lines.size, 0);
});

test('a path turns and grows with its thing', () => {
  const prop = { type: 'motion:rail', x: 10, y: 4, z: 10, yaw: Math.PI / 2, scale: 2, data: { dx: 0, dy: 1, dz: -10, sag: 0, bend: 0 } }, p = pathOf(prop);
  near(p[0][1], 5.6); near(p.at(-1)[0], -10); near(p.at(-1)[1], 7.6); near(p.at(-1)[2], 10);
});

test('a trampoline throws back, higher than it was fallen on only up to its least', () => {
  const b = bench({ build(w) { floor(w); w.prop('motion:trampoline', 30, 4, 30, { data: { power: 14 } }); } });
  b.at(30, 6, 30);
  let up = 0;
  b.run(1, {}, p => { up = Math.max(up, p.vy); });
  near(up, 14, 0.6);
});

test('the guard: a claim that does not hold sends one back, a good one does not', () => {
  const cheat = bench({ build: floor, claims(k, motion) { motion.claim('zero', () => false); } });
  cheat.at(20, 4, 20);
  cheat.cheat(Array.from({ length: 14 }, (_, i) => ({ x: 20, y: 4 + i * 0.2, z: 20, mode: 'zero' })));
  assert.ok(cheat.refused.some(r => r.why === 'claim'));
  near(cheat.them.y, 4, 0.7);
  const fine = bench({ build: floor, claims(k, motion) { motion.claim('zero', () => false); motion.claim('zero', () => true); } });
  fine.at(20, 4, 20);
  fine.cheat(Array.from({ length: 30 }, (_, i) => ({ x: 20, y: 4 + i * 0.2, z: 20, mode: 'zero' })));
  assert.deepEqual(fine.refused, []);
});

test('deny takes a way of moving away and gives it back', () => {
  const b = bench({ build: floor });
  assert.ok(b.p.can('glide') && b.p.can('hook'));
  b.p.deny('race', ['hook']);
  assert.ok(b.p.can('glide') && !b.p.can('hook'));
  b.p.deny('race', null);
  assert.ok(b.p.can('hook'));
  assert.ok(!bench({ build: floor, rules: { glide: false } }).p.can('hook'));
});
