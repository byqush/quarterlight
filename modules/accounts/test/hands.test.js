// In the browser: what somebody has begun is still there after a slip, and the keyboard never loses its place or does the next thing by itself.
import test from 'node:test';
import assert from 'node:assert/strict';
import { server } from '../../../tools/testkit.mjs';
import { play } from '../../../tools/play.mjs';
import { REPORT_REASONS } from '../shared/messages.js';

test('a half-written report waits, a second one shows on the open desk, and the keyboard keeps its place', { timeout: 175000 }, async t => {
  const s = await server({ only: ['core', 'accounts'] });
  t.after(() => s.stop());
  const ben = await s.client({ name: 'Ben' }), cat = await s.client({ name: 'Cat' }), dan = await s.client({ name: 'Dan' });
  for (const c of [ben, cat, dan]) await c.enter('overglass');
  await play({ server: s, world: 'overglass', name: 'Vera', quality: 0, size: [1280, 800] }, async ({ page, app, wait }) => {
    const focus = () => page.evaluate(() => { const el = document.activeElement; return { tag: el.tagName, text: el.tagName === 'BUTTON' ? el.textContent : '', inside: !!el.closest('.panel') }; });
    const report = async () => { await app((app, id) => { app.use('accounts').report({ kind: 'user', id, name: 'Ben' }); }, ben.me.id); await page.locator('.accounts-report-form').waitFor(); };
    const gone = () => page.locator('.accounts-report-form').waitFor({ state: 'detached' });
    const form = () => page.evaluate(() => ({ reason: document.querySelector('.accounts-report-form input[type=radio]:checked')?.value ?? null, text: document.querySelector('#accounts-report-text').value,
      block: document.querySelector('#accounts-report-block').checked, ready: !document.querySelector('.accounts-report-form [type=submit]').disabled }));

    await report();
    assert.match(await page.locator('.accounts-report-block').textContent(), /disappear from your screen.*They can still see you in public places/);
    await page.locator('.accounts-report-form input[value=threat]').check();
    await page.locator('#accounts-report-text').fill('He wrote where I live');
    await page.locator('#accounts-report-block').check();
    await page.keyboard.press('Escape');
    await gone();
    await report();
    assert.deepEqual(await form(), { reason: 'threat', text: 'He wrote where I live', block: true, ready: true });
    await page.locator('#accounts-report-block').uncheck();
    await page.locator('.accounts-report-form [type=submit]').click();
    await page.locator('.accounts-report-thanks button').click();
    await report();
    assert.deepEqual(await form(), { reason: null, text: '', block: false, ready: false }, 'what was sent is not offered again');
    await page.keyboard.press('Escape');
    await gone();

    // Vera looks after the place now. The report about Ben lies on her desk, with half a sentence in the form beside it, when Cat reports him too.
    await app(app => app.http.post('/api/claim', { password: 'a long password' }));
    await wait(app => app.store.get('me').role === 'admin');
    await page.locator('.dialog', { hasText: 'You look after this place now' }).getByRole('button').first().click();
    for (const c of [cat, dan]) await app((app, id) => app.net.request('accounts.punish', { id, kind: 'mute', minutes: 60, reason: 'Shouting' }), c.me.id);
    await cat.request('accounts.report', { kind: 'user', id: ben.me.id, reason: 'unkind', text: 'first words' });
    await app(app => { app.ui._panels().find(p => p.id === 'accounts.desk').open(); });
    await page.locator('.accounts-desk-list [role=option]', { hasText: REPORT_REASONS.find(r => r.id === 'unkind').label }).click();
    await page.locator('.accounts-desk-quote', { hasText: 'first words' }).waitFor();
    await cat.request('accounts.report', { kind: 'user', id: ben.me.id, reason: 'threat', text: 'and then he found my street' });
    await page.locator('.accounts-desk-quote', { hasText: 'he found my street' }).waitFor({ timeout: 5000 });

    // Enter twice on Lift: one person is free, the other is not, and the keyboard is still in the panel.
    await page.getByRole('tab', { name: 'Running' }).click();
    const lift = page.locator('.accounts-desk-table td.end button');
    await lift.first().focus();
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => document.querySelectorAll('.accounts-desk-table td.end button').length === 1);
    const at = await focus();
    assert.deepEqual([at.inside, at.text], [true, ''], 'in the panel, on no button');
    await page.keyboard.press('Enter');
    await page.waitForTimeout(300);
    assert.equal(await lift.count(), 1);
  });
});
