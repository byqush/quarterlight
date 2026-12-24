// The cabinet that is out of order, its three parts, and the ride once it runs. Owner: W16.5.
// What this person has found and mended is asked of the server on the way in; where the parts are and what the stops are called only it knows.
import { MSG, PROP, STATE } from '../../shared/ids.js';
import { gameOf } from '../../shared/games/index.js';
import { MINE, PARTS, REACH, partOf } from '../../shared/defs/hall.js';
import { chip } from '../chip.js';
import { pointOf } from '../lib.js';

const GAME = 'tram';
const GLEAM_MS = 3600, GLEAM_NEAR = 6.5;               // a part catches the light now and then, for whoever is close already
const LAMP = { missing: '#5a2430', found: '#38d6c4' };

export function createBroken(arcade) {
  const { app } = arcade, prompts = new Map();
  let mine = null, ride = null, after = null, gleamAt = 0;       // mine: { parts, mended, rode } or null while unknown

  const roomState = () => app.store.get('state')?.[STATE.broken] ?? null;
  const awake = () => !!mine?.mended || (roomState()?.until ?? 0) > app.net.now();
  const has = id => !!mine?.parts.includes(id);
  const toast = (text, kind = 'info', ms) => app.ui.toast(text, { kind, ...(ms ? { ms } : {}) });
  const learn = a => { if (Array.isArray(a?.parts)) mine = { parts: a.parts, mended: a.mended, rode: a.rode }; };
  const low = text => text[0].toLowerCase() + text.slice(1);

  async function ask() {
    const world = app.store.get('world')?.id;
    try { const a = await app.net.request(MINE, {}); if (app.store.get('world')?.id === world) learn(a); } catch (err) { app.log.warn('What the broken cabinet lacks is not known yet', err.message); }
  }

  // ── the parts ───────────────────────────────────────────────────────────
  async function pick(prop) {
    const at = [prop.x, prop.y + 0.25, prop.z], part = partOf(prop.data.part);
    let a;
    try { a = await app.props.use(prop.id); } catch (err) { toast(err.message, 'warn'); return; }
    learn(a);
    app.audio.play('arcade:part', { volume: 0.9 });
    app.fx.burst('sparkle', at, { color: '#ffd27a' });
    app.input.rumble(0.3, 0.5, 120);
    if (mine.mended) toast(`${part.title}. The machine has one already, but a spare never hurts.`, 'good');
    else if (!a.left) toast(`${part.title}. That was the last one. The machine at the end of the hall is waiting for you.`, 'good', 7000);
    else toast(`${part.title}. It belongs into the machine that is out of order, at the end of the hall. ${a.left === 2 ? 'Two more are' : 'One more is'} missing.`, 'good', 7000);
  }
  function partModel(kit, id) {
    const brass = kit.mat({ color: '#c89b4a', metal: 0.8, rough: 0.3 }), dark = kit.mat({ color: '#241a1c', rough: 0.8 }), out = kit.group(), lying = m => { m.rotation.z = Math.PI / 2; return m; };
    if (id === 'fuse') {
      out.add(lying(kit.cyl(0.055, 0.055, 0.24, kit.mat({ color: '#ffd9a0', glow: '#ffb25a', glowPower: 0.35, rough: 0.1 }), [0, 0.07, 0], 14)));
      for (const s of [-1, 1]) out.add(lying(kit.cyl(0.066, 0.066, 0.08, brass, [s * 0.14, 0.07, 0], 14)), kit.box(0.09, 0.02, 0.05, brass, [s * 0.21, 0.07, 0]));
    } else if (id === 'belt') {
      out.add(kit.tube(Array.from({ length: 17 }, (_, i) => { const a = i / 16 * Math.PI * 2; return [Math.sin(a) * 0.24, 0.045 + Math.sin(a * 2) * 0.018, Math.cos(a) * 0.17]; }), 0.028, dark));
      out.add(kit.box(0.07, 0.066, 0.07, brass, [0, 0.045, 0.17]));
    } else {
      out.add(lying(kit.cyl(0.022, 0.028, 0.4, kit.mat({ color: '#a9aec0', metal: 0.85, rough: 0.25 }), [0, 0.07, 0], 10)), kit.ball(0.07, kit.mat({ color: '#d8433a', rough: 0.25 }), [0.22, 0.075, 0]), lying(kit.cyl(0.05, 0.05, 0.05, brass, [-0.18, 0.07, 0], 12)));
    }
    return kit.join(out);
  }
  const part = {
    build(kit, data) { const inner = partModel(kit, data.part), out = kit.group(inner); out.userData.inner = inner; return out; },
    update(view, prop) { view.userData.inner.visible = !has(prop.data.part); },
  };

  // ── the machine ─────────────────────────────────────────────────────────
  /** Three small lamps on the front say what is in already. */
  function lamps(kit) {
    const out = kit.group(), dark = kit.mat({ color: '#0b0a14', rough: 0.6 });
    PARTS.forEach(({ id }, i) => {
      const on = has(id) || mine?.mended, color = on ? LAMP.found : LAMP.missing, x = (i - 1) * 0.2;
      out.add(kit.box(0.13, 0.1, 0.02, dark, [x, 0.74, 0.358]), kit.box(0.075, 0.045, 0.02, kit.mat({ color, ...(on ? { glow: color, glowPower: 1.3 } : {}), rough: 0.3 }), [x, 0.74, 0.366]));
    });
    return kit.join(out);
  }
  function note(kit) {
    const out = kit.group(), paper = kit.sign('OUT OF ORDER.\nBACK IN A MINUTE.\nIDA', { color: '#2a2433', back: '#efe5d3', font: 'barlow', size: 0.115 });
    paper.position.set(0.015, 1.3, 0.19); paper.rotation.set(-0.24, 0, -0.045, 'YXZ');
    for (const x of [-0.24, 0.26]) { const tape = kit.box(0.09, 0.035, 0.004, kit.mat({ color: '#c9b48c', rough: 0.9 }), [x, 1.44 - x * 0.05, 0.165]); tape.rotation.set(-0.24, 0, x < 0 ? 0.6 : -0.5); out.add(tape); }
    out.add(paper);
    return out;
  }

  const machine = {
    build(kit, data, prop) {
      const { cabinets } = arcade, body = cabinets?.build(kit, {}, PROP.cabinet) ?? kit.group(), rest = kit.group(body, note(kit), lamps(kit)), out = kit.group(rest);
      out.userData.broken = { rest, lamps: rest.children.at(-1), known: '', run: null, kit };
      return out;
    },
    update(view, prop) {
      const b = view.userData.broken, on = awake(), known = `${mine?.parts.join() ?? ''}|${!!mine?.mended}`;
      if (known !== b.known) {
        b.known = known;
        b.rest.remove(b.lamps); app.engine.dispose(b.lamps);
        b.lamps = lamps(b.kit);
        b.rest.add(b.lamps); app.engine.lit(b.lamps);
      }
      if (on && !b.run && arcade.cabinets) {
        b.run = arcade.cabinets.build(b.kit, { game: GAME }, PROP.cabinet, prop);
        view.add(b.run); app.engine.lit(b.run);
      }
      b.rest.visible = !on || !b.run;
      if (b.run) b.run.visible = on;
    },
    dispose(view, prop) { const { run } = view.userData.broken; if (run) arcade.cabinets?.gone(run, prop); },
  };

  /** What is missing, in Ida's words. */
  async function lacks(prop, a) {
    const { h, icon } = app.ui, list = h('ul.arcade-slots', null, a.slots.map(s => h('li', { class: s.have ? 'is-in' : '' },
      h('i', { 'aria-hidden': 'true' }, icon(s.have ? 'check' : 'search', 20)), h('div', null, h('strong', null, s.title), h('span', null, s.have ? 'It is here.' : s.words)))));
    const left = a.slots.filter(s => !s.have).length, words = `${a.together ? 'Together you have more than alone. ' : ''}${left === 3 ? 'Three things are gone, and each has left a label.' : left === 2 ? 'Two things are still gone.' : 'One thing is still gone.'}`;
    const answer = await app.ui.dialog({ title: 'Out of order. Back in a minute.', body: h('div.arcade-inside', null, h('p', null, words), list), actions: [...(a.awake ? [{ id: 'ride', label: 'Ride along' }] : []), { id: 'ok', label: left === 1 ? 'I will look for it' : 'I will look for them', primary: true }] });
    if (answer?.action === 'ride' && app.props.get(prop.id)) arcade.cabinets?.sit(prop);
  }

  async function use(prop) {
    const st = arcade.cabinets?.stateOf(prop.id), id = app.store.get('me')?.id, lies = st?.next.findIndex(p => p.id === id) ?? -1;
    if (awake()) {
      if (lies >= 0 && !(st.phase === 'offer' && lies === 0)) { app.net.request(MSG.leave, { id: prop.id }).then(() => toast('The coin is back in your pocket.', 'coin'), err => toast(err.message, 'warn')); return; }
      arcade.cabinets?.sit(prop);
      return;
    }
    let a;
    try { a = await app.props.use(prop.id); } catch (err) { toast(err.message, 'warn'); return; }
    learn(a);
    if (a.way === 'lacks') { app.audio.play('switch:flip', { volume: 0.4, rate: 0.8 }); lacks(prop, a); } else if (a.way === 'mended') toast(a.with.length ? `${a.with.join(' and ')} and you have put it together. It drives a line nobody has heard of.` : 'Fuse, belt, lever. It runs, and it drives a line nobody has heard of.', 'good', 7000);
  }
  function label(prop) {
    if (!awake()) return mine && mine.parts.length === PARTS.length ? 'Put the three parts in' : 'Look inside';
    const st = arcade.cabinets?.stateOf(prop.id), id = app.store.get('me')?.id, lies = st?.next.findIndex(p => p.id === id) ?? -1;
    if (lies >= 0) return st.phase === 'offer' && lies === 0 ? 'Ride Line 0, it is your turn' : 'Take your coin back';
    return st?.phase === 'play' ? `Ride after ${st.players[0].name}: coin on the glass` : 'Ride Line 0';
  }

  /** It wakes up, for everybody who is in the hall. */
  function wakes(prop) {
    const at = pointOf(prop, [0, 1.75, 0.4]);
    app.audio.play('arcade:wakes', { at, volume: 1 });
    app.fx.burst('sparks', at, { color: '#ffd27a', count: arcade.calm() ? 8 : 26 });
    app.fx.burst('sparkle', pointOf(prop, [0, 1.3, 0.4]), { color: '#38d6c4' });
  }

  // ── the ride ────────────────────────────────────────────────────────────
  /** The strip below the glass keeps the first letter of every stop. The names of the stops come from the server with the run. */
  function strip(s) {
    const { h } = app.ui, page = app.ui.root.querySelector('.arcade-screen');
    if (!page) return;
    if (!ride.el || ride.el.parentNode !== page) {
      ride.seen = -1;
      ride.el = h('div.arcade-line', { role: 'status' }, h('p'), h('ol', null, s.names.map(() => h('li'))));
      page.append(ride.el);
    }
    if (ride.seen === s.n) return;
    ride.seen = s.n;
    [...ride.el.querySelectorAll('li')].forEach((li, i) => { li.textContent = i < s.n ? s.names[i][0] : ''; li.classList.toggle('is-on', i < s.n); li.classList.toggle('is-new', i === s.n - 1); });
    ride.el.querySelector('p').textContent = s.n ? s.names[s.n - 1] : `Line 0. ${s.names.length} stops, and nobody is in a hurry.`;
  }
  function endRide() { ride?.el?.remove(); ride = null; }

  /** The list of the stops, once, after the first ride to the end. What comes next stands below it. */
  function keepsake({ stops, first }) {
    if (!first) return;
    const { h } = app.ui;
    app.ui.dialog({
      title: 'Line 0, all ten stops',
      body: h('div.arcade-inside', null, h('ol.arcade-stops', null, stops.map(n => h('li', null, h('b', null, n[0]), n.slice(1)))),
        h('p', null, 'The ticket is in your bag, punched ten times. Whoever drives a line like this has a workshop somewhere: look for the door of The Repair Shop in the city.')),
      actions: [{ id: 'ok', label: 'Keep it', primary: true }],
    });
  }

  app.net.on(MSG.result, r => { if (r.line) { if (mine && r.stops) mine.rode = true; if (r.stops) after = r; } });

  function frame() {
    const p = arcade.cabinets?.playing?.() ?? null, prop = p && app.props.get(p.id);
    if (p && prop?.type === PROP.broken) {
      if (ride?.run !== p.run) { endRide(); ride = { run: p.run, seen: -1, el: null }; }
      if (p.state?.names) strip(p.state);
    } else if (ride) endRide();
    if (after && !p && !app.ui.anyOpen() && !app.ui.root.classList.contains('cinema')) { const r = after; after = null; keepsake(r); }

    const now = performance.now();
    if (!mine || now < gleamAt || !arcade.inHall()) return;
    gleamAt = now + GLEAM_MS;
    for (const q of app.props.all(PROP.part)) if (!has(q.data.part) && Math.hypot(q.x - app.player.x, q.y - app.player.y, q.z - app.player.z) < GLEAM_NEAR) app.fx.burst('sparkle', [q.x, q.y + 0.15, q.z], { color: '#ffd27a', scale: 0.6 });
  }

  // ── prompts ─────────────────────────────────────────────────────────────
  const free = () => !arcade.cabinets?.playing?.() && app.player.mode !== 'seat';
  function prompt(prop) {
    prompts.get(prop.id)?.();
    prompts.delete(prop.id);
    if (prop.type === PROP.part) {
      const what = partOf(prop.data.part);
      prompts.set(prop.id, app.interact.add({ id: `arcade:${prop.id}`, at: [prop.x, prop.y + 0.2, prop.z], range: REACH.part - 0.4, label: () => `Take the ${low(what?.title ?? 'part')}`, enabled: () => !!mine && !has(prop.data.part) && free(), run: () => pick(prop) }));
    } else if (prop.type === PROP.broken) prompts.set(prop.id, app.interact.add({ id: `arcade:${prop.id}`, at: pointOf(prop, [0, 1.23, 0.3]), range: 3, label: () => label(prop), enabled: () => !!mine && free(), run: () => use(prop) }));
  }

  return {
    start() {
      app.props.model(PROP.broken, machine);
      app.props.model(PROP.part, part);
      chip(app, 'part', { notes: [[523, 70], [784, 70], [1047, 180]], wave: 'triangle', volume: 0.55 });
      chip(app, 'wakes', { notes: [[55, 260], [110, 260], [220, 220], [440, 200], [660, 120], [880, 320]], wave: 'sawtooth', slide: true, noise: 900, volume: 0.6 });
      app.bus.on('prop:add', ({ prop }) => prompt(prop));
      app.bus.on('prop:remove', ({ prop }) => { prompts.get(prop.id)?.(); prompts.delete(prop.id); });
      app.bus.on('world:enter', () => {
        if (!arcade.inHall()) return;
        for (const type of [PROP.part, PROP.broken]) for (const prop of app.props.all(type)) prompt(prop);
        ask();
      });
      app.bus.on('world:leave', () => { for (const off of prompts.values()) off(); prompts.clear(); endRide(); mine = null; after = null; });
      app.bus.on('net:back', () => { if (arcade.inHall()) ask(); });
      let ran = false;
      app.bus.on('state', ({ key, value }) => {
        if (key !== STATE.broken) return;
        const prop = app.props.all(PROP.broken)[0];
        if (value && !ran && prop) { wakes(prop); if (!mine?.mended) ask(); }                 // perhaps a friend has just used what I carry
        ran = !!value;
      });
      app.bus.on('world:enter', () => { ran = !!roomState(); });
      app.engine.onUpdate(frame, 690);
      if (!gameOf(GAME)) app.log.error(`The broken cabinet drives "${GAME}", and there is no such game`);
    },
  };
}
