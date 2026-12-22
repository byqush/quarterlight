// What Ida's cabinet shows while nobody plays: three slow pages in phosphor, drawn into a small canvas that becomes the glass of the tube.

const W = 640, H = 480;
const MINT = '#9ffbe6', DIM = '#3f8f80', AMBER = '#ffcb6b';
const PAGES = [{ at: 0, end: 9 }, { at: 9, end: 13.5 }, { at: 13.5, end: 18 }];
const LOOP = 18;

// A small house, floor by floor, as somebody might have built it here first. Letters are materials, a dot is air.
const PLAN = [
  ['wwwww', 'w...w', 'w...w', 'wwdww'],
  ['wwwww', 'w...w', 'g...g', 'wwdww'],
  ['wwwww', 'w...w', 'w...w', 'wwwww'],
  ['.....', 'rrrrr', 'rrrrr', '.....'],
];
const TONES = {
  w: ['#bdfff0', '#5fc2ae', '#2f7466'], g: ['#ffe2a0', '#ffcb6b', '#d99a3c'], d: ['#2f7466', '#0c2a25', '#0c2a25'], r: ['#ffd08a', '#c98a35', '#80551f'],
};

function house() {
  const list = [];
  PLAN.forEach((floor, y) => floor.forEach((line, z) => [...line].forEach((c, x) => { if (c !== '.') list.push({ x, y, z, c }); })));
  return list;                                         // already sorted from the back to the front, bottom to top
}

/** One block in the old three-quarter view: top, left and right face. */
function cube(g, x, y, s, [top, left, right]) {
  const face = (color, ...p) => { g.fillStyle = color; g.beginPath(); p.forEach(([a, b], i) => (i ? g.lineTo(a, b) : g.moveTo(a, b))); g.closePath(); g.fill(); };
  const h = s / 2, d = s * 1.05;
  face(top, [x, y - h], [x + s, y], [x, y + h], [x - s, y]);
  face(left, [x - s, y], [x, y + h], [x, y + h + d], [x - s, y + d]);
  face(right, [x + s, y], [x, y + h], [x, y + h + d], [x + s, y + d]);
}

export function createAttract() {
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const g = canvas.getContext('2d', { alpha: false }), blocks = house();

  const text = (s, x, y, size, color, align = 'center') => {
    g.font = `${size}px VT323, monospace`;
    g.textAlign = align;
    g.fillStyle = color;
    g.fillText(s, x, y);
  };
  /** Text that arrives letter by letter behind a block cursor. */
  function typed(s, x, y, size, color, t, speed = 14) {
    g.font = `${size}px VT323, monospace`;
    const n = Math.max(0, Math.min(s.length, Math.floor(t * speed))), full = g.measureText(s).width, left = x - full / 2;
    text(s.slice(0, n), left, y, size, color, 'left');
    if (t > 0 && n < s.length) { g.fillStyle = color; g.fillRect(left + g.measureText(s.slice(0, n)).width + 3, y - size * 0.58, size * 0.36, size * 0.62); }
    return n >= s.length;
  }

  function question(t) {
    typed('WHAT WOULD', W / 2, 92, 92, MINT, t - 0.3);
    typed('YOU BUILD?', W / 2, 168, 92, MINT, t - 1.1);
    const shown = Math.max(0, Math.floor((t - 2.1) * 17)), s = 21;
    blocks.forEach((b, i) => {
      if (i > shown) return;
      const drop = i === shown ? 10 : 0;               // the newest block is still falling into place
      cube(g, W / 2 + (b.x - b.z - 0.5) * s, 314 + (b.x + b.z) * s / 2 - b.y * s * 1.05 - drop, s, TONES[b.c]);
    });
  }

  function next(t) {
    const turn = Math.abs(Math.cos(t * 2.4)), r = 74;
    g.save();
    g.translate(W / 2, 176);
    g.scale(Math.max(0.06, turn), 1);
    for (const [k, color] of [[1, AMBER], [0.82, '#6d4a16'], [0.74, AMBER]]) { g.fillStyle = color; g.beginPath(); g.arc(0, 0, r * k, 0, 7); g.fill(); }
    for (const [x, y, w, h, color] of [[-0.3, 0, 0.27, 0.4, '#6d4a16'], [0.03, 0, 0.27, 0.4, '#fff0c4'], [-0.3, -0.35, 0.27, 0.3, '#6d4a16'], [0.03, -0.35, 0.27, 0.3, '#6d4a16']]) { g.fillStyle = color; g.fillRect(x * r, y * r, w * r, h * r); }
    g.fillStyle = '#6d4a16'; g.beginPath(); g.arc(0, -0.4 * r, 0.3 * r, Math.PI, 0); g.fill();
    g.restore();
    typed('YOU\'VE GOT NEXT', W / 2, 344, 84, MINT, t - 0.2, 18);
  }

  function coin(t) {
    typed('1 COIN IN', W / 2, 170, 118, AMBER, t - 0.2, 16);
    if (t > 1.1) text('SOMEBODY LEFT IT FOR YOU.', W / 2, 240, 42, MINT);
    if (t > 1.9) text('CONTINUING IS ALWAYS FREE.', W / 2, 284, 42, DIM);
  }

  return {
    canvas,
    /** Draws the moment t (seconds). idle false leaves only the quiet glass behind a form. Returns how bright the picture is, 0..1. */
    draw(t, idle) {
      g.globalAlpha = 1;
      g.fillStyle = '#020b09';
      g.fillRect(0, 0, W, H);
      if (!idle) return 0.5;
      const at = t % LOOP, i = PAGES.findIndex(p => at < p.end), page = PAGES[i], own = at - page.at;
      g.globalAlpha = Math.min(1, own * 5, (page.end - at) * 5);
      [question, next, coin][i](own);
      g.globalAlpha = 1;
      if (t % 1.2 < 0.75) text('PRESS START', W / 2, 446, 58, AMBER);
      return 0.55 + 0.35 * Math.min(1, own / 3);
    },
  };
}
