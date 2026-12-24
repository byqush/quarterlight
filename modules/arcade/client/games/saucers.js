// How SIXTEEN SAUCERS looks and sounds: a corner cafe with a big window, two brass counters, a waiter and what he dares to carry. Owner: W16.2. Pattern: tram.js.
import { C, box, disc, glow, head, line, still, text } from '../paint.js';
import { CAFE, leanOf, newsOf, worth } from '../../shared/games/saucers.js';

const tall = n => 1 + (Math.min(n, 16) - 1) * 0.055;
export const SOUNDS = {
  catch: { notes: [[880, 22], [1320, 60]], wave: 'triangle', volume: 0.5, by: tall },
  gold: { notes: [[1175, 40], [1568, 40], [2093, 110]], wave: 'triangle', volume: 0.5 },
  slide: { notes: [[620, 30], [520, 40]], wave: 'triangle', slide: true, volume: 0.16 },
  smash: { noise: 5200, ms: 130, volume: 0.34 },
  rattle: { notes: [[2100, 14], [1700, 14], [2100, 14]], wave: 'triangle', volume: 0.26 },
  crash: { notes: [[420, 60], [130, 260]], wave: 'sawtooth', slide: true, noise: 4200, volume: 0.5 },
  served: { notes: [[523, 60], [784, 60], [1047, 130]], volume: 0.46, by: tall },
  sixteen: { notes: [[784, 60], [988, 60], [1175, 60], [1568, 180]], volume: 0.45 },
  feast: { notes: [[523, 80], [659, 80], [784, 80], [1047, 80], [1319, 300]], volume: 0.55 },
  where: { notes: [[262, 70]], wave: 'triangle', volume: 0.3 },
  meow: { notes: [[620, 90], [880, 110], [560, 160]], wave: 'sawtooth', slide: true, volume: 0.2 },
  cat: { notes: [[900, 60], [1300, 120]], wave: 'sawtooth', slide: true, volume: 0.3 },
  window: { notes: [[240, 90], [200, 120]], wave: 'triangle', volume: 0.35 },
  wind: { noise: 620, ms: 900, volume: 0.36 },
  hour: { notes: [[988, 120], [988, 180]], wave: 'triangle', volume: 0.35 },
  lamp: { notes: [[880, 70], [1175, 70], [1568, 160]], wave: 'triangle', volume: 0.5 },
  end: { notes: [[392, 140], [311, 140], [233, 360]], wave: 'triangle', volume: 0.5 },
};

const FULL = Math.PI * 2, GLASS = { plain: [C.paper, C.sky], small: ['#ffd9e2', C.rose], gold: [C.bulb, '#b9761c'] };
/** The sky in the window: an hour later, another colour. */
const SKIES = [['#6a4a86', '#ff9a5a'], ['#4a3478', '#e8705a'], ['#33285f', '#c14d6a'], ['#22204e', '#8a3f78'], ['#161a40', '#4d3a7a']];

/** The room grows darker with the sky; late at night the neon sign outside comes in through the window. */
const WALLS = [['#4a2a3e', '#6d3f45'], ['#3f2440', '#5f3547'], ['#302046', '#4a2c4c'], ['#1d2748', '#2d3657'], ['#12283e', '#1c3c4c']];

const room = level => g => {
  const wall = g.createLinearGradient(0, 26, 0, CAFE.floor);
  const [up, down] = WALLS[Math.min(level, WALLS.length - 1)];
  wall.addColorStop(0, up); wall.addColorStop(1, down);
  g.fillStyle = wall; g.fillRect(0, 0, 320, CAFE.floor);
  for (let x = 0; x < 320; x += 20) box(g, x, 150, 1, CAFE.floor - 150, '#341d31');
  box(g, 0, 148, 320, 3, '#6b3d43');
  box(g, 62, 44, 196, 96, '#1b1024', 3);                                               // the window, the street behind it
  const [high, low] = SKIES[Math.min(level, SKIES.length - 1)], sky = g.createLinearGradient(0, 48, 0, 136);
  sky.addColorStop(0, high); sky.addColorStop(1, low);
  g.fillStyle = sky; g.fillRect(66, 48, 188, 88);
  g.save(); g.beginPath(); g.rect(66, 48, 188, 88); g.clip();
  for (const [x, w, h] of [[66, 26, 40], [92, 18, 58], [110, 30, 34], [140, 22, 50], [162, 26, 30], [188, 20, 62], [208, 24, 44], [232, 22, 54]]) {
    box(g, x, 136 - h, w, h, '#1a1433');
    for (let k = 0; k < 8; k++) if ((x * 3 + k * 7 + level) % 5 < 2 + Math.min(2, level)) box(g, x + 4 + (k % 2) * 9, 142 - h + Math.floor(k / 2) * 10, 4, 5, '#e0a05a');
  }
  if (level >= 3) { const c = level === 3 ? C.teal : C.rose; glow(g, 170, 84, 60, c, 0.55); g.strokeStyle = c; g.lineWidth = 2.4; g.strokeRect(152, 70, 35, 22); text(g, 'OPEN', 169.5, 82, { size: 18, color: C.hot, align: 'center' }); }
  g.restore();
  for (const x of [128, 191]) box(g, x, 48, 3, 88, '#1b1024');
  for (const x of [38, 282]) { line(g, x, 26, x, 66, '#160d1c', 2); g.fillStyle = C.ember; g.beginPath(); g.moveTo(x - 6, 66); g.lineTo(x + 6, 66); g.lineTo(x + 13, 78); g.lineTo(x - 13, 78); g.fill(); glow(g, x, 82, 44, C.bulb, 0.5); disc(g, x, 80, 4, C.hot); }
  box(g, 0, 26, 320, 5, '#8a5a2c'); box(g, 0, 31, 320, 1.5, '#3a2030');
  for (let i = 0; i < 16; i++) box(g, i * 20, CAFE.floor, 20, 26, i % 2 ? '#2a1c36' : '#3a2746');       // the floor
  box(g, 0, CAFE.floor, 320, 1.5, '#7a5260');
  for (const left of [true, false]) {                                                  // the counters
    const x = left ? 0 : 274;
    box(g, x, 180, 46, 40, '#5e2f34'); for (let i = 0; i < 4; i++) box(g, x + 4 + i * 11, 188, 6, 26, '#7a3f3f', 1.5);
    box(g, left ? 0 : 271, 176, 49, 6, '#d9a24a', 2); box(g, left ? 0 : 271, 176, 49, 1.6, '#ffe3a3');
  }
};

function saucer(g, x, y, kind, tilt = 0, big = true) {
  const [body, rim] = GLASS[kind], w = kind === 'small' ? 13 : 18;
  g.save(); g.translate(x, y); if (tilt) g.rotate(tilt);
  g.fillStyle = rim; g.beginPath(); g.moveTo(-w, -5.6); g.lineTo(w, -5.6); g.quadraticCurveTo(w * 0.8, -1, w * 0.45, 0); g.lineTo(-w * 0.45, 0); g.quadraticCurveTo(-w * 0.8, -1, -w, -5.6); g.fill();
  box(g, -w, -6.4, w * 2, big ? 2.8 : 3.4, body, 1.4);
  g.restore();
}

function curtains(g, s, view) {
  const w = s.wind, blow = w ? (w.wait > 0 ? 0.35 : 1) * w.dir : 0, t = view.calm ? 0 : view.t;
  for (const [x, side] of [[66, 1], [254, -1]]) {
    const move = blow * 16 + (blow ? Math.sin(t * 9 + x) * 4 : Math.sin(t * 0.8 + x) * 1);
    g.fillStyle = '#a5344e'; g.beginPath(); g.moveTo(x, 46); g.lineTo(x + side * 20, 46);
    g.quadraticCurveTo(x + side * 16 + move * 0.4, 92, x + side * 9 + move, 138); g.lineTo(x + move * 0.8, 138); g.quadraticCurveTo(x + move * 0.3, 92, x, 46); g.fill();
  }
  if (!w) return;
  for (let i = 0; i < 9; i++) { const x = ((i * 47 + t * 230) % 360) - 20, px = w.dir > 0 ? x : 320 - x, y = 52 + (i * 37) % 120; g.globalAlpha = w.wait > 0 ? 0.2 : 0.55; line(g, px, y, px - w.dir * 24, y + 1, C.paper, 1.4); }
  g.globalAlpha = 1;
}

function waiter(g, s, view) {
  const { x } = s, f = CAFE.floor, step = Math.sin(s.walk * 0.2) * Math.min(1, Math.abs(s.v)) * 5, lean = clampTilt(s.v * 0.05);
  g.fillStyle = '#0b091866'; g.beginPath(); g.ellipse(x, f + 1, 15, 3, 0, 0, FULL); g.fill();
  line(g, x - 3, f - 14, x - 3 - step, f - 1, '#120e20', 5); line(g, x + 3, f - 14, x + 3 + step, f - 1, '#120e20', 5);
  g.save(); g.translate(x, f - 13); g.rotate(lean);
  box(g, -8, -16, 16, 17, '#171228', 4); box(g, -2.6, -16, 5.2, 11, C.paper);                 // waistcoat, shirt, bow tie
  g.fillStyle = C.rose; g.beginPath(); g.moveTo(-4, -16); g.lineTo(4, -12); g.lineTo(4, -16); g.lineTo(-4, -12); g.fill();
  g.restore();
  const hx = x + lean * 14, y = f - 35;
  line(g, x - 7, f - 26, x - 14, CAFE.tray + 9, C.paper, 4); line(g, x - 14, CAFE.tray + 9, x - 11, CAFE.tray + 2, C.paper, 4);
  line(g, x + 7, f - 26, x + 14, CAFE.tray + 9, C.paper, 4); line(g, x + 14, CAFE.tray + 9, x + 11, CAFE.tray + 2, C.paper, 4);
  disc(g, hx, y + 1, 5.6, '#d99b72'); g.fillStyle = '#2a1626'; g.beginPath(); g.arc(hx, y, 6, Math.PI, 0); g.fill();
  if (view.big) { const eye = Math.abs(s.risk) > 0.7 ? 1.5 : 1; disc(g, hx - 2 + s.v * 0.4, y + 1.4, eye, '#17142a'); disc(g, hx + 2 + s.v * 0.4, y + 1.4, eye, '#17142a'); line(g, hx - 2.6, y + 4.4, hx + 2.6, y + 4.4, '#2a1626', 1.3); }
  box(g, x - 20, CAFE.tray, 40, 2.8, '#d9a24a', 1.4); box(g, x - 20, CAFE.tray, 40, 1, '#ffe3a3');
}
const clampTilt = v => Math.max(-0.35, Math.min(0.35, v));

function pile(g, s, view) {
  const n = s.pile.length, danger = Math.abs(s.risk), shake = danger > 0.72 && !view.calm ? Math.sin(s.t * 1.7) * (danger - 0.6) * 1.6 : 0;
  let below = 0;
  if (danger > 0.72) glow(g, s.x + leanOf(s, n) * 0.7, CAFE.tray - n * CAFE.high * 0.7, 46, C.rose, Math.min(0.8, (danger - 0.6) * 1.6));
  for (let i = 1; i <= n; i++) { const x = leanOf(s, i); saucer(g, s.x + x + shake * i / n, CAFE.tray - (i - 1) * CAFE.high, s.pile[i - 1].kind, clampTilt((x - below) * 0.02), view.big); below = x; }
}

function falling(g, s, view) {
  const top = CAFE.tray - s.pile.length * CAFE.high;
  for (const p of s.falling) {
    if (p.wait > 0) {                                                                  // the hatch opens, the rim looks out
      box(g, p.x - 23, 26, 46, 8, '#120b1a'); box(g, p.x - 23, 33, 46, 1.6, C.bulb);
      glow(g, p.x, 35, 20, C.bulb, 0.7);
      saucer(g, p.x, 37 - p.wait * 0.15, p.kind, 0, view.big);
      continue;
    }
    if (p.kind === 'gold') glow(g, p.x, p.y - 3, 26, C.bulb, 0.8);
    if (view.big && p.y < top) {                                                       // where it will be at the height of the pile
      const time = (top - p.y) / p.vy;
      let x = p.x + p.vx * time;
      if (x < 40) x = 80 - x; else if (x > 280) x = 560 - x;
      g.globalAlpha = Math.max(0.45, 1 - time / 130); g.strokeStyle = GLASS[p.kind][1]; g.lineWidth = 1.8; g.beginPath(); g.ellipse(x, top, 16, 2.8, 0, 0, FULL); g.stroke(); g.globalAlpha = 1;
    }
    saucer(g, p.x, p.y, p.kind, view.calm ? 0 : Math.sin(p.y * 0.05) * 0.12 + p.vx * 0.1, view.big);
  }
}

function cat(g, s, view) {
  const c = s.cat;
  if (!c) return;
  const f = CAFE.floor + 3;
  if (c.wait > 0) { const x = c.dir > 0 ? 54 : 266, on = c.wait % 30 > 5; if (on) for (const d of [-3, 3]) { glow(g, x + d, f - 8, 9, C.bulb, 0.9); disc(g, x + d, f - 8, 1.7, C.bulb); } return; }
  const run = Math.sin(c.x * (c.met ? 0.28 : 0.42)) * 3;
  g.save(); g.translate(c.x, f); g.scale(c.dir * 1.15, 1.15);
  g.strokeStyle = '#0c0916'; g.lineWidth = 2.6; g.lineCap = 'round'; g.beginPath(); g.moveTo(-9, -8); g.quadraticCurveTo(-17, -10, -15, -19 + run * 0.6); g.stroke(); g.lineCap = 'butt';
  for (const [x, k] of [[-7, 1], [-3, -1], [5, 1], [8, -1]]) line(g, x, -6, x + run * k * 0.8, 0, '#0c0916', 2.4);
  box(g, -10, -12, 20, 7.5, '#0c0916', 3.6); disc(g, 11, -13, 5, '#0c0916');
  g.fillStyle = '#0c0916'; g.beginPath(); g.moveTo(7, -15); g.lineTo(8, -21); g.lineTo(11, -17); g.lineTo(14, -21); g.lineTo(15.4, -14); g.fill();
  disc(g, 13, -13.6, 1.2, C.bulb); box(g, 6, -10.4, 3, 4.6, C.rose, 1);
  g.restore();
}

/** What has fallen, what was served, and what is said about it. */
function after(g, s, view) {
  const l = s.last, age = l ? s.t - l.t : 999, f = CAFE.floor;
  const shelfX = s.shelfAt < 0 ? 22 : 298;
  s.shelf.forEach((p, i) => saucer(g, shelfX, 176 - i * CAFE.high, p.kind, 0, view.big));
  if (!l) return;
  if (l.what === 'pile' && age < 60) s.fell.forEach((p, i) => {
    const land = Math.sqrt((i + 1) * CAFE.high + 40) * 3.2, t = Math.min(age, land), x = l.x + l.side * (8 + t * (0.4 + i * 0.13)), y = Math.min(f, CAFE.tray - i * CAFE.high + t * t * 0.1);
    if (age < land) saucer(g, x, y, p.kind, l.side * age * 0.06 * (1 + i % 3), view.big);
    else for (let k = 0; k < 3; k++) box(g, x + (k - 1) * (4 + (age - land) * 0.5), f - 3 - Math.max(0, 6 - Math.abs(age - land - 6)), 4, 3, GLASS[p.kind][k % 2]);
  });
  if (age > 80) return;
  const say = { served: [`+${l.points}`, C.hot, 26], feast: ['A FEAST', C.bulb, 40], pile: ['ALL OF THEM', C.rose, 28], floor: ['TOO MANY ON THE FLOOR', C.rose, 24], cat: ['MIND THE CAT', C.rose, 22], where: ['CARRY IT TO A COUNTER', C.sky, 20] }[l.what];
  if (!say || (!view.big && say[2] < 26)) return;
  const near = l.what === 'served', x = near ? (l.side < 0 ? 58 : 262) : 160, y = near ? Math.max(60, 158 - l.n * 5) - (view.calm ? 0 : Math.min(10, age * 0.5)) : 84;
  words(g, say[0], x, y, say[2], say[1]);
  if (near && view.big) words(g, `${l.n} HIGH`, x, y + 18, 17, C.bulb);
  if (l.what === 'feast') words(g, `SIXTEEN SAUCERS  +${l.points}`, 160, 112, 20, C.hot);
}
function words(g, what, x, y, size, color) {
  g.font = `400 ${size}px VT323`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round'; g.lineWidth = 5; g.strokeStyle = '#120b1a';
  g.strokeText(what, x, y); text(g, what, x, y, { size, color, align: 'center' });
}

/** A spirit level for the pile, and five saucers of which some are broken. */
function below(g, s) {
  box(g, 118, 222, 84, 13, '#120b1a', 6); box(g, 120, 224, 80, 9, Math.abs(s.risk) > 0.72 ? '#7a2440' : '#1f5f5c', 4.5);
  for (const x of [148, 172]) box(g, x, 224, 1.4, 9, '#120b1a');
  disc(g, 160 + Math.max(-1, Math.min(1, s.risk)) * 34, 228.5, 4.2, C.hot);
  for (let i = 0; i < CAFE.broken; i++) {
    const x = 60 + i * 11, gone = i < s.broken;
    box(g, x, 226, 9, 2.4, gone ? C.rose : C.paper, 1); box(g, x + 2.5, 228.4, 4, 2, gone ? C.rose : C.ash);
    if (gone) line(g, x + 1, 232, x + 8, 222, '#120b1a', 2);
  }
  text(g, `BEST ${s.best}`, 262, 229, { size: 16, color: C.paper, align: 'right' });
}

export function draw(g, s, view) {
  const hour = Math.min(s.level, SKIES.length - 1);
  still(g, view, `room${hour}`, room(hour));
  curtains(g, s, view);
  falling(g, s, view);
  after(g, s, view);
  cat(g, s, view);
  waiter(g, s, view);
  pile(g, s, view);
  if (view.big) below(g, s);
  const n = s.pile.length;
  if (n > 2 && (s.x < CAFE.left + 30 || s.x > CAFE.right - 30)) { const x = s.x < 160 ? 24 : 296, y = 168 - s.shelf.length * (s.shelfAt < 0 === s.x < 160 ? CAFE.high : 0); g.fillStyle = C.teal; g.beginPath(); g.moveTo(x - 7, y - 9); g.lineTo(x + 7, y - 9); g.lineTo(x, y); g.fill(); }       // here
  const news = newsOf(s.level);
  if (view.big && news && s.t % CAFE.hour < 130 && !(s.last && s.t - s.last.t < 80)) words(g, news, 160, 62, 22, C.bulb);
  box(g, 0, 0, 320, 26, '#0d1020');
  const gold = s.pile.reduce((sum, p) => sum + (p.kind === 'gold' ? 1 : 0), 0);
  head(g, { score: s.score, right: n ? `+${worth(n, gold)}` : '', lamps: s.lamps, of: CAFE.lamps });
}
