// A small sculpting kit: every avatar is lofted from rings and tubes into one mesh with vertex colours,
// surface values and one or two bones per vertex. Pure arrays, no three.js, so it also runs in tests.
// Bind pose: feet at y 0, looking towards -Z, the right hand at +X, arms and legs hanging straight down.

export const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
export const mix = (a, b, t) => a + (b - a) * t;
export const ramp = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export const rgb = hex => { const n = parseInt(hex.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; };
const toHex = c => '#' + c.map(v => clamp(Math.round(v), 0, 255).toString(16).padStart(2, '0')).join('');
/** Mixes two colours, t = 1 gives b. */
export const blend = (a, b, t) => { const x = rgb(a), y = rgb(b); return toHex([mix(x[0], y[0], t), mix(x[1], y[1], t), mix(x[2], y[2], t)]); };
export const darker = (hex, t = 0.25) => blend(hex, '#120e1c', t);
export const lighter = (hex, t = 0.25) => blend(hex, '#fff6e6', t);

const TAU = Math.PI * 2;
const power = (v, e) => Math.sign(v) * Math.pow(Math.abs(v), e);

/** Leaves out the rows of a shape that lie almost on the line between their neighbours: [row, how far row i is off the line from a to c]. */
function thin(rows, off, limit) {
  const kept = [rows[0]];
  for (let i = 1; i < rows.length; i++) if (i === rows.length - 1 || off(kept[kept.length - 1], rows[i], rows[i + 1]) > limit) kept.push(rows[i]);
  return kept;
}
const along = (a, b, c, k) => { const d = c[k] - a[k]; return Math.abs(d) < 1e-6 ? 0.5 : clamp((b[k] - a[k]) / d, 0, 1); };
const ringOff = (a, b, c) => {
  if (b[4]?.c || b[4]?.hard || a[4]?.c || c[4]?.c || c[4]?.hard) return 1;
  const t = along(a, b, c, 0), r = (q, k) => q[k] ?? q[k - 1] ?? q[1], z = q => q[4]?.z ?? 0, x = q => q[4]?.x ?? 0;
  return Math.max(Math.abs(b[1] - mix(a[1], c[1], t)), Math.abs(r(b, 2) - z(b) - mix(r(a, 2) - z(a), r(c, 2) - z(c), t)), Math.abs(r(b, 3) + z(b) - mix(r(a, 3) + z(a), r(c, 3) + z(c), t)), Math.abs(x(b) - mix(x(a), x(c), t)));
};

export class Mesh {
  /** detail below 1 makes every round shape with fewer sides. */
  constructor(detail = 1) {
    this.detail = detail;
    this.pos = []; this.nor = []; this.col = []; this.mat = []; this.skin = []; this.idx = [];
    this.pen = { c: [255, 255, 255], rough: 0.8, metal: 0, glow: 0, face: 0 };
    this.bones = [0, 0, 0];
    this.tone = null;                                                      // a finish laid over every colour except `bare`, the skin
    this.bare = null;
    this.tf = null;
    this.tfStack = [];
  }
  sides(n) { return Math.max(Math.min(n, this.detail < 0.5 ? 3 : this.detail < 0.6 ? 4 : 5), Math.round(n * this.detail), 3); }
  get triangles() { return this.idx.length / 3; }

  /** Surface of everything that follows. */
  paint(hex, { rough = 0.8, metal = 0, glow = 0, face = 0 } = {}) {
    this.pen = { c: rgb(hex), rough, metal, glow, face };
    if (this.tone && hex !== this.bare) Object.assign(this.pen, this.tone);
    return this;
  }
  /** Bone of everything that follows, or a blend of two. */
  bone(a, b = a, w = 0) { this.bones = [a, b, w]; return this; }

  /** Runs fn with its shapes moved, turned (radians, order Y X Z) and scaled. A negative scale mirrors. */
  place(at, turn, scale, fn) {
    const [rx, ry, rz] = turn ?? [0, 0, 0], s = scale === undefined ? [1, 1, 1] : typeof scale === 'number' ? [scale, scale, scale] : scale;
    const cx = Math.cos(rx), sx = Math.sin(rx), cy = Math.cos(ry), sy = Math.sin(ry), cz = Math.cos(rz), sz = Math.sin(rz);
    const local = [
      (cy * cz + sy * sx * sz) * s[0], (sy * sx * cz - cy * sz) * s[1], sy * cx * s[2], at[0],
      cx * sz * s[0], cx * cz * s[1], -sx * s[2], at[1],
      (cy * sx * sz - sy * cz) * s[0], (sy * sz + cy * sx * cz) * s[1], cy * cx * s[2], at[2],
    ];
    this.tfStack.push(this.tf);
    this.tf = this.tf ? multiply(this.tf, local) : local;
    fn(this);
    this.tf = this.tfStack.pop();
    return this;
  }

  vertex(x, y, z, bones, ao = 1, color = null) {
    const t = this.tf, p = this.pen, c = color ?? p.c, b = bones ?? this.bones;
    if (t) { const X = t[0] * x + t[1] * y + t[2] * z + t[3], Y = t[4] * x + t[5] * y + t[6] * z + t[7]; z = t[8] * x + t[9] * y + t[10] * z + t[11]; x = X; y = Y; }
    this.pos.push(x, y, z); this.nor.push(0, 0, 0);
    this.col.push(c[0], c[1], c[2], clamp(ao, 0, 1) * 255);
    this.mat.push(p.rough * 255, p.metal * 255, clamp(p.glow, 0, 1) * 255, p.face * 255);
    this.skin.push(b[0], b[1], clamp(b[2], 0, 1) * 255, 0);
    return this.pos.length / 3 - 1;
  }

  /** Smooth normals for the triangles added since the marks; welds are vertex pairs that must share one. */
  finish(v0, i0, welds) {
    const { pos, nor, idx } = this, t = this.tf;
    const flip = t && t[0] * (t[5] * t[10] - t[6] * t[9]) - t[1] * (t[4] * t[10] - t[6] * t[8]) + t[2] * (t[4] * t[9] - t[5] * t[8]) < 0;
    for (let i = i0; i < idx.length; i += 3) {
      if (flip) { const s = idx[i + 1]; idx[i + 1] = idx[i + 2]; idx[i + 2] = s; }
      const a = idx[i] * 3, b = idx[i + 1] * 3, c = idx[i + 2] * 3;
      const ux = pos[b] - pos[a], uy = pos[b + 1] - pos[a + 1], uz = pos[b + 2] - pos[a + 2];
      const vx = pos[c] - pos[a], vy = pos[c + 1] - pos[a + 1], vz = pos[c + 2] - pos[a + 2];
      const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      for (const k of [a, b, c]) { nor[k] += nx; nor[k + 1] += ny; nor[k + 2] += nz; }
    }
    if (welds) {
      for (const [a, b] of welds) for (let k = 0; k < 3; k++) { const s = nor[a * 3 + k] + nor[b * 3 + k]; nor[a * 3 + k] = s; nor[b * 3 + k] = s; }
    }
    for (let v = v0 * 3; v < nor.length; v += 3) {
      const l = Math.hypot(nor[v], nor[v + 1], nor[v + 2]) || 1;
      nor[v] /= l; nor[v + 1] /= l; nor[v + 2] /= l;
    }
  }

  /**
   * Skin over a stack of rings: [y, rx, front, back, extra]. front is the radius towards -Z, back towards +Z, both default to rx.
   * extra: x, z (centre), n (2 = ellipse, higher = squarer), c (colour from here on), hard (sharp edge), ao.
   * opts: seg, n, cap ('both' | 'top' | 'bottom' | 'none'), arc [from, to] with 0 at the front and positive towards +X,
   * wave [count, depth] for pleats, skin (x, y, z) => [boneA, boneB, weight], exact: seg is meant literally.
   */
  loft(rings, { seg = 10, n = 2.2, cap = 'both', flat = false, arc = null, wave = null, skin = null, exact = false, box = false } = {}) {
    const count = exact ? seg : this.sides(seg), pleats = wave ? Math.round(wave[0] * count / seg) : 0;
    if (this.detail < 0.34 && !skin) rings = thin(rings, ringOff, 0.014);
    const v0 = this.pos.length / 3, i0 = this.idx.length, rows = [], welds = [], cols = arc ? count + 1 : count;
    let color = null;
    const addRow = (ring) => {
      const [y, rx, rf = rx, rb = rf, e = {}] = ring, at = this.pos.length / 3, X = e.x ?? 0, Z = e.z ?? 0;
      if (rx < 1e-4 && rf < 1e-4) { this.vertex(X, y, Z, skin?.(X, y, Z), e.ao ?? 1, color); return { at, count: 1 }; }
      const ex = 2 / (e.n ?? n);
      for (let i = 0; i < cols; i++) {
        const a = arc ? mix(arc[0], arc[1], i / count) : (box ? i + 0.5 : i) / count * TAU, s = box ? Math.sign(Math.sin(a)) : Math.sin(a), c = box ? Math.sign(Math.cos(a)) : Math.cos(a), w = wave ? 1 + wave[1] * Math.cos(a * pleats) : 1;
        const x = X + rx * power(s, ex) * w, z = Z - (c > 0 ? rf : rb) * power(c, ex) * w;
        this.vertex(x, y, z, skin?.(x, y, z), e.ao ?? 1, color);
      }
      return { at, count: cols };
    };
    for (const ring of rings) {
      const e = ring[4];
      if (rows.length && (e?.c || e?.hard)) {
        const a = addRow(ring);
        rows.push({ ...a, end: true });
        if (e.c) color = rgb(e.c);
        const b = addRow(ring);
        rows.push(b);
        if (!e.hard) for (let i = 0; i < a.count; i++) welds.push([a.at + i, b.at + i]);
      } else { if (e?.c) color = rgb(e.c); rows.push(addRow(ring)); }
    }
    for (let r = 0; r + 1 < rows.length; r++) if (!rows[r].end) this.bridge(rows[r], rows[r + 1], !arc);
    if (cap === 'both' || cap === 'bottom') this.lid(flat ? this.again(rows[0]) : rows[0], false);
    if (cap === 'both' || cap === 'top') this.lid(flat ? this.again(rows[rows.length - 1]) : rows[rows.length - 1], true);
    this.finish(v0, i0, welds);
    return this;
  }

  bridge(a, b, closed) {
    const n = Math.max(a.count, b.count), last = closed ? n : n - 1, idx = this.idx;
    for (let i = 0; i < last; i++) {
      const j = (i + 1) % n;
      if (a.count > 1) idx.push(a.at + i, a.count === b.count ? b.at + j : b.at, a.at + j);
      if (b.count > 1) idx.push(a.count > 1 ? a.at + i : a.at, b.at + i, b.at + j);
    }
  }

  /** Closes a ring with a flat fan that keeps the soft edge of its neighbours. */
  lid(row, top) {
    for (let i = 1; i + 1 < row.count; i++) this.idx.push(row.at, row.at + (top ? i + 1 : i), row.at + (top ? i : i + 1));
  }

  /** The same ring once more, so that the lid on it gets normals of its own and shades flat. */
  again(row) {
    const at = this.pos.length / 3;
    for (let i = row.at; i < row.at + row.count; i++) {
      for (const [list, size] of [[this.pos, 3], [this.col, 4], [this.mat, 4], [this.skin, 4]]) for (let k = 0; k < size; k++) list.push(list[i * size + k]);
      this.nor.push(0, 0, 0);
    }
    return { at, count: row.count };
  }

  /** Rounded ball or egg around a centre. */
  ball([x, y, z], [rx, ry, rz], { seg = 8, rows = 4, n = 2, ao = 1 } = {}) {
    const rings = [];
    if (this.detail < 0.8 && rows > 3) rows--;
    if (this.detail < 0.5 && rows > 2) rows--;
    for (let i = 0; i <= rows; i++) {
      const a = (i / rows - 0.5) * Math.PI, end = i === 0 || i === rows, c = end ? 0 : Math.cos(a);
      rings.push([y + Math.sin(a) * ry, c * rx, c * rz, c * rz, { x, z, ao }]);
    }
    return this.loft(rings, { seg, n, cap: 'none' });
  }

  /** Block with bevelled edges, standing on y. */
  block([x, y, z], [w, h, d], bevel = 0.02, { taper = 1, ao = 1 } = {}) {
    if (this.detail < 0.5) return this.loft([[y, w / 2, d / 2, d / 2, { x, z, ao }], [y + h, w / 2 * taper, d / 2 * taper, d / 2 * taper, { x, z, ao }]], { seg: 4, exact: true, flat: true, box: true });
    const hw = w / 2, hd = d / 2, b = Math.min(bevel, hw * 0.9, hd * 0.9, h * 0.45), v0 = this.pos.length / 3, i0 = this.idx.length, rows = [];
    const row = (yy, inset, k) => {
      const at = this.pos.length / 3, X = hw * k - inset, Z = hd * k - inset, e = b * 0.8;
      for (const [px, pz] of [[-X + e, -Z], [X - e, -Z], [X, -Z + e], [X, Z - e], [X - e, Z], [-X + e, Z], [-X, Z - e], [-X, -Z + e]]) this.vertex(x + px, yy, z + pz, null, ao);
      return { at, count: 8 };
    };
    if (this.detail > 0.7) rows.push(row(y, b * 0.7, 1));
    rows.push(row(y + (rows.length ? b * 0.7 : 0), 0, 1), row(y + h - b * 0.7, 0, taper), row(y + h, b * 0.7, taper));
    for (let r = 0; r + 1 < rows.length; r++) this.bridge(rows[r], rows[r + 1], true);
    this.lid(rows[0], false); this.lid(rows[rows.length - 1], true);
    this.finish(v0, i0, null);
    return this;
  }

  /**
   * Tapered tube through points. radii: one [width, thickness] or number per point, 0 closes to a tip.
   * cap: 'both', 'end' (the start is hidden inside something) or 'none'.
   * out: a centre the flat side turns away from (hair on a skull), otherwise the thickness axis is `side`.
   */
  tube(points, radii, { seg = 5, out = null, side = [0, 0, 1], skin = null, cap = 'both', ao = null } = {}) {
    seg = this.sides(seg);
    const v0 = this.pos.length / 3, i0 = this.idx.length, rows = [], last = points.length - 1;
    for (let k = 0; k <= last; k++) {
      const p = points[k], q0 = points[Math.max(0, k - 1)], q1 = points[Math.min(last, k + 1)], r = radii[k];
      const [w, t] = typeof r === 'number' ? [r, r] : r, at = this.pos.length / 3, shade = ao ? ao[k] : 1;
      if (w < 1e-4) { this.vertex(p[0], p[1], p[2], skin?.(...p), shade); rows.push({ at, count: 1 }); continue; }
      const T = unit([q1[0] - q0[0], q1[1] - q0[1], q1[2] - q0[2]]);
      const O = out ? [p[0] - out[0], p[1] - out[1], p[2] - out[2]] : side;
      const S = unit(cross(T, O)), U = cross(S, T);
      for (let i = 0; i < seg; i++) {
        const a = i / seg * TAU, c = Math.cos(a) * w, s = Math.sin(a) * t;
        const x = p[0] + S[0] * c + U[0] * s, y = p[1] + S[1] * c + U[1] * s, z = p[2] + S[2] * c + U[2] * s;
        this.vertex(x, y, z, skin?.(x, y, z), shade);
      }
      rows.push({ at, count: seg });
    }
    for (let r = 0; r < last; r++) this.bridge(rows[r], rows[r + 1], true);
    if (cap === 'both') this.lid(rows[0], false);
    if (cap !== 'none') this.lid(rows[last], true);
    this.finish(v0, i0, null);
    return this;
  }

  /** Flat disc with a rounded rim, its axis along Z (a badge, a coin, a lens). */
  disc(at, radius, thick, { seg = 10, turn = [0, 0, 0], squash = 1 } = {}) {
    return this.place(at, [turn[0] - Math.PI / 2, turn[1], turn[2]], [1, 1, squash], () =>
      this.loft(this.detail < 0.6 ? [[-thick / 2, radius], [thick / 2, radius]] : [[-thick / 2, radius * 0.94], [0, radius], [thick / 2, radius * 0.94]], { seg, n: 2, flat: true }));
  }

  /** A thin surface through rows of points, seen from both sides. colors: one per row, from that row on. */
  sheet(rows, { skin = null, ao = 1, colors = null } = {}) {
    const v0 = this.pos.length / 3, i0 = this.idx.length;
    for (let r = 0; r + 1 < rows.length; r++) {
      const fresh = r === 0 || (colors && colors[r] !== colors[r - 1]), c = colors ? rgb(colors[r]) : null;
      if (fresh) for (const p of rows[r]) this.vertex(p[0], p[1], p[2], skin?.(...p), ao, c);
      for (const p of rows[r + 1]) this.vertex(p[0], p[1], p[2], skin?.(...p), ao, c);
      const n = rows[r].length, b = this.pos.length / 3 - n;
      this.bridge({ at: b - n, count: n }, { at: b, count: n }, false);
    }
    this.finish(v0, i0, null);
    return this;
  }

  /** A flat sign cut along an outline [[u, v], ...] that can be seen whole from its middle. on(u, v) gives the point on the body. */
  sign(outline, on, { skin = null, rings = 1 } = {}) {
    if (this.detail < 0.6) rings = 1;
    const v0 = this.pos.length / 3, i0 = this.idx.length, n = outline.length, put = (u, v) => { const p = on(u, v); return this.vertex(p[0], p[1], p[2], skin?.(...p)); };
    let mu = 0, mv = 0;
    for (const [u, v] of outline) { mu += u / n; mv += v / n; }
    let inner = { at: put(mu, mv), count: 1 };
    for (let k = 1; k <= rings; k++) {
      const at = this.pos.length / 3;
      for (const [u, v] of outline) put(mix(mu, u, k / rings), mix(mv, v, k / rings));
      this.bridge(inner, { at, count: n }, true);
      inner = { at, count: n };
    }
    this.finish(v0, i0, null);
    return this;
  }

  /** The cheapest round thing there is, six triangles: a bulb or a button that sits on something and bulges towards `out`. */
  bead([x, y, z], r, out = [0, 0, -1], skin = null) {
    const v0 = this.pos.length / 3, i0 = this.idx.length, n = this.detail < 0.6 ? 5 : 6, o = unit(out), s = unit(Math.abs(o[1]) > 0.9 ? [1, 0, 0] : [-o[2], 0, o[0]]), u = cross(s, o), at = v0 + 1;
    this.vertex(x + o[0] * r * 0.8, y + o[1] * r * 0.8, z + o[2] * r * 0.8, skin?.(x, y, z));
    for (let i = 0; i < n; i++) { const c = Math.cos(i / n * TAU) * r, k = Math.sin(i / n * TAU) * r; this.vertex(x + s[0] * c + u[0] * k, y + s[1] * c + u[1] * k, z + s[2] * c + u[2] * k, skin?.(x, y, z)); }
    for (let i = 0; i < n; i++) this.idx.push(v0, at + i, at + (i + 1) % n);
    this.finish(v0, i0, null);
    return this;
  }

  /** Runs fn(side) for the right (+1) and the left (-1), mirrored. */
  both(fn) { fn(1); this.place([0, 0, 0], null, [-1, 1, 1], () => fn(-1)); return this; }

  /** Ready for the graphics card; normals take four bytes each because hardware likes aligned data. */
  arrays() {
    const n = this.nor.length / 3, normal = new Int8Array(n * 4);
    for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) normal[i * 4 + k] = Math.round(this.nor[i * 3 + k] * 127);
    return {
      position: new Float32Array(this.pos), normal,
      color: Uint8Array.from(this.col), mat: Uint8Array.from(this.mat), skin: Uint8Array.from(this.skin), index: new Uint16Array(this.idx),
    };
  }
}

function multiply(a, b) {
  const o = new Array(12);
  for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) o[r * 4 + c] = a[r * 4] * b[c] + a[r * 4 + 1] * b[4 + c] + a[r * 4 + 2] * b[8 + c] + (c === 3 ? a[r * 4 + 3] : 0);
  return o;
}
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = v => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
