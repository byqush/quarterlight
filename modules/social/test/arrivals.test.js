// Somebody comes to this server while the others are in other worlds: who hears of it, and who does not.
import test from 'node:test';
import assert from 'node:assert/strict';
import { server, sleep } from '../../../tools/testkit.mjs';
import { FEW, TIME } from '../shared/messages.js';
import { createFriends } from '../client/friends.js';

test('the line about an arrival waits for the end of a race, but not for the end of building', async t => {
  const heard = new Map(), said = [], nothing = () => {};
  let doing = 'race';
  const app = {
    settings: { define: nothing, get: () => true }, audio: { define: nothing, play: nothing }, log: { debug: nothing }, bus: { on: nothing, emit: nothing }, store: { get: () => null, on: nothing },
    net: { on: (type, fn) => heard.set(type, fn), now: () => Date.now(), request: async () => ({ people: ['u_dan', 'u_eve'].map(id => ({ id, name: id === 'u_dan' ? 'Dan' : 'Eve', place: { world: { name: 'Overglass' } } })) }) },
    ui: { occupied: (...but) => (but.includes(doing) ? '' : doing), toast: text => said.push(text), playerMenu: nothing },
  };
  createFriends({ app, kit: { whenOnline: nothing }, people: { tab: nothing, badge: nothing }, mutes: { watch: nothing } });
  t.after(() => { doing = ''; });
  const come = id => { heard.get('social.arrived')({ id }); return sleep(20); };
  await come('u_dan');
  assert.deepEqual(said, []);
  doing = 'build';
  await come('u_eve');
  assert.deepEqual(said, ['Dan has come to Overglass.'], 'the one who came first');
  while (said.length < 2) await sleep(50);
  assert.equal(said[1], 'Eve has come to Overglass.');
  await come('u_eve');
  assert.equal(said.length, 2, 'once in ten minutes');
});

test('whoever comes to this server is told once to everybody in other worlds', async t => {
  const s = await server({ only: ['core', 'social'] }), k = s.kernel, id = c => c.me.id;
  t.after(() => s.stop());
  const [ann, bob, cat] = await Promise.all(['Ann', 'Bob', 'Cat'].map(name => s.client({ name, keepChunks: false })));
  const make = name => k.worlds.create({ name, template: 'core:studio', ownerId: id(ann), visibility: 'public' });
  const garden = await make('Garden'), square = await make('Square');
  await ann.enter(garden.id);
  await bob.enter(garden.id);
  await cat.enter(square.id);
  const all = [ann, bob, cat], heard = who => c => c.got('social.arrived').filter(d => d.id === id(who)).length;
  /** Who of Ann, Bob and Cat has heard of this person, once all news is out. */
  const told = async who => { await sleep(80); const n = all.map(heard(who)); for (const c of all) c.clear(); return n; };
  await sleep(80);
  for (const c of all) c.clear();

  const dan = await s.client({ name: 'Dan', keepChunks: false });
  assert.deepEqual(await told(dan), [0, 0, 0], 'the title is no place');
  await dan.enter(square.id);
  assert.deepEqual(await told(dan), [1, 1, 0], 'and whoever stands there sees them come');
  await dan.enter('overglass');
  assert.deepEqual(await told(dan), [0, 0, 0], 'the next door is no news');

  await dan.reconnect();
  await dan.enter('overglass');
  assert.deepEqual(await told(dan), [0, 0, 0], 'who only loads the page again was never away');

  const { away } = TIME;
  TIME.away = -1;                                                    // as if they had been away for long
  t.after(() => { TIME.away = away; });
  const again = async () => { await dan.reconnect(); await dan.enter('overglass'); return told(dan); };
  assert.deepEqual(await again(), [1, 1, 1]);
  for (const [a, b] of [[ann, dan], [dan, ann]]) k.db.run('INSERT INTO social_friends VALUES (?, ?, ?)', id(a), id(b), k.now());
  assert.deepEqual(await again(), [0, 1, 1], 'a friend has news of their own');
  await dan.request('social.share', { on: false });
  assert.deepEqual(await again(), [0, 0, 0], 'who does not show where they are is not announced');
  await dan.request('social.share', { on: true });
  const crowd = await Promise.all(Array.from({ length: FEW - 3 }, (_, i) => s.client({ name: `Guest ${i}x`, keepChunks: false })));
  assert.deepEqual(await again(), [0, 0, 0], `more than ${FEW} are online`);
  await crowd[0].close();
  await sleep(50);
  assert.deepEqual(await again(), [0, 1, 1]);
});

test('whose world it is reads it once, together with the coins, and without coins like everybody else', async t => {
  const s = await server({ only: ['core', 'economy', 'social'] }), k = s.kernel, [ann, bob, dan] = await Promise.all(['Ann', 'Bob', 'Dan'].map(name => s.client({ name, keepChunks: false }))), { away } = TIME;
  t.after(() => { TIME.away = away; return s.stop(); });
  TIME.away = -1;
  const garden = await k.worlds.create({ name: 'Garden', template: 'core:studio', ownerId: ann.me.id, visibility: 'public' }), who = d => d.id === dan.me.id, paid = d => d.reason === 'Dan visited Garden';
  for (const c of [ann, bob]) await c.enter('overglass');
  const lines = async () => { await sleep(100); const n = [ann.got('economy.paid').filter(paid), ann.got('social.arrived').filter(who), bob.got('social.arrived').filter(who)].map(l => l.length); ann.clear(); bob.clear(); return n; };
  await dan.enter(garden.id);
  assert.deepEqual(await lines(), [1, 0, 1]);
  await dan.reconnect();
  await dan.enter(garden.id);
  assert.deepEqual(await lines(), [0, 1, 1], 'the coins come once a day, the person comes twice');
});

test('a restart announces nobody who was here just before it', async t => {
  const first = await server({ only: ['core', 'social'] }), ann = await first.client({ name: 'Ann', keepChunks: false });
  t.after(() => first.stop());
  first.kernel.db.run('UPDATE users SET seen = ? WHERE id = ?', first.kernel.now() - 5000, ann.me.id);
  const heard = [], { createArrivals } = await import('../server/arrivals.js'), on = new Map(), { kernel } = first;
  const bus = { on: (type, fn) => on.set(type, fn) }, k = { db: kernel.db, now: kernel.now, bus, users: { online: () => [{ id: ann.me.id }, { id: 'u_bob' }] }, rooms: { ofUser: () => ({ world: { id: 'w_den' } }) } };
  const comes = id => { on.get('user:online')({ user: { id } }); on.get('room:join')({ room: { world: { id: 'w_square' } }, player: { id } }); };
  createArrivals({ k, shows: () => true, friends: { are: () => false }, tell: (to, type, d) => heard.push(`${d.id} to ${to}`) });
  comes(ann.me.id);
  assert.deepEqual(heard, []);
  comes('u_bob');
  assert.deepEqual(heard, [`u_bob to ${ann.me.id}`]);
});
