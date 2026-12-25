// How WRONG NUMBER looks and sounds. Owner: W16.4. Pattern: tram.js.
// Above the board with its name cards, below six telephone boxes. What was said stands between them, large, and is gone again.
import { C, box, disc, glow, head, line, still, text } from '../paint.js';
import { COLS, LAMPS, LINE, OPENS_AT, inHand, waiting } from '../../shared/games/wires.js';

/** Every line has a bell of its own: whoever listens knows which one it is. */
const bell = i => 1 + i * 0.09;
export const SOUNDS = {
  call: { notes: [[310, 60], [390, 50], [340, 70], [420, 60], [300, 90]], wave: 'triangle', slide: true, volume: 0.42, by: bell },
  mind: { notes: [[420, 60], [300, 60], [440, 70], [330, 110]], wave: 'triangle', slide: true, volume: 0.45, by: bell },
  ring: { notes: [[1040, 36], [1310, 36], [1040, 36], [1310, 36], [1040, 36], [1310, 36], [1040, 36], [1310, 50]], wave: 'triangle', volume: 0.34, by: bell },
  right: { notes: [[523, 45], [784, 60], [1047, 110]], volume: 0.42, by: times => 1 + (times - 1) * 0.07 },
  wrong: { notes: [[196, 110], [139, 230]], wave: 'sawtooth', volume: 0.4 },
  gone: { notes: [[420, 130], [420, 130], [260, 260]], wave: 'triangle', volume: 0.42 },
  dull: { noise: 900, ms: 45, volume: 0.22 },
  move: { noise: 3200, ms: 24, volume: 0.18 },
  row: { notes: [[262, 70], [330, 70], [392, 70], [523, 160]], wave: 'triangle', volume: 0.45 },
  lamp: { notes: [[880, 70], [1175, 70], [1568, 160]], wave: 'triangle', volume: 0.5 },
  end: { notes: [[392, 140], [311, 140], [233, 360]], wave: 'triangle', volume: 0.5 },
};

const X = 7, Y = 31, CW = 76.5, CH = 38;               // the first cell of the board, and the size of one
const BOX = 51, BOXES = 7, TOP = 178;                  // a telephone box: its width, where the first one begins, its upper edge
const jackX = i => X + (i % COLS) * CW + CW / 2, jackY = i => Y + Math.floor(i / COLS) * CH + 27;
const boxX = i => BOXES + i * BOX + BOX / 2;

/** Who may stand in a box: skin, coat, hat or hair, its colour. Told apart by the outline first, by the colour second. */
const WHO = [
  ['#e8b98f', '#33466b', 'bowler', '#17142a'], ['#9a623f', '#a43f5f', 'bun', '#2a1712'], ['#f0cda8', '#2f8f83', 'beanie', '#ff7a3d'], ['#c98d62', '#5b3f8c', 'scarf', '#ffd27a'], ['#e8b98f', '#a5322f', 'cap', '#38d6c4'],
  ['#6e4630', '#e0a33d', 'tall', '#17142a'], ['#f0cda8', '#4a4160', 'bald', '#8d8799'], ['#b87a50', '#2b6f6a', 'curls', '#c4453c'], ['#e0a987', '#7b5a2e', 'top', '#241a38'],
];

function wood(g) {
  box(g, 0, 0, 320, 240, '#2a1a1c');
  for (let i = 0; i < 26; i++) line(g, 0, 28 + i * 8.3, 320, 26 + i * 8.3 + (i * 7 % 5), i % 3 ? '#33201f' : '#241517', 2);
  box(g, 3, 28, 314, 120, '#120e1c', 4);
  g.strokeStyle = '#a2762b'; g.lineWidth = 1.5; g.beginPath(); g.roundRect(3, 28, 314, 120, 4); g.stroke();
  box(g, 0, 150, 320, 90, '#1a1428');
  line(g, 0, 150, 320, 150, '#a2762b', 1.5);
}

function socket(g, s, i, view, state) {
  const x = X + (i % COLS) * CW + 2, y = Y + Math.floor(i / COLS) * CH, w = CW - 4, at = s.at === i;
  box(g, x, y, w, CH - 3, at ? '#35284f' : '#1d1830', 3);
  box(g, x + 2, y + 2, w - 4, 16, at ? C.hot : '#d9cdb8', 2);
  if (view.big) text(g, s.names[i], x + w / 2, y + 10.5, { size: 16, color: '#1a0d08', align: 'center' });
  else box(g, x + 14, y + 8, w - 28, 4, '#6d5f55');
  const jx = jackX(i), jy = jackY(i);
  disc(g, jx, jy, 6.5, '#a2762b'); disc(g, jx, jy, 4.2, '#07060d');
  const color = state === 'right' ? C.teal : state === 'wrong' ? C.rose : null;
  if (color) glow(g, jx - 20, jy, 11, color, 0.8);
  disc(g, jx - 20, jy, 2.6, color ?? '#3a2f4c');
  if (at) { g.strokeStyle = C.ember; g.lineWidth = 2; g.beginPath(); g.roundRect(x, y, w, CH - 3, 3); g.stroke(); }
}

/** A cord hangs in a bow and ends in a plug that points into the socket. */
function cord(g, x0, y0, x1, y1, color) {
  const low = Math.max(y0, y1) - 6;
  for (const [w, c] of [[5, '#07060d'], [3, color]]) { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.moveTo(x0, y0); g.bezierCurveTo(x0, y0 - 26, x1 + (x0 < x1 ? 14 : -14), low + 14, x1, y1 + 6); g.stroke(); }
}
function plugAt(g, x, y, color) { box(g, x - 3.5, y - 1, 7, 12, color, 2); box(g, x - 1.5, y - 4, 3, 4, '#f5ecdd'); }

function person(g, x, y, [skin, coat, kind, hair], mouth, t) {
  box(g, x - 15, y + 13, 30, 16, coat, 6);
  if (kind === 'curls') for (const [a, b] of [[-9, -3], [9, -3], [-6, -10], [6, -10], [0, -12], [-10, 4], [10, 4]]) disc(g, x + a, y + b, 5.5, hair);
  if (kind === 'scarf') disc(g, x, y, 13, hair);
  disc(g, x, y + 1, 10, skin);
  if (kind === 'bowler') { box(g, x - 14, y - 7, 28, 3, hair, 1); box(g, x - 9, y - 16, 18, 10, hair, 6); }
  if (kind === 'bun') { box(g, x - 10, y - 10, 20, 8, hair, 5); disc(g, x, y - 13, 5.5, hair); }
  if (kind === 'beanie') { box(g, x - 10, y - 12, 20, 9, hair, 5); disc(g, x, y - 14, 3.4, C.paper); }
  if (kind === 'cap') { box(g, x - 10, y - 11, 20, 7, hair, 4); box(g, x + 2, y - 6, 15, 3, hair, 1); }
  if (kind === 'tall') box(g, x - 9, y - 19, 18, 15, hair, 4);
  if (kind === 'bald') { box(g, x - 8, y + 4, 16, 3.4, hair, 2); disc(g, x - 4, y, 3.6, '#d8e6f2'); disc(g, x + 4, y, 3.6, '#d8e6f2'); }
  if (kind === 'top') { box(g, x - 13, y - 8, 26, 3, hair, 1); box(g, x - 8, y - 21, 16, 14, hair, 1); box(g, x - 8, y - 11, 16, 3, C.rose); }
  disc(g, x - 4, y, 1.5, '#17142a'); disc(g, x + 4, y, 1.5, '#17142a');
  if (mouth) disc(g, x, y + 6, 1.4 + Math.abs((t * 9) % 2 - 1) * 2, '#5a1c22'); else if (kind !== 'bald') box(g, x - 3, y + 5.5, 6, 1.4, '#5a1c22');
}

function booth(g, s, i, view, hand) {
  const l = s.lines[i], x = BOXES + i * BOX + 2, w = BOX - 4, mid = boxX(i), rings = l.is === LINE.rings, left = rings ? 1 - l.t / l.wait : 0;
  const lit = l.is === LINE.says ? '#6b4a86' : rings ? '#7a3a24' : l.is === LINE.talks ? '#17605a' : l.is === LINE.gone ? '#5a1f33' : l.is === LINE.holds ? '#2c2745' : '#130f1f';
  box(g, x, TOP, w, 60, hand ? C.ember : '#a2762b', 4); box(g, x + 1.5, TOP + 1.5, w - 3, 57, lit, 3);
  const jolt = rings && !view.calm && l.t % 66 < 24 ? (l.t % 4 < 2 ? 1 : -1) : 0;
  g.save(); g.beginPath(); g.rect(x + 1.5, TOP + 1.5, w - 3, 57); g.clip();
  if (l.is !== LINE.free) person(g, mid + jolt, TOP + 30, WHO[l.who], l.is === LINE.says || l.is === LINE.gone, view.t);
  g.restore();
  if (l.is === LINE.holds) for (let k = 0; k < 3; k++) disc(g, mid - 6 + k * 6, TOP + 53, 1.7, k === Math.floor(view.t * 2) % 3 ? C.paper : '#6d6480');
  if (rings) { box(g, x + 4, TOP + 50, w - 8, 6, '#07060d', 2); box(g, x + 5, TOP + 51, (w - 10) * left, 4, left < 0.35 ? C.rose : C.bulb, 1); }
  const lamp = rings ? C.ember : l.is === LINE.talks ? C.teal : l.is === LINE.gone ? C.rose : l.is === LINE.says ? C.bulb : null;
  if (lamp) glow(g, x + 7, TOP + 7, rings ? 15 : 10, lamp, rings && view.flashes ? 0.5 + 0.4 * (l.t % 33 < 16 ? 1 : 0) : 0.8);
  disc(g, x + 7, TOP + 7, 3, lamp ?? '#3a2f4c');
}

function bubble(g, i, words, back, color) {
  g.font = '400 27px VT323';
  const w = g.measureText(words).width + 18, x = Math.min(316 - w, Math.max(4, boxX(i) - w / 2));
  g.fillStyle = back; g.beginPath(); g.roundRect(x, 151, w, 23, 5); g.fill();
  g.beginPath(); g.moveTo(boxX(i) - 6, 173); g.lineTo(boxX(i) + 6, 173); g.lineTo(boxX(i), 180); g.fill();
  text(g, words, x + w / 2, 163.5, { size: 27, color, align: 'center' });
}

export function draw(g, s, view) {
  still(g, view, 'wood', wood);
  const hand = inHand(s), last = s.last, age = last ? s.t - last.t : 999;
  const at = last?.kind === 'wrong' && age < 85 ? last.at : -1, meant = last && last.kind !== 'right' && age < 85 ? last.to : -1;
  for (let i = 0; i < s.open; i++) socket(g, s, i, view, s.lines.some(l => l.is === LINE.talks && l.to === i) || i === meant ? 'right' : i === at ? 'wrong' : '');
  const up = s.open > COLS * 2 ? Math.min(1, (s.t - s.opened) / 40) : 0;
  if (up < 1) {                                                    // the shutter in front of the third row
    const y = Y + 2 * CH, h = (CH - 3) * (1 - up);
    box(g, X + 2, y, CW * COLS - 4, h, '#4a4160', 2);
    for (let k = 4; k < h; k += 6) line(g, X + 2, y + k, X + CW * COLS - 2, y + k, '#352d4a', 1.5);
    if (view.big && !up) text(g, `OPENS AFTER ${OPENS_AT} CALLS`, 160, y + 18, { size: 16, color: '#c6bdb6', align: 'center' });
  }
  for (let i = 0; i < s.lines.length; i++) booth(g, s, i, view, i === hand);
  s.lines.forEach((l, i) => { if (l.is === LINE.talks) { cord(g, boxX(i), TOP, jackX(l.to), jackY(l.to), '#2f8f83'); plugAt(g, jackX(l.to), jackY(l.to), '#38d6c4'); } });
  const px = jackX(s.at) + 7, py = jackY(s.at) - 1;
  if (hand >= 0) { cord(g, boxX(hand), TOP, px, py + 3, C.ember); glow(g, px, py + 3, 13, C.ember, 0.55); }
  plugAt(g, px, py, hand >= 0 ? C.ember : '#6d6480');

  const says = s.lines.findIndex(l => l.is === LINE.says);
  if (says >= 0) bubble(g, says, `${s.lines[says].changed ? 'NO, WAIT: ' : ''}${s.names[s.lines[says].to]}`, C.hot, '#1a0d08');
  else if (last && last.kind !== 'right' && age < 85) bubble(g, last.line, last.kind === 'wrong' ? 'WRONG NUMBER!' : 'NEVER MIND.', '#96233f', C.paper);
  else if (hand >= 0 && s.n < 2) text(g, 'WHO DID THEY WANT?', 160, 164, { size: 20, color: C.bulb, align: 'center' });
  if (last?.kind === 'right' && age < 55) {
    const x = Math.min(276, Math.max(44, jackX(last.at))), y = jackY(last.at) - (view.calm ? 12 : 4 + age * 0.3);
    text(g, `+${last.points}`, x, y, { size: 26, color: C.bulb, align: 'center' });
  }
  box(g, 0, 0, 320, 27, '#0d1020');
  const n = waiting(s);
  head(g, { score: s.score, right: n > 1 ? `${n} NAMES  x${n}` : '', lamps: s.lamps, of: LAMPS });
}
