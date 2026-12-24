// How FLIP FLAP looks and sounds: the back of a coin machine, brass flaps on dark enamel, velvet around it. Owner: W16.3. Pattern: tram.js.
// Amber is a ring, rose a triangle, teal a square: on the coins and on the boxes.
import { C, box, disc, glow, head, line, still, text } from '../paint.js';
import { FLAPS, guideAt, narrow, placeOf, slotsOf, timesOf, wayOf } from '../../shared/games/flaps.js';

export const SOUNDS = {
  move: { notes: [[420, 24]], volume: 0.2 },
  drop: { notes: [[900, 40], [600, 60]], wave: 'triangle', slide: true, volume: 0.35 },
  flap: { notes: [[620, 26], [410, 30]], volume: 0.34, by: row => 1 + row * 0.09 },
  right: { notes: [[784, 60], [1047, 60], [1568, 130]], wave: 'triangle', volume: 0.5, by: times => 1 + (times - 1) * 0.08 },
  wrong: { notes: [[208, 110], [156, 200]], wave: 'sawtooth', volume: 0.38 },
  lamp: { notes: [[880, 70], [1175, 70], [1568, 160]], wave: 'triangle', volume: 0.5 },
  help: { notes: [[330, 60], [440, 60], [330, 60]], wave: 'triangle', volume: 0.4 },
  build: { notes: [[196, 60], [262, 60], [330, 60], [392, 120]], volume: 0.32 },
  tick: { notes: [[988, 40]], volume: 0.26 },
  end: { notes: [[392, 140], [311, 140], [233, 360]], wave: 'triangle', volume: 0.5 },
};

const TONE = [C.bulb, C.rose, C.teal], DEEP = ['#5c3f1c', '#5a1a34', '#14504e'];
const X0 = 58, HALF = 17, TOP = 74, DEPTH = 118, BOX = 198, SLOT = 50;
const xOf = place => X0 + place * HALF;
const yOf = (rows, r) => TOP + (r + 0.5) * DEPTH / rows;
const COUNT = ['', '', '', 'THREE', 'FOUR', 'FIVE', 'SIX'];

function sign(g, color, x, y, r, tint) {
  if (color === 0) { g.strokeStyle = tint; g.lineWidth = r * 0.5; g.beginPath(); g.arc(x, y, r * 0.72, 0, Math.PI * 2); g.stroke(); return; }
  g.fillStyle = tint;
  if (color === 2) { g.fillRect(x - r * 0.8, y - r * 0.8, r * 1.6, r * 1.6); return; }
  g.beginPath(); g.moveTo(x, y - r); g.lineTo(x + r, y + r * 0.8); g.lineTo(x - r, y + r * 0.8); g.closePath(); g.fill();
}

function coin(g, color, x, y, r, light = 0.5) {
  if (light) glow(g, x, y, r * 2.3, TONE[color], light);
  disc(g, x, y, r, C.well); disc(g, x, y, r - 1, TONE[color]);
  g.strokeStyle = '#ffffff70'; g.lineWidth = 1; g.beginPath(); g.arc(x, y, r - 2, Math.PI, Math.PI * 1.6); g.stroke();
  sign(g, color, x, y, r * 0.52, C.well);
}

function cabinet(g) {
  const wall = g.createLinearGradient(0, 0, 0, 240);
  wall.addColorStop(0, '#3b1230'); wall.addColorStop(1, '#1d0b20');
  g.fillStyle = wall; g.fillRect(0, 0, 320, 240);
  for (let x = 0; x < 320; x += 16) { box(g, x, 28, 7, 212, '#ffffff07'); box(g, x + 7, 28, 2, 212, '#00000030'); }                // velvet in folds
  box(g, X0 - 14, 32, 12 * HALF + 28, 208, '#8a5a2a', 5); box(g, X0 - 12, 34, 12 * HALF + 24, 206, '#e0a850', 4); box(g, X0 - 10, 36, 12 * HALF + 20, 204, '#0e1024', 3);
  const back = g.createLinearGradient(0, 36, 0, 200);
  back.addColorStop(0, '#1d2147'); back.addColorStop(1, '#101228');
  g.fillStyle = back; g.fillRect(X0 - 9, 37, 12 * HALF + 18, 160);
  for (let i = 0; i < 7; i++) line(g, xOf(i * 2), 66, xOf(i * 2), 196, '#ffffff0a', 1);
  box(g, X0 - 9, 64, 12 * HALF + 18, 1.5, '#e0a85060');
}

/** way: 0 left, 1 right, or anything in between while it turns. */
function flap(g, x, y, way, size, hot) {
  const a = (way * 2 - 1) * 0.6, dx = Math.cos(a) * size, dy = Math.sin(a) * size;
  g.lineCap = 'round';
  line(g, x - dx, y - dy + 1.6, x + dx, y + dy + 1.6, '#05060d', 5);
  line(g, x - dx, y - dy, x + dx, y + dy, hot ? C.hot : way > 0.5 ? '#f0bd66' : '#d5794f', 3.6);
  disc(g, x, y, 2.2, '#2a1a20');
}

function board(g, s, view) {
  const { rows, fall } = s, size = Math.min(12.5, DEPTH / rows * 0.62), help = s.help && s.t - s.help.t < 90 ? s.help : null, age = help ? s.t - help.t : 0;
  const grown = s.build > 0 ? Math.min(1, (s.t - s.builtAt) / 24) : 1;
  for (let r = 0; r < rows; r++) {
    const y = yOf(rows, r);
    if (r / rows > grown) continue;
    if (narrow(rows, r)) for (const [x, way] of [[X0 - 9, 1], [X0 + 12 * HALF + 9, -1]]) { g.fillStyle = '#a06c34'; g.beginPath(); g.moveTo(x, y - 10); g.lineTo(x + way * 17, y + 5); g.lineTo(x, y + 9); g.closePath(); g.fill(); line(g, x, y - 10, x + way * 17, y + 5, '#f0bd66', 1.5); }
    for (let i = 0; i < s.flaps[r].length; i++) {
      let way = s.flaps[r][i], hot = false;
      const x = xOf(placeOf(rows, r, i));
      if (fall && fall.row === r + 1 && fall.places[r] === placeOf(rows, r, i)) { const k = Math.min(1, (fall.step + 1) / FLAPS.fall); way = way ? k : 1 - k; hot = true; }
      if (help && help.list.some(([a, b]) => a === r && b === i)) { const k = Math.min(1, Math.max(0, age - 12) / 16); way = way ? k : 1 - k; hot = age < 60; if (hot) glow(g, x, y, 26, C.teal, 0.7); }
      flap(g, x, y, way, size, hot);
    }
  }
}

function boxes(g, s, view) {
  const age = s.last ? s.t - s.last.t : 999;
  for (let i = 0; i < FLAPS.boxes; i++) {
    const color = s.boxes[i], x = xOf(2 * i + 1), hit = age < 30 && s.last.box === i, shake = hit && !s.last.right && !view.calm ? Math.sin(age * 1.6) * 2 : 0;
    box(g, x - 15.5 + shake, BOX, 31, 38, TONE[color], 3); box(g, x - 13.5 + shake, BOX + (hit ? 0 : -1), 27, 37, DEEP[color], 2);
    if (hit && s.last.right) glow(g, x, BOX + 14, 34, TONE[color], 0.9);
    sign(g, color, x + shake, BOX + 20, 8, hit && s.last.right ? C.hot : TONE[color]);
    if (hit && !s.last.right) { line(g, x - 9, BOX + 11, x + 9, BOX + 29, C.paper, 3); line(g, x + 9, BOX + 11, x - 9, BOX + 29, C.paper, 3); }
  }
}

function falling(g, s) {
  const { fall, rows } = s;
  if (!fall) return;
  const k = (fall.step + 1) / FLAPS.fall, r = fall.row, to = xOf(fall.places[r]), from = r ? xOf(fall.places[r - 1]) : to, y1 = r === rows ? BOX + 8 : yOf(rows, r) - 9, y0 = r ? yOf(rows, r - 1) - 9 : SLOT;
  const x = from + (to - from) * Math.min(1, k * 1.15);
  coin(g, s.coin, x, y0 + (y1 - y0) * (0.35 * k + 0.65 * k * k), 9.5);
}

function guide(g, s) {
  const { places } = wayOf(s, s.slot), many = Math.min(guideAt(s.n), s.rows), whole = many === s.rows;
  let x0 = xOf(places[0]), y0 = SLOT + 12;
  for (let r = 0; r <= many; r++) {
    const last = r === s.rows, x1 = xOf(places[r]), y1 = last ? BOX - 3 : yOf(s.rows, r) - 7;
    if (r === many && !whole) break;
    for (let i = 1; i <= 4; i++) disc(g, x0 + (x1 - x0) * i / 4, y0 + (y1 - y0) * i / 4, 1.5, TONE[s.coin]);
    x0 = x1; y0 = y1;
  }
}

function slots(g, s, view) {
  const waiting = !s.fall && s.rest === 0;
  for (let i = 0; i < slotsOf(s.rows); i++) {
    const x = xOf(placeOf(s.rows, 0, i)), here = i === s.slot;
    g.fillStyle = here && waiting ? C.bulb : '#6d5a78'; g.beginPath(); g.moveTo(x - 5, 65); g.lineTo(x + 5, 65); g.lineTo(x, 71); g.closePath(); g.fill();
  }
  if (!waiting) return;
  const bob = view.calm ? 0 : Math.sin(view.t * 5) * 1.2;
  guide(g, s);
  coin(g, s.coin, xOf(placeOf(s.rows, 0, s.slot)), SLOT + bob, 10.5, 0.7);
}

function sides(g, s, view) {
  // The two coins that come next, the nearer one larger
  box(g, 5, 38, 34, 92, '#0d1020', 3); box(g, 5, 38, 34, 2, C.bulb);
  if (view.big) text(g, 'NEXT', 22, 51, { size: 17, color: C.ash, align: 'center' });
  coin(g, s.next[0], 22, 75, 11, 0.3); coin(g, s.next[1], 22, 107, 8, 0);
  // Time runs out of the tube, and below it stands what the next right coin is worth
  const waiting = !s.fall && s.rest === 0 && s.build === 0, left = s.build > 0 ? 1 : s.clock / s.allow, hurry = waiting && s.clock < 120;
  box(g, 282, 38, 32, 92, '#0d1020', 3); box(g, 282, 38, 32, 2, hurry ? C.rose : C.phosphor);
  box(g, 291, 47, 14, 76, C.plate, 3); box(g, 291, 47 + 76 * (1 - left), 14, 76 * left, hurry ? C.rose : C.phosphor, 3);
  const times = s.help && s.rest === 0 ? 1 : timesOf(s.streak + 1), full = times === FLAPS.times;
  box(g, 278, 138, 38, 50, '#0d1020', 3); box(g, 278, 138, 38, 2, TONE[0]);
  text(g, `x${times}`, 297, 157, { size: 30, color: times > 1 ? C.bulb : C.ash, align: 'center' });
  for (let i = 0; i < FLAPS.climb; i++) disc(g, 287 + i * 10, 178, 2.6, full || i < (s.streak + 1) % FLAPS.climb || (s.streak > 0 && (s.streak + 1) % FLAPS.climb === 0) ? C.bulb : C.plate);
}

function banner(g, words, color, y = 112, small = '') {
  box(g, X0 - 9, y - 17, 12 * HALF + 18, small ? 50 : 34, '#0d1020e8'); box(g, X0 - 9, y - 17, 12 * HALF + 18, 2, color);
  text(g, words, 160, y + 1, { size: 26, color, align: 'center' });
  if (small) text(g, small, 160, y + 21, { size: 18, align: 'center' });
}

export function draw(g, s, view) {
  still(g, view, 'cabinet', cabinet);
  board(g, s, view);
  boxes(g, s, view);
  slots(g, s, view);
  falling(g, s);
  sides(g, s, view);
  const { last } = s, age = last ? s.t - last.t : 999;
  if (last && age < 50 && s.build === 0) {
    const x = Math.min(236, Math.max(84, xOf(last.box * 2 + 1))), up = view.calm ? 0 : Math.min(12, age);
    if (last.right) { text(g, `+${last.points}`, x + 1, BOX - 9 - up, { size: 26, color: C.well, align: 'center' }); text(g, `+${last.points}`, x, BOX - 10 - up, { size: 26, color: TONE[last.coin], align: 'center' }); }
  }
  if (last && !last.right && age < FLAPS.land + 10 && s.build === 0) banner(g, 'WRONG BOX', C.rose, 112, s.lamps > 0 ? `${s.lamps} ${s.lamps === 1 ? 'LAMP' : 'LAMPS'} LEFT` : 'THE LAST LAMP IS OUT');
  else if (s.build > 40) banner(g, `${COUNT[s.rows]} ROWS`, C.bulb, 112, s.n ? 'AND NEW FLAPS' : 'EVERY FLAP IT TOUCHES TURNS');
  else if (view.big && s.help && s.rest === 0 && !s.fall && s.t - s.help.t < 130) {                                // beside the coin, on the side with more room
    const x = xOf(placeOf(s.rows, 0, s.slot)) > 160 ? 100 : 220;
    text(g, 'THE HOUSE TURNS', x, 44, { size: 15, color: C.teal, align: 'center' }); text(g, s.help.list.length > 1 ? 'TWO FLAPS: x1' : 'ONE FLAP: x1', x, 57, { size: 15, color: C.teal, align: 'center' });
  }
  box(g, 0, 0, 320, 28, C.ink);
  head(g, { score: s.score, right: `COIN ${s.n + 1}`, lamps: s.lamps, of: FLAPS.lamps });
}
