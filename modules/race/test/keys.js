// Somebody with a keyboard, without a browser: keys that are full on or off, hands that are late, a wheel that is always a little wrong. pilot.js knows the road too well to
// show where people slide wide; this one shows it. The same call always answers the same.
//   keysOn(track, road, { late, near, drifts, way }, space) -> { ms or null, up: how often it climbed the branch, over: how often it came through it, falls }
// late: steps of 1/60 s between eye and hand. near: metres it looks ahead at rest. drifts: whether it knows the drift. way: the branch it wants to take, or null: then it always wants the road.
import { createCart, placeCart, pushCart, stepCart } from '../shared/drive.js';
import { FEEL } from '../shared/defs/drive.js';
import { axesOf } from '../shared/ribbon.js';
import { backAt, crosses, forks, isFinish, nextGate } from '../shared/track.js';
import { lineOf } from './pilot.js';

const DT = 1 / 60, LIMIT = 200;              // seconds a race may take
const KEEPS = 0.9;                           // how much of the good line it dares
const AIR = 1.9, GROUND = 36;                // seconds in the air, steps on the ground: then it is put back, as in client/drive.js

export function keysOn(track, road, { late = 4, near = 8, drifts = true, way = null } = {}, space = null) {
  const main = track.ribbon, line = lineOf(main), c = placeCart(createCart(), track.grid[0]), run = { gate: 0, lap: 1, branch: '' }, ax = {}, aim = {}, here = {}, there = {}, queue = [];
  const fork = way ? track.gates[way.from].s : 0;
  let wish = { gas: 1, steer: 0, drift: false }, drift = 0, since = 0, started = null, lost = 0, off = 0, falls = 0, up = 0, over = 0, high = false;

  const angle = (x, y, z) => { const rx = ax.ty * ax.uz - ax.tz * ax.uy, ry = ax.tz * ax.ux - ax.tx * ax.uz, rz = ax.tx * ax.uy - ax.ty * ax.ux; return Math.atan2(x * rx + y * ry + z * rz, x * ax.tx + y * ax.ty + z * ax.tz); };
  const beside = r => { let best = 0, least = Infinity; for (let i = 0; i < r.count; i++) { const d = (c.x - r.px[i]) ** 2 + (c.z - r.pz[i]) ** 2; if (d < least) { least = d; best = i; } } return best * r.step; };
  function hands(now) {
    const own = way || c.ribbon === main, ribbon = own ? c.ribbon : main, s = own ? c.s : beside(main), speed = Math.hypot(c.vx, c.vy, c.vz), far = speed * 0.38 + near, out = { gas: 1, steer: 0, drift: false };
    ribbon.point(ribbon.closed ? ribbon.wrap(s + far) : Math.min(ribbon.length, s + far), ribbon === main ? line(s + far) * KEEPS : 0, 0, aim);
    if (way && ribbon === main && s > fork - 30 && s < fork + 26) { const r = way.ribbon, a = beside(r); r.point(a > 0.5 ? a + far * 0.55 : Math.max(0.5, far - Math.hypot(c.x - r.px[0], c.z - r.pz[0])), 0, 0, aim); }
    axesOf(c.q, ax);
    const goal = angle(aim.x - c.x, aim.y - c.y, aim.z - c.z), slide = speed > 3 ? angle(c.vx, c.vy, c.vz) : 0;
    ribbon.at(s, here); ribbon.at(ribbon.closed ? s + 22 : Math.min(ribbon.length, s + 22), there);
    const turn = Math.asin(Math.max(-1, Math.min(1, there.tx * here.rx + there.ty * here.ry + there.tz * here.rz)));
    if (drift) {
      const miss = (goal - slide) * drift, long = now - since;
      if (miss > 0.12) out.steer = drift; else if (miss < -0.05) out.steer = -drift;
      if (miss < -0.2 || (turn * drift < 0.12 && long > 0.35) || long > 1.5) drift = 0; else out.drift = true;
      return out;
    }
    if (Math.abs(goal) > 0.05) out.steer = Math.sign(goal);
    if (drifts && Math.abs(turn) > 0.36 && Math.abs(goal) > 0.09 && Math.sign(goal) === Math.sign(turn) && speed > 17 && speed < 33 && here.uy > 0.8 && now - since > 0.7) { drift = Math.sign(turn); since = now; out.drift = true; }
    return out;
  }

  pushCart(c, FEEL.start, 'start');
  for (let i = 0; i < LIMIT / DT; i++) {
    if (i % 2 === 0 && c.ribbon) queue.push([i + late, hands(i * DT)]);
    while (queue.length && queue[0][0] <= i) wish = queue.shift()[1];
    const from = { x: c.x, y: c.y, z: c.z };
    stepCart(c, wish, road, space, DT);
    if (c.on === 'road') { const climbs = c.ribbon !== main && c.y > main.py[0] + 2 && c.s < c.ribbon.length / 2; if (climbs && !high) up++; high = climbs || high && c.ribbon !== main; }
    if (started === null && crosses(track.gates[0], from, c) >= 0) started = i;
    const step = [...forks(track, run).filter(f => f.allowed), nextGate(track, run)].find(f => crosses(f.gate, from, c) >= 0);
    off = c.on === 'world' ? off + 1 : 0;
    if (step) {
      if (step.branch) over++;
      run.gate = step.index; run.lap = step.lap; run.branch = step.branch; lost = 0;
      if (isFinish(track, step)) return { ms: Math.round((i - started) * DT * 1000), up, over, falls };
    } else if (++lost > 720 || off > GROUND || c.air > AIR) { placeCart(c, backAt(track, run)); falls++; lost = off = 0; drift = 0; high = false; }
  }
  return { ms: null, up, over, falls };
}
