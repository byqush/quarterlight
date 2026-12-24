// The title, the menu, messages and the page Keys: what the judges found there may not come back.
//   node tools/test.mjs client/kernel/ui.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHttp } from './http.js';
import { nextToast } from './ui-feedback.js';
import { readLast, writeLast } from './ui-last.js';
import { keyLines } from './ui-overlays.js';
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
    await start();
    await page.locator('input[name=name]').fill('Vera');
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
    await press('Go home');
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
