// Where the parts meet: signals from other modules, points that leave the cabinet as wires, latecomers, whole games put down and taken back.
import test from 'node:test';
import assert from 'node:assert/strict';
import { KITS } from '../shared/kits/index.js';
import { stage } from './stage.js';

const Y = 8;
async function withStage(fn) { const st = await stage(); try { await fn(st); } finally { await st.stop(); } }
const stateOf = (st, cabinet) => st.room.state.get(`logic.game.${cabinet.id}`);

test('feed: a pulse without a value, a level and a number with one', () => withStage(async st => {
  const { feed } = st.kernel.use('logic');
  const memory = st.put('logic:memory', 50, Y, 50), lamp = st.put('logic:lamp', 54, Y, 50), counter = st.put('logic:counter', 58, Y, 50, { data: { target: 9 } });
  await st.tick(3);
  feed(st.room, memory.id, 'flip');
  await st.until(() => st.shown(memory).on === true, 1500, 'the memory to turn');
  feed(st.room, memory.id, 'flip', 0);
  await st.tick(4);
  assert.equal(st.shown(memory).on, true, 'nothing is not a pulse');
  feed(st.room, lamp.id, 'light', true);
  await st.until(() => st.shown(lamp).on === true, 1500, 'the lamp to be lit');
  feed(st.room, lamp.id, 'light', false);
  await st.until(() => !st.shown(lamp).on, 1500, 'the lamp to go out');
  feed(st.room, counter.id, 'add'); await st.tick(2); feed(st.room, counter.id, 'add');
  await st.until(() => st.shown(counter).n === 2, 1500, 'the counter to count two');
}));

test('the points of both teams leave the cabinet as numbers', () => withStage(async st => {
  const { ann } = st, bob = await st.s.client({ name: 'Bob' });
  await bob.enter(st.world.slug);
  await st.walk(bob, 90, Y, 90);
  const cab = st.put('logic:game', 60, Y, 60, { data: { title: 'LIGHT', kind: 'round', teams: true, lobby: 0, goal: 50 } });
  st.put('logic:hold', 50, Y, 50, { data: { radius: 2, every: 0.5 } });
  const walls = [['ember', 40], ['teal', 44]].map(([port, x]) => { const wall = st.put('logic:screen', x, Y, 40); st.wire(cab, port, wall, 'show'); return wall; });
  await st.tick(3);
  for (const c of [ann, bob]) { await st.walk(c, 60, Y, 62); await c.request('logic.join', { id: cab.id }); }
  await st.until(() => stateOf(st, cab)?.phase === 'on', 8000, 'the game');
  const team = stateOf(st, cab).players.find(p => p.id === ann.me.id).team, mine = team === 'a' ? 0 : 1;
  await st.walk(ann, 50, Y, 50);
  await st.until(() => st.shown(walls[mine]).v >= 2, 6000, 'two points on the wall');
  assert.equal(st.shown(walls[1 - mine]).v || 0, 0);
}));

test('who comes late to a game for all still plays along', () => withStage(async st => {
  const { ann } = st, bob = await st.s.client({ name: 'Bob' });
  await bob.enter(st.world.slug);
  await st.walk(bob, 80, Y, 80);
  const cab = st.put('logic:game', 60, Y, 60, { data: { title: 'HAND IN HAND', kind: 'together', lobby: 0 } });
  st.put('logic:finish', 50, Y, 40);
  await st.walk(ann, 60, Y, 62);
  await ann.request('logic.join', { id: cab.id });
  await st.until(() => stateOf(st, cab)?.phase === 'on', 8000, 'the game');
  await st.walk(bob, 61, Y, 62);
  await bob.request('logic.join', { id: cab.id });
  await st.until(() => stateOf(st, cab).players.length === 2, 1500, 'both in the list');
  assert.deepEqual(stateOf(st, cab).players.map(p => p.state), ['run', 'run']);
}));

test('a whole game is put down and taken back, block for block, and is nobody\'s first block', () => withStage(async st => {
  const { ann } = st, hands = [];
  st.kernel.bus.on('edit', e => hands.push(e.userId));
  await st.walk(ann, 64, Y, 100);
  const old = st.put('logic:button', 64.5, Y, 50.5), count = st.room.props.all().length, before = st.room.voxels.get(64, 7, 50);
  for (const kit of KITS) {
    const t = performance.now(), done = await ann.request('logic.kit', { kit: kit.id, at: [64, Y - 1, 60], rot: 0 });
    console.log(`  ${kit.title}: put down in ${(performance.now() - t).toFixed(0)} ms, ${done.props.length} things`);
    await st.tick(3);
    assert.equal((await ann.request('logic.unkit', {})).name, kit.title);
    await st.tick(2);
    assert.equal(st.room.props.all().length, count, kit.id);
    assert.ok(st.room.props.get(old.id), 'what stood in the way is back');
    assert.equal(st.room.voxels.get(64, 7, 50), before);
    assert.equal(st.graph.wires.size, 0);
  }
  assert.ok(hands.length && hands.every(id => !id));
  await assert.rejects(ann.request('logic.unkit', {}), /nothing to take back/);
}));
