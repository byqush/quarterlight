// Where a run has lost most: its splits, put together by the bends that have a name, beside those of the best run or of a medal. The server asks this at the finish; the tests ask
// it about runs that were slowed on purpose. A track without names (the roads of builders) has no answer.
import { PACE } from './defs/pace.js';
import { nextGate } from './track.js';

const LEAST = 100;                           // ms: less than this is not worth a word
const START = 'at the start', CHUTE = 'in the service chute', AROUND = 'on the long way round', STOP = 'the lay-by';

/** The name of a split, so that two runs find the same place in each other: lap, branch and the gate it was taken at. run: { lap, branch, gate }. */
export const splitKey = run => `${run.lap}${run.branch}:${run.gate}`;
const read = key => { const [, lap, branch, gate] = /^(\d+)(.*):(\d+)$/.exec(key); return { lap: Number(lap), branch, gate: Number(gate) }; };

const phrase = p => `${p.at} ${p.name}`;
/** Every phrase a track can answer, in the order in which one comes to them. PACE is written in this order. */
export const phrasesOf = track => [START, ...track.places.map(phrase)];

/** Where the stretch between two gates belongs: by its middle, because a gate stands where a name begins. */
function placeOf(track, from, to) {
  const way = track.branches.find(b => b.id === to.branch) ?? track.branches.find(b => b.id === from.branch);
  if (way?.need) return CHUTE;
  const gates = to.branch ? way.gates : track.gates, a = from.branch ? way.gates[from.gate].s : track.gates[from.gate].s, b = !to.branch && to.gate === 0 ? track.length : gates[to.gate].s, middle = (a + b) / 2;
  const p = track.places.findLast(q => q.s <= middle);
  return p ? phrase(p) : from.lap === 1 ? START : phrase(track.places.at(-1));
}
const short = where => where.replace(/^\w+ (the )?(service )?/, '');
/**
 * What a driver reads at a gate: { bend: 'Spoon', the one that has just been driven, begins: the one that begins at this gate, or '' }. was, now: { lap, branch, gate } of a run at
 * two gates one after the other. Without names, null.
 */
export function bendAt(track, was, now) {
  if (!track.places?.length) return null;
  const next = now.branch ? null : nextGate(track, now), here = placeOf(track, was, now), there = next ? placeOf(track, now, { lap: next.lap, branch: '', gate: next.index }) : here;
  return { bend: short(here), begins: there === here ? '' : short(there) };
}
/** { by: Map phrase -> ms, around: did it take the way that not everybody has }. run: { keys, splits }. */
export function sumsOf(track, { keys, splits }) {
  const by = new Map();
  let from = { lap: 1, branch: '', gate: 0 }, at = 0;
  keys.forEach((key, i) => {
    const to = read(key), where = placeOf(track, from, to);
    by.set(where, (by.get(where) ?? 0) + splits[i] - at);
    from = to; at = splits[i];
  });
  return { by, around: by.has(CHUTE) };
}
/** The names along which the service chute runs: a run through it and one on the road can only be compared there as a whole. */
function besides(track) {
  const way = track.branches.find(b => b.need);
  if (!way) return [];
  const a = track.gates[way.from].s, b = track.gates[way.to].s;
  return track.places.filter((p, i) => p.s < b && (track.places[i + 1]?.s ?? track.length) > a).map(phrase);
}
function together(track, { by }) {
  const out = new Map(by), all = [CHUTE, ...besides(track)];
  let ms = 0;
  for (const where of all) { ms += out.get(where) ?? 0; out.delete(where); }
  out.set(AROUND, ms);
  return out;
}

/**
 * { where: 'in the Spoon', ms, than: '' (my best run) or the medal } for the place where most was lost, { where: '', ms: 0, than } when nothing was, or null when there is nothing to
 * hold it against. run: { keys, splits, helped, medal }, best: { keys, splits } of the best run before it, or null.
 */
export function lostIn(track, run, best) {
  if (!track.places?.length || !run.keys?.length) return null;
  const than = best?.keys ? '' : { '': 'bronze', bronze: 'silver', silver: 'gold' }[run.medal];
  if (than === undefined || than && !PACE[track.id]) return null;
  const mine = sumsOf(track, run), other = than ? { by: new Map(phrasesOf(track).map((where, i) => [where, PACE[track.id][than][i]])), around: false } : sumsOf(track, best);
  const apart = mine.around !== other.around, a = apart ? together(track, mine) : mine.by, b = apart ? together(track, other) : other.by;
  // Whoever has stopped for somebody has not lost that time, nor what it took to brake for it.
  const stop = run.helped ? track.places.findIndex(p => p.name === STOP) : -1, spared = stop < 0 ? [] : [AROUND, ...track.places.slice(Math.max(0, stop - 1), stop + 1).map(phrase)];
  let where = '', ms = LEAST;
  for (const [name, time] of a) {
    if (!b.has(name) || spared.includes(name)) continue;
    if (time - b.get(name) >= ms) { where = name; ms = time - b.get(name); }
  }
  return { where, ms: where ? Math.round(ms) : 0, than };
}
