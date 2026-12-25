// hub:door. The prop stands on the ground in the middle of a dark opening two blocks wide and three high, +Z looks into the street.
// Closed: one leaf of 1.1 by 2.2 m in its frame, side lights left and right, a lit fanlight above, a handle, a letter slot and a step.
// Open: two leaves folded back against the sides of the opening, so that all of its width is free.
const BRASS = '#d8a44c', FRAME = '#f0dfbe', LIT = '*#ffc983';
const HALF = Math.PI / 2;

/** '#rrggbb' lighter (k > 0) or darker (k < 0). */
export function shade(hex, k) {
  return `#${[1, 3, 5].map(i => { const v = parseInt(hex.slice(i, i + 2), 16); return Math.round(k > 0 ? v + (255 - v) * k : v * (1 + k)).toString(16).padStart(2, '0'); }).join('')}`;
}

/** Sunburst of a fanlight: lit glass behind thin bars. */
function fan(m, wide, y, high, z) {
  m.b(wide, high, 0.02, LIT, 0, y + high / 2, z);
  for (const k of [-2, -1, 0, 1, 2]) { const a = k * 0.5, l = high / Math.max(Math.cos(a), 0.55); m.b(0.028, l, 0.03, FRAME, Math.sin(a) * l * 0.5, y + Math.cos(a) * l * 0.5, z + 0.012, [0, 0, -a]); }
  m.o(0.13, 0.022, FRAME, 0, y, z + 0.015, null, Math.PI);
}

// SHUT in strokes on a grid of three by five: [left, bottom, width, height] of every bar.
const SHUT = [
  [[0, 4, 3, 1], [0, 2, 3, 1], [0, 0, 3, 1], [0, 3, 1, 1], [2, 1, 1, 1]], [[0, 0, 1, 5], [2, 0, 1, 5], [1, 2, 1, 1]], [[0, 1, 1, 4], [2, 1, 1, 4], [0, 0, 3, 1]], [[0, 4, 3, 1], [1, 0, 1, 4]],
];
/** A card on a string, a little crooked: somebody hung it there in a hurry to get home. */
function card(m, y) {
  const w = 0.56, h = 0.27, lean = -0.05, dot = 0.032, turn = [0, 0, lean], c = Math.cos(lean), s = Math.sin(lean);
  const on = (x, up, z, bw, bh, d, color) => m.b(bw, bh, d, color, x * c - up * s, y + x * s + up * c, z, turn);
  on(0, 0, 0.115, w, h, 0.012, '#f5ecdd'); on(0, 0, 0.112, w + 0.04, h + 0.04, 0.008, '#8a2f35');
  SHUT.forEach((bars, i) => { for (const [x, up, bw, bh] of bars) on(-0.225 + i * 0.12 + (x + bw / 2) * dot, -0.08 + (up + bh / 2) * dot, 0.123, bw * dot, bh * dot, 0.006, '#241a38'); });
  for (const k of [-1, 1]) m.b(0.008, 0.24, 0.006, '#241a38', k * 0.1, y + 0.23, 0.11, [0, 0, k * 0.95]);
  m.s(0.016, BRASS, 0, y + 0.3, 0.115);
}

function closed(m, color, shut) {
  const dark = shade(color, -0.35), light = shade(color, 0.12), w = 1.1, h = 2.2, y = 0.08;
  m.e(1.5, 0.08, 0.46, '#b9b2a6', 0, 0.04, 0.2);                                          // the step
  m.b(w, h, 0.05, color, 0, y + h / 2, 0.04);
  for (const s of [-1, 1]) {
    m.b(0.4, 0.78, 0.02, dark, s * 0.255, y + 0.56, 0.066); m.b(0.31, 0.68, 0.025, light, s * 0.255, y + 0.56, 0.07);       // two lower panels
    m.b(0.4, 0.8, 0.02, dark, s * 0.255, y + 1.62, 0.066); m.b(0.31, 0.7, 0.024, LIT, s * 0.255, y + 1.62, 0.068);         // two panes
    m.b(0.31, 0.025, 0.03, color, s * 0.255, y + 1.62, 0.074);
    m.e(0.12, h + 0.02, 0.16, FRAME, s * (w / 2 + 0.06), y + h / 2, 0.06);                  // posts
    m.b(0.24, h * 0.62, 0.02, LIT, s * 0.82, y + h * 0.66, 0.03); m.b(0.26, h * 0.3, 0.05, dark, s * 0.82, y + h * 0.15, 0.03);   // side lights
    m.b(0.26, 0.04, 0.05, FRAME, s * 0.82, y + h * 0.34, 0.045); m.e(0.07, 2.88, 0.12, FRAME, s * 0.965, 1.46, 0.05);
  }
  m.b(0.34, 0.07, 0.02, BRASS, 0, y + 1.08, 0.072); m.b(0.26, 0.025, 0.02, '#3a2a18', 0, y + 1.08, 0.078);
  m.s(0.045, BRASS, 0.45, y + 1.04, 0.13); m.c(0.018, 0.018, 0.08, BRASS, 0.45, y + 1.04, 0.09, [HALF, 0, 0], 8); m.b(0.07, 0.2, 0.012, BRASS, 0.45, y + 1.0, 0.07);
  m.b(1.0, 0.16, 0.012, BRASS, 0, y + 0.1, 0.07);                                          // kick plate
  m.e(2.0, 0.1, 0.18, FRAME, 0, y + h + 0.05, 0.07);
  fan(m, 1.86, y + h + 0.1, 0.5, 0.03);
  m.e(2.0, 0.09, 0.2, FRAME, 0, 2.925, 0.08);
  if (shut) card(m, y + 1.58);
}

function open(m, color) {
  const dark = shade(color, -0.35), h = 2.2;
  for (const s of [-1, 1]) {
    m.b(0.05, h, 0.92, color, s * 0.93, h / 2 + 0.02, -0.5);
    m.b(0.015, 0.78, 0.68, dark, s * 0.9, 0.6, -0.5); m.b(0.015, 0.84, 0.68, LIT, s * 0.9, 1.6, -0.5); m.b(0.02, 0.03, 0.68, color, s * 0.896, 1.6, -0.5);
    m.t([[0, -0.16, 0], [-s * 0.07, -0.1, 0], [-s * 0.07, 0.1, 0], [0, 0.16, 0]], 0.016, BRASS, s * 0.905, 1.06, -0.88);
    m.e(0.07, 2.96, 0.14, FRAME, s * 0.965, 1.48, 0.03);
  }
  m.e(2.0, 0.09, 0.16, FRAME, 0, 2.285, 0.03);
  fan(m, 1.86, 2.33, 0.56, -0.01);
  m.e(2.0, 0.09, 0.18, FRAME, 0, 2.93, 0.04);
}

export const door = (m, { color, open: isOpen, card: shut }) => (isOpen ? open(m, color) : closed(m, color, shut));
