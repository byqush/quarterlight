// Worlds that cannot be saved for a while: nothing is lost, people are told, and the server goes on.
import test from 'node:test';
import assert from 'node:assert/strict';
import { sleep } from '../tools/testkit.mjs';
import { start, until, meeting, stone } from './rooms-kit.js';
import { SaveWatch } from '../server/kernel/room-save.js';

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

test('the page of everybody in such a world hears of it at the first failure, and the good news wherever they are by then', async t => {
  const s = await start(), heard = c => c.got('world.saving').map(d => [d.world, d.ok]);
  t.after(() => s.stop());
  const { people: [ann, ben, cleo], room, world } = await meeting(s, ['Ann', 'Ben', 'Cleo']), id = world.id;
  await cleo.enter('overglass');
  await unwritable(s, async () => {
    const t0 = Date.now();
    assert.equal((await ann.edit([30, 20, 30, stone(s)])).ok, true);
    await until(() => heard(ann).length && heard(ben).length, 'the news', 4000);
    assert.ok(Date.now() - t0 < 5000, 'long before a page forgets what was answered, which is after ten seconds');
    assert.deepEqual(ann.got('notice'), [], 'and nobody has to read anything yet');
    await cleo.enter(id);
    await until(() => heard(cleo).length, 'whoever arrives');
    await ann.enter('overglass');
    ben.ws.terminate();                                        // what was said on this line may never have arrived
    await until(() => s.kernel.rooms.playerOf(ben.me.id)._lostAt, 'the break');
  });
  await until(() => room.saved(), 'the write', 4000);
  await until(() => heard(ann).length === 2 && heard(cleo).length === 2, 'the good news');
  assert.deepEqual([heard(ann), heard(cleo)], [[[id, false], [id, true]], [[id, false], [id, true]]], 'once each');
  const again = await s.client({ name: 'Ben', cookie: ben.cookie });
  await until(() => heard(again).length, 'the good news on a new line', 3000);
  assert.deepEqual(heard(again), [[id, true]]);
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
  for (const [broken, back, code] of [[false, false, 1001], [false, true, 1012], [true, true, 1011]]) {
    const s = await start(), { people: [ann] } = await meeting(s), ended = new Promise(done => ann.ws.once('close', done));
    const stop = async () => { assert.equal((await ann.edit([30, 20, 30, stone(s)])).ok, true); await s.kernel.close({ back }); };
    try {
      if (broken) await unwritable(s, stop).catch(err => { if (!/not open/.test(err.message)) throw err; }); else await stop();
      assert.equal(await ended, code, 'closed for good, back at once, or not everything saved');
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
