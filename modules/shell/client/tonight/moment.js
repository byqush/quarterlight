// The full card: the last bite of the machine in the middle of the screen, then somebody turns the light up behind it. Once in a lifetime. It waits in
// the same line as every other sign, so nothing else is celebrated at the same time.
import { FULL } from '../../shared/tonight.js';
import { createCard } from './card.js';

const IN_MS = 520, EACH_MS = 330, LIGHT_MS = 500, LASTS_MS = 5200, OUT_MS = 320;

/** last: the fields that have not been seen punched yet. begin(): it is on the screen now, seen(): its holes are there, over(): it is gone. */
export function celebrate(shell, { card, last, begin, seen, over }) {
  const { app } = shell, { h } = app.ui;
  app.ui.banner(({ layer, end }) => {
    const { fields, done } = card(), paper = createCard(shell, { fields, done: done.filter(id => !last.includes(id)), small: true }), wears = typeof app.tryUse('avatars')?.wardrobe === 'function';
    const el = h('div.shell-full', { role: 'status' }, paper.el,
      h('strong.shell-full-title', null, 'That makes you a regular'), h('span.shell-full-sub', null, wears ? `${FULL.coins} coins. The card hangs in your wardrobe, ready to wear.` : `${FULL.coins} coins for a full card.`));
    const timers = [], later = (ms, fn) => timers.push(setTimeout(fn, ms));
    let ended = false;
    const gone = () => { if (ended) return; ended = true; off(); for (const t of timers) clearTimeout(t); el.remove(); end(); over(); };
    const off = app.bus.on('world:leave', gone);
    layer.append(el);
    app.audio.play('shell:card');
    begin();
    last.forEach((id, i) => later(IN_MS + i * EACH_MS, () => paper.punch(id)));
    const lit = IN_MS + last.length * EACH_MS + LIGHT_MS;
    later(lit, () => { seen(); el.classList.add('is-lit'); app.audio.play('game:levelup'); });
    later(lit + LASTS_MS, () => el.classList.add('is-leaving'));
    later(lit + LASTS_MS + OUT_MS, gone);
  });
}
