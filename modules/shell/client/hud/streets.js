// The way through Overglass. A mark that hangs over a goal behind a house sends people into that house, so while the straight way is not free
// the mark stands at the next corner of the street, and inside a house at its way out. Nobody has written the corners down: they are found in
// the blocks, so they stay right when somebody builds the city anew. A search is cut into small pieces, one after the other, and only made
// when a goal cannot be seen.
const HUB = 'overglass';
const LOOK_MS = 250;               // between two looks at what can be seen from here
const SIGHT = 1.1;                 // metres above the ground at which the way must be free
const WIDE = 0.35;                 // half of a body
const LAST = 1.6;                  // the last stretch to a goal may be blocked: it stands on something, or in a frame
const CLOSE = 7;                   // metres: from here on the goal speaks for itself
const ABOVE = 4;                   // metres over the ground of the goal: from a terrace or a roof one sees across the houses, and may jump
const TURN = 1.5;                  // whoever stands at a corner looks at the next one
const UP = 2.6;                    // height of the mark over a corner
const MOVED = 3, OTHER = 25;       // metres a goal may walk before the way is looked for again, and from which it is another goal
const LOST_MS = 2500, AGAIN_MS = 3000;        // so long the corner is out of sight before a new search; and between two searches
const VAIN = 12;                    // places a millisecond: a search that found no way rests the longer, the more it has cost
const SLICE = 400, MOST = 120000;  // places looked at in one frame, and in one search
const AIM = 1.4;                   // above 1 a search runs towards its goal first, and may miss a way that is a few metres shorter
const REACH = 3, DEEP = 9;         // metres beside and below a mark in which its ground is looked for
const WALL = 1, ROOF = 2;          // what a metre costs more beside a wall, and under a roof: people walk in the street
const HIGH = 9;                    // metres over the ground in which something solid is a roof
const DX = [1, -1, 0, 0, 1, 1, -1, -1], DZ = [0, 0, 1, -1, 1, -1, 1, -1];

/** The open list of a search: numbers with a cost, the cheapest first. */
function createHeap() {
  const ids = [], costs = [];
  const put = (i, id, cost) => { ids[i] = id; costs[i] = cost; };
  return {
    get size() { return ids.length; },
    clear() { ids.length = costs.length = 0; },
    push(id, cost) {
      let i = ids.length;
      while (i > 0) { const up = (i - 1) >> 1; if (costs[up] <= cost) break; put(i, ids[up], costs[up]); i = up; }
      put(i, id, cost);
    },
    pop() {
      const top = ids[0], id = ids.pop(), cost = costs.pop(), n = ids.length;
      if (!n) return top;
      let i = 0;
      for (let c = 1; c < n; c = i * 2 + 1) { if (c + 1 < n && costs[c + 1] < costs[c]) c++; if (costs[c] >= cost) break; put(i, ids[c], costs[c]); i = c; }
      put(i, id, cost);
      return top;
    },
  };
}

export function createStreets(app) {
  const heap = createHeap(), from = [0, 0, 0], way = [0, 0, 0];
  let field = null, job = null;    // the paper of the search, made when the first one is needed; and the one that is going on

  // ── what the blocks say ─────────────────────────────────────────────────
  const world = () => app.voxels?.world ?? null;
  const stands = (w, x, y, z) => w.solid(x, y - 1, z) && !w.solid(x, y, z) && !w.solid(x, y + 1, z);
  /** Height of the ground beside somebody who stands at y, a step up or down, or -1. */
  const step = (w, x, y, z) => (stands(w, x, y, z) ? y : stands(w, x, y + 1, z) ? y + 1 : stands(w, x, y - 1, z) ? y - 1 : -1);

  function ray(w, ax, ay, az, bx, by, bz, less) {
    from[0] = ax; from[1] = ay; from[2] = az;
    way[0] = bx - ax; way[1] = by - ay; way[2] = bz - az;
    const d = Math.hypot(way[0], way[1], way[2]) - less;
    return d <= 0.1 || !w.raycast(from, way, d);
  }
  /** Can a body walk straight from a to b? Heights are those of the ground. */
  function free(w, ax, ay, az, bx, by, bz, less = 0) {
    const d = Math.hypot(bx - ax, bz - az) || 1, sx = (bz - az) / d * WIDE, sz = (ax - bx) / d * WIDE;
    return ray(w, ax + sx, ay + SIGHT, az + sz, bx + sx, by + SIGHT, bz + sz, less) && ray(w, ax - sx, ay + SIGHT, az - sz, bx - sx, by + SIGHT, bz - sz, less);
  }

  /** The place on the ground below or beside a mark, as near to the height of the player as there is one: [x, y, z] of a cell, or null. */
  function ground(w, x, y, z, level) {
    const cx = Math.floor(x), cy = Math.floor(y), cz = Math.floor(z);
    let best = null, least = Infinity;
    for (let dx = -REACH; dx <= REACH; dx++) for (let dz = -REACH; dz <= REACH; dz++) {
      for (let h = cy + 1; h > cy - DEEP; h--) {
        const cost = Math.hypot(dx, dz) + Math.abs(h - level) * 2;
        if (cost < least && stands(w, cx + dx, h, cz + dz)) { least = cost; best = [cx + dx, h, cz + dz]; }
      }
    }
    return best;
  }

  // ── the search ──────────────────────────────────────────────────────────
  function paper(w) {
    const n = w.size[0] * w.size[2];
    if (field?.n !== n) field = { n, wide: w.size[0], cost: new Float32Array(n), back: new Int32Array(n), high: new Int16Array(n), done: new Uint8Array(n) };
    field.cost.fill(Infinity);
    field.done.fill(0);
    heap.clear();
    return field;
  }

  /** What a metre costs here. */
  function toll(w, x, y, z) {
    let more = 0;
    for (let i = 0; i < 4 && !more; i++) if (step(w, x + DX[i], y, z + DZ[i]) < 0) more = WALL;
    for (let h = y + 2; h < y + HIGH; h++) if (w.solid(x, h, z)) return 1 + more + ROOF;
    return 1 + more;
  }

  function begin(one, w, start, end, now) {
    const f = paper(w), id = start[0] + start[2] * f.wide;
    one.searched = now;
    one.stale = false;
    f.cost[id] = 0; f.back[id] = -1; f.high[id] = start[1];
    heap.push(id, 0);
    job = { one, w, end, last: end[0] + end[2] * f.wide, seen: 0 };
  }

  function search() {
    const { one, w, end, last } = job, f = field, { wide, cost, back, high, done } = f, deep = f.n / wide;
    for (let n = 0; n < SLICE; n++) {
      if (!heap.size || ++job.seen > MOST) { one.searched += job.seen / VAIN; job = null; one.corners = null; return; }
      const id = heap.pop();
      if (done[id]) continue;
      done[id] = 1;
      const x = id % wide, z = (id - x) / wide, y = high[id];
      if (id === last && Math.abs(y - end[1]) < 2) { job = null; bend(one, w, id); return; }
      const each = toll(w, x, y, z);
      for (let i = 0; i < 8; i++) {
        const u = x + DX[i], v = z + DZ[i], next = u + v * wide;
        if (u < 0 || v < 0 || u >= wide || v >= deep || done[next]) continue;
        const h = step(w, u, y, v);
        if (h < 0 || (i > 3 && (step(w, u, y, z) < 0 || step(w, x, y, v) < 0))) continue;       // nobody squeezes past the edge of a wall
        const sum = cost[id] + each * (i > 3 ? Math.SQRT2 : 1);
        if (sum >= cost[next]) continue;
        cost[next] = sum; back[next] = id; high[next] = h;
        heap.push(next, sum + Math.hypot(u - end[0], v - end[2]) * AIM);
      }
    }
  }

  /** Keeps of the way only the corners at which it turns: [x, y, z, metres from here to the goal]. */
  function bend(one, w, id) {
    const path = [], out = [], { back, high, wide } = field;
    for (let i = id; i >= 0; i = back[i]) { const x = i % wide; path.push([x + 0.5, high[i], (i - x) / wide + 0.5]); }
    path.reverse();
    const see = (a, b) => free(w, ...path[a], ...path[b]), end = path.length - 1;
    for (let a = 0; a < end;) {
      let b = a + 1;
      while (b < end && see(a, Math.min(end, b + 4))) b = Math.min(end, b + 4);
      while (b < end && see(a, b + 1)) b++;
      out.push([...path[b], 0]);
      a = b;
    }
    for (let i = out.length - 2; i >= 0; i--) out[i][3] = out[i + 1][3] + Math.hypot(out[i + 1][0] - out[i][0], out[i + 1][2] - out[i][2]);
    one.corners = out;
    one.at = 0;
    one.lost = 0;
  }

  // ── one mark ────────────────────────────────────────────────────────────
  function look(one, x, y, z, now) {
    const w = world(), { player } = app, passed = Math.min(1000, now - one.looked);
    one.looked = now;
    one.on = false;
    if (!w || Math.hypot(x - player.x, z - player.z) < CLOSE) return;
    if (!one.end || Math.hypot(x - one.x, z - one.z) > MOVED || Math.abs(y - one.y) > MOVED) {
      if (!one.end || Math.hypot(x - one.x, z - one.z) > OTHER) { one.corners = null; one.searched = -Infinity; if (job?.one === one) job = null; }       // somebody who walks keeps the old way, and the search that has begun, until the new one is found
      one.x = x; one.y = y; one.z = z; one.stale = true;
      one.end = ground(w, x, y, z, Math.round(player.y));
    }
    const { end } = one;
    if (!end || player.y - end[1] > ABOVE || free(w, player.x, player.y, player.z, x, end[1], z, LAST)) return;
    const { corners } = one, sees = c => free(w, player.x, player.y, player.z, c[0], c[1], c[2]);
    if (corners?.length) {
      const last = corners.length - 1;
      let k = last;
      while (k > one.at && !sees(corners[k])) k--;
      if (k === one.at && k < last && Math.hypot(corners[k][0] - player.x, corners[k][2] - player.z) < TURN) k++;
      one.lost = k > one.at || sees(corners[k]) ? 0 : one.lost + passed;
      one.at = k;
      one.on = true;
    }
    if (job || now - one.searched < AGAIN_MS || (corners?.length && !one.stale && one.lost < LOST_MS)) return;
    const start = ground(w, player.x, player.y + 0.1, player.z, Math.round(player.y));
    if (start) begin(one, w, start, end, now); else one.searched = now;
  }

  return {
    /** What a mark keeps between two frames. */
    follow: () => ({ x: 0, y: 0, z: 0, end: null, corners: null, at: 0, on: false, looked: -Infinity, searched: -Infinity, stale: false, lost: 0 }),
    /** Where a mark for the goal x, y, z has to stand now: puts it into m (x, y, z and more, the metres that are left from there) and says whether it is another place. */
    lead(one, m) {
      if (app.store.get('world')?.slug !== HUB) return false;
      const now = performance.now();
      if (now - one.looked > LOOK_MS) look(one, m.x, m.y, m.z, now);
      if (!one.on || !one.corners?.length) return false;       // a search that has given up since the last look leaves no corners
      const c = one.corners[one.at];
      m.x = c[0]; m.y = c[1] + UP; m.z = c[2]; m.more = c[3];
      return true;
    },
    /** One piece of the search, once a frame. */
    work() { if (job) search(); },
    get busy() { return job !== null; },
    clear() { job = null; field = null; heap.clear(); },
  };
}
