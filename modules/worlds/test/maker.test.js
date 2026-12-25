// The maker in a real browser: the name can be seen and typed at once, and a world whose maker reloaded the page is spoken of on arrival.
import test from 'node:test';
import assert from 'node:assert/strict';
import { play } from '../../../tools/play.mjs';

test('worlds: naming a world, and finding it after F5', { timeout: 240000 }, async () => {
  await play({ only: ['core', 'worlds'], world: 'overglass', name: 'Ann' }, async ({ page, app, wait }) => {
    await app(a => a.use('worlds').create({ template: 'core:studio' }));
    const name = page.locator('.worlds-wish-name');
    await name.waitFor();
    const [box, foot] = [await name.boundingBox(), await page.locator('.worlds-wish-foot').boundingBox()];
    assert.ok(box.y + box.height <= foot.y, 'the name stands above the fold');
    await name.click();
    await page.keyboard.type('Friday Garden');
    assert.equal(await name.inputValue(), 'Friday Garden', 'the suggestion is gone with the first letter');
    // What somebody wrote themselves is not wiped away by a click into it.
    await page.locator('.worlds-wish-more').click();
    await name.click();
    await page.keyboard.press('End');
    await page.keyboard.type(' 2');
    assert.equal(await name.inputValue(), 'Friday Garden 2');

    await page.locator('.worlds-wish-go').click();
    await wait(500);
    await page.reload();
    await page.getByText('Friday Garden 2 is ready').waitFor({ timeout: 60000 });
  });
});
