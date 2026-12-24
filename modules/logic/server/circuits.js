// Behaviour of the circuits (shared/defs/circuits.js). What they publish, for the models in client/circuits/:
//   gate     { on, n, of }                 decision, wires that are on, wires there are
//   delay    { n, t0, t1, out }            signals that wait, start and end of the next one, how many have gone out
//   clock    { on, t0 }                    ticks at t0 + n * seconds
//   counter  { n, full }                   the number, how often it has rung
//   memory   { on }
//   dice     { face, n }                   the last throw (1 to 4), how many throws
const WAITING = 40;                      // signals one delay holds at once; more than that is a machine gun, not a delay
const SOON_MS = 400;                     // what fell due while the world was closed goes out this long after it opens
const MOST = 9999999;
const WAYS = ['one', 'two', 'three', 'four'];

export function circuits(k, { engine }) {
  engine.gadget('logic:gate', { setup: g => decide(g, null), input: (g, port, value, player) => decide(g, player), changed: g => decide(g, null) });

  engine.gadget('logic:delay', {
    setup(g) {
      g.state.waiting ??= [];
      for (const w of g.state.waiting) w.at = Math.max(w.at, g.now + SOON_MS);
      arm(g);
    },
    input(g, port, value, player) {
      const { waiting } = g.state;
      if (port === 'cancel') waiting.length = 0;
      else if (waiting.length < WAITING) waiting.push({ from: g.now, at: g.now + g.data.seconds * 1000, by: player?.id ?? null });
      arm(g);
    },
  });

  engine.gadget('logic:clock', {
    // With a wire to "Run" the engine tells us right after this whether it is on.
    setup(g) { if (!g.wires('run').of) run(g, true); else g.show({ on: false }); },
    input(g, port, value) { run(g, g.wires('run').of ? value : g.on('run', true)); },
    changed(g, before) { if (before.seconds !== g.data.seconds && g.state.t0) { g.state.t0 = 0; run(g, true); } },
  });

  engine.gadget('logic:counter', {
    setup(g) { g.state.n ??= 0; if (g.data.again && g.state.n >= g.data.target) g.state.n = 0; count(g, null); },
    // A number beyond a target that has just come down would never reach it. It starts over quietly: a new setting is no signal.
    changed(g, before) { const { n } = g.state, { target, again } = g.data; if (n >= target && (again || before.target > n)) { g.state.n = 0; count(g, null); } },
    input(g, port, value, player) {
      const { target, again } = g.data, before = g.state.n;
      g.state.n = port === 'reset' ? 0 : Math.min(MOST, Math.max(0, before + (port === 'add' ? 1 : -1)));
      const rings = port === 'add' && before < target && g.state.n >= target;
      if (rings) g.show({ full: (g.pub.full ?? 0) + 1 });
      count(g, player);                                            // a screen sees the last number before it starts over
      if (rings) g.out('full', 1, player);
      if (rings && again) { g.state.n = 0; count(g, player); }
    },
  });

  engine.gadget('logic:memory', {
    setup(g) { g.state.on ??= g.data.start; tell(g, null); },
    input(g, port, value, player) { g.state.on = port === 'flip' ? !g.state.on : port === 'on'; tell(g, player); },
    changed(g, before) { if (before.start !== g.data.start) { g.state.on = g.data.start; tell(g, null); } },
  });

  engine.gadget('logic:dice', {
    setup(g) { if (g.state.face) g.show({ face: g.state.face }); },
    input(g, port, value, player) {
      const face = 1 + Math.floor(Math.random() * g.data.ways);
      g.state.face = face;
      g.show({ face, n: (g.pub.n ?? 0) + 1 });
      g.out(WAYS[face - 1], 1, player);
    },
  });
}

// ── gate ──────────────────────────────────────────────────────────────────
function decide(g, player) {
  const { on, of } = g.wires('in'), { rule } = g.data;
  const yes = rule === 'all' ? of > 0 && on === of : rule === 'any' ? on > 0 : rule === 'one' ? on === 1 : on === 0;
  g.show({ on: yes, n: on, of });
  g.out('out', yes, player);
}

// ── delay ─────────────────────────────────────────────────────────────────
/** One alarm for the signal that is due first. The timer belongs to this run of the server, so it is not part of g.state. */
const alarms = new WeakMap();
function arm(g) {
  const { waiting } = g.state;
  alarms.get(g)?.();
  alarms.delete(g);
  waiting.sort((a, b) => a.at - b.at);                              // the seconds may have been changed in between
  const next = waiting[0];
  g.show({ n: waiting.length, t0: next?.from ?? null, t1: next?.at ?? null });
  if (next) alarms.set(g, g.after(Math.max(1, next.at - g.now), () => release(g)));
}
function release(g) {
  const { waiting } = g.state, due = [];
  while (waiting.length && waiting[0].at <= g.now + 5) due.push(waiting.shift());
  if (due.length) g.show({ out: (g.pub.out ?? 0) + due.length });
  arm(g);                                                           // first, so that a mistake further down the wire cannot stop it
  for (const { by } of due) g.out('out', 1, by && g.player(by));
}

// ── clock ─────────────────────────────────────────────────────────────────
const beats = new WeakMap();
function run(g, on) {
  if (on && beats.has(g) && g.state.t0) return;
  beats.get(g)?.();
  beats.delete(g);
  if (!on) g.state.t0 = 0;
  else { g.state.t0 ||= g.now; beat(g); }
  g.show({ on, t0: g.state.t0 || null });
}
/** Waits for the next tick. It is counted from t0, so the clock never drifts away from what the browsers draw. */
function beat(g) {
  const ms = g.data.seconds * 1000, n = Math.floor((g.now - g.state.t0 + 5) / ms) + 1;
  beats.set(g, g.after(Math.max(1, g.state.t0 + n * ms - g.now), () => { beat(g); g.out('tick'); }));
}

// ── counter and memory ────────────────────────────────────────────────────
function count(g, player) {
  g.show({ n: g.state.n });
  g.out('count', g.state.n, player);
}
function tell(g, player) {
  g.show({ on: g.state.on });
  g.out('state', g.state.on, player);
}
