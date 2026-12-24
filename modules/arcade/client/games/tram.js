// How LAST TRAM looks and sounds. Owner: L16. The pattern for the other games: the city is a still picture, everything that moves is a few plain shapes.
import { C, box, disc, glow, head, line, still, text } from '../paint.js';
import { TRAM } from '../../shared/games/tram.js';

export const SOUNDS = {
  power: { notes: [[70, 60], [105, 90]], wave: 'sawtooth', slide: true, volume: 0.22 },
  brake: { noise: 2600, ms: 160, volume: 0.2 },
  bell: { notes: [[1320, 60], [1320, 110]], wave: 'triangle', volume: 0.4 },
  exact: { notes: [[660, 60], [880, 60], [1320, 140]], volume: 0.5, by: (points, times) => 1 + (times - 1) * 0.06 },
  good: { notes: [[660, 60], [880, 110]], volume: 0.45 },
  fair: { notes: [[523, 90]], volume: 0.4 },
  far: { notes: [[330, 110]], volume: 0.4 },
  miss: { notes: [[220, 120], [147, 220]], wave: 'sawtooth', volume: 0.4 },
  lamp: { notes: [[880, 70], [1175, 70], [1568, 160]], wave: 'triangle', volume: 0.5 },
  end: { notes: [[392, 140], [311, 140], [233, 360]], wave: 'triangle', volume: 0.5 },
};

const PX = 6;                          // units per metre
const DOOR = 112;                      // where the door of the tram stands on the glass
const RAIL = 186;
const AHEAD = 170;                     // metres shown on the strip at the bottom
const STREETS = ['GLASS STREET', 'LOWER RELAY', 'VELVET CORNER', 'THE OLD MINT', 'SEVEN BULBS', 'PIGEON STEPS', 'TIN ROOF LANE', 'HALF PAST', 'FUSE YARD', 'NORTH KETTLE', 'QUIET MARKET', 'LONG WINDOW', 'ORANGE DOOR', 'SPARE KEYS', 'LAST BAKERY', 'UNDER THE CLOCK'];
const WORDS = { exact: ['EXACT', C.bulb], good: ['GOOD', C.teal], fair: ['A LONG STEP', C.sky], far: ['MIND THE GAP', C.ash], miss: ['THEY WAVED', C.rose] };

const rnd = i => { const v = Math.sin(i * 127.1) * 43758.5453; return v - Math.floor(v); };

function sky(g) {
  const s = g.createLinearGradient(0, 0, 0, RAIL);
  for (const [at, color] of [[0, '#0d1030'], [0.5, '#3a2150'], [0.85, '#b4483f'], [1, '#ff9a5a']]) s.addColorStop(at, color);
  g.fillStyle = s; g.fillRect(0, 0, 320, RAIL);
}

/** One row of houses that slides by at its own pace. */
function houses(g, x, pace, base, wide, tall, wall, windows, seed) {
  const off = x * PX * pace, first = Math.floor(off / wide) - 1;
  for (let i = first; i < first + 320 / wide + 3; i++) {
    const h = tall * (0.45 + rnd(i + seed) * 0.55), left = Math.round(i * wide - off), w = wide - 3 * rnd(i * 3 + seed);
    box(g, left, base - h, w, h, wall);
    if (!windows) continue;
    for (let k = 0; k < 10; k++) if (rnd(i * 17 + k + seed) > 0.5) box(g, left + 5 + (k % 3) * (wide - 12) / 3, base - h + 7 + Math.floor(k / 3) * 12, 5, 6, windows);
  }
}

function stop(g, s, view) {
  const x = DOOR + (s.at - s.x) * PX;
  if (x < -120 || x > 440) return;
  const reach = TRAM.reach * PX;
  box(g, x - 46, RAIL - 5, 112, 5, '#4a4160');                                      // the platform and the bright field on it
  box(g, x - reach, RAIL - 5, reach * 2, 5, '#7b5a2e');
  box(g, x - PX, RAIL - 5, 2 * PX, 5, C.bulb);
  box(g, x + 22, RAIL - 50, 38, 3, C.teal); box(g, x + 26, RAIL - 47, 2, 42, '#2b6f6a'); box(g, x + 54, RAIL - 47, 2, 42, '#2b6f6a');
  if (s.doors === 0) for (let i = 0; i < 1 + s.name % 4; i++) { const px = x + 30 + i * 7, y = RAIL - 5; box(g, px, y - 15, 5, 15, ['#1b1730', '#2a2040'][i % 2], 2); disc(g, px + 2.5, y - 18, 2.8, '#1b1730'); }
  line(g, x, RAIL - 5, x, RAIL - 82, '#17142a', 3);
  glow(g, x, RAIL - 84, 30, C.bulb, 0.75);
  disc(g, x, RAIL - 84, 5, C.hot);
  const name = s.names?.[Math.max(0, s.doors > 0 || s.over ? s.n - 1 : s.n)] ?? STREETS[s.name % STREETS.length];
  if (view.big) text(g, name, x + 41, RAIL - 60, { size: 15, color: C.paper, align: 'center' });
}

function tram(g, s, view) {
  const open = s.doors > 0 ? Math.min(1, Math.min(s.doors, TRAM.doors - s.doors) / 10) : 0, y = RAIL - 7, left = DOOR - 74, sway = view.calm ? 0 : Math.sin(s.x * 0.9) * Math.min(1, s.v / 12) * 0.7;
  g.save();
  g.translate(0, sway);
  line(g, DOOR - 30, y - 47, DOOR - 14, y - 68, '#17142a', 2);
  box(g, left, y - 44, 104, 40, '#a5322f', 5);
  box(g, left, y - 22, 104, 4, C.bulb);
  box(g, left + 3, y - 47, 98, 5, '#6d2024', 2);
  for (let i = 0; i < 4; i++) if (i !== 3) box(g, left + 8 + i * 19, y - 38, 14, 13, '#ffdf9a', 2);
  box(g, DOOR + 12, y - 38, 14, 13, '#ffdf9a', 2);
  box(g, DOOR - 8, y - 39, 16, 34, '#3a1218');                                       // the doorway, and the two leaves in front of it
  if (open) box(g, DOOR - 8, y - 39, 16, 34, '#ffe9b8');
  box(g, DOOR - 8 - open * 6, y - 39, 8, 34, '#c4453c'); box(g, DOOR + open * 6, y - 39, 8, 34, '#c4453c');
  for (const x of [left + 18, left + 84]) { disc(g, x, y + 1, 6, '#17142a'); disc(g, x, y + 1, 2.4, C.ash); }
  glow(g, left + 104, y - 13, s.on ? 26 : 16, C.hot, s.on ? 0.9 : 0.5);
  if (!s.on && s.v > 1) { glow(g, left, y - 12, 14, C.rose, 0.9); if (view.flashes) for (let i = 0; i < 4; i++) disc(g, left + 18 - rnd(s.t + i) * 16, y + 6 - rnd(s.t * 3 + i) * 6, 1, C.bulb); }
  g.restore();
}

/** What lies ahead: the next lamp, the rain and the tram itself, so that nobody has to brake by chance. */
function strip(g, s) {
  box(g, 0, 208, 320, 32, C.ink);
  const x0 = 26, k = 280 / AHEAD, at = m => x0 + Math.min(AHEAD, Math.max(0, m - s.x)) * k;
  line(g, x0, 224, x0 + 280, 224, '#4a4160', 2);
  if (s.wet && s.wet[1] > s.x) line(g, at(s.wet[0]), 224, at(s.wet[1]), 224, C.sky, 5);
  const lamp = at(s.at);
  glow(g, lamp, 224, 10, C.bulb); disc(g, lamp, 224, 3.5, C.hot);
  box(g, x0 - 9, 219, 14, 10, '#c4453c', 2);
  text(g, `${Math.max(0, Math.ceil(s.at - s.x))} m`, Math.min(298, lamp + 9), 215, { size: 15, color: C.bulb, align: lamp > 260 ? 'right' : 'left' });
}

export function draw(g, s, view) {
  still(g, view, 'sky', sky);
  houses(g, s.x, 0.12, RAIL, 34, 118, '#2c1d47', null, 5);
  houses(g, s.x, 0.4, RAIL, 58, 84, '#1b1534', '#d58a4a', 40);
  g.save();
  g.translate(DOOR, RAIL); g.rotate(-s.slope * 0.035); g.translate(-DOOR, -RAIL);   // a hill is the whole street leaning
  box(g, -60, RAIL, 440, 60, '#15122a');
  line(g, -60, RAIL + 1, 380, RAIL + 1, C.ash, 2);
  for (let i = 0; i < 24; i++) { const x = i * 18 - (s.x * PX) % 18 - 30; box(g, x, RAIL + 3, 10, 2, '#2c2745'); }
  if (s.wet) { const a = DOOR + (s.wet[0] - s.x) * PX, b = DOOR + (s.wet[1] - s.x) * PX; if (b > -60 && a < 380) { box(g, a, RAIL + 1, b - a, 7, '#3f74c4'); if (!view.calm) for (let i = 0; i < 40; i++) { const x = a + rnd(i) * (b - a), y = (rnd(i + 9) * 190 + view.t * 260) % 190; line(g, x, y, x - 2, y + 7, '#6aa8ff88', 1); } } }
  line(g, -60, RAIL - 76, 380, RAIL - 76, '#17142a', 1);
  stop(g, s, view);
  tram(g, s, view);
  g.restore();
  strip(g, s);

  const last = s.last, age = last ? s.t - last.t : 999;
  if (last && age < 70) {
    const [words, color] = WORDS[last.grade], up = view.calm ? 0 : Math.max(0, 8 - age);
    text(g, words, 160, 52 + up, { size: 34, color, align: 'center' });
    if (last.points) text(g, `+${last.points}${last.times > 1 ? `   ${last.times} IN A ROW` : ''}   ${Math.abs(last.off) < 0.05 ? 'TO THE HAIR' : `${Math.round(Math.abs(last.off) * 100)} cm`}`, 160, 76, { size: 18, align: 'center' });
  }
  box(g, 0, 0, 320, 28, '#0d1020cc');
  const left = Math.max(0, Math.ceil(s.clock / 60));
  head(g, { score: s.score, right: s.line === 0 ? '' : `0:${String(left).padStart(2, '0')}`, lamps: s.lamps, of: s.line === 0 ? 0 : TRAM.lamps, hurry: left <= 6 });
}
