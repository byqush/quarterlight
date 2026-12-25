// Races as a player meets them: the card, the grid, 3-2-1, the result and the one next thing. What a race is, only the server decides. Owner: W14.4.
import { MSG, PROP, RULES, STATE } from '../shared/ids.js';
import { driverOf } from '../shared/defs/drivers.js';
import { createBoards } from './control/board.js';
import { createGhost } from './control/ghost.js';
import { createLine } from './control/line.js';
import { createResult } from './control/result.js';
import { createStart } from './control/start.js';

const DRIFT_AFTER = 5000;                    // ms after GO until somebody new hears how to drift: on the grid they read how to start
const BREATH = 1400;                         // ms from the line to the card with the result: a moment to see where one stands, and who waves
const SIGNS_AFTER = 3000, READS = 9000;      // ms in a cart until somebody new hears what the signs are for, and how long they may read it

export function create(race) {
  const { app } = race, { ui, input } = app, { h, icon } = ui;
  const boards = createBoards(race), ghost = createGhost(race), result = createResult(race, { follow, stay }), start = createStart(race), line = createLine(race, { reads: () => performance.now() < reads });
  const cards = new Map();                   // race id -> close()
  let raceId = null, track = '', counted = null, hurried = null, gathered = null, off = false, reads = 0, going = null;       // reads: until when the sentence about the signs stands there; going: the countdown

  // ── somebody asks ───────────────────────────────────────────────────────
  function answer(id, yes) {
    cards.delete(id);
    if (!yes) { app.net.request(MSG.quit, { race: id }).catch(() => {}); return; }
    ui.closeAll();
    race.ask(MSG.join, { race: id });
  }
  app.net.on(MSG.ask, d => {
    const had = cards.get(d.race), begun = 'The race has begun. You can start the next one yourself.';
    had?.();
    cards.delete(d.race);
    const seconds = (d.until - race.now()) / 1000;
    if (had && !d.until) ui.toast(d.begun ? begun : `${d.name} does not race after all.`, { icon: 'flag' });          // taken back: no card goes without a word
    if (seconds < 1 || race.run) return;
    const say = app.tryUse('social')?.ask ?? lone, far = !race.track(d.track);
    cards.set(d.race, say({
      id: `race.${d.race}`, icon: 'flag', tone: 'ember', title: `${d.name} starts a race`, text: far ? `${d.title}, in The Chutes. You are taken there.` : `${d.title}. Race with them?`, yes: 'Race', no: 'Not now', seconds, urgent: true,
      onYes: () => answer(d.race, true), onNo: () => answer(d.race, false), onGone: () => { cards.delete(d.race); ui.toast(begun, { icon: 'flag' }); },
    }));
  });

  /** The same card for a server without the social module. */
  let asked = null, box = null, side = null;
  function lone(d) {
    side ??= ui.hud({ id: 'race.ask', slot: 'right', order: 52, mount(el) { el.append(box = h('div', { role: 'region', 'aria-label': 'Somebody asks you to race', 'aria-live': 'polite' })); } });
    asked?.end(null);
    const mine = asked = { end(fn) { if (asked !== mine) return; asked = null; clearTimeout(timer); box.replaceChildren(); side.show(false); fn?.(); }, d }, timer = setTimeout(() => mine.end(d.onGone), d.seconds * 1000);
    const key = id => (input.device === 'touch' ? null : h('kbd', { 'aria-hidden': 'true' }, input.glyph(id)));
    box.replaceChildren(h('div.race-ask.takes-clicks', { style: { '--fuse': `${d.seconds}s` } }, h('div.race-ask-head', null, icon(d.icon, 22), h('div', null, h('strong', null, d.title), h('p', null, d.text))),
      h('div.race-ask-keys', null, h('button.small.good', { onclick: () => mine.end(d.onYes) }, key('race.yes'), d.yes), h('button.small.ghost', { onclick: () => mine.end(d.onNo) }, key('race.no'), d.no)), h('i.race-ask-fuse', { 'aria-hidden': 'true' })));
    side.show(true);
    app.audio.play('ui:notice');
    return () => mine.end(null);
  }
  input.action('race.yes', { label: 'Join a race', group: 'Driving', keys: ['KeyY'], pad: 'Right', hidden: true, when: () => !!asked }, { down: () => asked?.end(asked.d.onYes) });
  input.action('race.no', { label: 'Not now', group: 'Driving', keys: ['KeyN'], pad: 'Left', hidden: true, when: () => !!asked }, { down: () => asked?.end(asked.d.onNo) });

  // ── on the grid ─────────────────────────────────────────────────────────
  const el = {};
  let part = null, timer = 0, drawn = '';
  const me = () => app.store.get('me')?.id;
  const state = () => (race.run ? race.raceOf(race.run.race) : null);
  const waits = () => state()?.phase === 'open';
  /** Whoever started the race may send the drivers of the house home, until GO. */
  const picks = () => { const s = state(); return !!s && (s.phase === 'open' || s.phase === 'count') && s.by === me() && RULES.full > 0 && (s.alone || s.racers.some(r => r.house)) && !!race.track(s.track)?.house && race.now() < s.goAt - 400; };
  function pick() { if (!picks()) return; race.ask(MSG.alone, { on: !state().alone }); app.audio.play('ui:click'); }
  const undecided = () => waits() && state().racers.some(r => r.id === me() && !r.ready);

  function mount(root) {
    el.title = h('strong.race-wait-title'); el.time = h('span.race-wait-time', { role: 'timer' }); el.list = h('ul.race-wait-list'); el.line = h('p.race-wait-line');
    el.ready = h('button.small.primary', { type: 'button', onclick: ready }); el.out = h('button.small.ghost', { type: 'button', onclick: () => race.ask(MSG.quit) }); el.pick = h('button.small.ghost', { type: 'button', onclick: pick });
    root.append(h('section.race-wait.takes-clicks', { 'aria-label': 'The grid' }, h('header', null, el.title, el.time), el.list, el.line, h('footer', null, el.ready, el.out, el.pick)));
    return () => { for (const k of Object.keys(el)) delete el[k]; };
  }
  function ready() { if (undecided()) { race.ask(MSG.ready); app.audio.play('ui:click'); } }
  const cap = (id, words) => [input.device === 'touch' ? null : h('kbd', { 'aria-hidden': 'true' }, input.glyph(id)), words].filter(Boolean);
  const pickText = s => (s.alone ? 'Ask the drivers back' : 'Send the drivers home');
  /** The card of the grid is there while people gather, and gone at the first number of the countdown. What is left then is one small button. */
  let small = null, smallBox = null, smallDrawn = '', smallTimer = 0;
  function pickLine() {
    const s = state(), key = s?.phase === 'count' && picks() ? [s.id, s.alone, input.device].join('|') : '';
    if (key === smallDrawn) return;
    smallDrawn = key;
    if (!key) { small?.remove(); small = smallBox = null; clearInterval(smallTimer); return; }
    if (!small) { small = ui.hud({ id: 'race.pick', slot: innerHeight < 480 ? 'top-left' : 'top', order: 12, mount(root) { root.append(smallBox = h('div.race-line.takes-clicks')); } }); smallTimer = setInterval(pickLine, 200); }
    smallBox.replaceChildren(h('button.small.ghost', { type: 'button', onclick: pick }, ...cap('race.alone', pickText(s))));
  }
  function grid() {
    const s = state();
    pickLine();
    if (s?.phase !== 'open') { if (part) { part.remove(); part = null; clearInterval(timer); drawn = ''; } return; }
    if (!part) { part = ui.hud({ id: 'race.grid', slot: 'top', order: 10, mount }); timer = setInterval(grid, 200); gathered = s.openUntil - race.now() > RULES.alone + 200; }
    const people = s.racers.filter(r => !r.house), alone = people.length === 1, left = Math.max(0, Math.ceil((s.goAt - race.now()) / 1000)), mine = s.racers.find(r => r.id === me()), key = JSON.stringify([s.racers, s.alone, left, input.device, input.wins('race.ready')]);
    if (key === drawn) return;
    drawn = key;
    el.title.textContent = s.title;
    el.time.textContent = `GO in ${left}`;
    el.list.replaceChildren(...s.racers.map(r => h('li', { class: r.house ? 'is-ready is-house' : r.here ? (r.ready ? 'is-ready' : '') : 'is-coming' }, h('i', { style: { background: r.color }, 'aria-hidden': 'true' }), r.id === me() ? 'You' : r.name, r.house ? h('small', null, driverOf(r.id)?.trade ?? '') : r.here ? (r.ready ? icon('check', 15) : null) : h('small', null, 'on the way'))));
    // The line says what is waited for. Where nothing is, it is not there, and it never changes in the last moment: the buttons below it would jump.
    el.line.textContent = !gathered ? '' : alone ? 'The people near by and your party are asked.' : mine?.ready ? 'Waiting for the others to be ready.' : 'When all are ready, it starts at once.';
    el.line.hidden = !gathered;
    el.ready.replaceChildren(...cap('race.ready', alone ? 'Start now' : 'Ready'));
    el.ready.hidden = !!mine?.ready || s.openUntil - race.now() < RULES.alone + 200;
    el.out.replaceChildren('Not this time');
    el.pick.hidden = !picks();
    el.pick.replaceChildren(...cap('race.alone', pickText(s)));
  }
  // A cart comes to a sign from any side and hardly ever looks at it. So the sign asks whoever rolls past slowly, wherever they look.
  let beside = null, unsign = null;
  function signNear() {
    const { player } = app;
    beside = null;
    if (race.run || state() || Math.hypot(player.vx, player.vz) > 9) return null;
    let least = 9;
    for (const p of app.props.all(PROP.board)) { const d = Math.hypot(p.x - player.x, p.y - player.y, p.z - player.z); if (d < least) { least = d; beside = p; } }
    if (!beside) return null;
    const eye = player.eye(), to = player.look();
    return [eye[0] + to[0] * 0.6, eye[1] + to[1] * 0.6, eye[2] + to[2] * 0.6];
  }
  app.bus.on('race:seat', ({ on }) => {
    unsign?.(); unsign = null;
    if (on) unsign = app.interact.add({ id: 'race.sign', at: signNear, label: () => `Race on ${race.track(beside?.data.track)?.title ?? 'this road'}`, run() { if (beside) race.ask(MSG.open, { track: beside.data.track }); } });
  });
  // Whoever sits in a cart for the first time reads how a race begins, with a mark over the nearest sign. How to drift is said when they race.
  let nudge = 0, bends = 0, unmark = null;
  const drift = () => {
    if (!race.run || app.player.mode !== 'seat') return;
    if (Math.abs(race.drive.cart.speed) < 5) { bends = setTimeout(drift, 3000); return; }          // whoever stands has another question than how to take a bend
    start.hint('race.first', 'Hold [[race.drift]] in a bend. Let go when the sparks turn white, and you get a push.', { ms: 9000, still: () => app.player.mode === 'seat' });
  };
  app.bus.on('race:seat', ({ on }) => {
    clearTimeout(nudge);
    mark(false);
    if (on && !race.run) { nudge = setTimeout(() => mark(true), SIGNS_AFTER); reads = performance.now() + SIGNS_AFTER + 500; }
  });
  function mark(on) {
    unmark?.(); unmark = null;
    if (!on || race.run || state()) return;
    const shell = app.tryUse('shell'), { player } = app, far = p => Math.hypot(p.x - player.x, p.z - player.z), [sign] = app.props.all(PROP.board).sort((a, b) => far(a) - far(b));
    if (!sign || !shell?.hint?.('race.signs', 'The orange signs start a race. Drive up to one.', { ms: READS, still: () => player.mode === 'seat' && !race.run })) return;
    reads = performance.now() + READS;
    unmark = shell.marker?.({ id: 'race.sign', at: [sign.x, sign.y + 4.4, sign.z], label: 'Start a race', kind: 'goal' }) ?? null;
  }
  input.action('race.ready', { label: 'Ready to race', group: 'Driving', keys: ['KeyY'], pad: 'Right', priority: -5, when: undecided, touch: { label: 'Ready', order: 0 } }, { down: ready });
  input.action('race.alone', { label: 'Race without drivers of the house, or with them', group: 'Driving', keys: ['KeyN'], pad: 'Left', priority: -5, when: picks }, { down: pick });

  // ── the run ─────────────────────────────────────────────────────────────
  /** One look at everything after each news, in whatever order the news came. */
  function look() {
    grid();
    const s = state();
    // From the first at the finish on the others have little time: they hear it once, and not when nothing is left of it.
    if (s?.phase === 'run' && hurried !== s.id && s.racers.some(r => r.ms && !r.house) && s.racers.some(r => r.id === me() && !r.ms && !r.out)) {
      const left = Math.round((s.endsAt - race.now()) / 1000);
      hurried = s.id;
      if (left > 3) ui.toast(`The first one has finished. You have ${left} seconds left.`, { kind: 'info', ms: 5000 });
    }
    if (!s || (s.phase !== 'count' && s.phase !== 'run') || counted === s.id) return;
    counted = s.id;
    if (race.now() < s.goAt) app.tryUse('shell')?.count?.(3, { until: s.goAt, signal: (going = new AbortController()).signal });
  }
  /** From the grid to the finish the upper edge belongs to the race: the line of the first steps waits (without words and steps it is not drawn), and what else hangs there can look for the class. */
  let quiet = null;
  function edge(on) {
    ui.root.classList.toggle('is-racing', on);
    if (on === !!quiet) return;
    if (on) quiet = app.tryUse('shell')?.objective?.('Race', { id: 'race.edge', priority: 38, sound: null, form: 'dots' }) ?? null; else { quiet(); quiet = null; }
  }
  app.bus.on('race:run', ({ run, why, track: over }) => {
    edge(!!run);
    if (!run) {
      clearTimeout(bends);
      going?.abort(); going = null;                                          // nobody counts for somebody who has left the grid
      if (why === 'late') ui.toast('The others started before you arrived. A new race starts for you now.', { kind: 'info', ms: 6000 });
      else if (why === 'gone' ? over && !off : why === 'time' || why === 'quit' || why === 'odd') ended(why, over);
      raceId = null;
      if (why !== 'finish') ghost.stop();
      start.clear();
      grid();
      return;
    }
    if (run.race !== raceId) {
      raceId = run.race; track = run.track;
      ui.closeAll();
      result.clear(); line.clear(); mark(false);
      for (const close of cards.values()) close();
      cards.clear();
    }
    if (startAt !== run.startAt || !ghost.on) { startAt = run.startAt; begin(run); clearTimeout(bends); bends = setTimeout(drift, Math.max(0, startAt - race.now()) + DRIFT_AFTER); }
    look();
  });
  /** Out before the finish. Whoever gives up on the grid has had no try that could count. */
  function ended(why, id) {
    if (why === 'quit' && raceId) ui.toast('You are out of this race.', { kind: 'info', ms: 2000, instead: race.drive.question?.() });      // drive.js has asked it; the answer takes its place
    if (why === 'quit' && (!raceId || race.now() < startAt)) return;
    result.show({ race: raceId, track: id, ended: why });
  }
  let startAt = 0;
  function begin(run) {
    start.begin();
    if (run.best && ghost.run(run.track, run.startAt)) start.hint('race.ghost', 'The pale cart is your ghost: you, on your best run.', { ms: 7000, still: () => !!race.run });
  }
  app.net.on(MSG.ghost, d => { ghost.learn(d); if (race.run?.track === d.track) ghost.run(d.track, race.run.startAt); });
  app.net.on(MSG.found, ({ text }) => start.hint('race.found', text, { once: false, ms: 6000 }));
  app.bus.on('state', ({ key }) => { if (STATE.isRace(key)) look(); });

  // ── afterwards ──────────────────────────────────────────────────────────
  app.bus.on('race:done', d => {
    result.show(d, BREATH);
    if (d.medal && !race.calm()) app.fx.burst('coin', [app.player.x, app.player.y + 1.8, app.player.z], { count: 16 });
  });
  app.bus.on('panel:open', () => result.clear());                          // whoever opens something wants to go on
  function follow(id, from) {
    ui.closeAll();
    if (id === 'garage' && race.garage.open) race.garage.open(); else race.ask(MSG.open, { track: id === 'mile' ? 'mile' : from });
  }
  /** The card has gone, and the way back into this race stays as a small line. The other next things were on the card: whoever has put it away did not want them. */
  function stay(from) {
    const road = race.track(from);
    if (road && !race.run && !off) line.offer(`${road.title} again`, road, () => follow('again', from));
  }
  input.action('race.next', { label: 'What comes after a race', group: 'Driving', keys: ['KeyY'], pad: 'Right', priority: -8, when: () => (result.open || line.open) && !ui.anyOpen() }, { down: () => (result.open ? result.next() : line.go()) });
  input.action('race.shut', { label: 'Put the result of a race away', group: 'Driving', keys: ['KeyN'], pad: 'Left', priority: -8, when: () => result.holds && !ui.anyOpen() }, { down: () => result.shut() });

  // ── coming and going ────────────────────────────────────────────────────
  app.bus.on('world:leave', () => {
    off = true;
    clearTimeout(nudge); clearTimeout(bends);
    result.clear(); ghost.clear(); start.clear(); line.clear(); mark(false);
    raceId = null; counted = null; startAt = 0;
    edge(false);
    pickLine();
    if (part) { part.remove(); part = null; clearInterval(timer); drawn = ''; }
  }, { order: -50 });
  app.bus.on('world:enter', () => { off = false; look(); });

  return { api: {
    /** The table of the best times of a track, as a page. */
    records: boards.records,
    /** Starts a race here, or joins the one that waits. */
    open: id => race.ask(MSG.open, { track: id }),
  } };
}
