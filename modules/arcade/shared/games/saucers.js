// SIXTEEN SAUCERS: a waiter, saucers that slide out of hatches in the ceiling, and a pile that sways. Owner: W16.2. Rules of the house for games: ../sim.js.
//
// The balance is real: every saucer lies where it was caught, the pile bends like a rod when the waiter starts or stops, and as soon as the weight above
// any saucer hangs over its edge, the pile goes. So one can walk softly, stop in the rhythm of the pile, or catch the next saucer on the light side.
import { HZ, KEY, axisX, begin, between, clamp, curve, tell, whole } from '../sim.js';

export const CAFE = {
  floor: 214, tray: 172, high: 7,                 // units: the floor, the tray, the height of one saucer
  most: 16, half: 15, small: 11,                  // how far the weight may hang over, for a saucer and for a small one
  x0: 26, x1: 294, left: 54, right: 266,          // how far one can walk, and where the counters begin
  walk: 2.5, push: 0.2, reach: 20,                // reach: a saucer this far from the middle of the pile is still caught
  lamps: 3, broken: 4, hatch: 30, hour: 18 * HZ,
};
/** What a pile is worth: the square of its height, a golden saucer counts double, and sixteen are a feast. */
export const worth = (n, gold = 0) => (n + gold) * (n + gold) * 10 + (n >= CAFE.most ? 1500 : 0);
export const newsOf = level => ['', 'THEY SLIDE NOW', 'THE CAT. STAND STILL FOR IT', 'SMALL ONES', 'A DRAUGHT', '', 'RUSH HOUR'][level] ?? '';

const bend = i => i * i / 64;
/** How far saucer i (1 is the lowest) lies from the hand of the waiter. */
export function leanOf(s, i) {
  let x = 0;
  for (let k = 0; k < i; k++) x += s.pile[k].off;
  return x + s.bend * bend(i);
}

/** How near the pile is to falling: the worst place in it, 0 is upright, 1 is over the edge; the sign says to which side. */
function risk(s) {
  const n = s.pile.length;
  let sum = 0, top = 0, worst = 0;
  for (let k = 0; k < n; k++) top += s.pile[k].off;
  for (let i = n; i >= 1; i--) {
    const x = top + s.bend * bend(i);
    sum += x;
    top -= s.pile[i - 1].off;
    const under = i === 1 ? 0 : top + s.bend * bend(i - 1), half = i > 1 && s.pile[i - 2].kind === 'small' ? CAFE.small : CAFE.half;
    const r = (sum / (n - i + 1) - under) / half;
    if (Math.abs(r) > Math.abs(worst)) worst = r;
  }
  return worst;
}

function nextSaucer(s) {
  const level = s.level, slide = level >= 1 ? curve(level, 0.3, 1.7, 6) * between(s, 0.4, 1) : 0, wide = s.t < 60 ? 12 : level === 0 ? 90 : 150;       // the first one comes to whoever stands still
  const x = clamp(s.lastX + between(s, -wide, wide), 46, 274), dice = between(s, 0, 1);
  s.lastX = x;
  s.falling.push({ x, y: 30, vx: between(s, 0, 1) < 0.5 ? -slide : slide, vy: curve(level, 1.15, 3, 7), wait: CAFE.hatch, kind: dice < 0.08 ? 'gold' : level >= 3 && dice < 0.3 ? 'small' : 'plain' });
}

function lose(s, what) {
  s.lamps--; s.broken = 0;
  s.last = { what, points: 0, n: s.pile.length, x: s.x, side: s.risk < 0 ? -1 : 1, t: s.t };
  tell(s, 'crash', s.pile.length, s.risk < 0 ? -1 : 1);
  s.fell = what === 'pile' ? s.pile : [];
  s.pile = []; s.bend = s.swing = s.v = s.risk = s.tip = 0; s.falling = []; s.next = 40; s.wait = 55;
  if (s.lamps <= 0) { s.over = true; tell(s, 'end'); }
}

function putDown(s) {
  const n = s.pile.length, points = worth(n, s.pile.filter(p => p.kind === 'gold').length);
  s.score += points; s.served++; s.best = Math.max(s.best, n);
  s.last = { what: n >= CAFE.most ? 'feast' : 'served', points, n, x: s.x, side: s.x < 160 ? -1 : 1, t: s.t };
  tell(s, n >= CAFE.most ? 'feast' : 'served', n, points);
  if (n >= CAFE.most && s.lamps < CAFE.lamps) { s.lamps++; tell(s, 'lamp'); }
  s.shelf = s.pile; s.shelfAt = s.x < 160 ? -1 : 1; s.pile = []; s.bend = s.swing = s.risk = s.tip = 0; s.broken = 0; s.want = 0;
}

function saucersFall(s) {
  if (s.next > 0) s.next--;
  if (s.next === 0) { nextSaucer(s); s.next = Math.round(curve(s.level, 96, 40, 6)); }
  const n = s.pile.length, topY = CAFE.tray - n * CAFE.high, topX = s.x + leanOf(s, n);
  for (let i = s.falling.length - 1; i >= 0; i--) {
    const p = s.falling[i];
    if (p.wait > 0) { p.wait--; if (p.wait === 0) tell(s, 'slide', p.x); continue; }
    const before = p.y;
    p.y += p.vy; p.x += p.vx;
    if (p.x < 40 || p.x > 280) { p.vx = -p.vx; p.x = clamp(p.x, 40, 280); }
    if (n < CAFE.most && before <= topY + 3 && p.y >= topY - 1) {
      const off = p.x - topX;
      if (Math.abs(off) <= CAFE.reach) {
        s.falling.splice(i, 1);
        s.pile.push({ off: Math.abs(off) < 2.5 ? 0 : off * 0.62, kind: p.kind });
        s.swing += off * 0.004;
        tell(s, p.kind === 'gold' ? 'gold' : 'catch', s.pile.length, p.x, topY);
        if (s.pile.length === CAFE.most) tell(s, 'sixteen');
        return;
      }
    }
    if (p.y >= CAFE.floor) {
      s.falling.splice(i, 1);
      s.broken++;
      tell(s, 'smash', s.broken, p.x);
      if (s.broken >= CAFE.broken) { lose(s, 'floor'); return; }
    }
  }
}

/** The cat crosses the room. It walks round a waiter who stands still, and between the legs of one who does not. */
function catWalks(s) {
  const c = s.cat;
  if (!c) { if (s.level >= 2 && --s.catIn <= 0) { const side = between(s, 0, 1) < 0.5 ? -1 : 1; s.cat = { x: side < 0 ? -14 : 334, dir: -side, v: 0.9, wait: 60, met: false }; s.catIn = whole(s, 9, 15) * HZ; tell(s, 'meow'); } return; }
  if (c.wait > 0) { c.wait--; return; }
  c.x += c.dir * c.v;
  if (!c.met && Math.abs(c.x - s.x) < 13 && Math.abs(s.v) > 0.7) { c.met = true; c.v = 3.4; s.swing += (s.v > 0 ? 1 : -1) * 0.42; s.v *= 0.2; s.last = { what: 'cat', points: 0, n: 0, x: s.x, side: 1, t: s.t }; tell(s, 'cat', c.x); }
  if (c.x < -20 || c.x > 340) s.cat = null;
}

function draught(s) {
  const w = s.wind;
  if (!w) { if (s.level >= 4 && --s.windIn <= 0) { s.wind = { dir: between(s, 0, 1) < 0.5 ? -1 : 1, wait: 75, left: 120 }; s.windIn = whole(s, 10, 16) * HZ; tell(s, 'window'); } return 0; }
  if (w.wait > 0) { w.wait--; if (w.wait === 0) tell(s, 'wind'); return 0; }
  if (--w.left <= 0) { s.wind = null; return 0; }
  return w.dir * curve(s.level - 4, 0.0065, 0.013, 6);
}

/** The keys of somebody who thinks. goal: how high the pile gets before it goes to a counter. soft: 0 to 1, how much care for the sway. */
export function think(s, goal, soft = 1) {
  if (s.wait > 0) return 0;
  const n = s.pile.length, lean = leanOf(s, n), topY = CAFE.tray - n * CAFE.high, stop = s.v * Math.abs(s.v) / (2 * CAFE.push), c = s.cat;
  if (c && !c.met && c.wait === 0 && Math.abs(c.x - s.x) < 30 && n > 2 && soft > 0) return 0;
  let to = s.x, a = 0;
  if (n > 0 && (n >= goal || (Math.abs(s.risk) > 0.8 && n > 2) || (s.broken >= CAFE.broken - 1 && n > 1))) {
    to = s.x < 160 ? CAFE.left - 8 : CAFE.right + 8;
    if (s.x <= CAFE.left || s.x >= CAFE.right) return s.held ? 0 : KEY.A;
  } else {
    let first = 1e9;
    for (const p of s.falling) {
      const time = p.wait + (topY - p.y) / p.vy;
      if (p.y > topY || time >= first || Math.abs(p.x - s.x) > (time + 20) * CAFE.walk) continue;
      first = time;
      let x = p.x + p.vx * Math.max(0, time - p.wait);
      if (x < 40) x = 80 - x; else if (x > 280) x = 560 - x;
      to = x - lean + clamp(s.risk * CAFE.half * 0.9, -10, 10) * soft;
    }
  }
  const way = to - s.x - stop;
  if (Math.abs(way) > 4 || Math.abs(s.v) > 1.2) a = way > 2 ? KEY.RIGHT : way < -2 ? KEY.LEFT : 0;
  else if (soft > 0 && n > 5 && Math.abs(s.swing) > 0.1) a = s.swing > 0 ? KEY.RIGHT : KEY.LEFT;             // a small step after the pile takes the sway out of it
  return a;
}

export default {
  id: 'saucers', title: 'SIXTEEN SAUCERS', color: '#6aa8ff', color2: '#f5ecdd',
  line: 'Catch saucers, keep the pile upright, put it on a counter before it falls.',
  controls: { move: 'x', a: 'Put down' },
  players: 1, longest: 900, ida: 5000,

  start(seed) {
    const s = begin(seed, {
      x: 160, v: 0, bend: 0, swing: 0, risk: 0, tip: 0, pile: [], falling: [], next: 20, lastX: 160, level: 0, served: 0, best: 0, broken: 0,
      lamps: CAFE.lamps, wait: 0, want: 0, held: false, cat: null, catIn: 3 * HZ, wind: null, windIn: 3 * HZ, shelf: [], shelfAt: 1, fell: [], walk: 0, last: null,
    });
    return s;
  },

  step(s, keys) {
    s.t++;
    const down = (keys & KEY.A) !== 0, fresh = down && !s.held;
    s.held = down;
    if (s.t % CAFE.hour === 0) { s.level++; tell(s, 'hour', s.level); }
    if (s.wait > 0) { s.wait--; return; }

    const before = s.v, x = axisX(keys);
    if (x) s.v = clamp(s.v + x * CAFE.push * (x * s.v < 0 ? 1.6 : 1), -CAFE.walk, CAFE.walk); else s.v = Math.abs(s.v) <= CAFE.push ? 0 : s.v - Math.sign(s.v) * CAFE.push;
    s.x += s.v;
    if (s.x < CAFE.x0 || s.x > CAFE.x1) { s.x = clamp(s.x, CAFE.x0, CAFE.x1); s.v = 0; }
    s.walk += Math.abs(s.v);

    const n = s.pile.length, wind = draught(s);
    if (n > 0) {
      const stiff = curve(n, 0.02, 0.0012, 7);
      s.swing += -stiff * s.bend - 0.022 * s.swing - (s.v - before) * 0.064 * (0.35 + n / 12) + wind + (s.risk > 1 ? 0.03 : s.risk < -1 ? -0.03 : 0);
      s.bend += s.swing;
      s.risk = risk(s);
      if (Math.abs(s.risk) > 0.72 && s.t % 14 === 0) tell(s, 'rattle', Math.abs(s.risk));
      s.tip = Math.abs(s.risk) > 1 ? s.tip + 1 : Math.max(0, s.tip - 1);
      if (s.tip > 9) { lose(s, 'pile'); return; }
    }

    if (fresh) { s.want = 16; if (n > 0 && s.x > CAFE.left + 40 && s.x < CAFE.right - 40) { s.last = { what: 'where', points: 0, n, x: s.x, side: 1, t: s.t }; tell(s, 'where'); } }
    if (s.want > 0) { s.want--; if (n > 0 && (s.x <= CAFE.left || s.x >= CAFE.right)) putDown(s); }
    saucersFall(s);
    if (!s.over) catWalks(s);
  },

  /** Serves by itself while nobody is there, and is now and then too proud. */
  demo(s) {
    const dreams = (Math.imul(Math.floor(s.t / 24) + 17, 2654435761) >>> 8) % 100 < 24 + s.level * 6;
    return dreams ? 0 : think(s, [6, 9, 5, 12, 7, 16, 8][s.served % 7], s.level < 3 ? 1 : 0.4);
  },
};
