// The coin line and the loss of weight: the real body, judged by the real checks of the server. Owner: W03.3.
import test from 'node:test';
import assert from 'node:assert/strict';
import { MSG, ROPE } from '../shared/ids.js';
import { HAND } from '../shared/defs/weight.js';
import { createLine } from '../client/weight/rope.js';
import { zeroMode } from '../client/weight/zero.js';
import { weight } from '../server/weight.js';
import { MOVE } from '../../../shared/physics.js';
import { ORDER } from '../../../shared/constants.js';
import { bench } from './bench.js';

/** A bench with the line and weightlessness on both sides. b.line is the coin line of the player. */
function hall(build, rules) {
  let line = null;
  const b = bench({
    rules, build,
    modes(app, motion) {
      line = createLine(app, motion);
      motion.modes.set('hook', line.mode);
      motion.modes.set('zero', zeroMode(app, motion));
      app.engine.onFixed(line.step, ORDER.SIM);
    },
    claims: weight,
  });
  b.line = line;
  return b;
}
const floor = w => w.box(0, 0, 0, 127, 3, 127, 'core:stone');
/** A floor and rows of beams high above it, one every ten metres along Z. */
const beams = w => { floor(w); for (let z = 4; z < 124; z += 10) w.box(40, 30, z, 88, 31, z + 1, 'core:stone'); };
const speedOf = p => Math.hypot(p.vx, p.vy, p.vz);
const lookAt = (p, x, y, z) => { const dx = x - p.x, dy = y - p.y - 1.62, dz = z - p.z; p.yaw = Math.atan2(-dx, -dz); p.pitch = Math.atan2(dy, Math.hypot(dx, dz)); };
const sentRopes = b => b.sent.filter(m => m.to === 'server' && m.type === MSG.rope).map(m => m.data.at);

/** Throws at a point and waits until the coin has bitten. */
function hang(b, x, y, z, keys = {}) {
  lookAt(b.p, x, y, z);
  assert.ok(b.line.throw(), 'the coin was not thrown');
  for (let i = 0; i < 40 && b.line.phase === 'out'; i++) b.run(1 / 60, keys);
  assert.equal(b.p.mode, 'hook', `no hold, the line is "${b.line.phase}", its end "${b.line.end}"`);
}

test('one wind blows past somebody who swings, not two', () => {
  const b = hall(beams), live = new Set();
  let most = 0;
  b.app.audio.loop = id => { const h = { id, set() {}, stop() { live.delete(h); } }; live.add(h); return h; };
  b.at(64.5, 4, 70.5);
  hang(b, 64.5, 30.1, 55);
  b.run(4, { forward: 1 }, () => { most = Math.max(most, [...live].filter(h => h.id === 'move:glide').length); });
  assert.equal(most, 1);
});

test('a coin flies, bites, tells the server first, and lets go again', () => {
  const b = hall(beams);
  b.at(64.5, 4, 70.5);
  hang(b, 64.5, 30.1, 55);
  b.run(0.2);
  assert.ok(b.them.shown.rope, 'others see the line');
  assert.equal(b.them.mode, 'hook');
  const first = b.sent.findIndex(m => m.type === MSG.rope), hooked = b.trail.findIndex(t => t.mode === 'hook');
  assert.ok(first >= 0 && hooked >= 0);
  b.line.release();
  b.run(0.4);
  assert.equal(b.them.shown.rope, null);
  assert.equal(b.line.phase, 'idle');
  assert.deepEqual(sentRopes(b).at(-1), null);
  assert.deepEqual(b.refused, []);
});

test('sixty seconds of catch, swing, wind in, let go, glide on and catch again are honest', () => {
  const b = hall(beams);
  b.at(64.5, 4, 118.5);
  let turn = -1, catches = 0, top = 0, high = 0, went = 0, x = b.p.x, z = b.p.z;
  const ends = b.now + 60000;
  while (b.now < ends) {
    if (b.p.z < 26) turn = 1; else if (b.p.z > 102) turn = -1;
    const goal = Math.round((b.p.z + turn * 14 - 5) / 10) * 10 + 5;
    lookAt(b.p, 64.5, 30.1, goal);
    if (b.line.throw()) b.run(0.4, { forward: 1 });
    if (b.p.mode === 'hook') {
      catches++;
      for (let i = 0; i < 110 && !(b.line.age > 0.5 && b.p.vy < 1 && (b.p.z - b.line.at[2]) * turn > 1); i++) {
        b.run(1 / 60, { forward: i % 40 < 20 ? 1 : 0 });
        top = Math.max(top, Math.hypot(b.p.vx, b.p.vz)); high = Math.max(high, b.p.y);
      }
      b.line.release(catches % 2 === 0);
    }
    b.p.yaw = turn < 0 ? 0 : Math.PI; b.p.pitch = -0.1;
    b.run(0.05, { forward: 1 });
    b.run(0.7, { forward: 1, jump: true });
    went += Math.hypot(b.p.x - x, b.p.z - z); x = b.p.x; z = b.p.z;
  }
  assert.deepEqual(b.refused, []);
  assert.ok(catches > 15, `caught ${catches} times`);
  // Only that she travels and does not hang on the spot. The way itself changes with every wall jump: 270 to 316 m were seen.
  assert.ok(went > 200, `went ${went.toFixed(0)} m`);
  assert.ok(top > 14 && top < MOVE.speeds.hook, `fastest ${top.toFixed(1)}`);
  assert.ok(high > 20, `highest ${high.toFixed(1)}`);
});

test('a swing pumped with the side keys gains height and never exceeds the limit', () => {
  const b = hall(w => { floor(w); w.box(60, 60, 60, 68, 61, 68, 'core:stone'); });
  b.at(64.5, 34, 64.5);
  hang(b, 64.5, 60, 64.5);
  b.p.yaw = 0; b.p.pitch = 0;
  b.run(1.5);
  const heights = [];
  let top = 0, high = -1e9, way = 1;
  for (let i = 0; i < 1800; i++) {
    b.run(1 / 60, { side: way });
    if (b.p.vx * way < 0 && Math.abs(b.p.vx) > 0.15) { way = -way; heights.push(high); high = -1e9; }
    high = Math.max(high, b.p.y);
    top = Math.max(top, speedOf(b.p));
  }
  assert.ok(heights.length > 6, `turned ${heights.length} times`);
  assert.ok(heights.at(-1) > heights[1] + 3, `from ${heights[1].toFixed(1)} to ${heights.at(-1).toFixed(1)}`);
  assert.ok(top < MOVE.speeds.hook * 0.81, `fastest ${top.toFixed(1)}`);
  assert.deepEqual(b.refused, []);
});

test('forward winds in, crouch lets out up to the first length and no farther', () => {
  const b = hall(w => { floor(w); w.box(60, 60, 60, 68, 61, 68, 'core:stone'); });
  b.at(64.5, 38, 64.5);
  hang(b, 64.5, 60, 64.5);
  const { first } = b.line;
  b.run(1.2, { forward: 1 });
  assert.ok(b.line.length < first - 6, `${b.line.length} of ${first}`);
  b.run(4, { forward: 1 });
  assert.ok(b.line.length >= 1.49 && b.p.y + HAND < 60, 'hangs right under the coin');
  b.run(8, { crouch: true });
  const d = Math.hypot(b.p.x - b.line.at[0], b.p.y + HAND - b.line.at[1], b.p.z - b.line.at[2]);
  assert.ok(Math.abs(d - first) < 1, `${d} against ${first}`);
  assert.deepEqual(b.refused, []);
});

test('a fall into the line becomes a swing, and the speed of a swing goes on in the air', () => {
  const b = hall(beams);
  b.at(64.5, 27, 80.5);
  b.run(0.8, { forward: 1 });
  hang(b, 64.5, 30.1, 65);
  let best = 0;
  for (let i = 0; i < 90; i++) { b.run(1 / 60, { forward: 1 }); best = Math.max(best, speedOf(b.p)); if (b.p.z < b.line.at[2] - 4) break; }
  assert.ok(best > 15, `only ${best.toFixed(1)}`);
  const before = speedOf(b.p), side = Math.hypot(b.p.vx, b.p.vz);
  b.line.release();
  assert.ok(speedOf(b.p) >= before - 0.01);
  b.run(0.1);
  assert.ok(Math.hypot(b.p.vx, b.p.vz) > side * 0.9);
  b.run(3);
  assert.deepEqual(b.refused, []);
});

test('climbing a tower from hold to hold, far above the last ground, is honest', () => {
  const b = hall(w => { floor(w); for (let i = 0; i < 9; i++) w.box(56, 14 + i * 9, i % 2 ? 40 : 60, 72, 14 + i * 9, i % 2 ? 41 : 61, 'core:stone'); });
  b.at(64.5, 4, 51);
  for (let i = 0; i < 9; i++) {
    hang(b, 64.5, 14.5 + i * 9, i % 2 ? 42 : 60);
    b.run(0.8, { forward: 1 });
    if (i < 8) b.line.release(true);
  }
  assert.ok(b.p.y > 70, `reached ${b.p.y.toFixed(1)}`);
  assert.deepEqual(b.refused, []);
});

test('a block that vanishes drops you, on both sides', () => {
  const b = hall(w => { floor(w); w.block(64, 24, 64, 'core:stone'); });
  b.at(64.5, 6, 64.5);
  hang(b, 64.5, 24, 64.5);
  b.run(0.5);
  b.tools.block(64, 24, 64, null);
  b.run(0.6);
  assert.notEqual(b.p.mode, 'hook');
  assert.equal(b.them.shown.rope, null);
  assert.deepEqual(b.refused, []);
});

test('what moves refuses the coin, the sky lets it come home, a thin post beside the crosshair is found', () => {
  const b = hall(w => { floor(w); w.box(70, 4, 40, 70, 20, 40, 'core:stone'); });
  b.app.physics.colliders.mover('lift', { h: [3, 0.3, 3] }, () => ({ x: 40, y: 18, z: 40 }), { kind: 'mover' });
  b.at(40, 4, 50);
  lookAt(b.p, 40, 18, 42);
  b.line.throw(); b.run(0.8);
  assert.equal(b.line.phase, 'idle');
  assert.ok(b.heard.some(h => h.id === 'motion:coin-slip'));
  lookAt(b.p, 40, 90, 60);
  b.line.throw();
  assert.equal(b.line.end, 'miss');
  b.run(1);
  assert.equal(b.line.phase, 'idle');
  assert.deepEqual(sentRopes(b), []);
  b.at(70.5, 4, 60.5);
  lookAt(b.p, 71.35, 16, 40.5);
  b.line.throw();
  assert.equal(b.line.end, 'hold');
});

test('the line rests where it is not allowed, and goes home when it is taken away', () => {
  const b = hall(beams);
  b.at(64.5, 4, 70.5);
  hang(b, 64.5, 30.1, 55);
  b.p.deny('race', ['hook']);
  b.run(0.5);
  assert.notEqual(b.p.mode, 'hook');
  lookAt(b.p, 64.5, 30.1, 55);
  assert.equal(b.line.throw(), false);
  const off = hall(beams, { glide: false });
  off.at(64.5, 4, 70.5);
  lookAt(off.p, 64.5, 30.1, 55);
  assert.equal(off.line.throw(), false);
});

// ── what a browser may not claim ──────────────────────────────────────────
const still = (n, at) => Array.from({ length: n }, () => ({ ...at, mode: 'hook' }));
const claimed = b => b.refused.some(r => r.why === 'claim');
const say = (b, at) => b.app.net.send(MSG.rope, { at });

test('hanging without a line, from the air, or from too far away is refused', () => {
  const none = hall(beams);
  none.at(64.5, 20, 60.5);
  none.cheat(still(20, { x: 64.5, y: 20, z: 60.5 }));
  assert.ok(claimed(none), 'without a line');

  const air = hall(beams);
  air.at(64.5, 20, 60.5);
  say(air, [64.5, 30, 60.5]);
  assert.ok(!air.them.shown.rope);
  assert.deepEqual(air.sent.at(-1), { to: 'me', type: MSG.rope, data: { at: null } });
  air.cheat(still(20, { x: 64.5, y: 20, z: 60.5 }));
  assert.ok(claimed(air), 'from the air');

  const far = hall(beams);
  far.at(64.5, 4, 110.5);
  say(far, [64.5, 30.1, 45]);
  assert.ok(!far.them.shown.rope);
  far.cheat(still(20, { x: 64.5, y: 6, z: 110.5 }));
  assert.ok(claimed(far), 'too far away');
});

test('moving outside the line is refused, a world without wings has none', () => {
  const b = hall(beams);
  b.at(64.5, 22, 55.5);
  say(b, [64.5, 30.1, 55]);
  assert.ok(b.them.shown.rope);
  b.cheat(Array.from({ length: 50 }, (_, i) => ({ x: 64.5, y: 22, z: 55.5 + Math.min(30, i), mode: 'hook' })));
  assert.ok(claimed(b));
  const off = hall(beams, { glide: false });
  off.at(64.5, 22, 55.5);
  say(off, [64.5, 30.1, 55]);
  assert.ok(!off.them.shown.rope);
});

test('a line nobody swings on is taken down', () => {
  const b = hall(beams);
  b.at(64.5, 4, 60.5);
  say(b, [64.5, 20, 60.5]); assert.ok(!b.them.shown.rope);
  b.at(64.5, 12, 55.5);
  say(b, [64.5, 30.1, 55]);
  assert.ok(b.them.shown.rope);
  b.run(1.2);
  assert.equal(b.them.shown.rope, null);
});

test('floating outside a weightless place is refused, inside it is not', () => {
  const steps = Array.from({ length: 30 }, (_, i) => ({ x: 30, y: 4 + i * 0.2, z: 30, mode: 'zero' }));
  const out = hall(floor);
  out.at(30, 4, 30); out.cheat(steps);
  assert.ok(claimed(out));
  const inside = hall(w => { floor(w); w.prop('motion:gravity', 30, 4, 30, { data: { pull: 0 } }); });
  inside.at(30, 4, 30); inside.cheat(steps);
  assert.deepEqual(inside.refused, []);
});

// ── weight ────────────────────────────────────────────────────────────────
for (const pull of [0, 0.3, 2]) {
  test(`in and out of ${pull} g keeps the momentum and the view`, () => {
    const b = hall(w => { floor(w); w.prop('motion:gravity', 40, 14, 40, { data: { pull, w: 10, h: 16, d: 10 } }); });
    b.at(43, 24, 50, 0, -0.2);
    let out = false;
    const seen = new Set();
    let was = null, jump = 0, inside = false;
    b.p.vz = -12;
    b.run(2.2, {}, p => {
      if (was && !p.grounded && p.y > 6 && p.z > 34) jump = Math.max(jump, Math.hypot(p.vx - was[0], p.vy - was[1], p.vz - was[2]));
      was = [p.vx, p.vy, p.vz];
      seen.add(p.mode);
      if (Math.abs(p.z - 40) < 4 && p.y > 14) inside = true;
      if (inside && (p.z < 35 || p.y < 13)) out = true;
    });
    assert.ok(inside && out, 'flew through it');
    if (pull === 0) assert.ok(seen.has('zero'));
    assert.ok(jump < 1.5, `the speed jumped by ${jump.toFixed(2)}`);
    assert.equal(b.p.yaw, 0); assert.equal(b.p.pitch, -0.2);
    b.run(2);
    assert.deepEqual(b.refused, []);
  });
}

test('a jump near a wall pushes off along the view, in the open it does not', () => {
  const b = hall(w => { floor(w); w.box(20, 4, 20, 20, 30, 60, 'core:stone'); w.prop('motion:gravity', 40, 4, 40, { data: { pull: 0, w: 60, h: 40, d: 60 } }); });
  b.at(21.4, 15, 40, -Math.PI / 2, 0.3);
  b.run(0.2);
  assert.equal(b.p.mode, 'zero');
  b.run(0.1, { jump: true });
  assert.ok(b.p.vx > 6 && b.p.vy > 1.5, `${b.p.vx.toFixed(1)}, ${b.p.vy.toFixed(1)}`);
  b.at(21.4, 15, 40, Math.PI / 2, 0);
  b.run(0.5); b.run(0.1, { jump: true });
  assert.ok(b.p.vx > 0, 'looking into the wall still pushes away from it');
  b.at(50, 15, 40, 0, 0);
  b.run(0.5); b.run(0.1, { jump: true });
  assert.ok(speedOf(b.p) < 2);
  assert.deepEqual(b.refused, []);
});

test('leaving a weightless room upwards, and floating about in it for half a minute, is honest', () => {
  const b = hall(w => { floor(w); w.prop('motion:gravity', 40, 4, 40, { data: { pull: 0, w: 16, h: 24, d: 16 } }); });
  b.at(40, 4, 40, 0, 1.2);
  b.run(0.1); b.run(3.5, { jump: true, forward: 1 });
  assert.ok(b.trail.some(t => t.y > 28), 'out at the top');
  b.run(3);
  b.at(40, 8, 40);
  for (let i = 0; i < 30; i++) b.run(1, { forward: i % 3 - 1, side: i % 2 ? 1 : -1, jump: i % 4 === 0, sprint: i % 5 === 0 }, p => { p.yaw += 0.02; });
  assert.deepEqual(b.refused, []);
});

test('the lamp may go while somebody floats in it, and may be made heavy', () => {
  const b = hall(w => { floor(w); w.prop('motion:gravity', 40, 4, 40, { data: { pull: 0, w: 16, h: 24, d: 16 } }); });
  b.at(40, 10, 40); b.run(1);
  assert.equal(b.p.mode, 'zero');
  for (const c of [b.app.physics.colliders, b.room.colliders]) c.zones.clear();
  b.run(2);
  assert.equal(b.p.mode, 'walk');
  assert.deepEqual(b.refused, []);
});

test('the numbers fit together', () => { assert.ok(ROPE.slack > 2 + 0.05 * MOVE.speeds.hook * 0.8); });
