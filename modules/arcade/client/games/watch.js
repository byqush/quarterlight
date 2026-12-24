// How NIGHT WATCH looks and sounds: a warehouse from above, painted once in full light, and a darkness over it with holes where light falls. Owner: W16.3. Pattern: tram.js.
import { C, box, disc, glow, line, still, text } from '../paint.js';
import { HIGH, OVER, T, TILE, WATCH, WIDE, isLit, middleOf, reachOf, roomOf } from '../../shared/games/watch.js';

export const SOUNDS = {
  dark: { notes: [[220, 90], [110, 260]], wave: 'triangle', slide: true, volume: 0.45 },
  flash: { notes: [[1400, 60], [500, 200]], wave: 'sawtooth', slide: true, noise: 5200, volume: 0.4 },
  fuse: { notes: [[660, 60], [990, 60], [1320, 120]], wave: 'triangle', volume: 0.5, by: n => 0.88 + n * 0.12 },
  open: { notes: [[262, 90], [392, 90], [523, 220]], volume: 0.4 },
  room: { notes: [[523, 90], [659, 90], [784, 90], [1047, 260]], wave: 'triangle', volume: 0.55 },
  fall: { notes: [[420, 60], [90, 320]], wave: 'sawtooth', slide: true, volume: 0.45 },
  catch: { notes: [[1245, 60], [932, 60], [1245, 60], [622, 200]], volume: 0.42 },
  sheet: { noise: 1500, ms: 200, volume: 0.6 },
  creep: { notes: [[74, 70], [62, 60]], wave: 'triangle', volume: 0.55, by: near => 1.5 - Math.min(60, near) / 120 },
  low: { notes: [[330, 60]], volume: 0.26 },
  end: { notes: [[392, 160], [294, 160], [196, 460]], wave: 'triangle', volume: 0.5 },
};

const NIGHT = '#080d26';
const GOODS = ['#a5683a', '#7d4f36', '#5a7a86', '#b4553f', '#8d8799', '#c08a4a'];
const rnd = i => { const v = Math.sin(i * 127.1) * 43758.5453; return v - Math.floor(v); };

function hatch(g, x, y) {
  box(g, x - 8, y - 8, 16, 16, '#c9852f');
  for (let i = 0; i < 4; i++) { box(g, x - 8 + i * 4, y - 8, 2, 16, '#2a1c22'); }
  box(g, x - 6, y - 6, 12, 12, '#020308');
  box(g, x - 6, y - 6, 12, 2.5, '#11142a');
}

function floor(g, room) {
  box(g, 0, 0, 320, 240, '#0c0d18');
  for (let i = 0; i < room.tiles.length; i++) {
    const { x, y } = middleOf(i), v = rnd(i + room.start);
    if (room.tiles[i] === TILE.SHELF) continue;
    box(g, x - 8, y - 8, 16, 16, v > 0.5 ? '#5a5570' : '#544f69');
    line(g, x - 8, y - 8, x + 8, y - 8, '#47425c', 0.8); line(g, x - 8, y - 8, x - 8, y + 8, '#47425c', 0.8);
    if (v > 0.86) disc(g, x - 2 + v * 4, y + 2, 3.4, '#4a455f');
    if (v < 0.08) line(g, x - 5, y + 3, x + 4, y - 4, '#3e3a52', 0.8);
  }
  for (let i = 0; i < room.tiles.length; i++) {
    if (room.tiles[i] !== TILE.SHELF) continue;
    const { x, y } = middleOf(i), c = i % WIDE, r = Math.floor(i / WIDE), edge = c === 0 || r === 0 || c === WIDE - 1 || r === HIGH - 1, v = rnd(i * 3 + room.door);
    if (room.tiles[i + WIDE] === TILE.FLOOR) box(g, x - 8, y + 8, 16, 4, '#00000050');                   // the shadow at its foot
    if (edge) { box(g, x - 8, y - 8, 16, 16, '#3b2a3f'); box(g, x - 8, y - 8 + (c % 2) * 8, 16, 1, '#2c2032'); box(g, x - 8 + (r % 2) * 8, y - 8, 1, 16, '#2c2032'); continue; }
    box(g, x - 8, y - 8, 16, 16, '#6b4630');                                                                 // a rack with goods on it
    box(g, x - 6.5, y - 6.5, 13, 12, GOODS[Math.floor(v * GOODS.length)], 1);
    box(g, x - 6.5, y - 6.5, 13, 3, '#ffffff22', 1);
    if (v * 7 % 1 > 0.5) box(g, x - 1, y - 6.5, 2.4, 12, '#ffffff1c'); else box(g, x - 4, y, 5, 3, '#f5ecdd50');
    box(g, x - 8, y + 6, 16, 2, '#3f2a22');
  }
  for (const t of room.holes) { const p = middleOf(t); hatch(g, p.x, p.y); }
  const s = middleOf(room.start);
  box(g, s.x - 16, s.y - 8, 8, 16, '#20182c'); for (let i = 0; i < 3; i++) box(g, s.x - 7 + i * 4, s.y - 6, 2, 12, '#ffffff14');                // the mat where he came in
}

function door(g, s, room, view) {
  const p = middleOf(room.door), open = s.got === 3;
  box(g, p.x - 8, p.y - 9, 16, 18, open ? '#1f6a62' : '#4a1c30'); box(g, p.x - 6, p.y - 7, 14, 14, open ? '#d5fff8' : '#7a2c46');
  if (!open) { line(g, p.x - 3, p.y - 4, p.x + 5, p.y + 4, C.paper, 1.6); line(g, p.x + 5, p.y - 4, p.x - 3, p.y + 4, C.paper, 1.6); }
}

/** What shows even in the dark: the lamp over the door, a spark now and then where a fuse lies, eyes. */
function sparks(g, s, room, view) {
  const p = middleOf(room.door), open = s.got === 3, beat = view.calm ? 0.8 : 0.6 + 0.4 * Math.sin(view.t * 4);
  if (open) {
    glow(g, p.x - 2, p.y, 34, C.teal, 0.5 + beat * 0.4);
    g.fillStyle = C.paper; g.beginPath(); g.moveTo(p.x - 5, p.y - 6); g.lineTo(p.x + 5, p.y); g.lineTo(p.x - 5, p.y + 6); g.closePath(); g.fill();
  } else { glow(g, p.x - 2, p.y, 12, C.rose, 0.5); box(g, p.x - 4, p.y - 1.2, 6, 2.4, C.rose); }
  for (let i = 0; i < 3; i++) {
    if (s.fuses[i]) continue;
    const f = middleOf(room.fuses[i]), at = (s.time + i * 70) % 210;
    if (at < 34) { const k = Math.sin(at / 34 * Math.PI); glow(g, f.x, f.y, 14, C.bulb, 0.75 * k); line(g, f.x - 5 * k, f.y, f.x + 5 * k, f.y, C.hot, 1); line(g, f.x, f.y - 5 * k, f.x, f.y + 5 * k, C.hot, 1); }
  }
  if (!s.look && !s.done) for (const o of s.sheets) if (o.on && !isLit(s, o.x, o.y)) {
    const near = Math.sqrt((o.x - s.x) ** 2 + (o.y - s.y) ** 2);
    if (near < 95) { g.globalAlpha = Math.min(1, (95 - near) / 40); disc(g, o.x - 2.6, o.y - 2, 1.5, C.paper); disc(g, o.x + 2.6, o.y - 2, 1.5, C.paper); g.globalAlpha = 1; }
  }
}

function fuse(g, x, y) {
  glow(g, x, y, 15, C.bulb, 0.7);
  box(g, x - 6, y - 3, 12, 6, '#f5ecdd', 2); box(g, x - 6, y - 3, 3, 6, '#b4553f', 1); box(g, x + 3, y - 3, 3, 6, '#b4553f', 1); line(g, x - 3, y, x + 3, y, C.ember, 1.2);
}

function sheet(g, o) {
  disc(g, o.x + 1, o.y + 2, 8, '#00000060');
  g.fillStyle = '#d9d2dc'; g.beginPath();
  for (let i = 0; i < 30; i++) { const a = i / 30 * Math.PI * 2, r = 8 + Math.cos(a * 6) * 0.9; g.lineTo(o.x + Math.cos(a) * r, o.y + Math.sin(a) * r); }
  g.closePath(); g.fill();
  box(g, o.x - 4.6, o.y - 5, 9, 8, '#f5ecdd', 2.5); box(g, o.x - 4.6, o.y - 5, 9, 2.4, '#ffffff', 1.2);                  // the chair under it
  line(g, o.x - 4, o.y + 3, o.x - 6, o.y + 6, '#a9a1b2', 1); line(g, o.x + 3, o.y + 3, o.x + 5, o.y + 6, '#a9a1b2', 1); line(g, o.x + 5, o.y - 3, o.x + 7, o.y - 5, '#a9a1b2', 1);
}

function walker(g, s, view) {
  const step = s.going && s.stun === 0 && !view.calm ? Math.sin(s.t * 0.35) * 2.2 : 0, a = Math.atan2(s.fy, s.fx), down = s.stun > 0;
  g.save();
  g.translate(s.x, s.y); g.rotate(a);
  g.scale(down ? 0.9 : 1.2, down ? 0.9 : 1.2);
  box(g, -1 + step, -5.5, 5, 3, '#1b1730', 1); box(g, -1 - step, 2.5, 5, 3, '#1b1730', 1);
  box(g, -4, -6.5, 7, 13, '#2f63b8', 3);                                             // shoulders, a blue coat
  disc(g, 0, 0, 4.2, C.ember); box(g, 1, -3.4, 4.4, 6.8, '#b8481f', 2);              // a cap and its peak
  g.restore();
}

/** Darkness is one picture of a quarter of the size: its edges are soft anyway. */
function darkness(g, s, view, much) {
  const w = view.big ? 320 : 160, h = w * 0.75, k = w / 320;
  let c = view.fx.night;
  if (!c || c.canvas.width !== w) { c = view.fx.night = Object.assign(document.createElement('canvas'), { width: w, height: h }).getContext('2d'); }
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.globalCompositeOperation = 'copy'; c.fillStyle = NIGHT; c.fillRect(0, 0, w, h);
  c.globalCompositeOperation = 'destination-out';
  c.setTransform(k, 0, 0, k, 0, 0);
  hole(c, s.lx, s.ly, reachOf(s), s.oil < 200 && !view.calm && view.flashes ? 0.9 + 0.1 * Math.sin(view.t * 9) : 1);
  hole(c, s.x, s.y, WATCH.own + 6, 0.8);
  g.globalAlpha = much; g.imageSmoothingEnabled = true;
  g.drawImage(c.canvas, 0, 0, 320, 240);
  g.globalAlpha = 1;
}
let spot = null;                       // a round of light, painted once
function hole(c, x, y, r, strong) {
  if (!spot) {
    spot = Object.assign(document.createElement('canvas'), { width: 128, height: 128 });
    const p = spot.getContext('2d'), soft = p.createRadialGradient(64, 64, 0, 64, 64, 64);
    soft.addColorStop(0, '#000'); soft.addColorStop(0.72, 'rgba(0,0,0,0.92)'); soft.addColorStop(1, 'rgba(0,0,0,0)');
    p.fillStyle = soft; p.fillRect(0, 0, 128, 128);
  }
  c.globalAlpha = strong;
  c.drawImage(spot, x - r, y - r, r * 2, r * 2);
  c.globalAlpha = 1;
}

/** How dark it is, 0 to 1. The light goes slowly; where quick changes are not wanted it also comes slowly. */
function night(s, view) {
  const DARK = view.big ? 0.97 : 0.86;                                             // from the pavement a black glass would look broken
  if (s.done > 0) return 0;
  if (s.look > 0) return DARK * (1 - Math.min(1, s.look / 26));
  if (s.flash <= 0) return DARK;
  const off = Math.min(1, s.flash / 20), on = view.flashes ? 1 : Math.min(1, (WATCH.flash - s.flash) / 24);
  return DARK * (1 - Math.min(off, on));
}

/** Who does what, said once at the beginning to each of the two in their own words. */
function roles({ side, players }) {
  const [a, b] = [players[0]?.initials ?? 'ONE', players[1]?.initials ?? 'THE OTHER'];
  return side === 0 ? `YOU WALK. ${b} HAS THE LAMP` : side === 1 ? `YOU HAVE THE LAMP. ${a} WALKS` : `${a} WALKS. ${b} HAS THE LAMP`;
}

function top(g, s, view) {
  box(g, 0, 0, 320, OVER, C.ink); box(g, 0, OVER - 1.5, 320, 1.5, s.look > 0 ? C.sky : '#3f5c9a');
  if (s.look > 0) {                                                                // a new room says its number up here, so that nothing of the floor is covered
    text(g, `ROOM ${s.n + 1}`, 10, 14, { size: 24, color: C.sky });
    if (view.big) text(g, (s.n === 0 && s.players === 2 && roles(view)) || (NEWS[s.n] ?? 'LOOK AROUND. IT GETS DARK'), 310, 14, { size: 17, align: 'right' });
    return;
  }
  text(g, String(s.score), 10, 14, { size: 24 });
  for (let i = 0; i < 3; i++) { const x = 138 + i * 22; if (i < s.got) { glow(g, x, 14, 12, C.bulb, 0.6); box(g, x - 7, 10, 14, 8, C.bulb, 2); box(g, x - 7, 10, 3.5, 8, '#b4553f', 1); box(g, x + 3.5, 10, 3.5, 8, '#b4553f', 1); } else { g.strokeStyle = C.ash; g.lineWidth = 1; g.strokeRect(x - 6.5, 10.5, 13, 7); } }
  const left = Math.max(0, s.oil / WATCH.full), low = s.oil < 200, tone = low ? C.rose : C.bulb;
  if (view.big) text(g, 'OIL', 212, 14, { size: 18, color: low ? C.rose : C.ash });
  box(g, 238, 8, 74, 12, C.plate, 2); box(g, 239, 9, 72 * left, 10, tone, 2);
  if (low) box(g, 239 + 72 * 0.2, 7, 1.5, 14, C.paper);
}

const LOST = { fall: ['MIND THE HATCH', C.rose], catch: ['IT WAS A CHAIR', C.rose] };
const NEWS = ['THREE FUSES, THEN THE DOOR', undefined, 'DUST SHEETS MOVE IN THE DARK', 'PULL ONE OFF IN THE LIGHT: +75'];

function words(g, s, view) {
  const { note, lost } = s, age = note ? s.t - note.t : 999, ago = lost ? s.t - lost.t : 999;
  if (note && note.name !== 'room' && age < 50) { const y = Math.max(46, note.y - 12 - (view.calm ? 0 : age * 0.25)); text(g, note.name === 'sheet' ? `ONLY A CHAIR +${note.points}` : `+${note.points}`, Math.min(250, Math.max(note.name === 'sheet' ? 70 : 24, note.x)), y, { size: 20, color: C.bulb, align: 'center' }); }
  if (lost && LOST[lost.name] && ago < 70) { const [say, tone] = LOST[lost.name]; const y = lost.y > 130 ? lost.y - 26 : lost.y + 26; box(g, clampX(lost.x) - 70, y - 11, 140, 22, '#0d1020dd', 2); text(g, say, clampX(lost.x), y, { size: 20, color: tone, align: 'center' }); }
  if (s.done > 0) {
    box(g, 60, 92, 200, 62, '#0d1020ee', 3); box(g, 60, 92, 200, 2, C.teal);
    text(g, `ROOM ${s.n + 1} DONE`, 160, 110, { size: 26, color: C.teal, align: 'center' });
    text(g, `+${note.points}   MORE OIL`, 160, 136, { size: 20, align: 'center' });
  } else if (s.got === 3 && s.note?.name === 'fuse' && age >= 20 && age < 130) text(g, 'THE DOOR IS OPEN', 160, 44, { size: 20, color: C.teal, align: 'center' });
}
const clampX = x => Math.min(246, Math.max(74, x));

export function draw(g, s, view) {
  const room = roomOf(s.number, s.n), { fx } = view, key = `${s.number}:${s.n}`;
  if (fx.room !== key) { fx.room = key; fx._still = {}; }                          // the next room: the old picture is of no use any more
  still(g, view, 'floor', p => floor(p, room));
  for (const t of s.boards) { const p = middleOf(t); box(g, p.x - 8, p.y - 8, 16, 16, '#9a6b3f'); for (let i = 0; i < 3; i++) line(g, p.x - 8, p.y - 3 + i * 5, p.x + 8, p.y - 3 + i * 5, '#5a3a24', 1); }
  door(g, s, room, view);
  for (let i = 0; i < 3; i++) if (!s.fuses[i]) { const f = middleOf(room.fuses[i]); fuse(g, f.x, f.y); }
  for (const o of s.sheets) if (o.on) sheet(g, o);
  walker(g, s, view);
  const much = night(s, view);
  if (much > 0) {
    glow(g, s.lx, s.ly, reachOf(s) * 1.15, C.bulb, 0.42);
    darkness(g, s, view, much);
    if (much > 0.4) sparks(g, s, room, view);
    g.globalAlpha = 0.55; g.strokeStyle = view.side === 1 ? C.bulb : '#ffd27a80'; g.lineWidth = view.side === 1 ? 1.8 : 1; g.beginPath(); g.arc(s.lx, s.ly, reachOf(s) - 2, 0, Math.PI * 2); g.stroke(); g.globalAlpha = 1;
  }
  if (view.side >= 0 && (view.side === 0 || s.players === 1)) { const y = s.y - 13 - (view.calm ? 0 : Math.abs(Math.sin(view.t * 4)) * 2); g.fillStyle = C.paper; g.beginPath(); g.moveTo(s.x - 4.5, y - 4); g.lineTo(s.x + 4.5, y - 4); g.lineTo(s.x, y + 2.5); g.closePath(); g.fill(); }
  if (view.side === 1 && s.players === 2) for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const r = reachOf(s) - 2; line(g, s.lx + dx * (r - 6), s.ly + dy * (r - 6), s.lx + dx * (r + 3), s.ly + dy * (r + 3), C.paper, 2); }
  top(g, s, view);
  words(g, s, view);
}
