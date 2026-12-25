// What every part of the hall relies on: games are pure machines, a tape gives the same run everywhere, and nobody is ahead of the clock.
import test from 'node:test';
import assert from 'node:assert/strict';
import { GAMES, gameOf } from '../shared/games/index.js';
import { ALL_KEYS, HZ, KEY, copy, cos, sin } from '../shared/sim.js';
import { Tape } from '../shared/tape.js';
import { boardOf, DOUBLES } from '../shared/ids.js';
import { PAUSE_MS, Referee } from '../server/referee.js';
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

test('the referee: nobody is ahead of the clock, and a run that stood still does not count', () => {
  const r = new Referee(gameOf('tram'), 5, { players: 1 }, 1000);
  assert.equal(r.take(1000, 600, []), 'early');
  assert.equal(r.take(2000, 60, [[70, 16]]), 'keys');
  assert.equal(r.take(2000, 60, [[0, KEY.A], [40, 0]]), null);
  assert.equal(r.take(2100, 30, []), 'late');
  assert.equal(r.take(60000, 60 + 11 * HZ, []), 'long');
  assert.ok(r.counts);
  assert.equal(r.take(2000 + PAUSE_MS + 3000, 70, []), null);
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
