// On foot: pulling oneself up over edges, jumping off walls, sliding, and speed that melts in the air. Owner: W03.2.
import test from 'node:test';
import assert from 'node:assert/strict';
import { MOVE } from '../../../shared/physics.js';
import { bench } from './bench.js';

const near = (a, b, e = 0.05, what = '') => assert.ok(Math.abs(a - b) <= e, `${what} ${a} is not near ${b}`);
const modes = b => new Set(b.trail.map(t => t.mode));
const flat = b => Math.hypot(b.p.vx, b.p.vz);
let made = 0;

/** A floor whose top is at 4, somebody at 40.5, 52 who looks to -Z, and if wished a crate of any height whose near side is at z 46. */
function yard(high = 0, more, opts = {}) {
  const b = bench({ ...opts, build(w) { w.box(0, 0, 0, 127, 3, 127, 'core:stone'); more?.(w); } });
  if (high) crate(b, high, 40.5, 4, 43);
  b.at(40.5, 4, 52);
  return b;
}
function crate(b, high, x, y, z) {
  const id = `test:crate${++made}`;
  b.app.reg.props.add({ id, title: 'Crate', category: 'Test', size: [6, high, 6], colliders: [{ c: [0, high / 2, 0], h: [3, high / 2, 3] }] });
  b.tools.prop(id, x, y, z);
}

for (const high of [1.2, 1.8, 2.3]) {
  test(`a run pulls one up over an edge at ${high} m, and the speed goes on`, () => {
    const b = yard(high);
    let began = 0, ended = 0;
    b.run(1.35, { forward: 1, sprint: true }, p => { if (p.mode === 'climb') began ||= b.now; else if (began) ended ||= b.now; });
    near(b.p.y, 4 + high, 0.02, 'stands on top');
    assert.ok(ended - began > 180 && ended - began < 360, `took ${ended - began} ms`);
    assert.ok(flat(b) > 7, `goes on with ${flat(b)} m/s`);
    assert.deepEqual(b.refused, []);
  });
  test(`a jump takes the edge at ${high} m without running`, () => {
    const b = yard(high);
    b.at(40.5, 4, 46.5);
    b.run(0.3, { forward: 1 });
    near(b.p.y, 4, 0.02, 'walking against it does nothing');
    b.run(0.9, { forward: 1, jump: true });
    near(b.p.y, 4 + high, 0.02, 'stands on top');
    assert.deepEqual(b.refused, []);
  });
}

test('an edge at 3 m is too high, by running and by jumping', () => {
  const b = yard(3);
  b.run(1.5, { forward: 1, sprint: true });
  for (let i = 0; i < 4; i++) b.run(0.9, { forward: 1, sprint: true, jump: true });
  near(b.p.y, 4, 1.5);
  assert.ok(!modes(b).has('climb') && b.p.z > 46);
});

test('no pull-up under a low ceiling, nor through one', () => {
  const low = yard(0, w => { w.box(36, 4, 40, 45, 5, 45, 'core:stone'); w.box(36, 7, 40, 45, 7, 49, 'core:stone'); });       // 1 m of room above the edge
  low.run(1.5, { forward: 1, sprint: true }); low.run(0.8, { forward: 1, jump: true });
  assert.ok(!modes(low).has('climb'));
  const lid = yard(0, w => { w.box(36, 4, 40, 45, 5, 45, 'core:stone'); w.box(36, 6, 46, 45, 6, 49, 'core:stone'); });       // room up there, but a lid over the way up
  lid.run(1.5, { forward: 1, sprint: true }); lid.run(0.8, { forward: 1, jump: true });
  assert.ok(!modes(lid).has('climb'));
  const fine = yard(0, w => { w.box(36, 4, 40, 45, 5, 45, 'core:stone'); w.box(36, 8, 40, 45, 8, 49, 'core:stone'); });       // two metres are enough
  fine.run(1.4, { forward: 1, sprint: true });
  near(fine.p.y, 6, 0.02);
});

test('nobody is pulled up who crouches, looks away, walks, falls past too fast or builds', () => {
  const b = yard(1.8);
  b.run(2, { forward: 1, crouch: true, jump: true });
  b.at(40.5, 4, 46.35); b.run(0.8, { jump: true });
  b.at(40.5, 4, 46.35, Math.PI); b.run(0.8, { forward: -1, jump: true });
  b.at(40.5, 4, 52); b.run(2, { forward: 1 });
  assert.ok(!modes(b).has('climb') && b.p.z > 46);
  const wright = yard(1.8, null, { rules: { build: 'everyone' } });
  wright.app.store.set('mode', 'build');
  wright.run(1.5, { forward: 1, sprint: true }); wright.run(0.8, { forward: 1, jump: true });
  assert.ok(!modes(wright).has('climb') && wright.p.z > 46, 'the tools are in the hand');
  wright.app.store.set('mode', 'play');
  wright.run(1, { forward: 1, jump: true });
  assert.ok(modes(wright).has('climb'));
});

test('a run does not carry one over a railing, a jump does', () => {
  const b = yard();
  b.app.reg.props.add({ id: 'test:railing', title: 'Railing', category: 'Test', size: [6, 1.2, 0.1], colliders: [{ c: [0, 0.6, 0], h: [3, 0.6, 0.05] }] });
  b.tools.prop('test:railing', 40.5, 4, 46);
  b.run(1.4, { forward: 1, sprint: true });
  assert.ok(b.p.z > 46, 'the railing holds');
  b.run(1, { forward: 1, jump: true });
  assert.ok(b.p.z < 45.5, 'over it on purpose');
});

test('one block is still taken by the feet, stairs too', () => {
  const b = yard(0, w => { for (let i = 0; i < 6; i++) w.box(36, 4, 30, 45, 4 + i, 46 - i * 2, 'core:stone'); });
  b.run(2, { forward: 1, sprint: true });
  near(b.p.body.y, 10, 0.02);
  assert.ok(!modes(b).has('climb'));
});

test('a falling hand still catches an edge', () => {
  const b = yard(0, w => w.box(36, 4, 40, 45, 13, 45, 'core:stone'));
  b.at(40.5, 14.4, 46.32); b.run(1, { forward: 1 });
  near(b.p.y, 14, 0.02);
});

/** Runs with jump held; each step wish(p) may press it anew. Returns how high it went and how many wall jumps there were. */
function hands(b, seconds, wish, keys = { forward: 1 }) {
  const { input } = b.app, { held, pressed } = input;
  let now = false, top = 0, kicks = 0, was = b.p.vy;
  input.held = id => id === 'jump' || held(id);
  input.pressed = id => (id === 'jump' ? now : pressed(id));
  b.run(seconds, keys, p => {
    if (p.vy > was + 4 && !p.grounded && p.mode === 'air') kicks++;
    was = p.vy; top = Math.max(top, p.body.y);
    now = wish(p);
  });
  Object.assign(input, { held, pressed });
  return { top, kicks };
}
/** Presses jump on the ground once, then whenever a wall is touched in the air. */
function climber() {
  let first = true, rest = 0;
  return p => {
    if (first) { first = false; return true; }
    if (--rest > 0 || p.grounded || !p.body.wall) return false;
    rest = 6;
    return true;
  };
}

test('wall jumps climb a shaft three metres wide, three at most', () => {
  const b = yard(0, w => { w.box(36, 4, 40, 45, 30, 42, 'core:stone'); w.box(36, 4, 46, 45, 30, 48, 'core:stone'); }, { rules: { glide: false } });        // free from z 43 to 46
  b.at(40.5, 4, 44.5);
  let side = 1;
  const press = climber(), { top, kicks } = hands(b, 2.6, p => { b.app.input.move.z = -side; const now = press(p); if (now && p.body.wall) side = -side; return now; });
  assert.equal(kicks, 4, 'one from the ground, three off the walls');
  assert.ok(top > 8, `came up to ${top}`);
  assert.deepEqual(b.refused, []);
});

test('a single wall cannot be climbed', () => {
  const b = yard(0, w => w.box(30, 4, 40, 50, 30, 42, 'core:stone'), { rules: { glide: false } });
  b.at(40.5, 4, 43.6);
  const press = climber(), { top } = hands(b, 1.6, press);
  assert.ok(top < 7.2, `came up to ${top}`);
  near(b.p.y, 4, 1.6);
});

test('a wall jump leads up to an edge that is out of reach from the ground', () => {
  const b = yard(0, w => { w.box(36, 4, 40, 45, 6, 42, 'core:stone'); w.box(36, 4, 46, 45, 30, 48, 'core:stone'); });
  b.at(40.5, 4, 45.6);                                         // off the high wall behind, onto the ledge at 3 m
  let n = 0;
  hands(b, 0.95, () => { b.app.input.move.z = ++n > 9 ? -1 : 0; return n === 1 || n === 9; });
  near(b.p.y, 7, 0.02);
  assert.deepEqual(b.refused, []);
});

test('sliding: far downhill, under 1.3 m, and a jump keeps the speed', () => {
  const hill = yard(0, w => { for (let i = 0; i < 24; i++) { w.box(36, 4, 60 + i, 45, 3 + i, 60 + i, 'core:stone'); for (let x = 36; x <= 45; x++) w.block(x, 4 + i, 60 + i, 'core:stone', 'slope', 0); } w.box(36, 4, 84, 45, 27, 100, 'core:stone'); });
  hill.at(40.5, 28, 92);
  hill.run(0.8, { forward: 1, sprint: true });
  let fastest = 0, slid = 0;
  hill.run(2.6, { forward: 1, crouch: true }, p => { if (p.mode === 'slide') { slid += 1 / 60; fastest = Math.max(fastest, flat(hill)); } });
  assert.ok(slid > 1.6 && fastest > 13, `slid ${slid.toFixed(2)} s, up to ${fastest.toFixed(1)} m/s`);
  assert.deepEqual(hill.refused, []);

  const low = yard(0, w => { w.box(36, 6, 40, 45, 6, 46, 'core:stone'); });
  low.app.reg.props.add({ id: 'test:beam', title: 'Beam', category: 'Test', size: [8, 1, 3], colliders: [{ c: [0, 1.8, 0], h: [4, 0.5, 1.5] }] });
  low.tools.prop('test:beam', 40.5, 4, 48.6);                  // free up to 1.3 m, three metres long
  low.at(40.5, 4, 56);
  low.run(0.65, { forward: 1, sprint: true }); low.run(0.25, { forward: 1, crouch: true }); low.run(0.55, { forward: 1 });
  assert.ok(low.p.z < 47, `came through to ${low.p.z}`);

  const leap = yard();
  leap.at(40.5, 4, 100);
  leap.run(0.8, { forward: 1, sprint: true }); leap.run(0.1, { forward: 1, crouch: true });
  const before = flat(leap);
  assert.ok(before > 10);
  leap.run(0.5, { forward: 1, jump: true, crouch: false });
  assert.ok(flat(leap) > before - 1.2, `${before} became ${flat(leap)}`);
  assert.deepEqual(leap.refused, []);
});

test('speed above what a flight may have melts, below it stays', () => {
  const b = yard();
  b.at(40.5, 80, 120);
  b.p.vz = -25;
  b.them.allowSpeed(26, 100);
  b.run(1, { forward: 1 });
  near(flat(b), MOVE.speeds.air + 12 * Math.exp(-MOVE.airFade), 1.8);
  b.run(1.2, { forward: 1 });
  assert.ok(flat(b) > 11);
  assert.deepEqual(b.refused, []);
});

test('builders stop in flight where they let go, in height as well while they fly on; everybody else glides on', () => {
  const stop = (mode, after) => {
    const b = bench({ rules: { build: 'everyone', fly: true } });
    b.app.store.set('mode', mode);
    b.at(64.5, 30, 64.5);
    b.p.setMode('fly');
    b.run(0.9, { forward: after.forward, jump: true });
    const y = b.p.y;
    b.run(1.5, after);
    assert.equal(b.p.mode, 'fly');
    assert.deepEqual(b.refused, []);
    return b.p.y - y;
  };
  assert.ok(stop('build', {}) < 0.65, `${stop('build', {})} m too high`);
  assert.ok(stop('build', { forward: 1 }) < 0.65);
  assert.ok(stop('play', {}) > 1.1);
});
