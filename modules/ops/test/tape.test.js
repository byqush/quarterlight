// The tape of a world: what it records, who may see it, and that running back restores everything exactly. Owner: W20.2.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { server, sleep } from '../../../tools/testkit.mjs';
import { createHand } from '../server/vault.js';
import { createTape, leastMissed } from '../server/tape.js';
import { MSG, SCHEMA, TAPE_MAP } from '../shared/ids.js';

let s, k, ann, bob, eve;
before(async () => {
  s = await server({ only: ['core', 'logic', 'ops'] });
  k = s.kernel;
  await s.client({ name: 'Host', password: 'the first one is admin' });
  [ann, bob, eve] = [await s.client({ name: 'Ann' }), await s.client({ name: 'Bob' }), await s.client({ name: 'Eve' })];
});
after(() => s?.stop());

const until = async (fn, what, ms = 8000) => { for (const end = Date.now() + ms; Date.now() < end; await sleep(25)) { const v = await fn(); if (v) return v; } assert.fail(`waited too long for ${what}`); };
/** Every block and thing of a world in one comparable piece, read from the open room. */
function picture(room) {
  const cells = new Map();
  for (let i = 0; i < room.voxels.count; i++) if (room.voxels.data[i]) cells.set(i, Buffer.from(room.voxels.data[i].slice().buffer).toString('base64'));
  return { cells: [...cells].sort((a, b) => a[0] - b[0]), props: room.props.all().map(p => structuredClone(p)).sort((a, b) => (a.id < b.id ? -1 : 1)) };
}
const make = (name, more = {}) => k.worlds.create({ name, template: 'core:void', ownerId: ann.me.id, visibility: 'public', rules: { build: 'editors' }, ...more });
const tower = (x, z, n, cell) => Array.from({ length: n }, (_, i) => [x, 40 + i, z, cell]).flat();
const close = async world => { for (const r of k.rooms.byWorld(world.id)) r.close(); await until(() => !k.rooms.byWorld(world.id).length, 'the room to close'); };
const tape = (who, world) => who.request(MSG.tape, { world: world.id });

test('it records by itself, runs back exactly, and running to "before" undoes it', async () => {
  const world = await make('Tape Town'), begin = { x: 60, y: 40, z: 60 };
  await ann.enter(world.id);
  k.worlds.setRole(world.id, bob.me.id, 'editor');
  await bob.enter(world.id);
  const empty = picture(k.rooms.byWorld(world.id)[0]);
  assert.deepEqual((await tape(ann, world)).moments, [], 'nothing was built yet, so there is nothing on the tape');

  // Ann builds, with two gadgets and a wire between them, and Bob helps.
  assert.ok((await ann.edit(tower(50, 50, 20, 1))).ok);
  assert.ok((await bob.edit(tower(52, 50, 9, 2))).ok);
  const button = (await ann.request('prop.place', { type: 'logic:button', ...begin })).prop, lamp = (await ann.request('prop.place', { type: 'logic:lamp', x: 64, y: 40, z: 60 })).prop;
  const ports = [k.reg.kind('gadgets').get('logic:button').outs[0].id, k.reg.kind('gadgets').get('logic:lamp').ins[0].id];
  await ann.request('logic.wire', { from: button.id, out: ports[0], to: lamp.id, in: ports[1] });
  assert.equal((await tape(ann, world)).recording, true);
  const first = picture(k.rooms.byWorld(world.id)[0]);
  assert.equal(first.props.find(p => p.id === button.id).data.wires[0].to, lamp.id);
  await close(world);
  const { moments, world: about } = await until(async () => { const t = await tape(ann, world); return t.moments.length === 3 && t; }, 'the first moments');
  assert.deepEqual(moments.map(m => [m.kind, m.guests.join()]), [['built', ''], ['built', 'Bob'], ['start', '']]);
  assert.deepEqual([moments[0].by.sort(), moments[1].by], [['Ann', 'Bob'], ['Ann']]);
  assert.deepEqual([moments[0].cells, moments[1].cells], [9, 20]);
  assert.equal(moments[0].things, 2);
  assert.deepEqual(about.size, world.size.map(n => n * 32));

  // Then a lot changes: blocks go and come, one gadget goes, one moves, a new thing arrives.
  await ann.enter(world.id); await bob.enter(world.id);
  const room = k.rooms.byWorld(world.id)[0];
  assert.deepEqual(picture(room), first, 'the world came back from the disk as it was');
  assert.ok((await ann.edit([...tower(50, 50, 20, 0), ...tower(10, 90, 50, 5)])).ok);
  await ann.request('prop.remove', { ids: [lamp.id] });
  await ann.request('prop.update', { id: button.id, patch: { x: 70, yaw: 1 } });
  await bob.request('prop.place', { type: 'core:neon', x: 30, y: 40, z: 30, data: { text: 'LATER' } });
  const second = picture(room);

  ann.clear(); bob.clear();
  const rewound = k.bus.next('ops:rewound');
  const [done, on, news] = await Promise.all([ann.request(MSG.rewind, { world: world.id, moment: moments[0].id }, 20000), bob.next(MSG.rewinding, d => d.on), rewound]);
  assert.deepEqual(picture(room), first, 'blocks, things, their ids and their wires are back');
  assert.deepEqual(done, { cells: 70, things: 3 });
  assert.equal(on.by, 'Ann'); assert.ok(on.ms > 0); assert.equal(on.at, moments[0].at);
  assert.equal((await bob.next(MSG.rewinding, d => !d.on)).ms, 0);
  assert.equal(news.moment, moments[0].id); assert.equal(news.userId, ann.me.id);
  assert.equal(room.data.logic.wires.size, 1, 'the wire is laid again');
  assert.equal(bob.cell(50, 45, 50), 1, 'Bob saw the blocks return');

  const now = await tape(ann, world);
  assert.equal(now.moments[0].kind, 'before');
  assert.deepEqual([now.run.state, now.run.moment, now.run.cells, now.run.things], ['done', moments[0].id, 70, 3], 'whoever lost the connection meanwhile can ask how it went');
  assert.deepEqual([now.moments[0].by, now.moments[1].by, now.moments[1].guests], [['Bob'], ['Ann'], ['Bob']]);
  assert.equal(now.recording, false, 'its own work is not recorded');
  await assert.rejects(ann.request(MSG.rewind, { world: world.id, moment: moments[0].id }, 20000), /already stands/);
  assert.equal((await tape(ann, world)).moments.length, now.moments.length, 'a run without a difference leaves nothing behind');

  await ann.request(MSG.rewind, { world: world.id, moment: now.moments[0].id }, 20000);
  assert.deepEqual(picture(room), second, 'running to "before" brings the later state back');

  // It also has to be true after everything was closed and read again, and for a world nobody is in.
  await close(world);
  await ann.enter('overglass'); await bob.enter('overglass');
  await ann.request(MSG.rewind, { world: world.id, moment: moments[2].id }, 20000);
  assert.ok(k.rooms.byWorld(world.id)[0].saved(), 'it is on the disk before anybody hears that it is done');
  await close(world);
  assert.deepEqual(picture(await k.rooms.open(world.id)), empty, 'back to the very beginning');
});

test('how a world began is not forgotten when it could not be written at first', async () => {
  const world = await make('Late Start'), { write } = process.stderr;
  await ann.enter(world.id);
  const room = k.rooms.byWorld(world.id)[0], empty = picture(room);
  process.stderr.write = () => true;                         // the errors are expected
  k.db.raw.exec('PRAGMA query_only = 1');
  try {
    assert.ok((await ann.edit(tower(50, 50, 20, 1))).ok);
    await sleep(300);
  } finally { k.db.raw.exec('PRAGMA query_only = 0'); process.stderr.write = write; }
  assert.equal((await tape(ann, world)).moments.length, 0);
  await until(() => room.saved(), 'the tower on the disk');
  await close(world);
  const { moments } = await until(async () => { const t = await tape(ann, world); return t.moments.length === 2 && t; }, 'both moments');
  assert.deepEqual(moments.map(m => m.kind), ['built', 'start']);
  await ann.enter(world.id);
  await ann.request(MSG.rewind, { world: world.id, moment: moments[1].id }, 20000);
  assert.deepEqual(picture(k.rooms.byWorld(world.id)[0]).cells, empty.cells);
  k.net._forgive(ann.me.id);                                 // she may run a tape back only so often in a minute, and the next tests do
});

test('the frame around what is different holds every changed column', async () => {
  const { whereDifferent } = await import('../client/rewind.js'), nx = 10, nz = 5, now = new Uint16Array(nx * nz * 2).fill(3), then = now.slice();
  assert.equal(whereDifferent(then, now, nx, nz), null);
  then[(1 * nx + 2) * 2] = 7;                    // another block at 2, 1
  then[(3 * nx + 4) * 2 + 1] = 9;                // another height at 4, 3
  const f = whereDifferent(then, now, nx, nz);
  assert.deepEqual([f.x * nx, f.z * nz, f.w * nx, f.d * nz].map(n => Math.round(n * 1000) / 1000), [2, 1, 3, 3]);
});

test('the map begins near what was built, in the shape of the land, and never outside of it', async () => {
  const { viewOf } = await import('../client/rewind.js'), all = { x: 0, z: 0, w: 256, d: 128 }, at = (x, z, w, d) => ({ x: x / 256, z: z / 128, w: w / 256, d: d / 128 });
  assert.deepEqual(viewOf([null, null], 256, 128), all, 'nothing was built');
  assert.deepEqual(viewOf([at(0, 0, 200, 20)], 256, 128), all, 'nearly everywhere');
  assert.deepEqual(viewOf([at(100, 60, 1, 1)], 256, 128), { x: 81, z: 51, w: 40, d: 20 }, 'one block is not blown up to a wall');
  assert.deepEqual(viewOf([at(250, 2, 4, 4)], 256, 128), { x: 216, z: 0, w: 40, d: 20 }, 'a corner of the land');
  const v = viewOf([at(40, 20, 30, 10), at(90, 30, 10, 20), null], 256, 128);
  assert.ok(v.x < 40 && v.z < 20 && v.x + v.w > 100 && v.z + v.d > 50, 'everything is inside, with some room');
  assert.equal(Math.round(v.w / v.d * 10), 20);
});

test('nobody builds while the tape runs, and nobody ends up inside a wall', async () => {
  const world = await make('Busy Corner');
  await ann.enter(world.id);
  k.worlds.setRole(world.id, bob.me.id, 'editor');
  await bob.enter(world.id);
  const room = k.rooms.byWorld(world.id)[0], block = [];
  for (let x = 40; x < 60; x++) for (let y = 40; y < 52; y++) for (let z = 40; z < 60; z++) block.push(x, y, z, 3);
  await ann.edit(block);
  await close(world);
  const { moments } = await until(async () => { const t = await tape(ann, world); return t.moments.length === 2 && t; }, 'the moment');
  await ann.enter(world.id); await bob.enter(world.id);
  const again = k.rooms.byWorld(world.id)[0], full = picture(again);
  await ann.edit(block.map((v, i) => (i % 4 === 3 ? 0 : v)));
  again.players.get(bob.me.id).teleport(50.5, 45, 50.5);
  const run = ann.request(MSG.rewind, { world: world.id, moment: moments[0].id }, 20000);
  await bob.next(MSG.rewinding, d => d.on);
  assert.equal((await bob.edit([5, 90, 5, 1])).ok, false);
  await assert.rejects(bob.request('prop.place', { type: 'core:neon', x: 5, y: 60, z: 5 }), /running back/);
  await assert.rejects(ann.request(MSG.rewind, { world: world.id, moment: moments[1].id }), /running already/);
  await run;
  assert.deepEqual(picture(again), full);
  assert.ok(again.players.get(bob.me.id).y >= 52, 'Bob stands on top');
  assert.ok((await bob.edit([5, 90, 5, 1])).ok, 'and builds again');
  assert.notEqual(room, again);
});

test('a world that closes in the middle keeps a usable "before"', async () => {
  const dan = await s.client({ name: 'Dan' }), world = await make('Power Cut', { ownerId: dan.me.id });       // his own six rewinds a minute
  await dan.enter(world.id);
  const block = [];
  for (let x = 40; x < 80; x++) for (let z = 40; z < 80; z++) for (let y = 40; y < 60; y++) block.push(x, y, z, 4);
  await dan.edit(block);
  const full = picture(k.rooms.byWorld(world.id)[0]);
  await close(world);
  const { moments } = await until(async () => { const t = await tape(dan, world); return t.moments.length === 2 && t; }, 'the moment');
  await dan.enter(world.id);
  const run = dan.request(MSG.rewind, { world: world.id, moment: moments[1].id }, 20000);
  run.catch(() => {});
  await dan.next(MSG.rewinding, d => d.on);
  await sleep(150);
  await close(world);
  await assert.rejects(run, /closed while its tape ran/);
  const half = await k.rooms.open(world.id), after = await tape(dan, world);
  assert.notDeepEqual(picture(half), full, 'it really stopped in the middle');
  assert.equal(after.moments[0].kind, 'before');
  await dan.request(MSG.rewind, { world: world.id, moment: after.moments[0].id }, 20000);
  assert.deepEqual(picture(half), full);
});

test('only whoever manages a world gets its tape, its map or a rewind', async () => {
  const world = await make('Private Matters', { visibility: 'public' });
  await ann.enter(world.id);
  await ann.edit(tower(20, 21, 12, 7));
  k.worlds.setRole(world.id, bob.me.id, 'editor');
  const { moments: [start] } = await until(async () => { const t = await tape(ann, world); return t.moments.length && t; }, 'the start');
  const map = (who, moment) => fetch(`${s.url}${TAPE_MAP}/${world.id}/${moment}`, { headers: who ? { cookie: who.cookie } : {} });
  for (const who of [bob, eve]) {
    await assert.rejects(tape(who, world), /Only the owner/);
    await assert.rejects(who.request(MSG.rewind, { world: world.id, moment: start.id }), /Only the owner/);
    assert.equal((await map(who, start.id)).status, 403);
    assert.equal((await map(who, 'now')).status, 403);
  }
  assert.equal((await map(null, start.id)).status, 401);
  await assert.rejects(ann.request(MSG.tape, { world: 'w_nothing' }), /Only the owner/);

  // The map: block and height of the highest block of every column.
  const columns = async moment => { const r = await map(ann, moment); assert.equal(r.status, 200); return new Uint16Array(await r.arrayBuffer()); };
  const [nx, , nz] = world.size.map(n => n * 32), at = (21 * nx + 20) * 2;
  await until(async () => (await columns('now'))[at] === 7, 'the tower to be saved');
  const now = await columns('now'), then = await columns(start.id);
  assert.equal(now.length, nx * nz * 2);
  assert.equal(now[at + 1], 51);
  assert.notEqual(then[at + 1], 51);
  assert.equal((await map(ann, 'mo_nothing')).status, 400);

  await k.worlds.remove(world.id);
  await until(() => !k.db.get('SELECT 1 FROM ops_moments WHERE world = ?', world.id) && !k.db.get('SELECT 1 FROM ops_moment_chunks WHERE moment = ?', start.id), 'the tape to go with its world');
});

test('a full tape folds moments into the next one, and what stays is still exact', async () => {
  const bare = await server({ only: ['core'] }), b = bare.kernel, hand = createHand(b.log);
  try {
    const o = { k: b, on: (name, { role = 'admin', rate = [100, 1] }, fn) => b.net.on(`ops.${name}`, { schema: SCHEMA[name], role, rate }, fn) };
    const t = createTape(o, hand, { every: 100, most: 6 }), cleo = await bare.client({ name: 'Cleo' });
    const world = await b.worlds.create({ name: 'Long Story', template: 'core:void', ownerId: cleo.me.id });
    await cleo.enter(world.id);
    const room = b.rooms.byWorld(world.id)[0], states = new Map();
    for (let i = 0; i < 9; i++) {
      await cleo.edit([...tower(30 + i, 30, 3 + i, 1 + i), 60, 60, 60, i + 1]);
      if (i % 3 === 0) await cleo.request('prop.place', { type: 'core:neon', x: 20 + i, y: 40, z: 20 });
      await until(() => !room.keeper.since, 'the disk');
      t.look();
      assert.equal(t.sessions.get(world.id).since, 0, 'the look began a new moment');
      await t.sessions.get(world.id).work;
      states.set(b.db.get('SELECT id FROM ops_moments WHERE world = ? ORDER BY seq DESC', world.id).id, picture(room));
    }
    const { moments } = await cleo.request(MSG.tape, { world: world.id });
    assert.equal(moments.length, 6);
    assert.equal(moments.at(-1).kind, 'start');
    assert.equal(moments.reduce((n, m) => n + m.cells, 0), Array.from({ length: 9 }, (_, i) => 4 + i).reduce((x, y) => x + y), 'nothing that was counted got lost');
    assert.equal(b.db.get('SELECT count(*) AS n FROM ops_moment_chunks WHERE moment NOT IN (SELECT id FROM ops_moments)').n, 0);
    // Every run puts a "before" on the tape, which folds another one away. So we look at what is still there each time.
    let looked = 0;
    for (const [id, state] of [...states].reverse().slice(1)) {
      if (!b.db.get('SELECT 1 FROM ops_moments WHERE id = ?', id)) continue;
      await t.rewind(cleo.me, world, id);
      assert.deepEqual(picture(room), state);
      looked++;
    }
    assert.ok(looked >= 2, `only ${looked} moments were compared`);
  } finally { await hand.close(); await bare.stop(); }
});

test('the moment that is missed least is the one that is crowded and old', () => {
  const at = list => list.map((v, i) => ({ id: `m${i}`, at: v }));
  assert.equal(leastMissed(at([0, 100, 101, 102, 5000, 9000, 9500]), 10000, 2), 2);
  assert.equal(leastMissed(at([0, 100, 101, 102, 5000, 9000, 9500]), 10000, 2, 'm2') === 2, false);
  assert.equal(leastMissed(at([0, 1]), 10, 1), -1);
  const two = at([0, 100, 200, 300, 5000, 9000, 9500]);
  assert.equal(leastMissed(two, 10000, 2), 1);
  two[1].guests = '["tom"]';
  assert.equal(leastMissed(two, 10000, 2), 2, 'the moment before somebody new stays longer than its neighbours');
});
