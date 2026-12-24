// A full square: who is told about whom and how often, how smoothly that is drawn, and what a crowd of builders sees of each other.
import test from 'node:test';
import assert from 'node:assert/strict';
import { decodeSnap } from '../../../shared/protocol.js';
import { SURE, sendSnapshots } from '../../../server/kernel/room-snap.js';
import { Lag, Track, eyesOf, playhead } from '../../../client/kernel/players.js';
import { createInteract } from '../../../client/kernel/interact.js';
import { createCrowd } from '../client/crowd.js';
import { server, sleep } from '../../../tools/testkit.mjs';

const TICK = 50;
/** Always the same "chance", so a failure can be looked at again. */
const dice = seed => () => { seed = seed * 1664525 + 1013904223 >>> 0; return seed / 2 ** 32; };

// ── who is told about whom ────────────────────────────────────────────────
function body(netId, x, z) {
  const v = { x, y: 10, z, vx: 0, vy: 0, vz: 0, yaw: 0, pitch: 0, mode: 'walk', flags: 0, qx: 0, qy: 0, qz: 0, qw: 1 };
  return { id: `u${netId}`, netId, ...v, _joined: true, _lostAt: 0, _eye: null, _at: 0, _changed: 0, _view: { netId, ...v } };
}
/** A room without a server. step() moves everybody who walks and returns what each person was told: Map(person -> snapshot). */
function square({ people, things = 0, side, resting = 0, seed = 7 }) {
  const next = dice(seed), told = new Map();
  const room = { tick: 0, list: [], ents: { list: [] }, kernel: { net: { _sendRaw: (me, bytes) => { assert.ok(!told.has(me), 'one frame per tick'); told.set(me, bytes); } } } };
  for (let i = 1; i <= people + things; i++) {
    const o = body(i, next() * side, next() * side);
    o.walks = i > resting; o.way = next() * 7;
    if (i > people) { o.owner = null; room.ents.list.push(o); } else room.list.push(o);
  }
  room.step = () => {
    const now = ++room.tick * TICK;
    told.clear();
    for (const o of [...room.list, ...room.ents.list]) {
      if (!o.walks) continue;
      if (next() < 0.03) o.way += next() * 3;
      o.vx = Math.cos(o.way) * 4.6; o.vz = Math.sin(o.way) * 4.6;
      o.x = Math.min(side, Math.max(0, o.x + o.vx * 0.05)); o.z = Math.min(side, Math.max(0, o.z + o.vz * 0.05));
      o._at = now; o._changed = room.tick;
    }
    sendSnapshots(room, now);
    return new Map([...told].map(([me, bytes]) => [me, decodeSnap(bytes)]));
  };
  return room;
}
const apart = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);

for (const [name, opts] of [['two people', { people: 2, side: 30 }], ['a hundred in a large square', { people: 100, side: 160, resting: 15 }], ['a hundred in one heap', { people: 100, side: 24, resting: 15 }],
  ['a hundred among 200 things', { people: 100, things: 200, side: 90 }]]) {
  test(`${name}: everybody near by comes with every tick, everybody else within a second`, () => {
    const room = square(opts), heard = new Map(), all = [...room.list, ...room.ents.list];
    if (opts.people > 2) {                                       // two people whose eyes are with somebody else, one of them far away from the own body
      room.list[20]._eye = room.list[60];
      Object.assign(room.list[21], { x: 400, z: 400, walks: false, _eye: room.list[61] });
    }
    for (let n = 1; n <= 100; n++) {
      const told = room.step();
      for (const me of room.list) {
        const eye = me._eye ?? me, snap = told.get(me), known = new Map([...snap?.players ?? [], ...snap?.ents ?? []].map(b => [b.netId, b]));
        for (const o of all) {
          if (o === me) continue;
          const key = me.netId * 1000 + o.netId, b = known.get(o.netId);
          if (b) { heard.set(key, n); assert.ok(apart(b, o) < 0.01, 'the bytes of the right body'); }
          if (o.walks && room.list.includes(o) && apart(eye, o) < SURE) assert.ok(b, `tick ${n}: ${me.id} does not learn of ${o.id}, ${apart(eye, o).toFixed(1)} m away`);
          assert.ok(n - (heard.get(key) ?? 0) <= 20, `${me.id} has not heard of ${o.id} for a second`);
          if (o.walks) assert.ok(n < 11 || n - heard.get(key) <= 10, `${me.id} has not heard of ${o.id}, who walks, for half a second`);
        }
      }
    }
  });
}

test('a crowd stays within 60 kB a second, and few people never get their own body', () => {
  for (const side of [10, 24, 60, 200]) {
    const room = square({ people: 100, things: 40, side });
    let bytes = 0;
    for (let n = 0; n < 60; n++) for (const snap of room.step().values()) bytes += 16 + snap.players.length * 26 + snap.ents.length * 28;
    assert.ok(bytes / 100 / 3 < 60000, `${(bytes / 300000).toFixed(1)} kB/s in ${side} m`);
  }
  const few = square({ people: 24, things: 5, side: 20 });
  few.ents.list[0].owner = few.list[3].id;
  for (let n = 0; n < 40; n++) for (const [me, snap] of few.step()) {
    assert.ok(snap.players.every(b => b.netId !== me.netId));
    if (me === few.list[3]) assert.ok(snap.ents.every(b => b.netId !== few.ents.list[0].netId));
  }
});

test('the place where somebody stops is known within half a second, also when the listener comes closer meanwhile', () => {
  const room = square({ people: 60, side: 300, seed: 3 }), last = new Map();
  for (let n = 0; n < 40; n++) room.step();
  for (const o of room.list) if (o.netId % 2) { o.walks = false; o.vx = o.vz = 0; o._changed = room.tick + 1; }
  for (let n = 0; n < 11; n++) for (const [me, snap] of room.step()) for (const b of snap.players) last.set(`${me.netId} ${b.netId}`, b);
  for (const me of room.list) for (const o of room.list) if (o !== me && !o.walks) assert.ok(apart(last.get(`${me.netId} ${o.netId}`) ?? { x: 1e9, y: 0, z: 0 }, o) < 0.01);
});

test('somebody whose line is lost gets nothing and is still there for the others', () => {
  const room = square({ people: 40, side: 20 }), [lost] = room.list, seen = new Set();
  lost._lostAt = 1; lost.walks = false;
  for (let n = 0; n < 20; n++) {
    const told = room.step();
    assert.ok(!told.has(lost));
    for (const [me, snap] of told) if (snap.players.some(b => b.netId === lost.netId)) seen.add(me);
  }
  assert.equal(seen.size, 39);
});

// ── how it is drawn ───────────────────────────────────────────────────────
/**
 * Somebody walks, reports go over an uneven line, a screen draws. hz(ms) says how often reports are made at that time, way() how long one is on its way.
 * walk(ms) -> { x, z, vx, vz }. look(position, before, truth, ms) sees every picture after the first second.
 */
function watch({ hz, way, walk, seconds = 20, frame = () => 16.7, lost = () => false }, look) {
  const track = new Track(), lag = new Lag(), out = { x: walk(0).x, y: 0, z: walk(0).z }, mail = [];
  let now = 0, made = 0, clear = 0;
  const clock = playhead({ now: () => now }, lag);
  while (now < seconds * 1000) {
    const dt = frame();
    now += dt;
    for (; made <= now; made += 1000 / hz(made)) if (!lost(made)) { clear = Math.max(clear, made + way(made)); mail.push({ at: clear, t: made, s: { y: 0, ...walk(made) } }); }     // a socket keeps the order
    while (mail.length && mail[0].at <= now) { const { t, s } = mail.shift(), gap = track.push(t, s); if (gap !== null) lag.hear(now - t + gap); }
    lag.step(dt / 1000);
    const before = { ...out }, t = clock(dt / 1000);
    const jumped = track.sample(t, dt / 1000, out);
    if (track.moving) lag.saw(track.missed);
    if (now > 1000) look({ now, dt: dt / 1000, before, out, jumped, track, lag });
  }
  return lag;
}
const line = ms => ({ x: ms * 0.0046, z: 0, vx: 4.6, vz: 0 });

for (const [name, hz, base, jitter] of [['20 Hz, a calm line', () => 20, 5, 5], ['20 Hz, a restless line', () => 20, 30, 90], ['10 Hz', () => 10, 20, 30], ['5 Hz', () => 5, 20, 30], ['2 Hz', () => 2, 20, 30],
  ['coming closer and going away', ms => [2, 5, 10, 20, 10, 5, 2][Math.min(6, Math.floor(ms / 3000))], 20, 30]]) {
  test(`drawn without jumps and never backwards: ${name}`, () => {
    const next = dice(11);
    let worst = 0, least = 9;
    const lag = watch({ hz, way: () => base + next() * jitter, walk: line, seconds: 28 }, ({ dt, before, out, jumped }) => {      // long enough to be calm again after the last change
      const speed = (out.x - before.x) / dt;
      assert.equal(jumped, false);
      worst = Math.max(worst, speed); least = Math.min(least, speed);
    });
    assert.ok(least >= 0, `went back with ${least.toFixed(2)} m/s`);
    assert.ok(worst < 4.6 * 2.5, `leapt with ${worst.toFixed(1)} m/s`);
    assert.ok(lag.delay >= 100 && lag.delay <= 250);
    assert.ok(lag.late < 0.05, `${(lag.late * 100).toFixed(0)} % of the pictures were guesses`);
  });
}

test('the delay follows the line: short on a good one, longer on a bad one, and it changes slowly', () => {
  const next = dice(5), good = watch({ hz: () => 20, way: () => 4 + next() * 4, walk: line }, () => {});
  assert.ok(good.delay < 115, `${good.delay} ms`);
  let last = null;
  const bad = watch({ hz: () => 20, way: () => 20 + next() * 130, walk: line }, ({ lag, dt }) => { if (last !== null) assert.ok(Math.abs(lag.delay - last) <= 100 * dt + 1e-9); last = lag.delay; });
  assert.ok(bad.delay > 150, `${bad.delay} ms`);
});

test('a line that breaks for two seconds: the figure comes to rest, says so, and catches up without going back', () => {
  let most = 0, rested = false;
  watch({ hz: () => 20, way: () => 10, walk: line, seconds: 9, lost: ms => ms > 4000 && ms < 6000 }, ({ now, dt, before, out, lag }) => {
    assert.ok(out.x - before.x >= -1e-9);
    if (now > 5000 && now < 5900) { rested ||= out.x === before.x && Math.hypot(out.vx, out.vz) === 0; most = Math.max(most, lag.late); }
    if (now > 8500) assert.ok(Math.abs(out.x - line(now - lag.delay).x) < 0.1 && dt > 0);
  });
  assert.ok(rested, 'legs and body stand still');
  assert.ok(most > 0.2);
});

test('walking, standing, turning: always close to where the person really was', () => {
  const next = dice(23), step = 50, path = [{ x: 0, z: 0, vx: 0, vz: 0 }];
  for (let i = 1, way = 0, go = true; i < 500; i++) {
    if (next() < 0.04) way += (next() - 0.5) * 3;
    if (next() < 0.03) go = !go;
    const p = path[i - 1], vx = go ? Math.cos(way) * 8.6 : 0, vz = go ? Math.sin(way) * 8.6 : 0;
    path.push({ x: p.x + vx * 0.05, z: p.z + vz * 0.05, vx, vz });
  }
  const at = ms => { const i = Math.max(0, Math.min(path.length - 2, Math.floor(ms / step))), k = Math.max(0, ms / step - i); return { ...path[i], x: path[i].x + (path[i + 1].x - path[i].x) * k, z: path[i].z + (path[i + 1].z - path[i].z) * k }; };
  watch({ hz: () => 20, way: () => 10 + next() * 60, walk: ms => at(ms), seconds: 20 }, ({ now, dt, before, out, lag }) => {
    const truth = at(now - lag.delay);
    assert.ok(Math.hypot(out.x - truth.x, out.z - truth.z) < 0.9, `${Math.hypot(out.x - truth.x, out.z - truth.z).toFixed(2)} m off at ${now.toFixed(0)}`);
    assert.ok(Math.hypot(out.x - before.x, out.z - before.z) / dt < 8.6 * 2.5);
  });
});

test('a teleport is one cut, near and far', () => {
  for (const hz of [20, 5, 2]) {
    let cuts = 0;
    watch({ hz: () => hz, way: () => 20, walk: ms => (ms < 5000 ? line(ms) : { ...line(ms), z: 90 }), seconds: 9 }, ({ out, jumped }) => { if (jumped) cuts++; assert.ok(out.z === 0 || Math.abs(out.z - 90) < 1e-9); });
    assert.equal(cuts, 1, `${hz} Hz`);
  }
});

test('the eyes are with the camera only when it is somewhere else', () => {
  const player = { x: 0, y: 0, z: 0 }, position = { x: 3, y: 4, z: 0 }, app = { player, engine: { camera: { position } } };
  assert.equal(eyesOf(app), player);
  position.x = 200;
  assert.equal(eyesOf(app), position);
  const { stats } = createCrowd({ app: { players: { all: () => [1, 2], _stats: () => ({ delay: 130, late: 0.25 }) } } });
  assert.deepEqual(stats(), { people: 2, delay: 130, late: 0.25 });
});

// ── things to use ─────────────────────────────────────────────────────────
test('five thousand things to use: the far ones are hardly ever asked, the near one is found at once', async () => {
  let asked = 0, frame = null;
  const eye = [0, 1, 0], node = () => ({ style: {}, textContent: '' }), h = () => node();
  const app = { player: { eye: () => eye, look: () => [0, 0, -1] }, voxels: {}, store: { get: () => 'play' }, input: { action() {}, glyph: () => 'E', held: () => false }, engine: { onUpdate: fn => { frame = fn; } },
    ui: { h, anyOpen: () => false, hud: d => d.mount({ append() {} }) }, _report: (o, err) => { throw err; } };
  const interact = createInteract(app), runs = n => { for (let i = 0; i < n * 4; i++) frame(); };
  for (let i = 0; i < 5000; i++) { const at = [40 + i % 100 * 4, 1, 40 + Math.floor(i / 100) * 4]; interact.add({ id: `t${i}`, label: `t${i}`, at: () => { asked++; return at; }, run() {} }); }
  runs(1);
  assert.equal(asked, 5000);
  asked = 0;
  runs(30);
  assert.ok(asked < 5000, `${asked} questions in 30 searches`);
  assert.equal(interact.current(), null);
  const off = interact.add({ id: 'near', label: 'Near', at: [0, 1, -2], run() {} });
  runs(1);
  assert.equal(interact.current().id, 'near');
  off();
  assert.equal(interact.current(), null);
  eye[0] = 240; eye[2] = 142;                                   // a door led somewhere else: what is there answers at once
  runs(1);
  assert.equal(interact.current().id, 't2550');
  const mover = [240, 1, 100];
  interact.add({ id: 'runner', label: 'Runner', priority: 1, at: () => mover, run() {} });
  runs(1);
  mover[2] = 140.5;
  await sleep(700);
  runs(1);
  assert.equal(interact.current().id, 'runner', 'something that came by itself is found within a moment');
});

// ── the real server ───────────────────────────────────────────────────────
test('thirty people build at once and everybody sees every block', async t => {
  const s = await server({ only: ['core', 'net'] });
  t.after(() => s.stop());
  const world = await s.kernel.worlds.create({ name: 'Thirty Hands', template: 'core:studio', ownerId: null, visibility: 'public', rules: { build: 'everyone', maxPlayers: 60 } });
  const people = await Promise.all(Array.from({ length: 30 }, (_, i) => s.client({ name: `Hand ${i + 1}`, keepChunks: false })));
  await Promise.all(people.map(c => c.enter(world.id)));
  assert.equal(new Set(people.map(c => c.room.room)).size, 1);
  const spots = people.map(c => `${c.you.x.toFixed(2)} ${c.you.z.toFixed(2)}`);
  assert.equal(new Set(spots).size, 30, 'nobody arrives inside somebody else');
  const stone = s.kernel.reg.blocks.all().find(b => b.num > 0).num, { voxels } = s.kernel.rooms.byWorld(world.id)[0];
  const [ox, oy, oz] = world.spawn.map(Math.floor), want = [];
  for (const c of people) c.clear();
  await Promise.all(people.map(async (c, i) => {
    for (let n = 0; n < 12; n++) {
      const at = [ox - 15 + i, oy + 6 + n, oz + 4], r = await c.edit([...at, stone]);
      assert.ok(r.ok, r.reason);
      want.push(at.join(' '));
      await sleep(40 + i);
    }
  }));
  await sleep(400);
  assert.equal(want.length, 360);
  assert.ok(want.every(at => (voxels.get(...at.split(' ').map(Number)) & 1023) === stone));
  for (const c of people) {
    const saw = new Set();
    for (const { cells } of c.got('edits')) for (let i = 0; i < cells.length; i += 4) saw.add(`${cells[i]} ${cells[i + 1]} ${cells[i + 2]}`);
    assert.ok(want.every(at => saw.has(at)), `${c.name} saw ${saw.size} of ${want.length}`);
    assert.equal(c.got('edit.reject').length, 0);
  }
  const ticks = s.kernel.metrics.snapshot().timings['server.tick'];
  t.diagnostic(`tick p50 ${ticks.p50.toFixed(2)} ms, p95 ${ticks.p95.toFixed(2)} ms`);
});
