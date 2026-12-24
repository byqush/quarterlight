// The racing shelf for builders: pieces of road, arches, checkpoints and a cart stand, and how a pile of them becomes a track. Owner: W14.5.
//
// Every piece begins and ends level, 10 m wide, and lies on a grid of 16 m, so whatever is put together with quarter turns also closes to a ring. A piece is a
// Ribbon in its own space, made once; a prop only turns and moves a copy of it. Yaw 0: the road runs from +Z to -Z, away from whoever puts it down.
import { PROP } from '../ids.js';
import { Ribbon, quatOf } from '../ribbon.js';
import { gateOn } from '../track.js';

const W = 10, CURL = 0.2, LIFT = 0.25;       // metres wide; how far the edges stand up; metres the surface lies above the ground it is put on
const JOINT = 0.3;                           // metres between two ends that count as one
const MAGNET = 10, NUDGE = 1.5;              // metres from which a new piece clicks onto an open end, and one that is moved
const ARCH = 13, ARCH_HIGH = 9;              // the opening of a gate that stands on no road
const EVERY = 42;                            // metres between two checkpoints a closed road gets by itself
const SLOTS = 8, ROW = 5.5, FIRST = 5;       // the grid, as in track.js
const TAU = Math.PI * 2;

export const RACING = 'Racing';
const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v), soft = t => t * t * (3 - 2 * t);
const wrap = a => { const v = ((a % TAU) + TAU) % TAU; return TAU - v < 1e-6 ? 0 : v; };
const apart = (a, b) => { const d = Math.abs(wrap(a - b)); return Math.min(d, TAU - d); };
const tidy = v => Math.round(v * 1e4) / 1e4;
const headingOf = (x, z) => Math.atan2(-x, -z);

// ── the pieces, each in its own space ───────────────────────────────────────
const P = (x, z, more = {}) => ({ x, y: LIFT, z, ...more });
const straightPoints = half => [P(0, half), P(0, half - 1.5), P(0, 0), P(0, 1.5 - half), P(0, -half)];

/** A quarter turn to the right with a little bank: whatever the inner edge goes down, the middle goes up, so nothing sinks into the ground. */
function bendPoints() {
  const r = 13.5, cx = 7.5, cz = 7.5, n = 9, out = [P(-6, 10), P(-6, 8.7)];
  for (let i = 0; i <= n; i++) {
    const a = i / n * Math.PI / 2, bank = 0.14 * soft(Math.sin(i / n * Math.PI));
    out.push({ x: cx - Math.cos(a) * r, y: LIFT + Math.sin(bank) * W / 2, z: cz - Math.sin(a) * r, bank });
  }
  out.push(P(8.7, -6, { bank: 0 }), P(10, -6));
  return out;
}
function rampPoints() {
  const out = [P(0, 8), P(0, 6.7)], n = 8;
  for (let i = 1; i < n; i++) out.push({ x: 0, y: LIFT + 4 * soft(i / n), z: 6.7 - 13.4 * i / n });
  out.push({ x: 0, y: LIFT + 4, z: -6.7 }, { x: 0, y: LIFT + 4, z: -8 });
  return out;
}
const LIP = 4;                               // metres from the middle of the jump to where the road stops
function jumpPoints() {
  const y = z => { const d = Math.abs(z); return LIFT + (d >= 13 ? 0 : d >= LIP ? 0.0139 * (13 - d) ** 2 : 0.0139 * 81 + 0.5 * (1 - (d / LIP) ** 2)); };
  return [16, 14.5, 13, 11, 9, 7, 5.5, LIP, 2, 0, -2, -LIP, -5.5, -7, -9, -11, -13, -14.5, -16].map(z => ({ x: 0, y: y(z), z }));
}
/** The road swings to the left, goes round and comes down beside itself, and swings back: it ends exactly in the line in which it began. */
const LOOP = 6.5;                            // metres, the radius of the loop
function loopPoints() {
  const r = LOOP, far = 4.45, lead = 22.5, k = 0.6, pitch = 2 * far * (1 - k) / (TAU * r) * lead, out = [P(0, 24), P(0, 22.7)], n = 16;
  const side = t => -far * soft(t) + pitch * (t * t * t - t * t);
  for (let i = 1; i < 8; i++) { const t = i / 8; out.push(P(side(t), lead * (1 - t), { w: W - 2 * soft(t) })); }
  for (let i = 0; i <= n; i++) {
    const a = i / n * TAU;
    out.push({ x: -far + 2 * far * (a - k * Math.sin(a)) / TAU, y: LIFT + r * (1 - Math.cos(a)), z: -r * Math.sin(a), w: W - 2, free: i < n });
  }
  for (let i = 7; i > 0; i--) { const t = i / 8; out.push(P(-side(t), -lead * (1 - t), { w: W - 2 * soft(t) })); }
  out.push(P(0, -22.7, { w: W }), P(0, -24));
  return out;
}

const MAKE = {
  [PROP.straight]: () => ({ points: straightPoints(8) }),
  [PROP.bend]: () => ({ points: bendPoints() }),
  [PROP.ramp]: () => ({ points: rampPoints() }),
  [PROP.loop]: () => ({ points: loopPoints() }),
  [PROP.jump]: () => ({ points: jumpPoints() }),
  [PROP.boost]: () => ({ points: straightPoints(8), pads: [{ s: 8, u: 0, w: 6, l: 8 }] }),
};
const locals = new Map();
/** The ribbon of a type as it lies at the origin. */
export function localRibbon(type) {
  let r = locals.get(type);
  if (r || !MAKE[type]) return r ?? null;
  const { points, pads } = MAKE[type]();
  points[0].curl = CURL;
  r = new Ribbon({ id: type, points, width: W, pads });
  if (type === PROP.jump) { const find = z => { for (let s = 0; s < r.length; s += 0.02) if (r.at(s, spot).z <= z) return s; return r.length; }; r.gaps = [[find(LIP), find(-LIP)]]; }
  if (type === PROP.loop) uprightLoop(r);
  square(r);
  locals.set(type, r);
  return r;
}
const spot = {};
/** A road that goes round and aside at the same time rolls over by itself, like a ribbon round a finger. Here its surface always looks at the middle of the loop. */
function uprightLoop(r) {
  for (let i = 0; i < r.count; i++) {
    const round = r.py[i] > LIFT + 0.03, y = round ? LIFT + LOOP - r.py[i] : 1, z = round ? -r.pz[i] : 0, d = Math.hypot(y, z), tx = r.tx[i], ty = r.ty[i], tz = r.tz[i], along = (y * ty + z * tz) / d;
    let ux = -tx * along, uy = y / d - ty * along, uz = z / d - tz * along;
    const n = Math.hypot(ux, uy, uz);
    ux /= n; uy /= n; uz /= n;
    r.ux[i] = ux; r.uy[i] = uy; r.uz[i] = uz;
    r.rx[i] = ty * uz - tz * uy; r.ry[i] = tz * ux - tx * uz; r.rz[i] = tx * uy - ty * ux;
  }
}
/** Both ends are exactly level, exactly upright and exactly straight, and over the last metres the road finds there without a jerk. Otherwise the edges of two pieces would not meet. */
function square(r) {
  const last = r.count - 1, far = 5;
  for (const [end, way] of [[0, 1], [last, -1]]) {
    const j = end + way, x = (r.px[j] - r.px[end]) * way, z = (r.pz[j] - r.pz[end]) * way, turn = Math.abs(x) > Math.abs(z);
    const tx = turn ? Math.sign(x) : 0, tz = turn ? 0 : Math.sign(z);
    for (let n = 0; n * r.step < far; n++) {
      const i = end + way * n, k = soft(n * r.step / far), keep = n ? 1 : 0;
      let ax = tx + (r.tx[i] - tx) * keep, ay = r.ty[i] * keep, az = tz + (r.tz[i] - tz) * keep, d = Math.hypot(ax, ay, az);
      ax /= d; ay /= d; az /= d;
      let x1 = r.ux[i] * k, y1 = 1 + (r.uy[i] - 1) * k, z1 = r.uz[i] * k;
      d = x1 * ax + y1 * ay + z1 * az; x1 -= d * ax; y1 -= d * ay; z1 -= d * az;
      d = Math.hypot(x1, y1, z1); x1 /= d; y1 /= d; z1 /= d;
      r.tx[i] = ax; r.ty[i] = ay; r.tz[i] = az; r.ux[i] = x1; r.uy[i] = y1; r.uz[i] = z1;
      r.rx[i] = ay * z1 - az * y1; r.ry[i] = az * x1 - ax * z1; r.rz[i] = ax * y1 - ay * x1;
    }
  }
}

/** A copy of a ribbon, turned and moved. Everything that does not depend on the place is shared, so a hundred pieces cost nothing worth measuring. */
function placed(local, { id, x, y, z, yaw }) {
  const r = Object.assign(Object.create(Ribbon.prototype), local, { id }), c = Math.cos(yaw), s = Math.sin(yaw), n = local.count;
  for (const [a, b, dx, dz] of [['px', 'pz', x, z], ['tx', 'tz', 0, 0], ['ux', 'uz', 0, 0], ['rx', 'rz', 0, 0]]) {
    const u = local[a], v = local[b], p = r[a] = new Float64Array(n), q = r[b] = new Float64Array(n);
    for (let i = 0; i < n; i++) { p[i] = u[i] * c + v[i] * s + dx; q[i] = v[i] * c - u[i] * s + dz; }
  }
  const py = r.py = new Float64Array(n);
  for (let i = 0; i < n; i++) py[i] = local.py[i] + y;
  return r;
}

/** Every type with a road on it: type -> prop => Ribbon in world space. Ribbons of one world are put together in a Road by index.js of both sides. */
export const PIECES = Object.fromEntries(Object.keys(MAKE).map(type => [type, prop => placed(localRibbon(type), prop)]));
/** The Ribbon of a piece of road, or null for any other prop. */
export const ribbonOf = prop => PIECES[prop.type]?.(prop) ?? null;
export const isPiece = type => Object.hasOwn(PIECES, type);
/** Props whose change changes the roads or the tracks of a world. */
export const isTrackPart = type => isPiece(type) || type === PROP.start || type === PROP.gate;

// ── ends that meet ──────────────────────────────────────────────────────────
/** The two ends of a ribbon: the middle of the road there and the way out of it. */
function endsOf(r, prop) {
  const a = r.at(0, {}), b = r.at(r.length, {});
  return [{ prop, ribbon: r, end: 0, x: a.x, y: a.y, z: a.z, dx: -a.tx, dz: -a.tz, mate: null }, { prop, ribbon: r, end: 1, x: b.x, y: b.y, z: b.z, dx: b.tx, dz: b.tz, mate: null }];
}
/** All pieces among some props, their ends paired where one road goes over into the next: [{ prop, ribbon, ends: [end, end] }]. */
export function network(props) {
  const pieces = props.filter(p => isPiece(p.type)).map(prop => { const ribbon = ribbonOf(prop); return { prop, ribbon, ends: endsOf(ribbon, prop) }; });
  pieces.forEach(p => { p.ends[0].piece = p.ends[1].piece = p; });
  const ends = pieces.flatMap(p => p.ends).sort((a, b) => a.x - b.x);
  for (let i = 0; i < ends.length; i++) {
    const a = ends[i];
    for (let j = i + 1; j < ends.length && !a.mate && ends[j].x - a.x < JOINT; j++) {
      const b = ends[j];
      if (!b.mate && b.piece !== a.piece && Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z) < JOINT && a.dx * b.dx + a.dz * b.dz < -0.97) { a.mate = b; b.mate = a; }
    }
  }
  return pieces;
}
export const openEnds = pieces => pieces.flatMap(p => p.ends).filter(e => !e.mate);

/** Where a piece has to stand so that one of its ends meets an open end: two answers, one for each of its ends. */
function fits(type, open) {
  return endsOf(localRibbon(type), null).map(own => {
    const yaw = wrap(headingOf(-open.dx, -open.dz) - headingOf(own.dx, own.dz)), c = Math.cos(yaw), s = Math.sin(yaw);
    return { x: tidy(open.x - own.x * c - own.z * s), y: tidy(open.y - own.y), z: tidy(open.z - own.z * c + own.x * s), yaw, own: own.end, open };
  });
}

/**
 * Where a piece belongs that somebody wants to put down near other roads: { x, y, z, yaw, open } or null when nothing is near. at: { x, y, z, yaw }.
 * flip: undefined takes the way round that is nearer to at.yaw, 0 or 1 says which of its ends comes first. magnet: metres.
 * A piece that already lies in its place stays exactly there.
 */
export function snapPiece(type, at, pieces, { flip, magnet = MAGNET } = {}) {
  let best = null, least = Infinity;
  for (const open of openEnds(pieces)) {
    if (Math.abs(open.x - at.x) > magnet + 40 || Math.abs(open.z - at.z) > magnet + 40) continue;
    for (const f of fits(type, open)) {
      if (flip !== undefined && f.own !== flip) continue;
      const middle = Math.hypot(f.x - at.x, f.z - at.z), near = Math.min(middle, magnet <= NUDGE ? Infinity : Math.hypot(open.x - at.x, open.z - at.z)), high = Math.abs(f.y - at.y), turn = apart(f.yaw, at.yaw);
      if (near > magnet || high > 12) continue;
      const cost = near + middle * 0.05 + high * 0.25 + (flip === undefined ? turn * 1.6 : 0);
      if (cost < least - 1e-6) { least = cost; best = f; }
    }
  }
  return best;
}

/** A first piece begins where somebody points and leads away from them. at: { x, y, z, yaw }, the way they look. */
export function leadFrom(type, at, flip = 0) {
  const f = facing(at.yaw);
  return fits(type, { x: at.x, y: at.y + LIFT, z: at.z, dx: f.x, dz: f.z })[flip];
}

/**
 * Where a part of a track really comes to stand when it is put down at `at`: { x, y, z, yaw }. The browser shows this before, the server does it, and doing it twice changes
 * nothing. pieces: network() of everything else.
 */
export function settle(type, at, pieces, magnet = MAGNET) {
  const to = isPiece(type) ? snapPiece(type, at, pieces, { magnet }) : snapArch(at, pieces, magnet <= NUDGE ? 0.5 : 3);
  return to ? { x: to.x, y: to.y, z: to.z, yaw: to.yaw, open: to.open ?? null, on: true } : { x: at.x, y: at.y, z: at.z, yaw: at.yaw, open: null, on: false };
}
export { MAGNET, NUDGE, LIFT };

/** Why a piece cannot lie there, in a sentence for the builder, or ''. size: [x, y, z] of the world in metres. */
export function troubleOf(type, at, pieces, size) {
  if (!isPiece(type)) return '';
  const r = placed(localRibbon(type), { ...at, id: 'new' });
  for (let i = 0; i < r.count; i += 2) if (r.px[i] < 0 || r.pz[i] < 0 || r.px[i] > size[0] || r.pz[i] > size[2] || r.py[i] > size[1]) return 'The world ends there. Turn the road before its edge.';
  for (const { prop, ribbon: o } of pieces) {
    if (Math.hypot(prop.x - at.x, prop.z - at.z) > (r.length + o.length) / 2 + 12) continue;
    for (let i = 4; i < r.count - 4; i += 2) for (let j = 4; j < o.count - 4; j += 2) {
      if (Math.abs(r.py[i] - o.py[j]) < 2.6 && (r.px[i] - o.px[j]) ** 2 + (r.pz[i] - o.pz[j]) ** 2 < 49) return 'Another road runs there already. Turn this piece, or lead it over with a ramp.';
    }
  }
  return '';
}

/** An arch or a checkpoint stands across the middle of the road under it: { x, y, z, yaw }, or null when there is no level road here. */
export function snapArch(at, pieces, reach = 3) {
  const on = under(pieces, at, reach);
  if (!on) return null;
  const f = on.piece.ribbon.at(on.s, {}), yaw = headingOf(f.tx, f.tz), other = wrap(yaw + Math.PI);
  if (f.uy < 0.9 || on.piece.ribbon.isGap(on.s)) return null;
  return { x: tidy(f.x), y: tidy(f.y), z: tidy(f.z), yaw: apart(yaw, at.yaw) <= apart(other, at.yaw) ? wrap(yaw) : other };
}

/** The piece of road under a point: { piece, s, u, h } or null. reach: metres beside the road that still count. */
function under(pieces, p, reach = 1) {
  let best = null, least = Infinity;
  for (const piece of pieces) {
    const r = piece.ribbon;
    if (Math.hypot(piece.prop.x - p.x, piece.prop.z - p.z) > r.length / 2 + 8) continue;
    let i = 0, d = Infinity;
    for (let j = 0; j < r.count; j++) { const e = (p.x - r.px[j]) ** 2 + (p.y - r.py[j]) ** 2 + (p.z - r.pz[j]) ** 2; if (e < d) { d = e; i = j; } }
    r.at(clamp(i * r.step + (p.x - r.px[i]) * r.tx[i] + (p.y - r.py[i]) * r.ty[i] + (p.z - r.pz[i]) * r.tz[i], 0, r.length), spot);
    const dx = p.x - spot.x, dy = p.y - spot.y, dz = p.z - spot.z, u = dx * spot.rx + dy * spot.ry + dz * spot.rz, h = dx * spot.ux + dy * spot.uy + dz * spot.uz, along = Math.abs(dx * spot.tx + dy * spot.ty + dz * spot.tz);
    if (along > 0.6 || Math.abs(u) > spot.half + reach || Math.abs(h) > 1.8) continue;
    const score = Math.abs(h) * 2 + Math.abs(u);
    if (score < least) { least = score; best = { piece, s: clamp(i * r.step + (p.x - r.px[i]) * r.tx[i] + (p.y - r.py[i]) * r.ty[i] + (p.z - r.pz[i]) * r.tz[i], 0, r.length), u, h }; }
  }
  return best;
}

// ── from props to tracks ────────────────────────────────────────────────────
const facing = yaw => ({ x: -Math.sin(yaw), z: -Math.cos(yaw) });
const numberOf = p => Number(p.data?.n) || 1;

/** The same gate for whoever comes from the other side. */
const turned = g => ({ ...g, tx: -g.tx, ty: -g.ty, tz: -g.tz, rx: -g.rx, ry: -g.ry, rz: -g.rz });
const gateAt = (piece, s, dir, at, prop) => { const g = gateOn(piece.ribbon, s, at); return Object.assign(dir > 0 ? g : turned(g), { prop }); };
function openGate(p, at, back = false) {
  const f = facing(p.yaw), k = back ? -1 : 1;
  return { x: p.x, y: p.y - 1, z: p.z, tx: f.x * k, ty: 0, tz: f.z * k, rx: -f.z * k, ry: 0, rz: f.x * k, ux: 0, uy: 1, uz: 0, w: ARCH, h: ARCH_HIGH, s: at, prop: p.id };
}

/** The pieces one drives over from here on until the road ends or is back: { list: [{ piece, dir, at }], closed, length }. at: metres from the first piece on. */
function follow(piece, dir) {
  const list = [];
  let now = piece, way = dir, at = 0;
  do {
    list.push({ piece: now, dir: way, at });
    at += now.ribbon.length;
    const next = now.ends[way > 0 ? 1 : 0].mate;
    if (!next) return { list, closed: false, length: at };
    now = next.piece; way = next.end === 0 ? 1 : -1;
  } while (now !== piece && list.length < 4000);
  return { list, closed: way === dir, length: at };
}

/** Eight places behind the line. at(d) answers the frame d metres before it, with dir, or null when that is no place to stand. */
function gridOf(at) {
  const out = [];
  for (let d = FIRST, i = 0; i < SLOTS; d += 1) {
    if (d < FIRST + i * ROW / 2 - 0.01) continue;
    const f = at(d);
    if (!f) { if (d < 400) continue; break; }
    const u = (i % 2 ? 2.2 : -2.2);
    out.push({ x: f.x + f.rx * u + f.ux * 0.05, y: f.y + f.ry * u + f.uy * 0.05, z: f.z + f.rz * u + f.uz * 0.05, q: quatOf(f.tx, f.ty, f.tz, f.ux, f.uy, f.uz) });
    i++;
  }
  return out;
}
/** The frame of a road at s for somebody who drives it in this direction, or null where a cart cannot stand. */
function stand(piece, s, dir) {
  const f = piece.ribbon.at(s, {});
  if (f.uy < 0.96 || piece.ribbon.isGap(s) || piece.ribbon.isGap(s + 1.2) || piece.ribbon.isGap(s - 1.2)) return null;
  return dir > 0 ? f : { ...f, tx: -f.tx, ty: -f.ty, tz: -f.tz, rx: -f.rx, ry: -f.ry, rz: -f.rz };
}

const SAY = {
  none: 'No checkpoints yet. Put up at least one, or close the road under this arch to a ring.',
  open: 'This road does not come back to the arch. Close the ring, or let the race end at the last checkpoint: that is a setting of the arch.',
  gap: 'This road does not come back to the arch. Close the ring, or put up checkpoints that show the way.',
  twice: n => `Two checkpoints carry the number ${n}. Give one of them another number.`,
  order: (a, b) => `On this road checkpoint ${b} comes before checkpoint ${a}. Swap their numbers, or turn the arch round.`,
  second: 'Another start arch uses this road already. Take one of the two away.',
  field: 'Another start arch uses these checkpoints already. Take one of the two away.',
  steep: 'A race cannot start here. Move the arch to a level piece of road.',
};

/** A track on a closed road. The road itself says in which order one passes the checkpoints. */
function ringTrack(arch, on, dir, ring, gates) {
  const first = dir > 0 ? on.s : on.piece.ribbon.length - on.s, L = ring.length, where = new Map(ring.list.map(e => [e.piece, e]));
  const along = (piece, s) => { const e = where.get(piece), d = e.at + (e.dir > 0 ? s : piece.ribbon.length - s) - first; return ((d % L) + L) % L; };
  if (!stand(on.piece, on.s, dir)) return { problem: SAY.steep };
  const mine = gates.filter(g => where.has(g.on.piece)).map(g => ({ ...g, at: along(g.on.piece, g.on.s) })).sort((a, b) => a.at - b.at);
  for (let i = 1; i < mine.length; i++) {
    const a = mine[i - 1], b = mine[i];
    if (numberOf(a.prop) === numberOf(b.prop)) return { problem: SAY.twice(numberOf(a.prop)) };
    if (numberOf(a.prop) > numberOf(b.prop)) return { problem: SAY.order(numberOf(b.prop), numberOf(a.prop)) };
  }
  const list = [gateAt(on.piece, on.s, dir, 0, arch.id)];
  if (mine.length) for (const g of mine) list.push(gateAt(g.on.piece, g.on.s, where.get(g.on.piece).dir, g.at, g.prop.id));
  else {                                                                            // nobody put any up: the joints of the road do it, so nobody leaves out a bend
    let last = 0;
    for (const e of [...ring.list.slice(1), { ...ring.list[0], at: L }]) {
      const at = e.at - first;
      if (at - last < EVERY || L - at < EVERY / 2) continue;
      list.push(gateAt(e.piece, e.dir > 0 ? 0 : e.piece.ribbon.length, e.dir, at, null));
      last = at;
    }
  }
  const find = d => { const at = (((first - d) % L) + L) % L, e = ring.list.find(q => at >= q.at && at < q.at + q.piece.ribbon.length) ?? ring.list.at(-1), s = at - e.at; return stand(e.piece, e.dir > 0 ? s : e.piece.ribbon.length - s, e.dir); };
  return { gates: list, grid: gridOf(find), length: L, closed: true, flow: ring.list };
}

/** A track over open ground, or over a road that does not close: the numbers say the order. */
function fieldTrack(arch, on, gates) {
  if (!gates.length) return { problem: on ? SAY.gap : SAY.none };
  if (on && arch.data?.end !== 'last') {
    const same = new Set([1, -1].flatMap(way => follow(on.piece, way).list.map(e => e.piece)));
    if (gates.every(g => g.on && same.has(g.on.piece))) return { problem: SAY.open };
  }
  const list = [...gates].sort((a, b) => numberOf(a.prop) - numberOf(b.prop)), f = facing(arch.yaw), closed = arch.data?.end !== 'last';
  for (let i = 1; i < list.length; i++) if (numberOf(list[i].prop) === numberOf(list[i - 1].prop)) return { problem: SAY.twice(numberOf(list[i].prop)) };
  const dir = on ? (on.piece.ribbon.at(on.s, spot).tx * f.x + spot.tz * f.z >= 0 ? 1 : -1) : 1;
  if (on && !stand(on.piece, on.s, dir)) return { problem: SAY.steep };
  const out = [on ? gateAt(on.piece, on.s, dir, 0, arch.id) : openGate(arch, 0)];
  let at = 0, old = arch;
  list.forEach((g, i) => {
    // Whichever way round somebody put it up: one drives through it from the one before to the one after.
    const p = g.prop, next = list[i + 1]?.prop ?? (closed ? arch : p), way = facing(p.yaw);
    at += Math.hypot(p.x - old.x, p.y - old.y, p.z - old.z);
    const ahead = (next.x - old.x) * way.x + (next.z - old.z) * way.z, from = (p.x - old.x) * way.x + (p.z - old.z) * way.z, back = Math.abs(ahead) > 1 ? ahead < 0 : from < 0;
    out.push(openGate(p, at, back));
    old = p;
  });
  const length = Math.max(1, closed ? at + Math.hypot(arch.x - old.x, arch.y - old.y, arch.z - old.z) : at), trail = on ? follow(on.piece, -dir) : null, first = on ? (dir > 0 ? on.piece.ribbon.length - on.s : on.s) : 0;
  const g = out[0], base = { ...g, x: g.x + g.ux, y: g.y + g.uy, z: g.z + g.uz };
  const behind = d => {
    if (!trail) return { ...base, x: base.x - base.tx * d, z: base.z - base.tz * d };
    const w = d + first, e = trail.list.find(q => w >= q.at && w < q.at + q.piece.ribbon.length);
    if (e) return stand(e.piece, e.dir > 0 ? w - e.at : e.piece.ribbon.length - (w - e.at), -e.dir);
    const end = trail.list.at(-1), z = end.piece.ribbon.at(end.dir > 0 ? end.piece.ribbon.length : 0, {}), k = -end.dir, over = w - trail.length;           // the road begins here: the others wait in the grass before it
    return { ...z, tx: z.tx * k, ty: 0, tz: z.tz * k, rx: z.rx * k, ry: 0, rz: z.rz * k, x: z.x - z.tx * k * over, z: z.z - z.tz * k * over };
  };
  return { gates: out, grid: gridOf(behind), length, closed, flow: null };
}

/**
 * The tracks in a world of a builder, from its props: at most one per start arch. Shape: see track.js, with house: false, ribbon: null, medals: null and
 * the id 'w-<prop id of the start>'. Answers { tracks: [Track], problems: [{ id: prop id, text }] }: what is missing, in words for the builder.
 * More than track.js asks for: gates know their prop, and flow (Map ribbon id -> 1 or -1, null on open ground) says in which direction a piece is driven.
 */
export function builtTracks(props) {
  const arches = props.filter(p => p.type === PROP.start), tracks = [], problems = [];
  if (!arches.length) return { tracks, problems };
  const pieces = network(props), gates = props.filter(p => p.type === PROP.gate).map(prop => ({ prop, on: under(pieces, prop) })), rings = new Map(), taken = new Set();
  const ringOf = piece => { if (!rings.has(piece)) { const r = follow(piece, 1), key = r.closed ? r : null; for (const e of r.list) rings.set(e.piece, key); } return rings.get(piece); };
  for (const arch of arches) {
    const on = under(pieces, arch), ring = on ? ringOf(on.piece) : null, key = ring ?? 'field';
    let t;
    if (taken.has(key)) t = { problem: ring ? SAY.second : SAY.field };
    else if (ring) {
      const f = facing(arch.yaw), dir = on.piece.ribbon.at(on.s, spot).tx * f.x + spot.tz * f.z >= 0 ? 1 : -1;
      t = ringTrack(arch, on, dir, follow(on.piece, dir), gates.filter(g => g.on));
    } else t = fieldTrack(arch, on, gates.filter(g => !g.on || !ringOf(g.on.piece)));
    taken.add(key);
    if (t.problem) { problems.push({ id: arch.id, text: t.problem }); continue; }
    const name = String(arch.data?.name ?? '').trim();
    tracks.push({
      id: `w-${arch.id}`, title: name || (t.closed ? `Circuit of ${Math.round(t.length)} m` : `Run of ${Math.round(t.length)} m`), laps: t.closed ? clamp(Math.round(Number(arch.data?.laps)) || 1, 1, 9) : 1,
      closed: t.closed, house: false, length: t.length, gates: t.gates, branches: [], grid: t.grid, medals: null, ribbon: null, flow: t.flow ? new Map(t.flow.map(e => [e.piece.prop.id, e.dir])) : null,
    });
  }
  return { tracks, problems };
}

/** The number a new checkpoint gets. */
export const nextNumber = props => props.reduce((n, p) => (p.type === PROP.gate ? Math.max(n, numberOf(p)) : n), 0) + 1;

// ── the shelf ───────────────────────────────────────────────────────────────
const THICK = 0.14;                          // half the height of the slabs people stand on
/** Something to stand on and to point at: slabs right under the surface, along a piece that runs straight. */
function steps(type, every) {
  const r = localRibbon(type), n = Math.round(r.length / every), out = [], f = {};
  for (let i = 0; i < n; i++) {
    const s = (i + 0.5) * r.length / n;
    r.at(s, f);
    if (r.isGap(s) || f.uy < 0.85 || (type === PROP.loop && f.y > LIFT + 0.6)) continue;
    out.push({ c: [f.x, f.y - THICK - 0.03, f.z], h: [f.half, THICK, r.length / n / 2] });
  }
  return out;
}
/** The same for the bend, whose boxes cannot turn: a mosaic of small ones. */
function mosaic(size = 2.5) {
  const r = localRibbon(PROP.bend), piece = [{ ribbon: r, prop: { x: 0, z: 0 } }], out = [];
  for (let x = -11.25; x < 11; x += size) for (let z = -11.25; z < 11; z += size) {
    const on = under(piece, { x, y: 0.6, z }, -0.4);
    if (on) out.push({ c: [x, r.point(on.s, on.u).y - THICK - 0.05, z], h: [size / 2, THICK, size / 2] });
  }
  return out;
}

const road = (id, title, size, colliders, tags, more = {}) => ({ id, title, category: RACING, tags: ['road', 'race', 'track', ...tags], size, colliders, still: true, data: {}, schema: {}, ...more });
export const KIT_PROPS = [
  { id: PROP.start, title: 'Start arch', category: RACING, tags: ['race', 'finish', 'line', 'laps', 'track'], size: [12.6, 6.6, 1.2], colliders: [{ c: [-5.85, 2.6, 0], h: [0.3, 3.4, 0.3] }, { c: [5.85, 2.6, 0], h: [0.3, 3.4, 0.3] }],
    use: 'Race', range: 4, light: { rgb: [15, 11, 6], at: [0, 4.2, 1.2] }, data: { laps: 3, name: '', end: 'lap' }, schema: { laps: 'int:1..9', name: 'string:0..28', end: ['lap', 'last'] },
    fields: [{ key: 'name', label: 'Name of the track', type: 'text', max: 28 }, { key: 'laps', label: 'Laps', type: 'number', min: 1, max: 9 }, { key: 'end', label: 'The race ends', type: 'choice', options: [{ value: 'lap', label: 'Here, after all laps' }, { value: 'last', label: 'At the last checkpoint' }] }] },
  { id: PROP.gate, title: 'Checkpoint', category: RACING, tags: ['race', 'gate', 'number', 'track'], size: [12, 4.9, 0.6], colliders: [{ c: [-5.75, 1.9, 0], h: [0.16, 2.7, 0.16] }, { c: [5.75, 1.9, 0], h: [0.16, 2.7, 0.16] }],
    light: { rgb: [4, 10, 9], at: [0, 3.4, 0] }, data: { n: 1 }, schema: { n: 'int:1..99' }, fields: [{ key: 'n', label: 'Number', type: 'number', min: 1, max: 99 }] },
  { id: PROP.stand, title: 'Cart stand', category: RACING, tags: ['cart', 'car', 'drive', 'vehicle', 'race'], size: [3.6, 3, 3.8], colliders: [{ c: [0, 0.03, 0], h: [1.6, 0.03, 1.8] }, { c: [0, 1.2, -1.75], h: [1.5, 1.2, 0.12] }], light: { rgb: [13, 9, 5], at: [0, 2.3, 0] }, data: {}, schema: {} },
  road(PROP.straight, 'Road: straight', [10.6, 1.6, 16], steps(PROP.straight, 8), ['straight']),
  road(PROP.bend, 'Road: bend', [22, 2.6, 22], mosaic(), ['bend', 'curve', 'corner', 'turn']),
  road(PROP.ramp, 'Road: ramp', [10.6, 5.6, 16], steps(PROP.ramp, 1), ['ramp', 'hill', 'up', 'down', 'bridge']),
  road(PROP.boost, 'Road: booster', [10.6, 1.6, 16], steps(PROP.boost, 8), ['boost', 'pad', 'fast'], { light: { rgb: [12, 9, 4], at: [0, 0.9, 0] } }),
  road(PROP.jump, 'Road: jump', [10.6, 2.8, 32], steps(PROP.jump, 1.6), ['jump', 'gap']),
  road(PROP.loop, 'Road: loop', [18, 14.4, 48], steps(PROP.loop, 2.5), ['loop', 'looping']),
];

export const KIT_HELP = [{
  id: 'race:kit', title: 'Build a race track', group: 'Building',
  body: 'Everything for a track lies on the shelf under Racing.\n\n'
    + '- Put down a straight, then look past its end and put down the next piece: it clicks onto the open road. [[build.turn]] turns it the other way round, so a bend goes left and a ramp goes down.\n'
    + '- All pieces fit a grid of 16 metres. Four bends make the smallest ring, and what you add on one side you add on the opposite side.\n'
    + '- Set the start arch across the road, looking the way people shall drive. Over a closed ring it is ready at once. Go up to it and press [[interact.use]].\n'
    + '- No road? Checkpoints on open ground make a track as well. One drives through them in the order of their numbers.\n'
    + '- A cart stand always keeps one cart ready for whoever comes by.\n\n'
    + 'If something is missing, the arch says what. Laps and the name of the track are in its settings: choose the arch while building and press [[build.shape]].',
}];
