// The hand stays in the flow: what somebody presses in their first minutes, one thing after the other, and what has to be in the hand each time.
import test from 'node:test';
import assert from 'node:assert/strict';
import { signsOf } from '../client/place/signs.js';
import { studio } from './try.mjs';

test('a gamepad is told both buttons of a second meaning, a keyboard its key', () => {
  const pad = { 'build.prev': 'LB', 'build.next': 'RB', 'build.pad.tool': 'X', 'build.pad.extra': 'D-pad up', 'build.main': 'RT' }, keys = { 'build.tool': 'Z', 'build.extra': 'G' };
  const on = device => ({ input: { device, glyph: id => (device === 'pad' ? pad : keys)[id] ?? '' } });
  assert.deepEqual(['build.tool', 'build.extra', 'build.main', 'Wheel'].map(k => signsOf(on('pad'), k)), [['LB', 'X'], ['LB', 'D-pad up'], ['RT'], ['LB', 'RB']]);
  assert.deepEqual(['build.tool', 'build.extra', 'Wheel'].map(k => signsOf(on('keys'), k)), [['Z'], ['G'], ['Wheel']]);
});

test('a blueprint, then blocks: nothing stays open, nothing hangs at the crosshair, every slot keeps its shape', { timeout: 600000 }, async () => {
  await studio(async ({ app, aim, mouse, key, page, wait, s }) => {
    const tool = () => app(() => document.querySelector('.build-tool[aria-pressed=true]')?.getAttribute('aria-label') ?? null);
    const doing = () => app(() => { const el = document.querySelector('.build-doing'); return el.hidden ? null : el.textContent; });
    const open = () => app(a => a.ui.anyOpen()), count = () => app(a => { const w = a.voxels.world; let n = 0; for (let x = 30; x < 98; x++) for (let z = 30; z < 98; z++) for (let y = 8; y < 30; y++) if (w.get(x, y, z)) n++; return n; });

    // Nothing opens while one goes through the tools, and Z comes past the blueprints.
    const names = [], places = () => app(() => [...document.querySelectorAll('.build-tool')].map(b => Math.round(b.getBoundingClientRect().x)).join()), before = await places();
    for (let i = 0; i < 7; i++) { await key('z'); await wait(60); names.push(await tool()); assert.equal(await open(), false, names.at(-1)); assert.equal(await places(), before, 'every tool stays in its place'); }
    assert.deepEqual(names, ['Brush', 'Select', 'Symmetry', 'Things', 'Blueprints', 'Earth', 'Blocks']);
    await page.keyboard.press('Alt+Digit6'); await wait(60);
    assert.equal(await tool(), 'Blueprints');

    // From the shelf to the library, and a cottage into the world: one click, and the hand holds blocks again.
    await key('q'); await wait(a => a.ui.anyOpen());
    await app(() => document.querySelectorAll('.build-tool')[5].click()); await wait(() => document.querySelector('.build-plan-card'));
    await app(() => document.querySelector('.build-plan-card').click());
    await app(() => document.querySelector('.build-plan-do .primary').click());
    await wait(() => !document.querySelector('.build-doing').hidden);
    assert.equal(await open(), false, 'the shelf is closed as well');
    assert.equal(await app(() => document.activeElement?.tagName), 'BODY', 'and the keys belong to building');
    assert.match(await doing(), /^Putting down: /);
    assert.equal(await tool(), null, 'no other tool is lit');
    await aim([64.5, 8, 66.5]); await key('r');
    await mouse(); await wait(300);
    if (await doing()) await mouse();                                           // the first click only took the mouse, where the browser wants one for that
    await wait(500);
    const built = await count();
    assert.ok(built > 100, `${built} blocks stand`);
    assert.equal(await doing(), null);
    assert.equal(await tool(), 'Blocks');
    const { x, z } = await app(a => ({ x: a.player.x, z: a.player.z }));
    assert.equal(await app((a, p) => { const w = a.voxels.world; let n = 0; for (let y = 8; y < 14; y++) for (let i = -1; i < 2; i++) for (let k = -1; k < 2; k++) if (w.get(Math.floor(p.x) + i, y, Math.floor(p.z) + k)) n++; return n; }, { x, z }), 0, 'it stands in front of her, not around her');

    // With Shift the building stays in the hand for another one.
    await app(() => document.querySelectorAll('.build-tool')[5].click()); await wait(() => document.querySelector('.build-plan-card'));
    await app(() => document.querySelector('.build-plan-do .primary').click()); await wait(() => !document.querySelector('.build-doing').hidden);
    await aim([54.5, 8, 66.5]); await wait(200);
    await page.keyboard.down('Shift'); await mouse(); await page.keyboard.up('Shift'); await wait(500);
    assert.match(await doing() ?? '', /^Putting down: /, 'still in the hand');
    assert.ok(await count() > built, 'and a second one stands');
    await mouse('right'); await wait(60);
    assert.equal(await tool(), 'Blocks');

    // A flower alone can be taken away, and the ground under it stays.
    await app(a => { const n = a.reg.blocks.all().find(b => b.form === 'plant'); a.voxels.edit([66, 8, 76, n.num]); }); await wait(300);
    const at = y => app((a, h) => a.voxels.world.get(66, h, 76), y);
    const plant = await at(8), ground = await at(7);
    assert.ok(plant);
    await aim([66.5, 8.3, 76.5]); await wait(100); await mouse(); await wait(200);
    assert.equal(await at(8), plant, 'over its head one looks at the ground behind it, and builds there');
    await page.keyboard.press('Control+z'); await wait(300);
    await aim([66.5, 8, 76.5]); await wait(100); await mouse(); await wait(200);
    assert.notEqual(await at(8), plant, 'a block takes its place'); assert.equal(await at(9), 0, 'and does not stand on top of it');
    await page.keyboard.press('Control+z'); await wait(300);
    assert.equal(await at(8), plant);
    await mouse('right'); await wait(200);
    assert.equal(await at(8), 0, 'the flower is gone'); assert.equal(await at(7), ground, 'the ground is not');

    // A number brings a block from every tool that does nothing with one.
    for (const id of ['select', 'symmetry', 'plans', 'earth']) { await app((a, t) => a.use('build').use(t), id); await key('2'); await wait(40); assert.equal(await tool(), 'Blocks', id); }
    await app(a => a.use('build').use('select')); await aim([70.5, 8, 80.5]); await mouse(); await key('3'); await wait(40);
    assert.equal(await tool(), 'Select', 'half a selection is not thrown away');
    await mouse('right'); await app(a => a.use('build').use('blocks'));

    // Every slot has its own shape, and the shelf remembers them.
    const shape = () => app(() => document.querySelector('.build-style .build-under').textContent);
    const was = await shape(); await key('x'); await wait(40);
    const stairs = await shape(); assert.notEqual(stairs, was);
    await key('4'); await wait(40); assert.equal(await shape(), was);
    await key('3'); await wait(40); assert.equal(await shape(), stairs);

    // Nothing within reach is said, and stays to be read after a quick tap.
    [...s.kernel.rooms.all()[0].players.values()][0].teleport(64, 75, 98); await wait(500);
    await app(a => { if (a.player.mode !== 'fly') a.player.toggleFly(); }); await wait(200);
    await aim([64, 8, 96]); await page.mouse.down(); await page.mouse.up(); await wait(900);
    assert.equal(await app(() => { const t = document.querySelector('.build-tag'); return t.hidden ? '' : t.textContent; }), 'Look down at the ground close to you.');

    // F5: the same world, still building, the same tool.
    await app(a => a.use('build').use('earth')); await wait(100);
    await page.reload(); await page.waitForFunction(() => window.app?.store?.get('mode') === 'build', null, { timeout: 60000 });
    assert.equal(await page.evaluate(() => document.querySelector('.build-tool[aria-pressed=true]')?.getAttribute('aria-label')), 'Earth');
  });
});
