// What the interface shows on the great evening: how many cables hang, how much time there is, and beside the coin the same needle once more, with the number of
// hands it takes. The sentence that says what to do now goes into the line under the compass, as on every other day. Owner: L19.
import { GREAT, glow, turns } from '../../shared/great.js';

const C = 80, R = 58, PRIORITY = 28;          // of the drawing. Above a raid (20) and a first visit (25): on this evening nothing else is asked
const SAID_MS = 2400;
const two = n => String(n).padStart(2, '0');
const point = (v, r) => { const a = v * Math.PI * 2; return [C + Math.sin(a) * r, C - Math.cos(a) * r]; };
const arc = (a, b, r) => { const [x0, y0] = point(a, r), [x1, y1] = point(b, r); return `M${x0.toFixed(1)} ${y0.toFixed(1)}A${r} ${r} 0 0 1 ${x1.toFixed(1)} ${y1.toFixed(1)}`; };

/** tap: a finger on the dial, which on a phone counts like the button. */
export function createHud(folk, tap) {
  const { app } = folk, { h } = app.ui;
  const title = h('b.folk-raid-title', null, 'Every lamp at once'), clock = h('span.folk-raid-clock.num'), count = h('span.folk-raid-count'), box = h('div.folk-raid', { role: 'status' }, h('div.folk-raid-row', null, title, count, clock));
  const part = app.ui.hud({ id: 'folk.great', slot: 'top', order: 5, modes: ['play'], mount(el) { el.append(box); } });
  part.show(false);

  const lit = h('path.folk-dial-lit'), hand = h('line.folk-dial-hand', { x1: C, y1: C, x2: C, y2: C - R - 6 }), key = h('kbd'), hands = h('p.folk-great-hands'), said = h('p.folk-dial-said', { role: 'status', 'aria-live': 'polite' });
  const bolts = Array.from({ length: GREAT.bolts }, () => h('i')), row = h('div.folk-dial-bolts', null, ...bolts);
  const dial = h('div.folk-dial.folk-great-dial', { hidden: true, onpointerdown: tap },
    h('svg', { viewBox: '0 0 160 160', 'aria-hidden': 'true' }, h('circle.folk-dial-way', { cx: C, cy: C, r: R }), lit, hand, h('circle.folk-dial-hub', { cx: C, cy: C, r: 8 })),
    h('div.folk-dial-foot', null, row, h('span.folk-dial-do', null, key, ' in the light')), hands, said);
  app.ui.root.append(dial);

  let shown = false, drawn = '', seconds = -1, line = null, off = null, left = -1, until = 0, glyph = '', of = '';
  const show = on => { if (on !== shown) part.show(shown = on); };

  return {
    /** The one sentence. at: where it leads. null takes it back; a blank keeps the line empty and everybody else silent. */
    say(text, { at = null, label } = {}) {
      const id = `${text}|${at}`;
      if (id === line) return;
      line = id; off?.(); off = null;
      if (text) off = app.tryUse('shell')?.objective?.(text, { id: 'folk.great', priority: PRIORITY, sound: null, ...(text === ' ' && { form: 'dots' }), ...(at && { at, label }) }) ?? null;
    },
    /** While it is played: state, or null. */
    strip(state, now) {
      const on = Boolean(state) && (state.phase === 'cables' || state.phase === 'meter');
      show(on);
      if (!on) return;
      const cables = state.stands.filter(t => !t).length, id = `${state.phase}|${cables}|${state.left}`;
      if (id !== drawn) {
        drawn = id;
        const [name, full, most] = state.phase === 'cables' ? ['Cables', cables, state.stands.length] : ['Bolts', state.left, GREAT.bolts];
        count.replaceChildren(h('small', null, name), ...Array.from({ length: most }, (_, i) => h('i', { class: i < full ? '' : 'done' })));
        count.setAttribute('aria-label', `${name}: ${full} of ${most} left`);
      }
      const s = Math.max(0, Math.ceil((state.until - now) / 1000));
      if (s !== seconds) { seconds = s; clock.textContent = `${Math.floor(s / 60)}:${two(s % 60)}`; clock.classList.toggle('late', s <= 30); }
    },
    /** The needle for everybody. Answers whether it stands in the light. */
    dial(state, now) {
      if (dial.hidden !== !state) { dial.hidden = !state; left = -1; said.textContent = ''; hands.textContent = ''; of = ''; }
      if (!state) return false;
      const g = app.input.glyph('interact.use'), [a, b] = glow(state.id, state.left), t = turns(state.from, state.left, now), k = t % 1, inside = t > 0 && k >= a && k <= b;
      if (g !== glyph) key.textContent = glyph = g;
      if (left !== state.left) { left = state.left; lit.setAttribute('d', arc(a, b, R)); bolts.forEach((el, i) => el.classList.toggle('out', i >= left)); row.setAttribute('aria-label', `${left} of ${GREAT.bolts} bolts left`); }
      hand.setAttribute('transform', `rotate(${(k * 360).toFixed(1)} ${C} ${C})`);
      dial.classList.toggle('is-lit', inside);
      if (until && now > until) { until = 0; said.textContent = ''; }
      return inside;
    },
    /** n of need hands were in the light together. */
    hands(n, need) { const text = need > 1 ? `${n} of ${need} hands` : ''; if (text !== of) hands.textContent = of = text; },
    answer(text, tone) {
      said.textContent = text; said.dataset.tone = tone; until = folk.now() + SAID_MS;
      dial.classList.remove('good', 'bad');
      void dial.offsetWidth;
      dial.classList.add(tone);
    },
    clear() { show(false); this.say(null); this.dial(null); drawn = ''; seconds = -1; },
  };
}
