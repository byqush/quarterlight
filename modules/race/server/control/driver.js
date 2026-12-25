// One driver of the house at the wheel: the step of shared/drive.js, the hands of shared/pilot.js, and a temper one can see. It knows no room and no race, so the tests drive it in
// Node. Who drives when, against whom, and what they say: drivers.js. Owner: f-drivers.
//
// Everything that happens to a person happens to them: they are bumped, sit in a wake, fall off the road, are hit by a coin and are put back at the last gate.
import { FEEL } from '../../shared/defs/drive.js';
import { OBSTACLES } from '../../shared/defs/tracks.js';
import { createCart, knockCart, meetCarts, placeCart, pushCart, stepCart } from '../../shared/drive.js';
import { AGAIN, at as whereIs, touch } from '../../shared/obstacles.js';
import { createPilot } from '../../shared/pilot.js';
import { axesOf } from '../../shared/ribbon.js';
import { backAt, metres, nextGate, onTrack } from '../../shared/track.js';
import { FOLLOWS, planOf, skillFor } from './pace.js';

export const DT = 1 / 60;
const LOOKS = 3;                             // steps between two looks at the road and at the others: once a tick is as quick as anybody, and costs a third
const LOST = { air: 1.9, ground: 1.7, still: 4 };      // seconds off the road, as in client/drive.js, and without getting on, until one is put back
const CAREFUL = 7;                           // seconds after that in which even the wildest stays in the middle
const LINED_UP = 3.5;                        // seconds in which nobody cuts across the grid
const NEAR = 32;                             // metres around them in which others matter
const REST = [15, 27];                       // m/s: somebody ahead of the plan never crawls, unless beside somebody who does, and nobody needs less than the top without a reason
const SEES = 58, PAST = 5;                   // metres ahead in which they look for what moves on the Mile, and from here on they look at the next one
const STANDS = 34;                           // metres ahead in which they see that something stands in the way
const ASIDE = 3.6;                           // metres beside the middle: there a coin or a bob on the other half passes them
const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);

/**
 * who: of defs/drivers.js, pose: where they stand until GO, rnd() -> 0..1. Fields: cart (state of shared/drive.js), run { gate, lap, branch }, news: what just happened, '' | 'wall' |
 * 'bump' | 'hit' | 'back' | 'wake', read once by drivers.js.
 */
export function createDriver({ who, track, road, space = null, pose, rnd = Math.random }) {
  const c = placeCart(createCart(), pose), run = { gate: 0, lap: 1, branch: '', helped: false }, { temper } = who, plan = planOf(track, road), ax = {}, f = {}, state = {}, push = [0, 0, 0];
  const others = [], spot = {}, keen = createPilot(track, { skill: temper.knows ? 1 : 0.92 }), total = track.length * track.laps, late = temper.sleeps ? temper.sleeps[0] + (temper.sleeps[1] - temper.sleeps[0]) * rnd() : 0.06 + rnd() * 0.26, mood = rnd() * 6;
  let hands = keen, base = keen, target = 0, awake = false, far = 0, best = 0, slow = 0, off = 0, safe = 0, careful = 0, again = 0, lift = 0, lane = 0, pull = 0, stop = null, u0 = 0, count = 0, back = 0, tries = 0, beat = 0;
  const g = {};
  road.near(pose.x, pose.y, pose.z, spot); u0 = spot.u ?? 0;
  /** The wildest drift everywhere, and who never lifts goes to the very edge. */
  const taught = p => { p.wild = temper.wild; if (!temper.lifts) p.edge = 0.3; return p; };
  taught(keen);

  const me = {
    who, cart: c, run, news: '', late,
    /** metres since the line, on the last look. */
    get far() { return far; },
    /** Seconds ahead of the plan, negative when behind it. */
    ahead: 0,
    /** The time to finish in, ms. */
    aim(ms) {
      if (Math.abs(ms - target) < 40) return;
      target = ms;
      const skill = Math.max(temper.knows, skillFor(track, ms));
      if (base === keen || Math.abs(skill - base.skill) > 0.08) { base = taught(createPilot(track, { skill })); base.skill = skill; hands = base; }
    },
    get target() { return target; },
    /** Through the finish: they roll out and stop beside the road, so many metres behind the line, on this side of it. */
    park(metresOn, side) { stop = { at: metresOn, side, done: false, from: c.s, gone: 0 }; keen.wild = false; },
    get parked() { return stop?.done === true; },
    get finished() { return stop !== null; },

    /** One step. t: seconds since GO, now: ms of the server, all: [{ x y z vx vy vz, person }] of everybody in the race who can be touched, this cart among them. */
    step(t, now, all) {
      if (t < late || stop?.done) return;
      if (!awake) { awake = true; if (temper.sleeps) me.news = 'wake'; if (rnd() < who.strong) pushCart(c, FEEL.start, 'start'); }
      const next = nextGate(track, run) ?? { gate: track.gates.at(-1), branch: '' };         // behind the finish of an open road only the road goes on
      if (beat++ % LOOKS === 0) { company(all); look(t, now, DT * LOOKS); }
      hands.lane = lane; hands.pull = pull;
      const input = hands.think(c, run, next, t + mood);
      if (lift > 0) { lift -= DT; input.gas = Math.min(input.gas, 0); }
      if (careful > 0) { careful -= DT; input.drift = false; }
      // Nose against something that will not go away: back a little, and round it.
      if (back > 0) { back -= DT; input.gas = -0.8; input.steer = 0; input.drift = false; } else if (slow > 1 && count && Math.abs(c.speed) < 1.5 && careful < CAREFUL * 0.8) { back = 1.1; slow = 0; tries++; }
      if (stop) roll(input);
      input.tow = false;
      if (!stop && count) meet(input);
      stepCart(c, input, road, c.on === 'road' ? null : space, DT);
      if (c.bump > (temper.lifts ? 6 : 3) && !stop) me.news ||= 'wall';
      if (track.id === 'mile' && !stop && now > safe) dodge(now);
      if (!stop) lost();
    },
  };

  /** Those who are near enough to matter. */
  function company(all) {
    count = 0;
    if (again > 2 && careful > 0) return;                                              // the whole road is shut, again and again: then they go through
    for (const o of all) if (o !== c && Math.abs(o.x - c.x) < NEAR && Math.abs(o.z - c.z) < NEAR && Math.abs(o.y - c.y) < NEAR) others[count++] = o;
  }
  /** Where they want to be on the road, and how much they need the pedal. */
  function look(t, now, dt) {
    const { s, turn, ribbon } = hands;
    let want = 0, much = 0, quick = 7;                                                // metres per second from lane to lane
    if (stop) { ribbonAt(ribbon ?? track.ribbon, s); want = stop.side * (f.half - 1.5); much = 1; } else {
      far = metres(track, run, c);
      const done = clamp(far / total, 0, 1), left = temper.sleeps ? (late + 1.2 * Math.sin(done * Math.PI)) * (1 - done) : 0;
      const e = me.ahead = plan.at(far) * target / plan.total / 1000 - t + left + 0.35 * Math.sin(t / 5 + mood) * (1 - done);
      if (hands === base && e < -0.5) hands = keen; else if (hands === keen && e > 0.15) hands = base;
      hands.limit = e > 0 ? clamp(REST[1] - e * (temper.lifts ? 14 : 6), Math.min(REST[0], total / target * 700), REST[1]) : Infinity;
      if (temper.wild) hands.wild = e < (hands.wild ? 0.9 : 0.3);                                  // a drift pays, so whoever is far too early leaves one out
      if (ribbon === track.ribbon) {
        ribbonAt(ribbon, s);
        // The wall does the braking: out of the bend as far as the road goes, and a little farther.
        if (!temper.lifts && Math.abs(turn) > 0.3 && f.rim && careful <= 0) { want = -Math.sign(turn) * f.half; much = clamp(0.34 + e * 0.3, 0.2, 0.7); }
        if (t < LINED_UP) { want = u0; much = 1 - t / LINED_UP * 0.7; }
        const around = beside(t);
        if (around) { want = around.u; much = around.much; }
        const free = track.id === 'mile' && !run.branch ? gap(s, now) : null;
        if (free !== null) { want = free; much = 1; quick = 11; }
      }
      if (careful > 0) { want = 0; much = 1; }
    }
    if (much > 0 && pull < 0.05) lane = clamp(c.u, -8, 8);
    lane += clamp(want - lane, -quick * dt, quick * dt);
    pull += clamp(much - pull, -1.6 * dt, 2.6 * dt);
  }
  const ribbonAt = (ribbon, s) => ribbon.at(s, f);

  const way = { u: 0, much: 0 };
  /** Carts that stand about ahead: the lane between them that is nearest and wide enough, or null when nothing stands there. */
  function round() {
    let any = false, best = null, least = Infinity;
    const stands = o => { const dx = o.x - c.x, dy = o.y - c.y, dz = o.z - c.z, ahead = dx * ax.tx + dy * ax.ty + dz * ax.tz; return ahead > -1 && ahead < STANDS && Math.hypot(o.vx, o.vy, o.vz) < 2 && Math.abs(dx * ax.ux + dy * ax.uy + dz * ax.uz) < 3; };
    const lane = o => { track.ribbon.at(hands.s + Math.max(0, (o.x - c.x) * ax.tx + (o.y - c.y) * ax.ty + (o.z - c.z) * ax.tz), g); return (o.x - g.x) * g.rx + (o.y - g.y) * g.ry + (o.z - g.z) * g.rz; };
    for (let u = -f.half + 1.1; u <= f.half - 1; u += 0.4) {
      let free = Infinity;
      for (let i = 0; i < count; i++) if (stands(others[i])) { any = true; free = Math.min(free, Math.abs(lane(others[i]) - u)); }
      const cost = Math.abs(u - c.u) + Math.max(0, 2.1 - free) * 20;
      if (cost < least) { least = cost; best = u; }
    }
    return any ? best : null;
  }
  /** Somebody slower ahead is passed on the side with more room; whoever has manners lets somebody quicker by. Null: nobody is in the way. */
  function beside(t) {
    if (!count) return null;
    axesOf(c.q, ax);
    const rx = ax.ty * ax.uz - ax.tz * ax.uy, ry = ax.tz * ax.ux - ax.tx * ax.uz, rz = ax.tx * ax.uy - ax.ty * ax.ux;
    const still = t < LINED_UP ? null : round();
    if (still !== null) { way.u = still; way.much = 1; return way; }
    let near = Infinity;
    for (let i = 0; i < count; i++) {
      const o = others[i], dx = o.x - c.x, dy = o.y - c.y, dz = o.z - c.z, ahead = dx * ax.tx + dy * ax.ty + dz * ax.tz, aside = dx * rx + dy * ry + dz * rz, up = dx * ax.ux + dy * ax.uy + dz * ax.uz;
      if (Math.abs(up) > 2.5 || Math.abs(aside) > 2.6) continue;
      const theirs = o.vx * ax.tx + o.vy * ax.ty + o.vz * ax.tz, closing = c.speed - theirs;
      if (ahead > 1.9 && ahead < near && Math.abs(aside) < 2 && (closing > 1.2 || ahead < 4) && ahead < 5 + Math.max(0, closing) * 1.1) {
        near = ahead;
        const u = c.u + aside, side = Math.abs(u) > 0.8 ? -Math.sign(u) : aside > 0 ? -1 : 1;
        way.u = u + side * 2.5; way.much = 0.95;
      } else if (near === Infinity && temper.gives && o.person && ahead < -1.6 && ahead > -11 && theirs > c.speed - 1) { near = 30; way.u = c.u + aside - (aside > 0 ? 2.6 : -2.6); way.much = 0.8; }
      else if (near === Infinity && temper.lifts && Math.abs(ahead) <= 1.9) { near = 29; way.u = c.u - Math.sign(aside || 1) * 0.9; way.much = 0.7; }
    }
    if (near === Infinity) return null;
    way.u = clamp(way.u, -f.half + 1.3, f.half - 1.3);
    return way;
  }

  /** The free half of the road before a coin, a bob or a punch, as it will be when they get there. Not everybody looks. Null: nothing to mind. */
  function gap(s, now) {
    for (let i = 0; i < OBSTACLES.length; i++) {
      const o = OBSTACLES[i], ds = o.s - s;
      if (ds < PAST || ds > SEES) continue;
      if ((i * 0.37 + mood) % 1 > temper.minds) continue;
      const then = now + ds / Math.max(6, Math.abs(c.speed)) * 1000, { left, right, u } = whereIs(o, then, state);
      // Between two punches the one that has just risen is the safe one; a coin in the middle is passed behind its back.
      if (o.kind === 'punch') { const later = whereIs(o, then + 350, state); return Math.min(left, later.left) > Math.min(right, later.right) ? -2.7 : 2.7; }
      return Math.abs(u) > 0.7 ? -Math.sign(u) * ASIDE : whereIs(o, then + 200, state).u > u ? -ASIDE : ASIDE;
    }
    return null;
  }
  /** The same knock as in client/mile/obstacles.js. */
  function dodge(now) {
    if (c.ribbon !== track.ribbon) return;
    for (const o of OBSTACLES) {
      const ds = c.s - o.s;
      if (ds < -3 || ds > 3) continue;
      const hit = touch(o, whereIs(o, now, state), ds, c.u, c.spot.h ?? 0);
      if (!hit) continue;
      track.ribbon.at(o.s, f);
      const side = hit.side * hit.push;
      push[0] = f.rx * side + f.ux * hit.up; push[1] = f.ry * side + f.uy * hit.up; push[2] = f.rz * side + f.uz * hit.up;
      knockCart(c, { push, spin: hit.spin });
      safe = now + AGAIN;
      me.news = 'hit';
      return;
    }
  }

  function meet(input) {
    const hard = meetCarts(c, others, count, DT, input);
    if (hard < 1.8) return;
    let who = null, least = 9;
    for (let i = 0; i < count; i++) { const o = others[i], d = (o.x - c.x) ** 2 + (o.y - c.y) ** 2 + (o.z - c.z) ** 2; if (d < least) { least = d; who = o; } }
    if (!who?.person) return;
    me.news = 'bump';
    if (temper.gives) lift = 0.45;
  }

  /** Behind the finish: off the pedal, to the side, and to a stop at their own place. */
  function roll(input) {
    const on = track.ribbon.closed ? track.ribbon.wrap(c.s - stop.from) : c.s - stop.from;
    if (c.ribbon === track.ribbon && Math.abs(on - stop.gone) < 5) stop.gone = on;
    const { gone } = stop, left = stop.at - gone, v = Math.abs(c.speed);
    input.drift = false;
    input.gas = v > Math.sqrt(Math.max(0, left) * 2 * 14) ? -1 : v < 9 && left > 1 ? 0.5 : 0;
    if (left <= 0.5 && v < 2.5 || gone > stop.at + 14) { c.vx = c.vy = c.vz = 0; c.speed = 0; stop.done = true; }
  }

  function lost() {
    if (far > best + 2) { best = far; slow = 0; if (far > best + 20) tries = 0; } else slow += DT;
    const below = c.on === 'road' ? c.ribbon : c.on === 'air' ? c.spot.ribbon : null;
    off = below && onTrack(track, run, below) ? 0 : off + DT;
    if (off < (c.on === 'air' ? LOST.air : LOST.ground) && c.air < 5 && slow < LOST.still && tries < 4) return;
    tries = 0;
    placeCart(c, far < 0 ? pose : backAt(track, run));
    for (const h of [keen, base]) h.reset();
    // Nobody hangs: whoever has just been put back takes the next bend like somebody who has learnt something, and longer every time.
    again = best - far < 60 && careful > -20 ? again + 1 : 1;
    careful = CAREFUL * again;
    best = metres(track, run, c); slow = off = lift = 0;
    me.falls++;
    me.news = 'back';
  }
  me.falls = 0;
  return me;
}
