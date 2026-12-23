// W11.5: every artifact used through the real message, what it does on the server, how long it rests, and that nothing of it is left behind.
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { server, sleep } from '../../../tools/testkit.mjs';
import { BODY, FLAGS } from '../../../shared/constants.js';
import { Body, Colliders, Space } from '../../../shared/physics.js';
import { createModes } from '../../../client/kernel/player-modes.js';
import { ARTIFACTS, DAWN, LAMPS, galeBox, moonBox } from '../shared/artifacts.js';
import { beside, standing } from '../server/powers.js';

let s, k, eco, ann, bob, cat, world, room, floor;
const original = Object.fromEntries(ARTIFACTS.map(a => [a.id.slice(8), { ...a.data }]));
const id = c => c.me.id, body = c => k.rooms.playerOf(id(c)), zones = () => [...room.colliders.zones.keys()];
const refused = () => Object.entries(k.metrics._snapshot().counters ?? {}).filter(([name]) => name.startsWith('move.refused')).reduce((n, [, v]) => n + v, 0);

/** Every use gets a fresh piece, so that waiting times of one test do not hold up the next one. */
const piece = (c, name) => eco.give(id(c), `economy:${name}`, 1, { how: 'made for the test' });
/** Shortens how long an effect lasts, not how it ends. */
function last(name, ms) { k.reg.items.get(`economy:${name}`).data.ms = ms; }
let free = 0;
/** The message a browser sends, no faster than the server allows. */
async function ask(c, data) {
  const wait = free - Date.now();
  free = Math.max(Date.now(), free) + 440;
  if (wait > 0) await sleep(wait);
  return c.request('economy.use', data);
}
async function use(c, name, more = {}, stack = piece(c, name)) {
  const answer = await ask(c, { stack: stack.id, ...more });
  const seen = await bob.next('economy.used', u => u.id === answer.use);
  return { ...answer, stack, seen };
}
const ended = (useId, c = bob) => c.next('economy.ended', e => e.id === useId, 3000);
async function rests(name, used) {
  assert.equal(used.wait, original[name].wait);
  await assert.rejects(ask(ann, { stack: used.stack.id }), /needs \d+ more seconds/);
}
/** Puts somebody on the floor of the studio, looking along -Z. */
const put = (c, dx = 0, dz = 0, yaw = 0) => body(c).teleport(floor.x + dx, floor.y, floor.z + dz, yaw);

before(async () => {
  s = await server({ only: ['core', 'economy'] });
  k = s.kernel; eco = k.use('economy');
  [ann, bob] = [await s.client({ name: 'Ann', password: 'lanterns at noon' }), await s.client({ name: 'Bob' })];
  world = await k.worlds.create({ name: 'Test Floor', template: 'core:studio', ownerId: id(ann), visibility: 'public', rules: { build: 'owner' } });
  await ann.enter(world.id);
  await bob.enter(world.id);
  room = k.rooms.ofUser(id(ann));
  const [x, y, z] = world.spawn;
  floor = { x, y: Math.floor(y), z };
});
after(() => s?.stop());

test('the coin falls on the server, the same for everybody, and both sides come up', async () => {
  put(ann); put(bob, 3, 2);
  last('twice-struck-coin', 700);
  const first = await use(ann, 'twice-struck-coin');
  await rests('twice-struck-coin', first);
  const { x, y, z, side } = first.seen.data;
  assert.ok(['heads', 'tails'].includes(side));
  assert.ok(Math.abs(y - floor.y) < 0.1 && Math.hypot(x - floor.x, z - floor.z) > 1.5);
  assert.deepEqual((await ann.next('economy.used', u => u.id === first.use)).data, first.seen.data);
  const sides = new Set([side]);
  for (let i = 0; i < 24 && sides.size < 2; i++) sides.add((await use(ann, 'twice-struck-coin')).seen.data.side);
  assert.equal(sides.size, 2);
});

test('the match leaves lamps along the steps, at most forty, and they go out', async () => {
  put(ann, 0, 6);
  last('lamplighters-match', 2600);
  const lit = await use(ann, 'lamplighters-match'), { key } = lit.seen.data;
  await rests('lamplighters-match', lit);
  const p = body(ann);
  p.flags |= FLAGS.GROUND;
  await sleep(300);
  assert.equal(room.state.get(key).length, 1);
  for (let i = 1; i <= 4; i++) { p.teleport(floor.x, floor.y, floor.z + 6 - i * 2.6); p.flags |= FLAGS.GROUND; await sleep(230); }
  const lamps = room.state.get(key);
  assert.equal(lamps.length, 5);
  for (const [x, y, z] of lamps) { assert.ok(Math.abs(x - floor.x) < 1, `beside the steps, not at ${x}`); assert.ok(Math.abs(y - floor.y) < 0.6); assert.ok(z <= floor.z + 6.1); }
  assert.ok(LAMPS.most <= 40);
  const cy = await s.client({ name: 'Cy' });                               // comes late and is told at once
  assert.equal((await cy.enter(world.id)).state[key].length, 5);
  assert.equal((await cy.next('economy.going')).list[0].id, lit.use);
  await cy.close();
  await sleep(1700);
  assert.equal(room.state.get(key), undefined);
});

test('wind and moon are the same box on both sides, and go away again', async () => {
  put(ann);
  last('borrowed-gale', 500); last('pocket-moon', 500);
  const gale = await use(ann, 'borrowed-gale'), moon = await use(ann, 'pocket-moon');
  await rests('borrowed-gale', gale); await rests('pocket-moon', moon);
  const q = {};
  const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} is not ${b}`);
  room.colliders.zoneAt(floor.x, floor.y + 1, floor.z, q);
  near(q.y, galeBox(gale.seen.data).props.push[1]);
  near(q.gravity, moonBox(moon.seen.data).props.gravity);
  assert.equal(zones().length, 2);
  await sleep(3400);                                                       // the end and the time of grace
  assert.deepEqual(zones(), []);
});

test('the wind refuses a low room', async () => {
  const cell = room.voxels.get(Math.floor(floor.x), Math.floor(floor.y) - 1, Math.floor(floor.z)), roof = [];
  for (let x = -2; x <= 2; x++) for (let z = -2; z <= 2; z++) roof.push(Math.floor(floor.x) + x, Math.floor(floor.y) + 3, Math.floor(floor.z) + z, cell);
  put(ann);
  room.edit(roof, { save: false });
  await assert.rejects(use(ann, 'borrowed-gale'), /open sky/);
  room.edit(roof.map((v, i) => (i % 4 === 3 ? 0 : v)), { save: false });
  assert.deepEqual(zones(), []);
});

test('weather, dusk and understudy last, reach late guests, and end with their owner', async () => {
  put(ann, 2, 2, 1);
  for (const name of ['private-weather', 'long-dusk', 'understudy']) last(name, original[name].ms);
  const used = [];
  for (const name of ['private-weather', 'long-dusk', 'understudy']) { const u = await use(ann, name); await rests(name, u); assert.equal(u.seen.ms, original[name].ms); used.push(u); }
  const copy = used[2].seen.data;
  assert.equal(copy.name, 'Ann');
  assert.ok(Math.abs(copy.y - standing(room, copy.x, floor.y, copy.z)) < 0.02, 'stands on the ground, which may be the plate of the spawn');
  assert.ok(Math.hypot(copy.x - body(ann).x, copy.z - body(ann).z) > 1, 'beside the owner');
  await bob.enter('overglass');
  bob.clear();
  await bob.enter(world.id);
  const { list } = await bob.next('economy.going');
  assert.deepEqual(list.map(u => u.id).sort(), used.map(u => u.use).sort());
  await ann.enter('overglass');
  await Promise.all(used.map(u => ended(u.use)));
  await ann.enter(world.id);
});

test('an ovation needs somebody else who is here, and stops when they go', async () => {
  put(ann); put(bob, 0, -4);
  last('ovation', 5000);
  await assert.rejects(use(ann, 'ovation'), /Look at somebody/);
  await assert.rejects(use(ann, 'ovation', { target: id(ann) }), /Not yourself/);
  put(bob, 0, -4);
  body(bob).teleport(floor.x + 60, floor.y, floor.z);
  await assert.rejects(use(ann, 'ovation', { target: id(bob) }), /too far/);
  put(bob, 0, -4);
  const ovation = await use(ann, 'ovation', { target: id(bob) });
  await rests('ovation', ovation);
  assert.deepEqual(ovation.seen.data, { target: id(bob), name: 'Bob' });
  await assert.rejects(use(ann, 'ovation', { target: id(bob) }), /already/);
  await bob.enter('overglass');
  await ended(ovation.use, ann);
  await bob.enter(world.id);
});

test('the crank turns back only its owner, along the own steps, never into a wall and never across worlds', async () => {
  await ann.enter('overglass');
  await ann.enter(world.id);
  put(ann); put(bob, 3, 0);
  await assert.rejects(use(ann, 'rewind-crank'), /standing here all along/);
  const p = body(ann), cell = room.voxels.get(Math.floor(floor.x), Math.floor(floor.y) - 1, Math.floor(floor.z));
  await sleep(1100);
  p.teleport(floor.x, floor.y, floor.z - 5);
  await sleep(1100);
  p.teleport(floor.x, floor.y, floor.z - 10);
  const wall = [0, 1, 2].flatMap(up => [Math.floor(floor.x), Math.floor(floor.y) + up, Math.floor(floor.z), cell, Math.floor(floor.x) - 1, Math.floor(floor.y) + up, Math.floor(floor.z), cell,
    Math.floor(floor.x), Math.floor(floor.y) + up, Math.floor(floor.z) - 1, cell, Math.floor(floor.x) - 1, Math.floor(floor.y) + up, Math.floor(floor.z) - 1, cell]);
  room.edit(wall, { save: false });                                        // somebody has built where the way began
  const other = { x: body(bob).x, z: body(bob).z }, back = await use(ann, 'rewind-crank');
  await rests('rewind-crank', back);
  assert.ok(Math.abs(p.z - (floor.z - 5)) < 0.01, `stands at ${p.z - floor.z}`);
  assert.ok(room.space.fits(p.x, p.y + 0.01, p.z));
  assert.deepEqual({ x: body(bob).x, z: body(bob).z }, other);
  assert.equal(back.seen.data.path.at(-1)[2], Math.round((floor.z - 10) * 100) / 100);
  room.edit(wall.map((v, i) => (i % 4 === 3 ? 0 : v)), { save: false });
});

test('the bell moves only those who come', async () => {
  put(ann, 0, -8); put(bob, 0, 8);
  last('bell-of-here', 1500);
  const bell = await use(ann, 'bell-of-here'), at = { x: body(bob).x, z: body(bob).z };
  await rests('bell-of-here', bell);
  await assert.rejects(ann.request('economy.follow', { use: bell.use }), /one who rang/);
  await sleep(200);
  assert.deepEqual({ x: body(bob).x, z: body(bob).z }, at);
  await bob.request('economy.follow', { use: bell.use });
  const p = body(bob), d = Math.hypot(p.x - bell.seen.data.x, p.z - bell.seen.data.z);
  assert.ok(d > 1 && d < 4, `${d} m from the bell`);
  assert.ok(room.space.fits(p.x, p.y + 0.01, p.z));
  await sleep(1500);
  await assert.rejects(bob.request('economy.follow', { use: bell.use }), /stopped ringing/);
  assert.ok(beside(room, bell.seen.data));
});

test('the paper door leads only to own worlds and folds up again', async () => {
  const home = await k.worlds.create({ name: 'Ann at Home', template: 'core:void', ownerId: id(ann), visibility: 'public' }), his = await k.worlds.create({ name: 'Bob at Home', template: 'core:void', ownerId: id(bob), visibility: 'public' });
  put(ann); put(bob, 3, 3);
  last('paper-door', 900);
  assert.deepEqual((await ann.http('GET', '/api/economy/homes')).worlds.map(w => w.name), ['Ann at Home', 'Test Floor']);
  await assert.rejects(use(ann, 'paper-door'), /one of your own/);
  await assert.rejects(use(ann, 'paper-door', { pick: his.id }), /one of your own/);
  await assert.rejects(use(ann, 'paper-door', { pick: world.id }), /already there/);
  const door = await use(ann, 'paper-door', { pick: home.id }), prop = room.props.get(door.seen.data.prop);
  await rests('paper-door', door);
  assert.equal(prop.data.world, home.id);
  assert.ok(!room.props.saved().some(p => p.id === prop.id));
  body(bob).teleport(prop.x + Math.sin(prop.yaw) * 1.5, floor.y, prop.z + Math.cos(prop.yaw) * 1.5);
  assert.equal((await bob.request('prop.use', { id: prop.id })).world, home.id);
  await sleep(1000);
  assert.equal(room.props.get(prop.id), null);

  last('paper-door', 5000);
  const second = (await use(ann, 'paper-door', { pick: home.id })).seen.data.prop;
  await ann.enter(home.id);                                                // through the own door: it stays open for the others
  await sleep(200);
  assert.ok(room.props.get(second));
  await ann.enter(world.id);
  put(ann, 9, 9, 2);                                                       // the second door still stands where the first one was
  const third = await use(ann, 'paper-door', { pick: home.id });
  await ann.enter('overglass');
  await ended(third.use);
  assert.equal(room.props.get(third.seen.data.prop), null);
  await ann.enter(world.id);
});

/** The body of a browser in Node: the real physics and the real movement modes, reported like a browser does. */
function walker(c, zone) {
  const b = new Body(floor.x, floor.y, floor.z), colliders = new Colliders(), space = new Space(room.voxels, colliders), around = { level: 0, liquid: 0, climb: 0 }, q = {};
  const keys = { held: new Set(), tapped: new Set(), move: { x: 0, z: 0 } }, feel = new Proxy({}, { get: () => () => {} });
  const input = { move: keys.move, held: x => keys.held.has(x), pressed: x => keys.tapped.has(x) };
  colliders.zone('test', zone.box, zone.props);
  const p = { body: b, space, around, here: { gravity: 24, speed: 1, jump: 1 }, wish: { x: 0, z: 0, length: 0, ahead: 0 }, clock: 0, slip: 0, yaw: 0, pitch: 0, mode: 'walk', feel, can: () => true,
    move(dt, o) { space.move(b, dt, { t: k.now(), step: 1.02, snap: 1.02, ...o }); } };
  const { modes } = createModes(p);
  p.setMode = name => { if (modes[name] !== modes[p.mode]) { modes[p.mode].exit?.(p); p.mode = name; modes[name].enter?.(p); } else p.mode = name; };
  p.toggleFly = () => {};
  let step = 0;
  return {
    b, p, keys,
    place(x, y, z) { b.place(x, y, z); body(c).teleport(x, y, z); },
    /** Lives for so many seconds, in real time. think(t) presses keys. */
    async live(seconds, think) {
      const t0 = performance.now();
      for (let n = 0; n < seconds * 60; n++) {
        think?.(n / 60);
        colliders.zoneAt(b.x, b.y + 0.9, b.z, q);
        p.here.gravity = q.gravity ?? 24;
        p.clock += 1 / 60;
        space.sense(b, around);
        if (q.y > p.here.gravity * 0.2 && b.grounded) b.leaveGround();
        b.vx += q.x / 60; b.vy += q.y / 60; b.vz += q.z / 60;
        if (q.drag) { const f = Math.exp(-q.drag / 60); b.vx *= f; b.vy *= f; b.vz *= f; }
        modes[p.mode].step(p, input, 1 / 60);
        keys.tapped.clear();
        if (step++ % 3 === 0) c.move(b.x, b.y, b.z, { mode: p.mode, vx: b.vx, vy: b.vy, vz: b.vz, flags: b.grounded ? FLAGS.GROUND : 0 });
        const early = t0 + n * 1000 / 60 - performance.now();
        if (early > 4) await sleep(early);
      }
    },
  };
}

test('low gravity and wind never correct a body that moves by the real physics', async () => {
  cat = await s.client({ name: 'Cat' });
  await cat.enter(world.id);
  put(ann, 0, -4); put(bob, 5, 8);
  last('pocket-moon', 14000); last('borrowed-gale', 9000);
  const moon = await use(ann, 'pocket-moon'), before = refused(), m = moon.seen.data;
  const w = walker(cat, moonBox(m));
  // from outside at full speed, jumping at the edge, then long leaps in every direction and out again
  w.place(m.x, floor.y, m.z + 12.5);
  let high = 0;
  await sleep(150);
  await w.live(11, t => {
    w.keys.move.z = t < 1.6 ? -1 : t < 7.5 ? Math.sign(m.z - w.b.z) * 0.3 : 1; w.keys.held.add('sprint');
    if (t > 0.3) { w.keys.held.add('jump'); if (w.b.grounded) w.keys.tapped.add('jump'); }
    high = Math.max(high, w.b.y - floor.y);
  });
  assert.ok(high > 8, `leapt only ${high.toFixed(1)} m`);
  assert.equal(refused(), before, 'the moon caused corrections');

  put(ann, 0, 0);
  const g = (await use(ann, 'borrowed-gale')).seen.data, v = walker(cat, galeBox(g));
  v.place(g.x, floor.y, g.z + 4);
  await sleep(150);
  high = 0;
  await v.live(6.5, t => { v.keys.move.z = t < 4.5 ? Math.max(-1, Math.min(1, (g.z - v.b.z) * 0.6 - v.b.vz * 0.25)) : 1; high = Math.max(high, v.b.y - floor.y); });
  assert.ok(high > 9, `lifted only ${high.toFixed(1)} m`);
  assert.equal(refused(), before, 'the wind caused corrections');
  assert.ok(Math.hypot(body(cat).x - v.b.x, body(cat).z - v.b.z) < BODY.sprint * 0.3);
});

test('the history names every owner, and unknown pieces are refused politely', async () => {
  const stack = piece(ann, 'pocket-moon'), { no } = stack.meta;
  eco.handOver(id(ann), id(bob), [{ stack: stack.id, qty: 1 }], 'given');
  const past = await bob.request('economy.history', { item: stack.item, no });
  assert.deepEqual(past.owners.map(o => [o.name, o.how]), [['Ann', 'made for the test'], ['Bob', 'given']]);
  assert.equal(past.spent, null);
  assert.ok(past.made <= past.owners[0].at);
  await assert.rejects(bob.request('economy.history', { item: stack.item, no: 999 }), /No such piece/);
  await assert.rejects(bob.request('economy.history', { item: 'economy:relay', no: 1 }), /No such piece/);
  await assert.rejects(bob.request('economy.history', { item: 'nobody:knows', no: 1 }), /No such piece/);
});

test('the second dawn rises once, for everybody online, and its history ends with who let it rise', async () => {
  await bob.enter('overglass');
  const stack = piece(ann, 'second-dawn');
  assert.equal(piece(ann, 'second-dawn'), null);
  await assert.rejects(ask(bob, { stack: stack.id }), /do not have/);
  await ask(ann, { stack: stack.id });
  for (const c of [ann, bob, cat]) assert.deepEqual(Object.values(await c.next('economy.dawn')).slice(0, 1), ['Ann']);
  assert.equal(k.inventory.count(id(ann), 'economy:second-dawn'), 0);
  await assert.rejects(ask(ann, { stack: stack.id }), /do not have/);
  const past = await bob.request('economy.history', { item: 'economy:second-dawn', no: 1 });
  assert.ok(past.spent);
  assert.deepEqual([past.owners.at(-1).name, past.owners.at(-1).how], ['Ann', DAWN.how]);
  assert.equal(eco.left('economy:second-dawn'), 0);
  assert.equal(piece(bob, 'second-dawn'), null);
  const late = await s.client({ name: 'Late' });
  await late.enter('overglass');
  assert.equal((await late.next('economy.dawn')).name, 'Ann');
});
