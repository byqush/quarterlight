// The best run of every person on every flight: its time, its splits and its way. Kept under that person and sent to nobody else. Owner: W03.5.
import { MSG } from '../../shared/ids.js';
import { STEP, packPath } from '../../shared/defs/course.js';

/** Raise it when the flights are laid differently: an old ghost would run through walls. */
export const LAYOUT = 1;

export function createGhosts(k) {
  const scope = userId => `user:${userId}`, key = course => `run:${course}`;

  /** { ms, splits, path, at } or null. */
  function best(userId, course) {
    const run = k.store.get(scope(userId), key(course), null);
    return run?.layout === LAYOUT ? run : null;
  }
  /** places: flat [x, y, z, yaw, mode, ...], one every STEP ms. */
  function keep(userId, course, { ms, splits, places }) {
    k.store.set(scope(userId), key(course), { layout: LAYOUT, ms, splits, path: packPath(places), at: k.now() });
  }
  /** Sends a person their own best run, unless this browser has it already. sent: course -> ms, kept with the body in the room. */
  function show(p, course, run, sent) {
    if (!run || sent[course] === run.ms) return;
    sent[course] = run.ms;
    p.send(MSG.ghost, { course, step: STEP, path: run.path });
  }
  return { best, keep, show };
}
