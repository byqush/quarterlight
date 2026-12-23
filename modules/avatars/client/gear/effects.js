// What the twelve things do when they are used: particles, sounds, turning parts and a movement of the arm. Everybody within reach sees the same,
// started by one message of the server. Nothing here outlives its owner: index.js stops an effect as soon as the thing is no longer in the hand.
import { PART, PIVOT, FLAG } from './shapes.js';

const { sin, cos, min, max, PI } = Math, TAU = PI * 2;

// ── sounds ────────────────────────────────────────────────────────────────
/** A small voice box: tones that glide and hisses that sweep. t: when it starts, d: how long it takes to die away. */
const sound = play => (ctx, out, at) => {
  const shape = (gain, t, d, v, a) => { gain.setValueAtTime(0, at + t); gain.linearRampToValueAtTime(v, at + t + a); gain.exponentialRampToValueAtTime(v * 0.002, at + t + a + d); gain.linearRampToValueAtTime(0, at + t + a + d + 0.01); };
  const run = (source, t, d, a) => { source.start(at + t); source.stop(at + t + a + d + 0.02); };
  let noise = null;
  play({
    tone(f, to, t, d, v, { type = 'sine', a = 0.005, wobble = 0, cut = 0 } = {}) {
      const osc = ctx.createOscillator(), g = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(f, at + t);
      if (to && to !== f) osc.frequency.exponentialRampToValueAtTime(to, at + t + a + d);
      if (wobble) { const l = ctx.createOscillator(), w = ctx.createGain(); l.frequency.value = wobble; w.gain.value = f * 0.03; l.connect(w).connect(osc.frequency); run(l, t, d, a); }
      shape(g.gain, t, d, v, a);
      if (cut) { const low = ctx.createBiquadFilter(); low.type = 'lowpass'; low.frequency.value = cut; osc.connect(low).connect(g).connect(out); } else osc.connect(g).connect(out);
      run(osc, t, d, a);
    },
    hiss(f, to, t, d, v, { a = 0.005, q = 1, type = 'bandpass' } = {}) {
      if (!noise) { noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate); const n = noise.getChannelData(0); for (let i = 0; i < n.length; i++) n[i] = Math.random() * 2 - 1; }
      const src = ctx.createBufferSource(), filter = ctx.createBiquadFilter(), g = ctx.createGain();
      src.buffer = noise; src.loop = true;
      filter.type = type; filter.Q.value = q;
      filter.frequency.setValueAtTime(f, at + t);
      if (to) filter.frequency.exponentialRampToValueAtTime(to, at + t + a + d);
      shape(g.gain, t, d, v, a);
      src.connect(filter).connect(g).connect(out);
      run(src, t, d, a);
    },
  });
};

const note = n => 440 * 2 ** ((n - 69) / 12);
// The one station of the pocket radio: eight bars of a slow tune at 112 beats a minute, written for this radio. [beat, note, length in beats]
const BEAT = 60 / 112, TUNE = [[0, 74, 1.5], [1.5, 77, 0.5], [2, 81, 1.5], [3.5, 79, 0.5], [4, 77, 1], [5, 74, 1], [6, 72, 2], [8, 74, 1.5], [9.5, 77, 0.5], [10, 79, 1], [11, 82, 1], [12, 81, 2.6]];
const CHORDS = [[0, [50, 57, 65]], [2, [50, 57, 65]], [4, [46, 53, 62]], [6, [48, 55, 64]], [8, [50, 57, 65]], [10, [43, 55, 62]], [12, [45, 57, 61]], [14, [45, 57, 64]]];
export const TUNE_SECONDS = 16 * BEAT;

const SOUNDS = {
  lantern: { seconds: 1.1, volume: 0.5, make: v => { v.hiss(2600, 1200, 0, 0.05, 0.5, { q: 3 }); v.tone(1250, 900, 0, 0.07, 0.25, { type: 'square', cut: 3000 }); v.hiss(180, 520, 0.05, 0.8, 0.5, { a: 0.12, q: 0.8 }); v.tone(330, 340, 0.08, 0.8, 0.1, { a: 0.1 }); } },
  fan: { seconds: 0.5, volume: 0.5, make: v => { for (let i = 0; i < 9; i++) v.hiss(2900 + i * 90, 2200, i * 0.011, 0.018, 0.3, { q: 2 }); v.hiss(420, 1100, 0.06, 0.26, 0.55, { a: 0.09, q: 0.9 }); } },
  balloon: { seconds: 0.7, volume: 0.45, make: v => { v.tone(420, 780, 0, 0.12, 0.22, { type: 'sawtooth', cut: 1900, wobble: 31 }); v.tone(700, 520, 0.14, 0.16, 0.2, { type: 'sawtooth', cut: 1700, wobble: 27 }); } },
  pop: { seconds: 0.4, volume: 0.55, make: v => { v.hiss(1500, 500, 0, 0.07, 1, { q: 0.6, a: 0.001 }); v.tone(320, 90, 0, 0.09, 0.6, { a: 0.001 }); v.tone(1760, 1760, 0.03, 0.25, 0.12); } },
  wheel: { seconds: 2.4, volume: 0.42, make: v => { v.hiss(700, 1500, 0, 0.5, 0.5, { a: 0.16, q: 0.8 }); for (let i = 0; i < 34; i++) { const t = 0.12 + (i / 34) ** 1.45 * 2; v.hiss(1900 - i * 22, 1500, t, 0.022, 0.32 * (1 - i / 42), { q: 4 }); } } },
  bubble: { seconds: 0.3, volume: 0.36, make: v => { v.tone(520, 1250, 0, 0.075, 0.4, { a: 0.012 }); v.tone(780, 1700, 0.05, 0.06, 0.2, { a: 0.01 }); } },
  tickets: { seconds: 1.7, volume: 0.42, make: v => { for (let i = 0; i < 26; i++) { const t = i * 0.045 + (i > 18 ? (i - 18) ** 2 * 0.004 : 0); v.tone(1500 - i * 12, 900, t, 0.018, 0.3, { type: 'square', cut: 3600 }); v.hiss(3300, 2400, t, 0.025, 0.2, { q: 2 }); } } },
  strike: { seconds: 0.9, volume: 0.45, make: v => { v.hiss(3000, 5200, 0, 0.22, 0.7, { a: 0.02, q: 0.7 }); v.hiss(6500, 3800, 0.15, 0.6, 0.5, { a: 0.05, q: 0.6 }); } },
  sparkle: { seconds: 2, volume: 0.3, loop: true, make: v => { v.hiss(6800, 6800, 0, 6, 0.16, { q: 0.5 }); for (let i = 0; i < 56; i++) v.hiss(4200 + Math.random() * 4600, 3600, Math.random() * 1.92, 0.012 + Math.random() * 0.02, 0.25 + Math.random() * 0.55, { q: 2.5, a: 0.001 }); } },
  horn: { seconds: 1.2, volume: 0.55, make: v => { for (const [f, d] of [[note(65), 0], [note(65) * 1.007, 0.01], [note(72), 0.015]]) v.tone(f * 0.94, f, d, 0.62, 0.24, { type: 'sawtooth', cut: 2100, a: 0.03, wobble: 6 }); v.hiss(900, 3200, 0, 0.2, 0.7, { a: 0.004, q: 0.6 }); v.hiss(4200, 5200, 0.16, 0.7, 0.16, { q: 0.6 }); } },
  umbrella: { seconds: 1.7, volume: 0.45, make: v => { for (let i = 0; i < 4; i++) v.hiss(300, 850 - i * 90, i * 0.27, 0.2, 0.6 - i * 0.1, { a: 0.09, q: 1 }); for (let i = 0; i < 20; i++) { const f = 1300 + Math.random() * 1700; v.tone(f, f * 1.5, 0.15 + Math.random() * 1.1, 0.03, 0.12); } } },
  megaphone: { seconds: 1.6, volume: 0.6, make: v => {
    // Four syllables through a tin funnel: nearly words.
    v.tone(1900, 1700, 0, 0.05, 0.1, { type: 'square', cut: 4000 });
    for (const [t, d, f, to, mouth] of [[0.08, 0.2, 196, 233, 900], [0.34, 0.13, 247, 233, 1500], [0.52, 0.15, 220, 262, 1100], [0.75, 0.6, 294, 220, 1000]]) { v.tone(f, to, t, d, 0.42, { type: 'sawtooth', cut: mouth, a: 0.02, wobble: 7 }); v.tone(f * 2.01, to * 2.01, t, d, 0.2, { type: 'square', cut: mouth * 1.7, a: 0.03 }); v.hiss(mouth * 1.6, mouth, t, d * 0.8, 0.16, { q: 3, a: 0.02 }); }
  } },
  flag: { seconds: 2.2, volume: 0.5, make: v => { for (let i = 0; i < 6; i++) { v.hiss(260, 900, i * 0.33, 0.13, 0.6, { a: 0.06, q: 0.8 }); v.hiss(2100, 1300, i * 0.33 + 0.12, 0.03, 0.4, { q: 1.4, a: 0.002 }); } v.tone(note(69), note(69), 0.1, 0.5, 0.12); v.tone(note(76), note(76), 0.32, 1.1, 0.12); } },
  tune: { seconds: TUNE_SECONDS, volume: 0.4, loop: true, make: v => {
    for (const [b, n, len] of TUNE) { v.tone(note(n), note(n), b * BEAT, len * BEAT * 1.1, 0.3, { type: 'triangle', cut: 2600, a: 0.018, wobble: 5 }); v.tone(note(n + 12), note(n + 12), b * BEAT, len * BEAT * 0.5, 0.05, { a: 0.01 }); }
    for (const [b, notes] of CHORDS) { v.tone(note(notes[0]), note(notes[0]), b * BEAT, 0.5, 0.3, { type: 'triangle', cut: 700 }); for (const n of notes.slice(1)) v.tone(note(n), note(n), (b + 1) * BEAT, 0.26, 0.13, { type: 'square', cut: 1300, a: 0.01 }); }
    for (let i = 0; i < 16; i++) v.hiss(5200, 4300, (i + 0.5) * BEAT, 0.03, 0.12, { q: 1 });
    v.hiss(3800, 3800, 0, 20, 0.018, { q: 0.4 });
  } },
};

/** Every sound under the id `avatars:gear-<name>`. */
export function defineSounds(app) {
  for (const [name, { make, ...d }] of Object.entries(SOUNDS)) app.audio.define(`avatars:gear-${name}`, { bus: 'sfx', near: 4, far: 56, ...(d.loop ? null : { jitter: 0.03 }), ...d, make: sound(make) });
}

// ── particles ─────────────────────────────────────────────────────────────
const FX = {
  glow: [{ shape: 'soft', count: 5, color: ['tint', 'tint', '#fff0c8'], base: '#ffd27a', glow: 1.8, life: [1.2, 2.6], size: [0.014, 0.034], grow: 0.5, speed: [0.05, 0.3], cone: 1, lift: 0.22, radius: 0.34, drag: 0.7, extra: 0.3 }],
  open: [{ shape: 'ring', count: 1, color: 'tint', base: '#ffd27a', glow: 1.3, life: [0.5, 0.5], size: [0.12, 0.12], grow: 9, speed: [0, 0] }, { shape: 'soft', count: 1, color: 'tint', base: '#ffd27a', glow: 0.8, life: [0.5, 0.5], size: [0.5, 0.5], grow: 1.8, speed: [0, 0] }],
  breeze: [{ shape: 'puff', count: 2, color: '#efe6da', life: [0.4, 0.7], size: [0.05, 0.08], grow: 2.4, speed: [1.6, 2.8], cone: 0.16, radius: 0.12, drag: 1.6, extra: 0.6 }, { shape: 'chip', count: 6, color: ['tint', '#f5ecdd'], life: [1, 1.9], size: [0.02, 0.034], speed: [1.4, 3], cone: 0.22, lift: 0.5, radius: 0.14, gravity: 1.5, drag: 1.5, floor: true, extra: 7 }],
  bubbles: [{ shape: 'ring', count: 3, color: ['#bfe9f5', '#ffc4d8', '#d8f7e4'], glow: 0.75, life: [1.8, 3.6], size: [0.045, 0.12], grow: 1.12, speed: [0.5, 1.3], cone: 0.24, lift: 0.3, radius: 0.05, gravity: -0.16, drag: 1.1 }, { shape: 'glint', count: 1, color: '#ffffff', glow: 1.4, life: [0.7, 1.6], size: [0.03, 0.05], grow: 0.8, speed: [0.5, 1.2], cone: 0.24, lift: 0.3, radius: 0.05, gravity: -0.16, drag: 1.1, extra: 0.8 }],
  tickets: [{ shape: 'chip', count: 5, color: ['tint', 'tint', '#f5ecdd'], life: [1.8, 3], size: [0.045, 0.062], speed: [2.4, 4.4], cone: 0.13, lift: 1.5, radius: 0.04, gravity: 5, drag: 1.5, floor: true, extra: 6 }],
  sparks: [{ shape: 'streak', count: 9, color: ['tint', '#fff2c8', '#ffb648'], base: '#fff0c8', glow: 2.8, life: [0.2, 0.6], size: [0.007, 0.014], grow: 0.4, speed: [1.2, 3.6], cone: 1, gravity: 5, drag: 1.4, extra: 0.03 }, { shape: 'glint', count: 1, color: 'tint', base: '#fff0c8', glow: 2.4, life: [0.09, 0.14], size: [0.14, 0.24], grow: 0.7, speed: [0, 0], extra: 3 }],
  toot: [{ shape: 'chip', count: 46, color: ['tint', '#ff4f7b', '#ffd27a', '#38d6c4', '#6aa8ff', '#f5ecdd'], glow: 0.14, life: [1.8, 3.6], size: [0.024, 0.044], speed: [3.4, 8], cone: 0.2, lift: 1.7, gravity: 4.6, drag: 2, floor: true, extra: 8 }, { shape: 'ring', count: 1, color: 'tint', base: '#e8a33d', glow: 1.2, life: [0.3, 0.3], size: [0.1, 0.1], grow: 5, speed: [0, 0] }],
  drops: [{ shape: 'streak', count: 8, color: ['#bfe6ee', '#dff4f8'], glow: 0.6, life: [0.4, 0.8], size: [0.009, 0.016], grow: 0.6, speed: [2.2, 3.4], cone: 0.05, along: true, radius: 0.56, gravity: 9, drag: 0.4, floor: true, extra: 0.035 }],
  shout: [{ shape: 'ring', count: 1, color: 'tint', base: '#ffd27a', glow: 1.5, life: [0.62, 0.62], size: [0.1, 0.1], grow: 6.5, speed: [3.8, 3.8], cone: 0, drag: 1.4 }],
  wind: [{ shape: 'streak', count: 3, color: ['tint', '#f5ecdd'], glow: 0.9, life: [0.3, 0.6], size: [0.006, 0.011], grow: 0.4, speed: [1.6, 3], cone: 0.09, along: true, radius: 0.2, drag: 2, extra: 0.09 }, { shape: 'glint', count: 1, color: 'tint', base: '#ffd27a', glow: 1.6, life: [0.35, 0.7], size: [0.05, 0.1], grow: 0.6, speed: [0.4, 1.1], cone: 0.3, along: true, radius: 0.22, lift: 0.3, drag: 1.4, extra: 2 }],
  rise: [{ shape: 'soft', count: 14, color: ['tint', 'tint', '#fff2e0'], base: '#ff4f7b', glow: 2.1, life: [0.8, 1.7], size: [0.022, 0.05], grow: 0.3, speed: [3, 9], cone: 0.02, radius: 0.12, drag: 0.7 }, { shape: 'glint', count: 1, color: 'tint', base: '#ff4f7b', glow: 2.4, life: [0.5, 0.5], size: [0.5, 0.5], grow: 1.5, speed: [0, 0], extra: 1.5 }],
  burst: [{ shape: 'chip', count: 12, color: 'tint', base: '#ffd27a', glow: 0.35, life: [0.5, 1], size: [0.018, 0.034], speed: [0.9, 2.4], cone: 1, gravity: 5, drag: 2, extra: 9 }, { shape: 'ring', count: 1, color: 'tint', base: '#ffd27a', glow: 1.3, life: [0.24, 0.24], size: [0.14, 0.14], grow: 3, speed: [0, 0] }],
};
export function defineFx(app) { for (const [name, layers] of Object.entries(FX)) app.fx.define(`avatars:gear-${name}`, layers); }

// ── the arm ───────────────────────────────────────────────────────────────
/** Movements of the arm that holds the thing; the thing stays upright because the fingers keep pointing ahead. */
export function defineMoves(app) {
  const { mix, swell, palmTo, add, SMILE, OPEN, BROW, B } = app.avatars.pose, from = new Float32Array(9), ARM = [B.armR, B.foreR, B.handR];
  const move = (id, ms, run) => app.avatars.emote(`avatars:~gear-${id}`, { ms, run(p, t, s) {
    const w = swell(t, ms / 1000, 0.24);
    for (let b = 0; b < 3; b++) for (let k = 0; k < 3; k++) from[b * 3 + k] = p[ARM[b] * 3 + k];
    run(p, t, s, w);
    for (let b = 0; b < 3; b++) for (let k = 0; k < 3; k++) p[ARM[b] * 3 + k] = mix(from[b * 3 + k], p[ARM[b] * 3 + k], w);
  } });
  move('lift', 1700, (p, t, s, w) => { palmTo(p, s, 1, 0.27, 1.34, -0.36, 0, 0.05, -1, -1, 0, 0); add(p, B.head, 0.14 * w, -0.16 * w); p[SMILE] = w; p[BROW] = 0.6 * w; });
  move('mouth', 1500, (p, t, s, w) => { palmTo(p, s, 1, 0.045, 1.395, -0.37, 0, 0.1, -1, -1, 0, 0, 0.8, -0.6, 0.1); add(p, B.chest, 0.09 * sin(min(1, t / 0.5) * PI) * w); p[OPEN] = 0.5 * w; p[BROW] = 0.9 * w; });
  move('blow', 3200, (p, t, s, w) => { const a = sin(t * 2.1) * 0.05; palmTo(p, s, 1, 0.06 + a, 1.13, -0.4, 0, 0.05, -1, -1, 0, 0); add(p, B.head, -0.05 * w, a); p[OPEN] = 0.16 * w; p[BROW] = 0.5 * w; });
  move('fan', 1600, (p, t, s, w) => { const a = sin(t * 13); palmTo(p, s, 1, 0.15 + a * 0.05, 1.12, -0.36 - a * 0.03, 0, 0.05 + a * 0.3, -1, -1, 0, a * 0.35); add(p, B.head, 0.03 * w, 0, 0.09 * w); p[SMILE] = w; });
  move('wave', 2500, (p, t, s, w) => { const a = sin(t * 5.6); palmTo(p, s, 1, 0.3 + a * 0.13, 1.33 + cos(t * 11.2) * 0.03, -0.3, 0, 0.05, -1, -1, a * 0.42, 0); add(p, B.chest, 0.02, 0, -a * 0.05 * w); p[SMILE] = w; p[OPEN] = 0.2 * w; });
  move('draw', 6800, (p, t, s, w) => { palmTo(p, s, 1, 0.17 + sin(t * 3.1) * 0.19, 1.22 + sin(t * 6.2) * 0.11, -0.38, sin(t * 3.1) * 0.25, 0.05, -1, -1, 0, 0); add(p, B.head, 0, -sin(t * 3.1) * 0.12 * w); p[SMILE] = w; });
  move('jog', 1700, (p, t, s, w) => { palmTo(p, s, 1, 0.2, 1.02 + sin(t * 26) * 0.012, -0.4, 0, 0.05, -1, -1, 0, 0); add(p, B.head, -0.1 * w, -0.1 * w); p[SMILE] = w; });
}

// ── parts that turn ───────────────────────────────────────────────────────
/** Writes a turn (radians, order Y X Z) around a point into one bone of a thing. */
export function turn(palette, bone, [px, py, pz], x, y, z) {
  const cx = cos(x), sx = sin(x), cy = cos(y), sy = sin(y), cz = cos(z), sz = sin(z), o = bone * 12;
  const a = cy * cz + sy * sx * sz, b = sy * sx * cz - cy * sz, c = sy * cx, d = cx * sz, e = cx * cz, f = -sx, g = cy * sx * sz - sy * cz, h = sy * sz + cy * sx * cz, k = cy * cx;
  palette[o] = a; palette[o + 1] = b; palette[o + 2] = c; palette[o + 3] = px - a * px - b * py - c * pz;
  palette[o + 4] = d; palette[o + 5] = e; palette[o + 6] = f; palette[o + 7] = py - d * px - e * py - f * pz;
  palette[o + 8] = g; palette[o + 9] = h; palette[o + 10] = k; palette[o + 11] = pz - g * px - h * py - k * pz;
}
const pivot = [0, 0, 0];
/** The cloth of the flag: each part starts where the one before it ends. */
function wave(palette, t, wind) {
  const step = FLAG.length / FLAG.segments;
  let x = 0, z = 0.012, droop = 0;
  for (let i = 0; i < FLAG.segments; i++) {
    const yaw = sin(t * (3 + wind * 7) - i * 1.05) * (0.16 + 0.2 * min(1, wind)) * (i + 1) / 2.2, sag = (1 - min(1, wind)) * 0.16 * (i + 1), o = (PART.FLAG + i) * 12, rest = 0.012 + i * step;
    // x and z: where this part begins now. It was drawn beginning at `rest` behind the pole.
    pivot[0] = 0; pivot[1] = 0; pivot[2] = 0;
    turn(palette, PART.FLAG + i, pivot, 0, yaw, 0);
    palette[o + 3] = x - palette[o + 2] * rest; palette[o + 11] = z - palette[o + 10] * rest; palette[o + 7] = -droop;
    x += palette[o + 2] * step; z += palette[o + 10] * step; droop += sag * step;
  }
}

/**
 * What moves all the time, whether the thing is used or not. h: { palette, p (the player), t, dt, spin, boost, mem }; boost 0..1 is how strongly it is being used.
 * mem keeps numbers from one picture to the next.
 */
export const LIVE = {
  'wind-wheel'(h) {
    const speed = Math.hypot(h.p.vx, h.p.vz), goal = 0.8 + speed * 2.6 + h.boost * 26;
    h.mem.v = (h.mem.v ?? 0) + (goal - (h.mem.v ?? 0)) * min(1, h.dt * (goal > (h.mem.v ?? 0) ? 6 : 1.4));
    h.mem.a = ((h.mem.a ?? 0) + h.mem.v * h.dt) % TAU;
    turn(h.palette, PART.spin, PIVOT.wheel, 0, 0, h.mem.a);
  },
  'bulb-balloon'(h) {
    // It hangs behind when its owner runs and nods while he stands.
    const { p, mem, dt } = h, ahead = -sin(p.yaw) * p.vx - cos(p.yaw) * p.vz, aside = cos(p.yaw) * p.vx - sin(p.yaw) * p.vz, k = min(1, dt * 3.2);
    mem.x = (mem.x ?? 0) + (min(1, max(-0.6, ahead * 0.13)) - (mem.x ?? 0)) * k;
    mem.z = (mem.z ?? 0) + (min(0.7, max(-0.7, aside * 0.13)) - (mem.z ?? 0)) * k;
    turn(h.palette, PART.sway, PIVOT.string, mem.x + sin(h.t * 1.3) * 0.05 + h.boost * sin(h.t * 17) * 0.05, 0, mem.z + sin(h.t * 0.9 + 1) * 0.06);
  },
  'signal-flag'(h) {
    const k = min(1, h.dt * 4), goal = min(1.4, 0.3 + Math.hypot(h.p.vx, h.p.vz) * 0.14 + h.boost);
    h.mem.w = (h.mem.w ?? 0.3) + (goal - (h.mem.w ?? 0.3)) * k;
    h.mem.t = (h.mem.t ?? 0) + h.dt * (0.55 + h.mem.w * 0.7);
    wave(h.palette, h.mem.t, h.mem.w);
  },
  'stop-umbrella'(h) {
    const v = h.boost * 15;
    h.mem.v = (h.mem.v ?? 0) + (v - (h.mem.v ?? 0)) * min(1, h.dt * (v ? 9 : 2.6));
    if (h.mem.v < 0.02 && !h.boost && h.mem.a !== undefined) h.mem.a += (Math.round(h.mem.a / (TAU / 4)) * TAU / 4 - h.mem.a) * min(1, h.dt * 3);          // comes to rest with a rib in front
    h.mem.a = (h.mem.a ?? 0) + h.mem.v * h.dt;
    turn(h.palette, PART.spin, PIVOT.umbrella, 0, h.mem.a, 0);
  },
  'ticket-spool'(h) {
    h.mem.a = ((h.mem.a ?? 0) - h.boost * 13 * h.dt) % TAU;
    if (h.boost || !h.mem.still) turn(h.palette, PART.spin, PIVOT.spool, h.mem.a, 0, 0);
    h.mem.still = !h.boost;
  },
};

// ── use ───────────────────────────────────────────────────────────────────
// start(u) and step(u, dt): u = { p, c (colours), t (seconds since the start), at() the tip in the world, ahead, up, fx(name, opts), sound(name), loop(name), lamp(rgb),
// every(seconds) true once per interval, calm }.
const UP = [0, 1, 0];
export const EFFECTS = {
  'hand-lantern': { move: 'lift', start(u) { u.sound('lantern'); u.fx('open', { color: u.c[1] }); u.lamp([15, 11, 6]); }, step(u) { if (u.every(0.34)) u.fx('glow', { color: u.c[1] }); } },
  'paper-fan': { move: 'fan', start() {}, step(u) { if (u.t < 1.4 && u.every(0.48)) { u.sound('fan'); u.fx('breeze', { color: u.c[0], dir: u.ahead }); } } },
  'bulb-balloon': {
    move: 'lift',
    start(u) { u.sound('balloon'); u.mem.from = [...u.at()]; u.balloon(u.c[0]); },
    step(u) {
      // A small one slips off, climbs in a slow curl and pops.
      const k = min(1, u.t / 1.9), [x, y, z] = u.mem.from;
      if (u.mem.done) return;
      u.float(x + sin(u.t * 3.1) * 0.16, y + 0.3 + k * k * 2.6, z + sin(u.t * 2.3) * 0.12, min(1, u.t * 5));
      if (k >= 1) { u.mem.done = true; u.float(0, 0, 0, 0); const at = [x + sin(u.t * 3.1) * 0.16, y + 2.9, z + sin(u.t * 2.3) * 0.12]; u.sound('pop', at); u.fx('burst', { color: u.c[0] }, at); }
    },
  },
  'wind-wheel': { move: 'blow', start(u) { u.sound('wheel'); }, step(u) { if (u.t > 0.15 && u.t < 1.9 && u.every(0.1)) u.fx('wind', { color: u.c[u.beat % 3], dir: u.ahead }); } },
  'bubble-wand': { move: 'blow', start() {}, step(u) { if (u.t > 0.2 && u.t < 2.9 && u.every(0.13)) { u.fx('bubbles', { dir: u.ahead }); if (u.beat % 3 === 1) u.sound('bubble'); } } },
  'ticket-spool': { move: 'jog', start(u) { u.sound('tickets'); }, step(u) { if (u.t < 1.3 && u.every(0.085)) u.fx('tickets', { color: u.c[0], dir: u.ahead }); } },
  sparkler: { move: 'draw', start(u) { u.sound('strike'); u.loop('sparkle'); u.lamp([10, 9, 7]); }, step(u) { if (u.every(u.calm ? 0.12 : 0.045)) u.fx('sparks', { color: u.c[1] }); } },
  'party-horn': { move: 'mouth', start(u) { u.sound('horn'); }, step(u) { if (!u.mem.done && u.t > 0.22) { u.mem.done = true; u.fx('toot', { color: u.c[0], dir: [u.ahead[0], 0.45, u.ahead[2]] }); } } },
  'stop-umbrella': { move: 'lift', start(u) { u.sound('umbrella'); }, step(u) { if (u.t > 0.12 && u.t < 1.4 && u.every(0.075)) u.fx('drops', { dir: UP }); } },
  megaphone: { move: 'mouth', start(u) { u.sound('megaphone'); }, step(u) { if (u.t > 0.1 && u.t < 1.3 && u.every(0.2)) u.fx('shout', { color: u.c[u.beat % 2 ? 2 : 1], dir: [u.ahead[0], 0.12, u.ahead[2]] }); } },
  'signal-flag': {
    move: 'wave',
    start(u) { u.sound('flag'); },
    step(u) {
      if (u.t < 0.35 || u.t > 2 || !u.every(0.5)) return;
      const at = u.at();
      u.fx('rise', { color: u.c[0], dir: UP });
      u.beam(at, [at[0], at[1] + 15, at[2]], u.beat % 2 ? u.c[0] : u.c[1], u.calm ? 0.05 : 0.11);
    },
  },
  'pocket-radio': { move: 'jog', start(u) { u.loop('tune'); u.lamp([5, 4, 2]); }, step(u) { if (u.every(BEAT)) { const at = u.at(); u.label(u.beat % 2 ? '♪' : '♫', [at[0] + sin(u.beat * 2.4) * 0.22, at[1] + 0.2, at[2] + cos(u.beat * 2.4) * 0.22], u.c[u.beat % 3 ? 2 : 1]); } } },
};
