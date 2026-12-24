// The two house tracks: the Unwinding Mile and Small Change. Owner: W14.2.
//
// Both are written down as a walk: so many metres ahead, so many degrees to the right, so many metres down. The walk of the Mile is then moved as a whole until its end lies
// where shared/site.js wants it, in front of the yard. So a bend can be changed without counting anything else again: only LONG must hold the rest of the 1,609 metres.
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
export const FEN = { s: 806, u: 6.3 };
/** The service chute: where it leaves the Mile and comes back, metres on the ribbon of the Mile. Until somebody opens it, a shutter stands along the edge of the Mile. */
export const CHUTE = { from: 836, to: 1424, shutter: [8, 46] };

/**
 * Things that move across the Mile. Where they are is worked out from the clock of the server alone, see at() in client/mile/obstacles.js.
 * coin: a coin as tall as a van rolls from edge to edge in the curl of the chute. bob: a plumb bob swings from an arch. punch: a ticket punch comes down on one half of the road, then on the other.
 * s, u: metres on the ribbon; every: ms from one round to the next; shift: ms by which it runs late.
 */
export const OBSTACLES = [
  { id: 'coin-1', kind: 'coin', s: 596, every: 4200, shift: 0 },
  { id: 'coin-2', kind: 'coin', s: 624, every: 4200, shift: 2100 },
  { id: 'bob-1', kind: 'bob', s: 1104, every: 3600, shift: 0 },
  { id: 'bob-2', kind: 'bob', s: 1134, every: 3600, shift: 1200 },
  { id: 'punch-1', kind: 'punch', s: 1264, every: 3200, shift: 0 },
  { id: 'punch-2', kind: 'punch', s: 1292, every: 3200, shift: 1600 },
];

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

const LONG = 129;                            // the straight before the hairpins holds what is left of the mile

const COURSE = [
  { m: LEAD + 50, down: 8, curl: 0.25, w: 12 },                                     // the top of the winding tower, over the edge towards the yard
  { m: 56, turn: 90, down: 8, curl: 0.8 },
  { m: 34, down: 5, curl: 0.5 },
  { m: 116, turn: -180, down: 17, curl: 0.9 },
  { m: 66, down: 8, curl: 0.25, w: 11 },
  { loop: 10, aside: -15, curl: 0.3, w: 10.5 },                                     // on its head, seen from the yard
  { m: 75, down: 5, curl: 0.1, w: 12, rim: false },                                 // the first open edge, eighty metres over the yard
  { m: 74, turn: -90, down: 5, curl: 0.8, rim: true },
  { m: 66, down: 3, curl: 0.75 },                                                   // the coins roll here
  { m: 24, down: -1.4, curl: 0 },                                                   // up a little, and then there is no road
  { m: 9, down: 0.5, w: 13 }, { m: 9, down: 2.2 }, { m: 14, down: 3 },
  { m: 74, turn: -90, down: 4, curl: 0.8, w: 12 },
  { m: 20, down: 0.6, curl: 0.1, w: 17 },                                           // the lay-by where somebody waits, at the foot of the tower
  { m: 40, down: 1.2, w: 17 },
  { m: 24, down: 0.8, w: 12 },
  { m: LONG - 74, down: 2, curl: 0.15 },
  { m: 74, down: 3, curl: 0, rim: false },                                          // the second open edge
  { m: 100, turn: -180, down: 5, curl: 0.9, rim: true },
  { m: 62, down: 2.6, curl: 0.35 },                                                 // the bobs
  { m: 100, turn: 180, down: 5, curl: 0.9 },
  { m: 56, down: 2.6, curl: 0.1 },                                                  // the punches
  { m: 60, turn: -90, down: 3, curl: 0.5 },
  { m: 80, down: 3.4, curl: 0.15 },
  { m: 64, turn: -90, down: 3, curl: 0.8 },
  { m: 34, down: 0.8, curl: 0.2 },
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

const MILE_PADS = [{ s: 338, u: 0, w: 6, l: 8 }, { s: 636, u: 0, w: 6, l: 8 }, { s: 912, u: -3.2, w: 3.6, l: 7 }, { s: 952, u: 3.2, w: 3.6, l: 7 }, { s: 1330, u: 0, w: 4, l: 7 }];
const JUMP = [670, 687];

let made = null;

function mile() {
  const points = landAt(walk(COURSE), FRONT.x + TAIL, FRONT.y, FRONT.mile, 0);
  const ribbon = new Ribbon({ id: 'mile', points, width: 12, pads: MILE_PADS, gaps: [JUMP] });
  return ribbonTrack({ id: 'mile', title: TITLES.mile, ribbon, start: LEAD, finish: LEAD + MILE, medals: { gold: 57000, silver: 66000, bronze: 82000 }, branches: [{ id: 'short', ribbon: shortcut(ribbon), from: CHUTE.from - 6, to: CHUTE.to + 6, need: 'helped' }] });
}

function change() {
  const y = G + 0.2, z = FRONT.z, w = 14, bend = 0.55, easy = 0.2;
  const at = [[256, z, easy], [314, z, easy], [362, 346, bend], [391, 314, bend], [380, 276, bend], [340, 258, bend], [300, 272, easy], [262, 288, easy], [224, 274, easy], [196, 246, bend], [160, 236, bend], [132, 258, bend], [132, 300, bend], [152, 338, bend], [190, 354, easy], [222, z, easy]];
  const ribbon = new Ribbon({ id: 'change', closed: true, width: w, points: at.map(([x, pz, curl]) => ({ x, y, z: pz, bank: 0, curl })), pads: [{ s: 46, u: 0, w: 5, l: 7 }, { s: 262, u: -3.4, w: 4, l: 7 }, { s: 330, u: 3.4, w: 4, l: 7 }] });
  return ribbonTrack({ id: 'change', title: TITLES.change, ribbon, laps: 3, start: 0, medals: { gold: 66000, silver: 75000, bronze: 92000 } });
}

/** Mouths of chutes in the wall around the land: the generator cuts them, in the browser coins fall out of them. side: the wall it is in, at: metres along it, y: its middle, r: radius. */
export const MOUTHS = [
  { side: 'N', at: 86, y: 40, r: 7, lamp: 'neon-ember' }, { side: 'N', at: 168, y: 58, r: 5, lamp: 'neon-teal' }, { side: 'N', at: 330, y: 34, r: 8, lamp: 'neon-ember' }, { side: 'N', at: 424, y: 50, r: 6, lamp: 'neon-rose' },
  { side: 'W', at: 96, y: 36, r: 6, lamp: 'neon-sky' }, { side: 'W', at: 214, y: 48, r: 8, lamp: 'neon-ember' }, { side: 'W', at: 372, y: 34, r: 6, lamp: 'neon-teal' },
  { side: 'E', at: 120, y: 44, r: 7, lamp: 'neon-ember' }, { side: 'E', at: 262, y: 34, r: 6, lamp: 'neon-rose' }, { side: 'E', at: 390, y: 46, r: 7, lamp: 'neon-teal' },
];

let posts = null;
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
    + '- **Small Change**: three laps around the yard, a little over a minute. A good place to learn what the back of a cart does.\n'
    + '- **The Unwinding Mile**: one mile of road from the top of the tower down to the yard. It rolls out in front of you and winds itself up behind you. There is a loop, a gap and an edge or two without a wall.\n\n'
    + 'Fallen off? [[race.back]] puts you back, and so does waiting a moment.\n\n'
    + 'Somebody waits beside the Mile with cart 13, which has stopped again. You may drive past. You may also stop.',
}];
