// The ghost sits where one looks, and every click gets an answer: what is seen through, what is kept off, what is said, and what is still there after F5.
import test from 'node:test';
import assert from 'node:assert/strict';
import { hands } from '../client/hands.js';
import { marqueeInTheWay, marqueeStays, overMarquee } from '../client/marquee.js';
import { condense } from '../client/company/history.js';
import { pack, packRows, unpack, unpackRows } from '../client/company/remember.js';
import { offerWorld } from '../client/place/index.js';
import { signsFor, signsOf, spoken } from '../client/place/signs.js';
import { emptyClip, packClip } from '../shared/clip.js';
import { MSG } from '../shared/ids.js';
import { blockedCells, blocksBox } from '../shared/keepout.js';
import { Progress, standsIn } from '../shared/raising.js';
import { createIndex, find, isCalled } from '../shared/search.js';
import { holdAt, swallows } from '../shared/transform.js';
import { studio } from './try.mjs';

const SLOT = [4.1, 5, 1.2], slot = (more = {}) => ({ x: 50, y: 8, z: 50, yaw: 0, scale: 1, ...more });

test('a house keeps off the marquee and the steps in front of it, however it is turned', () => {
  const meets = (p, x, z, size = [6, 5, 6], y = 8) => blocksBox(p, SLOT, [x, y, z], size);
  assert.equal(meets(slot(), 47, 47), true, 'over it');
  assert.equal(meets(slot(), 47, 51), true, 'right in front of the slot'); assert.equal(meets(slot(), 47, 53), false, 'a few steps ahead one may build');
  assert.equal(meets(slot(), 47, 43), false, 'behind its back there is no need for room');
  assert.equal(meets(slot({ yaw: Math.PI }), 47, 43), true, 'turned around, the front is there');
  assert.equal(meets(slot({ yaw: Math.PI / 2 }), 51, 47), true); assert.equal(meets(slot({ yaw: Math.PI / 2 }), 53, 47), false);
  assert.equal(meets(slot(), 47, 47, [6, 5, 6], 13), false, 'above its lamps'); assert.equal(meets(slot(), 47, 47, [6, 5, 6], 3), false, 'and in the ground below');
  const gate = emptyClip([12, 8, 12]);
  for (let y = 0; y < 8; y++) for (const x of [0, 11]) gate.cells[x + 12 * (5 + 12 * y)] = 7;
  assert.equal(blocksBox(slot(), SLOT, [44, 8, 45], gate.size), true);
  assert.equal(blockedCells(slot(), SLOT, [44, 8, 45], gate), false, 'an own gate may stand around it: only its blocks count');
  gate.cells[6 + 12 * (5 + 12 * 1)] = 7;
  assert.equal(blockedCells(slot(), SLOT, [44, 8, 45], gate), true);
});

test('the marquee that is carried along is not in its own way, and the sentence knows whose it is', () => {
  const app = (me, props = [slot()]) => ({ reg: { props: { get: () => ({ size: SLOT }) } }, props: { all: () => props }, store: { get: k => (k === 'world' ? { ownerId: 'ann' } : { id: me }) } });
  const clip = emptyClip([6, 5, 6]); clip.cells.fill(7);
  assert.equal(overMarquee(app('ann'), clip, [47, 8, 47]), true);
  assert.equal(overMarquee(app('ann'), clip, [47, 8, 47], { except: { min: [46, 8, 46], max: [53, 12, 53] } }), false);
  assert.equal(overMarquee(app('ann', []), clip, [47, 8, 47], { whole: true }), false);
  assert.match(marqueeInTheWay(app('ann')), /^Your marquee/); assert.match(marqueeInTheWay(app('bob')), /^The marquee/); assert.match(marqueeStays(app('ann')), /^Your marquee stays/);
});

test('the larger it is, the further away it stands, and it never swallows whoever holds it', () => {
  const world = [256, 96, 256], gap = size => {
    const eye = { x: 100.5, y: 8, z: 100.5, dir: [0, -0.8, -1] }, at = holdAt(size, [100, 8, 99], [0, 1, 0], 0, world, eye);
    assert.equal(swallows(at, size, eye), false, `${size}`);
    return eye.z - (at[2] + size[2]);
  };
  const shed = gap([5, 4, 5]), house = gap([13, 12, 10]), tower = gap([13, 27, 13]);
  assert.ok(shed >= 2 && house > shed + 2 && tower >= house, `${shed} ${house} ${tower}`);
});

test('steps survive the page: runs in both directions, order, things, and nothing of another person or world', () => {
  const cells = [];
  for (let x = 10; x < 40; x++) cells.push(x, 8, 20, 0, 5);
  for (let y = 20; y > 9; y--) cells.push(3, y, 3, 9, 0);
  cells.push(100, 40, 100, 1, 2, 7, 7, 7, 4, 4);                                   // the last one was refused and is no row
  const sum = condense(cells), runs = packRows(sum), back = unpackRows(runs, 0);
  assert.equal(runs.length / 7, 3, 'three runs, not 42 rows');
  assert.deepEqual([back.n, [...back.at], [...back.from], [...back.to]], [sum.n, [...sum.at.subarray(0, sum.n * 3)], [...sum.from.subarray(0, sum.n)], [...sum.to.subarray(0, sum.n)]]);

  const step = (label, more = {}) => ({ entry: { label, at: 1, cells, things: [], ...more }, sum: null, things: null });
  const lamp = { do: 'place', prop: { id: 'old', type: 't:lamp', x: 1, y: 2, z: 3, yaw: 0, scale: 1, data: {} } };
  const text = pack({ me: 'ann', world: 'w1', undos: [step('one'), step('two', { careful: true, things: [lamp] })], redos: [step('three')] }, what => JSON.parse(JSON.stringify(what).replace('"old"', '"new"')));
  const was = unpack(text, { me: 'ann', world: 'w1' });
  assert.deepEqual([was.undos.map(s => s.entry.label), was.redos.map(s => s.entry.label)], [['one', 'two'], ['three']]);
  assert.equal(was.undos[1].entry.careful, true); assert.equal(was.undos[1].things[0].what.prop.id, 'new', 'things under the name they have now');
  assert.deepEqual([was.undos[0].sum.out[0], was.redos[0].sum.out[0]], [0, 1]);
  assert.equal(unpack(text, { me: 'bob', world: 'w1' }), null); assert.equal(unpack(text, { me: 'ann', world: 'w2' }), null); assert.equal(unpack('{', { me: 'ann', world: 'w1' }), null); assert.equal(unpack(null, {}), null);
});

test('what is kept of the steps stays small: the newest come first, and a hole ends the list', () => {
  const noise = n => { const out = []; for (let i = 0; i < n; i++) out.push(i * 2 % 200, i % 90, i * 7 % 200, 0, 1 + i % 900); return out; };
  const step = (label, n) => ({ entry: { label, at: 1, cells: noise(n), things: [] }, sum: null, things: null });
  const text = pack({ me: 'a', world: 'w', undos: [step('old', 20), step('large', 5000), step('new', 20)], redos: [] }, undefined, 8000);
  assert.ok(text.length < 9000);
  assert.deepEqual(unpack(text, { me: 'a', world: 'w' }).undos.map(s => s.entry.label), ['new'], 'without the large one the old one could not be reached');
  assert.equal(pack({ me: 'a', world: 'w', undos: [], redos: [] }), null);
});

test('who builds with the keyboard alone is shown its keys, and the mouse brings its own signs back', () => {
  const keys = { 'build.main': 'Left click', 'build.bare.main': '[', 'build.bare.prev': '=', 'build.bare.next': '-', 'build.turn': 'R' }, held = new Set();
  const app = { input: { device: 'keys', glyph: id => keys[id] ?? '', held: id => held.has(id) } };
  hands.mouse();
  assert.deepEqual([signsOf(app, 'build.main'), signsOf(app, 'Wheel')], [['Left click'], ['Wheel']]);
  held.add('look.left');                                                            // turning the view with a key is enough to know
  assert.deepEqual([signsOf(app, 'build.main'), signsOf(app, 'Wheel'), signsOf(app, 'build.turn')], [['['], ['=', '-'], ['R']]);
  assert.deepEqual(signsFor(app, ['Shift', 'Wheel']), ['Shift', '=', '-']);
  assert.equal(spoken(app, 'Hold [[build.main]], not [[build.turn]].'), 'Hold [[build.bare.main]], not [[build.turn]].');
  held.clear(); hands.mouse();
  assert.equal(spoken(app, 'Hold [[build.main]].'), 'Hold [[build.main]].');
  app.input.mouse = false;
  assert.deepEqual(signsOf(app, 'build.main'), ['['], 'as long as no mouse has been seen there may be none');
  app.input.mouse = true;
  assert.deepEqual(signsOf(app, 'build.main'), ['Left click']);
});

test('a planter is a planter and no plaster, and a slip of the pen is still forgiven', () => {
  const def = (kind, title, tags = []) => ({ kind, def: { id: `t:${title}`, title, category: 'Home', tags, color: '#888888' } });
  const index = createIndex([def('block', 'Rose plaster'), def('block', 'Cream plaster'), def('prop', 'Planter'), def('prop', 'Low planter')]), names = q => find(index, q).map(r => r.def.title);
  assert.deepEqual(names('planter').sort(), ['Low planter', 'Planter']); assert.equal(names('planter')[0], 'Planter', 'the exact name first');
  assert.ok(names('plastr').includes('Rose plaster'));
  assert.equal(isCalled({ title: 'Low planter' }, 'planters'), true); assert.equal(isCalled({ title: 'Rose plaster' }, 'planter'), false);
});

test('a Raising knows who stands in its way, and names its last blocks', () => {
  const clip = emptyClip([5, 4, 5]); clip.cells.fill(6);
  const p = new Progress(clip, [10, 8, 10], () => 0);
  assert.deepEqual(p.under({ x: 12.5, y: 8, z: 12.5 }), { min: [12, 8, 12], max: [12, 9, 12] }, 'feet and head');
  assert.equal(p.under({ x: 20, y: 8, z: 12.5 }), null); assert.ok(standsIn({ x: 12.5, y: 8, z: 12.5 }, 12, 9, 12));
  assert.deepEqual(p.last(20), []);
  for (let y = 8; y < 12; y++) for (let z = 10; z < 15; z++) for (let x = 10; x < 15; x++) if (!(x === 12 && z === 12 && y < 10)) p.look(x, y, z, 6);
  assert.deepEqual(p.last(20), [12, 8, 12, 12, 9, 12]);
  p.look(12, 8, 12, 6);
  assert.deepEqual(p.under({ x: 12.5, y: 8, z: 12.5 }), { min: [12, 9, 12], max: [12, 9, 12] });
});

test('building where one may not leads to the own world first, the lit one before the dark one', async () => {
  const asked = [], went = [], on = {}, card = (id, more = {}) => ({ id, name: `World ${id}`, mine: true, lit: false, updated: 1, ...more });
  const run = async (cards, answer) => {
    const app = {
      bus: { on: (e, f) => { on[e] = f; } }, log: { error: m => assert.fail(m) }, store: { get: () => ({ id: 'city' }) }, travel: { to: async id => went.push(id) },
      net: { request: async () => { if (!cards) throw new Error('late'); return { cards }; } }, tryUse: () => ({ create: async () => went.push('new') }),
      ui: { toast: m => assert.fail(m), dialog: async d => { asked.push(d.actions.map(a => (a.primary ? `*${a.label}` : a.label))); return { action: answer }; } },
    };
    offerWorld(app);
    await on['build:refused']({ why: 'This place belongs to everybody.' });
  };
  await run([card('new', { updated: 9 }), card('lit', { lit: true }), card('city', { lit: true, updated: 99 }), card('theirs', { lit: true, mine: false })], 'go');
  await run([], 'create'); await run(null, 'later');
  assert.deepEqual(asked, [['Not now', 'Make another', '*Go to World lit'], ['Not now', '*Make a world'], ['Not now', '*Make a world']]);
  assert.deepEqual(went, ['lit', 'new']);
});

test('blocks look through a bush, a click takes a boulder, keys do what the mouse does, and F5 forgets nothing', { timeout: 600000 }, async () => {
  await studio(async ({ app, aim, mouse, key, page, wait, s }) => {
    const { props } = s.kernel.rooms.all()[0], build = id => app((a, t) => a.use('build').use(t), id), at = (...c) => page.evaluate(q => window.app.voxels.world.get(...q), c);   // asked of the page itself: after F5 app() still means the old one
    const over = () => app(a => { const { aim: q } = a.use('build'); return [q.kind, q.prop?.type ?? null]; }), said = () => app(() => { const t = document.querySelector('.build-tag'); return t.hidden ? '' : t.textContent; });
    const tool = () => app(() => document.querySelector('.build-tool[aria-pressed=true]')?.getAttribute('aria-label') ?? null), count = type => app((a, t) => a.props.all(t).length, type);
    const stands = async (n, type) => page.waitForFunction(([k, t]) => window.app.props.all(t).length === k, [n, type], { timeout: 5000 });
    const turns = (x, y, z, full) => page.waitForFunction(([c, f]) => (window.app.voxels.world.get(...c) !== 0) === f, [[x, y, z], full], { timeout: 5000 });

    // A bush has a box around it that nobody sees. Blocks look through it, things point at it.
    props.add({ type: 'core:bush', x: 56.5, y: 8, z: 66.5 }); await stands(1, 'core:bush');
    await aim([56.5, 8.5, 66.5]); await wait(100);
    for (const id of ['blocks', 'brush', 'select', 'symmetry', 'earth']) { await build(id); await wait(40); assert.deepEqual(await over(), ['block', null], id); }
    await build('things'); await wait(40); assert.deepEqual(await over(), ['prop', 'core:bush']);

    // A boulder in the way: one click, and one step back.
    await build('blocks');
    props.add({ type: 'core:rock', x: 60.5, y: 8, z: 66.5 }); await stands(1, 'core:rock');
    await aim([60.5, 8.6, 66.5]); await mouse('right');
    if (await count('core:rock') && !(await app(() => !!document.pointerLockElement))) await mouse('right');       // the first click only took the mouse, where the browser wants one for that
    await stands(0, 'core:rock'); await wait(300);
    await key('u'); await stands(1, 'core:rock');
    assert.equal(await count('core:rock'), 1);

    // One looks through a bush to build, but at it to take it away or to pick it up: not at the wall behind.
    await aim([56.5, 8.5, 66.5]); const ground = await at(56, 7, 66), below = () => app(a => [...a.use('build').aim.cell]), cell = await below(), was = await at(...cell);
    await mouse('middle'); assert.deepEqual([await app(a => a.use('build').selected().id), await tool()], ['core:bush', 'Things'], 'the eyedropper takes the bush');
    await build('blocks'); await mouse('right'); await stands(0, 'core:bush');
    assert.deepEqual([await at(56, 7, 66), await at(...cell)], [ground, was], 'and nothing of the ground went with it');
    await key('u'); await stands(1, 'core:bush'); await wait(200);

    // What the server refuses before the button is up is no step: the next one to take back is a real one.
    let shut = false;
    s.kernel.worlds.guard(({ action, detail }) => (shut && action === 'build' && detail?.cells ? 'Not here.' : undefined));
    await aim([66.5, 8, 66.5]); await mouse(); await turns(66, 8, 66, true);
    shut = true; await aim([72.5, 8, 66.5]); await mouse('left', 400); await turns(72, 8, 66, false); shut = false;
    await key('u'); await turns(66, 8, 66, false);

    // Without a mouse.
    await aim([70.5, 8, 66.5]);
    await page.keyboard.press('BracketLeft'); await turns(70, 8, 66, true);
    const block = await at(70, 8, 66); assert.ok(block, 'a key places');
    assert.match(await app(() => document.querySelector('.build-strip').textContent), /\[Place, hold/, 'and the line above the bar names it');
    await aim([70.5, 8.5, 66.9]); await page.keyboard.press('BracketRight'); await turns(70, 8, 66, false);
    await key('u'); await turns(70, 8, 66, true); assert.equal(await at(70, 8, 66), block);
    await aim([76.5, 8, 66.5]); await page.keyboard.down('BracketLeft'); await wait(80); await aim([78.5, 8, 66.5]); await wait(250);
    await page.keyboard.press('Equal'); await page.keyboard.press('Equal'); await page.keyboard.press('Minus'); await wait(60); await page.keyboard.up('BracketLeft'); await wait(300);
    assert.deepEqual([!!await at(77, 8, 66), !!await at(77, 9, 66), !!await at(77, 10, 66)], [true, true, false], 'higher, higher, lower: a wall of two');

    // A number: once for the material, twice for the tool Blocks.
    await build('brush'); await key('3'); await wait(40); assert.equal(await tool(), 'Brush');
    await key('4'); await wait(40); assert.equal(await tool(), 'Brush');
    await key('4'); await wait(40); assert.equal(await tool(), 'Blocks');

    // Clicks that find nothing say so.
    await build('select'); await mouse('right'); assert.equal(await said(), 'Nothing is selected.');
    await build('symmetry'); await mouse('right'); assert.equal(await said(), 'No mirror stands here yet.');

    // F5: the steps are still there. What somebody else has built over since stays.
    await build('blocks'); await wait(300);
    await page.reload(); await page.waitForFunction(() => window.app?.store?.get('mode') === 'build', null, { timeout: 60000 });
    assert.ok(await page.evaluate(() => !document.querySelector('.build-step').disabled), 'taking back is possible');
    s.kernel.rooms.all()[0].edit([77, 9, 66, 2]); await wait(200);
    await page.keyboard.press('u'); await page.waitForFunction(() => window.app.voxels.world.get(77, 8, 66) === 0, null, { timeout: 5000 });
    assert.equal(await at(77, 9, 66), 2, 'the block of somebody else stays');
    await page.keyboard.press('Shift+U'); await page.waitForFunction(() => window.app.voxels.world.get(77, 8, 66) !== 0, null, { timeout: 5000 });
    await page.keyboard.press('u'); await wait(400); await page.keyboard.press('u'); await wait(400);
    assert.equal(await at(70, 8, 66), 0, 'and the step before that');
  });
});

test('the tool Ground answers a click into the sky, and with the largest letters every tool is in reach', { timeout: 600000 }, async () => {
  await studio(async ({ app, mouse, page, wait }) => {
    await app(a => { a.use('build').use('ground'); a.player.pitch = 0.9; }); await wait(200);
    const said = () => app(() => { const t = document.querySelector('.build-tag'); return t.hidden ? '' : t.textContent; });
    for (const button of ['left', 'right']) {
      await app(() => { document.querySelector('.build-tag').hidden = true; });
      await mouse(button); if (!(await said())) await mouse(button);                 // the first click may only take the mouse
      assert.equal(await said(), 'Look down at the ground close to you.', button);
    }
    await app(a => { a.use('build').use('blocks'); a.settings.set('ui.textSize', 1.3); }); await page.setViewportSize({ width: 1280, height: 720 }); await wait(500);
    const { hidden, name, wide } = await app(() => {
      const bar = document.querySelector('.build-bar').getBoundingClientRect(), tools = [...document.querySelectorAll('.build-bar .build-tool')], held = document.querySelector('.build-held');
      const out = tools.filter(t => { const r = t.getBoundingClientRect(), top = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); return r.right > bar.right || !t.contains(top); });
      return { hidden: out.map(t => t.getAttribute('aria-label')), name: held.scrollWidth <= held.clientWidth + 1, wide: held.clientWidth };
    });
    assert.deepEqual(hidden, []); assert.ok(name && wide > 60, `the name of the block is readable, ${wide} px`);
  }, { only: ['core', 'build', 'terrain', 'logic'] });
});

test('whoever holds the key at a Raising goes on by themselves when the last one has stepped aside', { timeout: 600000 }, async () => {
  await studio(async ({ app, page, wait, world, s }) => {
    const clip = emptyClip([3, 1, 1]); clip.cells.fill(6);
    const bob = await s.client({ name: 'Bob' }); await bob.enter(world.slug);
    const body = [...s.kernel.rooms.all()[0].players.values()].find(p => p.id === bob.me.id);
    body.teleport(65.5, 8, 69.5, 0); await wait(300);
    await app(async (a, [msg, packed]) => { const { card } = await a.net.request(msg.SAVE, { title: 'Kerb', clip: packed, shared: false }); await a.net.request(msg.RAISE, { id: card.id, at: [64, 8, 69], turns: 0, mirror: '' }); }, [MSG, packClip(clip)]);
    await page.waitForFunction(() => /0 of 3/.test(document.querySelector('.build-raise')?.textContent ?? ''), null, { timeout: 10000 });
    const text = () => app(() => document.querySelector('.build-raise').textContent);
    await page.waitForFunction(() => window.app.interact.current?.()?.id.startsWith('build.site.'), null, { timeout: 20000 });      // a key that is down before the prompt is there does not count for it
    await page.keyboard.down('e');
    await page.waitForFunction(() => /2 of 3/.test(document.querySelector('.build-raise').textContent), null, { timeout: 20000 }); await wait(1000);
    assert.match(await text(), /2 of 3/, 'and no further'); assert.match(await text(), /Bob stands where blocks belong/);
    body.teleport(80.5, 8, 80.5, 0);
    await page.waitForFunction(() => window.app.voxels.world.get(65, 8, 69) !== 0, null, { timeout: 6000 });
    await page.keyboard.up('e');
  }, { build: false });
});

test('a blueprint does not go over the marquee, and says why', { timeout: 600000 }, async () => {
  await studio(async ({ app, aim, mouse, page, wait, s }) => {
    const room = s.kernel.rooms.all()[0], blocks = () => app(a => { const w = a.voxels.world; let n = 0; for (let x = 40; x < 90; x++) for (let z = 40; z < 80; z++) for (let y = 8; y < 24; y++) if (w.get(x, y, z)) n++; return n; });
    for (const p of room.props.all('worlds:slot')) room.props.remove(p.id);
    room.props.add({ type: 'worlds:slot', x: 64.5, y: 8, z: 56.5, yaw: 0 }); await wait(400);
    await app(a => a.use('build').use('plans')); await app(a => a.use('build').blueprints.open()); await page.waitForSelector('.build-plan-do .primary');
    await app(() => document.querySelector('.build-plan-do .primary').click()); await page.waitForFunction(() => !document.querySelector('.build-doing').hidden);
    await aim([64.5, 8, 60.5]); await wait(300);
    const before = await blocks(), label = () => app(() => { const t = document.querySelector('.build-sel-label'); return t.hidden ? '' : t.dataset.tone + t.textContent; });
    assert.equal(await label(), 'roseThe marquee is in the way.');
    await mouse(); await wait(200); await mouse(); await wait(400);
    assert.equal(await blocks(), before, 'nothing was built');
    assert.equal(await app(() => document.querySelector('.build-tag').textContent), 'The marquee is in the way. Look a few steps to one side.');
    await aim([90, 8, 70]); await wait(300); assert.match(await label(), /^teal/);
    await mouse(); await wait(900); assert.equal(await app(() => document.querySelector('.build-doing').hidden), true, 'elsewhere it stands');
    // A mirror adds a second house, and that one keeps off it as well.
    await aim([64.5, 8, 56.5]); await app(a => a.use('build').use('symmetry')); await aim([72, 8, 62]); await mouse(); await wait(200);              // the look decides which way the mirror stands
    assert.equal(await app(a => a.use('build').symmetry([80, 8, 60])[4]), 63, 'the mirror stands between the gate and the marquee');
    await app(a => a.use('build').use('plans')); await app(a => a.use('build').blueprints.open()); await page.waitForSelector('.build-plan-do .primary');
    await app(() => document.querySelector('.build-plan-do .primary').click()); await page.waitForFunction(() => !document.querySelector('.build-doing').hidden);
    const twins = async () => { const seen = []; for (const z of [64, 62, 60, 58]) { await aim([78.5, 8, z]); await wait(300); seen.push((await label()).startsWith('rose')); } return seen; };
    assert.ok((await twins()).includes(true), 'its twin would stand over the marquee');
    await app(a => a.use('build').use('symmetry')); await mouse('right'); await wait(200);
    assert.equal(await app(a => a.use('build').symmetry([80, 8, 60]).length), 4, 'the mirror is gone');
    await app(a => a.use('build').use('plans')); await app(a => a.use('build').blueprints.open()); await page.waitForSelector('.build-plan-do .primary');
    await app(() => document.querySelector('.build-plan-do .primary').click()); await page.waitForFunction(() => !document.querySelector('.build-doing').hidden);
    assert.ok(!(await twins()).includes(true), 'without a mirror the same places are free');
  }, { only: ['core', 'build', 'worlds'] });
});
