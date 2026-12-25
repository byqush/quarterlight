// Whoever says yes to a party is brought to the others, or both sides read why not: every pair of places, a race, a broken line, and the
// question of somebody who would like to come along with a party that is already on its way. Played without a browser.
import test, { after, before, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { server, sleep } from '../../../tools/testkit.mjs';
import { MESSAGES, TIME } from '../shared/messages.js';

const MOVE = 600, real = { ...TIME };
let s, k, square, garden, secret, ann, bob, cat, dan;

const idOf = c => c.me.id, roomOf = c => k.rooms.ofUser(idOf(c)), partyOf = c => k.use('social').party(idOf(c));
const beside = (a, b) => { const p = k.rooms.playerOf(idOf(a)), q = k.rooms.playerOf(idOf(b)); return roomOf(a) === roomOf(b) && Math.hypot(p.x - q.x, p.y - q.y, p.z - q.z) < 4; };
const offer = c => c.next('social.party.move', d => !d.off), offers = c => c.got('social.party.move').filter(d => !d.off);
const heard = (c, words) => c.next('notice', d => words.test(d.text));
async function until(what, why, ms = 4000) {
  for (const end = Date.now() + ms; Date.now() < end; await sleep(15)) if (what()) return;
  assert.fail(`waited in vain: ${why}`);
}
async function asks(from, to) {
  await from.request('social.party.invite', { to: idOf(to) });
  return (await to.next('social.party.invited', d => !d.off)).party;
}
const says = (c, party) => c.request('social.party.answer', { party, yes: true });
const join = async (leader, ...others) => { for (const c of others) await says(c, await asks(leader, c)); };
const world = (name, opts) => k.worlds.create({ name, template: 'core:studio', ownerId: idOf(ann), visibility: 'public', ...opts });
async function as(name, service, fn) { k._provide('test', name, service); try { await fn(); } finally { k._release('test'); } }

before(async () => {
  Object.assign(TIME, { partyMove: MOVE });
  for (const verb of ['invite', 'knock', 'take', 'bring']) MESSAGES[`social.party.${verb}`].rate = [200, 1];
  s = await server({ only: ['core', 'social'] });
  k = s.kernel;
  [ann, bob, cat, dan] = await Promise.all(['Ann', 'Bob', 'Cat', 'Dan'].map(name => s.client({ name, keepChunks: false })));
  square = await world('Square');
  garden = await world('Garden');
  secret = await world('Secret', { visibility: 'private' });
  await Promise.all([ann, bob, cat, dan].map(c => c.enter(square.id)));
});
after(async () => { Object.assign(TIME, real); await s?.stop(); });
afterEach(async () => {
  for (const c of [ann, bob, cat, dan]) {
    if (!c.open) await c.reconnect();
    if (partyOf(c)) await c.request('social.party.leave');
    if (roomOf(c)?.key !== `${square.id}:main`) await c.enter(square.id);
  }
  await sleep(60);
  for (const c of [ann, bob, cat, dan]) c.clear();
});

test('who comes late is brought into the private world of the leader, with the card of a door', async () => {
  await join(ann, bob);
  await ann.enter(secret.id);
  await until(() => beside(bob, ann), 'Bob follows');
  await join(ann, cat);
  const { by, world: to, how, at } = await offer(cat);
  assert.deepEqual([by, to.name, how, at - k.now() <= MOVE], ['Ann', 'Secret', 'yes', true]);
  await until(() => beside(cat, ann), 'Cat is brought');
  assert.equal(ann.got('social.party.behind').length, 0);

  await join(bob, dan);                                                       // asked by a member, brought to the leader
  assert.equal((await offer(dan)).by, 'Ann');
  await dan.request('social.party.stay');
  await heard(ann, /Dan stays behind/);
  await sleep(MOVE + 100);
  assert.equal(roomOf(dan).world.id, square.id, 'who stays stays');
});

test('a party that begins with a yes brings the first guest as well, and nobody travels to where they are', async () => {
  await join(ann, bob);
  assert.equal(offers(bob).length, 0, 'Bob stands in the same world');
  await ann.request('social.party.leave');
  await ann.enter(garden.id);
  await join(ann, bob);
  await until(() => beside(bob, ann), 'Bob is brought');
});

test('the closed world of somebody else: both sides hear it at once, and no journey begins', async () => {
  const hidden = await world('Hidden', { visibility: 'private', ownerId: null });
  await k.rooms.send(idOf(ann), hidden.id);
  await join(ann, cat);
  const { text } = await heard(cat, /Ann is in a private world\. Its owner can invite you/);
  assert.doesNotMatch(text, /Hidden/);
  const { who, text: why } = await ann.next('social.party.behind');
  assert.deepEqual(who.map(p => p.name), ['Cat']);
  assert.match(why, /Only the builders/);
  assert.equal(offers(cat).length, 0);
});

test('a leader in a private round: both hear it, and the guest follows when it is over', async () => {
  await k.rooms.open(garden.id, { instance: 'round-1', members: [idOf(ann)] });
  await ann.enter(garden.id, { instance: 'round-1' });
  await join(ann, cat);
  await heard(cat, /Ann is in a private round\. You follow when it is over/);
  await heard(ann, /Cat follows when your round is over/);
  await assert.rejects(cat.request('social.party.take'), /private round/);
  await ann.enter(garden.id);
  await until(() => beside(cat, ann), 'the promise is kept');
});

test('a race that has begun: nobody is pulled out of it, and nobody is put on the road', async () => {
  const racers = new Set([idOf(cat)]);
  await ann.enter(garden.id);
  await as('race', { busy: id => racers.has(id) }, async () => {
    await join(ann, cat);
    await heard(cat, /You stay in your race and can follow later/);
    assert.equal((await ann.next('social.party.behind')).text, 'Cat is in a race right now.');
    await assert.rejects(ann.request('social.party.bring', { id: idOf(cat) }), /in a race right now\. Try again when it is over/);
    assert.equal(offers(cat).length, 0);
    assert.deepEqual(await cat.request('social.party.take'), { there: true }, 'whoever asks for it themselves may go');

    racers.clear();
    racers.add(idOf(ann));
    const p = k.rooms.playerOf(idOf(ann)), [x, , z] = garden.spawn;
    p.teleport(x + 14, p.y, z + 14, 0, 'test');
    await join(ann, bob);
    await until(() => roomOf(bob) === roomOf(ann), 'Bob is brought');
    const q = k.rooms.playerOf(idOf(bob));
    assert.ok(Math.hypot(q.x - x, q.z - z) < 8 && !beside(bob, ann), 'he arrives where everybody arrives, not in front of the carts');
  });
});

test('a leader whose line is broken: the guest reads it and follows when the leader is back', async () => {
  await ann.enter(garden.id);
  const party = await asks(ann, cat);
  await ann.close();
  await until(() => !k.users.isOnline(idOf(ann)), 'Ann is away');
  roomOf(ann)?.close();                                                       // longer than the room keeps her body
  await says(cat, party);
  await heard(cat, /Ann has lost the connection\. You follow as soon as Ann is back/);
  await ann.reconnect();
  await ann.enter(garden.id);
  await until(() => beside(cat, ann), 'the promise is kept');
});

test('the leader brings somebody over, a member goes to the leader', async () => {
  await join(ann, bob, cat);
  await ann.enter(secret.id);
  await offer(bob);
  await bob.request('social.party.stay');
  await until(() => beside(cat, ann), 'Cat follows');
  await assert.rejects(ann.request('social.party.bring', { id: idOf(bob) }), /chose to stay a moment ago/);
  await assert.rejects(cat.request('social.party.bring', { id: idOf(bob) }), /Only Ann can do that/);
  await assert.rejects(ann.request('social.party.bring', { id: idOf(cat) }), /here already/);
  await assert.rejects(ann.request('social.party.take'), /You lead the party/);
  assert.deepEqual(await bob.request('social.party.take'), { there: true });
  assert.ok(beside(bob, ann), 'also into a private world, and at once');

  cat.clear();
  await cat.enter(square.id);
  ann.clear();                                                                // she still holds the older news in which Bob was on the way
  await ann.request('social.party.bring', { id: idOf(cat) });
  assert.equal((await offer(cat)).how, 'bring');
  const seen = await ann.next('social.party', d => d.party?.members.some(m => m.coming));
  assert.deepEqual(seen.party.members.filter(m => m.coming).map(m => m.name), ['Cat']);
  await assert.rejects(ann.request('social.party.bring', { id: idOf(cat) }), /on the way already/);
  await assert.rejects(ann.request('social.call', { id: idOf(cat) }), /on the way already/, 'nobody is asked twice for the same journey');
  await until(() => beside(cat, ann), 'Cat is brought');

  await cat.request('social.party.follow', { on: false });
  await cat.enter(square.id);
  await assert.rejects(ann.request('social.party.bring', { id: idOf(cat) }), /does not follow the leader right now\. Ask them/);
});

test('whoever invites somebody who is in a party may ask to come along, and its leader answers once', async () => {
  await join(ann, bob);
  await ann.enter(secret.id);
  await until(() => beside(bob, ann), 'Bob follows');
  assert.deepEqual(await cat.request('social.party.invite', { to: idOf(bob) }), { travels: 'Bob' });
  assert.deepEqual(await cat.request('social.party.knock', { to: idOf(bob) }), { leader: 'Ann' });
  assert.equal((await ann.next('social.party.knocked')).from.name, 'Cat');
  assert.equal(bob.got('social.party.knocked').length, 0, 'only the leader is asked');
  await assert.rejects(cat.request('social.party.knock', { to: idOf(ann) }), /asked Ann already/);
  await assert.rejects(bob.request('social.party.let', { id: idOf(cat), yes: true }), /question is over/);
  await ann.request('social.party.let', { id: idOf(cat), yes: true });
  assert.deepEqual(partyOf(cat).members, [ann, bob, cat].map(idOf));
  await until(() => beside(cat, ann), 'and a yes brings her there');

  await dan.request('social.party.knock', { to: idOf(ann) });
  await ann.request('social.party.let', { id: idOf(dan), yes: false });
  await heard(dan, /Ann would rather not right now/);
  await assert.rejects(dan.request('social.party.knock', { to: idOf(ann) }), /said no a moment ago/);
});

test('whoever asks one party and then says yes to another stays there: the late yes of the first one pulls nobody away', async () => {
  await join(ann, bob);
  await cat.request('social.party.knock', { to: idOf(ann) });
  await ann.next('social.party.knocked');
  await join(dan, cat);
  assert.equal((await ann.next('social.party.knocked')).off, true, 'the card of the leader goes away');
  await assert.rejects(ann.request('social.party.let', { id: idOf(cat), yes: true }), /question is over/);
  assert.equal(partyOf(cat).id, partyOf(dan).id);
});

test('the question goes to a new leader, ends with the party, and two who had the same idea need no answer', async () => {
  await join(ann, bob);
  await cat.request('social.party.knock', { to: idOf(ann) });
  await ann.next('social.party.knocked');
  await ann.request('social.party.lead', { id: idOf(bob) });
  assert.equal((await ann.next('social.party.knocked')).off, true);
  assert.equal((await bob.next('social.party.knocked')).from.name, 'Cat');
  await bob.request('social.party.leave');
  await heard(cat, /That party is over by now/);
  assert.deepEqual(await cat.request('social.party.knock', { to: idOf(ann) }), { invited: 'Ann' }, 'alone by now: the first wish is granted');
  await ann.request('social.party.answer', { party: (await ann.next('social.party.invited', d => !d.off)).party, yes: false });

  await join(ann, bob);
  await ann.request('social.party.invite', { to: idOf(dan) });
  assert.deepEqual(await dan.request('social.party.knock', { to: idOf(bob) }), { joined: true });
  assert.equal(partyOf(dan).id, partyOf(ann).id);

  await cat.request('social.party.knock', { to: idOf(ann) });                  // and the other way round: the party invites whoever is asking it already
  ann.clear();
  assert.deepEqual(await ann.request('social.party.invite', { to: idOf(cat) }), { joined: true });
  assert.equal((await ann.next('social.party.knocked')).off, true, 'the card goes away');
  assert.equal(partyOf(cat).id, partyOf(ann).id);
});
