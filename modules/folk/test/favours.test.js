// Every favour to its end, with the real action where the server can do it and otherwise with the event its squad sends; what it pays; what is kept. Owner: W19.4.
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { FAVOURS, OPEN_AT_ONCE, PAID_A_DAY } from '../shared/favours.js';
import { PROP } from '../shared/ids.js';
import { PEOPLE } from '../shared/people.js';
import { server, sleep } from '../../../tools/testkit.mjs';
import { atEveryPayment } from './power-cut.js';

const DATA = path.resolve('.tmp/w19.4/data-favours');
const ONLY = ['core', 'hub', 'folk', 'economy', 'avatars', 'worlds', 'motion', 'club', 'terrain', 'logic', 'build', 'arcade', 'race', 'arena'];
let s, k, favours, ann, me, home, quests = [];

const player = () => k.rooms.playerOf(me);
const city = () => k.rooms.byWorld(k.worlds.bySlug('overglass').id)[0];
const list = () => ann.request('folk.favours');
/** As if a new day had begun for this player, with nothing promised. */
const blank = () => favours.remember(me, 'favours', { day: favours.today(), today: 0, open: [], done: {} });
async function until(fn, what, ms = 6000) {
  const end = Date.now() + ms;
  for (;;) { const v = await fn(); if (v) return v; if (Date.now() > end) assert.fail(`waited in vain for ${what}`); await sleep(30); }
}
async function near(prop, d = 1.6) { player().teleport(prop.x + Math.sin(prop.yaw) * d, prop.y, prop.z + Math.cos(prop.yaw) * d); await sleep(20); }
async function use(type) { const p = city().props.all(type)[0]; assert.ok(p, `${type} stands in the city`); await near(p); await ann.request('prop.use', { id: p.id }); }
/** Through a door: the server sends the player, so that this file does not run into the limit for travelling by hand. */
async function go(ref) { const w = k.worlds.get(ref) ?? k.worlds.bySlug(ref); if (player()?.room.world.id !== w.id) { await k.rooms.send(me, w.id); await until(() => player()?.room.world.id === w.id, w.name); } }
const inCity = () => go('overglass'), atHome = () => go(home.id);
const put = type => ann.request('prop.place', { type, x: player().x + 2 + Math.random(), y: player().y, z: player().z + 2 + Math.random() });
const block = id => k.reg.blocks.get(id).num;

async function begin() {
  s = await server({ only: ONLY, data: DATA });
  k = s.kernel;
  favours = (await import('../server/index.js')).default.folk;
  k.bus.on('folk:quest', q => quests.push(q));
}
before(async () => {
  fs.rmSync(DATA, { recursive: true, force: true });
  await begin();
  await somebody('Ann');
});
/** The economy pays 240 coins a day from the townsfolk: enough for six favours, too little for all of them. So two players share this work. */
async function somebody(name, { world = true } = {}) {
  ann = await s.client({ name, password: 'lanterns at noon' });
  me = ann.me.id;
  home = world ? await k.worlds.create({ name: 'Yard', template: 'core:void', ownerId: me, visibility: 'private' }) : null;
  await ann.enter('overglass');
}
after(async () => { await s?.stop(); fs.rmSync(DATA, { recursive: true, force: true }); });

// What a player does for each key. Those that end in an event of another squad send exactly what that squad sends.
const DO = {
  async light() { await atHome(); for (let i = 0; i < 3; i++) await put('core:lamp-globe'); },
  async plant() {
    await atHome();
    const { x, y, z } = player(), plant = k.reg.blocks.all().find(b => b.form === 'plant'), cells = [];
    for (let i = 0; i < 5; i++) cells.push(Math.floor(x) + i, Math.floor(y) - 1, Math.floor(z) + 3, block('core:stone') ?? 1, Math.floor(x) + i, Math.floor(y), Math.floor(z) + 3, plant.num);
    const r = await ann.edit(cells); assert.ok(r.ok, r.reason);
  },
  async sign() { await atHome(); await put('core:marquee'); },
  async machine() { await atHome(); const types = k.reg.props.where(d => d.id.startsWith('logic:') && !d.hidden).map(d => d.id); await put(types[0]); await put(types[1]); },
  async world() { home = await k.worlds.create({ name: 'Another', template: 'core:void', ownerId: me, visibility: 'private' }); },
  async visit() { for (const w of k.worlds.list({ visibility: 'public', limit: 60 }).filter(x => x.template.startsWith('worlds:')).slice(0, 2)) await go(w.id); },
  async signed() { const w = await strangers(); await go(w.id); await ann.request('worlds.sign', { world: w.id, text: 'A fine pond.' }); },
  async like() { const w = await strangers(); await go(w.id); await ann.request('worlds.like', { world: w.id, on: true }); },
  async 'place:float'() { await go('float'); },
  async 'place:first-light'() { await go('first-light'); },
  'use:core:bench': () => use('core:bench'),
  'use:core:telescope': () => use('core:telescope'),
  'use:folk:grain': () => use(PROP.grain),
  'use:club:busker': () => use('club:busker'),
  async dress() {
    const def = k.reg.items.where(i => i.kind === 'wearable' && i.slot === 'hat')[0], stack = k.inventory.add(me, def.id, 1);
    await ann.request('avatars.dress', { clothes: { hat: stack.id } });
  },
  async dye() {
    const def = k.reg.items.where(i => i.kind === 'wearable' && i.slot === 'hat')[0], stack = k.inventory.add(me, def.id, 1);
    await ann.request('avatars.dye', { stack: stack.id, colors: ['#38d6c4'] });
  },
  async buy() {
    k.wallet.grant(me, 60, 'For the test');
    const stall = city().props.all('economy:stall')[0];
    await near(stall, 2.4);
    const open = ann.next('economy.open-shop');
    await ann.request('prop.use', { id: stall.id });
    const shop = await open, cheap = shop.offers.toSorted((a, b) => a.price - b.price)[0];
    await ann.request('economy.buy', { shop: shop.id ?? shop.shop, offer: cheap.offer, qty: 1, price: cheap.price });
  },
  course: () => k.bus.emit('motion:course', { userId: me, course: 'folk-test', ms: 61000, medal: null }),
  race: () => k.bus.emit('race:finish', { userId: me, track: 'mile', ms: 80000, place: 1, count: 1 }),
  arcade: () => k.bus.emit('arcade:score', { userId: me, cabinet: 'x', score: 12, record: false }),
  wave: () => k.bus.emit('combat:wave', { room: city(), wave: 1, players: [me] }),
  async drop() { k.bus.emit('club:drop', { room: player().room, count: 1 }); },
  meter: () => favours.favours.progress(me, 'meter', 1, 'm1'),
  bolt: () => { for (let i = 0; i < 3; i++) favours.favours.progress(me, 'bolt', 1, `m1:${i}`); },
  /** Brought by hand: the person is spoken to. */
  async carry(id) {
    await inCity();
    for (const { to } of (await list()).open.filter(o => o.id === id)) for (const who of [...to]) {
      const leg = await until(() => city().state.get(`folk.p.${who}`), who), [x, y, z] = leg.p.at(-1);
      city().state.set(`folk.p.${who}`, { ...leg, p: [[x, y, z]], v: 0 });
      player().teleport(x + 1, y, z);
      await ann.request('folk.talk', { who });
      await ann.request('folk.bye', { who });
    }
  },
};
let friend = null, ponds = 0;
/** An open world of somebody else that has not been visited yet. */
async function strangers() {
  friend ??= await s.client({ name: 'Bob', password: 'lanterns at noon' });
  return k.worlds.create({ name: `Pond ${++ponds}`, template: 'core:void', ownerId: friend.me.id, visibility: 'public' });
}

test('every key is known here, so no favour can be added that nobody has tried', () => {
  for (const f of FAVOURS) assert.equal(typeof DO[f.key], 'function', f.id);
});

for (const f of FAVOURS) {
  test(`${f.id}: asked, promised, done, paid once, one next thing`, async t => {
    if (f.needs?.some(id => !favours.has(id))) { t.skip(`${f.needs} is not running`); return; }
    if (f === FAVOURS[FAVOURS.length >> 1]) await somebody('Cleo');
    if (f.first) await somebody('Edda', { world: false });
    await inCity();
    blank();
    if (['signed', 'like'].includes(f.key)) await strangers();
    const card = favours.favours.offer(me, f.who);
    assert.ok(card, `${f.who} asks for something`);
    const kept = favours.favours.take(me, f.id);
    assert.deepEqual(kept.open.map(o => o.id), [f.id]);
    const [open] = kept.open;
    if (open.where?.person) assert.ok(PEOPLE.some(p => p.id === open.where.person)); else if (open.where?.mark) assert.ok(favours.mark(city().world, open.where.mark), `${open.where.mark} is a mark of the city`); else if (open.where?.prop) assert.ok(city().props.all(open.where.prop).length, `${open.where.prop} stands in the city`);
    if (open.where?.world) assert.ok(k.worlds.bySlug(open.where.world), open.where.world);
    quests = [];
    const before = k.wallet.balance(me), said = ann.next('folk.favour.done', null, 15000), book = [];
    const off = k.bus.on('wallet:change', p => { if (p.userId === me && /favour/i.test(p.reason)) book.push(p.amount); });
    await DO[f.key](f.id);
    const done = await said;
    assert.equal(done.id, f.id); assert.equal(done.thanks, f.thanks); assert.equal(done.coins, f.coins);
    assert.ok(['open', 'ask', 'talk'].includes(done.next?.kind) && PEOPLE.some(p => p.id === done.next.who), 'one next thing with somebody who can be marked');
    assert.notEqual(done.next.who, f.who, 'it goes on somewhere else');
    assert.deepEqual(book, [f.coins]);
    assert.ok(before >= 0);
    // the same again on the same day: it is not offered, cannot be taken and pays nothing
    assert.throws(() => favours.favours.take(me, f.id));
    favours.favours.progress(me, f.key, 99, 'again');
    await sleep(20);
    off?.();
    assert.deepEqual(quests.filter(q => q.id === f.id), [{ userId: me, id: f.id }]);
    assert.equal(book.length, 1);
  });
}

test('nobody is asked to make a world they have already: Gus calls it by its name and wants a sign in it', async () => {
  const asked = () => Array.from({ length: 12 }, (_, i) => { favours.remember(me, 'favours', { day: favours.today(), today: 0, open: [], done: i % 2 ? { 'folk:gus-sign': 'long ago' } : {} }); return favours.favours.offer(me, 'gus'); });
  await somebody('Finn', { world: false }); blank();
  assert.ok(favours.favours.take(me, 'folk:gus-world').open.length, 'whoever has none may be asked');
  home = await k.worlds.create({ name: 'Low $& Tide', template: 'core:void', ownerId: me, visibility: 'private' });
  for (const card of asked()) { assert.equal(card.id, 'folk:gus-sign'); assert.match(card.ask, /^Low \$& Tide\. /); }
  blank();
  assert.throws(() => favours.favours.take(me, 'folk:gus-world'));
  assert.equal((await ann.request('folk.favour.take', { id: 'folk:gus-sign' })).open[0].where.home.name, 'Low $& Tide');
});

test('a hint can be followed as it stands: it is shown without signs for keys, and what it names is there', async () => {
  for (const f of FAVOURS) assert.doesNotMatch(f.hint, /\[\[/, f.id);
  // The worlds of the house have no marquee. The page of a world has the heart and the guest book, whoever built it.
  const house = k.worlds.list({ visibility: 'public', limit: 60 }).find(w => w.template.startsWith('worlds:'));
  await go(house.id);
  assert.equal(['worlds:slot', 'core:marquee'].flatMap(type => player().room.props.all(type)).length, 0);
  for (const f of FAVOURS.filter(x => ['like', 'signed'].includes(x.key))) assert.match(f.hint, /on its page in the atlas/, f.id);
  await inCity();
  const at = favours.mark(city().world, 'create-door'), near = city().props.all().filter(p => Math.hypot(p.x - at.x, p.z - at.z) < 6).map(p => p.type);
  assert.deepEqual(near, ['worlds:wish'], 'what stands on the terrace is a cabinet');
  assert.match(FAVOURS.find(f => f.id === 'folk:gus-world').hint, /cabinet .* terrace/);
});

test('a power cut between the note and the coins leaves the promise open', async () => {
  await somebody('Dora'); blank();                                       // whoever was paid for this one today is not paid again
  favours.favours.take(me, 'folk:tam-soup');
  const { to: [who] } = (await list()).open[0];
  const seen = await atEveryPayment(k, `user:${me}`, 'favours', () => favours.favours.met(me, who));
  assert.equal(seen.length, 1, 'paid once');
  assert.deepEqual([seen[0].open.map(o => [o.id, o.n, o.to]), seen[0].done], [[['folk:tam-soup', 0, [who]]], {}]);
  assert.equal((await list()).open.length, 0);
});

test('taking a hat off is no dressing up, a cat is no plant, and running past a stall is no shopping', async () => {
  await inCity(); await DO.dress(); blank();
  for (const id of ['folk:coco-dress', 'folk:tam-market', 'folk:juno-plants']) await ann.request('folk.favour.take', { id });
  await ann.request('avatars.dress', { clothes: { hat: '' } });
  const stall = city().props.all('economy:stall')[0];
  await near(stall, 2.4);
  k.wallet.spend(me, 1, 'A tip');
  await atHome(); await put(PROP.cat);
  await sleep(50);
  assert.deepEqual((await list()).open.map(o => o.n), [0, 0, 0]);
});

test('three promises at once, a kind refusal for the fourth, and giving up is allowed', async () => {
  await inCity(); blank();
  const some = ['folk:pell-grain', 'folk:imani-sit', 'folk:tam-soup', 'folk:gus-world'];
  for (const id of some.slice(0, OPEN_AT_ONCE)) await ann.request('folk.favour.take', { id });
  await assert.rejects(ann.request('folk.favour.take', { id: some[3] }));
  const left = await ann.request('folk.favour.drop', { id: some[0] });
  assert.equal(left.open.length, OPEN_AT_ONCE - 1);
  await assert.rejects(ann.request('folk.favour.take', { id: 'folk:never-heard' }));
});

test('after the last paid favour of a day nobody asks any more, and the panel says who knows you how well', async () => {
  await inCity();
  favours.remember(me, 'favours', { day: favours.today(), today: PAID_A_DAY, open: [], done: {} });
  assert.equal((await ann.request('folk.favour.offer')).favour, null);
  const l = await list();
  assert.equal(l.today, l.most);
  assert.equal(l.people.length, PEOPLE.length);
  assert.ok(l.people.every(p => p.word && p.asks === false));
  blank();
  assert.ok((await ann.request('folk.favour.offer')).favour, 'on a new day somebody asks');
});

test('when the townsfolk have paid all they can today, a favour says so before it is promised, and what it still brings', async () => {
  await somebody('Finn');
  await inCity();
  blank();
  const who = PEOPLE.find(p => favours.favours.offer(me, p.id)).id, before = favours.favours.offer(me, who);
  assert.ok(before.coins > 0 && !before.later);
  favours.pay(me, 1000, 'As much as there is', 'test:all');
  const card = favours.favours.offer(me, who);
  assert.deepEqual([card.id, card.coins, card.later], [before.id, 0, true]);
  assert.equal((await list()).dry, true);
  await until(() => favours.street.where(player().room, who), who);
  const at = favours.street.where(player().room, who);
  player().teleport(at.x + 1, at.y, at.z + 1);
  await ann.request('folk.talk', { who });
  const { note } = await ann.request('folk.choose', { who, pick: `favour:${card.id}` });
  assert.ok(/friendship/i.test(note) && /midnight/.test(note) && !/\d+ coins/.test(note), note);
});

test('a list survives a new connection and a new start of the server', async () => {
  await inCity(); blank();
  await ann.request('folk.favour.take', { id: 'folk:fitch-round' });
  const [was] = (await list()).open, first = was.to[0], leg = city().state.get(`folk.p.${first}`), [x, y, z] = leg.p.at(-1);
  city().state.set(`folk.p.${first}`, { ...leg, p: [[x, y, z]], v: 0 });
  player().teleport(x + 1, y, z);
  await ann.request('folk.talk', { who: first });
  const half = (await list()).open[0];
  assert.equal(half.n, 1); assert.deepEqual(half.to, was.to.slice(1)); assert.equal(half.thing.title, 'The evening paper');
  await s.stop();
  await begin();
  ann = await s.client({ name: ann.me.name, password: 'lanterns at noon' });
  await ann.enter('overglass');
  const [again] = (await list()).open;
  assert.deepEqual([again.id, again.n, again.to], [half.id, half.n, half.to]);
});

test('whoever has never done a favour is not sent to the hard ones first', () => {
  const hard = new Set(FAVOURS.filter(f => f.hard).map(f => f.id)), { offer } = favours.favours;
  assert.ok(hard.size >= 3);
  blank();
  for (let day = 0; day < 6; day++) for (const p of PEOPLE) { favours.remember(`new-${day}`, 'favours', { day: favours.today(), today: 0, open: [], done: {} }); const card = offer(`new-${day}`, p.id); assert.ok(!card || !hard.has(card.id), `${p.id} begins with ${card?.id}`); }
  const done = { day: favours.today(), today: 0, open: [], done: { 'folk:imani-sit': 'long ago' } }, asked = new Set();
  for (let i = 0; i < 40; i++) { favours.remember(`old-${i}`, 'favours', done); for (const p of PEOPLE) { const card = offer(`old-${i}`, p.id); if (card) asked.add(card.id); } }
  assert.ok([...hard].some(id => asked.has(id)), 'later they come like all others');
});
