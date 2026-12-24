// How THE ONLY COIN looks and sounds: a brick yard at dusk, a person with an orange cap, and parking meters that come in through four gates. Owner: W16.2. Pattern: tram.js.
import { C, box, disc, glow, head, line, still, text } from '../paint.js';
import { COIN, GATES, YARD, fly, newsOf, yardOf } from '../../shared/games/coin.js';

const higher = n => 1 + (Math.min(n, 8) - 1) * 0.08;
export const SOUNDS = {
  throw: { notes: [[520, 25], [940, 45]], slide: true, volume: 0.4 },
  wall: { notes: [[1180, 26]], wave: 'triangle', volume: 0.42, by: higher },
  iron: { notes: [[310, 30], [240, 70]], noise: 3200, volume: 0.4 },
  lie: { notes: [[1400, 30], [1180, 30], [1400, 50]], wave: 'triangle', volume: 0.25 },
  call: { notes: [[300, 60], [620, 80]], wave: 'triangle', slide: true, volume: 0.35 },
  catch: { notes: [[1320, 35], [1760, 60]], wave: 'triangle', volume: 0.42 },
  hit: { notes: [[440, 40], [660, 40], [990, 90]], noise: 1800, volume: 0.45, by: higher },
  taken: { notes: [[620, 70], [494, 70], [392, 130]], volume: 0.4 },
  tug: { notes: [[260, 30], [330, 40]], wave: 'sawtooth', volume: 0.25 },
  mine: { notes: [[523, 50], [784, 50], [1175, 120]], volume: 0.45 },
  aim: { notes: [[880, 60], [880, 60], [880, 60]], volume: 0.32 },
  dash: { notes: [[160, 60], [420, 140]], wave: 'sawtooth', slide: true, volume: 0.32 },
  hurt: { notes: [[300, 60], [110, 240]], wave: 'sawtooth', slide: true, noise: 700, volume: 0.45 },
  lamp: { notes: [[880, 70], [1175, 70], [1568, 160]], wave: 'triangle', volume: 0.5 },
  wave: { notes: [[523, 70], [659, 70], [784, 160]], volume: 0.45 },
  end: { notes: [[392, 140], [311, 140], [233, 360]], wave: 'triangle', volume: 0.5 },
};

const FULL = Math.PI * 2, GREY = '#a7a2b4', DARK = '#5a5570', SHADE = '#0b091866';
const rnd = i => { const v = Math.sin(i * 91.7) * 43758.5453; return v - Math.floor(v); };

function bricks(g, x, y, w, h, base, joint) {
  box(g, x, y, w, h, base);
  g.fillStyle = joint;
  for (let r = 0; r * 6 < h; r++) { g.fillRect(x, y + r * 6 + 5, w, 1); for (let c = r % 2 ? 6 : 12; c < w; c += 12) g.fillRect(x + c, y + r * 6, 1, 5); }
}

/** The yard with its walls; painted once for every arrangement. */
const FLOORS = [['#2b2343', '#342b50', '#272040'], ['#1b3140', '#213b4b', '#18293a'], ['#3d2430', '#492c38', '#36202c'], ['#232a4e', '#2b335c', '#1f2546']];
const yard = (walls, [floor, light, dark]) => g => {
  box(g, 0, 0, 320, 240, '#120f22');
  const { x0, y0, x1, y1 } = YARD;
  bricks(g, 0, 26, 320, 214, '#5b2f3a', '#3d1f2c');
  box(g, x0 - 2, y0 - 2, x1 - x0 + 4, y1 - y0 + 4, '#1a1229');
  box(g, x0, y0, x1 - x0, y1 - y0, floor);
  g.save(); g.beginPath(); g.rect(x0, y0, x1 - x0, y1 - y0); g.clip();
  for (let i = 0; i < 19; i++) for (let k = 0; k < 13; k++) if (rnd(i * 31 + k) > 0.45) box(g, x0 + i * 16 + 1, y0 + k * 16 + 1, 14, 14, rnd(i + k * 17) > 0.5 ? light : dark, 2);
  g.restore();
  for (const [x, y, r, color] of [[60, 70, 90, C.ember], [262, 196, 100, C.bulb], [250, 62, 60, C.rose]]) glow(g, x, y, r, color, 0.26);
  for (const [x, y, fx] of GATES) {                                                  // the four gates
    if (fx) { box(g, x - (fx > 0 ? 12 : 0), y - 16, 12, 32, '#0b0918'); box(g, x - (fx > 0 ? 12 : -2), y - 18, 10, 3, C.ash); box(g, x - (fx > 0 ? 12 : -2), y + 15, 10, 3, C.ash); }
    else { const top = y < 100; box(g, x - 16, top ? y - 12 : y, 32, 12, '#0b0918'); box(g, x - 18, top ? y - 10 : y + 1, 3, 9, C.ash); box(g, x + 15, top ? y - 10 : y + 1, 3, 9, C.ash); }
  }
  for (const w of walls) {
    if (w.length === 3) { disc(g, w[0] + 3, w[1] + 4, w[2] + 1, SHADE); disc(g, w[0], w[1], w[2], '#146a69'); disc(g, w[0], w[1], w[2] - 2, C.teal); disc(g, w[0], w[1], w[2] - 5, '#146a69'); disc(g, w[0] - 2, w[1] - 3, 2, '#d8fff8'); continue; }
    box(g, w[0] + 3, w[1] + 5, w[2], w[3], SHADE); bricks(g, w[0], w[1], w[2], w[3], '#a4503f', '#743330'); box(g, w[0], w[1], w[2], 2.5, '#e08a5f');
  }
};

function gate(g, s, view) {
  if (!s.queue.length || s.rest > 0 || s.next > COIN.warn) return;
  const [x, y, fx, fy] = GATES[s.gate], on = !view.flashes || Math.floor(s.t / 12) % 2 === 0;
  glow(g, x - fx * 5, y - fy * 5, on ? 30 : 18, C.rose, 0.9);
  g.fillStyle = C.rose; g.beginPath(); g.moveTo(x + fx * 9, y + fy * 9); g.lineTo(x - fy * 6 + fx, y - fx * 6 + fy); g.lineTo(x + fy * 6 + fx, y + fx * 6 + fy); g.fill();
}

const flight = { x: 0, y: 0, dx: 0, dy: 0, v: 0 };
/** Where the coin would go: dots, as far as the second wall. */
function aim(g, s, walls) {
  const p = flight;
  p.x = s.x; p.y = s.y; p.dx = s.fx; p.dy = s.fy; p.v = COIN.speed;
  let met = 0;
  for (let i = 1; i < 34 && met < 2; i++) { const n = fly(walls, p); met += n; if (n) disc(g, p.x, p.y, 2.6, C.bulb); else if (i % 3 === 0) { g.globalAlpha = 0.75 - i * 0.017; disc(g, p.x, p.y, 1.5, C.bulb); g.globalAlpha = 1; } }
}

function person(g, s, view) {
  if (s.safe > 0 && view.flashes && Math.floor(s.t / 8) % 2) g.globalAlpha = 0.45;
  const { x, y } = s, step = Math.sin(s.walk * 0.42) * 2;
  g.save(); g.translate(x, y + 6); g.scale(1.25, 1.25); g.translate(-x, -y - 6);
  if (s.fy < 0) held(g, s);
  g.fillStyle = SHADE; g.beginPath(); g.ellipse(x, y + 6, 8, 3.4, 0, 0, FULL); g.fill();
  box(g, x - 4.6, y + 1 + Math.max(0, step), 3.6, 5.5, '#141026', 1.4); box(g, x + 1, y + 1 + Math.max(0, -step), 3.6, 5.5, '#141026', 1.4);
  box(g, x - 6, y - 8, 12, 11, C.sky, 3.5);
  box(g, x - 6, y - 3, 12, 2, C.paper);
  disc(g, x, y - 12, 5.4, '#e9b48c');
  g.fillStyle = C.ember; g.beginPath(); g.arc(x, y - 13, 6, Math.PI, 0); g.fill();
  box(g, x - 6 + s.fx * 3.5, y - 14 + Math.max(0, s.fy) * 1.6, 12, 2.6, '#c9501f', 1.2);
  if (s.fy >= 0) held(g, s);
  g.restore(); g.globalAlpha = 1;
}
function held(g, s) {
  if (s.coin.on !== 'hand') return;
  const x = s.x + s.fx * 10 + (s.fx ? 0 : 7), y = s.y - 4 + s.fy * (s.fy < 0 ? 11 : 7);
  glow(g, x, y, 11, C.bulb, 0.8); disc(g, x, y, 3.6, C.bulb); disc(g, x, y, 1.7, C.hot);
}

function face(g, x, y, r, kind, mood) {
  disc(g, x, y, r + 1.4, '#2a2638'); disc(g, x, y, r, kind === 'clock' ? '#d8433f' : GREY);
  box(g, x - r * 0.66, y - r * 0.5, r * 1.32, r * 0.72, kind === 'clock' ? '#3a0d18' : '#e9e4f2', 1);
  if (kind === 'clock') { box(g, x - 2.6, y - r * 0.32, 5.2, 1.6, C.bulb); return; }
  const eye = mood === 'has' ? 0.8 : 0;
  disc(g, x - 1.8, y - r * 0.12, 1, '#17142a'); disc(g, x + 1.8, y - r * 0.12, 1, '#17142a');
  box(g, x - 1.8, y + r * 0.45 - eye, 3.6, 1.1, DARK);
}

function meter(g, s, m, view) {
  const shake = m.mood === 'aim' && !view.calm ? Math.sin(s.t * 1.9) * 1.4 : 0, x = m.x + shake, y = m.y, hop = m.stun > 0 || m.mood === 'aim' ? 0 : Math.abs(Math.sin(s.t * 0.16 + m.side + m.x * 0.05)) * 2.4;
  if (m.mood === 'aim') { g.globalAlpha = 0.5; line(g, m.x, m.y + 3, m.x + m.fx * 112, m.y + 3 + m.fy * 112, C.rose, 7); g.globalAlpha = 1; }
  g.fillStyle = SHADE; g.beginPath(); g.ellipse(x, y + 6, 7, 3, 0, 0, FULL); g.fill();
  g.save(); g.translate(x, y + 6); g.scale(1.25, 1.25); g.translate(-x, -y - 6);
  const top = y - hop, lean = m.stun > 0 ? 3 : 0;
  box(g, x - 4.5, top + 3, 9, 3.4, '#3b364c', 1.4);
  line(g, x, top + 4, x + lean, top - 6, DARK, 3.6);
  if (m.kind === 'twin' && m.heads === 2) { line(g, x - 6, top - 7, x + 6, top - 7, DARK, 2.6); face(g, x - 6, top - 12, 5.4, m.kind); face(g, x + 6, top - 12, 5.4, m.kind); }
  else face(g, x + lean, top - 11, 7, m.kind, m.has ? 'has' : '');
  if (m.kind === 'bag') { box(g, x - 7, top - 13.5, 14, 4, '#1b1530', 1); disc(g, x - 2.4, top - 11.6, 1.1, C.hot); disc(g, x + 2.4, top - 11.6, 1.1, C.hot); disc(g, x + 6 - m.fx * 4, top, 5.4, '#7c5a3a'); box(g, x + 4 - m.fx * 4, top - 7, 4, 2.4, C.bulb); if (m.has) { glow(g, x + 6 - m.fx * 4, top, 16, C.bulb, 0.95); disc(g, x + 6 - m.fx * 4, top, 2.8, C.bulb); } }
  if (m.kind === 'plate') {                                                          // the iron, on the side it looks to
    const a = Math.atan2(m.fy, m.fx), px = x, py = top - 4;
    g.lineCap = 'round';
    g.strokeStyle = '#20304f'; g.lineWidth = 7; g.beginPath(); g.arc(px, py, 11, a - 0.85, a + 0.85); g.stroke();
    g.strokeStyle = C.sky; g.lineWidth = 3.6; g.beginPath(); g.arc(px, py, 11, a - 0.8, a + 0.8); g.stroke();
    g.lineCap = 'butt';
  }
  if (m.stun > 0 && m.stun <= 50 && view.big) for (let i = 0; i < 3; i++) { const a = s.t * 0.12 + i * 2.1; disc(g, x + lean + Math.cos(a) * 9, top - 19 + Math.sin(a) * 2.6, 1.3, C.bulb); }
  g.restore();
}

function coin(g, s, view) {
  const c = s.coin, trail = (view.fx.trail ??= []);
  if (c.on === 'fly' || c.on === 'back') { if (view.fx.at !== s.t) { view.fx.at = s.t; trail.push(c.x, c.y); if (trail.length > 20) trail.splice(0, 2); } } else trail.length = 0;
  for (let i = 0; i + 3 < trail.length; i += 2) { g.globalAlpha = i / 34; line(g, trail[i], trail[i + 1], trail[i + 2], trail[i + 3], c.on === 'back' ? C.teal : C.bulb, 2 + i * 0.25); }
  g.globalAlpha = 1;
  if (c.on === 'hand' || c.on === 'taken') return;
  const lies = c.on === 'lie', turn = lies ? 1 : Math.abs(Math.cos(s.t * 0.5));
  if (lies) { g.strokeStyle = C.bulb; g.lineWidth = 1.2; g.globalAlpha = 0.7; g.beginPath(); g.arc(c.x, c.y, view.calm ? 10 : 8 + (s.t % 45) / 5, 0, FULL); g.stroke(); g.globalAlpha = 1; }
  glow(g, c.x, c.y, 20, c.on === 'back' ? C.teal : C.bulb, 0.9);
  g.fillStyle = '#a8701d'; g.beginPath(); g.ellipse(c.x, c.y, 1.2 + 4.2 * turn, 5.4, 0, 0, FULL); g.fill();
  g.fillStyle = C.bulb; g.beginPath(); g.ellipse(c.x, c.y, 0.8 + 3.2 * turn, 4.4, 0, 0, FULL); g.fill();
}

/** Pieces of a meter that was hit, and the words beside it. */
function words(g, s, view) {
  const l = s.last;
  if (!l || l.what === 'wave') return;
  const age = s.t - l.t;
  if (age > 52) return;
  if (l.what === 'hit') for (let i = 0; i < 10; i++) { const a = i * 0.628 + l.x, d = age * (1 + rnd(i) * 1.6); if (age < 26) box(g, l.x + Math.cos(a) * d - 1.5, l.y - 6 + Math.sin(a) * d * 0.8 + age * age * 0.03, 3, 3, i % 3 ? GREY : C.bulb); }
  if (l.what === 'hurt' || l.what === 'gone') glow(g, l.x, l.y, 60 - age, C.rose, Math.max(0, 0.9 - age / 40));
  if (!view.big && l.what !== 'hit') return;
  const x = Math.min(262, Math.max(58, l.x)), y = Math.max(50, l.y - 28 - (view.calm ? 0 : Math.min(12, age * 0.5)));
  const [what, color] = { hit: [`+${l.points}`, C.hot], hurt: ['PAID ONE', C.rose], gone: ['IT GOT AWAY', C.rose], taken: ['CALL IT BACK!', C.rose], mine: ['MINE  +150', C.teal] }[l.what];
  g.strokeStyle = '#0b0918'; g.lineWidth = 4; g.lineJoin = 'round'; g.font = '400 20px VT323'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.strokeText(what, x, y); text(g, what, x, y, { size: 20, color, align: 'center' });
  if (view.big && l.what === 'hit' && l.times > 1) { const how = l.met ? `${l.met} ${l.met > 1 ? 'WALLS' : 'WALL'}  ${l.times}x` : `${l.times} IN ONE GO`; g.font = '400 16px VT323'; g.strokeText(how, x, y - 15); text(g, how, x, y - 15, { size: 16, color: C.bulb, align: 'center' }); }
}

const order = [];
export function draw(g, s, view) {
  const walls = yardOf(s.wave), l = s.last;
  still(g, view, `yard${walls.length}${walls[0].join('')}`, yard(walls, FLOORS[Math.floor((s.wave - 1) / 3) % FLOORS.length]));
  gate(g, s, view);
  if (view.big && s.coin.on === 'hand') aim(g, s, walls);
  order.length = 0;
  order.push(s, ...s.meters);
  order.sort((a, b) => a.y - b.y);                                                   // whoever stands further down stands in front
  for (const m of order) if (m === s) person(g, s, view); else meter(g, s, m, view);
  coin(g, s, view);
  words(g, s, view);

  if (s.rest > 0 && s.wave > 1) {
    const news = newsOf(s.wave), won = l?.what === 'wave' && s.t - l.t < 40;
    box(g, 0, 58, 320, 50, '#0d1020ee'); box(g, 0, 58, 320, 1.5, C.ember); box(g, 0, 106.5, 320, 1.5, C.ember);
    text(g, won ? 'THE YARD IS YOURS' : `WAVE ${s.wave}`, 160, won || news ? 74 : 83, { size: 30, color: won ? C.bulb : C.paper, align: 'center' });
    if (won) text(g, `+${l.points}`, 160, 96, { size: 20, color: C.hot, align: 'center' });
    else if (news) text(g, news[1], 160, 96, { size: 18, color: C.ember, align: 'center' });
    if (news && !won) for (const x of [34, 286]) meter(g, s, { kind: news[0], x, y: 94, fx: x < 160 ? 1 : -1, fy: 0, side: 1, heads: 2, stun: 0, mood: '', has: false }, view);
  }
  box(g, 0, 0, 320, 26, '#0d1020');
  head(g, { score: s.score, right: `WAVE ${s.wave}`, lamps: s.lamps, of: COIN.lamps });
}
