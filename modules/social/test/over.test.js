// A question that cannot wait, over an open panel or a dialog, in a real browser: it covers no main button, and no message lies on it.
import assert from 'node:assert/strict';
import test from 'node:test';
import { play } from '../../../tools/play.mjs';
import { server } from '../../../tools/testkit.mjs';

test('the card of a journey over a panel and over a dialog, on a wide screen and on a phone both ways', { timeout: 240000 }, async t => {
  const s = await server({ only: ['core', 'accounts', 'social', 'worlds'] });
  t.after(() => s.stop());
  const away = await Promise.all(['Elsewhere', 'Somewhere'].map(name => s.kernel.worlds.create({ name, template: 'core:void', ownerId: null, visibility: 'public' })));
  const ada = await s.client({ name: 'Ada', keepChunks: false });
  await ada.enter('overglass');
  for (const [name, size] of [['Bea', [1280, 720]], ['Cy', [390, 844]], ['Dot', [844, 390]]]) {
    await play({ server: s, world: 'overglass', name, size, quality: 0, params: size[0] < 900 ? { touch: 1 } : undefined }, async ({ page, app, wait }) => {
      const asked = app(a => new Promise(done => a.net.on('social.party.asked', done)).then(() => 1)).catch(() => {});
      await ada.request('social.party.invite', { to: await app(a => a.store.get('me').id) });
      await Promise.race([asked, wait(3000)]);
      await page.locator('.social-ask button').first().click();
      await wait(600);

      const card = page.locator('.social-asks.is-over .social-ask');
      const journey = async () => { await ada.enter(away.find(w => w.id !== s.kernel.rooms.ofUser(ada.me.id).world.id).id); await card.waitFor({ timeout: 15000 }); await wait(500); };
      /** What of the card is hidden by something else, and what lies under it. */
      const seen = main => page.evaluate(main => {
        const box = document.querySelector('.social-asks.is-over .social-ask').getBoundingClientRect(), top = el => { const b = el.getBoundingClientRect(); return el.contains(document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2)); };
        const meets = el => { const b = el.getBoundingClientRect(); return b.width > 0 && Math.min(b.right, box.right) - Math.max(b.left, box.left) > 1 && Math.min(b.bottom, box.bottom) - Math.max(b.top, box.top) > 1; };
        return { inside: box.left >= 0 && box.top >= 0 && box.right <= innerWidth && box.bottom <= innerHeight, buttons: [...document.querySelectorAll('.social-asks.is-over button')].map(top), toasts: [...document.querySelectorAll('.toast')].map(meets), covered: [...document.querySelectorAll(main)].map(meets) };
      }, main);

      await app(a => a.use('worlds').create({ template: 'core:studio' }));
      await page.locator('.worlds-wish-go').waitFor();
      await journey();
      await app(a => { a.ui.toast('Something to start with, and a line that is as long as the lines of this place get.', { ms: 60000 }); });
      await wait(400);
      assert.deepEqual(await seen('.worlds-wish-go'), { inside: true, buttons: [true, true], toasts: [false], covered: [false] }, `${name}, in the maker`);
      await page.getByRole('button', { name: 'Stay' }).click();
      await card.waitFor({ state: 'detached' });
      await wait(() => ['--over-low', '--over-top'].every(v => getComputedStyle(document.getElementById('ui')).getPropertyValue(v).trim() === '0px'), 3000);          // the messages have their place again

      await app(a => { a.ui.closeAll(); a.ui.confirm('Take it away?\nThis cannot be taken back.', { ok: 'Take it away' }); });
      await page.locator('.dialog').waitFor();
      await journey();
      const over = await seen('.dialog-actions button');
      assert.deepEqual([over.buttons, over.toasts.some(Boolean), over.covered.some(Boolean)], [[true, true], false, false], `${name}, over a dialog`);
      await page.getByRole('button', { name: 'Stay' }).click();
      await card.waitFor({ state: 'detached' });
      assert.equal(await page.locator('.dialog').count(), 1, 'the question that was there before still waits for its answer');
    });
    await ada.request('social.party.leave');
    await ada.enter('overglass');
  }
});
