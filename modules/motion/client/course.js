// Gates, clock, ghost and records in the browser, and the trampoline. The server owns the clock: this file only shows what it says. Parts in client/course/. Owner: W03.5.
import { MSG } from '../shared/ids.js';
import { FLIGHT } from '../shared/defs/course.js';
import { gateModel, recordsModel, trampolineModel } from './course/gates.js';
import { createGhost } from './course/ghost.js';
import { createHud } from './course/hud.js';
import { defineSounds } from './course/sounds.js';
import { createWay } from './course/way.js';

const NARROW = 1000;                     // pixels: on a phone held sideways the clock needs the room beside the line, so only its first word is shown
const NEARBY = 40;                       // metres around the gates of the last flight in which it can be started again, however it ended
const WHY = {                            // two lines on a phone held sideways, where a third one would lie on a key
  fly: 'Flying stops the clock. The first gate starts it again.',
  seat: 'Sitting down stops the clock. The first gate starts it again.',
  teleport: 'You left the flight. The first gate starts the clock again.',
  time: 'Ten minutes are over. The first gate starts the clock again.',
  lost: 'You were offline. The first gate starts the clock again.',
  page: 'Loading the page again stops the clock. The first gate starts it again.',
};
const NOTE = 'motion.flight';            // in the memory of this tab: the flight of somebody who presses F5

export function course(app, motion) {
  const { bus, net, player, store } = app;
  /** run: what the server last said about the run, null without one. The models read it every frame. */
  const state = {
    run: null, last: '',
    calm: motion.calm, records: id => hud.records(id), board: id => net.request(MSG.board, { course: id }),
  };
  let line = null, stands = '';                             // stands: what the mark of the line is called now

  defineSounds(app);
  const play = (id, opts) => app.audio.play(`motion:${id}`, opts);
  const ghost = createGhost(app), hud = createHud(app, state, { again, quit });

  app.props.model('motion:gate', gateModel(app, state));
  app.props.model('motion:records', recordsModel(app, state));
  app.props.model('motion:trampoline', trampolineModel(app, {
    onThrow(prop, speed) {
      play('trampoline', { at: [prop.x, prop.y + 0.5, prop.z], volume: Math.min(1, 0.45 + speed / 40), rate: 1.25 - Math.min(0.5, speed / 60) });
      if (Math.hypot(player.x - prop.x, player.z - prop.z) < 4 && Math.abs(player.y - prop.y) < 4) motion.rumble(0.5, 0.3, 120);
    },
  }));

  // ── the way on ──────────────────────────────────────────────────────────
  const gateAt = (id, n) => app.props.all('motion:gate').find(p => p.data.course === id && p.data.n === n);
  const way = createWay(() => app.props.all('motion:updraft'));
  /** The line at the top and its mark on the way to the next gate, for as long as the clock runs. Whatever else wants to say something there waits. */
  function point() {
    line?.();
    line = null; stands = '';
    const { run } = state, next = run && gateAt(run.course, run.gate + 1), says = next && (FLIGHT[run.course].at?.[run.gate] ?? FLIGHT[run.course].line);
    if (!next) return;
    const first = way.first(run, next, player, performance.now()), at = first ? [first.x, first.y, first.z] : [next.x, next.y + Math.min(next.data.h * 0.5, 2.6), next.z];
    stands = first?.label ?? '';
    line = app.tryUse('shell')?.objective?.(innerWidth < NARROW ? /^.*?\.(?= |$)/.exec(says)[0] : says, { id: 'motion.run', priority: 40, sound: null, at, label: first?.label ?? (next.data.last ? 'Finish' : `Gate ${next.data.n}`) }) ?? null;
  }
  /** Carried high enough by the wind, or through the gap: the mark goes on to the gate, and back when somebody has lost the way again. */
  let looked = 0;
  function follow() {
    const { run } = state, now = performance.now(), flight = FLIGHT[run.course];
    if (now - looked < 100 || !flight.wind?.includes(run.gate) && !flight.gaps?.[run.gate]) return;
    looked = now;
    const next = gateAt(run.course, run.gate + 1);
    if (next && (way.first(run, next, player, now)?.label ?? '') !== stands) point();
  }

  // ── what F5 must not forget ─────────────────────────────────────────────
  const here = () => ({ me: store.get('me')?.id, world: store.get('world')?.id });
  function note() { if (state.last) try { sessionStorage.setItem(NOTE, JSON.stringify({ ...here(), course: state.last, runs: !!state.run })); } catch { /* a private window forgets it */ } }
  function noted() {
    try {
      const was = JSON.parse(sessionStorage.getItem(NOTE)), { me, world } = here();
      return was && was.me === me && was.world === world && Object.hasOwn(FLIGHT, was.course) ? was : null;
    } catch { return null; }
  }

  // ── what the server says ────────────────────────────────────────────────
  function off() {
    if (!state.run) return;
    state.run = null;
    hud.close(); ghost.stop(); point();
  }
  net.on(MSG.run, d => {
    if (!d?.course) {
      const had = state.run;
      off();
      if (had) note();
      if (had && d?.why && d.why !== 'again' && d.why !== 'other') { play('course-off'); if (WHY[d.why]) app.ui.toast(WHY[d.why], { kind: 'warn' }); }
      return;
    }
    const before = state.run, fresh = before?.startedAt !== d.startedAt;
    state.run = { ...d, against: d.against ?? before?.against ?? [] };
    state.last = d.course;
    if (fresh) {
      note();
      hud.clear(); hud.open(state.run);
      play('gate-start');
      ghost.run(d.course, d.startedAt);
    } else if (d.fell) play('gate-back');
    else {
      const mine = d.splits[d.gate], then = state.run.against[d.gate], diff = then ? mine - then : null;
      hud.gate(state.run);
      if (diff !== null) hud.split(diff);
      play(diff !== null && diff < 0 ? 'gate-fast' : 'gate');
      app.fx.burst('motion:gate', [player.x, player.y + 1.7, player.z], { color: FLIGHT[d.course].color });
      motion.rumble(0.2, 0.4, 70);
    }
    point();
  });
  net.on(MSG.ghost, d => { ghost.learn(d); if (state.run?.course === d.course) ghost.run(d.course, state.run.startedAt); });
  net.on(MSG.done, d => {
    off();
    state.last = d.course;
    note();
    hud.result(d);
    play(d.medal ? 'course-medal' : 'course-done');
    app.fx.burst(d.medal ? 'coin' : 'sparks', [player.x, player.y + 1.4, player.z], { count: d.medal ? 14 : 24 });
    motion.rumble(0.6, 0.6, 260);
    if (!d.before) motion.hint('ghost', 'From now on your ghost runs with you: a pale figure, on your best run.', { once: true });
  });

  // ── the two keys ────────────────────────────────────────────────────────
  const ask = body => net.request(MSG.quit, body).catch(err => app.ui.toast(err.message, { kind: 'warn' }));
  function again() { if (state.last) { hud.clear(); ask({ again: true, course: state.last }); } }
  function quit() { if (state.run) ask({}); }
  const free = () => !app.tryUse('build')?.active && !store.get('logic.game');
  /** Stopped, finished or broken off: as long as one is near the flight one ran last, the same key starts it again. */
  let gates = [], of = '';
  function nearby() {
    if (of !== state.last || !gates.length) { of = state.last; gates = app.props.all('motion:gate').filter(p => p.data.course === of); }
    for (let i = 0; i < gates.length; i++) { const g = gates[i]; if (Math.hypot(player.x - g.x, player.y - g.y, player.z - g.z) < NEARBY) return true; }
    return false;
  }
  const mayAgain = () => !!state.last && free() && (!!state.run || nearby());
  app.input.action('motion.again', { label: 'Start the flight again', group: 'Moving', keys: ['KeyR'], pad: 'RB', when: mayAgain, touch: { label: 'Again', order: 40 } }, { down: again });
  app.input.action('motion.quit', { label: 'Stop the run', group: 'Moving', keys: ['Backspace'], when: () => !!state.run && free(), touch: { label: 'Stop', order: 41 } }, { down: quit });

  // ── coming and going ────────────────────────────────────────────────────
  bus.on('world:enter', ({ world }) => { if (world.slug === 'proving-stairs') motion.hint('stairs', 'Four gates, four flights. Walk through one and the clock runs.', { once: true, still: () => !state.run }); });
  bus.on('world:leave', () => { off(); hud.clear(); ghost.clear(); state.last = of = ''; gates = []; }, { order: -50 });
  // The server ends a run as soon as somebody is offline. While they are, another sign covers the screen: it is said when they are back.
  let cut = false, fresh = true, broke = false;            // fresh: nothing entered yet since the page was loaded
  bus.on('net:lost', () => { cut ||= !!state.run; broke = true; off(); });
  bus.on('net:back', () => { if (cut) { app.ui.toast(WHY.lost, { kind: 'warn' }); note(); } cut = false; });
  // The page was loaded again, or the world had to be entered again after a break: the flight one ran last is still the one to start again.
  bus.on('world:enter', () => {
    const was = (fresh || broke) && !state.last ? noted() : null;
    if (was) {
      state.last = was.course;
      if (fresh && was.runs) app.ui.toast(WHY.page, { kind: 'warn' });
      note();
    }
    fresh = broke = false;
  });
  app.engine.onUpdate(() => { if (state.run) { hud.tick(); follow(); } }, 700);
}
