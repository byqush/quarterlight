// The punch card on the real server: every field by the event that really means it, what is paid and when, and what a browser cannot claim.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { server, sleep } from '../../../tools/testkit.mjs';
import { createGoal } from '../client/tonight/goal.js';
import { MSG } from '../shared/ids.js';
import { FIELDS, FULL, RING, fieldOf, firstWords, isFull, nextLine, printed, quartersLine, steps } from '../shared/tonight.js';

const ALL = FIELDS.map(f => f.id), HOUSE = ['worlds', 'race', 'folk', 'club', 'hunt', 'hub', 'arcade', 'arena', 'logic', 'avatars'];
const TMP = path.resolve(import.meta.dirname, '../../../.tmp/l18');

/** Makes the server believe that the modules of the other squads run, and notes what they are asked for. */
function pretend(kernel, { modules = HOUSE, pins = [], quarters = [], economy = true } = {}) {
  const { list } = kernel.modules, { tryUse } = kernel, seen = { paid: [], badges: [] };
  kernel.modules.list = () => [...list().filter(m => !modules.includes(m.id)), ...modules.map(id => ({ id, on: true, client: true }))];
  const fake = {
    accounts: { badges: () => pins.map(id => ({ id, at: 1 })), award: (userId, id) => { seen.badges.push(id); return true; } },
    hunt: modules.includes('hunt') ? { quarters: () => quarters } : null,
    economy: economy ? { reward: (userId, what, reason, key) => { seen.paid.push([what.coins ?? 0, what.items ?? null, what.once, key]); if (what.coins) kernel.wallet.grant(userId, what.coins, reason, key); } } : null,
  };
  kernel.tryUse = name => (name in fake ? fake[name] : tryUse(name));
  return seen;
}
async function onServer(fn, opts = {}) {
  const s = await server({ only: ['core', 'shell'], ...opts });
  try { return await fn(s); } finally { await s.stop(); }
}
const card = c => c.request(MSG.tonight, {});
const did = (c, what) => c.request(MSG.card, { did: what });
/** Everything a player does for the eight other fields, as the squads report it. */
function deeds(s, c, mine, other) {
  const room = s.kernel.rooms.ofUser(c.me.id), userId = c.me.id;
  return {
    heart: () => s.kernel.bus.emit('worlds:like', { worldId: other.id, userId }),
    mile: () => s.kernel.bus.emit('race:mile', { userId, ms: 90000, place: 1 }),
    favour: () => s.kernel.bus.emit('folk:quest', { userId, id: 'juno-seeds' }),
    float: () => s.kernel.bus.emit('club:drop', { room, count: 1 }),
    [RING]: () => s.kernel.bus.emit('hunt:clue', { userId, id: 'first' }),
    arcade: () => s.kernel.bus.emit('arcade:score', { userId, cabinet: 'x', score: 1 }),
    breakers: () => s.kernel.bus.emit('combat:wave', { room, wave: 1, players: [userId] }),
    kit: () => s.kernel.bus.emit('logic:kit', { room: { world: mine }, userId, kit: 'k' }),
  };
}
const world = (s, more) => s.kernel.worlds.create({ name: 'Somewhere', template: 'core:void', ownerId: null, visibility: 'public', ...more });
/** Puts a door under the coin when the city of the core has none, and stands somebody before it. */
function toDoor(s, c, off = 2) {
  const hub = s.kernel.worlds.bySlug('overglass');
  hub.marks['own-door'] ??= [{ x: hub.spawn[0] + 12, y: hub.spawn[1], z: hub.spawn[2] }];
  const [d] = hub.marks['own-door'];
  s.kernel.rooms.playerOf(c.me.id).teleport(d.x + off, d.y, d.z);
}

test('the fields are sound data, and the middle says nothing', () => {
  assert.equal(FIELDS.length, 9);
  assert.equal(FIELDS[4].id, RING, 'the ring is the coin in the middle');
  assert.deepEqual(Object.keys(fieldOf(RING)).filter(k => ['title', 'line', 'go', 'done', 'label', 'icon'].includes(k)), []);
  for (const f of FIELDS) {
    if (f.id === RING) continue;
    for (const key of ['title', 'line', 'done', 'go', 'icon']) assert.ok(f[key]?.length > 2, `${f.id}.${key}`);
    assert.ok(f.title.split(' ').length <= 3 && f.line.length <= 62 && f.done.length <= 32 && f.go.length <= 84, f.id);
    assert.ok(!/!|\[\[/.test(f.title + f.line + f.done), f.id);
  }
  assert.deepEqual([0, 1, 4, 9, null].map(quartersLine), ['Zero', 'One', 'Four', 'Four', 'Zero'].map(n => `${n} of four quarters`));
  assert.ok(firstWords(9).includes('nine') && !firstWords(6).includes('nine'));
});

test('a field whose module is missing is not printed, and three make a card', () => {
  assert.deepEqual(printed(() => true), ALL);
  assert.deepEqual(printed(name => name !== 'race'), ALL.filter(id => id !== 'mile'));
  assert.deepEqual(printed(name => name !== 'worlds'), ['mile', 'favour', 'float', RING, 'arcade', 'breakers']);
  assert.deepEqual(printed(name => ['race', 'hunt'].includes(name)), [], 'two fields are no card');
  assert.equal(isFull([], []), false);
  assert.equal(isFull(['mile', RING], ['mile']), false);
});

test('the line of the machine names the nearest open field, and never the ring', () => {
  const far = d => id => d[id] ?? null;
  assert.equal(nextLine(['mile', 'arcade', RING], far({ mile: 120, arcade: 90 })), 'Two streets on: The Tuppenny.');
  assert.equal(nextLine(['mile', 'arcade', RING], far({ mile: 120, arcade: 160 })), 'Three streets on: The Unwinding Mile.');
  assert.equal(nextLine(['kit', 'float'], far({})), 'Back in Overglass: The Float.');
  assert.equal(nextLine(['mile', 'float'], far({ float: 0 })), 'Right here: The Float.', 'whoever stands in the hall is not sent back to the city');
  assert.equal(nextLine(['kit', 'float'], far({}), true), 'Right here: Your own game.');
  assert.equal(nextLine(['kit'], far({})), 'In your own world: Your own game.');
  assert.equal(nextLine([RING], far({ [RING]: 3 })), '');
  assert.equal(nextLine([], far({})), '');
  assert.deepEqual([5, 50, 90, 140, 400].map(steps), ['A few steps on', 'One street on', 'Two streets on', 'Three streets on', 'Across the city']);
});

test('with the core alone there is no card, and nothing breaks', () => onServer(async s => {
  const ann = await s.client({ name: 'Ann' });
  await ann.enter('overglass');
  assert.deepEqual(await card(ann), { fields: [], done: [], shown: false, away: false, full: false, paid: false, quarters: null, home: null, house: [] });
  s.kernel.bus.emit('race:mile', { userId: ann.me.id });
  assert.deepEqual((await card(ann)).done, []);
}));

test('every field by its own event, in any order, before the card was ever seen', () => onServer(async s => {
  const quarters = [];
  const seen = pretend(s.kernel, { quarters }), ann = await s.client({ name: 'Ann' }), bob = await s.client({ name: 'Bob' });
  await ann.enter('overglass');
  await bob.enter('overglass');
  await card(ann);
  quarters.push('nerve', 'craft');
  const first = await card(ann);
  assert.deepEqual([first.fields, first.done, first.shown, first.quarters], [ALL, [], false, 2]);
  toDoor(s, ann);
  await sleep(1300);
  assert.deepEqual((await card(ann)).done, [], 'without a world it is an empty frame and not their own door');
  const mine = await world(s, { name: 'Mine', ownerId: ann.me.id }), other = await world(s), todo = deeds(s, ann, mine, other);
  await ann.next(MSG.tonight, c => c.done.includes('own'));
  // what does not count
  s.kernel.bus.emit('worlds:like', { worldId: mine.id, userId: ann.me.id });
  s.kernel.bus.emit('logic:kit', { room: { world: other }, userId: ann.me.id, kit: 'k' });
  assert.deepEqual((await card(ann)).done, ['own']);

  for (const [id, deed] of Object.entries(todo)) {
    deed();
    const now = await ann.next(MSG.tonight, c => c.done.includes(id));
    assert.equal(now.full, now.done.length === 9);
    deed();                                                            // a second time is no news
  }
  assert.deepEqual((await card(ann)).done, ALL);
  assert.ok(!(await card(bob)).done.includes('mile'), 'nobody is punched for somebody else');
  assert.ok((await card(bob)).done.includes('float'), 'the drop is for everybody on the floor');
  assert.deepEqual([seen.paid, seen.badges], [[], []], 'the reward waits for its moment');
  const { _schedule } = s.kernel;
  s.kernel._schedule = (owner, ms, fn, repeat) => _schedule(owner, owner === 'shell' ? Math.min(ms, 400) : ms, fn, repeat);

  assert.equal((await did(ann, 'full')).paid, true);
  await did(ann, 'full');
  await did(ann, 'away');
  assert.deepEqual(seen.paid, [[FULL.coins, null, true, `shell:card:${ann.me.id}`], [0, [FULL.item], true, `shell:card-thing:${ann.me.id}`]]);
  assert.deepEqual(seen.badges, [], 'the badge waits until the moment is over');
  await sleep(700);
  assert.deepEqual(new Set(seen.badges), new Set([FULL.badge]));
  assert.equal(s.kernel.wallet.balance(ann.me.id), FULL.coins);
}));

test('a game counts when it was played to its end, also without a point, and not when somebody walks away', () => onServer(async s => {
  pretend(s.kernel);
  const ann = await s.client({ name: 'Ann' }), userId = ann.me.id;
  await ann.enter('overglass');
  s.kernel.bus.emit('arcade:run', { userId, game: 'x', score: 0, state: { over: false } });
  assert.deepEqual((await card(ann)).done, []);
  s.kernel.bus.emit('arcade:run', { userId, game: 'x', score: 0, state: { over: true } });
  assert.deepEqual((await card(ann)).done, ['arcade']);
}));

test('a game put together by hand counts like a ready one, and one that stands there already is found', () => onServer(async s => {
  pretend(s.kernel);
  s.kernel.reg.props.add({ id: 'logic:game', title: 'Game cabinet', size: [1, 2, 1] });
  const [ann, bob] = [await s.client({ name: 'Ann' }), await s.client({ name: 'Bob' })], mine = await world(s, { ownerId: ann.me.id, rules: { build: 'everyone' } }), [x, y, z] = mine.spawn;
  await bob.enter(mine.id);
  await ann.enter(mine.id);
  const put = c => c.request('prop.place', { type: 'logic:game', x: x + 2, y, z, yaw: 0, scale: 1, data: {} });
  await put(bob);
  assert.deepEqual([(await card(ann)).done, (await card(bob)).done], [[], []], 'a friend has put it there, into a world that is not theirs');
  await put(ann);
  assert.deepEqual((await card(ann)).done, ['kit']);
  s.kernel.store._for('shell').del(`user:${ann.me.id}`, 'tonight');       // as if the game were older than the card
  await ann.drop();
  await sleep(200);
  await ann.reconnect();
  await ann.enter('overglass');
  await ann.enter(mine.id);
  assert.deepEqual((await card(ann)).done, ['kit']);
}));

test('nobody is shown to a door with a meter of Amalgam on it, nor to one that is no visit', () => {
  const gate = (world, x) => ({ type: 'core:portal', x, y: 0, z: 0, data: { world } }), hood = { type: 'folk:meter', x: 10, y: 0, z: 1 };
  const far = props => {
    const app = { bus: { on() {} }, store: { get: key => (key === 'world' ? { slug: 'overglass', marks: {} } : null) }, player: { x: 0, y: 0, z: 0 }, props: { all: type => props.filter(p => p.type === type) }, reg: { props: { get: () => null } } };
    return createGoal({ app, api: {}, memory: {}, tour: { novisit: ['w_shop'] } }, { card: () => ({ house: [], done: [], fields: [] }) }).far('heart');
  };
  assert.equal(far([gate('w_shop', 5), gate('w_a', 10), gate('w_b', 30)]), 10);
  assert.equal(far([gate('w_shop', 5), gate('w_a', 10), gate('w_b', 30), hood]), 30);
});

test('one\'s own door has to be stood before, by the word of the server', () => onServer(async s => {
  pretend(s.kernel);
  const ann = await s.client({ name: 'Ann' });
  await ann.enter('overglass');
  await world(s, { ownerId: ann.me.id });
  toDoor(s, ann, 40);
  await ann.request(MSG.did, { step: 'own' });
  await sleep(1300);
  assert.deepEqual((await card(ann)).done, [], 'the guide may be told anything, the card is not');
  toDoor(s, ann);
  await ann.next(MSG.tonight, c => c.done.includes('own'));
}));

test('a door of the ring with one\'s own world behind it is one\'s own as well: before it, and through it', () => onServer(async s => {
  pretend(s.kernel);
  const people = [await s.client({ name: 'Ann' }), await s.client({ name: 'Bob' })], [ann, bob] = people;
  for (const c of people) await c.enter('overglass');
  const room = s.kernel.rooms.ofUser(ann.me.id), [x, y, z] = room.world.spawn, mine = await world(s, { ownerId: ann.me.id }), his = await world(s, { ownerId: bob.me.id });
  const put = (ref, at) => room.props.add({ type: 'core:portal', x: at, y, z, yaw: 0, by: 'test', data: { world: ref } }, { save: false });
  put(mine.id, x + 30);
  const door = put(his.id, x + 60);
  for (const c of people) s.kernel.rooms.playerOf(c.me.id).teleport(x + 28, y, z);
  await ann.next(MSG.tonight, c => c.done.includes('own'));
  assert.deepEqual((await card(bob)).done, [], 'the door of a friend is not one\'s own');
  s.kernel.bus.emit('prop:use', { room, prop: door, player: { id: bob.me.id } });
  assert.deepEqual((await card(bob)).done, ['own'], 'whoever runs through does not stand still before it');
}));

test('a browser cannot punch, cannot claim a full card, and nonsense is refused', () => onServer(async s => {
  const seen = pretend(s.kernel), ann = await s.client({ name: 'Ann' });
  await ann.enter('overglass');
  for (const bad of [{ did: 'mile' }, { did: 7 }, {}, { did: ['full'] }]) await assert.rejects(ann.request(MSG.card, bad));
  const now = await did(ann, 'full');
  assert.deepEqual([now.done, now.full, now.paid, seen.paid], [[], false, false, []]);
}));

test('put away is put away, the machine goes on, and the full card is paid without a word', () => onServer(async s => {
  const seen = pretend(s.kernel), ann = await s.client({ name: 'Ann' });
  await ann.enter('overglass');
  const off = await did(ann, 'away');
  assert.deepEqual([off.shown, off.away], [true, true]);
  await did(ann, 'shown');
  assert.equal((await card(ann)).away, true, 'nothing brings it back');
  const mine = await world(s, { ownerId: ann.me.id }), other = await world(s);
  toDoor(s, ann);
  await ann.next(MSG.tonight, c => c.done.includes('own'));
  for (const deed of Object.values(deeds(s, ann, mine, other))) deed();
  assert.deepEqual([(await card(ann)).full, (await card(ann)).paid], [true, true]);
  assert.deepEqual(seen.paid.map(p => p[0]), [FULL.coins, 0]);
}));

test('whoever leaves before the moment is paid all the same, and nothing is paid twice after a restart', async () => {
  const data = path.join(TMP, `tonight-${process.pid}`);
  fs.rmSync(data, { recursive: true, force: true });
  try {
    const { cookie, id } = await onServer(async s => {
      const seen = pretend(s.kernel), ann = await s.client({ name: 'Ann' });
      await ann.enter('overglass');
      const mine = await world(s, { ownerId: ann.me.id }), other = await world(s);
      toDoor(s, ann);
      await ann.next(MSG.tonight, c => c.done.includes('own'));
      for (const deed of Object.values(deeds(s, ann, mine, other))) deed();
      assert.equal((await card(ann)).full, true);
      const { cookie, me } = ann;
      await ann.drop();
      for (let i = 0; i < 100 && !seen.paid.length; i++) await sleep(100);
      assert.deepEqual(seen.paid.map(p => p[0]), [FULL.coins, 0]);
      return { cookie, id: me.id };
    }, { data });
    await onServer(async s => {
      const seen = pretend(s.kernel);
      s.kernel.store._for('shell').del(`user:${id}`, 'tonight');         // even when somebody lost the note about the card itself
      const ann = await s.client({ name: 'Ann', cookie });
      await ann.enter('overglass');
      const mine = s.kernel.worlds.list({ owner: id })[0], other = await world(s);
      toDoor(s, ann);
      await ann.next(MSG.tonight, c => c.done.includes('own'));
      for (const deed of Object.values(deeds(s, ann, mine, other))) deed();
      assert.equal((await did(ann, 'full')).paid, true);
      assert.deepEqual(seen.paid, []);
      assert.equal(s.kernel.wallet.balance(id), FULL.coins);
    }, { data });
  } finally { fs.rmSync(data, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }); }
});

test('what was earned before this card was printed has its holes already', () => onServer(async s => {
  pretend(s.kernel, { pins: ['accounts:mile', 'accounts:cabinet-1', 'accounts:own-name'], quarters: ['nerve'] });
  const ann = await s.client({ name: 'Ann' });
  await ann.enter('overglass');
  assert.deepEqual((await card(ann)).done, ['mile', RING, 'arcade']);
}));
