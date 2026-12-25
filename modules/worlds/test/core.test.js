// The part all others stand on: cards, likes, guest book, visitor numbers, miniatures, covers.
import test from 'node:test';
import assert from 'node:assert/strict';
import { gunzipSync } from 'node:zlib';
import { server } from '../../../tools/testkit.mjs';

const readMini = buf => {
  const n = buf.readUInt32LE(0), head = JSON.parse(buf.toString('utf8', 4, 4 + n));
  let cells = 0;
  for (let i = 4 + n; i < buf.length; i += 4) cells += buf.readUInt16LE(i + 2);
  return { ...head, cells };
};
const refused = (promise, text) => assert.rejects(promise, err => { assert.match(err.message, text); return true; });

test('worlds: core', async t => {
  const s = await server({ only: ['core', 'worlds'] });
  t.after(() => s.stop());
  const ann = await s.client({ name: 'Ann' }), bob = await s.client({ name: 'Bob' });
  const get = (c, path) => fetch(s.url + path, { headers: { cookie: c.cookie } });
  await ann.enter('overglass');
  await bob.enter('overglass');
  const { card } = await ann.request('worlds.create', { name: 'Ann\'s Yard', template: 'core:studio', seed: 7 });

  await t.test('a new world is private and nobody else gets its card or its picture', async () => {
    assert.equal(card.visibility, 'private');
    assert.equal(card.mine, true);
    assert.equal(card.lit, false);
    await refused(bob.request('worlds.card', { world: card.id }), /not here/);
    assert.equal((await get(bob, `/api/worlds/mini/${card.id}`)).status >= 400, true);
  });

  await t.test('miniatures of worlds and of worlds that do not exist yet', async () => {
    const real = await get(ann, `/api/worlds/mini/${card.id}`);
    assert.equal(real.status, 200);
    const mini = readMini(Buffer.from(await real.arrayBuffer()));
    assert.equal(mini.cells, mini.size[0] * mini.size[1] * mini.size[2]);
    const tag = real.headers.get('etag');
    assert.equal((await fetch(`${s.url}/api/worlds/mini/${card.id}`, { headers: { cookie: ann.cookie, 'if-none-match': tag } })).status, 304);
    const draft = await get(ann, '/api/worlds/sketch?template=core:harbour&seed=3');
    assert.equal(draft.status, 200);
    const harbour = readMini(Buffer.from(await draft.arrayBuffer()));
    assert.ok(Math.max(harbour.size[0], harbour.size[2]) <= 96 && harbour.lamps.length > 0);
    assert.equal((await get(ann, '/api/worlds/sketch?template=hub:overglass&seed=3')).status >= 400, true);
  });

  await t.test('likes need a visit, and never come from the owner', async () => {
    s.kernel.worlds.update(card.id, { visibility: 'public' });
    await refused(ann.request('worlds.like', { world: card.id, on: true }), /your own/);
    await refused(bob.request('worlds.like', { world: card.id, on: true }), /look first/);
    await refused(bob.request('worlds.sign', { world: card.id, text: 'Hello' }), /have been here/);
    const told = [];
    s.kernel.bus.on('worlds:like', e => told.push(e));
    await bob.enter(card.id);
    assert.deepEqual(await bob.request('worlds.like', { world: card.id, on: true }), { likes: 1, liked: true });
    assert.deepEqual(await bob.request('worlds.like', { world: card.id, on: true }), { likes: 1, liked: true });
    assert.deepEqual(await bob.request('worlds.like', { world: card.id, on: false }), { likes: 0, liked: false });
    await bob.request('worlds.like', { world: card.id, on: true });
    assert.equal(told.length, 1);
  });

  await t.test('the guest book', async () => {
    const { entry } = await bob.request('worlds.sign', { world: card.id, text: 'Nice yard.' });
    const book = await ann.request('worlds.book', { world: card.id });
    assert.equal(book.entries[0].text, 'Nice yard.');
    assert.equal(book.keeper, true);
    await ann.request('worlds.unsign', { world: card.id, entry: entry.id });
    assert.equal((await bob.request('worlds.book', { world: card.id })).entries.length, 0);
  });

  await t.test('numbers count visitors, not the owner', async () => {
    await ann.enter(card.id);
    await bob.enter('overglass');
    const { days, stays } = await ann.request('worlds.keep', { world: card.id });
    assert.equal(days.length, 28);
    assert.equal(days.at(-1).people, 1);
    assert.equal(stays.people, 1);
    assert.ok(stays.ms > 0);
    await refused(bob.request('worlds.keep', { world: card.id }), /builders/);
  });

  await t.test('covers', async () => {
    const jpeg = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(40)]), size = async () => (await (await get(ann, `/api/worlds/cover/${card.id}`)).arrayBuffer()).byteLength;
    const lighting = n => s.http('POST', '/api/worlds/cover', { world: card.id, data: Buffer.concat([jpeg, Buffer.alloc(n)]).toString('base64'), first: true }, ann.cookie);
    assert.equal((await lighting(1)).status, 200);
    assert.equal(await size(), jpeg.length + 1, 'a world without a picture gets the one of its lighting');
    assert.ok((await s.http('POST', '/api/worlds/cover', { world: card.id, data: Buffer.from('hello, not a picture').toString('base64') }, ann.cookie)).status >= 400);
    assert.ok((await s.http('POST', '/api/worlds/cover', { world: card.id, data: jpeg.toString('base64') }, bob.cookie)).status >= 400);
    assert.equal((await s.http('POST', '/api/worlds/cover', { world: card.id, data: jpeg.toString('base64') }, ann.cookie)).status, 200);
    assert.equal((await get(bob, `/api/worlds/cover/${card.id}`)).headers.get('content-type'), 'image/jpeg');
    assert.ok((await bob.request('worlds.card', { world: card.id })).card.cover > 0);
    assert.equal((await lighting(2)).status, 200);
    assert.equal(await size(), jpeg.length, 'and the one its owner has chosen stays');
  });

  await t.test('a world that goes takes everything with it', async () => {
    await s.kernel.worlds.remove(card.id);
    for (const table of ['worlds_likes', 'worlds_book', 'worlds_stays', 'worlds_days', 'worlds_covers', 'worlds_sketches']) {
      assert.equal(s.kernel.db.get(`SELECT count(*) AS n FROM ${table} WHERE world_id = ?`, card.id).n, 0, table);
    }
  });
});
