// A road is a ribbon: a smooth line through points, with a width, a bank and edges that may curl up like a coin chute. It may stand on its side or
// on its head. Everything asks the same maths: the wheels, the checks of the server, the model and the gates. Owner: L14, frozen.
//
// Along the ribbon runs s (metres from its beginning), across it u (metres from the middle, positive to the right), away from it h (metres above the surface).

export const STEP = 1;                       // metres between two samples
const FLAT = 0.5;                            // this part of the half width is flat, then the curl begins
export const CURL = 2.6;                     // metres the edge stands higher at curl 1
const UPRIGHT = 7;                           // metres in which a road that is not free finds back to upright
const REACH = 12, CELL = 8;                  // how far from its middle a road is looked for, and the cells of the search
export const LEVEL = 0.4;                    // nobody drives under a ramp and through the edge of the road it comes down on
const UNDER = -2.4, OVER = 9;                // a point this far below or above the surface still belongs to the road
const BESIDE = 1.4;                          // and this far beyond its edge

const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
const soft = t => t * t * (3 - 2 * t);

/** A point between b and c on a centripetal curve through a, b, c, d: it neither overshoots nor makes loops where points stand close together. */
function curve(a, b, c, d, k, out) {
  const gap = (p, q) => Math.max(1e-3, Math.sqrt(Math.hypot(q.x - p.x, q.y - p.y, q.z - p.z)));
  const t1 = gap(a, b), t2 = t1 + gap(b, c), t3 = t2 + gap(c, d), t = t1 + (t2 - t1) * k;
  for (const n of ['x', 'y', 'z']) {
    const A = (a[n] * (t1 - t) + b[n] * t) / t1, B = (b[n] * (t2 - t) + c[n] * (t - t1)) / (t2 - t1), C = (c[n] * (t3 - t) + d[n] * (t - t2)) / (t3 - t2);
    out[n] = (((A * (t2 - t) + B * t) / t2) * (t2 - t) + ((B * (t3 - t) + C * (t - t1)) / (t3 - t1)) * (t - t1)) / (t2 - t1);
  }
  return out;
}
const beyond = (a, b) => ({ x: 2 * a.x - b.x, y: 2 * a.y - b.y, z: 2 * a.z - b.z });

export class Ribbon {
  /**
   * points: [{ x, y, z, w, bank, curl, rim, free }], at least two. w: width in metres. bank: radians, positive lowers the right side. curl: 0..1, how high the edges
   * stand up. These three change softly from point to point; what is left out stays as it was. rim: false = no wall at the edge, one can fall off.
   * free: true = the road may turn over from here to the next point (loops), otherwise it finds back to upright. rim and free hold until a point says otherwise.
   * pads: [{ s, u, w, l }] strips that push, s and u are the middle. gaps: [[from, to]] pieces without a surface.
   */
  constructor({ id = '', points, closed = false, width = 11, pads = [], gaps = [] }) {
    if (!(points?.length >= 2)) throw new Error(`ribbon "${id}" needs at least two points`);
    this.id = id; this.closed = closed; this.pads = pads; this.gaps = gaps;
    this.#sample(this.#dense(points, width));
    this.#frames();
  }

  /** Many places along the curve with the length up to there. */
  #dense(points, width) {
    const n = points.length, last = { w: width, bank: 0, curl: 0, rim: true, free: false };
    const all = points.map(p => { for (const key in last) if (p[key] !== undefined) last[key] = p[key]; return { ...last, x: p.x, y: p.y, z: p.z }; });
    const at = i => (this.closed ? all[(i + n) % n] : i < 0 ? beyond(all[0], all[1]) : i >= n ? beyond(all[n - 1], all[n - 2]) : all[i]);
    const out = [], p = { x: 0, y: 0, z: 0 };
    let s = 0, old = null;
    for (let i = 0; i < (this.closed ? n : n - 1); i++) {
      const a = at(i), b = at(i + 1), parts = Math.max(2, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z) / 0.25));
      for (let j = i ? 1 : 0; j <= parts; j++) {
        const k = j / parts, e = soft(k);
        curve(at(i - 1), a, b, at(i + 2), k, p);
        if (old) s += Math.hypot(p.x - old.x, p.y - old.y, p.z - old.z);
        old = { s, x: p.x, y: p.y, z: p.z, w: a.w + (b.w - a.w) * e, bank: a.bank + (b.bank - a.bank) * e, curl: a.curl + (b.curl - a.curl) * e, rim: a.rim, free: a.free };
        out.push(old);
      }
    }
    this.length = s;
    return out;
  }

  #sample(dense) {
    // An open road ends exactly at its last point, a closed one meets itself.
    const pieces = Math.max(2, Math.round(this.length / STEP)), count = this.count = this.closed ? pieces : pieces + 1;
    this.step = this.length / pieces;
    for (const key of ['px', 'py', 'pz', 'tx', 'ty', 'tz', 'ux', 'uy', 'uz', 'rx', 'ry', 'rz', 'half', 'bank', 'curl']) this[key] = new Float64Array(count);
    this.rim = new Uint8Array(count); this.free = new Uint8Array(count);
    for (let i = 0, j = 0; i < count; i++) {
      const s = i * this.step;
      while (j < dense.length - 2 && dense[j + 1].s < s) j++;
      const a = dense[j], b = dense[j + 1], k = b.s > a.s ? clamp((s - a.s) / (b.s - a.s), 0, 1) : 0, mix = n => a[n] + (b[n] - a[n]) * k;
      this.px[i] = mix('x'); this.py[i] = mix('y'); this.pz[i] = mix('z');
      this.half[i] = mix('w') / 2; this.bank[i] = mix('bank'); this.curl[i] = mix('curl');
      this.rim[i] = a.rim ? 1 : 0; this.free[i] = a.free ? 1 : 0;
    }
    for (let i = 0; i < count; i++) {
      const a = this.closed ? (i + count - 1) % count : Math.max(0, i - 1), b = this.closed ? (i + 1) % count : Math.min(count - 1, i + 1);
      const x = this.px[b] - this.px[a], y = this.py[b] - this.py[a], z = this.pz[b] - this.pz[a], d = Math.hypot(x, y, z) || 1;
      this.tx[i] = x / d; this.ty[i] = y / d; this.tz[i] = z / d;
    }
  }

  /** Up is handed on from sample to sample, so it goes over the top of a loop, and away from loops it is drawn back to the sky. */
  #frames() {
    let x = 0, y = 1, z = 0;
    const back = 1 - Math.exp(-this.step / UPRIGHT);
    for (let round = this.closed ? 0 : 1; round < 2; round++) for (let i = 0; i < this.count; i++) {
      const tx = this.tx[i], ty = this.ty[i], tz = this.tz[i];
      if (!this.free[i] && Math.abs(ty) < 0.97) {
        const first = i === 0 && round === (this.closed ? 0 : 1), k = first ? 1 : back, d = Math.sqrt(1 - ty * ty);
        x += (-ty * tx / d - x) * k; y += ((1 - ty * ty) / d - y) * k; z += (-ty * tz / d - z) * k;
      }
      const along = x * tx + y * ty + z * tz;
      x -= along * tx; y -= along * ty; z -= along * tz;
      const len = Math.hypot(x, y, z) || 1;
      x /= len; y /= len; z /= len;
      const rx = ty * z - tz * y, ry = tz * x - tx * z, rz = tx * y - ty * x, c = Math.cos(this.bank[i]), n = Math.sin(this.bank[i]);
      this.rx[i] = rx * c - x * n; this.ry[i] = ry * c - y * n; this.rz[i] = rz * c - z * n;
      this.ux[i] = x * c + rx * n; this.uy[i] = y * c + ry * n; this.uz[i] = z * c + rz * n;
    }
  }

  wrap(s) { return this.closed ? ((s % this.length) + this.length) % this.length : clamp(s, 0, this.length); }
  isGap(s) { for (const [a, b] of this.gaps) if (s > a && s < b) return true; return false; }

  /** How much higher the surface is at u than in the middle of the road. */
  rise(u, half, curl) { const a = half * FLAT, k = Math.max(0, (Math.min(Math.abs(u), half) - a) / (half - a)); return curl * CURL * k * k; }

  /** The frame at s, into out: x y z the middle of the road, tx ty tz forward, ux uy uz up, rx ry rz right, half, curl, rim. */
  at(s, out = {}) {
    const f = this.wrap(s) / this.step, i = Math.min(Math.floor(f), this.count - 1), j = this.closed ? (i + 1) % this.count : Math.min(i + 1, this.count - 1), k = f - i;
    const mix = a => a[i] + (a[j] - a[i]) * k;
    out.x = mix(this.px); out.y = mix(this.py); out.z = mix(this.pz);
    let x = mix(this.tx), y = mix(this.ty), z = mix(this.tz), d = Math.hypot(x, y, z) || 1;
    out.tx = x /= d; out.ty = y /= d; out.tz = z /= d;
    let a = mix(this.ux), b = mix(this.uy), c = mix(this.uz);
    d = a * x + b * y + c * z; a -= d * x; b -= d * y; c -= d * z;
    d = Math.hypot(a, b, c) || 1;
    out.ux = a /= d; out.uy = b /= d; out.uz = c /= d;
    out.rx = y * c - z * b; out.ry = z * a - x * c; out.rz = x * b - y * a;
    out.half = mix(this.half); out.curl = mix(this.curl); out.rim = this.rim[i] === 1;
    return out;
  }

  /** A place on the surface: { x, y, z } at s, u metres to the right, h metres above it. */
  point(s, u = 0, h = 0, out = {}) {
    const f = this.at(s, frame), v = this.rise(u, f.half, f.curl) + h;
    out.x = f.x + f.rx * u + f.ux * v; out.y = f.y + f.ry * u + f.uy * v; out.z = f.z + f.rz * u + f.uz * v;
    return out;
  }

  /** A Pose (see track.js) standing on the road at s, looking along it. */
  pose(s, u = 0, h = 0) { const p = this.point(s, u, h, {}), f = this.at(s, frame); return { x: p.x, y: p.y, z: p.z, q: quatOf(f.tx, f.ty, f.tz, f.ux, f.uy, f.uz) }; }

  /** Index of the sample nearest to a point among those around index i, or -1 when it runs out of that stretch. */
  around(x, y, z, i, reach = 6) {
    let best = -1, least = Infinity;
    for (let k = -reach; k <= reach; k++) {
      let j = i + k;
      if (this.closed) j = (j + this.count) % this.count; else if (j < 0 || j >= this.count) continue;
      const dx = x - this.px[j], dy = y - this.py[j], dz = z - this.pz[j], d = dx * dx + dy * dy + dz * dz;
      if (d < least) { least = d; best = k; }
    }
    return Math.abs(best) === reach || best === -1 && least === Infinity ? -1 : this.closed ? (i + best + this.count) % this.count : i + best;
  }

  /** Where a point is on this road, measured from sample i. True when it belongs to the road. Fills out as at() does, and s, u, h, nx ny nz (the way out of the surface there), i, gap, pad, ribbon. */
  locate(x, y, z, i, out) {
    const ds = (x - this.px[i]) * this.tx[i] + (y - this.py[i]) * this.ty[i] + (z - this.pz[i]) * this.tz[i], raw = i * this.step + ds;
    if (Math.abs(ds) > 1.6 * this.step) return false;                              // another sample is nearer, or the road ends here
    if (!this.closed && (raw < -0.5 || raw > this.length + 0.5)) return false;
    const s = this.wrap(raw);
    this.at(s, out);
    const dx = x - out.x, dy = y - out.y, dz = z - out.z, u = dx * out.rx + dy * out.ry + dz * out.rz, v = dx * out.ux + dy * out.uy + dz * out.uz;
    const h = v - this.rise(u, out.half, out.curl);
    if (Math.abs(u) > out.half + BESIDE || h < UNDER || h > OVER) return false;
    const a = out.half * FLAT, over = Math.max(0, Math.min(Math.abs(u), out.half) - a), lean = -Math.sign(u) * 2 * out.curl * CURL * over / ((out.half - a) * (out.half - a)), d = Math.hypot(1, lean);
    out.nx = (out.ux + out.rx * lean) / d; out.ny = (out.uy + out.ry * lean) / d; out.nz = (out.uz + out.rz * lean) / d;
    out.s = s; out.u = u; out.h = h; out.i = i; out.ribbon = this; out.gap = this.isGap(s); out.pad = null;
    if (h < 0.8) for (const p of this.pads) if (Math.abs(p.s - s) < p.l / 2 && Math.abs(p.u - u) < p.w / 2) { out.pad = p; break; }
    return true;
  }
}
const frame = {};

/** All roads of a world. near() answers where a point is on them; the last answer in out is where the search begins. */
export class Road {
  constructor(ribbons = []) {
    this.ribbons = ribbons;
    this.cells = new Map();
    ribbons.forEach((r, n) => {
      for (let i = 0; i < r.count; i += 2) {
        const key = cellOf(r.px[i], r.py[i], r.pz[i]);
        let list = this.cells.get(key);
        if (!list) this.cells.set(key, list = []);
        list.push(n, i);
      }
    });
  }

  /**
   * True when the point belongs to a road; out is then filled as in Ribbon.locate. Reuse one out per vehicle and set out.ribbon = null after a jump to another place.
   * Where two roads lie on each other, as at a fork, the one whose middle is nearer counts.
   */
  near(x, y, z, out) {
    const { ribbon } = out;
    if (ribbon) {
      const i = ribbon.around(x, y, z, out.i);
      if (i >= 0 && ribbon.locate(x, y, z, i, out) && out.h < 3 && Math.abs(out.u) < out.half - 2.5) return true;
    }
    return this.search(x, y, z, out);
  }

  search(x, y, z, out, but = null) {
    let best = Infinity, found = null, at = 0;
    const n = Math.ceil(REACH / CELL), cx = Math.floor(x / CELL), cy = Math.floor(y / CELL), cz = Math.floor(z / CELL);
    const seen = this.seen ??= new Map();
    seen.clear();
    for (let a = -n; a <= n; a++) for (let b = -n; b <= n; b++) for (let c = -n; c <= n; c++) {
      const list = this.cells.get(keyOf(cx + a, cy + b, cz + c));
      if (list) for (let k = 0; k < list.length; k += 2) {
        const r = this.ribbons[list[k]], i = list[k + 1], dx = x - r.px[i], dy = y - r.py[i], dz = z - r.pz[i], d = dx * dx + dy * dy + dz * dz;
        if (r === but || d > (REACH + 4) * (REACH + 4)) continue;
        // One road may pass over itself: every separate stretch is a candidate of its own.
        const key = list[k] * 65536 + (i >> 4), old = seen.get(key);
        if (!old) seen.set(key, { r, i, d }); else if (d < old.d) { old.i = i; old.d = d; }
      }
    }
    for (const { r, i } of seen.values()) {
      const j = r.around(x, y, z, i, 4);
      if (j < 0 && !(i < 4 || i >= r.count - 4) || !r.locate(x, y, z, j < 0 ? i : j, probe)) continue;
      const score = Math.abs(probe.h) * 3 + Math.max(0, -probe.h) * 6 + Math.abs(probe.u) * 0.5 + Math.max(0, Math.abs(probe.u) - probe.half) * 8 + (probe.gap ? 20 : 0);
      if (score < best) { best = score; found = r; at = probe.i; }
    }
    if (!found) { out.ribbon = null; return false; }
    return found.locate(x, y, z, at, out);
  }

  /** Is there a wall at the edge somebody at `spot` (an answer of near) is next to? Not where the road is open, and not where another road goes on. One that lies LEVEL metres higher or 1.6 m deeper does not go on. */
  walled(spot) {
    if (!spot.rim) return false;
    const side = Math.sign(spot.u) || 1, d = side * (spot.half + 0.8), v = spot.ribbon.rise(spot.half, spot.half, spot.curl) + 0.3;
    return !(this.ribbons.length > 1 && this.search(spot.x + spot.rx * d + spot.ux * v, spot.y + spot.ry * d + spot.uy * v, spot.z + spot.rz * d + spot.uz * v, other, spot.ribbon) && other.h > -LEVEL && other.h < 1.6 && Math.abs(other.u) < other.half);
  }
}
const probe = {}, other = {};
const keyOf = (x, y, z) => ((x + 512) * 2048 + (y + 512)) * 2048 + (z + 512);
const cellOf = (x, y, z) => keyOf(Math.floor(x / CELL), Math.floor(y / CELL), Math.floor(z / CELL));

/** The turn [x, y, z, w] of something whose front (-Z) looks along t and whose head points along u. t and u stand at right angles. */
export function quatOf(tx, ty, tz, ux, uy, uz) {
  const rx = ty * uz - tz * uy, ry = tz * ux - tx * uz, rz = tx * uy - ty * ux, bx = -tx, by = -ty, bz = -tz, trace = rx + uy + bz;
  if (trace > 0) { const s = 0.5 / Math.sqrt(trace + 1); return [(uz - by) * s, (bx - rz) * s, (ry - ux) * s, 0.25 / s]; }
  if (rx > uy && rx > bz) { const s = 2 * Math.sqrt(1 + rx - uy - bz); return [0.25 * s, (ux + ry) / s, (bx + rz) / s, (uz - by) / s]; }
  if (uy > bz) { const s = 2 * Math.sqrt(1 + uy - rx - bz); return [(ux + ry) / s, 0.25 * s, (by + uz) / s, (bx - rz) / s]; }
  const s = 2 * Math.sqrt(1 + bz - rx - uy);
  return [(bx + rz) / s, (by + uz) / s, 0.25 * s, (ry - ux) / s];
}
/** The other way round: forward and up of a turn, into out as tx ty tz ux uy uz. */
export function axesOf([x, y, z, w], out = {}) {
  out.tx = -2 * (x * z + w * y); out.ty = -2 * (y * z - w * x); out.tz = -(1 - 2 * (x * x + y * y));
  out.ux = 2 * (x * y - w * z); out.uy = 1 - 2 * (x * x + z * z); out.uz = 2 * (y * z + w * x);
  return out;
}
export const quatYaw = yaw => [0, Math.sin(yaw / 2), 0, Math.cos(yaw / 2)];
/** The yaw of a turn, as player.yaw counts it. */
export function yawOf(q) { const a = axesOf(q, frame); return Math.atan2(-a.tx, -a.tz); }
