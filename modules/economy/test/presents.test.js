// One present a day: that it reaches somebody exactly once whatever breaks, that nothing can be made of it, and that what comes out stays with its owner.
import test, { after, before, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { rm } from 'node:fs/promises';
import { server, sleep } from '../../../tools/testkit.mjs';
import { arrange, kindsOf } from '../client/bag.js';
import { GIVE, HELD_OUT, PARCEL, PRESENTS, PROPS, THINGS, storyOf, tuneOf } from '../shared/presents.js';
import { CASE } from '../shared/props-show.js';
import { BENCH } from '../shared/recipes.js';
import { EARN_FIRST } from '../shared/rules.js';

const PASS = 'lanterns at noon', DATA = path.resolve('.tmp', `presents-test-${process.pid}`), ONLY = ['core', 'economy', 'social', 'accounts'], DAY = 86400000;
let s, k, eco, n = 0;
const id = c => c.me.id, body = c => k.rooms.playerOf(id(c)), has = c => k.inventory.count(id(c), PARCEL), bag = (c, item) => k.inventory.list(id(c)).filter(x => (item ? x.item === item : k.reg.items.get(x.item).data?.gift && x.item !== PARCEL));
const parts = async () => (await import('../server/index.js')).default.eco;
/** Two new guests beside each other. */
async function pair(world = 'overglass') {
  const out = [await s.client({ name: `Ann ${++n}` }), await s.client({ name: `Bob ${n}` })];
  for (const c of out) await c.enter(world);
  const at = body(out[0]);
  body(out[1]).teleport(at.x + 1, at.y, at.z);
  return out;
}
/** From the outstretched hand to the thing in the other bag. */
async function gift(a, b) {
  const { gift: g } = await a.request('economy.give', { user: id(b) });
  await b.next('economy.present-held', d => d.gift === g);
  await b.request('economy.give-answer', { gift: g, yes: true });
  return g;
}
/** Everything that is or was a present in two bags. */
const all = (...people) => people.reduce((sum, c) => sum + has(c) + bag(c).length, 0);
/** Lets the calendar move on, and gives everybody who is here their present of the new day. */
async function tomorrow(...people) {
  const now = k.now;
  eco.k.now = () => now() + DAY;
  try { const { presents } = await parts(); for (const c of people) presents.morning(id(c)); } finally { eco.k.now = now; }
}

before(async () => { s = await server({ only: ONLY, data: DATA }); k = s.kernel; eco = await parts(); });
after(async () => { await s?.stop(); await rm(DATA, { recursive: true, force: true }).catch(() => {}); });
beforeEach(() => { k = s.kernel; });

// ── what they are ─────────────────────────────────────────────────────────
test('a dozen things, each with words of its own, none with a price', () => {
  assert.equal(THINGS.length, 12);
  for (const def of PRESENTS) {
    assert.equal(def.tradable, false, def.id);
    assert.equal(def.price, undefined, def.id);
    assert.equal(def.stack, 1, def.id);
    assert.ok(def.blurb && (def.id === PARCEL || def.data.for), def.id);
  }
  assert.equal(new Set(THINGS.map(d => d.blurb)).size, 12);
  assert.deepEqual(THINGS.filter(d => d.data.gift === 'put').map(d => d.data.prop).sort(), PROPS.map(p => p.id).sort());
  assert.ok(PROPS.every(p => p.hidden));
  assert.equal(storyOf(THINGS.find(d => d.data.once), { used: 1 }).title, 'Burnt-out sparkler');
});

test('the tune of a name is always the same and ends at home', () => {
  for (const name of ['Tilda', 'Bob', 'x', '', '李', 'Zoë 2']) { const t = tuneOf(name); assert.deepEqual(t, tuneOf(name)); assert.ok(t.length === 8 && t.every(v => v >= 0 && v <= 16) && t[7] === 0, name); }
  assert.notDeepEqual(tuneOf('Tilda'), tuneOf('Bob'));
});

test('in the bag they lie together under a word of their own', () => {
  const defOf = item => k.reg.items.get(item), stacks = [{ id: 'a', item: PARCEL }, { id: 'b', item: 'economy:paper-crown' }, { id: 'c', item: 'economy:relay' }];
  assert.deepEqual(kindsOf(stacks, defOf), [{ kind: 'present', count: 2 }, { kind: 'material', count: 1 }]);
  assert.deepEqual(arrange(stacks, defOf, { tab: 'present' }).map(x => x.id), ['b', 'a']);
  assert.deepEqual(arrange([{ id: 'b', item: 'economy:paper-crown', meta: { from: 'Tilda' } }], defOf, { search: 'tilda' }).length, 1);
});

// ── giving ────────────────────────────────────────────────────────────────
test('a guest gives, a guest gets, and both can read it', async () => {
  const [ann, bob] = await pair(), coins = [ann, bob].map(c => k.wallet.balance(id(c)));
  assert.deepEqual([has(ann), has(bob)], [1, 1]);
  const { gift: g } = await ann.request('economy.give', { user: id(bob) });
  assert.equal(body(ann)._extra[HELD_OUT], id(bob));
  assert.equal((await bob.next('economy.present-held')).from.name, ann.me.name);
  assert.equal(has(ann), 1);                                                                 // held out is not given
  await bob.request('economy.give-answer', { gift: g, yes: true });
  const scene = await ann.next('economy.used'), [thing] = bag(bob);
  assert.deepEqual([scene.item, scene.by, scene.ms, scene.data.from, scene.data.thing], [PARCEL, id(bob), GIVE.scene, id(ann), thing.item]);
  assert.deepEqual([has(ann), has(bob), bag(ann).length, bag(bob).length], [0, 1, 0, 1]);
  assert.deepEqual([thing.meta.from, thing.meta.by, thing.meta.to], [ann.me.name, id(ann), bob.me.name]);
  assert.equal(body(ann)._extra[HELD_OUT], undefined);
  const [toGiver, toTaker] = [await ann.next('economy.present-given'), await bob.next('economy.present-given')];
  assert.deepEqual([toGiver.mine, toGiver.name, toGiver.stack, toTaker.mine, toTaker.name, toTaker.stack], [false, bob.me.name, null, true, ann.me.name, thing.id]);
  assert.deepEqual([ann, bob].map(c => k.wallet.balance(id(c))), coins);
});

test('one a day: not twice, not back on the same day, and none piled up', async () => {
  const [ann, bob] = await pair(), cat = await s.client({ name: `Cat ${n}` });
  await cat.enter('overglass');
  body(cat).teleport(body(ann).x, body(ann).y, body(ann).z + 1);
  await gift(ann, bob);
  await assert.rejects(ann.request('economy.give', { user: id(cat) }), /Tomorrow there is a new one/);
  await assert.rejects(bob.request('economy.give', { user: id(ann) }), /gave you one today.*Yours keeps/);
  await gift(bob, cat);
  await ann.enter('overglass');
  assert.equal(has(ann), 0);                                                                 // another door is not another day
  await tomorrow(ann, cat);
  assert.deepEqual([has(ann), has(cat)], [1, 1]);                                            // cat kept hers of yesterday: still one
  await tomorrow(ann, cat);
  assert.deepEqual([has(ann), has(cat)], [1, 1]);
});

test('two answers at once, and an answer that is sent again, give one thing', async () => {
  const [ann, bob] = await pair(), { gift: g } = await ann.request('economy.give', { user: id(bob) });
  const answers = await Promise.allSettled([1, 2, 3].map(() => bob.request('economy.give-answer', { gift: g, yes: true })));
  assert.ok(answers.every(r => r.status === 'fulfilled'));
  assert.equal(bag(bob).length, 1);
  assert.equal(all(ann, bob), 2);
});

test('no and silence sound the same to the giver, and nothing is lost', async () => {
  const [ann, bob] = await pair(), { gift: g } = await ann.request('economy.give', { user: id(bob) });
  await assert.rejects(ann.request('economy.give-answer', { gift: g, yes: true }), /no longer held out/);          // not one's own
  await bob.request('economy.give-answer', { gift: g, yes: false });
  const { text } = await ann.next('economy.present-down');
  assert.match(text, /still with you/);
  assert.doesNotMatch(text, new RegExp(bob.me.name));
  assert.deepEqual([has(ann), bag(bob).length], [1, 0]);
  await assert.rejects(ann.request('economy.give', { user: id(bob) }), /Give it a minute/);
  await assert.rejects(bob.request('economy.give-answer', { gift: g, yes: true }), /no longer held out/);
});

test('from hand to hand: not from afar, not to oneself, not into two hands, not past each other', async () => {
  const [ann, bob] = await pair(), at = body(ann);
  await assert.rejects(ann.request('economy.give', { user: id(ann) }), /somebody else/);
  body(bob).teleport(at.x + 30, at.y, at.z);
  await assert.rejects(ann.request('economy.give', { user: id(bob) }), /Step closer/);
  body(bob).teleport(at.x + 1, at.y, at.z);
  const { gift: g } = await ann.request('economy.give', { user: id(bob) });
  await assert.rejects(ann.request('economy.give', { user: id(bob) }), /already/);
  await assert.rejects(bob.request('economy.give', { user: id(ann) }), /Take that one first/);
  body(bob).teleport(at.x + 30, at.y, at.z);
  await assert.rejects(bob.request('economy.give-answer', { gift: g, yes: true }), /Go back to/);
  body(bob).teleport(at.x + 1, at.y, at.z);
  await ann.request('economy.give-back');
  assert.equal((await bob.next('economy.present-down')).gift, g);
  assert.equal(all(ann, bob), 2);
});

test('blocked people cannot give to each other, also when the hand is out already', async () => {
  const [ann, bob] = await pair();
  await ann.request('economy.give', { user: id(bob) });
  await bob.request('accounts.block', { id: id(ann), on: true });
  assert.match((await ann.next('economy.present-down')).text, /still with you/);
  await assert.rejects(ann.request('economy.give', { user: id(bob) }), /cannot be reached/);
  await assert.rejects(bob.request('economy.give', { user: id(ann) }), /cannot be reached/);
  assert.equal(all(ann, bob), 2);
});

// ── ten names of one person ───────────────────────────────────────────────
test('nothing can be made of it: no sale, no counter, no trade, no letter, no bench, no case, no using', async () => {
  const [a, b] = [await s.client({ name: 'Rich', password: PASS }), await s.client({ name: 'Richer', password: PASS })];
  const shop = await k.worlds.create({ name: 'Rich Corner', template: 'core:studio', ownerId: id(b), visibility: 'public' });
  for (const c of [a, b]) { await c.enter(shop.id); k.use('economy').reward(id(c), { coins: EARN_FIRST }, 'For the test', `test:${id(c)}`); }
  body(b).teleport(body(a).x + 1, body(a).y, body(a).z);
  await gift(a, b);
  const { room } = body(b), at = body(b), [box, counter] = [[CASE, 1], ['economy:counter', -1], [BENCH, 0.5]].map(([type, dz]) => room.props.add({ type, x: at.x, y: at.y, z: at.z + dz }, { save: false }));
  const { trade } = await b.request('economy.trade', { user: id(a) });
  await a.request('economy.trade-answer', { trade, yes: true });
  await b.request('prop.use', { id: counter.id });                                           // a counter sells only for people who have walked up to it
  for (const stack of [...bag(b, PARCEL), ...bag(b)]) {
    await assert.rejects(b.request('economy.offer', { stack: stack.id, qty: 1, price: 5 }), /cannot be sold/, stack.item);
    await assert.rejects(b.request('economy.stock', { prop: counter.id, stack: stack.id, qty: 1, price: 5 }), /cannot be sold/, stack.item);
    await assert.rejects(b.request('economy.trade-put', { trade, lots: [{ stack: stack.id, qty: 1 }], coins: 0 }), /cannot be given away or sold/, stack.item);
    await assert.rejects(b.request('economy.undo', { stack: stack.id, qty: 1 }), /cannot be taken apart/, stack.item);
    assert.throws(() => k.use('economy').handOver(id(b), id(a), [{ stack: stack.id, qty: 1 }]), /cannot be given away/);
  }
  const [parcel] = bag(b, PARCEL);
  await assert.rejects(b.request('economy.show', { prop: box.id, stack: parcel.id }), /for somebody else/);
  await assert.rejects(b.request('economy.use', { stack: parcel.id }), /not something you can use/);
  await assert.rejects(b.request('economy.equip', { stack: parcel.id }), /cannot be worn or held/);
  assert.deepEqual([has(a), has(b), bag(a).length, bag(b).length], [0, 1, 0, 1]);
});

test('a letter does not carry it either', async () => {
  const [a, b] = [await s.client({ name: 'Post', password: PASS }), await s.client({ name: 'Box', password: PASS })];
  for (const c of [a, b]) { await c.enter('overglass'); k.use('economy').reward(id(c), { coins: EARN_FIRST }, 'For the test', `test:${id(c)}`); }
  await a.request('social.friend.ask', { to: id(b) });
  await b.request('social.friend.answer', { from: id(a), yes: true });
  const [parcel] = bag(a, PARCEL);
  await assert.rejects(a.request('social.letter.send', { to: id(b), text: 'For you', coins: 0, gifts: [{ stack: parcel.id, qty: 1 }], key: k.uid('t') }), /cannot be given away/);
  assert.deepEqual([has(a), has(b)], [1, 1]);
});

test('ten names and one purse: a dozen pretty things at most, and not one coin', async () => {
  const one = await s.client({ name: 'Purse' });
  await one.enter('overglass');
  const coins = k.wallet.balance(id(one)), earned = eco.goods.earned(id(one));
  for (let i = 0; i < 10; i++) {
    const c = await s.client({ name: `Name ${i}` });
    await c.enter('overglass');
    body(c).teleport(body(one).x + 1, body(one).y, body(one).z);
    await gift(c, one);
    await c.close();
  }
  assert.equal(new Set(bag(one).map(x => x.item)).size, 10);                                  // as long as there is something new, something new comes
  assert.deepEqual([k.wallet.balance(id(one)), eco.goods.earned(id(one)), has(one)], [coins, earned, 1]);
});

// ── what can break ────────────────────────────────────────────────────────
test('a line that breaks takes the hand down and leaves the present with the giver', async () => {
  for (const who of [0, 1]) {
    const two = await pair(), [ann, bob] = two;
    await ann.request('economy.give', { user: id(bob) });
    await two[who].drop();
    while (body(ann)?._extra[HELD_OUT]) await sleep(10);
    assert.deepEqual([has(ann), bag(bob).length], [1, 0]);
    const { text } = await two[1 - who].next('economy.present-down');
    assert.match(text, who ? /still with you/ : /went along/);
  }
});

test('when the step fails in the middle, all of it is undone', async () => {
  const [ann, bob] = await pair(), { gift: g } = await ann.request('economy.give', { user: id(bob) }), add = k.inventory.add;
  k.inventory.add = () => { throw new Error('the power is gone'); };
  try { await assert.rejects(bob.request('economy.give-answer', { gift: g, yes: true })); } finally { k.inventory.add = add; }
  assert.deepEqual([has(ann), bag(bob).length], [1, 0]);
  assert.match((await ann.next('economy.present-down')).text, /still with you/);
});

test('a server that stops: before the yes the giver has it, after the yes the receiver, and both hear of it later', async () => {
  const [ann, bob] = await pair(), [cat, dan] = await pair();
  await ann.request('economy.give', { user: id(bob) });
  await gift(cat, dan);
  const ids = { ann: ann.me.id, bob: bob.me.id, cat: cat.me.id, dan: dan.me.id }, cookie = dan.cookie;
  await s.stop();
  s = await server({ only: ONLY, data: DATA }); k = s.kernel; eco = await parts();
  const count = who => [k.inventory.count(ids[who], PARCEL), k.inventory.list(ids[who]).filter(x => x.meta?.from).length];
  assert.deepEqual([count('ann'), count('bob'), count('cat'), count('dan')], [[1, 0], [1, 0], [0, 0], [1, 1]]);
  const again = await s.client({ name: 'Dan', cookie });
  await again.enter('overglass');
  const news = await again.next('economy.present-given');
  assert.deepEqual([news.mine, news.name], [true, cat.me.name]);
  await again.request('economy.give-seen', { gift: news.gift });
  again.clear();
  await again.enter('overglass');
  await sleep(150);
  assert.equal(again.got('economy.present-given').length, 0);
});

// ── what one can do with it ───────────────────────────────────────────────
const made = (c, name, meta = {}) => k.inventory.add(id(c), `economy:${name}`, 1, { meta: { from: 'Tilda', by: 'u1', at: 1, seed: 7, ...meta } });

test('lit once: it stays as a memory, out of the pocket, with the name on it', async () => {
  const [ann] = await pair();
  for (const name of ['last-sparkler', 'confetti-fist']) {
    const stack = made(ann, name);
    k.inventory.equip(id(ann), stack.id);
    await ann.request('economy.use', { stack: stack.id });
    const now = k.inventory.get(stack.id);
    assert.ok(now.meta.used && now.meta.from === 'Tilda' && !now.equipped);
    await sleep(1600);
    await assert.rejects(ann.request('economy.use', { stack: stack.id }), /yours to keep|more seconds/);
  }
  await ann.request('economy.use', { stack: made(ann, 'music-box').id });
  assert.equal((await ann.next('economy.used', d => d.item === 'economy:music-box')).data.name, 'Tilda');
});

test('a seed is planted where one may build, once, moved, taken down and never lost', async () => {
  const [ann, bob] = await pair(), make = name => k.worlds.create({ name, template: 'core:studio', ownerId: id(ann), visibility: 'public' }), one = await make('Garden'), two = await make('Roof');
  const stack = made(ann, 'seed'), flowers = world => k.rooms.byWorld(world.id).flatMap(r => r.props.all('economy:put-seed')), use = () => ann.request('economy.use', { stack: stack.id }), stands = () => k.inventory.get(stack.id).meta.stands?.name ?? null;
  await assert.rejects(use(), /where you may build/);
  await ann.enter(one.id); await bob.enter(one.id);
  await use();
  assert.equal(flowers(one).length, 1);
  assert.deepEqual([flowers(one)[0].data.from, stands()], ['Tilda', 'Garden']);
  await sleep(1600);
  await use();
  await sleep(50);
  assert.equal(flowers(one).length, 1);                                                      // moved, not doubled
  await assert.rejects(bob.request('prop.place', { type: 'economy:put-seed', x: 5, y: 5, z: 5 }), /does not exist/);

  const [flower] = flowers(one), copy = body(ann).room.props.add({ ...flower, id: 'pcopy' });
  await sleep(50);
  assert.equal(body(ann).room.props.get(copy.id), null);                                      // a copy takes itself away
  body(ann).teleport(flower.x, flower.y, flower.z);
  await ann.request('prop.remove', { ids: [flower.id] });
  assert.deepEqual([flowers(one).length, stands()], [0, null]);
  await ann.request('prop.place', { type: flower.type, x: flower.x, y: flower.y, z: flower.z });                 // taken back
  assert.deepEqual([flowers(one).length, stands()], [1, 'Garden']);

  await ann.enter(two.id);
  await sleep(1600);
  await use();
  await sleep(50);
  assert.deepEqual([flowers(two).length, stands()], [1, 'Roof']);
  await bob.enter(two.id); await bob.enter(one.id);
  await sleep(50);
  assert.equal(flowers(one).length, 0);
  await assert.rejects(bob.request('economy.put-away', { stack: stack.id }), /in your bag already/);
  await ann.request('economy.put-away', { stack: stack.id });                                 // taken down from the bag, by nobody else
  assert.deepEqual([flowers(two).length, stands()], [0, null]);
  await assert.rejects(ann.request('economy.put-away', { stack: stack.id }), /in your bag already/);
  await sleep(1600);
  await use();
  assert.deepEqual([flowers(two).length, stands()], [1, 'Roof']);
  k.worlds.remove(two.id);
  assert.equal(stands(), null);
  assert.equal(k.inventory.get(stack.id).userId, id(ann));
});

// ── the quiet word ────────────────────────────────────────────────────────
test('after something done together one word, once an evening, and only to whoever can still give', async () => {
  const [ann, bob] = await pair(), [cat, dan] = await pair(), nudges = c => c.got('economy.present-nudge').length;
  k.bus.emit('avatars:duo', { a: id(ann), b: id(bob), id: 'avatars:hug' });
  const word = await ann.next('economy.present-nudge');
  assert.deepEqual([word.name, word.deed, word.first], [bob.me.name, 'greeted', true]);
  k.bus.emit('build:raised', { room: body(ann).room, userIds: [id(ann), id(bob)] });
  await sleep(100);
  assert.equal(nudges(ann), 0);                                                              // the first one is read already, a second did not come
  await gift(cat, dan);
  k.bus.emit('social:friend', { a: id(cat), b: id(dan) });
  await sleep(100);
  assert.deepEqual([nudges(cat), nudges(dan)], [0, 0]);                                       // one has none left, the other could not give it to her today
});

test('building side by side counts, building alone does not', async () => {
  const [ann, bob] = await pair(), { room } = body(ann);
  for (let i = 0; i < 30; i++) k.bus.emit('edit', { room, userId: id(ann), cells: [], count: 1 });
  await sleep(50);
  assert.equal(ann.got('economy.present-nudge').length, 0);
  k.bus.emit('edit', { room, userId: id(bob), cells: [], count: 20 });
  assert.equal((await ann.next('economy.present-nudge')).deed, 'built');
  assert.equal((await bob.next('economy.present-nudge')).deed, 'built');
});
