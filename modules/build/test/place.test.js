// Placing: the arithmetic of drawn boxes, room for bodies, and one journey through a real browser.
import test from 'node:test';
import assert from 'node:assert/strict';
import { SHAPE, cellBoxes, cellFlip, cellRot, makeCell } from '../../../shared/cells.js';
import { bodyIn, touches } from '../client/bodies.js';
import { MODES, cellsOf, countCells, drawnBox, mainAxis, planeOf, trim } from '../client/place/box.js';
import { LIMIT } from '../shared/ids.js';
import { orient } from '../shared/orient.js';
import { sizeOf, volumeOf } from '../shared/volume.js';
import { studio } from './try.mjs';

const WORLD = [256, 96, 256], UP = { axis: 1, grow: 1 };
const solid = new Uint8Array(1024).fill(1, 1, 900);                      // from 900 on: blocks one can walk through
const world = { inside: (x, y, z) => x >= 0 && y >= 0 && z >= 0 && x < WORLD[0] && y < WORLD[1] && z < WORLD[2], get: (x, y) => (y < 8 ? 5 : 0) };
const body = { x: 10.5, y: 8, z: 10.5, half: 0.3, height: 1.8 };

test('counting cells agrees with making them, for every mode and also for flat boxes', () => {
  for (const [w, h, d] of [[1, 1, 1], [5, 1, 4], [1, 6, 1], [2, 2, 2], [3, 3, 3], [20, 10, 20], [7, 1, 1], [4, 9, 2]]) {
    const box = { min: [3, 4, 5], max: [2 + w, 3 + h, 4 + d] };
    for (const { id } of MODES) assert.equal(countCells(box, id), cellsOf(box, 7, id).length / 4, `${w} ${h} ${d} ${id}`);
  }
  assert.equal(countCells({ min: [0, 0, 0], max: [19, 9, 19] }, 'hollow'), 1408);
});

test('a drawn box grows out of the face, stays in the world and below the limit', () => {
  assert.deepEqual(drawnBox([10, 8, 10], [29, 8, 29], UP, 10, WORLD), { min: [10, 8, 10], max: [29, 17, 29] });
  assert.deepEqual(drawnBox([10, 7, 10], [5, 7, 12], { axis: 1, grow: -1 }, 3, WORLD), { min: [5, 5, 10], max: [10, 7, 12] });
  assert.deepEqual(drawnBox([10, 90, 10], [10, 90, 10], UP, 50, WORLD), { min: [10, 90, 10], max: [10, 95, 10] });
  assert.deepEqual(drawnBox([250, 8, 3], [270, 8, -9], UP, 1, WORLD), { min: [250, 8, 0], max: [255, 8, 3] });
  const most = drawnBox([0, 0, 0], [127, 0, 127], UP, 96, WORLD);
  assert.ok(volumeOf(most) <= LIMIT.volume, `${volumeOf(most)}`);
  assert.deepEqual(sizeOf(most), [128, 16, 128]);
});

test('the plane to draw in is the face, and in the open air the one that looks at the player', () => {
  assert.equal(mainAxis([0.2, -0.1, -0.9]), 2);
  const wall = { kind: 'block', normal: [0, 0, 1], point: [3.2, 9.1, 51], dir: [0, 0, -1] };
  assert.deepEqual(planeOf(wall, false), { axis: 2, value: 51, grow: 1 });
  assert.deepEqual(planeOf(wall, true), { axis: 2, value: 51, grow: -1 });
  assert.deepEqual(planeOf({ kind: 'air', normal: [0, 1, 0], point: [3, 9, 40], dir: [0.1, 0.2, -0.97] }, false), { axis: 2, value: 40, grow: -1 });
});

test('nobody is closed in: not at the feet, not at the head, but the ground under them is free to build', () => {
  const cube = makeCell(5);
  assert.equal(touches(10, 8, 10, cube, body), true);
  assert.equal(touches(10, 9, 10, cube, body), true);
  assert.equal(touches(10, 7, 10, cube, body), false);
  assert.equal(touches(10, 10, 10, cube, body), false);
  assert.equal(touches(11, 8, 10, cube, body), false);
  assert.equal(touches(11, 8, 10, cube, { ...body, x: 10.9 }), true, 'a shoulder in the next cell counts');
  assert.equal(touches(10, 8, 10, makeCell(5, SHAPE.PANEL, 0), body), false, 'a panel at the edge of the cell leaves room');
  assert.equal(bodyIn(10, 8, 10, makeCell(950), [body], solid), null, 'water closes nobody in');
  assert.equal(bodyIn(10, 8, 10, 0, [body], solid), null);
});

test('trim leaves out bodies, the outside and, when taking away, what is empty already', () => {
  const box = { min: [9, 8, 9], max: [11, 10, 11] }, all = cellsOf(box, 5, 'full'), { cells, met } = trim(all, { world, bodies: [body], solid });
  assert.equal(all.length / 4 - cells.length / 4, 2);
  assert.equal(met, body);
  assert.equal(trim([-1, 8, 0, 5, 0, 8, 0, 5], { world, bodies: [], solid }).cells.length, 4);
  assert.deepEqual(trim([4, 7, 4, 0, 4, 8, 4, 0], { world, bodies: [body], solid, remove: true }).cells, [4, 7, 4, 0]);
});

test('all eight shapes face sensibly on the floor, at a wall and under a ceiling', () => {
  const look = [0.1, -0.3, -0.95], at = (shape, normal, height = 0) => orient(5, shape, { look, normal, height });
  const floor = [0, 1, 0], wall = [0, 0, 1], ceiling = [0, -1, 0];
  for (let shape = 0; shape < 8; shape++) assert.equal(cellFlip(at(shape, floor)), 0, `shape ${shape} stands on the floor`);
  for (const shape of [SHAPE.SLAB, SHAPE.STAIRS, SHAPE.SLOPE, SHAPE.PLATE, SHAPE.CORNER]) assert.equal(cellFlip(at(shape, ceiling)), 1, `shape ${shape} hangs from the ceiling`);
  for (const shape of [SHAPE.STAIRS, SHAPE.SLOPE]) for (const normal of [floor, wall, ceiling]) assert.equal(cellRot(at(shape, normal)), 2, 'rises away from the player');
  const [panel] = cellBoxes(at(SHAPE.PANEL, wall));
  assert.ok(panel[5] <= 0.125, 'a panel lies against the wall that was clicked');
  assert.equal(cellFlip(at(SHAPE.SLAB, wall, 0.8)), 1);
  assert.equal(cellFlip(at(SHAPE.SLAB, wall, 0.2)), 0);
});

test('a hollow box takes one press, one drag and the wheel, and one step back', { timeout: 600000 }, async () => {
  await studio(async ({ app, aim, key, page, wait, s, second }) => {
    const count = () => app(a => { const w = a.voxels.world; let n = 0; for (let x = 40; x < 90; x++) for (let z = 40; z < 90; z++) for (let y = 8; y < 30; y++) if (w.get(x, y, z)) n++; return n; });
    const news = () => app(() => window.placed.splice(0));
    await app(a => { window.placed = []; a.bus.on('build:edit', e => window.placed.push(e.entry.id)); });

    // Nobody is walled in, oneself first.
    await aim([64.05, 8, 71.9]);
    await page.mouse.down(); await page.mouse.up();
    await wait(150);
    assert.equal(await count(), 0);

    [...s.kernel.rooms.all()[0].players.values()][0].teleport(64, 22, 98);
    await wait(400);
    await app(a => { if (a.player.mode !== 'fly') a.player.toggleFly(); });
    await wait(300);
    const bob = await second('Bob', { at: [70, 8, 85, 0, 0] });
    await bob.app(a => { window.seen = 0; a.bus.on('edit', e => { if (e.by) window.seen += e.cells.length / 4; }); });

    await key('2'); await key('g');
    await aim([54.5, 8, 60.5]);
    await page.mouse.down();
    await wait(250);
    await aim([73.5, 8, 79.5]);
    await app(a => { for (let i = 0; i < 9; i++) a.engine.canvas.dispatchEvent(new WheelEvent('wheel', { deltaY: -100, bubbles: true, cancelable: true })); });
    await wait(150);
    assert.match(await app(() => document.querySelector('.build-tag').textContent), /^20 × 10 × 20\s*1,408 blocks, hollow$/);
    await page.mouse.up();
    await wait(400);
    assert.equal(await count(), 1408);
    assert.equal(new Set(await news()).size, 1, 'one entry of the history');
    assert.equal(await bob.app(() => window.seen), 1408, 'a friend gets every block');
    await page.keyboard.press('Control+z');
    await wait(400);
    assert.equal(await count(), 0);

    // Drawing and changing one's mind leaves nothing, not even the block of the press.
    await aim([54.5, 8, 60.5]);
    await page.mouse.down();
    await wait(250);
    await aim([60.5, 8, 66.5]);
    await page.mouse.down({ button: 'right' }); await page.mouse.up({ button: 'right' }); await page.mouse.up();
    await wait(250);
    assert.equal(await count(), 0);

    // From far above, the ground is too far away; it is not open air six metres ahead.
    const kind = () => app(a => a.use('build').aim.kind);
    [...s.kernel.rooms.all()[0].players.values()].find(p => p.name !== 'Bob').teleport(64, 75, 98);
    await wait(400);
    await app(a => { if (a.player.mode !== 'fly') a.player.toggleFly(); });
    await wait(300);
    await aim([64, 8, 96]);
    assert.equal(await kind(), 'none');
    await aim([64, 110, 60]);
    assert.equal(await kind(), 'air');
  });
});
