// The six carts: former coin rides on four wheels. Each is drawn by hand into three buffers (lacquer, chrome, lamps), so a cart is three draw calls and
// its wheels. Front -Z, the ground is y = 0, the driver's feet are at DRIVE.seat. At most 1,500 triangles each; test/garage.test.js counts them. Owner: W14.3.
import { lookOf } from '../../shared/defs/carts.js';

const TAU = Math.PI * 2, RUBBER = '#17161e', DARK = '#262431', CREAM = '#efe5d3', STEEL = '#cfd4da', TEA = '#7a4526', BEAK = '#ff8a2e', YELLOW = '#ffc83d';
const WHEEL = { r: 0.26, w: 0.2, at: [[-0.68, -0.72], [0.68, -0.72], [-0.68, 0.72], [0.68, 0.72]] };
// Numbers from the days of the coin rides: three dots wide, five high, each line as three bits.
const DOTS = ['75557', '26227', '71747', '71717', '55711', '74717', '74757', '71122', '75757', '75717'];

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = v => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
const power = (v, p) => Math.sign(v) * Math.abs(v) ** (2 / p);

/** A pile of triangles in three materials. `on` chooses the one that is drawn into: 'paint', 'chrome' or 'lamp'. */
class Shape {
  constructor(THREE) { this.THREE = THREE; this.on = 'paint'; this.parts = {}; this.tint = new THREE.Color(); }
  get part() { return this.parts[this.on] ??= { position: [], normal: [], color: [], index: [] }; }
  as(on, fn) { const was = this.on; this.on = on; fn(); this.on = was; }
  point(p, n, color) {
    const { position, normal, color: colors } = this.part;
    position.push(p[0], p[1], p[2]); normal.push(n[0], n[1], n[2]);
    this.tint.set(color); colors.push(this.tint.r, this.tint.g, this.tint.b);
    return position.length / 3 - 1;
  }

  /** Rings of n points each, one after the other, shaded round. Seen from outside when the rings go up and their points turn from +X to +Z. */
  skin(rings, color) {
    const n = rings[0].length, sums = rings.map(r => r.map(() => [0, 0, 0])), faces = [], same = (a, b) => Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2]) < 1e-6;
    const face = (...at) => {
      const [a, b, c] = at.map(([i, j]) => rings[i][j]);
      if (same(a, b) || same(b, c) || same(a, c)) return;
      const f = cross(sub(b, a), sub(c, a));
      for (const [i, j] of at) for (let k = 0; k < 3; k++) sums[i][j][k] += f[k];
      faces.push(at);
    };
    for (let i = 0; i + 1 < rings.length; i++) for (let j = 0; j < n; j++) { const o = (j + 1) % n; face([i, j], [i + 1, j], [i + 1, o]); face([i, j], [i + 1, o], [i, o]); }
    // All points of a tip lie at one place and share one normal.
    rings.forEach((r, i) => { if (same(r[0], r[1])) { const all = [0, 0, 0]; for (const s of sums[i]) for (let k = 0; k < 3; k++) all[k] += s[k]; sums[i].fill(all); } });
    const first = rings.map((r, i) => r.map((p, j) => this.point(p, unit(sums[i][j]), typeof color === 'function' ? color(i, j) : color))), { index } = this.part;
    for (const f of faces) index.push(...f.map(([i, j]) => first[i][j]));
  }

  /** A flat lid on a ring of points, seen from the side n points to. */
  lid(ring, n, color) {
    const mid = [0, 1, 2].map(k => ring.reduce((s, p) => s + p[k], 0) / ring.length), c = this.point(mid, n, color), at = ring.map(p => this.point(p, n, color)), { index } = this.part;
    for (let j = 0; j < at.length; j++) {
      const o = (j + 1) % at.length, f = cross(sub(ring[j], mid), sub(ring[o], mid));
      if (f[0] * n[0] + f[1] * n[1] + f[2] * n[2] > 0) index.push(c, at[j], at[o]); else index.push(c, at[o], at[j]);
    }
  }

  ring({ y, w, d, x = 0, z = 0, p = 2 }, n) {
    return Array.from({ length: n }, (_, j) => { const a = j / n * TAU; return [x + power(Math.cos(a), p) * w / 2, y, z + power(Math.sin(a), p) * d / 2]; });
  }
  /**
   * Turned and stretched: a profile of rings { y, w, d, x, z, p }, p rounds the corners (2 an ellipse, 5 nearly a box). Going up is an outside, going down an inside, as on a cup.
   * lids: 'top' and 'bottom' close the ends.
   */
  hull(profile, color, { n = 18, top = null, bottom = null, more = {} } = {}) {
    const rings = profile.map(r => this.ring({ ...more, ...r }, n));
    if (rings.length > 1) this.skin(rings, color);
    if (top) this.lid(rings.at(-1), [0, 1, 0], top);
    if (bottom) this.lid(rings[0], [0, -1, 0], bottom);
  }
  ball(x, y, z, rx, ry, rz, color, n = 8, m = 5) {
    this.skin(Array.from({ length: m + 1 }, (_, i) => { const a = i / m * Math.PI, s = i % m ? Math.sin(a) : 0; return this.ring({ y: y - Math.cos(a) * ry, w: rx * 2 * s, d: rz * 2 * s, x, z }, n); }), color);
  }
  /** A pipe along points [x, y, z, r]. side: a direction that is never along the way; flat: how wide it is towards that side. */
  pipe(points, color, { n = 6, side = [1, 0, 0], flat = 1, ends = true } = {}) {
    const rings = points.map(([x, y, z, r], i) => {
      const t = unit(sub(points[Math.min(points.length - 1, i + 1)], points[Math.max(0, i - 1)])), v = unit(cross(side, t)), u = cross(t, v);
      return Array.from({ length: n }, (_, j) => { const a = j / n * TAU, c = Math.cos(a) * r * flat, s = Math.sin(a) * r; return [x + u[0] * c + v[0] * s, y + u[1] * c + v[1] * s, z + u[2] * c + v[2] * s]; });
    });
    this.skin(rings, color);
    const end = i => unit(sub(points[i ? points.length - 1 : 0], points[i ? points.length - 2 : 1])), tone = typeof color === 'function' ? color(0, 0) : color;
    if (ends) for (const i of [0, 1]) if (points.at(i ? -1 : 0)[3] > 0.02) this.lid(rings.at(i ? -1 : 0), end(i), tone);
  }
  /** turn: radians about X. */
  box(w, h, d, x, y, z, color, turn = 0) {
    const c = Math.cos(turn), s = Math.sin(turn), put = v => [v[0], v[1] * c - v[2] * s, v[1] * s + v[2] * c], { index } = this.part;
    for (let axis = 0; axis < 3; axis++) for (const way of [-1, 1]) {
      const u = (axis + 1) % 3, v = (axis + 2) % 3, half = [w / 2, h / 2, d / 2], n = [0, 0, 0], at = [];
      n[axis] = way;
      for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const p = [0, 0, 0]; p[axis] = way * half[axis]; p[u] = a * half[u]; p[v] = b * half[v]; const q = put(p); at.push(this.point([q[0] + x, q[1] + y, q[2] + z], put(n), color)); }
      if (way > 0) index.push(at[0], at[1], at[2], at[0], at[2], at[3]); else index.push(at[0], at[2], at[1], at[0], at[3], at[2]);
    }
  }
  /** A round plate with the number on it. out: where it looks, along X or Z; tip: how far its upper edge leans back. */
  plate(number, at, out, r, back, front, tip = 0) {
    const right = unit(cross([0, 1, 0], out)), up = unit([-out[0] * tip, 1, -out[2] * tip]), n = cross(right, up), { index } = this.part;
    const spot = (u, v, w) => [0, 1, 2].map(k => at[k] + right[k] * u + up[k] * v + n[k] * w);
    this.lid(Array.from({ length: 12 }, (_, j) => spot(Math.cos(j / 12 * TAU) * r, Math.sin(j / 12 * TAU) * r, 0)), n, back);
    const text = String(number), dot = r * 0.215, wide = text.length * 4 - 1;
    [...text].forEach((ch, i) => [...DOTS[ch]].forEach((bits, line) => {
      for (let c = 0; c < 3; c++) {
        if (!(bits >> (2 - c) & 1)) continue;
        let to = c;
        while (to < 2 && bits >> (1 - to) & 1) to++;                               // one stroke for dots that touch
        const u0 = (i * 4 + c - wide / 2) * dot, u1 = (i * 4 + to + 1 - wide / 2) * dot, v1 = (2.5 - line) * dot * 1.12, v0 = v1 - dot * 1.12;
        const q = [[u0, v0], [u1, v0], [u1, v1], [u0, v1]].map(([u, v]) => this.point(spot(u, v, 0.008), n, front));
        index.push(q[0], q[1], q[2], q[0], q[2], q[3]);
        c = to;
      }
    }));
  }

  get triangles() { return Object.values(this.parts).reduce((s, p) => s + p.index.length / 3, 0); }
  geometries() {
    const { THREE } = this;
    return Object.fromEntries(Object.entries(this.parts).map(([name, p]) => {
      const g = new THREE.BufferGeometry();
      for (const key of ['position', 'normal', 'color']) g.setAttribute(key, new THREE.Float32BufferAttribute(p[key], 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(p.position.length / 3 * 2), 2));
      g.setIndex(p.index);
      g.computeBoundingSphere();
      return [name, g];
    }));
  }
}

/** More points along a bend that is given with few. */
function bend(points, each = 2) {
  const out = [], at = i => points[Math.max(0, Math.min(points.length - 1, i))];
  for (let i = 0; i + 1 < points.length; i++) for (let s = 0; s < each; s++) {
    const t = s / each, [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    out.push([0, 1, 2, 3].map(k => 0.5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t * t * t)));
  }
  out.push(points.at(-1));
  return out;
}

// ── what all of them have ─────────────────────────────────────────────────
/** The slot that used to start them. It is what one sees of a cart in front of oneself, so it says what it was. */
function coinBox(s, look, x, y, z) {
  s.as('chrome', () => s.box(0.3, 0.34, 0.14, x, y, z, STEEL));
  s.box(0.035, 0.15, 0.02, x + 0.05, y + 0.04, z + 0.072, RUBBER);
  s.box(0.07, 0.07, 0.03, x - 0.07, y + 0.05, z + 0.072, look.trim);
  s.as('lamp', () => s.box(0.22, 0.045, 0.03, x, y - 0.11, z + 0.07, look.glow));
}
function wheelAndLamps(s, look, { lamps = null, strips = 0.52 } = {}) {
  const steer = Array.from({ length: 11 }, (_, i) => { const a = i / 10 * TAU; return [Math.cos(a) * 0.17, 1.36 + Math.sin(a) * 0.15, -0.3 - Math.sin(a) * 0.09, 0.024]; });
  s.pipe(steer, RUBBER, { n: 3, side: unit([0, 0.5, 0.86]), ends: false });
  s.as('chrome', () => s.pipe([[0, 1.35, -0.31, 0.022], [0, 0.82, -0.72, 0.03]], STEEL, { n: 5, ends: false }));
  s.box(0.92, 0.12, 1.7, 0, 0.33, 0, DARK);
  s.as('lamp', () => {
    for (const x of [-strips, strips]) s.box(0.04, 0.05, 1, x, 0.27, 0, look.glow);
    if (lamps) for (const x of [-lamps[0], lamps[0]]) s.ball(x, lamps[1], lamps[2], lamps[3], lamps[3], 0.07, look.glow, 8, 4);
  });
}
/** Number plates are cream with dark figures, so they can be read on every lacquer. */
const number = (s, look, at, out, r, tip) => s.plate(look.number, at, out, r, CREAM, RUBBER, tip);
const bothSides = (s, look, x, y, z, r, tip) => { for (const way of [-1, 1]) number(s, look, [x * way, y, z], [way, 0, 0], r, tip); };

// ── the six ───────────────────────────────────────────────────────────────
const DRAW = {
  bumper(s, look) {
    s.hull([{ y: 0.24, w: 1.4, d: 2.1 }, { y: 0.31, w: 1.58, d: 2.32 }, { y: 0.47, w: 1.58, d: 2.32 }, { y: 0.54, w: 1.4, d: 2.1 }], RUBBER, { n: 22, more: { p: 3.2 } });
    s.hull([{ y: 0.52, w: 1.4, d: 2.1 }, { y: 0.74, w: 1.3, d: 1.98 }, { y: 0.86, w: 1.16, d: 1.84 }], look.paint, { n: 22, more: { p: 3 } });
    s.hull([{ y: 0.86, w: 1.16, d: 1.84 }, { y: 0.9, w: 1.06, d: 1.74 }], look.trim, { n: 22, more: { p: 3 } });
    s.hull([{ y: 0.9, w: 1.06, d: 1.74 }, { y: 0.5, w: 0.9, d: 1.5 }], DARK, { n: 22, more: { p: 3 }, top: DARK });
    s.ball(0, 0.68, -0.52, 0.58, 0.42, 0.55, look.paint, 14, 6);
    s.ball(0, 0.68, -0.52, 0.12, 0.435, 0.565, look.trim, 8, 8);
    s.hull([{ y: 0.55, w: 0.92, d: 0.24, z: 0.6 }, { y: 1.1, w: 0.86, d: 0.2, z: 0.66 }, { y: 1.22, w: 0.6, d: 0.1, z: 0.68 }], look.trim, { n: 12, more: { p: 3.4 }, top: look.trim });
    s.as('chrome', () => s.pipe([[0.36, 0.8, 0.84, 0.028], [0.36, 2.2, 0.98, 0.02]], STEEL, { n: 6 }));
    s.box(0.36, 0.03, 0.24, 0.36, 2.2, 0.98, DARK, 0.1);
    s.as('lamp', () => s.ball(0.36, 2.3, 0.98, 0.09, 0.09, 0.09, look.glow, 8, 5));
    wheelAndLamps(s, look, { lamps: [0.36, 0.68, -0.99, 0.13], strips: 0.6 });
    bothSides(s, look, 0.7, 0.7, 0.18, 0.17, 0.32);
    coinBox(s, look, 0.24, 0.72, 1.06); number(s, look, [-0.24, 0.72, 1.06], [0, 0, 1], 0.17, 0.2);
  },

  tub(s, look) {
    s.hull([{ y: 0.36, w: 0.8, d: 1.6 }, { y: 0.5, w: 1.06, d: 1.9 }, { y: 0.78, w: 1.22, d: 2.08 }, { y: 1, w: 1.28, d: 2.16 }], look.paint, { n: 22, more: { p: 2.6 } });
    s.hull([{ y: 0.98, w: 1.27, d: 2.15 }, { y: 1.03, w: 1.42, d: 2.32 }, { y: 1.1, w: 1.38, d: 2.28 }, { y: 1.09, w: 1.2, d: 2.08 }], look.trim, { n: 22, more: { p: 2.6 } });
    s.hull([{ y: 1.09, w: 1.2, d: 2.08 }, { y: 0.46, w: 0.92, d: 1.7 }], CREAM, { n: 22, more: { p: 2.6 }, top: CREAM });
    s.as('chrome', () => {
      s.pipe(bend([[0, 1.08, -1, 0.05], [0, 1.36, -1, 0.05], [0, 1.44, -0.86, 0.045], [0, 1.32, -0.76, 0.045]]), STEEL);
      // The shower stands at the corner: in the middle it would stand before the road, for whoever looks over the shoulder of the driver.
      s.pipe(bend([[0.5, 1.05, 0.92, 0.03], [0.52, 2.1, 0.94, 0.03], [0.44, 2.34, 0.8, 0.03], [0.3, 2.3, 0.6, 0.03]]), STEEL, { n: 5 });
      s.hull([{ y: 2.12, w: 0.34, d: 0.34, x: 0.28, z: 0.57 }, { y: 2.18, w: 0.32, d: 0.32, x: 0.28, z: 0.57 }, { y: 2.32, w: 0.08, d: 0.08, x: 0.29, z: 0.58 }], STEEL, { n: 10 });
    });
    s.as('lamp', () => s.lid(s.ring({ y: 2.115, w: 0.3, d: 0.3, x: 0.28, z: 0.57 }, 10), [0, -1, 0], look.glow));
    for (const x of [-0.22, 0.22]) { s.box(0.04, 0.16, 0.04, x, 1.17, -1, STEEL); s.ball(x, 1.27, -1, 0.09, 0.045, 0.09, x < 0 ? '#ff4f7b' : '#6aa8ff', 6, 4); }
    s.ball(-0.42, 1.2, -0.8, 0.13, 0.1, 0.17, YELLOW, 8, 5); s.ball(-0.42, 1.36, -0.88, 0.09, 0.09, 0.09, YELLOW, 8, 5); s.box(0.07, 0.025, 0.08, -0.42, 1.34, -0.99, BEAK);
    wheelAndLamps(s, look, { lamps: [0.34, 0.76, -0.96, 0.13] });
    bothSides(s, look, 0.63, 0.78, 0.1, 0.19, -0.16);
    coinBox(s, look, 0.24, 0.74, 1.06); number(s, look, [-0.24, 0.76, 1.06], [0, 0, 1], 0.17, -0.12);
  },

  teacup(s, look) {
    s.hull([{ y: 0.5, w: 1, d: 1.4 }, { y: 0.6, w: 1.64, d: 2.16 }, { y: 0.64, w: 1.7, d: 2.22 }, { y: 0.62, w: 1.58, d: 2.08 }, { y: 0.56, w: 0.9, d: 1.2 }], look.trim, { n: 24, more: { p: 2.1 } });
    const at = { z: 0.05 };
    s.hull([{ y: 0.56, w: 0.8, d: 0.8 }, { y: 0.62, w: 0.98, d: 0.98 }, { y: 0.8, w: 1.26, d: 1.26 }, { y: 1.02, w: 1.4, d: 1.4 }, { y: 1.2, w: 1.44, d: 1.44 }], look.paint, { n: 22, more: at });
    s.hull([{ y: 0.96, w: 1.39, d: 1.39 }, { y: 0.965, w: 1.41, d: 1.41 }, { y: 1.05, w: 1.445, d: 1.445 }, { y: 1.055, w: 1.42, d: 1.42 }], look.trim, { n: 22, more: at });
    s.hull([{ y: 1.2, w: 1.44, d: 1.44 }, { y: 1.225, w: 1.4, d: 1.4 }, { y: 1.2, w: 1.35, d: 1.35 }], look.trim, { n: 22, more: at });
    s.hull([{ y: 1.2, w: 1.35, d: 1.35 }, { y: 0.86, w: 1.22, d: 1.22 }], CREAM, { n: 22, more: at, top: TEA });
    s.pipe(bend([[0.66, 1.08, 0.05, 0.06], [0.95, 1.1, 0.05, 0.06], [0.98, 0.85, 0.05, 0.055], [0.62, 0.72, 0.05, 0.05]]), look.paint, { side: [0, 0, 1], ends: false });
    s.as('chrome', () => { s.pipe([[-0.28, 0.9, 0.42, 0.025], [-0.42, 1.85, 0.78, 0.02], [-0.44, 1.98, 0.83, 0.03]], STEEL, { n: 5 }); s.ball(-0.47, 2.12, 0.88, 0.1, 0.17, 0.04, STEEL, 8, 5); });
    s.pipe([[0.3, 1.21, 0.68, 0.008], [0.34, 1, 0.76, 0.008]], CREAM, { n: 3, ends: false });
    wheelAndLamps(s, look, { lamps: [0.4, 0.72, -0.86, 0.13] });
    number(s, look, [-0.67, 0.83, 0.05], [-1, 0, 0], 0.17, -0.3);
    s.box(0.72, 0.2, 0.2, 0, 0.68, 0.92, look.trim);
    coinBox(s, look, 0.2, 0.84, 0.98); number(s, look, [-0.2, 0.86, 0.97], [0, 0, 1], 0.17);
    number(s, look, [0.72, 0.86, -0.32], unit([1, 0, -0.55]), 0.15, -0.3);
  },

  snail(s, look) {
    const deep = `#${new s.THREE.Color(look.trim).multiplyScalar(0.42).getHexString()}`;
    s.hull([{ y: 0.28, w: 0.9, d: 1.9 }, { y: 0.34, w: 1.34, d: 2.5 }, { y: 0.44, w: 1.2, d: 2.34 }], look.trim, { n: 16, more: { p: 2.3, z: 0.05 } });
    s.hull([{ y: 0.42, w: 1.2, d: 2.3 }, { y: 0.66, w: 1.22, d: 2.14 }, { y: 0.88, w: 1, d: 1.5 }, { y: 0.98, w: 0.96, d: 1.02 }], look.paint, { n: 16, more: { p: 2.3 } });
    s.hull([{ y: 0.96, w: 0.94, d: 1 }, { y: 1.02, w: 1.02, d: 1.08 }, { y: 1.05, w: 0.94, d: 1 }, { y: 0.8, w: 0.84, d: 0.9 }], look.trim, { n: 16, more: { p: 2.3 }, top: DARK });
    s.pipe(bend([[0, 0.6, -0.72, 0.3], [0, 0.86, -1.02, 0.24], [0, 1.14, -1.12, 0.21]]), look.paint, { n: 8 });
    s.ball(0, 1.2, -1.18, 0.23, 0.21, 0.26, look.paint, 10, 5);
    for (const x of [-1, 1]) {
      s.pipe([[x * 0.1, 1.34, -1.16, 0.04], [x * 0.17, 1.6, -1.2, 0.032], [x * 0.25, 1.78, -1.26, 0.03]], look.paint, { n: 5, ends: false });
      s.as('lamp', () => s.ball(x * 0.26, 1.86, -1.28, 0.1, 0.1, 0.1, look.glow, 8, 5));
      s.box(0.05, 0.06, 0.02, x * 0.26, 1.86, -1.385, RUBBER);
      s.box(0.05, 0.025, 0.02, x * 0.06, 1.12, -1.425, RUBBER, x * 0.01);
    }
    // The shell is one long pipe, rolled up, in stripes that run with it.
    const turns = 2.1, steps = 22, roll = Array.from({ length: steps }, (_, i) => { const t = i / (steps - 1), a = -0.75 * Math.PI + t * turns * TAU, r = 0.42 * (1 - t) ** 0.85; return [0, 1.14 + Math.sin(a) * r, 0.96 - Math.cos(a) * r, 0.055 + 0.225 * (1 - t) ** 0.8]; });
    s.pipe(roll, i => (i % 4 < 2 ? look.trim : deep), { n: 7, flat: 1.25 });
    wheelAndLamps(s, look, { strips: 0.58 });
    bothSides(s, look, 0.625, 0.6, -0.02, 0.15, 0.05);
    coinBox(s, look, 0.24, 0.6, 1.13); number(s, look, [-0.22, 0.6, 1.13], [0, 0, 1], 0.15, 0.1);
  },

  swan(s, look) {
    s.hull([{ y: 0.34, w: 0.8, d: 1.5 }, { y: 0.52, w: 1.12, d: 1.96 }, { y: 0.76, w: 1.2, d: 2.1 }, { y: 0.96, w: 1.06, d: 1.86 }], look.paint, { n: 18, more: { p: 2.2 } });
    s.hull([{ y: 0.96, w: 1.06, d: 1.86 }, { y: 1, w: 0.98, d: 1.7 }, { y: 0.8, w: 0.88, d: 1.5 }], look.trim, { n: 18, more: { p: 2.2 }, top: DARK });
    s.pipe(bend([[0, 0.72, -0.72, 0.3], [0, 1.02, -1.06, 0.2], [0, 1.42, -1.04, 0.13], [0, 1.78, -0.88, 0.11], [0, 2.02, -1, 0.13]]), look.paint, { n: 8 });
    s.ball(0, 2.03, -1.08, 0.13, 0.13, 0.2, look.paint, 8, 5);
    s.pipe([[0, 2.03, -1.22, 0.085], [0, 1.99, -1.36, 0.06], [0, 1.95, -1.52, 0.022]], look.trim === look.paint ? BEAK : look.trim, { n: 6, flat: 1.15 });
    s.box(0.12, 0.05, 0.06, 0, 2.1, -1.25, RUBBER, 0.5);
    for (const x of [-1, 1]) {
      s.ball(x * 0.115, 2.07, -1.13, 0.03, 0.035, 0.035, RUBBER, 5, 4);
      s.ball(x * 0.6, 0.94, 0.12, 0.1, 0.3, 0.72, look.paint, 8, 5);
      s.ball(x * 0.68, 0.98, 0.34, 0.08, 0.24, 0.72, look.paint, 8, 5);
      s.pipe([[x * 0.68, 0.98, 0.7, 0.16], [x * 0.68, 1.2, 1.1, 0.1], [x * 0.64, 1.42, 1.32, 0.015]], look.trim, { n: 6, flat: 0.4 });
    }
    s.pipe([[0, 0.86, 0.72, 0.26], [0, 1.08, 1.06, 0.2], [0, 1.4, 1.3, 0.03]], look.paint, { n: 8, flat: 1.3 });
    wheelAndLamps(s, look, { lamps: [0.34, 0.68, -0.92, 0.12] });
    bothSides(s, look, 0.765, 0.97, 0.3, 0.165);
    coinBox(s, look, 0.22, 0.66, 1.06); number(s, look, [-0.22, 0.68, 1.06], [0, 0, 1], 0.16);
  },

  float(s, look) {
    s.box(1.36, 0.12, 2.1, 0, 0.56, 0.04, look.trim);
    s.hull([{ y: 0.3, w: 1.28, d: 0.5 }, { y: 0.42, w: 1.36, d: 0.6 }, { y: 0.88, w: 1.32, d: 0.54 }, { y: 1, w: 1.2, d: 0.42 }], look.paint, { n: 18, more: { p: 4, z: -0.86 }, top: look.paint });
    s.hull([{ y: 0.64, w: 1.345, d: 0.585 }, { y: 0.74, w: 1.345, d: 0.58 }], look.trim, { n: 18, more: { p: 4, z: -0.862 } });
    s.as('chrome', () => {
      s.box(1.42, 0.09, 0.08, 0, 0.36, -1.17, STEEL);
      s.pipe([[-0.56, 0.98, -0.82, 0.028], [-0.54, 1.62, -0.66, 0.028], [-0.42, 1.74, -0.63, 0.028], [0.42, 1.74, -0.63, 0.028], [0.54, 1.62, -0.66, 0.028], [0.56, 0.98, -0.82, 0.028]], STEEL, { n: 5, side: [0, 0.2, 1], ends: false });
      for (const [x, z] of [[-0.6, 0.5], [0.6, 0.5], [-0.6, 1.06], [0.6, 1.06]]) s.box(0.045, 1.42, 0.045, x, 1.32, z, STEEL);
    });
    s.box(1, 0.24, 0.42, 0, 0.72, 0.2, DARK); s.box(1, 0.5, 0.1, 0, 1.06, 0.42, look.trim, 0.12);
    s.box(1.24, 0.3, 0.64, 0, 0.77, 0.79, look.trim); s.box(1.12, 0.02, 0.54, 0, 0.925, 0.79, DARK);
    for (let i = 0; i < 6; i++) {
      const x = -0.38 + (i % 3) * 0.38, z = i < 3 ? 0.65 : 0.94;
      s.hull([{ y: 0.9, w: 0.21, d: 0.21 }, { y: 1.12, w: 0.21, d: 0.21 }, { y: 1.22, w: 0.075, d: 0.075 }, { y: 1.29, w: 0.075, d: 0.075 }], '#f7f3ea', { n: 6, more: { x, z } });
      s.as('lamp', () => s.hull([{ y: 1.28, w: 0.1, d: 0.1, x, z }, { y: 1.33, w: 0.08, d: 0.08, x, z }], look.glow, { n: 6, top: look.glow }));
    }
    s.hull([{ y: 1.98, w: 1.34, d: 0.78 }, { y: 2.02, w: 1.42, d: 0.86 }, { y: 2.12, w: 1.4, d: 0.84 }, { y: 2.2, w: 1.16, d: 0.6 }], look.paint, { n: 16, more: { p: 5, z: 0.78 }, top: look.paint, bottom: CREAM });
    wheelAndLamps(s, look, { lamps: [0.42, 0.62, -1.15, 0.14], strips: 0.6 });
    bothSides(s, look, 0.692, 0.8, -0.86, 0.15); bothSides(s, look, 0.63, 0.77, 0.79, 0.14);
    coinBox(s, look, 0.3, 0.74, 1.13); number(s, look, [-0.26, 0.78, 1.12], [0, 0, 1], 0.14);
  },
};

/** One wheel about the X axis. Its cap is painted in quarters, so that one sees it roll. */
function drawWheel(s, look) {
  const n = 12, { r, w } = WHEEL, ring = (x, k) => Array.from({ length: n }, (_, j) => { const a = -j / n * TAU; return [x, Math.cos(a) * k, Math.sin(a) * k]; });
  s.skin([ring(-w / 2, r), ring(w / 2, r)], RUBBER);
  for (const way of [-1, 1]) {
    s.lid(ring(way * w / 2, r), [way, 0, 0], RUBBER);
    const rim = ring(way * (w / 2 + 0.006), r * 0.68);
    for (let q = 0; q < 4; q += 2) {
      const at = [[way * (w / 2 + 0.03), 0, 0], ...rim.slice(q * 3, q * 3 + 4)], { index } = s.part;
      const ids = at.map(p => s.point(p, [way, 0, 0], look.trim));
      for (let i = 1; i + 1 < ids.length; i++) { const f = cross(sub(at[i], at[0]), sub(at[i + 1], at[0])); if (f[0] * way > 0) index.push(ids[0], ids[i], ids[i + 1]); else index.push(ids[0], ids[i + 1], ids[i]); }
    }
  }
}

/** The geometries of a look, without anything of the page: { body: { paint, chrome, lamp }, wheel, triangles }. The tests count with it. */
export function drawCart(THREE, given) {
  const look = lookOf(given), body = new Shape(THREE), wheel = new Shape(THREE);
  DRAW[look.body](body, look);
  drawWheel(wheel, look);
  return { body: body.geometries(), wheel: wheel.geometries().paint, triangles: body.triangles + wheel.triangles * WHEEL.at.length };
}

/**
 * model(look, { trails }) -> { object, wheels: [Object3D] x4 (front left, front right, rear left, rear right; they roll about x, the front ones turn about y), glow(v 0..1), update(dt, ent), dispose() }.
 * Equal looks share their geometry, however many carts wear them.
 */
export function createModels(app, trails) {
  const { kit } = app.props, { THREE } = kit, drawn = new Map();
  const paint = () => kit.mat({ rough: 0.33, rim: 0.5, vertexColors: true }), chrome = () => kit.mat({ rough: 0.17, metal: 0.75, vertexColors: true });

  function take(look) {
    const key = [look.body, look.paint, look.trim, look.glow, look.number].join();
    let shape = drawn.get(key);
    if (!shape) {
      shape = { ...drawCart(THREE, look), key, used: 0 };
      for (const g of [...Object.values(shape.body), shape.wheel]) g.userData.shared = true;           // engine.dispose leaves it alone, others may still wear it
      drawn.set(key, shape);
    }
    shape.used++;
    return shape;
  }
  function give(shape) {
    if (--shape.used > 0) return;
    drawn.delete(shape.key);
    for (const g of [...Object.values(shape.body), shape.wheel]) g.dispose();
  }

  return function model(given) {
    const look = lookOf(given), shape = take(look), object = new THREE.Group(), wheels = [];
    const lamp = kit.mat({ own: true, color: '#ffffff', glow: true, glowPower: 0.75, vertexColors: true, rough: 0.33 }), of = { paint: paint(), chrome: chrome(), lamp };
    for (const [name, geometry] of Object.entries(shape.body)) { const mesh = new THREE.Mesh(geometry, of[name]); mesh.castShadow = name !== 'lamp'; object.add(mesh); }
    for (const [x, z] of WHEEL.at) {
      const pivot = new THREE.Group(), mesh = new THREE.Mesh(shape.wheel, of.paint);
      mesh.castShadow = true;
      pivot.rotation.order = 'YXZ';
      pivot.position.set(x, WHEEL.r, z);
      pivot.add(mesh); object.add(pivot); wheels.push(pivot);
    }
    const trail = trails?.(look.trail, look) ?? null;
    const meshes = [], far = lamp.uniforms.uReach, near = { value: 1e9 };
    object.traverse(o => { if (o.isMesh) meshes.push([o, o.material]); });
    let gone = false, faded = false, shaded = true, thin = null;                                  // thin: lacquer and chrome of this one cart alone
    return {
      object, wheels, look,
      /** 0 as always, 1 blazing. */
      glow(v) { lamp.glowPower = 0.75 + Math.max(0, Math.min(1, v || 0)) * 2.4; },
      /** What is left of it before the lens: k 1 all, 0 nothing; d: metres to the lens. Dots are left out as they are at the far end of the world, so this needs no shader of its own. */
      fade(k, d) {
        const on = k < 1;
        if (!on && !faded) return;
        near.value = d + 14 * k;
        if (on !== faded) {
          faded = on;
          thin ??= new Map([of.paint, of.chrome].map(m => { const own = m.clone(); own.uniforms.uReach = near; return [m, own]; }));
          lamp.uniforms.uReach = on ? near : far;
          for (const [mesh, m] of meshes) mesh.material = on ? thin.get(m) ?? m : m;
        }
        lamp.uniformsNeedUpdate = true;
        for (const m of thin.values()) m.uniformsNeedUpdate = true;
      },
      /** Does it throw a shadow? From afar nobody sees that it does not, and it saves half of its draw calls. */
      shade(on) { if (on === shaded) return; shaded = on; for (const [mesh, m] of meshes) mesh.castShadow = on && m !== lamp; },
      update(dt, ent) { if (ent) trail?.(dt, ent); },
      dispose() { if (gone) return; gone = true; object.removeFromParent(); lamp.dispose(); if (thin) for (const m of thin.values()) m.dispose(); give(shape); },
    };
  };
}
