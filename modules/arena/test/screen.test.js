// In the browser: the card after the Pit offers wave 6 to whoever may begin there, and F5 in the Ring puts one back into the same fight.
import test from 'node:test';
import assert from 'node:assert/strict';
import { play } from '../../../tools/play.mjs';
import { server, sleep } from '../../../tools/testkit.mjs';
import { EXTRA, MSG, STATE } from '../shared/ids.js';
import { until } from './stage.js';

const SHOTS = process.env.QL_SHOTS;                                          // a folder, for whoever wants to look

test('the card offers wave 6, the note about stakes has its spaces, and a reload is no defeat', { timeout: 170000 }, async t => {
  const s = await server({ only: ['core', 'economy', 'arena'] });
  t.after(() => s.stop());
  const bob = await s.client({ name: 'Bob' });
  await bob.enter('breakers');
  await play({ server: s, world: 'breakers', name: 'Ann', size: [1280, 720], quality: 1, tolerate: /ERR_|Failed to load|WebSocket/ }, async ({ page }) => {
    const k = s.kernel, room = k.rooms.ofUser(bob.me.id), id = k.users.byName('Ann').id, arena = room.data.arenaParts, ann = () => room.players.get(id), run = () => room.data.arenaPit;
    const has = (words, ms = 9000) => page.waitForFunction(w => document.querySelector('#ui').innerText.includes(w), words, { timeout: ms }), shot = name => SHOTS && page.screenshot({ path: `${SHOTS}/${name}.jpg`, type: 'jpeg' });
    const press = words => page.locator('button', { hasText: words }).first().click();
    k.store.set('global', 'x', 0); arena.k.store.set(`user:${id}`, 'pitBest', 5);

    run().down(ann());
    await until(() => arena.fight.of(ann()));
    await sleep(600);
    const f = arena.fight.of(ann()); f.safeUntil = 0;
    arena.fight.hurt(f, 500, { kind: 'meter', name: 'Meter' });
    await has('From wave 6');
    await shot('pit-card');
    await press('From wave 6');
    await until(() => arena.fight.of(ann()) && run().wave === 5, 5000);
    // No mouse: the signs name the keys that do the same, and they do it.
    await sleep(900);
    await page.keyboard.down(']');
    await until(() => ann()._extra[EXTRA.guard], 3000);
    await page.keyboard.up(']');
    await page.waitForFunction(() => [...document.querySelectorAll('.arena-arm-slot kbd')].map(e => e.textContent).join(' ') === '[ 2 ]', null, { timeout: 3000 });
    // The friend who is still down there comes up while the card is read: it does not send anybody back to nobody.
    await bob.request(MSG.pit, { do: 'down' });
    run().visits.get(id).cleared = 6;
    run().up(ann(), 'left');
    await has('Somebody is down there');
    run().up(room.players.get(bob.me.id), 'left');
    await has('All are up again');
    assert.equal(await page.locator('.arena-pit-card .primary').textContent(), 'From wave 1');
    await page.evaluate(() => window.app.ui.closeAll());
    await sleep(500);

    // What the server says about coins, and what the page says after it, are two sentences.
    const post = room.world.marks['arena-ring-corner'][0];
    ann().teleport(post.x + 1.5, post.y, post.z + 1.5);
    await sleep(700);
    await page.evaluate(() => { window.app.ui.closeAll(); window.app.ui.openPanel?.('arena.rings'); });
    if (!await page.locator('.arena-ring-note').count()) await page.keyboard.press('e');
    await page.waitForSelector('.arena-ring-note.is-short, .arena-ring-note', { timeout: 8000 });
    await page.waitForFunction(() => /password/.test(document.querySelector('.arena-ring-note')?.textContent ?? ''), null, { timeout: 8000 });
    const note = await page.evaluate(() => document.querySelector('.arena-ring-note').textContent);
    await shot('ring-note');
    assert.ok(!/[.!?][A-Z]/.test(note), note);
    await page.evaluate(() => window.app.ui.closeAll());

    const ask = what => ({ do: what, place: 'ring', stake: 0 });
    room.data.arenaRings.ring.sign(ann(), { stake: 0 });
    await bob.request(MSG.ring, ask('sign'));
    room.data.arenaRings.ring.ready(ann()); await bob.request(MSG.ring, ask('ready'));
    const at = room.data.arenaRings.ring;
    await until(() => at.match?.phase === 'play', 12000);
    const before = at.match.bout.id;
    await page.reload();
    await page.waitForFunction(() => window.QL_READY === true, null, { timeout: 60000 });
    await until(() => !room.state.get(STATE.ring).match.waits);
    await sleep(1500);
    await shot('ring-after-f5');
    assert.equal(at.match.phase, 'play'); assert.equal(at.match.bout.id, before);
    assert.equal(await page.evaluate(() => window.app.players.get(window.app.store.get('me').id).extra['arena.b']), before, 'the page is in the same fight');
    assert.ok(await page.evaluate(() => document.querySelector('#ui').classList.contains('arena-fights')), 'and knows it');
  });
});
