// "Long Country": five kinds of land from the sea to the snow, rivers, caves and a few things worth a walk. Same seed, same country.
// The sun of the evening goes down in the west (-X), so the sea lies there, the snow in the north, the desert in the south-east.
// Everything about the ground is decided on a height field first; the blocks are written once, at the end, layer by layer.
import { SHAPE } from '../../../../shared/cells.js';
import { green } from './country-green.js';

const SEA = 24;                                                                     // the surface of the sea is the top of block 23
const DESIGN = 512;                                                                        // places below are given for a country this wide
const LAND = { meadow: 0, forest: 1, moor: 2, desert: 3, snow: 4, shore: 5 };

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const mix = (a, b, t) => a + (b - a) * t;
/** 0 to 1, always the same for one place. Much cheaper than noise, for everything that is decided block by block. */
const grain = (x, z, salt) => { let h = Math.imul(x, 374761393) ^ Math.imul(z, 668265263) ^ Math.imul(salt, 1274126177); h = Math.imul(h ^ h >>> 13, 1103515245); return ((h ^ h >>> 16) >>> 0) / 4294967296; };

export const country = {
  id: 'terrain:country', title: 'Long Country', version: 2, size: [16, 5, 16],
  blurb: 'A coast, a forest, a moor, a desert and snow, two rivers to follow and caves that glow. Bring good shoes.',
  env: {
    time: 17.75, zenith: '#2c4d96', horizon: '#ffc48e', ground: '#4b463f', sun: '#ffd9a4', sunPower: 1.15, fog: '#b99aa0', fogDensity: 0.0019,
    ambient: 0.8, stars: 0.05, clouds: 0.35, wind: [0.7, 0.3],
  },
  generate(w) {
    const c = shapeLand(w);
    carveRivers(c);
    choosePlaces(c);
    layTrails(c);
    holdWater(c);
    writeGround(c);
    bridges(c);
    digCaves(c);
    landmarks(c);
    grow(c);
    arrive(c);
    green(c, LAND, grain);
  },
};

// ── the shape of the land ─────────────────────────────────────────────────
function shapeLand(w) {
  const [sx, sy, sz] = w.size, n = w.noise, u = DESIGN / sx, v = DESIGN / sz, count = sx * sz;
  const c = {
    w, n, sx, sy, sz, h: new Float32Array(count), land: new Uint8Array(count), wet: new Uint8Array(count), river: new Float32Array(count).fill(99), level: new Uint8Array(count),
    path: new Uint8Array(count), busy: new Uint8Array(count), shift: new Uint8Array(count), rivers: [], trails: [], places: {},
    X: x => x / u, Z: z => z / v, top: Math.min(sy - 14, 146),
    b: (name, shape = 0, rot = 0, flip = false) => w.block(`core:${name}`, shape, rot, flip),
    at: (x, z) => c.h[clamp(Math.floor(x), 0, sx - 1) + clamp(Math.floor(z), 0, sz - 1) * sx],
    feet: (x, z) => Math.floor(c.at(x, z) * 2) / 2,                                         // half steps make rolling ground instead of stairs
    slope: (x, z) => Math.max(Math.abs(c.at(x + 2, z) - c.at(x - 2, z)), Math.abs(c.at(x, z + 2) - c.at(x, z - 2))) / 4,
    /** Nothing grows here. */
    claim(x, z, r) { for (let k = Math.floor(z - r); k <= z + r; k++) for (let i = Math.floor(x - r); i <= x + r; i++) if (i >= 0 && k >= 0 && i < sx && k < sz && (i - x) ** 2 + (k - z) ** 2 <= r * r) c.busy[i + k * sx] = 1; },
    /** Levels the ground: flat inside r, blending over `edge` more metres. */
    level_(x, z, r, edge, y) {
      const R = Math.ceil(r + edge);
      for (let k = Math.max(0, Math.floor(z) - R); k <= Math.min(sz - 1, z + R); k++) for (let i = Math.max(0, Math.floor(x) - R); i <= Math.min(sx - 1, x + R); i++) {
        const t = 1 - smooth(r, r + edge, Math.hypot(i - x, k - z)), o = i + k * sx;
        if (t > 0) c.h[o] = mix(c.h[o], y, t);
      }
    },
  };
  // where the land begins, for every line from west to east; bays and headlands of about ninety metres
  c.coast = z => 92 + n.fbm2(z / 128 + 7.7, 3.1, 3) * 62;
  for (let k = 0, i = 0; k < sz; k++) for (let j = 0; j < sx; j++, i++) {
    const X = j * u, Z = k * v, wx = X + n.noise2(X / 52, Z / 52) * 20, wz = Z + n.noise2(X / 52 + 31, Z / 52 + 17) * 20, bx = wx + n.noise2(X / 118 + 5, Z / 104) * 44, bz = wz + n.noise2(X / 104, Z / 118 + 23) * 40;
    const inland = wx - c.coast(Z), fine = n.fbm2(X / 19, Z / 19, 2);
    const snow = smooth(188, 132, bz) * smooth(118, 185, bx), desert = smooth(296, 342, bz) * smooth(292, 346, bx) * (1 - snow);
    const moor = smooth(258, 300, wx) * smooth(140, 182, bz) * smooth(340, 296, bz) * (1 - snow) * (1 - desert), forest = smooth(244, 296, bz) * smooth(345, 292, bx) * (1 - moor) * (1 - desert);
    const plain = Math.max(0, 1 - snow - desert - moor - forest);
    let h = plain * (34 + n.fbm2(X / 82, Z / 82, 3) * 10 + fine) + forest * (38 + n.fbm2(X / 74 + 5, Z / 74, 3) * 17 + fine * 1.5);
    if (snow > 0) h += snow * (50 + n.ridge2(X / 128 + 2.3, Z / 128 + 8.1, 4) ** 2 * 118 + fine * 3);
    if (desert > 0) h += desert * (38 + (1 - Math.abs(n.noise2((X + Z * 0.5) / 34, (Z - X * 0.4) / 92))) ** 3 * 8 + mesa(n.fbm2(X / 66 + 40, Z / 66, 2) + fine * 0.05) * smooth(0.55, 0.9, desert));
    // the moor stands on a step of rock: its share of the height rises much faster than its share of the grass
    if (moor > 0) { const step = smooth(0.3, 0.62, moor); h = h + moor * 34 + step * (27 + n.fbm2(X / 58, Z / 58 + 60, 3) * 8 + fine); }
    const width = 16 + smooth(-0.25, 0.35, n.noise2(3.3, Z / 60)) * 46;                    // narrow: a cliff. wide: a beach
    const isle = inland < -14 ? smooth(0.3, 0.62, n.noise2(X / 34 + 70, Z / 34)) * smooth(-14, -30, inland) * smooth(6, 26, X) * 24 : 0;    // a few islets off the shore
    h = inland < 5 ? Math.max(9, SEA + 1.4 + (inland - 5) * 0.32) + fine * 1.2 + isle : mix(SEA + 1.4 + fine * 0.8, h, smooth(5, 5 + width, inland));
    const free = c.top - 44;                                                               // the last metres below the ceiling get harder and harder, so that peaks end in points and not in tables
    c.h[i] = Math.max(6, h > free ? free + 44 * (1 - Math.exp((free - h) / 60)) : h);
    c.shift[i] = 8 + n.noise2(X / 40, Z / 40) * 4;
    // Which land it is, with a frayed border: two kinds mix over some metres instead of meeting at a line.
    const fray = (grain(j, k, w.seed & 255) - 0.5) * 0.15 + n.noise2(X / 5.5, Z / 5.5) * 0.17 + fine * 0.3;
    c.land[i] = inland < 9 + width * 0.12 + fine * 5 ? LAND.shore : snow + fray > 0.5 ? LAND.snow : desert + fray > 0.5 ? LAND.desert : moor + fray > 0.5 ? LAND.moor : forest + fray > 0.5 ? LAND.forest : LAND.meadow;
  }
  return c;
}
/** Table mountains of the desert: two steps with steep sides. */
const mesa = v => smooth(0.17, 0.235, v) * 21 + smooth(0.34, 0.38, v) * 11;

// ── rivers ────────────────────────────────────────────────────────────────
/** A smooth line through points, one sample about every metre: [{ x, z }]. sway bends it, less at both ends. */
function curve(c, points, sway = 0, salt = 0) {
  const out = [], P = i => points[clamp(i, 0, points.length - 1)];
  for (let s = 0; s < points.length - 1; s++) {
    const [a, b, d, e] = [P(s - 1), P(s), P(s + 1), P(s + 2)], n = Math.max(2, Math.ceil(Math.hypot(d[0] - b[0], d[1] - b[1])));
    for (let i = 0; i < n; i++) {
      const t = i / n, q = k => 0.5 * (2 * b[k] + (d[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * d[k] - e[k]) * t * t + (3 * b[k] - a[k] - 3 * d[k] + e[k]) * t * t * t);
      out.push({ x: q(0), z: q(1) });
    }
  }
  out.push({ x: P(99)[0], z: P(99)[1] });
  if (sway) {
    const bent = out.map((p, i) => {
      const a = out[Math.max(0, i - 2)], b = out[Math.min(out.length - 1, i + 2)], l = Math.hypot(b.x - a.x, b.z - a.z) || 1, k = c.n.noise2(i / 30, salt) * sway * Math.min(1, i / 25, (out.length - 1 - i) / 25);
      return { x: p.x - (b.z - a.z) / l * k, z: p.z + (b.x - a.x) / l * k };
    });
    return bent;
  }
  return out;
}

function carveRivers(c) {
  const r = c.w.rng.fork('rivers'), P = (x, z, j = 9) => [c.X(x + r.range(-j, j)), c.Z(z + r.range(-j, j))], mouth = z => [[c.X(c.coast(z) + 26), c.Z(z)], [c.X(c.coast(z) - 50), c.Z(z)]];
  const north = [P(352, 92), P(300, 146), P(266, 196), P(214, 236), ...mouth(228 + r.range(-10, 10))];
  const south = [P(456, 226), P(424, 286), P(352, 322, 6), P(280, 350), P(206, 356), ...mouth(382 + r.range(-12, 12))];
  river(c, { name: 'north', line: curve(c, north, 19, 1.5), from: 2.4, to: 6.5 });
  river(c, { name: 'south', line: curve(c, south, 19, 9.5), from: 2, to: 5.5 });
  // a brook out of the western snow that ends in the northern river
  const main = c.rivers[0].line, join = main[Math.floor(main.length * 0.66)];
  river(c, { name: 'brook', line: curve(c, [P(176, 96), P(186, 150), [mix(c.X(186), join.x, 0.6), mix(c.Z(150), join.z, 0.55)], [join.x, join.z]], 12, 21.5), from: 1.8, to: 2.6, last: join.y });
}

const VALLEY = 52;                                                                         // metres from the bank to where the land no longer knows of the river
/** Finds a level that only ever falls, and cuts a valley for it. */
function river(c, { name, line, from, to, last = SEA }) {
  const { sx, sz } = c, n = line.length, y = new Float32Array(n);
  let low = Infinity;
  for (let i = 0; i < n; i++) { low = Math.min(low, c.at(line[i].x, line[i].z) - 2); y[i] = Math.max(last, low); }
  for (let i = n - 2; i >= 0; i--) y[i] = Math.min(y[i], y[i + 1] + 0.42);                 // no fall higher than a stair, seen over some metres: it cuts back into the hill instead
  for (let i = 0; i < n; i++) {                                                            // high up it goes from pool to pool
    const fall = y[Math.max(0, i - 8)] - y[Math.min(n - 1, i + 8)], whole = Math.floor(y[i] + 1e-3);
    line[i].y = Math.min(i ? line[i - 1].y : 255, fall > 3 ? Math.max(last, whole - (whole - last) % 2) : whole);
  }
  line.forEach((p, i) => {
    const half = p.half = mix(from, to, i / n), R = Math.ceil(half + VALLEY);
    for (let z = Math.max(0, Math.floor(p.z) - R); z <= Math.min(sz - 1, p.z + R); z++) for (let x = Math.max(0, Math.floor(p.x) - R); x <= Math.min(sx - 1, p.x + R); x++) {
      const o = x + z * sx, away = Math.hypot(x + 0.5 - p.x, z + 0.5 - p.z) - half;
      if (away > R || away >= c.river[o]) continue;
      c.river[o] = away; c.level[o] = p.y;
    }
  });
  for (let z = 0, o = 0; z < sz; z++) for (let x = 0; x < sx; x++, o++) {                   // cut for this river, then remember who was nearer
    const away = c.river[o];
    if (away > VALLEY) continue;
    const L = c.level[o], steep = 0.5 + 0.55 * smooth(45, 80, L), wild = 1 + c.n.noise2(x / 17, z / 17) * 0.35;
    if (away < 0) { c.h[o] = Math.min(c.h[o], L - 1.2 - Math.min(2.4, -away * 0.7)); c.wet[o] = 1; }
    else c.h[o] = mix(Math.min(c.h[o], L + 0.6 + Math.max(0, away - 1.5) ** 1.12 * steep * wild), c.h[o], smooth(VALLEY * 0.45, VALLEY, away));      // runs out softly, or the valley ends in a wall
  }
  c.rivers.push({ name, line });
}

// ── where things stand ────────────────────────────────────────────────────
/** The best spot near (x, z): dry, away from rivers, as level as possible. */
function spotNear(c, x, z, reach, room) {
  let best = null, least = Infinity;
  for (let k = -reach; k <= reach; k += 4) for (let i = -reach; i <= reach; i += 4) {
    const px = Math.round(x + i), pz = Math.round(z + k);
    if (px < room + 6 || pz < room + 6 || px > c.sx - room - 7 || pz > c.sz - room - 7) continue;
    let near = 99, lo = 999, hi = 0;
    for (const [a, b] of [[0, 0], [room, 0], [-room, 0], [0, room], [0, -room]]) { near = Math.min(near, c.river[px + a + (pz + b) * c.sx]); const q = c.at(px + a, pz + b); lo = Math.min(lo, q); hi = Math.max(hi, q); }
    if (lo < SEA + 2) continue;
    const cost = (hi - lo) * 3 + Math.hypot(i, k) * 0.25 + Math.max(0, 8 - near) * 20;
    if (cost < least) { least = cost; best = { x: px, z: pz }; }
  }
  return best ?? { x: Math.round(x), z: Math.round(z) };
}

function choosePlaces(c) {
  const p = c.places, put = (name, spot, r, edge, up = 0) => { const y = Math.max(SEA + 2, Math.round(c.at(spot.x, spot.z)) + up); c.level_(spot.x, spot.z, r, edge, y + 0.2); c.claim(spot.x, spot.z, r + 3); p[name] = { ...spot, y }; };
  put('spawn', lookout(c), 5, 15, 5);
  openView(c, p.spawn);
  put('ring', spotNear(c, c.X(392), c.Z(232), 30, 14), 13, 10);
  const left = TOWARDS + 0.74;                                                             // the great tree frames the view on the left instead of standing in it
  put('tree', spotNear(c, p.spawn.x - Math.sin(left) * 86, p.spawn.z - Math.cos(left) * 86, 16, 9), 8, 10);
  put('coin', spotNear(c, c.X(408), c.Z(412), 34, 12), 9, 12);
  const dome = spotNear(c, c.X(232), c.Z(142), 26, 9), floor = c.at(dome.x, dome.z);
  for (let z = Math.max(0, dome.z - 70); z < Math.min(c.sz, dome.z + 70); z++) for (let x = Math.max(0, dome.x - 70); x < Math.min(c.sx, dome.x + 70); x++) {      // a shoulder in the slope, not a notch with walls
    const o = x + z * c.sx, most = floor + 1 + Math.max(0, Math.hypot(x - dome.x, z - dome.z) - 11) * 1.25;
    if (c.h[o] > most && !c.wet[o]) c.h[o] = Math.max(most + c.n.noise2(x / 9, z / 9) * 1.5, c.river[o] < 40 ? c.level[o] + 0.8 : 0);
  }
  put('dome', dome, 9, 9);
  const z = 304;                                                                           // the headland between the two mouths
  let x = Math.round(c.X(c.coast(z) + 13));
  while (x < c.sx / 2 && c.at(x, c.Z(z)) < SEA + 3) x++;
  put('light', { x: x + 5, z: Math.round(c.Z(z)) }, 7, 9);
}

const FAN = 17, WIDE = 1.75, TOWARDS = Math.atan2(0.86, 0.5);                               // the yaw that looks west and a little north
/** The seat with the best view: high above what lies before it, with sea, water and snow in sight. */
function lookout(c) {
  let best = null, most = -Infinity;
  for (let z = 236; z <= 304; z += 4) for (let x = 262; x <= 340; x += 4) {
    const px = Math.round(c.X(x)), pz = Math.round(c.Z(z)), eye = c.at(px, pz) + 2.2;
    if (c.river[px + pz * c.sx] < 12 || c.slope(px, pz) > 1.1) continue;
    let score = eye * 0.6;
    for (let i = 0; i < FAN; i++) {
      const yaw = TOWARDS + (i / (FAN - 1) - 0.5) * WIDE, dx = -Math.sin(yaw), dz = -Math.cos(yaw);
      let rise = -9;
      for (let d = 6; d < 280; d += 5) {
        const qx = Math.floor(px + dx * d), qz = Math.floor(pz + dz * d);
        if (qx < 0 || qz < 0 || qx >= c.sx || qz >= c.sz) break;
        const o = qx + qz * c.sx, g = c.h[o], a = (Math.max(g, SEA) - eye) / d;
        if (a < rise) continue;
        rise = a;
        score += a > 0.12 && d < 70 ? -2.5 : g < SEA ? 2 : c.river[o] < 0 ? 1.2 : g > 95 ? 0.7 : 0.12;
      }
    }
    if (score > most) { most = score; best = { x: px, z: pz }; }
  }
  return best ?? { x: Math.round(c.X(300)), z: Math.round(c.Z(270)) };
}

/** Whatever the seed: before the lookout the ground falls away, so that everybody arrives with the view. Rivers keep their banks. */
function openView(c, { x, y, z }) {
  const ax = -Math.sin(TOWARDS), az = -Math.cos(TOWARDS), R = 200;
  for (let k = Math.max(0, z - R); k <= Math.min(c.sz - 1, z + R); k++) for (let i = Math.max(0, x - R); i <= Math.min(c.sx - 1, x + R); i++) {
    const f = (i - x) * ax + (k - z) * az, d = Math.hypot(i - x, k - z), o = i + k * c.sx;
    if (f < 4 || d > R || c.wet[o]) continue;
    // straight ahead all of what is too high goes, towards the sides and the distance less and less, or it would end in a wall
    const share = (1 - smooth(0.5, 1.2, Math.acos(clamp(f / d, -1, 1)))) * (1 - smooth(125, R, d)), cap = y - 0.5 - Math.max(0, d - 7) * 0.21 + c.n.noise2(i / 15, k / 15) * 0.8;
    if (c.h[o] > cap) c.h[o] = Math.max(mix(c.h[o], cap, share), SEA + 2, c.river[o] < 40 ? c.level[o] + 0.8 : 0);
  }
}

// ── trails ────────────────────────────────────────────────────────────────
const GRADE = 0.42;                                                                        // metres up per metre along: half steps all the way
function layTrails(c) {
  const p = c.places, r = c.w.rng.fork('trails'), q = o => [o.x + 0.5, o.z + 0.5], half = (a, b, j) => [(a.x + b.x) / 2 + r.range(-j, j), (a.z + b.z) / 2 + r.range(-j, j)], off = (o, dx, dz) => [o.x + dx, o.z + dz];
  trail(c, 'forest', [q(p.spawn), half(p.spawn, p.tree, 10), off(p.tree, 6, 4)]);
  trail(c, 'shore', [off(p.tree, 6, 4), off(p.tree, -8, 7), half(p.tree, p.light, 8), off(p.light, 5.5, 0.5)]);
  trail(c, 'moor', [q(p.spawn), half(p.spawn, p.ring, 10), off(p.ring, -11, 0)]);
  trail(c, 'desert', [q(p.spawn), half(p.spawn, p.coin, 12), off(p.coin, -10, -6)]);
  trail(c, 'snow', [q(p.spawn), half(p.spawn, p.dome, 10), off(p.dome, 7.5, 1.5)]);
  c.level_(p.spawn.x, p.spawn.z, 4, 5, p.spawn.y + 0.2);                                  // four trails begin here, and none may take a corner with it
}
function trail(c, name, points) {
  const line = curve(c, points, 9, name.length * 3.7), n = line.length, up = new Float32Array(n), down = new Float32Array(n);
  line.forEach((p, i) => { const o = clamp(Math.floor(p.x), 0, c.sx - 1) + clamp(Math.floor(p.z), 0, c.sz - 1) * c.sx; p.over = c.river[o] < 1.4 ? c.level[o] : 0; up[i] = down[i] = p.over ? c.level[o] + 2.2 : Math.max(SEA + 1.2, c.h[o]); });
  for (let i = 1; i < n; i++) { up[i] = Math.min(up[i], up[i - 1] + GRADE); down[i] = Math.max(down[i], down[i - 1] - GRADE); }
  for (let i = n - 2; i >= 0; i--) { up[i] = Math.min(up[i], up[i + 1] + GRADE); down[i] = Math.max(down[i], down[i + 1] - GRADE); }
  const first = c.at(line[0].x, line[0].z), final = c.at(line[n - 1].x, line[n - 1].z);
  // half between the lowest and the highest way that is never too steep: as much is cut away as is heaped up
  const near = new Map();
  let need;                                                                                // a bridge hangs above the water, whatever the banks would like
  line.forEach((p, i) => {
    p.y = clamp((up[i] + down[i]) / 2, first - GRADE * i, first + GRADE * i);              // both ends are places whose level is already decided
    p.y = clamp(p.y, final - GRADE * (n - 1 - i), final + GRADE * (n - 1 - i));
  });
  for (const way of [line, [...line].reverse()]) { need = 0; for (const p of way) { need = Math.max(need - GRADE, p.over ? p.over + 2.4 : 0); p.y = Math.max(p.y, need); } }
  line.forEach(p => {
    const R = 8;
    for (let z = Math.max(0, Math.floor(p.z) - R); z <= Math.min(c.sz - 1, p.z + R); z++) for (let x = Math.max(0, Math.floor(p.x) - R); x <= Math.min(c.sx - 1, p.x + R); x++) {
      const o = x + z * c.sx, d = Math.hypot(x + 0.5 - p.x, z + 0.5 - p.z), old = near.get(o);
      if (d <= R && (!old || d < old.d)) near.set(o, { d, y: p.y });
    }
  });
  for (const [o, { d, y }] of near) {
    if (d < 3.2) c.busy[o] = 1;
    if (c.river[o] < 0.8) continue;
    c.h[o] = mix(c.h[o], y, 1 - smooth(1.9, 8, d));
    if (d < 1.7) c.path[o] = 1;
  }
  c.trails.push({ name, line });
}

/** Planks over every place where a trail meets water. */
function bridges(c) {
  const { w, b } = c, deck = b('plank-oak'), low = b('plank-oak', SHAPE.SLAB), post = b('log-oak', SHAPE.POST);
  for (const { line } of c.trails) line.forEach((p, i) => {
    if (!p.over) return;
    const a = line[Math.max(0, i - 1)], e = line[Math.min(line.length - 1, i + 1)], l = Math.hypot(e.x - a.x, e.z - a.z) || 1, sx = -(e.z - a.z) / l, sz = (e.x - a.x) / l, y = Math.floor(p.y * 2) / 2, full = Math.floor(y);
    for (let s = -2; s <= 2; s += 0.5) {
      const x = p.x + sx * s, z = p.z + sz * s;
      if (Math.abs(s) < 1.8) { w.box(x, full, z, x, full + 3, z, 0); w.set(x, full - 1, z, deck); if (y > full) w.set(x, full, z, low); }
    }
    if (i % 4 === 0) for (const s of [-2.4, 2.4]) {
      const x = p.x + sx * s, z = p.z + sz * s;
      for (let j = full + 1; j >= Math.min(full, Math.floor(c.at(x, z))) && j > 2; j--) { const old = w.get(x, j, z); if (old === 0 || old === c.water) w.set(x, j, z, post); }
      if (i % 8 === 0) w.set(x, full + 2, z, b('lamp-paper'));
    }
  });
}

// ── water and ground ──────────────────────────────────────────────────────
/** Which columns hold water and how high; whatever touches it is raised until nothing can run out. */
function holdWater(c) {
  const { sx, sz, h } = c, queue = [], sea = c.wet;
  for (let o = 0; o < h.length; o++) if (sea[o] === 1) { if (h[o] < c.level[o]) c.level[o] |= 0; else sea[o] = 0; } else c.level[o] = 0;
  for (let z = 0; z < sz; z++) if (h[z * sx] < SEA) { queue.push(z * sx); sea[z * sx] = 1; c.level[z * sx] = SEA; }
  const flood = o => { if (h[o] >= SEA || (sea[o] && c.level[o] >= SEA)) return; sea[o] = 1; c.level[o] = SEA; queue.push(o); };
  while (queue.length) { const o = queue.pop(), x = o % sx; if (x > 0) flood(o - 1); if (x < sx - 1) flood(o + 1); if (o >= sx) flood(o - sx); if (o < h.length - sx) flood(o + sx); }
  // From the sea upwards, lowest first: a pit in a river bed is filled to the height of its way out, and water without a way out is none.
  const heap = Array.from({ length: 256 }, () => []), done = new Uint8Array(h.length);
  for (let o = 0; o < h.length; o++) if (sea[o] && c.level[o] === SEA) { heap[SEA].push(o); done[o] = 1; }
  for (let y = SEA; y < 256; y++) while (heap[y].length) {
    const o = heap[y].pop(), x = o % sx;
    for (const [q, ok] of [[o - 1, x > 0], [o + 1, x < sx - 1], [o - sx, o >= sx], [o + sx, o < h.length - sx]]) if (ok && sea[q] && !done[q]) { done[q] = 1; c.level[q] = Math.max(c.level[q], y); heap[c.level[q]].push(q); }
  }
  for (let o = 0; o < h.length; o++) if (sea[o] && !done[o]) { sea[o] = 0; h[o] = c.level[o]; c.level[o] = 0; }
  for (let z = 0, o = 0; z < sz; z++) for (let x = 0; x < sx; x++, o++) {
    if (sea[o]) continue;
    let need = h[o] < SEA + 0.5 ? SEA + 0.5 : 0;                                            // a hollow the sea does not reach stays dry
    if (x > 0 && sea[o - 1]) need = Math.max(need, c.level[o - 1]);
    if (x < sx - 1 && sea[o + 1]) need = Math.max(need, c.level[o + 1]);
    if (z > 0 && sea[o - sx]) need = Math.max(need, c.level[o - sx]);
    if (z < sz - 1 && sea[o + sx]) need = Math.max(need, c.level[o + sx]);
    if (h[o] < need) h[o] = need;
  }
}

function writeGround(c) {
  const { w, b, h, sx, sy, sz, n } = c, count = sx * sz, full = new Uint8Array(count), crust = new Uint8Array(count), top = new Uint16Array(count), half = new Uint16Array(count), under = new Uint16Array(count), base = new Uint16Array(count);
  c.water = b('water');
  const STRATA = 0xffff, strata = ['sandstone', 'sandstone', 'redrock', 'redrock', 'redrock', 'clay', 'sandstone', 'redrock', 'limestone', 'sandstone', 'redrock', 'redrock'].map(name => b(name));
  const kinds = new Map(), kind = (name, u, s) => { const key = name + u + s; let k = kinds.get(key); if (!k) kinds.set(key, k = { top: b(name), half: b(name, SHAPE.SLAB), under: b(u), base: s === 'strata' ? STRATA : b(s) }); return k; };
  for (let z = 0, o = 0; z < sz; z++) for (let x = 0; x < sx; x++, o++) {
    const y = h[o], steep = c.slope(x, z) + (grain(x, z, 5) - 0.5) * 0.3, patch = n.fbm2(x / 34 + 80, z / 34, 3) * 1.25 + n.noise2(x / 4.5, z / 4.5) * 0.1 + (grain(x, z, 6) - 0.5) * 0.08, land = c.land[o], cliff = steep > 1.35;
    let k;
    if (c.path[o]) k = land === LAND.desert ? kind('sandstone', 'sand', 'strata') : land === LAND.snow ? kind('gravel', 'snow-old', 'slate') : kind('gravel', 'dirt', 'stone');
    else if (c.wet[o]) k = land === LAND.snow ? kind('gravel', 'slate', 'slate') : land === LAND.shore || y < SEA - 5 ? kind('sand', 'sand', 'limestone') : kind(patch > 0 ? 'gravel' : 'clay', 'dirt', 'stone');
    else if (land === LAND.snow) k = steep > 2.3 ? kind('basalt', 'slate', 'slate') : steep > 1.75 ? kind('slate', 'slate', 'slate') : y < 50 + patch * 7 ? kind('grass-frost', 'dirt', 'slate') : kind(patch > 0.35 ? 'snow-old' : 'snow', cliff ? 'slate' : 'snow-old', 'slate');
    else if (land === LAND.desert) k = cliff ? kind('redrock', 'redrock', 'strata') : kind(patch > 0.3 ? 'sand-red' : 'sand', patch > 0.3 ? 'sand-red' : 'sand', 'strata');
    else if (land === LAND.shore) k = cliff ? kind('chalk', 'chalk', 'limestone') : y > SEA + 5 ? kind('grass-dry', 'chalk', 'limestone') : kind(patch > 0.42 ? 'gravel' : 'sand', 'sand', 'limestone');
    else if (land === LAND.moor) k = cliff ? kind(patch > 0 ? 'granite' : 'stone', 'granite', 'granite') : kind(patch > -0.12 ? 'grass-dusk' : patch < -0.5 ? 'moss' : 'grass-dry', 'dirt', 'granite');
    else if (cliff) k = kind(steep > 1.8 ? 'stone' : 'moss', 'stone', 'stone');
    else if (c.river[o] < 3 && patch > 0.1) k = kind('gravel', 'dirt', 'stone');
    else if (land === LAND.forest) k = kind(patch > 0.28 ? 'grass-autumn' : patch < -0.38 ? 'moss' : 'grass', 'dirt', 'stone');
    else k = kind(patch > 0.3 ? 'grass-dry' : 'grass', 'dirt', 'stone');
    const f = full[o] = clamp(Math.floor(y), 1, sy - 1);
    crust[o] = Math.max(0, f - (cliff ? 1 : 4));
    top[o] = k.top; under[o] = k.under; base[o] = k.base;
    half[o] = c.wet[o] ? (f < c.level[o] ? c.water : 0) : y - f >= 0.5 && (steep < 1.1 || c.path[o]) ? k.half : 0;
    if (!half[o] || c.wet[o]) h[o] = f + 0.01;                                              // from here on the height field says what was really built
  }
  const { cells } = w;
  for (let y = 0, i = 0; y < sy; y++) for (let o = 0; o < count; o++, i++) {
    const f = full[o];
    if (y < crust[o]) cells[i] = base[o] === STRATA ? strata[(y + c.shift[o]) % strata.length] : base[o];
    else if (y < f - 1) cells[i] = under[o];
    else if (y === f - 1) cells[i] = top[o];
    else if (y === f) cells[i] = half[o];
    else if (y < c.level[o]) cells[i] = c.water;
  }
  const floor = b('bedrock');
  for (let o = 0; o < count; o++) cells[o] = floor;
}

// ── arriving ──────────────────────────────────────────────────────────────
function arrive(c) {
  const { w } = c, { spawn } = c.places, y = c.feet(spawn.x, spawn.z), yaw = TOWARDS, ahead = [-Math.sin(yaw), -Math.cos(yaw)], side = [-ahead[1], ahead[0]];
  const put = (type, f, s, turn = 0, data) => { const x = spawn.x + 0.5 + ahead[0] * f + side[0] * s, z = spawn.z + 0.5 + ahead[1] * f + side[1] * s; w.prop(`core:${type}`, x, c.feet(x, z), z, { yaw: yaw + turn, data }); };
  put('bench', 2.6, -3.4, Math.PI);
  put('telescope', 3.2, 2.6);
  put('lamp-globe', 0.5, -5.2);
  put('flag', -1.5, 5);
  put('notice-board', -3.4, 3.6, Math.PI * 0.8, { title: 'LONG COUNTRY', text: 'West: the big tree, then the lighthouse. North: the snow. East: the stone ring. South-east: the desert. Lanterns stand at the caves.' });
  w.spawn(spawn.x + 0.5, y, spawn.z + 0.5, yaw);
  w.mark('spawn', spawn.x, y, spawn.z);
  for (const r of c.rivers) { const s = r.line[2]; w.mark('spring', Math.floor(s.x), s.y - 1, Math.floor(s.z), { river: r.name }); }
}

// ── caves ─────────────────────────────────────────────────────────────────
const CAVES = [
  { name: 'The Teal Room', at: [286, 236], reach: 74, light: ['crystal-teal', 'crystal-clear'], floor: 'gravel', wall: 'granite' },
  { name: 'The Cold Room', at: [262, 122], reach: 80, light: ['crystal-clear', 'crystal-teal'], floor: 'snow-old', wall: 'ice-blue' },
  { name: 'The Glowing Cellar', at: [212, 312], reach: 84, light: ['crystal-violet', 'crystal-rose'], floor: 'moss', wall: 'stone', shrooms: true },
  { name: 'The Amber Room', at: [400, 378], reach: 90, light: ['crystal-amber', 'crystal-rose'], floor: 'sand-red', wall: 'redrock' },
];
const TURNS = 16;                                                                          // directions a tunnel can take

/** A hillside one can walk into: open in front, and the hill behind it rises fast enough to carry a roof. */
function mouthNear(c, r, cave, others) {
  for (const need of [9, 7, 5.5, 4]) {
    let best = null, most = -Infinity;
    for (let i = 0; i < 2600; i++) {
      const x = Math.round(c.X(cave.at[0]) + r.range(-1, 1) * cave.reach), z = Math.round(c.Z(cave.at[1]) + r.range(-1, 1) * cave.reach), o = x + z * c.sx;
      if (x < 34 || z < 34 || x > c.sx - 35 || z > c.sz - 35 || c.busy[o] || c.wet[o] || c.river[o] < 7 || others.some(m => Math.hypot(m.x - x, m.z - z) < m.gap)) continue;
      const a = r.int(0, TURNS - 1) / TURNS * Math.PI * 2, dx = Math.cos(a), dz = Math.sin(a), g = c.at(x, z);
      if (g < SEA + 3 || c.at(x + dx * 9, z + dz * 9) < g + need || c.at(x + dx * 20, z + dz * 20) < g + need + 1 || c.at(x + dx * 34, z + dz * 34) < g + need - 1) continue;
      let calm = 0;                                                                        // how far the ground in front is from being a lawn
      for (let d = 1; d <= 7; d++) for (const s of [-2, 0, 2]) calm = Math.max(calm, Math.abs(c.at(x - dx * d - dz * s, z - dz * d + dx * s) - g) - d * 0.3);
      if (calm > 1.4) continue;
      const score = c.at(x + dx * 6, z + dz * 6) - g - calm * 3 - Math.hypot(x - c.X(cave.at[0]), z - c.Z(cave.at[1])) * 0.08;
      if (score > most) { most = score; best = { x, z, a }; }
    }
    if (best) return best;
  }
  return null;
}

function digCaves(c) {
  const r = c.w.rng.fork('caves'), used = new Uint8Array(c.sx * c.sz), mouths = [];
  for (const cave of CAVES) for (let i = 0; i < 9; i++) {
    const mouth = mouthNear(c, r, cave, mouths), plan = mouth && planCave(c, r, mouth, used);
    if (!mouth) break;
    mouths.push({ ...mouth, gap: plan ? 48 : 9 });                                         // a hill that is too small is not tried twice
    if (plan) { dig(c, r, cave, mouth, plan, used); break; }
  }
}

/** Follows a tunnel through the hill without touching a block. Null when it would be short, leak, or have no worthy end. */
function planCave(c, r, mouth, used) {
  const { sx } = c, air = new Map(), way = [], rooms = [], start = c.feet(mouth.x, mouth.z), length = r.int(84, 112);
  // a disc of the cave: every column keeps its lowest floor and its highest ceiling
  const hollow = (x, z, rad, floor, high) => {
    for (let k = Math.floor(z - rad); k <= z + rad; k++) for (let i = Math.floor(x - rad); i <= x + rad; i++) {
      const d = Math.hypot(i + 0.5 - x, k + 0.5 - z) / rad;
      if (d > 1 - grain(i, k, 9) * 0.14) continue;
      const o = i + k * sx, top = floor + 2.4 + (high - 2.4) * Math.sqrt(1 - d * d), old = air.get(o);
      if (!old) air.set(o, { x: i, z: k, floor, top }); else { old.floor = Math.min(old.floor, floor); old.top = Math.max(old.top, top); }
    }
  };
  /** What a tunnel meets around a place: too little rock, water and other caves are bad. */
  const trouble = (x, z, floor, rad) => {
    let t = 0;
    for (const [i, k] of [[0, 0], [rad, 0], [-rad, 0], [0, rad], [0, -rad]]) {
      const px = Math.floor(x + i), pz = Math.floor(z + k);
      if (px < 14 || pz < 14 || px > c.sx - 15 || pz > c.sz - 15) return 99;
      const o = px + pz * sx;
      if (c.wet[o] || used[o]) t += 12;
      t += Math.max(0, floor + 8 - c.h[o]);
    }
    return t;
  };
  let x = mouth.x + 0.5 - Math.cos(mouth.a) * 2, z = mouth.z + 0.5 - Math.sin(mouth.a) * 2, a = mouth.a, floor = start;
  const wish = r.range(-0.03, 0.03);
  for (let i = 0; i < length; i++) {
    const inside = i > 9, rad = 2.4 + c.n.noise2(i / 9, mouth.x) * 0.5;
    if (inside) {                                                                          // looks ahead and turns towards the thickest rock
      let turn = 0, least = Infinity;
      for (const t of [-0.3, -0.15, 0, 0.15, 0.3]) {
        const q = trouble(x + Math.cos(a + t) * 9, z + Math.sin(a + t) * 9, floor, 6) + trouble(x + Math.cos(a + t * 2) * 18, z + Math.sin(a + t * 2) * 18, floor, 7) * 0.6 + Math.abs(t - wish - c.n.noise2(i / 14, mouth.z) * 0.25) * 5;
        if (q < least) { least = q; turn = t; }
      }
      a += turn;
      if (trouble(x + Math.cos(a) * 4, z + Math.sin(a) * 4, floor - 3, 4) > 30) break;     // water or the edge of the world: the cave ends here
    }
    x += Math.cos(a); z += Math.sin(a);
    const cover = c.at(x, z) - floor;
    if (i > 5 && floor > 9 && (cover < 9 || (i % 5 < 2 && cover < 26)) && i % 2 === 0) floor -= 0.5;
    const high = inside ? Math.min(3.6 + c.n.noise2(i / 7, 5.5) * 0.9, Math.max(1.4, cover - 5.4)) : 3.1;
    hollow(x, z, rad, floor, high);
    way.push({ x, z, y: floor });
    if (i === Math.floor(length * 0.46) || i === length - 1) rooms.push(i);
  }
  if (rooms.at(-1) !== way.length - 1) rooms.push(way.length - 1);
  const halls = rooms.map((i, k) => {
    const p = way[i], last = k === rooms.length - 1, space = c.at(p.x, p.z) - p.y, rad = Math.min(last ? 8.5 : 6.5, 3 + space * 0.35);
    hollow(p.x, p.z, rad, p.y, clamp(space - 6, 1.5, last ? 7.5 : 5.5));
    return { ...p, rad, last };
  });
  const end = halls.at(-1), floorAt = p => air.get(Math.floor(p.x) + Math.floor(p.z) * sx)?.floor ?? -9;
  if (way.length < 48 || end.rad < 6 || trouble(end.x, end.z, end.y + 1, 9) > 0) return null;
  for (let i = 1; i < way.length; i++) if (Math.abs(floorAt(way[i]) - floorAt(way[i - 1])) > 0.5) return null;     // it crosses itself
  for (let i = 0; i < 14; i++) if (c.at(way[i].x, way[i].z) < way[i].y - 0.9) return null;    // a ditch before the door
  for (const [o, q] of air) for (const e of [o, o - 1, o + 1, o - sx, o + sx]) if (c.wet[e] && q.top > c.h[e] - 2) return null;             // a river would show in the wall
  for (let k = -10; k <= 10; k++) for (let i = -10; i <= 10; i++) if (c.wet[Math.floor(end.x) + i + (Math.floor(end.z) + k) * sx]) return null;
  return { air, way, halls };
}

function dig(c, r, cave, mouth, { air, way, halls }, used) {
  const { w, b, sx } = c, { solid } = w;

  const ground = b(cave.floor), half = b(cave.floor, SHAPE.SLAB), wall = b(cave.wall), vein = b(cave.light[0]);
  for (const [o, q] of air) {
    const f = Math.floor(q.floor), roof = Math.min(Math.floor(q.top), c.sy - 1);
    used[o] = 1;
    if (c.h[o] < q.floor + 0.4 || c.wet[o]) continue;                                      // in front of the mouth the ground is already low enough
    const open = c.h[o] <= roof + 1.6;
    for (let y = f; y <= (open ? Math.ceil(c.h[o]) + 1 : roof); y++) w.set(q.x, y, q.z, 0);
    if (solid[w.get(q.x, f - 1, q.z) & 1023]) w.set(q.x, f - 1, q.z, open ? w.get(q.x, f - 1, q.z) : ground);
    if (q.floor > f) w.set(q.x, f, q.z, half);
    if (open) { c.h[o] = q.floor + 0.01; c.busy[o] = 1; }
  }
  // walls of their own rock, with a glimmer here and there that shows the way on
  for (const q of air.values()) for (const [i, k] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    const px = q.x + i, pz = q.z + k, o = px + pz * sx;
    if (air.has(o)) continue;
    for (let y = Math.floor(q.floor); y <= q.top; y++) if (y < c.h[o] - 3 && solid[w.get(px, y, pz) & 1023]) w.set(px, y, pz, y === Math.floor(q.floor) + 2 && grain(px, pz, 3) < 0.075 ? vein : wall);
  }
  const near = (px, pz) => { let d = 99; for (const p of way) d = Math.min(d, Math.hypot(p.x - px, p.z - pz)); return d; };
  for (const hall of halls) {
    for (let i = 0; i < hall.rad * 7; i++) {
      const t = r.range(0, Math.PI * 2), d = hall.rad * r.range(0.4, 0.98), px = Math.floor(hall.x + Math.cos(t) * d), pz = Math.floor(hall.z + Math.sin(t) * d), q = air.get(px + pz * sx);
      if (!q || c.h[px + pz * sx] < q.top + 2) continue;
      const cell = b(r.pick(cave.light)), hangs = r.chance(0.4), tall = r.int(1, hangs ? 3 : 4), away = near(px, pz);
      if (!hangs && away < 2.3) continue;
      if (hangs) { for (let j = 0; j < Math.min(tall, q.top - q.floor - 3); j++) w.set(px, Math.floor(q.top) - j, pz, j === tall - 1 ? cell & 1023 | SHAPE.POST << 10 : cell); continue; }
      const y = Math.floor(q.floor);
      if (cave.shrooms && r.chance(0.45)) { shroom(w, b, px, y, pz, r.int(1, 3)); continue; }
      for (let j = 0; j < tall; j++) w.set(px, y + j, pz, j === tall - 1 && tall > 1 ? cell & 1023 | SHAPE.POST << 10 : cell);
      for (const [e, g] of [[1, 0], [0, 1]]) if (air.has(px + e + (pz + g) * sx) && near(px + e, pz + g) > 2.3 && tall > 2) w.set(px + e, y, pz + g, cell & 1023 | SHAPE.SLAB << 10);
    }
  }
  const end = halls.at(-1), back = way[Math.max(0, way.length - 6)], yaw = Math.atan2(end.x - back.x, end.z - back.z);
  w.prop('core:bench', end.x + Math.sin(yaw) * 1.6, end.y, end.z + Math.cos(yaw) * 1.6, { yaw: yaw + Math.PI });
  w.prop('core:lamp-low', end.x + Math.sin(yaw) * 1.6 + Math.cos(yaw) * 1.7, end.y, end.z + Math.cos(yaw) * 1.6 - Math.sin(yaw) * 1.7);
  // two lanterns on the lawn tell from far away that there is something to walk into
  const nx = -Math.sin(mouth.a), nz = Math.cos(mouth.a);
  for (const s of [-3.4, 3.4]) { const px = mouth.x + 0.5 + nx * s - Math.cos(mouth.a) * 2.5, pz = mouth.z + 0.5 + nz * s - Math.sin(mouth.a) * 2.5; w.prop('core:lamp-low', px, c.feet(px, pz), pz); }
  c.claim(mouth.x - Math.cos(mouth.a) * 5, mouth.z - Math.sin(mouth.a) * 5, 8);
  w.mark('cave', Math.floor(way[0].x), Math.floor(way[0].y), Math.floor(way[0].z), { name: cave.name, dir: mouth.a });
  w.mark('cave-end', Math.floor(end.x), Math.floor(end.y), Math.floor(end.z), { name: cave.name });
}
function shroom(w, b, x, y, z, tall) {
  w.box(x, y, z, x, y + tall - 1, z, b('mushroom', SHAPE.POST));
  w.set(x, y + tall, z, b('mushroom-glow'));
  for (const [i, k] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (tall > 1 && w.get(x + i, y + tall, z + k) === 0) w.set(x + i, y + tall, z + k, b('mushroom-glow', SHAPE.SLAB));
}

// ── places worth a walk ───────────────────────────────────────────────────
function landmarks(c) {
  const p = c.places;
  lighthouse(c, p.light); stoneRing(c, p.ring); lanternTree(c, p.tree); coin(c, p.coin); observatory(c, p.dome);
  for (const name of ['light', 'ring', 'tree', 'coin', 'dome']) c.w.mark(name, p[name].x, p[name].y, p[name].z);
  for (const { line } of c.trails) for (let i = 14, side = 1; i < line.length - 8; i += 22, side = -side) {
    const a = line[i - 1], e = line[i + 1], l = Math.hypot(e.x - a.x, e.z - a.z) || 1, x = line[i].x - (e.z - a.z) / l * 2.3 * side, z = line[i].z + (e.x - a.x) / l * 2.3 * side, o = Math.floor(x) + Math.floor(z) * c.sx;
    if (line[i].over || c.wet[o] || c.river[o] < 1.5 || Math.hypot(x - p.spawn.x, z - p.spawn.z) < 9) continue;
    c.w.prop('core:lamp-low', x, c.feet(x, z), z);
  }
}

/** A tower with a winding stair of half steps up to the light, and a jetty below it. */
function lighthouse(c, { x, y, z }) {
  const { w, b } = c, H = 24, white = b('brick-white'), red = b('brick-red'), rail = b('steel-dark', SHAPE.POST), step = b('stone-smooth'), slab = b('stone-smooth', SHAPE.SLAB);
  w.cylinder(x, y - 3, z, 6, 3, b('stone-brick'));
  for (let j = 0; j < H; j++) w.cylinder(x, y + j, z, 4.6, 1, Math.floor(j / 6) % 2 ? red : white, { hollow: 1 });
  for (let j = 0; j < H; j++) w.cylinder(x, y + j, z, 3.6, 1, 0);
  w.cylinder(x, y + H - 1, z, 6, 1, b('stone-smooth'));
  w.cylinder(x, y, z, 0.4, H, b('log-pine'));
  for (let k = -4; k <= 4; k++) for (let i = -4; i <= 4; i++) {
    const d = Math.hypot(i, k);
    if (d < 0.8 || d > 3.96) continue;
    const turn = (Math.atan2(k, i) / (Math.PI * 2) + 1) % 1;
    for (let round = 0; round < H / 8; round++) {
      const s = round * 8 + Math.floor(turn * 16) / 2 + 0.5, f = y + Math.floor(s);
      if (s > Math.floor(s)) w.set(x + i, f, z + k, slab); else w.set(x + i, f - 1, z + k, step);
    }
    if (turn > 0.55) { w.set(x + i, y + H - 1, z + k, 0); const s = H - 8 + Math.floor(turn * 16) / 2 + 0.5, f = y + Math.floor(s); if (s > Math.floor(s)) w.set(x + i, f, z + k, slab); else w.set(x + i, f - 1, z + k, step); }
  }
  w.box(x + 4, y, z, x + 5, y + 2, z + 1, 0);
  for (const j of [7, 15]) for (const [i, k] of [[-5, 0], [0, -5], [0, 5]]) w.box(x + i, y + j, z + k, x + i, y + j + 1, z + k, b('window-warm'));
  for (let i = 0; i < 32; i++) { const a = i / 32 * Math.PI * 2; w.set(Math.round(x + Math.cos(a) * 6), y + H, Math.round(z + Math.sin(a) * 6), rail); }
  for (const [i, k] of [[3, 3], [-3, 3], [3, -3], [-3, -3]]) w.box(x + i, y + H, z + k, x + i, y + H + 4, z + k, b('steel-dark'));
  w.cylinder(x, y + H, z, 0.4, 2, b('steel-dark'));
  w.cylinder(x, y + H + 2, z, 1.2, 2, b('lamp-sodium'));
  w.cylinder(x, y + H + 5, z, 4.6, 1, b('copper-old'));
  w.sphere(x, y + H + 5, z, 3.4, b('copper-old'), { half: true });
  w.box(x, y + H + 9, z, x, y + H + 11, z, rail);
  w.prop('core:notice-board', x + 7.5, c.feet(x + 7.5, z - 3), z - 3, { yaw: Math.PI / 2, data: { title: 'THE LIGHT', text: 'The door is open. Forty-eight half steps, and the evening is yours.' } });
  // the jetty: from the first dry sand below the tower out over the water
  const jz = z + 12, deck = b('deck', SHAPE.SLAB);
  let jx = x;
  while (jx > 30 && c.at(jx, jz) >= SEA + 0.4) jx--;
  for (let i = jx + 3; i > jx - 24; i--) {
    for (let k = -1; k <= 1; k++) { w.box(i, SEA, jz + k, i, SEA + 3, jz + k, 0); w.set(i, SEA, jz + k, deck); }
    if ((jx - i) % 5 === 4) for (const k of [-1, 1]) for (let j = SEA - 1; j >= Math.floor(c.at(i, jz + k)); j--) w.set(i, j, jz + k, b('log-oak', SHAPE.POST));
  }
  w.prop('core:lamp-low', jx - 21.5, SEA + 0.5, jz - 0.8); w.prop('core:lamp-low', jx - 2.5, SEA + 0.5, jz + 1.7);
  w.prop('core:bench', jx - 20, SEA + 0.5, jz + 1, { yaw: Math.PI });
  w.mark('jetty', jx - 20, SEA, jz);
  c.claim(jx, jz, 6);
}

function stoneRing(c, { x, y, z }) {
  const { w, b } = c, stone = b('granite'), moss = b('cobble-moss'), R = 9.5, N = 9, tops = [];
  for (let i = 0; i < N; i++) {
    const a = i / N * Math.PI * 2 + 0.2, px = x + Math.cos(a) * R, pz = z + Math.sin(a) * R, tall = 5 + (i * 5 % 3), lying = i === 4;
    if (lying) { w.line([px - 2, y, pz], [px + 2, y, pz + 1.5], 0.7, moss); tops.push(null); continue; }
    for (let j = -1; j < tall; j++) for (let s = -1; s <= 1; s++) w.set(px - Math.sin(a) * s * (j > tall - 2 ? 0.6 : 1), y + j, pz + Math.cos(a) * s * (j > tall - 2 ? 0.6 : 1), grain(i, j + s * 9, 1) < 0.25 ? moss : stone);
    tops.push([px, y + tall, pz]);
  }
  for (const i of [0, 5]) if (tops[i] && tops[i + 1]) { const [p, q] = [tops[i], tops[i + 1]], h = Math.max(p[1], q[1]); for (const t of [p, q]) for (let j = t[1]; j < h; j++) w.box(t[0] - 0.5, j, t[2] - 0.5, t[0] + 0.5, j, t[2] + 0.5, stone); w.line([p[0], h, p[2]], [q[0], h, q[2]], 0.5, stone); }
  w.cylinder(x, y - 1, z, 3, 1, b('flagstone'));
  for (const [i, k, j] of [[0, 0, 4], [1, 0, 2], [0, 1, 1], [-1, 0, 1], [0, -1, 2]]) w.box(x + i, y, z + k, x + i, y + j - 1, z + k, b(i || k ? 'crystal-violet' : 'crystal-teal'));
}

/** One tree that is older than the country, with lanterns in it. */
function lanternTree(c, { x, y, z }) {
  const { w, b } = c, r = w.rng.fork('tree'), trunk = b('log-oak'), H = 30;
  w.cylinder(x, y - 1, z, 2.6, 15, trunk); w.cylinder(x, y + 14, z, 1.8, 9, trunk);
  for (let i = 0; i < 7; i++) { const a = i / 7 * Math.PI * 2; w.line([x + Math.cos(a) * 2, y + 2.5, z + Math.sin(a) * 2], [x + Math.cos(a) * 6, y - 1, z + Math.sin(a) * 6], 0.8, trunk); }
  const crowns = [[x, y + H, z, 9]];
  for (let i = 0; i < 8; i++) {
    const a = i / 8 * Math.PI * 2 + r.range(-0.25, 0.25), d = r.range(9, 13), top = y + r.range(18, 27);
    w.line([x, y + 11 + i % 3 * 2, z], [x + Math.cos(a) * d, top, z + Math.sin(a) * d], 0.8, trunk);
    crowns.push([x + Math.cos(a) * d, top + 1, z + Math.sin(a) * d, r.range(5.2, 7)]);
  }
  for (const [px, py, pz, rad] of crowns) crown(w, px, py, pz, rad, [b('leaves'), b('leaves-gold')]);
  crowns.slice(1).forEach(([px, py, pz], i) => {
    let j = Math.floor(py);
    while (j > y + 6 && w.get(px, j, pz)) j--;
    const down = 2 + i % 3;
    w.box(px, j - down + 1, pz, px, j, pz, b('log-oak', SHAPE.POST));
    w.set(px, j - down, pz, b('lamp-paper'));
  });
  for (const a of [0.8, 2.4]) w.prop('core:bench', x + Math.cos(a) * 7.4, c.feet(x + Math.cos(a) * 7.4, z + Math.sin(a) * 7.4), z + Math.sin(a) * 7.4, { yaw: Math.PI / 2 - a });
}
/** A ragged, flattened ball of leaves in two colours. */
function crown(w, x, y, z, rad, [one, two]) {
  for (let j = -Math.ceil(rad * 0.7); j <= rad * 0.7; j++) for (let k = -Math.ceil(rad); k <= rad; k++) for (let i = -Math.ceil(rad); i <= rad; i++) {
    const d = Math.hypot(i, j / 0.68, k) / rad, px = Math.floor(x + i), py = Math.floor(y + j), pz = Math.floor(z + k);
    if (d > 1 || (d < 0.72 && j < 0) || (d > 0.8 && grain(px + py * 31, pz, 7) < 0.4)) continue;
    if (w.get(px, py, pz) === 0) w.set(px, py, pz, grain(px >> 1, (pz >> 1) + py * 17, 2) < 0.2 ? two : one);
  }
}

/** Somebody has lost a very large coin in the sand. It leans back a little and looks at the trail: a thick rim, a sunken field, a star. */
function coin(c, { x, y, z }) {
  const { w, b } = c, gold = b('gold'), brass = b('brass'), R = 11;
  for (let j = -9; j <= R; j++) for (let k = -R; k <= R; k++) {
    const far = Math.hypot(j, k), lean = Math.floor((j + 9) / 5), rim = far > R - 1.8, star = Math.sqrt(Math.abs(j)) + Math.sqrt(Math.abs(k)) < 2.75;
    if (far > R + 0.35) continue;
    if (rim || star) w.box(x + lean - 1, y + 5 + j, z + k, x + lean + 1, y + 5 + j, z + k, gold); else w.set(x + lean, y + 5 + j, z + k, brass);
  }
}

function observatory(c, { x, y, z }) {
  const { w, b } = c, wall = b('stone-brick'), dome = b('copper-old'), brass = b('brass');
  w.cylinder(x, y - 3, z, 7.6, 3, b('stone-brick-dark'));
  w.cylinder(x, y, z, 6, 5, wall, { hollow: 1 });
  w.cylinder(x, y, z, 5, 11, 0);
  w.sphere(x, y + 4, z, 6.2, dome, { hollow: 1, half: true });
  w.cylinder(x, y - 1, z, 5, 1, b('plank-walnut'));
  for (let i = 0; i < 9; i++) w.box(x - i, y + 5, z - 1, x - i, y + 11, z + 1, 0);           // the slit looks to the evening
  w.line([x + 2, y + 2, z], [x - 6, y + 9, z], 0.8, brass);
  w.box(x, y, z, x, y + 3, z, b('steel-dark'));
  w.box(x + 5, y, z, x + 7, y + 2, z + 1, 0);
  for (const [i, k] of [[0, 6], [0, -6], [-6, 0], [4, 4], [4, -4]]) w.box(x + i, y + 1, z + k, x + i, y + 2, z + k, b('window-warm'));
  for (const s of [-1, 1]) w.set(x + 4, y + 3, z + s * 3, b('lamp-warm'));
  w.prop('core:table', x + 0.5, y, z + 3.4); w.prop('core:chair', x + 1.7, y, z + 3.4, { yaw: -Math.PI / 2 });
  w.prop('core:telescope', x + 7, c.feet(x + 7, z + 4), z + 4.5, { yaw: Math.PI / 2 });
}

// ── what grows ────────────────────────────────────────────────────────────
/** Trees are made once as lists of cells and then only set down: [dx, dy, dz, cell, ...]. */
function treeKinds(c) {
  const { b } = c, r = c.w.rng.fork('kinds');
  const record = draw => { const seen = new Map(), key = (x, y, z) => `${x},${y},${z}`; draw({ get: (x, y, z) => seen.get(key(x, y, z))?.[3] ?? 0, set: (x, y, z, v) => seen.set(key(x, y, z), [x, y, z, v]) }); return [...seen.values()].flat(); };
  const round = (one, two, trunk) => record(t => {
    const tall = r.int(6, 10), rad = r.range(3, 4.3);
    crown(t, 0, tall + 1.5, 0, rad, [b(one), b(two)]);
    crown(t, r.range(-2, 2), tall - 0.5, r.range(-2, 2), rad * 0.75, [b(one), b(two)]);
    for (let y = -1; y < tall; y++) t.set(0, y, 0, b(trunk));
  });
  const pine = (leaf, snowy) => record(t => {
    const tall = r.int(10, 17), wide = tall * 0.24;
    for (let y = 3; y <= tall; y++) {
      const f = 1 - (y - 3) / (tall - 2), rad = wide * f * ((y - 3) % 3 === 0 ? 1.1 : (y - 3) % 3 === 1 ? 0.8 : 0.5) + 0.35, R = Math.ceil(rad);
      for (let k = -R; k <= R; k++) for (let i = -R; i <= R; i++) if (Math.hypot(i, k) <= rad) { t.set(i, y, k, b(leaf)); if (snowy && (y - 3) % 3 === 0 && Math.hypot(i, k) > rad * 0.45) t.set(i, y + 1, k, b('snow', SHAPE.PLATE)); }
    }
    for (let y = -1; y < tall - 1; y++) t.set(0, y, 0, b('log-pine'));
    t.set(0, tall + 1, 0, b(snowy ? 'snow' : leaf, SHAPE.POST));
  });
  const cactus = () => record(t => { const tall = r.int(3, 6), side = r.pick([[1, 0], [0, 1]]); for (let y = 0; y < tall; y++) t.set(0, y, 0, b('cactus')); for (const s of [-1, 1]) if (tall > 3) { const at = r.int(1, tall - 3); t.set(side[0] * s, at, side[1] * s, b('cactus')); t.set(side[0] * s, at + 1, side[1] * s, b('cactus')); } });
  const many = (n, make) => Array.from({ length: n }, make);
  return {
    [LAND.forest]: [...many(3, () => round('leaves', 'leaves-spring', 'log-oak')), round('leaves-gold', 'leaves', 'log-birch'), round('leaves-red', 'leaves-gold', 'log-oak'), pine('leaves-pine', false)],
    [LAND.meadow]: [round('leaves', 'leaves-spring', 'log-oak'), round('leaves-spring', 'leaves', 'log-birch'), round('leaves-blossom', 'leaves-white', 'log-cherry')],
    [LAND.moor]: [pine('leaves-pine', false), pine('leaves-pine', false)],
    [LAND.snow]: many(4, () => pine('leaves-pine', true)),
    [LAND.desert]: many(4, cactus),
  };
}
const THICK = { [LAND.forest]: 0.62, [LAND.meadow]: 0.07, [LAND.moor]: 0.035, [LAND.snow]: 0.4, [LAND.desert]: 0.1 };
const FLOWERS = ['#ff4f7b', '#ffd27a', '#f5ecdd', '#6aa8ff'];

function grow(c) {
  const { w, sx, sz } = c, kinds = treeKinds(c), r = w.rng.fork('green'), { spawn } = c.places, eye = spawn.y + 1.6, GAP = 7;
  for (let gz = 1; gz < sz / GAP - 1; gz++) for (let gx = 1; gx < sx / GAP - 1; gx++) {
    const x = Math.floor(gx * GAP + r.range(0, GAP - 2)), z = Math.floor(gz * GAP + r.range(0, GAP - 2)), o = x + z * sx, land = c.land[o], h = c.h[o], luck = r(), grove = c.n.fbm2(x / 44 + 11, z / 44, 2), slope = c.slope(x, z), turn = r.range(0, 6.28), size = r.range(0.7, 1.3), pick = r();
    if (c.wet[o] || c.busy[o] || c.river[o] < 2.5 || slope > 1.15 || h > 112) continue;
    const y = c.feet(x, z), dense = THICK[land] ? THICK[land] * (1 + grove * 2.2) - Math.max(0, h - 78) * 0.012 : 0;
    if (luck < dense) {
      const list = kinds[land], tree = list[Math.floor(pick * list.length)];
      // whoever arrives sees the country and not the next tree
      const dx = x - spawn.x, dz = z - spawn.z, d = Math.hypot(dx, dz), ahead = (-dx * Math.sin(TOWARDS) - dz * Math.cos(TOWARDS)) / (d || 1);
      if (d < 14 || (ahead > (d < 90 ? 0.5 : 0.8) && d < 190 && y + 15 > eye - d * 0.2)) continue;
      const base = Math.floor(y);
      if (c.h[o] - base >= 0.5) w.set(x, base, z, 0);
      for (let i = 0; i < tree.length; i += 4) { const px = x + tree[i], py = base + tree[i + 1], pz = z + tree[i + 2]; if (tree[i + 1] < 1 && (tree[i] || tree[i + 2]) || w.get(px, py, pz)) { if (tree[i] || tree[i + 2] || tree[i + 1] > 0) continue; } w.set(px, py, pz, tree[i + 3]); }
      continue;
    }
    const px = x + 0.5, pz = z + 0.5;
    if (luck > 0.955) w.prop('core:rock', px, y - 0.15, pz, { yaw: turn, scale: size * 1.3, data: { color: land === LAND.desert ? '#a5603f' : land === LAND.snow ? '#5c6374' : '#85807c' } });
    else if (luck > 0.86 && land !== LAND.desert && land !== LAND.shore && land !== LAND.snow) w.prop(pick < 0.55 ? 'core:bush-flower' : 'core:bush', px, y, pz, { yaw: turn, scale: size * 0.8, data: pick < 0.55 ? { color: FLOWERS[Math.floor(pick * 7)] } : undefined });
    else if (luck > 0.83 && land === LAND.meadow && Math.hypot(x - spawn.x, z - spawn.z) > 30) w.prop(pick < 0.4 ? 'core:tree-cherry' : pick < 0.7 ? 'core:tree-birch' : 'core:tree-plane', px, y, pz, { yaw: turn, scale: size });
  }
}
