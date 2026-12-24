// NIGHT WATCH: a warehouse in the dark. One walks, collects three fuses and finds the door, one moves the lamp above. Everything costs oil. Owner: W16.3.
//
// The floor is 20 x 13 tiles of 16 units, its corner at (0, OVER). A room follows from two numbers (roomOf), so the state holds only what moves and what is gone.
// The dust sheets are only furniture, as long as somebody looks: in the dark they come nearer. Whoever pulls one off in the light is paid for it.
// Alone the lamp goes ahead of the walker. For two, side 0 walks and side 1 has the lamp; either may flash.
import { HZ, KEY, axisX, axisY, begin, clamp, curve, length, random, tell, whole } from '../sim.js';

export const T = 16, WIDE = 20, HIGH = 13, OVER = 30;
export const WATCH = {
  pace: 1.15, lamp: 3.1, body: 5,      // units a step, of the walker and of the lamp; half his width
  light: 50, own: 17,                  // how far the lamp shines, and the small one on his belt
  look: 95,                            // steps the light stays on when a room begins
  flash: 60, done: 80,
  full: 1000, fall: 130, catch: 130, spark: 60, fuse: 40,                  // oil
};
const FLOOR = 0, SHELF = 1, HOLE = 2;
export const TILE = { FLOOR, SHELF, HOLE };
const tileAt = (x, y) => Math.floor((y - OVER) / T) * WIDE + Math.floor(x / T);
export const middleOf = tile => ({ x: (tile % WIDE) * T + 8, y: Math.floor(tile / WIDE) * T + 8 + OVER });
const NEXT = [1, WIDE, -1, -WIDE];

// ── rooms ─────────────────────────────────────────────────────────────────
const rooms = new Map();

/** Steps from a tile to every other one without falling, 255 where nobody comes. */
function flood(tiles, from) {
  const far = new Uint8Array(WIDE * HIGH).fill(255), list = [from];
  far[from] = 0;
  for (let i = 0; i < list.length; i++) for (let k = 0; k < 4; k++) {
    const to = list[i] + NEXT[k];
    if (tiles[to] === FLOOR && far[to] === 255) { far[to] = far[list[i]] + 1; list.push(to); }
  }
  return far;
}

function shelves(g, tiles, kind) {
  const put = (c, r) => { if (c > 1 && c < WIDE - 2 && r > 0 && r < HIGH - 1) tiles[r * WIDE + c] = SHELF; };
  if (kind === 0) {                                                  // long shelves, standing
    for (let c = 4; c < 17; c += 3) { const a = whole(g, 1, 5), b = whole(g, 7, 11); for (let r = 1; r < 12; r++) if (r !== a && r !== b && r !== a + 1) put(c, r); }
  } else if (kind === 1) {                                           // long shelves, lying
    for (let r = 3; r < 11; r += 3) { const a = whole(g, 3, 8), b = whole(g, 11, 16); for (let c = 3; c < 17; c++) if (c !== a && c !== b && c !== a + 1) put(c, r); }
  } else if (kind === 2) {                                           // crates here and there
    for (let i = 0; i < 17; i++) { const c = whole(g, 3, 16), r = whole(g, 1, 11), w = whole(g, 1, 3), h = w > 1 ? whole(g, 1, 2) : whole(g, 1, 3); for (let x = 0; x < w; x++) for (let y = 0; y < h; y++) put(c + x, r + y); }
  } else {                                                           // small rooms
    for (const c of [6, 13]) { const a = whole(g, 1, 3), b = whole(g, 5, 7), d = whole(g, 9, 11); for (let r = 1; r < 12; r++) if (r !== a && r !== b && r !== d) put(c, r); }
    for (const r of [4, 8]) { const a = whole(g, 2, 4), b = whole(g, 8, 11), d = whole(g, 15, 17); for (let c = 1; c < 18; c++) if (c !== a && c !== b && c !== d && c !== a + 1) put(c, r); }
    for (let i = 0; i < 4; i++) put(whole(g, 3, 16), whole(g, 1, 11));
  }
}

function furnish(number, n) {
  const g = { r: (number + Math.imul(n + 1, 2654435761)) >>> 0 }, tiles = new Uint8Array(WIDE * HIGH);
  const start = whole(g, 2, HIGH - 3) * WIDE + 1, door = whole(g, 2, HIGH - 3) * WIDE + WIDE - 1, last = door - 1;
  const kind = n === 0 ? 2 : whole(g, 0, 3);
  let far = null;
  for (let tries = 0; ; tries++) {
    for (let i = 0; i < tiles.length; i++) { const c = i % WIDE, r = (i - c) / WIDE; tiles[i] = c === 0 || r === 0 || c === WIDE - 1 || r === HIGH - 1 ? SHELF : FLOOR; }
    if (tries < 12) shelves(g, tiles, kind);                         // an empty hall is always a way out of bad luck
    for (const t of [start, start + 1, last]) tiles[t] = FLOOR;
    far = flood(tiles, start);
    let many = 0;
    for (const v of far) if (v < 255) many++;
    if (far[last] < 255 && many > 120) break;
  }
  for (let i = 0; i < tiles.length; i++) if (tiles[i] === FLOOR && far[i] === 255) tiles[i] = SHELF;       // what nobody can reach is full of boxes
  const places = () => { const out = []; for (let i = 0; i < tiles.length; i++) if (tiles[i] === FLOOR && far[i] < 255 && far[i] > 4 && i !== last) out.push(i); return out; };
  const near = (a, b) => Math.max(Math.abs(a % WIDE - b % WIDE), Math.abs(Math.floor(a / WIDE) - Math.floor(b / WIDE)));

  // A hatch is open only where everything else can still be reached without it.
  const holes = [], want = Math.min(15, 3 + Math.floor(n * 1.6));
  for (let tries = 0; tries < 90 && holes.length < want; tries++) {
    const list = places(), at = list[whole(g, 0, list.length - 1)];
    if (near(at, last) < 2 || holes.some(h => near(h, at) < 2)) continue;
    tiles[at] = HOLE;
    const now = flood(tiles, start);
    let cut = false;
    for (let i = 0; i < tiles.length && !cut; i++) cut = tiles[i] === FLOOR && now[i] === 255;
    if (cut) tiles[at] = FLOOR; else { holes.push(at); far = now; }
  }

  // Three fuses, far from the way in and from each other.
  const fuses = [], free = places().filter(t => near(t, last) > 2);
  while (fuses.length < 3) {
    let best = -1, where = free[0];
    for (let i = 0; i < 14; i++) { const t = free[whole(g, 0, free.length - 1)], v = Math.min(9, near(t, start), ...fuses.map(f => near(f, t) * 1.3)); if (v > best && !fuses.includes(t)) { best = v; where = t; } }
    if (fuses.includes(where)) where = free.find(t => !fuses.includes(t));
    fuses.push(where);
  }
  const sheets = [], many = n < 2 ? 0 : Math.min(6, 1 + Math.floor((n - 2) * 0.6)), rest = places().filter(t => far[t] > 8 && !fuses.includes(t));
  for (let i = 0; i < 40 && sheets.length < many && rest.length; i++) { const t = rest[whole(g, 0, rest.length - 1)]; if (sheets.every(o => near(o, t) > 3)) sheets.push(t); }
  return { tiles, start, door, last, holes, fuses, sheets, kind, ways: new Map() };
}

/** The room with this number: { tiles, start, door, last: the tile before the door, holes, fuses, sheets }. */
export function roomOf(number, n) {
  const key = `${number}:${n}`;
  let room = rooms.get(key);
  if (!room) { if (rooms.size > 24) rooms.clear(); room = furnish(number, n); rooms.set(key, room); }
  return room;
}
/** How far it is from everywhere to this tile. */
export function waysTo(room, tile) {
  let far = room.ways.get(tile);
  if (!far) { far = flood(room.tiles, tile); room.ways.set(tile, far); }
  return far;
}
/** The next tile on the shortest way, or the tile itself. */
function nextTile(room, from, to) {
  const far = waysTo(room, to);
  let best = from;
  for (let k = 0; k < 4; k++) if (far[from + NEXT[k]] < far[best]) best = from + NEXT[k];
  return best;
}

function enter(s) {
  const room = roomOf(s.number, s.n), at = middleOf(room.start);
  s.x = at.x; s.y = at.y; s.fx = 1; s.fy = 0; s.lx = at.x + 30; s.ly = at.y;
  s.fuses = [0, 0, 0]; s.got = 0; s.boards = []; s.stun = 0; s.flash = 0; s.time = 0;
  s.sheets = room.sheets.map(t => { const p = middleOf(t); return { x: p.x, y: p.y, on: true }; });
  s.look = WATCH.look;
}

// ── light ─────────────────────────────────────────────────────────────────
/** The lamp shines less far when the oil runs out. */
export const reachOf = s => WATCH.light * (s.oil > 200 ? 1 : 0.62 + 0.38 * Math.max(0, s.oil) / 200);
export const isLit = (s, x, y) => s.flash > 0 || s.look > 0 || s.done > 0 || length(x - s.lx, y - s.ly) < reachOf(s) - 3;

function lamp(s, keys2) {
  if (s.players === 2) {
    const dx = axisX(keys2), dy = axisY(keys2), k = dx && dy ? WATCH.lamp * 0.7071 : WATCH.lamp;
    s.lx = clamp(s.lx + dx * k, 6, 314); s.ly = clamp(s.ly + dy * k, OVER + 6, 232);
    return;
  }
  s.lx += (clamp(s.x + s.fx * 36, 6, 314) - s.lx) * 0.11; s.ly += (clamp(s.y + s.fy * 36, OVER + 6, 232) - s.ly) * 0.11;
}

function spend(s, oil, name) { s.oil -= oil; s.lost = { name, t: s.t, x: s.x, y: s.y }; }

// ── the walker ────────────────────────────────────────────────────────────
const solid = (s, room, x, y) => { const t = tileAt(x, y); return room.tiles[t] === SHELF && !(t === room.door && s.got === 3); };
function free(s, room, x, y) { const b = WATCH.body; return !solid(s, room, x - b, y - b) && !solid(s, room, x + b, y - b) && !solid(s, room, x - b, y + b) && !solid(s, room, x + b, y + b); }

function walk(s, room, keys) {
  const dx = axisX(keys), dy = axisY(keys);
  s.going = dx !== 0 || dy !== 0;
  if (!s.going) return;
  const k = dx && dy ? WATCH.pace * 0.7071 : WATCH.pace;
  s.fx = dx && dy ? dx * 0.7071 : dx; s.fy = dx && dy ? dy * 0.7071 : dy;
  const x = s.x + dx * k, y = s.y + dy * k, ox = s.x, oy = s.y;
  if (dx && free(s, room, x, s.y)) s.x = x;
  if (dy && free(s, room, s.x, y)) s.y = y;
  if (s.x !== ox || s.y !== oy) return;
  // He stands at the edge of a gap: a small step to the side, and he fits in.
  const at = middleOf(tileAt(s.x, s.y));
  if (dx && !dy && !solid(s, room, s.x + dx * T, at.y) && Math.abs(at.y - s.y) > 0.01) s.y += clamp(at.y - s.y, -k, k);
  else if (dy && !dx && !solid(s, room, at.x, s.y + dy * T) && Math.abs(at.x - s.x) > 0.01) s.x += clamp(at.x - s.x, -k, k);
  else if (dx && !dy) { const side = Math.floor((s.y - OVER) / T) * T + OVER + 8 < s.y ? 1 : -1; if (Math.abs(s.y - at.y) > 1 && !solid(s, room, s.x + dx * T, s.y + side * T) && !solid(s, room, s.x, s.y + side * T)) s.y += side * k; }
  else if (dy && !dx) { const side = at.x < s.x ? 1 : -1; if (Math.abs(s.x - at.x) > 1 && !solid(s, room, s.x + side * T, s.y + dy * T) && !solid(s, room, s.x + side * T, s.y)) s.x += side * k; }
}

function touch(s, room) {
  const t = tileAt(s.x, s.y), at = middleOf(t);
  if (room.tiles[t] === HOLE && !s.boards.includes(t) && Math.abs(s.x - at.x) < 7 && Math.abs(s.y - at.y) < 7) {
    s.boards.push(t);                                                // nobody falls into the same one twice
    s.x = at.x; s.y = at.y; s.stun = 55;
    spend(s, WATCH.fall, 'fall'); tell(s, 'fall');
    return;
  }
  for (let i = 0; i < 3; i++) {
    if (s.fuses[i]) continue;
    const f = middleOf(room.fuses[i]);
    if (length(f.x - s.x, f.y - s.y) > 11) continue;
    s.fuses[i] = 1; s.got++; s.score += 100; s.oil = Math.min(WATCH.full, s.oil + WATCH.fuse);
    s.note = { name: 'fuse', x: f.x, y: f.y, points: 100, t: s.t };
    tell(s, 'fuse', s.got);
    if (s.got === 3) tell(s, 'open');
  }
  if (s.got === 3 && s.x > (WIDE - 1) * T - 3) {
    const points = 200 + 50 * s.n + Math.max(0, Math.floor(s.oil / 100)) * 10;
    s.score += points; s.done = WATCH.done;
    s.note = { name: 'room', x: 160, y: 120, points, t: s.t };
    tell(s, 'room');
  }
}

// ── the dust sheets ───────────────────────────────────────────────────────
function creep(s, room) {
  const pace = curve(Math.max(0, s.n - 2), 0.36, 0.82, 7), here = tileAt(s.x, s.y);
  let near = 999;
  for (let i = 0; i < s.sheets.length; i++) {
    const o = s.sheets[i];
    if (!o.on) continue;
    const far = length(o.x - s.x, o.y - s.y), lit = isLit(s, o.x, o.y);
    if (far < 11) {
      o.on = false;
      if (lit) { s.score += 75; s.note = { name: 'sheet', x: o.x, y: o.y, points: 75, t: s.t }; tell(s, 'sheet'); } else { s.stun = 45; spend(s, WATCH.catch, 'catch'); tell(s, 'catch'); }
      continue;
    }
    if (lit) continue;
    near = Math.min(near, far);
    if (s.sheets.some((p, k) => k < i && p.on && length(p.x - o.x, p.y - o.y) < 13)) continue;                // one waits for the other
    const own = tileAt(o.x, o.y), to = own === here || room.tiles[here] !== FLOOR ? s : middleOf(nextTile(room, own, here)), dx = to.x - o.x, dy = to.y - o.y, d = length(dx, dy);
    if (d > pace) { o.x += dx / d * pace; o.y += dy / d * pace; } else { o.x = to.x; o.y = to.y; }
  }
  if (near < 60 && s.t % (near < 32 ? 16 : 30) === 0) tell(s, 'creep', near);
}

export default {
  id: 'watch', title: 'NIGHT WATCH', color: '#6aa8ff', color2: '#ffd27a',
  line: 'One walks, one shines. Find three fuses and the door before the oil is gone.',
  controls: { move: 'xy', a: 'Flash' },
  players: 2, mode: 'together', longest: 900, ida: 6800,

  start(seed, opts) {
    const s = begin(seed, { players: opts.players === 2 ? 2 : 1, n: 0, number: 0, x: 0, y: 0, fx: 1, fy: 0, going: false, lx: 0, ly: 0, oil: WATCH.full, fuses: [], got: 0, boards: [], sheets: [], stun: 0, flash: 0, look: 0, done: 0, time: 0, held: 0, note: null, lost: null, why: '' });
    s.number = Math.floor(random(s) * 4294967296);
    enter(s);
    return s;
  },

  step(s, keys, keys2) {
    s.t++;
    const a = (keys | (s.players === 2 ? keys2 : 0)) & KEY.A, press = a && !s.held;
    s.held = a;
    if (s.done > 0) {
      if (--s.done > 0) return;
      s.oil = Math.min(WATCH.full, s.oil + Math.round(curve(s.n, 420, 150, 5)));
      s.n++;
      enter(s);
      return;
    }
    if (s.look > 0) { if (--s.look === 0) tell(s, 'dark'); lamp(s, keys2); return; }
    const room = roomOf(s.number, s.n);
    s.time++;
    if (s.flash > 0) s.flash--;
    else if (press) { spend(s, WATCH.spark, 'spark'); s.flash = WATCH.flash; tell(s, 'flash'); }
    if (s.stun > 0) s.stun--; else { walk(s, room, keys); touch(s, room); }
    lamp(s, keys2);
    if (s.done > 0) return;
    if (s.stun === 0) creep(s, room);
    s.oil -= curve(s.n, 0.27, 0.5, 9);
    if (s.oil <= 0) { s.oil = 0; s.over = true; s.why = 'oil'; tell(s, 'end'); return; }
    if (s.oil < 200 && s.t % 60 === 0) tell(s, 'low');
  },

  /** Side 0 knows the way and walks it, sometimes it stops to think. Side 1 shines ahead of it, or at the sheet that is nearest. */
  demo(s, side) {
    if (s.look > 0 || s.done > 0) return 0;
    const room = roomOf(s.number, s.n), here = tileAt(s.x, s.y);
    if (side === 1) {
      let x = s.x + s.fx * 30, y = s.y + s.fy * 30;
      for (const o of s.sheets) if (o.on && length(o.x - s.x, o.y - s.y) < 62) { x = (o.x + s.x) / 2; y = (o.y + s.y) / 2; break; }
      return (x - s.lx > 4 ? KEY.RIGHT : x - s.lx < -4 ? KEY.LEFT : 0) | (y - s.ly > 4 ? KEY.DOWN : y - s.ly < -4 ? KEY.UP : 0);
    }
    const behind = s.sheets.some(o => o.on && length(o.x - s.x, o.y - s.y) < 26 && !isLit(s, o.x, o.y));
    const flash = !s.held && s.flash === 0 && s.oil > 150 && (behind || (s.time % 420 === 200 && s.got < 3)) ? KEY.A : 0;
    if (s.stun > 0 || s.time % 200 > 165) return flash;
    let to = room.last, best = 999;
    for (let i = 0; i < 3; i++) if (!s.fuses[i]) { const d = waysTo(room, room.fuses[i])[here]; if (d < best) { best = d; to = room.fuses[i]; } }
    if (s.got === 3 && here === room.last) return flash | KEY.RIGHT;
    const p = here === to ? middleOf(to) : middleOf(nextTile(room, here, to)), dx = p.x - s.x, dy = p.y - s.y;
    return flash | (Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? KEY.RIGHT : KEY.LEFT) : dy > 0 ? KEY.DOWN : KEY.UP);
  },
};
