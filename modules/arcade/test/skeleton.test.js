// What every part of the hall relies on: games are pure machines, a tape gives the same run everywhere, and nobody is ahead of the clock.
import test from 'node:test';
import assert from 'node:assert/strict';
import { GAMES, gameOf } from '../shared/games/index.js';
import { ALL_KEYS, HZ, KEY, copy, cos, sin } from '../shared/sim.js';
import { Tape } from '../shared/tape.js';
import { boardOf, DOUBLES } from '../shared/ids.js';
import { GOALS, stepAbove } from '../shared/defs/goals.js';
import { PAUSE_MS, Referee } from '../server/referee.js';
import { rng } from '../../../shared/rng.js';
import { server } from '../../../tools/testkit.mjs';
import { demoRun, rulesOf } from './lab.mjs';

test('eight games, each complete, with a rule that names no key', () => {
  assert.equal(GAMES.length, 8);
  for (const g of GAMES) {
    for (const part of ['start', 'step', 'demo']) assert.equal(typeof g[part], 'function', `${g.id}.${part}`);
    assert.ok(g.line.length <= 80 && !/space|arrow|press|click|WASD|\bkey [A-Z]\b/i.test(g.line), `${g.id}: "${g.line}"`);
    assert.ok(g.ida > 0 && Number.isInteger(g.ida) && g.longest <= 900 && g.title === g.title.toUpperCase());
    assert.equal(g.players, DOUBLES.includes(g.id) ? 2 : 1);
    assert.deepEqual(rulesOf(g.id), []);
  }
});

test('the same seed and the same keys give the same run', () => {
  for (const g of GAMES) for (const players of g.players === 2 ? [1, 2] : [1]) {
    const a = demoRun(g, 4711, players), b = new Tape(g, 4711, { players });
    for (const [side, frame, keys] of a.keys) assert.ok(b.push(side, frame, keys));
    b.advance(1000);
    const c = b.fork();                                              // a fork half way arrives at the same end
    b.advance(1e9); c.advance(1e9);
    assert.deepEqual(b.state, a.state, g.id); assert.deepEqual(c.state, a.state, g.id);
    assert.deepEqual(copy(a.state), a.state); assert.ok(Number.isInteger(a.state.score) && a.state.score >= 0, `${g.id}: ${a.state.score}`);
  }
});

test('the angles are right to a thousandth or two', () => {
  for (let i = -50; i < 150; i++) { const t = i / 100; assert.ok(Math.abs(sin(t) - Math.sin(t * Math.PI * 2)) < 0.002); assert.ok(Math.abs(cos(t) - Math.cos(t * Math.PI * 2)) < 0.002); }
});

test('the past of a tape cannot be changed, nonsense is refused', () => {
  const t = new Tape(gameOf('tram'), 1, { players: 1 });
  assert.ok(t.push(0, 0, KEY.A)); assert.ok(t.push(0, 30, 0)); assert.ok(t.push(0, 10, KEY.A));
  assert.deepEqual(t.keys.map(k => k[1]), [0, 10, 30]);
  t.advance(20);
  assert.equal(t.push(0, 19, 0), false); assert.equal(t.push(2, 40, 0), false); assert.equal(t.push(0, 40, ALL_KEYS + 1), false); assert.equal(t.push(0, 40.5, 0), false);
});

test('every game knows what to do differently after nothing, and has goals on the way to Ida that somebody new can reach', () => {
  for (const { id, ida } of GAMES) {
    const { zero, steps } = GOALS[id];
    assert.ok(zero.length <= 110 && !/space|arrow|press|click|WASD|\bkey [A-Z]\b/i.test(zero), `${id}: "${zero}"`);
    assert.ok(steps.length === 3 && steps[0][0] <= ida / 6, `${id}: ${steps[0][0]} on the first evening`);
    steps.forEach(([score, , label], i) => {
      assert.ok(score < (steps[i + 1]?.[0] ?? ida), `${id}: ${score} is on the way`);
      assert.ok(label === label.toUpperCase() && label.split(' ').length <= 8, label);
    });
    assert.equal(stepAbove(id, 0).score, steps[0][0]);
    assert.equal(stepAbove(id, steps[2][0]), null, 'then only the line itself is left');
  }
});

test('somebody who sees everything a fifth of a second late and slips now and then passes Ida\'s first evening within three tries, more often than not', () => {
  const LATE = 12, EVENINGS = 12;                                    // steps
  /** The hands of the demo player, late, and now and then stuck for a moment. */
  function clumsy(game, seed) {
    const tape = new Tape(game, seed, { players: 1 }), meant = [], luck = rng(`clumsy ${game.id} ${seed}`);
    let held = 0, stuck = 0;
    while (!tape.over && tape.frame < 180 * HZ) {
      meant.push(game.demo(tape.state, 0) | 0);
      if (stuck > 0) stuck--; else if (luck() < 0.004) stuck = 20;
      const keys = stuck ? held : meant[meant.length - 1 - LATE] ?? 0;
      if (keys !== held) { held = keys; tape.push(0, tape.frame, keys); }
      tape.step();
    }
    return tape.state.score;
  }
  for (const game of GAMES) {
    let passed = 0;
    for (let i = 0; i < EVENINGS; i++) if ([1, 2, 3].some(n => clumsy(game, i * 3 + n) > GOALS[game.id].steps[0][0])) passed++;
    assert.ok(passed > EVENINGS / 2, `${game.id}: ${passed} of ${EVENINGS} evenings`);
  }
});

test('the referee: a page that stood still has lost nothing, a page that is slow has', () => {
  const waits = new Referee(gameOf('tram'), 5, { players: 1 }, 0), slow = new Referee(gameOf('tram'), 5, { players: 1 }, 0);
  waits.take(1000, 60, []);
  waits.take(19000, 72, []);
  assert.ok(waits.counts && Math.abs(waits.waited - 17800) < 1, `${waits.waited} ms`);
  waits.take(28000, 84, []);
  assert.ok(waits.counts && waits.waited > PAUSE_MS, 'also when it happens twice');
  for (let i = 1; i <= 40; i++) slow.take(i * 1000, i * 30, []);            // half as fast as the clock
  assert.deepEqual([slow.counts, slow.waited], [false, 0]);
});

test('the referee: silence between slow stretches is no rest, and rests come to an end', () => {
  const play = (every, steps, times) => { const r = new Referee(gameOf('tram'), 5, { players: 1 }, 0); for (let i = 1; i <= times; i++) assert.equal(r.take(i * every, i * steps, []), null); return r; };
  assert.deepEqual([play(2100, 63, 20).counts, play(2100, 63, 20).waited], [false, 0], 'half speed, told only every two seconds');
  assert.equal(play(2100, 12, 8).counts, true, 'eight looks at another page');
  assert.equal(play(2100, 12, 20).counts, false, 'the whole run in steps of twelve');
  const line = new Referee(gameOf('tram'), 5, { players: 1 }, 0);             // three seconds without a line in every ten, then everything at once: nobody has lost anything
  for (let step = 1; step <= 250; step++) { const sent = step * 200, stuck = sent % 10000 < 3000 ? sent - sent % 10000 + 3000 : sent; assert.equal(line.take(stuck, step * 12, []), null); }
  assert.ok(line.counts, `${line.behind} ms behind`);
});

test('the referee: nobody is ahead of the clock, and a run that is much too slow does not count', () => {
  const r = new Referee(gameOf('tram'), 5, { players: 1 }, 1000);
  assert.equal(r.take(1000, 600, []), 'early');
  assert.equal(r.take(2000, 60, [[70, 16]]), 'keys');
  assert.equal(r.take(2000, 60, [[0, KEY.A], [40, 0]]), null);
  assert.equal(r.take(2100, 30, []), 'late');
  assert.equal(r.take(60000, 60 + 11 * HZ, []), 'long');
  assert.ok(r.counts);
  for (let i = 1; i <= 12; i++) assert.equal(r.take(2100 + i * 1500, 60 + i, []), null);
  assert.equal(r.counts, false);
});

test('a run on a real server: played again there, watched by others, kept on the board', async t => {
  const s = await server({ only: ['core', 'arcade'] });
  t.after(() => s.stop());
  const ann = await s.client({ name: 'Ann' }), bob = await s.client({ name: 'Bob' });
  await ann.enter('tuppenny'); await bob.enter('tuppenny');
  const room = s.kernel.rooms.byWorld(s.kernel.worlds.bySlug('tuppenny').id)[0], prop = room.props.all('arcade:cabinet').find(p => p.data.game === 'tram');
  const stand = who => room.players.get(s.kernel.users.byName(who).id).teleport(prop.x + Math.sin(prop.yaw), prop.y, prop.z + Math.cos(prop.yaw));
  await assert.rejects(ann.request('arcade.play', { id: prop.id }), /closer/);
  stand('Ann');
  const asked = await ann.request('arcade.play', { id: prop.id }), run = { ...asked, ...await ann.request('arcade.start', { id: prop.id, run: asked.run }) };
  assert.equal(run.way, 'play'); assert.equal(run.game, 'tram');
  await assert.rejects(ann.request('arcade.keys', { id: prop.id, run: run.run, upto: 3000, keys: [] }), /did not agree/);
  await assert.rejects(bob.request('arcade.keys', { id: prop.id, run: run.run, upto: 1, keys: [] }), /over/);
  const heard = bob.next('arcade.live');
  await ann.request('arcade.keys', { id: prop.id, run: run.run, upto: 12, keys: [[2, KEY.A]] });
  assert.deepEqual((await heard).keys, [[0, 2, KEY.A]]);
  const tape = await bob.request('arcade.watch', { id: prop.id });
  assert.equal(tape.seed, run.seed); assert.equal(tape.upto, 12);
  const result = ann.next('arcade.result');
  await ann.request('arcade.leave', { id: prop.id });
  assert.equal((await result).score, 0);
  assert.equal(s.kernel.scores.top(boardOf('tram')).length, 0);        // nothing was reached, so nothing is on the table
});
