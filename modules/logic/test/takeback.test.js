// Taking a ready-made game back among friends: only what the game itself wrote and nobody has changed since goes, in whatever order games go,
// and nobody is left inside a wall by one that comes or goes.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createKits, gone } from '../client/kits.js';
import { createPlan, placePlan } from '../shared/kit.js';
import { kitById } from '../shared/kits/index.js';
import { stage } from './stage.js';

const Y = 8, BOX = [[0, 0, 0], [128, 48, 128]];
async function withStage(fn, opts = {}) { const st = await stage({ rules: { build: 'everyone' }, ...opts }); try { await fn(st); } finally { await st.stop(); } }
/** Every block of the studio, to compare two moments. */
function picture({ room: { voxels } }) {
  const [a, b] = BOX, out = new Uint16Array((b[0] - a[0]) * (b[1] - a[1]) * (b[2] - a[2]));
  let i = 0;
  for (let y = a[1]; y < b[1]; y++) for (let z = a[2]; z < b[2]; z++) for (let x = a[0]; x < b[0]; x++) out[i++] = voxels.get(x, y, z);
  return out;
}
const differ = (a, b) => a.reduce((n, cell, i) => n + (cell === b[i] ? 0 : 1), 0);
const unkit = async c => { const { id, ...said } = await c.request('logic.unkit', {}); return said; };
const there = (st, ids) => ids.filter(id => st.room.props.get(id)).length;
async function guest(st, name, x, z) { const c = await st.s.client({ name }); await c.enter(st.world.slug); await st.walk(c, x, Y, z); return c; }
/** The cells of a kit in the world: [x, y, z, cell]. */
function cellsOf(st, kit, at) { const { cells } = placePlan(createPlan(kitById(kit), st.kernel.reg), at, 0), out = []; for (let i = 0; i < cells.length; i += 4) out.push(cells.slice(i, i + 4)); return out; }

test('what friends have built into a game since stays, and it is said how much', () => withStage(async st => {
  const { ann } = st, brick = st.kernel.reg.blocks.get('core:brick-red').num, at = [64, Y - 1, 60], bench = st.put('core:bench', 64, Y, 40);
  await st.walk(ann, 80, Y, 70);
  const ground = picture(st), all = cellsOf(st, 'together', at);
  const old = new Map(all.map(c => [c, st.room.voxels.get(c[0], c[1], c[2])]));
  await ann.request('logic.kit', { kit: 'together', at, rot: 0 });
  const walls = all.filter(c => c[3] && c[3] !== old.get(c)).slice(0, 60), air = all.filter(c => !c[3] && !old.get(c)).slice(-20), mine = [...walls, ...air];
  st.room.edit(mine.flatMap(([x, y, z]) => [x, y, z, brick]));
  assert.deepEqual(await unkit(ann), { name: 'Hand in Hand', kept: 80, over: 0, things: 0 });
  assert.ok(mine.every(([x, y, z]) => st.room.voxels.get(x, y, z) === brick), 'every brick is still there');
  assert.equal(differ(ground, picture(st)), 80, 'and nothing else is left of the game');
  assert.ok(st.room.props.get(bench.id));
}));

test('two games over each other go in either order, and the ground is whole again', () => withStage(async st => {
  const { ann } = st, bob = await guest(st, 'Bob', 62, 64), kit = 'parkour', low = [40, Y - 1, 113], high = [50, Y - 1, 113];
  await st.walk(ann, 60, Y, 64);
  const ground = picture(st), bench = st.put('core:bench', 40, Y, 90);
  // Ann first, although Bob's lies over hers
  const a = await ann.request('logic.kit', { kit, at: low, rot: 0 }), b = await bob.request('logic.kit', { kit, at: high, rot: 0 });
  assert.deepEqual(await unkit(ann), { name: 'Over the Roofs', kept: 0, over: 1, things: 0 });
  assert.equal(there(st, b.props), b.props.length, 'all machines of Bob');
  assert.equal(cellsOf(st, kit, high).filter(([x, y, z, cell]) => st.room.voxels.get(x, y, z) !== cell).length, 0, 'and all his blocks');
  assert.deepEqual(await unkit(bob), { name: 'Over the Roofs', kept: 0, over: 0, things: 0 });
  assert.equal(there(st, a.props), 0, 'the game of Ann does not come back');
  assert.equal(differ(ground, picture(st)), 0);
  assert.ok(st.room.props.get(bench.id), 'what made room for both is back');
  // one person, two games: the last one first, and then the one before it
  await ann.request('logic.kit', { kit, at: low, rot: 0 });
  await ann.request('logic.kit', { kit: 'hold', at: high, rot: 0 });
  assert.equal((await ann.request('logic.unkit', {})).name, 'Hold the Lamp');
  assert.equal((await ann.request('logic.lastkit', {})).name, 'Over the Roofs');
  await ann.request('logic.unkit', {});
  assert.equal(differ(ground, picture(st)), 0);
  assert.equal((await ann.request('logic.lastkit', {})).name, null);
}));

test('nobody is left inside a wall by a game that comes or goes', () => withStage(async st => {
  const { ann } = st, at = [48, Y - 1, 58], full = new Set(cellsOf(st, 'race', at).filter(c => c[3]).map(c => `${c[0]},${c[1]},${c[2]}`));
  // a place where a house will stand, and a hill for the way back
  let spot = null;
  for (let x = 30; x < 66 && !spot; x++) for (let z = 26; z < 56 && !spot; z++) if ([0, 1, 2].every(y => [-1, 0, 1].every(dx => [-1, 0, 1].every(dz => full.has(`${x + dx},${Y + y},${z + dz}`))))) spot = [x, z];
  assert.ok(spot, 'Street Sprint has a solid house');
  const bob = await guest(st, 'Bob', spot[0] + 0.5, spot[1] + 0.5), body = st.room.players.get(bob.me.id), free = () => st.room.space.fits(body.x, body.y + 0.02, body.z);
  await st.walk(ann, 64, Y, 62);
  const watcher = await guest(st, 'Cid', 90, 90), other = st.room.players.get(watcher.me.id), { warp } = other;
  await ann.request('logic.kit', { kit: 'race', at, rot: 0 });
  assert.ok(free() && body.y > Y + 2, 'Bob stands on the roof');
  assert.match((await bob.next('notice')).text, /^Ann has put down a game where you stood: Street Sprint/);
  assert.equal(other.warp, warp, 'whoever stands beside it is left alone');
  await ann.request('logic.unkit', {});

  const stone = st.kernel.reg.blocks.get('core:stone').num, hill = [];
  for (let x = 30; x < 66; x++) for (let z = 26; z < 56; z++) for (let y = Y; y < Y + 4; y++) hill.push(x, y, z, stone);
  st.room.edit(hill);
  await ann.request('logic.kit', { kit: 'race', at, rot: 0 });
  const [ax, , az] = cellsOf(st, 'race', at).find(([x, y, z, cell]) => y === Y && !cell && x > 32 && x < 63 && z > 28 && z < 53 && st.room.space.fits(x + 0.5, Y + 0.05, z + 0.5));
  await st.walk(bob, ax + 0.5, Y + 0.05, az + 0.5);
  assert.ok(free());
  await ann.request('logic.unkit', {});
  assert.ok(free() && body.y >= Y + 4, 'and on the hill when that comes back');
}));

test('a machine that a friend has set or moved stays, one with only a wire of theirs does not', () => withStage(async st => {
  const { ann } = st, bob = await guest(st, 'Bob', 62, 64), before = st.room.props.all().length;
  await st.walk(ann, 64, Y, 62);
  const { props } = await ann.request('logic.kit', { kit: 'race', at: [48, Y - 1, 58], rot: 0 }), of = type => props.map(id => st.room.props.get(id)).filter(p => p.type === type);
  const [cabinet] = of('logic:game'), [moved, mine, wired] = of('logic:checkpoint'), set = (c, prop, patch) => c.request('prop.update', { id: prop.id, patch });
  await set(ann, cabinet, { data: { title: 'ANN CUP' } });
  await set(bob, cabinet, { data: { title: 'BOB CUP' } });
  await set(bob, moved, { x: moved.x + 1 });
  await set(ann, mine, { x: mine.x + 1 });
  const lamp = st.put('logic:lamp', wired.x, Y, wired.z);
  await set(bob, wired, { data: { wires: [...wired.data.wires, { o: 'reached', to: lamp.id, i: 'light', at: [0, 0, 0] }] } });
  const { name, things } = await ann.request('logic.unkit', {});
  assert.deepEqual([name, things, there(st, props)], ['Street Sprint', 2, 2]);
  assert.equal(st.room.props.get(cabinet.id).data.title, 'BOB CUP');
  assert.ok(st.room.props.get(moved.id) && st.room.props.get(lamp.id));
  assert.equal(st.room.props.all().length, before + 3);
}));

test('whoever stands in another copy of the world is let out as well', () => withStage(async st => {
  const { ann } = st, at = [48, Y - 1, 58], bob = await st.s.client({ name: 'Bob' }), two = await st.kernel.rooms.open(st.world.id, { instance: 'second', keep: true });
  await st.walk(ann, 64, Y, 62);
  const full = new Set(cellsOf(st, 'race', at).filter(c => c[3]).map(c => c.slice(0, 3).join())), [x, , z] = cellsOf(st, 'race', at).find(([cx, cy, cz, cell]) => cell && cy === Y && full.has(`${cx},${Y + 1},${cz}`));
  await bob.request('travel', { world: st.world.id, instance: 'second' });
  const body = await st.until(() => two.players.get(bob.me.id), 5000, 'Bob in the second copy');
  body.teleport(x + 0.5, Y, z + 0.5);
  await st.tick(2);
  await ann.request('logic.kit', { kit: 'race', at, rot: 0 });
  assert.ok(two.voxels.get(x, Y, z), 'the same blocks stand there');
  assert.ok(two.space.fits(body.x, body.y + 0.02, body.z), 'and Bob is not inside them');
}));

test('a game is taken back by its own name, whatever was put down after it, and one nobody remembers says so', () => withStage(async st => {
  const { ann } = st;
  await st.walk(ann, 60, Y, 64);
  const put = (kit, x) => ann.request('logic.kit', { kit, at: [x, Y - 1, 100], rot: 0 }), a = await put('hold', 34), b = await put('hunt', 80);
  assert.notEqual(a.id, b.id);
  const d = await ann.request('logic.unkit', { id: a.id });
  assert.deepEqual([d.id, d.name, there(st, a.props), there(st, b.props)], [a.id, 'Hold the Lamp', 0, b.props.length]);
  assert.deepEqual(await ann.request('logic.unkit', { id: a.id }), { name: null });
  assert.equal((await ann.request('logic.lastkit', {})).name, 'Stray Sparks');
}));

test('no game is put over the marquee, nor over the point where people arrive', () => withStage(async st => {
  const { ann } = st, slot = st.put('worlds:slot', 40, Y, 90), before = st.room.props.all().length;
  await st.walk(ann, 60, Y, 90);
  const put = at => ann.request('logic.kit', { kit: 'hunt', at, rot: 0 });
  await assert.rejects(put([40, Y - 1, 100]), /^Error: The marquee is in the way\. Put the game down a few steps to one side\.$/);
  await assert.rejects(put([64, Y - 1, 70]), /People arrive exactly there/);
  assert.equal(st.room.props.all().length, before, 'nothing was cleared away');
  await put([90, Y - 1, 100]);
  assert.ok(st.room.props.get(slot.id));
}, { only: ['core', 'logic', 'worlds', 'accounts'] }));

test('put down in the browser, a game is one step of the build mode, and gone from there when the panel takes it back', async () => {
  let way = null, job = null, next = 1, gives = null;
  const steps = [], sent = [], toasts = [], none = () => {};
  const app = {
    bus: { on: none, emit: none }, audio: { play: none }, fx: { burst: none }, input: { device: 'mouse' }, reg: null, ui: { h: () => ({ isConnected: false, remove: none }), anyOpen: () => false, banner: () => none, toast: t => toasts.push(t) },
    net: { request: async (kind, d) => { sent.push([kind, d]); return kind === 'logic.kit' ? { id: `g${next++}`, name: 'Hold the Lamp', cleared: 0, what: [] } : gives ?? { id: d.id ?? `g${next - 1}`, name: 'Hold the Lamp', kept: 0, over: 0, things: 0 }; } },
    tryUse: name => (name === 'build' ? { ways: (kind, w) => { way = w; return { push: (label, data) => steps.push([label, data]), drop: fits => { const i = steps.findIndex(([, d]) => fits(d)); if (i >= 0) steps.splice(i, 1); } }; } } : null),
  };
  const starts = [], kits = createKits({ ...app, reg: { blocks: { get: () => ({ num: 1 }) }, props: { has: () => true, get: () => ({ size: [1, 1, 1] }) }, kind: () => ({ get: () => ({ outs: { some: () => true }, ins: { some: () => true } }) }) } }, { start: d => { job = d; } }, fn => starts.push(fn));
  for (const fn of starts) fn();
  kits.carry('hold');
  const at = { hit: { point: [10.5, 8, 10.5], normal: [0, 1, 0] }, rot: 1 };
  await job.commit(at); await job.commit(at);
  assert.deepEqual(steps.map(([label, d]) => [label, d.id, d.kit, d.rot]), [['Hold the Lamp', 'g1', 'hold', 1], ['Hold the Lamp', 'g2', 'hold', 1]]);
  await kits.undo();
  assert.deepEqual(steps.map(([, d]) => d.id), ['g1']);
  const [, game] = steps[0];
  assert.equal(await way.back(game), true);
  assert.deepEqual(sent.at(-1), ['logic.unkit', { id: 'g1' }]);
  await way.forth(game);
  assert.deepEqual([sent.at(-1), game.id], [['logic.kit', { kit: 'hold', at: [10, 7, 10], rot: 1 }], 'g3'], 'brought back to the same place, under a new name');
  gives = { name: null };
  assert.equal(await way.back(game), false);
  assert.match(toasts.at(-1), /^Hold the Lamp can no longer be taken back as a whole/);
});

test('the words afterwards are true', () => {
  assert.equal(gone('Street Sprint'), 'Street Sprint is gone again. The ground is as it was.');
  assert.equal(gone('Street Sprint', 1), 'Street Sprint is gone again. One block that was changed since stays as it is.');
  assert.equal(gone('Street Sprint', 1200, 1), 'Street Sprint is gone again. 1,200 blocks that were changed since stay as they are. The game that was put over it stays.');
  assert.equal(gone('Street Sprint', 0, 0, 2), 'Street Sprint is gone again. 2 machines that a friend has changed stay.');
});
