// What a cart says and what it leaves behind: six horns and those of the five drivers of the house, four trails, and the small sounds of the garage. Owner: W14.3.

// ── sounds ────────────────────────────────────────────────────────────────
// f: where the pitch starts, to: where it ends (Hz), t: seconds after the beginning, a: seconds until it is loudest, d: seconds until it is gone.
function tone(ctx, out, at, { f, to = f, t = 0, gain = 0.3, a = 0.004, d = 0.2, hold = 0, type = 'sine', soft = 0 }) {
  const o = ctx.createOscillator(), g = ctx.createGain(), s = at + t, end = s + a + hold + d;
  o.type = type;
  o.frequency.setValueAtTime(f, s); o.frequency.exponentialRampToValueAtTime(to, end);
  g.gain.setValueAtTime(0, s); g.gain.linearRampToValueAtTime(gain, s + a); g.gain.setValueAtTime(gain, s + a + hold); g.gain.exponentialRampToValueAtTime(0.0004, end);
  if (soft) { const low = ctx.createBiquadFilter(); low.type = 'lowpass'; low.frequency.value = soft; o.connect(low).connect(g); } else o.connect(g);
  g.connect(out);
  o.start(s); o.stop(end + 0.02);
}
function hiss(ctx, out, at, { f, to = f, t = 0, gain = 0.3, a = 0.004, d = 0.1, q = 0.9 }) {
  const n = Math.ceil(ctx.sampleRate * (a + d + 0.02)), buf = ctx.createBuffer(1, n, ctx.sampleRate), data = buf.getChannelData(0), src = ctx.createBufferSource(), band = ctx.createBiquadFilter(), g = ctx.createGain(), s = at + t;
  for (let i = 0; i < n; i++) data[i] = Math.random() * 2 - 1;
  src.buffer = buf; band.type = 'bandpass'; band.Q.value = q;
  band.frequency.setValueAtTime(f, s); band.frequency.exponentialRampToValueAtTime(to, s + a + d);
  g.gain.setValueAtTime(0, s); g.gain.linearRampToValueAtTime(gain, s + a); g.gain.exponentialRampToValueAtTime(0.0004, s + a + d);
  src.connect(band).connect(g).connect(out);
  src.start(s);
}
/** A bell of a music box: the note, and two faint ones that do not belong to it. */
const chime = (c, o, at, f, t, gain = 0.24, d = 0.5) => { tone(c, o, at, { f, t, gain, d, a: 0.002 }); tone(c, o, at, { f: f * 2.76, t, gain: gain * 0.28, d: d * 0.4, a: 0.001 }); tone(c, o, at, { f: f * 5.4, t, gain: gain * 0.1, d: d * 0.16, a: 0.001 }); };
/** One note of the brass. */
const brass = (c, o, at, f, t, hold) => { for (const [k, gain] of [[1, 0.2], [1.004, 0.16], [2, 0.06]]) tone(c, o, at, { f: f * k * 0.985, to: f * k, t, gain, a: 0.025, hold, d: 0.12, type: 'sawtooth', soft: 2300 }); };

const HORN_SOUNDS = {
  honk: ['A horn honks', 0.6, (c, o, at) => { for (const t of [0, 0.24]) { tone(c, o, at, { f: 330, to: 306, t, gain: 0.3, a: 0.012, hold: t ? 0.14 : 0.07, d: 0.08, type: 'sawtooth', soft: 1500 }); tone(c, o, at, { f: 415, to: 392, t, gain: 0.22, a: 0.012, hold: t ? 0.14 : 0.07, d: 0.08, type: 'square', soft: 1300 }); hiss(c, o, at, { f: 900, t, gain: 0.05, d: 0.12 }); } }],
  bell: ['A shop bell rings', 1.1, (c, o, at) => { for (const t of [0, 0.13, 0.26]) chime(c, o, at, t === 0.13 ? 1865 : 2217, t, 0.26, 0.6); }],
  duck: ['A rubber duck squeaks', 0.6, (c, o, at) => { for (const [t, f] of [[0, 1], [0.21, 1.16]]) { tone(c, o, at, { f: 560 * f, to: 1240 * f, t, gain: 0.2, a: 0.01, d: 0.07, type: 'square', soft: 3200 }); tone(c, o, at, { f: 1180 * f, to: 640 * f, t: t + 0.075, gain: 0.17, a: 0.004, d: 0.1, type: 'square', soft: 2800 }); hiss(c, o, at, { f: 3600, t, gain: 0.05, d: 0.12 }); } }],
  fog: ['A foghorn, very near', 1.9, (c, o, at) => { for (const [f, gain] of [[87, 0.34], [87.7, 0.28], [130.8, 0.2], [174, 0.1]]) tone(c, o, at, { f: f * 0.97, to: f, gain, a: 0.16, hold: 1, d: 0.5, type: 'sawtooth', soft: 520 }); hiss(c, o, at, { f: 260, gain: 0.08, a: 0.2, d: 1.3, q: 0.5 }); }],
  van: ['An ice cream van plays its tune', 2.2, (c, o, at) => { [[784, 0], [988, 0.18], [880, 0.36], [1175, 0.54], [988, 0.9], [784, 1.08], [880, 1.26], [1319, 1.44]].forEach(([f, t]) => chime(c, o, at, f, t, 0.24, 0.55)); }],
  fanfare: ['A small brass band', 1.5, (c, o, at) => { for (const [f, t, hold] of [[392, 0, 0.05], [392, 0.14, 0.03], [523, 0.26, 0.05], [659, 0.42, 0.08], [523, 0.62, 0.03], [784, 0.76, 0.42]]) { brass(c, o, at, f, t, hold); if (t > 0.7) { brass(c, o, at, 659, t, hold); brass(c, o, at, 523, t, hold); } } }],
  merrin: ['A klaxon goes up and up', 1, (c, o, at) => { for (const [f, gain] of [[210, 0.3], [317, 0.2]]) tone(c, o, at, { f, to: f * 2.1, gain, a: 0.03, hold: 0.5, d: 0.22, type: 'sawtooth', soft: 1900 }); hiss(c, o, at, { f: 900, to: 2100, gain: 0.12, a: 0.05, d: 0.6, q: 4 }); }],
  tuck: ['A horn yawns', 1.7, (c, o, at) => { tone(c, o, at, { f: 180, to: 340, gain: 0.26, a: 0.2, hold: 0.25, d: 0.12, type: 'triangle' }); tone(c, o, at, { f: 336, to: 118, t: 0.5, gain: 0.28, a: 0.06, hold: 0.55, d: 0.4, type: 'triangle' }); tone(c, o, at, { f: 338, to: 120, t: 0.5, gain: 0.08, a: 0.06, hold: 0.5, d: 0.4, type: 'sawtooth', soft: 700 }); }],
  bo: ['A small horn says sorry', 0.8, (c, o, at) => { tone(c, o, at, { f: 523, to: 511, gain: 0.2, a: 0.02, hold: 0.05, d: 0.12, type: 'square', soft: 1300 }); tone(c, o, at, { f: 392, to: 370, t: 0.26, gain: 0.2, a: 0.02, hold: 0.12, d: 0.24, type: 'square', soft: 1100 }); }],
  sable: ['A wet finger on a glass', 1.9, (c, o, at) => { for (const [f, t, gain] of [[1175, 0, 0.16], [1177.5, 0, 0.12], [1760, 0.32, 0.12]]) tone(c, o, at, { f, t, gain, a: 0.18, hold: 0.5, d: 0.8 }); }],
  pim: ['Three trumpets for one person', 1.3, (c, o, at) => { for (const [f, t, hold] of [[523, 0, 0.04], [523, 0.12, 0.04], [523, 0.24, 0.04], [698, 0.38, 0.1], [880, 0.62, 0.36]]) { brass(c, o, at, f, t, hold); if (t > 0.3) brass(c, o, at, f * 0.75, t, hold); } }],
};
const GARAGE_SOUNDS = {
  fit: ['', { volume: 0.4, seconds: 0.35 }, (c, o, at) => { for (const t of [0, 0.06, 0.11]) hiss(c, o, at, { f: 2700, t, gain: 0.3, d: 0.03, q: 3 }); tone(c, o, at, { f: 190, to: 130, t: 0.15, gain: 0.4, d: 0.09, type: 'triangle' }); }],
  spray: ['', { volume: 0.3, seconds: 0.4 }, (c, o, at) => hiss(c, o, at, { f: 5200, to: 6800, gain: 0.3, a: 0.05, d: 0.24, q: 0.7 })],
  bought: ['', { volume: 0.55, seconds: 1.2 }, (c, o, at) => { chime(c, o, at, 1568, 0, 0.2, 0.3); chime(c, o, at, 2093, 0.08, 0.2, 0.3); for (const [f, t] of [[523, 0.26], [659, 0.36], [784, 0.46], [1047, 0.56]]) chime(c, o, at, f, t, 0.22, 0.5); }],
  ride: ['A coin ride plays its tune', { volume: 0.4, seconds: 3.4, near: 3, far: 26 }, (c, o, at) => { [[523, 0], [659, 0.3], [784, 0.6], [659, 0.9], [880, 1.2], [784, 1.5], [587, 1.8], [698, 2.1], [523, 2.4]].forEach(([f, t], i) => { chime(c, o, at, f * (i % 2 ? 0.996 : 1.003), t, 0.2, 0.5); if (i % 2 === 0) tone(c, o, at, { f: f / 4, t, gain: 0.12, d: 0.24, type: 'triangle' }); }); }],
};

export const hornSound = id => `race:horn-${id}`;
export function defineSounds(audio) {
  for (const [id, [caption, seconds, make]] of Object.entries(HORN_SOUNDS)) audio.define(hornSound(id), { caption, seconds, volume: 0.75, near: 5, far: 90, priority: 2, make: (ctx, out, at) => { make(ctx, out, at); } });
  for (const [id, [caption, opts, make]] of Object.entries(GARAGE_SOUNDS)) audio.define(`race:garage-${id}`, { caption, ...opts, make: (ctx, out, at) => { make(ctx, out, at); } });
}

// ── trails ────────────────────────────────────────────────────────────────
const TRAILS = {
  steam: { every: 0.09, from: 5, up: 0.5, fx: [{ shape: 'puff', count: 1, color: '#f1ece4', life: [0.7, 1.2], size: [0.09, 0.15], grow: 3.2, speed: [0.3, 0.9], cone: 0.4, lift: 0.7, gravity: -0.4, drag: 1.6, extra: 0.6 }] },
  bubbles: { every: 0.07, from: 5, up: 0.7, fx: [{ shape: 'bubble', count: 1, color: ['#d8f6ff', '#ffd9e6', '#e9ffd8'], glow: 0.75, life: [1.2, 2.4], size: [0.05, 0.14], grow: 1.25, speed: [0.3, 1.2], cone: 0.7, lift: 0.5, radius: 0.3, gravity: -0.7, drag: 1.5, extra: 0.2 }] },
  scraps: { every: 0.06, from: 6, up: 0.6, fx: [{ shape: 'chip', count: 1, color: ['#ffd27a', '#f5ecdd', '#ff7a3d', '#ff4f7b'], glow: 0.15, life: [1.2, 2.2], size: [0.04, 0.07], speed: [0.8, 2.4], cone: 0.6, lift: 1.4, radius: 0.25, gravity: 3.4, drag: 1.6, floor: true, extra: 7 }] },
  change: { every: 0.11, from: 6, up: 0.6, fx: [{ shape: 'coin', count: 1, color: '#ffc24d', glow: 0.6, life: [0.9, 1.5], size: [0.07, 0.1], speed: [0.8, 2], cone: 0.5, lift: 2.4, radius: 0.2, gravity: 11, drag: 0.4, floor: true, extra: 12 }] },
};
export function defineTrails(fx) {
  for (const [id, { fx: spec }] of Object.entries(TRAILS)) fx.define(`race:trail-${id}`, spec);
  fx.define('race:toot', [{ shape: 'ring', count: 3, color: 'tint', base: '#ffd27a', glow: 1.3, life: [0.3, 0.6], size: [0.12, 0.2], grow: 4, speed: [0.6, 1.4], cone: 0.3 }]);
}

/** trails(id) -> (dt, ent) => {} for the update of a cart, or null. It draws nothing while the cart stands, and thins out with the distance. */
export function createTrails(app) {
  const at = [0, 0, 0], dir = [0, 0, 0], opts = { dir };
  return id => {
    const t = TRAILS[id];
    if (!t) return null;
    const name = `race:trail-${id}`;
    let wait = 0;
    return (dt, ent) => {
      const speed = Math.hypot(ent.vx, ent.vy, ent.vz);
      if (speed < t.from || (wait -= dt) > 0) return;
      const c = app.engine.camera.position, far = Math.hypot(c.x - ent.x, c.y - ent.y, c.z - ent.z);
      wait = t.every * (far > 40 ? 3 : 1);
      if (far > 110) { wait = 0.5; return; }
      // The way back and up of the cart, from its turn. Columns two and three of the matrix of a quaternion.
      const [x, y, z, w] = ent.q, bx = 2 * (x * z + w * y), by = 2 * (y * z - w * x), bz = 1 - 2 * (x * x + y * y), ux = 2 * (x * y - w * z), uy = 1 - 2 * (x * x + z * z), uz = 2 * (y * z + w * x);
      at[0] = ent.x + bx * 1.25 + ux * t.up; at[1] = ent.y + by * 1.25 + uy * t.up; at[2] = ent.z + bz * 1.25 + uz * t.up;
      dir[0] = bx + ux * 0.4; dir[1] = by + uy * 0.4; dir[2] = bz + uz * 0.4;
      app.fx.burst(name, at, opts);
    };
  };
}
/** A handful at once, to see a trail in the garage. */
export function sample(app, id, at, dir) { if (TRAILS[id]) app.fx.burst(`race:trail-${id}`, at, { dir, count: 1 }); }
