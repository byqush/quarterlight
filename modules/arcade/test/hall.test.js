// The hall: everything stands where a person can get at it, the broken cabinet can be mended and ridden once for a prize, and nobody does it from afar. Owner: W16.5.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { MARK, PROP, STATE, DOUBLES } from '../shared/ids.js';
import { GAMES, gameOf } from '../shared/games/index.js';
import { KEY } from '../shared/sim.js';
import { Tape } from '../shared/tape.js';
import { sizeOf } from '../shared/defs/cabinets.js';
import { MINE, PARTS, PUNCHED, REACH } from '../shared/defs/hall.js';
import { HIDDEN, WORDS } from '../server/hall/places.js';
import { STOPS } from '../server/hall/line.js';
import { server, sleep } from '../../../tools/testkit.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url)), START = 0.05;
const roomOf = (s, slug) => s.kernel.rooms.byWorld(s.kernel.worlds.bySlug(slug).id)[0];
const playerOf = (s, room, name) => room.players.get(s.kernel.users.byName(name).id);
const beside = (p, t, off = 1) => p.teleport(t.x + Math.sin(t.yaw) * off, t.y + START, t.z + Math.cos(t.yaw) * off);
const files = dir => fs.readdirSync(dir, { withFileTypes: true }).flatMap(e => (e.isDirectory() ? files(path.join(dir, e.name)) : [path.join(dir, e.name)]));

/** Takes all parts that are listed, standing beside each of them. */
async function collect(s, room, client, name, ids) {
  let last = null;
  for (const id of ids) {
    const prop = room.props.all(PROP.part).find(p => p.data.part === id);
    beside(playerOf(s, room, name), prop);
    last = await client.request('prop.use', { id: prop.id });
  }
  return last;
}

/**
 * Rides the whole line the way a careful person would, with the clock of the server set forward instead of waiting for it.
 * Answers the result that arrives at the end.
 */
async function ride(s, client, prop, asked) {
  const run = { ...asked, ...await client.request('arcade.start', { id: prop.id, run: asked.run }) };
  const tape = new Tape(gameOf(run.game), run.seed, run.opts), game = gameOf('tram'), realNow = s.kernel.now;
  let held = 0, ahead = 0;
  const done = client.next('arcade.result', null, 20000);
  s.kernel.now = () => realNow() + ahead;
  try {
    while (!tape.over) {
      const keys = [];
      for (let i = 0; i < 300 && !tape.over; i++) {
        const want = game.demo(tape.state, 0) ? KEY.A : 0;
        if (want !== held) { held = want; keys.push([tape.frame, held]); tape.push(0, tape.frame, held); }
        tape.step();
      }
      ahead += 5000;
      await client.request('arcade.keys', { id: prop.id, run: run.run, upto: tape.frame, keys });
    }
    return await done;
  } finally { s.kernel.now = realNow; }
}

test('nothing a browser can load tells where a part lies or what the line says', () => {
  const words = [...STOPS, ...Object.values(WORDS), ...HIDDEN.map(h => h.at.join(', ')), STOPS.map(x => x[0]).join('')];
  for (const dir of ['shared', 'client']) for (const file of files(path.join(HERE, '..', dir))) {
    const text = fs.readFileSync(file, 'utf8');
    for (const w of words) assert.ok(!text.includes(w), `${path.basename(file)} knows "${w}"`);
  }
  assert.equal(STOPS.length, 10);
  assert.ok(STOPS.every(x => x.length <= 16 && x === x.toUpperCase()));
  assert.deepEqual(HIDDEN.map(h => h.part).sort(), PARTS.map(p => p.id).sort());
  for (const w of Object.values(WORDS)) assert.ok(w.split(' ').length <= 8, w);
});

test('the hall: every game twice, room in front of every machine, all of it reachable on foot', async t => {
  const s = await server({ only: ['core', 'arcade'] });
  t.after(() => s.stop());
  const ann = await s.client({ name: 'Ann' });
  await ann.enter('tuppenny');
  const room = roomOf(s, 'tuppenny'), { world, voxels } = room, solid = (x, y, z) => voxels.solid(Math.floor(x), Math.floor(y), Math.floor(z));
  const machines = [...room.props.all(PROP.cabinet), ...room.props.all(PROP.double)];
  for (const g of GAMES) {
    const own = machines.filter(p => p.data.game === g.id);
    assert.equal(own.length, 2, g.id);
    for (const p of own) assert.equal(p.type, DOUBLES.includes(g.id) ? PROP.double : PROP.cabinet);
  }
  for (const [type, n] of [[PROP.counter, 1], [PROP.broken, 1], [PROP.part, 3], [PROP.table, 3]]) assert.equal(room.props.all(type).length, n, type);
  const door = room.props.all(PROP.exit);
  assert.equal(door.length, 1); assert.equal(door[0].by, 'arcade');
  assert.ok(!Object.keys(ann.world?.marks ?? {}).some(m => m.startsWith('_')), 'hidden marks stay here');

  // A body walks the floor in steps of a quarter metre: up at most a step, down any drop that is not a fall.
  const [sx, sy, sz] = world.spawn, Q = 4, things = room.props.all(), blocked = (x, y, z) => things.some(p => {
    const def = s.kernel.reg.props.get(p.type), list = def.colliders === 'none' ? [] : Array.isArray(def.colliders) ? def.colliders : [{ c: [0, def.size[1] / 2, 0], h: def.size.map(v => v / 2) }];
    const c = Math.cos(p.yaw), n = Math.sin(p.yaw), dx = (x - p.x) / p.scale, dz = (z - p.z) / p.scale, lx = dx * c - dz * n, lz = dx * n + dz * c;
    return list.some(b => Math.abs(lx - b.c[0]) < b.h[0] + 0.28 && Math.abs(lz - b.c[2]) < b.h[2] + 0.28 && y - p.y < (b.c[1] + b.h[1]) * p.scale - 0.05 && y + 1.8 - p.y > (b.c[1] - b.h[1]) * p.scale);
  });
  const solidAt = (x, y, z) => voxels.raycast([x, y + 0.01, z], [0, 1, 0], 1.75) !== null;
  const groundAt = (x, y, z) => { const hit = voxels.raycast([x, y + 1.05, z], [0, -1, 0], 2.7); return hit && hit.t > 0 ? y + 1.05 - hit.t : null; };
  const seen = new Map(), queue = [[Math.round(sx * Q), sy, Math.round(sz * Q)]], keyOf = (x, y, z) => `${x},${Math.round(y)},${z}`;
  while (queue.length) {
    const [qx, y, qz] = queue.pop(), key = keyOf(qx, y, qz);
    if (seen.has(key)) continue;
    seen.set(key, y);
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const x = (qx + dx) / Q, z = (qz + dz) / Q, g = groundAt(x, y, z);
      if (g === null || g - y > 1.02 || solidAt(x, g, z) || blocked(x, g, z)) continue;
      let wide = true;
      for (const [ox, oz] of [[0.27, 0], [-0.27, 0], [0, 0.27], [0, -0.27]]) if (voxels.raycast([x, g + 1.03, z], [Math.sign(ox), 0, Math.sign(oz)], 0.27)) wide = false;
      if (wide) queue.push([qx + dx, g, qz + dz]);
    }
  }
  const reached = (x, y, z, r) => { for (const [key, h] of seen) { const [a, , b] = key.split(',').map(Number); if (Math.hypot(a / Q - x, b / Q - z) <= r && Math.abs(h - y) < 0.7) return true; } return false; };
  for (const p of machines) {
    for (const [x, z] of sizeOf(p.type).stand) {
      const c = Math.cos(p.yaw), n = Math.sin(p.yaw);
      assert.ok(reached(p.x + x * c + z * n, p.y, p.z + z * c - x * n, 0.3), `nobody can stand at ${p.data.game}`);
    }
    assert.ok(reached(p.x - Math.sin(p.yaw) * 1.3, p.y, p.z - Math.cos(p.yaw) * 1.3, 0.5), `nobody can walk behind ${p.data.game}`);
  }
  for (const p of [...room.props.all(PROP.counter), ...room.props.all(PROP.broken), door[0]]) assert.ok(reached(p.x + Math.sin(p.yaw) * 1.5, p.y, p.z + Math.cos(p.yaw) * 1.5, 0.5), p.type);
  for (const p of room.props.all(PROP.part)) assert.ok(reached(p.x, p.y, p.z, REACH.part - 0.8), `nobody comes near the ${p.data.part}`);
  for (const x of [36, 60]) assert.ok(reached(x, 13, 50, 1), 'the gallery is reachable on foot');
});

test('in the city three machines stand on the pavement, and a door of our own', async t => {
  const s = await server({ only: ['core', 'arcade'] });
  t.after(() => s.stop());
  const ann = await s.client({ name: 'Ann' });
  await ann.enter('overglass');
  const room = roomOf(s, 'overglass'), front = room.props.all(PROP.cabinet).filter(p => p.by === 'arcade'), door = room.props.all('core:portal').find(p => p.data.world === 'tuppenny');
  assert.equal(front.length, 3); assert.equal(new Set(front.map(p => p.data.game)).size, 3);
  assert.equal(door.by, 'arcade');
});

test('after a restart the same machines stand there, and the house still knows what was played', { timeout: 60000 }, async () => {
  const data = fs.mkdtempSync(path.join(os.tmpdir(), 'ql-hall-')), things = s => ['tuppenny', 'overglass'].map(slug => roomOf(s, slug).props.all().filter(p => p.by === 'arcade').map(p => [p.id, p.type, p.x, p.z]));
  const start = async () => { const s = await server({ only: ['core', 'arcade'], data }), ann = await s.client({ name: 'Ann', password: 'lanterns at noon' }); await ann.enter('overglass'); await ann.enter('tuppenny'); return { s, ann }; };
  let { s, ann } = await start();
  try {
    const before = things(s), room = roomOf(s, 'tuppenny'), machine = room.props.all(PROP.cabinet).find(p => p.data.game === 'tram'), { id } = machine;
    assert.ok(before[0].length > 20 && before[1].length === 4);
    beside(playerOf(s, room, 'Ann'), machine);
    const asked = await ann.request('arcade.play', { id }), run = { ...asked, ...await ann.request('arcade.start', { id, run: asked.run }) }, tape = new Tape(gameOf(run.game), run.seed, run.opts), keys = [], realNow = s.kernel.now;
    assert.equal((await ann.request('arcade.watch', { id, run: run.run })).run, run.run, 'it is going on');
    for (let held = 0; !(tape.state.score > 0) && tape.frame < 3000;) {
      const want = gameOf('tram').demo(tape.state, 0) ? KEY.A : 0;
      if (want !== held) { held = want; keys.push([tape.frame, held]); tape.push(0, tape.frame, held); }
      tape.step();
    }
    const { score } = tape.state, over = ann.next('arcade.result');
    s.kernel.now = () => realNow() + tape.frame * 1000 / 60;               // instead of playing for so long
    try { await ann.request('arcade.keys', { id, run: run.run, upto: tape.frame, keys }); } finally { s.kernel.now = realNow; }
    await ann.request('arcade.leave', { id });
    assert.equal((await over).score, score);
    await s.stop();
    ({ s, ann } = await start());
    assert.deepEqual(things(s), before, 'whoever stood at a machine still stands at it');
    assert.deepEqual(await ann.request('arcade.watch', { id, run: run.run }), { run: 0, was: { score } });
    assert.deepEqual(await ann.request('arcade.watch', { id, run: run.run + 1 }), { run: 0, was: null }, 'nobody has heard of that one');
    const bob = await s.client({ name: 'Bob' });
    await bob.enter('tuppenny');
    assert.equal((await bob.request('arcade.watch', { id, run: run.run })).was, null, 'only whoever has played it is told');
  } finally { await s.stop(); fs.rmSync(data, { recursive: true, force: true, maxRetries: 5 }); }
});

test('parts are found one by one, near by only, and kept', async t => {
  const s = await server({ only: ['core', 'arcade'] });
  t.after(() => s.stop());
  const ann = await s.client({ name: 'Ann' });
  await ann.enter('tuppenny');
  const room = roomOf(s, 'tuppenny'), fuse = room.props.all(PROP.part).find(p => p.data.part === 'fuse'), machine = room.props.all(PROP.broken)[0], me = playerOf(s, room, 'Ann');
  await assert.rejects(ann.request('prop.use', { id: fuse.id }), /far|closer/i);
  await assert.rejects(ann.request('prop.use', { id: machine.id }), /far|closer/i);
  me.teleport(fuse.x + REACH.part + 0.4, fuse.y, fuse.z);
  await assert.rejects(ann.request('prop.use', { id: fuse.id }), /closer/i);
  assert.deepEqual((await ann.request(MINE, {})).parts, []);
  const first = await collect(s, room, ann, 'Ann', ['fuse']);
  assert.deepEqual(first.parts, ['fuse']); assert.equal(first.left, 2);
  await assert.rejects(ann.request('prop.use', { id: fuse.id }), /already/);
  assert.ok(room.props.get(fuse.id), 'the next person finds it as well');
  beside(me, machine);
  const inside = await ann.request('prop.use', { id: machine.id });
  assert.equal(inside.way, 'lacks');
  assert.deepEqual(inside.slots.map(x => x.have), [true, false, false]);
  assert.ok(inside.slots.every(x => x.words === WORDS[x.id]));
  await assert.rejects(ann.request('arcade.play', { id: machine.id }), /Two parts are missing/);
  assert.equal(room.state.get(STATE.broken), undefined);
});

test('alone: mended, ridden to the end, paid once, and still so after a restart', async t => {
  const data = path.join(HERE, '..', '..', '..', '.tmp', 'w16-5', `restart-${process.pid}`);
  t.after(() => fs.rmSync(data, { recursive: true, force: true }));
  let s = await server({ only: ['core', 'arcade', 'economy'], data });
  try {
    const ann = await s.client({ name: 'Ann' });
    await ann.enter('tuppenny');
    let room = roomOf(s, 'tuppenny'), machine = room.props.all(PROP.broken)[0];
    const id = s.kernel.users.byName('Ann').id;
    await collect(s, room, ann, 'Ann', ['lever', 'fuse', 'belt']);
    beside(playerOf(s, room, 'Ann'), machine);
    await assert.rejects(ann.request('arcade.play', { id: machine.id }), /Open it first/);
    assert.equal((await ann.request('prop.use', { id: machine.id })).way, 'mended');
    assert.equal(room.state.get(STATE.broken).by, 'Ann');

    // Somebody who gets up half way has lost nothing and won nothing.
    const short = await ann.request('arcade.play', { id: machine.id }), early = ann.next('arcade.result');
    assert.equal(short.opts.line, 0); assert.deepEqual(short.opts.names, STOPS);
    await ann.request('arcade.start', { id: machine.id, run: short.run });
    await ann.request('arcade.keys', { id: machine.id, run: short.run, upto: 1, keys: [] });
    await ann.request('arcade.leave', { id: machine.id });
    assert.match((await early).why, /waits/);
    assert.equal(s.kernel.inventory.count(id, PUNCHED), 0);

    const coins = s.kernel.wallet.balance(id), end = await ride(s, ann, machine, await ann.request('arcade.play', { id: machine.id }));
    assert.equal(end.first, true); assert.deepEqual(end.stops, STOPS); assert.equal(end.counted, false);
    assert.equal(s.kernel.inventory.count(id, PUNCHED), 1);
    assert.equal(s.kernel.wallet.balance(id), coins + 40);
    assert.equal(s.kernel.scores.top('arcade:tram').length, 0, 'Line 0 is on no table');
    const again = await ride(s, ann, machine, await ann.request('arcade.play', { id: machine.id }));
    assert.equal(again.first, false);
    assert.equal(s.kernel.inventory.count(id, PUNCHED), 1); assert.equal(s.kernel.wallet.balance(id), coins + 40);

    const { cookie } = ann;
    await s.stop();
    s = await server({ only: ['core', 'arcade', 'economy'], data });
    const back = await s.client({ name: 'Ann', cookie });
    await back.enter('tuppenny');
    assert.deepEqual(await back.request(MINE, {}), { parts: ['lever', 'fuse', 'belt'], mended: true, rode: true });
    room = roomOf(s, 'tuppenny'); machine = room.props.all(PROP.broken)[0];
    assert.equal(room.state.get(STATE.broken), undefined, 'it sleeps until somebody comes');
    beside(playerOf(s, room, 'Ann'), machine);
    assert.equal((await back.request('arcade.play', { id: machine.id })).way, 'play');
    assert.equal(s.kernel.inventory.count(id, PUNCHED), 1);
  } finally { await s.stop(); }
});

test('with friends: what they carry counts together, and whoever stands there may ride', async t => {
  const s = await server({ only: ['core', 'arcade'] });
  t.after(() => s.stop());
  const [ann, bob, cy] = [await s.client({ name: 'Ann' }), await s.client({ name: 'Bob' }), await s.client({ name: 'Cy' })];
  for (const c of [ann, bob, cy]) await c.enter('tuppenny');
  const room = roomOf(s, 'tuppenny'), machine = room.props.all(PROP.broken)[0];
  await collect(s, room, ann, 'Ann', ['fuse', 'belt']); await collect(s, room, bob, 'Bob', ['lever']);
  beside(playerOf(s, room, 'Ann'), machine);
  assert.equal((await ann.request('prop.use', { id: machine.id })).way, 'lacks', 'Bob is still far away');
  playerOf(s, room, 'Bob').teleport(machine.x + 2, machine.y + START, machine.z + 1.5);
  const words = bob.next('notice');
  const both = await ann.request('prop.use', { id: machine.id });
  assert.equal(both.way, 'mended'); assert.deepEqual(both.with, ['Bob']);
  assert.match((await words).text, /Ann and you/);
  assert.equal(room.state.get(STATE.broken).by, 'Ann and Bob');
  assert.equal((await bob.request(MINE, {})).mended, true); assert.equal((await cy.request(MINE, {})).mended, false);
  beside(playerOf(s, room, 'Cy'), machine);
  const run = await cy.request('arcade.play', { id: machine.id });
  assert.equal(run.way, 'play'); assert.equal(run.game, 'tram');
  const end = await ride(s, cy, machine, run);
  assert.equal(end.first, true);
  await sleep(50);
  assert.equal(s.kernel.inventory.count(s.kernel.users.byName('Cy').id, PUNCHED), 1);
  assert.ok((room.world.marks[`_${MARK.part}`] ?? []).length === 3);
});
