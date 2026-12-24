// The awning: how it flies, what it costs, and what the server does not believe. Owner: W03.1.
import test from 'node:test';
import assert from 'node:assert/strict';
import { MOVE } from '../../../shared/physics.js';
import { bench } from './bench.js';
import { glideMode, ringWatch } from '../client/air/mode.js';
import { air } from '../server/air.js';
import { AIR_HELP } from '../shared/defs/air.js';
import { server } from '../../../tools/testkit.mjs';

const floor = w => w.box(0, 0, 0, 127, 3, 127, 'core:stone');
const tower = w => { floor(w); w.box(60, 4, 118, 68, 43, 126, 'core:stone'); };
const RULES = [['plain', {}], ['fast', { speed: 1.5 }], ['light', { gravity: 8 }]];

function sky({ rules = {}, build = floor } = {}) {
  let mode = null;
  const thrown = [], b = bench({
    rules, build,
    modes(app, motion) { mode = glideMode(app, motion); motion.modes.set('glide', mode); ringWatch(app, mode, ring => thrown.push(ring.id)); },
    claims(k, motion) { air(k, motion); },
  });
  return Object.assign(b, { thrown });
}
const g = b => b.rules.gravity;
const reach = (b, q = b.p) => q.y + (q.vx ** 2 + q.vy ** 2 + q.vz ** 2) / (2 * g(b));
const speed = p => Math.hypot(p.vx, p.vy, p.vz);
/** Opens the wing in free air: falls for a moment, then holds jump. */
function open(b, x, y, z, yaw = 0, forward = 1) { b.at(x, y, z, yaw); b.run(0.3, { forward }); b.run(0.1, { jump: true }); assert.equal(b.p.mode, 'glide'); }

test('a step off a tower of 40 m glides far', () => {
  for (const [name, rules] of RULES) {
    const b = sky({ rules, build: tower });
    b.at(64.5, 44, 119.5, 0);
    b.run(0.6, { forward: 1, sprint: true }); b.run(0.15, { forward: 1 });
    const z = 118;
    let far = 0;
    b.run(20, { jump: true }, p => { if (p.mode === 'glide' && p.y > 4) far = Math.max(far, z - p.z); });
    assert.ok(far >= 150 || (name === 'light' && far > 110 && b.p.y > 15), `${name}: ${far.toFixed(0)} m, still ${b.p.y.toFixed(0)} m high`);
    assert.deepEqual(b.refused.filter(r => r.why !== 'outside'), [], name);
  }
});

test('a dive buys speed, pulling up buys height again, and never more than there was', () => {
  for (const [name, rules] of RULES) {
    const b = sky({ rules });
    open(b, 64, 80, 110);
    b.run(1.5, { jump: true });
    let most = reach(b), top = 0, fast = 0;
    const watch = p => { const h = reach(b); assert.ok(h <= most + 0.02, `${name}: ${h} after ${most}`); most = h; fast = Math.max(fast, Math.hypot(p.vx, p.vz)); };
    b.run(1.7, { jump: true }, p => { p.pitch = -0.8; watch(p); });
    const deep = b.p.y, there = speed(b.p);
    b.run(2, { jump: true }, p => { p.pitch = 0.7; watch(p); top = Math.max(top, p.y); });
    assert.ok(top - deep > (name === 'light' ? 4 : 6), `${name}: regained ${(top - deep).toFixed(1)} m from ${there.toFixed(1)} m/s`);
    assert.ok(fast < MOVE.speeds.glide * b.rules.speed * 0.97, `${name}: ${fast} m/s`);
    assert.deepEqual(b.refused, [], name);
  }
});

/** A minute of a restless person: looks everywhere, carves, brakes, folds and opens, skims roofs and the ground. */
function restless(b, seconds, seed) {
  let r = seed, t = 0, pitch = 0, turn = 0, left = 0, flown = 0;
  const rnd = () => { r = (r * 16807) % 2147483647; return r / 2147483647; };
  b.at(64, 88, 64, 0);
  while (t < seconds) {
    const keys = { jump: rnd() > 0.12, side: rnd() < 0.3 ? (rnd() < 0.5 ? -1 : 1) : 0, forward: rnd() < 0.2 ? -1 : rnd() < 0.5 ? 1 : 0 }, long = 0.3 + rnd() * 1.6;
    pitch = rnd() * 2 - 1.2; turn = (rnd() - 0.5) * 4;
    b.run(long, keys, p => {
      p.pitch += (pitch - p.pitch) * 0.08;
      const out = Math.hypot(p.x - 64, p.z - 64) > 36, home = Math.atan2(p.x - 64, p.z - 64);
      p.yaw += out ? Math.sin(home - p.yaw) * 0.12 : turn / 60;
      if (p.mode === 'glide') flown += 1 / 60;
    });
    t += long;
    left -= long;
    if (b.p.y < 6 && left <= 0) { left = 2; b.at(64 + (rnd() - 0.5) * 30, 60 + rnd() * 28, 64 + (rnd() - 0.5) * 30, rnd() * 6 - 3); }
  }
  return flown;
}
test('a minute of restless flying is believed', () => {
  const houses = w => { floor(w); for (const [x, z, h] of [[30, 30, 34], [84, 40, 22], [50, 90, 48], [92, 92, 14]]) w.box(x, 4, z, x + 9, h, z + 9, 'core:stone'); };
  for (const [name, rules] of [...RULES, ['both', { speed: 1.5, gravity: 8 }], ['slow and heavy', { speed: 0.6, gravity: 40 }]]) for (const seed of [7, 4242, 99991]) {
    const b = sky({ rules, build: houses }), flown = restless(b, 60, seed);
    assert.ok(flown > 20, `${name}: only ${flown.toFixed(0)} s in the air`);
    assert.deepEqual(b.refused, [], `${name}, ${seed}`);
  }
});
test('a minute between winds and rings is believed too', () => {
  const fair = w => {
    floor(w);
    for (const [x, y, z, data] of [[64, 4, 64, { height: 80, power: 1.4 }], [40, 4, 70, { height: 30 }], [40, 34, 70, { height: 50, power: 2 }]]) w.prop('motion:updraft', x, y, z, { data });
    for (let i = 0; i < 16; i++) w.prop('motion:ring', 64 + 26 * Math.sin(i * 2.4), 14 + i * 4, 64 + 26 * Math.cos(i * 2.4), { yaw: i, scale: 3, data: { tilt: (i % 5) * 40 - 80 } });
  };
  let thrown = 0;
  for (const [name, rules] of [...RULES, ['moon', { gravity: 2 }]]) for (const seed of [7, 47517, 277168]) {
    const b = sky({ rules, build: fair });
    restless(b, 60, seed);
    thrown += b.thrown.length;
    assert.deepEqual(b.refused, [], `${name}, ${seed}`);
  }
  assert.ok(thrown > 8, `${thrown} rings`);
});
test('a tall wind also takes somebody who only walks into it', () => {
  const b = sky({ rules: { gravity: 8 }, build(w) { floor(w); w.prop('motion:updraft', 64, 4, 64, { data: { height: 90, power: 2 } }); } });
  let top = 0;
  b.at(64, 4, 72); b.run(1.7, { forward: 1 }); b.run(9, {}, p => { top = Math.max(top, p.y); });
  assert.ok(top > 90, `${top}`);
  assert.deepEqual(b.refused, []);
});

test('opening, folding and landing hand the speed on', () => {
  const b = sky();
  b.at(64, 90, 110, 0);
  b.run(1.2, { forward: 1 });
  const before = { ...pick(b.p) };
  b.run(1 / 60, { jump: true }); b.run(1 / 60, { jump: true });
  assert.equal(b.p.mode, 'glide');
  assert.ok(gap(before, b.p) < 1.6, `opening: ${gap(before, b.p)}`);
  let last = pick(b.p), worst = 0;
  const smooth = p => { worst = Math.max(worst, gap(last, p)); last = pick(p); };
  b.run(1.6, { jump: true }, p => { p.pitch = -0.7; smooth(p); });
  const fast = pick(b.p);
  assert.ok(speed(fast) > 20);
  b.run(1 / 60, {});
  assert.equal(b.p.mode, 'air');
  assert.ok(gap(fast, b.p) < 1.2, `folding: ${gap(fast, b.p)}`);
  b.run(0.8, {}, smooth);
  assert.ok(worst < 2, `a jerk of ${worst} m/s in one step`);
  assert.ok(Math.hypot(b.p.vx, b.p.vz) > 13, 'the speed stays after folding');
  assert.deepEqual(b.refused, []);
});
const pick = p => ({ vx: p.vx, vy: p.vy, vz: p.vz }), gap = (a, b) => Math.hypot(a.vx - b.vx, a.vy - b.vy, a.vz - b.vz);

test('looking up before the ground sets one down softly, water ends the flight', () => {
  const b = sky({ build(w) { floor(w); w.box(0, 1, 0, 127, 3, 24, 'core:water'); } });
  open(b, 64, 19, 122);
  let down = null;
  b.run(20, { jump: true }, p => { p.pitch = p.y < 9 ? 0.35 : -0.25; if (p.mode === 'glide') down = { vy: p.vy, v: Math.hypot(p.vx, p.vz) }; });
  assert.equal(b.p.mode, 'walk');
  assert.ok(down.vy > -4.5 && down.v < 13, JSON.stringify(down));
  open(b, 64, 9, 34);
  b.run(12, { jump: true });
  assert.ok(['swim', 'air'].includes(b.p.mode), b.p.mode);
  assert.deepEqual(b.refused, []);
});

test('the wing leans into the turn and points where one looks', () => {
  const b = sky();
  open(b, 64, 90, 64);
  b.run(1, { jump: true });
  let lean = 0;
  b.run(1.2, { jump: true }, p => { p.yaw += 0.03; lean = Math.max(lean, p.lean); });
  assert.ok(lean > 0.35 && lean < 0.8, `lean ${lean}`);
  b.run(1.5, { jump: true });
  const off = Math.atan2(-b.p.vx, -b.p.vz) - b.p.yaw;
  assert.ok(Math.abs(Math.sin(off)) < 0.08, `off by ${off}`);
  assert.ok(Math.abs(b.p.lean) < 0.1);
});

test('an updraft carries whoever does nothing to the top, however high it is, and lets go', () => {
  for (const [height, power] of [[24, 1], [80, 1], [80, 2], [30, 0.4]]) {
    const b = sky({ build(w) { floor(w); w.prop('motion:updraft', 64, 4, 64, { data: { height, power } }); } });
    open(b, 64, 14, 80);
    let top = 0;
    b.run(16, { jump: true }, p => { top = Math.max(top, p.y); });
    assert.ok(top > 4 + height - 3, `${height} m at ${power}: only up to ${top.toFixed(1)}`);
    assert.ok(Math.hypot(b.p.x - 64, b.p.z - 64) > 12, 'still in the wind');
    assert.deepEqual(b.refused, [], `${height} m at ${power}`);
  }
  const b = sky({ build(w) { floor(w); w.prop('motion:updraft', 64, 4, 64); } });
  open(b, 64, 16, 84);
  b.run(4, { jump: true, forward: 1 });
  assert.ok(b.p.z < 55, 'who walks on flies through');
});

test('a ring throws one on, from both sides and upwards, once per crossing', () => {
  const b = sky({ build(w) { floor(w); w.prop('motion:ring', 64, 40, 70); w.prop('motion:ring', 64, 60, 20, { data: { tilt: 90 } }); } });
  open(b, 64, 47, 100);
  let before = 0, after = 0;
  b.run(3.5, { jump: true }, p => { const v = Math.hypot(p.vx, p.vz); p.pitch = Math.atan2(42.2 - p.y - 0.9, Math.max(2, p.z - 70)); if (!b.thrown.length) before = v; else after = Math.max(after, v); });
  assert.equal(b.thrown.length, 1);
  assert.ok(after > before + 11, `${before} to ${after}`);
  assert.equal(b.sent.filter(s => s.to === 'all' && s.type === 'motion.ring').length, 1);
  b.run(6, { jump: true });
  b.at(64, 66, 20); b.run(0.6, {}); b.run(1, {});
  assert.equal(b.thrown.length, 2, 'fell through the one that lies flat');
  assert.deepEqual(b.refused, []);
  const up = sky({ build(w) { floor(w); w.prop('motion:ring', 64, 4, 60); } });
  up.at(64, 4, 66); up.run(2.4, { forward: 1, sprint: true });
  assert.ok(up.p.z < 42, `on foot to ${up.p.z}`);
  assert.deepEqual(up.refused, []);
});

test('wings that need no height are refused', () => {
  const from = { x: 64, y: 60, z: 110 }, line = (n, fn) => Array.from({ length: n }, (_, i) => ({ ...from, mode: 'glide', ...fn(i * 0.05, i) }));
  const cheats = {
    hover: () => ({}),
    'hover with a story': t => ({ vz: -28 + t * 5 }),
    cruise: t => ({ z: 110 - 11 * t, vz: -11 }),
    'cruise in circles': t => ({ x: 64 + 10 * Math.sin(t), z: 100 + 10 * Math.cos(t), vx: 10 * Math.cos(t), vz: -10 * Math.sin(t) }),
    climb: t => ({ y: 60 + 1.5 * t, z: 110 - 8 * t, vz: -8, vy: 1.5 }),
    'folds in between': (t, i) => ({ z: 110 - 11 * t, vz: -11, mode: i % 20 === 19 ? 'air' : 'glide' }),
  };
  for (const [, rules] of RULES) for (const [name, fn] of Object.entries(cheats)) {
    const b = sky({ rules }), t0 = b.now;
    b.at(from.x, from.y, from.z);
    b.cheat(line(120, fn));
    assert.ok(b.refused.some(r => r.why === 'claim'), `${name} at gravity ${b.rules.gravity}, speed ${b.rules.speed}`);
    assert.ok(b.refused[0].t - t0 <= 6050, `${name}: only after ${b.refused[0].t - t0} ms`);
  }
});

test('who has folded a wing comes down, and who may not glide does not', () => {
  const b = sky();
  open(b, 64, 90, 110);
  b.run(1.5, { jump: true }, p => { p.pitch = -0.7; });
  const { x, y, z } = b.them;
  b.cheat(Array.from({ length: 110 }, () => ({ x, y, z, mode: 'air' })));
  assert.ok(b.refused.length > 0, 'hangs in the air');
  const denied = sky({ claims: true });
  denied.at(64, 60, 64);
  denied.rules.glide = false;
  denied.cheat(Array.from({ length: 30 }, (_, i) => ({ x: 64, y: 60 - i * 0.2, z: 64 - i * 0.2, vy: -4, vz: -4, mode: 'glide' })));
  assert.ok(denied.refused.length > 0);
});

test('the page about the awning is true for thumbs and gamepads too', () => {
  for (const { body } of AIR_HELP) assert.doesNotMatch(body, /\bkeys?\b/i, 'the control is named with [[action]] or by what it does');
});

test('on a real server everybody hears of a ring, once, and only when somebody is there', async () => {
  const s = await server({ only: ['core', 'motion'] });
  try {
    const world = await s.kernel.worlds.create({ name: 'Yard', template: 'core:studio', ownerId: null, visibility: 'public' });
    const ann = await s.client({ name: 'Ann' }), bob = await s.client({ name: 'Bob' });
    await ann.enter(world.id); await bob.enter(world.id);
    const [room] = s.kernel.rooms.byWorld(world.id), [p] = [...room.players.values()].filter(q => q.name === 'Ann');
    const ring = room.props.add({ type: 'motion:ring', x: 66, y: 30, z: 62 }), far = room.props.add({ type: 'motion:ring', x: 20, y: 30, z: 20 });
    p.teleport(66, 31, 63, 0, 'test');
    ann.send('motion.ring', { id: far.id });
    ann.send('motion.ring', { id: ring.id });
    ann.send('motion.ring', { id: ring.id });
    assert.deepEqual(await bob.next('motion.ring'), { id: ring.id, user: p.id });
    await assert.rejects(bob.next('motion.ring', undefined, 400), 'once is enough');
  } finally { await s.stop(); }
});
