// The Ring and the Lot: signing up, stakes, rounds, lamps, sides, and every way a match can end. Owner: W15.4.
import test from 'node:test';
import assert from 'node:assert/strict';
import { BOARD, EXTRA, MARK, MSG, STATE, TELL } from '../shared/ids.js';
import { EARN_FIRST, EARN_NOT_TEXT } from '../../economy/shared/rules.js';
import { HELP, LAMP, RULES } from '../shared/defs/rings.js';
import { Lamps } from '../server/rings/lamps.js';
import { extraShield, split } from '../server/rings/match.js';
import { until, yard } from './stage.js';

// The same rules on a faster clock.
Object.assign(RULES, { count: 150, countNext: 100, between: 1500, after: 150, result: 400, back: 700, alone: 400, gather: 600, lost: 500 });

const ring = room => room.data.arenaRings.ring, lot = room => room.data.arenaRings.lot;
const ask = (c, what, more = {}) => c.request(MSG.ring, { do: what, place: 'ring', ...more });
const refused = (promise, words) => assert.rejects(promise, err => { assert.match(err.message, words); return true; });
const phase = (at, name) => until(() => at.match?.phase === name, 6000);
/** Puts somebody's light out, as a blow of the other one would. */
function fell(arena, room, id, by = null) { const f = arena.fight.target(room, id); f.safeUntil = 0; return arena.fight.hurt(f, 999, { by: by ? arena.fight.target(room, by) : null }); }
async function more(s, room, names) {
  const out = [];
  for (const name of names) { const c = await s.client({ name }); await c.enter('breakers'); out.push(c); }
  return out;
}

test('sides are even, parties stay together, the smaller side gets shields', () => {
  for (let n = 2; n <= 8; n++) {
    const sides = split(Array.from({ length: n }, (_, i) => [i]));
    assert.ok(Math.abs(sides[0].length - sides[1].length) <= 1, `${n} people: ${JSON.stringify(sides)}`);
    assert.equal(new Set(sides.flat()).size, n);
  }
  const withParty = split([['a'], ['b'], ['c', 'd'], ['e']]);
  assert.ok(withParty.some(s => s.includes('c') && s.includes('d')), 'two of a party');
  assert.deepEqual(split([['a', 'b', 'c', 'd']]).map(s => s.length), [2, 2], 'a party alone fights itself');
  assert.deepEqual([extraShield(1, 2), extraShield(2, 3), extraShield(3, 4), extraShield(2, 2), extraShield(3, 2), extraShield(0, 2)], [100, 50, 33, 0, 0, 0]);
});

test('lamps turn, pay, are contested and go back', () => {
  const lamps = new Lamps([{ x: 0, y: 0, z: 0 }]), [l] = lamps.list, at = (side, x = 1) => ({ x, y: 0, z: 0, side }), turned = [];
  let points = [0, 0];
  const run = (s, people) => { for (let i = 0; i < s * 10; i++) { const p = lamps.step(0.1, people, (n, side) => turned.push(side)); points = [points[0] + p[0], points[1] + p[1]]; } };
  run(1, [at('ember')]);
  assert.equal(l.side, null); assert.ok(l.v < -30);
  run(3, []); assert.equal(l.v, 0, 'nobody held it, so it goes back');
  run(100 / LAMP.one + 0.2, [at('ember')]);
  assert.equal(l.side, 'ember'); points = [0, 0];
  run(5, []); assert.deepEqual(points, [5, 0], 'a point a second');
  run(5, [at('ember'), at('teal')]); assert.ok(l.both); assert.equal(l.v, -100, 'as many of both sides: nothing moves');
  run(1, [at('teal', LAMP.r + 1)]); assert.equal(l.v, -100, 'too far away');
  run(200 / LAMP.one + 0.2, [at('teal')]);
  assert.equal(l.side, 'teal'); assert.deepEqual(turned, ['ember', 'teal']);
});

test('a duel: both see the stake, it counts when both chose it, is paid once, and there is a rematch', async () => {
  const { s, k, room, arena, ann, bob, stop } = await yard();
  try {
    const ids = [ann.me.id, bob.me.id], at = ring(room), coins = () => ids.map(id => k.wallet.balance(id)), kills = [];
    for (const id of ids) k.wallet.grant(id, 60, 'for the test');
    k.bus.on('combat:kill', e => kills.push([e.by, e.target, e.kind]));
    const start = coins(), state = () => room.state.get(STATE.ring);

    await refused(ask(ann, 'sign', { stake: 7 }), /0, 10, 25 or 50/);
    await refused(ask(ann, 'leave'), /not on the list/);
    await ask(ann, 'sign', { stake: 25 });
    assert.deepEqual(state().list.map(e => [e.name, e.stake]), [['Ann', 25]], 'the second one sees the stake');
    await ask(bob, 'sign', { stake: 10 });
    assert.equal(state().agreed, false); assert.equal(at.match, null); assert.deepEqual(coins(), start, 'nothing is taken yet');
    await refused(ask(ann, 'ready'), /Agree on the stake/);
    // Both stand far from the post: they have to say that they are there
    await ask(ann, 'sign', { stake: 10 });
    assert.equal(state().agreed, true); assert.equal(at.match, null);
    await ask(ann, 'ready'); await ask(bob, 'ready');
    await until(() => at.match);
    assert.deepEqual(coins(), start.map(n => n - 10)); assert.equal(state().match.stake, 10); assert.equal(state().list.length, 0);
    const [a, b] = ids.map(id => arena.fight.target(room, id));
    assert.deepEqual([a.side, b.side], ['ember', 'teal']); assert.ok(Math.hypot(a.x - b.x, a.z - b.z) > 8);
    assert.equal(arena.fight.hurt(b, 50, { by: a }).res, 'safe', 'nobody is hurt before GO');
    await refused(ask(ann, 'sign', { place: 'lot' }), /Finish this fight/);

    await phase(at, 'play');
    fell(arena, room, b.id, a.id);
    await phase(at, 'round');
    assert.deepEqual(at.match.score, [1, 0]); assert.deepEqual(kills, [[a.id, b.id, 'player']]);
    await until(() => b.state === 'up', 3000);
    await until(() => at.match.round === 2 && at.match.phase === 'play', 5000);
    assert.equal(a.hp, 100); assert.equal(b.hp, 100);
    // Both fall at once: nobody gets the round
    fell(arena, room, a.id); fell(arena, room, b.id);
    await phase(at, 'round');
    assert.deepEqual(at.match.score, [1, 0]); assert.deepEqual(at.match.last, { side: null, why: 'down' });
    await until(() => at.match.round === 3 && at.match.phase === 'play', 5000);
    fell(arena, room, b.id, a.id);
    await until(() => at.match.phase === 'over', 5000);
    assert.equal(at.match.winner, 'ember');
    assert.deepEqual(coins(), [start[0] + 10, start[1] - 10], 'the winner takes both stakes, once');
    assert.equal(k.scores.top(BOARD.duel, 1)[0].score, 1);
    await until(() => !arena.fight.of(a.player));
    assert.equal(a.player._extra[EXTRA.hp], undefined, 'nothing is left of the fight');
    const out = room.world.marks[MARK.ringOut][0];
    assert.ok(Math.hypot(a.player.x - out.x, a.player.z - out.z) < 3, 'they stand by the post again');

    await ask(ann, 'again'); await ask(bob, 'again');
    await until(() => at.match?.phase === 'count' && at.match.ids.includes(a.id));
    assert.deepEqual(coins(), [start[0], start[1] - 20], 'the rematch is for the same stake, and both are near, so it begins');
  } finally { await stop(); }
});

test('who is short of coins is told kindly, and nothing is taken from anybody', async () => {
  const { k, room, ann, bob, stop } = await yard();
  try {
    const at = ring(room), has = k.wallet.balance(bob.me.id);
    if (has) k.wallet.spend(bob.me.id, has, 'for the test');
    k.wallet.grant(ann.me.id, 100, 'for the test'); k.wallet.grant(bob.me.id, 12, 'for the test');
    const before = k.wallet.balance(ann.me.id);
    await ask(ann, 'sign', { stake: 25 });
    await refused(ask(bob, 'sign', { stake: 25 }), /You have 12 coins\. Choose a smaller stake, or fight without coins/);
    // Bob agrees to 10 and spends his coins before it begins
    await ask(ann, 'sign', { stake: 10 }); await ask(bob, 'sign', { stake: 10 });
    k.wallet.spend(bob.me.id, 12, 'for the test');
    await ask(ann, 'ready'); await ask(bob, 'ready');
    assert.equal(at.match, null); assert.deepEqual(at.list.map(e => e.name), ['Ann'], 'Ann keeps her place');
    assert.equal(k.wallet.balance(ann.me.id), before);
  } finally { await stop(); }
});

test('leaving gives the match away, watchers stay outside, a closing room gives everything back', async () => {
  const { s, k, room, arena, ann, bob, stop } = await yard();
  try {
    const [cleo, dan] = await more(s, room, ['Cleo', 'Dan']), at = ring(room), field = lot(room), people = [ann, bob, cleo, dan], coins = () => people.map(c => k.wallet.balance(c.me.id));
    for (const c of people) k.wallet.grant(c.me.id, 100, 'for the test');
    const start = coins();
    await ask(ann, 'sign', { stake: 50 }); await ask(bob, 'sign', { stake: 50 });
    await refused(ask(cleo, 'sign'), /Ann and Bob have the next one/);
    await ask(ann, 'ready'); await ask(bob, 'ready');
    await phase(at, 'play');
    // A watcher climbs in
    const c = room.players.get(cleo.me.id), m = room.world.marks[MARK.ring][0];
    c.teleport(m.x, m.y, m.z);
    await until(() => !at.match.bout.has(c.x, c.y, c.z));
    await refused(cleo.request(MSG.cheer, { id: ann.me.id }), /Nobody gets a shield from the crowd here/);
    assert.equal(arena.fight.of(c), null);
    await ask(bob, 'leave');
    assert.equal(at.match.winner, 'ember'); assert.equal(at.match.why, 'left');
    assert.deepEqual(coins().slice(0, 2), [start[0] + 50, start[1] - 50]);
    assert.equal(k.scores.top(BOARD.duel, 1).length, 0, 'no round was played, so it is no win on the board');

    await ask(cleo, 'sign', { place: 'lot', stake: 25, mode: 'lamp' });
    await refused(ask(dan, 'sign', { place: 'lot', stake: 10, mode: 'lamp' }), /Cleo plays for the three lamps, 25 coins each/);
    await ask(dan, 'sign', { place: 'lot', stake: 25, mode: 'lamp' });
    await ask(cleo, 'ready', { place: 'lot' }); await ask(dan, 'ready', { place: 'lot' });
    await phase(field, 'play');
    assert.deepEqual(coins().slice(2), [start[2] - 25, start[3] - 25]);
    room.close();
    assert.deepEqual(coins().slice(2), start.slice(2), 'everybody gets back what they put in');
  } finally { await stop(); }
});

test('nothing takes one out of a match for coins but leaving it: neither the card of the Pit nor its lever', async () => {
  const { k, room, arena, ann, bob, s, stop } = await yard();
  try {
    const [cleo] = await more(s, room, ['Cleo']), at = ring(room), coins = () => [ann, bob].map(c => k.wallet.balance(c.me.id)), post = room.world.marks[MARK.ringCorner][0];
    for (const c of [ann, bob]) { k.wallet.grant(c.me.id, 100, 'for the test'); room.players.get(c.me.id).teleport(post.x + 1, post.y, post.z + 1); }
    const start = coins();
    room.players.get(cleo.me.id).teleport(post.x + 2, post.y, post.z + 1);
    await ask(ann, 'sign', { stake: 25 });
    const card = ann.next(TELL.ask);
    await cleo.request(MSG.pit, { do: 'down' });
    assert.equal((await card).by, 'Cleo');
    await ask(bob, 'sign', { stake: 25 });
    await until(() => at.match);
    await refused(ann.request(MSG.pit, { do: 'along' }), /Finish this fight first/);
    await refused(ann.request(MSG.pit, { do: 'down' }), /Finish this fight first/);
    assert.equal(arena.fight.of(room.players.get(ann.me.id)).bout, at.match.bout);
    assert.notEqual(at.match.phase, 'over');
    assert.deepEqual(coins(), start.map(n => n - 25), 'both stakes are still at stake');
    await ask(ann, 'leave');
    await until(() => at.match?.phase === 'over');
    await bob.request(MSG.pit, { do: 'down' });                                // decided: whoever still stands there may go
    assert.equal(arena.fight.of(room.players.get(bob.me.id)).bout.kind, 'pit');
  } finally { await stop(); }
});

test('the Lot: teams to the end with three people, the fallen come back, a lifted friend is no point', async () => {
  const { s, room, arena, ann, bob, stop } = await yard();
  try {
    const [cleo] = await more(s, room, ['Cleo']), at = lot(room), all = [ann, bob, cleo];
    for (const c of all) await ask(c, 'sign', { place: 'lot', mode: 'teams' });
    assert.equal(at.list.length, 3); assert.equal(at.match, null);
    for (const c of all) await ask(c, 'ready', { place: 'lot' });
    await phase(at, 'play');
    const m = at.match, by = side => m.on(side), few = by('ember').length < by('teal').length ? 'ember' : 'teal', many = few === 'ember' ? 'teal' : 'ember';
    assert.deepEqual([by(few).length, by(many).length], [1, 2]);
    assert.equal(by(few)[0].sh, 100, 'one against two: a shield as strong as the missing one');
    const [x, y] = by(many), few1 = by(few)[0], point = few === 'ember' ? 0 : 1;
    y.player.teleport(x.x + 1, x.y, x.z);
    fell(arena, room, x.id, few1.id);
    assert.equal(x.state, 'down'); assert.deepEqual(m.score, [0, 0], 'still time to lift');
    await until(() => arena.fight.of(y.player).y === x.y);
    await all.find(c => c.me.id === y.id).request(MSG.lift, { id: x.id, on: true });
    await until(() => x.state === 'up', 4000);
    assert.deepEqual(m.score, [0, 0], 'lifted in time');
    fell(arena, room, x.id, few1.id);
    await until(() => m.score[point] === 1);
    await until(() => x.state === 'up', 3000);
    assert.equal(x.hp, 100);
    m.score[point] = RULES.to.teams - 1;
    fell(arena, room, y.id, few1.id);
    await until(() => m.phase === 'over', 3000);
    assert.equal(m.winner, few); assert.equal(m.score[point], RULES.to.teams);
  } finally { await stop(); }
});

test('the Lot: three lamps, eight people, played to the end', async () => {
  const { s, room, ann, bob, stop } = await yard();
  try {
    const all = [ann, bob, ...await more(s, room, ['Cleo', 'Dan', 'Eve', 'Finn', 'Gus', 'Hal'])], at = lot(room);
    for (const c of all) await ask(c, 'sign', { place: 'lot', mode: 'lamp' });
    const ninth = (await more(s, room, ['Ida B']))[0];
    await refused(ask(ninth, 'sign', { place: 'lot', mode: 'lamp' }), /Eight people/);
    for (const c of all) await ask(c, 'ready', { place: 'lot' });
    await phase(at, 'play');
    const m = at.match, lamps = room.world.marks[MARK.lotLamp];
    assert.deepEqual([m.on('ember').length, m.on('teal').length], [4, 4]);
    assert.ok(m.members.every(f => f.sh === 0), 'four against four: no shields for anybody');
    // One goes: the three get what is missing. Another goes on the other side: nobody has a shield any more
    m.leave(m.on('teal')[3].player);
    assert.deepEqual([m.on('teal').map(f => f.sh), m.on('ember').map(f => f.sh)], [[33, 33, 33], [0, 0, 0, 0]]);
    m.leave(m.on('ember')[3].player);
    assert.ok(m.members.every(f => f.sh === 0), 'even again');
    m.on('ember').slice(0, 3).forEach((f, i) => f.player.teleport(lamps[i].x + 1.5, lamps[i].y, lamps[i].z));
    await until(() => m.lamps.list.every(l => l.side === 'ember'), 6000);
    await until(() => m.score[0] >= 3, 3000);
    assert.equal(m.score[1], 0);
    m.score[0] = RULES.to.lamp - 2;
    await until(() => m.phase === 'over', 3000);
    assert.equal(m.winner, 'ember');
  } finally { await stop(); }
});

test('nobody is ahead after four minutes: the next point wins, and without one it is a draw with everything back', async () => {
  const { k, room, arena, ann, bob, stop } = await yard();
  try {
    const at = lot(room), ids = [ann.me.id, bob.me.id];
    for (const id of ids) k.wallet.grant(id, 60, 'for the test');
    const start = ids.map(id => k.wallet.balance(id));
    for (const c of [ann, bob]) await ask(c, 'sign', { place: 'lot', stake: 10 });
    for (const c of [ann, bob]) await ask(c, 'ready', { place: 'lot' });
    await phase(at, 'play');
    at.match.until = room.now;
    await until(() => at.match.extra);
    assert.equal(at.match.phase, 'play');
    at.match.until = room.now;
    await phase(at, 'over');
    assert.equal(at.match.winner, null);
    assert.deepEqual(ids.map(id => k.wallet.balance(id)), start);
    assert.ok(!arena.fight.of(room.players.get(ids[0])) || at.match.members.every(f => f.state === 'up'));
  } finally { await stop(); }
});

test('alone: a machine after a while, called a machine, without a stake and without a win', async () => {
  const { k, room, arena, ann, bob, stop } = await yard();
  try {
    const at = ring(room), before = (k.wallet.grant(ann.me.id, 50, 'for the test'), k.wallet.balance(ann.me.id));
    await ask(ann, 'sign', { stake: 50 });
    assert.equal(room.state.get(STATE.ring).offer, false);
    await until(() => room.state.get(STATE.ring).offer);
    await ask(ann, 'machine');
    await phase(at, 'play');
    const shown = room.state.get(STATE.ring).match;
    assert.equal(shown.machine, true); assert.equal(shown.stake, 0); assert.equal(shown.sides[1].name, 'Meter'); assert.deepEqual(shown.sides[1].people, []);
    assert.equal(k.wallet.balance(ann.me.id), before);
    await refused(ask(bob, 'machine'), /Put your name down/);
    for (const round of [1, 2]) {
      await until(() => at.match.round === round && at.match.phase === 'play', 5000);
      const me = arena.fight.of(room.players.get(ann.me.id)), [foe] = at.match.bout.foes;
      assert.ok(foe, 'somebody stands in the other corner');
      arena.fight.hurt(foe, 9999, { by: me });
    }
    await until(() => at.match?.phase === 'over', 5000);
    assert.equal(at.match.winner, 'ember'); assert.equal(at.match.bout.foes.size, 0);
    assert.equal(k.scores.top(BOARD.duel, 1).length, 0);
    assert.equal(k.wallet.balance(ann.me.id), before);
  } finally { await stop(); }
});

test('a broken line stops the clock of a duel, and ends it when it stays broken', async () => {
  const { k, room, ann, bob, stop } = await yard();
  try {
    const at = ring(room);
    await ask(ann, 'sign'); await ask(bob, 'sign'); await ask(ann, 'ready'); await ask(bob, 'ready');
    await phase(at, 'play');
    const b = room.players.get(bob.me.id);
    k.bus.emit('room:lost', { room, player: b, until: room.now + 30000 });
    await until(() => room.state.get(STATE.ring).match.waits?.name === 'Bob');
    assert.equal(room.state.get(STATE.ring).match.until, 0, 'the clock stands still');
    k.bus.emit('room:back', { room, player: b });
    await until(() => !room.state.get(STATE.ring).match.waits);
    assert.equal(at.match.phase, 'play');
    k.bus.emit('room:lost', { room, player: b, until: room.now + 30000 });
    await phase(at, 'over');
    assert.equal(at.match.winner, 'ember'); assert.equal(at.match.why, 'line');
  } finally { await stop(); }
});

test('coins at stake take what a gift takes, and fighting for nothing is open to everybody', async () => {
  const { s, k, room, ann, bob, stop } = await yard({ only: ['core', 'economy', 'arena'] });
  try {
    const terms = /password and 100 coins earned here\. You have earned none so far/, help = HELP.find(p => p.id === 'arena:ring').body;
    assert.ok(help.includes(`${EARN_FIRST} coins earned here. ${EARN_NOT_TEXT}`), 'the handbook says what the economy says');
    for (const place of ['ring', 'lot']) {
      await refused(ask(ann, 'sign', { place, stake: 50 }), terms);
      await refused(ask(ann, 'sign', { place, stake: 10 }), /Everybody may fight without coins/);
      await ask(ann, 'sign', { place }); await ask(ann, 'leave', { place });
    }
    assert.match((await ask(ann, 'terms')).no, terms, 'the page knows it before anybody chooses');
    // Cy has a password and has earned enough: he may, and a guest is told not to wait for him to change his mind
    const cy = await s.client({ name: 'Cy', password: 'lanterns at noon' }), earn = c => k.use('economy').reward(c.me.id, { coins: EARN_FIRST }, 'for the test', `test:${c.me.id}`);
    await cy.enter('breakers');
    await refused(ask(cy, 'sign', { place: 'lot', stake: 25 }), /needs 100 coins earned here\. You have earned none/);
    earn(cy); earn(bob);
    assert.equal((await ask(cy, 'terms')).no, '');
    assert.equal((await ask(bob, 'terms')).no, 'To fight for coins your name needs a password.', 'only what is missing');
    await ask(cy, 'sign', { place: 'lot', stake: 25 });
    await refused(ask(ann, 'sign', { place: 'lot', stake: 25 }), /Cy has set the stake for this one\. Wait for the next match/);
    await refused(ask(bob, 'sign', { place: 'lot', stake: 25 }), /needs a password/);
    assert.deepEqual(lot(room).list.map(e => e.name), ['Cy']);
  } finally { await stop(); }
});

test('no match begins while the line of somebody on the list is broken', async () => {
  const { k, room, ann, bob, stop } = await yard();
  try {
    const at = lot(room), play = (c, what) => ask(c, what, { place: 'lot' }), seen = () => room.state.get(STATE.lot);
    for (const c of [ann, bob]) { k.wallet.grant(c.me.id, 60, 'for the test'); await ask(c, 'sign', { place: 'lot', stake: 25 }); }
    const before = [ann, bob].map(c => k.wallet.balance(c.me.id));
    await play(ann, 'ready');
    await ann.drop();
    await until(() => room.players.get(ann.me.id)._lostAt > 0);
    await play(bob, 'ready');
    assert.ok(!at.match);
    assert.deepEqual(seen().list.map(e => [e.ready, e.away]), [[false, true], [true, false]], 'everybody sees for whom it waits');
    await until(() => at.list.length === 1);                                  // it does not wait for ever
    assert.equal(at.list[0].name, 'Bob', 'whoever is there keeps the place');
    assert.ok(!at.match);
    assert.deepEqual([ann, bob].map(c => k.wallet.balance(c.me.id)), before);

    await ann.reconnect();
    await until(() => !room.players.get(ann.me.id)._lostAt);
    await ask(ann, 'sign', { place: 'lot', stake: 25 });
    await play(ann, 'ready'); await play(bob, 'ready');
    await until(() => at.match);
  } finally { await stop(); }
});

test('the same two earn from each other three times a day', async () => {
  const { k, room, arena, ann, bob, stop } = await yard();
  try {
    const at = ring(room), counted = [];
    for (let i = 0; i < 4; i++) {
      for (const c of [ann, bob]) await ask(c, i ? 'again' : 'sign');
      if (!i) for (const c of [ann, bob]) await ask(c, 'ready');
      await until(() => at.match?.phase === 'play', 5000);
      at.match.score[0] = 1;
      fell(arena, room, bob.me.id, ann.me.id);
      await until(() => at.match.phase === 'over', 5000);
      counted.push(k.scores.top(BOARD.duel, 1)[0].score);
      await until(() => !arena.fight.of(room.players.get(ann.me.id)));
    }
    assert.deepEqual(counted, [1, 2, 3, 3]);
  } finally { await stop(); }
});
