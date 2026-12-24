// The Magnet and the Press in the browser: their bodies, what one hears and feels of their blows, the bar at the top, and what comes after. Owner: W15.5.
// Everything is drawn from the state of the entity (shared/bosses.js) and server time, so all see the same moment. The bodies are in client/bosses/*.js.
import { ENT, MSG, STATE, TELL } from '../shared/ids.js';
import { BOSSES, KIT_LIMIT, PULL, clock, isOpen } from '../shared/bosses.js';
import { clang, noise, tone } from './lib.js';
import { build as buildMagnet } from './bosses/magnet.js';
import { build as buildPress } from './bosses/press.js';

const BODIES = { magnet: buildMagnet, press: buildPress };
const GRIP = 13;                          // how fast feet get their own speed back on the ground, per second: a pull has to be that much stronger
const SEEN = 48;                          // metres within which somebody who only watches sees the bar as well
const QUAKE = 26;                         // metres within which the ground shakes
const NEXT_MS = 15000;                    // how long the line with the next step stays
const LINES = {                           // what to do now, in as few words as fit beside a fight
  magnet: { pull: 'It draws you in. Run away from it', drop: 'It falls. Leave the circle', charge: 'It charges. Step aside', gather: 'It picks up scrap. Keep walking', throw: 'Scrap. Keep walking', flip: 'Go out, then in' },
  press: { line: 'Step aside, not backwards', cross: 'Stand between the arms, then move on', rings: 'Let a ring pass, then step into it', walls: 'Stand in the teal lane', call: 'It calls for help' },
};
const CLOSED = 'Closed. Wait until it opens';

function sounds(app) {
  const add = (name, d, make) => app.audio.define(`arena:boss-${name}`, { bus: 'sfx', volume: 0.85, near: 12, far: 110, priority: 3, seconds: 1.5, ...d, make });
  add('slam', { caption: 'Something heavy strikes the ground', seconds: 1.2 }, (ctx, out, at) => { tone(ctx, out, at, { f: 92, to: 26, gain: 1, d: 0.65 }); noise(ctx, out, at, { f: 300, to: 70, gain: 0.9, d: 0.45, q: 0.6 }); clang(ctx, out, at, { f: 96, gain: 0.45, d: 0.9, bright: 0.5 }); });
  add('wind', { caption: 'Hydraulics rise', seconds: 1, volume: 0.55 }, (ctx, out, at) => { tone(ctx, out, at, { f: 70, to: 190, gain: 0.35, a: 0.5, d: 0.35, type: 'sawtooth' }); noise(ctx, out, at, { f: 900, to: 2600, gain: 0.18, a: 0.6, d: 0.25, q: 3 }); });
  add('enter', { caption: 'Something falls from the sky', seconds: 2.8, priority: 4 }, (ctx, out, at) => { tone(ctx, out, at, { f: 620, to: 90, gain: 0.3, a: 1.9, d: 0.7, type: 'triangle' }); noise(ctx, out, at, { f: 2400, to: 300, gain: 0.35, a: 2, d: 0.6, q: 1.4 }); });
  add('pull', { caption: 'A magnet hums and draws', seconds: 3.2 }, (ctx, out, at) => { for (const [f, g] of [[55, 0.5], [82.5, 0.35], [110.6, 0.25]]) tone(ctx, out, at, { f, to: f * 2.4, gain: g, a: 2.2, d: 0.9, type: 'sawtooth' }); noise(ctx, out, at, { f: 300, to: 1800, gain: 0.25, a: 2.3, d: 0.8, q: 2 }); });
  add('throw', { caption: '', seconds: 0.5, volume: 0.6 }, (ctx, out, at) => { noise(ctx, out, at, { f: 380, to: 1300, gain: 0.7, a: 0.05, d: 0.25, q: 1.2 }); clang(ctx, out, at, { f: 330, gain: 0.16, d: 0.2 }); });
  add('charge', { caption: 'It charges', seconds: 1 }, (ctx, out, at) => { noise(ctx, out, at, { f: 260, to: 1700, gain: 0.8, a: 0.18, d: 0.5, q: 0.8 }); tone(ctx, out, at, { f: 60, to: 150, gain: 0.5, a: 0.2, d: 0.4, type: 'sawtooth' }); });
  add('open', { caption: 'Steam. Its core lies open', seconds: 1.6, priority: 4 }, (ctx, out, at) => { noise(ctx, out, at, { f: 5200, to: 2200, gain: 0.55, a: 0.03, d: 1.3, q: 0.5, type: 'highpass' }); clang(ctx, out, at, { f: 190, gain: 0.4, d: 0.5 }); [392, 523.3, 784].forEach((f, i) => tone(ctx, out, at + 0.12 + i * 0.09, { f, gain: 0.28, d: 0.4, type: 'triangle' })); });
  add('close', { caption: 'It closes again', seconds: 0.6, volume: 0.6 }, (ctx, out, at) => { clang(ctx, out, at, { f: 150, gain: 0.5, d: 0.35, bright: 0.4 }); tone(ctx, out, at, { f: 300, to: 110, gain: 0.3, d: 0.2 }); });
  add('turn', { caption: 'A factory horn. It changes its ways', seconds: 2, priority: 4 }, (ctx, out, at) => { for (const f of [87.3, 110, 116.5, 174.6]) tone(ctx, out, at, { f, to: f * 0.985, gain: 0.26, a: 0.12, d: 1.5, type: 'sawtooth' }); noise(ctx, out, at, { f: 700, gain: 0.2, a: 0.1, d: 1.2 }); });
  add('call', { caption: 'It rings for help', seconds: 1.4 }, (ctx, out, at) => { for (let i = 0; i < 6; i++) clang(ctx, out, at + i * 0.14, { f: 880, gain: 0.25, d: 0.16, bright: 1.2 }); });
  add('fall', { caption: 'It comes apart', seconds: 3.6, priority: 5, volume: 1 }, (ctx, out, at) => {
    for (let i = 0; i < 14; i++) clang(ctx, out, at + i * 0.13 + Math.random() * 0.1, { f: 90 + Math.random() * 420, gain: 0.32 * (1 - i * 0.04), d: 0.5 });
    tone(ctx, out, at, { f: 130, to: 24, gain: 0.9, a: 0.4, d: 1.4 }); noise(ctx, out, at + 0.5, { f: 1400, to: 90, gain: 0.8, a: 0.3, d: 1.6, q: 0.5 });
  });
  add('gift', { caption: 'A lamp mends somebody', seconds: 0.9, volume: 0.7, priority: 2 }, (ctx, out, at) => { [523.3, 659.3, 987.8].forEach((f, i) => tone(ctx, out, at + i * 0.07, { f, gain: 0.35, d: 0.5, type: 'triangle' })); });
}

export function create(arena) {
  const { app } = arena, { h } = app.ui, { kit } = app.props, live = new Set(), at = [0, 0, 0], shown = { at };
  sounds(app);

  // ── bodies ──────────────────────────────────────────────────────────────
  const dist = ent => Math.hypot(ent.x - app.player.x, ent.z - app.player.z);
  const play = (name, ent) => { at[0] = ent.x; at[1] = ent.y + 2; at[2] = ent.z; app.audio.play(`arena:boss-${name}`, shown); };
  function quake(ent, power) {
    const near = 1 - dist(ent) / QUAKE;
    if (near <= 0) return;
    if (!arena.calm()) app.camera.shake(power * near, 320);
    app.input.rumble(0.7 * near, 0.4 * near, 220);
  }
  function slam(ent, power = 0.55) {
    const foot = [ent.x, ent.y + 0.15, ent.z];
    play('slam', ent);
    app.fx.burst('dust', foot, { scale: 2.6, count: 40 });
    app.fx.burst('shock', foot, { color: '#ff7a3d', scale: 1.6 });
    quake(ent, power);
  }
  /** Something new begins: what one hears and sees at that moment. */
  function begin(ent, act) {
    const v = ent.data.view, was = v.was;
    v.was = act.n;
    if (isOpen(act)) { play('open', ent); app.fx.burst('steam', [ent.x, ent.y + 2, ent.z], { scale: 2.4, count: 26 }); light(ent, true); return; }
    if (was === 'open' || was === 'reel') { light(ent, false); if (act.n !== 'fall') play('close', ent); }
    if (act.n === 'enter') play('enter', ent);
    else if (act.n === 'fall') { play('fall', ent); v.sparks = 0; }
    else if (['pull', 'charge', 'turn', 'call'].includes(act.n)) play(act.n, ent);
    else if (act.n === 'flip' || act.n === 'drop' || act.land) play('wind', ent);
    if (act.n === 'turn') { app.fx.burst('zap', [ent.x, ent.y + 3, ent.z], { color: '#ffd27a', scale: 2.4 }); quake(ent, 0.35); }
  }
  /** The open core throws its light on everything around it. */
  function light(ent, on) { app.voxels.emitter(`arena:${ent.id}`, on ? [ent.x, ent.y + 2, ent.z] : null, [15, 8, 4]); }

  app.ents.type(ENT.boss, {
    create(ent) {
      const view = (BODIES[ent.state.kind] ?? BODIES.press)(kit), holder = kit.group(view.group);
      ent.data.view = Object.assign(view, { last: arena.now(), was: null, at: 0, sparks: 9e9, beat: 0 });
      live.add(ent);
      return holder;
    },
    update(ent, dt) {
      const v = ent.data.view, { act } = ent.state, now = arena.now();
      v.pose(act, now, arena.calm(), Math.min(dt, 0.1));
      if (!act) return;
      if (act.at !== v.at) { v.at = act.at; if (now - act.at < 1500) begin(ent, act); else v.was = act.n; }
      // the moments in which it strikes, once each
      for (const t of v.times(act)) if (t > v.last && t <= now) slam(ent);
      if (act.n === 'enter' && act.until > v.last && act.until <= now) slam(ent, 0.8);
      v.last = now;
      if (act.n === 'throw' && now > v.beat) { v.beat = now + 280; play('throw', ent); }
      if (act.n === 'fall' && now > v.sparks && now < act.until - 500) {
        v.sparks = now + 170;
        const p = [ent.x + (Math.random() - 0.5) * 4, ent.y + 0.6 + Math.random() * 3.5, ent.z + (Math.random() - 0.5) * 4];
        app.fx.burst(Math.random() < 0.4 ? 'smoke' : 'sparks', p, { color: Math.random() < 0.5 ? '#ffb648' : undefined, scale: 1.8 });
        if (now - act.at > 1300 && !v.down) { v.down = true; slam(ent, 0.7); app.fx.burst('coin', [ent.x, ent.y + 2, ent.z], { scale: 1.6, count: 40 }); }
      }
    },
    dispose(ent) {
      live.delete(ent);
      light(ent, false);
      app.engine.dispose(ent.object);
    },
  });

  app.net.on(TELL.boss, ({ gift, at: where }) => {
    if (!gift || !where) return;
    app.fx.burst('heal', [where[0], where[1] + 0.8, where[2]], { scale: 1.3 });
    app.audio.play('arena:boss-gift', { at: where });
  });

  // ── being drawn in, and not standing inside of it ───────────────────────
  // A zone of the physics that exists only here: the speed of a person belongs to their own browser. The server allows the extra speed while it draws.
  const ZONE = 'arena:boss', push = [0, 0, 0];
  let zoned = false;
  function zone(on) {
    if (on === zoned) return;
    zoned = on;
    if (on) app.physics.colliders.zone(ZONE, { c: [0, 0, 0], h: [1e5, 1e5, 1e5] }, { push }); else app.physics.colliders.remove(ZONE);
  }
  app.engine.onFixed(() => {
    if (!live.size) { zone(false); return; }
    zone(true);
    push[0] = push[1] = push[2] = 0;
    const me = arena.me(), { x, y, z, grounded } = app.player, now = arena.now(), grip = grounded ? GRIP : 1.6;
    for (const ent of live) {
      const { act, kind, b } = ent.state, def = BOSSES[kind], dx = ent.x - x, dz = ent.z - z, d = Math.hypot(dx, dz) || 0.01;
      if (!act || act.n === 'enter' || act.n === 'fall') continue;
      if (act.n === 'pull' && b === me.bout && me.state === 'up' && d < PULL.r && d > 1.2 && now > act.at + PULL.sign && now < act.at + PULL.sign + PULL.ms) { push[0] += dx / d * PULL.speed * grip; push[2] += dz / d * PULL.speed * grip; }
      const in_ = def.r * 0.85 - d;
      if (in_ > 0 && y > ent.y - 2 && y < ent.y + def.h) { const p = (3 + in_ * 4) * GRIP; push[0] -= dx / d * p; push[2] -= dz / d * p; }
    }
  }, 290);

  // ── the bar at the top ──────────────────────────────────────────────────
  const name = h('strong'), time = h('span.arena-boss-time'), lamps = h('span.arena-boss-lamps', { 'aria-hidden': 'true' }, h('i'), h('i'), h('i')), fill = h('i.arena-boss-fill'), lag = h('i.arena-boss-lag'), line = h('p'), rest = h('i.arena-boss-rest');
  const bar = h('div.arena-boss', { role: 'meter', 'aria-valuemin': 0, 'aria-valuemax': 100 },
    h('div.arena-boss-head', null, name, lamps, time), h('div.arena-boss-bar', null, lag, fill), h('div.arena-boss-line', null, line, rest));
  const hud = app.ui.hud({ id: 'arena.boss', slot: 'top', order: 0, mount(el) { el.append(bar); } });
  const next = h('div.arena-boss-next', { role: 'status' }), after = app.ui.hud({ id: 'arena.boss.next', slot: 'top', order: 1, mount(el) { el.append(next); } });
  hud.show(false); after.show(false);
  let on = null, wasName = '', wasLine = '', wasTime = '', wasHp = -1, wasPhase = 0, wasOpen = null, heat = 0, afterTimer = 0;
  const hall = () => (arena.inYard() ? app.store.get('state')?.[STATE.boss] ?? null : null);

  /** The boss this screen is about: the one of our own fight, else the nearest in sight. */
  function mine(me) {
    let best = null, far = SEEN;
    for (const e of live) { if (!e.state.act) continue; if (me.bout && e.state.b === me.bout) return e; const d = dist(e); if (!me.bout && d < far) { far = d; best = e; } }
    return best;
  }
  function words(ent) {
    const { act, kind, hp } = ent.state;
    if (hp <= 0) return 'Broken';
    if (isOpen(act)) return 'Open. Hit it now';
    if (act.n === 'enter') return BOSSES[kind].sub;
    if (act.n === 'turn') return 'It changes its ways. Teal light mends';
    return LINES[kind]?.[act.n] ?? CLOSED;
  }
  function frame() {
    const me = arena.me(), ent = live.size ? mine(me) : null, now = arena.now();
    if (ent !== on) {
      on = ent; hud.show(!!ent); wasHp = -1; wasPhase = 0; wasOpen = null; wasName = '';
      if (ent) after.show(false);
    }
    // music follows the fight
    const want = ent && me.bout === ent.state.b && ent.state.hp > 0 ? 0.5 + ent.state.phase * 0.166 : 0;
    if (want !== heat) { heat = want; app.audio.music.intensity(want || (me.bout ? 0.6 : 0.5)); }
    if (!ent) return;
    const { state } = ent, { act, kind, hp, max, phase } = state, open = isOpen(act), title = BOSSES[kind].title;
    if (title !== wasName) { name.textContent = wasName = title; bar.setAttribute('aria-label', title); }
    if (hp !== wasHp) { wasHp = hp; const k = Math.max(0, hp / max); fill.style.transform = lag.style.transform = `scaleX(${k.toFixed(4)})`; bar.setAttribute('aria-valuenow', Math.round(k * 100)); }
    if (phase !== wasPhase) { wasPhase = phase; [...lamps.children].forEach((l, i) => l.classList.toggle('is-out', i < phase - 1)); }
    if (open !== wasOpen) { wasOpen = open; bar.classList.toggle('is-open', open); }
    if (open) rest.style.transform = `scaleX(${Math.max(0, (act.until - now) / (act.until - act.at)).toFixed(3)})`;
    const text = words(ent), s = hall(), t = s?.phase === 'fight' && kind === 'press' && s.since && now > s.since ? clock(now - s.since).slice(0, -2) : '';
    if (text !== wasLine) line.textContent = wasLine = text;
    if (t !== wasTime) { time.textContent = wasTime = t; }
  }
  app.engine.onUpdate(frame, 705);

  // ── the end in the hall, and what comes next ────────────────────────────
  function show(...content) {
    next.replaceChildren(...content);
    after.show(true);
    clearTimeout(afterTimer);
    afterTimer = setTimeout(() => after.show(false), NEXT_MS);
  }
  let wasEnd = 0;
  app.bus.on('state', ({ key, value }) => {
    if (key !== STATE.boss || value?.phase !== 'won' || !value.last || value.last.at === wasEnd) return;
    const { last } = value, me = app.store.get('me');
    wasEnd = last.at;
    if (!last.names.includes(me?.name)) return;
    arena.fight?.still?.();
    const many = last.names.length, others = last.names.filter(n => n !== me.name);
    app.ui.banner('THE PRESS IS BROKEN', { sub: `${clock(last.ms)}${last.record ? ', the fastest so far' : ''}`, tone: 'ember', ms: 4600 });
    setTimeout(() => { if (arena.inYard()) show(h('b', null, clock(last.ms)), h('span', null, many > 1 ? `With ${others.slice(0, 2).join(' and ')}${others.length > 2 ? ` and ${others.length - 2} more` : ''}. In the Pit it waits again, at the end of wave 10.` : 'Alone. Up to eight can ring that bell: bring a friend, and it brings more iron.')); }, 5200);
  });
  app.bus.on('world:leave', () => { clearTimeout(afterTimer); after.show(false); zone(false); live.clear(); heat = 0; on = null; hud.show(false); });

  // ── ringing ─────────────────────────────────────────────────────────────
  /** Rings a bell. The refusal of the server is a sentence. */
  const ring = prop => app.net.request(MSG.boss, { do: 'ring', boss: prop.data.boss ?? 'magnet', prop: prop.id });
  return {
    api: { ring, hall },
    start() {
      const { fight } = arena;
      fight?.advice?.('scrap', 'Where the floor lights up the scrap comes down. Keep walking and it lands behind you.');
      fight?.advice?.('magnet', 'Every blow lights up the floor first. After it has fallen, it lies open: that is the moment.');
      fight?.advice?.('press', 'Every blow lights up the floor first. When its ram is stuck above, the core lies open: that is the moment.');
      fight?.next?.('press', () => {
        const s = hall(), bell = app.props.all('arena:bell').sort((a, b) => Math.hypot(a.x - app.player.x, a.z - app.player.z) - Math.hypot(b.x - app.player.x, b.z - app.player.z))[0];
        if (!bell) return { text: 'You stand again, with full health.', label: 'Continue' };
        return s?.phase === 'fight' ? { text: 'Your friends are still in there. The bell takes you back to them.', label: 'Go back in', run: () => ring(bell) } : { text: 'The bell calls it again. It opens after its big blows, and only then a strike counts in full.', label: 'Ring again', run: () => ring(bell) };
      });
      fight?.next?.('post', () => ({ text: `You stand outside the light, with full health. Step back in within ${KIT_LIMIT.empty / 1000} seconds and it goes on.`, label: 'Continue' }));
    },
  };
}
