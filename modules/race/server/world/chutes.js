// The land of The Chutes: everything outside of the yard. Runs in the generator thread: pure and deterministic. Owner: W14.2.
//
// A walled basin under the city. In its walls end the chutes that come from the other worlds: round mouths with a lamp deep inside, and under each a heap of what fell out. In the
// middle stands the winding tower, from whose top the Mile unrolls, and columns carry the road all the way down (shared/defs/tracks.js, supports()).
import { SHAPE } from '../../../../shared/cells.js';
import { G, YARD } from '../../shared/site.js';
import { MOUTHS, houseTracks, supports } from '../../shared/defs/tracks.js';

/** Raise it after every change here, or old worlds keep the old land. */
export const VERSION = 6;
export const ENV = { time: 19.1, fogDensity: 0.0016, stars: 0.9, clouds: 0.45 };

const DEEP = 12;                             // metres from the edge of the world to the inner face of the wall

export function chutes(w) {
  const b = (id, shape = 0, rot = 0) => w.block(`core:${id}`, shape, rot), { road, tracks } = houseTracks();
  ground(w, b);
  wall(w, b);
  for (const m of MOUTHS) mouth(w, b, m);
  tower(w, b, tracks.get('mile').ribbon);
  columns(w, b);
  things(w, b, road);
}

// ── ground ──────────────────────────────────────────────────────────────────
function ground(w, b) {
  const [sx, , sz] = w.size, base = b('asphalt'), old = b('asphalt-old'), stone = b('paving-dark'), grit = b('gravel');
  w.box(0, 0, 0, sx - 1, G - 2, sz - 1, b('basalt'));
  // large worn fields, so that the plain does not look like a carpet
  for (let z = 0; z < sz; z++) for (let x = 0; x < sx; x++) {
    const n = w.noise.noise2(x * 0.02, z * 0.02), slab = (Math.floor(x / 8) * 7 + Math.floor(z / 8) * 13) % 11;
    w.set(x, G - 1, z, n > 0.42 ? grit : n < -0.4 ? stone : slab < 2 ? old : base);
  }
}

// ── the wall around it ──────────────────────────────────────────────────────
function wall(w, b) {
  const [sx, , sz] = w.size, brick = b('brick-soot'), ink = b('brick-ink'), band = b('concrete-dark'), pier = b('brick-brown'), cap = b('kerb'), dark = b('window-dark'), warm = b('window-warm'), cool = b('window-cool');
  const put = (side, a0, a1, d0, d1, y0, y1, c) => {                                 // a: along the wall, d: metres from the edge of the world
    if (side === 'N') w.box(a0, y0, d0, a1, y1, d1, c); else if (side === 'S') w.box(a0, y0, sz - 1 - d1, a1, y1, sz - 1 - d0, c);
    else if (side === 'W') w.box(d0, y0, a0, d1, y1, a1, c); else w.box(sx - 1 - d1, y0, a0, sx - 1 - d0, y1, a1, c);
  };
  for (const side of ['N', 'W', 'E', 'S']) {
    const random = w.rng.fork(`wall-${side}`), high = side === 'S' ? 40 : 62;
    put(side, 0, sx - 1, 0, DEEP - 1, G, high, brick);
    for (let y = 26; y < high; y += 14) put(side, 0, sx - 1, DEEP - 1, DEEP - 1, y, y, band);
    put(side, 0, sx - 1, 0, DEEP, high + 1, high + 1, cap);
    for (let a = 14; a < sx - 8; a += 26) { put(side, a, a + 3, DEEP, DEEP + 1, G, high - 6, pier); put(side, a, a + 3, DEEP, DEEP, high - 5, high, pier); put(side, a + 1, a + 2, DEEP + 2, DEEP + 2, G + 5, G + 5, b('lamp-sodium')); }
    // the backs of the houses up in the city, dark, with a few people at home
    for (let a = 2; a < sx - 12;) {
      const wide = random.int(12, 26), top = high + random.int(8, side === 'N' ? 52 : 36), deep = random.int(6, DEEP - 2), c = random.pick([brick, ink, b('brick-soot'), b('concrete-dark')]);
      if (random() < 0.82) {
        put(side, a, a + wide, 0, deep, high + 2, top, c);
        for (let y = high + 5; y < top - 3; y += 5) for (let k = a + 2; k < a + wide - 1; k += 3) put(side, k, k, deep, deep, y, y + 1, random() < 0.26 ? (random() < 0.8 ? warm : cool) : dark);
        if (random() < 0.4) { const k = a + random.int(3, wide - 4); put(side, k, k + 1, 2, 3, top + 1, top + random.int(4, 10), pier); }
      }
      a += wide + random.int(1, 5);
    }
  }
}

// ── the mouths ──────────────────────────────────────────────────────────────
function mouth(w, b, { side, at, y, r, lamp }) {
  const [sx, , sz] = w.size, axis = side === 'N' || side === 'S' ? 'z' : 'x', far = side === 'E' ? sx : sz;
  const tube = (radius, from, to, c, opts = {}) => {                                 // from, to: metres from the edge of the world
    const d = side === 'E' || side === 'S' ? far - to : from, centre = axis === 'z' ? [at, y, d] : [d, y, at];
    w.cylinder(...centre, radius, to - from, c, { ...opts, axis });
  };
  tube(r + 2, DEEP - 1, DEEP + 3, b('concrete-dark'));
  tube(r + 1, DEEP + 3, DEEP + 4, b('brass'));
  tube(r, 3, DEEP + 4, 0);
  tube(r, 2, 3, b(lamp));
  tube(r, 6, 7, b('steel-dark'), { hollow: 1 }); tube(r, 9, 10, b('steel-dark'), { hollow: 1 });
  // what fell out of it over the years
  const out = DEEP + 11, [cx, cz] = side === 'N' ? [at, out] : side === 'S' ? [at, sz - out] : side === 'W' ? [out, at] : [sx - out, at], gold = b('gold'), brass = b('brass'), old = b('copper');
  const wide = r + 4;
  for (let z = -wide; z <= wide; z++) for (let x = -wide; x <= wide; x++) {
    const h = Math.round((1 - Math.hypot(x, z) / wide) * (r + 1) + w.rng() * 1.6 - 0.6);
    for (let i = 0; i < h; i++) w.set(cx + x, G + i, cz + z, w.rng.pick([gold, brass, gold, old]));
  }
}

// ── the winding tower ───────────────────────────────────────────────────────
const GATE = { low: 49, high: 60, aside: 11 };  // where the service chute goes through the tower: heights that stay free, and metres its leg stands farther west

function tower(w, b, ribbon) {
  const p = ribbon.point(0), x = Math.round(p.x), top = Math.round(p.y) - 3, z0 = 26, z1 = 80, half = 13, steel = b('steel-dark'), rust = b('rust'), deck = b('tread'), bulb = b('bulbs'), through = ribbon.point(860).y;
  // The service chute runs through the south-west corner. There the leg steps aside: up to GATE.low it stands beside the road, a beam carries what comes from above.
  for (const sx of [-1, 1]) for (const z of [z0, z1 - 3]) {
    const a = sx < 0 ? x - half : x + half - 3;
    if (sx < 0 && z > z0) {
      const out = a - GATE.aside;
      w.box(out - 1, G, z - 1, out + 4, G + 3, z + 4, b('concrete-dark'));
      w.box(out, G, z, out + 3, GATE.high + 2, z + 3, steel);
      w.box(out, GATE.high, z, a + 3, GATE.high + 2, z + 3, steel);
      w.box(a, GATE.high, z, a + 3, top, z + 3, steel);
      w.box(out + 1, GATE.high, z + 3, a + 3, GATE.high, z + 3, bulb);
      continue;
    }
    w.box(a - 1, G, z - 1, a + 4, G + 3, z + 4, b('concrete-dark'));
    w.box(a, G, z, a + 3, top, z + 3, steel);
  }
  // girders every sixteen metres; the two sides the road goes through stay open where it does
  for (let y = G + 12; y < top; y += 16) {
    for (const z of [z0 + 1, z1 - 2]) w.box(z > z0 + 1 && y > GATE.low && y < GATE.high ? x - 5 : x - half, y, z, x + half, y + 1, z, rust);
    if (Math.abs(y - through) > 13) for (const a of [x - half + 1, x + half - 1]) w.box(a, y, z0, a, y + 1, z1, rust);
    if (y + 16 < top) {
      w.line([x - half + 1, y + 1, z0 + 1], [x + half - 1, y + 16, z0 + 1], 0, steel); w.line([x + half - 1, y + 1, z0 + 1], [x - half + 1, y + 16, z0 + 1], 0, steel);
      if (Math.abs(y + 8 - through) > 18) for (const a of [x - half + 1, x + half - 1]) { w.line([a, y + 1, z0 + 2], [a, y + 16, z1 - 2], 0, steel); w.line([a, y + 1, z1 - 2], [a, y + 16, z0 + 2], 0, steel); }
    }
  }
  // the deck on top, with a rail of bulbs, and the cheeks that hold the roll
  w.box(x - half - 2, top, z0 - 2, x + half + 2, top, z1 + 2, deck);
  for (const [ax, az, bx, bz] of [[x - half - 2, z0 - 2, x + half + 2, z0 - 2], [x - half - 2, z0 - 2, x - half - 2, z1 + 2], [x + half + 2, z0 - 2, x + half + 2, z1 + 2]]) w.box(ax, top + 1, az, bx, top + 1, bz, b('hazard'));
  for (let z = z0; z <= z1; z += 6) for (const a of [x - half - 2, x + half + 2]) { w.box(a, top + 2, z, a, top + 3, z, steel); w.set(a, top + 4, z, b('lamp-sodium')); }
  for (const a of [x - 10, x + 9]) for (let i = 0; i < 16; i++) w.box(a, top + 1 + i, z0 + 22 + Math.floor(i / 2), a + 1, top + 1 + i, z0 + 46 - Math.floor(i / 2), b('enamel-ink'));
  // MILE, from the ground to the deck, for everybody down in the yard
  const face = z1 + 1, wide = 11, low = top - 101;
  w.box(x - wide, low, face, x + wide, top - 2, face, b('enamel-soot'));
  w.box(x - wide - 1, low - 1, face, x - wide - 1, top - 1, face + 1, bulb); w.box(x + wide + 1, low - 1, face, x + wide + 1, top - 1, face + 1, bulb);
  w.box(x - wide - 1, low - 1, face, x + wide + 1, low - 1, face + 1, bulb); w.box(x - wide - 1, top - 1, face, x + wide + 1, top - 1, face + 1, bulb);
  // the chute goes through the edge of the board as well: a corner is cut out of it, with bulbs around, beside the L
  w.box(x - wide - 1, GATE.low, face, x - 8, GATE.high, face + 1, 0);
  for (const y of [GATE.low - 1, GATE.high + 1]) w.box(x - wide - 1, y, face, x - 8, y, face + 1, bulb);
  [...'MILE'].forEach((ch, i) => {
    const { width } = w.text(ch, x, 137, z0, 0, { scale: 3 });                       // measured with air, high over the tower
    w.text(ch, x - Math.floor(width / 2), low + 3 + (3 - i) * 25, face + 1, b('neon-ember'), { scale: 3 });
  });
}

// ── columns ─────────────────────────────────────────────────────────────────
function columns(w, b) {
  const steel = b('steel-dark'), foot = b('concrete-dark'), ring = b('neon-amber'), sleeve = b('rust');
  for (const { x, z, top, u } of supports()) {
    const from = w.top(x, z) > top ? G : Math.max(G, w.top(x, z));
    if (from >= top) continue;
    w.box(x - 2, G, z - 2, x + 1, G + 1, z + 1, foot);
    w.box(x - 1, from, z - 1, x, top - (u ? 0 : 1), z, steel);
    for (let y = G + 14; y < top - 4; y += 14) w.box(x - 1, y, z - 1, x, y, z, sleeve);
    if (top - G > 10) w.box(x - 1, G + 5, z - 1, x, G + 5, z, ring);
  }
}

// ── what lies about ─────────────────────────────────────────────────────────
function things(w, b, road) {
  const random = w.rng.fork('things'), paper = b('paint-paper'), core = b('cloth-ember'), gold = b('gold'), brass = b('brass'), dark = b('enamel-soot'), lit = b('window-warm');
  /** Is there room for something r metres wide, away from every road that is lower than `high`, from the yard, the tower and the wall? */
  const room = (x, z, r, high = 14) => {
    if (x < 34 + r || z < 34 + r || x > 478 - r || z > 478 - r) return false;
    if (x > YARD.x0 - r - 5 && x < YARD.x1 + r + 5 && z > YARD.z0 - r - 5) return false;
    if (z > 322 && x > 100 && x < 410) return false;                                  // nothing between the yard and what people came to see
    for (const c of road.ribbons) for (let i = 0; i < c.count; i += 3) if (c.py[i] < G + high && Math.hypot(c.px[i] - x, c.pz[i] - z) < c.half[i] + r + 2.5) return false;
    for (const s of supports()) if (Math.hypot(s.x - x, s.z - z) < r + 4) return false;
    return !(Math.abs(x - 249) < 20 + r && z < 88 + r);
  };
  const find = (r, high) => { for (let i = 0; i < 60; i++) { const x = random.int(36, 476), z = random.int(36, 476); if (room(x, z, r, high)) return [x, z]; } return null; };

  // Rolls of tickets as tall as houses, some on their side and half unwound.
  for (let i = 0; i < 11; i++) {
    const r = random.int(5, 9), at = find(r + 3, r * 2 + 4);
    if (!at) continue;
    const [x, z] = at;
    if (random() < 0.5) { const h = random.int(5, 8); w.cylinder(x, G, z, r, h, paper); w.cylinder(x, G, z, r * 0.4, h, core); w.cylinder(x, G + h - 1, z, r * 0.25, 1, dark); w.cylinder(x, G + 2, z, r, 1, b('paint-apricot')); }
    else {
      const long = random.int(5, 7);
      w.cylinder(x, G + r, z - Math.floor(long / 2), r, long, paper, { axis: 'z' }); w.cylinder(x, G + r, z - Math.floor(long / 2), r * 0.4, long, core, { axis: 'z' }); w.cylinder(x, G + r, z - Math.floor(long / 2), r * 0.22, long, 0, { axis: 'z' });
      if (room(x + r + 7, z, 6, 4)) w.box(x, G, z - Math.floor(long / 2), x + r + 11, G, z - Math.floor(long / 2) + long - 1, w.block('core:paint-paper', SHAPE.SLAB));
    }
  }
  // Coins of kings and giants: lying, leaning, stuck in the ground.
  for (let i = 0; i < 26; i++) {
    const r = random.int(3, 7), at = find(r + 1, r * 2 + 2);
    if (!at) continue;
    const [x, z] = at, axis = random.pick(['y', 'x', 'z']);
    if (axis === 'y') { const n = random.int(1, 4); for (let k = 0; k < n; k++) { const dx = random.int(-1, 1), dz = random.int(-1, 1); w.cylinder(x + dx, G + k * 2, z + dz, r, 2, k % 2 ? brass : gold); w.cylinder(x + dx, G + k * 2 + 1, z + dz, r - 1.5, 1, k % 2 ? gold : brass); } }
    else { w.cylinder(x, G + r - 2, z, r, 2, gold, { axis }); w.cylinder(x, G + r - 2, z, r - 1.6, 2, brass, { axis }); const q = Math.max(1, Math.round(r * 0.28)); if (axis === 'z') w.box(x - q, G + r - 2 - q, z, x + q, G + r - 2 + q, z + 1, lit); else w.box(x, G + r - 2 - q, z - q, x + 1, G + r - 2 + q, z + q, lit); }
  }
  // Sheds of those who count it all.
  for (let i = 0; i < 9; i++) {
    const at = find(9, 12);
    if (!at) continue;
    const [x, z] = at, wide = random.int(5, 8), deep = random.int(4, 6), high = random.int(5, 8), skin = b(random.pick(['corrugated-rust', 'corrugated-teal', 'corrugated-red', 'brick-red']));
    w.hollow(x - wide, G, z - deep, x + wide, G + high, z + deep, skin, 0);
    w.box(x - wide - 1, G + high + 1, z - deep - 1, x + wide + 1, G + high + 1, z + deep + 1, w.block('core:roof-slate', SHAPE.SLAB));
    for (let k = -wide + 2; k < wide - 1; k += 3) { w.box(x + k, G + 2, z + deep, x + k + 1, G + 3, z + deep, lit); w.box(x + k, G + 2, z - deep, x + k + 1, G + 3, z - deep, lit); }
    w.box(x - 1, G, z + deep, x, G + 2, z + deep, b('plate-ash'));
    w.set(x + wide + 1, G + high - 1, z + deep, b('lamp-warm'));
  }
  // Lamps along Small Change, just outside of its walls.
  const change = houseTracks().tracks.get('change').ribbon, p = {}, f = {};
  for (let s = 30; s < change.length; s += 34) {
    change.at(s, f);
    const side = Math.floor(s / 34) % 2 ? 1 : -1;
    change.point(s, side * (f.half + 2.2), 0, p);
    const x = Math.floor(p.x), z = Math.floor(p.z);
    if (z > 322 && z < 350 || z > YARD.z0 - 2) continue;
    if (road.ribbons.some(r => { for (let i = 0; i < r.count; i += 2) if (r.py[i] < G + 9 && Math.hypot(r.px[i] - x, r.pz[i] - z) < r.half[i] + 1.4) return true; return false; })) continue;
    w.prop('core:lamp-street', x + 0.5, G, z + 0.5, { yaw: Math.atan2(-side * f.rx, -side * f.rz) });
  }
}
