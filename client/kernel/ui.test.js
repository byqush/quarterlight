// The title, the menu, messages and the page Keys: what the judges found there may not come back.
//   node tools/test.mjs client/kernel/ui.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHttp } from './http.js';
import { createBanners, nextToast } from './ui-feedback.js';
import { readLast, writeLast } from './ui-last.js';
import { helpPages, keyLines, searchPages, touchLines } from './ui-overlays.js';
import { deviceOf, signOf } from './ui-signs.js';
import { openBrowser } from '../../tools/lib-browser.mjs';
import { server } from '../../tools/testkit.mjs';

const shelf = () => { const m = new Map(); return { getItem: k => m.get(k) ?? null, setItem: (k, v) => { m.set(k, String(v)); } }; };

test('a refusal carries its whole answer, so that the title can offer another name', async () => {
  const body = { error: 'Vera has a password. Is that you?', taken: 'Vera', free: 'Vera 2' };
  const http = createHttp({}, async () => new Response(JSON.stringify(body), { status: 409 }));
  await assert.rejects(http.post('/api/guest', { name: 'Vera' }), err => { assert.equal(err.status, 409); assert.equal(err.message, body.error); assert.deepEqual(err.data, body); return true; });
});

test('every player has a last place of their own, the oldest are forgotten, and what is broken leads nowhere', () => {
  const box = shelf(), place = { world: 'w_1', name: 'The Sunday Meadow', city: false, instance: 'main-2', at: [1, 2, 3], yaw: 0.5, pitch: 0 };
  assert.equal(readLast(box, 'u_a'), null);
  writeLast(box, 'u_a', place);
  assert.deepEqual(readLast(box, 'u_a'), place);
  assert.equal(readLast(box, 'u_b'), null);
  assert.equal(readLast(box, 'constructor'), null);
  writeLast(box, 'u_a', { ...place, instance: 'round-7', at: [1, null, 3] });
  assert.equal(readLast(box, 'u_a').instance, null, 'a private round is over');
  assert.equal(readLast(box, 'u_a').at, null);
  for (let i = 0; i < 12; i++) writeLast(box, `u_${i}`, place);
  assert.equal(readLast(box, 'u_a'), null);
  box.setItem('ql.last', '[broken');
  assert.equal(readLast(box, 'u_1'), null);
  writeLast({ getItem: () => null, setItem() { throw new Error('full'); } }, 'u_1', place);
});

test('a sign that is still read keeps its place, and one that was forgotten does not', t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const classes = new Set(), root = { dataset: {}, className: '', querySelector: () => null, classList: { toggle: (c, on) => (on ? classes.add(c) : classes.delete(c)) } }, banner = createBanners({}, root), shown = [];
  let read = null;
  banner(turn => { shown.push('card'); read = turn; });
  banner(turn => { shown.push('badge'); turn.end(); });
  for (let s = 0; s < 50; s++) { t.mock.timers.tick(1000); read.hold(); }
  assert.deepEqual(shown, ['card'], 'nothing lies on a card somebody reads for a minute');
  t.mock.timers.tick(29000);
  assert.deepEqual(shown, ['card']);
  t.mock.timers.tick(1100);
  assert.deepEqual([shown, [...classes]], [['card', 'badge'], []]);
  read.hold();
  t.mock.timers.tick(60000);
  assert.deepEqual([...classes], [], 'whose turn is over cannot take it back');
});

test('whoever hung a sign can take it down, while it waits and while it hangs, and the next one follows', t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const hung = [], { Node: node, document: page } = globalThis, root = { dataset: {}, className: '', querySelector: () => null, classList: { toggle() {} } };
  t.after(() => Object.assign(globalThis, { Node: node, document: page }));
  globalThis.Node = class { classList = { add() {} }; style = { setProperty() {} }; words = []; setAttribute() {} append(...kids) { this.words.push(...kids.flatMap(k => k.words ?? k)); } remove() { const i = hung.indexOf(this); if (i >= 0) hung.splice(i, 1); } };
  globalThis.document = { createElement: () => new Node(), createTextNode: text => text };
  const banner = createBanners({ append: el => hung.push(el) }, root), signs = () => hung.map(el => el.words.join(' ')), [first, second] = ['One', 'Two', 'Three'].map(name => banner(name, { sub: 'here' }));
  assert.deepEqual(signs(), ['One here']);
  second();
  first();
  assert.deepEqual(signs(), ['Three here'], 'the second never hung');
  first();
  t.mock.timers.tick(3799);
  assert.deepEqual(signs(), ['Three here'], 'the timers of the first are gone with it, and taking it down twice takes down no other');
  t.mock.timers.tick(400);
  assert.deepEqual(signs(), []);
});

test('bad news goes first, everything else in its order', () => {
  const list = [{ kind: 'info', n: 1 }, { kind: 'good', n: 2 }, { kind: 'bad', n: 3 }, { kind: 'bad', n: 4 }], order = [];
  while (list.length) order.push(nextToast(list).n);
  assert.deepEqual(order, [3, 4, 1, 2]);
});

// ── the page Keys ─────────────────────────────────────────────────────────
const action = (id, label, group, keys, pad = null, hidden = false) => ({ id, label, group, keys, pad, hidden });
const ACTIONS = [
  action('forward', 'Walk forward', 'Moving', ['KeyW']), action('left', 'Step left', 'Moving', ['KeyA']), action('back', 'Walk back', 'Moving', ['KeyS']), action('right', 'Step right', 'Moving', ['KeyD']),
  action('sprint', 'Sprint', 'Moving', ['ShiftLeft'], 'LS'), action('look.up', 'Look up', 'Moving', ['KeyI']), action('look.left', 'Look left', 'Moving', ['KeyJ']),
  action('a.yes', 'Say yes to a question', 'People', ['KeyY'], 'Right'), action('b.yes', 'Say yes to a question', 'People', ['KeyY']),
  action('wire.way', 'Other way to connect', 'Machines', [], 'LB'), action('build.undo', 'Take back', 'Building', ['Ctrl+KeyZ']),
  ...Array.from({ length: 9 }, (_, i) => action(`slot${i + 1}`, `Slot ${i + 1}`, 'Building', [`Digit${i + 1}`], null, i > 0)),
];
const flat = groups => groups.flatMap(([, lines]) => lines.map(([label, keys]) => `${label}: ${keys.join(' ')}`));

test('the page Keys lists what is on the device in use, once, and rows of numbers in one line', () => {
  const keys = flat(keyLines(ACTIONS)), pad = flat(keyLines(ACTIONS, true));
  assert.equal(keys.filter(l => l.startsWith('Say yes')).length, 1);
  assert.ok(keys.includes('Slots 1 to 9: 1 to 9'));
  assert.ok(!keys.some(l => l.startsWith('Slot 1')));
  assert.ok(!keys.some(l => l.includes('LB')), 'no button of a gamepad for somebody at the keyboard');
  assert.ok(keys.includes('Look around without a mouse: I J'));
  assert.deepEqual(pad.sort(), ['Look around: Right stick', 'Menu, or one step back: Menu', 'Other way to connect: LB', 'Say yes to a question: D-pad right', 'Sprint: Press left stick', 'Walk: Left stick'].sort());
});

test('whoever builds finds the keys for building first', () => {
  const first = (usable, group = 'Building') => keyLines(ACTIONS.map(a => ({ ...a, usable: a.group === group && usable })))[0][0];
  assert.equal(first(true), 'Building');
  assert.equal(first(false), 'Moving');
});

test('on a phone the page lists every button on the glass by what it does', () => {
  const actions = [{ ...action('race.back', 'Back to the last gate', 'Driving', ['KeyR']), touch: { label: 'Back' }, usable: true }];
  const lines = flat(touchLines(actions, { round: ['Jump', 'Back'], dock: [{ name: 'Atlas of all worlds', label: 'Atlas' }], more: [['Emotes', 'a hand']], building: true }));
  for (const line of ['Place, or pick: Tap', 'Jump, hold to glide: Jump', 'Back to the last gate: Back', 'Atlas of all worlds: Atlas', 'Emotes: a hand']) assert.ok(lines.includes(line), line);
  assert.ok(!flat(touchLines([], {})).some(l => l.includes('Tap')), 'a tap places nothing outside of building');
});

test('a sign names a key only to the hands that have it, and otherwise the way through the menu', () => {
  const actions = [action('panel.keep', 'World settings', 'Panels', ['KeyL']), action('jump', 'Jump', 'Moving', ['Space'], 'A'), action('build', 'Build', 'Building', ['KeyB'], 'RS'), action('wire', 'Wires', 'Building', ['KeyG'])];
  const app = { input: { device: 'keys', actions: () => actions, glyph: id => actions.find(a => a.id === id).keys[0] }, ui: { root: { dataset: {} }, _menuLabel: id => (id === 'panel.keep' ? 'World settings' : ''), _dock: () => [{ action: 'build', label: 'Build' }] } };
  const all = device => actions.map(a => Object.values(signOf(app, a.id, device) ?? { none: null })[0]);
  assert.deepEqual(all('keys'), ['KeyL', 'Space', 'KeyB', 'KeyG']);
  assert.deepEqual(all('pad'), ['Menu, then World settings', 'A', 'Press right stick', null]);
  assert.deepEqual(all('touch'), ['Menu, then World settings', 'Jump', 'Build', null]);
  const hands = (device, shell) => deviceOf({ input: { device }, ui: { root: { dataset: shell ? { device: shell } : {} } } });
  assert.deepEqual([hands('pad', 'keys'), hands('touch', 'keys'), hands('keys', 'touch'), hands('keys')], ['pad', 'touch', 'touch', 'keys'], 'a menu opened with START shows no key for a moment');
});

// ── in a browser ──────────────────────────────────────────────────────────
test('from the title: a name with a password, CONTINUE to the same spot, a door that has closed, home in the city', { timeout: 170000 }, async () => {
  const s = await server({ only: ['core', 'accounts'] });
  let browser = null;
  try {
    browser = await openBrowser();
    const context = await browser.newContext({ viewport: { width: 1280, height: 720 } }), page = await context.newPage();
    const press = (name, exact = true) => page.getByRole('button', { name, exact }).click(), inside = () => page.waitForFunction(() => window.QL_READY === true && !document.getElementById('screen-title'), null, { timeout: 60000 });
    const start = async () => { await page.locator('.title-start').waitFor({ timeout: 40000 }); await page.locator('.title-start').click(); await page.locator('.crt:not([inert]) h2').waitFor({ timeout: 10000 }); };
    const spot = () => page.evaluate(() => ({ world: app.store.get('world').name, slug: app.store.get('world').slug, at: [app.player.x, app.player.y, app.player.z] }));

    const vera = await s.client({ name: 'Vera' }), id = vera.me.id;
    await s.kernel.users._claim(s.kernel.users.get(id), 'quarter-lamp');
    const meadow = await s.kernel.worlds.create({ name: 'The Sunday Meadow', template: 'core:void', ownerId: id, visibility: 'private' });
    await vera.close?.();

    await page.goto(s.url);
    await page.locator('.title-start').click({ timeout: 40000 });
    await page.keyboard.type('Some', { delay: 90 });                                     // somebody quick begins while the glass is still coming closer
    await page.locator('.crt:not([inert]) h2').waitFor({ timeout: 10000 });
    await page.keyboard.type('body');
    assert.equal(await page.locator('input[name=name]').inputValue(), 'Somebody', 'and loses no letter');
    await page.locator('input[name=name]').fill('Somebody with a very');
    await page.getByText('20 of 20 letters').waitFor({ timeout: 3000 });                  // the field takes no more, and says so
    await page.locator('input[name=name]').fill('Vera');
    assert.equal(await page.locator('.crt-full').innerText(), '');
    await press('PLAY');
    await page.getByRole('heading', { name: 'IS THAT YOU?' }).waitFor();
    assert.equal(await page.getByRole('button', { name: 'PLAY AS Vera 2' }).count(), 1);
    await press('SIGN IN');
    await press('Back');                                            // not theirs after all: the question still offers the other name
    assert.equal(await page.getByRole('button', { name: 'PLAY AS Vera 2' }).count(), 1);
    await press('SIGN IN');
    assert.equal(await page.locator('input[name=name]').inputValue(), 'Vera');
    await page.locator('input[name=password]').fill('quarter-lamp');
    await press('SIGN IN');

    // The last second of the fall belongs to the world already: Escape opens the menu then too.
    const early = await page.evaluate(() => new Promise(done => {
      const t = setInterval(() => {
        if (app.store.get('mode') !== 'play') return;
        clearInterval(t);
        const falling = Boolean(document.getElementById('screen-title'));
        window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true, cancelable: true }));
        done([falling, app.ui._panelOpen()]);
      }, 15);
    }));
    assert.deepEqual(early, [true, true]);
    await inside();
    assert.equal(await page.evaluate(() => app.store.get('me').name), 'Vera');

    // Home in the city is the arrival pad, and nothing in the menu is grey.
    const pad = (await spot()).at;
    assert.equal(await page.locator('.deck-key button:disabled').count(), 0);
    await page.evaluate(() => app.ui.closeAll());
    await s.kernel.rooms.playerOf(id).teleport(pad[0] + 4, pad[1], pad[2]);
    await page.waitForFunction(x => app.player.x > x + 3, pad[0]);
    await page.keyboard.press('Escape');
    assert.equal(await page.getByRole('button', { name: 'Go home', exact: true }).count(), 0, 'whoever stands in the city is home already');
    // Each group of the menu stays in one column, or its rest stands there without a name; and a gamepad sees no key.
    assert.equal(await page.evaluate(() => [...document.querySelectorAll('.cab-groups section')].filter(g => new Set([...g.querySelectorAll('.cab-entry')].map(e => Math.round(e.getBoundingClientRect().left))).size > 1).length), 0);
    const caps = () => page.locator('.cab-entry kbd:visible').allInnerTexts();
    assert.ok((await caps()).length > 0);
    await page.evaluate(() => { app.ui.root.dataset.device = 'pad'; });
    await page.waitForTimeout(600);
    assert.deepEqual(await caps(), []);
    await page.evaluate(() => { delete app.ui.root.dataset.device; });
    await press('Back to the terrace');
    await page.waitForFunction(([x, , z]) => Math.hypot(app.player.x - x, app.player.z - z) < 2, pad, { timeout: 20000 });          // beside it when somebody stands there

    await page.evaluate(w => app.travel.to(w), meadow.id);
    await inside();
    await page.evaluate(() => { app.player.x += 2; });
    await page.waitForTimeout(700);
    const before = await spot();
    await page.reload();
    await start();
    assert.equal(await page.locator('.crt-where').innerText(), 'in The Sunday Meadow');
    assert.equal(await page.getByRole('button', { name: 'To the city' }).count(), 1);
    await press('CONTINUE');
    await inside();
    const after = await spot();
    assert.equal(after.world, before.world);
    assert.ok(Math.hypot(...after.at.map((v, i) => v - before.at[i])) < 1, `${after.at} is not ${before.at}`);

    await page.evaluate(() => app.net._stop());
    await page.reload();
    await start();
    s.kernel.worlds.remove(meadow.id);
    await press('CONTINUE');
    await inside();
    assert.equal((await spot()).slug, 'overglass');
    await page.getByText('The Sunday Meadow is gone. You are in the city now.').waitFor({ timeout: 5000 });
    assert.equal(await page.getByText('That world does not exist.').count(), 0, 'one sentence is enough');
  } finally {
    await browser?.close().catch(() => {});
    await s.stop();
  }
});

test('the handbook finds a page by a word that it is about without using it, before those that only mention it', () => {
  const pages = helpPages([{ id: 't:doors', title: 'Doors', body: 'A backup of the key hangs beside the door.' }, { id: 't:copies', title: 'Copies of everything', body: 'The computer keeps the last days.', words: ['backup', 'restore'] }]);
  assert.deepEqual(searchPages(pages, ['backup']).map(p => p.id), ['t:copies', 't:doors']);
  assert.deepEqual(searchPages(pages, ['restore', 'days']).map(p => p.id), ['t:copies']); assert.deepEqual(searchPages(pages, ['gravity']), []);
});
