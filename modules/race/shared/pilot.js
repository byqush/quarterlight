// Hands and eyes for a cart nobody sits in: the drivers of the house on the server (server/control/drivers.js) and the pilot of the tests (test/pilot.js) steer with them. They only
// give the input of shared/drive.js, so nobody who drives like this has more speed than a person. Owner: f-drivers, taken out of the pilot of W14.1.
//
// lineOf(ribbon, way) is the line of somebody who knows a road. createPilot(track, { skill, branch, drift }) answers somebody who follows it:
// skill 0: the first time, foot off before every bend and never quite in the middle. 0.5: a good evening in the middle of the road, wheel and pedal. From 0.8 on somebody who knows the
// road: the short way through it, over its pads, and a drift in every bend that is worth one. drift: false: the same person without it. branch: the way they want to take.
import { FEEL } from './defs/drive.js';
import { axesOf } from './ribbon.js';

const DRIFTS = 0.8;                          // from this skill on
const EVERY = 3, KEEPS = 2.1, PULLS = 900;   // the line: metres between two of its points, metres it keeps from the edge, how often it is pulled tight
const EDGE = 1.3;                            // metres from the edge at which a lane ends for somebody who minds the wall
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

/** Metres along a ribbon of the place nearest to a point. */
function nearest(ribbon, p) {
  let best = 0, least = Infinity;
  for (let i = 0; i < ribbon.count; i++) { const d = (p.x - ribbon.px[i]) ** 2 + (p.y - ribbon.py[i]) ** 2 + (p.z - ribbon.pz[i]) ** 2; if (d < least) { least = d; best = i; } }
  return best * ribbon.step;
}

const lines = new Map();
/** The line of somebody who knows a road: a string pulled tight between its edges, over every pad and into the branch `way`. Answers u(s), metres to the right of the middle. */
export function lineOf(ribbon, way = null) {
  const key = `${ribbon.id} ${way?.id ?? ''}`;
  if (lines.has(key)) return lines.get(key);
  const n = Math.round(ribbon.length / EVERY), step = ribbon.length / (ribbon.closed ? n : n - 1), u = new Float64Array(n), at = Array.from({ length: n }, (_, i) => ribbon.at(i * step, {})), fixed = new Uint8Array(n);
  const pin = (i, v) => { u[i] = v; fixed[i] = 1; };
  for (const p of ribbon.pads) for (let i = 0; i < n; i++) if (Math.abs(i * step - p.s) < p.l / 2) pin(i, p.u);
  if (way) { const f = way.ribbon.at(0, {}); at.forEach((a, i) => { if (Math.hypot(a.x - f.x, a.y - f.y, a.z - f.z) < 12) pin(i, (f.x - a.x) * a.rx + (f.y - a.y) * a.ry + (f.z - a.z) * a.rz); }); }
  at.forEach((a, i) => { if (a.uy < 0.7 || ribbon.free[Math.min(ribbon.count - 1, Math.round(i * step / ribbon.step))]) pin(i, 0); });        // a loop is taken in the middle
  for (let k = 0; k < PULLS; k++) for (let i = 0; i < n; i++) {
    if (fixed[i] || !ribbon.closed && (i < 1 || i > n - 2)) continue;
    const a = (i + n - 1) % n, b = (i + 1) % n, f = at[i], p = at[a], q = at[b], most = Math.max(0, f.half - KEEPS);
    const x = (p.x + p.rx * u[a] + q.x + q.rx * u[b]) / 2 - f.x, y = (p.y + p.ry * u[a] + q.y + q.ry * u[b]) / 2 - f.y, z = (p.z + p.rz * u[a] + q.z + q.rz * u[b]) / 2 - f.z;
    u[i] = clamp(x * f.rx + y * f.ry + z * f.rz, -most, most);
  }
  const line = s => { const t = ribbon.wrap(s) / step, i = Math.min(n - 1, Math.floor(t)), j = ribbon.closed ? (i + 1) % n : Math.min(n - 1, i + 1); return u[i] + (u[j] - u[i]) * (t - i); };
  lines.set(key, line);
  return line;
}

export function createPilot(track, { skill = 1, branch = '', drift = true } = {}) {
  const ax = {}, aim = {}, here = {}, there = {}, input = { gas: 1, steer: 0, drift: false }, main = track.ribbon;
  const fork = branch ? track.branches.find(b => b.id === branch) : null, knows = skill >= DRIFTS ? clamp((skill - 0.6) / 0.4, 0, 1) : 0;
  let hand = 0, c = null, line = null, lined = null;
  /** The own line on this ribbon; asked for in every step, so it is kept. */
  const mine = ribbon => { if (lined !== ribbon) { lined = ribbon; line = lineOf(ribbon, ribbon === main ? fork : null); } return line; };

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

  const me = {
    input, drifts: 0,
    /** What it saw last: the ribbon it follows, metres on it, and how much the road turns there, positive to the right. */
    ribbon: null, s: 0, turn: 0,
    /** Somebody else may want a word: lane, metres to the right of the middle, and pull, 0..1, how much that counts against the own line; limit: m/s from which it needs no more pedal; wild: a drift in every bend, for as long as it lasts; edge: see EDGE. */
    lane: 0, pull: 0, limit: Infinity, wild: false, edge: EDGE,
    /** After it was put somewhere. */
    reset() { hand = 0; },
    /** What the hands do in this step. cart: of shared/drive.js. run: { gate, lap, branch }, step: the gate that comes next, see nextGate. t: seconds. */
    think(cart, run, step, t) {
      c = cart;
      const way = track.branches.find(b => b.id === (run.branch || step.branch)), ribbon = way && !(run.branch && !step.branch && c.ribbon === main) ? way.ribbon : main;
      axesOf(c.q, ax);
      const speed = Math.abs(c.speed), ahead = 8 + speed * (knows ? 0.36 : 0.42);
      let turn = 0, s = 0;
      if (ribbon) {
        s = c.ribbon === ribbon ? c.s : nearest(ribbon, c);
        const short = way?.alone && c.ribbon === main && s < 12 ? Math.min(ahead - 3, Math.hypot(c.x - ribbon.px[0], c.y - ribbon.py[0], c.z - ribbon.pz[0]) + s) : 0;      // through the mouth first
        let u = (1 - skill) * 1.9 * Math.sin(t * 1.3) + (knows ? knows * mine(ribbon)(s + ahead) : 0);
        if (me.pull > 0) { const most = ribbon.at(s + ahead, there).half - me.edge; u = clamp(u + (me.lane - u) * me.pull, -most, most); }
        // An open road ends: from there the next gate shows the way.
        if (ribbon.closed || s + ahead - short < ribbon.length - 0.5) ribbon.point(s + ahead - short, u, 0, aim); else { aim.x = step.gate.x + step.gate.tx * 6; aim.y = step.gate.y + step.gate.ty * 6; aim.z = step.gate.z + step.gate.tz * 6; }
        turn = bend(ribbon, s, 22);
      } else { aim.x = step.gate.x; aim.y = step.gate.y; aim.z = step.gate.z; }
      const angle = angleTo(aim), { wild } = me;
      me.ribbon = ribbon; me.s = s; me.turn = turn;

      if (c.drift) {
        // In a drift the nose points into the bend anyway: what counts is where one slides to.
        const v = Math.hypot(c.vx, c.vy, c.vz) || 1;
        there.x = c.x + c.vx / v; there.y = c.y + c.vy / v; there.z = c.z + c.vz / v;
        const miss = angle - angleTo(there);
        input.steer = clamp((miss * 2.6 * c.drift - 0.62) / 0.8, -1, 1) * c.drift;
        input.drift = !(c.charge >= 1 && !wild || miss * c.drift < -0.12 || (turn * c.drift < (wild ? 0.05 : 0.12) && c.charge > 0.3));
      } else {
        const goal = clamp(angle * 3.2, -1, 1);
        hand += (goal - hand) * (skill >= 1 ? 1 : 0.12 + skill * 0.6);
        input.steer = hand;
        input.drift = drift && (skill >= DRIFTS || wild) && speed > FEEL.drift.from + (wild ? 3 : 6) && !c.boost && Math.abs(turn) > (wild ? 0.2 : 0.34) && Math.abs(input.steer) > (wild ? 0.26 : 0.3) && Math.sign(input.steer) === Math.sign(turn) && c.on === 'road' && ax.uy > 0.8 && !c.spot.gap;
        if (input.drift) me.drifts++;
      }
      input.gas = 0.72 + 0.28 * Math.min(1, skill * 1.6);
      if (skill < 0.5 && Math.abs(turn) > 0.3 && speed > 19 + skill * 12) input.gas = 0;
      if (speed > me.limit - 1) input.gas = Math.min(input.gas, Math.max(0, me.limit - speed));
      if (Math.abs(angle) > 1.1) input.gas = speed > 6 ? -0.4 : 0.4;
      return input;
    },
  };
  return me;
}
