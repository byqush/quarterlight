// What every part of the Breakers gets, as `arena`. Frozen: ask the lead.
import { ENT, EXTRA, SLUG } from '../shared/ids.js';
import { FOES } from '../shared/foes.js';
import { BOSSES } from '../shared/bosses.js';

const STYLE_LIMIT = 4000;                 // ms; a slow style sheet must not hold up the whole platform

/** Loads client/style/<name>.css and waits until it applies. */
export function loadStyles(app, names) {
  return Promise.all(names.map(name => new Promise(done => {
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = app.url(`style/${name}.css`);
    link.onload = done;
    link.onerror = () => { app.log.error(`The style sheet ${name}.css could not be loaded`); done(); };
    setTimeout(done, STYLE_LIMIT);
    document.head.append(link);
  })));
}

export function createTools(app) {
  const mine = { id: '', bout: null, kind: null, side: null, state: null, hp: 100, shield: 0, arm: null, guard: null, until: 0, lift: null, view: null }, found = [], pool = [];
  let kind = null;
  app.bus.on('world:leave', () => { kind = null; });

  /** One entry of targets(), reused. */
  function entry(i, id, type, name, x, y, z, r, h, thing) {
    const t = pool[i] ??= {};
    t.id = id; t.kind = type; t.name = name; t.x = x; t.y = y; t.z = z; t.r = r; t.h = h; t.thing = thing;
    return t;
  }

  return {
    app,
    /** Are we in the yard, the world of this module? */
    inYard: () => { const w = app.store.get('world'); return !!w?.system && w.slug === SLUG; },
    /** Less movement is wanted: no camera shake, nothing sways. */
    calm: () => app.ui.root.classList.contains('calm'),
    /** false: light must stay steady. Fade instead of flash. */
    flashes: () => app.settings.get('shell.flashes') !== false,
    /** Server time: signs, shots and phases all follow this one clock. */
    now: () => app.net.now(),
    /** Set by fight.js from the message arena.bout: which kind of bout we are in ('pit', 'ring', 'lot', 'court', 'post', 'room'). */
    setKind(k) { kind = k; },

    /** Our own fight, read from the public fields. bout is null while we are in none. The object is reused: read it, do not keep it. */
    me() {
      const id = app.store.get('me')?.id ?? '', view = id ? app.players.get(id) : null, e = view?.extra ?? {};
      mine.id = id; mine.view = view; mine.bout = e[EXTRA.bout] ?? null; mine.kind = mine.bout ? kind : null; mine.side = e[EXTRA.side] ?? null; mine.state = e[EXTRA.state] ?? null;
      mine.hp = e[EXTRA.hp] ?? 100; mine.shield = e[EXTRA.shield] ?? 0; mine.arm = e[EXTRA.arm] ?? null; mine.guard = e[EXTRA.guard] ?? null; mine.until = e[EXTRA.until] ?? 0; mine.lift = e[EXTRA.lift] ?? null;
      return mine;
    },
    /** Everything we can hit right now, as [{ id, kind, name, x, y, z, r, h, thing }] where it is DRAWN. thing: EntView or PlayerView. List and entries are reused. */
    targets() {
      const me = this.me();
      found.length = 0;
      if (!me.bout) return found;
      for (const type of [ENT.foe, ENT.boss]) for (const e of app.ents.all(type)) {
        const def = FOES[e.state.kind] ?? BOSSES[e.state.kind];
        if (def && e.state.b === me.bout && e.state.hp > 0) found.push(entry(found.length, e.id, e.state.kind, def.title, e.x, e.y, e.z, def.r, def.h, e));
      }
      for (const p of app.players.all()) {
        if (p.me || p.extra?.[EXTRA.bout] !== me.bout || p.extra[EXTRA.side] === me.side || p.extra[EXTRA.state] !== 'up') continue;
        found.push(entry(found.length, p.id, 'player', p.name, p.x, p.y, p.z, 0.35, 1.8, p));
      }
      return found;
    },
    /** Anybody or anything of a fight by the id that messages carry: { x, y, z, h, thing, player } or null. */
    find(id) {
      const p = app.players.get(id);
      if (p) return { x: p.x, y: p.y, z: p.z, h: 1.8, thing: p, player: true };
      const e = app.ents.get(id), def = e && (FOES[e.state.kind] ?? BOSSES[e.state.kind]);
      return e ? { x: e.x, y: e.y, z: e.z, h: def?.h ?? 1, thing: e, player: false } : null;
    },
    /** How many ms ago others were where they are drawn, for the field `seen` of arena.act. */
    seen: () => Math.max(0, Math.min(600, Math.round((app.players._stats?.().delay ?? 120) + app.net.ping))),
  };
}

// ── sound ─────────────────────────────────────────────────────────────────
let strip = null;
/** Two seconds of noise, made once. */
function hiss(ctx) {
  if (strip?.sampleRate === ctx.sampleRate) return strip;
  strip = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  const d = strip.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  return strip;
}
const shape = (ctx, at, { gain = 0.4, a = 0.002, d = 0.15 }) => {
  const g = ctx.createGain();
  g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(gain, at + a); g.gain.exponentialRampToValueAtTime(0.0004, at + a + d);
  return g;
};
/** A tone that glides from f to `to`. a: seconds until it is loudest, d: until it is gone, type: sine, triangle, square, sawtooth. */
export function tone(ctx, out, at, o) {
  const { f, to = f, a = 0.002, d = 0.15, type = 'sine' } = o, src = ctx.createOscillator();
  src.type = type;
  src.frequency.setValueAtTime(f, at); src.frequency.exponentialRampToValueAtTime(to, at + a + d);
  src.connect(shape(ctx, at, o)).connect(out);
  src.start(at); src.stop(at + a + d + 0.02);
}
/** Filtered noise: q small is a thud or a rush, q large rings like sheet metal. */
export function noise(ctx, out, at, o) {
  const { f, to = f, a = 0.002, d = 0.1, q = 0.9, type = 'bandpass' } = o, src = ctx.createBufferSource(), filter = ctx.createBiquadFilter();
  src.buffer = hiss(ctx); src.loop = true;
  filter.type = type; filter.Q.value = q;
  filter.frequency.setValueAtTime(f, at); filter.frequency.exponentialRampToValueAtTime(to, at + a + d);
  src.connect(filter).connect(shape(ctx, at, o)).connect(out);
  src.start(at, Math.random()); src.stop(at + a + d + 0.02);
}
/** A struck piece of metal: a few partials that do not fit together. */
export function clang(ctx, out, at, { f = 420, gain = 0.3, d = 0.5, bright = 1 }) {
  [1, 1.51, 2.32, 3.13, 4.4].forEach((k, i) => tone(ctx, out, at, { f: f * k, gain: gain * 0.6 ** i * (i > 2 ? bright : 1), d: d / (1 + i * 0.45), type: i ? 'sine' : 'triangle' }));
  noise(ctx, out, at, { f: f * 6, gain: gain * 0.5 * bright, d: 0.03, q: 1.2 });
}
