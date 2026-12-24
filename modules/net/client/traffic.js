// Measures the line of this browser, once a second. Owner: W08.5.
//
// createTraffic(c) -> {
//   now() -> { online, ping, jitter, late, in, out, kinds, grade }
//   history() -> up to 60 of { online, ping, jitter, late, in, out, grade }, one per second, the oldest first. Do not change them
//   note(ms)            somebody has just measured a round trip: the panel does while it is open
//   onSample(fn) -> Off runs after each look, with (now(), the time)
// }
// in, out: bytes per second over the last five seconds, always the sum of all kinds. kinds: [{ way: 'in' or 'out', kind, frames, bytes }] per second, the largest first.
// ping: the usual round trip. app.net.ping is the middle of its last twelve samples, a minute on a quiet line; as soon as there are fresher measurements, they count.
// grade: gradeOf() of shared/messages.js. app.net._meter counts every frame by kind since the page was opened.
import { gradeOf } from '../shared/messages.js';

const EVERY = 1000, HISTORY = 60;
const SPAN = 5;                          // seconds the rates are taken over: over one second alone they jump too much to be read
const SETTLE = 3000;                     // ms after a line opened in which the round trip still finds its value
const ASLEEP = 2500;                     // ms between two looks: longer means that the page or the whole computer stood still
const TRIPS = 14, TRIP_AGE = 32000;      // round trips that are remembered to see how much they scatter, and for how long

/** The usual one of the last few round trips, null when there are too few. */
export function usual(trips) {
  return trips.length < 3 ? null : trips.slice(-5).sort((a, b) => a - b)[Math.min(5, trips.length) >> 1];
}

/** How much round trips differ from one to the next. One hiccup makes two leaps, so the two largest are left out: a single slow answer is not a bad line. */
export function scatter(trips) {
  if (trips.length < 5) return null;
  const leaps = trips.slice(1).map((v, i) => Math.abs(v - trips[i])).sort((a, b) => a - b).slice(0, -2);
  return leaps.reduce((sum, v) => sum + v, 0) / leaps.length;
}

export function createTraffic(c) {
  const { app } = c, { net } = app, listeners = new Set(), past = [];
  let looks = [];                        // the counters as they were in the last seconds: { at, in: Map(kind -> [frames, bytes]), out }
  let trips = [], heard = 0, since = -Infinity, woke = -Infinity, seen = 0, drift = 0, latest = null;

  const copy = map => { const m = new Map(); for (const [kind, [frames, bytes]] of map) m.set(kind, [frames, bytes]); return m; };
  const look = at => ({ at, in: copy(net._meter.in), out: copy(net._meter.out) });

  function rates() {
    const from = looks[0], to = looks.at(-1), kinds = [], total = { in: 0, out: 0 };
    if (!from || to.at <= from.at) return { ...total, kinds };
    const s = (to.at - from.at) / 1000;
    for (const way of ['in', 'out']) {
      for (const [kind, [frames, bytes]] of to[way]) {
        const [f, b] = from[way].get(kind) ?? [0, 0];
        if (bytes <= b) continue;
        kinds.push({ way, kind, frames: (frames - f) / s, bytes: (bytes - b) / s });
        total[way] += (bytes - b) / s;
      }
    }
    kinds.sort((a, b) => b.bytes - a.bytes);
    return { ...total, kinds };
  }

  function measure(at) {
    const online = net.online, trip = online ? trips.at(-1) : null;
    const line = { online, ping: 0, jitter: 0, late: 0, ...rates() };
    if (online) {
      const all = trips.map(t => t.ms);
      line.ping = Math.round(usual(all) ?? net.ping);
      line.jitter = Math.round(scatter(all) ?? drift);
      line.late = c.crowd.stats().late;
    }
    line.grade = gradeOf(line);
    // The curve shows the last answer itself where there is one, the numbers show the usual one.
    past.push({ online, ping: trip && at - trip.at < 3 * EVERY ? trip.ms : line.ping, jitter: line.jitter, late: line.late, in: line.in, out: line.out, grade: line.grade });
    if (past.length > HISTORY) past.shift();
    return line;
  }

  /** The kernel keeps the usual round trip of its last twelve samples. What it changes by is all we know of the scatter while nobody measures more closely. */
  function follow(at) {
    if (!net.online) { seen = 0; return; }
    if (net.ping === seen) { drift *= 0.94; return; }
    drift = seen && at - since > SETTLE ? Math.max(drift * 0.94, Math.abs(net.ping - seen)) : 0;
    seen = net.ping;
  }

  function sample(at = performance.now()) {
    if (looks.length && at - looks.at(-1).at < 50) return latest;          // timers that were held back come in a bunch
    // An answer that lay there while nobody was awake to read it looks like a very slow line, and it is none.
    if (looks.length && at - looks.at(-1).at > ASLEEP) { trips = []; drift = 0; seen = 0; since = woke = at; }
    looks.push(look(at));
    if (looks.length > SPAN + 1) looks.shift();
    const last = net._trip;              // { ms, at } of the latest clock sample
    if (last && last.at !== heard) { heard = last.at; if (last.at >= woke) note(last.ms, at); }
    trips = trips.filter(t => at - t.at < TRIP_AGE);
    follow(at);
    latest = measure(at);
    for (const fn of [...listeners]) fn(latest, at);
    return latest;
  }

  function note(ms, at = performance.now()) {
    if (!Number.isFinite(ms) || ms < 0 || !net.online) return;
    trips.push({ at, ms });
    if (trips.length > TRIPS) trips.shift();
  }

  /** What was known about the old line says nothing about the next one. */
  function forget() { trips = []; drift = 0; seen = 0; since = performance.now(); }
  app.bus.on('net:lost', forget);
  app.bus.on('net:back', forget);
  app.bus.on('ready', forget);
  looks.push(look(performance.now()));
  setInterval(sample, EVERY).unref?.();

  return {
    now() {
      const line = latest ?? { online: net.online, ping: net.ping, jitter: 0, late: 0, in: 0, out: 0, kinds: [] };
      // Whether we are connected is known at once, not only at the next look.
      if (line.online === net.online && line.grade) return { ...line, kinds: line.kinds.slice() };
      const now = { ...line, online: net.online, ping: net.ping, jitter: 0, late: 0, kinds: line.kinds.slice() };
      return { ...now, grade: gradeOf(now) };
    },
    history: () => past,
    note,
    onSample(fn) { listeners.add(fn); return () => listeners.delete(fn); },
    _sample: sample,
  };
}
