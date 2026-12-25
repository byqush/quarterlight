// The ring line, the shops, the doors and the furniture. A ride takes twelve seconds here; HUB_FULL_ROUND=1 rides the whole ring.
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { Registries } from '../../../shared/registry.js';
import blocks from '../../../shared/blocks.js';
import { buildBlockInfo } from '../../../shared/voxel.js';
import { Body, Colliders, Space } from '../../../shared/physics.js';
import { WorldBuilder } from '../../../server/kernel/builder.js';
import coreShared from '../../core/shared/index.js';
import hubShared from '../shared/index.js';
import worlds from '../server/worlds.js';
import * as T from '../shared/tram.js';
import { SHOPS } from '../server/city/shops.js';
import { clear } from '../server/city/furniture.js';
import { FLAGS } from '../../../shared/constants.js';
import { server, sleep } from '../../../tools/testkit.mjs';

const reg = new Registries();
blocks(reg); coreShared(reg); hubShared(reg); worlds(reg);
const def = reg.templates.get('hub:overglass'), w = new WorldBuilder({ reg, size: def.size, seed: 5, name: 'Overglass' });
def.generate(w);
const G = 40, TOP = 56, M = 192, RAD = Math.PI / 180, START = 1767225600000 + 5e9;
const named = i => w.props.filter(p => p.type === i), doors = named('hub:door'), goods = named('hub:goods'), signs = named('hub:sign').filter(p => p.y < G + 7);
/** The block at u along a front and v into the house, seen from a prop that hangs on it. */
const behind = (p, u, y, v) => w.get(Math.floor(p.x + Math.cos(p.yaw) * u - Math.sin(p.yaw) * v), Math.floor(y), Math.floor(p.z - Math.sin(p.yaw) * u - Math.cos(p.yaw) * v));

// ── the line ──────────────────────────────────────────────────────────────

test('where a car is follows from the time alone, without a jump', () => {
  for (let car = 0; car < T.CARS; car++) {
    let last = T.pose(car, START);
    for (let ms = 50; ms <= T.ROUND * 1000 + 100; ms += 50) {
      const q = T.pose(car, START + ms), d = Math.hypot(q.x - last.x, q.z - last.z) * 20;
      assert.ok(d < 6.3 && Math.abs(q.y - last.y) * 20 < 3.7 && Math.abs(q.yaw - last.yaw) < 0.02, `car ${car} jumps at ${ms}`);
      assert.ok(Math.abs(Math.hypot(q.x - M, q.z - M) - T.RING) < 1e-6);
      last = q;
    }
    assert.deepEqual(T.pose(car, START + 1234), T.pose(car, START + 1234));
    const a = T.pose(car, START), b = T.pose(car, START + T.ROUND * 1000);
    assert.ok(Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z) < 1e-3, 'after a round it is back');
  }
});

test('it stands for eight seconds in front of every tram-stop mark, and the signs know it', () => {
  assert.equal(w.marks['tram-stop'].length, T.STOPS.length);
  T.STOPS.forEach((stop, i) => {
    const mark = w.marks['tram-stop'][i], ms = START + T.nextCar(i, START) * 1000 + 100;
    assert.equal(T.nextCar(i, ms), 0, `${stop.name} promises a car that does not come`);
    const car = [0, 1, 2].find(c => { const p = T.plan(c, ms); return p.standing && p.stop === i; }), q = T.pose(car, ms), later = T.pose(car, ms + 7500);
    assert.ok(Math.hypot(q.x - mark.x, q.z - mark.z) < 7, `${stop.name} stands ${Math.hypot(q.x - mark.x, q.z - mark.z)} m from its mark`);
    assert.ok(Math.hypot(q.x - later.x, q.z - later.z) < 0.01);
    assert.ok(Math.abs(q.y - T.RAIL_Y) < 0.01, 'one steps in from the street');
  });
});

test('it leaves the street only in the west, and nothing stands in its way', () => {
  for (let deg = 0; deg < 360; deg += 0.5) {
    const lift = T.liftAt(deg);
    if (deg <= 112 || deg >= 292) assert.equal(lift, 0, `it flies at ${deg}`);
    assert.ok(lift + T.CABLE < 18.5);
    const y0 = G + Math.floor(lift), y1 = Math.floor(T.RAIL_Y + lift + T.CABLE);
    for (let r = T.RING - 1.5; r <= T.RING + 1.5; r += 0.5) for (let y = y0; y <= y1; y++) assert.equal(w.get(Math.floor(M + Math.cos(deg * RAD) * r), y, Math.floor(M + Math.sin(deg * RAD) * r)), 0, `a block in the way at ${deg}, ${y}`);
  }
  for (const m of T.MASTS) for (let y = G; y < m.top; y++) assert.equal(w.get(Math.floor(m.x), y, Math.floor(m.z)), 0, `a mast in a block at ${m.deg}`);
  for (const p of w.props) {
    const { size } = reg.props.get(p.type), r = Math.hypot(p.x - M, p.z - M), half = Math.max(size[0], size[2]) / 2 * p.scale;
    if (p.y < G + 18 && p.y + size[1] * p.scale > G) assert.ok(Math.abs(r - T.RING) > T.WIDE + half, `${p.type} at ${p.x}, ${p.z} stands on the rails`);
  }
});

const solid = () => { const colliders = new Colliders(); T.mount(colliders); return colliders; };

test('whoever stands in its way is pushed aside, neither stuck nor thrown', () => {
  const colliders = solid(), space = new Space({ info: buildBlockInfo(reg), get: (x, y, z) => w.get(x, y, z) }, colliders), step = 1000 / 60;
  for (const deg of [6, 48, 75, 98, 300, 335]) for (const off of [-1, -0.4, 0, 0.05, 0.7, 1.1]) {
    const x = M + Math.cos(deg * RAD) * (T.RING + off), z = M + Math.sin(deg * RAD) * (T.RING + off);
    let t = START;
    while (true) { const p = T.inCar(T.pose(0, t), x, T.RAIL_Y, z); if (p.z < -5.2 && p.z > -7 && Math.abs(p.x) < 2) break; t += 50; }
    const b = new Body(x, T.RAIL_Y + 0.01, z);
    let far = 0;
    for (let i = 0; i < 480; i++) {
      t += step;
      const bx = b.x, bz = b.z;
      b.vy = Math.max(-55, b.vy - 0.4);
      space.move(b, 1 / 60, { t }); T.meet(b, t);
      assert.ok(!b.stuck, `stuck at ${deg}/${off}`);
      far = Math.max(far, Math.hypot(b.x - bx, b.z - bz));
    }
    assert.ok(far < 0.3, `thrown ${far} m at ${deg}/${off}`);
    assert.ok(b.y < G + 0.1, 'still on the street');
    const p = T.inCar(T.pose(0, t), b.x, b.y, b.z);
    assert.ok(!(Math.abs(p.x) < T.WIDE && Math.abs(p.z) < T.HALF), 'outside of the car');
  }
});

test('one walks in through the open side and is carried away', () => {
  const colliders = solid(), space = new Space({ info: buildBlockInfo(reg), get: (x, y, z) => w.get(x, y, z) }, colliders), car = 0;
  let t = START;
  while (true) { const p = T.plan(car, t); if (p.standing && p.stop === 3 && p.left > 7) break; t += 100; }
  const a = T.inWorld(T.pose(car, t), 3.5, 0.02, 0), b = new Body(a.x, a.y, a.z);
  for (let i = 0; i < 60 * 16; i++) {
    t += 1000 / 60;
    const q = T.pose(car, t), p = T.inCar(q, b.x, b.y, b.z), go = p.x > 0.2 ? 4 : 0;
    const c = Math.cos(q.yaw), s = Math.sin(q.yaw);
    if (go) { b.vx = -c * go; b.vz = s * go; } else if (b.grounded) b.vx = b.vz = 0;
    b.vy = Math.max(-55, b.vy - 0.4);
    space.move(b, 1 / 60, { t }); T.meet(b, t);
  }
  const p = T.inCar(T.pose(car, t), b.x, b.y, b.z);
  assert.ok(T.aboard(p), `not in the car but at ${JSON.stringify(p)}`);
  assert.ok(Math.abs(p.y - T.DECK) < 0.05);
});

test('between two stops the chain holds whoever walks or jumps towards the side, at a stop one walks out', () => {
  const colliders = solid(), space = new Space(null, colliders), car = 1, run = (t, seconds, jump, side = 1) => {
    const a = T.inWorld(T.pose(car, t), 0, T.DECK + 0.01, 0), b = new Body(a.x, a.y, a.z);
    for (let i = 0; i < seconds * 60; i++) {
      t += 1000 / 60;
      const q = T.pose(car, t);
      if (b.grounded) { b.vx = Math.cos(q.yaw) * 5 * side; b.vz = -Math.sin(q.yaw) * 5 * side; if (jump && i > 40) { b.leaveGround(); b.vy += 8; } }
      b.vy = Math.max(-55, b.vy - 0.4);
      space.move(b, 1 / 60, { t }); T.meet(b, t);
      if (!T.aboard(T.inCar(T.pose(car, t), b.x, b.y, b.z)) && b.y < T.pose(car, t).y + T.DECK - 0.1) return false;
    }
    return true;
  };
  let high = START, stop = START;
  while (T.pose(car, high).y < T.RAIL_Y + 4 || T.pose(car, high + 3000).y < T.RAIL_Y + 4) high += 100;
  while (!T.plan(car, stop).standing || T.plan(car, stop).left < 5) stop += 100;
  assert.ok(run(high, 3, false), 'fell off the roofs while walking');
  assert.ok(run(high, 3, true), 'fell off the roofs while jumping');
  assert.ok(!run(stop, 3, false), 'could not get off at a stop');
  assert.ok(run(stop, 3, false, -1), 'walked in from the platform and out again on the other side');
});

// ── shops, doors, furniture ───────────────────────────────────────────────

test('every shop on the ring has its name and three goods of its own on a lit counter; its door stands open to a room or has a card on it', () => {
  assert.equal(SHOPS.length, 22);
  const ring = doors.filter(d => (d.data.open || d.data.card) && Math.min(Math.abs(d.x - M), Math.abs(d.z - M)) > 14 && Math.hypot(d.x - M, d.z - M) < 115), kinds = new Set(SHOPS.flatMap(s => s[2].goods)), lamp = new Set(['core:lamp-warm'].map(id => reg.blocks.get(id).num));
  assert.equal(kinds.size, 66, 'no two shops sell the same');
  let known = 0;
  for (const d of ring) {
    const near = p => Math.abs(p.yaw - d.yaw) < 0.01 && Math.hypot(p.x - d.x, p.z - d.z) < 10.5;
    const sign = signs.filter(near).sort((a, b) => Math.hypot(a.x - d.x, a.z - d.z) - Math.hypot(b.x - d.x, b.z - d.z))[0];
    assert.ok(sign, `no name over the door at ${d.x}, ${d.z}`);
    const shop = SHOPS.find(s => s[0] === sign.data.text);
    if (!shop) { assert.equal(sign.data.text, 'OPEN LATE'); continue; }
    known++;
    for (const kind of shop[2].goods) {
      const front = p => Math.abs((p.x - d.x) * Math.sin(d.yaw) + (p.z - d.z) * Math.cos(d.yaw)) < 1.2, g = goods.find(p => p.data.kind === kind && near(p) && front(p));
      assert.ok(g, `${shop[0]} has no ${kind} in its window`);
      assert.notEqual(behind(g, 0, G + 0.5, 0.05), 0, `${kind} floats`);
      if (d.data.card) assert.notEqual(behind(g, 0, G + 1.5, 1.2), 0, `nothing dark behind ${kind}`);
      else assert.equal(behind(g, 0, G + 1.5, 1.2), 0, `one cannot see into the room past ${kind}`);
      assert.ok([-1, 0, 1].some(u => lamp.has(behind(g, u, G + (d.data.card ? 3.5 : 4.5), 0.05) & 1023)), `no lamp over ${kind}`);
    }
    // nothing hangs in front of the letters
    for (const u of [-1.5, 0, 1.5]) for (const y of [G + 4, G + 5]) for (const v of [-0.5, -1.5]) assert.equal(behind(sign, u, y, v), 0, `something covers ${shop[0]}`);
    if (d.data.card) continue;
    // the way in is free: two blocks wide, two and more high, and it leads to a room
    for (const u of [-0.5, 0.5]) for (const y of [0, 1, 2]) for (const v of [0.5, 1.5, 2.5, 3.5]) assert.equal(behind(d, u, G + y, v), 0, `the door of ${shop[0]} is blocked at ${u}, ${y}, ${v}`);
  }
  assert.ok(known >= 14, `${known} shops with a name`);
});

test('a closed front door is one of 1.1 by 2.2 m, and a wall stands behind it', () => {
  const closed = doors.filter(d => !d.data.open);
  assert.ok(closed.length >= 10);
  for (const d of closed) {
    assert.equal(d.scale, 1); assert.ok(d.y === G || d.y === TOP, `a door at ${d.y}`);
    for (const u of [-0.5, 0.5]) {
      for (const y of [0, 1, 2]) assert.notEqual(behind(d, u, d.y + y, 0.5), 0, `one could walk through the door at ${d.x}, ${d.z}`);
      for (const y of [0, 1, 2]) assert.equal(behind(d, u, d.y + y, -0.5), 0, `something stands before the door at ${d.x}, ${d.z}`);
    }
  }
});

test('no furniture stands within the free space of a mark or in the way of the tram', () => {
  const marks = Object.entries(w.marks).filter(([name]) => name !== 'glass' && name !== 'notice').flatMap(([name, list]) => list.map(({ x, y, z, data }) => ({ name, x, y, z, w: data?.w ?? 1, d: data?.d ?? 1, h: data?.h ?? 2, yaw: data?.yaw ?? 0 })));
  const kinds = /^core:(lamp-street|lamp-globe|tree-plane|tree-cherry|bench|planter|vending|clock|notice-board)$/;
  let n = 0;
  for (const p of w.props) {
    if (!kinds.test(p.type) || p.y !== G || Math.hypot(p.x - M, p.z - M) > 62) continue;
    const { size } = reg.props.get(p.type), r = Math.max(size[0], size[2]) / 2 * p.scale;
    n++;
    for (const m of marks) if (Math.abs(m.y - p.y) < 3) assert.ok(clear([m], p.x, p.z, r), `${p.type} at ${p.x.toFixed(1)}, ${p.z.toFixed(1)} stands in ${m.name}`);
  }
  assert.ok(n > 60, `${n} pieces of furniture`);
});

test('no tree and no lamp stands right in front of a name', () => {
  const posts = w.props.filter(p => /^core:(tree-|lamp-street)/.test(p.type) && p.y === G), names = named('hub:sign').filter(p => p.y > G + 3.5 && p.y < G + 12 && !p.data.inside), hidden = [];
  assert.ok(names.length > 25 && posts.length > 90, `${names.length} names, ${posts.length} posts`);
  for (const s of names) for (const p of posts) {
    const dx = p.x - s.x, dz = p.z - s.z, out = dx * Math.sin(s.yaw) + dz * Math.cos(s.yaw), along = dx * Math.cos(s.yaw) - dz * Math.sin(s.yaw);
    if (out > 0.3 && out < 13.5 && Math.abs(along) < 2.2 * s.scale) hidden.push(`${s.data.text}: ${p.type}, ${out.toFixed(1)} m before it`);
  }
  assert.deepEqual(hidden, []);
});

// ── two people in one car ─────────────────────────────────────────────────
let s, ann, bob;
const refused = [];
before(async () => {
  s = await server({ only: ['core', 'hub'] });
  s.kernel.bus.on('player:refused', e => refused.push(e.why));
  [ann, bob] = await Promise.all(['Ann', 'Bob'].map(name => s.client({ name })));
  for (const c of [ann, bob]) await c.enter('overglass');
});
after(() => s?.stop());

test('two people ride side by side, the server never pulls them back and sees both at the same place', { timeout: 150000 }, async () => {
  const seconds = process.env.HUB_FULL_ROUND ? T.ROUND + 2 : 12, now = () => s.kernel.now();
  // the car that goes and climbs most in the time we have
  const climb = car => { let sum = 0; const t = now() + 500; for (let i = 0; i < seconds * 4; i++) { const a = T.pose(car, t + i * 250), b = T.pose(car, t + i * 250 + 250); sum += Math.hypot(a.x - b.x, a.z - b.z) + Math.abs(a.y - b.y) * 3; } return sum; };
  const car = [0, 1, 2].sort((a, b) => climb(b) - climb(a))[0], room = () => s.kernel.rooms.playerOf(ann.user?.id ?? ann.me?.id)?.room;
  const riders = [ann, bob].map((client, i) => {
    const player = s.kernel.rooms.playerOf(client.user?.id ?? client.me?.id), space = new Space(null, solid()), p = T.inWorld(T.pose(car, now()), i ? 0.3 : -0.3, T.DECK + 0.02, 0.2);
    player.teleport(p.x, p.y, p.z);
    return { client, player, space, body: new Body(p.x, p.y, p.z) };
  });
  assert.ok(room(), 'both are in the city');
  await sleep(150);
  refused.length = 0;
  let t = now(), worst = 0, high = 0, turned = 0, yaw = T.pose(car, t).yaw;
  for (const r of riders) { const p = T.inWorld(T.pose(car, t), r === riders[0] ? -0.3 : 0.3, T.DECK + 0.02, 0.2); r.player.teleport(p.x, p.y, p.z); r.body.place(p.x, p.y, p.z); }
  await sleep(60);
  const end = now() + seconds * 1000;
  for (let k = 0; now() < end; k++) {
    const goal = now();
    if (goal - t > 400) t = goal - 16;
    while (t < goal) {
      t += 1000 / 60;
      for (const { body, space } of riders) { if (body.grounded) body.vx = body.vz = 0; body.vy = Math.max(-55, body.vy - 0.4); space.move(body, 1 / 60, { t }); T.meet(body, t); }
    }
    for (const { client, body } of riders) client.move(body.x, body.y, body.z, { vx: body.vx + body.baseX, vy: body.vy + body.baseY, vz: body.vz + body.baseZ, flags: body.grounded ? FLAGS.GROUND : 0 });
    const q = T.pose(car, t);
    turned += Math.abs(q.yaw - yaw); yaw = q.yaw;
    high = Math.max(high, q.y);
    for (const { body } of riders) { const p = T.inCar(q, body.x, body.y, body.z); assert.ok(T.aboard(p), `fell out after ${k} reports: ${JSON.stringify(p)}`); }
    if (k > 5) { const [a, b] = riders.map(r => r.player), d = Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z); worst = Math.max(worst, Math.abs(d - 0.6)); }
    await sleep(50);
  }
  assert.deepEqual(refused, [], 'the server pulled somebody back');
  assert.ok(worst < 0.5, `the two are ${worst} m further apart than in the car`);
  for (const { player, body } of riders) assert.ok(Math.hypot(player.x - body.x, player.y - body.y, player.z - body.z) < 1.5, 'the server lost somebody');
  assert.ok(turned > 0.3, 'the car did move');
  if (process.env.HUB_FULL_ROUND) assert.ok(turned > 6.2 && high > T.RAIL_Y + 10, `a full round: ${turned}, ${high}`);
});
