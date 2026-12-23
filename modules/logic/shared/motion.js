// Motion as a pure function of server time. The server and every browser call the same functions with the same numbers,
// so a door, a lift and the people on it are in the same place everywhere, whatever the line is like.
//
// A track is what a mover publishes in its state: a few legs [t0, ms, from, to], oldest first. Progress runs from 0 to 1.
// A new leg starts LEAD_MS in the future; until then everybody still follows the old one, so nothing ever jumps.
// Legs that are over stay in the track for KEEP_MS: bodies of other people are drawn a little in the past, and they must find
// the mover where it was then.

const KEEP_MS = 1000;
const LEGS = 8;                                           // more decisions than this in a second only come from a wild circuit

export const clamp01 = v => (v < 0 ? 0 : v > 1 ? 1 : v);
/** Soft start and stop. */
export const ease = k => k * k * (3 - 2 * k);

/** Progress of a track at server time t, 0..1. Without a track: rest. */
export function progress(track, t, rest = 0) {
  if (!track?.length) return rest;
  let leg = track[0];
  for (let i = 1; i < track.length; i++) if (track[i][0] <= t) leg = track[i];
  const [t0, ms, from, to] = leg;
  if (t <= t0) return from;
  return t >= t0 + ms ? to : from + (to - from) * ease((t - t0) / ms);
}

/** The track after deciding at `start` to go to `to`. fullMs is the time for the whole way; a mover that turns round half way needs half of it. */
export function headFor(track, to, start, fullMs, rest = 0) {
  const from = progress(track, start, rest), leg = [Math.round(start), Math.max(1, Math.round(Math.abs(to - from) * fullMs)), from, to];
  if (!track?.length) return [leg];
  let first = 0;                                          // a leg can go once the next one has been running for a while
  while (first < track.length - 1 && track[first + 1][0] <= start - KEEP_MS) first++;
  return [...track.slice(Math.max(first, track.length + 1 - LEGS)), leg];
}
/** Server time at which the last leg is over. */
export const arrival = track => (track?.length ? track[track.length - 1][0] + track[track.length - 1][1] : 0);

/** There and back for ever: rests `wait` ms at both ends, needs `ms` for one way. `phase` is the running time in ms. Returns 0..1. */
export function shuttle(phase, ms, wait) {
  const round = 2 * (ms + wait), p = ((phase % round) + round) % round;
  if (p < wait) return 0;
  if (p < wait + ms) return ease((p - wait) / ms);
  if (p < 2 * wait + ms) return 1;
  return 1 - ease((p - 2 * wait - ms) / ms);
}

/**
 * Running time of something that can be switched on and off. run is { on, t0, at, was }: at = running time in ms collected when it was
 * last switched, at t0. was: how it ran before, which holds until t0; null means it had never been switched.
 */
export function phase(run, t) {
  if (!run) return t;                                     // never switched: everybody agrees on the clock itself
  if (t < run.t0 && run.was !== undefined) return phase(run.was, t);
  return run.on ? run.at + Math.max(0, t - run.t0) : run.at;
}
/** The state after switching at server time `start`. */
export function switched(run, on, start) {
  return { on, t0: Math.round(start), at: phase(run, Math.round(start)), was: before(run, start - KEEP_MS, LEGS) };
}
/** The history of a switch, without what is too old to matter. */
function before(run, since, left) {
  if (!run) return null;
  const { on, t0, at, was } = run;
  return was === undefined || t0 <= since || left <= 0 ? { on, t0, at } : { on, t0, at, was: before(was, since, left - 1) };
}
