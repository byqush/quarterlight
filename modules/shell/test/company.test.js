// Who belongs to you, with a stand-in for the service "social": the answers, the pushes, and what is kept private.
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { server, sleep } from '../../../tools/testkit.mjs';
import { MSG } from '../shared/ids.js';

const ROUND = 1300;                // a little longer than the server needs to look at everybody once
let s, ann, bob, cem, parties, friends, broken = null;

const social = {
  party(userId) { if (broken === userId) throw new Error('on purpose'); return parties.find(p => p.members.includes(userId)) ?? null; },
  friends: userId => friends[userId] ?? [],
};
const ask = client => client.request(MSG.company, {});
const together = (...who) => { parties = [{ id: 'p1', leader: who[0].me.id, members: who.map(c => c.me.id) }]; };
const memberOf = (company, client) => company.party.members.find(m => m.id === client.me.id);
/** Starts a test from a known state, with nothing left to arrive. */
async function calm() {
  parties = []; friends = {};
  await sleep(ROUND);
  for (const c of [ann, bob, cem]) if (c.open) { await ask(c); c.clear(); }        // the answer is what the server compares with from now on, however slow this computer is
}

before(async () => {
  s = await server({ only: ['core', 'shell'] });
  [ann, bob, cem] = [await s.client({ name: 'Ann' }), await s.client({ name: 'Bob' }), await s.client({ name: 'Cem' })];
  for (const c of [ann, bob, cem]) await c.enter('overglass');
});
after(() => s?.stop());

test('without the service "social" everybody is on their own, and nothing is sent', async () => {
  assert.deepEqual(await ask(ann), { party: null, friends: [] });
  await sleep(ROUND);
  assert.equal(ann.got(MSG.company).length, 0);
});

test('party and friends arrive, asked for and on their own', async () => {
  parties = []; friends = {};
  s.kernel.provide('social', social);
  together(ann, bob);
  friends = { [ann.me.id]: [cem.me.id] };
  const pushed = await ann.next(MSG.company), asked = await ask(ann);
  assert.deepEqual(pushed, asked);
  assert.deepEqual(asked.friends, [cem.me.id]);
  assert.equal(asked.party.leader, ann.me.id);
  assert.deepEqual(asked.party.members.map(m => m.name), ['Ann', 'Bob']);
  assert.deepEqual(Object.keys(memberOf(asked, bob)).sort(), ['avatar', 'color', 'id', 'initials', 'name', 'online', 'world']);
  assert.equal(memberOf(asked, bob).world.name, 'Overglass');
  assert.equal((await bob.next(MSG.company)).party.id, 'p1');
  assert.deepEqual(await ask(cem), { party: null, friends: [] });
});

test('a push comes only when something changed', async () => {
  await calm();
  together(ann, bob);
  await ann.next(MSG.company);
  await sleep(ROUND * 2);
  assert.equal(ann.got(MSG.company).length, 0, 'nothing changed, nothing is sent');
  assert.equal(cem.got(MSG.company).length, 0, 'and strangers hear nothing at all');
  const color = s.kernel.users.card(bob.me.id).color === '#38d6c4' ? '#ff7a3d' : '#38d6c4';            // everybody begins with one of ten colours by chance, and it has to be another one
  s.kernel.users.update(bob.me.id, { color });
  assert.equal(memberOf(await ann.next(MSG.company), bob).color, color);
  parties = [];
  assert.deepEqual(await ann.next(MSG.company), { party: null, friends: [] });
});

test('a private world is never named', async () => {
  await calm();
  const make = (name, visibility) => s.kernel.worlds.create({ name, template: 'core:studio', ownerId: bob.me.id, visibility });
  const secret = await make('Secret surprise', 'private'), open = await make('Open house', 'public');
  together(ann, bob);
  await ann.next(MSG.company);
  await bob.enter(secret.id);
  const hidden = await ann.next(MSG.company, c => memberOf(c, bob).world === null);
  assert.equal(memberOf(hidden, bob).online, true);
  assert.ok(!JSON.stringify([hidden, await ask(ann)]).includes(secret.id));
  await bob.enter(open.id);
  assert.deepEqual(memberOf(await ann.next(MSG.company, c => memberOf(c, bob).world), bob).world, { id: open.id, name: 'Open house' });
  s.kernel.worlds.update(open.id, { visibility: 'private' });
  await ann.next(MSG.company, c => memberOf(c, bob).world === null);
  assert.ok(!JSON.stringify(ann.got(MSG.company)).includes('Secret'));
});

test('one party that cannot be read does not stop the others', async () => {
  await calm();
  broken = cem.me.id;
  together(ann, bob);
  await ann.next(MSG.company);
  await bob.next(MSG.company);
  await sleep(ROUND);
  assert.ok(ann.open && cem.open);
  broken = null;
});

test('somebody who goes away is shown as offline, and starts afresh after coming back', async () => {
  await calm();
  together(ann, cem);
  await ann.next(MSG.company);
  await cem.close();
  await ann.next(MSG.company, c => !memberOf(c, cem).online);
  await cem.reconnect();
  await ann.next(MSG.company, c => memberOf(c, cem).online);
  assert.equal((await cem.next(MSG.company)).party.id, 'p1');
});
