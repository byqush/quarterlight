// One present a day in a real browser: the card, the unwrapping, what one reads afterwards, and that nothing stays hanging in the air afterwards.
import test from 'node:test';
import assert from 'node:assert/strict';
import { play } from '../../../tools/play.mjs';
import { server, sleep } from '../../../tools/testkit.mjs';
import { PARCEL } from '../shared/presents.js';

test('a present is offered, unwrapped and explained, and a quiet word comes once', { timeout: 170000 }, async () => {
  const s = await server({ only: ['core', 'economy', 'social', 'shell', 'avatars'] }), k = s.kernel;
  try {
    const bob = await s.client({ name: 'Bob' });
    await bob.enter('overglass');
    await play({ server: s, world: 'overglass', name: 'Tilda', size: [1280, 800], still: true }, async ({ page, app, wait, key, shot }) => {
      const me = await app(app => app.store.get('me').id), body = k.rooms.playerOf(me), other = k.rooms.playerOf(bob.me.id), mine = () => k.inventory.list(me).find(x => x.meta?.from === 'Bob');
      other.teleport(body.x + 1.2, body.y, body.z);
      const hangs = () => app(app => !!app.engine.scene.getObjectByName('economy-present'));
      const { gift } = await bob.request('economy.give', { user: me });
      await wait(app => /Bob has a present for you/.test(app.ui.root.textContent));
      await sleep(600);                                                                                  // a card does not listen in its first moment
      await key('y');
      await wait(app => !!app.engine.scene.getObjectByName('economy-present'));
      for (let i = 0; i < 100 && !mine(); i++) await sleep(50);
      assert.ok(mine(), 'the thing is there');
      assert.equal(k.db.get('SELECT receiver FROM economy_gifts WHERE id = ?', gift).receiver, me);
      await sleep(2900);
      if (process.env.SHOTS) await shot('f-present-scene');
      await wait(app => /From Bob: /.test(app.ui.root.textContent));                                     // only when the scene is over
      assert.equal(await hangs(), false);
      for (let i = 0; i < 100 && !k.db.get('SELECT receiver_told FROM economy_gifts WHERE id = ?', gift).receiver_told; i++) await sleep(50);
      assert.equal(k.db.get('SELECT receiver_told FROM economy_gifts WHERE id = ?', gift).receiver_told, 1);

      // Whoever used it out of the bag meanwhile is not asked any more
      await app((app, id) => { app.store.set('items', app.store.get('items').map(x => (x.id === id ? { ...x, meta: { ...x.meta, used: true } } : x))); }, mine().id);
      await wait(app => !/From Bob: /.test(app.ui.root.textContent), 2000);

      // Bob has given Tilda one today, so the word is about Cat
      const cat = await s.client({ name: 'Cat' });
      await cat.enter('overglass');
      k.bus.emit('social:friend', { a: me, b: cat.me.id });
      await wait(app => /You and Cat are friends now/.test(app.ui.root.textContent), 45000);
      if (process.env.SHOTS) await shot('f-present-nudge');
      assert.equal(k.inventory.count(me, PARCEL), 1);

      // On an upright phone the hand is held out in one line under the top bar, and not over the person it is for
      const next = k.rooms.playerOf(cat.me.id);
      next.teleport(body.x - 1.2, body.y, body.z);
      await page.setViewportSize({ width: 390, height: 844 });
      await wait((app, id) => !!app.players.get(id) && app.ui.root.dataset.screen === 'small', 8000, cat.me.id);
      await app((app, id) => { app.bus.emit('ui:player', { id }); }, cat.me.id);
      await page.getByRole('button', { name: 'Give your present' }).click();
      await wait(() => document.querySelector('.economy-present-out')?.offsetHeight > 0);
      await sleep(400);
      const card = await app(() => { const r = document.querySelector('.economy-present-out').getBoundingClientRect(); return { left: r.left, right: r.right, bottom: r.bottom }; });
      assert.ok(card.left >= 0 && card.right <= 390 && card.bottom < 844 * 0.35, JSON.stringify(card));
      assert.equal((await cat.next('economy.present-held')).from.name, 'Tilda');
      await page.getByRole('button', { name: 'Take it back' }).click();
      await cat.next('economy.present-down');
      assert.equal(k.inventory.count(me, PARCEL), 1);
      await cat.close();
    });
    await bob.close();
  } finally { await s.stop(); }
});
