// The printed card: a stage with the figure on the left, everything a person tells about themselves on the right.
// It only draws what it is given; asking the server, buttons and live changes are in cards.js. Owner: W09.2.
import { month } from '../shared/time.js';
import { ROLE } from './parts.js';
import { createStage } from './card-stage.js';

const some = (n, word) => `${n.toLocaleString('en')} ${word}${n === 1 ? '' : 's'}`;

/** Ink or paper, whichever can be read on this colour. */
export function inkOn(hex) {
  const [r, g, b] = [1, 3, 5].map(i => { const v = parseInt(hex.slice(i, i + 2), 16) / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.2 ? 'var(--ink)' : 'var(--paper)';
}

/**
 * card: the answer of 'accounts.card'. small: upright, without the worlds, for the preview in the editor.
 * goWorld(world) is what a marquee does; makeWorld, when given, stands on your own card while you have no world.
 */
export function createCardView(a, card, { small = false, greet = true, goWorld = null, makeWorld = null } = {}) {
  const { app, parts } = a, { h, icon } = app.ui, mine = card.id === app.store.get('me')?.id;
  const colour = c => parts.colour(c) ?? '#8d8799';
  const stage = createStage(app, { look: card.avatar, name: card.name, colour: colour(card.color), greet });
  const print = h('div.accounts-card-print');
  const el = h('article.accounts-card', { class: small ? 'is-small' : '', 'aria-label': `The card of ${card.name}` }, stage.el, print);
  let shown = null;

  function place(c) {
    if (small) return null;
    const here = app.players?.get?.(c.id), text = here && !here.me ? 'Here with you' : c.world ? `In ${c.world.name}` : c.online ? 'Online right now' : 'Not online right now';
    return h('p.accounts-card-place', { class: c.online || here ? 'is-on' : '' }, h('i.accounts-card-lamp', { 'aria-hidden': 'true' }), h('span', null, text));
  }

  function honours(c) {
    const { pins, count } = c.badges ?? { pins: [], count: 0 }, extra = [];
    if (count) extra.push(h('span.accounts-card-count', null, some(count, 'badge')));
    if (c.quarters) extra.push(h('span.accounts-card-count', null, icon('chart-pie', 16), some(c.quarters, 'quarter')));
    if (!pins.length && !extra.length) return null;
    return h('div.accounts-card-honours', null, pins.map(b => h('span.accounts-card-pin', { role: 'img', 'aria-label': b.title }, a.badges.icon(b, small ? 34 : 42))), extra);
  }

  function marquee(w) {
    return h('button.accounts-card-world', { onclick: () => goWorld?.(w), data: { world: w.id }, title: w.name },
      h('i.bulbs', { style: { '--lit': `${Math.round(Math.max(0, Math.min(1, w.glow)) * 100)}%` }, 'aria-hidden': 'true' }),
      h('span.accounts-card-sign', null, h('span.truncate', null, w.name), h('small', null, w.visits ? some(w.visits, 'visit') : 'New')));
  }
  function worlds(c) {
    if (small || !c.worlds) return null;
    const more = (c.worldCount ?? 0) - c.worlds.length;
    return h('section.accounts-card-worlds', null,
      h('h4', null, 'Worlds', more > 0 ? h('small', null, `the brightest ${c.worlds.length} of ${c.worldCount}`) : null),
      c.worlds.length ? h('div.accounts-card-signs', null, c.worlds.map(marquee))
        : h('div.accounts-card-dark', null, h('i.bulbs', { style: { '--lit': '0%' }, 'aria-hidden': 'true' }), h('span', null, mine ? 'You have no public world yet.' : 'No public world yet.'),
          mine && makeWorld ? h('button.small.primary', { onclick: makeWorld }, 'Make one') : null));
  }

  function draw(c) {
    const long = [...c.name].length, tone = colour(c.color), focus = print.contains(document.activeElement) ? document.activeElement.dataset.world : null;
    el.style.setProperty('--tone', tone);
    el.style.setProperty('--tone-ink', inkOn(tone));
    el.setAttribute('aria-label', `The card of ${c.name}`);
    const bio = (c.bio ?? '').replace(/\n{3,}/g, '\n\n').trim();
    print.replaceChildren(...[
      h('div.accounts-card-top', null, h('span.accounts-card-initials', { title: 'Initials on the score boards' }, c.initials),
        ROLE[c.role] ? h('span.accounts-card-role', null, icon('shield-check', 15), ROLE[c.role]) : null,
        c.row ? h('span.accounts-card-row', { title: `Stands in the Row ${c.row.name}` }, h('b', { style: { '--tone': colour(c.row.color), '--tone-ink': inkOn(colour(c.row.color)) } }, c.row.tag), h('span.truncate', null, c.row.name)) : null),
      h('h3.accounts-card-name', { class: long > 15 ? 'is-long' : long > 9 ? 'is-medium' : '' }, c.name),
      h('p.accounts-card-since', null, `Here since ${month(c.since)}`),
      place(c),
      h('p.accounts-card-bio', { class: bio ? '' : 'is-empty' }, bio || (mine ? 'You have not written anything about yourself yet.' : 'Has not written anything yet.')),
      honours(c),
      worlds(c),
    ].filter(Boolean));
    if (focus) [...print.querySelectorAll('[data-world]')].find(b => b.dataset.world === focus)?.focus();
  }

  const view = {
    el,
    /** Draws a newer card. What did not change is left alone, so nothing flickers and the focus stays. */
    show(c) {
      const { avatar, ...rest } = c, key = JSON.stringify([rest, !!app.players?.get?.(c.id)]);
      stage.set(avatar, c.name);
      if (key === shown) return;
      shown = key;
      stage.tint(colour(c.color));
      draw(c);
    },
    dispose: () => stage.dispose(),
  };
  view.show(card);
  return view;
}
