// The last screen of a page, and a part that did not start, in a real browser.
//   node tools/test.mjs client/kernel/app.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import { openBrowser, openPlayer } from '../../tools/lib-browser.mjs';
import { server, sleep } from '../../tools/testkit.mjs';

test('the last screen has the keys and the silence for itself, and a broken part is named to the people of the house', async t => {
  const s = await server({ only: ['core', 'social', 'club'] }), browser = await openBrowser();
  t.after(async () => { await browser.close(); await s.stop(); });
  const ann = await openPlayer(browser, s, { name: 'Ann', quality: 0, size: [900, 560], mute: false, tolerate: /./ }), { page } = ann;
  const ready = () => page.waitForFunction(() => window.QL_READY === true, null, { timeout: 60000 }), said = () => page.evaluate(() => [...document.querySelectorAll('.toast-text')].map(e => e.textContent).filter(text => /did not start/.test(text)));

  await page.keyboard.press('KeyQ');                             // the first press wakes the sound
  await page.waitForFunction(() => window.app.audio.ctx?.state === 'running', null, { timeout: 8000 });
  await page.evaluate(() => { window.app.ui._settings.open(); window.addEventListener('keydown', e => { if (window.stale) { window.stolen = true; e.preventDefault(); e.stopImmediatePropagation(); } }, true); });      // as the settings do while they wait for a new key
  await page.evaluate(() => { window.stale = true; window.app._halt('OVER', 'Another tab goes on.', 'Continue here'); });
  await page.keyboard.press('Enter');
  assert.deepEqual(await page.evaluate(() => [window.stale, document.activeElement.textContent]), [true, 'Continue here'], 'a key that was meant for the game does not answer');
  await sleep(750);
  await page.mouse.click(20, 20);
  assert.equal(await page.evaluate(() => window.app.audio.ctx.state), 'closed', 'and a click beside the button wakes nothing');
  await page.keyboard.press('KeyW');
  assert.deepEqual(await page.evaluate(() => [window.app.input.held('forward'), window.stolen ?? false]), [false, false], 'nobody else hears a key, not even who listened before');
  await page.keyboard.press('Enter');                            // the click took the focus from the button
  await page.waitForFunction(() => !window.stale, null, { timeout: 8000 });
  await ready();

  await page.context().route('**/modules/club/client/index.js*', r => r.fulfill({ contentType: 'text/javascript', body: 'this is not a module' }));
  await page.reload();
  await ready();
  await sleep(600);
  assert.deepEqual(await said(), [], 'a guest cannot do anything about it');
  await page.evaluate(() => window.app.http.post('/api/claim', { password: 'the first one runs the place' }));
  await page.reload();
  await ready();
  await page.waitForFunction(() => [...document.querySelectorAll('.toast-text')].some(e => /did not start/.test(e.textContent)), null, { timeout: 8000 });
  assert.deepEqual(await said(), ['"Sound and The Float" did not start on this page. The window of the server says more.']);

  await page.evaluate(() => window.app._halt('SHUT', 'Nobody comes in.', null));
  assert.equal(await page.locator('#ql-halt button').count(), 0, 'no button where it would promise something');
});

test('an address from another page takes nobody out of the game: whoever is signed in stays who they are', async t => {
  const s = await server({ only: ['core'] }), browser = await openBrowser();
  t.after(async () => { await browser.close(); await s.stop(); });
  const { page } = await openPlayer(browser, s, { name: 'Ann', quality: 0, size: [900, 560] });
  await page.goto(`${s.url}/?auto=Visitor&q=0&mute=1`);
  await page.waitForFunction(() => window.QL_READY === true, null, { timeout: 60000 });
  assert.equal(await page.evaluate(() => window.app.store.get('me').name), 'Ann');
});
