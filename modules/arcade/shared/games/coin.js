// THE ONLY COIN: a yard with walls, eight directions, one coin. Throw it, let it ricochet, call it back. Owner: W16.2. Rules of the house for games: ../sim.js.
//
// The coin: hand (yours) -> fly (ricochets, slows down) -> lie (where it stopped) -> back (called, straight through walls) -> hand. A thief can take it: taken.
// The parking meters: plain walks at you · plate is iron from the front · bag wants the coin and runs away with it · clock has run out and dashes · twin has two heads.
import { HZ, KEY, axisX, axisY, begin, between, clamp, curve, length, pick, tell, whole } from '../sim.js';

export const YARD = { x0: 12, y0: 38, x1: 308, y1: 230 };
export const GATES = [[12, 134, 1, 0], [308, 134, -1, 0], [160, 38, 0, 1], [160, 230, 0, -1]];      // place and the way in
export const COIN = { speed: 7, slow: 0.072, r: 4, catch: 12, lamps: 3, want: 9, walk: 1.75, body: 6, safe: 110, warn: 45 };
/** What a meter of each kind is worth, and how fast it walks. */
export const KINDS = { plain: [50, 1], plate: [100, 0.8], bag: [80, 1.3], clock: [120, 0.75], twin: [60, 0.85] };

/** The walls inside the yard: a box is [x, y, w, h], a bollard [x, y, r]. Every three waves the next one. */
export const YARDS = [
  [[98, 94, 11], [222, 174, 11]],
  [[82, 82, 24, 20], [214, 82, 24, 20], [82, 166, 24, 20], [214, 166, 24, 20]],
  [[120, 78, 80, 12], [120, 180, 80, 12], [70, 104, 10], [250, 164, 10]],
  [[104, 82, 11], [216, 82, 11], [104, 186, 11], [216, 186, 11], [148, 122, 24, 24]],
];
export const yardOf = wave => YARDS[Math.floor((wave - 1) / 3) % YARDS.length];

const NEW = { 3: 'plate', 4: 'bag', 6: 'clock', 8: 'twin' };
/** What is new in this wave: the kind and what helps against it. The picture says it. */
export const newsOf = wave => ({ plate: ['plate', 'IRON IN FRONT. HIT ITS BACK'], bag: ['bag', 'A THIEF. IT WANTS THE COIN'], clock: ['clock', 'TIME IS UP. IT DASHES'], twin: ['twin', 'TWO HEADS. HIT IT TWICE'] })[NEW[wave]] ?? null;

const HALF = 0.70710678;

/** Pushes a round thing out of the walls. True when it stood in one. */
function outOf(walls, p, r) {
  let hit = false;
  for (const w of walls) {
    if (w.length === 3) {
      const dx = p.x - w[0], dy = p.y - w[1], d = length(dx, dy), least = w[2] + r;
      if (d < least) { hit = true; const k = d > 0.01 ? least / d : 0; p.x = k ? w[0] + dx * k : w[0] + least; p.y = w[1] + dy * k; }
      continue;
    }
    const cx = clamp(p.x, w[0], w[0] + w[2]), cy = clamp(p.y, w[1], w[1] + w[3]), dx = p.x - cx, dy = p.y - cy, d = length(dx, dy);
    if (d >= r) continue;
    hit = true;
    if (d > 0.01) { p.x = cx + dx / d * r; p.y = cy + dy / d * r; continue; }
    const left = p.x - w[0], right = w[0] + w[2] - p.x, up = p.y - w[1], down = w[1] + w[3] - p.y, m = Math.min(left, right, up, down);
    if (m === left) p.x = w[0] - r; else if (m === right) p.x = w[0] + w[2] + r; else if (m === up) p.y = w[1] - r; else p.y = w[1] + w[3] + r;
  }
  return hit;
}

/** One step of a flying coin c { x, y, dx, dy, v }. Returns how often it met a wall. */
export function fly(walls, c) {
  let met = 0;
  for (let half = 0; half < 2; half++) {
    c.x += c.dx * c.v * 0.5; c.y += c.dy * c.v * 0.5;
    const r = COIN.r;
    if (c.x < YARD.x0 + r) { c.x = YARD.x0 + r; if (c.dx < 0) { c.dx = -c.dx; met++; } } else if (c.x > YARD.x1 - r) { c.x = YARD.x1 - r; if (c.dx > 0) { c.dx = -c.dx; met++; } }
    if (c.y < YARD.y0 + r) { c.y = YARD.y0 + r; if (c.dy < 0) { c.dy = -c.dy; met++; } } else if (c.y > YARD.y1 - r) { c.y = YARD.y1 - r; if (c.dy > 0) { c.dy = -c.dy; met++; } }
    for (const w of walls) {
      let nx, ny;
      if (w.length === 3) {
        const dx = c.x - w[0], dy = c.y - w[1], d = length(dx, dy);
        if (d >= w[2] + r || d < 0.01) continue;
        nx = dx / d; ny = dy / d;
        c.x = w[0] + nx * (w[2] + r); c.y = w[1] + ny * (w[2] + r);
      } else {
        const left = c.x - w[0] + r, right = w[0] + w[2] + r - c.x, up = c.y - w[1] + r, down = w[1] + w[3] + r - c.y;
        if (left <= 0 || right <= 0 || up <= 0 || down <= 0) continue;
        const m = Math.min(left, right, up, down);
        nx = ny = 0;
        if (m === left) { nx = -1; c.x -= left; } else if (m === right) { nx = 1; c.x += right; } else if (m === up) { ny = -1; c.y -= up; } else { ny = 1; c.y += down; }
      }
      const along = c.dx * nx + c.dy * ny;
      if (along < 0) { c.dx -= 2 * along * nx; c.dy -= 2 * along * ny; met++; }
    }
  }
  if (met) c.v *= 0.96;
  c.v = Math.max(0, c.v - COIN.slow);
  return met;
}

/** Iron in the way: does a coin that flies like this hit the front of this meter? */
const onIron = (m, dx, dy) => m.kind === 'plate' && dx * m.fx + dy * m.fy < -0.3;

/** Starts a wave: which meters come, in which order. */
export function wave(s, n) {
  if (n > 1 && yardOf(n) !== yardOf(n - 1)) { s.coin.on = 'hand'; tell(s, 'yard'); }
  s.wave = n; s.age = 0; s.rest = 100; s.queue = []; s.meters = []; s.next = 0;
  const kinds = ['plain', 'plain', 'plain'];
  for (const at in NEW) if (n > Number(at)) kinds.push(NEW[at], n > Number(at) + 5 ? NEW[at] : 'plain');
  for (let i = 0, many = Math.min(24, 4 + Math.floor(n * 1.3)); i < many; i++) s.queue.push(pick(s, kinds));
  if (NEW[n]) { s.queue[1] = NEW[n]; if (n > 4) s.queue[4] = NEW[n]; }
  s.gate = whole(s, 0, 3);
  outOf(yardOf(n), s, COIN.body);
}

function enter(s, kind) {
  const [x, y, fx, fy] = GATES[s.gate];
  s.meters.push({ kind, x: x - fx * 10, y: y - fy * 10, fx, fy, in: 24, side: between(s, 0, 1) < 0.5 ? -1 : 1, heads: kind === 'twin' ? 2 : 1, stun: 0, along: 0, again: 0, ax: 0, ay: 0, mood: '', wait: kind === 'clock' ? 70 : 0, has: false });
  const far = [0, 1, 2, 3].filter(i => length(GATES[i][0] - s.x, GATES[i][1] - s.y) > 70);      // never out of a gate beside which you stand
  s.gate = pick(s, far);
}

const inHand = s => { const c = s.coin; c.on = 'hand'; c.met = 0; c.hits = 0; };

function strike(s, m, i, points) {
  const c = s.coin, times = Math.min(8, 1 + c.met + c.hits), sum = points * times;
  c.hits++;
  s.score += sum;
  s.last = { what: 'hit', x: m.x, y: m.y, points: sum, times, met: c.met, t: s.t };
  tell(s, 'hit', times, sum, m.x, m.y);
  if (m.has) m.has = false;
  if (--m.heads > 0) { m.stun = 26; m.x += c.dx * 12; m.y += c.dy * 12; } else s.meters.splice(i, 1);
}

function coinStep(s, walls) {
  const c = s.coin;
  if (c.on === 'fly') {
    const met = fly(walls, c);
    if (met) { c.met += met; tell(s, 'wall', c.met, c.x, c.y); }
    if (c.v < 0.35) { c.on = 'lie'; tell(s, 'lie'); }
  } else if (c.on === 'back') {
    const dx = s.x - c.x, dy = s.y - c.y, d = length(dx, dy);
    c.v = Math.min(8.5, c.v + 0.5);
    if (d <= Math.max(COIN.catch, c.v)) { inHand(s); tell(s, 'catch'); return; }
    c.dx = dx / d; c.dy = dy / d;
    c.x += c.dx * c.v; c.y += c.dy * c.v;
  } else {
    if (c.on === 'lie' && length(s.x - c.x, s.y - c.y) < COIN.catch) { inHand(s); tell(s, 'catch'); }
    return;
  }
  for (let i = s.meters.length - 1; i >= 0; i--) {
    const m = s.meters[i];
    if (m.stun > 18 || length(m.x - c.x, m.y - c.y) > 13) continue;
    if (onIron(m, c.dx, c.dy)) {
      if (c.on === 'back') continue;                                  // a called coin slips past the iron
      const along = c.dx * m.fx + c.dy * m.fy;
      c.dx -= 2 * along * m.fx; c.dy -= 2 * along * m.fy; c.met++; c.v *= 0.9;
      m.stun = 8;
      tell(s, 'iron', c.met, m.x, m.y);
      continue;
    }
    strike(s, m, i, KINDS[m.kind][0]);
  }
}

function hurt(s, x, y) {
  s.lamps--; s.safe = COIN.safe;
  s.last = { what: 'hurt', x: s.x, y: s.y, points: 0, times: 0, met: 0, t: s.t };
  tell(s, 'hurt', x, y);
  if (s.lamps <= 0) { s.over = true; tell(s, 'end'); return; }
  for (const m of s.meters) { const dx = m.x - s.x, dy = m.y - s.y, d = length(dx, dy) || 1; if (d < 60 && !m.has) { m.x += dx / d * 22; m.y += dy / d * 22; m.stun = 40; m.mood = ''; m.wait = 80; outOf(yardOf(s.wave), m, 7); } }
}

/** Where a meter wants to go, as a direction and a speed. */
function wish(s, m, speed) {
  const c = s.coin;
  let tx = s.x, ty = s.y;
  if (m.has) {
    if (s.tug > 0) return [s.x, s.y, 1.5];
    let best = 1e9;
    for (const [x, y, fx, fy] of GATES) { const d = length(x - m.x, y - m.y); if (d < best) { best = d; tx = x - fx * 14; ty = y - fy * 14; } }
    return [tx, ty, 0.85];
  }
  if (m.kind === 'bag') { if (c.on === 'lie') return [c.x, c.y, speed * 1.25]; return [tx, ty, speed * 0.75]; }
  return [tx, ty, speed];
}

function meterStep(s, m, walls, speed) {
  if (m.stun > 0) { m.stun--; return; }
  if (m.in > 0) { m.in--; m.x += m.fx * 0.9; m.y += m.fy * 0.9; return; }
  if (m.kind === 'clock') {
    if (m.wait > 0) m.wait--;
    if (m.mood === '' && m.wait === 0 && length(s.x - m.x, s.y - m.y) < 130) { m.mood = 'aim'; m.wait = 42; tell(s, 'aim'); }
    if (m.mood === 'aim') {
      if (m.wait > 12) { const dx = s.x - m.x, dy = s.y - m.y, d = length(dx, dy) || 1; m.fx = dx / d; m.fy = dy / d; }        // the last fifth of a second it no longer turns
      if (m.wait === 0) { m.mood = 'dash'; m.wait = 34; tell(s, 'dash'); }
      return;
    }
    if (m.mood === 'dash') {
      m.x += m.fx * 3.3; m.y += m.fy * 3.3;
      const x = clamp(m.x, YARD.x0 + 7, YARD.x1 - 7), y = clamp(m.y, YARD.y0 + 7, YARD.y1 - 7), edge = x !== m.x || y !== m.y;
      m.x = x; m.y = y;
      if (outOf(walls, m, 7) || edge || m.wait === 0) { m.mood = ''; m.stun = 50; m.wait = 90; }
      return;
    }
  }
  const [tx, ty, v] = wish(s, m, speed * KINDS[m.kind][1]), dx = tx - m.x, dy = ty - m.y, d = length(dx, dy) || 1;
  const turn = m.kind === 'plate' ? 0.05 : 0.2;                        // iron turns slowly: run round it
  m.fx += (dx / d - m.fx) * turn; m.fy += (dy / d - m.fy) * turn;
  const f = length(m.fx, m.fy) || 1; m.fx /= f; m.fy /= f;
  if (m.again > 0) m.again--;
  if (m.along > 0) { m.along--; m.x += m.ax * v; m.y += m.ay * v; outOf(walls, m, 7); } else {
    const x = m.x += dx / d * v, y = m.y += dy / d * v;
    if (outOf(walls, m, 7)) {                                          // along the wall for a moment, and always the same way round it
      const nx = m.x - x, ny = m.y - y, n = length(nx, ny) || 1;
      if (m.again === 0) { const to = -ny * dx + nx * dy; if (Math.abs(to) > 2) m.side = to < 0 ? -1 : 1; }
      m.ax = -ny / n * m.side; m.ay = nx / n * m.side; m.along = 8; m.again = 90;
    }
  }
  if (!m.has) { m.x = clamp(m.x, YARD.x0 + 7, YARD.x1 - 7); m.y = clamp(m.y, YARD.y0 + 7, YARD.y1 - 7); }
}

function metersStep(s, walls) {
  const c = s.coin, list = s.meters, late = Math.max(0, s.age - 35 * HZ) / (30 * HZ), speed = Math.min(1.45, curve(s.wave - 1, 0.4, 1, 13) * (1 + late));
  for (let i = list.length - 1; i >= 0; i--) {
    const m = list[i];
    meterStep(s, m, walls, speed);
    for (let k = 0; k < i; k++) { const o = list[k], dx = m.x - o.x, dy = m.y - o.y, d = length(dx, dy); if (d < 15 && d > 0.01 && !m.in && !o.in) { const p = (15 - d) / d * 0.25; m.x += dx * p; m.y += dy * p; o.x -= dx * p; o.y -= dy * p; } }
    if (m.kind === 'bag' && !m.has && c.on === 'lie' && !m.stun && length(m.x - c.x, m.y - c.y) < 11) { m.has = true; c.on = 'taken'; s.last = { what: 'taken', x: m.x, y: m.y, points: 0, times: 0, met: 0, t: s.t }; tell(s, 'taken'); }
    if (!m.in && !m.has) outOf(walls, m, 7);                          // pushed by a coin or by a neighbour
    const near = length(m.x - s.x, m.y - s.y);
    if (m.has) {
      c.x = m.x; c.y = m.y;
      if (near < 15) { inHand(s); s.score += 150; s.last = { what: 'mine', x: m.x, y: m.y, points: 150, times: 1, met: 0, t: s.t }; tell(s, 'mine'); list.splice(i, 1); continue; }
      if (m.x < YARD.x0 - 8 || m.x > YARD.x1 + 8 || m.y < YARD.y0 - 8 || m.y > YARD.y1 + 8) { list.splice(i, 1); inHand(s); hurt(s, m.x, m.y); if (s.over) return; s.last.what = 'gone'; }
      continue;
    }
    if (near < 10.5 && s.safe === 0 && m.stun === 0) { hurt(s, m.x, m.y); if (s.over) return; }
  }
}

const DIRS = [[1, 0], [HALF, HALF], [0, 1], [-HALF, HALF], [-1, 0], [-HALF, -HALF], [0, -1], [HALF, -HALF]];
const KEYS = DIRS.map(([x, y]) => (x > 0.1 ? KEY.RIGHT : x < -0.1 ? KEY.LEFT : 0) | (y > 0.1 ? KEY.DOWN : y < -0.1 ? KEY.UP : 0));

/** The keys of somebody who thinks: keeps away from what comes near, throws when one of the eight ways hits, calls the coin through a back. sure: 0 to 1, how good a throw has to be. */
export function think(s, sure = 0.3) {
  const c = s.coin, walls = yardOf(s.wave);
  let px = (160 - s.x) * 0.004, py = (134 - s.y) * 0.004, thief = null, danger = 999;
  for (const m of s.meters) {
    if (m.has) { thief = m; continue; }
    const dx = s.x - m.x, dy = s.y - m.y, d = length(dx, dy) || 1;
    if (d < danger) danger = d;
    if (d < 74) { const k = 26 / (d * d) * (m.kind === 'clock' ? 1.4 : 1); px += dx * k; py += dy * k; }
    if (m.mood === 'aim' || m.mood === 'dash') { const side = -m.fy * dx + m.fx * dy >= 0 ? 1 : -1; px += -m.fy * side * 2; py += m.fx * side * 2; }
  }
  if (thief) { px += (thief.x - s.x) * 0.03; py += (thief.y - s.y) * 0.03; }
  const free = !s.held;
  if (c.on === 'hand' && free && s.t % 4 === 0 && s.meters.length > 0) {
    let best = sure, dir = -1;
    const p = { x: 0, y: 0, dx: 0, dy: 0, v: 0 };
    for (let i = 0; i < 8; i++) {
      p.x = s.x; p.y = s.y; p.dx = DIRS[i][0]; p.dy = DIRS[i][1]; p.v = COIN.speed;
      let met = 0;
      for (let k = 1, on = true; on && k < 40; k++) {
        met += fly(walls, p);
        for (const m of s.meters) {
          if (m.in > 6 || Math.abs(m.x - p.x) > 11 || Math.abs(m.y - p.y) > 11) continue;
          on = false;
          const worth = (onIron(m, p.dx, p.dy) ? 0.02 : 1) * (1 + met * 0.25) * (1 - k / 60);
          if (worth > best) { best = worth; dir = i; }
          break;
        }
      }
    }
    if (dir >= 0) return KEYS[dir] | KEY.A;
  }
  let a = 0;
  if (free && (c.on === 'lie' || (c.on === 'fly' && c.v < 3.4))) a = KEY.A;
  if (free && c.on === 'taken' && s.t % 8 === 0) a = KEY.A;
  if (length(px, py) < 0.3 && danger > 60) return a;
  let best = -9, dir = 0;
  for (let i = 0; i < 8; i++) {
    const x = s.x + DIRS[i][0] * 14, y = s.y + DIRS[i][1] * 14, edge = x < YARD.x0 + 8 || x > YARD.x1 - 8 || y < YARD.y0 + 8 || y > YARD.y1 - 8 ? 1.2 : 0, q = DIRS[i][0] * px + DIRS[i][1] * py - edge;
    if (q > best) { best = q; dir = i; }
  }
  return KEYS[dir] | a;
}

export default {
  id: 'coin', title: 'THE ONLY COIN', color: '#ff7a3d', color2: '#ffd27a',
  line: 'You have one coin. Throw it at the meters, then call it back.',
  controls: { move: 'xy', a: 'Throw, call back' },
  players: 1, longest: 900, ida: 12000,

  start(seed) {
    const s = begin(seed, {
      x: 160, y: 158, fx: 0, fy: -1, coin: { on: 'hand', x: 160, y: 158, dx: 0, dy: -1, v: 0, met: 0, hits: 0 },
      wave: 0, age: 0, rest: 0, queue: [], meters: [], next: 0, gate: 0, lamps: COIN.lamps, safe: 0, tug: 0, want: 0, held: false, walk: 0, last: null,
    });
    wave(s, 1);
    return s;
  },

  step(s, keys) {
    s.t++;
    const down = (keys & KEY.A) !== 0, x = axisX(keys), y = axisY(keys), c = s.coin;
    let walls = yardOf(s.wave);
    if (x || y) {
      const k = x && y ? HALF : 1;
      s.fx = x * k; s.fy = y * k; s.walk++;
      s.x = clamp(s.x + s.fx * COIN.walk, YARD.x0 + COIN.body, YARD.x1 - COIN.body); s.y = clamp(s.y + s.fy * COIN.walk, YARD.y0 + COIN.body, YARD.y1 - COIN.body);
      outOf(walls, s, COIN.body);
    }
    if (down && !s.held) s.want = COIN.want;
    s.held = down;
    if (s.safe > 0) s.safe--;
    if (s.tug > 0) s.tug--;
    if (s.want > 0) {
      s.want--;
      if (c.on === 'hand') { c.on = 'fly'; c.x = s.x; c.y = s.y; c.dx = s.fx; c.dy = s.fy; c.v = COIN.speed; c.met = c.hits = 0; s.want = 0; tell(s, 'throw'); }
      else if (c.on === 'fly' || c.on === 'lie') { c.on = 'back'; c.v = 3; c.met = c.hits = 0; s.want = 0; tell(s, 'call'); }
      else if (c.on === 'taken') { s.tug = 18; s.want = 0; tell(s, 'tug'); }
    }
    coinStep(s, walls);
    if (c.on === 'hand') { c.x = s.x; c.y = s.y; }
    if (s.rest > 0) { s.rest--; if (s.rest === 0) s.next = COIN.warn; return; }
    s.age++;
    metersStep(s, walls);
    if (s.over) return;
    if (s.queue.length > 0) {
      if (s.meters.length < Math.min(10, 3 + Math.floor(s.wave * 0.7)) && --s.next <= 0) { enter(s, s.queue.shift()); s.next = Math.round(curve(s.wave - 1, 88, 34, 8)); }
    } else if (s.meters.length === 0) {
      s.score += 100 * s.wave;
      if (s.wave % 4 === 0 && s.lamps < COIN.lamps) { s.lamps++; tell(s, 'lamp'); }
      s.last = { what: 'wave', x: s.x, y: s.y, points: 100 * s.wave, times: s.wave, met: 0, t: s.t };
      tell(s, 'wave', s.wave);
      wave(s, s.wave + 1);
    }
  },

  /** Plays by itself while nobody is there; it throws a little too soon and dreams more the longer it goes. */
  demo(s) {
    const dreams = (Math.imul(Math.floor(s.t / 30) + 17, 2654435761) >>> 8) % 100 < 14 + s.wave * 6;
    return dreams ? 0 : think(s, 0.25);
  },
};

