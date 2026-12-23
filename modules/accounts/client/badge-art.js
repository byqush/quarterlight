// Enamel pins, drawn with code: a metal rim round coloured glass, thin wires in it, a shine on top and the sign in the middle.
// Everything is on a field of 100 x 100, so a pin is sharp at any size. All colours are the tokens of the interface.

const TAU = Math.PI * 2, C = 50;
const TONES = ['bulb', 'ember', 'rose', 'teal', 'sky', 'ash'];
const SMALL = 34;                             // below this many pixels wires and steps would only be dirt
const n1 = v => Math.round(v * 10) / 10;

// ── outlines ──────────────────────────────────────────────────────────────
/** Straight sides, round corners. points: [x, y], r: radius of the corners, one number or one for each. */
function rounded(points, r) {
  const last = points.length, parts = [];
  for (let i = 0; i < last; i++) {
    const p = points[i], before = points[(i + last - 1) % last], after = points[(i + 1) % last], radius = Array.isArray(r) ? r[i] : r;
    const to = (q, d) => { const len = Math.hypot(q[0] - p[0], q[1] - p[1]), t = Math.min(d, len / 2) / len; return `${n1(p[0] + (q[0] - p[0]) * t)} ${n1(p[1] + (q[1] - p[1]) * t)}`; };
    parts.push(`${i ? 'L' : 'M'}${to(before, radius)}Q${n1(p[0])} ${n1(p[1])} ${to(after, radius)}`);
  }
  return `${parts.join('')}Z`;
}
/** A closed line around the centre whose distance is radius(angle). Angle 0 points up. */
function around(radius, steps = 120) {
  let d = '';
  for (let i = 0; i < steps; i++) { const a = i / steps * TAU, r = radius(a); d += `${i ? 'L' : 'M'}${n1(C + Math.sin(a) * r)} ${n1(C - Math.cos(a) * r)}`; }
  return `${d}Z`;
}
const corners = (n, r, turn = 0) => Array.from({ length: n }, (_, i) => { const a = (i / n) * TAU + turn; return [C + Math.sin(a) * r, C - Math.cos(a) * r]; });

const ROUND = around(() => 42);
const SHAPES = {
  // a coin, a flower, a speech bubble
  people: [ROUND, around(a => 41 + 2.8 * Math.cos(a * 10)), 'M22 12H78Q90 12 90 24V64Q90 76 78 76H48L32 91Q29 93 29 89V76H22Q10 76 10 64V24Q10 12 22 12Z'],
  // a block, a house, a tile standing on its corner
  building: [rounded([[11, 11], [89, 11], [89, 89], [11, 89]], 9), rounded([[50, 7], [91, 39], [86, 90], [14, 90], [9, 39]], 8), rounded([[50, 3], [97, 50], [50, 97], [3, 50]], 13)],
  // a marquee, a small window, a ticket
  worlds: [
    rounded([[50, 8], [80, 20], [93, 24], [93, 82], [7, 82], [7, 24], [20, 20]], [22, 14, 7, 9, 9, 7, 14]),
    'M50 7Q86 7 86 46V84Q86 91 79 91H21Q14 91 14 84V46Q14 7 50 7Z',
    'M16 17H84Q92 17 92 25V40A10 10 0 0 0 92 60V75Q92 83 84 83H16Q8 83 8 75V60A10 10 0 0 0 8 40V25Q8 17 16 17Z',
  ],
  // a shield, a button of a cabinet, a pennant
  play: ['M50 7Q68 17 88 17Q92 66 50 94Q8 66 12 17Q32 17 50 7Z', rounded(corners(8, 45, TAU / 16), 9), rounded([[12, 12], [88, 12], [88, 62], [50, 94], [12, 62]], 9)],
  // a street sign, a manhole cover, a lantern
  city: [rounded([[7, 17], [93, 17], [93, 83], [7, 83]], 17), around(a => 41 + 2.6 * Math.tanh(3 * Math.cos(a * 12))), rounded([[30, 8], [70, 8], [90, 38], [74, 92], [26, 92], [10, 38]], 8)],
  // a coin with a bite, a cloud of steam
  secret: [around(a => 43 - 7 * Math.max(0, Math.cos(a - 0.75)) ** 60), around(a => 38 + 5 * Math.abs(Math.sin(a * 3.5)), 168)],
};

/** Wires laid into the enamel. They stay at the edge, the middle belongs to the sign. */
const rays = Array.from({ length: 16 }, (_, i) => { const a = (i + 0.5) / 16 * TAU; return `M${n1(C + Math.sin(a) * 31)} ${n1(C - Math.cos(a) * 31)}L${n1(C + Math.sin(a) * 70)} ${n1(C - Math.cos(a) * 70)}`; }).join('');
const WIRES = {
  people: 'M-6 84Q50 60 106 84M-6 94Q50 70 106 94',
  building: 'M0 74H100M0 86H100M26 74V86M52 74V86M78 74V86M14 86V100M40 86V100M66 86V100',
  worlds: rays,
  play: 'M-4 66L50 86L104 66M-4 76L50 96L104 76',
  city: 'M0 80H14V71H26V77H37V68H46V80H56V73H68V79H76V69H88V80H100',
  secret: 'M50 50m-33 0a33 33 0 1 0 66 0a33 33 0 1 0 -66 0',
};
/** Where the middle of the sign sits, in percent from the top: not every outline has its weight in the centre. */
const MIDDLE = { people: [50, 50, 44], building: [50, 53, 50], worlds: [48, 48, 50], play: [46, 50, 45], city: [50, 50, 50], secret: [50, 50] };

/** The line of the studs, on the lower rim. */
const FOOT = { people: [90, 90, 77], building: [89, 90, 92], worlds: [82, 90, 83], play: [90, 91, 90], city: [83, 91, 91], secret: [90, 88] };

const sum = text => { let n = 0; for (let i = 0; i < text.length; i++) n = (n * 31 + text.charCodeAt(i)) >>> 0; return n; };

let made = 0;                                 // every pin has gradients of its own: a hidden one must not take them away from the others

/**
 * An element with the pin of a badge. def: a definition, or null for one nobody knows here. size in pixels at normal text size.
 * blank: not earned yet, a grey casting without colour. step: [n, of], little studs for the steps of a ladder.
 */
export function drawPin(ui, def, { size = 48, blank = false, step = null } = {}) {
  const { h } = ui, id = `accounts-pin-${++made}`, small = size < SMALL, ref = name => `url(#${id}-${name})`;
  const group = SHAPES[def?.group] ? def.group : def ? 'city' : 'people', list = SHAPES[group];
  const which = (Number.isInteger(def?.shape) ? def.shape : sum(def?.key ?? def?.id ?? '')) % list.length, d = list[which];
  const tone = blank ? 'blank' : TONES.includes(def?.tone) ? def.tone : 'ash';
  const line = (cls, width) => h('path', { class: cls, d, 'stroke-width': width });
  const stop = (offset, cls) => h('stop', { offset, class: cls });

  const studs = step && step[1] > 1 && !small ? Array.from({ length: step[1] }, (_, i) => {
    const x = C + (i - (step[1] - 1) / 2) * 11;
    return h('circle', { cx: n1(x), cy: FOOT[group][which], r: 4.2, class: i < step[0] ? 'accounts-pin-stud is-on' : 'accounts-pin-stud' });
  }) : null;

  const svg = h('svg', { viewBox: '0 0 100 104', 'aria-hidden': 'true', focusable: 'false' },
    h('defs', null,
      h('linearGradient', { id: `${id}-metal`, x1: 0.15, y1: 0, x2: 0.85, y2: 1 }, stop(0, 'm0'), stop(0.3, 'm1'), stop(0.52, 'm2'), stop(0.7, 'm1'), stop(0.86, 'm0'), stop(1, 'm2')),
      h('linearGradient', { id: `${id}-glass`, x1: 0, y1: 0, x2: 0, y2: 1 }, stop(0, 'g0'), stop(0.5, 'g1'), stop(1, 'g2')),
      h('linearGradient', { id: `${id}-shine`, x1: 0, y1: 0, x2: 0.35, y2: 1 }, stop(0, 's0'), stop(1, 's1')),
      h('clipPath', { id: `${id}-in` }, h('path', { d }))),
    h('path', { class: 'accounts-pin-shade', d, transform: 'translate(0 4)', 'stroke-width': 8 }),
    h('path', { d, fill: ref('glass') }),
    h('g', { 'clip-path': ref('in') },
      small ? null : h('path', { class: 'accounts-pin-wire', d: WIRES[group] }),
      line('accounts-pin-deep', small ? 14 : 12),
      blank ? null : h('path', { class: 'accounts-pin-shine', fill: ref('shine'), d: 'M-5 -5H105V24Q62 26 38 44Q18 58 -5 62Z' })),
    line('accounts-pin-edge', small ? 11 : 8.6),
    h('path', { d, fill: 'none', stroke: ref('metal'), 'stroke-width': small ? 8.5 : 6.2, 'stroke-linejoin': 'round' }),
    studs);
  return h('span.accounts-pin', {
    class: [`is-${tone}`, small ? 'is-small' : 'is-large', `of-${group}`], title: def ? def.title : 'An unknown badge',
    role: 'img', 'aria-label': def ? `${def.title}${blank ? ', not earned yet' : ''}` : 'An unknown badge',
    style: { '--size': `${size / 16}rem`, '--middle': `${(MIDDLE[group][which] ?? 50) / 1.04}%` },
  }, svg, ui.icon(def?.icon ?? 'circle-question-mark'));
}
