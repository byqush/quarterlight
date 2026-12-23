// Paints the banner of a Row. The same picture is used for the cloth in the world, the editor, the lists and the Rally. Owner: W10.4.
//
//   drawBanner(canvas, look, height)   the whole banner in the shape 2:3, returns the canvas
//   drawField(canvas, look, height)    the cloth without its sign, for the choice of fields
//   drawSign(canvas, look, size)       the sign alone on a clear ground, for the choice of signs and for marks
import { cleanLook, brightness } from '../shared/banner.js';

const W = 200, H = 300;                  // the cloth in its own units
const SIGN = { x: 100, y: 142, size: 158 };
const WEAVE_FROM = 150;                  // canvas pixels: smaller pictures would only get noisy
const INK = [13, 16, 32], PAPER = [245, 236, 221];

const rgb = hex => { const n = parseInt(hex.slice(1), 16); return [n >> 16, n >> 8 & 255, n & 255]; };
const mix = (hex, to, k) => `rgb(${rgb(hex).map((v, i) => Math.round(v + (to[i] - v) * k)).join(' ')})`;

// ── signs ─────────────────────────────────────────────────────────────────
// Every sign lives in a box of 100 by 100. fill and line are the shape itself, cut and score are what is taken out of it,
// glint is what shines inside a cut, shade the darker half of a facet. A line is [path, width]. All of them are sewn on with an edge that stands out from any cloth.
const disc = (x, y, r) => `M${x - r} ${y}a${r} ${r} 0 1 0 ${r * 2} 0a${r} ${r} 0 1 0 ${-r * 2} 0Z`;
const box = (x, y, w, h) => `M${x} ${y}h${w}v${h}h${-w}Z`;

function starPath(cx, cy, r, inner, points = 5) {
  let d = '';
  for (let i = 0; i < points * 2; i++) {
    const a = i / points * Math.PI - Math.PI / 2, q = i % 2 ? inner : r;
    d += `${i ? 'L' : 'M'}${(cx + Math.cos(a) * q).toFixed(2)} ${(cy + Math.sin(a) * q).toFixed(2)}`;
  }
  return `${d}Z`;
}
/** The left half of every arm of a star, which makes it look folded out of tin. */
function facets(cx, cy, r, inner) {
  let d = '';
  for (let i = 0; i < 5; i++) {
    const a = i / 5 * Math.PI * 2 - Math.PI / 2, b = a - Math.PI / 5;
    d += `M${cx} ${cy}L${(cx + Math.cos(a) * r).toFixed(2)} ${(cy + Math.sin(a) * r).toFixed(2)}L${(cx + Math.cos(b) * inner).toFixed(2)} ${(cy + Math.sin(b) * inner).toFixed(2)}Z`;
  }
  return d;
}

/** Short strokes across the rim, as on the edge of a coin. */
function reeds(cx, cy, r0, r1, n) {
  let d = '';
  for (let i = 0; i < n; i++) {
    const a = i / n * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
    d += `M${(cx + c * r0).toFixed(2)} ${(cy + s * r0).toFixed(2)}L${(cx + c * r1).toFixed(2)} ${(cy + s * r1).toFixed(2)}`;
  }
  return d;
}

const SHAPES = {
  cabinet: {
    fill: ['M17 3H83V25L78 30V53L90 67V78H83V98H17V78H10V67L22 53V30L17 25Z'],
    cut: ['M32 32H68V53H32Z', 'M26 10H74V20H26Z', box(40, 84, 5, 9), box(55, 84, 5, 9)],
    score: [['M10 77H90', 3.5], ['M33 58V67', 4.5], ['M33 58H33.1', 9], ['M54 66H54.1', 7.5], ['M68 66H68.1', 7.5]],
    glint: [box(38, 43, 6, 5), box(47, 38, 6, 5), box(56, 43, 6, 5)],
  },
  coin: {
    fill: [disc(50, 50, 47)],
    score: [[disc(50, 50, 38), 3.8], [reeds(50, 50, 45.5, 49, 34), 2.6]],
    cut: ['M29 47V43A21 21 0 0 1 47.5 22.2V47Z', 'M52.5 22.2A21 21 0 0 1 71 43V47H52.5Z', box(29, 52, 18.5, 20), box(52.5, 52, 18.5, 20)],
    glint: [box(56, 55.5, 11.5, 13)],
  },
  window: {
    fill: ['M20 90V42A30 30 0 0 1 80 42V90Z', box(11, 86, 78, 11)],
    cut: ['M29 50V42A21 21 0 0 1 46 21.4V50Z', 'M54 21.4A21 21 0 0 1 71 42V50H54Z', box(29, 58, 17, 24)],
    score: [['M56 60H69V80H56Z', 3.5]],
  },
  lamp: {
    fill: ['M45 2H55V13C74 15 88 30 90 49H10C12 30 26 15 45 13Z', 'M33 54H67A17 17 0 0 1 33 54Z'],
    line: [['M50 81V95', 8], ['M27 71L17 84', 8], ['M73 71L83 84', 8]],
    score: [['M23 39H77', 4]],
  },
  bolt: { fill: ['M60 2L16 57H43L33 98L84 38H56L70 2Z'] },
  star: { fill: [starPath(50, 54, 50, 21)], shade: [facets(50, 54, 50, 21)] },
  moon: { fill: ['M60 6A44 44 0 1 0 94 68A36 36 0 1 1 60 6Z', starPath(70, 36, 18, 6, 4)] },
  bird: {
    fill: ['M6 38L24 30C27 13 45 7 58 15C67 21 70 32 77 41L99 58L93 66L73 65C66 78 52 84 40 79C24 72 20 57 24 43Z'],
    line: [['M41 78L39 93', 5.5], ['M54 78L56 93', 5.5], ['M20 94H78', 7]],
    cut: ['M42 41C58 38 70 47 76 58C62 66 46 60 42 41Z', disc(39, 27, 4.5)],
  },
  wrench: {
    turn: 42,
    fill: ['M40 -4V17L50 24L60 17V-4A25 25 0 0 1 61 40L59 45V67A18 18 0 1 1 41 67V45L39 40A25 25 0 0 1 40 -4Z'],
    cut: [disc(50, 83, 8)],
  },
  joystick: {
    fill: [disc(50, 21, 19), 'M27 62H73C80 62 84 66 86 72L93 95H7L14 72C16 66 20 62 27 62Z'],
    line: [['M50 34V66', 11]],
    cut: [disc(30, 80, 5.5), disc(70, 80, 5.5)],
    score: [['M38 66H62', 5], ['M41 18A10 10 0 0 1 49 11', 4.5]],
  },
  cup: {
    fill: ['M26 6H74C76 34 69 51 56 57V72H65V80H74V96H26V80H35V72H44V57C31 51 24 34 26 6Z'],
    line: [['M27 15H10C9 33 17 43 33 45', 8], ['M73 15H90C91 33 83 43 67 45', 8]],
    cut: [starPath(50, 29, 13, 5.6)],
    score: [['M35 88H65', 4.5]],
  },
  cat: {
    fill: ['M27 3L41 16H59L73 3C76 15 77 25 75 34C73 42 69 47 64 50C75 61 79 78 77 96H23C21 78 25 61 36 50C31 47 27 42 25 34C23 25 24 15 27 3Z'],
    line: [['M72 91C93 92 97 74 86 62', 9]],
    cut: ['M34 30C38 24 44 26 45 33C40 36 35 35 34 30Z', 'M66 30C62 24 56 26 55 33C60 36 65 35 66 30Z', 'M46.5 39H53.5L50 43.5Z'],
    score: [['M42 95V78', 4], ['M58 95V78', 4]],
  },
};
const paths = new Map();
const path = d => { let p = paths.get(d); if (!p) paths.set(d, p = new Path2D(d)); return p; };

/** The thread around a sign: dark around bright colours, bright around dark ones, so it reads on every field. */
const edgeOf = color => (brightness(color) > 0.36 ? mix(color, INK, 0.86) : mix(color, PAPER, 0.86));

function paintSign(pen, sign, color, x, y, size) {
  const s = SHAPES[sign], edge = edgeOf(color), { fill = [], line = [], cut = [], score = [], glint = [], shade = [], turn = 0 } = s;
  pen.save();
  pen.translate(x, y);
  pen.rotate(turn * Math.PI / 180);
  pen.scale(size / 100, size / 100);
  pen.translate(-50, -50);
  pen.lineJoin = pen.lineCap = 'round';
  pen.strokeStyle = edge;
  pen.lineWidth = 9;
  for (const d of fill) pen.stroke(path(d));
  for (const [d, w] of line) { pen.lineWidth = w + 9; pen.stroke(path(d)); }
  pen.fillStyle = pen.strokeStyle = color;
  for (const [d, w] of line) { pen.lineWidth = w; pen.stroke(path(d)); }
  for (const d of fill) pen.fill(path(d));
  pen.save();
  if (score.length) { const clip = new Path2D(); for (const d of fill) clip.addPath(path(d)); pen.clip(clip); }
  pen.fillStyle = pen.strokeStyle = edge;
  for (const d of cut) pen.fill(path(d));
  for (const [d, w] of score) { pen.lineWidth = w; pen.stroke(path(d)); }
  pen.fillStyle = color;
  for (const d of glint) pen.fill(path(d));
  pen.fillStyle = edge;
  pen.globalAlpha = 0.38;
  for (const d of shade) pen.fill(path(d));
  pen.restore();
  pen.restore();
}

// ── fields ────────────────────────────────────────────────────────────────
const FIELD = {
  plain(pen) { pen.fillRect(0, 262, W, 14); },                       // one ribbon near the hem, so the second colour is never lost
  halves(pen) { pen.fillRect(0, H / 2, W, H / 2); },
  stripes(pen) { for (const x of [40, 120]) pen.fillRect(x, 0, 40, H); },
  chevron(pen) {
    for (let y = -40; y < H + 60; y += 110) { pen.beginPath(); pen.moveTo(0, y + 75); pen.lineTo(100, y); pen.lineTo(W, y + 75); pen.lineTo(W, y + 130); pen.lineTo(100, y + 55); pen.lineTo(0, y + 130); pen.fill(); }
  },
  checks(pen) { for (let y = 0; y < 6; y++) for (let x = 0; x < 4; x++) if ((x + y) % 2) pen.fillRect(x * 50, y * 50, 50, 50); },
  sunrise(pen) {
    const cx = 100, cy = 240, n = 11;
    for (let i = 0; i < n; i++) {
      const a = Math.PI * (1 + (i + 0.25) / n), b = Math.PI * (1 + (i + 0.75) / n);
      pen.beginPath(); pen.moveTo(cx, cy); pen.lineTo(cx + Math.cos(a) * 420, cy + Math.sin(a) * 420); pen.lineTo(cx + Math.cos(b) * 420, cy + Math.sin(b) * 420); pen.fill();
    }
    pen.beginPath(); pen.arc(cx, cy, 66, Math.PI, 0); pen.fill();
    pen.fillRect(0, cy, W, 9); pen.fillRect(0, cy + 22, W, 9); pen.fillRect(0, cy + 44, W, 9);
  },
  border(pen) {
    pen.beginPath(); pen.rect(0, 0, W, H); pen.rect(24, 24, W - 48, H - 48); pen.fill('evenodd');
    pen.lineWidth = 4; pen.strokeRect(34, 34, W - 68, H - 68);
  },
  waves(pen) {
    pen.lineWidth = 19;
    for (let y = 118; y < H + 40; y += 42) {
      pen.beginPath(); pen.moveTo(-60, y);
      for (let x = -60; x < W + 60; x += 80) { pen.quadraticCurveTo(x + 20, y - 26, x + 40, y); pen.quadraticCurveTo(x + 60, y + 26, x + 80, y); }
      pen.stroke();
    }
  },
};

let threads = null;
/** Warp and weft, a few pixels of it, repeated over the cloth. */
function weave() {
  if (threads) return threads;
  const c = threads = document.createElement('canvas'), n = 6;
  c.width = c.height = n;
  const pen = c.getContext('2d');
  pen.fillStyle = 'rgba(255, 246, 230, 0.13)'; pen.fillRect(0, 0, 3, 2); pen.fillRect(3, 3, 3, 2);
  pen.fillStyle = 'rgba(8, 6, 20, 0.17)'; pen.fillRect(0, 2, 3, 1); pen.fillRect(3, 5, 3, 1); pen.fillRect(2, 0, 1, 2); pen.fillRect(5, 3, 1, 2);
  return c;
}

function cloth(canvas, l, height) {
  canvas.height = Math.round(height);
  canvas.width = Math.round(height * 2 / 3);
  const pen = canvas.getContext('2d'), k = canvas.height / H;
  pen.setTransform(canvas.width / W, 0, 0, k, 0, 0);
  pen.fillStyle = l.a;
  pen.fillRect(0, 0, W, H);
  pen.fillStyle = pen.strokeStyle = l.b;
  FIELD[l.field](pen);
  return pen;
}
/** What makes it cloth: the weave, a folded hem all round, and the seam that holds it. */
function sew(pen, canvas) {
  const fine = canvas.height >= WEAVE_FROM;
  if (fine) {
    pen.save();
    pen.setTransform(1, 0, 0, 1, 0, 0);
    pen.fillStyle = pen.createPattern(weave(), 'repeat');
    pen.fillRect(0, 0, canvas.width, canvas.height);
    pen.restore();
  }
  pen.strokeStyle = 'rgba(8, 6, 20, 0.3)'; pen.lineWidth = 9; pen.strokeRect(4, 4, W - 8, H - 8);
  if (!fine) return;
  pen.strokeStyle = 'rgba(8, 6, 20, 0.35)'; pen.lineWidth = 1.2; pen.strokeRect(9.4, 9.4, W - 18.8, H - 18.8);
  pen.strokeStyle = 'rgba(255, 246, 230, 0.6)'; pen.lineWidth = 1.5; pen.setLineDash([5, 4]);
  pen.strokeRect(5.6, 5.6, W - 11.2, H - 11.2);
  pen.setLineDash([]);
}

/** Paints look onto canvas in the shape 2:3 and returns the canvas. */
export function drawBanner(canvas, look, height = 384) {
  const l = cleanLook(look), pen = cloth(canvas, l, height);
  paintSign(pen, l.sign, l.c, SIGN.x, SIGN.y, SIGN.size);
  sew(pen, canvas);
  return canvas;
}

export function drawField(canvas, look, height = 96) {
  sew(cloth(canvas, cleanLook(look), height), canvas);
  return canvas;
}

export function drawSign(canvas, look, size = 64) {
  const l = cleanLook(look);
  canvas.width = canvas.height = size;
  paintSign(canvas.getContext('2d'), l.sign, l.c, size / 2, size / 2, size * 0.84);
  return canvas;
}
