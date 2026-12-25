// Who is on which flight, and how far. The clock belongs to the server: every tick the way between two places of a body is laid against the
// opening of the next gate, and the moment in between is worked out from it. Nothing here asks the browser. Owner: W03.5.
import { MODES } from '../../../../shared/constants.js';
import { STEP } from '../../shared/defs/course.js';

const TICK = 50;
const QUIET = 150;                       // ms without a new place after which somebody stood still, or the line did
const FASTEST = 40;                      // metres per second: more is a teleport
const JUMP = 3;                          // metres that are always possible between two looks
const LONGEST = 10 * 60000;              // after this long nobody is running any more
const SIDE = 0.4, UNDER = 0.4, OVER = 0.6;     // metres around the opening that still count: half a body
const CHEST = 0.9;
const BACK_BY = 3.5;                     // metres before the first gate at which a new try begins
const SETBACK = 30, SETBACK_NEAR = 1.6;  // places of the last three seconds, and how near to one of them the guard of the module may put somebody

/** Where on the way from a to b (0..1) somebody passes through the opening of a gate, or -1. */
export function passes(g, a, b) {
  const az = (a.x - g.x) * g.sin + (a.z - g.z) * g.cos, bz = (b.x - g.x) * g.sin + (b.z - g.z) * g.cos;
  if (az > 0 === bz > 0) return -1;
  const t = az / (az - bz), x = a.x + (b.x - a.x) * t - g.x, z = a.z + (b.z - a.z) * t - g.z, y = a.y + (b.y - a.y) * t + CHEST - g.y;
  return Math.abs(x * g.cos - z * g.sin) <= g.w / 2 + SIDE && y >= -UNDER && y <= g.h + OVER ? t : -1;
}
/** True when that way leads through it as the runner looks: along -Z of the gate. */
const forwards = (g, a) => (a.x - g.x) * g.sin + (a.z - g.z) * g.cos > 0;

const gateOf = ({ x, y, z, yaw, scale, data: d }) => ({ x, y, z, yaw, cos: Math.cos(yaw), sin: Math.sin(yaw), w: d.w * scale, h: d.h * scale, n: d.n, last: d.last });

/**
 * props(room, type): the things of a type. tell: { started(p, run), passed(p, run), fell(p, run), ended(p, run, why), finished(p, run, ms) }.
 * A world needs gates 0..last of a course, and may have marks '_back' { course, n, yaw, floor }: where somebody stands again who falls below floor after gate n.
 */
export function createRuns({ props, tell }) {
  const from = { x: 0, y: 0, z: 0 };

  // ── the flights of a room ───────────────────────────────────────────────
  /** course -> gates in order. Only worlds of the house: anybody could put two gates side by side into a world of their own. */
  function flights(room) {
    if (!room.world.system) return null;
    const own = room.data.motionCourse ??= { flights: null };
    if (own.flights) return own.flights;
    const all = new Map();
    for (const prop of props(room, 'motion:gate')) { const id = prop.data.course; if (!all.has(id)) all.set(id, []); all.get(id).push(gateOf(prop)); }
    for (const [id, gates] of all) {
      gates.sort((a, b) => a.n - b.n);
      if (gates.length < 2 || !gates.at(-1).last || gates.some((g, i) => g.n !== i)) all.delete(id);       // a flight with a hole cannot be run
    }
    for (const m of room.world.marks?._back ?? []) { const g = all.get(m.data.course)?.[m.data.n]; if (g) g.back = { x: m.x, y: m.y, z: m.z, yaw: m.data.yaw, floor: m.data.floor }; }
    return own.flights = all;
  }
  const changed = room => { if (room.data.motionCourse) room.data.motionCourse.flights = null; };

  // ── one person ──────────────────────────────────────────────────────────
  const memory = p => (p.data.motionCourse ??= { run: null, last: '', sent: {}, x: p.x, y: p.y, z: p.z, at: 0, fast: false, warp: p.warp });
  /** After a teleport of ours: the way there was not travelled. */
  function here(p, m) { m.x = p.x; m.y = p.y; m.z = p.z; m.at = p.room.now; m.fast = false; m.warp = p.warp; }

  function end(p, why) {
    const m = memory(p), { run } = m;
    m.run = null;
    if (run) tell.ended(p, run, why);
  }
  /** Back into the gate passed last. The clock goes on. */
  function bringBack(p) {
    const m = memory(p), { run } = m, g = run.gates[run.gate], at = g.back ?? { x: g.x - g.sin * 1.5, y: g.y, z: g.z - g.cos * 1.5, yaw: g.yaw };
    run.falls++;
    p.teleport(at.x, at.y, at.z, at.yaw, 'course');
    here(p, m);
    tell.fell(p, run);
  }
  /** Before the first gate of the flight somebody is on, or was on last. known: the flight their page remembers, for a body that is new here after F5 or a restart. */
  function again(p, known) {
    const m = memory(p), course = m.run?.course || m.last || known, g = flights(p.room)?.get(course)?.[0];
    if (!g) return false;
    end(p, 'again');
    p.teleport(g.x + g.sin * BACK_BY, g.y, g.z + g.cos * BACK_BY, g.yaw, 'course');
    here(p, m);
    return true;
  }

  function begin(p, m, course, gates, at) {
    if (m.run) end(p, 'other');
    m.last = course;
    m.run = { course, gates, startedAt: at, gate: 0, splits: [0], falls: 0, places: [], next: at };
    tell.started(p, m.run);
  }

  /** Did the guard put this person back onto their own way? Then it cost time, and nothing was won. */
  function setBack(run, p) {
    const w = run.places;
    for (let i = w.length - 5, n = 0; i >= 0 && n < SETBACK; i -= 5, n++) if (Math.hypot(w[i] - p.x, w[i + 1] - p.y, w[i + 2] - p.z) < SETBACK_NEAR) return true;
    return false;
  }
  /** Writes down where somebody was at every full step of the clock since the last look. */
  function record(run, p, since, now, until = now) {
    while (run.next <= until) {
      const t = now > since ? Math.min(1, Math.max(0, (run.next - since) / (now - since))) : 1;
      run.places.push(from.x + (p.x - from.x) * t, from.y + (p.y - from.y) * t, from.z + (p.z - from.z) * t, p.yaw, Math.max(0, MODES.indexOf(p.mode)));
      run.next += STEP;
    }
  }

  function step(p, now) {
    const all = flights(p.room);
    if (!all?.size) return;
    const m = memory(p), dx = p.x - m.x, dy = p.y - m.y, dz = p.z - m.z, far = Math.hypot(dx, dy, dz);
    from.x = m.x; from.y = m.y; from.z = m.z;
    if (m.run && (p.mode === 'fly' || p.mode === 'seat')) end(p, p.mode);
    if (m.run && now - m.run.startedAt > LONGEST) end(p, 'time');
    if (far === 0) { if (m.run) record(m.run, p, now, now); return; }

    // Whoever stood still has just begun to move; whoever was running was running all the time, and only the line was silent.
    const silent = now - m.at, since = silent > QUIET && !m.fast ? now - TICK : Math.max(m.at, now - 6000);
    // The room counts every time somebody is put somewhere. A small push (back, by the movement check) is no journey, a longer one is.
    const put = p.warp !== m.warp, moved = far <= (put ? 1 : JUMP + FASTEST * Math.max(TICK, now - since) / 1000);
    m.warp = p.warp;
    if (moved) { if (p.mode !== 'fly') walkOn(p, m, all, since, now); } else if (m.run && !setBack(m.run, p)) end(p, 'teleport');
    if (m.run) record(m.run, p, since, now);
    m.x = p.x; m.y = p.y; m.z = p.z; m.at = now;
    m.fast = Math.hypot(p.vx, p.vy, p.vz) > 1;

    const floor = m.run?.gates[m.run.gate].back?.floor;
    if (floor !== undefined && p.y < floor) bringBack(p);
  }

  /** Everything passed on the way from the last place to this one, in order. */
  function walkOn(p, m, all, since, now) {
    let done = 0;
    for (const [course, gates] of all) {
      const t = passes(gates[0], from, p);
      if (t < 0 || !forwards(gates[0], from)) continue;
      begin(p, m, course, gates, since + (now - since) * t);
      done = t;
      break;
    }
    while (m.run) {
      const { run } = m, g = run.gates[run.gate + 1], t = passes(g, from, p);
      if (t < done) return;                                    // -1, or an earlier piece of the way
      done = t;
      run.gate++;
      const ms = Math.round(since + (now - since) * t - run.startedAt);
      run.splits.push(ms);
      if (!g.last) { tell.passed(p, run); continue; }
      record(run, p, since, now, run.startedAt + ms);
      m.run = null;
      tell.finished(p, run, ms);
    }
  }

  return { step, end, again, bringBack, changed, flights, memory, runOf: p => p.data.motionCourse?.run ?? null };
}
