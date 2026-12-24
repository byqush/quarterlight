// Everything printed on a cabinet: the marquee, the frame around the glass, the board with the buttons, and a row of small lamps in one colour each.
// One picture per game, painted once. Parts of the model point into it with their texture coordinates.
import { C } from '../paint.js';

const SIZE = 1024;                                   // units the regions below are written in
/** Places in the picture: x, y, width, height. The wide cabinet has other shapes. */
const ONE = { marquee: [0, 0, 1024, 244], frame: [0, 252, 580, 480], board: [0, 740, 720, 222], lamps: [0, 968, 1024, 48] };
const TWO = { ...ONE, marquee: [0, 0, 1024, 139], frame: [0, 150, 1024, 482], board: [0, 740, 1024, 180] };
const LAMPS = ['bulb', 'ember', 'rose', 'teal', 'sky', 'paper', 'hot', 'ash', 'ink', 'dusk', 'plate', 'one', 'two', 'glass', 'red', 'brass'];
const LAMP = SIZE / LAMPS.length;

/** The middle of a field of one colour, as texture coordinates. */
export const lampAt = name => [(Math.max(0, LAMPS.indexOf(name)) + 0.5) * LAMP / SIZE, 1 - (ONE.lamps[1] + 24) / SIZE];
/** An area as texture coordinates: left, bottom, right, top. */
export const areaAt = (name, two) => { const [x, y, w, h] = (two ? TWO : ONE)[name]; return [x / SIZE, 1 - (y + h) / SIZE, (x + w) / SIZE, 1 - y / SIZE]; };

function sunset(g, w, h, from, to) {
  const s = g.createLinearGradient(0, 0, 0, h);
  s.addColorStop(0, from); s.addColorStop(1, to);
  g.fillStyle = s; g.fillRect(0, 0, w, h);
}
const mixed = (a, b, k) => { const n = [1, 3, 5].map(i => Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - k) + parseInt(b.slice(i, i + 2), 16) * k)); return `rgb(${n.join()})`; };

function bulbs(g, x0, y0, x1, y1, n, on) {
  for (let i = 0; i < n; i++) {
    const x = x0 + (x1 - x0) * i / (n - 1), y = y0 + (y1 - y0) * i / (n - 1);
    g.fillStyle = on ? '#8a5a1e' : '#2a2233'; g.beginPath(); g.arc(x, y, 11, 0, 7); g.fill();
    g.fillStyle = on ? C.hot : '#4a4252'; g.beginPath(); g.arc(x, y, 6.5, 0, 7); g.fill();
  }
}

/** The lit sign: the name as large as it fits, rays behind it, bulbs above and below. */
function marquee(g, w, h, { title, color, color2 }, lit) {
  sunset(g, w, h, lit ? mixed(C.dusk, color2, 0.16) : '#15121f', lit ? mixed(C.ink, color2, 0.5) : '#1b1726');
  if (lit) {
    g.save(); g.translate(w / 2, h * 1.15); g.fillStyle = mixed(C.dusk, color2, 0.62);
    for (let i = -9; i < 9; i++) { const a = i * 0.19; g.beginPath(); g.moveTo(0, 0); g.lineTo(Math.sin(a) * w, -Math.cos(a) * w); g.lineTo(Math.sin(a + 0.085) * w, -Math.cos(a + 0.085) * w); g.fill(); }
    g.restore();
  }
  let size = h * 0.6;
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
  do { size -= 4; g.font = `400 ${size}px Bungee`; } while (g.measureText(title).width > w - 90 && size > 30);
  const y = h / 2 + size * 0.05;
  g.strokeStyle = '#0a0814'; g.lineWidth = size * 0.26; g.strokeText(title, w / 2, y + size * 0.05);
  if (lit) { g.fillStyle = mixed(color, '#000000', 0.45); g.fillText(title, w / 2, y + size * 0.075); }
  g.fillStyle = lit ? mixed(color, '#ffffff', 0.28) : '#5d5668'; g.fillText(title, w / 2, y);
  bulbs(g, 24, 15, w - 24, 15, h < 200 ? 37 : 23, lit); bulbs(g, 24, h - 15, w - 24, h - 15, h < 200 ? 37 : 23, lit);
}

/** The frame around the glass: dark, a line in each colour of the game, screws, and the words of the house. */
function frame(g, w, h, { color, color2 }, lit, hole) {
  g.fillStyle = '#0b0a14'; g.fillRect(0, 0, w, h);
  const [x, y, a, b] = hole;
  for (const [grow, tone] of [[19, mixed(C.ink, color2, 0.75)], [13, '#0b0a14'], [9, mixed(C.ink, color, 0.8)], [4, '#04040a']]) { g.fillStyle = lit ? tone : '#17141f'; g.beginPath(); g.roundRect(x - grow, y - grow, a + grow * 2, b + grow * 2, 10 + grow); g.fill(); }
  g.fillStyle = '#3a3448';
  for (const [sx, sy] of [[14, 14], [w - 14, 14], [14, h - 14], [w - 14, h - 14]]) { g.beginPath(); g.arc(sx, sy, 5, 0, 7); g.fill(); }
}

/** The wide cabinet has room beside the glass: one lamp-lit panel for each side. */
function sides(g, w, h, { color, color2, mode }, hole) {
  const wide = hole[0] - 34;
  for (const [i, x, tone] of [[0, 14, color], [1, w - 14 - wide, color2]]) {
    g.save(); g.beginPath(); g.roundRect(x, 34, wide, h - 68, 8); g.clip();
    g.fillStyle = mixed(C.ink, tone, 0.2); g.fillRect(x, 0, wide, h);
    g.fillStyle = mixed(C.ink, tone, 0.42);
    for (let k = -2; k < 9; k++) { g.beginPath(); g.moveTo(x, k * 72); g.lineTo(x + wide, k * 72 - 62); g.lineTo(x + wide, k * 72 - 28); g.lineTo(x, k * 72 + 34); g.fill(); }
    g.restore();
    g.font = `400 ${Math.round(wide * 0.86)}px Bungee`; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.lineWidth = 12; g.lineJoin = 'round'; g.strokeStyle = '#0a0814';
    g.strokeText(String(i + 1), x + wide / 2, h * 0.44); g.fillStyle = mixed(tone, '#ffffff', 0.2); g.fillText(String(i + 1), x + wide / 2, h * 0.44);
    g.font = '400 25px Bungee'; g.fillStyle = C.paper;
    const words = mode === 'together' ? ['HELP', 'A', 'FRIEND'] : ['BEAT', 'A', 'FRIEND'];
    words.forEach((t, n) => g.fillText(t, x + wide / 2, h * 0.68 + n * 26));
  }
}

function board(g, w, h, { color, color2, controls = {} }, two) {
  sunset(g, w, h, '#1c1830', '#120f1e');
  for (const [i, tone] of [color, color2, color].entries()) { g.strokeStyle = mixed(C.ink, tone, 0.6); g.lineWidth = 7; g.beginPath(); g.moveTo(-10, h - 30 - i * 15); g.bezierCurveTo(w * 0.3, h - 6 - i * 15, w * 0.5, 40 + i * 15, w + 10, 22 + i * 15); g.stroke(); }
  g.textAlign = 'center'; g.textBaseline = 'middle';
  for (const [middle, wide] of two ? [[0.25, 0.5], [0.75, 0.5]] : [[0.5, 1]]) for (const [what, at] of [['a', 0.2], ['b', 0.34]]) if (controls[what]) {
    const x = (middle + at * wide) * w, text = controls[what].toUpperCase();
    let size = two ? 23 : 27;
    do { g.font = `700 ${size--}px 'Barlow Condensed'`; } while (g.measureText(text).width > (two ? 62 : 128) && size > 12);
    g.fillStyle = '#0b0a14'; g.fillText(text, x, h * 0.86 + 2); g.fillStyle = C.paper; g.fillText(text, x, h * 0.86);
  }
}

/** game: an entry of GAMES, or null for a machine that is out of order. hole: the glass inside the frame, in shares of its width and height. */
export function paintArt(game, two, hole) {
  const c = document.createElement('canvas'), g = c.getContext('2d'), look = game ?? { title: 'OUT OF ORDER', color: C.ash, color2: C.ash };
  c.width = c.height = SIZE;
  const area = (name, paint) => { const [x, y, w, h] = (two ? TWO : ONE)[name]; g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.translate(x, y); paint(w, h); g.restore(); };
  area('marquee', (w, h) => marquee(g, w, h, look, !!game));
  area('frame', (w, h) => {
    const px = [hole[0] * w, hole[1] * h, hole[2] * w, hole[3] * h];
    frame(g, w, h, look, !!game, px);
    if (two && game) sides(g, w, h, look, px);
  });
  area('board', (w, h) => board(g, w, h, look, two));
  const tones = { ...C, one: look.color, two: look.color2, glass: '#dff6ff', red: '#d8433a', brass: '#c79a4e' };
  area('lamps', () => LAMPS.forEach((name, i) => { g.fillStyle = tones[name]; g.fillRect(i * LAMP, 0, LAMP + 1, 48); }));
  return c;
}
