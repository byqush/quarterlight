// The house tracks as one sees them: the road that unrolls, what moves across it, who waits beside it, and what stands around it. Owner: W14.2.
import { ORDER } from '../../../shared/constants.js';
import { createFen } from './mile/fen.js';
import { createObstacles } from './mile/obstacles.js';
import { createRoad } from './mile/road.js';
import { createScenery } from './mile/scenery.js';

// ── sounds ──────────────────────────────────────────────────────────────────
function tone(ctx, out, at, { f, to = f, long, gain, type = 'triangle', wait = 0 }) {
  const o = ctx.createOscillator(), g = ctx.createGain(), t = at + wait;
  o.type = type;
  o.frequency.setValueAtTime(f, t);
  if (to !== f) o.frequency.exponentialRampToValueAtTime(to, t + long);
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(gain, t + 0.005);
  g.gain.exponentialRampToValueAtTime(0.0001, t + long);
  o.connect(g).connect(out);
  o.start(t); o.stop(t + long + 0.02);
}
/** Air, paper and iron: noise through a filter that glides. */
function rush(ctx, out, at, { f, to = f, long, gain, q = 1, wait = 0, type = 'bandpass', attack = 0.01 }) {
  const buffer = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * long), ctx.sampleRate), d = buffer.getChannelData(0);
  for (let i = 0, seed = 1234567; i < d.length; i++) { seed = (seed * 16807) % 2147483647; d[i] = seed / 1073741824 - 1; }
  const n = ctx.createBufferSource(), b = ctx.createBiquadFilter(), g = ctx.createGain(), t = at + wait;
  n.buffer = buffer; b.type = type; b.Q.value = q;
  b.frequency.setValueAtTime(f, t); b.frequency.exponentialRampToValueAtTime(to, t + long);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + attack); g.gain.exponentialRampToValueAtTime(0.0001, t + long);
  n.connect(b).connect(g).connect(out);
  n.start(t);
}
function defineSounds(app) {
  const define = (id, seconds, volume, caption, make, more = {}) => app.audio.define(`race:mile-${id}`, { bus: 'sfx', volume, seconds, caption, make, near: 6, far: 90, ...more });
  define('clink', 0.7, 0.5, 'a big coin', (ctx, out, at) => { for (const [f, gain, long] of [[620, 0.3, 0.6], [1490, 0.16, 0.4], [2380, 0.08, 0.25]]) tone(ctx, out, at, { f, long, gain, type: 'sine' }); }, { jitter: 0.04 });
  define('swing', 0.6, 0.5, 'something swings past', (ctx, out, at) => rush(ctx, out, at, { f: 240, to: 520, long: 0.55, gain: 0.5, q: 1.6, attack: 0.18 }), { jitter: 0.05 });
  define('punch', 0.7, 0.8, 'the ticket punch', (ctx, out, at) => { tone(ctx, out, at, { f: 120, to: 42, long: 0.4, gain: 0.7, type: 'sine' }); rush(ctx, out, at, { f: 2600, to: 500, long: 0.12, gain: 0.5 }); tone(ctx, out, at, { f: 340, to: 300, long: 0.3, gain: 0.12, type: 'square', wait: 0.02 }); }, { jitter: 0.03 });
  define('hit', 0.9, 0.8, 'that was a hit', (ctx, out, at) => { tone(ctx, out, at, { f: 180, to: 60, long: 0.3, gain: 0.6 }); for (const [f, wait] of [[880, 0.03], [660, 0.11], [495, 0.2], [390, 0.3]]) tone(ctx, out, at, { f, to: f * 0.96, long: 0.22, gain: 0.16, type: 'square', wait }); });
  define('flaps', 0.6, 0.6, 'loose boards', (ctx, out, at) => { for (let i = 0; i < 6; i++) rush(ctx, out, at, { f: 900 + i * 130, to: 300, long: 0.09, gain: 0.5, wait: i * 0.045 }); });
  define('fen', 0.3, 0.4, '', (ctx, out, at) => { tone(ctx, out, at, { f: 440, to: 520, long: 0.1, gain: 0.2 }); tone(ctx, out, at, { f: 620, to: 590, long: 0.14, gain: 0.18, wait: 0.09 }); });
  define('start', 1.8, 0.8, 'an engine starts', (ctx, out, at) => {
    for (const wait of [0, 0.16, 0.32]) tone(ctx, out, at, { f: 70, to: 95, long: 0.13, gain: 0.4, type: 'sawtooth', wait });
    tone(ctx, out, at, { f: 60, to: 210, long: 1.2, gain: 0.4, type: 'sawtooth', wait: 0.5 }); tone(ctx, out, at, { f: 121, to: 418, long: 1.1, gain: 0.14, type: 'square', wait: 0.5 });
  });
  define('shutter', 1.5, 0.9, 'a shutter rolls down', (ctx, out, at) => { for (let i = 0; i < 16; i++) rush(ctx, out, at, { f: 1500 - i * 30, to: 700, long: 0.07, gain: 0.35, wait: i * 0.075 }); tone(ctx, out, at, { f: 90, to: 60, long: 0.4, gain: 0.5, type: 'sine', wait: 1.2 }); }, { near: 14, far: 140 });
}

export function create(race) {
  const { app } = race, group = new app.engine.THREE.Group();
  let parts = null;
  group.name = 'race.mile';
  defineSounds(app);

  /** A part that cannot be built is reported and left out: the road matters more than the coins that fall beside it. */
  function make(name, fn) {
    try { const part = fn(); group.add(part.object); return part; } catch (err) { app.log.error(`The Mile stands without its ${name}`, err); return null; }
  }
  function build() {
    clear();
    if (!race.inChutes()) return;
    const road = make('road', () => createRoad(race));
    if (!road) return;
    parts = { road, obstacles: make('obstacles', () => createObstacles(race, road)), fen: make('racer in the lay-by', () => createFen(race, road)), scenery: make('scenery', () => createScenery(race, road)) };
    if (parts.fen) road.chuteOpen = parts.fen.opens;
    app.engine.scene.add(group);
  }
  function clear() {
    if (!parts) return;
    const old = parts;
    parts = null;
    for (const part of [old.fen, old.obstacles, old.scenery, old.road]) try { part?.dispose(); } catch (err) { app.log.error('The Mile could not be cleared away', err); }
    group.clear(); group.removeFromParent();
  }
  app.bus.on('world:enter', build);
  app.bus.on('world:leave', clear);

  app.engine.onFixed(() => { if (parts) { parts.obstacles?.step(); parts.fen?.step(); } }, ORDER.PLAYER + 1);
  // After the carts have been drawn, so that the road is there for every wheel of this very frame.
  app.engine.onUpdate(dt => {
    if (!parts) return;
    parts.road.steady(!race.flashes() || race.calm());
    parts.road.update(dt); parts.obstacles?.update(dt); parts.fen?.update(dt); parts.scenery?.update(dt);
  }, ORDER.ENTITIES + 20);

  return { api: {
    /** For tests and for whoever wants to know: the open stretches of the Mile, and what Fen is doing. */
    stretches: () => parts?.road.stretches() ?? [],
    /** Does the road lie open at s metres of 'main' or 'short'? */
    covers: (which, s) => parts?.road.covers(which, s) ?? false,
    get fen() { return parts?.fen?.mode ?? ''; },
  } };
}
