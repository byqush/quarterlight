// The two house tracks: the Unwinding Mile and Small Change. Owner: W14.2.
//
// The Mile is written down as a walk: so many metres ahead, so many degrees to the right, so many metres down. The walk is then moved as a whole until its end lies where
// shared/site.js wants it, in front of the yard. Small Change is written down as corners with a radius. Bends have names (`name`), and a name owns the road until the next one:
// they are painted on the road before the bend, and the card after a race says in which of them most was lost.
//
// What makes a line worth learning: bends as tight as a drift holds and a wheel does not, with room on the inside and a pad where only the good line passes. The numbers behind it
// come from test/pilot.js; the tests keep the distance between a first evening and a master at 8 to 12 seconds.
import { Ribbon, Road } from '../ribbon.js';
import { ribbonTrack } from '../track.js';
import { FRONT, G } from '../site.js';

export const MILE = 1609;                    // metres from line to line
export const TITLES = { mile: 'The Unwinding Mile', change: 'Small Change' };

const LEAD = 40;                             // metres of road before the line of the Mile, for the grid
const TAIL = 62;                             // and behind the finish, to come to a stop
const EVERY = 9;                             // metres between two points of a walk
const RAD = Math.PI / 180;

/** Where the stranded racer waits: metres on the ribbon of the Mile, and metres to the right of its middle. The road is wider there. */
export const FEN = { s: 804, u: 6.3 };
/** The service chute: where it leaves the Mile and comes back, metres on the ribbon of the Mile. Until somebody opens it, a shutter stands along the edge of the Mile. */
export const CHUTE = { from: 834, to: 1418, shutter: [8, 46] };

/**
 * Things that move across the Mile. Where they are is worked out from the clock of the server alone, see at() in client/mile/obstacles.js.
 * coin: a coin as tall as a van rolls from edge to edge in the curl of the chute. bob: a plumb bob swings from an arch. punch: a ticket punch comes down on one half of the road, then on the other.
 * s, u: metres on the ribbon; every: ms from one round to the next; shift: ms by which it runs late.
 */
export const OBSTACLES = [
  { id: 'coin-1', kind: 'coin', s: 592, every: 4200, shift: 0 },
  { id: 'coin-2', kind: 'coin', s: 620, every: 4200, shift: 2100 },
  { id: 'bob-1', kind: 'bob', s: 1108, every: 3600, shift: 0 },
  { id: 'bob-2', kind: 'bob', s: 1138, every: 3600, shift: 1200 },
  { id: 'punch-1', kind: 'punch', s: 1262, every: 3200, shift: 0 },
  { id: 'punch-2', kind: 'punch', s: 1290, every: 3200, shift: 1600 },
];

// ── how a road is written down ──────────────────────────────────────────────
/**
 * A walk from (0, 0, 0) towards +X. Steps: { m: metres, turn: degrees to the right, down: metres, ...what a point of a ribbon may say }. loop: radius of a loop, aside: metres
 * it ends beside its beginning. lean: how far the road leans into a bend.
 */
function walk(steps, at = { x: 0, y: 0, z: 0, a: 0 }) {
  const out = [], put = more => out.push({ x: at.x, y: at.y, z: at.z, ...more });
  put({});
  for (const { m = 0, turn = 0, down = 0, loop = 0, aside = 0, lean = 0.3, ...say } of steps) {
    if (loop) {
      const { x, y, z, a } = at, n = 14;
      Object.assign(out.at(-1), { ...say, free: true, bank: 0 });
      for (let i = 1; i <= n; i++) {
        const k = i / n, o = k * Math.PI * 2, f = Math.sin(o) * loop + k * 6, side = aside * k * k * (3 - 2 * k);
        at = { x: x + Math.cos(a) * f - Math.sin(a) * side, y: y + (1 - Math.cos(o)) * loop, z: z + Math.sin(a) * f + Math.cos(a) * side, a };
        put(i === n ? { free: false } : {});
      }
      continue;
    }
    // Two points at least, so that a short piece still knows where it is going.
    const n = Math.max(2, Math.round(m / EVERY)), bend = turn * RAD / n, bank = Math.sign(turn) * lean;
    for (let i = 1; i <= n; i++) {
      at = { x: at.x + Math.cos(at.a + bend / 2) * m / n, y: at.y - down / n, z: at.z + Math.sin(at.a + bend / 2) * m / n, a: at.a + bend };
      put({ bank: i === n ? 0 : bank, ...(i === 1 ? say : {}) });
    }
  }
  return { points: out, end: at };
}

/** Moves and turns a walk so that it ends at a point, looking along the angle a. */
function landAt({ points, end }, x, y, z, a) {
  const turn = a - end.a, c = Math.cos(turn), s = Math.sin(turn);
  return points.map(p => { const dx = p.x - end.x, dz = p.z - end.z; return { ...p, x: x + dx * c - dz * s, y: y + p.y - end.y, z: z + dx * s + dz * c }; });
}

/** A closed way through corners: { x, z, r: radius of the bend there, ...what a point of a ribbon may say }. Straight between them. */
function rounded(corners, y) {
  const n = corners.length, points = [];
  corners.forEach(({ x, z, r, name, at, paint, long, ...say }, i) => {
    const a = corners[(i + n - 1) % n], b = corners[(i + 1) % n], ax = a.x - x, az = a.z - z, bx = b.x - x, bz = b.z - z, run = Math.hypot(ax, az);
    const from = Math.atan2(-az, -ax), to = Math.atan2(bz, bx) - from, turn = Math.atan2(Math.sin(to), Math.cos(to)), side = Math.sign(turn);
    const cut = r * Math.tan(Math.abs(turn) / 2), steps = Math.max(2, Math.ceil(r * Math.abs(turn) / 7)), cx = x + ax / run * cut - Math.sin(from) * r * side, cz = z + az / run * cut + Math.cos(from) * r * side;
    for (let k = 0; k <= steps; k++) { const o = from + turn * k / steps; points.push({ x: cx + Math.sin(o) * r * side, y, z: cz - Math.cos(o) * r * side, bank: 0, ...say, ...(k ? null : { name, at, paint, long }) }); }
  });
  return points;
}

/** Metres on a ribbon nearest to a point; y may be left out on level ground. */
function along(ribbon, { x, y = null, z }) {
  let best = 0, least = Infinity;
  for (let i = 0; i < ribbon.count; i++) { const d = (ribbon.px[i] - x) ** 2 + (y === null ? 0 : (ribbon.py[i] - y) ** 2) + (ribbon.pz[i] - z) ** 2; if (d < least) { least = d; best = i; } }
  return best * ribbon.step;
}
const PAINT = -30;                           // metres from where a name begins to the middle of its letters on the road: a second to read them, a second to do something about it
const LETTERS = 24;                          // metres a letter is long where the road lies flat: from a cart it looks as high as it is wide forty metres ahead. Shorter where the road rises towards the eye
/** Where the names begin: [{ name, at: the word before it, s, paint: where its letters lie, or null, long }], metres on the ribbon. Letters keep off pads, stripes and the gap. */
const namesOn = (ribbon, points) => points.filter(p => p.name).map(({ name, at = 'in', paint = PAINT, long = LETTERS, ...p }) => { const s = along(ribbon, p); return { name, at, s, paint: paint === null ? null : s + paint, long }; });

// ── the Mile ────────────────────────────────────────────────────────────────
const LONG = [90.6, 41.74, 102.63];          // three straights hold what is left: with these the tower stands where the land has it, and the walk is 40 + 1,609 + 62 metres long

const COURSE = [
  { m: LEAD + 50, down: 8, curl: 0.25, w: 12 },                                     // the top of the winding tower, over the edge towards the yard
  { m: 56, turn: 90, down: 8, curl: 0.8, w: 13, name: 'the Lip', at: 'at' },
  { m: 34, down: 5, curl: 0.5, w: 14, name: 'the Spoon', paint: 4 },                          // wide, and tight on the inside
  { m: 66, turn: -90, down: 9.5, curl: 0.9, w: 18 },
  { m: 50, turn: -90, down: 7.5, curl: 0.9, w: 17 },
  { m: 56, down: 8, curl: 0.25, w: 11 },
  { loop: 10, aside: -15, curl: 0.3, w: 10.5, name: 'the Turnover', long: 13 },               // on its head, seen from the yard
  { m: LONG[0], down: 5, curl: 0.1, w: 12, rim: false },                            // the first open edge, eighty metres over the yard
  { m: 12, down: 0.8, rim: true, w: 14, name: 'the Elbow', at: 'at' },
  { m: 47, turn: -90, down: 3.6, curl: 0.8, w: 16 },
  { m: 5, down: 0.4, w: 13 },
  { m: 66, down: 3, curl: 0.75, w: 12 },                                            // the coins roll here
  { m: 24, down: -1.4, curl: 0, name: 'the Hiccup', at: 'at', paint: -6, long: 13 },                     // up a little, and then there is no road
  { m: 9, down: 0.5, w: 13 }, { m: 9, down: 2.2 }, { m: 14, down: 3 },
  { m: 33, down: 1.4, w: 14, name: 'the Coat Hook', at: 'on', paint: 5 },
  { m: 42, turn: -90, down: 3, curl: 0.8, w: 16 },
  { m: 20, down: 0.8, curl: 0.1, w: 17 },
  { m: 20, down: 0.6, curl: 0.1, w: 17, name: 'the lay-by', at: 'after', paint: null },        // where somebody waits, at the foot of the tower
  { m: 40, down: 1.2, w: 17 },
  { m: 24, down: 0.8, w: 12 },
  { m: LONG[1], down: 2, curl: 0.15 },
  { m: 74, down: 3, curl: 0, rim: false },                                          // the second open edge
  { m: 34.6, turn: -90, down: 1.7, curl: 0.9, rim: true, w: 15, name: 'the Paperclip' },
  { m: 20, down: 1, w: 14 },
  { m: 34.6, turn: -90, down: 2, w: 15 },
  { m: 62, down: 2.6, curl: 0.35, w: 12 },                                          // the bobs
  { m: 100, turn: 180, down: 5, curl: 0.9, w: 19, name: 'the Ladle', paint: -7 },
  { m: 56, down: 2.6, curl: 0.1, w: 12 },                                           // the punches
  { m: 15, down: 0.6, w: 14, name: 'the Doorknob', at: 'at', paint: -5 },
  { m: 38, turn: -90, down: 2.4, curl: 0.6, w: 15 },
  { m: LONG[2], down: 3.4, curl: 0.15, w: 12 },
  { m: 50, turn: -90, down: 2.6, curl: 0.8, w: 16, name: 'the Last Bend' },
  { m: 40, down: 1.2, curl: 0.2, w: 12 },
  { m: 70, down: 11.8, curl: 0.2 },                                                 // down over Small Change into the last straight
  { m: 92 },
];

/** The service chute: left out of the Mile, straight down past the tower and back into it from the east. Both ends lie exactly in the Mile. */
function shortcut(main) {
  const on = s => { const f = main.at(s, {}); return { x: f.x, y: f.y, z: f.z, w: f.half * 2, curl: f.curl, bank: 0 }; }, a = on(CHUTE.from), b = on(CHUTE.to), R = 42;
  const m = (b.z - a.z) - 3 * R, away = a.x - b.x - 3 * R, bend = R * Math.PI / 2, steps = [{ m: bend, turn: -90 }, { m }, { m: bend, turn: 90 }, { m: away }, { m: bend, turn: -90 }];
  const { points } = walk(steps, { x: a.x, y: 0, z: a.z, a: Math.PI }), n = points.length, slope = s => main.at(s, {}).ty;
  let s = 0;
  const far = points.map((p, i) => (s += i ? Math.hypot(p.x - points[i - 1].x, p.z - points[i - 1].z) : 0)), long = s;
  points.forEach((p, i) => {
    const k = far[i] / long, out = Math.min(far[i], long - far[i]), edge = Math.min(1, out / 30), lone = Math.min(1, Math.max(0, out - 38) / 22);
    p.y = (1 + 2 * k) * (1 - k) ** 2 * a.y + k * (1 - k) ** 2 * long * slope(CHUTE.from) + k * k * (3 - 2 * k) * b.y - k * k * (1 - k) * long * slope(CHUTE.to);
    p.w = 9.5 + ((k < 0.5 ? a.w : b.w) - 9.5) * (1 - edge); // Where both roads lie on each other this one stays flat: a raised edge would stand like a wall across the Mile.
    p.curl = (k < 0.5 ? a.curl : b.curl) * Math.max(0, 1 - out / 12) + 0.8 * lone;
    p.bank = (p.bank ?? 0) * lone;
  });
  const before = on(CHUTE.from - 6), after = on(CHUTE.to + 6);
  return new Ribbon({ id: 'short', points: [before, ...points, after], width: a.w, pads: [{ s: 96, u: 0, w: 4.5, l: 7 }, { s: long - 110, u: 0, w: 4.5, l: 7 }] });
}

// Two pads lie in the middle, for everybody. The others lie where the good line runs: out of the Spoon, along the open edges, out of the Ladle and out of the Last Bend.
const MILE_PADS = [
  { s: 285, u: -5, w: 3.6, l: 7 }, { s: 338, u: 0, w: 6, l: 8 }, { s: 632, u: 0, w: 6, l: 8 }, { s: 912, u: -3.2, w: 3.6, l: 7 }, { s: 952, u: 3.2, w: 3.6, l: 7 },
  { s: 1248, u: 5.4, w: 3.6, l: 7 }, { s: 1524, u: -3.4, w: 3.4, l: 7 },
];
const JUMP = [666, 683];

function mile() {
  const points = landAt(walk(COURSE), FRONT.x + TAIL, FRONT.y, FRONT.mile, 0);
  const ribbon = new Ribbon({ id: 'mile', points, width: 12, pads: MILE_PADS, gaps: [JUMP] });
  return ribbonTrack({
    id: 'mile', title: TITLES.mile, ribbon, start: LEAD, finish: LEAD + MILE, medals: { gold: 52000, silver: 61000, bronze: 78000 }, names: namesOn(ribbon, points),
    branches: [{ id: 'short', ribbon: shortcut(ribbon), from: CHUTE.from - 6, to: CHUTE.to + 6, need: 'helped' }],
  });
}

// ── Small Change ────────────────────────────────────────────────────────────
const RING = [
  { x: 256, z: FRONT.z, r: 1e-3, w: 14, curl: 0.2 },
  { x: 412, z: FRONT.z, r: 42, w: 17, curl: 0.5, name: 'the Purse' }, { x: 412, z: 290, r: 24, w: 17, curl: 0.5 },                                        // it closes: the second half is tighter
  { x: 368, z: 290, r: 30, w: 16, curl: 0, name: 'the Zip', at: 'on', paint: 5 }, { x: 334, z: 269, r: 26, w: 16 }, { x: 275, z: 312, r: 30, w: 16 }, { x: 238, z: 298, r: 60, w: 16 },   // wide enough for a straight line through it
  { x: 196, z: 298, r: 20, w: 14, curl: 0.4, name: 'the Button', at: 'at' },
  { x: 196, z: 226, r: 17, w: 16, curl: 0.6, name: 'the Thimble', paint: -20 }, { x: 162, z: 226, r: 17, w: 16, curl: 0.6 },
  { x: 162, z: FRONT.z, r: 26, w: 14, curl: 0.5, name: 'the Slot' },
];

/**
 * Short Change, the way nobody tells about: up holds [x, metres above the ground, z, width]. It goes straight on where the road bends into the Zip, climbs, jumps over the Zip and comes
 * down before the Button. Its mouth begins only behind the place where people slide wide out of the Purse: 10 m of edge, x 362 to 352, that whoever takes the road does not touch. from: x of
 * the gate before it, far enough away to turn towards it. The pad on the ramp is narrow, and without its push the jump falls short, onto the road below.
 */
const OVER = {
  z: 295.4, from: 376, gap: [312.5, 295], pads: [334, 284], gate: 288,
  up: [[362, 0, 296.2, 5], [357, 0, 295.9, 7], [352, 0, 295.6, 11], [346, 0.35, 295.4, 12], [340, 1.5, 295.4, 5.6], [330, 3.4], [320, 5.4], [313, 6.7], [306, 7], [299, 6.8], [292, 6.4], [282, 6.2], [274, 5.2], [264, 3], [254, 1.2], [246, 0.25], [238, 0], [230, 0]],
};
/** Metres on it at which x is reached. */
const across = (ribbon, x) => ribbon.px.findIndex(v => v <= x) * ribbon.step;
function over() {
  const { z, up, gap: [lip, land], pads: [push, more] } = OVER;
  const points = up.map(([x, h, aside = z, w = 5.4]) => ({ x, y: G + 0.2 + h, z: aside, rim: x > 340 || x < 250, w, curl: 0, bank: 0 })), lay = more => new Ribbon({ id: 'over', points, width: 5.4, ...more });
  const bare = lay({}), at = x => across(bare, x);
  return lay({ pads: [{ s: at(push), u: 0, w: 2.6, l: 6 }, { s: at(more), u: 0, w: 4, l: 7 }], gaps: [[at(lip), at(land) + 0.5]] });
}

function change() {
  const points = rounded(RING, G + 0.2), high = over(), lay = pads => new Ribbon({ id: 'change', closed: true, width: 14, points, pads });
  // The pad of the Zip lies on the straight line through it, wherever the middle of the road is there.
  const bare = lay([]), zip = { x: 306, z: 291 }, s = along(bare, zip), f = bare.at(s, {}), ribbon = lay([{ s: 46, u: 0, w: 5, l: 7 }, { s, u: (zip.x - f.x) * f.rx + (zip.z - f.z) * f.rz, w: 4, l: 7 }]);
  return ribbonTrack({
    id: 'change', title: TITLES.change, ribbon, laps: 3, start: 0, medals: { gold: 69000, silver: 80000, bronze: 95000 }, names: namesOn(ribbon, points),
    branches: [{ id: 'over', ribbon: high, from: along(ribbon, { x: OVER.from, z: 290 }), to: along(ribbon, { x: OVER.up.at(-1)[0], z: 298 }), alone: true, gates: [across(high, OVER.gate)] }],
  });
}

/** Mouths of chutes in the wall around the land: the generator cuts them, in the browser coins fall out of them. side: the wall it is in, at: metres along it, y: its middle, r: radius. */
export const MOUTHS = [
  { side: 'N', at: 86, y: 40, r: 7, lamp: 'neon-ember' }, { side: 'N', at: 168, y: 58, r: 5, lamp: 'neon-teal' }, { side: 'N', at: 330, y: 34, r: 8, lamp: 'neon-ember' }, { side: 'N', at: 424, y: 50, r: 6, lamp: 'neon-rose' },
  { side: 'W', at: 96, y: 36, r: 6, lamp: 'neon-sky' }, { side: 'W', at: 214, y: 48, r: 8, lamp: 'neon-ember' }, { side: 'W', at: 372, y: 34, r: 6, lamp: 'neon-teal' },
  { side: 'E', at: 120, y: 44, r: 7, lamp: 'neon-ember' }, { side: 'E', at: 262, y: 34, r: 6, lamp: 'neon-rose' }, { side: 'E', at: 390, y: 46, r: 7, lamp: 'neon-teal' },
];

let made = null, posts = null;
/**
 * The columns that carry the roads: [{ id: ribbon, s, x, z, top, u }]. (x, z) is where one stands, top the height at which it meets the arm under the road, u how far beside the middle
 * of the road that is. Worked out once, the same on both sides: the generator puts the columns up, the browser hangs the cradles under the road.
 */
export function supports() {
  if (posts) return posts;
  const { road, tracks } = houseTracks(), at = {}, p = {}, tower = tracks.get('mile').ribbon.point(0).x;
  posts = [];
  // A column may not stand in any road that passes below.
  const free = (x, z, top) => road.ribbons.every(r => { for (let i = 0; i < r.count; i += 2) if (r.py[i] < top - 3 && (r.px[i] - x) ** 2 + (r.pz[i] - z) ** 2 < (r.half[i] + 2.4) ** 2) return false; return true; });
  for (const r of road.ribbons) if (r.id !== 'change') for (let s = 18; s < r.length - 12; s += 36) {
    r.at(s, at);
    if (at.y < G + 5 || at.uy < 0.85 || Math.abs(at.ty) > 0.4 || r.isGap(s)) continue;
    if (r.id === 'short' && (s < 60 || s > r.length - 60)) continue;
    for (const u of [0, at.half + 3, -at.half - 3]) {
      r.point(s, u, u ? -1.6 : -1.4, p);
      const x = Math.round(p.x), z = Math.round(p.z), top = Math.floor(p.y);
      // and none before the letters on the tower, which people read from the yard
      if (x > 6 && x < 504 && z > 6 && z < 504 && !(Math.abs(x - tower) < 15 && z > 90) && free(x, z, at.y)) { posts.push({ id: r.id, s, x, z, top, u }); break; }
    }
  }
  return posts;
}

/** { tracks: Map id -> Track, road: Road }, built once and shared. The same on both sides. */
export function houseTracks() {
  if (made) return made;
  const tracks = new Map([mile(), change()].map(t => [t.id, t]));
  return made = { tracks, road: new Road([...tracks.values()].flatMap(t => [t.ribbon, ...t.branches.map(b => b.ribbon)])) };
}

export const TRACK_HELP = [{
  id: 'race:mile', title: 'The Chutes and the two races', group: 'Playing',
  body: 'On the north avenue of Overglass a cart stands on a plinth. Go up to it, press [[interact.use]], and you sit in one of your own, in the yard of The Chutes. The orange hall behind it leads there as well.\n\n'
    + 'In front of the yard stand two orange signs. Drive or walk up to one and press [[interact.use]].\n\n'
    + '- **Small Change**: three laps around the yard, a little over a minute. A good place to learn how to drift.\n'
    + '- **The Unwinding Mile**: one mile of road from the top of the tower down to the yard. It rolls out in front of you and winds itself up behind you. There is a loop, a gap and an edge or two without a wall.\n\n'
    + 'The bends have names, painted on the road before them. From your second race on, the clock tells you at the end of each one what it has cost you against your best run, and after a race the card tells you in which one you lost most.\n\n'
    + 'Fallen off? [[race.back]] puts you back, and so does waiting a moment.\n\n'
    + 'Somebody waits beside the Mile with cart 13, which has stopped again. You may drive past. You may also stop.',
}];
