// What the camera makes of the room it has: a wall at the back or beside the shoulder, a machine at arm's length, a phone held upright. Owner: L03.
import test from 'node:test';
import assert from 'node:assert/strict';
import { bench } from './bench.js';

const { createBoom } = await import('../../../client/kernel/camera-boom.js');
const { VIEWS } = await import('../../../client/kernel/camera.js');
const { OVER, createRoom, frame, inFront, tilt } = await import('../../../client/kernel/camera-room.js');

const STONE = 'core:stone', EAST = -Math.PI / 2, rad = d => d * Math.PI / 180, LENS = 0.2;
/** A pit with a floor of 44 metres and walls of nine, as in The Breakers, and beside it lanes two and three wide with posts and corners. */
function pit(t) {
  t.box(0, 0, 0, 127, 12, 127, STONE); t.box(10, 4, 10, 53, 12, 53, null);
  t.box(60, 4, 10, 100, 12, 100, null);
  for (const [x0, z0, x1, z1] of [[62, 20, 70, 60], [73, 20, 81, 38], [73, 41, 81, 60], [84, 20, 92, 60]]) t.box(x0, 4, z0, x1, 9, z1, STONE);
  for (let z = 64; z < 90; z += 3) t.box(75, 4, z, 75, 8, z, STONE);
}
/** The camera of client/kernel/camera.js without its page. */
function camera(b, { aspect = 16 / 9, shoulder = 1, faced = () => false } = {}) {
  const boom = createBoom(), room = createRoom(), want = {}, seen = { boom, room, cut: true, inside: 0, jump: 0, crossings: 0, lens: null };
  let last = null, side = 0;
  b.app.engine.onUpdate(dt => {
    const { p } = b, space = b.app.physics._space, view = VIEWS[p.mode] ?? VIEWS.walk, at = { x: p.x, y: p.y, z: p.z, yaw: p.yaw, pitch: p.pitch, stand: p._eyeHeight, height: p.body.height };
    frame(want, view, aspect, 72, 1);
    room.step(space, at, want, LENS, shoulder, true, faced(p), dt, seen.cut);
    want.side *= room.shoulder; want.up += OVER.up * room.over; at.pitch -= tilt(room.over, p.pitch);
    boom.step(space, at, want, LENS, 0, dt, seen.cut);
    const now = [boom.x - p.x, boom.y - p.y, boom.z - p.z];
    if (last && !seen.cut) seen.jump = Math.max(seen.jump, Math.hypot(now[0] - last[0], now[1] - last[1], now[2] - last[2]));
    if (room.shoulder !== side) { if (!seen.cut) seen.crossings++; side = room.shoulder; }
    if (!space.fits(boom.x, boom.y - 0.17, boom.z, 0.34, 0.34)) seen.inside++;
    last = now; seen.cut = false; seen.pitch = at.pitch; seen.lens = now;
  }, 500);
  return seen;
}

test('with the back to a wall one still sees oneself, whichever shoulder the wall is at', () => {
  for (const shoulder of [1, -1]) for (const off of [0.35, 1]) for (const d of [40, 65, 90]) {
    const b = bench({ build: pit }), seen = camera(b, { shoulder }), what = `${shoulder} ${off} m ${d} degrees`;
    b.at(10 + off, 4, 30, EAST - rad(d) * shoulder); seen.cut = true; b.run(1.5);                 // turned so that the chosen shoulder is at the wall
    if (off < 1) assert.equal(seen.room.shoulder, -shoulder, `${what}: it looks over the free shoulder`);
    assert.ok(Math.hypot(seen.boom.side, seen.boom.back) > 1.25, `${what}: ${seen.boom.side.toFixed(2)} beside and ${seen.boom.back.toFixed(2)} m behind the head`);
    assert.equal(seen.inside, 0);
    b.at(30, 4, 30, 0); b.run(2);
    assert.equal(seen.room.shoulder, shoulder, `${what}: and comes back in the open`);
  }
});

test('whoever asks for the shoulder at the wall gets it, until there is room for it again', () => {
  const b = bench({ build: pit }), seen = camera(b);
  b.at(10.35, 4, 30, Math.PI); seen.cut = true; b.run(1);
  assert.ok(seen.room.crossed);
  seen.room.insist(); b.run(2);
  assert.equal(seen.room.shoulder, 1);
  b.at(30, 4, 30, Math.PI); b.run(1); b.at(10.35, 4, 30, Math.PI); b.run(1);
  assert.equal(seen.room.shoulder, -1);
});

test('hugging walls, corners and posts it changes the shoulder without a jerk, never through a block and not all the time', () => {
  const routes = { lane: [[72.65, 62], [72.65, 40], [72.65, 18]], cross: [[72, 62], [72, 39.9], [82, 39.9], [82.4, 18], [82.6, 62]], posts: [[74.6, 62], [74.6, 90], [76.4, 90], [76.4, 62]], edge: [[60.4, 20], [60.4, 90], [98, 98], [100.5, 20]] };
  for (const [name, [from, ...to]] of Object.entries(routes)) for (const shoulder of [1, -1]) for (const sprint of [false, true]) {
    const b = bench({ build: pit }), seen = camera(b, { shoulder }), what = `${name} ${shoulder} ${sprint ? 'running' : 'walking'}`;
    b.at(from[0], 4, from[1], Math.atan2(from[0] - to[0][0], from[1] - to[0][1])); seen.cut = true;
    let turn = 0, time = 0;
    for (const [x, z] of to) {
      let left = 1500;
      for (; left > 0 && Math.hypot(x - b.p.x, z - b.p.z) >= 0.4; left--) {
        const off = Math.atan2(Math.sin(Math.atan2(b.p.x - x, b.p.z - z) - b.p.yaw), Math.cos(Math.atan2(b.p.x - x, b.p.z - z) - b.p.yaw)), goal = Math.max(-3, Math.min(3, off * 12));
        b.run(1 / 60, { forward: Math.abs(off) < 0.9 ? 1 : 0.0001, sprint });
        turn += Math.max(-0.5, Math.min(0.5, goal - turn)); b.p.yaw += turn / 60; time += 1 / 60;
      }
      assert.ok(left > 0, `${what}: never came to ${x} ${z}, stands at ${b.p.x.toFixed(1)} ${b.p.z.toFixed(1)}`);
    }
    assert.equal(seen.inside, 0, `${what}: the lens was in a block`);
    assert.ok(seen.jump <= 0.28, `${what}: ${seen.jump.toFixed(3)} m between two frames`);
    if (process.env.TELL) console.log(what, seen.jump.toFixed(3), seen.crossings, 'times in', time.toFixed(1), 's');
    assert.ok(seen.crossings <= to.length + 1, `${what}: ${seen.crossings} times over to the other shoulder in ${time.toFixed(0)} s`);
  }
});

test('the picture stands still for whoever stands still, near a wall as well', () => {
  for (const off of [0.35, 1.2, 1.8]) for (let d = -180; d < 180; d += 30) {
    const b = bench({ build: pit }), seen = camera(b);
    b.at(10 + off, 4, 30, EAST + rad(d)); seen.cut = true; b.run(1.2); seen.jump = 0; b.run(0.4);
    assert.ok(seen.jump < 0.004, `${off} m from the wall, turned by ${d} degrees: ${seen.jump.toFixed(3)} m between two frames`);
  }
});

/** Height over the floor from which on something is in the picture, d metres in front of the feet. */
const lowest = (seen, yaw, d) => { const [x, y, z] = seen.lens; return y - Math.tan(rad(36) - seen.pitch) * (d + x * Math.sin(yaw) + z * Math.cos(yaw)); };

test('no room behind and a machine at arm\u2019s length: the camera looks down at it, and only then', () => {
  const foe = { x: 11.35, y: 4, z: 30 }, b = bench({ build: pit });
  let there = false;
  const seen = camera(b, { faced: p => there && inFront(p, foe.x, foe.y, foe.z) });
  b.at(10.35, 4, 30, EAST); seen.cut = true; b.run(1);
  const before = lowest(seen, EAST, 1);
  assert.ok(seen.room.over === 0 && before > 0.9, `alone it looks straight ahead: ${before.toFixed(2)}`);
  there = true; b.run(1.2);
  const after = lowest(seen, EAST, 1);
  assert.ok(after < 0.7, `from ${after.toFixed(2)} m up it is in the picture`);
  assert.ok(seen.jump < 0.1 && seen.inside === 0, `${seen.jump.toFixed(3)} m between two frames, ${seen.inside} times in a block`);
  there = false; b.run(3);
  assert.equal(seen.room.over, 0, 'gone, and it looks ahead again');
  there = true; foe.x = 31; b.at(30, 4, 30, EAST); b.run(1.5);
  assert.equal(seen.room.over, 0, 'with room behind nothing changes');
});

test('nobody makes the camera look down who would stay outside of the picture anyway', () => {
  const me = { x: 0, y: 0, z: 0, yaw: 0 }, half = aspect => Math.tan(rad(36)) * aspect, wide = half(16 / 9), phone = half(390 / 844);
  assert.ok(inFront(me, 1.4, 0, -1.2, wide) && !inFront(me, 1.4, 0, -1.2, phone), 'beside a phone held upright');
  assert.ok(inFront(me, 0.4, 0, -1, phone) && inFront(me, 0, 0, -2, phone), 'in front of it');
  assert.ok(!inFront(me, 0, 0, 1, wide) && !inFront(me, 0, 0, -3, wide), 'behind, or far away');
});

test('looking down never turns the hand around: more up is always more up', () => {
  let last = -Infinity;
  for (let pitch = -1.5; pitch <= 1.5; pitch += 0.01) { const now = pitch - tilt(1, pitch); assert.ok(now > last, `at ${pitch.toFixed(2)}`); last = now; }
  assert.ok(tilt(1, 0.5) === 0 && tilt(1, -1) === 0 && tilt(0, 0) === 0);
});

test('on an upright phone the own head is beside the face one talks to, and a wide picture is as it was', () => {
  const at = (aspect, side = 1) => { const w = {}; frame(w, VIEWS.walk, aspect, 72, side); return w; };
  const wide = at(16 / 9), phone = at(390 / 844);
  assert.ok(wide.side === 1 && wide.back === VIEWS.walk.back && wide.up === VIEWS.walk.up);
  const lying = at(844 / 390);
  assert.deepEqual([lying.side, lying.back], [wide.side, wide.back]);
  // Two people face to face, two metres apart: the head of the one behind is 0.24 m wide to each side and ends 0.28 m above the eyes.
  const half = Math.tan(rad(36)) * 390 / 844, x = (across, far) => (across - phone.side) / (half * far), y = (up, far) => (up - phone.up) / (Math.tan(rad(36)) * far);
  assert.ok(x(-0.3, phone.back) > -1 && x(0, phone.back) < -0.45, 'the figure is in the picture, and beside the middle');
  assert.ok(y(0.05, phone.back + 2) > y(0.28, phone.back) || x(0, phone.back + 2) > x(0.24, phone.back), 'the eyes of the other one are free');
  assert.equal(at(390 / 844, 0).side, 0);
  assert.ok(at(390 / 844, -1).side === -phone.side);
});
