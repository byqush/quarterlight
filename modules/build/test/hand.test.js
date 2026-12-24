// What lies in the hand: its size with a gamepad, a block that another module lends for one visit, things that click on to the next one, and the first minute.
import test from 'node:test';
import assert from 'node:assert/strict';
import { LESSONS, createCourse } from '../client/place/lesson.js';
import { signsFor, signsOf } from '../client/place/signs.js';
import { createJoin, endToEnd } from '../client/shelf/join.js';
import { joins } from '../client/shelf/spot.js';
import { studio } from './try.mjs';

const FENCE = { id: 't:fence', size: [2, 1.1, 0.16], tags: ['border'] }, QUARTER = Math.PI / 2;
const near = (a, b, why) => assert.ok(Math.abs(a - b) < 1e-3, `${why ?? ''} ${a} is not ${b}`);

test('the size has two buttons on a gamepad and the wheel with Shift on a keyboard', () => {
  const pad = { 'build.prev': 'LB', 'build.next': 'RB', 'build.pad.smaller': 'D-pad left', 'build.pad.larger': 'D-pad right', sprint: 'Left stick' };
  const on = device => ({ input: { device, glyph: id => (device === 'pad' ? pad : {})[id] ?? '' } });
  assert.deepEqual(signsFor(on('pad'), ['Shift', 'Wheel']), ['LB', 'D-pad left / right']);
  assert.deepEqual(signsFor(on('keys'), ['Shift', 'Wheel']), ['Shift', 'Wheel']);
  assert.deepEqual(signsFor(on('pad'), ['Wheel']), ['LB', 'RB'], 'the wheel alone is still the way through the bar');
  assert.deepEqual([signsOf(on('pad'), 'sprint'), signsOf(on('keys'), 'sprint')], [['Left stick'], ['Shift']]);
  pad['build.pad.larger'] = 'B';
  assert.deepEqual(signsFor(on('pad'), ['Shift', 'Wheel']), ['LB', 'D-pad left', 'B'], 'somebody has moved one of the two');
});

test('fences go on where the last one ends: straight, around a corner, in a curve', () => {
  const p = { type: 't:fence', x: 10, y: 8, z: 20, yaw: 0, scale: 1 }, at = (x, z, more = {}) => ({ type: 't:fence', data: {}, scale: 1, x, y: 8, z, yaw: 0, spin: 0, ...more });
  const go = (...a) => endToEnd(at(...a), [p], FENCE.size);
  let n = go(12.3, 20.2);
  near(n.x, 12); near(n.z, 20); near(n.yaw, 0); assert.deepEqual(n.joint.map(v => +v.toFixed(3)), [11, 8, 20]);
  n = go(7.8, 20);
  near(n.x, 8, 'on the other side as well');
  n = go(11.1, 21.2);
  near(n.x, 11); near(n.z, 21); near(Math.abs(Math.sin(n.yaw)), 1, 'around the corner');
  n = go(12, 20.2, { spin: Math.PI / 12 });
  near(n.yaw, Math.PI / 12, 'turned by one step it goes on at that angle');
  // whatever the angle is, the two ends lie in one place
  for (const end of [1, -1]) if (Math.hypot(n.x + Math.cos(n.yaw) * end - 11, n.z - Math.sin(n.yaw) * end - 20) < 1e-6) n.met = true;
  assert.ok(n.met, 'the ends meet');
  assert.equal(go(14, 20), null, 'further away it stands freely');
  assert.equal(go(12.3, 20, { scale: 2 }), null, 'another size does not fit');
  assert.equal(go(12.3, 20, { y: 12 }), null, 'nor another storey');
  assert.equal(endToEnd(at(12.2, 20), [p, { ...p, x: 12 }], FENCE.size), null, 'where one stands already nothing clicks on');
  assert.deepEqual([joins(FENCE), ...['shelf', 'hedge', 'seat'].map(tag => joins({ size: [1, 1, 1], tags: [tag] }))].map(Boolean), [true, true, false, false]);
});

test('a thing with snap() of its own is asked only when something has moved, and one that fails is left alone', () => {
  const on = {}, errors = [], frames = [];
  const app = { bus: { on: (e, f) => { on[e] = f; } }, props: { all: () => [{ type: 't:road' }] }, audio: { play() {} }, log: { error: m => errors.push(m) } };
  const join = createJoin(app, { frames: { set: (id, box) => frames.push(box) } }, { floor: () => 7, inside: x => x < 100 });
  let asked = 0, answer = { x: 5, z: 6, yaw: 1 };
  const road = { id: 't:road', size: [4, 1, 4], snap: (at, props) => { asked++; assert.equal(props.length, 1); assert.equal(at.type, 't:road'); return answer; } };
  const hold = { spin: 0, scale: 1, data: {} }, free = () => ({ x: 1, y: 8, z: 1, yaw: 0, ok: false, why: 'Nothing to stand on' });
  let spot = free();
  assert.equal(join.apply(road, spot, hold), true);
  assert.deepEqual(spot, { x: 5, y: 7, z: 6, yaw: 1, ok: true, why: '' }, 'without a height it stands on the ground');
  for (let i = 0; i < 5; i++) join.apply(road, free(), hold);
  assert.equal(asked, 1);
  on['prop:add'](); join.apply(road, free(), hold);
  assert.equal(asked, 2);
  for (const bad of [null, { x: NaN, z: 1, yaw: 0 }, { x: 200, z: 1, yaw: 0 }]) { answer = bad; on['prop:add'](); spot = free(); assert.equal(join.apply(road, spot, hold), false); assert.equal(spot.x, 1); }
  const broken = { id: 't:broken', snap() { asked++; throw new Error('no'); } };
  asked = 0;
  for (let i = 0; i < 3; i++) { on['prop:add'](); assert.equal(join.apply(broken, free(), hold), false); }
  assert.deepEqual([asked, errors.length], [1, 1], 'said once, then it stands freely');
});

test('the course: one sentence after the other, never one that is not needed', () => {
  const c = createCourse();
  assert.equal(c.deed('place').id, 'draw'); c.tell('draw');
  assert.equal(c.deed('place'), null, 'not at once again');
  let again = 0;
  for (let i = 0; i < 40; i++) if (c.deed('place')) { again++; c.tell('draw'); }
  assert.equal(again, 1, 'once more later, and then never');
  assert.equal(c.deed('place', [1, 1, 6]), null, 'a line is no floor');
  assert.equal(c.isDone('draw'), false);
  assert.equal(c.deed('place', [5, 1, 5]).id, 'house'); c.tell('house');
  assert.equal(c.deed('place', [5, 1, 5], true), null, 'a hollow floor is no house');
  assert.equal(c.deed('place', [5, 4, 5], true).id, 'door'); c.tell('door');
  assert.equal(c.deed('take').id, 'home'); c.tell('home');
  assert.equal(c.open(), null);
  const kept = createCourse(JSON.parse(JSON.stringify(c.kept())));
  assert.equal(kept.deed('place'), null, 'remembered');
  const able = createCourse();
  assert.equal(able.deed('place', [6, 4, 6], true).id, 'door', 'whoever draws a house at once hears nothing of floors');
  assert.doesNotThrow(() => createCourse({ done: 'x', told: 5 }).deed('place'));
  // Every sentence can be shown: only names of actions between the brackets, no key by its name.
  for (const l of LESSONS) for (const text of [l.keys, l.pad ?? '', l.touch]) assert.doesNotMatch(text.replace(/\[\[[\w.]+\]\]/g, ''), /\[|\]|\bclick|wheel|\bLB\b/i);
});

test('the first block hangs where one can see it, a lent block goes back, and a gamepad changes sizes', { timeout: 600000 }, async () => {
  await studio(async ({ app, aim, mouse, key, page, wait, s, world }) => {
    // Read off the bar itself, which is drawn only while somebody builds.
    const bar = () => page.evaluate(() => { window.app.use('build').start(); return [...document.querySelectorAll('.build-slot')].map(e => e.title); });
    const strip = () => app(() => document.querySelector('.build-strip').textContent);
    const ids = () => app(() => Object.entries(localStorage).filter(([k]) => k.startsWith('ql.build.shelf.')).map(([, v]) => JSON.parse(v).slots.map(e => e?.[1]))[0] ?? null);

    // Looking at the horizon, as everybody does at first. One click, and a block stands a few steps ahead.
    await app(a => { window.placed = []; a.bus.on('build:edit', ({ cells }) => window.placed.push([...cells])); a.player.pitch = 0; a.player.yaw = 0; }); await wait(200);
    assert.equal(await app(a => a.use('build').aim.kind), 'none');
    await mouse(); await wait(300);
    const first = await app(() => window.placed[0]);
    assert.ok(first, 'the first click places');
    assert.equal(first[1], 8, 'on the ground'); assert.ok(72 - first[2] >= 3 && 72 - first[2] <= 8, `${72 - first[2]} blocks ahead`);
    await app(() => { window.placed.length = 0; });
    await aim([80, 9, 20]); await app(a => { a.player.pitch = 0; }); await wait(150); await mouse(); await wait(200);
    assert.equal(await app(() => window.placed.length), 0, 'from then on the crosshair decides');

    // A block on loan.
    const before = await bar();
    assert.equal(await app(a => a.use('build').take('core:no-such-block')), false);
    assert.equal(await app(a => { a.use('build').stop(); return a.use('build').take('core:gold', { slot: 5 }); }), true);
    assert.deepEqual(await app(a => [a.use('build').active, a.use('build').selected().id, document.querySelectorAll('.build-slot.is-lent').length]), [true, 'core:gold', 1]);
    assert.equal(await app(a => a.use('build').take('core:gold')), true);
    assert.equal(await app(() => document.querySelectorAll('.build-slot.is-lent').length), 1, 'the bar holds it already');
    await key('2'); await wait(700);
    const kept = await ids();
    assert.ok(kept && !kept.includes('core:gold'), 'the shelf does not remember it');
    const other = await s.kernel.worlds.create({ name: 'Elsewhere', template: 'core:studio', ownerId: null, visibility: 'public', rules: { build: 'everyone', fly: true } });
    const travel = async slug => { await app((a, to) => a.travel.to(to), slug); await page.waitForFunction(to => window.app.store.get('world')?.slug === to, slug, { timeout: 30000 }); await wait(300); };
    await travel(other.slug);
    assert.deepEqual(await bar(), before, 'the own nine are back');
    await travel(world.slug);
    assert.deepEqual(await bar(), before);

    // A gamepad: LB with the cross to the left and right.
    await page.evaluate(() => {
      const pad = window.pad = { id: 'Test (STANDARD GAMEPAD)', index: 0, connected: true, mapping: 'standard', timestamp: 0, axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, touched: false, value: 0 })), vibrationActuator: null };
      navigator.getGamepads = () => [pad, null, null, null];
    });
    const set = (i, on) => page.evaluate(([n, v]) => { window.pad.buttons[n].pressed = v; window.pad.buttons[n].value = +v; window.pad.timestamp++; }, [i, on]);
    const push = async (i, ms = 80) => { await set(i, true); await wait(ms); await set(i, false); await wait(80); };
    const LB = 4, LEFT = 14, RIGHT = 15;
    await app(a => { a.use('build').start(); a.use('build').use('brush'); }); await push(5); await app(a => a.use('build').use('brush')); await wait(150);
    const wide = () => app(() => document.querySelector('.build-co header').textContent);
    assert.match(await strip(), /LB.*left \/ right.*Size/);
    assert.match(await app(() => document.querySelector('.build-co').textContent), /SizeLB.*left \/ right/i, 'the plate beside it says the same');
    const was = await wide(), slot = await app(a => a.use('build').selected().id);
    await set(LB, true); await wait(60); await push(RIGHT); await set(LB, false); await wait(100);
    const more = await wide();
    assert.notEqual(more, was, 'larger');
    assert.equal(await app(a => a.use('build').selected().id), slot, 'and the bar has not moved');
    await set(LB, true); await wait(60); await push(LEFT); await set(LB, false); await wait(100);
    assert.equal(await wide(), was, 'and smaller again');
    await set(LB, true); await wait(60); await push(RIGHT, 1200); await set(LB, false); await wait(100);
    assert.ok(parseInt((await wide()).match(/\d+/)[0], 10) > parseInt(more.match(/\d+/)[0], 10) + 4, 'held, it goes on growing');
    await app(a => a.use('build').use('blocks')); await wait(150);
    assert.doesNotMatch(await strip(), /Size/, 'a block has no size, so nothing is said about one');

    // The list beside a selection: it opens, the cross goes through it, and it lets go again. No sign of a keyboard anywhere.
    const UP = 12, DOWN = 13, A = 0, B = 1, sel = () => app(() => [document.querySelector('.build-sel').classList.contains('is-open'), document.activeElement?.querySelector?.('.build-sel-word')?.textContent ?? '']);
    const more2 = async () => { await set(LB, true); await wait(60); await push(UP); await set(LB, false); await wait(100); };
    await app(a => a.use('build').use('select')); await aim([64, 8, 66]);
    await push(7); await wait(100); await aim([67, 8, 64]); await push(7); await wait(250);
    assert.doesNotMatch(await app(() => document.querySelector('.build-sel').textContent + document.querySelector('.build-strip').textContent), /Ctrl|Delete.*Delete|mouse|[↑↓]/);
    await more2();
    assert.deepEqual(await sel(), [true, 'Copy']);
    await push(DOWN);
    assert.deepEqual(await sel(), [true, 'Cut']);
    await push(B); await wait(80);
    assert.equal((await sel())[0], false, 'and back, with nothing cut');
    await more2(); await push(A); await wait(150);
    assert.equal((await sel())[0], false);
    await push(6); await wait(150);
    assert.match(await strip(), /up.*Paste/i, 'what was copied can be put down');
    await more2();
    assert.match(await strip(), /Put down/);
    await push(6); await wait(100);

    // The size of the thing that has just been put down, which is what the crosshair rests on.
    await app(a => a.use('build').use('things')); await aim([60, 8, 64]); await push(7); await wait(500);
    const lamp = () => app(a => a.props.all('core:lamp-street').filter(p => p.by === a.store.get('me').id).map(p => p.scale));
    assert.deepEqual(await lamp(), [1]);
    await aim([60, 8.6, 64]); assert.match(await strip(), /LB.*left \/ right.*Size/);
    await set(LB, true); await wait(60); await push(RIGHT); await set(LB, false); await wait(900);
    assert.ok((await lamp())[0] > 1, 'larger');
    assert.doesNotMatch(await strip(), /Ctrl|DeleteTake/, 'what a gamepad cannot do is not promised');
    await push(6); await wait(400);
    assert.deepEqual(await lamp(), [], 'and away with it');
    await app(a => a.use('build').use('blocks'));

    // The shelf lets go when one takes what is in the hand once more, or clicks into the world.
    const shelfOpen = () => app(a => a.ui.anyOpen());
    await key('q'); await wait(500); assert.equal(await shelfOpen(), true);
    await page.click('.build-shelf-tile:not(.is-held) .build-shelf-take:visible'); await wait(150);
    assert.equal(await shelfOpen(), true, 'one more look is allowed');
    assert.match(await app(() => document.querySelector('.build-shelf-foot').textContent), /once more/);
    await page.click('.build-shelf-tile.is-held .build-shelf-take:visible'); await wait(300);
    assert.equal(await shelfOpen(), false);
    await key('q'); await wait(500); await page.mouse.click(300, 300); await wait(300);
    assert.equal(await shelfOpen(), false);

    // F5 is no end of a visit, a journey is one.
    const mine = await bar();
    await wait(600);                                               // the shelf writes down what lies in the slots after a moment
    await app(a => a.use('build').take('core:gold', { slot: 5 })); await wait(100);
    await page.reload(); await page.waitForFunction(() => window.app?.store?.get('mode') === 'build', null, { timeout: 60000 });
    assert.equal(await page.evaluate(() => document.querySelectorAll('.build-slot.is-lent').length), 1);
    await page.evaluate(to => { window.app.travel.to(to); }, other.slug);
    await page.waitForFunction(to => window.app.store.get('world')?.slug === to, other.slug, { timeout: 30000 }); await wait(300);
    assert.deepEqual((await bar()).map(t => t.split(' (')[0]), mine.map(t => t.split(' (')[0]));
  }, { start: 'blocks' });
});
