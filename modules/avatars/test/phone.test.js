// The mirror room at every size of glass and of letters, in a real browser: the way on is always whole and in its corner, and there is room for the choices.
// And the key for emotes under a finger: one place of its own, whatever else comes up beside it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { play } from '../../../tools/play.mjs';

const HUGE = 1.3, LARGE = 1.15;                       // of the setting "Text size"
const SIZES = [[844, 390], [740, 360], [667, 375], [390, 844], [1280, 720], [1280, 720, LARGE], [1280, 720, HUGE], [1600, 900, HUGE], [844, 390, HUGE], [390, 844, HUGE]];

test('every page of the mirror room fits on every glass', { timeout: 240000 }, async () => {
  await play({ only: ['core', 'avatars'], world: 'overglass', name: 'Thumb', size: SIZES[0], tolerate: /^\[(?!avatars|kernel)[a-z]+\] / }, async ({ page, app }) => {
    /** What of the room cannot be used at this size: buttons that are cut or covered, too little room, colours without a name. */
    const look = first => page.evaluate(async first => {
      const wrong = [], corners = [], room = document.querySelector('.avatars-mirror'), rest = ms => new Promise(r => setTimeout(r, ms));
      const whole = el => {
        const b = el.getBoundingClientRect(), x = b.left + b.width / 2, y = b.top + b.height / 2, hit = document.elementFromPoint(x, y);
        const frame = room.getBoundingClientRect();        // the panel cuts off before the window does
        return b.width > 0 && b.left >= frame.left && b.top >= frame.top && b.right <= frame.right && b.bottom <= frame.bottom && (el === hit || el.contains(hit));
      };
      const codes = where => { for (const b of room.querySelectorAll('[role=radio]')) if (/#[0-9a-f]{6}/i.test(`${b.title} ${b.getAttribute('aria-label')}`) || !b.title) wrong.push(`${where}: ${b.getAttribute('aria-label')}`); };
      for (const tab of room.querySelectorAll('.tabs > [data-tab]')) {
        if (tab.hidden) continue;
        tab.scrollIntoView();
        tab.click();
        await rest(120);
        for (const act of first ? ['done', 'skip', 'shuffle', 'undo'] : ['done', 'shuffle', 'undo', 'strip']) if (!whole(room.querySelector(`[data-act=${act}]`))) wrong.push(`${tab.dataset.tab}: ${act} is cut or covered`);
        const { right, bottom } = room.querySelector('[data-act=done]').getBoundingClientRect(), end = room.getBoundingClientRect(), gap = Math.max(end.right - right, end.bottom - bottom);
        corners.push(`${Math.round(right)},${Math.round(bottom)}`);
        if (gap > 48) wrong.push(`${tab.dataset.tab}: the big button stands ${Math.round(gap)} px from its corner`);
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
        const said = room.querySelector('.avatars-mirror-foot > p'), lines = said.clientHeight / parseFloat(getComputedStyle(said).lineHeight);
        if (said.textContent && lines > 3.1) wrong.push(`closet, something chosen: the line at the bottom stands in ${Math.round(lines)} lines`);
        room.querySelector('[data-act=dye]').click();
        await rest(120);
        if (!whole(room.querySelector('[data-act=apply]'))) wrong.push('dye bench: the button is cut or covered');
        codes('dye bench');
        room.querySelector('[data-act=back]').click();
      }
      const over = (a, b) => { const p = a.getBoundingClientRect(), q = b.getBoundingClientRect(); return p.width && q.width && p.left < q.right - 1 && q.left < p.right - 1 && p.top < q.bottom - 1 && q.top < p.bottom - 1; };
      if (first) {                                   // initials the server refuses: the reason and the field can both be read
        const field = room.querySelector('.avatars-mirror-initials'), was = field.value, error = room.querySelector('.field-error');
        field.value = 'A';
        room.querySelector('[data-act=done]').click();
        for (let i = 0; i < 50 && !error.textContent; i++) await rest(60);
        await rest(60);
        if (!error.textContent || !whole(error)) wrong.push('nobody can read what is wrong with the initials');
        if (!whole(field) || over(field, error)) wrong.push('the field for the initials lies under what is said about it');
        field.value = was;
        field.dispatchEvent(new Event('input'));
        if (document.querySelector('.toast')) wrong.push('a message was there before');
      }
      window.app.ui.toast('+60 Something to start with');
      await rest(300);
      const toast = document.querySelector('.toast'), figure = room.querySelector('.avatars-mirror-stage').getBoundingClientRect(), t = toast.getBoundingClientRect(), middle = figure.left + figure.width / 2;
      for (const what of ['.avatars-mirror-hint', '.avatars-mirror-tools > button', '.tabs > button', '[data-act=done]']) for (const el of room.querySelectorAll(what)) if (over(toast, el)) wrong.push(`a message lies over ${what}`);
      if (innerWidth < innerHeight && t.left < middle && t.right > middle && t.top < figure.top + figure.height * 0.6) wrong.push('a message lies over the face');
      toast.click();
      for (let i = 0; i < 30 && document.querySelector('.toast'); i++) await rest(60);
      if (new Set(corners).size > 1) wrong.push(`the big button moves: ${corners.join(' / ')}`);
      const hint = room.querySelector('.avatars-mirror-hint').getBoundingClientRect(), stage = room.querySelector('.avatars-mirror-stage').getBoundingClientRect(), dice = room.querySelector('[data-act=shuffle]').getBoundingClientRect();
      if (hint.height && (hint.top < stage.top + stage.height * 0.75 || (hint.top < dice.bottom && dice.top < hint.bottom && hint.left < dice.right && dice.left < hint.right))) wrong.push('the hint is not at the foot of the figure, where no message comes up');
      if (first && !whole(room.querySelector('.avatars-mirror-initials')) && room.querySelector('[data-tab=sign]').hidden) wrong.push('the initials cannot be reached');
      return wrong;
    }, first);
    for (const first of [true, false]) {
      await app((a, first) => a.use('avatars').wardrobe({ first, tab: 'body' }), first);
      await page.waitForSelector('.avatars-mirror');
      await page.waitForFunction(() => { const room = document.querySelector('.avatars-mirror'); return !document.getAnimations().some(a => a.effect?.target?.contains(room)); });      // the panel has come to rest
      for (const [width, height, text = 1] of SIZES) {
        await page.setViewportSize({ width, height });
        await app((a, text) => a.settings.set('ui.textSize', text), text);
        await page.waitForTimeout(350);
        assert.deepEqual(await look(first), [], `${width}x${height}, text ${text}, ${first ? 'first visit' : 'wardrobe'}`);
      }
      await app(a => a.settings.set('ui.textSize', 1));
      await page.setViewportSize({ width: 844, height: 390 });
      await page.click('.avatars-mirror [data-act=done]');
      await page.waitForSelector('.avatars-mirror', { state: 'detached' });
    }
  });
});

test('no choice is made between empty tiles: outlines of the six bodies stand there until the pictures come', { timeout: 240000 }, async () => {
  await play({ only: ['core', 'avatars'], world: 'overglass', still: true }, async ({ app }) => {
    const seen = await app(async a => {
      a.use('avatars').wardrobe({ first: true, tab: 'body' });
      const tiles = [...document.querySelectorAll('.avatars-tiles.is-tall .avatars-tile')], paths = tiles.map(t => t.querySelector('.avatars-tile-outline path')?.getAttribute('d')), early = tiles.filter(t => t.classList.contains('is-ready')).length;
      for (let i = 0; i < 300 && tiles.some(t => !t.classList.contains('is-ready')); i++) await new Promise(r => setTimeout(r, 100));
      await new Promise(r => setTimeout(r, 400));
      return { kinds: a.avatars.parts.kind.length, early, different: new Set(paths.slice(0, a.avatars.parts.kind.length)).size, empty: paths.filter(d => !d).length, left: tiles.filter(t => getComputedStyle(t.querySelector('.avatars-tile-outline')).opacity !== '0').length };
    });
    assert.deepEqual(seen, { kinds: 6, early: 0, different: 6, empty: 0, left: 0 });
  });
});

test('the key for emotes has one place under the thumb, that nothing else uses and nothing pushes away, and it is gone while one drives', { timeout: 240000 }, async () => {
  await play({ only: ['core', 'avatars', 'shell'], world: 'overglass', name: 'Thumb', size: [390, 844], tolerate: /^\[(?!avatars|kernel)[a-z]+\] / }, async ({ page, app }) => {
    for (const [width, height] of [[390, 844], [360, 640], [844, 390], [740, 360]]) {
      await page.setViewportSize({ width, height });
      const wrong = await app(async a => {
        const rest = ms => new Promise(r => setTimeout(r, ms)), { root } = a.ui, { canvas } = a.engine, out = [];
        for (const type of ['pointerdown', 'pointercancel']) canvas.dispatchEvent(new PointerEvent(type, { pointerId: 77, pointerType: 'touch', clientX: innerWidth - 20, clientY: innerHeight / 2 }));
        await rest(500);
        const key = root.querySelector('[data-hud="avatars.emotes"]'), box = el => el.getBoundingClientRect(), place = () => { const b = box(key); return [b.left, b.top].map(Math.round).join(); };
        const apart = (el, what) => { const p = box(key), q = box(el); if (p.left < q.right && q.left < p.right && p.top < q.bottom && q.top < p.bottom) out.push(`lies on ${what}`); };
        const b = box(key), before = place();
        if (!b.width || b.left < 0 || b.top < 0 || b.right > innerWidth || b.bottom > innerHeight) out.push('is not whole on the glass');
        if (b.right < innerWidth - 20) out.push('is not at the edge');
        apart(root.querySelector('[data-hud="shell.dock"]'), 'the dock');
        for (const el of root.querySelectorAll('.touch-key')) if (el.offsetWidth) apart(el, el.textContent);
        const asks = a.ui.hud({ id: 'test.question', slot: 'right', order: 41, mount(el) { el.append(Object.assign(document.createElement('div'), { style: 'width:220px;height:120px' })); } });
        await rest(80);
        if (place() !== before) out.push('is pushed away by a question');
        apart(root.querySelector('[data-hud="test.question"]'), 'a question');
        asks.remove();
        const down = root.querySelector('.touch-key.is-down'), was = down.style.display;      // as while flying
        root.classList.add('shell-sinks'); down.style.display = 'flex';
        apart(down, 'Down');
        root.classList.remove('shell-sinks'); down.style.display = was;
        root.classList.add('race-drive-on');
        await rest(80);
        if (key.offsetWidth) out.push('is there while one drives');
        root.classList.remove('race-drive-on');
        await rest(80);
        if (place() !== before) out.push('comes back to another place');
        return out;
      });
      assert.deepEqual(wrong, [], `${width}x${height}`);
    }
  });
});
