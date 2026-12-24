// Things that click together. The ghost asks its definition where it may stand: snap(at, props) -> { x, y, z, yaw, joint } or null for "where it was".
//   at      { type, data, scale, x, y, z, yaw, spin }  where it would stand freely; spin: how far the player has turned it, in radians
//   props   everything that stands in the world, only for reading. It is asked again when the ghost or one of them has moved, not in every frame.
//   y may be left out: then it stands on the ground of its new place. joint [x, y, z] may be given: there a small light shows where the two meet.
// Things that stand shoulder to shoulder (spot.js, joins) have the one below without asking for it: end to end, and thin ones around a corner too.
import { TONE } from '../../shared/ids.js';
import { joins, snapTo, tidy, wrap } from './spot.js';

const QUARTER = Math.PI / 2, AROUND = [0, 1, -1];          // straight on first, then around the two corners
const PULL = 1.1;                      // metres from where it would stand freely to where it clicks on, at most half of its length
const THIN = 0.3;                      // metres of depth up to which two of them make a clean corner with their ends in one place
const LEVEL = 1.6;                     // metres one may stand higher than its neighbour
const DOWN = 5;                        // metres below its neighbour in which the ground is looked for

/** Where another one of the same kind goes on at an end of those that stand. Turned by one step it goes on at that angle, so a row becomes a curve. */
export function endToEnd(at, props, size) {
  const long = size[0] * at.scale, half = long / 2, kink = at.spin - snapTo(at.spin, QUARTER), turns = size[2] * at.scale <= THIN ? AROUND : [0];
  let best = null, least = Math.min(PULL, half);
  for (const p of props) {
    if (p.type !== at.type || Math.abs(p.scale - at.scale) > 1e-3 || Math.abs(p.y - at.y) > LEVEL || Math.hypot(p.x - at.x, p.z - at.z) > long + PULL) continue;
    for (const side of [1, -1]) {
      const ex = p.x + Math.cos(p.yaw) * side * half, ez = p.z - Math.sin(p.yaw) * side * half;
      for (const turn of turns) {
        const yaw = p.yaw + turn * QUARTER + kink, x = ex + Math.cos(yaw) * side * half, z = ez - Math.sin(yaw) * side * half, far = Math.hypot(x - at.x, z - at.z);
        if (far >= least - 1e-6 || props.some(q => q.type === at.type && Math.hypot(q.x - x, q.z - z) < long * 0.2 && Math.abs(q.y - at.y) < LEVEL)) continue;
        least = far;
        best = { x, z, yaw, joint: [ex, p.y, ez] };
      }
    }
  }
  return best;
}

/** floor(x, y, z, far) and inside(x, y, z) as in things.js. */
export function createJoin(app, core, { floor, inside }) {
  const { bus, props, audio } = app, was = { type: '', x: NaN, y: 0, z: 0, yaw: 0, spin: 0, scale: 0, data: null }, broken = new Set(), light = { min: [0, 0, 0], max: [0, 0, 0] };
  let list = null, to = null, place = '';
  const changed = () => { list = null; };
  for (const evt of ['prop:add', 'prop:update', 'prop:remove', 'world:enter', 'world:leave']) bus.on(evt, changed);

  function ask(def, at) {
    const hook = typeof def.snap === 'function' ? def.snap : joins(def) ? endToEnd : null;
    if (!hook || broken.has(def.id)) return null;
    let next = null;
    try { next = hook(at, list, def.size ?? [1, 1, 1]); } catch (err) { broken.add(def.id); app.log.error(`snap() of the thing "${def.id}" failed`, err); return null; }
    if (!next || ![next.x, next.z, next.yaw].every(Number.isFinite)) return null;
    const y = Number.isFinite(next.y) ? next.y : floor(next.x, (next.joint?.[1] ?? at.y) + 1.5, next.z, DOWN);
    if (y === null || !inside(next.x, y + 0.01, next.z)) return null;
    return { x: tidy(next.x), y: tidy(y), z: tidy(next.z), yaw: wrap(next.yaw), joint: Array.isArray(next.joint) ? next.joint : null };
  }

  function show(def, scale) {
    const now = to ? `${to.x} ${to.y} ${to.z}` : '';
    if (now === place) return;
    if (now) audio.play('ui:hover', { rate: 1.3 });
    place = now;
    if (!to?.joint) { core.frames.set('things.joint', null); return; }
    const [x, y, z] = to.joint, h = (def.size?.[1] ?? 1) * scale;
    for (let i = 0; i < 3; i++) { light.min[i] = [x - 0.08, Math.min(y, to.y), z - 0.08][i]; light.max[i] = [x + 0.08, Math.max(y, to.y) + h, z + 0.08][i]; }
    core.frames.set('things.joint', light, { color: TONE.bulb, exact: true, width: 0.8 });
  }

  return {
    get on() { return to !== null; },
    /** Moves the free place in `spot` (see spotFor) to where the thing clicks on. True when it did. */
    apply(def, spot, { spin, scale, data }) {
      const same = list && was.type === def.id && was.x === spot.x && was.y === spot.y && was.z === spot.z && was.yaw === spot.yaw && was.spin === spin && was.scale === scale && was.data === data;
      if (!same) {
        list ??= props.all();
        Object.assign(was, { type: def.id, x: spot.x, y: spot.y, z: spot.z, yaw: spot.yaw, spin, scale, data });
        to = ask(def, { ...was });
        show(def, scale);
      }
      if (!to) return false;
      spot.x = to.x; spot.y = to.y; spot.z = to.z; spot.yaw = to.yaw; spot.ok = true; spot.why = '';
      return true;
    },
    clear() { if (place) core.frames.set('things.joint', null); to = null; place = ''; was.type = ''; },
  };
}
