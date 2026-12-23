// W11.1: the bag's order of things, the money page, and the show case.
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { server } from '../../../tools/testkit.mjs';
import { DAY_CAP, EARN_FIRST } from '../shared/rules.js';
import { MATERIALS, TOYS } from '../shared/goods.js';
import { CASE } from '../shared/props-show.js';
import { arrange, kindsOf } from '../client/bag.js';
import { capOf, dayName, untilText } from '../client/bag-money.js';
import { clock } from '../client/pocket.js';

let s, k, eco, ann, bob, world, room, box;
const id = c => c.me.id, bag = (c, item) => k.inventory.list(id(c)).find(x => x.item === item) ?? null;
const shown = prop => room.props.get(prop.id).data.show ?? null;
const show = (c, prop, stack) => c.request('economy.show', { prop: prop.id, ...(stack && { stack }) });

before(async () => {
  s = await server({ only: ['core', 'economy'] });
  k = s.kernel; eco = k.use('economy');
  ann = await s.client({ name: 'Ann', password: 'lanterns at noon' });
  bob = await s.client({ name: 'Bob', password: 'lanterns at noon' });
  world = await k.worlds.create({ name: 'Glass House', template: 'core:studio', ownerId: id(ann), visibility: 'public' });
  await ann.enter(world.id);
  await bob.enter(world.id);
  room = k.rooms.ofUser(id(ann));
  const me = k.rooms.playerOf(id(ann));
  box = room.props.add({ type: CASE, x: me.x + 1, y: me.y, z: me.z });
});
after(() => s?.stop());

// ── the page ──────────────────────────────────────────────────────────────
const DEFS = new Map([...MATERIALS, ...TOYS].map(d => [d.id, d])), defOf = item => DEFS.get(item);
const some = ['copper-wire', 'rocket', 'prism', 'sparkler', 'relay'].map((name, i) => ({ id: `i${i}`, item: `economy:${name}`, qty: 1, meta: null }));
const names = list => list.map(x => x.item.slice(8));

test('things are put in order by age, rarity and name, and found by words', () => {
  assert.deepEqual(names(arrange(some, defOf)), ['relay', 'sparkler', 'prism', 'rocket', 'copper-wire']);
  assert.deepEqual(names(arrange(some, defOf, { sort: 'name' })), ['copper-wire', 'prism', 'relay', 'rocket', 'sparkler']);
  assert.deepEqual(names(arrange(some, defOf, { sort: 'rare' })), ['prism', 'relay', 'copper-wire', 'rocket', 'sparkler']);
  assert.deepEqual(names(arrange(some, defOf, { tab: 'tool' })), ['sparkler', 'rocket']);
  assert.deepEqual(names(arrange(some, defOf, { search: ' STAND  back ' })), ['rocket']);
  assert.deepEqual(arrange(some, defOf, { search: 'umbrella' }), []);
  assert.deepEqual(kindsOf(some, defOf), [{ kind: 'tool', count: 2 }, { kind: 'material', count: 3 }]);
  assert.deepEqual(kindsOf([{ item: 'gone:thing' }], defOf), []);
});

test('times and limits in words', () => {
  const noon = new Date(2026, 11, 23, 12).getTime();
  assert.equal(dayName(noon - 3600000, noon), 'Today');
  assert.equal(dayName(noon - 13 * 3600000, noon), 'Yesterday');
  assert.match(dayName(noon - 5 * 86400000, noon), /18 December/);
  assert.equal(untilText(5 * 3600000 + 20 * 60000), 'in 5 h 20 min');
  assert.equal(untilText(2 * 3600000), 'in 2 h');
  assert.equal(untilText(-5), 'in 1 min');
  assert.equal(clock(95000), '1:35');
  assert.equal(capOf('visit', 300), DAY_CAP.visit);
  assert.equal(capOf('race', 300), 300);
});

// ── the money page ────────────────────────────────────────────────────────
test('the ledger shows real lines with names, and what is left of the pay of today', async () => {
  eco.reward(id(ann), { coins: 40 }, 'Won something', 'race:one');
  k.wallet.transfer(id(ann), id(bob), 15, 'A bet');
  const { rows, day } = await ann.request('economy.ledger');
  assert.deepEqual([rows[0].amount, rows[0].reason, rows[0].other], [-15, 'A bet', 'Bob']);
  assert.deepEqual([rows[1].amount, rows[1].reason, rows[1].other], [40, 'Won something', null]);
  assert.equal(rows[0].balance, k.wallet.balance(id(ann)));
  assert.equal(day.sources.race, 40);
  assert.equal(day.all, DAY_CAP.all);
  assert.ok(day.resets > k.now());
  assert.deepEqual(Object.keys(rows[0]).sort(), ['amount', 'at', 'balance', 'other', 'reason']);
  assert.equal((await bob.request('economy.ledger')).rows[0].other, 'Ann');
});

// ── the show case ─────────────────────────────────────────────────────────
test('a case takes only what you own, only from builders, and only from nearby', async () => {
  const relay = eco.give(id(ann), 'economy:relay', 2), his = eco.give(id(bob), 'economy:prism', 1);
  await assert.rejects(show(bob, box, his.id), /cannot build/);
  await assert.rejects(show(bob, box), /cannot build/);
  await assert.rejects(show(ann, box, his.id), /do not have/);
  await assert.rejects(show(ann, box, 'i-nothing'), /do not have/);
  await assert.rejects(show(ann, { id: 'p-nothing' }, relay.id), /no longer there/);
  const lamp = room.props.add({ type: 'core:lamp-low', x: box.x + 1, y: box.y, z: box.z }), far = room.props.add({ type: CASE, x: box.x + 14, y: box.y, z: box.z });
  await assert.rejects(show(ann, lamp, relay.id), /no longer there/);
  await assert.rejects(show(ann, far, relay.id), /Step up/);
  assert.equal(shown(box), null);

  await show(ann, box, relay.id);
  assert.deepEqual(shown(box), { item: 'economy:relay', meta: null, by: id(ann), name: 'Ann' });
  const seen = await bob.next('prop.update');
  assert.equal(seen.patch.data.show.item, 'economy:relay');
  assert.equal(k.inventory.count(id(ann), 'economy:relay'), 2);
  await show(ann, box);
  assert.equal(shown(box), null);
});

test('no browser can write into a case by itself', async () => {
  const fake = { item: 'economy:second-dawn', meta: { no: 1, of: 1 }, by: id(ann), name: 'Ann' };
  const { prop } = await ann.request('prop.place', { type: CASE, x: box.x, y: box.y, z: box.z + 2, data: { show: fake } });
  assert.equal(shown(prop), null);
  await ann.request('prop.update', { id: prop.id, patch: { data: { show: fake, color: '#a8325a' } } });
  assert.equal(shown(prop), null);
  assert.equal(room.props.get(prop.id).data.color, '#a8325a');
  await show(ann, prop, bag(ann, 'economy:relay').id);
  await ann.request('prop.update', { id: prop.id, patch: { data: { color: '#17786d' } } });
  assert.equal(shown(prop).item, 'economy:relay');                       // painting it does not empty it
  await ann.request('prop.remove', { ids: [prop.id] });
  const copy = room.props.add({ type: CASE, x: box.x, y: box.y, z: box.z + 2, data: { show: fake } });     // as a blueprint would
  assert.equal(shown(copy), null);
  room.props.remove(copy.id);
});

test('a case empties when the thing is given away or used up', async () => {
  const moon = eco.give(id(ann), 'economy:pocket-moon');
  await show(ann, box, moon.id);
  assert.deepEqual(shown(box).meta, moon.meta);
  eco.handOver(id(ann), id(bob), [{ stack: moon.id, qty: 1 }], 'traded');
  assert.equal(shown(box), null);

  const toy = eco.give(id(ann), 'economy:sparkler', 2);
  await show(ann, box, toy.id);
  k.inventory.remove(id(ann), 'economy:sparkler', 1);
  assert.equal(shown(box).item, 'economy:sparkler');                     // one is left
  k.inventory.remove(id(ann), 'economy:sparkler', 1);
  assert.equal(shown(box), null);
});

test('a single thing is in one case at a time, and alike things in as many as there are', async () => {
  const other = room.props.add({ type: CASE, x: box.x, y: box.y, z: box.z - 2 }), third = room.props.add({ type: CASE, x: box.x - 2, y: box.y, z: box.z });
  const match = eco.give(id(ann), 'economy:lamplighters-match');
  await show(ann, box, match.id);
  assert.equal((await show(ann, other, match.id)).moved, true);
  assert.equal(shown(box), null);
  assert.equal(shown(other).item, 'economy:lamplighters-match');

  const gears = eco.give(id(ann), 'economy:brass-gear', 2);
  for (const prop of [box, other, third]) await show(ann, prop, gears.id);
  assert.deepEqual([box, other, third].map(p => shown(p)?.item ?? null), [null, 'economy:brass-gear', 'economy:brass-gear']);
  for (const prop of [other, third]) room.props.remove(prop.id);
});

test('an owner takes a thing back without the right to build, and a closed world notices a sale when it opens', async () => {
  k.worlds.update(world.id, { rules: { ...world.rules, build: 'everyone' } });
  const prism = bag(bob, 'economy:prism');
  await show(bob, box, prism.id);
  k.worlds.update(world.id, { rules: { ...world.rules, build: 'owner' } });
  await show(bob, box);
  assert.equal(shown(box), null);

  const coin = eco.give(id(ann), 'economy:twice-struck-coin');
  await show(ann, box, coin.id);
  await ann.enter('overglass');
  await bob.enter('overglass');
  room.close();
  assert.equal(k.rooms.byWorld(world.id).length, 0);
  room = await k.rooms.open(world.id);
  assert.equal(shown(box).item, 'economy:twice-struck-coin');
  room.close();
  eco.reward(id(ann), { coins: EARN_FIRST }, 'For the test', 'test:ann');
  eco.handOver(id(ann), id(bob), [{ stack: coin.id, qty: 1 }], 'sold');
  room = await k.rooms.open(world.id);
  assert.equal(shown(box), null);
});
