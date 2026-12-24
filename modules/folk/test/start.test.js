// The way from the title into the city waits for no shader of the people there, nor for that of the light that comes towards whoever arrives
// (modules/hub/client/voice/arrival.js): both are built while somebody reads the title, once.
import test from 'node:test';
import assert from 'node:assert/strict';
import { openBrowser } from '../../../tools/lib-browser.mjs';
import { server } from '../../../tools/testkit.mjs';

/** Counts how often the programs are built whose text has one of these words. */
function count() {
  const G = WebGL2RenderingContext.prototype, text = new WeakMap(), whole = new WeakMap(), { shaderSource, attachShader, linkProgram } = G, words = { people: 'aSwing', light: 'uFront' };
  window.__built = { people: 0, light: 0 };
  G.shaderSource = function (s, t) { text.set(s, t); return shaderSource.call(this, s, t); };
  G.attachShader = function (p, s) { whole.set(p, (whole.get(p) ?? '') + text.get(s)); return attachShader.call(this, p, s); };
  G.linkProgram = function (p) { for (const [name, word] of Object.entries(words)) if (whole.get(p).includes(word)) window.__built[name]++; return linkProgram.call(this, p); };
}

test('the people far away and the light of the arrival have their shaders before PLAY, and are built once', { timeout: 170000 }, async () => {
  const s = await server({ only: ['core', 'hub', 'folk'] });
  let browser = null;
  try {
    browser = await openBrowser();
    const page = await (await browser.newContext({ viewport: { width: 960, height: 540 } })).newPage(), built = () => page.evaluate(() => window.__built);
    await page.addInitScript(count);
    await page.goto(s.url);
    await page.locator('.title-start').waitFor({ timeout: 40000 });
    await page.waitForFunction(() => window.__built.people && window.__built.light, null, { timeout: 20000 }).catch(() => {});
    assert.deepEqual(await built(), { people: 1, light: 1 }, 'while the title stands');
    await page.locator('.title-start').click();
    await page.locator('.crt:not([inert]) input').first().fill('Ann');
    await page.getByRole('button', { name: 'PLAY', exact: true }).click();
    await page.waitForFunction(() => window.app.use('hub.voice').arrival._state?.k > 0.2, null, { timeout: 60000 });
    await page.waitForFunction(() => window.app.use('hub.voice').arrival._state === null && window.app.engine.scene.getObjectByName('folk far away')?.count > 0, null, { timeout: 30000 });
    assert.deepEqual(await built(), { people: 1, light: 1 }, 'after the light has come and people are drawn');
  } finally { await browser?.close().catch(() => {}); await s.stop(); }
});
