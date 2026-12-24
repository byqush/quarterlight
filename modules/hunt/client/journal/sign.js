// The sign for a quarter: the coin, a pane that lights in it, a few words. As a banner for a quarter that was earned, and as the words of the scene. Owner: W13.1.
import { quarterOf } from '../../shared/ids.js';
import { coinDrawing } from '../coin.js';
import { SOUND } from './sounds.js';

const LIGHT_MS = 900, LEAVE_MS = 420;

/**
 * -> { el, light() }. title: large; line: the engraving; sub: small below it. got: every quarter this coin has now; pane: the one that lights, null for a coin that stays as it is.
 */
export function signOf(hunt, { title, line = '', sub = '', got, pane = null, tone = 'bulb' }) {
  const { app } = hunt, { h } = app.ui;
  const coin = coinDrawing(h, got.filter(id => id !== pane), { size: 150 }), long = [...title].length;
  const el = h('div.hunt-journal-sign', { class: `tone-${tone}`, role: 'status', style: { '--chars': String(Math.max(9, long)) } }, h('div.hunt-journal-sign-coin', null, coin),
    h('div.hunt-journal-sign-words', null, h('strong', null, title), line ? h('q', null, line) : null, sub ? h('span', null, sub) : null));
  return {
    el,
    light() {
      const glass = pane && coin.querySelector(`[data-quarter="${pane}"]`);
      if (!glass || glass.classList.contains('is-lit')) return;
      glass.setAttribute('fill', `var(--${quarterOf(pane).tone})`);
      glass.classList.add('is-lit', 'is-new');
      el.classList.add('is-burning');
      app.audio.play(SOUND.pane);
    },
  };
}

/** Shows a sign in the line of the banners, so that it never covers another one. after() is called when it is over. */
export function announce(hunt, words, { ms = 6000, after } = {}) {
  return hunt.app.ui.banner(({ layer, end }) => {
    const sign = signOf(hunt, words);
    sign.el.classList.add('is-banner');
    layer.append(sign.el);
    setTimeout(() => sign.light(), LIGHT_MS);
    setTimeout(() => sign.el.classList.add('is-leaving'), ms);
    setTimeout(() => { sign.el.remove(); end(); after?.(); }, ms + LEAVE_MS);
  });
}
