// Everything solid: boxes of props and platforms (Colliders) and the maths that moves a body through them and through the
// voxels (Space). Runs in the browser for the player and on the server for townsfolk. A step allocates nothing.
//
// A body is an upright box that never turns; the things it meets are boxes that may be turned about the vertical axis. So one
// swept separating-axis test over at most five axes is exact, and nothing can be tunnelled through at any speed.
import { BODY } from './constants.js';
import { cellBoxes, cellNum, cellRot } from './cells.js';

const SKIN = 0.001;          // gap kept to every surface, so that sliding along a floor never catches on the seams between cells
const FUZZ = 1e-6;           // rounding noise that does not count as touching
const DEEP = 0.01;           // overlaps deeper than this are left to unstick(), a sweep ignores them so nobody is locked in
const SUBSTEP = 0.4;         // longest stretch moved at once, keeps the path close to a straight line around corners
const AIR_STEP = 0.35;       // a jump that is this much too low still makes the ledge
const TOP_SPEED = 120;       // metres per second
const LIQUID_TOP = 0.875;    // surface height inside the topmost liquid cell
const GRID = 8;              // edge of a spatial hash cell, metres

const pushes = (info, num) => info.push[num * 3] !== 0 || info.push[num * 3 + 1] !== 0 || info.push[num * 3 + 2] !== 0;

/** Writes the push of a cell into out; the arrow of a block turns with its rotation. */
function cellPush(info, cell, out) {
  const i = cellNum(cell) * 3, x = info.push[i], z = info.push[i + 2];
  out.y = info.push[i + 1];
  switch (cellRot(cell)) {
    case 1: out.x = z; out.z = -x; break;
    case 2: out.x = -x; out.z = -z; break;
    case 3: out.x = -z; out.z = x; break;
    default: out.x = x; out.z = z;
  }
}

// ═════════ COLLIDERS ═════════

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

const gridKey = (ix, iz) => (ix + 32768) * 65536 + (iz + 32768);

export class Colliders {
  constructor() {
    this.solids = new Map();           // id -> { id, tag, boxes, pose }
    this.grid = new Map();             // spatial hash over x and z
    this.movers = [];
    this.zones = new Map();
    this.time = 0;                     // server time the movers stand at
    this.stamp = 0;
  }

  /** Fixed boxes in world coordinates. The same id again replaces them. */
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

  remove(id) { this.#drop(id); this.zones.delete(id); }

  clear() { this.solids.clear(); this.grid.clear(); this.zones.clear(); this.movers.length = 0; }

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

// ═════════ BODIES ═════════

/** Something that walks. Position is the middle of the feet, velocity is relative to the ground it stands on (see base). */
export class Body {
  constructor(x = 0, y = 0, z = 0) {
    this.x = x; this.y = y; this.z = z; this.vx = 0; this.vy = 0; this.vz = 0;
    this.width = BODY.width; this.height = BODY.height;
    this.grounded = false;
    this.cell = 0;                                     // block under the feet, 0 on a prop or in the air
    this.ride = null; this.rideT = 0;                  // collider record under the feet
    this.baseX = 0; this.baseY = 0; this.baseZ = 0;    // velocity of the ground: platform or conveyor
    // results of the last move()
    this.turned = 0;                                   // radians a platform turned the body
    this.stepped = 0;                                  // metres it was lifted or lowered at once by steps, to be smoothed for the eye
    this.landed = 0;                                   // speed of the impact when it touched ground
    this.bounced = 0;                                  // upward speed a bouncy block or launch pad gave it
    this.wall = false; this.wallX = 0; this.wallZ = 0; // touched a wall, with the direction away from it
    this.ceiling = false; this.stuck = false;
  }
  leaveGround() {
    this.grounded = false; this.cell = 0; this.ride = null;
    this.vx += this.baseX; this.vy += this.baseY; this.vz += this.baseZ;
    this.baseX = this.baseY = this.baseZ = 0;
  }
  place(x, y, z) {
    this.x = x; this.y = y; this.z = z;
    this.vx = this.vy = this.vz = this.baseX = this.baseY = this.baseZ = 0;
    this.grounded = false; this.cell = 0; this.ride = null;
  }
}

// ═════════ SPACE ═════════

// Boxes near the body, 8 numbers each: centre, half size, cosine, sine. Shared by all spaces: a step never waits for anything.
let boxes = new Float64Array(8 * 512), cells = new Int32Array(512), owners = new Array(512).fill(null), count = 0;

function push(x, y, z, hx, hy, hz, cos, sin, cell, owner) {
  if (count === cells.length) {
    const b = new Float64Array(boxes.length * 2), c = new Int32Array(cells.length * 2);
    b.set(boxes); c.set(cells); boxes = b; cells = c;
  }
  const o = count * 8;
  boxes[o] = x; boxes[o + 1] = y; boxes[o + 2] = z; boxes[o + 3] = hx; boxes[o + 4] = hy; boxes[o + 5] = hz; boxes[o + 6] = cos; boxes[o + 7] = sin;
  cells[count] = cell; owners[count++] = owner;
}

function pushNear(b, x0, y0, z0, x1, y1, z1) {
  if (b.x - b.ex > x1 || b.x + b.ex < x0 || b.y - b.hy > y1 || b.y + b.hy < y0 || b.z - b.ez > z1 || b.z + b.ez < z0) return;
  push(b.x, b.y, b.z, b.hx, b.hy, b.hz, b.cos, b.sin, 0, b.owner);
}

const hit = { t: 1, x: 0, y: 0, z: 0, i: -1 };

/** Sweeps an upright box (centre, half width, half height) along a displacement. Fills hit; false when the way is free. */
function sweep(x, y, z, hw, hh, dx, dy, dz) {
  hit.t = 1; hit.i = -1;
  for (let i = 0; i < count; i++) {
    const o = i * 8, rx = boxes[o] - x, ry = boxes[o + 1] - y, rz = boxes[o + 2] - z, hx = boxes[o + 3], hz = boxes[o + 5], cos = boxes[o + 6], sin = boxes[o + 7];
    const turned = sin !== 0, ac = Math.abs(cos), as = Math.abs(sin);
    // For every axis: distance d, reach r, speed v. sep is the widest gap at the start, enter and exit the times of contact.
    let enter = -Infinity, exit = Infinity, sep = -Infinity, axis = 0, sepAxis = 0, miss = false;
    for (let a = 0; a < (turned ? 5 : 3); a++) {
      let d, r, v;
      if (a === 0) { d = ry; r = boxes[o + 4] + hh; v = dy; }
      else if (a === 1) { d = rx; r = (turned ? ac * hx + as * hz : hx) + hw; v = dx; }
      else if (a === 2) { d = rz; r = (turned ? as * hx + ac * hz : hz) + hw; v = dz; }
      else if (a === 3) { d = rx * cos - rz * sin; r = hx + hw * (ac + as); v = dx * cos - dz * sin; }
      else { d = rx * sin + rz * cos; r = hz + hw * (ac + as); v = dx * sin + dz * cos; }
      r -= FUZZ;
      const gap = Math.abs(d) - r;
      if (gap > sep) { sep = gap; sepAxis = a; }
      if (Math.abs(v) < 1e-12) { if (gap >= 0) { miss = true; break; } continue; }
      const t0 = (v > 0 ? d - r : d + r) / v, t1 = (v > 0 ? d + r : d - r) / v;
      if (t0 > enter) { enter = t0; axis = a; }
      if (t1 < exit) exit = t1;
      if (enter >= exit) { miss = true; break; }
    }
    if (miss) continue;
    let t = enter;
    if (sep < 0) { if (sep < -DEEP) continue; t = 0; axis = sepAxis; }     // touching a little: only motion into it counts
    if (t < 0 || t >= hit.t) continue;
    const ax = axis === 1 ? 1 : axis === 3 ? cos : axis === 4 ? sin : 0, ay = axis === 0 ? 1 : 0, az = axis === 2 ? 1 : axis === 3 ? -sin : axis === 4 ? cos : 0;
    const side = sep < 0 ? rx * ax + ry * ay + rz * az : dx * ax + dy * ay + dz * az, n = side > 0 ? -1 : 1;
    if ((dx * ax + dy * ay + dz * az) * n >= 0) continue;
    hit.t = t; hit.i = i; hit.x = ax * n; hit.y = ay * n; hit.z = az * n;
  }
  return hit.i >= 0;
}

/** How deep an upright box sits in box i, 0 when it does not. Fills hit with the shortest way out; upward is preferred slightly. */
function depthIn(i, x, y, z, hw, hh) {
  const o = i * 8, rx = boxes[o] - x, ry = boxes[o + 1] - y, rz = boxes[o + 2] - z, hx = boxes[o + 3], hz = boxes[o + 5], cos = boxes[o + 6], sin = boxes[o + 7];
  const turned = sin !== 0, ac = Math.abs(cos), as = Math.abs(sin);
  let least = Infinity, depth = 0;
  for (let a = 0; a < (turned ? 5 : 3); a++) {
    let d, r;
    if (a === 0) { d = ry; r = boxes[o + 4] + hh; }
    else if (a === 1) { d = rx; r = (turned ? ac * hx + as * hz : hx) + hw; }
    else if (a === 2) { d = rz; r = (turned ? as * hx + ac * hz : hz) + hw; }
    else if (a === 3) { d = rx * cos - rz * sin; r = hx + hw * (ac + as); }
    else { d = rx * sin + rz * cos; r = hz + hw * (ac + as); }
    const inside = r - Math.abs(d);
    if (inside <= FUZZ) return 0;
    const cost = a === 0 && d < 0 ? inside * 0.8 : inside, n = d > 0 ? -1 : 1;
    if (cost < least) {
      least = cost; depth = inside;
      hit.x = n * (a === 1 ? 1 : a === 3 ? cos : a === 4 ? sin : 0);
      hit.y = a === 0 ? n : 0;
      hit.z = n * (a === 2 ? 1 : a === 3 ? -sin : a === 4 ? cos : 0);
    }
  }
  return depth;
}

function overlaps(x, y, z, hw, hh) {
  for (let i = 0; i < count; i++) if (depthIn(i, x, y, z, hw, hh) > DEEP) return true;
  return false;
}

/** True when there is ground at most 0.6 m below a body moved by x, z. */
function held(b, x, z) {
  const hw = b.width / 2 - 0.02;
  for (let i = 0; i < count; i++) if (depthIn(i, b.x + x, b.y - 0.3, b.z + z, hw, 0.3) > 0) return true;
  return false;
}
const less = v => (Math.abs(v) <= 0.01 ? 0 : v - Math.sign(v) * 0.01);

// Where to look for room when a body is walled in: the nearest cells first, up before down.
const ESCAPES = [];
for (let y = -2; y <= 4; y++) for (let x = -2; x <= 2; x++) for (let z = -2; z <= 2; z++) ESCAPES.push([x, y, z, Math.hypot(x, y * (y < 0 ? 1.5 : 0.9), z)]);
ESCAPES.sort((a, b) => a[3] - b[3]);

const flow = { x: 0, y: 0, z: 0 }, DEFAULTS = {};

/** One room as bodies feel it. voxels: a VoxelWorld, whose info says what its blocks do, or null while there is none. */
export class Space {
  constructor(voxels, colliders) { this.voxels = voxels; this.colliders = colliders; }

  /** Collects every solid box that touches a region. skip leaves out one mover. */
  gather(x0, y0, z0, x1, y1, z1, skip = null) {
    count = 0;
    const { voxels, colliders } = this;
    if (voxels) {
      const solid = voxels.info.solid, cx1 = Math.floor(x1), cy1 = Math.floor(y1), cz1 = Math.floor(z1);
      for (let y = Math.floor(y0); y <= cy1; y++) for (let z = Math.floor(z0); z <= cz1; z++) for (let x = Math.floor(x0); x <= cx1; x++) {
        const cell = voxels.get(x, y, z);
        if (cell === 0 || !solid[cell & 1023]) continue;
        const shape = cellBoxes(cell);
        for (let k = 0; k < shape.length; k++) {
          const b = shape[k];
          push(x + (b[0] + b[3]) / 2, y + (b[1] + b[4]) / 2, z + (b[2] + b[5]) / 2, (b[3] - b[0]) / 2, (b[4] - b[1]) / 2, (b[5] - b[2]) / 2, 1, 0, cell, null);
        }
      }
    }
    const stamp = ++colliders.stamp, gx1 = Math.floor(x1 / GRID), gz1 = Math.floor(z1 / GRID);
    if (colliders.grid.size) for (let gx = Math.floor(x0 / GRID); gx <= gx1; gx++) for (let gz = Math.floor(z0 / GRID); gz <= gz1; gz++) {
      const list = colliders.grid.get(gridKey(gx, gz));
      if (list) for (let k = 0; k < list.length; k++) if (list[k].stamp !== stamp) { list[k].stamp = stamp; pushNear(list[k], x0, y0, z0, x1, y1, z1); }
    }
    for (let k = 0; k < colliders.movers.length; k++) if (colliders.movers[k] !== skip) pushNear(colliders.movers[k].boxes[0], x0, y0, z0, x1, y1, z1);
  }

  /** True when an upright box with its feet at x, y, z touches nothing. */
  fits(x, y, z, width = BODY.width, height = BODY.height) {
    const hw = width / 2;
    this.gather(x - hw, y, z - hw, x + hw, y + height, z + hw);
    return !overlaps(x, y + height / 2, z, hw, height / 2);
  }

  /** How much of a displacement (0..1) a cube with the given half size can travel before it touches something. */
  cast(x, y, z, half, dx, dy, dz) {
    this.gather(Math.min(x, x + dx) - half, Math.min(y, y + dy) - half, Math.min(z, z + dz) - half, Math.max(x, x + dx) + half, Math.max(y, y + dy) + half, Math.max(z, z + dz) + half);
    return sweep(x, y, z, half, half, dx, dy, dz) ? hit.t : 1;
  }

  /** Distance from the feet down to the next ground, at most max. */
  drop(b, max) {
    const hw = b.width / 2, hh = b.height / 2;
    this.gather(b.x - hw, b.y - max, b.z - hw, b.x + hw, b.y, b.z + hw);
    return sweep(b.x, b.y + hh, b.z, hw, hh, 0, -max, 0) ? hit.t * max : max;
  }

  /**
   * Moves a body by its velocity for dt seconds: carried by its platform, freed when stuck, sliding along walls, up and down steps.
   * o: t server time in ms, step height it climbs, snap how far it follows the ground down, edge true keeps it from walking off
   * ledges, bounce false ignores bouncy blocks and launch pads.
   */
  move(b, dt, o = DEFAULTS) {
    const t = o.t ?? this.colliders.time, step = o.step ?? BODY.step, onFoot = b.grounded && b.vy <= 0, impact = -b.vy;
    b.turned = b.stepped = b.landed = b.bounced = b.wallX = b.wallZ = 0;
    b.wall = b.ceiling = b.stuck = false;
    this.colliders.seek(t);
    if (b.ride?.pose) this.#carry(b, t);
    else if (b.grounded && (b.baseX || b.baseZ)) this.#shift(b, b.baseX * dt, 0, b.baseZ * dt, null, 0.55);
    b.rideT = t;

    const speed = Math.hypot(b.vx, b.vy, b.vz);
    if (speed > TOP_SPEED) { const k = TOP_SPEED / speed; b.vx *= k; b.vy *= k; b.vz *= k; }
    const dx = b.vx * dt, dy = b.vy * dt, dz = b.vz * dt, snap = onFoot ? o.snap ?? BODY.step : 0, below = Math.max(snap, 0.7);
    this.#gatherPath(b, dx, dy, dz, below, step);
    const y0 = b.y, freed = this.#unstick(b, t, dt), follow = Math.max(snap, freed && b.y > y0 ? 0.05 : 0);    // lifted out of a floor: stand on it
    if (freed) this.#gatherPath(b, dx, dy, dz, below, step);

    const wasGrounded = b.grounded, y1 = b.y, n = Math.max(1, Math.ceil(Math.min(speed, TOP_SPEED) * dt / SUBSTEP));
    b.grounded = false;
    for (let i = 0; i < n; i++) {
      if (dx || dz) this.#walk(b, b.vx * dt / n, b.vz * dt / n, onFoot || b.grounded ? step : Math.min(step, AIR_STEP), o.edge && onFoot);
      if (b.vy) this.#fall(b, b.vy * dt / n);
    }
    if (follow && !b.grounded && b.vy <= 0) this.#fall(b, -follow, true);
    if (onFoot && b.grounded) b.stepped = b.y - y1;
    this.#stand(b, dt, wasGrounded, impact, o.bounce !== false);
  }

  /** Looks at the blocks around a body. out: level (height of the liquid surface above the feet), liquid, climb with the direction to it, hurt, push. */
  sense(b, out) {
    const { voxels } = this, hw = b.width / 2, reach = 0.12;
    out.level = 0; out.liquid = 0; out.climb = 0; out.climbX = 0; out.climbZ = 0; out.hurt = 0; out.x = 0; out.y = 0; out.z = 0;
    if (!voxels) return out;
    const { liquid, climb, hurt, solid } = voxels.info;
    const x0 = Math.floor(b.x - hw - reach), x1 = Math.floor(b.x + hw + reach), z0 = Math.floor(b.z - hw - reach), z1 = Math.floor(b.z + hw + reach);
    const cx = Math.floor(b.x), cz = Math.floor(b.z);
    let nearest = Infinity, pushed = 0;
    for (let y = Math.floor(b.y - 0.05), top = Math.floor(b.y + b.height); y <= top; y++) for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) {
      const cell = voxels.get(x, y, z), num = cell & 1023;
      if (num === 0) continue;
      if (liquid[num] && x === cx && z === cz) {
        const above = liquid[cellNum(voxels.get(x, y + 1, z))];
        out.liquid = num;
        out.level = Math.max(out.level, y + (above ? 1 : LIQUID_TOP) - b.y);
      }
      const flows = !solid[num] && pushes(voxels.info, num);
      if (!climb[num] && !hurt[num] && !flows) continue;
      const shape = cellBoxes(cell);
      for (let k = 0; k < shape.length; k++) {
        const q = shape[k];
        const gx = Math.max(x + q[0] - b.x, b.x - x - q[3]) - hw, gz = Math.max(z + q[2] - b.z, b.z - z - q[5]) - hw;
        const gy = Math.max(y + q[1] - b.y - b.height, b.y - y - q[4]), gap = Math.max(gx, gz);
        if (gap > reach || gy > 0.05) continue;
        if (gap <= 0.05 && hurt[num] > out.hurt) out.hurt = hurt[num];
        if (flows && gap < 0 && gy < 0) { cellPush(voxels.info, cell, flow); out.x += flow.x; out.y += flow.y; out.z += flow.z; pushed++; }
        if (!climb[num] || gy >= 0) continue;
        const px = x + (q[0] + q[3]) / 2 - b.x, pz = z + (q[2] + q[5]) / 2 - b.z, far = Math.hypot(px, pz);
        if (far >= nearest) continue;
        nearest = far; out.climb = num;
        const thinX = q[3] - q[0] < q[5] - q[2], thinZ = q[5] - q[2] < q[3] - q[0];     // a ladder is climbed from its flat side
        const sideways = thinX || (!thinZ && gx > gz);
        out.climbX = sideways ? Math.sign(px) : 0; out.climbZ = sideways ? 0 : Math.sign(pz);
      }
    }
    if (pushed > 1) { out.x /= pushed; out.y /= pushed; out.z /= pushed; }
    return out;
  }

  /** A simple walker for characters without a player: steers towards a wished velocity, falls, and moves. */
  stroll(b, wishX, wishZ, dt, o = DEFAULTS) {
    const k = 1 - Math.exp(-(b.grounded ? 10 : 2) * dt);
    b.vx += (wishX - b.vx) * k; b.vz += (wishZ - b.vz) * k;
    b.vy = Math.max(-55, b.vy - (o.gravity ?? 24) * dt);
    this.move(b, dt, o);
  }

  // ── inside a step ──

  #gatherPath(b, dx, dy, dz, below, above, skip = null) {
    const hw = b.width / 2 + 0.05;
    this.gather(b.x + Math.min(0, dx) - hw, b.y + Math.min(0, dy) - below, b.z + Math.min(0, dz) - hw,
      b.x + Math.max(0, dx) + hw, b.y + Math.max(0, dy) + b.height + above + 0.05, b.z + Math.max(0, dz) + hw, skip);
  }

  /** Moves with the platform under the feet: exactly the motion of the point it stands on. */
  #carry(b, t) {
    const box = b.ride.boxes[0], gone = this.colliders.solids.get(b.ride.id) !== b.ride;
    if (gone) { b.leaveGround(); return; }
    if (t === b.rideT) return;
    const p = b.ride.pose(b.rideT), turn = box.yaw - (p.yaw ?? 0), c = Math.cos(turn), s = Math.sin(turn), rx = b.x - p.x, rz = b.z - p.z;
    const dx = box.x + rx * c + rz * s - b.x, dy = box.y - p.y, dz = box.z - rx * s + rz * c - b.z, far = Math.hypot(dx, dy, dz), ms = t - b.rideT;
    if (ms > 250 || ms < 0) { b.x += dx; b.y += dy; b.z += dz; b.turned = turn; return; }      // the page slept: simply be where the platform is
    if (far > 4) { b.leaveGround(); return; }                                                 // the platform jumped back to its start
    b.turned = turn;
    b.baseX = dx * 1000 / ms; b.baseY = dy * 1000 / ms; b.baseZ = dz * 1000 / ms;
    this.#shift(b, dx, dy, dz, b.ride, 0);
  }

  /** Displaces a body without changing its velocity. step: height it may climb on the way, for conveyors that run uphill. */
  #shift(b, dx, dy, dz, skip, step) {
    const { vx, vy, vz, grounded } = b;
    this.#gatherPath(b, dx, dy, dz, 0.05, step, skip);
    if (dy) this.#fall(b, dy);
    if (dx || dz) this.#walk(b, dx, dz, step, false);
    b.vx = vx; b.vy = vy; b.vz = vz; b.grounded = grounded; b.wall = b.ceiling = false;
  }

  /** Pushes a body out of anything it overlaps. Returns true when it moved. */
  #unstick(b, t, dt) {
    const hw = b.width / 2, hh = b.height / 2, { x: x0, y: y0, z: z0 } = b;
    let moved = false;
    for (let round = 0; round < 8; round++) {
      let worst = DEEP, nx = 0, ny = 0, nz = 0;
      for (let i = 0; i < count; i++) {
        if (round >= 4 && owners[i]?.pose) continue;       // squeezed between a platform and a wall: the wall wins
        let d = depthIn(i, b.x, b.y + hh, b.z, hw, hh);
        if (d <= worst) continue;
        if (owners[i]?.pose) d = this.#shoved(b, i, d, t, dt);
        worst = d; nx = hit.x; ny = hit.y; nz = hit.z;
      }
      if (worst === DEEP) return moved;
      b.x += nx * (worst + SKIN); b.y += ny * (worst + SKIN); b.z += nz * (worst + SKIN);
      const into = b.vx * nx + b.vy * ny + b.vz * nz;
      if (into < 0) { b.vx -= nx * into; b.vy -= ny * into; b.vz -= nz * into; }
      moved = true;
      const reach = hw + 0.05;
      this.gather(b.x - reach, b.y - 0.05, b.z - reach, b.x + reach, b.y + b.height + 0.05, b.z + reach);
    }
    for (const [ex, ey, ez] of ESCAPES) {
      const x = Math.floor(x0) + ex + 0.5, y = Math.floor(y0) + ey + SKIN, z = Math.floor(z0) + ez + 0.5;
      if (this.fits(x, y, z, b.width, b.height)) { b.x = x; b.y = y; b.z = z; b.vx = b.vy = b.vz = 0; return true; }
    }
    b.x = x0; b.y = y0; b.z = z0; b.stuck = true;
    return true;
  }

  /** A platform that drives into a body pushes it the way the platform moves, not through to the other side. */
  #shoved(b, i, depth, t, dt) {
    const rec = owners[i], box = rec.boxes[0], p = rec.pose(t - dt * 1000), mx = box.x - p.x, my = box.y - p.y, mz = box.z - p.z;
    const o = i * 8, reach = b.width / 2;
    if (Math.abs(my) > Math.hypot(mx, mz)) {
      if (my < 0 || b.y + b.height / 2 < box.y) return depth;
      hit.x = 0; hit.y = 1; hit.z = 0;
      return box.y + box.hy - b.y;
    }
    if (hit.y !== 0 || (mx === 0 && mz === 0) || hit.x * mx + hit.z * mz >= 0) return depth;
    const len = Math.hypot(mx, mz), nx = mx / len, nz = mz / len, cos = boxes[o + 6], sin = boxes[o + 7];
    const extent = Math.abs(nx * cos - nz * sin) * box.hx + Math.abs(nx * sin + nz * cos) * box.hz + reach * (Math.abs(nx) + Math.abs(nz));
    hit.x = nx; hit.y = 0; hit.z = nz;
    return extent - ((b.x - box.x) * nx + (b.z - box.z) * nz);
  }

  /** Level motion with sliding. Clips the velocity at every wall it meets. */
  #slide(b, dx, dz) {
    const hw = b.width / 2, hh = b.height / 2;
    let px = 0, pz = 0;
    for (let k = 0; k < 4; k++) {
      if (Math.abs(dx) + Math.abs(dz) < 1e-9) return;
      if (!sweep(b.x, b.y + hh, b.z, hw, hh, dx, 0, dz)) { b.x += dx; b.z += dz; return; }
      const { t, x: nx, z: nz } = hit, rest = 1 - t;
      b.x += dx * t + nx * SKIN; b.z += dz * t + nz * SKIN;
      const into = (dx * nx + dz * nz) * rest;
      dx = dx * rest - nx * into; dz = dz * rest - nz * into;
      const v = b.vx * nx + b.vz * nz;
      if (v < 0) { b.vx -= nx * v; b.vz -= nz * v; }
      b.wall = true; b.wallX = nx; b.wallZ = nz;
      if (k > 0 && dx * px + dz * pz < 0) { b.vx = b.vz = 0; return; }     // a corner: no way along either wall
      px = nx; pz = nz;
    }
  }

  /** Level motion that also climbs steps, and keeps to the ground when edge is set. */
  #walk(b, dx, dz, step, edge) {
    if (edge) {
      const kept = this.#keep(b, dx, dz);
      if (kept.x !== dx) { b.vx = 0; dx = kept.x; }
      if (kept.z !== dz) { b.vz = 0; dz = kept.z; }
    }
    const { x, y, z, vx, vz } = b, hw = b.width / 2, hh = b.height / 2;
    const before = b.wall;
    b.wall = false;
    this.#slide(b, dx, dz);
    if (!b.wall || step <= 0) { b.wall ||= before; return; }
    const x1 = b.x, z1 = b.z, vx1 = b.vx, vz1 = b.vz, nx = b.wallX, nz = b.wallZ, got = (x1 - x) * dx + (z1 - z) * dz;
    b.x = x; b.z = z; b.vx = vx; b.vz = vz;
    const up = sweep(b.x, y + hh, b.z, hw, hh, 0, step, 0) ? hit.t * step - SKIN : step;
    if (up > 0.02) {
      b.y = y + up;
      this.#slide(b, dx, dz);
      const floor = sweep(b.x, b.y + hh, b.z, hw, hh, 0, -up, 0), rise = floor ? up * (1 - hit.t) + SKIN : 0;
      if (floor && rise > 0.01 && (b.x - x) * dx + (b.z - z) * dz > got + 1e-7) {
        b.y = y + rise; b.stepped += rise; b.wall = before;
        if (b.vy < 0) { b.grounded = true; b.vy = 0; }
        return;
      }
    }
    b.x = x1; b.y = y; b.z = z1; b.vx = vx1; b.vz = vz1; b.wall = true; b.wallX = nx; b.wallZ = nz;
  }

  /** Shortens a step so that some ground stays within reach under the body. */
  #keep(b, dx, dz) {
    flow.x = dx; flow.z = dz;
    if (held(b, dx, dz) || !held(b, 0, 0)) return flow;
    while (flow.x && !held(b, flow.x, 0)) flow.x = less(flow.x);
    while (flow.z && !held(b, 0, flow.z)) flow.z = less(flow.z);
    while ((flow.x || flow.z) && !held(b, flow.x, flow.z)) { flow.x = less(flow.x); flow.z = less(flow.z); }
    return flow;
  }

  /** Upright motion. probe: only follow the ground down, stay put when there is none. */
  #fall(b, dy, probe = false) {
    const hw = b.width / 2, hh = b.height / 2;
    if (!sweep(b.x, b.y + hh, b.z, hw, hh, 0, dy, 0)) { if (!probe) b.y += dy; return; }
    const travelled = dy * hit.t;
    if (dy < 0) { b.y += travelled + SKIN; b.grounded = true; b.vy = 0; return; }
    if (this.#dodge(b, dy)) return;
    b.y += travelled - SKIN; b.ceiling = true; b.vy = 0;
  }

  /** A head that only clips the rim of an opening slips past it instead of stopping the jump. */
  #dodge(b, dy) {
    const hw = b.width / 2, hh = b.height / 2, far = 0.16;
    for (let k = 0; k < 4; k++) {
      const x = k === 0 ? far : k === 1 ? -far : 0, z = k === 2 ? far : k === 3 ? -far : 0;
      if (sweep(b.x, b.y + hh, b.z, hw, hh, x, 0, z) || sweep(b.x + x, b.y + hh, b.z + z, hw, hh, 0, dy, 0)) continue;
      b.x += x; b.z += z; b.y += dy;
      return true;
    }
    return false;
  }

  /** Works out what the body stands on and what that does to it. */
  #stand(b, dt, wasGrounded, impact, bouncy) {
    if (!b.grounded) { if (wasGrounded) b.leaveGround(); return; }
    let best = Infinity, under = -1;
    for (let i = 0; i < count; i++) {
      const o = i * 8, top = boxes[o + 1] + boxes[o + 4];
      if (Math.abs(top - b.y) > 0.02) continue;
      const rx = boxes[o] - b.x, rz = boxes[o + 2] - b.z, cos = boxes[o + 6], sin = boxes[o + 7];
      const gx = Math.abs(rx * cos - rz * sin) - boxes[o + 3], gz = Math.abs(rx * sin + rz * cos) - boxes[o + 5], away = Math.max(gx, gz);
      if (away < best) { best = away; under = i; }
    }
    if (!wasGrounded) b.landed = Math.max(0, impact);
    const { baseX, baseZ, ride, cell } = b, num = under < 0 ? 0 : cellNum(cells[under]), info = this.voxels?.info, moves = num > 0 && pushes(info, num);
    b.cell = under < 0 ? 0 : cells[under]; b.ride = under < 0 ? null : owners[under];
    if (bouncy && num) {
      const up = info.push[num * 3 + 1];
      const back = b.landed > 3 ? Math.min(b.landed * info.bounce[num] * 0.99, 40) : 0;
      if (up > 0 || back > 2) { b.leaveGround(); b.vy = b.bounced = Math.max(up, back); }
      if (up > 0) { cellPush(info, cells[under], flow); b.vx += flow.x; b.vz += flow.z; }
      if (b.bounced) return;
    }
    if (b.ride?.pose) {
      if (b.ride === ride) return;                                 // #carry keeps the base of the platform it was on
      const p = b.ride.pose(b.rideT - dt * 1000), box = b.ride.boxes[0], turn = box.yaw - (p.yaw ?? 0), rx = b.x - p.x, rz = b.z - p.z, c = Math.cos(turn), s = Math.sin(turn);
      b.baseX = (box.x + rx * c + rz * s - b.x) / dt; b.baseY = (box.y - p.y) / dt; b.baseZ = (box.z - rx * s + rz * c - b.z) / dt;
      if (Math.hypot(b.baseX, b.baseY, b.baseZ) > TOP_SPEED) b.baseX = b.baseY = b.baseZ = 0;
    } else if (moves) {
      cellPush(info, cells[under], flow); b.baseX = flow.x; b.baseY = 0; b.baseZ = flow.z;
    } else b.baseX = b.baseY = b.baseZ = 0;
    // Stepping from still ground onto something moving, or back, keeps the speed through the world.
    if (ride !== b.ride || cell !== b.cell || !wasGrounded) { b.vx += baseX - b.baseX; b.vz += baseZ - b.baseZ; }
  }
}
