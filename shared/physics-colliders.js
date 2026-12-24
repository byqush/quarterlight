// What is solid without being a block: boxes of props and platforms, zones with a gravity or a wind of their own, lines to ride on.
// Everybody else takes Colliders from shared/physics.js.
export const GRID = 8;              // edge of a spatial hash cell, metres

class Box {
  constructor(owner, hx, hy, hz) {
    this.owner = owner;
    this.hx = hx; this.hy = hy; this.hz = hz;
    this.x = 0; this.y = 0; this.z = 0; this.yaw = 0; this.cos = 1; this.sin = 0;
    this.ex = hx; this.ez = hz;        // half size of the upright box around it
    this.stamp = 0;
  }
  place(x, y, z, yaw) {
    this.x = x; this.y = y; this.z = z;
    if (yaw !== this.yaw) {
      this.yaw = yaw; this.cos = Math.cos(yaw); this.sin = Math.sin(yaw);
      if (Math.abs(this.sin) < 1e-9) this.sin = 0;
      this.ex = Math.abs(this.cos) * this.hx + Math.abs(this.sin) * this.hz;
      this.ez = Math.abs(this.sin) * this.hx + Math.abs(this.cos) * this.hz;
    }
  }
}

/** A path one can ride on: a rail under the feet or a wire over the head. s is the distance from its start in metres. */
class Line {
  constructor(id, points, { kind = 'rail', closed = false }, tag) {
    const n = points.length + (closed ? 1 : 0);
    this.id = id; this.kind = kind; this.closed = closed; this.tag = tag;
    this.points = new Float64Array(n * 3); this.far = new Float64Array(n);
    this.min = [Infinity, Infinity, Infinity]; this.max = [-Infinity, -Infinity, -Infinity];
    for (let i = 0; i < n; i++) {
      const p = points[i % points.length], o = i * 3;
      for (let a = 0; a < 3; a++) { this.points[o + a] = p[a]; this.min[a] = Math.min(this.min[a], p[a]); this.max[a] = Math.max(this.max[a], p[a]); }
      if (i) this.far[i] = this.far[i - 1] + Math.hypot(this.points[o] - this.points[o - 3], this.points[o + 1] - this.points[o - 2], this.points[o + 2] - this.points[o - 1]);
    }
    this.length = this.far[n - 1];
  }
  /** The point at s and the direction there, as { x, y, z, tx, ty, tz } in out. Past an end it stays at the end; a closed line goes round. */
  at(s, out) {
    const { points: p, far } = this;
    s = this.closed ? ((s % this.length) + this.length) % this.length : Math.min(this.length, Math.max(0, s));
    let i = 1;
    while (i < far.length - 1 && far[i] < s) i++;
    const o = i * 3, len = far[i] - far[i - 1] || 1, k = (s - far[i - 1]) / len;
    out.tx = (p[o] - p[o - 3]) / len; out.ty = (p[o + 1] - p[o - 2]) / len; out.tz = (p[o + 2] - p[o - 1]) / len;
    out.x = p[o - 3] + (p[o] - p[o - 3]) * k; out.y = p[o - 2] + (p[o + 1] - p[o - 2]) * k; out.z = p[o - 1] + (p[o + 2] - p[o - 1]) * k;
    return out;
  }
}

export const gridKey = (ix, iz) => (ix + 32768) * 65536 + (iz + 32768);

export class Colliders {
  constructor() {
    this.solids = new Map();           // id -> { id, tag, boxes, pose }
    this.grid = new Map();             // spatial hash over x and z
    this.movers = [];
    this.zones = new Map();
    this.lines = new Map();
    this.time = 0;                     // server time the movers stand at
    this.stamp = 0;
  }

  /** Fixed boxes in world coordinates. The same id again replaces them. tag.bounce (0..1.2) throws whoever lands back up with that part of the speed, tag.least is the lowest speed of a throw. */
  set(id, boxes, tag) {
    this.#drop(id);
    const rec = { id, tag, boxes: [], pose: null };
    for (const b of boxes) {
      const box = new Box(rec, b.h[0], b.h[1], b.h[2]);
      box.place(b.c[0], b.c[1], b.c[2], b.yaw ?? 0);
      rec.boxes.push(box);
      this.#cells(box, (list, key) => { if (list) list.push(box); else this.grid.set(key, [box]); });
    }
    this.solids.set(id, rec);
  }

  /** A box whose place is a pure function of server time. It carries, turns and pushes whoever meets it. */
  mover(id, { h }, pose, tag) {
    this.#drop(id);
    const rec = { id, tag, boxes: [], pose };
    rec.boxes.push(new Box(rec, h[0], h[1], h[2]));
    this.solids.set(id, rec);
    this.movers.push(rec);
    this.#pose(rec, this.time);
  }

  /** Changed physics inside an upright box. gravity in m/s², drag per second, push in m/s², mode: a movement mode such as 'zero'. */
  zone(id, { c, h }, props) {
    this.zones.set(id, { x: c[0], y: c[1], z: c[2], hx: h[0], hy: h[1], hz: h[2], volume: h[0] * h[1] * h[2], ...props });
  }

  /** A path to ride on, nothing solid. points: [x, y, z], two or more. kind: 'rail' (stand on it) or 'wire' (hang from it). */
  line(id, points, opts = {}, tag) {
    if (points.length < 2) throw new Error(`the line "${id}" needs two points`);
    this.lines.set(id, new Line(id, points, opts, tag));
  }
  /** The nearest line within r metres of a point, as { line, s, x, y, z, d } in out, or null. kind and skip narrow it down. */
  lineNear(x, y, z, r, out, kind = null, skip = null) {
    let best = r;
    out.line = null;
    for (const q of this.lines.values()) {
      if ((kind && q.kind !== kind) || q === skip) continue;
      if (x < q.min[0] - r || y < q.min[1] - r || z < q.min[2] - r || x > q.max[0] + r || y > q.max[1] + r || z > q.max[2] + r) continue;
      const p = q.points;
      for (let i = 1, o = 3; i < q.far.length; i++, o += 3) {
        const ax = p[o - 3], ay = p[o - 2], az = p[o - 1], dx = p[o] - ax, dy = p[o + 1] - ay, dz = p[o + 2] - az, len = q.far[i] - q.far[i - 1];
        const k = len > 0 ? Math.min(1, Math.max(0, ((x - ax) * dx + (y - ay) * dy + (z - az) * dz) / (len * len))) : 0;
        const px = ax + dx * k, py = ay + dy * k, pz = az + dz * k, d = Math.hypot(x - px, y - py, z - pz);
        if (d >= best) continue;
        best = d; out.line = q; out.s = q.far[i - 1] + len * k; out.x = px; out.y = py; out.z = pz; out.d = d;
      }
    }
    return out.line ? out : null;
  }

  remove(id) { this.#drop(id); this.zones.delete(id); this.lines.delete(id); }

  clear() { this.solids.clear(); this.grid.clear(); this.zones.clear(); this.lines.clear(); this.movers.length = 0; }

  /** Puts every mover where it is at server time t (ms). */
  seek(t) {
    if (t === this.time) return;
    this.time = t;
    for (const rec of this.movers) this.#pose(rec, t);
  }

  /** What the zones at a point add up to: the smallest zone decides gravity and mode, pushes add up, the strongest drag counts. */
  zoneAt(x, y, z, out) {
    out.gravity = null; out.mode = null; out.drag = 0; out.x = 0; out.y = 0; out.z = 0;
    let gravityOf = Infinity, modeOf = Infinity;
    for (const q of this.zones.values()) {
      if (Math.abs(x - q.x) > q.hx || Math.abs(y - q.y) > q.hy || Math.abs(z - q.z) > q.hz) continue;
      if (q.gravity !== undefined && q.volume < gravityOf) { out.gravity = q.gravity; gravityOf = q.volume; }
      if (q.mode && q.volume < modeOf) { out.mode = q.mode; modeOf = q.volume; }
      if (q.drag > out.drag) out.drag = q.drag;
      if (q.push) { out.x += q.push[0]; out.y += q.push[1]; out.z += q.push[2]; }
    }
    return out;
  }

  /** Nearest box on a ray with unit direction: { t, nx, ny, nz, id, tag, mover } or null. accept(rec) may skip boxes. */
  ray(o, d, max, accept) {
    const best = { t: max, nx: 0, ny: 0, nz: 0, rec: null };
    for (const rec of this.movers) if (!accept || accept(rec)) rayBox(rec.boxes[0], o, d, best);
    const stamp = ++this.stamp, sx = d[0] < 0 ? -1 : 1, sz = d[2] < 0 ? -1 : 1;
    let ix = Math.floor(o[0] / GRID), iz = Math.floor(o[2] / GRID), entered = 0;
    while (entered <= best.t) {
      const list = this.grid.get(gridKey(ix, iz));
      if (list) for (const box of list) {
        if (box.stamp === stamp) continue;
        box.stamp = stamp;
        if (!accept || accept(box.owner)) rayBox(box, o, d, best);
      }
      const tx = d[0] ? ((ix + (sx > 0 ? 1 : 0)) * GRID - o[0]) / d[0] : Infinity;
      const tz = d[2] ? ((iz + (sz > 0 ? 1 : 0)) * GRID - o[2]) / d[2] : Infinity;
      entered = Math.min(tx, tz);
      if (tx < tz) ix += sx; else iz += sz;
    }
    const rec = best.rec;
    return rec && { t: best.t, nx: best.nx, ny: best.ny, nz: best.nz, id: rec.id, tag: rec.tag, mover: rec.pose !== null };
  }

  #pose(rec, t) {
    const p = rec.pose(t);
    rec.boxes[0].place(p.x, p.y, p.z, p.yaw ?? 0);
  }
  #drop(id) {
    const rec = this.solids.get(id);
    if (!rec) return;
    this.solids.delete(id);
    if (rec.pose) { this.movers.splice(this.movers.indexOf(rec), 1); return; }
    for (const box of rec.boxes) {
      this.#cells(box, (list, key) => { list.splice(list.indexOf(box), 1); if (!list.length) this.grid.delete(key); });
    }
  }
  #cells(box, fn) {
    const x1 = Math.floor((box.x + box.ex) / GRID), z1 = Math.floor((box.z + box.ez) / GRID);
    for (let x = Math.floor((box.x - box.ex) / GRID); x <= x1; x++) {
      for (let z = Math.floor((box.z - box.ez) / GRID); z <= z1; z++) fn(this.grid.get(gridKey(x, z)), gridKey(x, z));
    }
  }
}

function rayBox(b, o, d, best) {
  const px = o[0] - b.x, py = o[1] - b.y, pz = o[2] - b.z, c = b.cos, s = b.sin;
  const ox = px * c - pz * s, oz = px * s + pz * c, dx = d[0] * c - d[2] * s, dz = d[0] * s + d[2] * c;
  let near = -Infinity, far = Infinity, axis = 0;
  for (let i = 0; i < 3; i++) {
    const p = i === 0 ? ox : i === 1 ? py : oz, v = i === 0 ? dx : i === 1 ? d[1] : dz, h = i === 0 ? b.hx : i === 1 ? b.hy : b.hz;
    if (Math.abs(v) < 1e-12) { if (Math.abs(p) > h) return; continue; }
    const a = (v > 0 ? -h - p : h - p) / v, e = (v > 0 ? h - p : -h - p) / v;
    if (a > near) { near = a; axis = i; }
    if (e < far) far = e;
  }
  if (near > far || near < 0 || near >= best.t) return;      // near < 0: the ray starts inside, look through it
  best.t = near; best.rec = b.owner; best.nx = 0; best.ny = 0; best.nz = 0;
  if (axis === 1) best.ny = d[1] > 0 ? -1 : 1;
  else if (axis === 0) { const n = dx > 0 ? -1 : 1; best.nx = n * c; best.nz = -n * s; }
  else { const n = dz > 0 ? -1 : 1; best.nx = n * s; best.nz = n * c; }
}
