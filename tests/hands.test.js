// The kernel under different hands, in a real browser: without a mouse a page of text can be read with the keys, and under a finger the round buttons of
// a module that gives them places lie there every time, whatever was on the glass before.
import test from 'node:test';
import assert from 'node:assert/strict';
import { play } from '../tools/play.mjs';

const REST = { only: ['core'], world: 'overglass', tolerate: /^\[(?!core|kernel)[a-z]+\] / };

test('without a mouse: arrows and page keys read the list of keys, and signs know that there is no mouse', { timeout: 120000 }, async () => {
  await play({ ...REST, name: 'Keys', size: [1000, 420] }, async ({ page, app }) => {
    assert.equal(await app(() => window.app.input.mouse), false, 'nothing has moved yet');
    await page.keyboard.press('F1');
    await page.waitForSelector('.help-groups');
    const at = () => page.evaluate(() => { const box = document.querySelector('.help-groups').closest('[role=tabpanel]'); return { top: Math.round(box.scrollTop), end: Math.round(box.scrollHeight - box.clientHeight), high: box.clientHeight }; });
    const press = async key => { await page.keyboard.press(key); return at(); };
    const first = await at();
    assert.equal(first.top, 0); assert.ok(first.end > 100, `the list is longer than the window: ${JSON.stringify(first)}`);
    const paged = await press('PageDown');
    assert.ok(paged.top > first.high * 0.5 || paged.top === first.end, `a page further: ${JSON.stringify(paged)}`);
    assert.equal((await press('End')).top, first.end); assert.equal((await press('Home')).top, 0);
    let down = 0;
    for (let i = 0; i < 6 && !down; i++) down = (await press('ArrowDown')).top;                       // first through the controls above, then into the text
    assert.ok(down > 0, 'the arrows read on where there is nothing more to choose');
    await page.getByPlaceholder('Search keys and pages').focus();
    await page.keyboard.type('jump');
    await page.keyboard.press('Home'); await page.keyboard.type('x');
    assert.equal(await page.getByPlaceholder('Search keys and pages').inputValue(), 'xjump', 'in a line of text Home belongs to the text');
    await page.mouse.move(200, 200); await page.mouse.move(260, 240);
    assert.equal(await app(() => window.app.input.mouse), true);
  });
});

test('under a finger: buttons with places of their own keep them, and a field stays in sight when the window gets lower', { timeout: 120000 }, async () => {
  await play({ ...REST, name: 'Thumb', size: [844, 390] }, async ({ page, app, wait }) => {
    await app(() => {
      for (const type of ['pointerdown', 'pointerup']) window.app.engine.canvas.dispatchEvent(new PointerEvent(type, { pointerType: 'touch', pointerId: 7, clientX: 600, clientY: 120, bubbles: true, cancelable: true }));       // the round buttons come with the first finger
      const on = window.on = { talk: true, out: false, horn: false };
      window.app.input.action('t.talk', { label: 'Talk', group: 'Test', keys: [], when: () => on.talk, touch: { label: 'Talk', order: 60 } }, {});
      window.app.input.action('t.out', { label: 'Out', group: 'Test', keys: [], when: () => on.out, touch: { label: 'Out', order: 3, place: 2 } }, {});
      window.app.input.action('t.horn', { label: 'Horn', group: 'Test', keys: [], when: () => on.horn, touch: { label: 'Horn', order: 4, place: 0 } }, {});
    });
    const places = async now => {
      await app((_, now) => { Object.assign(window.on, now); }, now);
      await wait(250);
      return page.evaluate(() => Object.fromEntries([...document.querySelectorAll('.touch-key')].filter(b => getComputedStyle(b).display !== 'none' && ['Talk', 'Out', 'Horn'].includes(b.textContent)).map(b => [b.textContent, b.style.right + b.style.bottom])));
    };
    const alone = await places({}), horn = await places({ horn: true }), both = await places({ out: true });
    assert.ok(alone.Talk); assert.equal(horn.Horn, alone.Talk, 'whoever has a place gets it, and the other one steps aside');
    assert.ok(horn.Talk && horn.Talk !== horn.Horn); assert.equal(both.Horn, horn.Horn);
    await places({ out: false, horn: false });
    const other = await places({ out: true }), again = await places({ horn: true });
    assert.equal(other.Out, both.Out, 'the same place, whichever of the two came first'); assert.deepEqual([again.Out, again.Horn], [both.Out, both.Horn]);

    await app(() => { const { h } = window.app.ui; window.app.ui.panel({ id: 't.low', title: 'Low', mount: el => el.append(h('div', { style: 'height:150px' }), h('input', { id: 'low', type: 'text' }), h('div', { style: 'height:300px' })) }).open(); });
    await page.locator('#low').focus();
    await page.setViewportSize({ width: 844, height: 230 });
    await wait(300);
    const box = await page.locator('#low').boundingBox();
    assert.ok(box.y >= 0 && box.y + box.height <= 230, `one sees what one types: ${JSON.stringify(box)}`);
  });
});
