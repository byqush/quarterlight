// The gates of The Proving Stairs, the table of records and the trampoline, and what both sides know about the four flights. Owner: W03.5.
// Ids and data keys are frozen; sizes, looks and words may change.
import { COURSES, MEDALS } from '../ids.js';

export const COURSE = [
  {
    id: 'motion:trampoline', title: 'Trampoline', category: 'Movement', tags: ['jump', 'bounce', 'parkour', 'spring'], size: [3, 0.6, 3], colliders: 'none',
    data: { power: 14, color: '#ff4f7b' }, schema: { power: 'num:8..34', color: 'color' },
    fields: [{ key: 'power', label: 'Throws at least, metres per second', type: 'number', min: 8, max: 34 }, { key: 'color', label: 'Cloth', type: 'color' }],
  },
  {
    // n: 0 is the start, then 1, 2, ...; last: the finish. The runner passes through the opening, w wide and h high, and looks along -Z of the gate.
    id: 'motion:gate', title: 'Course gate', category: 'Movement', size: [4, 4, 0.6], colliders: 'none', hidden: true,
    data: { course: 'stairs', n: 0, last: false, w: 4, h: 4 }, schema: { course: COURSES, n: 'int:0..40', last: 'bool', w: 'num:2..24', h: 'num:2..24' },
  },
  {
    id: 'motion:records', title: 'Table of records', category: 'Movement', size: [3, 3.4, 0.4], colliders: [{ c: [0, 1.7, 0], h: [1.5, 1.7, 0.16] }], hidden: true, use: 'Read the records', range: 4,
    data: { course: 'stairs' }, schema: { course: COURSES },
  },
];

/** Half the edge and the height of the springy cloth. */
export const CLOTH = { half: 1.5, top: 0.56 };

export const courseFields = {
  'motion:trampoline': prop => ({
    solid: { boxes: [{ c: [prop.x, prop.y + CLOTH.top / 2 * prop.scale, prop.z], h: [CLOTH.half * prop.scale, CLOTH.top / 2 * prop.scale, CLOTH.half * prop.scale], yaw: prop.yaw }], tag: { bounce: 0.96, least: prop.data.power } },
  }),
};

const LIFT = 'Up now. Glide into the wind and it carries you.';
/**
 * What the flights are called, in which light they stand, and what Ida wrote under the name. at: what the line says instead behind these gates, because the way
 * turns up there; these gates carry an arrow. wind: behind these gates a wind has to be found first. gaps: gate -> the middle of the gap in the floor that lies between it and the next one.
 * Until one is high enough, or through, the mark stands there and not in the gate, see client/course/way.js.
 */
export const FLIGHT = {
  stairs: { name: 'Stairs', color: '#ff7a3d', line: 'Up. On foot. The lift was never delivered.' },
  drop: { name: 'Drop', color: '#6aa8ff', line: 'Down. Hold jump, and look where you want to land.', at: { 4: LIFT, 7: LIFT }, wind: [4, 7] },
  wires: { name: 'Wires', color: '#ffd27a', line: 'Across. Whatever hangs, holds. I checked it twice.' },
  hollow: { name: 'Hollow', color: '#d58bff', line: 'Neither up nor down. The builders left the middle out.',
    gaps: { 1: [116, 76, 95.5], 2: [116, 88, 117], 3: [116, 100, 95.5], 4: [132, 100, 117], 5: [132, 88, 95.5], 6: [132, 76, 117], 7: [132, 63, 95.5], 8: [124, 51, 117], 9: [124, 39, 95.5], 10: [124, 27, 117] } },
};

/**
 * Milliseconds that still win a medal: [gold, silver, bronze]. Estimates, not yet measured with people, but for Drop: a body that only presses keys (test/flights.test.js) needs
 * 40 s for Stairs, 41 s for Drop, 33 s for Wires and 62 s, clumsily, for Hollow. Gold leaves a person about a third more than that. Not on
 * Drop, where falling is fast whatever one does: a first flight with bumps in it took 42.2 s, and gold is for a clean one.
 */
export const TIMES = {
  stairs: [53000, 70000, 100000],
  drop: [42000, 62000, 85000],
  wires: [44000, 58000, 85000],
  hollow: [62000, 80000, 110000],
};
/** Coins for the first medal of each kind on each flight. */
export const PRIZES = { gold: 40, silver: 25, bronze: 15 };

/** 'gold', 'silver', 'bronze' or ''. */
export function medalOf(course, ms) {
  const i = TIMES[course].findIndex(limit => ms <= limit);
  return i < 0 ? '' : MEDALS[i];
}

/** 83456 -> '1:23.45'. Hundredths are cut, not rounded: 59.999 is not a minute yet. */
export function clockText(ms) {
  const c = Math.max(0, Math.floor(ms / 10)), s = Math.floor(c / 100) % 60, m = Math.floor(c / 6000), two = n => String(n).padStart(2, '0');
  return m ? `${m}:${two(s)}.${two(c % 100)}` : `${s}.${two(c % 100)}`;
}
/** 0.42 slower -> '+0.42', faster -> '-0.42'. */
export const splitText = ms => `${ms > 0 ? '+' : '-'}${clockText(Math.abs(ms))}`;

// ── the way of a run, one place every STEP ms ───────────────────────────────
export const STEP = 100;
const FINE = 20, TURN = 100;             // steps per metre and per radian

/** places: flat [x, y, z, yaw, mode, ...], mode as its number in MODES. Written as differences, a minute is about ten kilobytes. */
export function packPath(places) {
  const out = new Array(places.length), last = [0, 0, 0, 0];
  for (let i = 0; i < places.length; i += 5) {
    for (let a = 0; a < 4; a++) { const v = Math.round(places[i + a] * (a < 3 ? FINE : TURN)); out[i + a] = v - last[a]; last[a] = v; }
    out[i + 4] = places[i + 4];
  }
  return out;
}
export function unpackPath(path) {
  const out = new Float32Array(path.length), last = [0, 0, 0, 0];
  for (let i = 0; i < path.length; i += 5) {
    for (let a = 0; a < 4; a++) { last[a] += path[i + a]; out[i + a] = last[a] / (a < 3 ? FINE : TURN); }
    out[i + 4] = path[i + 4];
  }
  return out;
}

export const COURSE_HELP = [
  {
    id: 'motion:course', title: 'The Proving Stairs', group: 'Moving',
    body: 'Ida wanted to know what her knees could do, so she built a stairwell and never finished it. Four flights begin on its landing, and each asks for another way of moving.\n\n'
      + '- Stairs: up along the walls. Run, jump, pull yourself over edges, slide under beams, let the trampolines throw you.\n'
      + '- Drop: down on the awning. Hold [[jump]] in the air, look down for speed and up for height. Wind lifts, rings push.\n'
      + '- Wires: along rails and zip lines, and across the gaps on the coin line.\n'
      + '- Hollow: weightless, through the round shaft beside the stairs.\n\n'
      + 'The clock starts in the first gate and stops in the last. In between take them in order: the mark with the metres hangs in the next one, or in the wind or the gap that leads to it. Whoever falls stands in the last gate again, and the clock goes on. Flying ends a run.\n\n'
      + `Bronze, silver and gold are fixed times. On each flight your first bronze pays ${PRIZES.bronze} coins, silver ${PRIZES.silver} and gold ${PRIZES.gold}. From your second run on, your ghost runs with you: a pale figure, on your best run. Nobody else ever sees it.\n\n`
      + '[[motion.again]] starts the flight again, also after you have stopped or finished, as long as you are near it. [[motion.quit]] ends the run. The wind in the corner of the ground floor carries you back up to the landing.',
  },
  {
    id: 'motion:trampoline', title: 'Trampolines', group: 'Moving',
    body: 'A trampoline throws you up at least as fast as its setting says: 14 metres per second lift you about four metres, 34 about twenty-four. Whoever falls onto it from higher up gets nearly all of that height back.\n\n'
      + 'Hold [[crouch]] as you land to stay down. Hold [[jump]] at the top and the awning opens.',
  },
];
