// Games from joining to the result, played by clients that only say where their body is.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import blocks from '../../../shared/blocks.js';
import { Registries } from '../../../shared/registry.js';
import { sleep } from '../../../tools/testkit.mjs';
import core from '../../core/shared/index.js';
import logic from '../shared/index.js';
import { firstGoal, turnTo } from '../client/rules/look.js';
import { headline, leads } from '../client/rules/moments.js';
import { crossing } from '../server/rules/gates.js';
import { createPlan } from '../shared/kit.js';
import race from '../shared/kits/race.js';
import { stage } from './stage.js';

const Y = 8, PACE = 8;                   // floor of the studio, metres per second

/** Runs a client along points on the floor, 20 reports a second. */
async function run(c, ...points) {
  for (const [x, z] of points) {
    const from = { ...c.you }, far = Math.hypot(x - from.x, z - from.z), steps = Math.max(1, Math.ceil(far / PACE / 0.05)), vx = (x - from.x) / far * PACE, vz = (z - from.z) / far * PACE;
    for (let i = 1; i <= steps; i++) { await sleep(50); c.move(from.x + (x - from.x) * i / steps, Y, from.z + (z - from.z) * i / steps, { vx, vz }); }
  }
}
const moment = (c, kind, ms = 6000) => c.next('logic.moment', d => d.kind === kind, ms);
const stateOf = (st, cabinet) => st.room.state.get(`logic.game.${cabinet.id}`);
const wins = st => { const list = []; st.kernel.bus.on('logic:win', e => list.push(e.userId)); return list; };
async function second(st, x, z, name = 'Bob') {
  const bob = await st.s.client({ name });
  await bob.enter(st.world.slug);
  await st.walk(bob, x, Y, z);
  return bob;
}
async function withStage(fn, opts) { const st = await stage(opts); try { await fn(st); } finally { await st.stop(); } }

test('a gate is crossed between its posts, from either side, and never beside them', () => {
  const gate = { type: 'logic:checkpoint', x: 10, y: 8, z: 10, yaw: 0, scale: 1, data: { w: 3 } }, p = (x, z, y = 8) => ({ x, y, z });
  assert.deepEqual(crossing(gate, p(10, 11), p(10, 9)), { f: 0.5, way: 1 });
  assert.equal(crossing(gate, p(10, 9), p(10, 11)).way, -1);
  assert.equal(crossing(gate, p(12.5, 11), p(12.5, 9)), null);
  assert.equal(crossing(gate, p(10, 11, 14), p(10, 9, 14)), null);
  assert.equal(crossing(gate, p(10, 12), p(10, 11)), null);
  assert.equal(crossing({ ...gate, yaw: Math.PI / 2 }, p(11, 10), p(9, 10)).f, 0.5);
});

test('a run: own clock, order of the checkpoints, falling, best list, and exactly one win', () => withStage(async st => {
  const { ann } = st, won = wins(st);
  const cab = st.put('logic:game', 60, Y, 60, { data: { title: 'SPRINT', kind: 'run' } });
  st.put('logic:start', 50, Y, 58); st.put('logic:finish', 50, Y, 40);
  const one = st.put('logic:checkpoint', 50, Y, 54, { data: { n: 1 } }), two = st.put('logic:checkpoint', 50, Y, 46, { data: { n: 2 } });
  const list = st.put('logic:board', 55, Y, 62);
  await st.tick(4);
  assert.deepEqual(st.shown(list).rows, []);

  // past the first checkpoint: the finish does not count
  await st.walk(ann, 50, Y, 60);
  await sleep(250);
  await run(ann, [50, 57], [53, 56], [53, 51], [50, 50]);
  const go = await moment(ann, 'go');
  assert.ok(Math.abs(go.at - st.kernel.now()) < 15000, 'the clock of the server, not one of the page');
  await run(ann, [50, 45]);
  assert.equal((await moment(ann, 'missed')).why, 'order');
  await run(ann, [50, 38]);
  await sleep(200);
  assert.equal(stateOf(st, cab).players[0].state, 'run');
  assert.equal(st.kernel.use('core.busy').of(ann.me.id), 'game');
  assert.deepEqual(st.shown(list).rows, []);
  assert.equal(won.length, 0);

  // again from the start line, this time properly
  await ann.request('logic.join', { id: cab.id });
  const warp = await ann.next('you.warp', d => d.reason === 'again');
  assert.ok(warp.z > 58, 'in front of the line, on the side of the cabinet');
  ann.clear();
  await sleep(250);
  await run(ann, [50, 53]);
  const started = await moment(ann, 'go');
  const split = await moment(ann, 'split');
  assert.deepEqual([split.gate, split.step, split.of], [one.id, 1, 2]);
  await st.until(() => stateOf(st, cab).players[0].next[0] === two.id);

  // a fall goes on from the last checkpoint, and the clock runs on
  await ann.request('respawn', {});
  const back = await ann.next('you.warp', d => d.reason === 'checkpoint');
  assert.ok(Math.abs(back.x - 50) < 0.1 && Math.abs(back.z - 54) < 0.1);
  await moment(ann, 'fall');
  await sleep(250);
  const from = st.kernel.now(), planned = Math.ceil(Math.hypot(50 - ann.you.x, 39 - ann.you.z) / PACE / 0.05) * 50;
  await run(ann, [50, 39]);
  const crossed = st.kernel.now(), late = Math.max(0, crossed - from - planned), result = await moment(ann, 'result');
  assert.equal(result.won, true);
  assert.equal(result.best, true);
  assert.equal(result.rank, 1);
  assert.ok(Math.abs(crossed - 125 - started.at - result.ms) < 250 + late, `measured ${result.ms}, the steps came ${Math.round(late)} ms late`);
  assert.deepEqual(won, [ann.me.id]);
  await st.until(() => st.shown(list).rows.length === 1);
  assert.equal(st.shown(list).rows[0].s, result.ms);
  assert.equal(st.shown(cab).best.s, result.ms);

  // running back through the line and out: nothing is won twice
  await run(ann, [50, 42], [50, 38]);
  await sleep(200);
  assert.equal(won.length, 1);
  await ann.request('logic.quit', {});
  assert.equal(st.room.players.get(ann.me.id).data.logicGame, null);
  await st.until(() => !stateOf(st, cab));
}));

test('a round: lobby, sparks, a tie with two winners, late arrivals, leaving in the middle', () => withStage(async st => {
  const { ann } = st, won = wins(st), bob = await second(st, 56, 50);
  const cab = st.put('logic:game', 60, Y, 60, { data: { title: 'CHANGE', kind: 'round', seconds: 0, lobby: 1 } });
  st.put('logic:pickup', 50, Y, 50); st.put('logic:pickup', 56, Y, 46); st.put('logic:board', 55, Y, 62);
  await st.walk(ann, 50, Y, 54);
  await st.tick(3);
  await ann.request('logic.join', { id: cab.id });
  await bob.request('logic.join', { id: cab.id });
  await st.until(() => stateOf(st, cab)?.players.length === 2);
  const { t0, phase } = stateOf(st, cab);
  assert.equal(phase, 'lobby');
  assert.ok(t0 > st.kernel.now() + 1500, 'time to count down');
  const busy = c => st.kernel.use('core.busy').of(c.me.id);
  assert.equal(busy(ann), null, 'it has not begun');
  await run(ann, [50, 49.5]);
  assert.equal(st.room.players.get(ann.me.id).data.logicGame.cabinet, cab.id);
  await moment(ann, 'go');
  const cat = await second(st, 62, 60, 'Cat');
  await cat.request('logic.join', { id: cab.id });
  await moment(cat, 'wait');
  await moment(ann, 'point');
  assert.deepEqual([ann, bob, cat].map(busy), ['game', 'game', null], 'nobody is pulled out of it, and whoever waits for the next one may be');
  await run(bob, [56, 45]);
  const [a, b] = [await moment(ann, 'result'), await moment(bob, 'result')];
  assert.deepEqual([a.why, a.tie, a.won, b.won, a.points, b.points], ['all', true, true, true, 1, 1]);
  assert.deepEqual([...won].sort(), [ann.me.id, bob.me.id].sort());
  assert.equal((await moment(cat, 'result')).watching, true);
  assert.equal(busy(ann), null);

  // the late one plays the next round alone at first, then the others come back
  st.room.data.logicHall.games.get(cab.id).endsAt = 0;
  await st.until(() => stateOf(st, cab)?.phase === 'lobby');
  assert.deepEqual(stateOf(st, cab).players.map(p => p.name), ['Cat']);
  await ann.request('logic.join', { id: cab.id });
  await bob.request('logic.join', { id: cab.id });
  await st.until(() => stateOf(st, cab)?.phase === 'on');
  ann.clear();
  await cat.close();
  await st.until(() => stateOf(st, cab).players.length === 2);
  assert.equal(stateOf(st, cab).phase, 'on', 'two can go on without the third');
  await bob.request('logic.quit', {});
  const last = await moment(ann, 'result');
  assert.deepEqual([last.why, last.won], ['alone', true]);
  assert.equal(won.length, 3);
}));

test('a round with a goal: whoever reached it has a time, whoever did not has points, and points never stand above a time', () => withStage(async st => {
  const { ann } = st, bob = await second(st, 62, 62), title = 'SPARKS';
  // what a server from before has written down: the time limit as a time
  const cab = st.put('logic:game', 60, Y, 60, { data: { title, kind: 'round', seconds: 90, goal: 5, lobby: 0 } }), list = st.put('logic:board', 55, Y, 62);
  await st.walk(ann, 60, Y, 62);
  await st.tick(3);
  const game = () => st.room.data.logicHall.games.get(cab.id), rows = () => st.shown(list).rows.map(r => [r.name, r.u ?? 'time', r.u ? r.s : r.s > 0]);
  async function round(points, end) {
    ann.clear(); bob.clear();
    for (const c of [ann, bob]) await c.request('logic.join', { id: cab.id });
    game().t0 = st.kernel.now();
    await st.until(() => game().phase === 'on');
    for (const [c, n] of [[bob, points[1]], [ann, points[0]]]) if (n) game().point(st.room.players.get(c.me.id), n);
    end?.();
    const both = [await moment(ann, 'result'), await moment(bob, 'result')];
    game().endsAt = 0;
    await st.until(() => game().phase === 'idle');
    return both;
  }
  const [a, b] = await round([1, 4], () => game().judge('time'));
  assert.deepEqual([b.won, b.unit, b.value, b.goal, b.best, b.rank], [true, 'points', 4, 5, true, 1]);
  assert.deepEqual([a.won, a.unit, a.value, a.rank, a.of], [false, 'points', 1, 2, 2]);
  assert.equal(headline(b).sub, '4 of 5 points');
  await st.until(() => rows().length === 2);
  assert.deepEqual(rows(), [['Bob', 'points', 4], ['Ann', 'points', 1]]);
  assert.deepEqual([st.shown(cab).best.u, st.shown(cab).best.s], ['points', 4], 'the cabinet: to beat, 4 points');

  const [first, lost] = await round([5, 3]);
  assert.deepEqual([first.unit, first.rank, first.best, lost.unit, lost.value, lost.before, lost.best], ['time', 1, true, 'points', 3, 4, false]);
  await st.until(() => rows()[0][0] === 'Ann');
  assert.deepEqual(rows(), [['Ann', 'time', true], ['Bob', 'points', 4]]);

  const [again] = await round([4, 0], () => game().judge('alone', game().players.get(ann.me.id)));
  assert.deepEqual([again.won, again.unit, again.value, again.best, again.beforeUnit, again.before], [true, 'points', 4, false, 'time', first.value], 'the others left: no time that nobody can beat');
  assert.deepEqual(rows(), [['Ann', 'time', true], ['Bob', 'points', 4]]);
}));

test('times that an older server wrote down for a round with a goal do not stand above a true one', () => withStage(async st => {
  const { ann, kernel: k } = st, id = 'p_oldcabinet';
  k.scores.define(`logic:${id}`, { title: 'OLD', order: 'low', format: 'time' });
  k.scores.submit(`logic:${id}`, ann.me.id, 90000);
  const { createBest } = await import('../server/rules/best.js');
  const best = createBest({ ...k, store: { get: () => ({ unit: 'time', n: 0 }), set() {} }, scores: k.scores, users: k.users });
  const board = best.board(st.room, id, { title: 'OLD', kind: 'round', goal: 5 });
  assert.deepEqual([board, best.top(board)], [`logic:${id}.1`, []]);
  assert.equal(best.board(st.room, id, { title: 'OLD', kind: 'run', goal: 0 }), `logic:${id}`, 'a run keeps what it had');
}));

test('whoever joins looks to where the game begins, unless it is in view', () => {
  const me = { x: 0, y: 8, z: 0, yaw: 0, pitch: 0 }, thing = (type, x, z, data = {}) => ({ type, x, y: 8, z, data });
  const all = list => type => list.filter(p => p.type === type), near = thing('logic:pickup', 0, 10, { points: 1 }), bad = thing('logic:pickup', 0, 2, { points: -1 }), far = thing('logic:pickup', 0, -30, { points: 1 }), finish = thing('logic:finish', 5, 0);
  assert.equal(firstGoal(all([far, bad, near, finish]), me), near);
  assert.equal(firstGoal(all([near, thing('logic:checkpoint', 9, 9, { n: 2 }), thing('logic:checkpoint', 1, 9, { n: 1 })]), me).data.n, 1);
  assert.equal(firstGoal(all([finish]), me), finish);
  assert.equal(firstGoal(all([]), me), null);
  assert.equal(turnTo(me, far), null, 'straight ahead');
  assert.ok(Math.abs(Math.abs(turnTo(me, near).yaw) - Math.PI) < 1e-6, 'right behind');
  assert.equal(turnTo({ ...me, yaw: 3 }, near), null, 'the shorter way round');
  const left = turnTo(me, { x: -10, y: 8, z: 0 });
  assert.ok(Math.abs(left.yaw - Math.PI / 2) < 1e-6, 'a positive yaw turns left');
  assert.ok(turnTo({ ...me, pitch: -1.2 }, far).pitch > 1, 'and up from the ground at the feet');
});

test('a team pad that comes or goes: whoever plays without teams goes on so, whoever waits gets a side, and there is always a result', () => withStage(async st => {
  const { ann } = st, bob = await second(st, 66, 62);
  const cab = st.put('logic:game', 64, Y, 60, { data: { title: 'PADS', kind: 'round', seconds: 0, lobby: 0, goal: 1 } }), ended = st.put('logic:counter', 70, Y, 62, { data: { target: 9999 } });
  st.wire(cab, 'won', ended, 'add'); st.wire(cab, 'ended', ended, 'add');
  await st.walk(ann, 62, Y, 62);
  const game = () => st.room.data.logicHall.games.get(cab.id), teams = () => [ann, bob].map(c => st.room.players.get(c.me.id).data.logicGame?.team);
  const begin = async () => { ann.clear(); bob.clear(); for (const c of [ann, bob]) await c.request('logic.join', { id: cab.id }); };
  const on = async () => { game().t0 = st.kernel.now(); await st.until(() => game().phase === 'on'); };
  const score = async () => { game().point(st.room.players.get(ann.me.id), 1); const r = await moment(ann, 'result'); await moment(bob, 'result'); game().endsAt = 0; await st.until(() => game().phase === 'idle'); return r; };

  await begin(); await on();
  const pad = st.put('logic:team-pad', 80, Y, 80);
  await st.tick(2);
  const plain = await score();
  assert.deepEqual([plain.won, plain.teams, plain.winner, st.shown(ended).n], [true, undefined, null, 2], 'put down while it runs');

  st.room.props.remove(pad.id);
  await begin();
  const late = st.put('logic:team-pad', 80, Y, 80);
  await st.until(() => teams().join() === 'a,b', 1500, 'a side for both while they wait');
  await on();
  const match = await score();
  assert.deepEqual([match.won, match.teams, match.winner, st.shown(ended).n], [true, { a: 1, b: 0 }, 'Ember', 4], 'put down in the lobby');

  await begin();
  st.room.props.remove(late.id);
  await st.until(() => teams().every(t => t === null), 1500, 'no sides without a pad');
  await on();
  assert.equal((await score()).teams, undefined);
}));

test('whoever waits for the next round and walks off is not put into it; whoever waits beside the game is', () => withStage(async st => {
  const { ann } = st, bob = await second(st, 31, 98), cid = await second(st, 33, 98, 'Cid');
  const cab = st.put('logic:game', 30, Y, 96, { data: { title: 'NEXT', kind: 'round', seconds: 0, lobby: 0 } });
  st.put('logic:board', 30, Y, 40);
  await st.walk(ann, 30, Y, 98);
  await st.tick(2);
  const game = st.room.data.logicHall.games.get(cab.id);
  await ann.request('logic.join', { id: cab.id });
  game.t0 = st.kernel.now();
  await st.until(() => game.phase === 'on');
  for (const c of [bob, cid]) await c.request('logic.join', { id: cab.id });
  await st.walk(bob, 80, Y, 98); await st.walk(cid, 32, Y, 42);
  await st.tick(2);
  game.judge('stop');
  game.endsAt = 0;
  assert.equal((await moment(bob, 'left')).why, 'away');
  assert.deepEqual([...game.players.values()].map(P => P.name), ['Cid']);
}));

test('teams are balanced, pads change them, a hold point scores for the team', () => withStage(async st => {
  const { ann } = st, won = wins(st), bob = await second(st, 70, 50);
  const cab = st.put('logic:game', 60, Y, 60, { data: { title: 'HOLD', kind: 'round', goal: 2, lobby: 0, teams: true } });
  st.put('logic:hold', 50, Y, 50, { data: { radius: 2, every: 0.5 } });
  const pad = st.put('logic:team-pad', 56, Y, 56, { data: { team: 'b' } });
  await st.walk(ann, 60, Y, 56);
  await st.tick(3);
  await ann.request('logic.join', { id: cab.id });
  assert.equal(st.room.players.get(ann.me.id).data.logicGame.team, 'a');
  await run(ann, [56, 56]);
  await st.until(() => st.room.players.get(ann.me.id).data.logicGame.team === 'b', 2000, 'the pad');
  await bob.request('logic.join', { id: cab.id });
  assert.equal(st.room.players.get(bob.me.id).data.logicGame.team, 'a');
  await run(ann, [51, 51]);
  const result = await moment(ann, 'result', 9000);
  assert.deepEqual([result.won, result.team, result.teams.b, result.winner], [true, 'b', 2, 'Teal']);
  assert.equal((await moment(bob, 'result')).won, false);
  assert.deepEqual(won, [ann.me.id]);
  assert.ok(pad);
}));

test('together: all have to arrive; a lost life ends it for everybody', () => withStage(async st => {
  const { ann } = st, won = wins(st), bob = await second(st, 51, 54);
  const cab = st.put('logic:game', 60, Y, 60, { data: { title: 'HAND IN HAND', kind: 'together', lobby: 0 } });
  st.put('logic:finish', 50, Y, 50);
  await st.walk(ann, 49, Y, 54);
  await st.tick(3);
  for (const c of [ann, bob]) await c.request('logic.join', { id: cab.id });
  await moment(ann, 'go');
  await run(ann, [49, 48]);
  assert.equal((await moment(bob, 'home')).left, 1);
  assert.equal(won.length, 0, 'one is not all');
  await run(bob, [51, 48]);
  assert.equal((await moment(ann, 'result')).won, true);
  assert.deepEqual([...won].sort(), [ann.me.id, bob.me.id].sort());

  st.room.props.update(cab.id, { data: { lives: 1 } });
  st.room.data.logicHall.games.get(cab.id).endsAt = 0;
  await st.until(() => !stateOf(st, cab));
  ann.clear();
  await ann.request('logic.join', { id: cab.id });
  await moment(ann, 'go');
  const zone = st.put('logic:reset', ann.you.x, Y, ann.you.z, { data: { w: 3, h: 2, d: 3 } });
  const lost = await moment(ann, 'result');
  assert.deepEqual([lost.won, lost.why], [false, 'lives']);
  assert.equal(won.length, 2);
  assert.ok(zone);
}));

test('two cabinets, a cabinet that changes and one that is taken away', () => withStage(async st => {
  const { ann } = st;
  const a = st.put('logic:game', 40, Y, 60, { data: { title: 'A', kind: 'round', lobby: 30 } }), b = st.put('logic:game', 80, Y, 60, { data: { title: 'B', kind: 'round', lobby: 30 } });
  const spark = st.put('logic:pickup', 74, Y, 60);
  await st.walk(ann, 60, Y, 60);
  await st.tick(3);
  const hall = st.room.data.logicHall, me = st.room.players.get(ann.me.id);
  assert.equal(hall.gameOfPart(spark.id).id, b.id, 'the nearest one');
  await ann.request('logic.join', { id: a.id });
  await ann.request('logic.join', { id: b.id });
  assert.equal(me.data.logicGame.cabinet, b.id);
  await st.until(() => !stateOf(st, a) || stateOf(st, a).phase === 'idle');
  st.room.props.update(b.id, { data: { kind: 'together' } });
  assert.equal((await moment(ann, 'left', 3000)).why, 'other');
  assert.equal((await moment(ann, 'left', 3000)).why, 'changed');
  assert.equal(me.data.logicGame, null);
  await ann.request('logic.join', { id: b.id });
  st.room.props.remove(b.id);
  assert.equal((await moment(ann, 'left', 3000)).why, 'closed');
  assert.equal(me.data.logicGame, null);
  assert.equal(stateOf(st, b), undefined);
  await st.tick(3);
  assert.equal(hall.gameOfPart(spark.id).id, a.id, 'things go over to the next cabinet');
  await assert.rejects(ann.request('logic.join', { id: b.id }), /no longer there/);
}));

test('the best list survives a restart', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ql-rules-'));
  try {
    let cab, list, world;
    await withStage(async st => {
      cab = st.put('logic:game', 60, Y, 60, { data: { title: 'SPRINT', kind: 'run' } });
      st.put('logic:start', 50, Y, 58); st.put('logic:finish', 50, Y, 54);
      list = st.put('logic:board', 55, Y, 62);
      world = st.world.id;
      await st.walk(st.ann, 50, Y, 60);
      await sleep(300);
      await run(st.ann, [50, 52]);
      await moment(st.ann, 'result');
    }, { data: dir });
    await withStage(async st => {
      const room = await st.kernel.rooms.open(world);
      const { rows, title } = await st.until(() => room.state.get(`logic.s.${list.id}`));
      assert.equal(title, 'SPRINT');
      assert.deepEqual(rows.map(r => r.name), ['Ann']);
      assert.ok(rows[0].s > 300 && rows[0].s < 2000);
    }, { data: dir });
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('Street Sprint is a complete course', () => {
  const reg = new Registries();
  blocks(reg); core(reg); logic(reg);
  const { props, size, cells } = createPlan(race, reg), of = type => props.filter(p => p.type === type);
  for (const type of ['logic:game', 'logic:start', 'logic:finish', 'logic:board']) assert.equal(of(type).length, 1, type);
  const order = of('logic:checkpoint').map(p => p.data.n).sort((a, b) => a - b);
  assert.ok(order.length >= 5);
  assert.deepEqual(order, order.map((_, i) => i + 1));
  const [w, h] = size, solid = new Map();
  for (let i = 0; i < cells.length; i += 4) if (cells[i + 3]) solid.set(`${cells[i]},${cells[i + 1]},${cells[i + 2]}`, cells[i + 3]);
  for (const p of [...of('logic:checkpoint'), ...of('logic:start'), ...of('logic:finish')]) {
    assert.ok(solid.has(`${Math.floor(p.x)},${Math.ceil(p.y) - 1},${Math.floor(p.z)}`), `${p.type} ${p.data.n ?? ''} stands on something`);
    for (const up of [0, 1]) assert.ok(!solid.has(`${Math.floor(p.x)},${Math.round(p.y) + up},${Math.floor(p.z)}`), `${p.type} ${p.data.n ?? ''} is free`);
  }
  assert.ok(w <= 60 && h <= 24);
});

test('whoever only looks on reads whose result stands on the ticket', () => {
  const table = [{ name: 'Bob', points: 4 }, { name: 'Cy', points: 4 }, { name: 'Ann', points: 1 }];
  assert.deepEqual(leads({ mode: 'round', table }), ['Bob', 'Cy'], 'nobody won: those with the most points');
  assert.deepEqual(leads({ mode: 'round', names: ['Ann'], table }), ['Ann'], 'the winner, however few points');
  assert.deepEqual(leads({ mode: 'round', table: [{ name: 'Bob', points: 0 }] }), [], 'no points, no name');
  assert.deepEqual(leads({ mode: 'round', teams: { a: 1, b: 2 }, names: ['Ann'], table }), [], 'two teams have their own line');
});
