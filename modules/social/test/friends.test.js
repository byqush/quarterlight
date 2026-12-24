// Friends, requests, presence and the way to each other, against a real server.
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { server, sleep } from '../../../tools/testkit.mjs';
import { MOST } from '../shared/messages.js';

let s, k, blocked = new Set(), circles = {}, count = 0;
const pair = (a, b) => [a, b].sort().join(' ');

before(async () => {
  s = await server({ only: ['core', 'social'] });
  k = s.kernel;
  // The accounts module has tests of its own; here only its answers matter.
  k._provide(null, 'accounts', { blocked: (a, b) => blocked.has(pair(a, b)), allows: (to, what) => circles[`${to} ${what}`] !== 'nobody' });
});
after(() => s?.stop());

const names = ['Ada', 'Ben', 'Cleo', 'Dov', 'Edda', 'Finn', 'Gwen', 'Hugo', 'Ines', 'Jon', 'Kaya', 'Leo', 'Mina', 'Nils', 'Orla', 'Pia', 'Quin', 'Rosa', 'Sven', 'Tess'];
const person = async (world = 'overglass') => {
  const c = await s.client({ name: `${names[count % names.length]} ${++count}`, keepChunks: false });
  if (world) await c.enter(world);
  return c;
};
const friends = async (a, b) => {
  await a.request('social.friend.ask', { to: b.me.id });
  return b.request('social.friend.ask', { to: a.me.id });
};
const world = (name, visibility = 'public', ownerId = null) => k.worlds.create({ name, template: 'core:studio', ownerId, visibility });
const listOf = c => c.request('social.friends');
const refused = (promise, words) => assert.rejects(promise, err => { assert.match(err.message, words); return true; });
/** Loads the list, so that only news arrive afterwards. */
const quiet = async (...all) => { await sleep(1100); for (const c of all) { await listOf(c); c.clear(); } };

test('a request becomes a friendship, and both lists show it within a second', async () => {
  const [a, b] = [await person(), await person()], events = [];
  const off = k.bus.on('social:friend', e => events.push(e));
  assert.deepEqual(await a.request('social.friend.ask', { to: b.me.id }), { state: 'sent' });
  const asked = await b.next('social.friends', d => d.asks.length === 1, 1000);
  assert.equal(asked.asks[0].id, a.me.id);
  assert.equal(asked.asks[0].name, a.me.name);
  assert.ok(asked.asks[0].at > 0);
  assert.equal((await listOf(a)).sent[0].id, b.me.id);

  a.clear(); b.clear();
  assert.deepEqual(await b.request('social.friend.answer', { from: a.me.id, yes: true }), { state: 'friends' });
  const [mine, theirs] = await Promise.all([a.next('social.friends', d => d.friends.length === 1, 1000), b.next('social.friends', d => d.friends.length === 1, 1000)]);
  assert.equal(mine.friends[0].id, b.me.id);
  assert.equal(theirs.friends[0].id, a.me.id);
  assert.equal(mine.friends[0].place.state, 'here');
  assert.deepEqual([mine.sent, theirs.asks], [[], []]);
  assert.deepEqual(events, [{ a: b.me.id, b: a.me.id }]);
  assert.deepEqual(k.use('social').friends(a.me.id), [b.me.id]);
  assert.deepEqual(await a.request('social.friend.ask', { to: b.me.id }), { state: 'friends' });
  off();
});

test('who asks each other are friends at once', async () => {
  const [a, b] = [await person(), await person()];
  assert.deepEqual(await friends(a, b), { state: 'friends' });
  assert.equal((await listOf(a)).friends.length, 1);
  assert.equal((await listOf(b)).friends.length, 1);
  assert.equal(k.db.get('SELECT count(*) AS n FROM social_asks WHERE from_id IN (?, ?)', a.me.id, b.me.id).n, 0);
});

test('a refusal is never announced, and asking again does not bring the card back', async () => {
  const [a, b] = [await person(), await person()];
  await a.request('social.friend.ask', { to: b.me.id });
  await a.request('social.friend.ask', { to: b.me.id });
  const before = await listOf(a);
  a.clear();
  await b.request('social.friend.answer', { from: a.me.id, yes: false });
  assert.deepEqual((await listOf(b)).asks, []);
  await sleep(150);
  assert.deepEqual(a.got('social.friends'), []);
  assert.deepEqual((await listOf(a)).sent, before.sent);

  b.clear();
  assert.deepEqual(await a.request('social.friend.ask', { to: b.me.id }), { state: 'sent' });
  await a.request('social.friend.cancel', { to: b.me.id });
  assert.deepEqual((await listOf(a)).sent, []);
  assert.deepEqual(await a.request('social.friend.ask', { to: b.me.id }), { state: 'sent' });
  assert.equal((await listOf(a)).sent.length, 1);
  await sleep(150);
  assert.deepEqual(b.got('social.friends').filter(d => d.asks.length), [], 'the refused person asks in vain');
  await refused(b.request('social.friend.answer', { from: a.me.id, yes: true }), /taken back/);

  k.db.run('UPDATE social_asks SET at = at - ? WHERE from_id = ?', 8 * 86400000, a.me.id);
  await a.request('social.friend.ask', { to: b.me.id });
  assert.equal((await listOf(b)).asks.length, 1, 'a week later it may be asked again');
});

test('whoever refused and then asks is a friend at once', async () => {
  const [a, b] = [await person(), await person()];
  await a.request('social.friend.ask', { to: b.me.id });
  await b.request('social.friend.answer', { from: a.me.id, yes: false });
  assert.deepEqual(await b.request('social.friend.ask', { to: a.me.id }), { state: 'friends' });
});

test('taking a request back empties the other list', async () => {
  const [a, b] = [await person(), await person()];
  await a.request('social.friend.ask', { to: b.me.id });
  await b.next('social.friends', d => d.asks.length === 1);
  await a.request('social.friend.cancel', { to: b.me.id });
  await b.next('social.friends', d => d.asks.length === 0, 1000);
  await refused(b.request('social.friend.answer', { from: a.me.id, yes: true }), /taken back/);
  await refused(a.request('social.friend.ask', { to: a.me.id }), /That is you/);
  await refused(a.request('social.friend.ask', { to: 'u_nobody' }), /no account here/);
});

test('ending a friendship ends it on both sides', async () => {
  const [a, b] = [await person(), await person()], events = [];
  await friends(a, b);
  b.clear();
  const off = k.bus.on('social:unfriend', e => events.push(e));
  await a.request('social.friend.drop', { id: b.me.id });
  await b.next('social.friends', d => d.friends.length === 0, 1000);
  await a.request('social.friend.drop', { id: b.me.id });
  assert.equal(events.length, 1);
  await refused(a.request('social.join', { id: b.me.id }), /only join friends/);
  await refused(a.request('social.call', { id: b.me.id }), /only ask friends/);
  off();
});

test('limits: friends, open requests and requests waiting for one person', async () => {
  const [a, b] = [await person(), await person()], at = k.now();
  const many = Array.from({ length: MOST.friends }, (_, i) => k.users._guest(`Crowd ${i}`, 'test').id);
  k.db.tx(() => { for (const id of many) k.db.run('INSERT INTO social_friends VALUES (?, ?, ?), (?, ?, ?)', a.me.id, id, at, id, a.me.id, at); });
  await refused(a.request('social.friend.ask', { to: b.me.id }), /200 friends/);
  await refused(b.request('social.friend.ask', { to: a.me.id }), /no room/);
  const t0 = performance.now();
  assert.equal((await listOf(a)).friends.length, MOST.friends);
  assert.ok(performance.now() - t0 < 250);
  k.db.run('DELETE FROM social_friends WHERE a = ? OR b = ?', a.me.id, a.me.id);

  k.db.tx(() => { for (const id of many.slice(0, MOST.asks)) k.db.run('INSERT INTO social_asks (from_id, to_id, at) VALUES (?, ?, ?)', a.me.id, id, at); });
  await refused(a.request('social.friend.ask', { to: b.me.id }), /Take one back/);
  k.db.run('DELETE FROM social_asks');
  k.db.tx(() => { for (const id of many.slice(0, MOST.asks)) k.db.run('INSERT INTO social_asks (from_id, to_id, at) VALUES (?, ?, ?)', id, b.me.id, at); });
  await refused(a.request('social.friend.ask', { to: b.me.id }), /too many requests/);
  assert.equal((await listOf(b)).asks.length, MOST.asks);
  k.db.run('DELETE FROM social_asks');
});

test('blocked people do not reach each other and vanish from the lists, without a word about who did it', async () => {
  const [a, b, c] = [await person(), await person(), await person()];
  await friends(a, b);
  await c.request('social.friend.ask', { to: a.me.id });
  blocked.add(pair(a.me.id, b.me.id)).add(pair(a.me.id, c.me.id));
  k.bus.emit('accounts:block', { userId: a.me.id, otherId: b.me.id, on: true });
  await b.next('social.friends', d => d.friends.length === 0, 1000);
  assert.deepEqual((await listOf(a)).asks, []);
  assert.deepEqual((await listOf(c)).sent, []);
  assert.deepEqual(k.use('social').friends(a.me.id), []);
  for (const [who, whom] of [[a, b], [b, a]]) {
    for (const [type, data] of [['social.friend.ask', { to: whom.me.id }], ['social.join', { id: whom.me.id }], ['social.call', { id: whom.me.id }]]) {
      await refused(who.request(type, data), new RegExp(`^${whom.me.name} cannot be reached\\.$`));
    }
    await refused(who.request('social.friend.find', { name: whom.me.name }), /^Nobody here is called/);
  }
  await quiet(b);
  await a.enter((await world('Behind the Wall')).id);
  await sleep(400);
  assert.deepEqual(b.got('social.presence'), []);
  blocked.clear();
  assert.equal((await listOf(b)).friends.length, 1, 'lifting the block brings the friendship back');
});

test('deleted people are skipped and their lines are cleaned up', async () => {
  const [a, b, c] = [await person(), await person(), await person()], at = k.now();
  await friends(a, b);
  await c.request('social.friend.ask', { to: a.me.id });
  k.db.run('INSERT INTO social_friends VALUES (?, ?, ?)', a.me.id, 'u_gone', at);
  k.db.run('INSERT INTO social_asks (from_id, to_id, at) VALUES (?, ?, ?), (?, ?, ?)', 'u_gone', a.me.id, at, a.me.id, 'u_gone', at);
  const mine = await listOf(a);
  assert.deepEqual([mine.friends.length, mine.asks.length, mine.sent.length], [1, 1, 0]);
  await refused(a.request('social.friend.answer', { from: 'u_gone', yes: true }), /no account here/);

  a.clear();
  k.bus.emit('user:remove', { user: { id: b.me.id, name: b.me.name } });
  await a.next('social.friends', d => d.friends.length === 0, 1000);
  assert.equal(k.db.get('SELECT count(*) AS n FROM social_friends WHERE a = ? OR b = ?', b.me.id, b.me.id).n, 0);
});

test('people are found by their whole name', async () => {
  const [a, b] = [await person(), await person()];
  const { person: found } = await a.request('social.friend.find', { name: ` ${b.me.name.toUpperCase()} ` });
  assert.equal(found.id, b.me.id);
  assert.equal('worldId' in found, false);
  await refused(a.request('social.friend.find', { name: b.me.name.slice(0, 3) }), /Nobody here is called/);
  await refused(a.request('social.friend.find', { name: a.me.name }), /That is you/);
});

test('one trip is one message, and the traveller sees the friends from the new place', async () => {
  const [a, b] = [await person(), await person()], there = await world('Neon Canyon');
  await friends(a, b);
  await quiet(a, b);
  await b.enter(there.id);
  await sleep(1000);
  assert.deepEqual(a.got('social.presence').map(m => [m.id, m.place.state, m.place.world?.name, m.place.join]), [[b.me.id, 'online', 'Neon Canyon', true]]);
  assert.deepEqual(b.got('social.presence').map(m => [m.id, m.place.state, m.place.world?.name]), [[a.me.id, 'online', 'Overglass']]);
  a.clear();
  await b.enter('overglass');
  assert.equal((await a.next('social.presence', null, 1000)).place.state, 'here');
  await sleep(700);
  assert.deepEqual(a.got('social.presence'), []);
});

test('coming and going is told once, and a reloaded page is no news', async () => {
  const [a, b] = [await person(), await person()];
  await friends(a, b);
  await quiet(a);
  await b.close();
  await b.reconnect();
  await b.enter('overglass');
  await sleep(1200);
  assert.deepEqual(a.got('social.presence'), []);
  await b.close();
  const gone = await a.next('social.presence', null, 4000);
  assert.equal(gone.place.state, 'offline');
  assert.ok(Math.abs(gone.place.seen - k.now()) < 10000);
  await b.reconnect();
  await b.enter('overglass');
  assert.equal((await a.next('social.presence', null, 3000)).place.state, 'here');
});

test('with sharing off, or in a closed world, no name and no id of the world leaves the server', async () => {
  const [a, b] = [await person(), await person()], open = await world('Lantern Garden'), closed = await world('Secret Cellar', 'private', b.me.id);
  await friends(a, b);
  const wire = [];
  a.ws.on('message', (data, binary) => { if (!binary) wire.push(data.toString('utf8')); });
  const silent = (w, why) => assert.ok(!wire.some(text => text.includes(w.name) || text.includes(w.id)), why);

  assert.deepEqual(await b.request('social.share', { on: false }), { share: false });
  await quiet(a);
  await b.enter(open.id);
  await sleep(500);
  const hidden = (await listOf(a)).friends[0];
  assert.deepEqual([hidden.place.state, hidden.place.world, hidden.place.join, 'worldId' in hidden], ['online', null, false, false]);
  await a.request('social.friend.find', { name: b.me.name });
  silent(open, 'sharing is off');
  await refused(a.request('social.join', { id: b.me.id }), /does not show where they are/);

  await b.request('social.share', { on: true });
  assert.equal((await a.next('social.presence', m => m.place.world, 1000)).place.world.name, 'Lantern Garden');
  circles[`${b.me.id} where`] = 'nobody';
  assert.equal((await listOf(a)).friends[0].place.world, null, 'the privacy page of the account counts too');
  circles = {};

  wire.length = 0;
  await b.enter(closed.id);
  await a.next('social.presence', m => !m.place.world, 1000);
  await listOf(a);
  silent(closed, 'the world is closed');
  await refused(a.request('social.join', { id: b.me.id }), /private world/);

  a.clear();
  k.worlds.update(closed.id, { visibility: 'public' });
  assert.equal((await a.next('social.presence', null, 1000)).place.world.name, 'Secret Cellar', 'opening the world is news');
});

test('joining lands beside the friend, in the same instance', async () => {
  const [a, b] = [await person(), await person()], there = await world('Copper Yard');
  await friends(a, b);
  await k.rooms.open(there.id, { instance: 'main-2' });
  await k.rooms.send(b.me.id, there.id, { instance: 'main-2' });
  await b.next('world.ready', null, 15000);
  a.clear();
  const answer = await a.request('social.join', { id: b.me.id });
  assert.equal(answer.world.name, 'Copper Yard');
  const [pa, pb] = [k.rooms.playerOf(a.me.id), k.rooms.playerOf(b.me.id)];
  assert.equal(pa.room, pb.room);
  assert.equal(pa.room.instance, 'main-2');
  assert.ok(Math.hypot(pa.x - pb.x, pa.y - pb.y, pa.z - pb.z) < 2.5);
});

test('private rounds, strangers and people who are away cannot be joined', async () => {
  const [a, b, c] = [await person(), await person(), await person()];
  await friends(a, b);
  await refused(a.request('social.join', { id: c.me.id }), /only join friends/);
  const there = await world('Round Table');
  await k.rooms.open(there.id, { instance: 'round-7', members: [b.me.id] });
  await k.rooms.send(b.me.id, there.id, { instance: 'round-7' });
  await refused(a.request('social.join', { id: b.me.id }), /private round/);
  await refused(b.request('social.call', { id: a.me.id }), /private round/);
  await b.close();
  await sleep(50);
  await refused(a.request('social.join', { id: b.me.id }), /not online right now/);
  await refused(a.request('social.call', { id: b.me.id }), /not online right now/);
});

test('a call brings the friend over, even when places are not shown', async () => {
  const [a, b] = [await person(), await person()], there = await world('Glass Attic'), hidden = await world('Locked Attic', 'private');
  await friends(a, b);
  await b.request('social.share', { on: false });
  await b.enter(there.id);
  await refused(a.request('social.join', { id: b.me.id }), /does not show/);
  await b.request('social.call', { id: a.me.id });
  const call = await a.next('social.called', null, 1000);
  assert.deepEqual([call.from.id, 'worldId' in call.from, call.world], [b.me.id, false, { id: there.id, name: 'Glass Attic' }]);
  await refused(b.request('social.call', { id: a.me.id }), /a moment ago/);
  await a.request('social.join', { id: b.me.id });
  assert.equal(k.rooms.ofUser(a.me.id), k.rooms.ofUser(b.me.id));
  await k.rooms.send(b.me.id, hidden.id);
  await refused(b.request('social.call', { id: a.me.id }), /Only the builders/);
  await refused(a.request('social.join', { id: b.me.id }), /does not show/, 'a call counts once');
  circles[`${a.me.id} invite`] = 'nobody';
  await refused(b.request('social.call', { id: a.me.id }), /cannot be reached/);
  circles = {};
});

test('a call opens one\'s own private world, for one visit, and the module worlds rings when it is there', async () => {
  const [a, b] = [await person(), await person()], den = await world('The Den', 'private', b.me.id);
  await friends(a, b);
  await b.enter(den.id);
  await refused(a.request('social.join', { id: b.me.id }), /private world/);
  await b.request('social.call', { id: a.me.id });
  assert.equal((await a.next('social.called')).world.name, 'The Den');
  await a.request('social.join', { id: b.me.id });
  assert.equal(k.rooms.ofUser(a.me.id), k.rooms.ofUser(b.me.id));
  await refused(b.request('social.call', { id: a.me.id }), /here already/);
  await a.enter('overglass');
  await refused(a.request('social.join', { id: b.me.id }), /private world/, 'a call counts once');

  const rung = [];
  k._provide('test', 'worlds', { bring: () => null, call: (...who) => { rung.push(who); if (rung.length > 1) k.fail('You have just asked them.'); } });
  try {
    a.clear();
    await b.request('social.call', { id: a.me.id });
    assert.deepEqual(rung, [[den.id, b.me.id, a.me.id]]);
    await refused(b.request('social.call', { id: a.me.id }), /just asked them/);
    assert.equal(a.got('social.called').length, 0, 'one card, not two');
  } finally { k._release('test'); }
});

test('a new name reaches the friends', async () => {
  const [a, b] = [await person(), await person()];
  await friends(a, b);
  await quiet(a);
  await b.request('me.update', { name: 'Marigold' });
  const m = await a.next('social.presence', null, 2000);
  assert.deepEqual([m.id, m.person.name, 'worldId' in m.person, m.place.state], [b.me.id, 'Marigold', false, 'here']);
});
