// Ida's coin with the window of four panes, the sign of the whole Hunt: a pane is lit for every quarter one holds. Once as a drawing for the
// interface, once as a thing for the world. Owner: L13, frozen.
import { QUARTERS } from '../shared/ids.js';

const PANES = [[31, 33], [52, 33], [31, 54], [52, 54]];          // left upper corner of each pane in a drawing 100 wide

/** The coin as an svg element. got: ids of the quarters that are lit. label: what a screen reader says; by default which panes are lit. */
export function coinDrawing(h, got = [], { size = 64, label } = {}) {
  const lit = new Set(got), names = QUARTERS.filter(q => lit.has(q.id)).map(q => q.title);
  const notches = Array.from({ length: 12 }, (_, i) => { const a = i / 12 * Math.PI * 2; return h('circle', { cx: 50 + Math.cos(a) * 42.5, cy: 50 + Math.sin(a) * 42.5, r: 1.9, fill: 'var(--bulb-hot)' }); });
  return h('svg.hunt-coin', { viewBox: '0 0 100 100', width: size, height: size, role: 'img', 'aria-label': label ?? (names.length ? `Lit: ${names.join(', ')}` : 'No pane is lit yet') },
    h('circle', { cx: 50, cy: 50, r: 48, fill: 'var(--bulb-deep)' }), h('circle', { cx: 50, cy: 50, r: 38, fill: 'var(--bulb-well)', stroke: 'var(--bulb)', 'stroke-width': 1.6 }), notches,
    h('path', { d: 'M29 30 Q50 12 71 30 Z', fill: 'var(--bulb-deep)' }),
    QUARTERS.map((q, i) => h('rect.hunt-pane', { x: PANES[i][0], y: PANES[i][1], width: 17, height: 17, rx: 1.5, data: { quarter: q.id }, class: lit.has(q.id) ? 'is-lit' : '', fill: lit.has(q.id) ? `var(--${q.tone})` : 'var(--ink)' })),
    h('rect', { x: 27, y: 74, width: 46, height: 4, rx: 1, fill: 'var(--bulb-deep)' }));
}

/** One quarter by itself: a quarter circle of brass with its pane. */
export function quarterDrawing(h, id, { size = 48, lit = true, label } = {}) {
  const i = QUARTERS.findIndex(q => q.id === id), q = QUARTERS[i];
  return h('svg.hunt-quarter', { viewBox: '0 0 60 60', width: size, height: size, role: 'img', 'aria-label': label ?? `${q.title}${lit ? '' : ', not there yet'}` },
    h('g', { transform: `rotate(${[0, 90, 270, 180][i]} 30 30)`, opacity: lit ? 1 : 0.45 },
      h('path', { d: 'M54 54 L54 6 A48 48 0 0 0 6 54 Z', fill: 'var(--bulb-deep)', stroke: lit ? 'var(--bulb)' : 'var(--ash)', 'stroke-width': 1.6 }),
      h('rect', { x: 27, y: 27, width: 21, height: 21, rx: 1.5, fill: lit ? `var(--${q.tone})` : 'var(--ink)' })));
}

/** The coin as a thing, r metres in radius, standing upright, its face to +Z, its middle at 0. One to six draw calls: join what never changes. */
export function coinModel(kit, got = [], r = 0.5) {
  const lit = new Set(got), gold = kit.mat({ color: '#d9a24a', rough: 0.3, metal: 0.8 }), dark = kit.mat({ color: '#2a1a12', rough: 0.7 }), still = kit.group();
  const disc = kit.cyl(r, r, r * 0.14, gold, [0, 0, 0], 32), well = kit.cyl(r * 0.8, r * 0.8, r * 0.15, dark, [0, 0, 0], 32);
  disc.rotation.x = well.rotation.x = Math.PI / 2;
  still.add(disc, well);
  for (const [x, y, w, h] of [[0, 0, 0.07, 0.92], [0, 0.03, 0.92, 0.07], [0, -0.45, 1, 0.09], [0, 0.5, 0.92, 0.12], [-0.45, 0.03, 0.07, 0.94], [0.45, 0.03, 0.07, 0.94]]) still.add(kit.box(w * r, h * r, r * 0.18, gold, [x * r, y * r, 0]));
  QUARTERS.forEach((q, i) => {
    const on = lit.has(q.id);
    still.add(kit.box(r * 0.36, r * 0.38, r * 0.165, kit.mat(on ? { color: q.color, glow: true, glowPower: 1.6 } : { color: '#15121d', rough: 0.35 }), [(i % 2 ? 1 : -1) * r * 0.225, (i < 2 ? 0.25 : -0.2) * r, 0]));
  });
  return kit.join(still);
}
