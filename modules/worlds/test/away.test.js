// The card on arrival: who came, who liked it, what they wrote, once and in few words.
import test from 'node:test';
import assert from 'node:assert/strict';
import { server } from '../../../tools/testkit.mjs';
import { setupAway } from '../client/away.js';
import { tellAway } from '../server/away.js';

const person = (name, more = {}) => ({ id: name ?? 'x', name, visited: true, liked: false, line: undefined, lines: 0, ...more });
const line = (text, at = 1) => ({ line: { text, at }, lines: 1 });
const yard = people => ({ id: 'w1', name: 'Borrowed Afternoon', people });

test('worlds: the news of an absence in words', () => {
  const text = (...a) => tellAway(...a)?.text ?? null;
  assert.equal(text([]), null);
  assert.equal(text([yard([person('Bob')])]), 'Bob visited Borrowed Afternoon.');
  assert.equal(text([yard([person('Bob', { liked: true, ...line('What a pond!') })])]), 'Bob visited Borrowed Afternoon, gave it a heart and wrote "What a pond!"');
  assert.equal(text([yard([person('Bob', { visited: false, liked: true })])]), 'Bob gave Borrowed Afternoon a heart.');
  assert.equal(text([yard([person('Bob', { visited: false, ...line('Hello') })])]), 'Bob wrote in the guest book of Borrowed Afternoon: "Hello"');
  assert.equal(text([yard([person(null)])]), 'Somebody visited Borrowed Afternoon.');
  assert.equal(text([yard([person('Bob', line('One', 1)), person('Cleo', { liked: true, ...line('Two', 2) }), person('Dan')])]), 'Bob, Cleo and Dan visited Borrowed Afternoon. Cleo gave it a heart and wrote "Two", and one more line waits.');
  assert.equal(text([yard(['Bob', 'Cleo', 'Dan', 'Eva', 'Fay'].map(n => person(n, { liked: true })))]), 'Bob, Cleo and 3 others visited Borrowed Afternoon. You have 5 new hearts.');
  assert.equal(text([yard([person('Bob')]), { id: 'w2', name: 'Kiln Street', people: [person('Bob', { liked: true })] }]), 'Bob visited Borrowed Afternoon and Kiln Street. Bob gave Kiln Street a heart.');
  assert.equal(text([], [{ id: 'w3', name: 'Salt Quay', by: 'Ann' }]), 'Ann made you a builder of Salt Quay.');
  assert.equal(text([yard([person('Bob', line('Hi'))])], [{ id: 'w3', name: 'Salt Quay', by: 'Ann' }]), 'Bob visited Borrowed Afternoon and wrote "Hi". Ann made you a builder of Salt Quay.');
  assert.ok(text([yard([person('Bob', line('x'.repeat(140)))])]).length < 120);
  assert.deepEqual([tellAway([yard([person('Bob', line('Hi'))])]).open, tellAway([yard([person('Bob')])]).open, tellAway([], [{ id: 'w3', name: 'Q', by: 'A' }]).open], ['book', 'page', 'go']);
});

test('worlds: whoever comes back is told once what happened', async t => {
  const s = await server({ only: ['core', 'worlds'] });
  t.after(() => s.stop());
  let blocked = false, hides = false;
  s.kernel.provide('accounts', { blocked: () => blocked, allows: (who, what) => !(what === 'where' && hides) });
  let ann = await s.client({ name: 'Ann' });
  const bob = await s.client({ name: 'Bob' }), { cookie } = ann;
  await ann.enter('overglass');
  await bob.enter('overglass');
  const { card: { id } } = await ann.request('worlds.create', { name: 'Borrowed Afternoon', template: 'core:studio', seed: 7 });
  s.kernel.worlds.update(id, { visibility: 'public' });
  assert.equal((await ann.request('worlds.away')).news, null);
  const away = async fn => {
    await ann.close();
    for (let i = 0; i < 100 && s.kernel.users.isOnline(ann.me.id); i++) await new Promise(r => { setTimeout(r, 20); });
    await fn();
    ann = await s.client({ cookie });
    return (await ann.request('worlds.away')).news;
  };
  const read = news => ann.request('worlds.away', { seen: news.at }), visit = async (who = bob) => { await who.enter('overglass'); await who.enter(id); };

  const news = await away(async () => { await visit(); await bob.request('worlds.like', { world: id, on: true }); await bob.request('worlds.sign', { world: id, text: 'What a pond!' }); });
  assert.deepEqual([news.text, news.world, news.open], ['Bob visited Borrowed Afternoon, gave it a heart and wrote "What a pond!"', { id, name: 'Borrowed Afternoon' }, 'book']);
  const again = await away(() => {});
  assert.equal(again?.text, news.text, 'a page that was gone before the card came hears it again');
  await read(again);
  assert.equal(await away(() => {}), null, 'nothing is told twice');
  assert.equal(await away(() => visit()), null, 'that Bob comes and goes is news once a day');
  const cleo = await s.client({ name: 'Cleo' });
  hides = true;
  const hidden = await away(() => visit(cleo));
  assert.equal(hidden.text, 'Somebody visited Borrowed Afternoon.');
  await read(hidden);
  const dan = await s.client({ name: 'Dan' });
  blocked = true;
  assert.equal(await away(() => visit(dan)), null);
  blocked = hides = false;

  // A builder's right that was given while somebody was not here.
  const other = await bob.request('worlds.create', { name: 'Salt Quay', template: 'core:studio', seed: 7 });
  const given = await away(() => bob.request('worlds.role', { world: other.card.id, who: ann.me.id, role: 'editor' }));
  assert.equal(given.text, 'Bob made you a builder of Salt Quay.');
  const { cards } = await ann.request('worlds.list', { tab: 'mine' });
  assert.deepEqual(cards.map(x => [x.name, x.mine, x.role]), [['Borrowed Afternoon', true, 'owner'], ['Salt Quay', false, 'editor']]);
});

test('worlds: a quoted line that ends with a full stop gets no second one', () => {
  const line = text => [{ id: 'w', name: 'Kiln Street', people: [{ id: 'b', name: 'Bob', visited: true, liked: false, line: { text, at: 1 }, lines: 1 }] }], by = [{ id: 'x', name: 'Yard', by: 'Ann' }];
  assert.equal(tellAway(line('Good bench.'), by).text, 'Bob visited Kiln Street and wrote "Good bench." Ann made you a builder of Yard.');
  assert.equal(tellAway(line('Good bench'), by).text, 'Bob visited Kiln Street and wrote "Good bench". Ann made you a builder of Yard.');
});

test('worlds: the card of a world that is ready goes as soon as one stands there, by whatever way', async () => {
  const cards = [], ways = new Set(), arrive = id => { for (const fn of [...ways]) fn({ world: { id } }); };
  let mode = null, closed = 0, ended = 0, here = 'w_hub';
  const app = {
    store: { get: () => ({ id: here }), on: (key, fn) => { mode = fn; return () => {}; } }, log: { debug() {} },
    bus: { on: (event, fn) => { ways.add(fn); return () => ways.delete(fn); }, once: (event, fn) => { const one = d => { ways.delete(one); fn(d); }; ways.add(one); } },
    ui: { banner: show => show({ end: () => { ended++; } }) },
  };
  const c = { ask: async verb => (verb === 'away' ? { news: null } : { world: { id: 'w_new', name: 'Salt Quay' } }), parts: { keep: { question: card => { cards.push(card); return () => { closed++; }; } } } };
  const settle = () => new Promise(done => { setTimeout(done, 5); });
  setupAway(app, c);
  mode('play');
  arrive('w_hub');
  await settle();
  assert.equal(cards[0].title, 'Salt Quay is ready');
  arrive('w_other');
  assert.equal(closed, 0);
  arrive('w_new');
  await settle();
  assert.deepEqual([closed, ended, ways.size], [1, 1, 0]);

  here = 'w_new';                                                    // loaded the page again in that very world
  setupAway(app, c);
  mode('play');
  arrive('w_new');
  await settle();
  assert.deepEqual([cards.length, ended], [1, 2]);
});
