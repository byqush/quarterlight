// The chat on the server: who hears what. First over real lines, then the rules for parties and Rows with a small stage around the chat alone.
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { server, sleep } from '../../../tools/testkit.mjs';
import { createChat } from '../server/chat.js';

let s, ann, bob, cleo, dan;
const blocks = new Set(), quiet = new Set(), muted = new Set();
const pair = (a, b) => [a, b].sort().join('|');
/** The limit of eight lines in eight seconds holds for tests too: they wait like everybody else. */
async function ask(who, type, data) {
  for (;;) try { return await who.request(type, data); } catch (err) { if (!/little slower/.test(err.message)) throw err; await sleep(400); }
}
const say = (who, text, channel = 'here', to) => ask(who, 'social.say', { channel, text, ...(to && { to: to.me.id }) });
const history = async who => (await ask(who, 'social.history')).lines;
const texts = who => who.got('social.line').map(l => l.text);
/** Everything that was sent has arrived once a request that was sent later is answered. */
const settle = () => Promise.all([ann, bob, cleo, dan].map(c => c.request('clock', { c: 0 })));
const fresh = async () => { await settle(); for (const c of [ann, bob, cleo, dan]) c.clear(); };

before(async () => {
  s = await server({ only: ['core', 'social'] });
  s.kernel.provide('accounts', {
    blocked: (a, b) => blocks.has(pair(a, b)),
    allows: (to, what) => !(what === 'whisper' && quiet.has(to)),
    muted: id => muted.has(id),
    clean: text => (/hatred/.test(text) ? { ok: false, reason: 'Those words hurt people.' } : { ok: true, text: text.replace(/darn/g, 'd***') }),
  });
  [ann, bob, cleo, dan] = [await s.client({ name: 'Ann' }), await s.client({ name: 'Ann Lee', password: 'lanterns at noon' }), await s.client({ name: 'Cléo' }), await s.client({ name: 'Dan', password: 'lanterns at noon' })];
  for (const c of [ann, bob, cleo]) await c.enter('overglass');
  const world = await s.kernel.worlds.create({ name: 'Elsewhere', template: 'core:void', ownerId: dan.me.id, visibility: 'public' });
  await dan.enter(world.id);
});
after(() => s?.stop());

test('a line reaches everybody in the room, the speaker too, and nobody elsewhere', async () => {
  await fresh();
  await say(ann, 'Good evening');
  for (const c of [ann, bob, cleo]) {
    const line = await c.next('social.line');
    assert.equal(line.text, 'Good evening');
    assert.equal(line.channel, 'here');
    assert.equal(line.kind, 'say');
    assert.deepEqual([line.from.id, line.from.name, line.from.row], [ann.me.id, 'Ann', null]);
    assert.ok(line.id && line.at > 0);
  }
  await settle();
  assert.deepEqual(texts(dan), []);
});

test('only who looks after the place carries a role in the line, and loses it at once', async () => {
  await fresh();
  const mark = async role => { s.kernel.users.update(bob.me.id, { role }); await say(bob, `as ${role}`); return (await cleo.next('social.line', l => l.text === `as ${role}`)).from.role; };
  s.kernel.users.update(dan.me.id, { role: 'admin' });                       // a place is never without one
  assert.equal(await mark('mod'), 'mod');
  assert.equal(await mark('admin'), 'admin');
  assert.equal(await mark('user'), undefined);
  await say(ann, 'and a guest');
  assert.ok(!('role' in (await cleo.next('social.line', l => l.text === 'and a guest')).from));
});

test('markup, accents and very long words travel unchanged', async () => {
  await fresh();
  const hard = ['<img src=x onerror=alert(1)> & "quotes"', 'Żółć, ça va, naïve, ß, Ångström', 'w'.repeat(280)];
  for (const text of hard) { await say(ann, text); assert.equal((await cleo.next('social.line')).text, text); }
  await assert.rejects(say(ann, 'w'.repeat(281)), /at most 280/);
  await assert.rejects(say(ann, '   '), /empty/);
});

test('people who blocked each other never hear each other', async () => {
  await fresh();
  blocks.add(pair(ann.me.id, bob.me.id));
  try {
    await say(ann, 'one');
    await say(bob, 'two');
    await say(cleo, 'three');
    await settle();
    assert.deepEqual(texts(ann), ['one', 'three']);
    assert.deepEqual(texts(bob), ['two', 'three']);
    assert.deepEqual(texts(cleo), ['one', 'two', 'three']);
    const seen = (await history(bob)).map(l => l.text);
    assert.ok(!seen.includes('one') && seen.includes('two') && seen.includes('three'));
    await assert.rejects(say(ann, 'psst', 'whisper', bob), /^Error: Ann Lee cannot be reached\.$/);
    await assert.rejects(say(bob, 'psst', 'whisper', ann), /^Error: Ann cannot be reached\.$/);
  } finally { blocks.clear(); }
});

test('a whisper reaches two people, wherever they are, and leaves no trace in the history', async () => {
  await fresh();
  await say(ann, 'only for you', 'whisper', dan);
  for (const c of [ann, dan]) {
    const line = await c.next('social.line');
    assert.deepEqual([line.channel, line.text, line.to], ['whisper', 'only for you', { id: dan.me.id, name: 'Dan' }]);
  }
  await settle();
  assert.deepEqual([...texts(bob), ...texts(cleo)], []);
  for (const c of [ann, bob, dan]) assert.ok(!(await history(c)).some(l => l.channel === 'whisper'));
  await assert.rejects(say(ann, 'hm', 'whisper', ann), /That is you/);
  await assert.rejects(say(ann, 'hm', 'whisper'), /Whisper to whom/);
  await assert.rejects(say(ann, 'hm', 'whisper', { me: { id: 'nobody' } }), /does not exist/);
});

test('somebody who takes no whispers looks like somebody who cannot be reached', async () => {
  quiet.add(dan.me.id);
  try { await assert.rejects(say(ann, 'hello', 'whisper', dan), /Dan cannot be reached/); } finally { quiet.clear(); }
});

test('/w finds names with spaces, the longest first', async () => {
  await fresh();
  await say(cleo, '/w ann lee come to the lookout');
  assert.equal((await bob.next('social.line')).text, 'come to the lookout');
  await say(cleo, '/W Ann leave the light on');
  assert.equal((await ann.next('social.line')).text, 'leave the light on');
  await say(ann, '/w cléo ça marche');
  assert.equal((await cleo.next('social.line', l => l.text === 'ça marche')).channel, 'whisper');
  await assert.rejects(say(cleo, '/w Ann Lee'), /text is missing/);
  await assert.rejects(say(cleo, '/w Zed hello'), /Nobody has that name/);
  await assert.rejects(say(cleo, '/w'), /Whisper to whom/);
});

test('the other commands', async () => {
  await fresh();
  await say(ann, '/me waves at the tram');
  const me = await cleo.next('social.line');
  assert.deepEqual([me.kind, me.text], ['me', 'waves at the tram']);
  await say(ann, '/coin heads I win');
  const coin = await cleo.next('social.line');
  assert.equal(coin.kind, 'coin');
  assert.match(coin.text, /^(heads|tails)$/);
  await fresh();
  await say(ann, '/help');
  const help = await ann.next('social.line');
  assert.equal(help.from, null);
  assert.match(help.text, /\/coin/);
  await settle();
  assert.deepEqual(texts(cleo), []);
  await assert.rejects(say(ann, '/dance'), /no command "\/dance".*\/help/);
  await assert.rejects(say(ann, '/me'), /What are you doing/);
  await assert.rejects(say(ann, '/p hello'), /not in a party/);
  await assert.rejects(say(ann, '/r hello'), /not stand in a Row/);
});

test('muted people read along, refused words are not sent, rude ones are masked', async () => {
  await fresh();
  muted.add(ann.me.id);
  try { await assert.rejects(say(ann, 'hello'), /muted/); } finally { muted.clear(); }
  await assert.rejects(say(ann, 'hatred'), /hurt people/);
  await say(cleo, 'darn tram');
  assert.equal((await ann.next('social.line')).text, 'd*** tram');
});

test('system lines go to a room, a person or everybody', async () => {
  await fresh();
  const social = s.kernel.use('social'), room = s.kernel.rooms.ofUser(ann.me.id);
  social.system(room, 'to the room');
  social.system(dan.me.id, 'to Dan');
  social.system('all', 'to all');
  social.system(null, 'to nobody');
  await settle();
  assert.deepEqual(texts(cleo), ['to the room', 'to all']);
  assert.deepEqual(texts(dan), ['to Dan', 'to all']);
});

// ── parties and Rows ──────────────────────────────────────────────────────
function stage() {
  const handlers = {}, heard = {}, listeners = {}, parties = {}, rows = {}, blocked = new Set();
  let n = 0;
  const people = Object.fromEntries(['a', 'b', 'c', 'd'].map(id => [id, { id, name: id.toUpperCase(), color: '#ff0000' }]));
  const tell = (id, type, line) => { (heard[id] ??= []).push(line.text); return true; };
  const chat = createChat({
    k: {
      uid: p => `${p}${++n}`, now: () => ++n, fail: m => { throw new Error(m); }, tryUse: () => null,
      users: { byName: () => null, isOnline: () => true }, net: { toAll() {} },
      bus: { on: (e, fn) => { listeners[e] = fn; } },
    },
    on: (name, fn) => { handlers[name] = fn; }, tell, tellMany: (ids, type, line) => { for (const id of ids) tell(id, type, line); },
    party: { of: id => Object.values(parties).find(p => p.members.includes(id)) ?? null },
    rows: { of: id => Object.values(rows).find(r => r.ids.includes(id)) ?? null, members: id => (rows[id]?.ids ?? []).map(x => ({ id: x })) },
    blocked: (a, b) => blocked.has(pair(a, b)), mayReach() {}, mayTalk() {}, clean: t => t, nameOf: id => people[id].name,
  });
  const room = { players: new Map(Object.entries(people)), send() {} }, ctx = id => ({ user: people[id], room });
  return {
    chat, heard, parties, rows, blocked, room, emit: (e, d) => listeners[e](d),
    say: (id, channel, text, to) => handlers['social.say'](ctx(id), { channel, text, to }),
    history: id => handlers['social.history'](ctx(id)).lines.map(l => l.text),
  };
}

test('party and Row lines reach their people and nobody else, and never cross a block', () => {
  const t = stage();
  t.parties.p1 = { id: 'p1', members: ['a', 'b', 'c'] };
  t.rows.r1 = { id: 'r1', name: 'Night Shift', tag: 'NS', color: '#38d6c4', ids: ['a', 'd'] };
  t.say('a', 'party', 'party one');
  t.say('a', 'here', '/r row one');
  t.blocked.add(pair('a', 'b'));
  t.say('a', 'party', 'party two');
  assert.deepEqual(t.heard, { a: ['party one', 'row one', 'party two'], b: ['party one'], c: ['party one', 'party two'], d: ['row one'] });
  assert.deepEqual(t.history('c'), ['party one', 'party two']);
  assert.deepEqual(t.history('b'), []);                 // blocked now, so the older line is gone as well
  t.blocked.clear();
  assert.deepEqual(t.history('b'), ['party one']);      // and what was said meanwhile stays unheard
  assert.throws(() => t.say('d', 'party', 'x'), /not in a party/);
});

test('whoever joins later does not read what was said before in a party, whoever leaves reads nothing more', () => {
  const t = stage();
  t.parties.p1 = { id: 'p1', members: ['a', 'b'] };
  t.say('a', 'party', 'a secret');
  t.parties.p1.members = ['a', 'c'];
  t.say('a', 'party', 'hello c');
  assert.deepEqual(t.history('c'), ['hello c']);
  assert.deepEqual(t.history('b'), []);
});

test('a line written for one party never reaches the next one, and the same holds for Rows', () => {
  const t = stage();
  t.parties.p2 = { id: 'p2', members: ['a', 'c'] };
  t.rows.r2 = { id: 'r2', name: 'Day Shift', tag: 'DS', color: '#38d6c4', ids: ['a', 'd'] };
  assert.throws(() => t.say('a', 'party', 'about c', 'p1'), /for another party/);
  assert.throws(() => t.say('a', 'row', 'about d', 'r1'), /for another Row/);
  assert.deepEqual(t.heard, {});
  t.say('a', 'party', 'hello', 'p2');
  t.say('a', 'party', '/r hello', 'p1');
  assert.deepEqual(t.heard, { a: ['hello', 'hello'], c: ['hello'], d: ['hello'] });
});

test('thirty lines are kept, and freed when the place is gone', () => {
  const t = stage();
  t.parties.p1 = { id: 'p1', members: ['a', 'b'] };
  for (let i = 0; i < 40; i++) t.say('a', 'here', `n${i}`);
  t.say('a', 'party', 'p');
  assert.equal(t.history('a').length, 31);
  assert.equal(t.history('a')[0], 'n10');
  t.emit('room:close', { room: t.room });
  t.emit('social:party', { id: 'p1', leader: null, members: [], left: ['a', 'b'] });
  assert.deepEqual(t.history('a'), []);
});
