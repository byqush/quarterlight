// Copies of a world, groups that stay together, and watching somebody: the real server with real sockets.
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { server, sleep } from '../../../tools/testkit.mjs';
import { MOST, TIME, copyNumber } from '../shared/messages.js';
import { landingLine, listOf } from '../client/copies.js';

let s, k, net, serial = 0;
before(async () => { s = await server({ only: ['core', 'accounts', 'social', 'net'] }); k = s.kernel; net = k.use('net'); });
after(() => s?.stop());

const until = async (fn, what, ms = 4000) => {
  for (const end = performance.now() + ms; ;) {
    const v = await fn();
    if (v) return v;
    if (performance.now() > end) assert.fail(`waited ${ms} ms for ${what}`);
    await sleep(15);
  }
};
const crowd = (n, name) => Promise.all(Array.from({ length: n }, (_, i) => s.client({ name: `${name} ${++serial}x${i}`, keepChunks: false })));
const ids = people => people.map(p => p.me.id);
const world = (rules = {}, more = {}) => k.worlds.create({ name: `Yard ${++serial}`, template: 'core:meadow', ownerId: null, visibility: 'public', rules, ...more });
const roomOf = c => k.rooms.ofUser(c.me.id);
const leaveAll = people => Promise.all(people.map(p => p.close()));
async function befriend(a, b) {
  await a.request('social.friend.ask', { to: b.me.id });
  await b.request('social.friend.answer', { from: a.me.id, yes: true });
  assert.ok(k.use('social').friends(a.me.id).includes(b.me.id), 'they are friends');
}
/** Nobody stands inside somebody else. */
function apart(people, least = 0.6) {
  const bodies = people.map(c => k.rooms.playerOf(c.me.id));
  for (let i = 0; i < bodies.length; i++) for (let j = 0; j < i; j++) {
    const a = bodies[i], b = bodies[j], d = Math.hypot(a.x - b.x, a.z - b.z);
    assert.ok(d >= least || Math.abs(a.y - b.y) > 1.8, `${a.name} and ${b.name} stand ${d.toFixed(2)} m apart`);
  }
}

// ── groups ────────────────────────────────────────────────────────────────
test('twelve people and five free places: they end in one room, also while strangers pour in', async () => {
  const w = await world({ maxPlayers: 16 }), first = await crowd(11, 'Early'), group = await crowd(12, 'Group'), strangers = await crowd(8, 'Stranger');
  for (const c of first) await c.enter(w.id);
  assert.equal(k.rooms.byWorld(w.id)[0].players.size, 11);

  const gathered = net.gather(ids(group), w.id), pouring = Promise.all(strangers.map(c => c.enter(w.id)));
  const { room, moved, left } = await gathered;
  await pouring;
  assert.deepEqual(left, []);
  assert.deepEqual(moved, ids(group));
  assert.equal(new Set(group.map(roomOf)).size, 1, 'one room');
  assert.equal(roomOf(group[0]), room);
  assert.notEqual(room.instance, 'main');
  apart(group);
  for (const r of k.rooms.byWorld(w.id)) assert.ok(r.players.size <= 16, `${r.instance} holds ${r.players.size}`);
  assert.equal(k.rooms.byWorld(w.id).reduce((n, r) => n + r.players.size, 0), 31, 'nobody was lost');
  await leaveAll([...first, ...group, ...strangers]);
});

test('kept places count as taken for strangers, and end by themselves', async () => {
  const w = await world({ maxPlayers: 4 }), [a, b, c, d] = await crowd(4, 'Keeper'), room = await k.rooms.open(w.id), t = k.rooms._travel;
  assert.equal(t.keep(room, ids([a, b, c])), true);
  assert.equal(t.keep(room, [d.me.id, 'u_nobody']), false, 'all or nothing');
  await d.enter(w.id);
  assert.equal(roomOf(d), room, 'the last free place');
  const [e] = await crowd(1, 'Late');
  await e.enter(w.id);
  assert.equal(roomOf(e).instance, 'main-2', 'the kept places are not for others');
  assert.equal(t.awaited(room), true);
  t.keep(room, ids([a, b, c]), 200);                       // the same places again, for a shorter time: a slow machine must not matter above
  await until(() => !t.awaited(room), 'the end of the time');
  await e.enter(w.id, { instance: 'main' });
  assert.equal(roomOf(e), room, 'given away after the time');
  await leaveAll([a, b, c, d, e]);
});

test('a place is kept as long as this module says', async () => {
  const w = await world({ maxPlayers: 1 }), [a, b] = await crowd(2, 'Clock'), room = await k.rooms.open(w.id), { keep, hasSpace, sweep } = k.rooms._travel, from = k.now();
  keep(room, [a.me.id]);
  sweep(from + TIME.reserve - 500);
  assert.equal(hasSpace(room, b.me), false);
  sweep(from + TIME.reserve + 500);
  assert.equal(hasSpace(room, b.me), true);
  await leaveAll([a, b]);
});

test('everybody who could not come is named, with a reason', async () => {
  const w = await world({ maxPlayers: 3 }), people = await crowd(5, 'Named'), [a, b, c, d, gone] = people;
  k.worlds.setRole(w.id, d.me.id, 'banned');
  await gone.close();
  await until(() => !k.users.isOnline(gone.me.id), 'the goodbye');
  const [extra] = await crowd(1, 'Extra');
  const { moved, left, room } = await net.gather([gone.me.id, 'u_unknown', d.me.id, a.me.id, a.me.id, b.me.id, c.me.id, extra.me.id], w.id);
  assert.deepEqual(moved, ids([a, b, c]));
  assert.equal(room.players.size, 3);
  assert.deepEqual(left.map(l => l.id), [gone.me.id, 'u_unknown', d.me.id, extra.me.id]);
  assert.match(left[0].reason, /not online right now/);
  assert.match(left[2].reason, /not welcome/);
  assert.match(left[3].reason, /holds 3 people at most/);
  assert.equal((await net.gather([gone.me.id], w.id)).room, null);
  assert.ok(MOST.group >= 30);
  await assert.rejects(net.gather([a.me.id], 'w_nowhere'), /no longer here/);
  await leaveAll([a, b, c, d, extra]);
});

test('two calls at once: the later one counts, and nobody is in two places', async () => {
  const [one, two] = [await world(), await world()], people = await crowd(5, 'Torn'), [a, b, c, d, e] = ids(people);
  const [first, second] = await Promise.all([net.gather([a, b, c], one.id), net.gather([c, d, e], two.id)]);
  assert.deepEqual(first.moved, [a, b]);
  assert.deepEqual(first.left.map(l => l.id), [c]);
  assert.match(first.left[0].reason, /went somewhere else/);
  assert.deepEqual(second.moved, [c, d, e]);
  assert.equal(k.rooms.ofUser(c).world.id, two.id);
  for (const room of k.rooms.all()) assert.equal(k.rooms._travel.awaited(room), false, 'no place stays kept');
  await leaveAll(people);
});

test('nobody keeps a place in a world that opens while they go elsewhere', async () => {
  const [small, big] = [await world({ maxPlayers: 1 }), await world()], people = await crowd(2, 'Away'), [ann, ben] = people;
  await k.rooms.open(big.id);
  const [first, second] = await Promise.all([net.gather([ann.me.id], small.id), net.gather([ann.me.id], big.id)]);
  assert.deepEqual([first.moved, second.moved], [[], [ann.me.id]]);
  const [room] = k.rooms.byWorld(small.id);
  assert.equal(k.rooms._travel.awaited(room), false);
  await ben.enter(small.id);
  assert.equal(roomOf(ben), room, 'the one place is free, no second copy is opened');
  await leaveAll(people);
});

test('a private round of its own, places around a spot, and who is there already', async () => {
  const w = await world(), people = await crowd(9, 'Round'), [stranger] = await crowd(1, 'Curious'), [x, y, z] = w.spawn;
  const { room, left } = await net.gather(ids(people), w.id, { private: true, at: [x + 6, y, z, 1] });
  assert.deepEqual(left, []);
  assert.equal(copyNumber(room.instance), null);
  assert.equal(room.members.size, 9);
  apart(people);
  for (const c of people) { const p = k.rooms.playerOf(c.me.id); assert.ok(Math.hypot(p.x - x - 6, p.z - z) < 5 && p.yaw === 1, 'around the spot'); }
  await assert.rejects(stranger.enter(w.id, { instance: room.instance }), /private round/);
  assert.deepEqual(net.copies(w.id), [], 'a round is not a copy');
  await assert.rejects(net.gather(ids(people), w.id, { private: true, instance: 'main-2' }), /anybody may enter/);

  const still = k.rooms.playerOf(people[0].me.id), at = [still.x, still.z];
  const again = await net.gather([people[0].me.id, stranger.me.id], w.id, { instance: room.instance });
  assert.equal(again.room, room);
  assert.deepEqual([still.x, still.z], at, 'whoever is there stays put');
  assert.equal(roomOf(stranger), room, 'invited by the round');
  apart([...people, stranger]);
  await leaveAll([...people, stranger]);
});

// ── copies ────────────────────────────────────────────────────────────────
test('the copies, how full they are, and the friends one may see', async () => {
  const w = await world({ maxPlayers: 2 }), [ann, ben, cat, dan] = await crowd(4, 'Copy');
  for (const c of [ben, dan, ann, cat]) await c.enter(w.id);
  assert.deepEqual([ben, dan, ann, cat].map(c => copyNumber(roomOf(c).instance)), [1, 1, 2, 2]);
  await befriend(ann, ben);
  await befriend(ann, cat);
  const look = () => ann.request('net.copies'), names = d => d.copies.map(c => c.friends.map(f => f.id));
  let d = await look();
  assert.equal(d.here, 'main-2');
  assert.deepEqual(d.copies.map(c => [c.number, c.people, c.most, c.full]), [[1, 2, 2, true], [2, 2, 2, false]]);
  assert.deepEqual(names(d), [[ben.me.id], [cat.me.id]]);
  assert.deepEqual(Object.keys(d.copies[0].friends[0]).sort(), ['color', 'id', 'name']);

  await assert.rejects(ann.enter(w.id, { instance: 'main' }), /full by now/);
  assert.equal(copyNumber(roomOf(ann).instance), 2, 'she stays where she was');

  await ben.request('accounts.privacy', { patch: { where: 'nobody' } });
  assert.deepEqual(names(await look()), [[], [cat.me.id]], 'who hides the place is not shown');
  await ben.request('accounts.privacy', { patch: { where: 'friends' } });
  assert.deepEqual(names(await look()), [[ben.me.id], [cat.me.id]]);
  await cat.request('accounts.block', { id: ann.me.id, on: true });
  assert.deepEqual(names(await look()), [[ben.me.id], []], 'nor who has blocked her');

  await dan.close();
  await until(() => k.rooms.byWorld(w.id)[0].players.size === 1, 'the free place');
  const p = k.rooms.playerOf(ann.me.id), spot = [p.x + 0.4, p.y, p.z];
  await ann.enter(w.id, { instance: 'main', at: spot });
  assert.equal(roomOf(ann), roomOf(ben));
  assert.ok(Math.hypot(ann.you.x - spot[0], ann.you.z - spot[2]) < 0.01, 'on the same spot as in the other copy');
  await leaveAll([ann, ben, cat]);
});

test('the line for whoever lands in copy 2', () => {
  const copy = (number, friends = [], full = false) => ({ instance: number === 1 ? 'main' : `main-${number}`, number, friends: friends.map(name => ({ name })), full });
  assert.equal(landingLine({ here: 'main', copies: [copy(1)] }), null);
  assert.equal(landingLine({ here: 'round_1', copies: [copy(1)] }), null);
  assert.equal(landingLine({ here: 'main-2', copies: [copy(1, ['Ben'], true), copy(2)] }), 'Room 1 is full, so this is room 2. Ben is in room 1.');
  assert.equal(landingLine({ here: 'main-2', copies: [copy(1, ['Ben', 'Cat']), copy(2)] }), 'This is room 2 of this world. Ben and Cat are in room 1.');
  assert.equal(landingLine({ here: 'main-2', copies: [copy(1), copy(2, ['Dan'])] }), 'This is room 2 of this world. Dan is here too.');
  assert.equal(listOf(['A', 'B', 'C', 'D', 'E']), 'A, B and 3 more');
});

// ── watching ──────────────────────────────────────────────────────────────
const eye = c => k.rooms.playerOf(c.me.id)?._eye ?? null, body = c => k.rooms.playerOf(c.me.id);
async function together(n, name, w) {
  const place = w ?? await world(), people = await crowd(n, name);
  for (const c of people) await c.enter(place.id);
  return people;
}

test('watching: the eyes, the count, and the end of it', async () => {
  const [ann, ben, cat] = await together(3, 'Eye');
  assert.deepEqual(await ann.request('net.watch', { id: ben.me.id }), { id: ben.me.id });
  assert.equal(eye(ann), body(ben));
  assert.deepEqual(await ben.next('net.watched'), { count: 1, names: [ann.me.name] });
  await cat.next('player.update', d => d.id === ben.me.id && d.patch.extra?.watched === 1);
  await cat.request('net.watch', { id: ben.me.id });
  assert.equal((await ben.next('net.watched')).count, 2);
  assert.deepEqual(net.watchers(ben.me.id).sort(), ids([ann, cat]).sort());
  await cat.request('net.unwatch');
  assert.equal((await ben.next('net.watched')).count, 1);
  assert.equal(eye(cat), null);
  await assert.rejects(ann.request('net.watch', { id: ann.me.id }), /That is you/);
  await assert.rejects(ann.request('net.watch', { id: 'u_nobody' }), /not here any more/);

  await ben.close();
  assert.match((await ann.next('net.watching')).reason, /has left/);
  assert.equal(eye(ann), null);
  await leaveAll([ann, cat]);
});

test('switched off, it ends at once and nobody can begin; the switch is remembered', async () => {
  const w = await world(), [ann, ben] = await together(2, 'Shy', w);
  await ann.request('net.watch', { id: ben.me.id });
  await ben.request('net.watchable', { on: false });
  assert.deepEqual(await ann.next('net.watching'), { id: null, reason: `${ben.me.name} cannot be watched right now.` });
  assert.equal(eye(ann), null);
  await assert.rejects(ann.request('net.watch', { id: ben.me.id }), /cannot be watched/);
  assert.throws(() => net.watch(ann.me.id, ben.me.id), /cannot be watched/, 'nor for a module');
  await ben.enter('overglass');
  await ben.enter(w.id);
  assert.equal(body(ben)._extra.unwatched, true);
  await assert.rejects(ann.request('net.watch', { id: ben.me.id }), /cannot be watched/);
  await ben.request('net.watchable', { on: true });
  await ann.request('net.watch', { id: ben.me.id });
  await leaveAll([ann, ben]);
});

test('a block ends it, and the sentence does not say who wanted it', async () => {
  const [ann, ben] = await together(2, 'Cross');
  await ann.request('net.watch', { id: ben.me.id });
  await ben.request('accounts.block', { id: ann.me.id, on: true });
  assert.equal((await ann.next('net.watching')).reason, `${ben.me.name} cannot be watched right now.`);
  await assert.rejects(ann.request('net.watch', { id: ben.me.id }), /cannot be watched right now/);
  await leaveAll([ann, ben]);
});

test('no chains and no circles', async () => {
  const [ann, ben, cat, dan] = await together(4, 'Ring');
  await ann.request('net.watch', { id: ben.me.id });
  await assert.rejects(ben.request('net.watch', { id: ann.me.id }), /is watching you/);
  await ben.request('net.watch', { id: cat.me.id });
  const word = await ann.next('net.watching');
  assert.equal(word.id, cat.me.id, 'whoever watched Ben sees what Ben sees');
  assert.match(word.reason, /and so are you/);
  assert.deepEqual(await dan.request('net.watch', { id: ben.me.id }), { id: cat.me.id });
  assert.deepEqual([ann, ben, dan].map(eye), [body(cat), body(cat), body(cat)]);
  assert.deepEqual(net.watchers(ben.me.id), []);
  await assert.rejects(cat.request('net.watch', { id: ann.me.id }), /is watching you/);
  await leaveAll([ann, ben, cat, dan]);
});

test('through a door: along when it is open, with a sentence when it is not', async () => {
  const [open, shut, full] = [await world(), await world({}, { visibility: 'private' }), await world({ maxPlayers: 1 })], [ann, ben] = await together(2, 'Door');
  await ann.request('net.watch', { id: ben.me.id });
  await ben.enter(open.id);
  assert.equal((await ann.next('world.enter', d => d.world.id === open.id)).world.id, open.id);
  assert.deepEqual(await ann.next('net.watching'), { id: ben.me.id, reason: null });
  assert.equal(eye(ann), body(ben));
  assert.equal(body(ben)._extra.watched, 1);

  await k.rooms.send(ben.me.id, shut.id);
  assert.match((await ann.next('net.watching')).reason, /a world that is closed to you/);
  assert.equal(roomOf(ann).world.id, open.id);

  await ben.enter(open.id);
  await ann.request('net.watch', { id: ben.me.id });
  await ben.enter(full.id);
  assert.match((await ann.next('net.watching')).reason, /it is full there/);
  assert.equal(net.copies(full.id).length, 1, 'no copy is opened for a watcher');

  await ben.enter(open.id);
  await ann.request('net.watch', { id: ben.me.id });
  await ben.request('accounts.privacy', { patch: { where: 'nobody' } });
  await ben.enter('overglass');
  assert.match((await ann.next('net.watching')).reason, /has left/, 'who hides the place is not followed');
  assert.equal(roomOf(ann).world.id, open.id);
  await leaveAll([ann, ben]);
});

test('nobody follows into an unlisted world and learns its address, except those whom Join would take', async () => {
  const [ann, ben, cat] = await together(3, 'Quiet'), start = roomOf(ann).world.id;
  const quiet = await k.worlds.create({ name: 'Quiet Corner', template: 'core:meadow', ownerId: ann.me.id, visibility: 'unlisted' }), house = await world({}, { visibility: 'unlisted' });
  await befriend(ann, cat);
  await ben.request('net.watch', { id: ann.me.id }); await cat.request('net.watch', { id: ann.me.id });
  await ann.enter(quiet.id);
  const { id, reason } = await ben.next('net.watching', d => d.id === null);
  assert.equal(id, null);
  assert.match(reason, /only opens with its address/);
  assert.ok(!reason.includes('Quiet Corner'), 'and its name is not told');
  await until(() => roomOf(cat)?.world.id === quiet.id, 'a friend to come along');
  assert.equal(roomOf(ben).world.id, start);
  assert.ok(!JSON.stringify(ben.got('world.enter')).includes(quiet.slug));
  // whoever has the address and is in there already goes along from copy to copy
  await ben.enter(quiet.id);
  await ben.request('net.watch', { id: ann.me.id });
  const second = await k.rooms.open(quiet.id, { instance: 'main-2' });
  await k.rooms.send(ann.me.id, quiet.id, { instance: 'main-2' });
  await until(() => roomOf(ben) === second, 'the stranger to follow into the second copy');
  await ben.request('net.unwatch', {});
  await ben.enter(start);
  // the unlisted worlds of the house belong to nobody and are for everybody
  await ann.enter(start);
  await ben.request('net.watch', { id: ann.me.id });
  await ann.enter(house.id);
  await until(() => roomOf(ben)?.world.id === house.id, 'the stranger to come along');
  await leaveAll([ann, ben, cat]);
});

test('two doors in a row, and a watcher who goes away alone', async () => {
  const [one, two] = [await world(), await world()], [ann, ben, cat] = await together(3, 'Quick');
  await ann.request('net.watch', { id: ben.me.id });
  await cat.request('net.watch', { id: ben.me.id });
  await k.rooms.send(ben.me.id, one.id);
  await k.rooms.send(ben.me.id, two.id);
  await until(() => roomOf(ann)?.world.id === two.id && roomOf(cat)?.world.id === two.id && eye(ann) === body(ben) && eye(cat) === body(ben), 'both to catch up');
  apart([ann, cat]);
  await until(() => body(ben)._extra.watched === 2, 'the count');
  await ann.enter(one.id);
  assert.deepEqual(net.watchers(ben.me.id), [cat.me.id]);
  assert.equal(eye(ann), null);
  await leaveAll([ann, ben, cat]);
});

test('lines that break: a lost watcher does not count, a lost friend stays in the picture', async () => {
  const [ann, ben] = await together(2, 'Line');
  await ann.request('net.watch', { id: ben.me.id });
  await ben.next('net.watched', d => d.count === 1);
  ann.ws.terminate();
  assert.equal((await ben.next('net.watched')).count, 0);
  await ann.reconnect();
  await ann.next('world.enter');
  await ann.request('net.watch', { id: ben.me.id });
  ben.ws.terminate();
  await until(() => body(ben)._lostAt, 'the break');
  assert.equal(eye(ann), body(ben));
  await ben.reconnect();
  assert.deepEqual(await ben.next('net.watched', d => d.count === 1), { count: 1, names: [ann.me.name] });
  assert.equal(eye(ann), body(ben));
  await leaveAll([ann, ben]);
});

test('a module begins and ends it, and the screen of the watcher is told', async () => {
  const [ann, ben] = await together(2, 'Arena');
  net.watch(ann.me.id, ben.me.id);
  assert.deepEqual(await ann.next('net.watching'), { id: ben.me.id, reason: null });
  net.unwatch(ann.me.id);
  assert.deepEqual(await ann.next('net.watching'), { id: null, reason: null });
  assert.equal(eye(ann), null);
  await leaveAll([ann, ben]);
});
