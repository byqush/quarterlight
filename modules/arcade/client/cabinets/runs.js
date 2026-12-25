// The run of one's own, as the player's side of the wire. Two kinds with the same handle:
//
//   { run, game, side, two, startAt, state, over, frame, begun, go(at), fixed(), update(now), live(d), resync(), quiet(on), stop() }
//
// createSolo: nothing moves before go(), the first press: only then the server deals the run out and its clock begins. The tape is wound here, sixty steps a second, and the server hears about five times a second which keys were held.
// createDuo:  the clock of the server counts. One tape is the truth, fed only by the server; what is shown is a fork of it, wound on to now with one's own keys
//             that are still on the way and the last keys of the friend. When something came out differently, a new fork takes over.
//
// host: { app, keys() the keys held now, heard(ev) what happened in a step that was never shown before, lost(words) the run cannot go on,
//         unknown(was) the server does not have this run any more; was: { score } when it has written it down, else null, unbegun() the same, but nobody had begun it yet, unheard() the first press did not get through }
import { MSG } from '../../shared/ids.js';
import { HZ } from '../../shared/sim.js';
import { Tape } from '../../shared/tape.js';

const TELL_STEPS = 12;                               // how often the server hears what was pressed
const MOST_STEPS = 590, MOST_KEYS = 110;             // in one message
const BLIND = 3 * HZ;                                // frames a match is guessed on without a word from the server
const PULSE_MS = 1000;                               // a sign of life in a match

export function createSolo(host, id, a, game) {
  const { app } = host;
  let tape = new Tape(game, 0, a.opts), begun = false, dealt = false;        // until it is dealt out, the first picture of the game stands behind the rules
  let held = 0, told = 0, sent = 0, readyAt = Infinity, paused = false, stopped = false, asking = false;

  /** The first press. at: the first step is taken then, in the time of performance.now(), or as soon as the answer is here. */
  async function deal(at) {
    if (dealt) return;
    dealt = true;
    try {
      const { seed } = await app.net.request(MSG.start, { id, run: a.run });
      if (stopped) return;
      tape = new Tape(game, seed, a.opts);
      begun = true; readyAt = Math.max(at, performance.now());
    } catch (err) {
      dealt = paused = false;                                                // without a line the rules stay, and the next press asks again
      if (stopped) return;
      if (err.offline || !app.net.online) host.unheard(); else host.unbegun();
    }
  }

  /** Everything the server has not heard yet, in pieces it accepts. */
  function say() {
    if (asking || !app.net.online) return;
    while (told < tape.frame && !stopped) {
      let upto = Math.min(told + MOST_STEPS, tape.frame), n = sent;
      while (n < tape.keys.length && tape.keys[n][1] < upto) n++;
      if (n - sent > MOST_KEYS) { n = sent + MOST_KEYS; upto = tape.keys[n][1]; }
      const keys = tape.keys.slice(sent, n).map(([, frame, mask]) => [frame, mask]);
      sent = n; told = upto;
      app.net.request(MSG.keys, { id, run: a.run, upto, keys }).catch(err => { if (!stopped && !err.offline && app.net.online && !asking) host.lost(err.message); });
    }
  }
  /** The line was gone: how far did the server get? What it has not heard is said again. */
  async function resync() {
    if (stopped) return;
    asking = true;
    let now = null;
    try { now = await app.net.request(MSG.watch, { id, run: a.run }); } catch { /* the next return of the line asks again */ }
    asking = false;
    if (stopped || !now) return;
    if (now.run !== a.run) { if (begun) host.unknown(now.was ?? null); else host.unbegun(); return; }
    if (!begun) return;
    told = now.upto;
    sent = tape.keys.findIndex(([, frame]) => frame >= told);
    if (sent < 0) sent = tape.keys.length;
    say();
  }

  return {
    run: a.run, game, side: 0, two: false, startAt: a.startAt, players: a.players,
    get state() { return tape.state; }, get over() { return tape.over; }, get frame() { return tape.frame; },
    get begun() { return begun; },
    /** Somebody has pressed: begin, or go on after a break. */
    go(at) { if (!begun) deal(at); else if (paused) { paused = false; readyAt = at + 400; } },
    get waiting() { return tape.frame === 0 || paused || performance.now() < readyAt; },
    fixed() {
      if (stopped || paused || tape.over || performance.now() < readyAt) return;
      const keys = host.keys();
      if (keys !== held) { held = keys; tape.push(0, tape.frame, keys); }
      tape.step();
      if (tape.state.ev.length) host.heard(tape.state.ev);
      if (tape.over || tape.frame - told >= TELL_STEPS) say();
    },
    update() {}, live() {},
    resync,
    /** A hidden page stands still and says how far it was. It goes on with the next press, not by itself. */
    quiet(on) { if (on && dealt) { paused = true; if (begun) say(); } },             // dealt: also when the answer to the first press is still on its way
    stop() { if (!tape.over) say(); stopped = true; },
  };
}

export function createDuo(host, id, a, game) {
  const { app } = host;
  let truth = new Tape(game, a.seed, a.opts), guess = truth.fork(), mine = [], dirty = false, held = 0, last = -1, heard = 0, saidAt = 0, stopped = false, asking = false, done = false;

  const frameAt = now => Math.floor((now - a.startAt) * HZ / 1000);
  const onStep = state => { if (guess.frame > heard) { heard = guess.frame; if (state.ev.length) host.heard(state.ev); } };

  function press(frame, keys) {
    held = keys;
    const at = last = Math.max(frame, last + 1, 0);
    mine.push([at, keys]);
    if (!guess.push(a.side, Math.max(at, guess.frame), keys)) dirty = true;
    say([[at, keys]]);
  }
  function say(keys) {
    saidAt = performance.now();
    if (!app.net.online) return;
    app.net.request(MSG.keys, { id, run: a.run, upto: Math.max(0, guess.frame), keys }).catch(err => { if (!stopped && !done && !err.offline && app.net.online && !asking) host.lost(err.message); });
  }

  function feed(keys, upto) {
    for (const [side, frame, mask] of keys) {
      truth.push(side, frame, mask);
      if (side !== a.side) { dirty = true; continue; }
      const own = mine.shift();
      if (!own || own[0] !== frame || own[1] !== mask) dirty = true;
      if (frame > last) last = frame;
    }
    truth.advance(upto);
    if (truth.frame > guess.frame) dirty = true;
  }
  function again() {
    dirty = false;
    guess = truth.fork();
    for (const [frame, keys] of mine) guess.push(a.side, Math.max(frame, guess.frame), keys);
  }

  return {
    run: a.run, game, side: a.side, two: true, startAt: a.startAt, players: a.players,
    /** After the end it is the truth that stands on the glass. */
    get state() { return done || truth.over ? truth.state : guess.state; }, get over() { return truth.over; }, get frame() { return truth.over ? truth.frame : guess.frame; },
    begun: true, go() {},
    get waiting() { return app.net.now() < a.startAt; },
    fixed() {},
    update() {
      if (stopped || done || asking) return;
      const frame = Math.min(frameAt(app.net.now()), truth.frame + BLIND);
      if (frame < 0) { host.keys(); return; }
      const keys = host.keys();
      if (keys !== held) press(frame, keys); else if (performance.now() - saidAt > PULSE_MS) say([]);
      if (dirty) again();
      guess.advance(frame, onStep);
    },
    live(d) { if (d.run === a.run && !asking && !stopped) feed(d.keys, d.upto); },
    async resync() {
      if (stopped) return;
      asking = true;
      let now = null;
      try { now = await app.net.request(MSG.watch, { id, run: a.run }); } catch { /* the next return of the line asks again */ }
      asking = false;
      if (stopped || !now) return;
      if (now.run !== a.run) { host.unknown(now.was ?? null); return; }
      truth = new Tape(game, a.seed, a.opts);
      mine = []; held = 0; last = -1;
      for (const [side, frame, mask] of now.keys) { truth.push(side, frame, mask); if (side === a.side) { held = mask; last = frame; } }
      truth.advance(now.upto);
      dirty = true;
    },
    quiet() {},
    /** The server has counted. */
    settle() { done = true; },
    stop() { stopped = true; },
  };
}
