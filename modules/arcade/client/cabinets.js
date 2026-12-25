// The machines in the browser: walking up, playing alone or with a friend, the coin on the glass, watching. Owner: W16.1.
// The parts: cabinets/model.js the body, glass.js what idle and busy machines show, runs.js one's own run, screen.js what lies over the picture, layout.js where,
// ring.js the question to come along. A machine waits for its player: the rule stands there until the first press, and only then a run begins.
import { CITY, MSG, PROP, STATE } from '../shared/ids.js';
import { gameOf } from '../shared/games/index.js';
import { CABINET, growth, sizeOf } from '../shared/defs/cabinets.js';
import { passes } from '../shared/defs/goals.js';
import { sound } from './games.js';
import { pointOf, points } from './lib.js';
import { createStick } from './stick.js';
import { createModel } from './cabinets/model.js';
import { createGlasses } from './cabinets/glass.js';
import { createScreen } from './cabinets/screen.js';
import { createRing } from './cabinets/ring.js';
import { createDuo, createSolo } from './cabinets/runs.js';
import { FOV, eyeFor, layoutOf } from './cabinets/layout.js';

const GLIDE_MS = 480;                  // the way to the glass
const DEAF_MS = 500;                   // after a run, so that the last press of it does not begin the next one
const AGAIN_MS = 950;                  // the rule once more, as a glance, after somebody has pressed "Again"
const OVER_MS = 650;                   // the last picture of a run stands alone for so long
const COUNT_MS = 4000;                 // the house has this long to count before we say that we wait
const LATE_MS = 5000;                  // a run the server does not know any more: so long its result may still be on the way
const PROMPT = 3.0, FAR = 5.5;         // metres, at a machine of ordinary size
const EYES = 1.5;                      // metres above the ground: the prompt of a giant machine hangs no higher
const FIRST = 0.04;                    // whoever looks at a machine wants to play, also when somebody stands beside it who likes to talk
const HARD = new Set(['miss', 'end', 'lost', 'crash', 'fall']);     // events one feels in the hands

/** For tests, which find this file already loaded in the page: probe.api is what the other parts get. */
export const probe = { api: null };

export function create(arcade) {
  const { app } = arcade, { THREE } = app.engine;
  /** { prop, id, layout, side, run, view, phase: 'glide' | 'rule' | 'count' | 'play' | 'counting' | 'wait' | 'result', at, result, off: [] } */
  let me = null, asking = null, news = '', pressed = false;             // pressed: the run that comes was asked for with a press at the glass
  const model = createModel(app), glasses = createGlasses(arcade), prompts = new Map(), silent = new Set();
  const stick = createStick(app, () => me !== null, bit => { if (bit === 16 && me?.phase === 'result' && performance.now() - me.at > DEAF_MS) again(); });
  const screen = createScreen(arcade, stick, { leave: () => leave(), again: () => { if (me?.phase === 'result') again(); }, begin: () => { if (me?.phase === 'rule' && me.settled) me.run.go(performance.now()); }, closed: () => leave() });
  createRing(app, { join: id => { const prop = app.props.get(id); return prop ? sit(prop, MSG.join) : null; }, free: () => !me && !asking, late });
  const stateOf = id => app.store.get('state')?.[STATE.cabinet(id)] ?? null;
  const myId = () => app.store.get('me')?.id;
  const ask = (type, id) => app.net.request(type, { id });
  const toast = (text, kind = 'info', ms) => app.ui.toast(text, { kind, ...(ms ? { ms } : {}) });
  const titleOf = id => gameOf(id)?.title ?? 'the machine';

  // ── standing at the glass ───────────────────────────────────────────────
  const eye = new THREE.Vector3(), look = new THREE.Vector3();
  function follow(cam) {
    const s = me?.stand ?? me ?? last;
    if (!s?.prop) return;
    const prop = app.props.get(s.id) ?? s.prop, vw = innerWidth, vh = innerHeight, rect = screen.now?.rect;
    if (rect) s.pose = eyeFor(s.layout, rect, vw, vh);
    if (!s.pose) return;
    cam.position.copy(eye.set(...pointOf(prop, s.pose.eye)));
    cam.lookAt(look.set(...pointOf(prop, s.pose.look)));
    if (cam.fov !== FOV) { cam.fov = FOV; cam.updateProjectionMatrix(); }
  }
  let last = null;

  /** One's own figure and whoever stands between the eye and the machine are not drawn meanwhile. */
  const unseen = new Set();
  function clearView() {
    if (!me) return;
    const [x, , z] = pointOf(me.prop, [0, 0, 0.9]);
    for (const p of app.players.all()) {
      const near = p.me || Math.hypot(p.x - x, p.z - z) < 1.1;
      if (near && p.avatar?.object) { p.avatar.visible(false); unseen.add(p); } else if (unseen.delete(p)) p.avatar?.visible(true);
    }
  }
  function showAll() { for (const p of unseen) if (p.me || p.distance < 200) p.avatar?.visible(true); unseen.clear(); }

  function stand(prop, side) {
    const { stand: places } = sizeOf(prop.type), [x, z] = places[side] ?? places[0] ?? CABINET.stand[0], at = pointOf(prop, [x, 0.02, z]), { world } = app.voxels;
    if (Math.hypot(at[0] - app.player.x, at[2] - app.player.z) < 0.25 || Math.abs(app.player.y - prop.y) > 1.2) return;
    for (const up of [0.4, 1.4]) if (world?.solid(Math.floor(at[0]), Math.floor(prop.y + up), Math.floor(at[2]))) return;      // something was built there
    app.player.teleport(at[0], Math.max(at[1], app.player.y), at[2], prop.yaw);
  }

  function take(prop, game, side) {
    app.ui.closeAll();
    const layout = layoutOf(prop.type), old = me;
    if (old && old.id === prop.id) { old.run?.stop(); old.side = side; screen.open(layout, game); stand(prop, side); return old; }
    if (old) leave(true);
    me = { prop, id: prop.id, layout, side, run: null, view: null, phase: 'glide', at: performance.now(), cameAt: performance.now(), result: null, pose: null };
    screen.open(layout, game);
    if (!screen.now) { me = null; return null; }
    app.player.hold('arcade', true);
    app.ui.root.classList.add('cinema');
    me.offCamera = app.camera.push('arcade', { update: follow }, { blend: arcade.calm() ? 0 : GLIDE_MS, priority: 40 });
    stand(prop, side);
    app.audio.play('relay:click', { volume: 0.4 });
    return me;
  }

  /** Up from the machine. quiet: the server knows already. */
  function leave(quiet = false) {
    const s = me;
    if (!s) return;
    me = null; last = s;
    if (!quiet && s.phase !== 'result') silent.add(s.run?.run ?? 0);
    s.run?.stop();
    screen.close();
    screen.note('');
    s.offCamera?.();
    app.player.hold('arcade', false);
    app.ui.root.classList.remove('cinema');
    glasses.own(null);
    showAll();
    stick.clear();
    if (!quiet) ask(MSG.leave, s.id).catch(() => {});
    if (s.result && !s.result.line) afterwards(s.result);
  }
  /** The moment after the first runs, when people leave: one next thing, each of them said once. */
  function afterwards(r) {
    const shell = app.tryUse('shell'), say = (id, text) => shell?.hint?.(`arcade.${id}`, text, { once: true });
    if (!arcade.inHall()) { if (app.store.get('world')?.slug === CITY) say('inside', 'Eight games stand inside, and a counter that takes your tickets. The door is between the machines.'); } else if (r.tickets > 0) say('counter', 'Your tickets buy prizes. The counter stands under the board of bulbs, at the end of the hall.');
  }

  // ── a run begins ────────────────────────────────────────────────────────
  async function sit(prop, how = MSG.play) {
    if (asking || (me && me.id !== prop.id)) return;
    const mine = asking = { id: prop.id };
    try {
      const a = await ask(how, prop.id);
      if (asking !== mine) return;
      if (!app.props.get(prop.id)) { ask(MSG.leave, prop.id).catch(() => {}); return; }
      if (a.way === 'play') begin(prop, a);
      else if (a.way === 'next') coinLies(prop, a.place);
      else if (me?.phase === 'asking') waitFor();                     // the friend has not said yes yet; when both have, arcade.begin was here already
    } catch (err) {
      if (asking === mine) { if (me?.phase === 'asking') leave(); toast(err.message, 'warn'); }
    } finally { if (asking === mine) asking = null; }
  }
  function again() { const { prop } = me; me.phase = 'asking'; pressed = true; sit(prop).finally(() => { pressed = false; if (me?.phase === 'asking') me.phase = 'result'; }); }
  function waitFor() {
    const name = me.result?.partner ?? 'your friend';
    me.phase = 'wait';
    screen.wait(`Waiting for ${name}. If they do not answer, you play alone.`);
  }
  function coinLies(prop, place) {
    const st = stateOf(prop.id), who = st?.phase === 'play' ? st.players.map(p => p.name).join(' and ') : st?.next[0]?.name ?? 'Somebody';
    if (me) leave(true);
    app.ui.toast(place === 1 ? `Your coin is on the glass. You are next after ${who}.` : `Your coin is number ${place} on the glass.`, { kind: 'coin', ...(quicker ? { instead: quicker } : {}) });
    quicker = '';
  }

  const host = {
    app,
    keys: () => stick.take(),
    heard(ev) {
      if (!me) return;
      sound(app, me.run.game.id, ev);
      for (const [name] of ev) if (HARD.has(name)) app.input.rumble(0.5, 0.3, 140, { inUi: true });
    },
    /** The run cannot go on here. */
    lost(words) {
      if (!me || me.phase === 'result') return;
      leave();
      toast(words, 'warn');
    },
    /** The line is back and the server has no such run. If it ended meanwhile its result is on the way; if the server fell over nothing comes. */
    unknown(was) {
      if (!me || me.phase === 'result') return;
      me.phase = 'counting'; me.at = performance.now(); me.unknown = { was };
    },
    /** The press did not reach the server, so the rules wait for the next one. */
    unheard() { if (me?.phase === 'rule') screen.rule(me.words); },
    /** The server has forgotten that somebody reads the rules here. Nothing is lost by that: it is asked for another run, and the rules stay. */
    unbegun() {
      if (me?.phase !== 'rule') return;
      me.phase = 'asking'; sit(me.prop);
    },
  };
  /** No result has come. What the house has written down counts, everything else is lost, and either is said. */
  function noResult({ unknown: { was }, run }) {
    leave(true);
    if (was) toast(`${run.game.title}: ${points(was.score)} points. The house counted this run while you were offline.`, 'info', 6500);
    else toast('The house lost this run while you were offline, so it does not count. The next one is free, as always.', 'warn', 6500);
  }

  function begin(prop, a) {
    const game = gameOf(a.game), s = game && take(prop, game, a.side);
    if (!s) { ask(MSG.leave, prop.id).catch(() => {}); return; }
    const mine = app.store.get('me'), players = a.players ?? [{ id: mine.id, name: mine.name, initials: mine.initials, color: mine.color }], now = performance.now();
    s.result = s.unknown = null;
    s.run = (players.length === 2 ? createDuo : createSolo)(host, prop.id, a, game);
    s.players = players;
    s.view = { t: 0, big: true, side: a.side, players, calm: arcade.calm(), flashes: arcade.flashes(), fx: {} };
    s.phase = s.run.two ? 'count' : 'rule';
    s.at = now;
    stick.clear();
    const goes = pressed && !s.run.two && !document.hidden;
    s.words = news || (game.players === 1 && s.run.state?.line !== 0 ? 'Three lamps are your three tries.' : '');
    if (s.run.two) screen.count(Math.ceil((a.startAt - app.net.now()) / 1000), players, a.side, news); else screen.rule(s.words, goes ? '' : 'begin');
    if (goes) s.run.go(now + AGAIN_MS);
    news = ''; pressed = false;
    glasses.own({ id: prop.id, game, state: () => s.run.state, view: { ...s.view, big: false, fx: {} }, painted: true });
    paint(s);
    meanwhile(stateOf(prop.id));
  }

  app.net.on(MSG.begin, a => {
    const prop = app.props.get(a.id);
    if (prop && (me?.id === a.id || asking?.id === a.id)) begin(prop, a); else ask(MSG.leave, a.id).catch(() => {});
  });
  app.net.on(MSG.live, d => { if (me?.run && d.id === me.id) me.run.live(d); });

  // ── a run ends ──────────────────────────────────────────────────────────
  app.net.on(MSG.result, r => {
    if (r.unbegun && !r.joined) {                                     // the rules stood there and nobody pressed: there is no score to show
      const mine = me?.run?.run === r.run;
      silent.delete(r.run);
      if (mine && (r.why || r.removed)) leave(true);
      if (r.why || r.removed) toast(r.why ?? 'The machine was taken away.', 'warn', 6500);
      return;
    }
    if (r.joined) { news = r.unbegun ? '' : r.score > 0 ? `${r.joined} steps in. Your ${points(r.score)} points count.` : `${r.joined} steps in.`; return; }
    if (me?.run?.run === r.run && !r.removed) {
      me.run.settle?.();
      me.result = r;
      if (me.phase !== 'result') { me.phase = 'counting'; me.shownAt = performance.now() + (me.run.over ? OVER_MS : 150); }
      return;
    }
    if (me?.run?.run === r.run) leave(true);
    silent.delete(r.run);
    const why = r.removed ? 'The machine was taken away. ' : '';
    if (r.score > 0) toast(`${why}${titleOf(r.game)}: ${points(r.score)} points${r.record ? ', the top line of this machine.' : r.next ? `. ${points(r.next.score - r.score + 1)} more and you pass ${passes(r.next)}` : r.best ? ', your best run.' : '.'}${r.tickets && !app.tryUse('economy') ? ` +${r.tickets} ${r.tickets === 1 ? 'ticket' : 'tickets'}.` : ''}`, r.record ? 'good' : 'info', 6500);
    else if (why) toast(why.trim(), 'warn');
    if (!r.removed && !r.line) afterwards(r);
  });
  function showResult(s) {
    s.phase = 'result'; s.at = performance.now();
    screen.result(s.result, s);
    if (!app.net.online) screen.note('You are offline.');            // it has been counted, so nothing about that is open any more
    app.audio.play(s.result.record ? 'coin:many' : 'relay:click', { volume: 0.5 });
  }

  // ── every frame ─────────────────────────────────────────────────────────
  function paint(s) { const { now } = screen; if (now && s.run) glasses.show(now.g, s.run.game.id, s.run.state, s.view); }
  app.engine.onFixed(() => { if (me?.run && (me.phase === 'rule' || me.phase === 'play')) me.run.fixed(); });
  app.engine.onUpdate((dt, t) => {
    glasses.frame();
    const s = me;
    if (!s) return;
    if (Math.hypot(app.player.x - s.prop.x, app.player.z - s.prop.z) > FAR * growth(s.prop)) { leave(); return; }            // somebody has moved us elsewhere
    clearView();
    screen.place();
    const now = performance.now(), { run } = s, there = now - s.cameAt > (arcade.calm() ? 0 : GLIDE_MS);
    screen.now?.el.classList.toggle('is-there', there);
    if (there && !s.settled) { s.settled = true; glasses.own({ id: s.id, game: run?.game, state: () => run?.state, view: s.view, painted: false }); }
    if (!run) return;
    if (s.phase === 'count' || (s.phase === 'play' && run.two)) run.update();
    if (s.phase === 'count') { const left = run.startAt - app.net.now(); if (left > 0) screen.count(Math.ceil(left / 1000), s.players, s.side); else s.phase = 'play'; }
    if (s.phase === 'rule' && stick.eager(run.game, there)) run.go(now);              // nothing begins by itself, and whoever knows the rule need not wait
    if (s.phase === 'rule' && !run.waiting) s.phase = 'play';
    if (s.phase === 'play') { screen.play(); if (run.over) { s.phase = 'counting'; s.at = now; } }
    if (s.phase === 'counting' && s.unknown && !s.result && app.net.online && now - s.at > LATE_MS) { noResult(s); return; }
    if (s.phase === 'counting') { if (s.result && now >= s.shownAt) showResult(s); else if (!s.result && now - s.at > COUNT_MS && screen.view !== 'wait') screen.wait(app.net.online ? 'The house is counting.' : 'You are offline. The house counts as soon as you are back.'); }
    if (s.phase !== 'result' || now - s.at < 400) { s.view.t = t; paint(s); }
  }, 700);

  // ── coins and turns ─────────────────────────────────────────────────────
  let turn = null, card = null, lying = new Map(), bid = '', quicker = '';          // bid: the machine whose glass glows for my coin, quicker: the sentence that said so
  app.net.on(MSG.next, d => {
    turn = d;
    const prop = app.props.get(d.id);
    app.audio.play('coin:insert', prop ? { at: [prop.x, prop.y + 1.2, prop.z] } : {});
    app.input.rumble(0.4, 0.6, 220);
    card?.draw();
  });
  /** What one is waiting for, in the lower middle of the picture: the own coin, and the ten seconds in which the machine is one's own. */
  function waiting() {
    if (turn) {
      const prop = app.props.get(turn.id), st = stateOf(turn.id), left = Math.ceil((turn.until - app.net.now()) / 1000);
      const mine = st?.phase === 'offer' && st.next[0]?.id === myId();
      turn.seen ||= mine;                                             // the message comes a moment before the state of the machine
      if (!prop || left <= 0 || (turn.seen && !mine)) { turn = null; return null; }
      if (mine) return { key: `turn${left}`, head: 'You\'ve got next', words: Math.hypot(prop.x - app.player.x, prop.z - app.player.z) > (PROMPT + 0.6) * growth(prop) ? `Come back to ${titleOf(turn.game)}` : titleOf(turn.game), left };
    }
    for (const [id, st] of busy) {
      const i = st.next.findIndex(p => p.id === myId());
      if (i >= 0 && app.props.get(id)) return { key: `coin${id}${i}`, head: '', words: i ? `Your coin is number ${i + 1} at ${titleOf(st.game)}` : `Your coin is next at ${titleOf(st.game)}`, left: 0 };
    }
    return null;
  }
  const busy = new Map();                                             // prop id -> state, of all machines where somebody is
  function mount(el) {
    const { h } = app.ui, box = h('div.arcade-turn', { role: 'status', hidden: true });
    let seen = '';
    el.append(box);
    card = { draw() {
      const w = me ? null : waiting(), key = w?.key ?? '';
      if (key === seen) return;
      const old = seen;
      seen = key;
      box.hidden = !w;
      if (!w) return;
      box.classList.toggle('is-turn', !!w.head);
      if (w.head && old.startsWith('turn')) { box.querySelector('b').textContent = String(w.left); box.querySelector('span').textContent = w.words; return; }
      box.replaceChildren(...(w.head ? [h('b', null, String(w.left)), h('div', null, h('strong', null, w.head), h('span', null, w.words))] : [h('i'), h('span', null, w.words)]));
    } };
    return () => { card = null; };
  }

  /** What a machine says changes what lies on its glass. */
  function onState(e) {
    glasses.onState(e);
    if (!e.key.startsWith('arcade.cab.')) return;
    const id = e.key.slice(11), st = e.value;
    if (st) busy.set(id, st); else busy.delete(id);
    if (bid === id && (st?.phase !== 'play' || st.next.some(p => p.id === myId()))) bid = '';
    coinsOf(id, st?.next.length ?? 0);
    if (me?.id === id) meanwhile(st);
    card?.draw();
  }
  /** Somebody else was quicker at a machine for two: until my coin lies there or the match is over, the glass glows for me. */
  function late(id, words) {
    if (!words && asking?.id !== id) return;
    const before = bid;
    bid = id; quicker = words;
    for (const at of new Set([before, id])) if (at) coinsOf(at, stateOf(at)?.next.length ?? 0);
    toast(words);
  }
  function coinsOf(id, n) {
    const old = lying.get(id) ?? 0, view = glasses.recs.get(id)?.view, glows = bid === id && n < 4;
    if (n) lying.set(id, n); else lying.delete(id);
    if (!view || (old === n && !!view.userData.arcade.coins === (n > 0 || glows) && !!view.userData.arcade.glows === glows)) return;
    const coins = model.coins(view, n, app.props.kit, glows), prop = app.props.get(id);
    if (coins && n > old && prop) {
      app.audio.play('coin:insert', { at: pointOf(prop, [0, 1, 0.3]), volume: 0.8 });
      app.fx.burst('sparks', pointOf(prop, [0.28, 1.04, 0.3]), { color: '#ffd27a', count: 8, scale: 0.4 });
    }
  }
  /** While I stand at the glass: somebody puts a coin there, is asked to come along, or begins after me. */
  function meanwhile(st) {
    const id = myId(), names = (st?.next ?? []).filter(p => p.id !== id).map(p => p.name), asked = st?.asked ?? [];
    screen.note(names.length ? `${names[0]}'s coin is on the glass${names.length > 1 ? `, and ${names.length - 1} more` : ''}`
      : asked.length ? `${asked.length > 2 ? `${asked.length} people are` : `${asked.join(' and ')} ${asked.length > 1 ? 'are' : 'is'}`} asked to join` : '', names.length);
    if (me.phase === 'result' && st?.phase === 'play' && !st.players.some(p => p.id === id)) {
      const who = st.players[0].name;
      leave(true);
      stepAside();
      toast(`${who} plays now. Watch, or put your coin on the glass.`);
    }
  }
  function stepAside() {
    const prop = last.prop, { w } = sizeOf(prop.type), { world } = app.voxels;
    for (const dir of [1, -1]) {
      const at = pointOf(prop, [dir * (w / 2 + 0.55), 0.02, 1.15]);
      if ([0.4, 1.4].some(up => world?.solid(Math.floor(at[0]), Math.floor(prop.y + up), Math.floor(at[2]))) || app.players.all().some(p => !p.me && Math.hypot(p.x - at[0], p.z - at[2]) < 0.7)) continue;
      app.player.teleport(at[0], Math.max(at[1], app.player.y), at[2], prop.yaw + dir * 0.45);
      return;
    }
  }

  // ── the prompt ──────────────────────────────────────────────────────────
  function label(prop) {
    const st = stateOf(prop.id), title = titleOf(prop.data.game), id = myId(), mine = st?.next.findIndex(p => p.id === id) ?? -1;
    if (st?.phase === 'offer') return mine === 0 ? `Play ${title}, it is your turn` : mine > 0 ? 'Take your coin back' : 'Put your coin on the glass';
    if (st?.phase !== 'play') return `Play ${title}`;
    const [first] = st.players;
    if (joins(st, mine)) return `Join ${first.name} at ${title}`;
    if (mine >= 0) return 'Take your coin back';
    return st.next.length >= 4 ? 'Four coins lie here already' : `Play after ${first.name}: coin on the glass`;
  }
  const joins = (st, mine) => gameOf(st.game)?.players === 2 && st.players.length === 1 && (st.next.length === 0 || mine === 0);
  function use(prop) {
    const st = stateOf(prop.id), mine = st?.next.findIndex(p => p.id === myId()) ?? -1;
    if (mine >= 0 && !(st.phase === 'offer' && mine === 0) && !(st.phase === 'play' && joins(st, mine))) {
      ask(MSG.leave, prop.id).then(() => toast('The coin is back in your pocket.', 'coin'), err => toast(err.message, 'warn'));
      return;
    }
    sit(prop);
  }
  function prompt(prop) {
    prompts.get(prop.id)?.();
    prompts.delete(prop.id);
    if (prop.type !== PROP.cabinet && prop.type !== PROP.double) return;
    const big = growth(prop), at = pointOf(prop, [0, Math.min(1.23, EYES / big), 0.3]), range = PROMPT + (big - 1) * sizeOf(prop.type).w * 0.4;        // as wide as it is, it is used from its corners, too
    prompts.set(prop.id, app.interact.add({ id: `arcade:${prop.id}`, at, range, priority: FIRST, label: () => label(prop), enabled: () => !me && !asking && app.player.mode !== 'seat', run: () => use(prop) }));
  }

  // ── what goes on around ─────────────────────────────────────────────────
  app.bus.on('world:enter', () => {
    for (const prop of app.props.all()) prompt(prop);
    busy.clear(); lying.clear();
    for (const [key, value] of Object.entries(app.store.get('state') ?? {})) if (key.startsWith('arcade.cab.')) {
      onState({ key, value });
      if (value.phase === 'play' && value.players.some(p => p.id === myId())) ask(MSG.leave, key.slice(11)).catch(() => {});      // a run of a page that is gone: what was reached counts
    }
  });
  app.bus.on('world:leave', () => {
    asking = null; turn = null; last = null; bid = '';
    leave(true);
    for (const off of prompts.values()) off();
    prompts.clear(); busy.clear(); lying.clear(); silent.clear();
  });
  app.bus.on('prop:add', ({ prop }) => prompt(prop));
  app.bus.on('prop:update', ({ prop }) => prompt(prop));
  app.bus.on('prop:remove', ({ prop }) => {
    prompts.get(prop.id)?.();
    prompts.delete(prop.id);
    if (me?.id === prop.id) { const { phase } = me; leave(true); if (phase === 'result') toast('The machine was taken away.', 'warn'); }
  });
  app.bus.on('state', onState);
  app.bus.on('net:lost', () => { if (!me) return; me.unknown = null; screen.note(`You are offline.${me.phase === 'result' ? '' : me.run?.begun ? ' If you are back soon, this run still counts.' : ' The rules wait until you are back.'}`); });      // the next return asks again
  app.bus.on('net:back', () => { glasses.again(); if (me) { meanwhile(stateOf(me.id)); if (me?.phase !== 'result') me?.run?.resync(); } });
  document.addEventListener('visibilitychange', () => {
    const { hidden } = document;
    if (!me?.run) return;
    stick.clear();
    if (me.phase !== 'rule' && me.phase !== 'play') return;
    me.run.quiet(hidden);
    if (!hidden && me.run.begun && !me.run.two) { me.phase = 'rule'; screen.rule('Your run has waited for you.', 'go on'); }
  });

  // ── the machine ─────────────────────────────────────────────────────────
  function make(type) {
    return {
      build(kit, data, prop) {
        const view = model.build(kit, data, type);
        if (prop) { glasses.attach(view, prop); view.userData.arcade.coinsLater = true; }
        return view;
      },
      update(view, prop) {
        const a = view.userData.arcade;
        if (!a.coinsLater) return;
        a.coinsLater = false;
        for (const mesh of view.children) if (mesh !== view.children[0]) mesh.castShadow = false;       // the wood alone throws the shadow
        coinsOf(prop.id, busy.get(prop.id)?.next.length ?? 0);
      },
      use: prop => use(prop),
      dispose(view, prop) { glasses.detach(prop.id, view); },
    };
  }

  const api = probe.api = {
    /** Begins to play at a machine; for the broken cabinet, which has a model of its own. */
    sit,
    /** The model of a cabinet for (kit, { game }, type); without a game the glass is dark. */
    build(kit, data, type, prop = null) { const view = model.build(kit, data, type); if (prop) glasses.attach(view, prop); return view; },
    /** Tells that a model made with build(..., prop) is gone. */
    gone: (view, prop) => glasses.detach(prop.id, view),
    /** What the room knows of a machine, or null: { game, run, phase, players, next, startAt, until }. */
    stateOf,
    /** The run of one's own that is on: { id, game, state } or null. */
    playing: () => (me?.run ? { id: me.id, game: me.run.game.id, state: me.run.state, phase: me.phase, side: me.run.side, frame: me.run.frame, run: me.run.run } : null),
    /** Paints over idle machines, see cabinets/glass.js: glass(id or null for all, paint(g, { id, game, t }) or null) -> Off. */
    glass: glasses.glass,
    /** The run that is played again on a glass, for tests, and which glasses move. */
    watched: glasses.watched, moving: glasses.moving,
  };
  return {
    api,
    start() {
      for (const type of [PROP.cabinet, PROP.double]) app.props.model(type, make(type));
      app.ui.hud({ id: 'arcade.turn', slot: 'bottom', order: -5, mount });
      setInterval(() => card?.draw(), 250);
    },
  };
}
