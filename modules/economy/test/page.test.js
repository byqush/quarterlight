// The panels under real hands: a double click buys once, the keyboard keeps its place, a form outlives a broken line, and every tile says what it costs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { server, sleep } from '../../../tools/testkit.mjs';
import { play } from '../../../tools/play.mjs';
import { BENCH } from '../shared/recipes.js';
import { BOARD, EARN_FIRST } from '../shared/rules.js';

const PASS = 'lanterns at noon', ONLY = ['core', 'economy'], WIRE = 'economy:copper-wire', RELAY = 'economy:relay', HORN = 'economy:pocket-horn';
const FOOT = '.economy-board-foot button', REST = 1100;

test('double clicks, the keyboard, a broken line and the names of things', { timeout: 300000 }, async t => {
  const s = await server({ only: ONLY }), k = s.kernel, eco = k.use('economy');
  t.after(() => s.stop());
  const { offers } = (await import('../server/index.js')).default.eco;
  const [bob, cat] = [await s.client({ name: 'Bob', password: PASS }), await s.client({ name: 'Cat', password: PASS })];
  for (const c of [bob, cat]) { await c.enter('overglass'); eco.reward(c.me.id, { coins: EARN_FIRST }, 'For the test', `test:${c.me.id}`); }
  const offer = (id, item, price, qty = 1) => { eco.give(id, item, qty); return offers.put(id, BOARD, { stack: k.inventory.list(id).find(x => x.item === item).id, qty, price }); };

  await play({ server: s, only: ONLY, world: 'overglass', name: 'Ann', quality: 0, size: [1280, 800], still: true, mute: true, tolerate: /WebSocket|ERR_/ }, async ({ app, page, key }) => {
    const me = await app(a => a.store.get('me').id);
    await app((a, password) => a.http.post('/api/claim', { password }).then(r => a.store.set('me', r.me)), PASS);
    eco.reward(me, { coins: EARN_FIRST }, 'For the test', `test:${me}`);
    k.wallet.grant(me, 5000, 'For the test');
    const coins = () => k.wallet.balance(me), have = item => k.inventory.count(me, item);
    const open = (id, data) => app((a, [i, d]) => { a.ui.closeAll(); a.ui._panels().find(p => p.id === i).open(d); }, [id, data]);
    const board = async (data = { page: 'browse' }) => { await open('economy.board', data); await sleep(400); };
    const focus = () => app(() => document.activeElement.getAttribute('aria-label') ?? document.activeElement.textContent.trim() ?? '');
    const twice = async (where, gap = 100) => {
      const b = await page.locator(where).last().boundingBox(), x = b.x + b.width / 2, y = b.y + b.height / 2;
      await page.mouse.move(x, y);
      for (const clickCount of [1, 2]) { await page.mouse.down({ clickCount }); await sleep(30); await page.mouse.up({ clickCount }); await sleep(gap); }
      await sleep(400);
    };

    const part = (name, fn) => t.test(name, () => { offers.clear(BOARD); return fn(); });
    const standAt = prop => k.rooms.playerOf(me).teleport(prop.x + Math.sin(prop.yaw) * 1.8, prop.y + 0.2, prop.z + Math.cos(prop.yaw) * 1.8);

    await part('two offers of the same thing sound different', async () => {
      offer(cat.me.id, RELAY, 400, 2); offer(bob.me.id, RELAY, 1);
      await board();
      assert.deepEqual(await app(() => [...document.querySelectorAll('.economy-board-grid .economy-tile')].map(e => e.getAttribute('aria-label')).sort()), ['Relay, 2 pieces, from Cat, 400 coins', 'Relay, from Bob, 1 coin']);
    });

    await part('the board: two clicks buy one offer, and the next one can be bought a moment later', async () => {
      offer(bob.me.id, RELAY, 900); await sleep(5); offer(cat.me.id, WIRE, 10);
      await board();
      const had = coins();
      await twice(FOOT);
      assert.equal(coins(), had - 10);
      assert.equal(have(RELAY), 0);
      await sleep(REST);
      assert.equal(await page.locator(FOOT).last().isEnabled(), true);
    });

    await part('the board: two clicks on "Look at something else" buy nothing', async () => {
      offer(bob.me.id, RELAY, 300); await sleep(5);
      const first = offer(cat.me.id, WIRE, 10);
      await board();
      offers.withdraw(cat.me.id, first.id);
      await page.locator(FOOT, { hasText: 'Look at something else' }).waitFor();
      const had = coins();
      await twice(FOOT);
      assert.equal(coins(), had);
      assert.match(await page.locator(FOOT).last().innerText(), /300/);
    });

    await part('the board: after Enter the keyboard is at the next offer, not at a button that buys', async () => {
      offer(bob.me.id, RELAY, 8); await sleep(5); offer(cat.me.id, WIRE, 7);
      await board();
      await page.locator(FOOT).last().focus();
      await key('Enter'); await sleep(400);
      assert.equal(await focus(), 'Relay, from Bob, 8 coins');
    });

    await part('a narrow window: the chosen offer covers the list, and the second tap does not buy it', async () => {
      offer(bob.me.id, RELAY, 9);
      await page.setViewportSize({ width: 420, height: 600 });
      try {
        await board();
        const had = coins();
        await page.locator('.economy-board-grid .economy-tile').first().click();
        const b = await page.locator(FOOT).last().boundingBox();
        await page.mouse.click(b.x + b.width / 2, b.y + b.height / 2);
        await sleep(300);
        assert.equal(coins(), had);
        await sleep(REST);
        await page.locator(FOOT).last().click(); await sleep(300);
        assert.equal(coins(), had - 9, 'a moment later it can be bought');
      } finally { await page.setViewportSize({ width: 1280, height: 800 }); }
    });

    await part('my offers: two clicks take back one', async () => {
      offer(me, WIRE, 11); await sleep(5); offer(me, WIRE, 12); await sleep(5); offer(me, WIRE, 13);
      await board({ page: 'mine' });
      const first = page.locator('.economy-board-mine .item button').first(), b = await first.boundingBox();
      await first.focus(); await key('Enter');
      await page.waitForFunction(() => document.querySelectorAll('.economy-board-mine .item').length === 2);
      assert.match(await focus(), /^2 of/);
      await page.mouse.click(b.x + b.width / 2, b.y + b.height / 2);              // the next slip has moved up under the pointer
      await sleep(300);
      assert.deepEqual(offers.byUser(me).map(o => o.price).sort(), [11, 12]);
    });

    await part('a stall: two clicks buy one piece, and the keyboard keeps its place', async () => {
      const stall = k.rooms.playerOf(me).room.props.all('economy:stall').find(p => p.data.stall === 'parts');
      standAt(stall);
      await sleep(500);
      await app(async (a, id) => { a.ui.closeAll(); await a.props.use(id); }, stall.id);
      await page.waitForSelector('.economy-shop-foot .primary');
      await page.locator('.economy-shop-list .economy-tile', { hasText: 'Spring' }).click(); await sleep(200);
      const buy = '.economy-shop-foot .primary';
      await twice(buy);
      assert.equal(have('economy:spring'), 1);
      await sleep(REST);
      await page.locator(buy).focus(); await key('Enter'); await sleep(400);
      assert.equal(have('economy:spring'), 2);
      assert.match(await focus(), /^Spring, \d+ coins$/);
    });

    await part('a counter: when the chosen thing is sold to somebody else, one that looks different rests before it can be bought', async () => {
      const at = k.rooms.playerOf(me), prop = at.room.props.add({ type: 'economy:counter', x: at.x, y: at.y, z: at.z - 1.5, yaw: 0, data: { name: 'Bob sells' } }, { save: false });
      k.rooms.playerOf(cat.me.id).teleport(at.x, at.y, at.z);
      const [, red] = [null, { dye: ['#ff0000'] }].map(meta => {
        const { id } = eco.give(bob.me.id, HORN, 1);
        k.inventory.setMeta(id, meta);
        return offers.put(bob.me.id, `prop:${prop.id}`, { stack: id, qty: 1, price: 40 });
      });
      await app((a, id) => { a.ui.closeAll(); return a.props.use(id); }, prop.id);
      const tiles = page.locator('.economy-shop-list .economy-tile'), buy = page.locator('.economy-shop-foot .primary');
      await buy.waitFor();
      await tiles.first().click();                 // newest first: the red one
      assert.equal(await buy.isEnabled(), true);
      k.wallet.grant(cat.me.id, 100, 'For the test');
      await cat.request('economy.take', { offer: red.id, price: 40 });
      await page.waitForFunction(() => document.querySelectorAll('.economy-shop-list .economy-tile').length === 1);
      assert.equal(await buy.isEnabled(), false);
      await sleep(REST);
      assert.equal(await buy.isEnabled(), true);
      await app(a => a.ui.closeAll());
      at.room.props.remove(prop.id);
    });

    await part('the bench: two clicks take one toy apart, not two', async () => {
      eco.give(me, HORN, 2);
      standAt(k.rooms.playerOf(me).room.props.all(BENCH)[0]);
      await sleep(500);
      await open('economy.bench', { left: {} });
      await page.locator('.economy-bench-tabs [data-page=undo]').click(); await sleep(200);
      await twice('.economy-bench-foot .primary');
      assert.equal(have(HORN), 1);
    });

    await part('the form keeps amount and price when the line breaks', async () => {
      eco.give(me, RELAY, 5);
      await board({ page: 'sell', stack: k.inventory.list(me).find(x => x.item === RELAY).id });
      const read = () => app(() => [...document.querySelectorAll('.economy-board-form input')].map(i => i.value));
      await page.locator('.economy-board-form input[type=number]').first().fill('3');
      await page.locator('.economy-ask input').fill('777');
      assert.deepEqual(await read(), ['3', '3', '777']);
      const back = app(a => new Promise(done => { const off = a.bus.on('net:back', () => { off(); done(true); }); }));
      for (const line of k.net._userSockets(me)) line.terminate();
      await back; await sleep(400);
      assert.deepEqual(await read(), ['3', '3', '777']);
      await app(a => a.store.set('me', { ...a.store.get('me') })); await sleep(300);
      assert.deepEqual(await read(), ['3', '3', '777']);
      await board({ page: 'sell', stack: k.inventory.list(me).find(x => x.item === RELAY).id });
      assert.deepEqual(await read(), ['3', '3', '777'], 'also when the panel was closed in between');
    });

    await part('the trading table: two clicks on "Agree" agree', async () => {
      const at = k.rooms.playerOf(me), had = coins();
      k.rooms.playerOf(bob.me.id).teleport(at.x + 1, at.y, at.z);
      await app(a => a.ui.closeAll());
      const { trade } = await bob.request('economy.trade', { user: me });
      await app((a, d) => a.net.request('economy.trade-answer', d), { trade, yes: true });
      const { version } = await bob.request('economy.trade-put', { trade, lots: [], coins: 5 });
      await bob.request('economy.trade-ready', { trade, version, ready: true });
      await sleep(1500);                           // after a change by Bob the button rests
      await twice('.economy-trade-foot .big');
      assert.equal((await bob.next('economy.trade-over', d => d.trade === trade, 6000)).done, true);
      assert.equal(coins(), had + 5);
    });

    await part('after a break in the middle of a trade the page says what the server says', async () => {
      const trade = async lit => {
        const at = k.rooms.playerOf(me);
        k.rooms.playerOf(bob.me.id).teleport(at.x + 1, at.y, at.z);
        const { trade: id } = await bob.request('economy.trade', { user: me });
        await app((a, d) => a.net.request('economy.trade-answer', d), { trade: id, yes: true });
        const { version } = await bob.request('economy.trade-put', { trade: id, lots: [], coins: 5 });
        await sleep(100);
        await app((a, d) => a.net.request('economy.trade-ready', d), { trade: id, version, ready: true });
        if (lit) await bob.request('economy.trade-ready', { trade: id, version, ready: true });
        return id;
      };
      const says = text => page.locator('.toast', { hasText: text }).first().waitFor({ timeout: 8000 });
      await app(a => a.ui.closeAll());

      const id = await trade(true), had = coins();
      await app(a => a.bus.emit('net:lost', {}));                                 // her page has noticed, the server has not: the swap goes on
      await says('Once it is back, you hear how it ended.');
      await bob.next('economy.trade-over', d => d.trade === id && d.done, 6000);
      await app(a => a.bus.emit('net:back', {}));
      await says('From Bob: 5 coins.');
      assert.equal(coins(), had + 5);

      await trade(false);
      for (const line of k.net._userSockets(me)) line.terminate();
      await says('The trade is over. Nothing was swapped.');
      assert.equal(coins(), had + 5);
    });

    await part('the shaders made ready for turntables are those of a real preview, not of lamps nobody uses', async () => {
      /** How many programs a thing under these lamps still needs. */
      const needs = shadow => app((a, [item, on]) => {
        const { THREE, renderer } = a.engine, scene = new THREE.Scene(), key = new THREE.DirectionalLight(), target = new THREE.WebGLRenderTarget(16, 16, { type: THREE.HalfFloatType, samples: 4, stencilBuffer: false }), was = renderer.getRenderTarget(), before = renderer.info.programs.length;
        key.castShadow = on;
        key.shadow.autoUpdate = false;
        scene.add(key, new THREE.HemisphereLight(), a.use('economy').model(item));
        renderer.setRenderTarget(target);
        renderer.compile(scene, new THREE.PerspectiveCamera());
        renderer.setRenderTarget(was);
        return renderer.info.programs.length - before;
      }, [RELAY, shadow]);
      assert.equal(await needs(true), 0);
      assert.ok(await needs(false) > 0);
    });
  });
});
