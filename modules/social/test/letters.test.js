// Letters and what travels in them, against a real server: what arrives, what is refused, and that a refusal costs nobody anything.
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { server, sleep } from '../../../tools/testkit.mjs';
import { MOST } from '../shared/messages.js';

const HAT = 'social:test-hat', BOLT = 'social:test-bolt', MEDAL = 'social:test-medal';
let s, k, ann, bob, cat, gil, blocked = new Set(), rule = null, n = 0;
const pair = (a, b) => [a, b].sort().join(' ');

before(async () => {
  s = await server({ only: ['core', 'social'] });
  k = s.kernel;
  // Accounts and economy have tests of their own; here only their answers matter.
  k._provide(null, 'accounts', { blocked: (a, b) => blocked.has(pair(a, b)), clean: text => (text.includes('rude') ? { ok: false, reason: 'Say it kindly.' } : { ok: true, text: text.replace('darn', '****') }) });
  k._provide(null, 'economy', { mayGive: () => rule });
  k.reg.items.add({ id: HAT, title: 'Test hat', kind: 'wearable', rarity: 'common', slot: 'hat' });
  k.reg.items.add({ id: BOLT, title: 'Test bolt', kind: 'material', rarity: 'common', stack: 50 });
  k.reg.items.add({ id: MEDAL, title: 'Test medal', kind: 'keepsake', rarity: 'rare', tradable: false });
  ann = await s.client({ name: 'Ann', password: 'lanterns at noon', keepChunks: false });
  bob = await s.client({ name: 'Bob', password: 'lanterns at noon', keepChunks: false });
  cat = await s.client({ name: 'Cat', password: 'lanterns at noon', keepChunks: false });
  gil = await s.client({ name: 'Gil', keepChunks: false });
  for (const c of [ann, bob, cat, gil]) await c.enter('overglass');
  befriend(ann, bob);
  befriend(ann, gil);
  k.wallet.grant(ann.me.id, 500, 'For the test');
});
after(() => s?.stop());

function befriend(a, b) {
  for (const [x, y] of [[a, b], [b, a]]) k.db.run('INSERT INTO social_friends VALUES (?, ?, ?) ON CONFLICT DO NOTHING', x.me.id, y.me.id, k.now());
}
const coins = c => k.wallet.balance(c.me.id), count = (c, item) => k.inventory.count(c.me.id, item), give = (c, item, qty = 1) => k.inventory.add(c.me.id, item, qty);
const box = async c => (await c.request('social.letters')).letters;
const write = (from, to, more = {}) => from.request('social.letter.send', { to: to.me?.id ?? to, text: 'Look what I found.', coins: 0, gifts: [], key: `k${++n}`, ...more });
/** Nobody may send more than six letters a minute, so most tests bring a writer of their own. */
async function writer(name, ...friends) {
  const c = await s.client({ name, password: 'lanterns at noon', keepChunks: false });
  for (const f of friends) befriend(c, f);
  await c.enter('overglass');
  return c;
}
/** Everything that could be won or lost, as text. */
const state = () => JSON.stringify([ann, bob, cat, gil].map(c => [coins(c), k.inventory.list(c.me.id)])) + k.db.get('SELECT count(*) AS n FROM ledger').n + JSON.stringify(k.db.all('SELECT id FROM social_letters ORDER BY id'));
async function refused(promise, words) {
  await assert.rejects(promise, err => { assert.match(err.message, words); return true; });
}
async function untouched(send, words) {
  const was = state();
  await refused(send(), words);
  assert.equal(state(), was, 'a refused letter must change nothing');
}

test('coins and things arrive with the letter, at once', async () => {
  const hat = give(ann, HAT), bolts = give(ann, BOLT, 10), before = [coins(ann), coins(bob)];
  bob.clear();
  await write(ann, bob, { text: 'For the roof.\nMind the darn cat.', coins: 40, gifts: [{ stack: hat.id, qty: 1 }, { stack: bolts.id, qty: 4 }] });
  const letter = await bob.next('social.letter');
  assert.equal(letter.from.id, ann.me.id);
  assert.equal(letter.name, 'Ann');
  assert.equal(letter.text, 'For the roof.\nMind the **** cat.');
  assert.equal(letter.coins, 40);
  assert.deepEqual(letter.gifts, [{ item: HAT, qty: 1 }, { item: BOLT, qty: 4 }]);
  assert.equal(letter.world, 'Overglass');
  assert.equal(letter.opened, false);
  assert.deepEqual([coins(ann), coins(bob)], [before[0] - 40, before[1] + 40]);
  assert.deepEqual([count(ann, HAT), count(ann, BOLT), count(bob, HAT), count(bob, BOLT)], [0, 6, 1, 4]);
});

test('the same letter sent twice arrives once, also after it was thrown away', async () => {
  const bolts = k.inventory.list(ann.me.id).find(x => x.item === BOLT), key = 'same-key', more = { key, coins: 10, gifts: [{ stack: bolts.id, qty: 1 }] };
  const [a, b] = [coins(ann), coins(bob)], had = (await box(bob)).length;
  const first = await write(ann, bob, more);
  assert.deepEqual(await write(ann, bob, more), { again: true, same: true, to: 'Bob' });
  assert.equal((await box(bob)).length, had + 1);
  await bob.request('social.letter.drop', { id: first.id });
  assert.deepEqual(await write(ann, bob, more), { again: true, same: true, to: 'Bob' });
  assert.equal((await box(bob)).length, had);
  assert.deepEqual([coins(ann), coins(bob), count(ann, BOLT)], [a - 10, b + 10, 5]);
});

test('a changed letter under the same key is not taken for the first one, and nothing is paid twice', async () => {
  const uma = await writer('Uma', bob, cat), key = 'lost-answer';
  k.wallet.grant(uma.me.id, 100, 'For the test');
  const hat = give(uma, HAT), first = await write(uma, bob, { key, text: 'First', coins: 10, gifts: [{ stack: hat.id, qty: 1 }] });
  const was = state();
  for (const [to, more] of [[cat, {}], [bob, { text: 'Second' }], [bob, { coins: 11 }], [bob, { gifts: [] }]]) {
    assert.deepEqual(await write(uma, to, { key, text: 'First', coins: 10, gifts: [{ stack: hat.id, qty: 1 }], ...more }), { again: true, same: false, to: 'Bob' });
  }
  assert.equal(state(), was);
  await bob.request('social.letter.drop', { id: first.id });
  assert.deepEqual(await write(uma, cat, { key, text: 'First' }), { again: true, same: false, to: 'Bob' }, 'also after the first one was thrown away');
});

test('somebody who is away finds letter and gifts later', async () => {
  const bolts = k.inventory.list(ann.me.id).find(x => x.item === BOLT), was = coins(bob);
  const twice = { key: 'while-away', coins: 5, gifts: [{ stack: bolts.id, qty: 1 }] };
  await bob.close();
  await sleep(100);
  await write(ann, bob, twice);
  await write(ann, bob, twice);
  await bob.reconnect();
  const news = (await box(bob)).filter(l => !l.opened && l.coins === 5);
  assert.equal(news.length, 1);
  assert.equal(coins(bob), was + 5);
  assert.equal(bob.hello.coins, was + 5);
  await bob.enter('overglass');
});

test('too few coins, worn, untradable, foreign and missing things: refused, and nobody has lost or gained anything', async () => {
  const dora = await writer('Dora', bob);
  k.wallet.grant(dora.me.id, 30, 'For the test');
  const hat = give(dora, HAT), medal = give(dora, MEDAL), bolts = give(dora, BOLT, 3), foreign = give(cat, BOLT, 3);
  k.inventory.equip(dora.me.id, hat.id);
  await untouched(() => write(dora, bob, { coins: 31, gifts: [{ stack: bolts.id, qty: 1 }] }), /that many coins/);
  await untouched(() => write(dora, bob, { coins: 5, gifts: [{ stack: bolts.id, qty: 1 }, { stack: hat.id, qty: 1 }] }), /wearing Test hat/);
  await untouched(() => write(dora, bob, { coins: 5, gifts: [{ stack: bolts.id, qty: 1 }, { stack: medal.id, qty: 1 }] }), /Test medal cannot be given away/);
  await untouched(() => write(dora, bob, { coins: 5, gifts: [{ stack: foreign.id, qty: 1 }] }), /not in your bag/);
  await untouched(() => write(dora, bob, { coins: 5, gifts: [{ stack: bolts.id, qty: 2 }, { stack: bolts.id, qty: 2 }] }), /that many: Test bolt/);
  await untouched(() => write(dora, bob, { coins: 5, gifts: [{ stack: 'i_nothing', qty: 1 }] }), /not in your bag/);
  await dora.close();
});

test('broken requests do not reach the letter box', async () => {
  const eve = await writer('Eve', bob), bolts = give(eve, BOLT, 5);
  await untouched(() => write(eve, bob, { coins: -5 }), /between 0/);
  await untouched(() => write(eve, bob, { coins: 1.5 }), /whole number/);
  await untouched(() => write(eve, bob, { text: '   ' }), /must not be empty/);
  await eve.close();
  const ivy = await writer('Ivy', bob);
  await untouched(() => write(ivy, bob, { gifts: Array(4).fill({ stack: bolts.id, qty: 1 }) }), /at most 3/);
  await untouched(() => write(ivy, bob, { text: 'something rude' }), /kindly/);
  await untouched(() => write(ivy, ivy, {}), /That is you/);
  await untouched(() => write(ivy, 'u_nobody', {}), /no account here/);
  await ivy.close();
});

test('guests write, but send no gifts; the economy may say no as well', async () => {
  const bolts = give(gil, BOLT, 2);
  k.wallet.grant(gil.me.id, 50, 'For the test');
  await write(gil, ann, { text: 'Just words.' });
  await untouched(() => write(gil, ann, { coins: 1 }), /password/);
  await untouched(() => write(gil, ann, { gifts: [{ stack: bolts.id, qty: 1 }] }), /password/);
  assert.match((await gil.request('social.letters')).noGifts, /password/);
  rule = 'Not before you have earned something.';
  try { await untouched(() => write(cat, ann, { coins: 1 }), /Make friends|earned something/); assert.equal((await box(cat)).length, 0); } finally { rule = null; }
});

test('strangers cannot write, but whoever got a letter may answer it', async () => {
  await untouched(() => write(cat, ann, {}), /Make friends with Ann first/);
  const jon = await writer('Jon');
  await untouched(() => write(jon, cat, {}), /Make friends with Cat first/);
  k.use('social').letter(jon.me.id, { from: cat.me.id, text: 'From Cat, through the house.' });
  await write(jon, cat, { text: 'Hello Cat.' });
  await write(cat, jon, { text: 'Hello Jon.' });
  await jon.close();
});

test('blocked people cannot write to each other, and are not told who did it', async () => {
  blocked.add(pair(gil.me.id, ann.me.id));
  await untouched(() => write(gil, ann, {}), /^Ann cannot be reached\.$/);
  assert.equal(k.use('social').letter(ann.me.id, { from: gil.me.id, text: 'Around the corner.', coins: 5 }), null);
  blocked.clear();
});

test('a full box: read letters make room, unread ones do not', async () => {
  const fay = await s.client({ name: 'Fay', password: 'lanterns at noon', keepChunks: false }), social = k.use('social');
  befriend(fay, cat);
  const first = social.letter(fay.me.id, { name: 'The house', text: 'Number 0' });
  for (let i = 1; i < MOST.letters; i++) social.letter(fay.me.id, { name: 'The house', text: `Number ${i}` });
  assert.equal((await box(fay)).length, MOST.letters);
  k.wallet.grant(cat.me.id, 20, 'For the test');
  await untouched(() => write(cat, fay, { coins: 20 }), /letter box of Fay is full/);
  const was = state();
  assert.equal(social.letter(fay.me.id, { text: 'No room', coins: 99, items: [{ item: BOLT }], key: 'late' }), null);
  assert.equal(state(), was);
  await fay.request('social.letter.open', { id: first });
  fay.clear();
  await write(cat, fay, { coins: 20 });
  await fay.next('social.letters');                                          // the whole box, because an old letter went
  const now = await box(fay);
  assert.equal(now.length, MOST.letters);
  assert.equal(now[0].coins, 20);
  assert.ok(!now.some(l => l.id === first));
  await fay.request('social.letter.drop', { id: now[1].id });
  assert.ok(social.letter(fay.me.id, { text: 'Now there is room', coins: 99, key: 'late' }));      // the refusal did not use up the key
  assert.equal(coins(fay), 119);
  await fay.close();
});

test('post() pays once per key, for every person', () => {
  const social = k.use('social'), letter = { name: 'Old Marta', text: 'Thank you for the bulbs.', coins: 25, items: [{ item: BOLT, qty: 2 }, { item: HAT }], key: 'folk:bulbs' };
  const was = [coins(cat), count(cat, BOLT), count(cat, HAT)];
  const id = social.letter(cat.me.id, letter);
  assert.equal(typeof id, 'string');
  assert.equal(social.letter(cat.me.id, letter), null);
  assert.deepEqual([coins(cat), count(cat, BOLT), count(cat, HAT)], [was[0] + 25, was[1] + 2, was[2] + 1]);
  assert.ok(social.letter(bob.me.id, letter), 'another person gets the same letter');
  assert.equal(social.letter('u_nobody', letter), null);
  assert.throws(() => social.letter(cat.me.id, { text: 'x', items: [{ item: 'social:nothing' }], coins: 5 }), /no item/);
  assert.equal(coins(cat), was[0] + 25);
});

test('a letter that is taken back with the step it belonged to is never announced', async () => {
  await sleep(150);
  cat.clear();
  assert.throws(() => k.db.tx(() => { k.use('social').letter(cat.me.id, { text: 'Too early', coins: 5 }); throw new Error('the quest failed'); }), /quest failed/);
  await sleep(150);
  assert.equal(cat.got('social.letter').length, 0);
});

test('nobody reads, opens or throws away the letters of others', async () => {
  const id = k.use('social').letter(ann.me.id, { text: 'Only for Ann' });
  await bob.request('social.letter.open', { id });
  await bob.request('social.letter.drop', { id });
  assert.ok(!(await box(bob)).some(l => l.id === id));
  assert.equal((await box(ann)).find(l => l.id === id).opened, false);
  await ann.request('social.letter.open', { id });
  assert.equal((await box(ann)).find(l => l.id === id).opened, true);
});

test('the postmark names a world only when the reader may know it', async () => {
  const lea = await writer('Lea', bob), den = await k.worlds.create({ name: 'The Den', template: 'core:studio', ownerId: lea.me.id, visibility: 'private' });
  await lea.enter(den.id);
  await write(lea, bob, { text: 'From my den.' });
  assert.equal((await box(bob)).find(l => l.text === 'From my den.').world, '');
  await lea.close();
});

test('a deleted account takes its box along; its letters stay, without the name', async () => {
  const hal = await s.client({ name: 'Hal', keepChunks: false });
  befriend(hal, bob);
  await write(hal, bob, { text: 'Goodbye.' });
  k.use('social').letter(hal.me.id, { text: 'Never read' });
  k.bus.emit('user:remove', { user: k.users.get(hal.me.id) });
  assert.equal(k.db.get('SELECT count(*) AS n FROM social_letters WHERE to_id = ?', hal.me.id).n, 0);
  const left = (await box(bob)).find(l => l.text === 'Goodbye.');
  assert.deepEqual([left.from, left.name], [null, 'Somebody who has left']);
});
