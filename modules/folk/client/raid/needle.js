// The dial one reads while working on a meter: the same needle as on the box in the world, large enough to hit. Owner: W19.5.
// It hangs to the right of the meter, so that neither the meter nor the own body is covered.
import { BOLTS, field, needle } from '../../shared/raid.js';

const W = 240, H = 132, CX = 120, CY = 116, R = 92;                     // of the drawing
const SAID_MS = 2200;

const at = (v, r) => { const a = Math.PI * (1 - v); return [CX + Math.cos(a) * r, CY - Math.sin(a) * r]; };
const arc = (a, b, r) => { const [x0, y0] = at(a, r), [x1, y1] = at(b, r); return `M${x0.toFixed(1)} ${y0.toFixed(1)}A${r} ${r} 0 0 1 ${x1.toFixed(1)} ${y1.toFixed(1)}`; };

export function createNeedle(folk) {
  const { app } = folk, { h } = app.ui, spot = { x: 0, y: 0, d: 0, front: false };
  const lit = h('path.folk-dial-lit'), hand = h('line.folk-dial-hand', { x1: CX, y1: CY, x2: CX, y2: CY - R - 5 });
  const ticks = Array.from({ length: 11 }, (_, i) => { const [x0, y0] = at(i / 10, R + 13), [x1, y1] = at(i / 10, R + (i % 5 ? 18 : 22)); return h('line.folk-dial-tick', { x1: x0, y1: y0, x2: x1, y2: y1 }); });
  const bolts = Array.from({ length: BOLTS }, () => h('i')), key = h('kbd'), said = h('p.folk-dial-said', { role: 'status', 'aria-live': 'polite' }), row = h('div.folk-dial-bolts', null, ...bolts);
  const box = h('div.folk-dial', { hidden: true },
    h('svg', { viewBox: `0 0 ${W} ${H}`, 'aria-hidden': 'true' }, h('path.folk-dial-way', { d: arc(0.002, 0.998, R) }), lit, ...ticks, hand, h('circle.folk-dial-hub', { cx: CX, cy: CY, r: 9 })),
    h('div.folk-dial-foot', null, row, h('span.folk-dial-do', null, key, ' in the light')), said);
  app.ui.root.append(box);

  let on = null, left = 0, glyph = '', until = 0, wide = 0;

  function draw(id, n) {
    left = n;
    const [a, b] = field(id, n);
    lit.setAttribute('d', arc(a, b, R));
    bolts.forEach((el, i) => el.classList.toggle('out', i >= n));
    row.setAttribute('aria-label', `${n} of ${BOLTS} bolts left`);
  }

  return {
    /** meter: { id, left, at: [x, y, z] } while somebody stands before it, else null. */
    show(meter) {
      if (meter?.id === on?.id) { on = meter; if (meter && meter.left !== left) draw(meter.id, meter.left); return; }
      on = meter;
      box.hidden = !meter;
      if (!meter) return;
      draw(meter.id, meter.left);
      const g = app.input.glyph('interact.use');
      if (g !== glyph) key.textContent = glyph = g;
      wide = box.offsetWidth;
      said.textContent = ''; until = 0;
    },
    /** One line under the dial. tone: 'good', 'bad' or '' */
    say(text, tone = '') {
      said.textContent = text; said.dataset.tone = tone; until = folk.now() + SAID_MS;
      if (!tone) return;
      box.classList.remove('good', 'bad');
      void box.offsetWidth;                                                // the same answer twice in a row has to be seen twice
      box.classList.add(tone);
    },
    /** Every frame. */
    update() {
      if (!on) return;
      const now = folk.now(), v = needle(on.id, on.left, now);
      hand.setAttribute('transform', `rotate(${((v - 0.5) * 180).toFixed(1)} ${CX} ${CY})`);
      if (until && now > until) { until = 0; said.textContent = ''; }
      folk.project(on.at[0], on.at[1], on.at[2], spot);
      const half = wide / 2 + 12, off = half + Math.min(150, 190 / Math.max(0.6, spot.d));
      let x = spot.front ? spot.x + off : innerWidth / 2 + off;                // to the right: on the left the own body stands in the picture
      if (x > innerWidth - half) x = Math.max(half, spot.x - off);
      if (app.ui.root.dataset.screen === 'small') x = half + 8;                 // a phone shows its messages on the right
      const y = Math.max(210, Math.min(innerHeight - 190, spot.front ? spot.y : innerHeight / 2));
      box.style.transform = `translate(-50%, -50%) translate(${x.toFixed(0)}px, ${y.toFixed(0)}px)`;
    },
    get id() { return on?.id ?? null; },
  };
}
