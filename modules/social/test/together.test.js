// Coming to each other: a free place beside a friend for everybody who comes, one yes that brings into the party too, and who is online in other worlds.
import test, { after, before, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { server, sleep } from '../../../tools/testkit.mjs';
import { MESSAGES, MOST } from '../shared/messages.js';

let s, k, square, den, all, ann, bob, cat, dan, eve;
const idOf = c => c.me.id, body = c => k.rooms.playerOf(idOf(c)), partyOf = c => k.use('social').party(idOf(c));
const says = (c, call = {}) => c.request('social.join', { id: call.from, yes: true });
const world = (name, opts) => k.worlds.create({ name, template: 'core:studio', ownerId: idOf(ann), visibility: 'public', ...opts });
async function join(leader, ...others) {
  for (const c of others) {
    await leader.request('social.party.invite', { to: idOf(c) });
    await c.request('social.party.answer', { party: (await c.next('social.party.invited', d => !d.off)).party, yes: true });
  }
}
/** Asks somebody to come, and gives back what their card says. */
async function call(from, to) {
  await from.request('social.call', { id: idOf(to) });
  const { party, world: { name } } = await to.next('social.called');
  return { from: idOf(from), party, name };
}
/** Metres between the two who stand closest to each other. */
function closest(people) {
  let least = Infinity;
  people.forEach((a, i) => people.slice(i + 1).forEach(b => { const p = body(a), q = body(b); least = Math.min(least, Math.hypot(p.x - q.x, p.y - q.y, p.z - q.z)); }));
  return least;
}

before(async () => {
  for (const type of ['social.join', 'social.call', 'social.party.invite', 'social.party.answer', 'social.elsewhere']) MESSAGES[type].rate = [200, 1];
  s = await server({ only: ['core', 'social'] });
  k = s.kernel;
  all = [ann, bob, cat, dan, eve] = await Promise.all(['Ann', 'Bob', 'Cat', 'Dan', 'Eve'].map(name => s.client({ name, keepChunks: false })));
  for (const a of all) for (const b of all) if (a !== b && a !== eve && b !== eve) k.db.run('INSERT INTO social_friends VALUES (?, ?, ?)', idOf(a), idOf(b), k.now());       // Eve knows nobody
  square = await world('Square');
  den = await world('Den', { visibility: 'private' });
  await Promise.all(all.map(c => c.enter(square.id)));
});
after(() => s?.stop());
afterEach(async () => {
  for (const c of all) {
    if (partyOf(c)) await c.request('social.party.leave');
    if (k.rooms.ofUser(idOf(c)).world.id !== square.id) await c.enter(square.id);
  }
  await sleep(60);
  for (const c of all) c.clear();
});

test('everybody who comes to the same friend gets a place of their own, one after the other and all at once', async () => {
  const garden = await world('Garden'), guests = [bob, cat, dan];
  await ann.enter(garden.id);
  for (const c of guests) await c.request('social.join', { id: idOf(ann) });
  assert.ok(closest([ann, ...guests]) >= 0.9, `${closest([ann, ...guests])} m`);
  for (const c of guests) await c.enter(square.id);
  await Promise.all(guests.map(c => c.request('social.join', { id: idOf(ann) })));
  assert.ok(closest([ann, ...guests]) >= 0.9, `all at once: ${closest([ann, ...guests])} m`);
  for (const c of guests) assert.ok(Math.hypot(body(c).x - body(ann).x, body(c).z - body(ann).z) < 3.5, 'and beside her');
});

test('beside somebody who floats there is a place in the air for each, and under somebody who flies one on the ground', () => {
  const { room, x, y, z } = body(ann), p = { x, y: 60, z, yaw: 0, mode: 'walk' }, people = [p], old = room.list;
  assert.ok(Math.abs(k.use('social').beside(room, { ...p, y: y + 20, mode: 'fly' })[1] - y) < 1.5, 'nobody falls who cannot fly');
  try {
    for (let i = 0; i < 10; i++) {
      room.list = people;
      const [px, py, pz] = k.use('social').beside(room, p);
      assert.ok(Math.abs(py - p.y) < 0.1, 'at the same height');
      assert.ok(people.every(q => Math.hypot(q.x - px, q.z - pz) >= 0.9), `place ${i + 1} is free`);
      people.push({ x: px, y: py, z: pz });
    }
  } finally { room.list = old; }
});

test('one yes to somebody in a party brings there and into the party, also into a private world', async () => {
  await join(ann, bob);
  await ann.enter(den.id);
  const asked = await call(ann, cat);
  assert.deepEqual([asked.party, asked.name], [true, 'Den'], 'the card says so before');
  assert.equal(partyOf(cat), null);
  await says(cat, asked);
  assert.equal(body(cat).room, body(ann).room);
  assert.deepEqual(partyOf(cat).members, [ann, bob, cat].map(idOf));
  await sleep(80);
  assert.equal(cat.got('social.party.invited').length + cat.got('social.party.move').length, 0, 'no second question and no second journey');
});

test('whoever comes to a member stays with that member, even when the leader is somewhere else', async () => {
  await join(ann, bob);
  await bob.request('social.party.follow', { on: false });
  await ann.enter(den.id);
  await cat.enter((await world('Pier')).id);
  await says(cat, await call(bob, cat));
  assert.equal(partyOf(cat).leader, idOf(ann));
  await sleep(80);
  assert.equal(cat.got('social.party.move').length, 0);
  assert.equal(body(cat).room, body(bob).room);
});

test('nobody joins a party that the card did not speak of', async () => {
  const pier = await world('Pier Two');
  await cat.enter(pier.id);
  const alone = await call(ann, cat);
  assert.equal(alone.party, false, 'she travels alone');
  await join(ann, bob);
  await says(cat, alone);
  assert.equal(partyOf(cat), null, 'the party began after the question');

  await dan.enter(pier.id);
  await call(ann, dan);
  await dan.request('social.join', { id: idOf(ann) });
  assert.equal(partyOf(dan), null, 'Join in the list of friends is not the yes on the card');

  await join(cat, dan);
  await dan.enter(pier.id);
  const other = await call(bob, dan);
  assert.equal(other.party, false, 'who travels with others keeps their party');
  await says(dan, other);
  assert.equal(partyOf(dan).id, partyOf(cat).id);
});

test('a party that is full takes nobody, and its question does not promise it', async () => {
  const most = MOST.party;
  await join(ann, bob);
  await cat.enter((await world('Quay')).id);
  try {
    MOST.party = 2;
    assert.equal((await call(ann, cat)).party, false);
  } finally { MOST.party = most; }
});

test('whoever says yes to a party that is over by then stands beside the one who asked, and is told', async () => {
  await join(bob, ann);                                      // Cat has not answered Ann's last question yet, so Bob asks
  await cat.enter((await world('Quay Two')).id);
  const asked = await call(bob, cat);
  assert.equal(asked.party, true);
  await ann.request('social.party.leave');
  await says(cat, asked);
  assert.equal(body(cat).room, body(bob).room);
  assert.equal(partyOf(cat), null);
  await cat.next('notice', d => /You came to Bob, but not into the party/.test(d.text));
});

test('the page Here learns who is online in other worlds and why a place has no name', async () => {
  const seen = async who => {
    const { people, more } = await who.request('social.elsewhere');
    return [people.map(p => [p.name, p.place.world?.name ?? p.place.why, p.close]), more];
  };
  assert.deepEqual(await seen(bob), [[], 0], 'everybody is here');
  await ann.enter(den.id);
  await cat.enter((await world('Lantern Garden')).id);
  assert.deepEqual(await seen(bob), [[['Ann', 'private', true], ['Cat', 'Lantern Garden', true]], 0]);
  assert.deepEqual(await seen(eve), [[['Ann', 'private', false], ['Cat', 'Lantern Garden', false]], 0], 'somebody without friends is not told that nobody is there');
  await cat.request('social.share', { on: false });
  try {
    assert.deepEqual(await seen(bob), [[['Ann', 'private', true], ['Cat', 'hidden', true]], 0]);
    assert.deepEqual(await seen(eve), [[['Ann', 'private', false]], 1], 'who does not want to be found is only counted');
  } finally { await cat.request('social.share', { on: true }); }
  assert.ok(!JSON.stringify(await bob.request('social.elsewhere')).includes('Den'), 'a closed world is never named');
});
