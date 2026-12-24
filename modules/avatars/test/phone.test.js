// The mirror room on the glass of a phone, in a real browser: the way on is always whole, and there is room for the choices.
import test from 'node:test';
import assert from 'node:assert/strict';
import { play } from '../../../tools/play.mjs';

const SIZES = [[844, 390], [740, 360], [667, 375], [390, 844], [1280, 720]];

test('every page of the mirror room fits on every glass', { timeout: 240000 }, async () => {
  await play({ only: ['core', 'avatars'], world: 'overglass', name: 'Thumb', size: SIZES[0], tolerate: /^\[(?!avatars|kernel)[a-z]+\] / }, async ({ page, app }) => {
    /** What of the room cannot be used at this size: buttons that are cut or covered, too little room, colours without a name. */
    const look = first => page.evaluate(async first => {
      const wrong = [], room = document.querySelector('.avatars-mirror'), rest = ms => new Promise(r => setTimeout(r, ms));
      const whole = el => {
        const b = el.getBoundingClientRect(), x = b.left + b.width / 2, y = b.top + b.height / 2, hit = document.elementFromPoint(x, y);
        return b.width > 0 && b.left >= 0 && b.top >= 0 && b.right <= innerWidth && b.bottom <= innerHeight && (el === hit || el.contains(hit));
      };
      const codes = where => { for (const b of room.querySelectorAll('[role=radio]')) if (/#[0-9a-f]{6}/i.test(`${b.title} ${b.getAttribute('aria-label')}`) || !b.title) wrong.push(`${where}: ${b.getAttribute('aria-label')}`); };
      for (const tab of room.querySelectorAll('.tabs > [data-tab]')) {
        if (tab.hidden) continue;
        tab.scrollIntoView();
        tab.click();
        await rest(120);
        for (const act of first ? ['done', 'skip', 'shuffle', 'undo'] : ['done', 'shuffle', 'undo', 'strip']) if (!whole(room.querySelector(`[data-act=${act}]`))) wrong.push(`${tab.dataset.tab}: ${act} is cut or covered`);
        const space = room.querySelector('.avatars-mirror-sections').clientHeight;
        if (space < 90) wrong.push(`${tab.dataset.tab}: only ${space} px for the choices`);
        codes(tab.dataset.tab);
      }
      if (!first) {                                  // with a thing chosen the closet has one more line, and the dye bench is behind it
        room.querySelector('.tabs > [data-tab=closet]').click();
        room.querySelector('.avatars-mirror-sections .avatars-tile').click();
        await rest(120);
        const space = room.querySelector('.avatars-mirror-sections').clientHeight;
        if (space < 90) wrong.push(`closet, something chosen: only ${space} px for the choices`);
        room.querySelector('[data-act=dye]').click();
        await rest(120);
        if (!whole(room.querySelector('[data-act=apply]'))) wrong.push('dye bench: the button is cut or covered');
        codes('dye bench');
        room.querySelector('[data-act=back]').click();
      }
      if (first && !whole(room.querySelector('.avatars-mirror-initials')) && room.querySelector('[data-tab=sign]').hidden) wrong.push('the initials cannot be reached');
      return wrong;
    }, first);
    for (const first of [true, false]) {
      await app((a, first) => a.use('avatars').wardrobe({ first, tab: 'body' }), first);
      await page.waitForSelector('.avatars-mirror');
      for (const [width, height] of SIZES) {
        await page.setViewportSize({ width, height });
        await page.waitForTimeout(350);
        assert.deepEqual(await look(first), [], `${width}x${height}, ${first ? 'first visit' : 'wardrobe'}`);
      }
      await page.setViewportSize({ width: 844, height: 390 });
      await page.click('.avatars-mirror [data-act=done]');
      await page.waitForSelector('.avatars-mirror', { state: 'detached' });
    }
  });
});
