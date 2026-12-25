// Company: who is asked to come along, who is waited for, who stands where, and one line for all who arrive together.
import test from 'node:test';
import assert from 'node:assert/strict';
import { sleep } from '../../../tools/testkit.mjs';
import { headline } from '../client/rules/moments.js';
import { offline } from '../client/rules/offline.js';
import { ENDED, ring } from '../client/rules/ring.js';
import { reachesInto } from '../shared/kit.js';
import { names } from '../shared/names.js';
import { stage, stagePlay } from './stage.js';

const Y = 8;
const stateOf = (st, cabinet) => st.room.state.get(`logic.game.${cabinet.id}`);
const moment = (c, kind, ms = 6000) => c.next('logic.moment', d => d.kind === kind, ms);
const bodies = (st, ...list) => list.map(c => st.room.players.get(c.me.id));
const apart = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
async function withStage(fn, opts) { const st = await stage(opts); try { await fn(st); } finally { await st.stop(); } }
async function guest(st, name, x, z) {
  const c = await st.s.client({ name });
  await c.enter(st.world.slug);
  await st.walk(c, x, Y, z);
  return c;
}
/** Three more, far off: with six in the world only who is near or in the party is asked. Fewer: friends.test.js. */
const crowd = async st => { for (const [i, name] of ['Eva', 'Finn', 'Gus'].entries()) await guest(st, name, 110, 100 + i * 4); };
/** The time of every open card is up. */
const runOut = (st, cab) => { const { open } = st.room.data.logicHall.games.get(cab.id).ring; for (const id of open.keys()) open.set(id, 0); };
const HAND = { title: 'HAND IN HAND', kind: 'together', lobby: 1 };

test('a game for two waits, asks whoever is near or comes near, and begins with the second one', () => withStage(async st => {
  const { ann } = st, bob = await guest(st, 'Bob', 66, 60), cid = await guest(st, 'Cid', 100, 100);
  await crowd(st);
  const cab = st.put('logic:game', 60, Y, 60, { data: HAND });
  await st.walk(ann, 60, Y, 62);
  await st.tick(3);
  await ann.request('logic.join', { id: cab.id });
  const card = await bob.next('logic.ring');
  assert.deepEqual([card.by, card.title, card.kind, card.waits, card.seconds], ['Ann', 'HAND IN HAND', 'together', true, 20]);
  await st.until(() => stateOf(st, cab)?.asked?.length === 1);
  await sleep(4500);                                               // longer than the seconds of the lobby and the countdown together
  let now = stateOf(st, cab);
  assert.deepEqual([now.phase, now.t0, now.waits, now.alone, now.asked], ['lobby', 0, 1, true, ['Bob']], 'nobody is sent off alone');
  await bob.request('logic.decline', { id: cab.id });
  assert.equal((await moment(ann, 'declined')).name, 'Bob');
  await assert.rejects(cid.next('logic.ring', () => true, 200), 'too far away to be asked');

  await st.walk(cid, 64, Y, 66);                                   // comes by later
  await cid.next('logic.ring');
  await cid.request('logic.join', { id: cab.id });
  await st.until(() => stateOf(st, cab).t0 > 0);
  await st.until(() => stateOf(st, cab).phase === 'on', 6000);
  now = stateOf(st, cab);
  assert.deepEqual(now.players.map(p => p.name), ['Ann', 'Cid']);
  assert.equal(now.waits, undefined);
}));

test('a yes from the seat of a cart: they leave it and play. In the middle of a race or a fight nobody is asked', () => withStage(async st => {
  const { ann, kernel } = st, bob = await guest(st, 'Bob', 66, 60), cid = await guest(st, 'Cid', 90, 66), dan = await guest(st, 'Dan', 90, 70), at = c => st.room.players.get(c.me.id);
  const cab = st.put('logic:game', 60, Y, 60, { data: { title: 'LIGHT', kind: 'round', lobby: 3, seconds: 30 } });
  await st.walk(ann, 60, Y, 62);
  const cart = kernel.use('race').vehicle(st.room, 'cart', { x: 100, y: Y + 0.5, z: 100, yaw: 0 }, bob.me.id);
  kernel._provide('test', 'combat', { busy: id => id === cid.me.id });
  kernel._provide('test', 'arcade', { busy: id => id === dan.me.id });
  try {
    await st.tick(3);
    await ann.request('logic.join', { id: cab.id });
    await bob.next('logic.ring'); await dan.next('logic.ring');
    await assert.rejects(cid.next('logic.ring', () => true, 200), 'her blows go on');
    bob.clear();
    await bob.request('logic.join', { id: cab.id });
    assert.equal((await bob.next('race.seat')).id, null);
    assert.deepEqual([cart.gone || cart.owner === null, apart(at(bob), cab) < 4], [true, true], 'he stands at the cabinet, and nothing calls him back into the cart');
  } finally { kernel._release('test'); }
}, { only: ['core', 'logic', 'race'] }));

test('whoever does not want to wait plays alone, unless the wright has ruled that out; a finger that bounces starts nothing', () => withStage(async st => {
  const { ann } = st, cab = st.put('logic:game', 60, Y, 60, { data: HAND });
  await st.walk(ann, 60, Y, 62);
  await st.tick(3);
  const join = () => ann.request('logic.join', { id: cab.id });
  await join(); await join();
  await st.tick(3);
  assert.equal(stateOf(st, cab).t0, 0, 'twice in a moment is once');
  await sleep(800);
  st.room.props.update(cab.id, { data: { alone: false } });
  await join();
  assert.deepEqual([(await moment(ann, 'missed')).why, stateOf(st, cab).phase], ['people', 'lobby']);
  st.room.props.update(cab.id, { data: { alone: true } });
  await sleep(100);
  await join();
  await st.until(() => stateOf(st, cab).phase === 'on', 5000, 'the game for one');
}));

test('a round with room for more lets those who were asked answer, and a "not now" does not keep anybody waiting', () => withStage(async st => {
  const { ann } = st, bob = await guest(st, 'Bob', 66, 60), cab = st.put('logic:game', 60, Y, 60, { data: { title: 'CHANGE', kind: 'round', lobby: 1 } });
  await st.walk(ann, 60, Y, 62);
  await st.tick(3);
  await ann.request('logic.join', { id: cab.id });
  assert.equal((await bob.next('logic.ring')).waits, false);
  await st.until(() => stateOf(st, cab)?.t0);
  assert.ok(stateOf(st, cab).t0 - st.kernel.now() > 18000, 'the question stands for twenty seconds');
  await ann.request('logic.join', { id: cab.id });                 // ready, but Bob has not answered
  await st.until(() => stateOf(st, cab).t0 - st.kernel.now() < 8000, 1000, 'whoever is ready waits no longer than eight');
  assert.ok(stateOf(st, cab).t0 - st.kernel.now() > 6000);
  await bob.request('logic.decline', { id: cab.id });
  await st.until(() => stateOf(st, cab).t0 - st.kernel.now() < 3300, 1000, 'the countdown');
  await st.until(() => stateOf(st, cab).phase === 'on', 5000);
  await ann.request('logic.quit', {});
  await st.until(() => !stateOf(st, cab));
  bob.clear();
  await ann.request('logic.join', { id: cab.id });
  await assert.rejects(bob.next('logic.ring', () => true, 400), 'whoever said "not now" is left alone for a minute');
}));

test('whoever let the card run out is asked again in the next round, and after three of them left alone for a while', () => withStage(async st => {
  const { ann } = st, bob = await guest(st, 'Bob', 62, 62), cab = st.put('logic:game', 60, Y, 60, { data: HAND });
  await st.walk(ann, 60, Y, 62);
  await st.tick(3);
  const begin = () => ann.request('logic.join', { id: cab.id }), stop = async () => { await ann.request('logic.quit', {}); await st.until(() => !stateOf(st, cab)); bob.clear(); };
  await begin();
  await bob.next('logic.ring');
  await st.until(() => stateOf(st, cab)?.asked, 2000, 'the game to say whom it waits for');
  runOut(st, cab);
  await st.until(() => !stateOf(st, cab).asked, 2000, 'the card to run out');
  assert.equal((await bob.next('logic.ring', d => d.off)).why, 'waits', 'and he reads that the game still needs somebody');
  await stop();
  const card = d => !d.off;                                        // a card that is taken back says so too
  for (const nth of ['second', 'third']) { await begin(); assert.equal((await bob.next('logic.ring', card)).by, 'Ann', `the ${nth} card`); await stop(); }
  await begin();
  await assert.rejects(bob.next('logic.ring', card, 400), 'three cards without an answer are an answer');
  await stop();
  for (const r of st.room.data.logicHall.rests.values()) r.until = 0;                               // a minute later
  await begin(); assert.equal((await bob.next('logic.ring', card)).by, 'Ann'); await stop();
  await begin();
  await assert.rejects(bob.next('logic.ring', card, 400), 'one card a minute from then on, not three');
  await bob.request('logic.join', { id: cab.id });                 // the cabinet is open to him all the same, and from then on he is asked again
  await bob.request('logic.quit', {});
  await stop();
  await begin();
  assert.equal((await bob.next('logic.ring', card)).by, 'Ann');
}));

test('whoever says yes too late is brought to the cabinet and plays the next round, and nobody who is in already is asked again', () => withStage(async st => {
  const { ann } = st, bob = await guest(st, 'Bob', 62, 62), cid = await guest(st, 'Cid', 62, 60), cab = st.put('logic:game', 60, Y, 60, { data: { title: 'CHANGE', kind: 'round', lobby: 1 } }), off = c => c.next('logic.ring', d => d.off, 2000);
  await st.walk(ann, 60, Y, 62);
  await st.tick(3);
  const game = st.room.data.logicHall.games.get(cab.id);
  await ann.request('logic.join', { id: cab.id });
  await bob.next('logic.ring');
  await cid.next('logic.ring');
  await st.walk(bob, 20, Y, 110);                                  // up on a roof, with the card in his hand
  game.t0 = st.kernel.now();
  await st.until(() => game.phase === 'on');
  assert.deepEqual([(await off(bob)).why, (await off(cid)).why], ['begun', 'begun']);
  await bob.request('logic.join', { id: cab.id });                 // the yes was on its way
  assert.equal((await moment(bob, 'wait')).over, false);
  const [b] = bodies(st, bob);
  assert.ok(Math.hypot(b.x - cab.x, b.z - cab.z) < 4, 'at the cabinet');
  await cid.request('logic.join', { id: cab.id });
  await moment(cid, 'wait');
  bob.clear(); cid.clear();
  game.judge('stop'); game.endsAt = 0;
  await st.until(() => game.phase === 'lobby');
  assert.deepEqual([...game.players.values()].map(P => P.name), ['Bob', 'Cid']);
  await assert.rejects(cid.next('logic.ring', d => !d.off, 300), 'he has said yes already');

  // Dan has the card and walks up to the cabinet instead: it is taken away without a word. Eve has it when everybody leaves.
  const dan = await guest(st, 'Dan', 64, 62), eve = await guest(st, 'Eve', 64, 60);
  await bob.request('logic.quit', {}); await cid.request('logic.quit', {});
  await st.until(() => game.phase === 'idle');
  dan.clear(); eve.clear();
  await ann.request('logic.join', { id: cab.id });
  await dan.next('logic.ring', d => !d.off); await eve.next('logic.ring', d => !d.off);
  await dan.request('prop.use', { id: cab.id, payload: null });
  assert.equal((await off(dan)).why, undefined);
  for (const c of [ann, dan]) await c.request('logic.quit', {});
  assert.equal((await off(eve)).why, 'over');
}));

test('a card that runs out before the round begins does not say that it has begun', () => withStage(async st => {
  const { ann } = st, bob = await guest(st, 'Bob', 62, 62), cab = st.put('logic:game', 60, Y, 60, { data: { title: 'SLOW', kind: 'round', lobby: 40 } });
  await st.walk(ann, 60, Y, 62);
  await st.tick(3);
  await ann.request('logic.join', { id: cab.id });
  await bob.next('logic.ring');
  runOut(st, cab);
  assert.equal((await bob.next('logic.ring', d => d.off)).why, 'soon');
  assert.equal(stateOf(st, cab).phase, 'lobby');
  await bob.request('logic.join', { id: cab.id });
  await st.until(() => stateOf(st, cab).players.length === 2, 2000, 'Bob to be in this very round');
}));

test('a question that ends without an answer says what is still possible, one that was answered says nothing', () => {
  const fns = {}, said = [], sent = [];
  let card = null;
  ring({ net: { on: (e, fn) => { fns[e] = fn; }, request: async kind => { sent.push(kind); } }, bus: { on() {} }, ui: { toast: t => said.push(t) }, tryUse: () => ({ ask: d => { card = d; return () => {}; } }) }, { away: () => sent.push('empty hands') });
  const ask = kind => fns['logic.ring']({ game: 'c', title: 'STRAY SPARKS', by: 'Ann', kind, waits: false, seconds: 20 }), off = why => fns['logic.ring']({ game: 'c', off: true, why });
  ask('round');
  assert.equal(card.urgent, true, 'seen above an open menu');
  card.onGone(); off('begun');
  assert.deepEqual(said.splice(0), ['STRAY SPARKS has begun without you. Take the next round at the cabinet.']);
  ask('round'); card.onYes(); off();
  ask('round'); card.onNo(); off('begun');
  off('over');
  assert.deepEqual([said, sent], [[], ['empty hands', 'logic.join', 'logic.decline']], 'whoever says yes while building puts the tools away: the keys of the game sleep under them');
  assert.match(ENDED.begun({ title: 'X', kind: 'together' }), /still join/, 'together one more is welcome');
});

test('the party is asked wherever it is in this world and brought to the cabinet; whoever has blocked is not asked', () => withStage(async st => {
  const { ann } = st, bob = await guest(st, 'Bob', 20, 20), cid = await guest(st, 'Cid', 63, 60);
  await crowd(st);
  await ann.request('social.party.invite', { to: bob.me.id });
  const { party } = await bob.next('social.party.invited', d => !d.off, 3000), social = st.kernel.use('social');
  await bob.request('social.party.answer', { party, yes: true });
  await st.until(() => social.party(ann.me.id)?.members.length === 2, 3000, 'the party');
  await cid.request('accounts.block', { id: ann.me.id, on: true });
  const cab = st.put('logic:game', 60, Y, 60, { data: HAND });
  await st.walk(ann, 60, Y, 62);
  await st.tick(3);
  await ann.request('logic.join', { id: cab.id });
  await bob.next('logic.ring');
  await assert.rejects(cid.next('logic.ring', () => true, 300));
  await assert.rejects(cid.request('logic.quit', {}).then(() => st.walk(cid, 20, Y, 110)).then(() => cid.request('logic.join', { id: cab.id })), /Go to the cabinet/);
  await bob.request('logic.join', { id: cab.id });
  const [a, b] = bodies(st, ann, bob);
  assert.ok(Math.hypot(b.x - cab.x, b.z - cab.z) < 4, 'at the cabinet');
  assert.ok(apart(a, b) > 0.55, 'and not inside Ann');
}, { only: ['core', 'logic', 'social', 'accounts'] }));

test('together: one time, one line, one place on the list, also when the goal is reached before anybody came', () => withStage(async st => {
  const { ann } = st, bob = await guest(st, 'Bob', 62, 62), cab = st.put('logic:game', 60, Y, 60, { data: { ...HAND, lobby: 0 } }), list = st.put('logic:board', 55, Y, 62), zone = st.put('logic:button', 50, Y, 50);
  st.wire(zone, 'pressed', cab, 'win');
  await st.walk(ann, 60, Y, 62);
  await st.tick(3);
  for (const c of [ann, bob]) await c.request('logic.join', { id: cab.id });
  await st.until(() => stateOf(st, cab)?.phase === 'on', 6000);
  await sleep(300);
  st.engine.out(zone, 'pressed', 1, st.room.players.get(ann.me.id));
  const [a, b] = [await moment(ann, 'result'), await moment(bob, 'result')];
  assert.deepEqual([a.rank, a.of, b.rank, b.of], [1, 1, 1, 1], 'nobody is second to the one beside them');
  assert.deepEqual(a.names, ['Ann', 'Bob']);
  assert.match(headline(a).sub, /^Ann and Bob in 0:\d\d\.\d\d$/);
  await st.until(() => st.shown(list).rows?.length === 1);
  const [row] = st.shown(list).rows;
  assert.equal(row.name, 'Ann and Bob');
  assert.deepEqual([...row.ids].sort(), [ann.me.id, bob.me.id].sort());

  // Ann once more, in a game that waits, straight to the goal
  st.room.data.logicHall.games.get(cab.id).endsAt = 0;
  await st.until(() => !stateOf(st, cab));
  st.room.props.update(cab.id, { data: { lobby: 6 } });
  await st.walk(bob, 110, Y, 110);
  ann.clear();
  await ann.request('logic.join', { id: cab.id });
  await sleep(1200);
  assert.equal(stateOf(st, cab).waits, 1);
  st.engine.out(zone, 'pressed', 1, st.room.players.get(ann.me.id));
  const alone = await moment(ann, 'result');
  assert.equal(alone.won, true);
  assert.ok(alone.ms >= 1100 && alone.ms < 3000, `the clock ran since the lobby opened: ${alone.ms}`);
}));

test('a wire can be a finish line: together ends when the last one has arrived, and a stranger who comes then waits for the next game', () => withStage(async st => {
  const { ann } = st, bob = await guest(st, 'Bob', 62, 62), cid = await guest(st, 'Cid', 110, 110);
  const cab = st.put('logic:game', 60, Y, 60, { data: { ...HAND, lobby: 0 } }), goal = st.put('logic:zone', 50, Y, 50), arrive = c => st.engine.out(goal, 'entered', 1, st.room.players.get(c.me.id));
  st.wire(goal, 'entered', cab, 'home');
  await st.walk(ann, 60, Y, 62);
  await st.tick(3);
  for (const c of [ann, bob]) await c.request('logic.join', { id: cab.id });
  await st.until(() => stateOf(st, cab)?.phase === 'on', 6000);
  arrive(ann);
  assert.deepEqual([(await moment(bob, 'home')).left, stateOf(st, cab).phase], [1, 'on'], 'Ann is home, Bob is not');
  await st.walk(cid, 61, Y, 63);
  await cid.request('logic.join', { id: cab.id });
  await moment(cid, 'wait');
  arrive(bob);
  const d = await moment(bob, 'result');
  assert.deepEqual([d.won, d.why, d.names], [true, 'finish', ['Ann', 'Bob']]);
}));

test('people who are brought to the same point stand side by side', () => withStage(async st => {
  const { ann } = st, bob = await guest(st, 'Bob', 62, 62), cid = await guest(st, 'Cid', 62, 64);
  const to = st.put('logic:telepad', 40, Y, 40), start = st.put('logic:start', 80, Y, 40), cab = st.put('logic:game', 80, Y, 50, { data: { title: 'RUN', kind: 'run' } });
  await st.tick(3);
  const all = bodies(st, ann, bob, cid), { feed } = st.kernel.use('logic');
  const free = where => { for (const [i, a] of all.entries()) { assert.ok(Math.hypot(a.x - where.x, a.z - where.z) < 4, `${a.name} is there`); for (const b of all.slice(i + 1)) assert.ok(apart(a, b) > 0.55, `${a.name} and ${b.name}: ${apart(a, b).toFixed(2)} m`); } };
  for (const p of all) feed(st.room, to.id, 'arrive', undefined, p);
  await st.tick(2);
  free(to);
  for (const p of all) st.room.data.logicHall.put(p, st.room.data.logicHall.games.get(cab.id).lineUp(), 'again');
  free(start);
}));

test('a whole game clears what reaches into it, not only what stands in it, and brings it back', () => withStage(async st => {
  const box = { min: [0, 0, 0], max: [9, 9, 9] }, tree = [4.8, 6.8, 4.8], at = (x, y, z, more) => ({ x, y, z, yaw: 0, scale: 1, ...more });
  assert.ok(reachesInto(at(11.5, 1, 5), tree, box), 'the crown of a tree beside it');
  assert.ok(reachesInto(at(5, -3, 5), tree, box), 'a tree rooted below it');
  assert.ok(!reachesInto(at(12.5, 1, 5), tree, box)); assert.ok(!reachesInto(at(5, -7, 5), tree, box)); assert.ok(!reachesInto(at(5, 10, 5), tree, box));
  assert.ok(reachesInto(at(12.5, 1, 5, { scale: 1.3 }), tree, box), 'its scale counts');
  assert.ok(!reachesInto(at(11, 1, 5), [0.4, 1, 4], box)); assert.ok(reachesInto(at(11, 1, 5, { yaw: Math.PI / 2 }), [0.4, 1, 4], box), 'and its turn');
  assert.ok(!reachesInto(at(12.1, 1, 12.1, { yaw: Math.PI / 4 }), [6, 1, 0.2], { min: [0, 0, 0], max: [9, 9, 9] }), 'past the corner');
  assert.ok(!reachesInto(at(10, 1, 5, { yaw: Math.PI / 2 }), [1, 1, 1], box, true), 'what hangs on a wall outside and looks away stays');

  // the entrance at 64, 60: the house reaches from 54 to 73 and from 7 to 60
  const beside = st.put('core:tree-plane', 64.5, Y, 62.3), below = st.put('core:tree-plane', 60, 4, 30), away = st.put('core:tree-plane', 64.5, Y, 66);
  await st.walk(st.ann, 80, Y, 70);
  const done = await st.ann.request('logic.kit', { kit: 'together', at: [64, Y - 1, 60], rot: 0 }), has = p => !!st.room.props.get(p.id);
  assert.deepEqual([has(beside), has(below), has(away)], [false, false, true]);
  assert.ok(done.cleared >= 2 && done.what.includes('Plane tree'), 'it says what it took');
  assert.equal((await st.ann.request('logic.lastkit', {})).name, 'Hand in Hand');
  await st.ann.request('logic.unkit', {});
  assert.deepEqual([has(beside), has(below), has(away)], [true, true, true]);
  assert.equal((await st.ann.request('logic.lastkit', {})).name, null);
  const { reg } = st.kernel;
  for (const id of ['logic:door', 'logic:shutter']) assert.deepEqual([reg.props.get(id).category, reg.kind('gadgets').get(id).group], ['Doors', 'Movers']);
}));

test('a round that did not survive the break of the line says so, one that did, or that was over, says nothing', () => {
  const NOTHING = { id: null, game: null, me: null }, on = { id: 'c', game: { kind: 'round', phase: 'on' }, me: { state: 'run' } };
  /** What a player reads who was there when the line broke, and here when it is back. */
  function said(there, here, cabinet = true, breaks = 1, games = new Map()) {
    const fns = {}, out = [], now = { mine: there, games };
    offline({ bus: { on: (e, fn) => { fns[e] = fn; } }, props: { get: () => (cabinet ? {} : null) }, ui: { toast: t => out.push(t) } }, now);
    for (let i = 0; i < breaks; i++) { fns['net:lost']({}); now.mine = here; }
    fns['net:back']({}); fns['net:back']({});
    return out;
  }
  const ROUND = 'The round ended while you were offline. Start it again at the cabinet.';
  assert.deepEqual(said(on, NOTHING), [ROUND]);
  assert.deepEqual(said(on, NOTHING, true, 3), [ROUND], 'broken again before it was back');
  assert.deepEqual(said({ ...on, game: { kind: 'run', phase: 'idle' } }, NOTHING), ['Your run ended while you were offline. Start it again at the cabinet.']);
  assert.deepEqual(said(on, NOTHING, false), ['The round ended while you were offline.'], 'nobody is sent to a cabinet that is gone');
  const long = { ...on, game: { ...on.game, t0: 5 } }, others = t0 => new Map([['c', { kind: 'round', phase: 'on', t0 }]]);
  assert.deepEqual(said(long, NOTHING, true, 1, others(5)), ['The round went on without you. Join it again at the cabinet.'], 'the others are still at it');
  assert.deepEqual(said(long, NOTHING, true, 1, others(9)), [ROUND], 'and that is the next one already');
  assert.deepEqual([said(on, on), said(NOTHING, NOTHING), said({ ...on, game: { kind: 'round', phase: 'over' } }, NOTHING), said({ ...on, me: { state: 'done' } }, NOTHING)], [[], [], [], []]);
});

test('F5 in the middle of a round leaves it, and the next page says so once, to the same person in the same world', () => {
  const store = new Map(), NOTHING = { id: null, game: null, me: null }, on = { id: 'c', game: { kind: 'run', phase: 'on' }, me: { state: 'run' } };
  /** One page: who looks at which world, and what they read there. leave: the page is closed. */
  function page(mine, who = 'ann', world = 'w') {
    const fns = {}, out = [], now = { mine: NOTHING, games: new Map() }, at = { me: { id: who }, world: { id: world } };
    globalThis.window = { addEventListener: (e, fn) => { fns[e] = fn; } };
    offline({ bus: { on: (e, fn) => { fns[e] = fn; } }, props: { get: () => ({}) }, store: { get: k => at[k] }, ui: { toast: t => out.push(t) } }, now);
    now.mine = mine;
    fns['world:enter']({}); fns['world:enter']({});
    return { out, leave: () => fns.pagehide({}) };
  }
  const had = globalThis.sessionStorage;
  Object.defineProperty(globalThis, 'sessionStorage', { configurable: true, value: { getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, v), removeItem: k => store.delete(k) } });
  try {
    page(on).leave();
    assert.deepEqual(page(NOTHING).out, ['You left the page, and with it your run. Start it again at the cabinet.']);
    assert.deepEqual(page(NOTHING).out, [], 'once');
    page(on).leave();
    assert.deepEqual(page(on).out, [], 'still in it: nothing was lost');
    page(on).leave();
    assert.deepEqual(page(NOTHING, 'bob').out, [], 'somebody else at this computer');
    page(on).leave();
    assert.deepEqual(page(NOTHING, 'ann', 'elsewhere').out, []);
    page(NOTHING).leave();
    assert.equal(store.size, 0);
  } finally { delete globalThis.window; Object.defineProperty(globalThis, 'sessionStorage', { configurable: true, writable: true, value: had }); }
});

test('several people in one line', () => {
  assert.deepEqual([[], ['Ann'], ['Ann', 'Bob'], ['Ann', 'Bob', 'Cid'], ['Ann', 'Bob', 'Cid', 'Dan', 'Eve']].map(l => names(l)), ['', 'Ann', 'Ann and Bob', 'Ann, Bob and Cid', 'Ann, Bob and 3 more']);
});

// One browser each: they wait for a free place on the machine, and the runner loses its patience with a test that waits twice.
for (const touch of [false, true]) test(touch ? 'on a phone every key of the thing in the hands has a button' : 'chosen from the menu, the game is in the hands and nothing lies on top', { timeout: 180000 }, async () => {
  await stagePlay({ quality: 0, touch, size: touch ? [390, 844] : [1280, 720] }, async ({ st, app, wait, shot }) => {
    await st.room.players.get(await app(a => a.store.get('me').id)).teleport(40, Y, 96, 0);
    await wait(500);
    if (touch) await app(a => a.engine.canvas.dispatchEvent(new PointerEvent('pointerdown', { pointerId: 7, pointerType: 'touch', clientX: 300, clientY: 300, bubbles: true })) && a.engine.canvas.dispatchEvent(new PointerEvent('pointerup', { pointerId: 7, pointerType: 'touch', clientX: 300, clientY: 300, bubbles: true })));
    const press = text => app((a, t) => { const b = [...document.querySelectorAll('button')].filter(x => x.offsetParent && x.textContent.includes(t)).at(-1); if (!b) throw new Error(`no button "${t}"`); b.click(); }, text);
    await app(() => window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape', key: 'Escape', bubbles: true })));
    await wait(400);
    if (touch) await app(a => { const c = a.engine.canvas; for (const type of ['pointerdown', 'pointerup']) c.dispatchEvent(new PointerEvent(type, { pointerId: 9, pointerType: 'touch', clientX: 200, clientY: 300, bubbles: true, isPrimary: false })); });      // a finger again after the key, and before anything is in the hands: a tap would put it down
    await press('Machines and games');
    await wait(400);
    await press('Stray Sparks');
    await wait(500);
    assert.equal(await app(a => a.ui.anyOpen()), false, 'the menu is gone as well');
    const bar = await app(() => { const el = document.querySelector('.logic-carry'), r = el.getBoundingClientRect(); return { hidden: el.hidden, left: r.left, right: innerWidth - r.right, caps: el.querySelectorAll('kbd').length, words: [...el.querySelectorAll('button span')].map(s => s.textContent) }; });
    assert.deepEqual([bar.hidden, bar.words], [false, ['Put down', 'Turn', 'Put away']]);
    assert.ok(bar.left >= 0 && bar.right >= 0, 'it stays on the screen');
    if (process.env.PICTURES) await shot(`.tmp/L06/carry-${touch}.jpg`);
    await press('Put down');
    await st.until(() => st.room.props.all('logic:game').length === 1, 4000, 'the game to stand there');
  });
});
