// The first block sits: hills that are half a block high, flowers in the crosshair, copies that are pushed into a wall, and the words that belong to it.
import test from 'node:test';
import assert from 'node:assert/strict';
import registerBlocks from '../../../shared/blocks.js';
import { SHAPE, makeCell } from '../../../shared/cells.js';
import { Registries } from '../../../shared/registry.js';
import { VoxelWorld, buildBlockInfo } from '../../../shared/voxel.js';
import { groundUnder, isSoil } from '../shared/ground.js';
import { pushAt, splits } from '../shared/transform.js';
import { studio } from './try.mjs';

const reg = new Registries();
registerBlocks(reg);
const num = id => reg.blocks.get(id).num, info = buildBlockInfo(reg);
const GRASS = num('core:grass'), BRICK = num('core:brick-red'), PLANK = num('core:plank-oak');

test('half a block of ground is filled under what stands on it, and nothing else is', () => {
  const world = new VoxelWorld([1, 1, 1]), put = (x, y, z, c) => world.set(x, y, z, c), half = n => makeCell(n, SHAPE.SLAB);
  for (let x = 0; x < 8; x++) { put(x, 0, 4, GRASS); put(x, 1, 4, half(GRASS)); }
  const under = (...cells) => groundUnder(world, info, cells);
  assert.deepEqual(under(1, 2, 4, BRICK), [1, 1, 4, GRASS]);
  assert.deepEqual(under(1, 2, 4, half(BRICK)), [1, 1, 4, GRASS], 'also under a slab');
  assert.deepEqual(under(1, 2, 4, makeCell(BRICK, SHAPE.SLAB, 0, true)), [], 'one that hangs at the top of its cell stands on nothing');
  assert.deepEqual(under(1, 3, 4, BRICK), [], 'nor one further up');
  assert.deepEqual(under(1, 2, 4, 0), [], 'taking away fills nothing');
  assert.deepEqual(under(1, 2, 4, BRICK, 1, 1, 4, BRICK), [], 'what is built there itself is not touched');
  put(2, 1, 4, half(PLANK)); put(3, 0, 4, BRICK); put(4, 0, 4, 0);
  assert.deepEqual(under(2, 2, 4, BRICK, 3, 2, 4, BRICK, 4, 2, 4, BRICK), [], 'a slab of planks in a row stays, and so does one of grass on a wall or in the air');
});

test('a pavement of slabs is filled under a house, and a slab that is no floor stays', () => {
  const world = new VoxelWorld([1, 1, 1]), put = (x, y, z, c) => world.set(x, y, z, c), half = makeCell(PLANK, SHAPE.SLAB), under = (...cells) => groundUnder(world, info, cells);
  for (let x = 0; x < 20; x++) for (let z = 0; z < 20; z++) put(x, 0, z, BRICK);
  put(3, 1, 3, half);
  assert.deepEqual(under(3, 2, 3, BRICK), [3, 1, 3, PLANK], 'a single one on level ground');
  assert.deepEqual(under(3, 2, 3, half, 3, 2, 3, makeCell(BRICK, SHAPE.PLATE)), [], 'boards above each other are a shelf');
  put(8, 1, 8, BRICK); put(9, 1, 8, BRICK); put(10, 1, 8, BRICK); put(9, 2, 8, half);
  assert.deepEqual(under(9, 3, 8, BRICK), [], 'a slit in a wall');
  put(14, 2, 14, half); put(15, 2, 14, half);
  assert.deepEqual(under(14, 3, 14, BRICK), [], 'a table for two');
  for (let x = 4; x < 9; x++) for (let z = 12; z < 17; z++) put(x, 5, z, half);
  assert.deepEqual(under(4, 6, 12, BRICK, 6, 6, 14, makeCell(BRICK, SHAPE.STAIRS, 1)), [4, 5, 12, PLANK, 6, 5, 14, PLANK], 'a floor upstairs, its corner as well');
  assert.deepEqual(under(6, 6, 14, makeCell(BRICK, SHAPE.SLAB, 0, true)), [], 'what hangs at the top of its cell');
});

test('soil is what a flower grows in', () => {
  assert.deepEqual(['core:grass', 'core:sand', 'core:brick-red', 'core:plank-oak', 'core:slate'].map(id => Boolean(isSoil(info.defs[num(id)]))), [true, true, false, false, false]);
});

test('only the axis that has a mirror can run through a block', () => {
  assert.deepEqual(['x', 'z', 'xz'].map(kind => splits({ kind, a: 4, b: 5 })), [false, true, true]);
  assert.deepEqual(['x', 'z', 'xz'].map(kind => splits({ kind, a: 5, b: 4 })), [true, false, true]);
});

test('what hangs is pushed away from whoever holds it, and never out of the world', () => {
  const world = [32, 32, 32], size = [3, 2, 1], look = [0.2, -0.3, -0.9];
  assert.deepEqual(pushAt([10, 5, 10], size, [0, 0, 1], look, 2, world), [10, 5, 8], 'into the wall');
  assert.deepEqual(pushAt([10, 5, 10], size, [-1, 0, 0], look, -2, world), [8, 5, 10], 'and nearer');
  assert.deepEqual(pushAt([10, 5, 10], size, [0, 1, 0], look, 3, world), [10, 5, 7], 'over a floor the way one looks');
  assert.deepEqual(pushAt([10, 5, 10], size, [0, 0, 1], look, 60, world), [10, 5, 0]);
  assert.deepEqual(pushAt([10, 5, 10], size, [1, 0, 0], look, -60, world), [29, 5, 10]);
});

test('the first block sits on the ground, a flower does not catch it, a copy goes into the wall, and the keys say so', { timeout: 600000 }, async () => {
  await studio(async ({ app, aim, mouse, key, page, wait, s, world }) => {
    const strip = () => app(() => [...document.querySelectorAll('.build-strip .build-key:not([hidden])')].map(b => b.innerText.replace(/\s+/g, ' ').trim()));
    const get = (...p) => app((a, q) => a.voxels.world.get(...q), p), set = async (...cells) => { await app((a, list) => { a.voxels.edit(list); }, cells); await wait(300); };
    const [grass, slab, flower] = await app(a => { const b = a.reg.blocks.all(), g = b.find(q => q.id === 'core:grass').num; return [g, g | 1 << 10, b.find(q => q.form === 'plant').num]; });

    // No mouse has moved so far as this page knows, or one has: either way the signs are those of one hand.
    const bare = await app(a => a.input.mouse === false);
    assert.match((await strip())[0], bare ? /^\[ / : /^Left click/);

    // Half a block of meadow: the block stands on what one sees, and one step takes both back.
    const field = [];
    for (let x = 62; x < 67; x++) for (let z = 66; z < 69; z++) field.push(x, 8, z, grass, x, 9, z, slab);
    await set(...field);
    await aim([64.5, 9.5, 67.5]);
    await mouse(); await wait(300);
    assert.ok(await get(64, 10, 67) > 0); assert.equal(await get(64, 9, 67), grass, 'the ground under it is whole');
    assert.equal(await get(65, 9, 67), slab, 'and the meadow beside it as it was');
    const room = s.kernel.rooms.byWorld(world.id)[0];
    await wait(400); assert.equal(room.voxels.get(64, 9, 67), grass, 'for everybody');
    await key('u'); await wait(300);
    assert.deepEqual([await get(64, 10, 67), await get(64, 9, 67)], [0, slab], 'one step back');

    // Through a flower at the wall behind it; at its foot the flower gives way.
    await set(...field.map((v, i) => (i % 4 === 3 ? 0 : v)), 64, 8, 60, flower, ...[62, 63, 64, 65, 66].flatMap(x => [8, 9, 10, 11].flatMap(y => [x, y, 57, grass])));
    await aim([64.5, 8.5, 60.5]); await mouse(); await wait(300);
    assert.equal(await get(64, 8, 60), flower, 'the flower stands');
    assert.ok(await get(64, 8, 58) > 0, 'and the block stands at the wall behind it');
    await key('u'); await wait(300);
    await aim([64.5, 8, 60.5]); await mouse(); await wait(300);
    assert.notEqual(await get(64, 8, 60), flower, 'whoever looks at its foot means its place');

    // A flower stands in soil: a street takes it along in the same step, other soil does not.
    const ground = async id => { await app((a, name) => { a.use('build').edit([64, 7, 64, a.reg.blocks.get(name).num]); }, id); await wait(300); return get(64, 8, 64); };
    await set(64, 7, 64, grass, 64, 8, 64, flower);
    assert.equal(await ground('core:sand'), flower);
    assert.equal(await ground('core:brick-red'), 0);
    await key('u'); await wait(300);
    assert.equal(await get(64, 8, 64), flower, 'and one step brings both back');

    // In the air the line says how one comes down again.
    assert.equal((await strip()).some(t => /Down$/.test(t)), false);
    const line = () => app(() => document.querySelector('.build-strip').offsetHeight), high = await line();
    await key('f'); await wait(400);
    assert.equal(await line(), high, 'in one line');
    const flying = await strip();
    assert.ok(flying.some(t => /^Space Up$/.test(t)), flying.join(' | ')); assert.ok(flying.some(t => /^C Down$/.test(t)), 'and not with Ctrl, which steps aside');
    await key('f'); await wait(400);

    // The tools stay where they are, whichever is chosen.
    const places = () => app(() => [...document.querySelectorAll('.build-tool')].map(b => Math.round(b.getBoundingClientRect().x)).join());
    const before = await places(), names = [];
    for (let i = 0; i < 4; i++) { await key('z'); await wait(80); assert.equal(await places(), before); names.push(await app(() => document.querySelector('.build-name').textContent)); }
    assert.equal(names[0], 'Brush');
    await page.keyboard.press('Shift+z'); await wait(80);
    assert.equal(await app(() => document.querySelector('.build-name').textContent), names[2]);

    // A copy at a wall: with Shift the wheel pushes it in.
    await app(a => { const b = a.use('build'), size = [2, 1, 1]; b.use('stamp', { clip: { size, cells: new Uint16Array([5, 5]), props: [] }, title: 'Copy' }); });
    await aim([64.5, 10.5, 58]); await wait(300);
    assert.ok((await strip()).some(t => /Depth$/.test(t)));
    await page.keyboard.down('Shift'); await page.mouse.wheel(0, -100); await page.keyboard.up('Shift'); await wait(300);
    assert.match(await app(() => document.querySelector('.build-sel-label').textContent), /1 deeper/);
    await mouse(); await wait(400);
    assert.ok(await app(a => { const w = a.voxels.world; let n = 0; for (let x = 60; x < 69; x++) for (let y = 8; y < 13; y++) if ((w.get(x, y, 57) & 1023) === 5) n++; return n; }) === 2, 'both blocks are in the wall');

    // What was copied comes back into the hand with Ctrl+V, whatever is in the hand now.
    const tool = () => app(() => document.querySelector('.build-name').textContent), paste = () => page.keyboard.press('Control+v');
    await key('2'); await wait(80); assert.equal(await tool(), 'Blocks');
    await app(a => { a.__box = 0; a.bus.on('build:tool', e => { a.__box = e.tool.id; }); });
    await paste(); await wait(150);
    assert.ok((await app(a => a.ui.toasts?.length ?? [...document.querySelectorAll('.toast')].filter(t => /Nothing is copied yet/.test(t.textContent)).length)) > 0, 'and says so when there is nothing');
    await aim([64.5, 8, 62.5]); await mouse(); await wait(300);
    await app(a => a.use('build').use('select')); await wait(80);
    await mouse(); await wait(80); await mouse(); await wait(150);
    await page.keyboard.press('Control+c'); await wait(100);
    await key('3'); await key('3'); await wait(80); assert.equal(await tool(), 'Blocks');          // the first press chooses the block with which a selection is filled
    await paste(); await wait(150);
    assert.equal(await app(a => a.__box), 'stamp');
  });
});
