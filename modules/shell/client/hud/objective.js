// One line that says what to do next, and its mark in the world. Owner: W18.1.
//
// Several parts of the platform may have something to say. The highest priority is shown, among equals the one that spoke last;
// the others wait and come back when it is done.
import { HUD } from '../../shared/ids.js';
import { keycaps, readingTime } from '../lib.js';

const MOST_LAMPS = 12;             // more steps than this are only counted, not shown
const GOAL = '~goal';
const AGAIN_MS = 6000;             // so long at least the whole sentence stands when a finger has asked for it again
const HOLD = 30;                   // from this priority on, a line without words and steps means: the upper edge of the screen is mine

/** changed(held): a race or a fight has taken the upper edge, or given it back. */
export function createObjective(shell, marks, changed = () => {}) {
  const { app, device, calm, floor } = shell, { h } = app.ui, [slot, order] = HUD.objective;
  const lines = new Map();
  let shown = null, last = '', serial = 0, off = null, held = false;
  let again = '', timer = 0;       // the sentence a finger wants to read once more

  const words = h('span.shell-objective-text'), keys = h('span.shell-objective-keys'), lamps = h('span.shell-lamps'), count = h('span.shell-steps', { hidden: true });
  const FORMS = ['full', 'short', 'dots'];
  const box = h('div.shell-objective', { role: 'status', onclick: askAgain }, count, h('span.shell-objective-line', null, words, keys));
  const part = app.ui.hud({ id: 'shell.objective', slot, order, mount(el) { el.append(box); } });
  part.show(false);

  // Two soft notes and the click of a relay: something behind the glass moved on.
  app.audio.define('shell:next', {
    bus: 'ui', volume: 0.34, seconds: 0.7,
    make(ctx, out, at) {
      const tone = (f, t, gain, d, type = 'sine') => {
        const o = ctx.createOscillator(), g = ctx.createGain();
        o.type = type;
        o.frequency.value = f;
        g.gain.setValueAtTime(0.0001, at + t);
        g.gain.exponentialRampToValueAtTime(gain, at + t + 0.006);
        g.gain.exponentialRampToValueAtTime(0.0001, at + t + d);
        o.connect(g).connect(out);
        o.start(at + t);
        o.stop(at + t + d + 0.02);
      };
      tone(1900, 0, 0.12, 0.03, 'square');
      for (const [f, t] of [[587.3, 0.02], [880, 0.12]]) { tone(f, t, 0.3, 0.42); tone(f * 2, t, 0.06, 0.2); }
    },
  });

  function best() {
    let top = null;
    for (const l of lines.values()) if (!top || l.priority > top.priority || (l.priority === top.priority && l.serial > top.serial)) top = l;
    return top;
  }

  function drawKeys() { keys.replaceChildren(...(shown ? keycaps(app, shown.keys) : [])); }

  function drawSteps(step) {
    count.hidden = !step;
    if (!step) return;
    const [n, of] = step;
    lamps.replaceChildren(...(of <= MOST_LAMPS ? Array.from({ length: of }, (_, i) => h('i', { class: i < n - 1 ? 'is-lit' : i === n - 1 ? 'is-now' : '' })) : []));
    count.replaceChildren(lamps, h('span.num', { 'aria-label': `Step ${n} of ${of}` }, `${n}/${of}`));
  }

  /** Its room on the screen: what whoever speaks has asked for, or all of it for somebody who has tapped it. */
  function dress() {
    if (!shown) return;
    const now = shown.text === again ? 'full' : shown.form;
    for (const form of FORMS) box.classList.toggle(`is-${form}`, form === now);
    words.textContent = now === 'short' ? shown.short : shown.text;
  }
  /** The style sheet lets a finger through to it only while it is folded. */
  function askAgain() {
    if (!shown || shown.form === 'full') return;
    again = shown.text;
    clearTimeout(timer);
    timer = setTimeout(() => { again = ''; dress(); }, Math.max(AGAIN_MS, readingTime(again)));
    floor?.take();
    dress();
  }

  function draw() {
    const next = best();
    if (next === shown) return;
    if (!off || !next || next.at !== shown?.at || next.label !== shown.label) {        // the same place under a new sentence keeps its mark: a new one would blink
      off?.();
      off = next?.at ? marks.add({ id: GOAL, at: next.at, label: next.label, kind: 'goal', street: true }) : null;
    }
    shown = next;
    part.show(!!next && (next.form !== 'dots' || !!next.step));
    const holds = !!next && next.form === 'dots' && !next.step && next.priority >= HOLD;
    if (holds !== held) changed(held = holds);
    if (!next) return;
    dress();
    drawKeys();
    drawSteps(next.step);
    if (next.text === last) return;                                   // the same words again, after a journey for example, are no news
    last = next.text;
    if (next.form === 'full') floor?.take();
    if (next.sound) app.audio.play(next.sound);
    box.classList.remove('is-new');
    if (calm()) return;
    void box.offsetWidth;                                             // starts the animation again
    box.classList.add('is-new');
  }

  /**
   * step: [n, of], n is the step that is being done now, counted from 1. sound: null when something else is heard at the same moment.
   * form: 'full', 'short' (one low line with the words of `short`) or 'dots' (only the lamps of `step`). The same text in another form is no news.
   * A race or a fight takes the line with 'dots', without steps and with a priority of 30 or more: until it lets go there is neither line nor compass, and the shell is silent.
   */
  function objective(text, { id = 'main', at = null, label = '', keys: ids = [], step = null, priority = 0, sound = 'shell:next', form = 'full', short = '' } = {}) {
    lines.delete(id);
    if (!text) { draw(); return () => {}; }
    const [n, of] = Array.isArray(step) ? step : [0, 0];
    const line = { text: String(text), at, label, keys: Array.isArray(ids) ? ids : [ids], step: n > 0 && of >= n ? [n, of] : null, priority, sound, form: FORMS.includes(form) ? form : 'full', short: String(short || text), serial: ++serial };
    lines.set(id, line);
    draw();
    return () => { if (lines.get(id) === line) { lines.delete(id); draw(); } };
  }

  device.on(drawKeys);
  app.bus.on('panel:close', ({ id }) => { if (id === 'settings') drawKeys(); });      // perhaps a key has changed

  return { objective, get held() { return held; }, clear() { lines.clear(); draw(); } };
}
