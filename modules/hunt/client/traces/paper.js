// A note or a label, held up so that it can be read. One can walk on while it is open: it goes when one leaves, reads the next one, or puts it back. Owner: W13.5.
import { SOUND } from './sounds.js';

const AWAY = 3.6;                      // metres from the thing: then it is put back
const LOOK_MS = 250;
const LONGEST_MS = 60000;
const FADE_MS = 220;
const READING = 'hunt-traces-reading';     // on the root: the prompt "Read" makes room for "Put it back", the key is the same

export function createPaper(hunt) {
  const { app } = hunt, { h } = app.ui;
  let el = null, look = 0, key = null, last = 0;

  function close() {
    if (!el) return;
    const old = el;
    el = null; key = null;
    clearInterval(look);
    app.ui.root.classList.remove(READING);
    old.classList.add('is-leaving');
    setTimeout(() => old.remove(), FADE_MS);
  }
  /** t: { id, kind, title, text }. at: the thing it belongs to { x, y, z }. */
  function open(t, at) {
    close();
    key = t.id;
    const { player } = app, from = performance.now(), touch = app.input.device === 'touch', glyph = touch ? '' : app.input.glyph('interact.use');
    const back = h('button.small.hunt-traces-back.takes-clicks', { onclick: close }, glyph ? h('kbd', { 'aria-hidden': 'true' }, glyph) : null, 'Put it back');
    el = t.kind === 'label'
      ? h('div.hunt-traces-sheet.is-label', { role: 'status' }, h('p.hunt-traces-tape', null, t.text), back)
      : h('div.hunt-traces-sheet', { role: 'status' }, h('strong.hunt-traces-title', null, t.title), h('p.hunt-traces-text', null, t.text), h('span.hunt-traces-from', null, 'I. A.'), back);
    app.ui.root.append(el);
    app.ui.root.classList.add(READING);
    app.audio.play(SOUND.paper);
    last = from;
    look = setInterval(() => {
      if (Math.hypot(player.x - at.x, player.y - at.y, player.z - at.z) > AWAY || app.ui.anyOpen() || performance.now() - from > LONGEST_MS) close();
    }, LOOK_MS);
  }
  app.bus.on('world:leave', close);
  // Escape puts away what is in front of one's eyes, and only the next one opens the menu. Heard on the way down, before the interface hears it.
  window.addEventListener('keydown', e => {
    if (!el || e.key !== 'Escape' || e.isComposing || app.ui.anyOpen() || document.activeElement?.matches('input, textarea')) return;
    e.preventDefault(); e.stopImmediatePropagation();
    if (!e.repeat) close();
  }, true);
  return {
    open, close,
    /** Is this one being read? Then a second press puts it back; not the same press that opened it. */
    shows: id => key === id && performance.now() - last > 300,
  };
}
