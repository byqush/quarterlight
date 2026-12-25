// Parties and the Rally, played by people without a browser. The long waits of shared/messages.js are shortened for the test.
import test, { after, before, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { server, sleep } from '../../../tools/testkit.mjs';
import { MESSAGES, TIME } from '../shared/messages.js';
import { createRally } from '../server/rally.js';
import { createCommon } from '../server/common.js';

const MOVE = 700, WAIT = 1900, KEEP = 1500, CHECK = 700;
const real = { ...TIME };
let s, k, square, garden, secret, ann, bob, cat, dan;
const events = [];

const idOf = c => c.me.id;
const roomOf = c => k.rooms.ofUser(idOf(c));
const social = () => k.use('social');
const partyOf = c => social().party(idOf(c));
const near = (a, b, d) => { const p = k.rooms.playerOf(idOf(a)), q = k.rooms.playerOf(idOf(b)); return Math.hypot(p.x - q.x, p.y - q.y, p.z - q.z) < d; };
async function until(what, why, ms = 4000) {
  for (const end = Date.now() + ms; Date.now() < end; await sleep(15)) if (what()) return;
  assert.fail(`waited in vain: ${why}`);
}
async function join(leader, ...others) {
  for (const c of others) {
    await leader.request('social.party.invite', { to: idOf(c) });
    const { party } = await c.next('social.party.invited', d => !d.off);
    await c.request('social.party.answer', { party, yes: true });
  }
}
const world = (name, opts) => k.worlds.create({ name, template: 'core:studio', ownerId: idOf(ann), visibility: 'public', ...opts });

before(async () => {
  Object.assign(TIME, { partyMove: MOVE, partyWait: WAIT, partyKeep: KEEP, readyCheck: CHECK, rally: 1500, rallyRest: 3000 });
  MESSAGES['social.party.invite'].rate = [200, 1];            // more parties in a minute than any evening has
  s = await server({ only: ['core', 'social'] });
  k = s.kernel;
  [ann, bob, cat, dan] = await Promise.all(['Ann', 'Bob', 'Cat', 'Dan'].map(name => s.client({ name, keepChunks: false })));
  square = await world('Square');
  garden = await world('Garden');
  secret = await world('Secret', { visibility: 'private' });
  k.bus.on('social:party', e => events.push(e));
  await Promise.all([ann, bob, cat, dan].map(c => c.enter(square.id)));
});
after(async () => { Object.assign(TIME, real); await s?.stop(); });

afterEach(async () => {                  // back to the square, on one's own
  for (const c of [ann, bob, cat, dan]) {
    if (!c.open) await c.reconnect();
    if (partyOf(c)) await c.request('social.party.leave');
    if (roomOf(c)?.key !== `${square.id}:main`) await c.enter(square.id);
    c.clear();
  }
  events.length = 0;
});

test('an invitation becomes a party when it is accepted, and a no is respected', async () => {
  await ann.request('social.party.invite', { to: idOf(bob) });
  const asked = await bob.next('social.party.invited');
  assert.equal(asked.from.name, 'Ann');
  assert.equal(asked.size, 1);
  assert.equal(partyOf(ann), null);
  assert.equal((await ann.request('social.party.get')).asked[0].name, 'Bob');
  await assert.rejects(ann.request('social.party.invite', { to: idOf(bob) }), /has been asked/);
  await assert.rejects(ann.request('social.party.invite', { to: idOf(ann) }), /That is you/);
  await bob.request('social.party.answer', { party: asked.party, yes: true });
  assert.deepEqual(partyOf(bob), { id: asked.party, leader: idOf(ann), members: [idOf(ann), idOf(bob)] });
  const { party } = await bob.next('social.party', d => d.party?.members.length === 2);
  assert.deepEqual(party.members.map(m => [m.name, m.place.state, m.follow]), [['Ann', 'here', true], ['Bob', 'here', true]]);
  await assert.rejects(cat.request('social.party.answer', { party: asked.party, yes: true }), /not open any more/);

  await bob.request('social.party.invite', { to: idOf(cat) });              // every member may ask
  await cat.request('social.party.answer', { party: (await cat.next('social.party.invited')).party, yes: false });
  await bob.next('notice', d => /Cat would rather not/.test(d.text));
  await assert.rejects(bob.request('social.party.invite', { to: idOf(cat) }), /said no a moment ago/);
});

test('three people follow their leader into another world and another instance, and who stays stays', async () => {
  await join(ann, bob, cat, dan);
  await k.rooms.open(garden.id, { instance: 'main-2' });
  await ann.enter(garden.id, { instance: 'main-2' });
  const moves = await Promise.all([bob, cat, dan].map(c => c.next('social.party.move', d => !d.off)));
  assert.equal(moves[0].by, 'Ann');
  assert.equal(moves[0].world.name, 'Garden');
  assert.ok(moves[0].at - k.now() <= MOVE);
  await dan.request('social.party.stay');
  await dan.next('social.party.move', d => d.off);
  await ann.next('notice', d => /Dan stays behind/.test(d.text));
  await until(() => roomOf(bob) === roomOf(ann) && roomOf(cat) === roomOf(ann), 'Bob and Cat follow');
  assert.equal(roomOf(bob).instance, 'main-2');
  assert.ok(near(bob, ann, 4) && near(cat, ann, 4), 'they stand beside Ann');
  assert.ok(!near(bob, cat, 0.8), 'and not inside each other');
  await sleep(MOVE);
  assert.equal(roomOf(dan).world.id, square.id);

  dan.clear();                                                                // staying counts for one trip only
  await ann.enter(square.id);
  await until(() => roomOf(bob).world.id === square.id && roomOf(cat).world.id === square.id, 'both come back');
  assert.equal(dan.got('social.party.move').filter(d => !d.off).length, 0, 'Dan is there already');
  await ann.enter(garden.id);
  await until(() => roomOf(dan) === roomOf(ann), 'Dan comes along this time');
});

test('a leader who hops twice is followed to the second place only', async () => {
  await join(ann, bob);
  await ann.enter(garden.id);
  await bob.next('social.party.move', d => d.world?.id === garden.id);
  await sleep(MOVE / 2);
  const third = await world('Third');
  bob.clear();
  await ann.enter(third.id);
  await bob.next('social.party.move', d => d.world?.id === third.id);
  await until(() => roomOf(bob) === roomOf(ann), 'Bob follows');
  assert.equal((await bob.next('world.enter')).world.id, third.id);
  await sleep(MOVE);
  assert.equal(bob.got('world.enter').length, 0, 'one trip, not two');
});

test('a leader who comes back at once takes the trip back', async () => {
  await join(ann, bob);
  await ann.enter(garden.id);
  await bob.next('social.party.move', d => d.world?.id === garden.id);
  bob.clear();
  await ann.enter(square.id);
  await bob.next('social.party.move', d => d.off);
  await sleep(MOVE + 100);
  assert.equal(bob.got('world.enter').length, 0);
});

test('a private world of the leader opens for the party, on the usual card', async () => {
  await join(ann, bob, cat);
  await ann.enter(secret.id);
  assert.equal((await bob.next('social.party.move', d => !d.off)).world.name, 'Secret');
  await bob.request('social.party.go');                                       // now, not in six seconds
  assert.equal(roomOf(bob), roomOf(ann));
  await until(() => roomOf(cat) === roomOf(ann), 'Cat follows');
  assert.ok(near(bob, ann, 4) && near(cat, ann, 4));
  assert.equal(ann.got('social.party.behind').length, 0);
});

test('the module worlds decides who may be brought in, and the leader reads its sentence', async () => {
  const asked = [];
  k._provide('test', 'worlds', { bring: (...who) => { asked.push(who); return who[2] === idOf(cat) ? 'Cat cannot be reached.' : null; } });
  try {
    await join(ann, bob, cat);
    await ann.enter(secret.id);
    const { who, text, call } = await ann.next('social.party.behind');
    assert.deepEqual([who.map(p => p.name), text, call], [['Cat'], 'Cat cannot be reached.', []]);
    await until(() => roomOf(bob) === roomOf(ann), 'Bob follows');
    assert.ok(asked.some(a => a.join() === [secret.id, idOf(ann), idOf(bob)].join()));
    await sleep(MOVE);
    assert.equal(roomOf(cat).world.id, square.id);
  } finally { k._release('test'); }
});

test('nobody is taken into the private world of somebody else, or told its name, and the leader hears who stayed behind', async () => {
  const hidden = await world('Secret Two', { visibility: 'private', ownerId: null });
  await join(ann, bob, cat);
  await k.rooms.send(idOf(ann), hidden.id);
  const news = await ann.next('social.party.behind');
  assert.deepEqual(news.who.map(p => p.name).sort(), ['Bob', 'Cat'], 'one message for both');
  assert.match(news.text, /Only the builders/);
  assert.deepEqual([news.call, [idOf(bob), idOf(cat)].includes(news.join)], [[], true], 'calling would not help, going back would');
  const said = await bob.next('notice', d => /private world/.test(d.text));
  assert.doesNotMatch(said.text, /Secret/);
  await sleep(MOVE + 100);
  assert.equal(roomOf(bob).world.id, square.id);
  assert.equal(bob.got('social.party.move').filter(d => !d.off).length, 0);
  const { party } = await bob.request('social.party.get');
  assert.deepEqual([party.members[0].place.world, party.members[0].place.join], [null, false]);
});

test('private rounds: nobody is pulled out of one and nobody is pulled into one', async () => {
  await join(ann, bob, cat);
  await k.rooms.open(garden.id, { instance: 'round-1', members: [idOf(bob)] });
  await bob.enter(garden.id, { instance: 'round-1' });
  await ann.enter(garden.id);
  await bob.next('notice', d => /stay in your round/.test(d.text));
  const news = await ann.next('social.party.behind');
  assert.deepEqual([news.text, news.call], ['Bob is in a round right now.', [idOf(bob)]]);
  await until(() => roomOf(cat) === roomOf(ann), 'Cat follows');
  await sleep(100);
  assert.equal(roomOf(bob).instance, 'round-1');

  await k.rooms.open(square.id, { instance: 'round-2', members: [idOf(ann)] });
  cat.clear();
  await ann.enter(square.id, { instance: 'round-2' });
  await sleep(MOVE + 100);
  assert.equal(roomOf(cat).world.id, garden.id);
  assert.equal(cat.got('social.party.move').filter(d => !d.off).length, 0);
});

test('a round that begins during the countdown is respected too', async () => {
  await join(ann, bob);
  await ann.enter(garden.id);
  await bob.next('social.party.move');
  await k.rooms.open(square.id, { instance: 'round-3', members: [idOf(bob)] });
  await bob.enter(square.id, { instance: 'round-3' });
  await bob.next('notice', d => /stay in your round/.test(d.text));
  assert.equal(roomOf(bob).instance, 'round-3');
});

test('whoever sets out alone while the seconds run keeps their own way, and the leader hears it once', async () => {
  const den = await world('Den', { ownerId: idOf(bob) }), away = c => c.got('notice').filter(d => /went somewhere else and stays behind this time/.test(d.text)).map(d => d.text);
  await join(ann, bob, cat);
  await ann.enter(garden.id);
  await bob.next('social.party.move', d => d.world?.id === garden.id);
  await bob.enter(den.id);
  await bob.next('social.party.move', d => d.off);                            // the card is gone at once
  await until(() => roomOf(cat) === roomOf(ann), 'Cat comes along');
  await sleep(MOVE + 100);
  assert.equal(roomOf(bob).world.id, den.id, 'nobody is carried off from a world they have just walked into');
  assert.deepEqual(away(ann), ['Bob went somewhere else and stays behind this time.']);
  await ann.enter(square.id);
  await until(() => roomOf(bob) === roomOf(ann), 'the next journey asks him again');
  assert.equal(away(ann).length, 1);
});

test('who goes ahead and lands in another room of the same world has not chosen that: the journey goes on', async () => {
  const nook = await world('Nook', { rules: { maxPlayers: 2 } });
  await dan.enter(nook.id);
  await join(ann, bob);
  await ann.enter(nook.id);
  await bob.next('social.party.move', d => d.world?.id === nook.id);
  await bob.enter(nook.id);
  assert.notEqual(roomOf(bob), roomOf(ann), 'there is no place beside her');
  await dan.enter(square.id);
  await until(() => roomOf(bob) === roomOf(ann), 'and when there is one he comes');
  assert.ok(!ann.got('notice').some(d => /somewhere else/.test(d.text)));
});

test('whoever writes or is on their way gets more time to answer, once', async () => {
  await join(ann, bob);
  await ann.enter(garden.id);
  const first = await bob.next('social.party.move', d => d.world);
  await bob.request('social.party.wait');
  const second = await bob.next('social.party.move', d => d.waits);
  assert.ok(!first.waits && second.at - k.now() > WAIT - 300, 'the same journey, later');
  await sleep(MOVE + 150);
  assert.equal(roomOf(bob).world.id, square.id);
  bob.clear();
  await bob.request('social.party.wait');
  await until(() => roomOf(bob) === roomOf(ann), 'then he follows');
  assert.ok(!bob.got('social.party.move').some(d => d.world), 'nobody can put it off for ever');
});

test('a full world keeps the others where they are and says why', async () => {
  const booth = await world('Booth', { rules: { maxPlayers: 2 } });
  await join(ann, bob, cat);
  await ann.enter(booth.id);
  await until(() => [bob, cat].filter(c => roomOf(c) === roomOf(ann)).length === 1, 'one of them fits');
  const left = roomOf(bob) === roomOf(ann) ? cat : bob;
  await left.next('notice', d => /Ann went to Booth, which is full/.test(d.text));
  assert.equal((await ann.next('social.party.behind')).text, 'Booth is full.');
  assert.equal(roomOf(left).world.id, square.id);
});

test('a line that breaks: the place in the party is kept, and the trip is caught up with', async () => {
  await join(ann, bob, cat);
  await ann.enter(garden.id);
  await bob.next('social.party.move');
  await bob.drop();
  await until(() => roomOf(cat) === roomOf(ann), 'Cat follows');
  assert.equal(partyOf(ann).members.length, 3);
  const { party } = await cat.request('social.party.get');
  assert.equal(party.members.find(m => m.name === 'Bob').place.state, 'offline');
  await bob.reconnect();
  await bob.enter(square.id);
  assert.deepEqual(partyOf(bob).members, partyOf(ann).members);
  await until(() => roomOf(bob) === roomOf(ann), 'Bob is taken along after all');
  await sleep(KEEP);
  assert.equal(partyOf(ann).members.length, 3, 'the timer of the lost line is gone');
});

test('who does not come back loses the place, and a party of one ends', async () => {
  await join(ann, bob);
  events.length = 0;
  await bob.drop();
  await ann.next('notice', d => /Bob did not come back.*the party is over/.test(d.text), KEEP + 2000);
  assert.equal(partyOf(ann), null);
  assert.deepEqual(events.at(-1).members, []);
  assert.equal(events.at(-1).left, idOf(bob));

  // Whoever comes back too late hears of it, and one press asks the others again.
  await bob.reconnect();
  await bob.request('social.party.get');
  const over = await bob.next('social.party.over');
  assert.deepEqual([over.going, over.who], [false, ['Ann']]);
  assert.match(over.text, /place in the party was given up/);
  assert.deepEqual(await bob.request('social.party.back'), { asked: 1 });
  await ann.request('social.party.answer', { party: (await ann.next('social.party.invited', d => !d.off)).party, yes: true });
  assert.equal(partyOf(ann).leader, idOf(bob));
  bob.clear();
  await bob.request('social.party.get');
  assert.equal(bob.got('social.party.over').length, 0, 'said once');
});

test('while the party goes on, somebody who was away too long walks back in', async () => {
  await join(ann, bob, cat);
  await bob.drop();
  await ann.next('notice', d => /Bob did not come back/.test(d.text), KEEP + 2000);
  await bob.reconnect();
  await bob.enter(square.id);
  await bob.request('social.party.get');
  assert.equal((await bob.next('social.party.over')).going, true);
  await bob.request('social.party.back');
  assert.equal(partyOf(ann).members.length, 3);
  assert.deepEqual(await dan.request('social.party.back'), { asked: 0 });
  assert.equal(partyOf(dan), null, 'only for people who were in it');
});

test('a line that breaks beside the leader: whoever wakes up elsewhere is brought back', async () => {
  await join(ann, bob);
  await ann.enter(secret.id);
  await until(() => roomOf(bob) === roomOf(ann), 'Bob follows');
  bob.clear();
  await bob.drop();
  await bob.reconnect();
  await bob.enter(square.id);                                                 // the private world does not let him in by himself
  await until(() => roomOf(bob) === roomOf(ann), 'Bob is brought back', 6000);
});

test('the lead passes on when the leader leaves, stays away, or gives it away', async () => {
  await join(ann, bob, cat, dan);
  await assert.rejects(bob.request('social.party.kick', { id: idOf(cat) }), /Only Ann can do that/);
  await assert.rejects(bob.request('social.party.check'), /Only Ann can do that/);
  await ann.request('social.party.lead', { id: idOf(cat) });
  assert.equal(partyOf(ann).leader, idOf(cat));
  await cat.request('social.party.leave');
  assert.equal(partyOf(ann).leader, idOf(ann));
  await ann.drop();
  await until(() => partyOf(bob).leader !== idOf(ann), 'the lead passes on', KEEP);
  assert.equal(partyOf(bob).leader, idOf(bob));
  await bob.enter(garden.id);                                                 // and the new leader is followed
  await until(() => roomOf(dan) === roomOf(bob), 'Dan follows Bob');
  await bob.request('social.party.kick', { id: idOf(dan) });
  assert.equal(partyOf(dan), null);
});

test('following can be switched off', async () => {
  await join(ann, bob);
  await bob.request('social.party.follow', { on: false });
  await ann.enter(garden.id);
  await sleep(MOVE + 150);
  assert.equal(roomOf(bob).world.id, square.id);
  assert.equal(bob.got('social.party.move').length, 0);
});

test('the ready check collects answers, ends when all are in, and has a deadline', async () => {
  await join(ann, bob, cat);
  await ann.request('social.party.check');
  await assert.rejects(ann.request('social.party.check'), /asked already/);
  await bob.request('social.party.ready', { yes: true });
  await cat.request('social.party.ready', { yes: false });
  const { party } = await ann.next('social.party', d => d.party?.check?.done);
  assert.deepEqual(party.check.answers, { [idOf(ann)]: true, [idOf(bob)]: true, [idOf(cat)]: false });
  await assert.rejects(bob.request('social.party.ready', { yes: false }), /over/);

  ann.clear();
  await ann.request('social.party.check');
  await bob.request('social.party.ready', { yes: true });
  const late = await ann.next('social.party', d => d.party?.check?.done, CHECK + 1500);
  assert.equal(late.party.check.answers[idOf(cat)], undefined);
});

test('blocked people never meet in a party, and are not told why', async () => {
  const pair = [idOf(bob), idOf(cat)];
  k._provide('test', 'accounts', { blocked: (a, b) => pair.includes(a) && pair.includes(b) });
  try {
    await join(ann, bob);
    await assert.rejects(bob.request('social.party.invite', { to: idOf(cat) }), /^Error: Cat cannot be reached\.$/);
    await assert.rejects(ann.request('social.party.invite', { to: idOf(cat) }), /^Error: Cat cannot be reached\.$/);
  } finally { k._release('test'); }
});

test('a block ends the shared party, and nobody reads the word', async () => {
  const block = (a, b) => k.bus.emit('accounts:block', { userId: idOf(a), otherId: idOf(b), on: true });
  await join(ann, bob, cat);
  block(ann, bob);                                                            // the leader stays with the others
  assert.deepEqual([partyOf(ann).members, partyOf(bob)], [[idOf(ann), idOf(cat)], null]);
  const notes = [await bob.next('notice', d => /no longer in the party/.test(d.text)), await cat.next('notice', d => /Bob left the party/.test(d.text))];
  block(cat, ann);                                                            // anybody else leaves
  assert.equal(partyOf(cat), null);
  notes.push(await cat.next('notice', d => /You left the party, because Ann is in it/.test(d.text)), await ann.next('notice', d => /Cat left the party/.test(d.text)));
  for (const { text } of notes) assert.doesNotMatch(text, /block/i);

  await ann.request('social.party.invite', { to: idOf(dan) });                // a question that is still open goes as well
  await dan.next('social.party.invited', d => !d.off);
  block(dan, ann);
  await dan.next('social.party.invited', d => d.off);
});

test('whoever is taken out while their line is down reads it later, and finds no way back in without being asked', async () => {
  await join(ann, bob, cat);
  await bob.close();
  await until(() => !k.users.isOnline(idOf(bob)), 'Bob is away');
  await ann.request('social.party.kick', { id: idOf(bob) });
  await bob.reconnect();
  await bob.request('social.party.get');
  assert.deepEqual(await bob.next('social.party.over'), { text: 'Ann took you out of the party.', going: false, who: [] });
  await assert.rejects(bob.request('social.party.back'), /None of them/);
  assert.equal(partyOf(bob), null);
});

test('eight is the most', async () => {
  const more = await Promise.all(Array.from({ length: 5 }, (_, i) => s.client({ name: `Extra ${i + 1}`, keepChunks: false })));
  await join(ann, bob, cat, dan, ...more.slice(0, 4));
  assert.equal(partyOf(ann).members.length, 8);
  await assert.rejects(ann.request('social.party.invite', { to: idOf(more[4]) }), /full/);
  await more[0].request('social.party.leave');
  await ann.request('social.party.invite', { to: idOf(more[4]) });
  const { party } = await more[4].next('social.party.invited');
  await assert.rejects(bob.request('social.party.invite', { to: idOf(more[0]) }), /says yes, your party is full/);
  await more[4].request('social.party.answer', { party, yes: true });
  assert.equal(partyOf(ann).members.length, 8);
  await Promise.all(more.map(c => c.close()));
});

// ── the Rally ─────────────────────────────────────────────────────────────
// Rows are written next door, so a Row is made up here: the Rally runs on a kernel whose messages are answered by a second set of handlers.
test('a Rally reaches three worlds, one press brings people to the light, and the Row has to rest', async () => {
  const handlers = new Map(), row = { id: 'row1', name: 'The Lamplighters', tag: 'LAMP', color: '#ffd27a' }, look = { field: 'halves', a: '#241a38', b: '#ff7a3d', sign: 'lamp', c: '#ffd27a' };
  const inRow = new Set([ann, bob, cat].map(idOf));
  const view = Object.assign(Object.create(k), { net: Object.assign(Object.create(k.net), { on: (name, opts, fn) => handlers.set(name, fn) }) });
  const parts = createCommon(view);
  parts.rows = { of: id => (inRow.has(id) ? row : null), members: () => [ann, bob, cat].map(c => ({ id: idOf(c), rank: 'member', since: 0 })), look: () => look };
  const rally = createRally(parts), key = 'social.rally.row1', heard = [];
  const off = k.bus.on('social:rally', e => heard.push(e));
  const ask = async (c, name, data = {}) => handlers.get(name)({ user: k.users.get(idOf(c)), player: k.rooms.playerOf(idOf(c)), room: roomOf(c) }, data);

  await bob.enter(garden.id);
  await cat.enter('overglass');
  await assert.rejects(ask(dan, 'social.rally'), /not in a Row/);
  const { told, until: end } = await ask(ann, 'social.rally');
  assert.equal(told, 2);
  assert.deepEqual(heard, [{ rowId: 'row1', userId: idOf(ann), worldId: square.id }]);
  const light = roomOf(ann).state.get(key);
  assert.equal(light.until, end);
  assert.deepEqual(light.row.look, look);
  const call = await bob.next('social.rally');
  assert.equal(call.by, 'Ann');
  assert.equal(call.world.name, 'Square');
  await cat.next('social.rally');
  assert.equal(dan.got('social.rally').length, 0);

  await ask(bob, 'social.rally.go', { rally: call.id });
  await ask(cat, 'social.rally.go', { rally: call.id });
  assert.ok(roomOf(bob) === roomOf(ann) && roomOf(cat) === roomOf(ann));
  assert.ok(near(bob, ann, 4) && near(cat, ann, 4) && !near(bob, cat, 0.8));
  assert.equal(roomOf(ann).state.get(key).came, 2);
  await assert.rejects(ask(dan, 'social.rally.go', { rally: call.id }), /another Row/);
  await assert.rejects(ask(bob, 'social.rally'), /called a moment ago/);

  await bob.next('social.rally', d => d.off, 3000);
  assert.equal(roomOf(ann).state.get(key), undefined, 'the light is gone');
  await assert.rejects(ask(bob, 'social.rally.go', { rally: call.id }), /over/);
  await assert.rejects(ask(cat, 'social.rally'), /called a moment ago/);
  await until(() => rally.readyAt('row1') === 0, 'the Row has rested');

  const hidden = await world('Secret Three', { visibility: 'private', ownerId: null });
  await k.rooms.send(idOf(ann), hidden.id);                                   // the closed world of somebody else: nobody is called in vain
  await assert.rejects(ask(ann, 'social.rally'), /may come into this world/);
  assert.equal(rally.readyAt('row1'), 0);

  const pop = await world('Pop', { visibility: 'private' });                                             // the world goes, the Rally goes with it
  await ann.enter(pop.id);
  const last = await ask(ann, 'social.rally');
  assert.equal(last.told, 2);
  bob.clear();
  roomOf(ann).close();
  await bob.next('social.rally', d => d.off);
  off();
});

test('nothing is left behind when everybody has gone their way', async () => {
  await join(ann, bob, cat);
  await ann.request('social.party.check');
  await ann.request('social.party.invite', { to: idOf(dan) });
  await ann.enter(garden.id);
  await bob.next('social.party.move');
  await Promise.all([ann, bob, cat].map(c => c.request('social.party.leave').catch(() => {})));
  await dan.next('social.party.invited', d => d.off);
  await sleep(MOVE + 200);
  assert.equal(roomOf(bob).world.id, square.id);
  for (const c of [ann, bob, cat]) assert.deepEqual(await c.request('social.party.get'), { party: null, asked: [] });
});
