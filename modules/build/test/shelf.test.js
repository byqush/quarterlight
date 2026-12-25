// The shelf and the things: finding, remembering, the arithmetic of standing, what the forms send, and one journey through a real browser.
import test from 'node:test';
import assert from 'node:assert/strict';
import { server } from '../../../tools/testkit.mjs';
import { SWATCHES, kindOf, limitsOf, problem, stepOf } from '../client/shelf/fields.js';
import { RECENT, clean } from '../client/shelf/keep.js';
import { ROW, STEP, nextScale, rowSpots, rowStep, spotFor, towards, traps, wrap } from '../client/shelf/spot.js';
import { colorWords, createIndex, find } from '../shared/search.js';
import { studio } from './try.mjs';

test('the search finds everything by its name, with a typo, by colour and by use', async () => {
  const s = await server({ only: ['core', 'logic', 'build'] });
  try {
    const { blocks, props } = s.kernel.reg, index = createIndex([...blocks.all().map(def => ({ kind: 'block', def })), ...props.all().map(def => ({ kind: 'prop', def }))]);
    const place = (question, id) => find(index, question).findIndex(r => r.id === id), lost = [];
    for (const { def } of index.list) {
      const title = def.title.toLowerCase(), word = title.split(/[^a-zé]+/).sort((a, b) => b.length - a.length)[0];
      if (place(title, def.id) < 0 || place(title, def.id) > 7) lost.push(title);
      if (word.length < 5) continue;
      const typo = title.replace(word, word.slice(0, 3) + word.slice(4));
      if (place(typo, def.id) < 0) lost.push(typo);
    }
    assert.deepEqual(lost, []);
    assert.ok(index.list.every(e => !e.def.hidden));
    assert.deepEqual(find(index, 'xyzzyq'), []);
    assert.ok(find(index, 'red').slice(0, 6).every(r => /red|rose|brick|rust|cherry|crimson/i.test(r.def.title) || colorWords(r.def.color).includes('red')));
    assert.equal(find(index, 'brick stairs')[0].shape, 2);
    assert.ok(find(index, 'lamp').some(r => r.id === 'core:lamp-street'));

    // Every field of every thing has a control, and whatever the control can send is taken by the server.
    const world = await s.kernel.worlds.create({ name: 'Forms', template: 'core:studio', ownerId: null, visibility: 'public', rules: { build: 'everyone' } });
    const ann = await s.client({ name: 'Ann' });
    await ann.enter(world.slug);
    const room = s.kernel.rooms.all().find(r => r.world.id === world.id), seen = new Set();
    for (const def of props.all().filter(d => !d.hidden && d.fields?.length)) {
      const { prop } = await ann.request('prop.place', { type: def.id, x: 64, y: 8, z: 64 });
      const values = def.fields.map(f => {
        const rule = def.schema[f.key], kind = kindOf(f, prop.data[f.key], rule), limits = limitsOf(rule), min = f.min ?? limits.min, max = f.max ?? limits.max;
        seen.add(f.type);
        assert.ok(kind, `${def.id}: ${f.key} has no control`);
        if (kind === 'number') assert.ok(stepOf(f, { type: limits.type, min, max }) > 0, `${def.id}: ${f.key}`);
        const list = { toggle: [true, false], color: SWATCHES, choice: (f.options ?? []).map(o => o?.value ?? o), number: [min, max].filter(Number.isFinite), text: ['', 'Tea at nine'], area: ['', limits.type === 'text' ? 'Tea\nat nine' : 'Tea at nine'], world: ['', world.id] }[kind];
        const good = list.filter(v => problem(def, f, v) === '');
        assert.ok(good.length === list.length || kind === 'text' || kind === 'area', `${def.id}: ${f.key} offers what cannot be saved: ${problem(def, f, list.find(v => problem(def, f, v)))}`);
        return [f.key, good];
      });
      for (let i = 0; i < 2; i++) {
        const data = Object.fromEntries(values.map(([k, list]) => [k, list[i % list.length]]));
        await ann.request('prop.update', { id: prop.id, patch: { data } });
        for (const [k, v] of Object.entries(data)) assert.equal(room.props.get(prop.id).data[k], v, `${def.id}: ${k}`);
      }
      await ann.request('prop.remove', { ids: [prop.id] });
    }
    for (const type of ['text', 'color', 'toggle', 'world', 'number', 'choice']) assert.ok(seen.has(type), type);
  } finally { await s.stop(); }
});

test('a value that the server would refuse is explained in words', () => {
  const def = { schema: { rest: 'int:1..60', name: 'string:1..8' } };
  assert.equal(problem(def, { key: 'rest' }, 5), '');
  assert.equal(problem(def, { key: 'rest' }, 90), 'This must be between 1 and 60.');
  assert.equal(problem(def, { key: 'rest' }, 1.5), 'This must be a whole number.');
  assert.equal(problem(def, { key: 'name' }, ''), 'This must not be empty.');
});

test('damaged memories never cost more than themselves', () => {
  const known = (kind, id) => id.startsWith('core:');
  for (const raw of [null, undefined, 7, 'x', [], {}, { slots: 'no', favourites: { a: 1 }, recent: 3, slot: 99 }]) {
    const { styles, ...rest } = clean(raw, known);
    assert.deepEqual(rest, { slots: null, slot: 0, favourites: [], recent: [] });
    assert.deepEqual(styles, Array(9).fill({ shape: 0, turn: 0, tip: false }));
  }
  assert.deepEqual(clean({ styles: [[2, 3, 1], [9, -1, true], 'x', [4]] }, known).styles.slice(0, 5), [{ shape: 2, turn: 3, tip: true }, { shape: 0, turn: 0, tip: false }, { shape: 0, turn: 0, tip: false }, { shape: 4, turn: 0, tip: false }, { shape: 0, turn: 0, tip: false }]);
  const kept = clean({ slots: [['block', 'core:stone'], ['block', 'gone:away'], 5, null, ['egg', 'core:x'], ['prop', 'core:table']], slot: 5, favourites: [['block', 'core:a'], ['block', 'core:a'], [], ['prop', 'core:a']], recent: Array.from({ length: 40 }, (_, i) => ['block', `core:${i}`]) }, known);
  assert.equal(kept.slots.length, 9);
  assert.deepEqual(kept.slots.map(e => e?.id ?? null), ['core:stone', null, null, null, null, 'core:table', null, null, null]);
  assert.equal(kept.slot, 5);
  assert.equal(kept.favourites.length, 2);
  assert.equal(kept.recent.length, RECENT);
});

test('things stand on floors, cling to walls and say why they cannot', () => {
  const inside = (x, y, z) => x >= 0 && z >= 0 && x < 100 && z < 100 && y >= 0 && y < 50, out = {}, table = { size: [1, 1, 1] }, sign = { size: [1, 1, 0.1], mount: 'wall' };
  const at = (aim, def, more = {}) => ({ ...spotFor({ kind: 'block', dir: [0, -0.5, -1], ...aim }, def, { inside, floor: () => 8, ...more }, out) });
  let p = at({ point: [10.26, 8, 20.7], normal: [0, 1, 0] }, table, { snap: true });
  assert.deepEqual([p.x, p.y, p.z, p.yaw, p.ok], [10.5, 8, 20.5, 0, true]);
  assert.equal(at({ point: [10, 8, 20], normal: [0, 1, 0] }, table, { spin: STEP }).yaw, wrap(STEP));
  p = at({ point: [10, 11, 20], normal: [1, 0, 0] }, table);
  assert.ok(p.ok && p.y === 8 && p.x >= 10.5, 'beside the wall, on the floor');
  p = at({ point: [10, 11, 20], normal: [1, 0, 0] }, sign);
  assert.deepEqual([p.x, p.y, p.z, p.ok], [10, 10.5, 20, true]);
  assert.ok(Math.abs(p.yaw - Math.PI / 2) < 1e-4, 'it looks away from the wall');
  assert.equal(at({ point: [10, 8, 20], normal: [0, 1, 0] }, sign).ok, false);
  assert.equal(at({ point: [10, 11, 20], normal: [1, 0, 0] }, table, { floor: () => null }).why, 'Nothing to stand on');
  assert.equal(at({ point: [-3, 8, 20], normal: [0, 1, 0] }, table).why, 'The world ends here');
  assert.equal(at({ kind: 'none', point: [0, 0, 0], normal: [0, 1, 0] }, table).ok, false);
  assert.ok(Math.abs(towards(0.1, -1)) < 1e-9);
  const body = { x: 10, y: 8, z: 20, half: 0.3, height: 1.8 };
  assert.equal(traps(table, { x: 10.5, y: 8, z: 20, yaw: 0, scale: 1 }, body), true);
  assert.equal(traps(table, { x: 12, y: 8, z: 20, yaw: 0, scale: 1 }, body), false);
  assert.equal(traps({ ...table, colliders: 'none' }, { x: 10, y: 8, z: 20, yaw: 0, scale: 1 }, body), false);
});

test('a fence, a hedge and a lamp stand in rows, a table does not', () => {
  const fence = { size: [2, 1.1, 0.16], tags: ['border'] }, lamp = { size: [2, 5.6, 0.6], category: 'Lamps' }, first = { x: 10, z: 20, yaw: 0 };
  assert.equal(rowStep(fence, 1.5), 3); assert.equal(rowStep(lamp, 1), 4); assert.equal(rowStep({ size: [1, 1, 1], tags: [] }, 1), 0); assert.equal(rowStep({ ...lamp, mount: 'wall' }, 1), 0);
  assert.deepEqual(rowSpots(first, [10.4, 8, 20.3], 2, true), [first], 'a click is one');
  assert.deepEqual(rowSpots(first, [4.2, 8, 21], 2, true).map(p => [p.x, p.z, p.yaw]), [[10, 20, 0], [8, 20, 0], [6, 20, 0], [4, 20, 0]]);
  assert.deepEqual(rowSpots(first, [11, 8, 26.1], 2, true).map(p => [p.x, p.z, p.yaw]), [20, 22, 24, 26].map(z => [10, z, wrap(Math.PI / 2)]), 'across: all of them turn');
  assert.equal(rowSpots(first, [11, 8, 30], 4, false).at(-1).yaw, 0, 'lamps keep looking the same way');
  assert.equal(rowSpots(first, [500, 8, 20], 2, true).length, ROW);
  // Whichever way the first one was turned, the ends of two fences meet.
  for (const yaw of [0.3, 1.8, 4]) for (const end of [[14, 8, 20], [10, 8, 27], [5, 8, 12]]) {
    const row = rowSpots({ x: 10, z: 20, yaw }, end, 2, true), tip = (p, side) => [p.x + Math.cos(p.yaw) * side, p.z - Math.sin(p.yaw) * side];
    for (let i = 1; i < row.length; i++) assert.ok([1, -1].some(k => Math.hypot(tip(row[i - 1], k)[0] - tip(row[i], -k)[0], tip(row[i - 1], k)[1] - tip(row[i], -k)[1]) < 0.01));
  }
});

test('sizes come back to a hundred percent and stay within what the server takes', () => {
  let s = 1;
  for (let i = 0; i < 60; i++) s = nextScale(s, 1);
  assert.equal(s, 10);
  for (let i = 0; i < 90; i++) { s = nextScale(s, -1); if (Math.abs(s - 1) < 0.04) assert.equal(s, 1); }
  assert.equal(s, 0.1);
  assert.equal(wrap(-Math.PI / 2), wrap(Math.PI * 1.5));
  assert.equal(wrap(Math.PI * 2), 0);
});

test('put down, move, turn, size, change and take away are one step each, a friend may take the thing, and the shelf is remembered', { timeout: 600000 }, async () => {
  await studio(async ({ app, aim, mouse, key, page, wait, second }) => {
    await page.evaluate(() => window.addEventListener('mousemove', e => { if (document.pointerLockElement) e.stopImmediatePropagation(); }, true));      // the hand of whoever sits at this computer
    await app(a => { window.steps = []; a.bus.on('build:thing', ({ entry, step }) => window.steps.push(`${step.do} ${entry.label}`)); });
    const step = async () => { await wait(() => window.steps.length > 0); await wait(80); return page.evaluate(() => window.steps.splice(0).join()); };
    const last = () => app(a => { const p = a.props.all().filter(q => q.by).at(-1); return p && { id: p.id, x: p.x, y: p.y, z: p.z, yaw: p.yaw, scale: p.scale, color: p.data.color }; });

    await key('q'); await wait(a => a.ui.anyOpen());
    await page.keyboard.type('cafe tabel', { delay: 15 });
    await wait(200);
    const lazy = await page.evaluate(() => { const list = document.querySelector('.build-shelf-list').getBoundingClientRect(); return [...document.querySelectorAll('.build-shelf-take img[src]')].filter(i => { const r = i.getBoundingClientRect(); return r.top > list.bottom + 400; }).length; });
    assert.equal(lazy, 0, 'pictures far below are not made');
    await key('Enter'); await wait(300);
    assert.equal(await app(a => a.use('build').selected().id), 'core:table');
    if (!(await app(a => a.input.locked))) await page.mouse.click(800, 450);

    await aim([62.8, 8, 68]);
    await mouse();
    assert.equal(await step(), 'place Placing: Café table');
    const first = await last();
    await aim([first.x, 8.6, first.z]);
    await mouse(); await wait(400);
    assert.match(await app(() => document.querySelector('.build-strip .build-key:not([hidden])').innerText), /Pull an arrow|Hold and look/, 'the arrows are named first');
    assert.ok(await app(() => { const line = document.querySelector('.build-strip'); return line.offsetHeight < line.querySelector('.build-key:not([hidden])').offsetHeight * 1.5; }), 'and all of it stays one line');
    const grip = [first.x + Math.hypot(1, 1) / 2 + 0.45 + 0.12 + 0.3, first.y + 0.25, first.z];
    await aim(grip);
    assert.equal(await app(a => a.use('build').handles.hover), 'x');
    await page.mouse.down(); await wait(80);
    await aim([grip[0] + 1, grip[1], grip[2]]);
    await page.mouse.up();
    assert.equal(await step(), 'update Moving: Café table');
    assert.ok(Math.abs((await last()).x - first.x - 1) < 0.05);

    await key('r'); await key('r');
    assert.equal(await step(), 'update Turning: Café table', 'two turns in a row are one step');
    assert.ok(Math.abs((await last()).yaw - first.yaw - 2 * STEP) < 1e-3);
    await page.keyboard.down('Shift'); await page.mouse.wheel(-100, 0); await page.keyboard.up('Shift');     // what Chromium makes of a wheel with Shift
    assert.equal(await step(), 'update Sizing: Café table');
    assert.equal((await last()).scale, 1.1);

    await key('x'); await wait(300);
    await page.locator('.build-thing-swatch').nth(4).click();
    assert.equal(await step(), 'update Changing: Café table');
    assert.equal((await last()).color, SWATCHES[4]);

    const bob = await second('Bob', { at: [70, 8, 80, 0, 0] }), { id } = await last();
    await bob.app((a, i) => a.props.update(i, { data: { color: '#ffffff' } }), id);
    await wait(() => document.querySelector('#panel-build-thing input[type=color]')?.value === '#ffffff');
    await bob.app((a, i) => a.props.remove([i]), id);
    await wait(a => !a.ui.anyOpen());
    assert.equal(await app(() => document.querySelector('.build-thing-plate').hidden), true);
    await bob.close();

    if (!(await app(a => a.input.locked))) await page.mouse.click(800, 450);
    await wait(200);
    await page.evaluate(() => window.steps.splice(0));
    await aim([66, 8, 67]); await mouse(); await step();
    await aim([66, 8.6, 67]); await mouse(); await wait(200);
    await key('Delete');
    assert.equal(await step(), 'remove Taking away: Café table');

    // Remembered over a reload, and a damaged memory does no harm.
    await wait(600);
    const home = () => page.waitForFunction(() => window.app?.store?.get('world') && window.app.tryUse?.('build')?.selected(), null, { timeout: 45000 });
    const held = () => page.evaluate(() => window.app.use('build').selected()?.id);
    const slotKey = await page.evaluate(() => Object.keys(localStorage).find(k => k.startsWith('ql.build.shelf.')));
    await page.reload(); await home();
    assert.equal(await held(), 'core:table');
    await page.evaluate(k => localStorage.setItem(k, '{"slots":[["block",'), slotKey);
    await page.reload(); await home();
    assert.ok(await held(), 'a new builder starts with full slots');
  }, { only: ['core', 'build', 'logic'], start: 'things' });
});
