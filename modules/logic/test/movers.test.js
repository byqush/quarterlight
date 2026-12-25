// Movers: the same place on both sides, no jumps, nobody corrected while riding, nobody crushed, and the course over the roofs from start to finish.
import test from 'node:test';
import assert from 'node:assert/strict';
import { performance } from 'node:perf_hooks';
import { Body, Colliders, Space } from '../../../shared/physics.js';
import { BODY, FLAGS } from '../../../shared/constants.js';
import { createModes } from '../../../client/kernel/player-modes.js';
import { sleep } from '../../../tools/testkit.mjs';
import { LEAD_MS } from '../shared/ports.js';
import { arrival, headFor, phase, progress, switched } from '../shared/motion.js';
import { DECK, createRig, doorMs, isMover, liftMs, parts, tileAt } from '../shared/movers.js';
import { MOVERS } from '../shared/defs/movers.js';
import { createPlan } from '../shared/kit.js';
import parkour from '../shared/kits/parkour.js';
import { stage } from './stage.js';

const T0 = 1.78e12;                               // server times are this large
const near = (a, b, e, what = '') => assert.ok(Math.abs(a - b) <= e, `${what} ${a} is not ${b}`);
const prop = (type, data = {}, more = {}) => ({ id: 'p1', type, x: 40, y: 8, z: 50, yaw: 0.6, scale: 1, data: { ...MOVERS.find(m => m.id === type).data, ...data }, ...more });
const wire = v => JSON.parse(JSON.stringify(v));

// ── a player without a browser: the real movement modes, the real collisions, reports 20 times a second ──────
class Walker {
  constructor(st, c, { late = 25 } = {}) {
    const { room } = st, colliders = new Colliders();
    this.st = st; this.c = c; this.late = late; this.colliders = colliders; this.rig = createRig(colliders);
    this.props = new Map(); this.state = { ...c.room.state }; this.refused = []; this.log = [];
    this.keys = new Set(); this.taps = new Set(); this.wish = { x: 0, z: 0 };
    const nothing = () => {}, p = this.p = {
      yaw: 0, pitch: 0, mode: 'walk', crouching: false, sprinting: false, rising: false, clock: 0, slip: 0, seat: null, around: { level: 0, climb: 0, liquid: 0 },
      body: new Body(), space: new Space(room.voxels, colliders), here: { gravity: 24, speed: 1, jump: 1 }, wish: { x: 0, z: 0, length: 0, ahead: 0 },
      feel: new Proxy({}, { get: () => nothing }), can: () => false, setMode: id => { p.mode = id; },
      move: (dt, o) => p.space.move(p.body, dt, { ...o, t: this.time }),
    };
    this.modes = createModes(p).modes;
    const input = this.input = { move: this.wish, held: id => this.keys.has(id), pressed: id => this.taps.has(id) };
    const receive = c._receive;
    c._receive = (type, d) => { this.hear(type, d); receive.call(c, type, d); };
    for (const q of c.room.props) this.add(q);
    this.place(c.you);
    let last = performance.now(), acc = 0, told = 0;
    this.time = this.now();
    this.timer = setInterval(() => {
      const t = performance.now();
      acc = Math.min(0.2, acc + (t - last) / 1000); last = t;
      while (acc >= 1 / 60) {
        acc -= 1 / 60;
        const behind = this.now() - this.time - 1000 / 60;
        this.time += 1000 / 60 + (Math.abs(behind) > 200 ? behind : behind * 0.03);
        p.clock += 1 / 60;
        this.rig.step(this.time);
        this.think?.(this.time);
        (this.modes[p.mode] ?? this.modes.air).step(p, input, 1 / 60);
        this.taps.clear();
        this.seen?.(this.time);
      }
      if (t - told >= 50) { told = t; const b = p.body; if (c.open) c.move(b.x, b.y, b.z, { yaw: p.yaw, vx: b.vx, vy: b.vy, vz: b.vz, mode: p.mode, flags: b.grounded ? FLAGS.GROUND : 0 }); }
    }, 4);
  }
  now() { return this.st.kernel.now(); }
  stateOf(id) { return this.state[`logic.s.${id}`] ?? {}; }
  add(q) {
    this.props.set(q.id, q);
    if (isMover(q.type)) this.rig.put(q, this.stateOf(q.id), this.now()); else this.solid(q);
  }
  solid(q) {
    const def = this.st.kernel.reg.props.get(q.type), k = q.scale, c = Math.cos(q.yaw), s = Math.sin(q.yaw), [w, h, d] = def.size;
    if (def.colliders === 'none') return;
    const list = Array.isArray(def.colliders) ? def.colliders : [{ c: [0, h / 2, 0], h: [w / 2, h / 2, d / 2] }];
    this.colliders.set(`prop:${q.id}`, list.map(b => ({ c: [q.x + (b.c[0] * c + b.c[2] * s) * k, q.y + b.c[1] * k, q.z + (b.c[2] * c - b.c[0] * s) * k], h: b.h.map(v => v * k), yaw: q.yaw })));
  }
  hear(type, d) {
    if (type === 'you.warp') { if (d.reason === 'refused') this.refused.push(d); this.log.push(d.reason); this.place(d); return; }
    if (type === 'you.impulse') { const b = this.p.body; if (d.y > 0) { b.leaveGround(); this.p.rising = false; if (this.p.mode === 'walk') this.p.mode = 'air'; } b.vx += d.x; b.vy += d.y; b.vz += d.z; return; }
    setTimeout(() => {                            // the line takes a moment
      if (type === 'state') { this.state[d.key] = d.value; const q = this.props.get(d.key.slice(8)); if (q && isMover(q.type)) this.rig.put(q, d.value ?? {}, this.now()); }
      if (type === 'prop.add') this.add(d.prop);
      if (type === 'prop.update') { const q = this.props.get(d.id); if (q) this.add({ ...q, ...d.patch, data: { ...q.data, ...d.patch.data } }); }
      if (type === 'prop.remove') for (const id of d.ids) { this.props.delete(id); this.rig.remove(id); this.colliders.remove(`prop:${id}`); }
    }, this.late);
  }
  place(d) { this.p.body.place(d.x, d.y, d.z); if (Number.isFinite(d.yaw)) this.p.yaw = d.yaw; this.p.mode = 'air'; }
  get body() { return this.p.body; }
  /** Puts the player somewhere through the server, like any teleport. */
  async put(x, y, z) { this.st.room.players.get(this.c.me.id).teleport(x, y, z); await sleep(120); }
  /** Looks at a point and walks there. */
  toward(x, z, how = 'walk') {
    const b = this.body, dx = x - b.x, dz = z - b.z, far = Math.hypot(dx, dz);
    if (far > 0.05) this.p.yaw = Math.atan2(-dx, -dz);
    this.wish.x = 0; this.wish.z = far < 0.12 ? 0 : -Math.min(1, far * 2.5);
    if (how === 'run') this.keys.add('sprint'); else this.keys.delete('sprint');
    return far;
  }
  halt() { this.wish.x = this.wish.z = 0; this.keys.delete('sprint'); }
  stop() { clearInterval(this.timer); }
}


/** A stage with a visitor: the owner of a world may fly, so nobody would check her steps. */
async function withBob(fn, opts) {
  const st = await stage(opts);
  let w = null;
  try {
    const bob = await st.s.client({ name: 'Bob' });
    await bob.enter(st.world.slug);
    w = new Walker(st, bob);
    await fn(st, w, bob);
  } finally { w?.stop(); await st.stop(); }
}

// ── pure motion ───────────────────────────────────────────────────────────
const CASES = [
  ['logic:door', {}, { open: true, track: headFor(null, 1, T0, 640) }], ['logic:door', { w: 7, h: 4 }, { open: false, track: headFor(headFor(null, 1, T0, 1290), 0, T0 + 400, 1290) }],
  ['logic:shutter', { w: 5, h: 5 }, { open: true, track: headFor(null, 1, T0, 1700) }], ['logic:lift', { rise: 9 }, { up: true, track: headFor(null, 1, T0, 3750) }],
  ['logic:platform', { dx: 5, dy: 2, dz: -7, shift: 0.3 }, {}], ['logic:platform', {}, { run: switched(switched(null, false, T0), true, T0 + 700) }],
  ['logic:spinner', { back: true }, {}], ['logic:spinner', { kind: 'disc', length: 5 }, { run: switched(null, false, T0 + 500) }], ['logic:phase', { kind: 'beat', shift: 0.4 }, {}],
];

test('server and browser find every box in the same place at every moment', () => {
  for (const [type, data, state] of CASES) {
    const p = prop(type, data, { scale: 1.5 }), a = parts(p, state), b = parts(wire(p), wire(state));
    assert.equal(a.length, b.length);
    for (let t = T0 - 300; t < T0 + 9000; t += 37) a.forEach((part, i) => {
      assert.deepEqual({ ...part.pose(t) }, { ...b[i].pose(t) }, `${type} at ${t - T0}`);
      assert.equal(part.solid?.(t), b[i].solid?.(t));
    });
    a.forEach((part, i) => assert.deepEqual(part.h, b[i].h));
  }
});

test('nothing jumps when it starts, turns round, is switched, is changed or is moved', () => {
  let seed = 7;
  const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  /** Runs 20 seconds in steps of 4 ms. act(rig, now) decides something every now and then; it is heard of `late` ms afterwards. */
  function watch(type, data, act, limit, late) {
    const rig = createRig(new Colliders()), was = [];
    let p = prop(type, data), state = {}, heard = [];
    rig.put(p, state, T0);
    for (let t = T0, next = T0 + 200; t < T0 + 20000; t += 4) {
      if (t >= next) { next = t + 30 + rnd() * 1300; [p, state] = act(p, state, t); heard.push([t + late, p, state]); }
      while (heard.length && heard[0][0] <= t) { const [, q, s] = heard.shift(); rig.put(q, wire(s), t); }
      rig.get('p1').slots.forEach((slot, i) => {
        const { x, y, z, yaw } = slot.pose(t), o = was[i], reach = Math.max(slot.h[0], slot.h[2]);
        if (o) { const far = Math.hypot(x - o.x, y - o.y, z - o.z) + Math.abs(yaw - o.yaw) * reach; assert.ok(far < limit * 0.004, `${type}: ${far.toFixed(3)} m in 4 ms, ${t - T0} ms after the start (late ${late})`); }
        was[i] = { x, y, z, yaw };
      });
    }
  }
  for (const late of [0, 60, 400]) {
    watch('logic:door', { w: 4 }, (p, s, t) => [p, { open: !s.open, track: headFor(s.track, s.open ? 0 : 1, t + LEAD_MS, doorMs(p.data), s.open ? 1 : 0) }], 22, late);
    watch('logic:lift', {}, (p, s, t) => [p, { up: !s.up, track: headFor(s.track, s.up ? 0 : 1, t + LEAD_MS, liftMs(p.data), s.up ? 1 : 0) }], 22, late);
    watch('logic:platform', {}, (p, s, t) => [p, { run: switched(s.run ?? null, !(s.run?.on ?? true), t + LEAD_MS) }], 22, late);
    watch('logic:spinner', { kind: 'disc' }, (p, s, t) => [p, { run: switched(s.run ?? null, !(s.run?.on ?? true), t + LEAD_MS) }], 30, late);
  }
  watch('logic:platform', {}, (p, s) => [{ ...p, x: 40 + rnd() * 5, yaw: rnd() * 2, data: { ...p.data, dx: rnd() * 9, seconds: 1 + rnd() * 4 } }, s], 45, 0);
  watch('logic:spinner', { kind: 'arm' }, (p, s) => [{ ...p, data: { ...p.data, seconds: 2 + rnd() * 9, back: rnd() > 0.5 } }, s], 60, 0);
});

test('a change begins after the last moment somebody has read, however their clocks differ', () => {
  const rig = createRig(new Colliders()), p = prop('logic:platform', { dx: 0, dy: 0, dz: 0, seconds: 0.9, wait: 0.2 });
  rig.put(p, {}, T0);
  const { pose } = rig.get('p1').slots[0];
  for (let i = 0; i < 12; i++) {
    const t = T0 + 1000 + i * 3070, was = { ...pose(t) };                       // the body of a rider is at t already ...
    rig.put({ ...p, data: { ...p.data, dx: i % 2 ? 0 : 5, dy: 2, dz: -3 } }, {}, t - 40);    // ... when the change comes with an earlier time
    const is = pose(t);
    assert.ok(Math.hypot(is.x - was.x, is.y - was.y, is.z - was.z) < 1e-6, `the platform is where the rider left it, off by ${Math.hypot(is.x - was.x, is.y - was.y, is.z - was.z).toFixed(3)} m`);
  }
});

test('decisions that come faster than they can begin are remembered', () => {
  let track = headFor(null, 1, 1000, 1000);
  track = headFor(track, 0, 1400, 1000);
  track = headFor(track, 1, 1440, 1000);
  near(progress(track, 1390), progress(headFor(null, 1, 1000, 1000), 1390), 1e-9);
  assert.equal(arrival(track) > 1440, true);
  for (let i = 0; i < 50; i++) track = headFor(track, i & 1, 2000 + i * 10, 1000);
  assert.ok(track.length <= 8);
  let run = null;
  for (let i = 0; i < 50; i++) run = switched(run, !!(i & 1), 5000 + i * 20);
  assert.ok(JSON.stringify(run).length < 700, 'the history of a switch stays short');
  near(phase(run, 5990), phase(run, 5989.9), 1);
});

test('forty movers cost nothing worth mentioning', () => {
  const rig = createRig(new Colliders()), types = MOVERS.filter(m => isMover(m.id));
  for (let i = 0; i < 40; i++) { const m = types[i % types.length]; rig.put({ id: `m${i}`, type: m.id, x: i * 6, y: 8, z: 0, yaw: i, scale: 1, data: { ...m.data, kind: m.id === 'logic:spinner' && i % 4 ? 'disc' : m.data.kind } }, m.id === 'logic:door' ? { open: true, track: headFor(null, 1, T0, 9e5) } : {}, T0); }
  const slots = [...rig.all()].flatMap(r => r.slots), frame = t => { let s = 0; for (let i = 0; i < slots.length; i++) s += slots[i].pose(t).x; rig.step(t); return s; };
  for (let i = 0; i < 20000; i++) frame(T0 + i);
  const t0 = performance.now();
  for (let i = 0; i < 6000; i++) frame(T0 + i * 16);
  const ms = (performance.now() - t0) / 6000;
  assert.ok(ms < 0.25, `${ms.toFixed(3)} ms per frame`);
  for (const slot of slots) assert.equal(slot.pose(T0 + 1), slot.pose(T0 + 2), 'a pose fills the same object again and again');
});

// ── people on them ────────────────────────────────────────────────────────
test('platform, lift and turning floor carry a visitor for several rounds without a correction', { timeout: 60000 }, () => withBob(async (st, w) => {
  // In the air: when the change comes on the way back, the glide dips below the start, and on the ground the visitor would step off onto the floor.
  const platform = st.put('logic:platform', 50, 10, 50, { data: { dx: 0, seconds: 0.9, wait: 0.2 } });
  const lift = st.put('logic:lift', 80, 8, 50, { data: { rise: 5, speed: 6 } }), disc = st.put('logic:spinner', 65, 8, 40, { yaw: 0.4, data: { kind: 'disc', length: 3.5, seconds: 2.5 } });
  await sleep(200);
  const on = (id, slot = 0) => { const s = w.rig.get(id).slots[slot], q = s.pose(w.time), dx = w.body.x - q.x, dz = w.body.z - q.z, c = Math.cos(q.yaw), k = Math.sin(q.yaw); return [dx * c - dz * k, w.body.y - q.y - s.h[1], dx * k + dz * c]; };

  let off = 0, lowest = 99, highest = 0, travelled = 0, old = null;
  await w.put(50.3, 10.6, 49.8);
  await st.until(() => w.body.grounded && Math.abs(on(platform.id)[1]) < 0.01, 2000, 'the landing');
  st.room.props.update(platform.id, { data: { dx: 5, dy: 2, dz: -3 } });       // now it starts to go
  const at = on(platform.id);
  w.seen = () => { const p = on(platform.id); off = Math.max(off, Math.hypot(p[0] - at[0], p[1], p[2] - at[2])); if (old) travelled += Math.hypot(w.body.x - old.x, w.body.y - old.y, w.body.z - old.z); old = { x: w.body.x, y: w.body.y, z: w.body.z }; };
  await sleep(5200);
  w.seen = null;
  assert.ok(off < 0.03, `the rider stays where they stood, moved ${off.toFixed(3)} m on the platform`);
  assert.ok(travelled > 22, `travelled ${travelled.toFixed(1)} m`);
  assert.ok(w.body.grounded);

  await w.put(65.2, 8.6, 37.6);
  await sleep(400);
  const r = Math.hypot(w.body.x - 65, w.body.z - 40), yaw0 = w.p.yaw;
  let wide = 0, turned = 0, a0 = null;
  w.seen = () => { wide = Math.max(wide, Math.abs(Math.hypot(w.body.x - 65, w.body.z - 40) - r), Math.abs(w.body.y - 8.301)); const a = Math.atan2(w.body.x - 65, w.body.z - 40); if (a0 !== null) turned += Math.abs(Math.atan2(Math.sin(a - a0), Math.cos(a - a0))); a0 = a; };
  await sleep(5600);
  w.seen = null;
  assert.ok(turned > Math.PI * 4, `turned ${(turned / Math.PI / 2).toFixed(1)} rounds`);
  assert.ok(wide < 0.05, `the circle stays a circle, off by ${wide.toFixed(3)} m`);
  assert.equal(w.p.yaw, yaw0);

  const ends = [];
  const heard = st.engine.node(lift), out = heard.out;
  heard.out = function (port, ...rest) { ends.push(port); return out.call(this, port, ...rest); };
  await w.put(80, 8.5, 50.5);
  w.seen = () => { lowest = Math.min(lowest, w.body.y); highest = Math.max(highest, w.body.y); const d = on(lift.id); off = Math.max(off, Math.abs(d[1])); };
  await st.until(() => st.shown(lift).up, 3000, 'the lift to leave');
  await st.until(() => ends.includes('top'), 5000, 'the upper floor');
  for (let i = 0; i < 3; i++) { st.graph.feed(heard, heard.def.ins[0], 'pulse', 1, null, 'x'); const n = ends.length; await st.until(() => ends.length > n, 5000, 'the other end'); }
  await sleep(150);
  near(highest, 8 + DECK.h + 5, 0.05, 'upper floor');
  assert.ok(lowest < 8.35);
  assert.deepEqual(ends.slice(0, 4), ['top', 'bottom', 'top', 'bottom']);
  assert.deepEqual(w.refused, [], 'no step was refused');
}));

test('a lift does not turn back because the rider is reported a little late, below its own floor', { timeout: 30000 }, async () => {
  const st = await stage();
  try {
    const { ann } = st, lift = st.put('logic:lift', 60, 8, 60, { data: { rise: 5, speed: 6 } }), node = st.engine.node(lift), out = node.out, ends = [];
    node.out = function (port, ...rest) { ends.push(port); return out.call(this, port, ...rest); };
    await st.walk(ann, 60, 8 + DECK.h, 60);
    const [slot] = parts(lift, {}), late = setInterval(() => {                    // the owner may fly, so nobody checks her steps
      const top = parts(lift, st.shown(lift))[0].pose(st.kernel.now()).y + slot.h[1];
      ann.move(60, top - (st.shown(lift).up ? 0.25 : 0), 60, { yaw: 0, vx: 0, vy: 0, vz: 0, mode: 'walk', flags: FLAGS.GROUND });
    }, 30);
    try { await st.until(() => ends.length, 8000, 'an end'); } finally { clearInterval(late); }
    assert.equal(ends[0], 'top');
  } finally { await st.stop(); }
});

test('sent back the moment it arrives, a lift takes its late rider along; somebody who is really under it stops it all the same', { timeout: 30000 }, async () => {
  const st = await stage();
  let late = 0;
  try {
    const { ann } = st, lift = st.put('logic:lift', 60, 8, 60, { data: { rise: 5, speed: 6 } }), node = st.engine.node(lift), out = node.out, ends = [];
    const back = () => { st.graph.feed(node, node.def.ins[0], 'pulse', 1, null, 'x'); st.graph.run(); };
    let below = 0;
    node.out = function (port, ...rest) { ends.push(port); return out.call(this, port, ...rest); };
    await st.walk(ann, 60, 8 + DECK.h, 60);
    late = setInterval(() => {                    // the owner may fly, so nobody checks her steps
      const slot = parts(lift, st.shown(lift))[0], top = slot.pose(st.kernel.now()).y + slot.h[1];
      ann.move(60, top - below, 60, { yaw: 0, vx: 0, vy: 0, vz: 0, mode: 'walk', flags: FLAGS.GROUND });
    }, 25);
    await st.until(() => st.shown(lift).up, 5000, 'the lift to leave');
    below = 0.9;
    await st.until(() => ends.length === 1, 5000, 'the upper floor');
    back();
    setTimeout(() => { below = 0; }, 250);
    await st.until(() => ends.length === 2, 5000, 'the other end');
    assert.deepEqual(ends, ['top', 'bottom']);

    clearInterval(late);
    await st.walk(ann, 70, 8, 60);
    back();
    await st.until(() => ends.length === 3, 5000, 'the upper floor again');
    await st.walk(ann, 60, 8, 60);                // on the ground of the shaft
    back();
    await st.until(() => ends.length === 4, 5000, 'an end');
    assert.equal(ends[3], 'top', 'it goes up again and lets her out');
  } finally { clearInterval(late); await st.stop(); }
});

test('data that changes, and a platform that is taken away, while somebody rides', { timeout: 30000 }, () => withBob(async (st, w) => {
  const platform = st.put('logic:platform', 50, 14, 50, { data: { dx: 6, seconds: 1.5, wait: 0.1, w: 4, d: 4 } });
  await sleep(200);
  const q = { ...w.rig.get(platform.id).slots[0].pose(w.now() + 60) };
  await w.put(q.x, q.y + 0.5, q.z);
  await sleep(500);
  assert.ok(w.body.grounded);
  st.room.props.update(platform.id, { data: { dx: -4, dz: 5, seconds: 2 } });
  await sleep(900);
  st.room.props.update(platform.id, { x: 53, yaw: 1 });
  await sleep(1500);
  assert.ok(w.body.y > 14.3, `still on it, at ${w.body.y.toFixed(2)}`);
  st.room.props.remove(platform.id);
  await st.until(() => w.body.grounded && w.body.y < 8.1, 4000, 'the ground');
  assert.equal(w.rig.get(platform.id), null);
  assert.equal(st.room.colliders.movers.length, 0);
  assert.deepEqual(w.refused, []);
}));

test('a door opens again for whoever stands in it, and nobody ends up in a wall', { timeout: 30000 }, () => withBob(async (st, w) => {
  const stone = st.kernel.reg.blocks.get('core:brick-ink').num, cells = [];
  for (let x = 56; x < 72; x++) for (let y = 8; y < 13; y++) if (!(x >= 63 && x < 65 && y < 11)) cells.push(x, y, 50, stone);
  st.room.edit(cells);
  for (const type of ['logic:door', 'logic:shutter']) {
    const door = st.put(type, 64, 8, 50.5), node = st.engine.node(door), heard = [];
    const out = node.out;
    node.out = function (port, ...rest) { heard.push(port); return out.call(this, port, ...rest); };
    const say = v => st.graph.feed(node, node.def.ins[0], 'pulse', v, null, 'x');
    await w.put(64, 8, 53);
    w.wish.z = 0;
    await sleep(100);
    w.think = () => w.toward(64, 48, 'run');
    await sleep(700);
    assert.ok(w.body.z > 50.8, `${type} is closed, the visitor stands before it at ${w.body.z.toFixed(2)}`);
    say(1);
    await st.until(() => w.body.z < 49.5, 4000, `${type} to let him through`);
    w.think = null; w.halt();
    await st.until(() => heard[0] === 'opened', 2000, 'the news that it is open');

    await w.put(64.4, 8, 50.5);                    // right in the opening
    say(1);
    await sleep(500);
    assert.equal(st.shown(door).open, true, 'it does not even begin');
    w.think = () => w.toward(64, 53, 'run');
    await st.until(() => !st.shown(door).open, 4000, 'the door to close behind him');
    await sleep(LEAD_MS + 220);
    w.think = null; w.halt();
    await w.put(64.3, 8, 50.5);                    // and into the closing door
    await st.until(() => st.shown(door).open, 1000, 'the door to open again');
    await sleep(900);
    const { x, y, z } = w.body;
    assert.ok(!st.room.walled(x, y + 0.9, z) && w.p.space.fits(x, y + 0.01, z, 0.5, 1.7), `free at ${x.toFixed(2)}, ${y.toFixed(2)}, ${z.toFixed(2)}`);
    await w.put(64, 8, 54);
    await st.until(() => heard.at(-1) === 'closed', 5000, 'the door to close at last');
    st.room.props.remove(door.id);
    await sleep(60);
  }
  assert.deepEqual(w.refused, []);
}));

test('a lift comes when it is called, and never crushes', { timeout: 40000 }, () => withBob(async (st, w) => {
  const lift = st.put('logic:lift', 64, 8, 50, { data: { rise: 6, speed: 5 } }), node = st.engine.node(lift);
  const go = () => st.graph.feed(node, node.def.ins[0], 'pulse', 1, null, 'x');
  await sleep(100);
  go();
  await st.until(() => st.kernel.now() > arrival(st.shown(lift).track), 5000);
  await w.put(64, 8, 52.2);                        // waits in front of the empty shaft
  await st.until(() => !st.shown(lift).up, 3000, 'the lift to come down');
  w.think = () => w.toward(64, 50.6);              // too early: walks in under it
  await st.until(() => st.shown(lift).up, 3000, 'the lift to go up again');
  await sleep(300);
  assert.ok(w.body.y < 8.1 && !w.body.stuck);
  w.think = () => w.toward(64, 54.5);
  await st.until(() => !st.shown(lift).up, 6000, 'the lift to come down once he is out');
  await st.until(() => st.kernel.now() > arrival(st.shown(lift).track), 6000);
  st.room.edit([62, 63, 64, 65].flatMap(x => [48, 49, 50, 51].flatMap(z => [x, 12, z, st.kernel.reg.blocks.get('core:concrete').num])));
  w.think = () => w.toward(64, 50.6);              // a ceiling four metres up
  await st.until(() => st.shown(lift).up, 4000, 'the lift to leave with him');
  await st.until(() => !st.shown(lift).up, 4000, 'the lift to turn round below the ceiling');
  await sleep(600);
  assert.ok(w.body.y + BODY.height < 12.02 && !st.room.walled(w.body.x, w.body.y + 0.9, w.body.z));
  assert.deepEqual(w.refused, []);
}));

test('sweeper, tile, launch pad and teleporter', { timeout: 40000 }, () => withBob(async (st, w) => {
  const tile = st.put('logic:phase', 50, 12, 50, { data: { on: 0.6, off: 1 } }), look = {};
  await sleep(150);
  await w.put(50, 12.6, 50);
  await sleep(300);
  near(w.body.y, 12.4, 0.02, 'stands on the tile');
  await st.until(() => w.body.y < 11, 2500, 'the tile to fade');
  assert.equal(tileAt(tile.data, st.shown(tile), st.kernel.now(), look).solid, false);
  await st.until(() => tileAt(tile.data, st.shown(tile), st.kernel.now(), look).solid, 2500, 'the tile to come back');

  const pad = st.put('logic:launch', 70, 8, 60, { data: { up: 16, ahead: 8 } });
  await sleep(100);
  let top = 0;
  w.seen = () => { top = Math.max(top, w.body.y); };
  await w.put(70, 8.2, 60);
  await st.until(() => top > 12.5, 2500, 'the throw');
  await st.until(() => w.body.grounded, 3000, 'the landing');
  w.seen = null;
  near(top, 8.16 + 16 * 16 / 48, 0.9, 'height of the throw');          // the server knows the speed of a fall only from the last report
  near(60 - w.body.z, 8 * 1.07, 1, 'width of the throw');
  st.room.props.remove(pad.id);

  st.put('logic:spinner', 60, 8, 80, { data: { length: 4, seconds: 2.5 } });
  await w.put(63, 8, 80);
  await st.until(() => Math.hypot(w.body.x - 60, w.body.z - 80) > 5, 5000, 'the arm to sweep him off');

  const a = st.put('logic:telepad', 90, 8, 40), b = st.put('logic:telepad', 90, 8, 80, { yaw: Math.PI });
  st.wire(a, 'sent', b, 'arrive'); st.wire(b, 'sent', a, 'arrive');
  await w.put(90, 8.2, 40);
  await st.until(() => w.body.z > 70, 2500, 'the beam');
  await sleep(900);
  near(w.body.z, 80, 0.3, 'is not sent back');
  w.think = () => w.toward(90, 76);
  await st.until(() => w.body.z < 77.5, 3000);
  w.think = () => w.toward(90, 80);
  await st.until(() => w.body.z < 60, 3000, 'the way back');
  w.think = null; w.halt();
  st.room.props.remove(b.id);
  await w.put(90, 8.2, 43);
  await w.put(90, 8.2, 40);
  await sleep(900);
  near(w.body.z, 40, 0.3, 'a teleporter without its partner does nothing');
  assert.deepEqual(w.refused, []);
}));

test('Over the Roofs: from start to finish on foot, and back to the last checkpoint after a fall', { timeout: 180000 }, () => withBob(async (st, w) => {
  const used = new Set(createPlan(parkour, st.kernel.reg).props.map(p => p.type));
  for (const m of MOVERS) assert.ok(used.has(m.id), `${m.id} is part of the course`);
  await st.ann.request('logic.kit', { kit: 'parkour', at: [64, 7, 60], rot: 0 });
  const X = 43, Y = 7, Z = 13, news = [], hear = w.hear.bind(w), { body } = w;
  w.hear = (type, d) => { if (type === 'logic.moment') news.push(d); hear(type, d); };
  await sleep(400);
  const slot = (type, n = 0) => { const q = [...w.props.values()].filter(p => p.type === type)[n]; return w.rig.get(q.id).slots[0]; }, pose = (type, n) => slot(type, n).pose(w.time);
  const jump = () => { if (body.grounded) w.taps.add('jump'); };
  const is = (what, ms, say) => st.until(what, ms, `${say}, at ${(body.x - X).toFixed(1)}, ${(body.y - Y).toFixed(1)}, ${(body.z - Z).toFixed(1)}`).catch(e => { e.message += `, now ${(body.x - X).toFixed(1)}, ${(body.y - Y).toFixed(1)}, ${(body.z - Z).toFixed(1)}`; throw e; });
  /** Walks to a place of the course. each() is asked in every step of the simulation. */
  async function go(x, z, { how = 'run', each, near = 0.35, ms = 6000 } = {}) {
    let there = false;
    w.think = () => { there ||= w.toward(X + x, Z + z, how) < near; each?.(); };
    await is(() => there, ms, `the way to ${x}, ${z}`);
  }
  const rest = () => { w.think = null; w.halt(); };
  const feet = y => Math.abs(body.y - Y - y) < 0.1 && body.grounded;
  /** Jumps over the arm when it is about to come. */
  const hop = (n = 0) => {
    const a = pose('logic:spinner', n), turn = n ? 2.8 : 4, dx = body.x - a.x, dz = body.z - a.z, across = dx * Math.sin(a.yaw) + dz * Math.cos(a.yaw), along = dx * Math.cos(a.yaw) - dz * Math.sin(a.yaw), way = n ? Math.sign(along) : -Math.sign(along), speed = Math.abs(along) * Math.PI * 2 / turn;
    if (Math.abs(along) < 3 && across * way > 0 && across * way < speed * 0.3 + 0.45) jump();
  };
  const beat = () => { const p = [...w.props.values()].find(q => q.type === 'logic:phase' && q.data.kind === 'beat'), s = tileAt(p.data, {}, w.time, {}); return s; };
  /** One more step and there is nothing under him. */
  const brink = () => w.p.space.drop({ x: body.x + body.vx * 0.06, y: body.y + 0.02, z: body.z + body.vz * 0.06, width: BODY.width, height: BODY.height }, 1) >= 0.9;
  /** From where he stands onto the next thing. */
  async function leap(x, z, y) {
    const n = w.log.length;
    let far = 9;
    w.think = () => {
      if (w.log.length !== n) { w.halt(); return; }
      far = w.toward(X + x, Z + z, 'run');
      if (far < 0.4) w.halt(); else if (brink()) jump();
    };
    await is(() => far < 1.3 && feet(y), 3000, `a landing at height ${y}`);
    rest();
    await sleep(180);
  }

  /** One part of the course. Whoever falls stands at the last checkpoint soon and tries again, like everybody. */
  async function leg(fn) { for (let i = 0; ; i++) try { await fn(); return; } catch (e) { if (i === 3) throw e; rest(); await sleep(2600); } }

  await leg(async () => {                                          // the arm sweeps somebody away who jumps a moment late, and on a busy computer that happens
    await w.put(X + 21, 8, Z + 45.5);
    await go(7.5, 44.6);
    await go(7.5, 41.5, { how: 'walk' });
    rest();
    await is(() => feet(10), 6000, 'the ride up');
    await go(9.4, 36, { each: hop });
    await go(9.4, 33, { each: hop });
    await go(7.5, 31.5, { how: 'walk', near: 0.15 });
    rest();
  });
  assert.equal(news[0]?.kind, 'go', 'the clock runs');
  await is(() => pose('logic:platform').z > Z + 29.35, 12000, 'the platform');
  await go(7.5, 29.6, { near: 0.5 });
  rest();
  await is(() => pose('logic:platform').z < Z + 23.65, 5000, 'the other side');
  await go(7.5, 20);
  await is(() => news.some(n => n.kind === 'split' && n.step === 1), 1500, 'checkpoint 1');

  await go(9.6, 19); await go(7.5, 18.7); await go(7.5, 15.4); await go(10, 14.5); await go(10, 12, { near: 0.8 });
  rest();
  await is(() => w.log.at(-1) === 'checkpoint', 4000, 'the way back');
  await is(() => feet(11), 1500, 'the checkpoint');
  assert.ok(body.z - Z > 18.5 && body.z - Z < 22, 'he stands at checkpoint 1 again');

  await leg(async () => {
    await go(9.6, 19); await go(7.5, 18.7); await go(7.5, 15.6); await go(6.4, 14.8, { how: 'walk' });
    await is(() => { const s = beat(); return s.solid ? s.left < 60 : s.left < 1300; }, 5000, 'the beat');      // so that it is there two jumps later
    await is(() => { const s = beat(); return !s.solid && s.left < 450; }, 5000, 'the beat');
    await leap(6.2, 12.4, 11.2);
    await is(() => beat().solid, 700, 'the middle tile');
    await leap(9, 10, 11.5);
    await leap(6.2, 7.6, 11.8);
    await leap(6.2, 4.4, 12);
  });
  await leg(async () => {
    await go(11.8, 4);
    await is(() => news.some(n => n.kind === 'split' && n.step === 2), 1500, 'checkpoint 2');
    await go(16, 4);
    await go(20.6, 4, { how: 'walk', near: 0.9 });
    w.think = () => w.toward(X + 21, Z + 13, 'run');
    await is(() => body.y - Y > 15, 2500, 'the throw');
    await is(() => feet(16), 3000, 'the roof');
    await go(21, 18.2, { near: 0.7 });
    await leap(21, 22, 16);
    await go(21, 26.2, { near: 0.6 });
    await leap(21, 30, 16);
    await go(21, 32.6);
  });
  await leg(async () => {
    await go(21, 32.6);
    await go(23.9, 34.5, { near: 0.5 });
    rest();
    await is(() => news.some(n => n.kind === 'split' && n.step === 3), 1500, 'checkpoint 3');
    const ferry2 = 1, ferry3 = 2;
    await is(() => pose('logic:platform', ferry2).x < X + 26.55, 9000, 'the second platform');
    await go(26.5, 34.5, { near: 0.5 });
    rest();
    await is(() => pose('logic:platform', ferry2).x > X + 29.4, 5000, 'the ride to the east');
    await go(32.3, 36.6);
    await go(36.6, 35, { each: () => hop(2) });
    await go(36, 29.6, { each: () => hop(2), near: 0.6 });
    await leap(35, 26.6, 18);
    await go(35, 24.6, { near: 0.5 });
    await leap(35, 21.3, 18);
    await go(35, 19.4, { near: 0.5 });
    await leap(35, 16.4, 18);
    await go(35, 13.4);
    rest();
    await is(() => pose('logic:platform', ferry3).y < Y + 17.85, 9000, 'the third platform');
    await go(35, 10.5);
    rest();
    await is(() => pose('logic:platform', ferry3).y > Y + 21.75, 5000, 'the ride up');
    await go(35, 5.6);
  });
  await is(() => news.some(n => n.kind === 'result'), 1500, 'the finish');
  const result = news.find(n => n.kind === 'result');
  assert.ok(result.won);
  console.log(`Over the Roofs on foot with one fall: ${(result.ms / 1000).toFixed(1)} s`);
  await go(35, 3.6, { how: 'walk' });
  rest();
  await is(() => feet(1.12) || feet(1), 3000, 'the plaza');
  assert.deepEqual(w.refused, []);
}));
