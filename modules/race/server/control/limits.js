// Can a cart have driven that? Asked at the finish of a house track, before anything is written down or paid. Owner: L14.
//
// It is much worse to refuse one honest run than to let a forged one pass. So the measure is the quickest pilot of test/pilot.js there is, one who has somebody to sit behind all the
// way, never misses a pad and drives in every manner that pays somewhere: FASTEST has the least that any of them ever needed from one gate to the next. Whoever is a fifth faster than all
// of them together, over seconds, is no cart: one that is pushed from GO to the finish does not get there, and neither did the luckiest of 8,000 runs that were thrown about by every
// obstacle (0.84). A start is the same for everybody, so there a tenth is enough. The roads of builders pay nothing and are not looked at.
import { splitKey } from '../../shared/places.js';

/** ms from one gate to the next, the first of them counted from the line (from GO: START), along the main road and along every branch: from the gate before the fork, through its own, to the gate where it joins. limits.test.js says what belongs here when a road or the cart has changed. */
export const FASTEST = {
  mile: {
    '': [1828, 1309, 1400, 1076, 1177, 1331, 1094, 1619, 1274, 1104, 1046, 952, 1204, 1950, 1285, 1341, 484, 1247, 1238, 1218, 1190, 1173, 1209, 1426, 1127, 1147, 1439, 1004, 1038, 1148, 957, 996, 1224, 1315, 1268],
    short: [1324, 1245, 1237, 1375, 1121, 1233, 1306, 1338],
  },
  change: {
    '': [1041, 1024, 1103, 1315, 1246, 4833, 207, 1629, 1094, 1156, 1379, 1414, 1568],
    over: [2678, 1769],
  },
};
/** ms from GO to the first gate, from the first place on the grid, with a perfect start. */
export const START = { mile: 2267, change: 1533 };
const LEAST = 0.8, RISES = 0.9;              // the part of FASTEST, and of START, nobody stays under
const OVER = 3000;                           // ms in FASTEST a stretch must have before it is looked at: a shorter one says little
const EVEN = 100;                            // ms between two reports of a good line. A longer pause may have moved the time of a gate by as much, and that is given back
const QUEUED = 250;                          // ms in which everything that stood in a queue has come in
const FAR = 200, SAYS = 0.5;                 // metres from which the speed the cart has told is held against the way it went, and the part of it that has to be there

/**
 * How long nothing had been heard when a report came in, ms. What was held up arrives in one breath: only the first report shows the silence in its own clock, but every gate
 * in that queue has been waited for. line keeps the last silence.
 */
export function silence(line, since, now) {
  const gap = now - since;
  if (gap > QUEUED) { line.gap = gap; line.gapAt = now; }
  return now - (line.gapAt ?? -Infinity) < QUEUED ? Math.max(gap, line.gap) : gap;
}

const legs = new Map();
/** Name of a stretch -> ms, for a track. */
function legsOf(track) {
  if (legs.has(track.id)) return legs.get(track.id);
  const out = new Map(), kept = FASTEST[track.id], put = (from, to, ms) => out.set(`${from}>${to}`, ms), n = track.gates.length;
  kept[''].forEach((ms, i) => put(`:${i}`, `:${track.closed ? (i + 1) % n : i + 1}`, ms));
  for (const b of track.branches) {
    const way = [`:${b.from}`, ...b.gates.map((_, i) => `${b.id}:${i}`), `:${b.to}`];
    kept[b.id]?.forEach((ms, i) => put(way[i], way[i + 1], ms));
    // Where the main road has no gate of its own beside a branch, somebody may take the branch and miss its gate.
    const direct = `:${b.from}>:${b.to}`, sum = kept[b.id]?.reduce((n, ms) => n + ms, 0);
    if (out.get(direct) > sum) out.set(direct, sum);
  }
  legs.set(track.id, out);
  return out;
}
const bare = key => key.replace(/^\d+/, '');

/** The stretches of a run: [[name, ms]]. run: { keys, splits }. */
export function stretches({ keys, splits }) {
  let was = bare(splitKey({ lap: 1, branch: '', gate: 0 })), at = 0;
  return keys.map((key, i) => { const to = bare(key), leg = [`${was}>${to}`, splits[i] - at]; was = to; at = splits[i]; return leg; });
}

/**
 * Why this run cannot be one, in a few words for the log, or ''. run: { keys, splits, late, way, told }. late: the longest pause between two reports before each gate, ms.
 * way: metres it went. told: metres it would have gone with the speed it has reported. Without the last three only the times count.
 */
export function impossible(track, { keys, splits, late = [], way = 0, told = way }) {
  if (!FASTEST[track.id]) return '';
  if (way > FAR && !(told >= way * SAYS)) return `it went ${Math.round(way)} metres and told of ${Math.round(told)}`;
  if (splits[0] + Math.max(0, (late[0] ?? 0) - EVEN) < START[track.id] * RISES) return `${Math.round(splits[0])} ms from GO to the first gate, from a standstill`;
  const known = legsOf(track), all = stretches({ keys, splits });
  for (let i = 0; i < all.length; i++) {
    let took = 0, needs = 0, pause = Math.max(late[i - 1] ?? 0, late[i] ?? 0);
    for (let j = i; j < all.length; j++) {
      took += all[j][1]; needs += known.get(all[j][0]) ?? 0; pause = Math.max(pause, late[j] ?? 0);
      if (needs >= OVER && took + Math.max(0, pause - EVEN) < needs * LEAST) return `${Math.round(took)} ms from ${i ? keys[i - 1] : 'GO'} to ${keys[j]}, where the quickest needs ${needs}`;
    }
  }
  return '';
}
