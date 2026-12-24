// Brushes for the games, in units of the 320 x 240 screen. Frozen: ask the lead.
export const C = {
  ink: '#0d1020', well: '#080a15', dusk: '#241a38', duskHi: '#35284f', plate: '#20243d', ember: '#ff7a3d', bulb: '#ffd27a', hot: '#fff3cf', rose: '#ff4f7b', teal: '#38d6c4', sky: '#6aa8ff', paper: '#f5ecdd', ash: '#8d8799', phosphor: '#8ff5df',
};

/** Words on the glass. y is the middle of the line. Below 14 units nobody can read it. */
export function text(g, words, x, y, { size = 18, color = C.paper, align = 'left', font = 'VT323', alpha = 1 } = {}) {
  g.font = `400 ${size}px ${font}`; g.textAlign = align; g.textBaseline = 'middle';
  g.globalAlpha = alpha; g.fillStyle = color;
  g.fillText(words, x, y);
  g.globalAlpha = 1;
}

const glows = new Map();
/** Light around a point. Cheap: a picture made once per colour, no shadowBlur. */
export function glow(g, x, y, r, color, alpha = 0.6) {
  let c = glows.get(color);
  if (!c) {
    c = document.createElement('canvas'); c.width = c.height = 64;
    const p = c.getContext('2d'), grad = p.createRadialGradient(32, 32, 0, 32, 32, 32);
    grad.addColorStop(0, color); grad.addColorStop(0.35, `${color}66`); grad.addColorStop(1, `${color}00`);
    p.fillStyle = grad; p.fillRect(0, 0, 64, 64);
    glows.set(color, c);
  }
  g.globalAlpha = alpha;
  g.drawImage(c, x - r, y - r, r * 2, r * 2);
  g.globalAlpha = 1;
}

export function box(g, x, y, w, h, color, r = 0) {
  g.fillStyle = color;
  if (!r) { g.fillRect(x, y, w, h); return; }
  g.beginPath(); g.roundRect(x, y, w, h, r); g.fill();
}
export function disc(g, x, y, r, color) { g.fillStyle = color; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill(); }
export function line(g, x0, y0, x1, y1, color, width = 1) { g.strokeStyle = color; g.lineWidth = width; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke(); }

/** A picture that never changes, painted once for each size of the glass: backgrounds. paint(g) works in the same units. */
export function still(g, view, key, paint) {
  const w = g.canvas.width, h = g.canvas.height, all = (view.fx._still ??= {}), old = all[key];
  if (old && old.width === w && old.height === h) { g.drawImage(old, 0, 0, 320, 240); return; }
  const c = document.createElement('canvas'), p = c.getContext('2d');
  c.width = w; c.height = h;
  p.scale(w / 320, h / 240);
  paint(p);
  all[key] = c;
  g.drawImage(c, 0, 0, 320, 240);
}

/** The row at the top that all games share: score on the left, whatever the game counts on the right, small lamps for chances in the middle. */
export function head(g, { score, right = '', lamps = 0, of = 0, color = C.bulb, hurry = false }) {
  text(g, String(score), 10, 14, { size: 24, color: C.paper });
  if (right !== '') text(g, String(right), 310, 14, { size: 24, color: hurry ? C.rose : C.phosphor, align: 'right' });
  for (let i = 0; i < of; i++) { const x = 160 + (i - (of - 1) / 2) * 14; if (i < lamps) glow(g, x, 14, 9, color, 0.7); disc(g, x, 14, 3.6, i < lamps ? color : C.plate); }
}
