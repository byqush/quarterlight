// Ways on foot. A search looks at the city as columns of one cell: every height on which somebody can stand in it, with two metres of air above.
// A* runs over those from the goal back to the start (a goal nobody can reach is mostly a small pocket, so that is known at once), then the way is
// pulled straight and laid onto the ground, kerbs and stairs included. Everything is a generator: it is worked on a little per tick of the room.
import { cellBoxes, cellNum } from '../../../../shared/cells.js';
import { GRID, gridKey } from '../../../../shared/physics-colliders.js';

export const BUDGET = 0.6;                    // ms of one tick a room spends on ways; one piece of work is a tenth of that
const HEAD = 2, STEP = 1.02;                  // metres of air somebody needs, and the highest step
const BODY = 0.35, FOOT = 0.14;               // half the width of a body, and of what really stands on the ground
const ROAD = 5;                               // a metre of carriageway counts as this many metres of pavement: people take the crossings
const CLIMB = 2.2, HUG = 0.18;                // what a metre up or down, and a wall at the elbow, cost more
const SPAN = 14;                              // metres above and below the two ends that are looked at
const MOST = 45000;                           // columns looked at before a search gives up
const SNAP = 1.6;                             // an end that is not free may move this far
const KEEP = 160, NO_WAY_MS = 60000;          // ways remembered per room, and how long "there is none" is believed
const DECK = 1.2, LOW = 0.3;                  // a thing is ground when it is this wide (half) or this low, otherwise people walk around it: nobody climbs over a bench

const DIRS = [[1, 0], [0, 1], [-1, 0], [0, -1]];
const xyz = p => (Array.isArray(p) ? p : [p.x, p.y, p.z]);
const cm = v => Math.round(v * 100) / 100;

/** What one can stand on. levels() fills `at` with heights and `over` with where the next thing above begins. */
export class Ground {
  constructor(voxels, colliders) {
    this.voxels = voxels; this.colliders = colliders;
    this.at = new Float64Array(24); this.over = new Float64Array(24);
    this.lo = new Float64Array(256); this.hi = new Float64Array(256); this.bad = new Uint8Array(256); this.n = 0;
    this.kinds = new Map();                   // block number -> what a metre on it costs
  }
  push(lo, hi, bad) {
    let i = this.n;
    if (i === 256) return;
    for (; i > 0 && this.lo[i - 1] > lo; i--) { this.lo[i] = this.lo[i - 1]; this.hi[i] = this.hi[i - 1]; this.bad[i] = this.bad[i - 1]; }
    this.lo[i] = lo; this.hi[i] = hi; this.bad[i] = bad;
    this.n++;
  }

  /** Heights from y0 to y1 on which an upright box with this half width can stand at x, z. Returns how many. Platforms that move are never ground. */
  levels(x, z, half, y0, y1) {
    const { voxels, colliders } = this, { solid, liquid, hurt } = voxels.info, r = half - 0.001;
    this.n = 0;
    const cx0 = Math.floor(x - r), cx1 = Math.floor(x + r), cz0 = Math.floor(z - r), cz1 = Math.floor(z + r), top = Math.floor(y1 + HEAD);
    for (let cz = cz0; cz <= cz1; cz++) for (let cx = cx0; cx <= cx1; cx++) for (let y = Math.floor(y0) - 1; y <= top; y++) {
      const cell = voxels.get(cx, y, cz), num = cell & 1023;
      if (num === 0) continue;
      const bad = liquid[num] || hurt[num] ? 1 : 0;
      if (bad) { this.push(y, y + 1, 1); continue; }
      if (!solid[num]) continue;
      const shape = cellBoxes(cell);
      for (let i = 0; i < shape.length; i++) {
        const b = shape[i];
        if (cx + b[0] < x + r && cx + b[3] > x - r && cz + b[2] < z + r && cz + b[5] > z - r) this.push(y + b[1], y + b[4], 0);
      }
    }
    for (let gx = Math.floor((x - r) / GRID), gx1 = Math.floor((x + r) / GRID); gx <= gx1; gx++) for (let gz = Math.floor((z - r) / GRID), gz1 = Math.floor((z + r) / GRID); gz <= gz1; gz++) {
      const list = colliders.grid.get(gridKey(gx, gz));
      if (list) for (let i = 0; i < list.length; i++) this.#thing(list[i], x, z, r, y0 - 1, y1 + HEAD);
    }
    return this.#free(y0, y1);
  }
  #thing(b, x, z, r, y0, y1) {
    const dx = b.x - x, dz = b.z - z;
    if (b.y + b.hy < y0 || b.y - b.hy > y1 || Math.abs(dx) >= b.ex + r || Math.abs(dz) >= b.ez + r) return;
    if (b.sin !== 0) {
      const wide = r * (Math.abs(b.cos) + Math.abs(b.sin));
      if (Math.abs(dx * b.cos - dz * b.sin) >= b.hx + wide || Math.abs(dx * b.sin + dz * b.cos) >= b.hz + wide) return;
    }
    this.push(b.y - b.hy, b.y + b.hy, (Math.min(b.hx, b.hz) >= DECK || b.hy * 2 <= LOW) && !b.owner?.tag?.bounce ? 0 : 1);
  }
  #free(y0, y1) {
    const { lo, hi, bad, at, over, n } = this;
    let found = 0;
    if (!n) return 0;
    let top = hi[0], b = bad[0];
    for (let i = 1; i <= n; i++) {
      const next = i < n ? lo[i] : Infinity;
      if (next > top + 0.001) {
        if (!b && next - top >= HEAD && top >= y0 && top <= y1 && found < at.length) { at[found] = top; over[found++] = next; }
        if (i < n) { top = hi[i]; b = bad[i]; }
      } else if (hi[i] > top + 0.001) { top = hi[i]; b = bad[i]; } else if (hi[i] > top - 0.001) b |= bad[i];
    }
    return found;
  }

  /** The height within one step of y on which this box can stand, or NaN. */
  near(x, z, half, y) {
    const n = this.levels(x, z, half, y - STEP, y + STEP);
    let best = NaN, d = Infinity;
    for (let i = 0; i < n; i++) if (Math.abs(this.at[i] - y) < d) { d = Math.abs(this.at[i] - y); best = this.at[i]; }
    return best;
  }

  /** What a metre on this ground costs. */
  cost(x, y, z) {
    const num = cellNum(this.voxels.get(x, y - 0.01, z));
    let c = this.kinds.get(num);
    if (c === undefined) { c = /asphalt|road|rail|track/.test(this.voxels.info.defs[num]?.id ?? '') ? ROAD : 1; this.kinds.set(num, c); }
    return c;
  }

  /** The nearest free place within a step up or down and SNAP metres, as [x, y, z], or null. */
  settle([x, y, z]) {
    const here = this.near(x, z, BODY, y);
    if (here === here) return [x, here, z];
    for (let r = 0.3; r <= SNAP; r += 0.3) for (let a = 0; a < 12; a++) {
      const px = x + Math.cos(a * Math.PI / 6) * r, pz = z + Math.sin(a * Math.PI / 6) * r, h = this.near(px, pz, BODY, y);
      if (h === h) return [px, h, pz];
    }
    return null;
  }
}

/** The search in one room. Its memory is kept from one search to the next, so only one may run at a time. */
class Finder {
  constructor(ground) {
    this.ground = ground;
    const [sx, , sz] = ground.voxels.size;
    this.sx = sx; this.sz = sz;
    this.first = new Int32Array(sx * sz);        // column -> number of its first node + 1
    this.many = new Uint8Array(sx * sz);
    this.#room(1 << 16);                       // enough for the longest search: growing would mean copying in the middle of a tick
    this.heapF = new Float64Array(1 << 16); this.heapN = new Int32Array(1 << 16); this.heap = 0;
    this.reach = new Int32Array(4);
  }
  #room(n) {
    const grow = (old, Type) => { const a = new Type(n); if (old) a.set(old); return a; };
    this.col = grow(this.col, Int32Array); this.h = grow(this.h, Float64Array); this.air = grow(this.air, Float64Array); this.w = grow(this.w, Uint8Array);
    this.g = grow(this.g, Float64Array); this.from = grow(this.from, Int32Array); this.done = grow(this.done, Uint8Array);
    this.goal = grow(this.goal, Uint8Array);
  }

  /** The nodes of a column, made when somebody first looks at it. */
  column(x, z) {
    const c = x + z * this.sx;
    if (this.first[c]) return this.first[c] - 1;
    const { ground } = this, n = ground.levels(x + 0.5, z + 0.5, 0.5, this.y0, this.y1), i0 = this.nodes;
    if (i0 + n > this.h.length) this.#room(this.h.length * 2);
    for (let i = 0; i < n; i++) {
      const k = i0 + i;
      this.col[k] = c; this.h[k] = ground.at[i]; this.air[k] = ground.over[i]; this.g[k] = Infinity; this.from[k] = -1; this.done[k] = 0; this.goal[k] = 0;
    }
    for (let i = 0; i < n; i++) this.w[i0 + i] = ground.cost(x + 0.5, this.h[i0 + i], z + 0.5);
    this.nodes += n; this.many[c] = n; this.first[c] = i0 + 1;
    this.columns++;
    return i0;
  }
  /** The node one step away from height h (with this much air above) in a column, or -1. */
  next(x, z, h, air) {
    if (x < 0 || z < 0 || x >= this.sx || z >= this.sz) return -1;
    const i0 = this.column(x, z), n = this.many[x + z * this.sx];
    for (let i = i0; i < i0 + n; i++) if (Math.abs(this.h[i] - h) <= STEP && Math.min(air, this.air[i]) - Math.max(h, this.h[i]) >= HEAD - 0.1) return i;
    return -1;
  }

  push(f, n) {
    if (this.heap === this.heapF.length) { const a = new Float64Array(this.heap * 2), b = new Int32Array(this.heap * 2); a.set(this.heapF); b.set(this.heapN); this.heapF = a; this.heapN = b; }
    const { heapF: F, heapN: N } = this;
    let i = this.heap++;
    while (i > 0) { const up = (i - 1) >> 1; if (F[up] <= f) break; F[i] = F[up]; N[i] = N[up]; i = up; }
    F[i] = f; N[i] = n;
  }
  pop() {
    const { heapF: F, heapN: N } = this, out = N[0], f = F[--this.heap], n = N[this.heap];
    let i = 0;
    for (;;) {
      let c = i * 2 + 1;
      if (c >= this.heap) break;
      if (c + 1 < this.heap && F[c + 1] < F[c]) c++;
      if (F[c] >= f) break;
      F[i] = F[c]; N[i] = N[c]; i = c;
    }
    F[i] = f; N[i] = n;
    return out;
  }

  /** Nodes around a point that can be walked to from it in a straight line. */
  *around([x, y, z]) {
    const out = [], cx = Math.floor(x), cz = Math.floor(z);
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
      const i = this.next(cx + dx, cz + dz, y, Infinity);
      if (i >= 0 && (yield* this.straight([x, y, z], [cx + dx + 0.5, this.h[i], cz + dz + 0.5])) < Infinity) out.push([i, Math.hypot(cx + dx + 0.5 - x, cz + dz + 0.5 - z)]);
    }
    return out;
  }

  /** Can a body walk straight from a to b? The answer is what that costs, or Infinity. */
  *straight(a, b) {
    const { ground } = this, dx = b[0] - a[0], dz = b[2] - a[2], len = Math.hypot(dx, dz), n = Math.max(1, Math.ceil(len / 0.25));
    let h = a[1], cost = 0;
    for (let i = 1; i <= n; i++) {
      const x = a[0] + dx * i / n, z = a[2] + dz * i / n, next = ground.near(x, z, BODY, h);
      if (next !== next) return Infinity;
      cost += len / n * ground.cost(x, next, z) + Math.abs(next - h) * CLIMB;
      h = next;
      if (i % 4 === 0) yield;
    }
    return Math.abs(h - b[1]) < 0.3 ? cost : Infinity;
  }

  *search(from, to) {
    const a = this.ground.settle(from), b = this.ground.settle(to);
    if (!a || !b) return null;
    if (Math.hypot(a[0] - b[0], a[2] - b[2]) < 9 && (yield* this.straight(a, b)) < Infinity) return yield* this.lay([a, b], from);
    this.first.fill(0);
    this.nodes = this.columns = this.heap = 0;
    this.y0 = Math.min(a[1], b[1]) - SPAN; this.y1 = Math.max(a[1], b[1]) + SPAN;
    const { sx } = this, tx = a[0] - 0.5, tz = a[2] - 0.5;
    const ends = yield* this.around(a), starts = yield* this.around(b);
    if (!ends.length || !starts.length) return null;
    const guess = i => { const c = this.col[i], x = Math.abs(c % sx - tx), z = Math.abs(Math.floor(c / sx) - tz); return Math.max(x, z) + Math.min(x, z) * 0.4142; };
    for (const [i] of ends) this.goal[i] = 1;
    for (const [i, d] of starts) { this.g[i] = d; this.push(d + guess(i), i); }
    let last = -1;
    for (let round = 1; this.heap; round++) {
      if (round % 3 === 0) yield;
      const i = this.pop();
      if (this.done[i]) continue;
      this.done[i] = 1;
      if (this.goal[i]) { last = i; break; }
      if (this.columns > MOST) return null;
      const x = this.col[i] % sx, z = Math.floor(this.col[i] / sx), h = this.h[i], air = this.air[i], { reach } = this;
      let walls = 0;
      for (let d = 0; d < 4; d++) if ((reach[d] = this.next(x + DIRS[d][0], z + DIRS[d][1], h, air)) < 0) walls++;
      for (let d = 0; d < 8; d++) {
        const e = d & 3, f = (e + 1) & 3;
        let j;
        if (d < 4) j = reach[e]; else j = reach[e] < 0 || reach[f] < 0 ? -1 : this.next(x + DIRS[e][0] + DIRS[f][0], z + DIRS[e][1] + DIRS[f][1], h, air);
        if (j < 0 || this.done[j]) continue;
        const far = d < 4 ? 1 : 1.4142, g = this.g[i] + far * ((this.w[i] + this.w[j]) / 2 + walls * HUG) + Math.abs(this.h[j] - h) * CLIMB;
        if (g < this.g[j] - 1e-9) { this.g[j] = g; this.from[j] = i; this.push(g + guess(j), j); }
      }
    }
    if (last < 0) return null;
    const line = [a], cost = [0], g0 = this.g[last];
    for (let i = last; i >= 0; i = this.from[i]) { line.push([this.col[i] % sx + 0.5, this.h[i], Math.floor(this.col[i] / sx) + 0.5]); cost.push(g0 - this.g[i] + 1); }
    line.push(b); cost.push(cost.at(-1) + 1);
    return yield* this.lay(yield* this.pull(line, cost), from);
  }

  /** Straight where one can walk straight, as long as that does not cost more than the way that was found: no short cut over the carriageway. */
  *pull(line, cost) {
    const out = [line[0]];
    for (let i = 0; i < line.length - 1;) {
      let good = i + 1, bad = line.length, step = 2;
      while (good + 1 < bad) {
        const j = step ? Math.min(i + step, line.length - 1) : (good + bad) >> 1;
        if (j <= good) { step = 0; continue; }
        const c = yield* this.straight(line[i], line[j]);
        if (c <= (cost[j] - cost[i]) * 1.04 + 0.6) { good = j; if (step) step *= 2; } else { bad = j; step = 0; }
      }
      out.push(line[good]);
      i = good;
    }
    return out;
  }

  /** Puts the way onto the ground: a point wherever it bends, also up and down. A kerb becomes a short ramp, a flight of stairs one slope. */
  *lay(line, from) {
    const { ground } = this, out = [];
    let h = line[0][1];
    for (let i = 1; i < line.length; i++) {
      const a = line[i - 1], b = line[i], len = Math.hypot(b[0] - a[0], b[2] - a[2]), n = Math.max(1, Math.ceil(len / 0.1)), y = new Array(n + 1), at = k => [a[0] + (b[0] - a[0]) * k / n, 0, a[2] + (b[2] - a[2]) * k / n];
      for (let k = 0; k <= n; k++) {
        const p = at(k), next = ground.near(p[0], p[2], FOOT, h);
        if (next === next) h = next;
        y[k] = h;
        if (k % 6 === 5) yield;
      }
      const soft = y.map((v, k) => { const r = Math.min(3, k, n - k); let sum = 0; for (let q = k - r; q <= k + r; q++) sum += y[q]; return sum / (r * 2 + 1); });
      const bends = [0], split = (lo, hi) => {
        let worst = 0.16, w = -1;                                                          // less than the half step of a stair, more than a doormat
        for (let k = lo + 1; k < hi; k++) { const d = Math.abs(soft[k] - soft[lo] - (soft[hi] - soft[lo]) * (k - lo) / (hi - lo)); if (d > worst) { worst = d; w = k; } }
        if (w < 0) return;
        split(lo, w); bends.push(w); split(w, hi);
      };
      split(0, n);
      yield;
      for (const k of bends) { const p = at(k); p[1] = soft[k]; out.push(p.map(cm)); }
    }
    const end = line.at(-1);
    out.push([cm(end[0]), cm(h), cm(end[2])]);
    if (Math.hypot(out[0][0] - from[0], out[0][2] - from[2]) > 0.05) out.unshift(from.map(cm));
    return out.filter((p, i) => !i || Math.hypot(p[0] - out[i - 1][0], p[1] - out[i - 1][1], p[2] - out[i - 1][2]) > 0.01);
  }

  /** Is a way of earlier still free? Things come and go in a city. */
  *still(points) {
    let h = points[0][1];
    for (let i = 1; i < points.length; i++) {
      const a = points[i - 1], b = points[i], n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[2] - a[2]) / 0.4));
      for (let k = 1; k <= n; k++) {
        const next = this.ground.near(a[0] + (b[0] - a[0]) * k / n, a[2] + (b[2] - a[2]) * k / n, BODY, h);
        if (next !== next) return false;
        h = next;
        if (k % 4 === 0) yield;
      }
      if (i % 4 === 0) yield;
    }
    return true;
  }
}

/** The ways of every room. route() answers a promise, ground(room) what one can stand on right now. */
export function createWays(k) {
  const rooms = new WeakMap();

  function of(room) {
    let r = rooms.get(room);
    if (r) return r;
    r = { ground: new Ground(room.voxels, room.colliders), finder: null, line: [], known: new Map(), off: null, longest: 0 };
    rooms.set(room, r);
    return r;
  }

  const key = (a, b) => `${a.map(v => v.toFixed(1))}|${b.map(v => v.toFixed(1))}`;

  function* work(r, job) {
    const { from, to } = job, there = r.known.get(key(from, to)), back = there ? null : r.known.get(key(to, from)), old = there ?? back;
    if (old && !old.points && k.now() < old.until) return null;
    r.finder ??= new Finder(r.ground);
    if (old?.points && (yield* r.finder.still(old.points))) return there ? old.points : old.points.toReversed();
    const points = yield* r.finder.search(from, to);
    r.known.delete(key(from, to)); r.known.delete(key(to, from));
    r.known.set(key(from, to), { points, until: k.now() + NO_WAY_MS });
    if (r.known.size > KEEP) r.known.delete(r.known.keys().next().value);
    return points;
  }

  /** One tick: a few pieces of the oldest question. */
  function turn(r) {
    const start = performance.now();
    do {
      const job = r.line[0];
      if (!job) break;
      let step;
      try { step = job.run.next(); } catch (err) { k.log.error('A way could not be found', err); step = { done: true, value: null }; }
      if (step.done) { r.line.shift(); job.done(step.value); }
    } while (performance.now() - start < BUDGET);
    r.longest = Math.max(r.longest, performance.now() - start);
    if (!r.line.length) { r.off?.(); r.off = null; }
  }

  k.bus.on('room:close', ({ room }) => {
    const r = rooms.get(room);
    if (!r) return;
    r.off?.();
    for (const job of r.line.splice(0)) job.done(null);
    rooms.delete(room);
  });

  return {
    ground: room => of(room).ground,
    /** The longest piece of work of one tick so far, in ms, for tests. */
    longest: room => of(room).longest,
    route(room, from, to) {
      const r = of(room), job = { from: [...xyz(from)], to: [...xyz(to)], run: null, done: null };
      if (room.closed || ![...job.from, ...job.to].every(Number.isFinite)) return Promise.resolve(null);
      job.run = work(r, job);
      const answer = new Promise(done => { job.done = done; });
      r.line.push(job);
      r.off ??= room.onTick(() => turn(r));
      return answer;
    },
  };
}
