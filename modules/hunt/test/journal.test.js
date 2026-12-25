// The one next thing in every state, the gift with every way it can end, the townsfolk, the High Board. Owner: W13.1.
import test from 'node:test';
import assert from 'node:assert/strict';
import { nextStep } from '../server/journal/next.js';
import { GIVERS } from '../server/journal/folk.js';
import { MSG, TRIALS } from '../shared/ids.js';
import { BOARD, EXTRA, SETTING, TELL } from '../shared/defs/journal.js';
import { server, sleep } from '../../../tools/testkit.mjs';

// ── the one next thing ──────────────────────────────────────────────────────
const TITLE = { nerve: 'Nerve', memory: 'Memory', craft: 'Craft' };
/** A state as the engine tells it, and what stands around it. won: ids of quarters, missing: trials this server does not have. */
function next({ started = true, won = [], missing = [], given = null, finale = null, ...more } = {}) {
  return nextStep({
    state: { started, traces: [], quarters: won.map(id => ({ id })), given, finale },
    trials: TRIALS.map(id => ({ id, title: TITLE[id], riddle: `riddle of ${id}`, solved: won.includes(id), missing: missing.includes(id) ? `${TITLE[id]} is not on this server.` : null })),
    nextOf: id => ({ text: `next of ${id}.`, go: { world: id, label: 'Go' } }),
    seenShop: true, first: 'lookout', folk: true, friend: null, others: { here: [], away: 0 }, world: null, ...more,
  });
}
const THREE = ['nerve', 'memory', 'craft'], FOUR = [...THREE, 'fourth'];

test('nothing found yet: the ringing on the terrace', () => {
  const n = next({ started: false });
  assert.match(n.text, /ringing on the terrace/);
  assert.deepEqual([n.go.world, n.go.mark, n.trial], ['overglass', 'lookout', null]);
});

test('the first way leads to the shop, once; then the trials speak for themselves', () => {
  assert.equal(next({ seenShop: false }).go.mark, 'repair-front');
  assert.equal(next({ seenShop: false }).trial, 'memory');
  assert.equal(next().text, 'next of memory.');
  assert.equal(next({ won: ['memory'] }).trial, 'craft');
  assert.equal(next({ won: ['memory', 'craft'] }).trial, 'nerve');
  assert.equal(next({ won: ['nerve'], seenShop: false }).text, 'next of memory.');
  assert.equal(next({ won: ['fourth'] }).trial, 'memory', 'a gift that came early changes nothing about the trials');
});

test('a trial that is not here is never the next thing, and one that says nothing is still named', () => {
  assert.equal(next({ missing: ['memory'], seenShop: false }).trial, 'craft');
  assert.equal(next({ missing: ['memory', 'craft'] }).trial, 'nerve');
  assert.equal(next({ nextOf: () => null }).text, 'riddle of memory');
});

test('three panes burn: who could give the fourth, as it really is', () => {
  const ask = more => next({ won: THREE, ...more }), cal = { here: ['Cal'], away: 0 }, gone = n => ({ here: [], away: n });
  for (const n of [ask(), ask({ others: cal }), ask({ others: gone(1) }), ask({ friend: { name: 'Imani Vesper', points: 80, mark: 'folk-night-nurse' } })]) {
    assert.equal(n.trial, 'fourth');
    assert.match(n.text, /^Three panes are lit\. The fourth cannot be won: somebody has to give you theirs\./);
  }
  assert.match(ask().text, /The townsfolk hold one, too\. Wren Tully mends small machines\. Start with a favour\.$/, 'whoever is alone gets a name');
  assert.deepEqual([ask().go.world, ask().go.mark, ask().people], ['overglass', 'folk-mechanic', false], 'and the way there, not an empty list');
  assert.ok(GIVERS.some(g => g.name === 'Wren Tully' && `folk-${g.mark}` === ask().go.mark), 'she does hold one');
  assert.deepEqual([ask({ others: cal }).go, ask({ others: cal }).people, ask({ folk: false }).people], [null, true, false]);
  assert.match(ask({ folk: false }).text, /it takes a second player\.$/);
  assert.match(ask({ others: cal }).text, /Cal is here and still holds theirs\. Ask\.$/, 'whoever stands here is called by their name');
  assert.match(ask({ others: { here: ['Cal', 'Dee', 'Eli'], away: 4 } }).text, /Cal, Dee and Eli are here and still hold theirs/);
  assert.match(ask({ others: { here: [...'abcd'], away: 0 } }).text, /Four people are here/);
  // Somebody in another world does not help right now, so there is still a way to go in the city.
  assert.match(ask({ others: gone(1) }).text, /One person in another world still holds theirs\. The townsfolk hold one, too\. Wren Tully/);
  assert.deepEqual([ask({ others: gone(1) }).go.mark, ask({ others: gone(1) }).people], ['folk-mechanic', false]);
  assert.match(ask({ others: gone(24), folk: false }).text, /24 people in other worlds still hold theirs\.$/);
  const friend = points => ask({ friend: { name: 'Imani Vesper', points, mark: 'folk-night-nurse' } });
  assert.match(friend(80).text, /Imani Vesper would/); assert.equal(friend(80).go.mark, 'folk-night-nurse');
  assert.match(friend(40).text, /likes you, but is not a close friend yet/);
  assert.match(friend(3).text, /hardly knows you yet/);
});

test('four panes, the finale, and a server on which something is missing', () => {
  assert.equal(next({ won: FOUR }).go.mark, 'coin-plaque');
  const done = next({ won: FOUR, finale: { place: 1 }, world: { slug: 'a-kite', name: 'A Kite' } });
  assert.match(done.text, /A Kite/); assert.match(done.text, /You still hold a quarter to give away/); assert.equal(done.go.world, 'a-kite');
  assert.doesNotMatch(next({ won: FOUR, finale: { place: 1 }, given: { to: {} } }).text, /still hold/);
  const stuck = next({ won: ['memory', 'fourth'], missing: ['craft', 'nerve'] });
  assert.equal(stuck.go, null);
  assert.match(stuck.text, /nothing left to do here for now\. Nerve and Craft are still dark/);
  assert.match(stuck.text, /Craft is not on this server\./);
  assert.match(next({ won: ['memory'], missing: ['craft', 'nerve'] }).text, /^One pane is lit, and nothing more can be won on this server\. The fourth is always a gift: somebody has to give you theirs\./);
});

test('in every state there is exactly one next thing, and it is a sentence', () => {
  const flags = [false, true];
  for (let bits = 0; bits < 16; bits++) for (let gone = 0; gone < 8; gone++) for (const started of flags) for (const finale of flags) {
    const n = next({ started, won: FOUR.filter((_, i) => bits >> i & 1), missing: THREE.filter((_, i) => gone >> i & 1), finale: finale && bits === 15 ? { place: 1 } : null });
    assert.ok(typeof n.text === 'string' && n.text.length > 10 && /[.?]$/.test(n.text), n.text);
    assert.ok(n.go === null || (n.go.world && n.go.label));
    assert.doesNotMatch(n.text, /undefined|null|\. \./);
  }
});

test('every line of the townsfolk fits on a quarter', () => {
  assert.equal(new Set(GIVERS.map(g => g.id)).size, 14);
  for (const g of GIVERS) assert.ok(g.line.length <= 80 && g.says.length > 20, g.id);
});

// ── the gift ────────────────────────────────────────────────────────────────
async function company(only, names) {
  const s = await server({ only }), hunt = s.kernel.use('hunt'), people = [];
  for (const name of names) { const c = await s.client({ name }); await c.enter('overglass'); people.push(Object.assign(c, { uid: s.kernel.users.byName(name).id })); }
  return { s, hunt, people };
}
const refused = (promise, words) => assert.rejects(promise, err => { assert.match(err.message, words); return true; });

test('from hand to hand: offer, line, yes, both rows, the setting, and never again', async () => {
  const { s, hunt, people: [ann, bob, cleo] } = await company(['core', 'hunt'], ['Ann', 'Bob', 'Cleo']);
  try {
    const { db, inventory, rooms } = s.kernel;
    await refused(ann.request(MSG.give, { to: bob.uid }), /do not know yet what you are holding/);
    hunt.clue(ann.uid, 'first'); hunt.clue(bob.uid, 'first'); hunt.clue(cleo.uid, 'first');
    await refused(ann.request(MSG.give, { to: ann.uid }), /cannot use your own/);
    await refused(ann.request(MSG.give, { to: 'nobody' }), /not here any more/);
    await refused(ann.request(MSG.give, { to: bob.uid, line: 'x'.repeat(81) }), /./);

    const { id, seconds } = await ann.request(MSG.give, { to: bob.uid, line: 'For the way home.' });
    assert.equal(seconds, 45);
    const offer = await bob.next(MSG.offer);
    assert.deepEqual([offer.id, offer.from.name, offer.line], [id, 'Ann', 'For the way home.']);
    assert.equal(rooms.playerOf(ann.uid)._extra[EXTRA.out], bob.uid);
    await refused(ann.request(MSG.give, { to: cleo.uid }), /holding it out to Bob already/);
    await refused(cleo.request(MSG.answer, { id, yes: true }), /no longer held out/);
    await refused(ann.request(MSG.answer, { id, yes: true }), /no longer held out/);

    await bob.request(MSG.answer, { id, yes: true });
    const [a, b] = [await ann.next(MSG.handover), await bob.next(MSG.handover)];
    assert.deepEqual(a, b);
    assert.deepEqual([a.from.name, a.to.name, a.line, a.face.length], ['Ann', 'Bob', 'For the way home.', 2]);
    assert.deepEqual(await cleo.next(TELL.pass), { from: ann.uid, to: bob.uid, at: a.at, face: a.face });
    const row = db.get("SELECT * FROM hunt_quarters WHERE user_id = ? AND quarter = 'fourth'", bob.uid), given = db.get('SELECT * FROM hunt_given WHERE user_id = ?', ann.uid);
    assert.deepEqual([row.from_id, row.from_name, row.line], [ann.uid, 'Ann', 'For the way home.']);
    assert.deepEqual([given.to_id, given.to_name], [bob.uid, 'Bob']);
    assert.equal(inventory.count(ann.uid, SETTING), 1);
    assert.equal(inventory.list(ann.uid).find(i => i.item === SETTING).meta.to, 'Bob');
    assert.deepEqual(rooms.playerOf(bob.uid)._extra[EXTRA.has], ['fourth']);
    const p = rooms.playerOf(ann.uid), q = rooms.playerOf(bob.uid);
    assert.ok(Math.abs(Math.hypot(p.x - q.x, p.z - q.z) - 1) < 0.05, 'they stand at arm\'s length');

    await refused(bob.request(MSG.answer, { id, yes: true }), /no longer held out/);
    await refused(ann.request(MSG.give, { to: cleo.uid }), /gave yours to Bob/);
    await refused(cleo.request(MSG.give, { to: bob.uid }), /already holds one, from Ann/);
    await ann.reconnect();
    assert.equal(inventory.count(ann.uid, SETTING), 1, 'coming back does not make a second setting');
  } finally { await s.stop(); }
});

test('no, taking it back, two hands at once, leaving, and a hand that comes too late', async () => {
  const { s, hunt, people: [ann, bob, cleo] } = await company(['core', 'hunt'], ['Ann', 'Bob', 'Cleo']);
  try {
    for (const c of [ann, bob, cleo]) hunt.clue(c.uid, 'first');
    const hold = async (from, to) => { const { id } = await from.request(MSG.give, { to: to.uid }); await to.next(MSG.offer, m => m.id === id); return id; };
    const one = await hold(ann, bob);
    await bob.request(MSG.answer, { id: one, yes: false });
    const no = await ann.next(MSG.handover);
    assert.deepEqual([no.refused, no.why, no.to.name], [true, 'no', 'Bob']);
    await refused(ann.request(MSG.give, { to: bob.uid }), /said not yet/);

    const two = await hold(ann, cleo);
    await ann.request(MSG.back, {});
    assert.match((await cleo.next(MSG.offer, m => m.gone && m.id === two)).text, /took it back/);

    const three = await hold(ann, cleo), four = await hold(bob, cleo);
    await cleo.request(MSG.answer, { id: four, yes: true });
    assert.equal((await ann.next(MSG.handover)).why, 'else');
    assert.equal((await cleo.next(MSG.offer, m => m.gone && m.id === three)).gone, true);
    assert.deepEqual(hunt.quarters(cleo.uid), ['fourth']);

    const dee = await s.client({ name: 'Dee' });
    await dee.enter('overglass');
    dee.uid = s.kernel.users.byName('Dee').id;
    const five = await hold(ann, dee);
    await dee.close();
    await s.kernel.rooms.send(ann.uid, s.kernel.worlds.bySlug('repair-shop').id);
    const left = await ann.next(MSG.handover);
    assert.equal(left.why, 'left');
    assert.ok(five && left.text.length > 10);
    assert.equal((await ann.request(MSG.page, {})).holds, true, 'whoever was not answered still holds theirs');
  } finally { await s.stop(); }
});

test('far away, and a hand held out across the plaza', async () => {
  const { s, hunt, people: [ann, bob] } = await company(['core', 'hunt'], ['Ann', 'Bob']);
  try {
    hunt.clue(ann.uid, 'first');
    const p = s.kernel.rooms.playerOf(bob.uid), at = [p.x, p.y, p.z];
    p.teleport(at[0], at[1], at[2] + 9);
    await refused(ann.request(MSG.give, { to: bob.uid }), /too far away/);
    p.teleport(...at);
    const { id } = await ann.request(MSG.give, { to: bob.uid });
    p.teleport(at[0], at[1], at[2] + 12);
    await refused(bob.request(MSG.answer, { id, yes: true }), /Go back to Ann first/);
    p.teleport(...at);
    await bob.request(MSG.answer, { id, yes: true });
    assert.deepEqual(hunt.quarters(bob.uid), ['fourth']);
  } finally { await s.stop(); }
});

test('whoever has blocked somebody is not offered anything, and a block takes the hand down', async () => {
  const { s, hunt, people: [ann, bob] } = await company(['core', 'hunt', 'accounts'], ['Ann', 'Bob']);
  try {
    hunt.clue(ann.uid, 'first');
    const { id } = await ann.request(MSG.give, { to: bob.uid });
    await bob.next(MSG.offer);
    await bob.request('accounts.block', { id: ann.uid, on: true });
    assert.equal((await ann.next(MSG.handover)).why, 'off');
    await refused(bob.request(MSG.answer, { id, yes: true }), /no longer held out/);
    await assert.rejects(ann.request(MSG.give, { to: bob.uid }));
    assert.equal(bob.got(MSG.offer).filter(m => !m.gone).length, 0);
    assert.deepEqual(hunt.quarters(bob.uid), []);
  } finally { await s.stop(); }
});

// ── townsfolk and the board ─────────────────────────────────────────────────
test('a close friend among the townsfolk gives theirs, anybody else does not', async () => {
  const { s, hunt, people: [ann] } = await company(['core', 'hunt', 'folk'], ['Ann']);
  try {
    const { db } = s.kernel, folk = s.kernel.use('folk'), topics = [];
    hunt.clue(ann.uid, 'first');
    for (const id of ['nerve', 'memory', 'craft']) db.run('INSERT INTO hunt_quarters VALUES (?, ?, 1, 1, NULL, NULL, \'\')', ann.uid, id);
    assert.match((await ann.request(MSG.page, {})).next.text, /Wren Tully mends small machines\. Start with a favour/);
    // The real friendship is weeks of talk; here the service says what it will say then.
    const friendship = folk.friendship;
    folk.friendship = (userId, id) => (id === 'imani' ? 69 : friendship(userId, id));
    assert.match((await ann.request(MSG.page, {})).next.text, /Imani Vesper likes you, but is not a close friend yet/);
    folk.friendship = (userId, id) => (id === 'imani' ? 70 : friendship(userId, id));
    const page = await ann.request(MSG.page, {});
    assert.match(page.next.text, /Imani Vesper would/);
    assert.equal(page.next.go.mark, 'folk-night-nurse');
    assert.ok(page.next.go.at.every(Number.isFinite));

    const at = s.kernel.worlds.bySlug('overglass').marks['folk-night-nurse'][0];
    s.kernel.rooms.playerOf(ann.uid).teleport(at.x + 1.2, at.y, at.z);
    const talk = await ann.request('folk.talk', { who: 'imani' });
    topics.push(...talk.options.filter(o => /holding something/.test(o.label)));
    assert.equal(topics.length, 1);
    await ann.request('folk.choose', { who: 'imani', pick: topics[0].id });
    const row = db.get("SELECT from_id, from_name, line FROM hunt_quarters WHERE user_id = ? AND quarter = 'fourth'", ann.uid);
    assert.deepEqual({ ...row }, { from_id: 'folk:imani', from_name: 'Imani Vesper', line: GIVERS.find(g => g.id === 'imani').line });
    const again = await ann.request('folk.talk', { who: 'imani' });
    assert.ok(!again.options.some(o => /holding something/.test(o.label)), 'she had one');
    assert.equal((await ann.request(MSG.page, {})).next.go.mark, 'coin-plaque');
  } finally { await s.stop(); }
});

test('the High Board hangs in the city and follows within a second', async () => {
  const { s, hunt, people: [ann, bob] } = await company(['core', 'hunt'], ['Ann', 'Bob']);
  try {
    const room = s.kernel.rooms.ofUser(ann.uid);
    assert.equal(room.props.all('hunt:board').length, 1);
    assert.deepEqual(room.state.get(BOARD), []);
    ann.clear();
    hunt.gift(ann.uid, { id: 'baker', name: 'The baker' }, 'Eat.');
    const t0 = Date.now(), told = await ann.next('state', m => m.key === BOARD);
    assert.ok(Date.now() - t0 < 1000);
    assert.deepEqual(told.value.map(r => [r.name, r.quarters, r.finale]), [['Ann', ['fourth'], false]]);
    hunt.gift(bob.uid, { id: 'baker', name: 'The baker' }, 'Eat.');
    assert.equal((await ann.next('state', m => m.key === BOARD && m.value.length === 2, 1500)).value[1].name, 'Bob');
    await sleep(1100);
    assert.equal(ann.got('state').filter(m => m.key === BOARD).length, 0, 'quiet when nothing changes');
  } finally { await s.stop(); }
});

test('nothing on the page of a beginner tells what an answer is', async () => {
  const { s, hunt, people: [ann] } = await company(['core', 'hunt'], ['Ann']);
  try {
    const before = await ann.request(MSG.page, {});
    assert.deepEqual([before.started, before.trials.length, before.traces.length], [false, 0, 0]);
    hunt.clue(ann.uid, 'first');
    const page = await ann.request(MSG.page, {});
    assert.deepEqual(Object.keys(page.next).sort(), ['go', 'people', 'text', 'trial']);
    assert.equal(page.next.people, false);
    assert.deepEqual(page.traces.map(t => t.id), ['first'], 'only what was found');
    assert.ok(page.next.text.length > 10);
  } finally { await s.stop(); }
});
