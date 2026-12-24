// The ring street, the two squares in front of the terrace and the avenues: narrow houses shoulder to shoulder, each with its own width, height,
// material, shop, front and roof. Every few steps one of them is a whole arcade cabinet (cabinets.js).
//
// What others may rely on: every house is in plan.houses with the true y of its roof slab as `top`; the roof is flat, and from the third row
// behind the front to the sixth nothing stands on it. No ledge, oriel or balcony comes lower than G + 7.
import { cabinetHouse } from './cabinets.js';
import { Frame, SHAPE, windowOf } from './frame.js';
import { FRONT, G } from './ground.js';
import { SHOPS, houseDoor, shopFront } from './shops.js';

export const VERSION = 3;                               // raise it after every change of this file: the city is built anew when the sum changes

const STYLES = [
  { wall: 'brick-red', trim: 'limestone', cornice: 'brass' }, { wall: 'brick-soot', trim: 'brick-ochre', cornice: 'copper-old' }, { wall: 'brick-teal', trim: 'limestone', cornice: 'brass' },
  { wall: 'plaster-ochre', trim: 'plank-white', cornice: 'kerb' }, { wall: 'brick-ink', trim: 'chrome', cornice: 'chrome' }, { wall: 'plaster-dusk', trim: 'brick-rose', cornice: 'brass' },
  { wall: 'brick-cream', trim: 'brick-teal', cornice: 'copper-old' }, { wall: 'brick-brown', trim: 'limestone', cornice: 'kerb' }, { wall: 'plaster-rose', trim: 'plank-white', cornice: 'brass' },
  { wall: 'brick-rose', trim: 'brick-ink', cornice: 'chrome' }, { wall: 'concrete-warm', trim: 'tile-teal', cornice: 'kerb' },
];
const TALL_SIGNS = [['HOTEL', 'neon-rose'], ['RADIO', 'neon-teal'], ['CINEMA', 'neon-bulb'], ['DINER', 'neon-ember'], ['BOWL', 'neon-sky'], ['PLAY', 'neon-rose']];
const LANE = 13;                                        // distance of the houses on an avenue from its axis
const LEDGE = G + 7;                                    // nothing sticks out of a front below this row: there hang the names of the shops

// ── roofs ────────────────────────────────────────────────────────────────

function roof(f, random, width, depth, top, style, n) {
  const wall = f.cell(style.wall), cap = f.cell(style.cornice, SHAPE.SLAB), last = width - 1;
  f.box(0, top, 0, last, top, depth - 1, f.cell('concrete-dark'));
  f.box(0, top + 1, 0, last, top + 1, 0, wall);
  f.box(0, top + 1, 0, 0, top + 1, depth - 1, wall); f.box(last, top + 1, 0, last, top + 1, depth - 1, wall);
  f.box(0, top, -1, last, top, -1, f.cell(style.cornice, SHAPE.SLAB, 0, true));
  const crest = n % 4;
  if (crest === 1 && width >= 9) {                                        // a stepped gable with a lit round window
    const mid = last / 2;
    for (let u = 0; u <= last; u++) { const k = Math.max(0, 5 - Math.floor(Math.abs(u - mid) / 1.5)); f.box(u, top + 1, 0, u, top + 1 + k, 0, wall); f.set(u, top + 2 + k, 0, cap); }
    for (const u of new Set([Math.floor(mid), Math.ceil(mid)])) f.box(u, top + 3, 0, u, top + 4, 0, f.cell('window-warm'));
  } else if (crest === 2) {                                               // battlements of bulbs and stone
    f.box(0, top + 2, 0, last, top + 2, 0, cap);
    for (let u = 0; u <= last; u += 3) { f.set(u, top + 2, 0, f.cell(style.trim)); f.set(u, top + 3, 0, u % 2 ? cap : f.cell('lamp-warm', SHAPE.SLAB)); }
  } else f.box(0, top + 2, 0, last, top + 2, 0, cap);
  const pick = random();
  if (pick < 0.34) {                                                      // water tank on legs
    const u = random.int(3, width - 4), v = depth - 3, [x, z] = f.at(u, v);
    for (const [i, k] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) f.box(u + i, top + 1, v + k, u + i, top + 3, v + k, f.cell('iron', SHAPE.POST));
    f.w.cylinder(x, top + 4, z, 1.9, 3, f.cell('plank-walnut'));
    f.w.cylinder(x, top + 7, z, 1.3, 1, f.cell('copper-old', SHAPE.SLAB));
  } else if (pick < 0.6) {
    f.box(2, top + 1, depth - 4, 4, top + 2, depth - 2, f.cell('vent')); f.box(6, top + 1, depth - 3, 7, top + 1, depth - 2, f.cell('corrugated'));
    f.box(width - 3, top + 1, depth - 3, width - 3, top + 6, depth - 3, f.cell('iron', SHAPE.POST));
  } else {                                                                // somebody lives up there: a room set far back
    const v = Math.max(7, depth - 6), u1 = width - 2, u0 = Math.max(1, width - 7);
    f.box(u0, top + 1, v, u1, top + 3, depth - 1, wall); f.box(u0, top + 4, v, u1, top + 4, depth - 1, cap);
    f.box(u0 + 1, top + 2, v, u0 + 2, top + 2, v, f.cell('window-warm')); f.box(u1 - 1, top + 1, v, u1 - 1, top + 2, v, f.cell('plank-teal'));
  }
}

// ── fronts, from G + 6 up ────────────────────────────────────────────────

/** A window that lies one block deep in the wall. */
const sunk = (f, u, y0, y1, random) => { f.box(u, y0, 0, u, y1, 0, 0); f.box(u, y0, 1, u, y1, 1, f.cell(windowOf(random()))); };

const FRONTS = {
  /** Single windows in deep reveals, a sill under each, a band under every floor. */
  sills(f, random, width, y, floors, style) {
    for (let i = 0; i < floors; i++) {
      const fy = y + i * 3;
      for (let u = 1; u < width - 1; u += 2) { sunk(f, u, fy + 1, fy + 2, random); if (fy >= LEDGE) f.set(u, fy, -1, f.cell(style.trim, SHAPE.SLAB, 0, true)); }
      if (i) f.box(0, fy, 0, width - 1, fy, 0, f.cell(style.trim));
    }
  },
  /** A workshop building: piers from the shop to the roof, wide panes between them. */
  piers(f, random, width, y, floors, style) {
    const step = width % 4 === 1 ? 4 : width % 3 === 1 ? 3 : 4, top = y + floors * 3;
    for (let i = 0; i < floors; i++) for (let u = 1; u < width - 1; u++) if (u % step) sunk(f, u, y + i * 3 + 1, y + i * 3 + 2, random);
    for (let u = 0; u < width; u += step) f.box(u, LEDGE, -1, u, top - 1, -1, f.cell(style.wall));
    if ((width - 1) % step) f.box(width - 1, LEDGE, -1, width - 1, top - 1, -1, f.cell(style.wall));
    f.box(0, LEDGE, -1, width - 1, LEDGE, -1, f.cell(style.trim, SHAPE.SLAB, 0, true));
  },
  /** Open arcades: on every floor a gallery two blocks deep behind columns, with a rail, doors and lamps. */
  arcades(f, random, width, y, floors, style) {
    const last = width - 1;
    for (let i = 0; i < floors; i++) {
      const fy = y + i * 3, solid = i === 0;
      if (solid) { for (let u = 1; u < last; u += 2) sunk(f, u, fy + 1, fy + 2, random); continue; }
      f.box(1, fy + 1, 0, last - 1, fy + 2, 1, 0);
      f.box(1, fy, 0, last - 1, fy, 1, f.cell(style.trim));
      for (let u = 1; u < last; u++) if (u % 3 !== 0) f.box(u, fy + 1, 2, u, fy + 2, 2, f.cell(u % 3 === 1 && random.chance(0.35) ? 'plank-teal' : windowOf(random())));
      f.box(1, fy + 1, 0, last - 1, fy + 1, 0, f.cell('grate-brass', SHAPE.PANEL, 2));
      for (let u = 4; u < last - 1; u += 4) f.box(u, fy + 1, 0, u, fy + 2, 0, f.cell(style.trim, SHAPE.POST));
      if (random.chance(0.8)) f.set(random.int(2, last - 2), fy + 2, 1, f.cell('lamp-paper', SHAPE.POST));
    }
  },
  /** Balconies one block deep, never two above each other, with something green or a lamp on them. */
  balconies(f, random, width, y, floors, style) {
    for (let i = 0; i < floors; i++) {
      const fy = y + i * 3;
      for (let u = 1; u < width - 1; u++) if (u % 3) sunk(f, u, fy + 1, fy + 2, random);
      if (i) f.box(0, fy, 0, width - 1, fy, 0, f.cell(style.trim));
      if (fy < LEDGE) continue;
      for (let u = 1 + (i % 2) * 3; u + 1 < width - 1; u += 6) {
        f.box(u, fy, -1, u + 1, fy, -1, f.cell(style.cornice, SHAPE.SLAB, 0, true)); f.box(u, fy, -2, u + 1, fy, -2, f.cell(style.cornice, SHAPE.SLAB, 0, true));
        f.box(u, fy + 1, -2, u + 1, fy + 1, -2, f.cell('grate', SHAPE.PANEL, 2));
        const r = random();
        if (r < 0.4) f.set(u + (r < 0.2 ? 0 : 1), fy + 1, -1, f.cell('leaves', SHAPE.POST)); else if (r < 0.6) f.set(u, fy + 1, -1, f.cell('lamp-paper', SHAPE.POST));
      }
    }
  },
  /** One or two oriels that climb the front from the second floor. */
  oriels(f, random, width, y, floors, style) {
    const spots = width > 11 ? [1, width - 5] : [(width >> 1) - 2], from = y + 3, h = Math.min(floors - 1, random.int(2, 5)) * 3 - 1;
    for (let i = 0; i < floors; i++) for (let u = 1; u < width - 1; u++) if (!spots.some(s => u >= s && u < s + 4 && i > 0 && i * 3 < h + 3) && u % 2) sunk(f, u, y + i * 3 + 1, y + i * 3 + 2, random);
    for (const u of spots) {
      f.box(u, from, -2, u + 3, from + h, -1, f.cell(style.trim));
      for (let i = 0; i < h; i += 3) { f.box(u + 1, from + i + 1, -2, u + 2, from + i + 2, -2, f.cell(windowOf(random() * 0.55))); for (const s of [u, u + 3]) f.box(s, from + i + 1, -1, s, from + i + 2, -1, f.cell(windowOf(random()))); }
      f.box(u, from + h + 1, -2, u + 3, from + h + 1, -1, f.cell(style.cornice, SHAPE.SLOPE, 2));
      f.box(u, from - 1, -1, u + 3, from - 1, -1, f.cell(style.cornice, SHAPE.SLOPE, 2, true));
    }
  },
};
const ORDER = ['sills', 'arcades', 'oriels', 'piers', 'balconies'];

/** Letters one below the other on a lit board that sticks out of the wall. */
function tallSign(f, u, top, [word, neon]) {
  const h = word.length * 8 + 1, y0 = top - h;
  if (y0 < LEDGE) return;
  f.box(u, y0, -2, u + 6, top - 1, 0, f.cell('paint-ink'));
  for (const s of [u, u + 6]) f.box(s, y0, -3, s, top - 1, -3, f.cell('bulbs-chase', SHAPE.POST));
  [...word].forEach((ch, i) => {
    const wide = f.text(ch, 0, -40, 0, 0).width;                           // drawn below the world, only to learn its width
    f.text(ch, u + ((7 - wide) >> 1), top - 8 * (i + 1), -3, f.cell(neon, SHAPE.PANEL, 0));
  });
  f.box(u, top, -2, u + 6, top, 0, f.cell('bulbs-chase'));
}

// ── painted walls ────────────────────────────────────────────────────────

// What a sign painter leaves on a bare side wall. Two paints, on brick that shows through at the edges.
const MURALS = [
  ['..aaaaa..', '.aaabaaa.', 'aaabbaaaa', 'aabbbaaaa', 'aaabbaaaa', 'aaabbaaaa', 'aaabbaaaa', '.abbbbaa.', '..aaaaa..'],
  ['..b...b..', '...b...b.', '..b...b..', '.........', 'aaaaaaa..', 'aaaaaaaaa', 'aaaaaaa.a', 'aaaaaaaaa', '.aaaaa...'],
  ['....a....', '...aaa...', '..aaaaa..', '.aaaaaaa.', 'aaaaaaaaa', '...bbb...', '...bbb...', '...bbb...', '...bbb...'],
  ['...aaa...', '.aaa.....', '.aa....b.', 'aaa......', 'aaa..b...', 'aaa......', '.aa......', '.aaa.....', '...aaa...'],
  ['.aa...aa.', 'aaaa.aaaa', 'aabaaabaa', 'aaaaaaaaa', 'aaaaaaaaa', '.aaaaaaa.', '..aaaaa..', '...aaa...', '....a....'],
];
const PAINTS = [['paint-bulb', 'paint-ink'], ['paint-apricot', 'paint-paper'], ['paint-teal', 'paint-bone'], ['paint-bone', 'paint-bulb'], ['paint-rose', 'paint-paper']];

/** Paints the side walls that stayed free once all houses stand. */
export function murals(w, plan) {
  let n = 0;
  for (const h of plan.houses) {
    if (h.cabinet || h.depth < 13) continue;
    const f = new Frame(w, h.x, h.z, h.dir);
    for (const [u, out] of [[0, -1], [h.width - 1, h.width]]) {
      const y0 = Math.max(G + 5, h.top - 12), v0 = (h.depth - 9) >> 1;
      if (y0 + 10 > h.top) continue;
      let open = true;
      for (let v = 1; v < h.depth && open; v += 2) for (let y = y0 - 1; y < h.top; y += 2) for (const far of [0, 3, 6]) if (f.get(out + Math.sign(out) * far, y, v)) { open = false; break; }
      if (!open) continue;
      const picture = MURALS[n % MURALS.length], [a, b] = PAINTS[n % PAINTS.length].map(id => f.cell(id)), plain = f.cell(h.wall);
      f.box(u, y0 - 1, 1, u, h.top - 1, h.depth - 2, plain);               // the windows in the way are bricked up
      picture.forEach((line, i) => [...line].forEach((ch, k) => { if (ch !== '.') f.set(u, y0 + 9 - i, out < 0 ? v0 + 8 - k : v0 + k, ch === 'a' ? a : b); }));
      f.set(u + Math.sign(out), y0 + 11, h.depth >> 1, f.cell('lamp-warm', SHAPE.SLAB, 0, true));
      n++;
    }
  }
  return n;
}

// ── a house, a street ────────────────────────────────────────────────────

function house(w, plan, streets, { x, z, dir, width, depth, state, cabinet }) {
  const n = state.n++, random = streets.fork(`house${n}`), f = new Frame(w, x, z, dir), open = n % 4 !== 3;      // every house has its own dice: a change in one of them moves no other
  const named = open && (!state.away || n % 3 === 0) ? SHOPS[state.shop++ % SHOPS.length] : null;
  const push = (top, more) => plan.houses.push({ x, z, dir, width, depth, top, shop: named?.[0] ?? null, away: state.away, ...more });
  if (cabinet) {
    const built = cabinetHouse(f, random, { width, depth, floors: random.pick([6, 6, 7]), plan, shop: named, away: state.away });
    if (built) { push(built.top, { cabinet: built.kind }); return; }
  }
  const style = STYLES[(n * 5 + random.int(0, 2)) % STYLES.length], floors = random.pick([2, 3, 3, 4, 4, 5]) + (n % 5 === 0 ? 2 : 0), top = G + 6 + floors * 3, wall = f.cell(style.wall);
  f.box(0, G, 0, width - 1, top, depth - 1, wall);
  const own = random.fork('ground');
  if (open) shopFront(f, own, { width, depth, style, shop: named, open: !state.away }); else houseDoor(f, own, { width, style });
  for (let i = 0; i < floors; i++) for (let v = 3; v < depth - 1; v += 4) for (const u of [0, width - 1]) f.box(u, G + 7 + i * 3, v, u, G + 8 + i * 3, v, f.cell(windowOf(random() + 0.2)));
  FRONTS[ORDER[(n * 2 + (state.away ? 1 : 0)) % ORDER.length]](f, random, width, G + 6, floors, style);
  roof(f, random, width, depth, top, style, n);
  if (floors >= (state.away ? 5 : 6) && width >= 11) tallSign(f, random.chance(0.5) ? 1 : width - 8, top - 1, TALL_SIGNS[state.sign++ % TALL_SIGNS.length]);
  push(top, { wall: style.wall });
}

/** Corner of the front left cell as the passer-by sees it; lo and hi along the street, near the row of the front. */
const cornerOf = (dir, lo, hi, near) => [[lo, near], [near, hi], [hi, near], [near, lo]][dir];

/** Tries a width and makes it smaller until the plot is free. Returns the width that was built, or 0. */
function build(w, plan, random, state, { dir, side, t, front, width, least = 7, depth, cabinet }) {
  for (; width >= least; width--) {
    const lo = side > 0 ? 192 + t : 191 - t - width + 1, hi = lo + width - 1, back = dir < 2 ? -1 : 1, near = dir < 2 ? 191 - front : 192 + front, far = near + back * (depth - 1);
    const area = dir % 2 ? [near, lo, far, hi] : [lo, near, hi, far];
    if (!plan.free(...area)) continue;
    const [x, z] = cornerOf(dir, lo, hi, near);
    house(w, plan, random, { x, z, dir, width, depth, state, cabinet });
    plan.take(...area);
    const open = near - back * 3; plan.take(...(dir % 2 ? [near, lo, open, hi] : [lo, near, hi, open]));      // nobody builds before this front
    return width;
  }
  return 0;
}

// Which house of each row is a cabinet, counted from the avenue. Never two beside each other.
const ROWS = [
  { dir: 1, side: -1, cabinets: [0] }, { dir: 1, side: 1, cabinets: [] }, { dir: 0, side: -1, cabinets: [1] }, { dir: 0, side: 1, cabinets: [] },
  { dir: 2, side: -1, cabinets: [1] }, { dir: 2, side: 1, cabinets: [1] }, { dir: 3, side: -1, cabinets: [] }, { dir: 3, side: 1, cabinets: [] },
];
// The backs of the two squares left and right of the terrace: opposite the repair shop in the north, behind the market in the south.
const SQUARES = [{ dir: 0, side: 1, cabinets: [1, 3] }, { dir: 2, side: 1, cabinets: [2] }];

/** Fills whatever part of the ring is still free, front by front, following the circle in steps, and then the two squares. */
export function ringStreet(w, plan, random) {
  const state = { n: 0, shop: 0, sign: 0, away: false }, sizes = random.fork('plots');
  const row = ({ dir, side, cabinets }, from, to, frontAt) => {
    let k = 0;
    for (let t = from; t < to;) {
      const cabinet = cabinets.includes(k), depth = sizes.int(13, 17), width = cabinet ? sizes.int(11, 12) : sizes.int(8, 12);
      const done = build(w, plan, random, state, { dir, side, t, front: frontAt(t), width, depth, cabinet });
      if (done) { t += done; k++; } else t += 1;
    }
  };
  for (const r of ROWS) row(r, 13, FRONT * 0.74, t => Math.ceil(Math.sqrt(Math.max(0, FRONT * FRONT - t * t))));
  for (const r of SQUARES) row(r, 40, 84, () => 53);
  return state;
}

/** Houses on both sides of the west, north and south avenue; the east one belongs to the terrace. */
export function avenues(w, plan, random, state) {
  state.away = true;
  const sizes = random.fork('avenues');
  [[2, -1], [0, -1], [1, 1], [3, 1], [1, -1], [3, -1]].forEach(([dir, side], r) => {
    let k = 0;
    for (let s = 62; s < 146;) {
      const cabinet = k % 5 === 2 + r % 2, done = build(w, plan, random, state, { dir, side, t: s, front: LANE, width: cabinet ? sizes.int(11, 12) : sizes.int(8, 13), depth: sizes.int(12, 16), cabinet });
      if (done) { s += done; k++; } else s += 2;
    }
  });
  murals(w, plan);
}
