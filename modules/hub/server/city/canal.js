// The canal in the west avenue. The street lies on y = G; the water three metres lower, and beside it on both sides a towpath from which one steps
// up again, so nobody who falls in stays in: the path is hardly higher than the water. In the east wide steps lead down from the ring street, in
// the west stands the lock house, and its fanlight, half sunk into the water, is the evening sun of this street.
//
// Along z, from north to south:  180 quay 185 | 186 path 187 | 188 water 195 | 196 path 197 | 198 quay 203
import { SHAPE } from '../../../../shared/cells.js';
import { G } from './ground.js';
import { PLOTS } from './plots.js';

export const VERSION = 3;

const [X0, N, X1, S] = PLOTS.CANAL;                      // 2, 186, 131, 197
const PATH = G - 3;                                      // feet on the towpath; the water stands a hand's breadth below
const LOCK = 14;                                         // the front of the lock house: east of it is open water
const LANDING = 122;                                     // the landing at the foot of the wide steps begins here
const BRIDGES = [101, 57];                               // first column of each bridge, five wide
const STEPS = [[110, 1], [92, -1], [74, 1], [47, -1], [20, 1]];       // steps up to the street: where they begin, and on which side (1 south). Between the lamps and trees of furniture.js
const MID = (N + S) / 2;

const side = s => (s > 0 ? { path: [S - 1, S], wall: S + 1, out: 1 } : { path: [N, N + 1], wall: N - 1, out: -1 });

/** Called after the ground and before the houses. The bed is PLOTS.CANAL, the quays reach to |z - 191.5| = 12. */
export function canal(w, plan, random) {
  const b = (id, shape = 0, rot = 0, flip = false) => w.block(id.includes(':') ? id : `core:${id}`, shape, rot, flip);
  bed(w, b);
  walls(w, b, random);
  landing(w, b);
  for (const [x, s] of STEPS) steps(w, b, x, side(s));
  for (const x of BRIDGES) bridge(w, b, x);
  boat(w, b, { x: 110, z: 189, length: 10, hull: 'plank-teal', band: 'enamel-bulb', cabin: 'plank-cherry', bow: 1 });
  boat(w, b, { x: 78, z: 193, length: 12, hull: 'plank-red', band: 'enamel-paper', cabin: 'plank-walnut', bow: -1 });
  boat(w, b, { x: 34, z: 189, length: 9, hull: 'plank-walnut', band: 'enamel-teal', cabin: 'plank-teal', bow: 1 });
  things(w);
  lockHouse(w, b);
  plan.take(X0, 170, LOCK, 213);                         // the skyline keeps away from the lock house
}

function bed(w, b) {
  w.box(X0, G - 7, N, X1, G - 7, S, b('hub:quay'));
  w.box(X0, G - 6, N, X1, G + 3, S, 0);
  w.box(X0, G - 6, N, X1, PATH - 1, S, b('hub:canal'));
  for (const s of [1, -1]) { const { path } = side(s); w.box(X0, G - 6, path[0], LANDING, PATH - 1, path[1], b('hub:quay')); }
  for (const z of [N + 1, S - 1]) w.box(LOCK, PATH - 1, z, LANDING - 1, PATH - 1, z, b('limestone'));                    // a pale edge, so that one sees where the path ends
  for (const z of [N + 1, S - 1]) for (let x = LOCK; x < LANDING; x++) if (x % 9 === 0) w.set(x, PATH, z, b('iron', SHAPE.POST));       // bollards, with room to pass behind them
}

/** Quay walls with arches in which a lamp burns, a coping of light stone, and lamp posts on it. */
function walls(w, b, random) {
  const stone = b('stone-brick-dark'), coping = b('limestone'), kerb = b('kerb', SHAPE.SLAB);
  for (const s of [1, -1]) {
    const { wall, out } = side(s);
    w.box(X0, G - 7, wall, X1, G - 2, wall, stone);
    w.box(X0, G - 1, wall, X1, G - 1, wall, coping);
    for (let x = LOCK + 2; x <= X1; x++) w.set(x, G, wall, kerb);
    for (let x = LOCK + 4; x < LANDING; x += 9) {
      if (STEPS.some(([at, q]) => q === s && x > at - 4 && x < at + 5)) continue;
      w.box(x, PATH, wall, x, PATH + 1, wall, 0);                         // a niche in the wall
      w.box(x, PATH, wall + out, x, PATH + 1, wall + out, b('brick-soot'));
      w.set(x, PATH + 1, wall, b('lamp-sodium', SHAPE.SLAB, 0, true));
      if (random.chance(0.4)) [2, 3, 1].forEach((long, i) => w.box(x + 2 + i, G - long, wall, x + 2 + i, G - 1, wall, b('ivy')));      // three strands from the coping down, in the wall: the towpath is narrow
    }
  }
}

/** Twelve metres of steps from the ring street down to the water: the best seat in the city. */
function landing(w, b) {
  w.box(LANDING, G - 6, N, X1, PATH - 1, S, b('hub:quay'));
  for (let i = 0; i < 3; i++) {                                            // the lowest step lies farthest to the west
    const x = X1 - 2 + i;
    w.box(x, PATH, N, x, PATH + i, S, b('stone-brick'));
    w.box(x, PATH + i, N, x, PATH + i, S, b('limestone', SHAPE.STAIRS, 1));
  }
  w.box(LANDING, PATH - 1, N + 2, LANDING, PATH - 1, S - 2, b('tread-brass'));
  for (const z of [N, S]) { w.box(X1 - 3, PATH, z, X1 - 3, PATH + 1, z, b('stone-brick')); w.set(X1 - 3, PATH + 2, z, b('lamp-warm', SHAPE.SLAB)); }
  for (let z = N + 3; z < S - 1; z += 3) w.set(LANDING, PATH, z, b('iron', SHAPE.POST));
}

/** Steps cut into the quay, two wide, with a wall around the hole. They rise to the west. */
function steps(w, b, x, { wall, out }) {
  const a = wall, c = wall + out, z0 = Math.min(a, c), z1 = Math.max(a, c), outer = c + out;
  w.box(x, PATH, z0, x + 2, G, z1, 0);
  for (let i = 0; i < 3; i++) {
    const at = x + 2 - i;
    w.box(at, G - 7, z0, at, PATH + i, z1, b('stone-brick'));
    w.box(at, PATH + i, z0, at, PATH + i, z1, b('limestone', SHAPE.STAIRS, 3));
  }
  w.box(x + 3, G - 7, z0, x + 3, G - 1, z1, b('stone-brick-dark')); w.box(x + 3, PATH, a, x + 3, G - 1, a, 0); w.box(x + 3, PATH - 4, a, x + 3, PATH - 1, a, b('hub:quay'));
  w.box(x + 3, PATH, c, x + 3, G - 1, c, b('stone-brick-dark'));
  w.box(x, G - 7, outer, x + 3, G - 1, outer, b('stone-brick-dark'));
  // the wall up on the street, open where the steps arrive
  w.box(x, G, outer, x + 4, G, outer, b('stone-brick')); w.box(x + 4, G, z0, x + 4, G, z1, b('stone-brick'));
  w.box(x, G + 1, outer, x + 4, G + 1, outer, b('kerb', SHAPE.SLAB)); w.box(x + 4, G + 1, z0, x + 4, G + 1, z1, b('kerb', SHAPE.SLAB));
  w.set(x + 4, G + 1, outer, b('lamp-warm', SHAPE.SLAB));
}

/** A hump of brick over the water. One walks up over two slopes; below, the towpaths go through. */
function bridge(w, b, x) {
  const x1 = x + 4, brick = b('brick-brown'), top = b('flagstone');
  for (const [s, rot] of [[-1, 0], [1, 2]]) {                              // rot: the slope rises towards the water
    const z = n => (s < 0 ? N - n : S + n);
    w.box(x, G, z(2), x1, G, z(2), b('flagstone', SHAPE.SLOPE, rot));
    w.box(x, G, z(1), x1, G, z(1), top);
    w.box(x, G, z(0), x1, G, z(0), brick); w.box(x, G + 1, z(0), x1, G + 1, z(0), b('flagstone', SHAPE.SLOPE, rot));
    w.box(x, G, z(-1), x1, G, z(-1), brick); w.box(x, G + 1, z(-1), x1, G + 1, z(-1), top);
    w.box(x, G, z(-2), x1, G, z(-2), b('brick-brown', SHAPE.SLOPE, rot, true));                     // the shoulder of the arch
    for (const e of [x, x1]) {
      w.box(e, G + 1, z(1), e, G + 2, z(1), brick); w.set(e, G + 3, z(1), b('lamp-warm', SHAPE.SLAB));
      w.set(e, G + 2, z(0), brick); w.set(e, G + 3, z(0), b('limestone', SHAPE.SLAB));
      w.set(e, G - 1, z(0), b('brick-brown', SHAPE.SLOPE, rot, true));
    }
  }
  w.box(x, G + 1, N + 2, x1, G + 1, S - 2, top);
  for (const e of [x, x1]) { w.box(e, G + 1, N + 1, e, G + 1, S - 1, brick); w.box(e, G + 2, N + 1, e, G + 2, S - 1, b('limestone')); }
  for (const e of [x - 1, x1 + 1]) w.set(e, G + 1, Math.floor(MID), b('lamp-paper'));             // a light over the water, for the boats
}

/** A narrow boat with a cabin, a lit window and a lantern at the bow. bow: 1 it points to the city, -1 to the lock. */
function boat(w, b, { x, z, length, hull, band, cabin, bow }) {
  const end = x + length - 1, tip = bow > 0 ? end : x, stern = bow > 0 ? x : end, along = (n, k = n) => [Math.min(stern + bow * n, stern + bow * k), Math.max(stern + bow * n, stern + bow * k)];
  w.box(x, PATH - 2, z, end, PATH - 1, z + 2, b(hull));
  w.box(x, PATH, z, end, PATH, z + 2, b(band, SHAPE.SLAB)); w.box(x + 1, PATH, z + 1, end - 1, PATH, z + 1, 0);
  w.box(tip, PATH - 2, z, tip, PATH, z + 2, b('hub:canal')); w.box(tip, PATH, z, tip, PATH, z + 2, 0);
  w.box(tip, PATH - 2, z + 1, tip, PATH, z + 1, b(hull)); w.set(tip, PATH + 1, z + 1, b('lamp-sodium', SHAPE.POST));
  w.set(tip, PATH, z, b(hull, SHAPE.CORNER, bow > 0 ? 3 : 0)); w.set(tip, PATH, z + 2, b(hull, SHAPE.CORNER, bow > 0 ? 2 : 1));      // the bow falls away to both sides
  const [a, c] = along(1, 4);
  w.box(a, PATH, z, c, PATH + 1, z + 2, b(cabin)); w.box(a, PATH + 2, z, c, PATH + 2, z + 2, b('roof-plum', SHAPE.SLAB));
  for (const q of [z, z + 2]) w.box(a + 1, PATH + 1, q, c - 1, PATH + 1, q, b('window-warm'));
  w.set(along(2)[0], PATH + 3, z + 1, b('iron', SHAPE.POST));
}

function things(w) {
  const p = (type, x, z, y, opts) => w.prop(type, x, y, z, opts);
  p('core:bench', LANDING + 2.5, N + 1.2, PATH, { yaw: -Math.PI / 2, data: { color: '#2f6f6d' } }); p('core:bench', LANDING + 2.5, S - 0.2, PATH, { yaw: -Math.PI / 2, data: { color: '#a5532f' } });
  p('core:crate', 87.5, S + 0.45, PATH, { yaw: 0.2, scale: 0.8, data: { label: 'TEA' } }); p('core:barrel', 88.6, S + 0.5, PATH); p('core:barrel', 41.5, N + 0.5, PATH);
}

/** The house at the end: a stone front with a half round window of coloured panes that touches the water. */
function lockHouse(w, b) {
  const z0 = 173, z1 = 210, front = LOCK - 1, wall = b('stone-brick-dark'), trim = b('limestone'), iron = b('iron');
  w.box(4, G, z0, front, G + 13, z1, wall);
  w.box(X0, G - 7, N - 1, front, G - 1, S + 1, wall);
  for (let k = 0; k < 6; k++) w.box(4 + k, G + 14 + k, z0 + k * 3, front, G + 14 + k, z1 - k * 3, b('roof-slate'));      // a gable that steps in from both sides
  for (let k = 0; k < 6; k++) for (const z of [z0 + k * 3, z1 - k * 3]) w.box(front, G + 14 + k, z, front, G + 14 + k, z, trim);
  w.box(front + 1, G + 13, z0, front + 1, G + 13, z1, b('limestone', SHAPE.SLAB, 0, true));
  // the fanlight: rays of iron, and between them the colours of the evening
  const R = 14, y0 = PATH - 1;
  for (let y = y0; y <= y0 + R + 1; y++) for (let z = Math.floor(MID - R - 2); z <= MID + R + 2; z++) {
    const dz = z - MID, dy = y - y0, r = Math.hypot(dz, dy), k = Math.floor(Math.abs(dz));
    if (r > R + 1.5) continue;
    const ray = r > 5 && (k === 0 || k === dy || k === dy >> 1 || k >> 1 === dy);           // straight up, one to one, two to one: slopes that blocks can draw cleanly
    if (r > R + 0.35) { w.set(front + 1, y, z, trim); continue; }
    w.set(front, y, z, (r > 4.4 && r < 5.4) || ray ? iron : b(dy > 9 ? 'hub:sun-gold' : dy > 5 ? 'hub:sun-ember' : 'hub:sun-rose'));
  }
  for (const s of [z0 + 2, z1 - 4]) for (const y of [G + 1, G + 6]) w.box(front, y, s, front, y + 2, s + 2, b('window-warm'));
  for (const z of [z0, z1]) { w.box(front + 1, G, z, front + 1, G + 12, z, b('stone-brick')); w.set(front + 1, G + 14, z, b('lamp-warm', SHAPE.SLAB)); }
  // the wall that closes the quays, with a lamp over the last bench
  w.box(LOCK + 1, G, N - 1, LOCK + 1, G, N - 1, wall); w.box(LOCK + 1, G, S + 1, LOCK + 1, G, S + 1, wall);
}
