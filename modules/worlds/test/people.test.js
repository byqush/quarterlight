// The page "People" of the world settings in a real browser: what it shows while others come, go and get another role.
import test from 'node:test';
import assert from 'node:assert/strict';
import { play } from '../../../tools/play.mjs';
import { server } from '../../../tools/testkit.mjs';

test('worlds: whoever has just been let build stands under the builders, without closing the page', { timeout: 120000 }, async () => {
  const s = await server({ only: ['core', 'worlds'] });
  try {
    await play({ server: s, world: 'overglass', name: 'Ann' }, async ({ page, app, wait }) => {
      const id = (await app(a => a.net.request('worlds.create', { name: 'Open Yard', template: 'core:studio', seed: 7 }))).card.id;
      await app((a, w) => a.travel.to(w), id);
      await wait(a => a.store.get('role') === 'owner' && window.QL_READY, 30000);
      const ben = await s.client({ name: 'Ben', keepChunks: false });
      s.kernel.worlds.update(id, { visibility: 'public' });
      await ben.enter(id);
      await app((a, w) => a.use('worlds').settings(w, 'people'), id);
      const list = title => page.locator('.worlds-keep-page').evaluate((el, t) => {
        const heads = [...el.querySelectorAll('h3')], at = heads.find(h => h.textContent.includes(t)), next = heads[heads.indexOf(at) + 1];
        return [...el.querySelectorAll('.worlds-keep-person')].filter(p => at && at.compareDocumentPosition(p) & 4 && !(next && next.compareDocumentPosition(p) & 4)).map(p => p.querySelector('.item-title').textContent);
      }, title);
      await wait(() => [...document.querySelectorAll('.worlds-keep-person .item-title')].some(n => n.textContent === 'Ben'), 10000);
      assert.deepEqual(await list('Builders'), ['Ann']);
      await ben.request('worlds.ask', { world: id });
      const yes = page.getByRole('button', { name: /^Yes/ });
      await yes.waitFor();
      await yes.click();
      await wait(() => { const p = [...document.querySelectorAll('.worlds-keep-person')].find(n => n.querySelector('.item-title').textContent === 'Ben'); return p && /Remove/.test(p.textContent); }, 6000);
      assert.deepEqual(await list('Builders'), ['Ann', 'Ben']);
    });
  } finally { await s.stop(); }
});
