// Selecting, carrying and mirroring: the arithmetic of shared/transform.js, and the actions on a selection with their entries for the history.
import test from 'node:test';
import assert from 'node:assert/strict';
import { cellBoxes, makeCell } from '../../../shared/cells.js';
import { boxOf, sizeOf, volumeOf } from '../shared/volume.js';
import { clipCells, cutClip, emptyClip } from '../shared/clip.js';
import { LIMIT } from '../shared/ids.js';
import { createEdit } from '../client/edit.js';
import { createWork } from '../client/select/work.js';
import {
  STOP, SYMMETRIES, boxAt, boxFits, carryCells, census, clearCells, fillCells, fitBox, holdAt, hollowCells, lowerPart, onlyChanges, reflectProps, reflector, replaceCells, shapeClip, snapCentre, stretchBox,
  turnedCorner, turnsAfter,
} from '../shared/transform.js';

const WORLD = [128, 96, 128];

/** A small world made of a map, with the two functions the tools use. */
function make(cells = []) {
  const map = new Map(), key = (x, y, z) => `${x},${y},${z}`;
  const world = { size: WORLD, get: (x, y, z) => map.get(key(x, y, z)) ?? 0, put(list) { for (let i = 0; i < list.length; i += 4) map.set(key(list[i], list[i + 1], list[i + 2]), list[i + 3]); } };
  world.put(cells);
  return world;
}
/** A lopsided house: every shape, turned and upside down. */
function house() {
  const out = [];
  for (let y = 0; y < 3; y++) for (let z = 0; z < 5; z++) for (let x = 0; x < 4; x++) if ((x * 7 + y * 3 + z * 5) % 4) out.push(20 + x, 10 + y, 30 + z, makeCell(3 + (x % 2), (x + y + z) % 8, (x + z) % 4, y === 1));
  return out;
}
const HOUSE = boxOf([20, 10, 30], [23, 12, 34]);
const read = (world, box) => [...cutClip(world, box).cells];
const places = cells => { const out = []; for (let i = 0; i < cells.length; i += 4) out.push(`${cells[i]},${cells[i + 1]},${cells[i + 2]}`); return out; };
const byPlace = cells => { const out = {}; for (let i = 0; i < cells.length; i += 4) out[`${cells[i]},${cells[i + 1]},${cells[i + 2]}`] = cells[i + 3]; return out; };

test('a selection stops at the longest side, the largest volume and the border of the world', () => {
  assert.deepEqual(fitBox([5, 5, 5], [9, 2, 5], WORLD), { box: { min: [5, 2, 5], max: [9, 5, 5] }, stop: null });
  const long = fitBox([0, 0, 0], [300, 0, 0], [512, 96, 512]);
  assert.equal(long.stop, 'side');
  assert.deepEqual(sizeOf(long.box), [LIMIT.side, 1, 1]);
  const back = fitBox([200, 3, 200], [10, 3, 200], [512, 96, 512]);
  assert.deepEqual([back.box.min[0], back.box.max[0]], [200 - LIMIT.side + 1, 200], 'the first corner stays where it was');
  const huge = fitBox([0, 0, 0], [127, 95, 127], WORLD);
  assert.equal(huge.stop, 'volume');
  assert.ok(volumeOf(huge.box) <= LIMIT.volume && volumeOf(huge.box) > LIMIT.volume * 0.95);
  assert.deepEqual(fitBox([4, 0, 4], [-9, 0, 4], WORLD), { box: { min: [0, 0, 4], max: [4, 0, 4] }, stop: 'world' });
  for (const text of Object.values(STOP)) assert.match(text, /^[A-Z].*\.$/);
});

test('pulling a face obeys the same limits and never turns the box inside out', () => {
  const box = boxOf([10, 10, 10], [13, 12, 14]);
  assert.deepEqual(stretchBox(box, 0, 1, 3, WORLD), { box: { min: [10, 10, 10], max: [16, 12, 14] }, stop: null });
  assert.deepEqual(stretchBox(box, 0, -1, 2, WORLD).box.min, [8, 10, 10]);
  assert.deepEqual(stretchBox(box, 1, 1, -50, WORLD), { box: { min: [10, 10, 10], max: [13, 10, 14] }, stop: null });
  assert.deepEqual([stretchBox(box, 0, -1, 99, WORLD).stop, stretchBox(box, 0, -1, 99, WORLD).box.min[0]], ['world', 0]);
  assert.equal(stretchBox(box, 0, 1, 400, [512, 96, 512]).stop, 'side');
  const flat = stretchBox(boxOf([0, 0, 0], [127, 0, 127]), 1, 1, 90, WORLD);
  assert.deepEqual([flat.stop, sizeOf(flat.box)[1]], ['volume', LIMIT.volume / 128 / 128]);
});

test('copy, four turns and paste give identical cells', () => {
  const world = make(house()), before = read(world, HOUSE);
  let clip = cutClip(world, HOUSE);
  for (let i = 0; i < 4; i++) clip = shapeClip(clip, 1, '');
  world.put(clearCells(world, HOUSE));
  assert.equal(census(world, HOUSE).blocks, 0);
  world.put(clipCells(clip, HOUSE.min));
  assert.deepEqual(read(world, HOUSE), before);
});

test('turning on the spot four times brings everything back to where it stood', () => {
  const world = make(house()), before = read(world, HOUSE);
  let box = HOUSE;
  for (let i = 0; i < 4; i++) {
    const clip = shapeClip(cutClip(world, box), 1, ''), at = turnedCorner(box);
    world.put(carryCells(clip, at, box));
    box = boxAt(at, clip.size);
  }
  assert.deepEqual(box, HOUSE);
  assert.deepEqual(read(world, HOUSE), before);
});

test('R turns a stamp the same way for the eye, mirrored or not', () => {
  const clip = cutClip(make(house()), HOUSE);
  for (const mirror of ['', 'x', 'z']) for (let turns = 0; turns < 4; turns++) {
    const seen = shapeClip(shapeClip(clip, turns, mirror), 1, ''), asked = shapeClip(clip, turnsAfter(turns, mirror, 1), mirror);
    assert.deepEqual(asked.size, seen.size);
    assert.deepEqual([...asked.cells], [...seen.cells]);
  }
});

test('carrying leaves air behind, keeps what overlaps and names every cell once', () => {
  const world = make(house()), clip = cutClip(world, HOUSE), at = [21, 10, 31], cells = carryCells(clip, at, HOUSE), names = places(cells);
  assert.equal(new Set(names).size, names.length);
  world.put(cells);
  assert.deepEqual(read(world, boxAt(at, clip.size)), [...clip.cells]);
  for (let y = 10; y <= 12; y++) for (let z = 30; z <= 34; z++) assert.equal(world.get(20, y, z), 0);
  assert.equal(onlyChanges(world, cells).length, 0);
});

test('a stamp is held against the face that was pointed at and stays inside the world', () => {
  assert.deepEqual(holdAt([5, 4, 3], [50, 8, 50], [0, 1, 0], 0, WORLD), [48, 8, 49]);
  assert.deepEqual(holdAt([5, 4, 3], [50, 8, 50], [0, 1, 0], 3, WORLD), [48, 11, 49]);
  assert.deepEqual(holdAt([5, 4, 3], [50, 20, 50], [0, -1, 0], 0, WORLD), [48, 17, 49]);
  assert.deepEqual(holdAt([5, 4, 3], [50, 20, 50], [-1, 0, 0], 0, WORLD), [46, 20, 49]);
  assert.deepEqual(holdAt([5, 4, 3], [0, 95, 127], [0, 1, 0], 0, WORLD), [0, 92, 125]);
  assert.equal(holdAt([200, 4, 3], [50, 8, 50], [0, 1, 0], 0, WORLD), null);

  // A building stands behind the crosshair and never around whoever puts it down, whichever way they look and even when they look at their feet.
  const house = [15, 9, 13], up = [0, 1, 0];
  assert.deepEqual(holdAt(house, [50, 8, 40], up, 0, WORLD, { x: 50.5, z: 50.5, dir: [0, -0.3, -1] }), [43, 8, 28], 'its near edge lies at the crosshair');
  assert.deepEqual(holdAt([5, 4, 3], [50, 8, 40], [1, 0, 0], 0, WORLD, { x: 60, z: 40, dir: [-1, 0, 0] }), [50, 8, 39], 'a wall already keeps it away');
  assert.deepEqual(holdAt([3, 4, 3], [50, 8, 49], up, 0, WORLD, { x: 50.5, z: 50.5, dir: [0, -1, -1] }), [49, 8, 48], 'something small stays under the crosshair');
  let before = null;
  for (let i = 0; i <= 720; i++) for (const far of [0, 1, 6]) {
    const a = i / 360 * Math.PI, dir = [Math.sin(a), -0.8, Math.cos(a)], at = [Math.floor(60.5 + dir[0] * far), 8, Math.floor(60.5 + dir[2] * far)], p = holdAt(house, at, up, 0, WORLD, { x: 60.5, z: 60.5, dir });
    const gap = Math.hypot(Math.max(p[0] - 60.5, 0, 60.5 - p[0] - house[0]), Math.max(p[2] - 60.5, 0, 60.5 - p[2] - house[2]));
    assert.ok(gap >= 1, `${i}, ${far}: ${gap.toFixed(2)} m between the feet and the wall`);
    if (far === 6) { if (before) assert.ok(Math.abs(p[0] - before[0]) <= 2 && Math.abs(p[2] - before[2]) <= 2, `no jump at ${i}`); before = p; }
  }
  assert.ok(boxFits(boxAt([0, 92, 125], [5, 4, 3]), WORLD) && !boxFits(boxAt([0, 93, 125], [5, 4, 3]), WORLD));
});

test('a ghost that would be too large keeps its lower layers', () => {
  const clip = emptyClip([10, 5, 10]);
  clip.cells.fill(7);
  assert.deepEqual([lowerPart(clip).whole, lowerPart(clip).cells.length / 4], [true, 500]);
  const part = lowerPart(clip, 250);
  assert.deepEqual([part.whole, part.cells.length / 4, part.cells.at(-3)], [false, 200, 1]);
  assert.equal(lowerPart(clip, 50).cells.length / 4, 36, 'only the outline of the lowest layer');
});

test('fill and replace look at the block, not at the way it is turned', () => {
  const box = boxOf([0, 0, 0], [4, 0, 0]), world = make([0, 0, 0, makeCell(9, 0, 2), 1, 0, 0, makeCell(9, 2, 3, true), 2, 0, 0, makeCell(8, 0, 1), 3, 0, 0, 0, 4, 0, 0, 9]);
  assert.deepEqual(fillCells(world, box, 9), [1, 0, 0, 9, 2, 0, 0, 9, 3, 0, 0, 9]);
  assert.equal(fillCells(world, box, 9, { exact: true }).length / 4, 4);
  assert.deepEqual(replaceCells(world, box, 9, 5), [0, 0, 0, makeCell(5, 0, 2), 1, 0, 0, makeCell(5, 2, 3, true), 4, 0, 0, 5]);
  assert.deepEqual(replaceCells(world, box, 0, 5), []);
  assert.deepEqual(census(world, box), { blocks: 4, main: 9 });
});

test('hollow leaves a shell, also of things that are not boxes', () => {
  const box = boxOf([0, 0, 0], [4, 4, 4]), world = make();
  world.put(fillCells(world, box, 6));
  assert.equal(hollowCells(world, box).length / 4, 27);
  world.put([2, 4, 2, 0, 2, 3, 2, 0]);                                          // a shaft from above
  const left = places(hollowCells(world, box));
  assert.ok(!left.includes('2,2,2') && !left.includes('1,3,2'), 'the walls of the shaft stay');
  assert.ok(left.includes('1,1,1'));
});

test('four-fold symmetry places four turned blocks around a corner and around the middle of a block', () => {
  const stairs = makeCell(4, 2, 0);
  const corner = reflector({ kind: 'turn', a: 100, b: 100 }, WORLD)([52, 8, 50, stairs]);
  assert.deepEqual(byPlace(corner), { '52,8,50': stairs, '50,8,47': makeCell(4, 2, 1), '47,8,49': makeCell(4, 2, 2), '49,8,52': makeCell(4, 2, 3) });
  const middle = reflector({ kind: 'turn', a: 101, b: 101 }, WORLD);
  assert.deepEqual(byPlace(middle([52, 8, 50, stairs])), { '52,8,50': stairs, '50,8,48': makeCell(4, 2, 1), '48,8,50': makeCell(4, 2, 2), '50,8,52': makeCell(4, 2, 3) });
  assert.deepEqual(middle([50, 8, 50, stairs]), [50, 8, 50, stairs], 'the cell on the axis is there once, as it was drawn');
});

test('mirrors: no duplicates on the plane, drawn cells win, nothing leaves the world', () => {
  const both = reflector({ kind: 'xz', a: 101, b: 100 }, WORLD), slope = makeCell(4, 3, 1);
  assert.deepEqual(byPlace(both([53, 8, 51, slope])), { '53,8,51': slope, '47,8,51': makeCell(4, 3, 3), '53,8,48': slope, '47,8,48': makeCell(4, 3, 3) });
  assert.deepEqual(places(both([50, 8, 51, slope])), ['50,8,51', '50,8,48']);
  const x = reflector({ kind: 'x', a: 100, b: 0 }, WORLD), drawn = x([48, 8, 5, 7, 49, 8, 5, 7, 50, 8, 5, 9]);
  assert.deepEqual(byPlace(drawn), { '48,8,5': 7, '49,8,5': 7, '50,8,5': 9, '51,8,5': 7 });
  assert.deepEqual(places(reflector({ kind: 'x', a: 10, b: 0 }, WORLD)([60, 8, 5, 7])), ['60,8,5']);
  assert.deepEqual(x([-1, 8, 5, 7]), []);
  for (const kind of SYMMETRIES) { const f = reflector({ kind, a: 90, b: 94 }, WORLD), once = f([52, 8, 50, slope]); assert.deepEqual(byPlace(f(once)), byPlace(once), `${kind} twice is ${kind} once`); }
});

test('a mirrored cell has the form that the mirror shows, and things stand where their blocks stand', () => {
  const spot = (cell, x, z) => cellBoxes(cell).some(b => x > b[0] && z > b[2] && x < b[3] && z < b[5] && b[1] < 0.7 && b[4] > 0.7);
  for (let shape = 0; shape < 8; shape++) for (let rot = 0; rot < 4; rot++) {
    const c = makeCell(4, shape, rot), [, , , , mx] = [0, 0, 0, 0, reflector({ kind: 'x', a: 100, b: 0 }, WORLD)([60, 8, 5, c])];
    for (const u of [0.1, 0.4, 0.6, 0.9]) for (const v of [0.1, 0.4, 0.6, 0.9]) assert.equal(spot(mx[7], 1 - u, v), spot(c, u, v));
  }
  const prop = { type: 'core:bench', x: 52.25, y: 8, z: 50.5, yaw: 0.4, scale: 1, data: { a: 1 } };
  for (const kind of SYMMETRIES) for (const [a, b] of [[100, 100], [101, 101]]) {
    const cells = places(reflector({ kind, a, b }, WORLD)([52, 8, 50, 4])).sort(), props = reflectProps({ kind, a, b }, prop);
    assert.deepEqual([...new Set(props.map(p => `${Math.floor(p.x)},8,${Math.floor(p.z)}`))].sort(), cells, `${kind} ${a}`);
  }
  assert.equal(reflectProps({ kind: 'turn', a: 101, b: 101 }, { ...prop, x: 50.5, z: 50.5 }).length, 1);
  assert.notEqual(reflectProps({ kind: 'x', a: 100, b: 0 }, prop)[1].data, prop.data);
});

test('the centre of a symmetry snaps to half blocks, and four quarters always meet in one point', () => {
  assert.deepEqual(snapCentre('xz', 50.1, 50.45, WORLD), { a: 100, b: 101 });
  for (let i = 0; i < 400; i++) {
    const x = (i * 37 % 1281) / 10, z = (i * 53 % 1281) / 10, { a, b } = snapCentre('turn', x, z, WORLD);
    assert.equal((a + b) % 2, 0);
    assert.ok(a >= 0 && b >= 0 && a <= 256 && b <= 256 && Math.abs(a / 2 - x) <= 1.01 && Math.abs(b / 2 - z) <= 1.01, `${x} ${z} -> ${a} ${b}`);
  }
});

// ── the actions, with the real door to the world and a small world behind it ──

/** What the actions need of the browser: blocks, things that answer a little later like a server does, and a history that only collects. */
function workshop() {
  const world = make(house()), things = new Map(), said = [], entries = [], friends = [], handlers = {}, soon = value => new Promise(done => setTimeout(done, 2, value));
  let next = 1;
  const add = p => { const prop = { yaw: 0, scale: 1, data: {}, ...p, id: `p${next++}` }; things.set(prop.id, prop); return prop; };
  const app = {
    log: { error: (...a) => { throw new Error(a.join(' ')); } }, player: { can: () => true, x: 100, y: 50, z: 100 }, players: { all: () => [{ me: true, name: 'Ann' }, ...friends] }, input: { glyph: id => id }, ui: { toast: text => said.push(text) },
    bus: { on: (evt, fn) => { handlers[evt] = fn; }, emit() {} }, reg: { props: { get: id => (id === 'x:hidden' ? { hidden: true } : {}) }, blocks: { get: () => null } },
    voxels: { world, info: { defs: { 3: { title: 'Brick', num: 3 }, 9: { title: 'Poppy', num: 9, form: 'plant' } }, solid: Uint8Array.from({ length: 1024 }, (_, i) => (i && i !== 9 ? 1 : 0)) }, edit: cells => { world.put(cells); return 1; } },
    props: { all: () => [...things.values()], get: id => things.get(id) ?? null, place: p => soon(add(p)), update: (id, patch) => soon(Object.assign(things.get(id), patch)), remove: ids => { for (const id of ids) things.delete(id); return soon(); } },
  };
  const core = { aim: { dir: [0, -0.2, -1] }, selection: HOUSE, select(box) { core.selection = box; }, clip: null, symmetry: null, history: { push: e => entries.push(e) }, block: () => ({ num: 6, title: 'Slate' }), cell: () => 6, why: () => 'No.', refuse: () => false };
  core.editor = createEdit(app, core);
  core.edit = core.editor.edit;
  core.things = core.editor.things;
  add({ type: 'core:bench', x: 21.5, y: 11, z: 31.25, yaw: 0.5, data: { a: 1 } });
  add({ type: 'core:lamp', x: 23.9, y: 10, z: 34.5 });
  add({ type: 'core:lamp', x: 40, y: 10, z: 34.5 });
  const mirrors = { on: null }, picture = () => JSON.stringify([[...cutClip(world, boxOf([0, 0, 0], [70, 30, 70])).cells], [...things.values()].map(p => [p.type, p.x, p.y, p.z, +p.yaw.toFixed(6), p.data]).sort()]);
  /** Takes an entry back in the way core/edit.js describes it. */
  async function undo(e) {
    await e.done;
    for (let i = e.cells.length - 5; i >= 0; i -= 5) world.put([e.cells[i], e.cells[i + 1], e.cells[i + 2], e.cells[i + 3]]);
    for (const s of [...e.things].reverse()) { if (s.do === 'place') things.delete(s.prop.id); else if (s.do === 'remove') add(s.prop); else Object.assign(things.get(s.id), s.before); }
  }
  return { app, core, world, things, friends, said, entries, mirrors, picture, undo, work: createWork(app, core, mirrors) };
}

test('cut, move, turn, mirror, stack and paste are one entry each, and taking it back restores blocks and things', async () => {
  const w = workshop(), { work, core, entries } = w;
  const deeds = {
    cut: () => work.cut(), move: () => core.select(work.carry(core.selection, [22, 12, 33], 1, 'x', 'Moving')), turn: () => work.turn(), mirror: () => work.mirror(), stack: () => work.stack(), shift: () => work.shift(1, 0, 0), remove: () => work.remove(),
    paste: () => { work.copy(); work.place(core.clip, [40, 5, 40], 'Pasting'); }, fill: () => work.fill(), hollow: () => work.hollow(), replace: () => work.replace(3),
  };
  for (const [name, deed] of Object.entries(deeds)) {
    const before = w.picture(), n = entries.length;
    core.select(HOUSE);
    deed();
    if (name === 'hollow' && entries.length === n) continue;                       // nothing in this small house is hidden
    assert.equal(entries.length, n + 1, name);
    await entries.at(-1).done;
    assert.notEqual(w.picture(), before, name);
    await w.undo(entries.at(-1));
    assert.equal(w.picture(), before, `${name} taken back`);
  }
});

test('things keep who they are when they are moved, and quick steps wait for each other', async () => {
  const w = workshop(), ids = [...w.things.keys()];
  for (let i = 0; i < 5; i++) w.work.shift(1, 0, 0);
  for (let i = 0; i < 500 && w.entries.length < 5; i++) await new Promise(done => setTimeout(done, 10));
  await w.entries.at(-1).done;
  assert.deepEqual([...w.things.keys()], ids);
  assert.deepEqual([...w.things.values()].map(p => p.x), [26.5, 28.9, 40]);
  assert.deepEqual(w.core.selection.min, [25, 10, 30]);
  assert.equal(w.entries.length, 5);
});

test('things that cannot be placed by hand are not copied and survive a cut, and the border of the world is respected', async () => {
  const w = workshop();
  w.things.get('p1').type = 'x:hidden';
  w.work.cut();
  await w.entries[0].done;
  assert.deepEqual(w.core.clip.props.map(p => p.type), ['core:lamp']);
  assert.ok(w.things.has('p1') && !w.things.has('p2'));
  assert.equal(w.work.carry(HOUSE, [126, 10, 30], 0, '', 'Moving'), null);
  assert.match(w.said.at(-1), /world ends here/);
  assert.equal(w.entries.length, 1);
});

test('a stamp appears with its things on the other side of a mirror as well', async () => {
  const w = workshop(), on = { kind: 'x', a: 120, b: 0 };
  w.work.copy();
  w.mirrors.on = on; w.core.symmetry = reflector(on, WORLD);
  const { blocks } = census(w.world, HOUSE);
  w.work.place(w.core.clip, [40, 5, 40], 'Pasting');
  await w.entries[0].done;
  assert.equal(w.entries[0].cells.length / 5, blocks * 2);
  assert.deepEqual([...w.things.values()].slice(3).map(p => p.x).sort(), [41.5, 43.9, 120 - 43.9, 120 - 41.5].sort());
});

test('what is carried arrives before its old place is cleared, and taking it back fills the old place first', async () => {
  const w = workshop(), cells = carryCells(cutClip(w.world, HOUSE), [40, 10, 30], HOUSE), kinds = [];
  for (let i = 3; i < cells.length; i += 4) kinds.push(cells[i] === 0);
  assert.ok(kinds.includes(true) && kinds.indexOf(true) > kinds.lastIndexOf(false), 'first everything that arrives, then the air');
  // A page that closes in the middle of either way leaves every block at least once.
  w.work.carry(HOUSE, [40, 10, 30], 0, '', 'Moving');
  const { cells: rows } = w.entries[0], half = (rows.length / 5) >> 1, blocks = census(make(house()), HOUSE).blocks, both = boxOf([20, 10, 30], [43, 12, 34]);
  await w.entries[0].done;
  for (let i = rows.length - 5; i >= half * 5; i -= 5) w.world.put([rows[i], rows[i + 1], rows[i + 2], rows[i + 3]]);
  assert.ok(census(w.world, both).blocks >= blocks);
});

test('a step that overlaps its old place loses nothing when the page closes after any message: lifted, lowered, moved by a hand, turned, mirrored', () => {
  const W = 6, H = 5, D = 7, old = boxOf([40, 20, 40], [39 + W, 19 + H, 39 + D]), cells = [];
  for (let y = 0, n = 1; y < H; y++) for (let z = 0; z < D; z++) for (let x = 0; x < W; x++) cells.push(40 + x, 20 + y, 40 + z, n++);          // no two blocks are alike
  const most = W * H * D, kinds = world => { const here = new Set(); for (let y = 10; y < 40; y++) for (let z = 25; z < 65; z++) for (let x = 25; x < 65; x++) here.add(world.get(x, y, z) & 1023); here.delete(0); return here.size; };
  const ways = [[0, '', 0, 1, 0], [0, '', 0, 3, 0], [0, '', 0, -1, 0], [0, '', 0, 0, 2], [0, '', -1, 0, 1], [1, '', 0, 0, 0], [3, 'x', 1, 0, 0], [2, '', 0, 0, 0], [0, 'x', 0, 0, 0], [0, 'z', 0, 1, 0]];
  for (const [turns, mirror, dx, dy, dz] of ways) {
    const world = make(cells), clip = shapeClip(cutClip(world, old), turns, mirror), list = carryCells(clip, [40 + dx, 20 + dy, 40 + dz], old, turns, mirror), back = [];
    // The cells of one ring of a turn are neighbours in the list. Cut there, a single block may be on its way.
    const spare = turns || mirror ? 1 : 0, name = JSON.stringify([turns, mirror, dx, dy, dz]);
    for (let i = 0; i < list.length; i += 4) {
      back.unshift([list[i], list[i + 1], list[i + 2], world.get(list[i], list[i + 1], list[i + 2])]);
      world.put(list.slice(i, i + 4));
      if (i % 28 === 0) assert.ok(kinds(world) >= most - spare, `${name}, on the way there, after ${i / 4 + 1}`);
    }
    assert.deepEqual(read(world, boxAt([40 + dx, 20 + dy, 40 + dz], clip.size)), [...clip.cells], name);
    back.forEach((cell, i) => { world.put(cell); if (i % 7 === 0) assert.ok(kinds(world) >= most - spare, `${name}, on the way back, after ${i + 1}`); });
    assert.deepEqual(read(world, old), cells.filter((_, i) => i % 4 === 3), name);
  }
});

test('nobody is walled in: what is new leaves room, what is carried waits, and the words say for whom', async () => {
  const w = workshop(), bob = { name: 'Bob', x: 50.5, y: 10, z: 50.5, flags: 0 }, box = boxOf([48, 10, 48], [52, 13, 52]), feet = [[50, 10, 50], [50, 11, 50]];
  w.friends.push(bob);
  w.world.put([50, 9, 50, 3]);                                                  // ground under his feet, so the hollow is closed
  w.core.select(box); w.work.fill();
  assert.deepEqual(feet.map(p => w.world.get(...p)), [0, 0]);
  assert.equal(census(w.world, box).blocks, 5 * 4 * 5 - 2);
  assert.equal(w.said.at(-1), 'Left room for Bob, but there is no way out of it. Take the step back, or open a way.');
  w.work.fill();
  assert.equal(w.said.at(-1), 'Bob is standing there.', 'not "it is full already"');
  Object.assign(bob, { x: 90.5 }); w.work.fill();
  assert.equal(census(w.world, box).blocks, 100, 'once more, and the rest comes too');

  Object.assign(bob, { x: 41.5, z: 31.5 });
  const before = w.picture(), n = w.entries.length;
  assert.equal(w.work.carry(HOUSE, [40, 10, 30], 0, '', 'Moving'), null);
  assert.match(w.said.at(-1), /^Bob is standing where it would go\./);
  assert.deepEqual([w.picture(), w.entries.length], [before, n], 'and not a single block was taken away');
  w.core.select(HOUSE); w.work.copy(); w.work.place(w.core.clip, [40, 10, 30], 'Pasting');
  await w.entries.at(-1).done;
  assert.equal(w.said.at(-1), 'Left room for Bob.');
  const things = w.things.size;
  bob.x = 90.5; w.work.place(w.core.clip, [40, 10, 30], 'Pasting');
  await w.entries.at(-1).done;
  assert.equal(w.things.size, things, 'the rest comes without a second bench');
  Object.assign(w.app.player, { x: 22, y: 10, z: 36.5 });
  w.core.select(HOUSE); w.work.shift(0, 0, 3);
  assert.match(w.said.at(-1), /^You are standing where it would go\. Step aside/);
});

test('a thing that was only refused for its speed follows its blocks all the same', async () => {
  const w = workshop(), { update } = w.app.props;
  let no = 2;
  w.app.props.update = (id, patch) => (no-- > 0 ? Promise.reject(new Error('A little slower, please.')) : update(id, patch));
  w.work.shift(1, 0, 0);
  await w.entries[0].done;
  assert.deepEqual([...w.things.values()].map(p => p.x), [22.5, 24.9, 40]);
  assert.deepEqual(w.said, []);
});

test('a flower comes back with the ground it stood on', async () => {
  const w = workshop();
  w.world.put([60, 10, 60, 3, 60, 11, 60, 9, 61, 10, 60, 3, 61, 11, 60, 9]);
  const entry = w.core.edit([60, 10, 60, 0]);
  assert.deepEqual([w.world.get(60, 11, 60), w.world.get(61, 11, 60)], [0, 9]);
  await w.undo(entry);
  assert.deepEqual([w.world.get(60, 10, 60), w.world.get(60, 11, 60)], [3, 9]);
  assert.equal(w.core.edit([60, 10, 60, 6]).cells.length, 5, 'other ground, and the flower stays');
});
