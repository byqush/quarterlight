// Rails and wires: catching, riding, leaving, joining, walls, things that change under a rider, and what the server refuses. Owner: W03.2.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createKit } from '../../../client/kernel/prop-kit.js';
import { lines as drawLines } from '../client/lines.js';
import { createRide } from '../client/lines/ride.js';
import { lines } from '../server/lines.js';
import { RIDE } from '../shared/ids.js';
import { layFields } from '../shared/fields.js';
import { bench } from './bench.js';

const near = (a, b, e = 0.05, what = '') => assert.ok(Math.abs(a - b) <= e, `${what} ${a} is not near ${b}`);
const speed = b => Math.hypot(b.p.vx, b.p.vy, b.p.vz);
const modes = b => new Set(b.trail.map(t => t.mode));

/** A floor with its top at 4, the real rides and the real claims. */
function yard(build, opts = {}) {
  let ride, told = [];
  const say = { caught: (kind, hard) => told.push(['caught', kind, hard]), left: (kind, how) => told.push(['left', kind, how]), bumped: kind => told.push(['bumped', kind]) };
  const b = bench({ ...opts, build(w) { w.box(0, 0, 0, 127, 3, 127, 'core:stone'); build?.(w); }, modes(app, motion) { ride = createRide(app, motion, say); }, claims: lines });
  return Object.assign(b, { ride, told });
}
/** Puts somebody onto the first line at s metres with a speed along it. */
function mount(b, v, s = 1) {
  const line = b.app.physics.colliders.lines.values().next().value, at = line.at(s, {}), wire = line.kind === 'wire';
  b.at(at.x, at.y - (wire ? RIDE.hang : 0), at.z, Math.atan2(-at.tx * v, -at.tz * v));
  b.them.allowSpeed(26, 200);
  b.p.vx = at.tx * v; b.p.vy = at.ty * v; b.p.vz = at.tz * v;
  b.p.setMode(wire ? 'hook' : 'grind', { line, s, dir: Math.sign(v) });
}
const honest = b => assert.deepEqual(b.refused, []);

test('a level wire can be taken from its far end, also in a world one enters later', () => {
  const offers = new Map(), models = new Map(), b = yard(() => {}), { app } = b;
  const material = o => Object.assign(new THREE.MeshBasicMaterial(), { uniforms: {}, name: JSON.stringify(o) });
  Object.assign(app.engine, { THREE, scene: new THREE.Scene(), camera: new THREE.PerspectiveCamera(), material, lit() {}, dispose(o) { o?.removeFromParent(); } });
  app.interact = { add(o) { offers.set(o.id, o); return () => offers.delete(o.id); } };
  app.props.kit = createKit(app);
  app.props.model = (type, m) => models.set(type, m);
  drawLines(app, b.motion);
  const wire = (id, dy) => ({ id, type: 'motion:wire', x: 40, y: 6, z: 60, yaw: 0, scale: 1, data: { ...app.reg.props.get('motion:wire').data, dx: 0, dy, dz: -12, sag: 0 } });
  // The kernel builds the things first and enters the world then, and that is when tools.js lays the lines.
  const level = wire('w1', 0), steep = wire('w2', -6);
  for (const prop of [level, steep]) models.get('motion:wire').build(app.props.kit, prop.data, prop);
  for (const prop of [level, steep]) layFields(app.physics.colliders, prop);
  app.bus.emit('world:enter', {});
  assert.deepEqual([...offers.keys()], ['motion:end:w1'], 'the level one, and only that');
  near(offers.get('motion:end:w1').at[2], 48, 0.1, 'at its far end');
  app.bus.emit('world:leave', {});
  assert.equal(offers.size, 0);
});

test('falling onto a rail catches, feet on it, and it carries to its end', () => {
  const b = yard(w => w.prop('motion:rail', 40, 6, 100, { data: { dz: -60 } }));
  b.at(40.3, 8.5, 98); b.p.vz = -9;
  b.run(1.2);
  assert.equal(b.p.mode, 'grind');
  near(b.p.body.y, 6.8, 0.01, 'feet'); near(b.p.body.x, 40, 0.01);
  assert.ok(speed(b) > 7.5);
  b.run(8);
  assert.ok(b.told.some(t => t[0] === 'left' && t[2] === 'end'));
  assert.ok(b.p.body.z < 40 && b.p.body.y < 4.1);
  honest(b);
});

test('walking through a rail does nothing, jumping onto it does, builders are left alone', () => {
  const b = yard(w => w.prop('motion:rail', 30, 4, 50, { data: { dx: 40, dz: 0 } }));
  b.at(40, 4, 53); b.run(1, { forward: 1 });
  assert.ok(!modes(b).has('grind') && b.p.z < 49);
  b.at(40, 4, 52.2); b.run(0.62, { forward: 1, jump: true });
  assert.equal(b.p.mode, 'grind');
  const w = yard(w2 => w2.prop('motion:rail', 30, 4, 50, { data: { dx: 40, dz: 0 } }), { rules: { build: 'everyone' } });
  w.app.store.set('mode', 'build');
  w.at(40, 4, 52.2); w.run(0.62, { forward: 1, jump: true });
  assert.ok(!modes(w).has('grind'));
});

test('a steep rail gives up to 25 m/s, and the long fall behind it is honest', () => {
  const b = yard(w => { w.prop('motion:rail', 40, 60, 120, { data: { dz: -60, dy: -35 } }); });
  b.at(40, 61.5, 119); b.p.vz = -6;
  let top = 0;
  b.run(9, {}, p => { if (p.mode === 'grind') top = Math.max(top, speed(b)); });
  assert.ok(top > 20 && top <= 25.01, `fastest ${top}`);
  assert.ok(b.p.grounded);
  honest(b);
});

test('a jump off a rail high up keeps the speed and is believed', () => {
  const b = yard(w => { w.prop('motion:rail', 40, 24, 110, { data: { dz: -40, dy: 9, sag: 14 } }); });       // down into a valley of light and up again, higher than it began
  mount(b, 24);
  b.run(0.4);
  assert.equal(b.p.mode, 'grind');
  let was = 0;
  b.run(1.1, {}, () => { was = Math.hypot(b.p.vx, b.p.vz); });
  b.run(0.1, { jump: true });
  near(Math.hypot(b.p.vx, b.p.vz), was, 1.8, 'speed kept');
  b.run(5);
  honest(b);
});

test('climbing from rail to rail without touching ground is believed', () => {
  const b = yard(w => { for (let i = 0; i < 14; i++) w.prop('motion:rail', 40, 4 + i * 1.1, 118 - i * 7.4, { data: { dz: -7 } }); });
  b.at(40, 5.4, 117.6); b.p.vz = -9;
  let high = 0;
  for (let i = 0; i < 60; i++) { b.run(0.15, { forward: 1, jump: b.p.mode === 'grind' && b.ride.state.s > 5.4 }); high = Math.max(high, b.p.y); }
  assert.ok(high > 13, `came up to ${high}`);
  honest(b);
});

test('a wire is taken by a jump from below, not by walking under it, and rides down to its end', () => {
  const b = yard(w => { w.box(36, 4, 100, 44, 19, 110, 'core:stone'); w.prop('motion:wire', 40, 20, 102, { data: { dz: -70, dy: -14, sag: 2 } }); });
  b.at(40.4, 20, 104); b.run(0.45, { forward: 1 });
  assert.ok(!modes(b).has('hook'));
  b.at(40.4, 20, 102.4); b.run(0.5, { forward: 1, jump: true });
  assert.equal(b.p.mode, 'hook');
  b.run(0.6, { forward: 1 });
  const { state } = b.ride, at = state.line.at(state.s, {});
  near(at.y - b.p.body.y, RIDE.hang, 0.03, 'hangs'); near(at.x, b.p.body.x, 0.03);
  let top = 0;
  b.run(9, {}, () => { top = Math.max(top, speed(b)); });
  assert.ok(top > 9 && b.p.body.z < 34 && b.p.grounded, `${top} m/s, ended at ${b.p.body.z}`);
  honest(b);
});

test('a wire close above the ground may be ridden fast and long', () => {
  const b = yard(w => w.prop('motion:wire', 40, 4, 120, { data: { dz: -96, dy: 0, sag: 0 } }));
  mount(b, 22);
  b.run(3.5);
  assert.equal(b.p.mode, 'hook');
  honest(b);
});

test('a zip line just put down on level ground carries to its end, one that runs into the ground sets one down running', () => {
  const plain = yard(w => w.prop('motion:wire', 40, 4, 100));
  mount(plain, 5, 0.5);
  plain.run(8, { forward: 1 });
  assert.deepEqual(plain.told.map(t => t[0] + (t[2] === 'end' ? ' end' : '')), ['caught', 'left end']);
  assert.ok(plain.p.z < 71, `came to ${plain.p.z}`);
  honest(plain);
  const deep = yard(w => w.prop('motion:wire', 40, 4, 100, { data: { dy: -5, dz: -30, sag: 1 } }));
  mount(deep, 5, 0.5);
  deep.run(2.2);
  assert.ok(!deep.told.some(t => t[0] === 'bumped'), 'the ground is no wall');
  assert.ok(deep.told.some(t => t[0] === 'left') && deep.p.grounded);
  honest(deep);
});

test('a line hands over to the next one, whichever way round that lies', () => {
  const b = yard(w => {
    w.prop('motion:rail', 40, 6, 100, { data: { dz: -20 } });
    w.prop('motion:rail', 40, 6, 79.6, { data: { dx: 20, dz: -20 } });
    w.prop('motion:rail', 80, 6, 59.4, { data: { dx: -20, dz: 0 } });          // begins at its far end
  });
  b.at(40, 7.2, 99); b.p.vz = -12;
  let still = 0;
  b.run(8, {}, p => { if (p.mode === 'grind') still = p.body.x; });
  assert.ok(still > 78, `came as far as ${still}`);
  assert.equal(b.told.filter(t => t[0] === 'left').length, 1);
  honest(b);
});

test('crouching lets go, and the line just left does not catch at once', () => {
  const b = yard(w => w.prop('motion:rail', 40, 6, 100, { data: { dz: -60 } }));
  b.at(40, 7.2, 98); b.p.vz = -9; b.run(0.5);
  b.run(0.3, { crouch: true });
  assert.equal(b.p.mode, 'air');
  b.run(0.8, {});
  near(b.p.body.y, 4, 0.02);
  b.at(40, 7.2, 98); b.p.vz = -9; b.run(0.5);                    // a hop comes down on the same rail
  b.run(0.2, { jump: true }); assert.equal(b.p.mode, 'air');
  b.run(0.9, {}); assert.equal(b.p.mode, 'grind');
  honest(b);
});

test('walls are never passed, neither standing nor hanging', () => {
  for (const type of ['motion:rail', 'motion:wire']) for (const v of [6, 14, 24]) {
    const b = yard(w => { w.box(30, 4, 60, 50, 20, 60, 'core:stone'); w.prop(type, 40, 6, 100, { data: { dz: -60, dy: 0, sag: 0 } }); });
    mount(b, v);
    let least = 999;
    b.run(12, {}, p => { least = Math.min(least, p.body.z); });
    assert.ok(least > 61.29, `${type} at ${v} m/s came to ${least}`);
    assert.ok(b.told.some(t => t[0] === 'bumped'), `${type} at ${v} m/s bumped`);
    honest(b);
  }
});

test('bends lean and turn the view, and give both back', () => {
  const b = yard(w => w.prop('motion:rail', 40, 6, 110, { data: { dz: -60, bend: 18 } }));
  mount(b, 14);
  let most = 0, view = 0;
  const first = b.p.yaw;
  b.run(2.6, {}, p => { most = Math.max(most, p.lean); view = Math.max(view, Math.abs(p.yaw - first)); });
  assert.ok(most > 0.1 && most < 0.37, `leans ${most}`);         // bent to the right, so the way turns left
  assert.ok(view > 0.6, `turned ${view}`);
  b.run(4);
  assert.equal(b.p.mode, 'walk'); assert.equal(b.p.lean, 0);
  honest(b);
});

test('a slow rider rolls back into the valley and can push on', () => {
  const b = yard(w => w.prop('motion:rail', 40, 12, 100, { data: { dz: -40, dy: 0, sag: 6 } }));
  mount(b, 5);
  let back = 0;
  b.run(90, {}, () => { back = Math.min(back, b.ride.state.v); });
  assert.ok(back < -5, 'rolled back');
  assert.equal(b.p.mode, 'grind');
  near(b.ride.state.s, b.ride.state.line.length / 2, 2, 'comes to rest at the lowest point');
  assert.ok(Math.abs(b.ride.state.v) < 0.6);
  b.run(1, { forward: 1 });
  assert.ok(b.ride.state.v > 1.5);
  honest(b);
});

test('a thing moved, turned, scaled, edited or taken away under its rider', () => {
  const change = (b, prop, patch) => {
    Object.assign(prop, patch);
    for (const c of [b.app.physics.colliders, b.room.colliders]) { for (const id of [...c.lines.keys()]) if (id.startsWith(`motion:${prop.id}:`)) c.remove(id); if (patch) layFields(c, prop); }
  };
  for (const [patch, stays] of [[{ x: 40.7 }, true], [{ y: 6.6 }, true], [{ yaw: 0.04 }, true], [{ scale: 1.1 }, true], [{ data: { dx: 0, dy: -1, dz: -50, sag: 0, bend: 1 } }, true], [{ x: 60 }, false], [null, false]]) {
    const b = yard(w => w.prop('motion:rail', 40, 6, 100, { data: { dz: -60 } }));
    b.at(40, 7.2, 92); b.p.vz = -9; b.run(0.5);
    assert.equal(b.p.mode, 'grind');
    change(b, b.props[0], patch);
    b.run(0.4);
    assert.equal(b.p.mode === 'grind', stays, JSON.stringify(patch));
    b.run(16);
    assert.ok(b.p.grounded, `${JSON.stringify(patch)}: ${b.p.mode} at ${b.p.body.z}, ${b.ride.state.v} m/s`);
    honest(b);
  }
});

test('a closed line goes round and round', () => {
  const b = yard();
  const round = Array.from({ length: 24 }, (_, i) => [60 + Math.cos(i / 24 * Math.PI * 2) * 10, 7, 60 + Math.sin(i / 24 * Math.PI * 2) * 10]);
  for (const c of [b.app.physics.colliders, b.room.colliders]) c.line('ring', round, { kind: 'rail', closed: true });
  b.at(70, 7.3, 60); b.p.vz = 12;
  b.run(8);
  assert.equal(b.p.mode, 'grind');
  near(Math.hypot(b.p.body.x - 60, b.p.body.z - 60), 10, 0.15);
  honest(b);
});

test('claiming to grind or hang without a line nearby is refused, on the wrong kind too', () => {
  for (const mode of ['grind', 'hook']) for (const type of [null, mode === 'grind' ? 'motion:wire' : 'motion:rail']) {
    const b = yard(w => type && w.prop(type, 40, 24, 100, { data: { dz: -60, dy: 0, sag: 0 } }));
    b.at(40, 20, 100);
    const y = type === 'motion:wire' ? 27 : type ? 24.8 - RIDE.hang : 8;
    b.at(40, y, 100);
    b.cheat(Array.from({ length: 30 }, (_, i) => ({ x: 40, y, z: 100 - i * 0.8, mode })));
    assert.ok(b.refused.some(r => r.why === 'claim'), `${mode} at ${type}`);
  }
});

test('a line does not lend wings: far from it neither speed nor height is given', () => {
  const b = yard(w => w.prop('motion:rail', 40, 6, 100, { data: { dz: -10 } }));
  b.at(40, 7.2, 99); b.p.vz = -9; b.run(3);
  b.at(80, 4, 80);
  b.cheat(Array.from({ length: 60 }, (_, i) => ({ x: 80, y: 4 + i * 0.5, z: 80, mode: 'air' })));
  assert.ok(b.refused.some(r => r.why === 'rise'));
});
