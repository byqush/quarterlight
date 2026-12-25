// What a driver hears: the motor, the tyres, the wind, pushes, checkpoints and knocks, and the motors of the three carts nearest by. Owner: W14.5.
//
// Everything that goes on is a loop whose loudness and pitch follow the cart; it begins when it is needed and ends with the seat or the world. All sounds are made here.
import { CART } from '../../shared/ids.js';
import { DRIVE } from '../../shared/defs/drive.js';

const OTHERS = 3, HEARD = 65;                // carts, metres
const EVERY = 0.033, LOOK = 0.4;             // seconds between two changes of a loop, and between two looks at who is near
const GEARS = [0, 0.3, 0.62, 1.5];           // parts of the top speed at which the motor takes a breath
const QUIET = 0.8;                           // seconds without a sound until a loop is put away
const AGAIN = 130;                           // ms between two knocks
const USUAL = 0.5, RACING = 0.65, LAST = 1;  // how much of the music plays

const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);

// ── how they are made ───────────────────────────────────────────────────────
function tone(ctx, out, at, { f, to = f, gain = 0.3, a = 0.003, d = 0.2, type = 'sine', t = 0 }) {
  const o = ctx.createOscillator(), g = ctx.createGain(), from = at + t;
  o.type = type;
  o.frequency.setValueAtTime(f, from); o.frequency.exponentialRampToValueAtTime(to, from + a + d);
  g.gain.setValueAtTime(0, from); g.gain.linearRampToValueAtTime(gain, from + a); g.gain.exponentialRampToValueAtTime(0.0004, from + a + d);
  o.connect(g).connect(out);
  o.start(from); o.stop(from + a + d + 0.03);
}
function hiss(ctx, seconds) {
  const buf = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * seconds), ctx.sampleRate), data = buf.getChannelData(0), src = ctx.createBufferSource();
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  src.buffer = buf;
  return src;
}
function rush(ctx, out, at, { f, to = f, gain = 0.4, a = 0.004, d = 0.2, q = 0.9, t = 0, type = 'bandpass' }) {
  const src = hiss(ctx, a + d + 0.03), filter = ctx.createBiquadFilter(), g = ctx.createGain(), from = at + t;
  filter.type = type; filter.Q.value = q;
  filter.frequency.setValueAtTime(f, from); filter.frequency.exponentialRampToValueAtTime(to, from + a + d);
  g.gain.setValueAtTime(0, from); g.gain.linearRampToValueAtTime(gain, from + a); g.gain.exponentialRampToValueAtTime(0.0004, from + a + d);
  src.connect(filter).connect(g).connect(out);
  src.start(from);
}
/** Something that goes on. The kernel records a little more than the loop is long, so the sources live longer than it. */
function hum(ctx, out, at, seconds, { f, type = 'sawtooth', gain, beat = 0, deep = 0 }) {
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type; o.frequency.value = f; g.gain.value = gain;
  if (beat) { const l = ctx.createOscillator(), by = ctx.createGain(); l.frequency.value = beat; by.gain.value = gain * deep; l.connect(by).connect(g.gain); l.start(at); l.stop(at + seconds + 2); }
  o.connect(g).connect(out);
  o.start(at); o.stop(at + seconds + 2);
}
function air(ctx, out, at, seconds, { f, q, gain, type = 'bandpass', beat = 0, deep = 0 }) {
  const src = hiss(ctx, seconds + 2), filter = ctx.createBiquadFilter(), g = ctx.createGain();
  filter.type = type; filter.frequency.value = f; filter.Q.value = q; g.gain.value = gain;
  if (beat) { const l = ctx.createOscillator(), by = ctx.createGain(); l.frequency.value = beat; by.gain.value = gain * deep; l.connect(by).connect(g.gain); l.start(at); l.stop(at + seconds + 2); }
  src.connect(filter).connect(g).connect(out);
  src.start(at);
}

function defineSounds({ audio }) {
  const loop = (id, volume, make, more = {}) => audio.define(`race:${id}`, { bus: 'sfx', volume, seconds: 2, loop: true, near: 5, far: HEARD, priority: 1, ...more, make });
  const once = (id, seconds, volume, caption, make, more = {}) => audio.define(`race:${id}`, { bus: 'sfx', volume, seconds, caption, near: 5, far: 60, ...more, make });

  // A small electric machine with a heart: a warm hum of two strings that rub against each other, eight beats a second below, and a thin whine on top.
  loop('motor', 0.5, (ctx, out, at) => {
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1500; lp.Q.value = 0.9; lp.connect(out);
    hum(ctx, lp, at, 2, { f: 82, gain: 0.26, beat: 24, deep: 0.35 }); hum(ctx, lp, at, 2, { f: 82.5, gain: 0.2 }); hum(ctx, lp, at, 2, { f: 41, type: 'square', gain: 0.13, beat: 8, deep: 0.5 });
    hum(ctx, lp, at, 2, { f: 164, type: 'triangle', gain: 0.18 }); hum(ctx, out, at, 2, { f: 738, type: 'triangle', gain: 0.022, beat: 6, deep: 0.3 }); hum(ctx, out, at, 2, { f: 1107, gain: 0.012 });
  });
  loop('tyres', 0.42, (ctx, out, at) => {
    air(ctx, out, at, 2, { f: 1250, q: 7, gain: 0.9, beat: 17, deep: 0.35 }); air(ctx, out, at, 2, { f: 1870, q: 11, gain: 0.7, beat: 23, deep: 0.4 }); air(ctx, out, at, 2, { f: 420, q: 0.8, gain: 0.22 });
    hum(ctx, out, at, 2, { f: 930, type: 'triangle', gain: 0.05, beat: 13, deep: 0.8 });
  });
  // Enamel along a steel rail: a rough grind below, two thin squeals above.
  loop('wall', 0.5, (ctx, out, at) => {
    air(ctx, out, at, 2, { f: 260, q: 1.1, gain: 0.8, beat: 21, deep: 0.5 }); air(ctx, out, at, 2, { f: 2350, q: 9, gain: 0.55, beat: 13, deep: 0.45 }); air(ctx, out, at, 2, { f: 3420, q: 14, gain: 0.35, beat: 9, deep: 0.6 });
    hum(ctx, out, at, 2, { f: 118, gain: 0.1, beat: 21, deep: 0.8 });
  }, { caption: 'the side scrapes along the wall' });
  loop('wind', 0.4, (ctx, out, at) => { air(ctx, out, at, 2, { f: 480, q: 0.7, gain: 0.6, beat: 1.5, deep: 0.3 }); air(ctx, out, at, 2, { f: 1500, q: 0.9, gain: 0.16, beat: 2.5, deep: 0.5 }); });

  once('boost', 0.95, 0.7, 'a push', (ctx, out, at) => {
    rush(ctx, out, at, { f: 320, to: 2600, gain: 0.55, a: 0.05, d: 0.75, q: 1.1 }); tone(ctx, out, at, { f: 98, to: 294, gain: 0.32, a: 0.02, d: 0.5, type: 'sawtooth' });
    for (const [f, t] of [[588, 0], [784, 0.05], [1176, 0.1]]) tone(ctx, out, at, { f, to: f * 1.02, gain: 0.1, a: 0.01, d: 0.34, type: 'triangle', t });
  }, { jitter: 0.03 });
  once('gate', 0.5, 0.42, '', (ctx, out, at) => { for (const [f, t] of [[659, 0], [988, 0.07]]) { tone(ctx, out, at, { f, gain: 0.26, d: 0.28, type: 'triangle', t }); tone(ctx, out, at, { f: f * 2, gain: 0.05, d: 0.18, t }); } });
  once('lap', 1, 0.55, 'a lap', (ctx, out, at) => { for (const [f, t] of [[587, 0], [784, 0.09], [988, 0.18], [1175, 0.27]]) { tone(ctx, out, at, { f, gain: 0.24, d: 0.5, type: 'triangle', t }); tone(ctx, out, at, { f: f * 2, gain: 0.05, d: 0.3, t }); } });
  once('knock', 0.4, 0.7, 'a knock', (ctx, out, at) => { tone(ctx, out, at, { f: 170, to: 62, gain: 0.7, d: 0.2 }); rush(ctx, out, at, { f: 1700, to: 500, gain: 0.4, d: 0.1 }); tone(ctx, out, at, { f: 512, to: 470, gain: 0.1, d: 0.16, type: 'square' }); }, { jitter: 0.08, variants: 2 });
  once('clash', 0.45, 0.7, 'carts bump', (ctx, out, at) => { tone(ctx, out, at, { f: 240, to: 96, gain: 0.55, d: 0.16 }); rush(ctx, out, at, { f: 900, to: 260, gain: 0.4, d: 0.14 }); for (const f of [331, 497]) tone(ctx, out, at, { f, to: f * 0.93, gain: 0.12, d: 0.24, type: 'triangle' }); }, { jitter: 0.08, variants: 2 });
  once('thud', 0.4, 0.65, 'four wheels land', (ctx, out, at) => { for (const t of [0, 0.045]) { tone(ctx, out, at, { f: 120, to: 46, gain: 0.6, d: 0.18, t }); rush(ctx, out, at, { f: 620, to: 180, gain: 0.3, d: 0.11, t }); } }, { jitter: 0.06, variants: 2 });
  once('click', 0.16, 0.4, '', (ctx, out, at) => { tone(ctx, out, at, { f: 1240, to: 900, gain: 0.3, d: 0.05, type: 'triangle' }); rush(ctx, out, at, { f: 3200, to: 2200, gain: 0.2, d: 0.03, q: 2 }); tone(ctx, out, at, { f: 420, gain: 0.25, d: 0.07, t: 0.025 }); }, { bus: 'ui' });
}

/** Pitch of a motor at a part of the top speed: it climbs, takes a breath, climbs on. */
export function pitchOf(part, gas) {
  const p = clamp(part, 0, 1.6);
  let gear = 0;
  while (gear < GEARS.length - 2 && p >= GEARS[gear + 1]) gear++;
  const k = clamp((p - GEARS[gear]) / (Math.min(GEARS[gear + 1], 1.4) - GEARS[gear]), 0, 1);
  return 0.62 + gear * 0.2 + k * (0.62 + gear * 0.06) + Math.max(0, gas) * 0.07;
}

export function createSound(race) {
  const { app } = race, { audio, bus } = app, mine = new Map(), others = new Map(), near = [];
  let wait = 0, look = 0, pitch = 0.62, power = 0, slide = 0, rushing = 0, knocked = 0, splits = 0, lap = 0, raceId = null, level = USUAL;
  defineSounds(app);

  /** Keeps a loop of my own cart at a loudness; it only exists while there is something to hear. */
  function keep(id, volume, rate, dt) {
    let l = mine.get(id);
    if (!l) { if (volume < 0.02) return; mine.set(id, l = { loop: audio.loop(id, { volume, rate }), quiet: 0 }); return; }
    l.quiet = volume < 0.02 ? l.quiet + dt : 0;
    if (l.quiet > QUIET) { l.loop?.stop(200); mine.delete(id); return; }
    l.loop?.set({ volume, rate });
  }
  function silence() { for (const l of mine.values()) l.loop?.stop(180); mine.clear(); power = slide = rushing = 0; pitch = 0.62; }
  function hush() { for (const o of others.values()) o.loop?.stop(250); others.clear(); }

  function own(cart, dt) {
    const v = Math.hypot(cart.vx, cart.vy, cart.vz), part = v / DRIVE.top, soft = 1 - Math.exp(-dt * 9), flying = cart.on === 'air';
    pitch += (pitchOf(part, cart.gas) * (flying ? 1.12 : 1) * (cart.boost > 0 ? 1.08 : 1) - pitch) * soft;
    power += (0.34 + Math.abs(cart.gas) * 0.34 + (cart.boost > 0 ? 0.2 : 0) - power) * soft;
    slide += ((flying || v < 2 ? 0 : clamp((cart.slip - 0.12) * 1.15, 0, 1) * clamp(v / 9, 0, 1)) - slide) * (1 - Math.exp(-dt * 14));
    rushing += (clamp(part - 0.45, 0, 1.2) * (flying ? 1 : 0.75) - rushing) * soft;
    keep('race:motor', power, pitch, dt);
    keep('race:tyres', slide, (cart.on === 'road' ? 0.92 : 0.6) + clamp(part, 0, 1.3) * 0.22 + (cart.drift ? cart.charge * 0.12 : 0), dt);
    keep('race:wall', cart.rub, 0.75 + clamp(part, 0, 1.3) * 0.35, dt);
    keep('race:wind', rushing, 0.8 + part * 0.35, dt);
  }

  /** Who is near enough: the nearest three that somebody sits in. */
  function choose() {
    const p = app.player;
    near.length = 0;
    for (const ent of app.ents.all(CART)) {
      if (!ent.owner && !ent.state.house || ent.id === race.drive.id) continue;
      const d = Math.hypot(ent.x - p.x, ent.y - p.y, ent.z - p.z);
      if (d < HEARD) near.push({ ent, d });
    }
    near.sort((a, b) => a.d - b.d);
    near.length = Math.min(near.length, OTHERS);
    for (const [id, o] of others) if (!near.some(n => n.ent.id === id)) { o.loop?.stop(300); others.delete(id); }
    for (const { ent } of near) if (!others.has(ent.id)) others.set(ent.id, { ent, rate: 0.62, loop: audio.loop('race:motor', { at: [ent.x, ent.y, ent.z], volume: 0.5, rate: 0.62 }) });
  }
  function follow(dt) {
    for (const o of others.values()) {
      const { ent } = o, part = (ent.data.sense?.pace ?? Math.hypot(ent.vx ?? 0, ent.vy ?? 0, ent.vz ?? 0)) / DRIVE.top;
      o.rate += (pitchOf(part, 0.6) - o.rate) * (1 - Math.exp(-dt * 7));
      place[0] = ent.x; place[1] = ent.y; place[2] = ent.z;
      o.loop?.set({ at: place, volume: 0.42 + clamp(part, 0, 1) * 0.4, rate: o.rate });
    }
  }
  const place = [0, 0, 0];

  function music(v) { if (level !== v) { level = v; audio.music.intensity(v); } }

  // ── news ────────────────────────────────────────────────────────────────
  bus.on('race:push', () => audio.play('race:boost'));
  bus.on('race:bump', ({ kind, hard }) => {
    const now = performance.now(), volume = clamp(hard / 11, 0, 1);
    if (volume < 0.12 || now - knocked < AGAIN) return;
    knocked = now;
    audio.play(kind === 'land' ? 'race:thud' : kind === 'wall' ? 'race:knock' : 'race:clash', { volume: 0.3 + volume * 0.7 });
  });
  bus.on('race:run', ({ run }) => {
    if (!run) { raceId = null; music(USUAL); return; }
    if (raceId !== run.race || run.splits.length < splits) { raceId = run.race; splits = run.splits.length; ({ lap } = run); music(RACING); return; }
    if (run.splits.length > splits) audio.play(run.lap > lap ? 'race:lap' : 'race:gate');
    splits = run.splits.length; ({ lap } = run);
    music(run.laps > 1 ? (run.lap >= run.laps ? LAST : RACING) : run.gate >= run.gates * 0.7 ? LAST : RACING);
  });
  bus.on('race:seat', ({ on }) => { if (!on) silence(); });
  bus.on('world:leave', () => { silence(); hush(); music(USUAL); }, { order: 100 });

  return {
    frame(cart, dt) {
      wait += dt; look += dt;
      if (wait < EVERY) return;
      if (look >= LOOK) { look = 0; choose(); }
      if (cart) own(cart, wait); else if (mine.size) silence();
      if (others.size) follow(wait);
      wait = 0;
    },
    /** For tests: what can be heard now. */
    state: () => ({ own: [...mine.keys()], others: others.size, pitch, power, slide, music: level }),
  };
}
