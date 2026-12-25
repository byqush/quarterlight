// The Unfinished World: the rule of the coin, three ways over every gap, who may build where, and that everything is still there afterwards. Owner: W13.4.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import blocks from '../../../shared/blocks.js';
import { AIR, SHAPE, makeCell } from '../../../shared/cells.js';
import { Registries } from '../../../shared/registry.js';
import { buildBlockInfo } from '../../../shared/voxel.js';
import { WorldBuilder } from '../../../server/kernel/builder.js';
import core from '../../core/shared/index.js';
import hunt from '../shared/index.js';
import { MSG, SLUG } from '../shared/ids.js';
import { PROPS, STATE, THING } from '../shared/defs/craft.js';
import { AWARD_MS } from '../server/craft.js';
import { SOLUTION } from '../server/craft/answer.js';
import { MOST_BLOCKS, pack, unpack } from '../server/craft/keep.js';
import { DIRS, EAST, GAPS, HOME, LAMPS, NORTH, WAY, WEST, codeOf, gapAt, gapOver, wayAt } from '../server/craft/plan.js';
import { roll } from '../server/craft/roll.js';
import { BEYOND, sentence } from '../server/craft/say.js';
import { RUNGS, unfinished } from '../server/craft/world.js';
import { endOf, poseAt } from '../client/craft/coin.js';
import { createFall } from '../client/craft/fall.js';
import { litBySpot } from '../client/craft/paint.js';
import { server, sleep } from '../../../tools/testkit.mjs';

const WOOD = makeCell(162), BRICK = makeCell(60);
const slab = (flip = 0) => makeCell(162, SHAPE.SLAB, 0, flip);

// ── the rule, on small grids ──────────────────────────────────────────────
/** rows of 'x,y,z' that are solid, or a Map with codes. */
const grid = list => { const m = list instanceof Map ? list : new Map(list.map(k => [k, 3])); return (x, y, z) => m.get(`${x},${y},${z}`) ?? 0; };
const floor = (x0, x1, y, z) => Array.from({ length: x1 - x0 + 1 }, (_, i) => `${x0 + i},${y},${z}`);
const last = r => r.path.at(-1).slice(0, 3);

test('it rolls on, falls three blocks and no more', () => {
  const three = roll(grid([...floor(0, 3, 9, 0), ...floor(4, 6, 6, 0)]), [0, 10, 0], EAST);
  assert.deepEqual(last(three), [6, 7, 0]);
  assert.equal(three.end, 'lost'); assert.equal(three.why, 'nothing'); assert.deepEqual(three.at, [7, 7, 0]);
  const four = roll(grid([...floor(0, 3, 9, 0), ...floor(4, 6, 5, 0)]), [0, 10, 0], EAST);
  assert.deepEqual(four.at, [4, 10, 0]); assert.equal(four.under, '4,5,0');
});

test('it climbs half a block, never a whole one, and not two halves in a row', () => {
  const half = new Map(floor(0, 9, 9, 0).map(k => [k, 3]));
  half.set('3,10,0', 1);
  assert.equal(roll(grid(half), [0, 10, 0], EAST).at[0], 10, 'over the slab');
  half.set('4,10,0', 3);
  assert.notEqual(roll(grid(half), [0, 10, 0], EAST).at[0], 10, 'a slab before a block is no stair');
  assert.equal(roll(grid([...floor(0, 9, 9, 0), '3,10,0', '2,10,1', '2,10,-1']), [0, 10, 0], EAST).why, 'shut');
  const dip = new Map([...floor(0, 2, 9, 0), ...floor(5, 8, 9, 0)].map(k => [k, 3]));
  dip.set('3,9,0', 1); dip.set('4,9,0', 1);
  assert.equal(roll(grid(dip), [0, 10, 0], EAST).at[0], 9, 'through a dip of half a block');
  const ramp = new Map(floor(0, 9, 9, 0).map(k => [k, 3]));
  ramp.set('3,10,0', 4 + EAST);
  assert.equal(roll(grid(ramp), [0, 10, 0], EAST).at[0], 10, 'a ramp that rises its way is half a block');
  ramp.set('3,10,0', 4 + WEST);
  assert.notEqual(roll(grid(ramp), [0, 10, 0], EAST).at[0], 10, 'the back of a ramp is a wall');
});

test('blocked it turns: to a floor, to the lower side, else to the left', () => {
  const wall = ['3,10,0'], way = floor(0, 2, 9, 0);
  assert.deepEqual(roll(grid([...way, ...wall, '2,9,1', '2,9,-1']), [0, 10, 0], EAST).path[3].slice(0, 3), [2, 10, -1], 'left of east is north');
  assert.deepEqual(roll(grid([...way, ...wall, '2,8,1', '2,9,-1']), [0, 10, 0], EAST).path[3].slice(0, 3), [2, 9, 1], 'the lower side');
  assert.deepEqual(roll(grid([...way, ...wall, '2,9,1']), [0, 10, 0], EAST).path[3].slice(0, 3), [2, 10, 1], 'the side with a floor');
  const ring = [];
  for (let x = 0; x < 4; x++) for (let z = 0; z < 4; z++) ring.push(`${x},9,${z}`);
  for (let i = 0; i < 4; i++) ring.push(`${i},10,-1`, `${i},10,4`, `-1,10,${i}`, `4,10,${i}`);
  const round = roll(grid(ring), [0, 10, 0], EAST);
  assert.equal(round.why, 'round'); assert.ok(round.path.length < 20);
  assert.equal(roll(() => false, [0, 10, 0], EAST).end, 'lost');
  assert.equal(roll((x, y) => y === 9, [0, 10, 0], EAST).path.length, 401, 'on an endless floor it gives up');
});

test('the same blocks give the same way, and a run can be taken up at every step', () => {
  const g = grid([...floor(0, 3, 9, 0), ...floor(4, 9, 7, 0)]), a = roll(g, [0, 10, 0], EAST), b = roll(g, [0, 10, 0], EAST);
  assert.deepEqual(a, b);
  for (let i = 0; i < a.steps.length; i++) assert.deepEqual([...a.path.slice(0, i), ...roll(g, [0, 10, 0], EAST, { resume: a.steps[i] }).path], a.path);
});

// ── the real world ────────────────────────────────────────────────────────
const reg = new Registries();
blocks(reg); core(reg); hunt(reg);
const info = buildBlockInfo(reg), warnings = [];
const w = new WorldBuilder({ reg, size: unfinished.size, seed: 1, name: 'test', warn: t => warnings.push(t) });
unfinished.generate(w);
const lead = { may: (x, z) => !!(wayAt(x, z) || gapOver(x, z)), home: (x, z) => x === HOME.x && z === HOME.z };
/** Rolls from a lamp through the world with some flat [x, y, z, cell] lists built into it. */
function tryOut(lists, lamp = 0) {
  const over = new Map(), l = LAMPS[lamp];
  for (const cells of lists) for (let i = 0; i < cells.length; i += 4) {
    const [x, y, z, c] = cells.slice(i, i + 4);
    assert.ok(gapAt(x, y, z), `${x},${y},${z} lies in a frame`);
    assert.equal(w.get(x, y, z), 0, `${x},${y},${z} is free`);
    over.set(`${x},${y},${z}`, c);
  }
  return roll((x, y, z) => codeOf(over.get(`${x},${y},${z}`) ?? w.get(x, y, z), info.solid), [l.x, l.y, l.z], l.dir, lead);
}
const put = (cell, ...places) => places.flatMap(p => [...p, cell]);
const run = (from, to, cell = WOOD) => {
  const out = [], step = from.map((v, i) => Math.sign(to[i] - v)), p = [...from];
  for (;;) { out.push(...p, cell); if (p.every((v, i) => v === to[i])) return out; for (let i = 0; i < 3; i++) p[i] += step[i]; }
};

test('the broom reaches less far than the lever beside it, so that nobody clears the frame who wants to let the coin go', () => {
  const range = id => PROPS.find(p => p.id === id).range;
  assert.ok(range(THING.broom) <= range(THING.lever) / 2);
});

test('the world is built without a warning and never solves itself', () => {
  assert.deepEqual(warnings, []);
  for (const l of LAMPS) {
    const r = tryOut([], l.i);
    if (l.i === LAMPS.length - 1) assert.equal(r.end, 'home', 'behind the last gap the way is whole');
    else assert.notEqual(r.end, 'home', `from lamp ${l.i}`);
  }
  assert.equal(gapOver(...[0, 2].map(i => tryOut([]).at[i]))?.n, 1);
  for (const c of WAY) for (const y of [c.y, c.y + 1]) assert.equal(w.get(c.x, y, c.z), 0, `the rails are free at ${c.x},${y},${c.z}`);
});

const WAYS = {
  1: {
    'a plain floor': run([56, 27, 98], [60, 27, 98], BRICK),
    'slabs, half a block lower': run([56, 27, 98], [60, 27, 98], slab()),
    'slabs that hang from above': run([56, 27, 98], [60, 27, 98], slab(1)),
    'a floor with a bump on it': [...run([56, 27, 98], [60, 27, 98]), ...put(slab(), [58, 28, 98])],
    'round a corner and back': [
      ...run([56, 27, 98], [58, 27, 98]), ...put(WOOD, [59, 28, 98], [58, 28, 99], [58, 28, 96], [57, 28, 97]), ...run([58, 27, 97], [60, 27, 97]), ...put(WOOD, [60, 28, 96], [60, 27, 98], [60, 28, 99]),
    ],
  },
  2: {
    'high, and down at the end': SOLUTION[1],
    'down first': [...run([78, 22, 98], [81, 22, 98]), ...put(WOOD, [82, 23, 98]), ...run([81, 22, 97], [81, 22, 94])],
    'step by step': [...run([78, 24, 98], [80, 24, 98]), ...put(WOOD, [81, 23, 98], [82, 24, 98], [81, 22, 97]), ...run([81, 22, 96], [81, 22, 94])],
    'with slabs': [...run([78, 24, 98], [81, 24, 98], slab()), ...put(WOOD, [82, 24, 98], [82, 25, 98]), ...run([81, 23, 97], [81, 23, 94], slab())],
  },
  3: {
    'left, before the funnel': SOLUTION[2],
    'down and through the funnel': [
      ...put(WOOD, [50, 15, 69], [50, 14, 68], [50, 14, 67], [50, 14, 63], [50, 14, 62], [50, 15, 61]), ...run([49, 13, 62], [47, 13, 62]), ...put(WOOD, [46, 14, 62], [47, 13, 61]),
    ],
    'right, all the way round': [
      ...run([50, 16, 69], [50, 16, 67]), ...put(WOOD, [49, 17, 67]), ...run([51, 16, 67], [52, 16, 67]), ...put(WOOD, [53, 17, 67]), ...run([52, 16, 66], [52, 16, 62]),
      ...put(WOOD, [52, 17, 61]), ...run([51, 15, 62], [47, 15, 62]), ...put(WOOD, [46, 16, 62], [47, 15, 61]),
    ],
  },
};
for (const [n, ways] of Object.entries(WAYS)) {
  test(`gap ${n} can be closed in ${Object.keys(ways).length} ways`, () => {
    for (const [name, cells] of Object.entries(ways)) {
      const before = SOLUTION.slice(0, n - 1), r = tryOut([...before, cells], GAPS[n - 1].lamp), whole = tryOut([...before, cells]);
      const over = GAPS[n]?.lamp;
      assert.ok(n === '3' ? r.end === 'home' : r.steps.some(s => s.x === LAMPS[over].x && s.z === LAMPS[over].z), `${name}: ${r.end} ${r.why} at ${r.at}`);
      assert.ok(whole.steps.at(-1).t < 25, `${name}: ${whole.steps.at(-1).t} s`);
    }
  });
}
test('where it was lost the strip says what was wrong, so that one block less or more is enough', () => {
  const said = (gap, cells) => sentence(tryOut([...SOLUTION.slice(0, gap - 1), cells], GAPS[gap - 1].lamp), () => true);
  assert.equal(said(1, []), 'Too deep here. It survives a fall of three blocks.');
  assert.equal(sentence(tryOut([])), 'Nothing under it here.');
  assert.equal(said(1, run([56, 26, 98], [60, 26, 98])), 'One too low.');
  assert.equal(said(1, run([56, 25, 98], [60, 25, 98])), 'Two too low.');
  assert.equal(said(1, [...run([56, 27, 98], [57, 27, 98]), ...run([57, 27, 97], [60, 27, 97]), ...put(WOOD, [58, 28, 98], [57, 28, 99], [57, 28, 96])]), 'Too far to the side.');
  // The coin does not climb onto a block that is too high, it turns away before it: the first mistake most people make, at the edge of each frame and in the middle.
  assert.equal(said(1, run([56, 28, 98], [60, 28, 98])), 'One too high.');
  assert.equal(said(1, [...run([56, 27, 98], [59, 27, 98]), ...put(WOOD, [60, 28, 98])]), 'One too high.');
  assert.equal(said(2, run([78, 25, 98], [81, 25, 98])), 'One too high.');
  assert.equal(said(3, run([50, 17, 69], [50, 17, 67])), 'One too high.');
  assert.equal(sentence(tryOut([...SOLUTION.slice(0, 1), [...run([78, 24, 98], [81, 24, 98]), ...put(WOOD, [82, 25, 98])]], GAPS[1].lamp)), 'Nothing under it here.', 'a wall she needs is not called too high');
  assert.equal(said(2, run([78, 24, 98], [84, 24, 98])), 'Too far to the side.');
  assert.equal(said(3, [...run([50, 16, 69], [50, 16, 67]), ...run([47, 16, 67], [49, 16, 67]), ...put(WOOD, [46, 17, 67]), ...run([47, 14, 66], [47, 14, 64]), ...run([47, 12, 63], [47, 12, 61])]), 'One too low.');
  assert.equal(sentence({ end: 'lost', why: 'nothing', at: [61, 32, 98], steps: [{ x: 60, z: 98, h: 64, dir: EAST }] }), 'One too high.');
  assert.equal(sentence({ end: 'lost', why: 'nothing', at: [61, 31, 98], steps: [{ x: 60, z: 98, h: 63, dir: EAST }] }), 'Half a block too high.');
  for (const goal of BEYOND) assert.ok(wayAt(goal.x, goal.z), `rails behind gap ${goal.n}`);
});

test('whoever falls into a cut or into the harbour finds rungs to the place where that gap is worked on', () => {
  const rung = makeCell(473) & 1023, floorOf = (x, z) => { let y = 40; while (y && !(w.get(x, y - 1, z) && !w.get(x, y, z))) y--; return y; };
  assert.equal(RUNGS.length, GAPS.length * 2, 'two wide at each of them');
  RUNGS.forEach(({ x, z, wall }, n) => {
    const i = n >> 1, [dx, dz] = DIRS[wall], top = floorOf(x + dx, z + dz), { min, max } = GAPS[i], bottom = i === 2 ? 7 : min[1];
    assert.ok(Math.max(min[0] - x, x - max[0], min[2] - z, z - max[2]) > 0, 'beside the frame, so nobody has to build around them');
    for (let y = bottom; y < top; y++) assert.equal(w.get(x, y, z) & 1023, rung, `gap ${i + 1}, level ${y}`);
    assert.equal(w.get(x, top, z), 0, 'free above, one steps off there');
    assert.ok(w.get(x, bottom - 1, z), 'they begin on the ground');
  });
});

test('whoever comes to stand at the bottom of a cut is noticed once, whether they fell or glided, and nobody else', () => {
  const played = frames => { const f = createFall(); return frames.map(([mode, grounded, y]) => f.landed({ mode, grounded, y })).filter(Boolean).length; };
  const from = ['walk', true, 28], down = ['walk', true, 20];
  assert.equal(played([from, ['air', false, 24], down, down]), 1);
  assert.equal(played([from, ['walk', false, 28], ['air', false, 24], down]), 1, 'the frame in which one still walks and has no ground any more');
  assert.equal(played([from, ['air', false, 27], ['glide', false, 23], down]), 1);
  assert.equal(played([from, ['fly', false, 24], ['air', false, 21], down]), 0, 'whoever has flown knows it');
  assert.equal(played([from, ['climb', false, 24], down]), 0);
  assert.equal(played([['walk', true, 36], ['air', false, 33], ['walk', true, 31]]), 0, 'a jump from her books is no fall');
  assert.equal(played([['air', false, 40], down]), 0, 'nor is an arrival');
});

test('straight at the funnel is not a way', () => {
  const r = tryOut([...SOLUTION.slice(0, 2), run([50, 16, 69], [50, 16, 67])]);
  assert.equal(r.end, 'lost'); assert.equal(gapOver(r.at[0], r.at[2])?.n, 3);
  assert.equal(LAMPS[6].dir, NORTH);
});

test('a whole run is over in 25 seconds, and what is built fits into a note', () => {
  const r = tryOut(SOLUTION);
  assert.equal(r.end, 'home'); assert.ok(r.steps.at(-1).t < 25);
  const many = new Map(), { min, max } = GAPS[2];
  for (let i = 0; i < 5; i++) for (const cells of [...SOLUTION, WAYS[3]['right, all the way round']]) for (let j = 0; j < cells.length; j += 4) many.set(cells.slice(j, j + 3).join(), { cell: cells[j + 3], by: j % 8 ? 'user_a' : null });
  many.set([...min].join(), { cell: slab(1), by: 'user_b' }); many.set([...max].join(), { cell: 65535, by: 'user_a' });
  assert.deepEqual(unpack(pack(many)), many);
  const full = new Map();
  for (let x = min[0]; x <= max[0]; x++) for (let z = min[2]; z <= max[2]; z++) for (let y = min[1]; y <= max[1]; y++) full.set(`${x},${y},${z}`, { cell: WOOD, by: 'u' });
  assert.equal(unpack(pack(full)).size, MOST_BLOCKS); assert.ok(JSON.stringify(pack(full)).length < 3000);
  assert.equal(unpack({ cells: 'nonsense!', who: 3 }).size >= 0, true); assert.equal(unpack(null).size, 0);
});

// ── on a server ───────────────────────────────────────────────────────────
const until = async (what, fn, ms = 4000) => { for (const end = Date.now() + ms; Date.now() < end; await sleep(25)) { const v = fn(); if (v) return v; } assert.fail(`waited in vain: ${what}`); };
const roomOf = (s, name) => s.kernel.rooms.playerOf(s.kernel.users.byName(name).id)?.room;
async function arrive(s, c, name) {
  await c.enter(SLUG.unfinished);
  return until(`${name} has a round`, () => { const r = roomOf(s, name); return r?.members && r.players.get(s.kernel.users.byName(name).id)?._joined ? r : null; });
}
const leverOf = (room, gap) => room.props.all(THING.lever).find(p => p.data.gap === gap);
const goTo = (s, name, p) => s.kernel.rooms.playerOf(s.kernel.users.byName(name).id).teleport(p.x + 1, p.y, p.z);
/** Nobody waits for twenty seconds in a test: the end of the run comes at once. */
async function toTheEnd(room) { const { run } = room.data.craft; run.stop(); run.finish(); room.data.craft.give?.(); await sleep(30); }

test('building, refusing, rolling, earning and coming back', { timeout: 60000 }, async () => {
  const s = await server({ only: ['core', 'hunt', 'build'] });
  try {
    const ann = await s.client({ name: 'Ann' }), bob = await s.client({ name: 'Bob' }), idOf = n => s.kernel.users.byName(n).id;
    const room = await arrive(s, ann, 'Ann');
    assert.equal(room.data.hunt.owner, idOf('Ann'));
    assert.equal(room.state.get(STATE.way).owner, idOf('Ann'), 'the question before the broom says whose blocks go');
    const state = () => room.state.get(STATE.run);
    assert.equal(state().home, false);

    // only inside the frames, never hers, no things
    const refused = async (cells, text) => { await assert.rejects(async () => { const a = await ann.edit(cells); if (a?.reason) throw new Error(a.reason); }, new RegExp(text)); };
    await refused([52, 28, 98, WOOD], 'lit frame');
    await refused([56, 27, 98, WOOD, 10, 20, 10, WOOD], 'lit frame');
    await refused([50, 17, 65, AIR], 'hers');
    assert.equal(room.voxels.get(56, 27, 98), 0);
    await assert.rejects(ann.request('prop.place', { type: 'core:crate', x: 58, y: 28, z: 98, yaw: 0, scale: 1, data: {} }), /Only blocks can be placed/);
    await assert.rejects(ann.request('prop.remove', { ids: [leverOf(room, 0).id] }), /Only blocks can be placed/);

    // the first run stops at the first gap and says why
    goTo(s, 'Ann', leverOf(room, 0)); await sleep(120);
    await ann.request('prop.use', { id: leverOf(room, 0).id });
    assert.equal(state().say, '', 'what was wrong is said when it is over, not when it begins'); assert.equal(state().gap, 1); assert.equal(state().run, 1);
    await assert.rejects(ann.request('prop.use', { id: leverOf(room, 0).id }), /still rolling/);

    // Bob comes along and closes the gap while it rolls: the way is thought over again, for everybody
    await s.kernel.rooms.send(idOf('Bob'), room.world.id, { instance: room.instance, at: [54.5, 28, 100.5, 0] });
    await until('Bob is there', () => room.players.get(idOf('Bob'))?._joined);
    await bob.edit(SOLUTION[0]);
    await until('the way goes on', () => state().gap === 2);
    assert.equal(state().run, 1);
    await toTheEnd(room);
    assert.equal(room.data.craft.lamp, 2);
    assert.equal(state().say, 'Nothing under it here.');
    await ann.edit(SOLUTION[1].slice(0, 4)); await sleep(120);
    assert.equal(state().say, '', 'nobody reads what is no longer true');
    goTo(s, 'Ann', leverOf(room, 3)); await sleep(120);
    await assert.rejects(ann.request('prop.use', { id: leverOf(room, 3).id }), /second gap/);
    await ann.edit(SOLUTION[1]); await ann.edit(SOLUTION[2]);
    await ann.request('prop.use', { id: leverOf(room, 3).id });
    assert.equal(state().end, 'home'); assert.equal(state().path[0][0], LAMPS[6].x);
    assert.deepEqual(s.kernel.use('hunt').quarters(idOf('Ann')), []);
    assert.ok(AWARD_MS >= 300 + 2600 + 1600 + 59 * 55 + 6000, 'marquee, her line of 59 letters, six free seconds, and only then the quarter');
    await toTheEnd(room);
    assert.deepEqual(s.kernel.use('hunt').quarters(idOf('Ann')), ['craft']);
    assert.deepEqual(s.kernel.use('hunt').quarters(idOf('Bob')), ['craft'], 'his part lies before the lamp the coin came from');
    assert.equal(state().home, true); assert.deepEqual([...state().by].sort(), ['Ann', 'Bob']);
    assert.match(room.props.all(THING.front)[0].data.by, /^BY IDA ARKWRIGHT, (ANN AND BOB|BOB AND ANN)$/);
    const page = await ann.request(MSG.page, {});
    assert.equal(page.trials.find(t => t.id === 'craft').solved, true);

    // the broom takes only what one may take
    goTo(s, 'Bob', room.props.all(THING.broom).find(p => p.data.gap === 2)); await sleep(120);
    await assert.rejects(bob.request('prop.use', { id: room.props.all(THING.broom).find(p => p.data.gap === 2).id }), /Whoever built it/);
    const broom = room.props.all(THING.broom).find(p => p.data.gap === 1), five = SOLUTION[0].length / 4;
    goTo(s, 'Ann', broom); await sleep(120);
    assert.deepEqual(await ann.request('prop.use', { id: broom.id, payload: { ask: true } }), { taken: 0, all: five, friends: five, others: 0 }, 'the question knows what would go');
    assert.equal(room.voxels.get(...SOLUTION[0].slice(0, 3)), SOLUTION[0][3], 'and nothing has gone yet');

    // the round closes and opens again
    room.close();
    const later = await arrive(s, ann, 'Ann');
    assert.notEqual(later, room);
    for (const cells of SOLUTION) for (let i = 0; i < cells.length; i += 4) assert.equal(later.voxels.get(...cells.slice(i, i + 3)), cells[i + 3]);
    assert.equal(later.state.get(STATE.run).home, true); assert.deepEqual([...later.state.get(STATE.run).by].sort(), ['Ann', 'Bob']);
    assert.equal(later.data.craft.blocks.get('56,27,98').by, idOf('Bob'));
  } finally { await s.stop(); }
});

test('it is still there after a restart, and nobody builds in the common copy', { timeout: 60000 }, async () => {
  const data = `.tmp/W13.4/test-data-${process.pid}`;
  fs.rmSync(data, { recursive: true, force: true });
  let s = await server({ only: ['core', 'hunt', 'build'], data });
  try {
    const ann = await s.client({ name: 'Ann' }), room = await arrive(s, ann, 'Ann'), { cookie } = ann;
    goTo(s, 'Ann', { x: 53, y: 28, z: 100 }); await sleep(100);
    await ann.edit(SOLUTION[0].slice(0, 12));
    const { user } = room.players.values().next().value, common = await s.kernel.rooms.open(room.world.id);
    assert.equal(s.kernel.worlds.can(user, common.world, 'build', { room: common, cells: Uint16Array.from([56, 27, 98, WOOD]) }), false);
    await s.stop();
    s = await server({ only: ['core', 'hunt', 'build'], data });
    const again = await s.client({ name: 'Ann', cookie }), back = await arrive(s, again, 'Ann');
    assert.equal(back.voxels.get(58, 27, 98), WOOD); assert.equal(back.voxels.get(59, 27, 98), 0);
  } finally { await s.stop(); fs.rmSync(data, { recursive: true, force: true }); }
});

test('without the building tools the trial says so, and no answer is served', { timeout: 30000 }, async () => {
  const s = await server({ only: ['core', 'hunt'] });
  try {
    const ann = await s.client({ name: 'Ann' });
    s.kernel.use('hunt').clue(s.kernel.users.byName('Ann').id, 'first');
    const page = await ann.request(MSG.page, {});
    assert.match(page.trials.find(t => t.id === 'craft').missing, /switched off/);
    for (const f of ['answer.js', 'plan.js', 'roll.js', 'world.js']) assert.ok((await fetch(`${s.url}/modules/hunt/server/craft/${f}`)).status >= 400, f);
  } finally { await s.stop(); }
});

// ── what the browser makes of it ──────────────────────────────────────────
test('the coin is in one place at one moment, whoever looks and whenever they came', () => {
  const r = tryOut(SOLUTION), way = { path: r.path.map(p => [...p, 0]), end: r.end, why: r.why, at: r.at, dir: r.steps.at(-1).dir }, end = endOf(way, null), always = {};
  let before = null;
  for (let t = -0.5; t < r.steps.at(-1).t + 2; t += 1 / 60) {
    const a = poseAt(way, end, t, always), fresh = poseAt(way, end, t, {});
    assert.deepEqual([a.x, a.y, a.z, a.way], [fresh.x, fresh.y, fresh.z, fresh.way]);
    if (before) assert.ok(Math.hypot(a.x - before[0], a.y - before[1], a.z - before[2]) < 0.6, `it jumps at ${t}`);
    before = [a.x, a.y, a.z];
  }
  assert.equal(always.phase, 'gone');
  const lost = tryOut([]), run = { path: lost.path.map(p => [...p, 0]), end: 'lost', why: lost.why, at: lost.at, dir: lost.steps.at(-1).dir }, ground = { info, get: (x, y, z) => w.get(x, y, z) };
  const lies = poseAt(run, endOf(run, ground), lost.steps.at(-1).t + 4, {});
  assert.equal(lies.lean, 1); assert.ok(lies.y < lost.at[1] - 3, 'it lies down in the cut'); assert.notEqual(w.get(lost.at[0], lies.y - 1, lost.at[2]), 0);
});

test('the paint still finds its places in the shader of the platform', () => {
  const uniforms = {}, said = [], app = { log: { warn: t => said.push(t) }, voxels: { lightUniforms: {} } };
  const source = fs.readFileSync('client/kernel/engine-material.js', 'utf8');
  const m = litBySpot(app, { fragmentShader: source, uniforms }, { cut: '/* here */' });
  assert.deepEqual(said, []); assert.match(m.fragmentShader, /lampsAt\(vWorld \+ n/); assert.match(m.fragmentShader, /\/\* here \*\//);
});
