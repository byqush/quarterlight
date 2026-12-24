// The panel "Tonight": the card, big enough to read, its back, and what can be done with it.
import { FULL, RING, fieldOf, firstWords, quartersLine } from '../../shared/tonight.js';
import { createCard } from './card.js';

const TURN_MS = 170;               // half of the way round
const FIRST_MS = 650;              // when the card comes by itself, keys that were meant for the world press nothing
const BITES_MS = 420, BITE_EVERY = 260;

/** parts: card() what the server says, goal, away() puts it away, closed(first) the panel went */
export function createPanel(shell, { card, goal, away, closed }) {
  const { app } = shell, { h, icon } = app.ui;
  let body = null, turned = false, first = false, paper = null, tall = 0, timers = [];

  const panel = app.ui.panel({
    id: 'shell.tonight', title: 'Tonight', icon: 'ticket', size: 'lg', menu: { label: 'Tonight', order: 5, group: 'play' },
    when: () => card().fields.length > 0 && (card().shown || (shell.tour && shell.tour.state !== 'on')),
    mount(el, data) {
      body = el; turned = false; first = !!data?.first;
      el.classList.add('shell-tonight');
      draw(first ? [] : card().done);
      if (first) come();
      return () => { const was = first; for (const t of timers) clearTimeout(t); timers = []; el.classList.remove('shell-tonight'); body = paper = null; first = false; closed(was); };
    },
  });
  const later = (ms, fn) => timers.push(setTimeout(fn, ms));

  /** The first time: what somebody has done already is punched before their eyes, and the buttons wait a moment for a hand that was still walking. */
  function come() {
    body.inert = true;
    app.audio.play('shell:card');
    later(FIRST_MS, () => { body.inert = false; body.querySelector('[data-autofocus]')?.focus({ focusVisible: app.input.device !== 'mouse' }); });
    card().done.forEach((id, i) => later(BITES_MS + i * BITE_EVERY, () => paper?.punch(id)));
  }

  function wayTo(id) {
    if (id === RING) return null;
    const on = goal.current === id;
    return h('button.small', { class: on ? 'ghost' : '', 'aria-label': on ? 'Take the mark away' : `Show me: ${fieldOf(id).title}`,
      onclick: () => { if (on) { goal.stop(); draw(); } else goal.show(id).catch(err => app.log.warn('The way could not be shown:', err.message)); } }, on ? 'Never mind' : 'Show me');
  }

  function back() {
    const key = app.input.glyph('panel.hunt.journal'), { kind } = shell.device;
    const known = key && (kind === 'keys' || (kind === 'pad' && !!app.input.actions().find(a => a.id === 'panel.hunt.journal')?.pad));        // a letter opens nothing on a phone or a gamepad
    return h('div.shell-card.is-back', null, h('div.shell-card-print', { style: { minHeight: `min(${tall}px, 100dvh - 15rem)` } },
      h('p.shell-card-hand', null, quartersLine(card().quarters)),
      known ? h('p.shell-card-key', null, 'The journal opens with ', h('kbd', null, key), '.') : h('p.shell-card-key', null, 'The journal lies in the menu.')));
  }

  function turn() {
    const el = body.querySelector('.shell-card'), swap = () => { turned = !turned; draw(); body.querySelector('[data-turn]')?.focus(); };
    if (!turned) tall = el.offsetHeight;                     // both sides of a card are the same size
    app.audio.play('shell:card');
    if (shell.calm()) { swap(); return; }
    el.classList.add('is-turning');
    later(TURN_MS, () => { swap(); body.querySelector('.shell-card').classList.add('is-turned'); });
  }

  function status() {
    const { fields, done, paid } = card();
    return h('div.shell-first-glass.screen', { role: 'status' }, h('span', null, done.length === fields.length ? 'FULL. NOTHING LEFT TO PUNCH.' : `${done.length} OF ${fields.length} PUNCHED`), h('span', null, paid ? 'PAID OUT' : `◎ ${FULL.coins} FOR A FULL CARD`));
  }

  function draw(holes = card().done) {
    if (!body) return;
    const { fields, away: gone, quarters, paid } = card(), wear = paid && typeof app.tryUse('avatars')?.wardrobe === 'function';
    if (!turned) paper = createCard(shell, { fields, done: holes, action: wayTo });
    body.replaceChildren(status(), ...(first ? [h('p.shell-tonight-words', null, firstWords(fields.length))] : []),
      h('div.shell-tonight-table', null, turned ? back() : paper.el),
      h('div.foot.shell-tonight-foot', null,
        quarters === null ? null : h('button.ghost', { data: { turn: '' }, onclick: turn }, icon('rotate-3d', 18), turned ? 'Turn it back' : 'Turn it over'),
        wear ? h('button.ghost', { onclick: () => app.tryUse('avatars')?.wardrobe({ tab: 'closet' }) }, 'Wear it') : gone ? h('p.item-sub.grow', null, 'It lives in here now.') : h('button.ghost', { title: 'It stays in the menu and never comes out by itself again.', onclick: away }, 'Put it away'),
        h('button.primary', { data: { autofocus: '' }, onclick: () => app.ui.closeAll() }, 'Back to the world')));
  }

  return {
    open: () => panel.open({ first: true }),
    get isOpen() { return body !== null; },
    /** News from the server. While somebody reads the card, a new hole is punched before their eyes. */
    refresh(fresh) {
      if (!body) return;
      if (fresh.length && paper && !turned) { for (const id of fresh) paper.punch(id); body.querySelector('.shell-first-glass').replaceWith(status()); return; }
      if (!first) draw();
    },
  };
}
