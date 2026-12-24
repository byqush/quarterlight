// The three games of the head: LAMPLIGHTERS, FLIP FLAP, NIGHT WATCH. Owner: W16.3.
// People are simulated here with their mistakes: whoever is clumsy sees late, slips and hesitates. ARCADE_NUMBERS=1 prints what they reach.
import test from 'node:test';
import assert from 'node:assert/strict';
import { gameOf } from '../shared/games/index.js';
import { HZ, KEY, copy, random, whole } from '../shared/sim.js';
import { Tape } from '../shared/tape.js';
import { LAMPS, RIVALS, planOf, rivalOf } from '../shared/games/lamps.js';
import { guideAt, rightSlots, slotsOf, wayOf } from '../shared/games/flaps.js';
import { HIGH, TILE, WATCH, WIDE, roomOf, waysTo } from '../shared/games/watch.js';

const lamps = gameOf('lamps'), flaps = gameOf('flaps'), watch = gameOf('watch');
const WAYS = [KEY.LEFT, KEY.RIGHT, KEY.UP, KEY.DOWN], MOVE = 15;

/** Each makes a player with a memory h of his own: state -> keys. */
const PEOPLE = {
  lamps: (h, { slip, blind, hasty }) => s => {
    const keys = lamps.demo(s, 0), way = keys & MOVE;
    if (!way) h.way = -1;
    else if (h.way < 0 || (s.who[0].p === 0 && s.t % 20 === 0)) h.way = random(h) < slip ? WAYS[whole(h, 0, 3)] : random(h) < blind ? 0 : way;
    return (way ? h.way : 0) | (keys & KEY.A || (s.t % 60 === 0 && random(h) < hasty) ? KEY.A : 0);
  },
  flaps: (h, { trace, slip, tap }) => s => {
    if (s.rest > 0 || s.fall) { h.n = -1; return 0; }
    if (h.n !== s.n) {                                                // follows the ways from the middle outwards, until one seems right
      const blind = Math.max(0, s.rows - guideAt(s.n)), list = Array.from({ length: slotsOf(s.rows) }, (_, i) => i).sort((a, b) => Math.abs(a - s.slot) - Math.abs(b - s.slot));
      h.n = s.n; h.at = s.t + 15; h.to = s.slot;
      for (const i of list) { h.at += trace * (blind + 0.7); h.to = i; if ((s.boxes[wayOf(s, i).box] === s.coin) !== (random(h) < slip * blind)) break; }
    }
    if (s.t < h.at) return 0;
    if (h.to !== s.slot) return s.t % tap < tap / 2 ? (h.to > s.slot ? KEY.RIGHT : KEY.LEFT) : 0;
    return s.t % 4 < 2 ? KEY.A : 0;
  },
  watch: (h, { lost, stray, flash }) => s => {
    if (s.look > 0 || s.done > 0) return 0;
    if (!(h.until > s.t)) { const r = random(h); h.until = s.t + whole(h, 25, 60); h.keys = r < stray ? WAYS[whole(h, 0, 3)] : r < stray + lost ? 0 : -1; }
    return (h.keys < 0 ? watch.demo(s, 0) & MOVE : h.keys) | (s.time % flash === 40 ? KEY.A : 0);
  },
};
const SKILL = {
  lamps: { clumsy: { slip: 0.45, blind: 0.3, hasty: 0.2 }, good: { slip: 0.08, blind: 0.08, hasty: 0 } },
  flaps: { clumsy: { trace: 26, slip: 0.1, tap: 16 }, good: { trace: 11, slip: 0.015, tap: 10 } },
  watch: { clumsy: { lost: 0.3, stray: 0.4, flash: 300 }, good: { lost: 0.25, stray: 0.1, flash: 700 } },
};

/** Lets one of them play so many runs. Sorted scores and seconds. */
function runs(game, skill, many = 40) {
  const scores = [], seconds = [];
  for (let i = 1; i <= many; i++) {
    const tape = new Tape(game, i * 7919, { players: 1 }), hand = PEOPLE[game.id]({ r: i * 31, way: -1, n: -1, until: 0, keys: 0 }, SKILL[game.id][skill]);
    let held = 0;
    while (!tape.over) { const keys = hand(tape.state) | 0; if (keys !== held) { held = keys; tape.push(0, tape.frame, keys); } tape.step(); }
    scores.push(tape.state.score); seconds.push(tape.frame / HZ);
  }
  const sorted = a => a.sort((x, y) => x - y);
  return { scores: sorted(scores), seconds: sorted(seconds) };
}
const middle = list => list[list.length >> 1];
const numbers = o => { let n = 0; for (const v of Object.values(o)) n += v !== null && typeof v === 'object' ? numbers(v) : 1; return n; };

test('a beginner lasts about a minute, a good player a few, and Ida stands within reach of the good one', t => {
  for (const [game, least, most] of [[lamps, 45, 105], [flaps, 30, 60], [watch, 30, 60]]) {
    const clumsy = runs(game, 'clumsy'), good = runs(game, 'good'), over = good.scores.filter(v => v > game.ida).length / good.scores.length;
    if (process.env.ARCADE_NUMBERS) t.diagnostic(`${game.id}: clumsy ${middle(clumsy.scores)} in ${middle(clumsy.seconds).toFixed(0)} s, good ${middle(good.scores)} in ${middle(good.seconds).toFixed(0)} s, Ida ${game.ida} is passed in ${Math.round(over * 100)} % of good runs`);
    assert.ok(middle(clumsy.seconds) >= least && middle(clumsy.seconds) <= most, `${game.id}: a beginner plays ${middle(clumsy.seconds)} s`);
    assert.ok(middle(good.seconds) >= 115 && middle(good.seconds) <= 250, `${game.id}: a good player plays ${middle(good.seconds)} s`);
    assert.ok(middle(good.scores) > middle(clumsy.scores) * 2, `${game.id}: practice pays`);
    assert.ok(over >= 0.08 && over <= 0.4, `${game.id}: Ida is passed in ${over} of the good runs`);
    assert.ok(clumsy.scores.at(-1) < game.ida, `${game.id}: nobody passes Ida by accident`);
  }
});

test('the state stays small enough to be copied twenty times a second', () => {
  for (const [game, players] of [[lamps, 1], [lamps, 2], [flaps, 1], [watch, 1], [watch, 2]]) {
    const tape = new Tape(game, 99, { players });
    let most = 0;
    while (!tape.over && tape.frame < 150 * HZ) { for (let side = 0; side < players; side++) tape.push(side, tape.frame, game.demo(tape.state, side)); tape.step(); if (tape.frame % 60 === 0) most = Math.max(most, numbers(tape.state)); }
    assert.ok(most < 400, `${game.id} for ${players}: ${most} values`);
  }
});

// ── LAMPLIGHTERS ──────────────────────────────────────────────────────────
test('lamps: every town is whole, fair to both and has about sixty lamps', () => {
  for (let i = 1; i <= 200; i++) {
    const plan = planOf(i * 104729), n = plan.lamps.length, seen = new Set([0]), list = [0];
    assert.ok(n >= 50 && n <= 84, `${n} lamps`);
    for (const at of list) [1, 7, -1, -7].forEach((step, d) => { if (plan.open[at] & (1 << d) && !seen.has(at + step)) { seen.add(at + step); list.push(at + step); } });
    assert.equal(seen.size, plan.open.length, 'every corner can be reached');
    for (let k = 0; k < plan.open.length; k++) { const a = plan.open[k], b = plan.open[plan.open.length - 1 - k]; assert.equal(((a & 3) << 2) | (a >> 2), b, 'the town is the same seen from both ends'); }
  }
});

test('lamps: for two it is the best of three, with a winner and the rounds of both', () => {
  let ended = 0;
  for (let i = 1; i <= 30; i++) {
    const tape = new Tape(lamps, i * 7919, { players: 2 });
    while (!tape.over) { tape.push(0, tape.frame, lamps.demo(tape.state, 0)); tape.push(1, tape.frame, i % 3 ? lamps.demo(tape.state, 1) : 0); tape.step(); }
    const { winner, sides, round, score } = tape.state;
    assert.ok(round >= 2 && round <= 3 && score === 0);
    assert.equal(winner, sides[0] === sides[1] ? -1 : sides[0] > sides[1] ? 0 : 1);
    if (winner >= 0) { ended++; assert.ok(sides[winner] >= 1); }
    if (i % 3 === 0) assert.equal(winner, 0, 'whoever sleeps loses');
  }
  assert.ok(ended >= 28);
  const nobody = new Tape(lamps, 5, { players: 2 }).advance(1e9);              // both only walk straight on until a wall
  assert.ok(nobody.over && nobody.winner >= -1);
});

test('lamps: alone every rung of the ladder is harder than the one before', () => {
  const rung = round => { let won = 0, lead = 0; for (let i = 1; i <= 60; i++) { const tape = new Tape(lamps, i * 7919, { players: 1 }), s = tape.state; s.round = round; while (s.phase !== 'bell') { tape.push(0, tape.frame, lamps.demo(s, 0)); tape.step(); } lead += s.last.many[0] - s.last.many[1]; if (s.last.won === 0) won++; } return { won: won / 60, lead: lead / 60 }; };
  const all = RIVALS.map((_, i) => rung(i + 1));
  for (let i = 1; i < all.length; i++) assert.ok(all[i].lead < all[i - 1].lead, `${RIVALS[i].name}: ${all[i].lead.toFixed(1)} after ${all[i - 1].lead.toFixed(1)}`);
  assert.ok(all[0].won > 0.9 && all.at(-1).won < 0.5, JSON.stringify(all));
  assert.ok(rivalOf(9).pace > rivalOf(6).pace && rivalOf(9).name !== rivalOf(6).name);
});

test('lamps: the score alone is lamps and rounds, a lost round ends the run', () => {
  const tape = new Tape(lamps, 77, { players: 1 });
  let sum = 0, rounds = 0;
  tape.advance(1e9, s => { for (const [name] of s.ev) if (name === 'bell' || name === 'beaten') { rounds++; sum += s.last.many[0] * 10 + s.last.points; assert.equal(s.score, sum); } });
  assert.equal(tape.state.score, sum); assert.equal(rounds, tape.state.round); assert.equal(tape.state.last.won, 1);
});

test('lamps: thrown light turns the street, stuns whoever stands in it, and has to be charged again', () => {
  const tape = new Tape(lamps, 3, { players: 2 }), s = tape.state;
  while (s.phase === 'ready') tape.step();
  Object.assign(s.who[1], copy(s.who[0]), { p: s.who[0].p + 12 });
  tape.push(0, tape.frame, KEY.A); tape.step();
  assert.ok(s.many[0] > 0); assert.equal(s.who[1].hits, 1); assert.ok(s.who[1].stun >= LAMPS.stun - 1);
  tape.push(0, tape.frame, 0); tape.step(); tape.push(0, tape.frame, KEY.A); tape.step();
  assert.ok(s.ev.some(([name]) => name === 'empty')); assert.equal(s.who[1].hits, 1);
});

// ── FLIP FLAP ─────────────────────────────────────────────────────────────
test('flaps: every coin has a right slot on every board, however badly somebody plays, and falls where the board says', () => {
  let coins = 0, helped = 0;
  for (let i = 1; i <= 200; i++) {
    const s = flaps.start(i * 7919, {}), h = { r: i };
    while (s.n < 45) {
      s.lamps = 3;
      if (s.rest === 0 && !s.fall && s.build === 0) {
        const right = rightSlots(s);
        assert.ok(right.length > 0, `seed ${i}, coin ${s.n}`);
        coins++; if (s.help) helped++;
        s.slot = whole(h, 0, slotsOf(s.rows) - 1);
        const { box } = wayOf(s, s.slot), before = copy(s.flaps), n = s.n;
        while (s.n === n) { s.ev.length = 0; flaps.step(s, s.fall ? 0 : KEY.A * (s.t % 2)); }
        assert.equal(s.last.box, box); assert.equal(s.last.right, right.includes(s.slot));
        const turned = s.flaps.flat().filter((v, k) => v !== before.flat()[k]).length;
        assert.ok(turned >= 1 && turned <= s.rows, 'only what the coin touched has turned');
      } else { s.ev.length = 0; flaps.step(s, 0); }
    }
  }
  assert.ok(coins >= 9000 && helped / coins < 0.35, `${helped} of ${coins}`);
});

test('flaps: a coin nobody drops falls by itself, three wrong boxes end the run, a held key drops only one', () => {
  const s = flaps.start(12, {});
  let drops = 0;
  for (let i = 0; i < 400; i++) { s.ev.length = 0; flaps.step(s, KEY.A); drops += s.ev.filter(([n]) => n === 'drop').length; if (s.n > 0) break; }
  assert.equal(drops, 0, 'a key held since before the board stood is no answer');
  const tape = new Tape(flaps, 12, { players: 1 }).advance(1e9);
  assert.ok(tape.over && tape.lamps === 0 && tape.n >= 3);
});

// ── NIGHT WATCH ───────────────────────────────────────────────────────────
test('watch: every room can be finished without a fall', () => {
  for (let i = 1; i <= 200; i++) for (const n of [0, 2, 5, 9, 14]) {
    const room = roomOf(i * 65537, n), far = waysTo(room, room.start), at = `room ${i}, ${n}`;
    assert.equal(new Set(room.fuses).size, 3, at);
    for (const t of [...room.fuses, room.last, ...room.sheets]) { assert.equal(room.tiles[t], TILE.FLOOR, at); assert.ok(far[t] < 255, at); }
    for (let t = 0; t < WIDE * HIGH; t++) if (room.tiles[t] === TILE.FLOOR) assert.ok(far[t] < 255, `${at}: no pocket nobody can reach`);
    assert.equal(room.door, room.last + 1);
  }
});

test('watch: somebody who knows the way finishes ten rooms of twenty houses, alone and with a friend at the lamp', () => {
  for (const players of [1, 2]) for (let i = 1; i <= 20; i++) {
    const s = watch.start(i * 7919, { players });
    for (let k = 0; k < 400 * HZ && s.n < 10; k++) { s.oil = Math.max(s.oil, 500); s.ev.length = 0; watch.step(s, watch.demo(s, 0), players === 2 ? watch.demo(s, 1) : 0); }
    assert.ok(s.n >= 10, `house ${i} for ${players}: stuck in room ${s.n}`);
  }
});

test('watch: a hatch catches once, a sheet moves only in the dark, and pays when it is pulled off in the light', () => {
  const s = watch.start(9, { players: 2 });
  while (s.look > 0) watch.step(s, 0, 0);
  const room = roomOf(s.number, 0), hole = room.holes[0], x = (hole % WIDE) * 16 + 8, y = Math.floor(hole / WIDE) * 16 + 38;
  Object.assign(s, { x, y, oil: 900 });
  watch.step(s, 0, 0);
  assert.ok(s.stun > 0 && s.oil < 900 - WATCH.fall + 1);
  while (s.stun > 0) watch.step(s, 0, 0);
  const oil = s.oil;
  watch.step(s, 0, 0);
  assert.ok(oil - s.oil < 1, 'boards lie over it now');

  const from = { x: s.x, y: s.y };
  s.sheets = [{ x: s.x + 30, y: s.y, on: true }]; s.lx = s.x + 30; s.ly = s.y;
  for (let i = 0; i < 60; i++) watch.step(s, 0, 0);
  assert.equal(s.sheets[0].x, from.x + 30, 'somebody looks');
  const score = s.score;
  s.sheets[0].x = s.x + 8; watch.step(s, 0, 0);
  assert.ok(!s.sheets[0].on && s.score === score + 75);
  s.lx = s.x > 160 ? 10 : 310; s.ly = s.y > 130 ? 40 : 230;
  s.sheets = [{ x: s.x, y: s.y, on: true }]; const before = s.oil;
  watch.step(s, 0, 0);
  assert.ok(!s.sheets[0].on && s.stun > 0 && before - s.oil >= WATCH.catch);
});

test('watch: without oil it is over, and what was found counts', () => {
  const s = watch.start(4, { players: 1 });
  s.oil = 1; s.score = 300;
  for (let i = 0; i < 200 && !s.over; i++) watch.step(s, 0, 0);
  assert.ok(s.over && s.why === 'oil' && s.score === 300 && s.oil === 0);
});
