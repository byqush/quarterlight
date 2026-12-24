// How LAMPLIGHTERS looks and sounds: a town from above, at night, and the light in its streets is the score. Owner: W16.3. Pattern: tram.js.
// Amber lamps are round and teal ones are diamonds, and so are the two who light them.
import { C, box, disc, glow, line, still, text } from '../paint.js';
import { COLS, LAMPS, WAYS, placeOf, planOf, rivalOf } from '../../shared/games/lamps.js';

export const SOUNDS = {
  go: { notes: [[523, 70], [784, 140]], wave: 'triangle', volume: 0.45 },
  light: { notes: [[880, 35], [1320, 55]], wave: 'triangle', volume: 0.3, by: side => (side ? 0.6 : 1) },
  throw: { notes: [[300, 60], [1500, 200]], wave: 'sawtooth', slide: true, volume: 0.35, by: side => (side ? 0.75 : 1) },
  stun: { notes: [[190, 70], [150, 70], [190, 90]], volume: 0.4 },
  full: { notes: [[1175, 40], [1568, 80]], wave: 'sine', volume: 0.35, by: side => (side ? 0.8 : 1) },
  empty: { notes: [[140, 50]], volume: 0.22 },
  tick: { notes: [[988, 45]], volume: 0.3 },
  extra: { notes: [[660, 90], [660, 90], [880, 200]], wave: 'triangle', volume: 0.5 },
  bell: { notes: [[1047, 160], [1047, 160], [1319, 420]], wave: 'triangle', volume: 0.55 },
  beaten: { notes: [[523, 160], [415, 160], [311, 380]], wave: 'triangle', volume: 0.5 },
  end: { notes: [[392, 140], [311, 140], [233, 360]], wave: 'triangle', volume: 0.45 },
};

const TONE = [C.bulb, C.teal], HOT = [C.hot, '#d5fff8'];
const STREET = 17;
const ROOFS = ['#2b2146', '#33264c', '#262042', '#3a2a49', '#2f2540', '#241d3d'];
const rnd = i => { const v = Math.sin(i * 127.1) * 43758.5453; return v - Math.floor(v); };

function diamond(g, x, y, r, color) { g.fillStyle = color; g.beginPath(); g.moveTo(x, y - r); g.lineTo(x + r, y); g.lineTo(x, y + r); g.lineTo(x - r, y); g.closePath(); g.fill(); }
const mark = (g, side, x, y, r, color) => { if (side) diamond(g, x, y, r * 1.28, color); else disc(g, x, y, r, color); };

function along(g, plan, width, color) {
  g.strokeStyle = color; g.lineWidth = width; g.lineCap = 'round';
  g.beginPath();
  for (const st of plan.streets) { const c = st.n % COLS, r = (st.n - c) / COLS, x = plan.xs[c], y = plan.ys[r]; g.moveTo(x, y); g.lineTo(x + WAYS[st.d][0] * st.long, y + WAYS[st.d][1] * st.long); }
  g.stroke();
}

function streets(g, plan) {
  box(g, 0, 0, 320, 240, '#0c0b19');
  along(g, plan, STREET, '#4a4066');
  along(g, plan, STREET - 2, '#221d38');
  for (const st of plan.streets) {                                    // cobbles, two rows of them
    const c = st.n % COLS, r = (st.n - c) / COLS, x = plan.xs[c], y = plan.ys[r];
    for (let p = 2; p < st.long; p += 5) for (const o of [-4, 1]) { if (st.d === 0) box(g, x + p, y + o, 3.6, 3.2, rnd(p + st.n + o) > 0.5 ? '#2e2748' : '#29233f'); else box(g, x + o, y + p, 3.2, 3.6, rnd(p + st.n + o) > 0.5 ? '#2e2748' : '#29233f'); }
  }
}

/** The houses, with the streets cut out of them: light on the street lies under them, so that it ends at the walls. */
function roofs(g, plan) {
  const xs = [-12, ...plan.xs, 332], ys = [20, ...plan.ys, 252];
  for (let r = 0; r < ys.length - 1; r++) for (let c = 0; c < xs.length - 1; c++) {
    const i = r * 11 + c + plan.xs[1] * 3, x = xs[c], y = ys[r], w = xs[c + 1] - x, h = ys[r + 1] - y, cut = 0.35 + rnd(i) * 0.3, lying = rnd(i + 5) > 0.5;
    const parts = lying ? [[x, y, w * cut, h], [x + w * cut, y, w * (1 - cut), h]] : [[x, y, w, h * cut], [x, y + h * cut, w, h * (1 - cut)]];
    parts.forEach(([px, py, pw, ph], k) => {
      box(g, px, py, pw + 0.5, ph + 0.5, ROOFS[Math.floor(rnd(i * 3 + k) * ROOFS.length)]);
      const long = pw > ph;                                            // a ridge, one side of the roof catches the last of the dusk
      if (long) box(g, px, py, pw + 0.5, ph / 2, '#ffffff0c'); else box(g, px, py, pw / 2, ph + 0.5, '#ffffff0c');
      line(g, long ? px + 3 : px + pw / 2, long ? py + ph / 2 : py + 3, long ? px + pw - 3 : px + pw / 2, long ? py + ph / 2 : py + ph - 3, '#0c0b1966', 1);
      const mx = px + pw * (0.3 + rnd(i + k) * 0.4), my = py + ph * (0.3 + rnd(i + k + 9) * 0.4);
      if (rnd(i * 7 + k) > 0.62) { box(g, mx, my, 5, 4, '#e0a45c'); line(g, mx + 2.5, my, mx + 2.5, my + 4, '#5a3a3a', 0.7); } else if (rnd(i * 7 + k) < 0.3) { box(g, mx, my, 4, 4, '#17132a'); box(g, mx, my, 4, 1.2, '#5a4a6c'); }
    });
  }
  g.globalCompositeOperation = 'destination-out';
  along(g, plan, STREET, '#000');
  g.globalCompositeOperation = 'source-over';
  g.globalAlpha = 0.5;
  box(g, 0, 28, 320, 5, '#0c0b19');
  g.globalAlpha = 1;
}

function beam(g, s, side, soft) {
  const b = s.who[side].beam, age = b ? s.t - b[4] : 99;
  if (age >= LAMPS.beam) return;
  const k = 1 - age / LAMPS.beam;
  g.lineCap = 'round';
  g.globalAlpha = k * (soft ? 0.5 : 0.75); line(g, b[0], b[1], b[2], b[3], TONE[side], 13);
  g.globalAlpha = k * (soft ? 0.6 : 1); line(g, b[0], b[1], b[2], b[3], HOT[side], 5 * k + 1);
  g.globalAlpha = 1;
}

/** Somebody stands before a wall: arrows show the ways that are open. */
function ways(g, view, plan, w, x, y) {
  const a = 17 + (view.calm ? 0 : Math.sin(view.t * 6) * 1.5);
  for (let d = 0; d < 4; d++) {
    if (!(plan.open[w.r * COLS + w.c] & (1 << d))) continue;
    const [ax, ay] = WAYS[d], px = x + ax * a, py = y + ay * a;
    g.fillStyle = C.paper; g.beginPath(); g.moveTo(px + ax * 5, py + ay * 5); g.lineTo(px - ay * 5, py + ax * 5); g.lineTo(px + ay * 5, py - ax * 5); g.closePath(); g.fill();
  }
}

function figure(g, s, view, plan, side) {
  const w = s.who[side], { x, y } = placeOf(plan, w), [dx, dy] = WAYS[w.d], stun = w.stun > 0, tone = TONE[side], own = view.side === side;
  glow(g, x, y, 24, tone, stun ? 0.2 : 0.75);
  if (!stun) { g.globalAlpha = 0.32; g.fillStyle = HOT[side]; g.beginPath(); g.moveTo(x, y); g.lineTo(x + dx * 22 - dy * 7, y + dy * 22 + dx * 7); g.lineTo(x + dx * 22 + dy * 7, y + dy * 22 - dx * 7); g.closePath(); g.fill(); g.globalAlpha = 1; }
  mark(g, side, x, y, 7.6, C.well);
  mark(g, side, x, y, 6, stun ? C.ash : tone);
  disc(g, x + dx * 2.4, y + dy * 2.4, 2.2, C.well);
  // How far the lantern is charged again, as a ring that closes
  const full = w.charge >= LAMPS.charge;
  g.strokeStyle = full ? C.paper : '#ffffff30'; g.lineWidth = 1.6; g.beginPath(); g.arc(x, y, 11, 0, Math.PI * 2); g.stroke();
  if (!full) { g.strokeStyle = tone; g.beginPath(); g.arc(x, y, 11, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * w.charge / LAMPS.charge); g.stroke(); }
  if (stun) for (let i = 0; i < 3; i++) { const a = (view.calm ? 0 : view.t * 5) + i * 2.1; disc(g, x + Math.cos(a) * 10, y - 9 + Math.sin(a) * 3, 1.6, C.paper); }
  if (!own) return;
  if (w.p === 0 && s.phase === 'play' && !stun) { ways(g, view, plan, w, x, y); return; }
  const way = y < 58 ? -1 : 1, tip = y - way * (17 + (view.calm ? 0 : Math.abs(Math.sin(view.t * 4)) * 2));      // in the topmost street the sign stands below the figure
  g.fillStyle = C.paper; g.beginPath(); g.moveTo(x - 5, tip - 4 * way); g.lineTo(x + 5, tip - 4 * way); g.lineTo(x, tip + 3 * way); g.closePath(); g.fill();
}

const nameOf = (s, view, side) => (side && s.players === 1 ? rivalOf(s.round).name : view.players[side]?.initials ?? ['AMBER', 'TEAL'][side]);

function top(g, s, view) {
  const [a, b] = s.many, all = s.own.length;
  box(g, 0, 0, 320, 27, C.ink);
  mark(g, 0, 12, 13, 5, C.bulb); mark(g, 1, 308, 13, 5, C.teal);
  text(g, String(a), 23, 14, { size: 26, color: C.bulb });
  text(g, String(b), 297, 14, { size: 26, color: C.teal, align: 'right' });
  if (view.big) { text(g, nameOf(s, view, 0), 50, 14, { size: 18, color: C.paper }); text(g, nameOf(s, view, 1), 270, 14, { size: 18, color: C.paper, align: 'right' }); }
  const left = Math.ceil(s.clock / 60), extra = s.extra > 0 && s.phase === 'play';
  text(g, s.phase === 'bell' ? 'BELL' : extra ? 'NEXT LAMP' : `0:${String(left).padStart(2, '0')}`, 160, 14, { size: extra ? 22 : 24, color: left <= 5 && s.phase === 'play' ? C.rose : C.phosphor, align: 'center' });
  if (s.players === 2) for (let i = 0; i < 4; i++) { const side = i >> 1, x = side ? 212 - (i & 1) * 10 : 108 + (i & 1) * 10; mark(g, side, x, 14, 2.8, s.sides[side] > (i & 1) ? TONE[side] : C.plate); }
  box(g, 0, 27, 320, 4, C.plate);
  box(g, 0, 27, 320 * a / all, 4, C.bulb); box(g, 320 - 320 * b / all, 27, 320 * b / all, 4, C.teal);
  box(g, 159, 26, 2, 6, C.paper);
}

function panel(g, y, h, tone) { box(g, 46, y, 228, h, '#0d1020ee', 3); box(g, 46, y, 228, 2, tone); }

function card(g, s, view) {
  if (s.phase === 'ready') {
    const left = s.hold / LAMPS.ready, two = s.players === 2;
    panel(g, 94, 72, C.bulb);
    text(g, `ROUND ${s.round}${two ? ' OF 3' : ''}`, 160, 114, { size: 28, color: C.bulb, align: 'center' });
    text(g, two ? `${nameOf(s, view, 0)} AGAINST ${nameOf(s, view, 1)}` : `AGAINST ${nameOf(s, view, 1)}`, 160, 140, { size: 22, align: 'center' });
    box(g, 66, 156, 188 * left, 3, C.phosphor);
    return;
  }
  if (s.phase !== 'bell') return;
  const { won, many, points, t } = s.last, two = s.players === 2, tone = won < 0 ? C.ash : TONE[won], more = Math.abs(many[0] - many[1]);
  const mine = view.side >= 0 ? view.side : 0, who = won < 0 ? 'NOBODY LEADS' : (won === mine && view.side >= 0) || (won === 0 && !two) ? (view.side < 0 ? 'AMBER WINS' : 'YOU WIN THE ROUND') : `${nameOf(s, view, won)} WINS`;
  if (view.big && s.t - t < 24 && s.over === false) return;                     // first the town, then the words
  panel(g, 78, 104, tone);
  text(g, who, 160, 97, { size: 26, color: tone, align: 'center' });
  text(g, String(many[0]), 132, 126, { size: 40, color: C.bulb, align: 'right' }); text(g, String(many[1]), 188, 126, { size: 40, color: C.teal, align: 'left' });
  mark(g, 0, 146, 126, 4.5, C.bulb); mark(g, 1, 174, 126, 4.5, C.teal);
  let below;
  if (two) below = `ROUNDS ${s.sides[0]} TO ${s.sides[1]}`;
  else below = won === 0 ? `+${points}   NEXT: ${rivalOf(s.round + 1).name}` : `BY ${more} ${more === 1 ? 'LAMP' : 'LAMPS'}   ROUND ${s.round}`;
  text(g, below, 160, 162, { size: 20, align: 'center' });
}

export function draw(g, s, view) {
  const plan = planOf(s.plan), { fx } = view;
  if (fx.plan !== s.plan) { fx.plan = s.plan; fx._still = {}; }                  // another town: the old pictures are of no use any more
  still(g, view, 'streets', p => streets(p, plan));
  const wave = view.calm || !view.flashes ? 0 : 1;
  for (let i = 0; i < s.own.length; i++) {
    const side = s.own[i];
    if (side < 0) continue;
    const l = plan.lamps[i], age = s.t - s.lit[i], fresh = age < 22 ? (1 - age / 22) * wave : 0;
    glow(g, l.x, l.y, 26 + fresh * 16, TONE[side], 0.72 + fresh * 0.28);
  }
  beam(g, s, 0); beam(g, s, 1);
  still(g, view, 'roofs', p => roofs(p, plan));
  if (view.big) for (let i = 0; i < s.own.length; i++) if (s.own[i] >= 0) glow(g, plan.lamps[i].x, plan.lamps[i].y, 30, TONE[s.own[i]], 0.13);        // a little of it climbs the walls
  for (let i = 0; i < s.own.length; i++) {
    const side = s.own[i], { x, y } = plan.lamps[i];
    if (side < 0) { disc(g, x, y, 2.9, '#0c0b19'); disc(g, x, y, 1.9, C.ash); continue; }
    mark(g, side, x, y, 4, TONE[side]); mark(g, side, x, y, 2.2, HOT[side]);
  }
  beam(g, s, 0, true); beam(g, s, 1, true);
  const first = view.side === 0 ? 1 : 0;                                        // one's own figure on top
  figure(g, s, view, plan, first); figure(g, s, view, plan, 1 - first);
  top(g, s, view);
  card(g, s, view);
}
