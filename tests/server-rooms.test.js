// Rooms, worlds, blocks, props and bodies: the real server with real sockets and a small module of its own.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { server, sleep } from '../tools/testkit.mjs';
import { SaveWatch } from '../server/kernel/room-save.js';
import { BODY, LIMITS, TICK_HZ } from '../shared/constants.js';
import { decodeEdits, encodeEdits, encodePState } from '../shared/protocol.js';
import { makeCell } from '../shared/cells.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
mkdirSync(join(ROOT, '.tmp'), { recursive: true });
const TMP = mkdtempSync(join(ROOT, '.tmp', 'server-rooms-'));
test.after(() => rmSync(TMP, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 }));

const GROUND = 8;                        // feet stand at this height in the test worlds
const SPAWN = [64, GROUND, 64];

const files = {
  'module.json': JSON.stringify({ id: 'kit', title: 'Kit' }),
  'shared/index.js': `
    export default function (reg) {
      reg.props.addAll([
        { id: 'kit:lamp', title: 'Lamp', category: 'Test', size: [1, 3, 1], data: { color: '#ffffff', on: true }, schema: { color: 'color', on: 'bool' } },
        { id: 'kit:button', title: 'Button', category: 'Test', size: [1, 1, 1], use: 'Press', range: 3, data: { presses: 0 } },
        { id: 'kit:picky', title: 'Picky', category: 'Test', size: [1, 1, 1] },
        { id: 'kit:secret', title: 'Secret', category: 'Test', size: [1, 1, 1], hidden: true },
      ]);
    }`,
  'server/worlds.js': `
    const ground = w => ({ top: w.block('core:grass'), under: w.block('core:dirt'), base: w.block('core:stone') });
    const flat = w => { w.terrain(() => ${GROUND}, ground(w)); w.spawn(${SPAWN}, 1); w.mark('corner', 20, ${GROUND}, 20); w.mark('_secret', 100, ${GROUND}, 100); };
    export default function (reg) {
      reg.templates.addAll([
        { id: 'kit:flat', title: 'Flat', blurb: 'Flat.', version: 1, size: [4, 2, 4], generate: flat },
        { id: 'kit:hub', title: 'Hub', blurb: 'Home.', version: globalThis.KIT_HUB ?? 1, size: [4, 2, 4], system: { slug: 'overglass', name: 'Overglass' },
          generate(w) { flat(w); w.prop('kit:button', 60, ${GROUND}, 60); } },
        { id: 'kit:hills', title: 'Hills', blurb: 'Hills.', version: 1, size: [8, 3, 8],
          generate(w) { w.terrain((x, z) => 40 + w.noise.fbm2(x / 90, z / 90, 4) * 22, { ...ground(w), water: w.block('core:water'), level: 34 }); } },
      ]);
    }`,
  'server/index.js': `
    export default { setup(k) {
      const seen = globalThis.KIT = { opened: 0, removed: 0, ticks: 0 };
      k.props.handle('kit:button', {
        open() { seen.opened++; }, remove() { seen.removed++; }, tick() { seen.ticks++; },
        use(room, prop, player, payload) { room.props.update(prop.id, { data: { presses: prop.data.presses + 1 } }); return { by: player.name, payload }; },
      });
      k.props.handle('kit:picky', { place: () => false });
      k.ents.define('kit:cart', { maxSpeed: 20 });
      k.net.on('kit.slow', { room: true }, ctx => {
        const off = ctx.room.onTick(() => { const t = performance.now(); while (performance.now() - t < 6); });
        ctx.room.after(2500, off);
        return {};
      });
    } };`,
};
const MODULES = join(TMP, 'modules');
for (const [name, text] of Object.entries(files)) {
  mkdirSync(dirname(join(MODULES, 'kit', name)), { recursive: true });
  writeFileSync(join(MODULES, 'kit', name), text);
}

const start = (opts = {}) => server({ modulesDir: MODULES, ...opts });
const until = async (fn, what, ms = 4000) => {
  const end = performance.now() + ms;
  for (;;) {
    const v = await fn();
    if (v) return v;
    if (performance.now() > end) assert.fail(`waited ${ms} ms for ${what}`);
    await sleep(20);
  }
};
/** A world of Ann's own, with everybody named in it. */
async function meeting(s, names = ['Ann'], opts = {}) {
  const people = [];
  for (const name of names) people.push(await s.client({ name }));
  const world = await s.kernel.worlds.create({ name: `Garden ${s.kernel.worlds.list().length}`, template: 'kit:flat', ownerId: people[0].me.id, visibility: 'public', ...opts });
  for (const p of people) await p.enter(world.slug);
  return { world, people, room: s.kernel.rooms.byWorld(world.id)[0] };
}
const stone = s => makeCell(s.kernel.reg.blocks.get('core:stone').num);
/** Walks like a browser: 20 reports a second along x. */
async function walk(c, metres, speed = BODY.sprint, opts = {}) {
  const step = speed / 20, { x, y, z } = c.you;
  let done = 0;
  for (let next = performance.now(); done < metres; next += 50) {
    done = Math.min(metres, done + step);
    c.move(x + done, y, z, { vx: speed, ...opts });
    await sleep(Math.max(0, next + 50 - performance.now()));
  }
}
const refusals = c => c.got('you.warp').filter(w => w.reason === 'refused').length;

test('two people see each other move, and a late one finds everything as it is now', async t => {
  const s = await start();
  t.after(() => s.stop());
  const { world, people: [ann, ben], room } = await meeting(s, ['Ann', 'Ben']);
  assert.equal(ann.room.role, 'owner');
  assert.equal(ben.room.role, 'visitor');
  assert.equal(ann.room.players.length, 1);
  assert.equal(ben.room.players.length, 2);
  assert.deepEqual(ann.room.world.marks._secret, undefined, 'secret marks stay on the server');
  assert.ok(ann.room.world.marks.corner);
  const joined = await ann.next('player.join');
  assert.equal(joined.player.name, 'Ben');
  assert.ok(Math.hypot(ben.you.x - ann.you.x, ben.you.z - ann.you.z) > 0.8, 'nobody arrives inside somebody else');
  assert.equal(ann.cell(64, GROUND - 1, 64) & 1023, s.kernel.reg.blocks.get('core:grass').num);

  const from = ben.you.x;
  await walk(ben, 8);
  assert.equal(refusals(ben), 0);
  const mine = await until(() => ann.snaps().at(-1)?.players.find(p => p.netId === ben.room.you.netId && Math.abs(p.x - from - 8) < 0.6), 'Ben at his goal');
  assert.ok(mine);
  assert.ok(ann.snaps().every(snap => snap.players.every(p => p.netId !== ann.room.you.netId)), 'nobody is told about the own body');

  assert.equal((await ann.edit([70, 12, 70, stone(s)])).ok, true);
  const cat = await s.client({ name: 'Cat' });
  await cat.enter(world.slug);
  assert.equal(cat.cell(70, 12, 70), stone(s));
  assert.ok(Math.abs(cat.room.players.find(p => p.name === 'Ben').x - from - 8) < 0.1);

  // One second of history, for hits that were aimed at what the shooter saw.
  const p = s.kernel.rooms.playerOf(ben.me.id);
  await walk(ben, 4);
  assert.ok(p.x - p.at(200).x > 0.8 && p.x - p.at(200).x < 2.8, `200 ms ago ${p.x - p.at(200).x} m behind`);
  await cat.close();
  assert.equal((await ann.next('player.leave')).reason, 'left');
  assert.equal(room.players.size, 2);
});

test('blocks: who may build, one order for all, nothing half done', async t => {
  const s = await start();
  t.after(() => s.stop());
  const { world, people: [ann, ben], room } = await meeting(s, ['Ann', 'Ben']);
  const no = await ben.edit([10, 10, 10, stone(s)]);
  assert.equal(no.ok, false);
  assert.match(no.reason, /owner/i);
  assert.equal(room.voxels.get(10, 10, 10), 0);
  assert.equal(ann.got('edits').length, 0);
  const truth = await ben.next('edits');
  assert.deepEqual([truth.opId, truth.by, [...truth.cells]], [0, 0, [10, 10, 10, 0]], 'the refused one is shown the truth');

  const events = [];
  s.kernel.bus.on('edit', e => events.push(e));
  assert.equal((await ann.edit([10, 10, 10, stone(s), 11, 10, 10, stone(s)])).ok, true);
  const seen = await ben.next('edits');
  assert.equal(seen.by, ann.room.you.netId);
  assert.equal(seen.cells.length, 8);
  assert.equal(events[0].count, 2);
  assert.equal(events[0].userId, ann.me.id);

  for (const [cells, why] of [[[5000, 1, 1, stone(s)], /ends here/], [[1, 1, 1, stone(s), 1, 200, 1, stone(s)], /ends here/], [[1, 1, 1, 1023], /does not know/]]) {
    const r = await ann.edit(cells);
    assert.equal(r.ok, false);
    assert.match(r.reason, why);
  }
  assert.notEqual(room.voxels.get(1, 1, 1), 0, 'the good half of a bad edit did not happen');
  assert.equal((await ann.edit([10, 10, 10, stone(s)])).ok, true, 'an edit that changes nothing is answered too');

  s.kernel.worlds.setRole(world.id, ben.me.id, 'editor');
  assert.equal((await ben.next('world.enter')).role, 'editor');
  assert.equal((await ben.edit([12, 10, 10, stone(s)])).ok, false, 'the rule names the owner only');
  await ann.request('world.settings', { id: world.id, patch: { rules: { build: 'editors' } } });
  assert.equal((await ben.next('world.update', d => d.patch.rules)).patch.rules.build, 'editors');
  assert.equal((await ben.edit([12, 10, 10, stone(s)])).ok, true);
  await assert.rejects(ben.request('world.settings', { id: world.id, patch: { name: 'Mine' } }), /owner/);

  s.kernel.worlds.setRole(world.id, ben.me.id, 'visitor');
  room.setRules({ build: 'everyone' });
  assert.equal(s.kernel.worlds.get(world.id).rules.build, 'editors', 'a rule for this room only is not saved');
  const many = new Array(LIMITS.editBatch * 4).fill(1);
  let accepted = 0;
  for (let i = 0; i < 5; i++) if ((await ben.edit(many)).ok) accepted++;
  assert.ok(accepted >= 2 && accepted < 5, `a visitor got ${accepted} giant edits through in a moment`);
  assert.equal(room.edit([3, 3, 3, 0, -1, 0, 0, 5, 3, 4, 3, 0, 9999, 1, 1, 5]), 2, 'cells of modules that make no sense are left out');
});

test('a lost line keeps the place for half a minute, a closed page does not', async t => {
  const s = await start();
  t.after(() => s.stop());
  const { people: [ann, ben], room } = await meeting(s, ['Ann', 'Ben']);
  await walk(ben, 5);
  const x = ben.you.x, netId = ben.room.you.netId;
  await sleep(60);
  await ben.drop();
  await until(() => s.kernel.rooms.playerOf(ben.me.id)?._lostAt, 'the server to notice');
  assert.equal(ann.got('player.leave').length, 0);
  assert.equal(room.players.size, 2);
  room.edit([90, 20, 90, stone(s)]);
  await ben.reconnect();
  const back = await ben.next('world.enter');
  await ben.next('world.ready');
  assert.equal(back.you.netId, netId);
  assert.ok(Math.abs(back.you.x - x) < 0.01);
  await until(() => ben.cell(90, 20, 90) === stone(s), 'the block that was built meanwhile');
  await walk(ben, 2);
  assert.equal(refusals(ben), 0);
  assert.equal(ann.got('player.leave').length, 0);

  await ben.drop();
  const held = await until(() => { const p = s.kernel.rooms.playerOf(ben.me.id); return p?._lostAt && p; }, 'the second loss');
  held._lostAt -= 30000;
  assert.equal((await ann.next('player.leave')).reason, 'lost');
  assert.equal(s.kernel.rooms.ofUser(ben.me.id), null);
  await ben.reconnect();
  await sleep(150);
  assert.equal(ben.got('world.enter').length, 0, 'the place is given away');

  // Two tabs: the new one takes over, the old one is told why it ends.
  const tab = await s.client({ cookie: ann.cookie });
  assert.match((await ann.next('kicked')).reason, /another tab/);
  assert.equal(room.players.size, 1);
  await tab.enter(room.world.slug);
  assert.equal(room.players.size, 1);
  await tab.close();
  await until(() => room.players.size === 0, 'the empty room');
  room.emptySince -= 60000;
  await until(() => room.closed, 'the empty room to close', 3000);
  assert.deepEqual(s.kernel.rooms.byWorld(room.world.id), []);
});

test('blocks, props and settings survive a restart; what is only for the moment does not', async () => {
  const data = join(TMP, 'kept');
  let s = await start({ data }), cookie, worldId, lampId, at;
  try {
    const { world, people: [ann], room } = await meeting(s);
    ({ cookie } = ann); worldId = world.id;
    assert.equal((await ann.edit([30, 20, 30, stone(s), 31, 20, 30, stone(s)])).ok, true);
    await until(() => s.kernel.db.get('SELECT COUNT(*) AS n FROM world_chunks WHERE world_id = ? AND cy = 0 AND cx = 0 AND cz = 0', world.id).n === 1 && !room.keeper.chunks.size, 'the first write', 3000);
    lampId = (await ann.request('prop.place', { type: 'kit:lamp', x: 60, y: GROUND, z: 60, data: { color: '#ff0000' } })).prop.id;
    room.props.add({ type: 'kit:lamp', x: 50, y: GROUND, z: 50 }, { save: false });
    room.edit([31, 20, 30, 0, 40, 20, 40, stone(s)], { save: false });
    assert.equal(ann.room.world.name, world.name);
    await ann.request('world.settings', { id: world.id, patch: { name: 'Better Garden', env: { weather: 'rain' } } });
    assert.equal((await ann.edit([33, 21, 33, stone(s)])).ok, true);         // moments before the server stops
    await walk(ann, 3);
    at = [ann.you.x, ann.you.y, ann.you.z];
    await sleep(60);
  } finally { await s.stop(); }

  s = await start({ data });
  try {
    const ann = await s.client({ cookie });
    const enter = await ann.enter(worldId, { at });
    assert.equal(enter.world.name, 'Better Garden');
    assert.equal(enter.world.env.weather, 'rain');
    assert.ok(Math.abs(enter.you.x - at[0]) < 0.01, 'back where the server stopped');
    assert.deepEqual([ann.cell(30, 20, 30), ann.cell(31, 20, 30), ann.cell(33, 21, 33), ann.cell(40, 20, 40)], [stone(s), stone(s), stone(s), 0]);
    assert.deepEqual(enter.props.map(p => [p.id, p.data.color]), [[lampId, '#ff0000']]);
    assert.equal(s.kernel.worlds.get(worldId).visits, 1, 'one person on one day is one visit');
  } finally { await s.stop(); }
});

/** Runs fn while nothing can be written, as on a protected disk. The errors in the log are expected and kept out of the output. */
async function unwritable(s, fn) {
  const { write } = process.stderr, lines = [];
  process.stderr.write = text => { lines.push(String(text)); return true; };
  s.kernel.db.raw.exec('PRAGMA query_only = 1');
  try { await fn(lines); } finally { s.kernel.db.raw.exec('PRAGMA query_only = 0'); process.stderr.write = write; }
}

test('what cannot be saved is kept, tried again and told, and nobody loses the way because of it', async t => {
  const s = await start(), k = s.kernel, words = c => c.got('notice').map(n => n.text);
  t.after(() => s.stop());
  const olga = await s.client({ name: 'Olga', password: 'the first one is admin' }), ben = await s.client({ name: 'Ben' }), cleo = await s.client({ name: 'Cleo' });
  for (const c of [olga, ben, cleo]) await c.enter('overglass');
  const { people: [ann], room, world } = await meeting(s), { keeper } = room;
  await unwritable(s, async () => {
    const before = k.now();
    assert.equal((await ann.edit([30, 20, 30, stone(s)])).ok, true);
    const built = k.now();
    await until(() => keeper.failed, 'the first try', 3000);
    assert.equal(room.saved(built), false, 'what was built before the write that failed is not on the disk');
    assert.deepEqual([words(ann), words(olga)], [[], []], 'one failure is a hiccup and worries nobody');
    assert.equal(room.saved(k.now()), false, 'a failed write does not count as a write: the tape asks this');
    assert.equal(room.saved(before - 1), true);
    keeper.failed -= 3000;                                   // it has gone on for a while
    await until(() => words(ann).length && words(olga).length, 'the news', 4000);
    assert.match(words(ann)[0], /cannot save right now/);
    assert.match(words(olga)[0], /worlds cannot be saved[\s\S]*Leave the server running/);
    assert.deepEqual(k.rooms._trouble, { why: 'other', worlds: 1 });

    await ben.request('travel', { world: world.id });        // a visit that cannot be counted keeps nobody out, and is no error for them
    assert.doesNotThrow(() => k.worlds._visit(world.id, cleo.me.id));
    await until(() => words(ben).length, 'the news for whoever arrives', 3000);
    await ann.enter('overglass'); await ben.enter('overglass');
    room.emptySince -= 60000;
    await sleep(1200);
    assert.equal(room.closed, false, 'an empty room with unsaved work stays');
    room.close();
    assert.equal(room.closed, false, 'also when a module closes it');
    assert.deepEqual([words(ann).length, words(ben).length, words(olga).length, words(cleo).length], [1, 1, 1, 0], 'everybody once, and only whom it concerns');
  });
  await until(() => room.closed, 'the room to be saved and closed', 4000);
  await until(() => [ann, ben, olga].every(c => words(c).length === 2), 'the good news', 9000);
  for (const c of [ann, ben, olga]) assert.match(words(c)[1], /saves again/);
  assert.equal(words(cleo).length, 0);
  assert.equal(k.rooms._trouble, null);
  await ann.enter(world.slug);
  await until(() => ann.cell(30, 20, 30) === stone(s), 'what was built meanwhile');
});

test('a world that could not be taken down is still there, and goes on being saved', async t => {
  const s = await start(), k = s.kernel;
  t.after(() => s.stop());
  const { people: [ann], room, world } = await meeting(s);
  await unwritable(s, async () => {
    assert.equal((await ann.edit([30, 20, 30, stone(s)])).ok, true);
    assert.throws(() => k.worlds.remove(world.id), /readonly/);
    assert.equal(k.worlds.get(world.id)?.id, world.id);
    await sleep(1300);
    assert.equal(room.saved(), false, 'nobody may believe that it was written');
  });
  await until(() => room.saved(), 'the write', 3000);
  assert.equal(k.db.get('SELECT COUNT(*) AS n FROM world_chunks WHERE world_id = ? AND cy = 0 AND cx = 0 AND cz = 0', world.id).n, 1);
});

test('trouble that comes and goes is told once, and another reason once more', () => {
  let t = 1000;
  const said = [], p = { id: 'a', send: (type, d) => said.push(d.text) }, other = { id: 'b', send: (type, d) => said.push(d.text) };
  const kernel = { now: () => t, metrics: { count() {} }, bus: { emit() {} }, users: { online: () => [{ id: 'a', role: 'admin' }, { id: 'b', role: 'guest' }] }, rooms: { playerOf: id => ({ a: p, b: other })[id] } };
  const watch = new SaveWatch(kernel), keeper = { rooms: new Set([{ list: [p, other] }]) }, full = { errcode: 13 }, locked = { errcode: 5 };
  for (let i = 0; i < 6; i++) { watch.failed(keeper, locked); watch.look(); t += 2000; watch.saved(keeper); watch.look(); t += 2000; watch.look(); }
  assert.equal(said.length, 2, 'the admin and the builder, once each');
  for (let i = 0; i < 4; i++) { watch.failed(keeper, i % 2 ? locked : full); watch.look(); }
  assert.equal(said.length, 3);
  assert.match(said[2], /disk is full/);
  watch.drop(keeper);                                        // taken down: that was a write, so the good news is true
  t += 5000;
  watch.look(); watch.look();
  assert.deepEqual(said.slice(3).map(text => /saves again/.test(text)), [true, true]);
});

test('a server that could not save says goodbye with another code, so pages send their last blocks again', async () => {
  for (const broken of [false, true]) {
    const s = await start(), { people: [ann] } = await meeting(s), ended = new Promise(done => ann.ws.once('close', done));
    const stop = async () => { assert.equal((await ann.edit([30, 20, 30, stone(s)])).ok, true); await s.kernel.close(); };
    try {
      if (broken) await unwritable(s, stop).catch(err => { if (!/not open/.test(err.message)) throw err; }); else await stop();
      assert.equal(await ended, broken ? 1011 : 1001);
    } finally { await s.stop(); }
  }
});

test('the hourly look at old visits does not stop the server when the file is held', async t => {
  const real = globalThis.setInterval;
  let hourly = null;
  globalThis.setInterval = (fn, ms, ...more) => { if (ms === 3600000) hourly = fn; return real(fn, ms, ...more); };
  let s;
  try { s = await start(); } finally { globalThis.setInterval = real; }
  t.after(() => s.stop());
  await unwritable(s, async lines => { hourly(); assert.match(lines.join(''), /old visits/); });
});

test('movement: bad lines are forgiven, cheats are not', async t => {
  const s = await start();
  t.after(() => s.stop());
  const { people: [ann, ben, cat], room } = await meeting(s, ['Ann', 'Ben', 'Cat']);
  const body = c => s.kernel.rooms.playerOf(c.me.id);
  const settle = () => sleep(80);
  /** The step is refused and the body stays where it was. */
  const refused = async (c, step, why) => {
    c.clear();
    const { x, y, z } = body(c);
    step();
    const w = await c.next('you.warp', d => d.reason === 'refused');
    assert.ok(Math.hypot(w.x - x, w.y - y, w.z - z) < 0.1, `${why}: sent back to where it was`);
    assert.equal(w.warp, body(c)._warp);
  };

  await walk(ben, 12);
  ben.move(ben.you.x, GROUND + 1.6, ben.you.z, { mode: 'air' });          // a jump
  await settle();
  ben.move(ben.you.x, GROUND, ben.you.z);
  await settle();
  assert.equal(refusals(ben), 0, 'sprinting and jumping');

  // The line stalls for 1.5 s, then everything arrives at once.
  let { x } = ben.you;
  await sleep(1500);
  for (let i = 0; i < 30; i++) ben.move(x += -BODY.sprint / 20, GROUND, ben.you.z);
  await settle();
  assert.equal(refusals(ben), 0, 'a burst after a silence');
  assert.ok(Math.abs(body(ben).x - x) < 0.01);

  await refused(ben, () => ben.move(ben.you.x + 30, GROUND, ben.you.z), 'a teleport');
  ben.move(ben.you.x + 1, GROUND, ben.you.z, { warp: ben.warp - 1 });
  await settle();
  assert.ok(Math.abs(body(ben).x - x) < 0.01, 'reports from before the warp do not count');
  await refused(ben, () => ben.move(ben.you.x, GROUND + 0.5, ben.you.z, { mode: 'fly' }), 'flying');
  ben.clear();
  for (let i = 1; i <= 60; i++) ben.move(ben.you.x + 0.9, GROUND, ben.you.z);      // each step alone looks innocent
  await ben.next('you.warp', d => d.reason === 'refused');
  assert.ok(body(ben).x - x < 12, `the budget ends, ${body(ben).x - x} m`);
  await refused(cat, () => cat.move(cat.you.x, GROUND + 9, cat.you.z, { mode: 'air' }), 'rising out of nothing');

  // A wall is a wall, also for small steps.
  const p = body(cat), wx = Math.floor(p.x) + 3;
  room.edit(Array.from({ length: 40 }, (_, i) => [wx + (i % 2), GROUND + Math.floor(i / 2) % 4, Math.floor(p.z) - 2 + Math.floor(i / 8), stone(s)]).flat());
  await sleep(1100);
  cat.clear();
  for (let i = 1; i <= 12; i++) cat.move(cat.you.x + 0.4, GROUND, cat.you.z);
  await cat.next('you.warp', d => d.reason === 'refused');
  assert.ok(p.x < wx, 'still in front of the wall');

  // Hanging in the air ends on the ground.
  p.teleport(100, GROUND, 30);
  await cat.next('you.warp', d => d.reason === 'teleport');
  const { x: hx, z: hz } = p;
  cat.move(hx, GROUND + 2.6, hz, { mode: 'air' });
  for (let i = 0; i < 80 && !refusals(cat); i++) { cat.move(hx, GROUND + 2.6, hz, { mode: 'air' }); await sleep(50); }
  assert.equal(refusals(cat), 1);
  assert.ok(Math.abs(p.y - GROUND) < 0.05, `at ${p.y}`);

  // What the server allows is allowed.
  body(ben).allowSpeed(60, 1000);
  ben.clear();
  await walk(ben, 25, 50);
  assert.equal(refusals(ben), 0, 'thrown by the server');
  body(ben).impulse(0, 12, 0);
  assert.deepEqual(await ben.next('you.impulse'), { x: 0, y: 12, z: 0 });

  // The owner may fly, and falling out of the world leads back to the spawn.
  await walk(ann, 30, 30, { mode: 'fly' });
  assert.equal(refusals(ann), 0, 'the owner flies');
  ann.move(ann.you.x, -30, ann.you.z, { mode: 'fly' });
  const home = await ann.next('you.warp');
  assert.equal(home.reason, 'void');
  assert.ok(Math.hypot(home.x - SPAWN[0], home.z - SPAWN[2]) < 5);
  await ann.request('respawn');
  assert.equal((await ann.next('you.warp')).reason, 'respawn');

  body(ann).teleport(20, GROUND, 20, 0.5);
  assert.deepEqual({ ...(await ann.next('you.warp')), warp: 0 }, { x: 20, y: GROUND, z: 20, yaw: 0.5, reason: 'teleport', warp: 0 });
  await walk(ann, 2);
  assert.ok(Math.abs(body(ann).x - 22) < 0.01);
});

test('full rooms open another one, private rounds need an invitation, worlds can be left behind', async t => {
  const s = await start();
  t.after(() => s.stop());
  const { rooms, worlds } = s.kernel;
  const { world, people: [ann, ben, cat] } = await meeting(s, ['Ann', 'Ben', 'Cat'], { rules: { maxPlayers: 2 } });
  assert.deepEqual([ann, ben, cat].map(c => c.room.room), [`${world.id}:main`, `${world.id}:main`, `${world.id}:main-2`]);
  assert.equal((await ann.edit([5, 20, 5, stone(s)])).ok, true);
  await until(() => cat.cell(5, 20, 5) === stone(s), 'the block in the second room');
  const { prop } = await ann.request('prop.place', { type: 'kit:lamp', x: 40, y: GROUND, z: 40 });
  assert.equal((await cat.next('prop.add')).prop.id, prop.id);

  const round = await rooms.open(world.id, { instance: 'round-1', members: [ben.me.id] });
  await assert.rejects(cat.enter(world.slug, { instance: 'round-1' }), /private round/);
  await ben.enter(world.slug, { instance: 'round-1' });
  assert.equal(ben.room.room, round.key);
  assert.equal(ben.cell(5, 20, 5), stone(s), 'a new room starts with what the others have built');
  assert.equal((await ann.next('player.leave')).reason, 'travel');

  await rooms.send(cat.me.id, world.id, { instance: 'round-1', mark: 'corner' });
  const there = await cat.next('world.enter', d => d.room === round.key);
  assert.deepEqual([there.you.x, there.you.z], [20, 20]);
  await rooms.send(cat.me.id, world.id, { instance: 'round-1', at: [30, GROUND, 30] });
  assert.equal((await cat.next('you.warp')).x, 30);
  round.close();
  const home = await cat.next('world.enter', d => d.world.slug === 'overglass');
  assert.equal(home.role, 'visitor');

  await assert.rejects(cat.enter('nowhere-at-all'), /does not exist/);
  worlds.update(world.id, { visibility: 'private' });
  await assert.rejects(cat.enter(world.id), /private/);
  worlds.setRole(world.id, cat.me.id, 'editor');
  await cat.enter(world.id, { at: [21, GROUND, 21] });
  assert.equal(cat.you.x, 21, 'near a mark');
  await cat.enter('overglass');
  worlds.setRole(world.id, cat.me.id, 'visitor');
  worlds.update(world.id, { visibility: 'public' });
  await cat.enter(world.id, { at: [110, GROUND, 10] });
  assert.ok(Math.hypot(cat.you.x - SPAWN[0], cat.you.z - SPAWN[2]) < 5, 'visitors do not land in the middle of anywhere');

  worlds.setRole(world.id, cat.me.id, 'banned');
  await cat.next('world.enter', d => d.world.slug === 'overglass');
  await assert.rejects(cat.enter(world.id), /not welcome/);
  worlds.remove(world.id);
  await ann.next('world.enter', d => d.world.slug === 'overglass');
  assert.equal(rooms.byWorld(world.id).length, 0);
  assert.equal(s.kernel.db.get('SELECT COUNT(*) AS n FROM world_chunks WHERE world_id = ?', world.id).n, 0);
});

test('props: checked, saved, alive', async t => {
  const s = await start();
  t.after(() => s.stop());
  const { people: [ann, ben], room } = await meeting(s, ['Ann', 'Ben']);
  const place = { type: 'kit:button', x: 64, y: GROUND, z: 66 };
  await assert.rejects(ben.request('prop.place', place), /cannot build/);
  await assert.rejects(ann.request('prop.place', { ...place, type: 'kit:nothing' }), /does not exist/);
  await assert.rejects(ann.request('prop.place', { ...place, type: 'kit:secret' }), /does not exist/);
  await assert.rejects(ann.request('prop.place', { ...place, type: 'kit:picky' }), /cannot stand/);
  await assert.rejects(ann.request('prop.place', { ...place, x: 9000 }), /ends here/);
  await assert.rejects(ann.request('prop.place', { ...place, type: 'kit:lamp', data: { color: 'loud' } }), /color/i);
  assert.equal(room.props.all().length, 0);

  const { prop } = await ann.request('prop.place', { ...place, data: { presses: 99 } });
  assert.equal(prop.data.presses, 0, 'data without a schema is not for browsers to set');
  assert.equal(prop.by, ann.me.id);
  assert.equal((await ben.next('prop.add')).prop.id, prop.id);
  assert.ok(!room.space.fits(64, GROUND + 0.1, 66), 'it is solid');
  assert.deepEqual(await ben.request('prop.use', { id: prop.id, payload: 7 }), { by: 'Ben', payload: 7 });
  assert.deepEqual((await ann.next('prop.update')).patch, { data: { presses: 1 } });
  await until(() => globalThis.KIT.ticks > 3, 'ticks');

  const moved = await ann.request('prop.update', { id: prop.id, patch: { x: 90, yaw: 1 } });
  assert.equal(moved.prop.x, 90);
  assert.ok(room.space.fits(64, GROUND + 0.1, 66));
  await assert.rejects(ben.request('prop.use', { id: prop.id }), /too far/);
  await assert.rejects(ben.request('prop.remove', { ids: [prop.id] }), /cannot build/);
  await ann.request('prop.remove', { ids: [prop.id] });
  assert.deepEqual((await ben.next('prop.remove')).ids, [prop.id]);
  assert.equal(globalThis.KIT.removed, 1);
  await assert.rejects(ben.request('prop.use', { id: prop.id }), /no longer/);

  for (let i = room.props.all().length; i < LIMITS.propsPerWorld; i++) room.props.add({ type: 'kit:lamp', x: i % 100, y: 20, z: i / 100 }, { save: false });
  await assert.rejects(ann.request('prop.place', place), /full/);
});

test('a removed thing that nobody can place by hand comes back once, to whoever removed it, as it was', async t => {
  const s = await start();
  t.after(() => s.stop());
  const { people: [ann, ben], room } = await meeting(s, ['Ann', 'Ben']), at = { type: 'kit:secret', x: 60, y: GROUND, z: 60 }, all = () => room.props.all('kit:secret');
  s.kernel.worlds.setRole(room.world.id, ben.me.id, 'editor');
  const { id } = room.props.add({ ...at, yaw: 1, data: { names: ['Ida'] }, by: 'somebody' });
  await ann.request('prop.remove', { ids: [id, id] });
  assert.equal(all().length, 0);
  await assert.rejects(ben.request('prop.place', at), /does not exist/, 'not to somebody else');
  await assert.rejects(ann.request('prop.place', { ...at, x: 61 }), /does not exist/, 'not in another place');
  const { prop } = await ann.request('prop.place', { ...at, yaw: 0, data: { names: ['Ann'] } });
  assert.deepEqual([prop.data, prop.yaw, prop.by], [{ names: ['Ida'] }, 1, 'somebody'], 'the browser has no say in what is written on it');
  assert.equal(room.props.saved().filter(p => p.type === 'kit:secret').length, 1, 'and it is saved again');
  await assert.rejects(ann.request('prop.place', at), /does not exist/, 'once');

  await ann.request('prop.remove', { ids: [prop.id] });
  s.kernel.worlds.setRole(room.world.id, ben.me.id, 'visitor');
  room.setRules({ build: 'none' });
  await assert.rejects(ann.request('prop.place', at), /cannot build|switched off/, 'the right to build is asked again');
  room.setRules({ build: 'owner' });
  room.props.add({ ...at, data: { names: ['Ida'] } });
  await assert.rejects(ann.request('prop.place', at), /does not exist/, 'it stands there already, from an older state of the world');
  assert.equal(all().length, 1);
});

test('entities: the server or their owner moves them, nobody else', async t => {
  const s = await start();
  t.after(() => s.stop());
  const { people: [ann, ben], room } = await meeting(s, ['Ann', 'Ben']);
  const cart = room.ents.spawn({ type: 'kit:cart', x: 70, y: GROUND, z: 70, state: { color: 'red', bell: 1 }, owner: ben.me.id });
  assert.equal((await ann.next('ent.add')).ent.state.color, 'red');
  const drive = (c, x) => c.drive({ netId: cart.netId, x, y: GROUND, z: 70, qx: 0, qy: 0, qz: 0, qw: 1, vx: 10, vy: 0, vz: 0 });
  for (let i = 1; i <= 10; i++) { drive(ben, 70 + i * 0.8); drive(ann, 5); await sleep(50); }
  assert.ok(Math.abs(cart.x - 78) < 0.01);
  await until(() => ann.snaps().at(-1)?.ents.some(e => e.netId === cart.netId && e.x > 77), 'the cart in the snapshots');
  assert.ok(ben.snaps().every(snap => !snap.ents.some(e => e.netId === cart.netId)), 'the owner is not told about it');
  ben.clear();
  drive(ben, 200);
  assert.ok(Math.abs((await ben.next('ent.add')).ent.x - 78) < 0.01, 'too fast: the owner is shown the truth');
  assert.ok(cart.x < 90);
  drive(ben, NaN);

  cart.set({ color: 'blue', bell: null });
  assert.deepEqual((await ann.next('ent.state')).patch, { color: 'blue', bell: null });
  assert.deepEqual(cart.state, { color: 'blue' });
  await ben.close();
  assert.equal((await ann.next('ent.owner')).owner, null);
  const spark = room.ents.spawn({ type: 'kit:cart', x: 1, y: 9, z: 1, ttl: 150 });
  assert.equal((await ann.next('ent.remove')).id, spark.id);
  assert.deepEqual(room.ents.all('kit:cart'), [cart]);
});

test('shared state, extra facts, messages nearby and weather', async t => {
  const s = await start();
  t.after(() => s.stop());
  const { world, people: [ann, ben], room } = await meeting(s, ['Ann', 'Ben']);
  room.state.set('kit.score', { a: 1 });
  assert.deepEqual(await ann.next('state'), { key: 'kit.score', value: { a: 1 } });
  room.state.set('kit.flag', 1);
  room.state.del('kit.flag');
  assert.equal((await ann.next('state', d => d.key === 'kit.flag' && d.value === null)).value, null);
  const p = s.kernel.rooms.playerOf(ben.me.id);
  p.extra({ team: 'red', hat: 1 });
  assert.deepEqual(await ann.next('player.update'), { id: ben.me.id, patch: { extra: { team: 'red', hat: 1 } } });
  p.extra({ hat: null });
  p.teleport(110, GROUND, 110);
  room.send('kit.near', {}, { near: [64, GROUND, 64, 20] });
  room.send('kit.all', {}, { except: ann.me.id });
  await ann.next('kit.near');
  await ben.next('kit.all');
  assert.equal(ben.got('kit.near').length + ann.got('kit.all').length, 0);
  room.setEnv({ weather: 'storm' });
  assert.equal((await ann.next('world.update', d => d.patch.env)).patch.env.weather, 'storm');
  assert.equal(s.kernel.worlds.get(world.id).env.weather, 'clear');
  const cat = await s.client({ name: 'Cat' }), enter = await cat.enter(world.id);
  assert.equal(enter.world.env.weather, 'storm');
  assert.deepEqual(enter.state, { 'kit.score': { a: 1 } });
  assert.deepEqual(enter.players.find(q => q.name === 'Ben').extra, { team: 'red' });
});

test('saved states of a world, its glow, and house worlds that grow with their template', async () => {
  const data = join(TMP, 'glow');
  let s = await start({ data }), slug;
  try {
    const { world, people: [ann, ben], room } = await meeting(s, ['Ann', 'Ben']), { worlds } = s.kernel;
    ({ slug } = world);
    assert.ok(world.glow > 0 && world.glow <= 1);
    assert.equal(world.visits, 2);
    await ann.edit([8, 20, 8, stone(s)]);
    const saved = worlds.snapshot(world.id, 'With a stone');
    await ann.edit([8, 20, 8, 0, 9, 20, 9, stone(s)]);
    await ann.request('prop.place', { type: 'kit:lamp', x: 60, y: GROUND, z: 60 });
    ann.clear();
    await worlds.restore(world.id, saved);
    const again = await ann.next('world.enter');
    await ann.next('world.ready');
    await ben.next('world.enter');
    assert.deepEqual([ann.cell(8, 20, 8), ann.cell(9, 20, 9), again.props.length], [stone(s), 0, 0]);
    assert.equal(room.closed, true);
    assert.equal(worlds.snapshots(world.id).length, 2, 'the state before is kept as well');
    assert.equal((await ann.edit([10, 20, 10, stone(s)])).ok, true);
    const hub = await ann.enter('overglass');
    assert.equal(hub.props.length, 1);
    assert.equal((await ann.edit([1, 20, 1, stone(s)])).ok, false);
    s.kernel.rooms.byWorld(hub.world.id)[0].edit([1, 20, 1, stone(s)]);
    assert.equal(hub.world.version, 1);
  } finally { await s.stop(); }

  // The generator thread and this process read the version when the module is loaded, so a higher one needs another copy of it.
  const next = join(TMP, 'v2', 'modules');
  for (const [name, text] of Object.entries(files)) {
    mkdirSync(dirname(join(next, 'kit', name)), { recursive: true });
    writeFileSync(join(next, 'kit', name), text.replace('globalThis.KIT_HUB ?? 1', '2').replace("w.prop('kit:button', 60", "w.set(2, 20, 2, w.block('core:stone')); w.prop('kit:button', 61"));
  }
  s = await start({ data, modulesDir: next });
  try {
    const ann = await s.client({ name: 'Zoe' }), hub = await ann.enter('overglass');
    assert.equal(hub.world.version, 2);
    assert.equal(hub.world.visits, 1);
    assert.deepEqual([ann.cell(1, 20, 1), ann.cell(2, 20, 2), hub.props.map(p => p.x)], [0, stone(s), [61]]);
    await ann.enter(slug);
    assert.equal(ann.cell(10, 20, 10), stone(s), 'built after the restore and saved');
  } finally { await s.stop(); }
});

test('hostile frames do not hurt', async t => {
  const s = await start();
  t.after(() => s.stop());
  const { people: [ann, ben], room } = await meeting(s, ['Ann', 'Ben']);
  const p = s.kernel.rooms.playerOf(ben.me.id), { x, y, z } = p, before = room.voxels.versions.slice();
  const lies = Buffer.from(encodeEdits(1, 0, [1, 1, 1, 1]));
  lies.writeUInt32LE(4000000000, 8);
  const frames = [Buffer.alloc(0), Buffer.from([3]), Buffer.from([2, 0, 0]), Buffer.from([5, 1]), Buffer.from([99, 1, 2, 3]), Buffer.from([31]), Buffer.alloc(200, 255), lies,
    Buffer.from(encodePState(++ben.seq, ben.warp, { x: NaN, y: Infinity, z: -Infinity, yaw: NaN, pitch: NaN, vx: NaN, vy: 0, vz: 0, mode: 'walk', flags: 0 })),
    'not json', '{}', '[]', 'null', '{"t":5}', '{"t":"__proto__","d":{}}', '{"t":"travel"}', '{"t":"travel","d":{"world":{"a":1}},"r":900}', '{"t":"prop.remove","d":{"ids":["x"]}}',
    '{"t":"no.such.thing","r":901}', `{"t":"travel","d":{"world":"${'x'.repeat(5000)}"}}`];
  for (const f of frames) ben._write(f);
  await sleep(200);
  assert.ok(ben.open, 'a few broken frames are no reason to throw somebody out');
  await assert.rejects(ben.request('me.update', { bio: 'x'.repeat(LIMITS.jsonBytes) }), /too much at once/, 'what is too large to be read is still answered');
  assert.deepEqual([p.x, p.y, p.z], [x, y, z]);
  assert.deepEqual(room.voxels.versions, before);
  await assert.rejects(ben.request('no.such.request'), /does not know/);
  ben._write(Buffer.alloc(LIMITS.binaryBytes + 10));
  await until(() => !ben.open, 'the line with a giant frame to be cut');

  await ben.reconnect();
  for (let i = 0; i < 200 && ben.open; i++) { ben._write(Buffer.from([200, i])); if (i % 20 === 0) await sleep(5); }
  await until(() => !ben.open, 'somebody who sends only rubbish to be cut off');
  await walk(ann, 3);
  assert.equal(refusals(ann), 0);
  assert.equal(s.kernel.modules.list()[0].errors, 0);
});

test('the clock: 20 ticks a second, and a module that takes too long is named', async t => {
  const s = await start();
  t.after(() => s.stop());
  const { people: [ann], room } = await meeting(s);
  const said = [], { warn } = s.kernel.log;
  s.kernel.log.warn = (...parts) => said.push(parts.join(' '));
  t.after(() => { s.kernel.log.warn = warn; });
  const tick = room.tick, t0 = performance.now();
  await sleep(2000);
  const rate = (room.tick - tick) / (performance.now() - t0) * 1000;
  assert.ok(Math.abs(rate - TICK_HZ) < 1, `${rate.toFixed(2)} ticks a second`);
  await ann.request('kit.slow');
  await until(() => said.some(line => /"kit" takes/.test(line)), 'the warning', 4000);
  let fired = 0;
  room.every(20, () => fired++);
  room.close();
  await sleep(100);
  assert.equal(fired, 0, 'timers end with their room');
});

test('thirty people in one square stay below 100 kB a second each', async t => {
  const s = await start();
  t.after(() => s.stop());
  const { world, people: [ann], room } = await meeting(s), crowd = [ann];
  for (let i = 1; i < 30; i++) crowd.push(await s.client({ name: `Bot ${i}`, keepChunks: false }));
  await Promise.all(crowd.slice(1).map(c => c.enter(world.slug)));
  assert.equal(room.players.size, 30);
  const from = crowd.map(c => c.bytesIn), t0 = performance.now(), seconds = 3;
  await Promise.all(crowd.map(c => walk(c, 4 * seconds, 4)));
  const took = (performance.now() - t0) / 1000, rates = crowd.map((c, i) => (c.bytesIn - from[i]) / took / 1024);
  const top = Math.max(...rates), ticks = s.kernel.metrics.snapshot().timings['server.tick'];
  t.diagnostic(`${top.toFixed(1)} kB/s at most, tick p50 ${ticks.p50.toFixed(2)} ms, p95 ${ticks.p95.toFixed(2)} ms`);
  assert.ok(top < 100, `${top.toFixed(1)} kB/s`);
  assert.ok(ticks.p95 < 12, `a tick takes ${ticks.p95} ms`);
  assert.equal(crowd.reduce((n, c) => n + refusals(c), 0), 0, 'nobody was sent back');
});

test('256 x 96 x 256 metres of hills are there within three seconds', async t => {
  const s = await start();
  t.after(() => s.stop());
  const ann = await s.client({ name: 'Ann' }), t0 = performance.now();
  const world = await s.kernel.worlds.create({ name: 'Hills', template: 'kit:hills', ownerId: ann.me.id });
  const built = performance.now() - t0;
  await ann.enter(world.id);
  const walked = performance.now() - t0 - built;
  t.diagnostic(`built in ${built.toFixed(0)} ms, entered in ${walked.toFixed(0)} ms`);
  assert.ok(built < 3000, `${built} ms`);
  await until(() => ann.chunkCount >= ann.room.chunks, 'all chunks');
  assert.equal(ann.chunkCount, ann.room.chunks);
  assert.ok(s.kernel.rooms.byWorld(world.id)[0].space.fits(ann.you.x, ann.you.y + 0.01, ann.you.z), 'the arrival point is free');
  assert.deepEqual([...decodeEdits(encodeEdits(1, 0, [1, 2, 3, 4])).cells], [1, 2, 3, 4]);
});
