// A driver without a browser: follows a track with the real step of shared/drive.js. For lap times, medals and tests. Owner: W14.1.
//   pilot(track, road, { skill: 0..1, branch: 'short', limit: seconds, space }) -> { ms (or null when it never arrived), falls, walls, drifts, top, path: [[x, y, z]] ten a second }
// skill 1: somebody who knows the road and drifts through its bends. 0.5: a good evening. 0: the first time, foot off before every bend and never quite in the middle.
// The same call always answers the same.
import { createCart, placeCart, pushCart, stepCart } from '../shared/drive.js';
import { FEEL } from '../shared/defs/drive.js';
import { axesOf } from '../shared/ribbon.js';
import { backAt, crosses, forks, isFinish, nextGate } from '../shared/track.js';

const DT = 1 / 60;
const DRIFTS = 0.8;                          // from this skill on
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

/** Metres along a ribbon of the place nearest to a point. */
function nearest(ribbon, p) {
  let best = 0, least = Infinity;
  for (let i = 0; i < ribbon.count; i++) { const d = (p.x - ribbon.px[i]) ** 2 + (p.y - ribbon.py[i]) ** 2 + (p.z - ribbon.pz[i]) ** 2; if (d < least) { least = d; best = i; } }
  return best * ribbon.step;
}

export function pilot(track, road, { skill = 1, branch = '', limit = 300, space = null } = {}) {
  const c = placeCart(createCart(), track.grid[0]), run = { gate: 0, lap: 1, branch: '', helped: !!branch }, ax = {}, aim = {}, here = {}, there = {}, path = [], input = { gas: 1, steer: 0, drift: false };
  let started = null, falls = 0, walls = 0, drifts = 0, top = 0, lost = 0, hand = 0;

  /** The angle to a point from where the cart looks, positive to the right, in the plane it drives on. */
  const angleTo = p => {
    const sx = ax.ty * ax.uz - ax.tz * ax.uy, sy = ax.tz * ax.ux - ax.tx * ax.uz, sz = ax.tx * ax.uy - ax.ty * ax.ux, dx = p.x - c.x, dy = p.y - c.y, dz = p.z - c.z;
    return Math.atan2(dx * sx + dy * sy + dz * sz, dx * ax.tx + dy * ax.ty + dz * ax.tz);
  };
  /** How much the road turns within the next metres, positive to the right, radians. */
  const bend = (ribbon, s, far) => {
    ribbon.at(s, here); ribbon.at(s + far, there);
    return Math.asin(clamp(there.tx * here.rx + there.ty * here.ry + there.tz * here.rz, -1, 1));
  };

  for (let i = 0; i < limit * 60; i++) {
    const step = (branch && forks(track, run).find(f => f.branch === branch)) || nextGate(track, run), from = { x: c.x, y: c.y, z: c.z };
    const way = track.branches.find(b => b.id === (run.branch || step.branch)), ribbon = way && !(run.branch && !step.branch && c.ribbon === track.ribbon) ? way.ribbon : track.ribbon;
    axesOf(c.q, ax);
    const speed = Math.abs(c.speed), ahead = 8 + speed * 0.42;
    let turn = 0;
    if (ribbon) {
      const s = c.ribbon === ribbon ? c.s : nearest(ribbon, c);
      const wander = (1 - skill) * 1.9 * Math.sin(i * DT * 1.3);
      // An open road ends: from there the next gate shows the way.
      if (ribbon.closed || s + ahead < ribbon.length - 0.5) ribbon.point(s + ahead, wander, 0, aim); else Object.assign(aim, { x: step.gate.x + step.gate.tx * 6, y: step.gate.y + step.gate.ty * 6, z: step.gate.z + step.gate.tz * 6 });
      turn = bend(ribbon, s, 22);
    } else { aim.x = step.gate.x; aim.y = step.gate.y; aim.z = step.gate.z; }
    const angle = angleTo(aim);

    if (c.drift) {
      // In a drift the nose points into the bend anyway: what counts is where one slides to.
      const v = Math.hypot(c.vx, c.vy, c.vz) || 1, slide = angleTo({ x: c.x + c.vx / v, y: c.y + c.vy / v, z: c.z + c.vz / v }), miss = angle - slide;
      input.steer = clamp((miss * 2.6 * c.drift - 0.62) / 0.8, -1, 1) * c.drift;
      input.drift = !(c.charge >= 1 || miss * c.drift < -0.12 || (turn * c.drift < 0.12 && c.charge > 0.3));
    } else {
      const goal = clamp(angle * 3.2, -1, 1);
      hand += (goal - hand) * (skill >= 1 ? 1 : 0.12 + skill * 0.6);
      input.steer = hand;
      input.drift = skill >= DRIFTS && speed > FEEL.drift.from + 6 && !c.boost && Math.abs(turn) > 0.34 && Math.abs(input.steer) > 0.3 && Math.sign(input.steer) === Math.sign(turn) && c.on === 'road' && !c.spot.gap;
      if (input.drift) drifts++;
    }
    input.gas = 0.72 + 0.28 * Math.min(1, skill * 1.6);
    if (skill < 0.5 && Math.abs(turn) > 0.3 && speed > 19 + skill * 12) input.gas = 0;
    if (Math.abs(angle) > 1.1) input.gas = speed > 6 ? -0.4 : 0.4;
    if (i === 0 && skill >= 1) pushCart(c, FEEL.start, 'start');

    stepCart(c, input, road, space, DT);
    top = Math.max(top, c.speed);
    if (c.bump > 3) walls++;
    if (i % 6 === 0) path.push([c.x, c.y, c.z]);
    if (started === null && crosses(track.gates[0], from, c) >= 0) started = i;
    const t = crosses(step.gate, from, c);
    if (t >= 0) {
      run.gate = step.index; run.lap = step.lap; run.branch = step.branch; lost = 0;
      if (isFinish(track, step)) return { ms: Math.round((i + t - (started ?? 0)) * DT * 1000), falls, walls, drifts, top, path };
    } else if (++lost > 60 * 9 || c.air > 4) { placeCart(c, backAt(track, run)); falls++; lost = 0; hand = 0; }
  }
  return { ms: null, falls, walls, drifts, top, path };
}
