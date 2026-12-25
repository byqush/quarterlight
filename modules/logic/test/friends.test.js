// Three or four friends in one world: everybody is asked, everybody is told, and a lamp that both sides want does not stand still.
import test from 'node:test';
import assert from 'node:assert/strict';
import { stage } from './stage.js';

const Y = 8;
const stateOf = (st, cabinet) => st.room.state.get(`logic.game.${cabinet.id}`);
async function withStage(fn, opts) { const st = await stage(opts); try { await fn(st); } finally { await st.stop(); } }
async function guest(st, name, x, z) {
  const c = await st.s.client({ name });
  await c.enter(st.world.slug);
  await st.walk(c, x, Y, z);
  return c;
}
const card = c => c.next('logic.ring', d => !d.off, 2000), quiet = (c, what) => assert.rejects(c.next('logic.ring', d => !d.off, 400), what);

test('with up to five people in a world everybody is asked, wherever they stand, and comes from there; with six only who is near', () => withStage(async st => {
  const { ann } = st, bob = await guest(st, 'Bob', 100, 100), others = [];
  for (const [i, name] of ['Cid', 'Dan', 'Eve'].entries()) others.push(await guest(st, name, 20 + i * 3, 20));
  const cab = st.put('logic:game', 60, Y, 60, { data: { title: 'STRAY', kind: 'round', lobby: 1 } }), run = st.put('logic:game', 62, Y, 90, { data: { title: 'SPRINT', kind: 'run' } });
  await st.walk(ann, 60, Y, 62);
  await st.tick(3);
  await ann.request('logic.join', { id: cab.id });
  for (const c of [bob, ...others]) assert.equal((await card(c)).by, 'Ann');
  await st.until(() => stateOf(st, cab)?.asked?.length, 2000, 'the card to say whom it waits for');
  await st.walk(others[0], 60, Y, 82);                             // not far, but behind walls perhaps
  for (const c of [bob, others[0]]) {
    await c.request('logic.join', { id: cab.id });
    const b = st.room.players.get(c.me.id);
    assert.ok(Math.hypot(b.x - cab.x, b.z - cab.z) < 4, 'brought to the cabinet');
  }
  await st.until(() => stateOf(st, cab).players.length === 3, 2000, 'all three in the round');
  for (const c of [ann, bob, others[0]]) await c.request('logic.quit', {});
  await st.until(() => !stateOf(st, cab));

  await st.walk(bob, 100, Y, 100);
  const fay = await guest(st, 'Fay', 64, 60);
  for (const c of [bob, ...others]) c.clear();
  await st.walk(ann, 60, Y, 62);
  await ann.request('logic.join', { id: cab.id });
  await card(fay);
  await quiet(bob, 'six are a crowd: who is far away is left alone');
  await assert.rejects(bob.request('logic.join', { id: cab.id }), /Go to the cabinet/);
  assert.ok(run);
}));

test('whoever says "not now" at the other end of a small world is not called over for every round, and is asked again when they come near', () => withStage(async st => {
  const { ann } = st, bob = await guest(st, 'Bob', 100, 100), cab = st.put('logic:game', 60, Y, 60, { data: { title: 'STRAY', kind: 'round', lobby: 1 } });
  await st.walk(ann, 60, Y, 62);
  await st.tick(3);
  const { rests } = st.room.data.logicHall, begin = () => ann.request('logic.join', { id: cab.id }), stop = async () => { await ann.request('logic.quit', {}); await st.until(() => !stateOf(st, cab)); bob.clear(); };
  const later = ms => { for (const r of rests.values()) { r.until -= ms; r.far -= ms; } };
  await begin(); await card(bob);
  await bob.request('logic.decline', { id: cab.id });
  await stop();
  later(61000);
  await begin(); await quiet(bob, 'a minute later he still builds over there');
  await stop();
  await st.walk(bob, 64, Y, 62);
  await begin(); await card(bob);
  await bob.request('logic.decline', { id: cab.id });
  await stop();
  await st.walk(bob, 100, Y, 100);
  later(301000);
  await begin(); await card(bob);
}));

test('Hold the Lamp: the side with more people scores, equal sides are thrown out of the light, and nobody scores for nobody', { timeout: 60000 }, () => withStage(async st => {
  const { ann } = st, bob = await guest(st, 'Bob', 64, 62), cid = await guest(st, 'Cid', 66, 62);
  const cab = st.put('logic:game', 60, Y, 60, { data: { title: 'LIGHT', kind: 'round', teams: true, lobby: 0 } }), lamp = st.put('logic:hold', 50, Y, 50, { data: { radius: 2.5, every: 0.5 } });
  await st.walk(ann, 60, Y, 62);
  await st.tick(3);
  for (const c of [ann, bob, cid]) await c.request('logic.join', { id: cab.id });
  await st.until(() => stateOf(st, cab)?.phase === 'on', 8000, 'the round');
  const { players } = st.room.data.logicHall.games.get(cab.id), team = c => players.get(c.me.id).team, sum = () => ({ ...st.room.data.logicHall.games.get(cab.id).total });
  assert.deepEqual([team(ann), team(bob), team(cid)], ['a', 'b', 'a'], 'two against one');
  await st.tick(12);
  assert.deepEqual([st.shown(lamp).on, st.shown(lamp).fight, sum().all], [undefined, undefined, 0], 'nobody stands there');

  await st.walk(bob, 50.8, Y, 50); await st.walk(ann, 49, Y, 50); await st.walk(cid, 50, Y, 51.2);
  const before = sum();
  await st.until(() => sum().a >= before.a + 2, 5000, 'two against one to score');
  assert.equal(st.shown(lamp).team, 'a');
  assert.equal(st.shown(lamp).fight, undefined);

  await st.walk(cid, 66, Y, 62);
  await st.until(() => st.shown(lamp).fight === true, 2000, 'one against one to be contested');
  await st.until(() => stateOf(st, cab).contested === true, 2000, 'the panel to say why nobody scores');
  const even = sum();
  await st.tick(14);
  assert.deepEqual(sum(), even, 'nobody scores');
  for (const c of [ann, bob, cid]) c.clear();
  st.engine.node(lamp).hold.even -= 5000;                          // five seconds later
  const [a, b] = [await ann.next('you.impulse', () => true, 2000), await bob.next('you.impulse', () => true, 2000)];
  assert.ok(a.x < -5 && b.x > 5 && a.y > 3 && b.y > 3, `outwards, each their own way: ${JSON.stringify([a, b])}`);
  await assert.rejects(cid.next('you.impulse', () => true, 200), 'whoever stands outside stays there');
  assert.equal(st.shown(lamp).out, 1);
  await assert.rejects(ann.next('you.impulse', () => true, 600), 'and then there are five seconds again');

  // the one whose team has the light alone goes on scoring
  await st.walk(bob, 66, Y, 62);
  await st.until(() => sum().a > even.a, 3000, 'the one who is left to score');
  await st.until(() => !stateOf(st, cab).contested, 2000, 'the panel to be quiet again');
  assert.equal(st.shown(lamp).fight, undefined);
}));

test('without teams everybody is a side of their own', { timeout: 60000 }, () => withStage(async st => {
  const { ann } = st, bob = await guest(st, 'Bob', 64, 62), cab = st.put('logic:game', 60, Y, 60, { data: { title: 'LIGHT', kind: 'round', lobby: 0 } }), lamp = st.put('logic:hold', 50, Y, 50, { data: { radius: 2.5, every: 0.5 } });
  await st.walk(ann, 60, Y, 62);
  await st.tick(3);
  for (const c of [ann, bob]) await c.request('logic.join', { id: cab.id });
  await st.until(() => stateOf(st, cab)?.phase === 'on', 8000, 'the round');
  await st.walk(ann, 49, Y, 50);
  await st.until(() => st.shown(lamp).by === ann.me.id, 2000, 'Ann to hold it');
  await st.walk(bob, 51, Y, 50);
  await st.until(() => st.shown(lamp).fight === true, 2000, 'both to be in the light');
  assert.equal(st.shown(lamp).by, undefined);
}));

test('whoever is in the world reads who has put down which game, once, and whoever did it does not', () => withStage(async st => {
  const { ann } = st, bob = await guest(st, 'Bob', 100, 20), cid = await guest(st, 'Cid', 64, 62);
  await st.walk(ann, 60, Y, 64);
  for (const c of [ann, bob]) c.clear();
  // Cid stands where a wall of the sprint will be
  const full = await ann.request('logic.kit', { kit: 'race', at: [48, Y - 1, 58], rot: 0 }), cells = [];
  assert.equal(st.room.props.get(full.cabinet).type, 'logic:game');
  assert.equal((await bob.next('notice', () => true, 2000)).text, 'Ann has put down a game: Street Sprint.');
  await assert.rejects(ann.next('notice', () => true, 300));
  for (let x = 30; x < 70; x++) for (let z = 20; z < 58; z++) if (st.room.voxels.get(x, Y, z) && st.room.voxels.get(x, Y + 1, z)) cells.push([x, z]);
  await ann.request('logic.unkit', {});
  await st.walk(cid, cells[0][0] + 0.5, Y, cells[0][1] + 0.5);
  cid.clear();
  await ann.request('logic.kit', { kit: 'race', at: [48, Y - 1, 58], rot: 0 });
  assert.equal((await cid.next('notice', () => true, 2000)).text, 'Ann has put down a game where you stood: Street Sprint.');
  await assert.rejects(cid.next('notice', () => true, 300), 'one message, not two');
}));
