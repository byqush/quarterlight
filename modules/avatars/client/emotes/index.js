// Emotes: what one chooses in the wheel starts at once on the own screen, the server tells the others and gives everybody the same start time.
import { ORDER } from '../../../../shared/constants.js';
import { EMOTES, GROUPS } from '../../shared/emotes.js';
import { createDuo } from './duo.js';
import { CLAP_EVERY, COIN, FIVE_AT, registerMoves } from './moves.js';
import { createWheel } from './wheel.js';

const LAST = 'avatars.lastEmote';
const PATIENCE = 1500;               // ms somebody who is still running has to come to a stop for a move of the whole body
const SETTLE = 450;                  // ms after the start in which a last step does not count as walking off
const EARSHOT = 32;
const HANDS_FREE = new Set(['walk', 'glide', 'fly', 'zero']);

function defineSounds(app) {
  const noise = (ctx, out, at, { from, to, gain, long, q = 0.9, type = 'bandpass' }) => {
    const n = Math.ceil(ctx.sampleRate * long), buf = ctx.createBuffer(1, n, ctx.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n) ** 3;
    const src = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    src.buffer = buf; f.type = type; f.Q.value = q; g.gain.value = gain;
    f.frequency.setValueAtTime(from, at); f.frequency.exponentialRampToValueAtTime(to, at + long);
    src.connect(f).connect(g).connect(out);
    src.start(at);
  };
  const tone = (ctx, out, at, freq, gain, long, type = 'sine', to = freq) => {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, at); o.frequency.exponentialRampToValueAtTime(to, at + long);
    g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(gain, at + 0.003); g.gain.exponentialRampToValueAtTime(0.0005, at + long);
    o.connect(g).connect(out);
    o.start(at); o.stop(at + long + 0.02);
  };
  const { audio } = app;
  // Two palms: a sharp front, a hollow in between, and very little after it.
  audio.define('avatars:clap', { bus: 'sfx', volume: 0.4, seconds: 0.22, variants: 5, jitter: 0.07, near: 2, far: EARSHOT, make(ctx, out, at) {
    noise(ctx, out, at, { from: 2600, to: 1300, gain: 1.1, long: 0.035, q: 0.7 }); noise(ctx, out, at + 0.009, { from: 1250, to: 760, gain: 0.8, long: 0.11, q: 1.3 });
  } });
  audio.define('avatars:highfive', { bus: 'sfx', volume: 0.72, seconds: 0.5, variants: 3, jitter: 0.04, near: 3, far: EARSHOT, caption: 'high five', make(ctx, out, at) {
    noise(ctx, out, at, { from: 3400, to: 1200, gain: 1.4, long: 0.045, q: 0.6 }); noise(ctx, out, at + 0.006, { from: 1500, to: 620, gain: 1.1, long: 0.2, q: 1.1 }); tone(ctx, out, at, 210, 0.35, 0.09, 'sine', 120);
  } });
  audio.define('avatars:slap', { bus: 'sfx', volume: 0.3, seconds: 0.2, jitter: 0.06, near: 2, far: 18, make(ctx, out, at) { noise(ctx, out, at, { from: 1500, to: 700, gain: 1, long: 0.08 }); } });
  audio.define('avatars:tick', { bus: 'ui', volume: 0.3, seconds: 0.08, make(ctx, out, at) { tone(ctx, out, at, 1480, 0.3, 0.035, 'triangle', 1180); noise(ctx, out, at, { from: 4200, to: 2600, gain: 0.16, long: 0.014 }); } });
  audio.define('avatars:ring', { bus: 'ui', volume: 0.34, seconds: 0.16, make(ctx, out, at) { tone(ctx, out, at, 620, 0.26, 0.05, 'triangle', 760); tone(ctx, out, at + 0.045, 930, 0.22, 0.08, 'triangle'); } });
  audio.define('avatars:open', { bus: 'ui', volume: 0.3, seconds: 0.25, make(ctx, out, at) { [392, 494, 587].forEach((f, i) => tone(ctx, out, at + i * 0.028, f, 0.2, 0.11, 'triangle')); } });
  // The relay behind a sign: click, and the bulb hums for a moment.
  audio.define('avatars:pick', { bus: 'ui', volume: 0.42, seconds: 0.4, make(ctx, out, at) { noise(ctx, out, at, { from: 3000, to: 1500, gain: 0.5, long: 0.018 }); tone(ctx, out, at + 0.012, 587, 0.24, 0.12, 'triangle'); tone(ctx, out, at + 0.07, 880, 0.26, 0.26, 'triangle'); } });
  audio.define('avatars:ask', { bus: 'ui', volume: 0.5, seconds: 0.8, caption: 'somebody asks you something', make(ctx, out, at) { [[0, 659], [0.13, 880], [0.26, 784]].forEach(([t, f]) => { tone(ctx, out, at + t, f, 0.24, 0.32, 'triangle'); tone(ctx, out, at + t, f * 2, 0.06, 0.2); }); } });
}

export function createEmotes(app, parts) {
  registerMoves(app);
  defineSounds(app);
  const defs = new Map(EMOTES.map(e => [e.id, e])), isFull = id => !!app.avatars.emoteOf(id)?.full;
  const running = new Map();                         // user id -> what this person does right now: { p, def, full, at, next, stood, once }
  const meId = () => app.store.get('me')?.id;
  const speedOf = p => Math.hypot(p.vx, p.vz);

  // ── my own ──────────────────────────────────────────────────────────────
  let pending = null, last = null;
  try { last = localStorage.getItem(LAST); } catch { /* private windows may refuse it */ }

  function play(id) {
    const def = defs.get(id);
    if (!def) { app.ui.toast('Nobody here knows that move.', { kind: 'warn' }); return; }
    last = id;
    try { localStorage.setItem(LAST, id); } catch { /* then it is only remembered until the page closes */ }
    pending = null;
    if (def.two) { duo.ask(id); return; }
    const p = app.players.get(meId());
    if (!p) return;
    if (isFull(id)) {
      if (p.mode === 'seat') { app.ui.toast('Stand up first, that one needs your legs.', { kind: 'info' }); return; }
      if (p.mode !== 'walk') { app.ui.toast('That one needs solid ground under your feet.', { kind: 'info' }); return; }
      if (!ready(p)) { pending = { id, until: performance.now() + PATIENCE }; return; }
    }
    begin(p, def);
  }
  const ready = p => speedOf(p) < 0.3 && (p.flags & 1) && !(p.flags & 2);

  async function begin(p, def) {
    stop(p.id, true);
    const at = app.net.now(), rec = start(p, def, at);
    try {
      const answer = await app.net.request('avatars.emote', { id: def.id });
      if (running.get(p.id) !== rec) return;
      // The others count from the answer of the server. A loop goes on for minutes, so mine joins them.
      if (def.loop && Math.abs(answer.at - at) > 60) p.avatar.play(def.id, { startedAt: answer.at, face: rec.face });
      rec.at = answer.at;
    } catch (err) {
      if (running.get(p.id) === rec) { running.delete(p.id); p.avatar.stop(); }
      app.ui.toast(err.message, { kind: 'warn' });
    }
  }
  function start(p, def, at, face = isFull(def.id) ? p.yaw : null) {
    p.avatar.play(def.id, { startedAt: at, face });
    return note(p, def, at, face);
  }
  function note(p, def, at, face, other = null) {
    dropCoin(p.id);
    const rec = { p, def, full: isFull(def.id), at, face, other, next: 0, stood: speedOf(p) < 0.5, began: performance.now() };
    // Late guests must not hear every clap since it began.
    if (def.id === 'avatars:clap') rec.next = Math.floor((app.net.now() - at) / 1000 / CLAP_EVERY);
    running.set(p.id, rec);
    return rec;
  }
  /** Ends what somebody does. silent: something else begins right away. */
  function stop(user, silent = false) {
    const rec = running.get(user);
    if (!rec) return;
    running.delete(user);
    dropCoin(user);
    if (user === meId()) duo.unwatch();
    if (!silent) rec.p.avatar.stop();
  }
  /** I walked off, or a loop is over: told once. */
  function quit(rec) {
    stop(rec.p.id);
    if (rec.def.loop || rec.other) app.net.request('avatars.still').catch(() => {});
  }
  function watchMe(rec, now) {
    const { p, def } = rec, speed = speedOf(p), age = app.net.now() - rec.at;
    if (!def.loop && age > def.ms) { stop(p.id, true); return; }
    if (now - rec.began < SETTLE) return;
    if (speed < 0.3) rec.stood = true;
    if (rec.full) { if (speed > 0.6 || p.mode !== 'walk' || !(p.flags & 1) || p.flags & 2) quit(rec); return; }
    if (!def.loop) return;
    // Clapping while walking is fine for one round; whoever stood still and walks off has finished.
    if (!HANDS_FREE.has(p.mode) && p.mode !== 'seat') quit(rec);
    else if (speed > 0.6 && (rec.stood || age > def.ms)) quit(rec);
  }

  // ── everybody ───────────────────────────────────────────────────────────
  app.net.on('avatars.emote', ({ user, id, at }) => {
    const p = app.players.get(user), def = defs.get(id);
    if (!p || !def || p.me) return;                  // mine is already running
    start(p, def, at);
  });
  app.net.on('avatars.still', ({ user }) => stop(user));
  /** Who comes later finds the others in the middle of their dance. */
  function late(p) {
    const e = p.extra?.['avatars.emote'], def = defs.get(e?.id);
    if (!def || p.me || running.has(p.id)) return;
    if (def.two) duo.join(p.id, e.with, e); else start(p, def, e.at, p.yaw);
  }
  app.bus.on('player:join', ({ player }) => late(player));
  app.bus.on('world:enter', () => { for (const p of app.players.all()) late(p); });
  app.bus.on('player:leave', ({ player }) => { running.delete(player.id); dropCoin(player.id); });
  app.bus.on('world:leave', () => { pending = null; duo.unwatch(); for (const id of [...running.keys()]) { running.delete(id); dropCoin(id); } });

  // ── what is heard ───────────────────────────────────────────────────────
  const at3 = [0, 0, 0], sound = { at: at3, volume: 1 };
  function hear(id, p, volume = 1, height = 1.25) {
    if (p.distance > EARSHOT) return;
    at3[0] = p.x; at3[1] = p.y + height; at3[2] = p.z; sound.volume = volume;
    app.audio.play(id, sound);
  }
  function listen(rec, t) {
    if (rec.def.id === 'avatars:clap') {
      const n = Math.floor(t / CLAP_EVERY);
      if (n !== rec.next) { rec.next = n; hear('avatars:clap', rec.p); }
    } else if (rec.def.id === 'avatars:highfive') {
      if (!rec.next && t >= FIVE_AT) { rec.next = 1; if (t < FIVE_AT + 0.3 && (rec.p.id < rec.other || !app.players.get(rec.other))) hear('avatars:highfive', rec.p, 1, 1.6); }
    } else if (rec.def.id === 'avatars:coin') toss(rec, t);
  }

  // ── the coin ────────────────────────────────────────────────────────────
  const coins = new Map(), { THREE } = app.engine, place = new THREE.Vector3();
  let gold = null;
  function dropCoin(user) { const c = coins.get(user); if (c) { c.removeFromParent(); coins.delete(user); } }
  function toss(rec, t) {
    const { p } = rec;
    if (t > COIN.show + 0.62 || p.distance > 60) { dropCoin(p.id); return; }
    let c = coins.get(p.id);
    if (!c) {
      gold ??= { geometry: new THREE.CylinderGeometry(0.042, 0.042, 0.009, 20), material: app.engine.material({ color: '#ffc94d', rough: 0.25, metal: 0.8, emissive: '#6a4200' }) };
      c = new THREE.Mesh(gold.geometry, gold.material);
      c.castShadow = true;
      app.engine.lit?.(c);
      app.engine.scene.add(c);
      coins.set(p.id, c);
    }
    const shown = t > COIN.show - 0.1, hand = p.avatar.anchor(shown ? 'handL' : 'handR');
    p.avatar.object.updateMatrixWorld(true);
    place.setFromMatrixPosition(hand.matrixWorld);
    c.visible = t < COIN.down + 0.05 || shown;
    const f = Math.min(1, Math.max(0, (t - COIN.up) / (COIN.down - COIN.up)));
    c.position.set(place.x, place.y + 0.035 + 4 * f * (1 - f) * COIN.high, place.z);
    c.rotation.set(f > 0 && f < 1 ? f * Math.PI * 14 : 0, 0, 0);
    if (rec.next === 0 && t >= COIN.up) { rec.next = 1; hear('coin:one', p, 0.7); }
    if (rec.next === 1 && t >= COIN.slap) { rec.next = 2; hear('avatars:slap', p); }
    if (rec.next === 2 && t >= COIN.show + 0.15) {
      rec.next = 3;
      const side = Math.floor(rec.at) % 2 ? 'Heads' : 'Tails';           // from the start time, so everybody around sees the same side
      if (p.me) app.ui.toast(`${side}.`, { icon: 'circle-dollar-sign' }); else if (p.distance < 8) app.ui.toast(`${p.name} tossed a coin. ${side}.`, { icon: 'circle-dollar-sign' });
    }
  }

  // Before the figures are moved, so that a stop is seen in the same picture.
  app.engine.onUpdate(() => {
    if (pending) {
      const p = app.players.get(meId());
      if (!p) pending = null;
      else if (ready(p) && p.mode === 'walk') { const { id } = pending; pending = null; begin(p, defs.get(id)); } else if (performance.now() > pending.until) { pending = null; app.ui.toast('Stand still for that one.', { kind: 'info' }); }
    }
    if (!running.size) return;
    const now = performance.now(), clock = app.net.now(), me = meId();
    for (const [user, rec] of running) {
      if (user === me) watchMe(rec, now);
      else if ((!rec.def.loop && clock > rec.at + rec.def.ms) || (rec.full && now - rec.began > 1000 && speedOf(rec.p) > 0.6)) stop(user, true);
      if (running.get(user) === rec) listen(rec, (clock - rec.at) / 1000);
    }
  }, ORDER.ENTITIES + 0.5);

  // ── the wheel ───────────────────────────────────────────────────────────
  const duo = createDuo(app, parts, { defs, started(user, { id, at, face, other }) { const p = app.players.get(user); if (p?.me) pending = null; note(p, defs.get(id), at, face, other); } });
  const wheel = createWheel(app, {
    rings: GROUPS.map(g => ({ ...g, items: EMOTES.filter(e => e.group === g.id) })),
    onPick: e => play(e.id),
    onRepeat: () => play(defs.has(last) ? last : 'avatars:wave'),
    note(e, ring, stays) {
      if (ring.id === 'two') { const p = duo.partner(); return p ? { text: `with ${p.name}` } : { text: 'Nobody close by', off: true }; }
      return { text: e ? (e.loop ? 'until you walk off' : 'once') : stays ? 'Choose one' : 'Point, then let go' };
    },
  });
  return { play, wheel, _running: running };
}
