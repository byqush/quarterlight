// A driver without a browser: follows a track with the real step of shared/drive.js. For lap times, medals and tests. The hands are those of shared/pilot.js. Owner: W14.1.
//   pilot(track, road, { skill: 0..1, branch: 'short', limit: seconds, space, drift, slow: { from, to }, look }) -> { ms (or null when it never arrived), falls, walls, drifts, top,
//   path: [[x, y, z]] ten a second, first: ms from GO to the first gate, splits: [ms], keys: the names of the splits as in shared/places.js }
// skill, branch, drift: see shared/pilot.js. slow: metres on the main ribbon where it crawls.
// tow: somebody to sit behind, all the way. wild: a drift in every bend. pushed: something pushes from GO to the finish, which nothing does.
// look(cart, run, seconds, input) after every step. The same call always answers the same.
// held(track, road, { slot, steer, limit }) -> ms or null: somebody who holds the pedal down and does nothing else, or holds the wheel over as well.
import { createCart, placeCart, pushCart, stepCart } from '../shared/drive.js';
import { FEEL } from '../shared/defs/drive.js';
import { createPilot, lineOf } from '../shared/pilot.js';
import { splitKey } from '../shared/places.js';
import { backAt, crosses, forks, isFinish, nextGate } from '../shared/track.js';

export { lineOf };
const DT = 1 / 60;

export function pilot(track, road, { skill = 1, branch = '', limit = 300, space = null, drift = true, slow = null, look = null, tow = false, wild = false, pushed = false } = {}) {
  const c = placeCart(createCart(), track.grid[0]), run = { gate: 0, lap: 1, branch: '', helped: !!branch }, path = [], splits = [], keys = [], me = createPilot(track, { skill, branch, drift });
  me.wild = wild;
  let started = null, first = 0, falls = 0, walls = 0, top = 0, lost = 0;
  for (let i = 0; i < limit * 60; i++) {
    const step = (branch && forks(track, run).find(f => f.branch === branch)) || nextGate(track, run), from = { x: c.x, y: c.y, z: c.z }, input = me.think(c, run, step, i * DT);
    if (slow && me.ribbon === track.ribbon && me.s > slow.from && me.s < slow.to && Math.abs(c.speed) > 9) { input.gas = -1; input.drift = false; }
    input.tow = tow;
    if (i === 0 && skill >= 1) pushCart(c, FEEL.start, 'start');
    if (pushed) c.boost = Math.max(c.boost, 0.2);

    stepCart(c, input, road, space, DT);
    look?.(c, run, i * DT, input);
    top = Math.max(top, c.speed);
    if (c.bump > 3) walls++;
    if (i % 6 === 0) path.push([c.x, c.y, c.z]);
    if (started === null && crosses(track.gates[0], from, c) >= 0) started = i;
    const t = crosses(step.gate, from, c);
    if (t >= 0) {
      run.gate = step.index; run.lap = step.lap; run.branch = step.branch; lost = 0;
      first ||= Math.round((i + t) * DT * 1000);
      splits.push(Math.round((i + t - (started ?? 0)) * DT * 1000)); keys.push(splitKey(run));
      if (isFinish(track, step)) return { ms: splits.at(-1), falls, walls, drifts: me.drifts, top, path, first, splits, keys };
    } else if (++lost > 60 * 9 || c.air > 4) { placeCart(c, backAt(track, run)); falls++; lost = 0; me.reset(); }
  }
  return { ms: null, falls, walls, drifts: me.drifts, top, path, splits, keys };
}

export function held(track, road, { slot = 0, steer = 0, limit = 200, space = null } = {}) {
  const c = placeCart(createCart(), track.grid[slot]), run = { gate: 0, lap: 1, branch: '' };
  let started = null, lost = 0;
  for (let i = 0; i < limit * 60; i++) {
    const step = nextGate(track, run), from = { x: c.x, y: c.y, z: c.z };
    stepCart(c, { gas: 1, steer, drift: false }, road, space, DT);
    if (started === null && crosses(track.gates[0], from, c) >= 0) started = i;
    const t = crosses(step.gate, from, c);
    if (t >= 0) { run.gate = step.index; run.lap = step.lap; lost = 0; if (isFinish(track, step)) return Math.round((i + t - started) * DT * 1000); }
    else if (++lost > 60 * 9 || c.air > 4) { placeCart(c, backAt(track, run)); lost = 0; }
  }
  return null;
}
