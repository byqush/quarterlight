// How HOP THE GAP looks and sounds: a round neon sign on a roof whose bulbs are dark, and the spark that lights them. Owner: W16.2. Pattern: tram.js.
import { C, box, disc, glow, head, line, still, text } from '../paint.js';
import { RINGS, middle, newsOf, nextRing, turn } from '../../shared/games/rings.js';

export const SOUNDS = {
  hop: { notes: [[420, 30], [760, 50]], wave: 'triangle', slide: true, volume: 0.4 },
  land: { notes: [[190, 28]], wave: 'triangle', volume: 0.22 },
  close: { notes: [[620, 35], [1240, 110]], slide: true, volume: 0.5, by: times => 1 + (times - 1) * 0.09 },
  bulb: { notes: [[523, 40], [784, 60]], wave: 'triangle', volume: 0.45, by: n => 1 + Math.min(n, 18) * 0.045 },
  fall: { notes: [[330, 60], [92, 260]], wave: 'sawtooth', slide: true, noise: 1400, volume: 0.42 },
  go: { notes: [[660, 50]], volume: 0.25 },
  faster: { notes: [[330, 50], [392, 50], [466, 70]], volume: 0.3 },
  round: { notes: [[523, 70], [659, 70], [784, 70], [1047, 220]], volume: 0.5 },
  end: { notes: [[392, 140], [311, 140], [233, 360]], wave: 'triangle', volume: 0.5 },
};

const X = 160, Y = 133, R = [94, 68, 42], PLATE = '#191630';
const TUBES = [[C.teal, '#1d6f70'], [C.sky, '#2c568f'], [C.ember, '#8a4330'], ['#c58cff', '#5b3f8c']];       // the colour of the tube and of its unlit part, another every other round
const FULL = Math.PI * 2;

/** An angle of the game as an angle of the canvas: 0 is at the top. */
const angle = (s, a) => s.dir * a * FULL - Math.PI / 2;
const arc = (g, s, r, a, b, color, width) => { g.strokeStyle = color; g.lineWidth = width; g.beginPath(); g.arc(X, Y, r, angle(s, a), angle(s, b), s.dir < 0); g.stroke(); };

function roof(g) {
  const sky = g.createLinearGradient(0, 0, 0, 240);
  for (const [at, color] of [[0, '#0b0e26'], [0.55, '#33204f'], [0.86, '#8f3d49'], [1, '#e07a4c']]) sky.addColorStop(at, color);
  g.fillStyle = sky; g.fillRect(0, 0, 320, 240);
  for (let i = 0; i < 26; i++) disc(g, (i * 73 + 11) % 320, 32 + (i * 47) % 90, i % 5 ? 0.6 : 1, '#f5ecdd88');
  const houses = [[-4, 150, 34], [28, 176, 30], [56, 190, 26], [238, 186, 24], [260, 164, 30], [288, 178, 36]];
  for (const [x, y, w] of houses) {
    box(g, x, y, w, 240 - y, '#1a1431');
    for (let k = 0; k < 9; k++) if ((x * 7 + k * 5 + 40) % 4 < 2) box(g, x + 6 + (k % 3) * 8, y + 8 + Math.floor(k / 3) * 12, 4, 6, '#d58a4a');
  }
  for (const x of [296, 308]) line(g, x, 160, x, 178, '#1a1431', 2);                     // a water tank on the roof to the right
  box(g, 291, 140, 22, 22, '#1a1431', 2); g.fillStyle = '#1a1431'; g.beginPath(); g.moveTo(288, 141); g.lineTo(302, 130); g.lineTo(316, 141); g.fill();
  for (const [a, b] of [[96, 66], [120, 108], [200, 212], [224, 254]]) line(g, a, 176, b, 240, '#0f0c1f', 5);
  box(g, 40, 232, 240, 8, '#0f0c1f');
  disc(g, X, Y, 105, '#3c3158'); disc(g, X, Y, 102.5, PLATE);
  const shine = g.createRadialGradient(X, Y - 40, 10, X, Y, 104);
  shine.addColorStop(0, '#2a2148'); shine.addColorStop(1, '#2a214800');
  g.fillStyle = shine; g.beginPath(); g.arc(X, Y, 102, 0, FULL); g.fill();
}

/** The picture in the middle of the sign, another one every round. Lines only: a bent tube. */
const PICTURES = [
  g => { g.moveTo(-13, -5); g.lineTo(-9, 12); g.lineTo(7, 12); g.lineTo(11, -5); g.closePath(); g.moveTo(10, 0); g.arc(12, 3, 5, -1.7, 1.9); g.moveTo(-5, -10); g.quadraticCurveTo(-9, -14, -5, -18); g.moveTo(3, -10); g.quadraticCurveTo(-1, -14, 3, -18); },
  g => { g.arc(0, 0, 16, 0.9, 5.4); g.moveTo(10.2, -12.4); g.arc(7, 0, 12.6, -1.31, 1.18, true); },
  g => { g.moveTo(-16, 0); g.quadraticCurveTo(-3, -14, 9, 0); g.lineTo(17, -8); g.lineTo(17, 8); g.lineTo(9, 0); g.quadraticCurveTo(-3, 14, -16, 0); g.moveTo(-7, -2); g.arc(-8, -2, 1.2, 0, FULL); },
  g => { g.moveTo(-17, 9); g.lineTo(17, 9); g.moveTo(-10, 9); g.lineTo(-9, -12); g.lineTo(9, -12); g.lineTo(10, 9); g.moveTo(-10, 3); g.lineTo(10, 3); },
  g => { for (let i = 0; i <= 10; i++) { const r = i % 2 ? 7 : 17, a = i * Math.PI / 5 - Math.PI / 2; if (i) g.lineTo(Math.cos(a) * r, Math.sin(a) * r); else g.moveTo(Math.cos(a) * r, Math.sin(a) * r); } },
  g => { g.moveTo(0, 14); g.bezierCurveTo(-26, -4, -10, -20, 0, -7); g.bezierCurveTo(10, -20, 26, -4, 0, 14); },
];
function picture(g, n, scale, lit, color, dark) {
  g.save(); g.translate(X, Y); g.scale(scale, scale);
  g.lineJoin = g.lineCap = 'round';
  g.beginPath(); PICTURES[n % PICTURES.length](g);
  g.strokeStyle = dark; g.lineWidth = 2.6; g.stroke();
  g.globalAlpha = lit; g.strokeStyle = color; g.stroke();
  g.lineWidth = 0.9; g.strokeStyle = C.hot; g.stroke();
  g.restore(); g.globalAlpha = 1;
}

function rings(g, s, view, [tube, dim]) {
  for (let i = 0; i < s.rings; i++) {
    g.strokeStyle = dim; g.lineWidth = 6; g.beginPath(); g.arc(X, Y, R[i], 0, FULL); g.stroke();
    g.strokeStyle = tube; g.lineWidth = i === s.ring ? 2.6 : 1.4; g.beginPath(); g.arc(X, Y, R[i], 0, FULL); g.stroke();
  }
  for (const p of s.gaps) {
    const m = middle(p, s.time), r = R[p.ring], ends = p.paid ? '#a3415f' : C.rose, d = turn(m - p.half - s.a), near = p.ring === s.ring && d < 0.2 && s.wait === 0;
    arc(g, s, r, m - p.half, m + p.half, PLATE, 9);
    if (p.swing) arc(g, s, r, p.at - p.half - p.swing, p.at + p.half + p.swing, `${C.rose}55`, 1);       // so far it moves
    for (const e of [m - p.half, m + p.half]) {
      const a = angle(s, e), x = X + Math.cos(a) * r, y = Y + Math.sin(a) * r;
      if (near) glow(g, x, y, view.calm ? 13 : 11 + (1 - d / 0.2) * 7, C.rose, 0.9);
      disc(g, x, y, view.big ? 3.4 : 4.2, ends);
    }
  }
}

function bulbs(g, s, view, party) {
  const pop = view.fx.n === s.n ? view.fx.pop : (view.fx.n = s.n, view.fx.pop = {});
  s.bulbs.forEach((b, i) => {
    const a = angle(s, b.at), x = X + Math.cos(a) * R[b.ring], y = Y + Math.sin(a) * R[b.ring];
    if (b.lit && pop[i] === undefined) pop[i] = s.t;
    const lit = party ? !view.flashes || (i + Math.floor(s.t / 8)) % 3 !== 0 : b.lit;
    if (lit) { const fresh = Math.max(0, 1 - (s.t - (pop[i] ?? 0)) / 24); glow(g, x, y, 14 + fresh * 14, C.bulb, 0.85); disc(g, x, y, 4.6, C.bulb); disc(g, x, y, 2.4, C.hot); } else { disc(g, x, y, 5, '#0b0918'); disc(g, x, y, 3.8, '#6d5f86'); disc(g, x - 1, y - 1, 1.2, '#b9adc9'); }
  });
}

function spark(g, s, view) {
  const up = s.air / RINGS.air, r = R[s.ring] + (R[s.from] - R[s.ring]) * (s.air > 0 ? up : 0), high = s.air > 0 ? up * (1 - up) * 4 : 0;
  if (s.wait === 0) for (let i = 4; i > 0; i--) { g.globalAlpha = 0.5 - i * 0.1; arc(g, s, r, s.a - i * 0.014, s.a - (i - 1) * 0.014, C.hot, 6 - i); g.globalAlpha = 1; }
  const a = angle(s, s.a), x = X + Math.cos(a) * r, y = Y + Math.sin(a) * r;
  if (s.wait > 20 && view.flashes && s.last?.what === 'fall' && Math.floor(s.t / 15) % 2) return;       // after a fall it blinks until it runs again
  glow(g, x, y, 22 + high * 8, C.hot, 0.95);
  disc(g, x, y, 4.6 + high * 2.4, '#fff');
  if (!view.big || s.air > 0) return;                                              // where the next hop goes
  const to = R[nextRing(s, s.ring, s.way)] > r ? 1 : -1, c = Math.cos(a) * to, d = Math.sin(a) * to, px = x + c * 12, py = y + d * 12;
  g.fillStyle = C.hot; g.beginPath(); g.moveTo(px + c * 4, py + d * 4); g.lineTo(px - d * 3.6, py + c * 3.6); g.lineTo(px + d * 3.6, py - c * 3.6); g.fill();
}

/** Where the spark went out: it drips down from the sign. */
function drops(g, s, view) {
  const age = s.last?.what === 'fall' ? s.t - s.last.t : 999;
  if (age > 45) { view.fx.at = s.wait > 0 ? view.fx.at : { a: angle(s, s.a), r: R[s.ring] }; return; }
  const at = view.fx.at;
  if (!at) return;
  const x = X + Math.cos(at.a) * at.r, y = Y + Math.sin(at.a) * at.r;
  glow(g, x, y, 30 - age * 0.5, C.rose, Math.max(0, 0.9 - age / 45));
  for (let i = 0; i < 9; i++) disc(g, x + (i - 4) * age * 0.35, y + age * age * 0.045 - (i % 3) * age * 0.5, Math.max(0.2, 2.2 - age * 0.04), i % 2 ? C.rose : C.hot);
}

export function draw(g, s, view) {
  still(g, view, 'roof', roof);
  const last = s.last, age = last ? s.t - last.t : 999, party = last?.what === 'round' && age < 34 && s.wait > 0;
  const tube = TUBES[Math.floor((party ? s.n - 1 : s.n) / 2) % TUBES.length], done = s.bulbs.length ? 1 - s.left / s.bulbs.length : 0;
  picture(g, party ? s.n - 1 : s.n, s.rings === 3 ? 1.35 : 2.2, party ? 1 : done * 0.75, tube[0], '#352b52');
  rings(g, s, view, tube);
  bulbs(g, s, view, party);
  if (!party) spark(g, s, view);
  drops(g, s, view);

  if (s.wait > 0 && s.n > 0 && last?.what !== 'fall') {                                       // between two rounds
    const news = newsOf(s.n);
    box(g, 0, 108, 320, 50, '#0d1020e8'); box(g, 0, 108, 320, 1.5, tube[0]); box(g, 0, 156.5, 320, 1.5, tube[0]);
    text(g, party ? 'THE SIGN IS LIT' : `ROUND ${s.n + 1}`, X, news || party ? 124 : 133, { size: 30, color: party ? C.bulb : C.paper, align: 'center' });
    if (party) text(g, `+${last.points}`, X, 146, { size: 20, color: C.hot, align: 'center' }); else if (news) text(g, news, X, 146, { size: 18, color: tube[0], align: 'center' });
  } else if (view.big && last && age < 60) {
    if (last.what === 'close') { text(g, last.times > 1 ? `CLOSE  ${last.times}x` : 'CLOSE', 8, 208, { size: 20, color: C.bulb }); text(g, `+${last.points}`, 8, 226, { size: 20 }); }
    if (last.what === 'fall') text(g, 'THE GAP', 8, 226, { size: 20, color: C.rose });
  }
  if (view.big && s.laps >= RINGS.calmLaps - 1 && s.wait === 0) text(g, 'IMPATIENT', 312, 226, { size: 18, color: C.rose, align: 'right' });
  box(g, 0, 0, 320, 27, '#0d1020cc');
  head(g, { score: s.score, right: `ROUND ${s.n + 1}`, lamps: s.lamps, of: RINGS.lamps });
}
