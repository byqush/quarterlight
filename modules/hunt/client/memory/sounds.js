// What the Repair Shop sounds like: relays, a rolling shutter, nine machines, rain on tin. Everything is made here, nothing is a recording. Owner: W13.3.

function hiss(ctx, seconds, colour = 1) {
  const buf = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * seconds), ctx.sampleRate), d = buf.getChannelData(0), src = ctx.createBufferSource();
  let last = 0, seed = 7;
  for (let i = 0; i < d.length; i++) { seed = (seed * 16807) % 2147483647; const w = seed / 1073741823.5 - 1; last += (w - last) * colour; d[i] = last; }
  src.buffer = buf;
  return src;
}
function tone(ctx, out, at, { f, to = f, gain = 0.3, a = 0.003, d = 0.2, type = 'sine' }) {
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(f, at); o.frequency.exponentialRampToValueAtTime(to, at + a + d);
  g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(gain, at + a); g.gain.exponentialRampToValueAtTime(0.0004, at + a + d);
  o.connect(g).connect(out); o.start(at); o.stop(at + a + d + 0.03);
}
function puff(ctx, out, at, { f, to = f, gain = 0.4, a = 0.003, d = 0.1, q = 0.9 }) {
  const src = hiss(ctx, a + d + 0.05), filter = ctx.createBiquadFilter(), g = ctx.createGain();
  filter.type = 'bandpass'; filter.Q.value = q;
  filter.frequency.setValueAtTime(f, at); filter.frequency.exponentialRampToValueAtTime(to, at + a + d);
  g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(gain, at + a); g.gain.exponentialRampToValueAtTime(0.0004, at + a + d);
  src.connect(filter).connect(g).connect(out); src.start(at);
}
/** Noise for a whole loop, swelling `times` whole times in it, so that there is no seam. */
function bed(ctx, out, at, seconds, { f, q = 0.7, gain, times = 0, deep = 0, colour = 1, type = 'bandpass' }) {
  const src = hiss(ctx, seconds, colour), filter = ctx.createBiquadFilter(), g = ctx.createGain();
  filter.type = type; filter.frequency.value = f; filter.Q.value = q;
  g.gain.value = gain;
  if (times) { const o = ctx.createOscillator(), by = ctx.createGain(); o.frequency.value = times / seconds; by.gain.value = gain * deep; o.connect(by).connect(g.gain); o.start(at); o.stop(at + seconds); }
  src.connect(filter).connect(g).connect(out); src.start(at);
}
function hum(ctx, out, at, seconds, f, gain, type = 'sine') {
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type; o.frequency.value = Math.round(f * seconds) / seconds; g.gain.value = gain;
  o.connect(g).connect(out); o.start(at); o.stop(at + seconds);
}

const loop = (seconds, volume, make) => ({ bus: 'ambience', loop: true, seconds, volume, caption: '', make: (ctx, out, at) => make(ctx, out, at, seconds) });
const shot = (seconds, volume, caption, make) => ({ bus: 'sfx', seconds, volume, caption, make });

export function defineSounds(audio) {
  const all = {
    'memory-shop': loop(8, 0.25, (c, o, t, s) => { hum(c, o, t, s, 50, 0.16); hum(c, o, t, s, 100, 0.08); hum(c, o, t, s, 150, 0.03, 'triangle'); bed(c, o, t, s, { f: 420, gain: 0.08, times: 2, deep: 0.4, colour: 0.2 }); }),
    'memory-drums': loop(8, 0.42, (c, o, t, s) => { bed(c, o, t, s, { f: 180, gain: 0.7, times: 8, deep: 0.8, colour: 0.15 }); bed(c, o, t, s, { f: 900, gain: 0.12, times: 12, deep: 0.9 }); hum(c, o, t, s, 62, 0.14); for (let i = 0; i < 8; i++) puff(c, o, t + 0.3 + i, { f: 260, to: 120, gain: 0.3, d: 0.16 }); }),
    'memory-sea': loop(12, 0.46, (c, o, t, s) => { bed(c, o, t, s, { f: 320, gain: 0.8, times: 2, deep: 0.85, colour: 0.12 }); bed(c, o, t, s, { f: 1500, gain: 0.1, times: 3, deep: 0.9 }); for (const w of [2.1, 5.4, 9.3]) puff(c, o, t + w, { f: 500, to: 240, gain: 0.3, a: 0.05, d: 0.35 }); }),
    'memory-rain': loop(6, 0.5, (c, o, t, s) => {
      bed(c, o, t, s, { f: 2600, q: 0.4, gain: 0.2, times: 2, deep: 0.25 }); bed(c, o, t, s, { f: 300, gain: 0.3, colour: 0.2 });
      for (let i = 0; i < 46; i++) { const h = Math.abs(Math.sin(i * 12.9898) * 43758.5453) % 1, k = Math.abs(Math.sin(i * 78.233) * 9631.77) % 1; tone(c, o, t + h * (s - 0.2), { f: 900 + k * 1700, to: 500 + k * 700, gain: 0.03 + k * 0.05, d: 0.045 }); }
    }),
    'memory-hum': loop(8, 0.3, (c, o, t, s) => { hum(c, o, t, s, 50, 0.24); hum(c, o, t, s, 99.5, 0.1); hum(c, o, t, s, 100.5, 0.1); hum(c, o, t, s, 1200, 0.006, 'triangle'); for (let i = 0; i < 4; i++) tone(c, o, t + 1.2 + i * 2, { f: 2100, to: 1500, gain: 0.07, d: 0.018, type: 'square' }); }),
    'memory-shutter': shot(1.5, 0.6, 'A shutter rolls up', (c, o, t) => { for (let i = 0; i < 17; i++) puff(c, o, t + i * 0.062 + i * i * 0.0006, { f: 700 + (i % 3) * 210, to: 300, gain: 0.42, d: 0.05, q: 2.4 }); bed(c, o, t, 1.2, { f: 240, gain: 0.3, colour: 0.2 }); tone(c, o, t + 1.24, { f: 92, to: 55, gain: 0.5, d: 0.2 }); }),
    'memory-relay': shot(0.35, 0.5, 'A relay clicks', (c, o, t) => { puff(c, o, t, { f: 2400, to: 900, gain: 0.7, d: 0.018, q: 1.6 }); puff(c, o, t + 0.032, { f: 1500, to: 600, gain: 0.4, d: 0.024 }); tone(c, o, t + 0.01, { f: 190, to: 120, gain: 0.25, d: 0.05 }); }),
    'memory-lever': shot(0.6, 0.7, 'The switch falls', (c, o, t) => { puff(c, o, t, { f: 1500, to: 300, gain: 0.9, d: 0.05 }); tone(c, o, t + 0.015, { f: 130, to: 62, gain: 0.7, d: 0.16 }); puff(c, o, t + 0.09, { f: 2600, to: 1300, gain: 0.3, d: 0.03, q: 3 }); }),
    'memory-cold': shot(1.6, 0.5, 'The light buzzes and stays cold', (c, o, t) => { for (const [w, l] of [[0, 0.1], [0.17, 0.05], [0.33, 0.22], [0.66, 0.07], [0.82, 0.6]]) for (const f of [100, 200, 301]) tone(c, o, t + w, { f, gain: 0.16, a: 0.006, d: l, type: 'sawtooth' }); }),
    'memory-warm': shot(5, 0.55, 'Lamp by lamp the room grows warm', (c, o, t) => { [220, 277.2, 329.6, 440, 554.4, 659.3].forEach((f, i) => { const w = t + 0.4 + i * 0.43; puff(c, o, w, { f: 2200, to: 900, gain: 0.24, d: 0.02 }); tone(c, o, w, { f, gain: 0.15, a: 0.05, d: 2.4 }); tone(c, o, w, { f: f * 2.003, gain: 0.05, a: 0.03, d: 1.2 }); }); }),
    'memory-tape': shot(0.6, 0.45, 'A tape starts', (c, o, t) => { puff(c, o, t, { f: 1300, to: 500, gain: 0.8, d: 0.03 }); tone(c, o, t + 0.05, { f: 160, to: 330, gain: 0.12, d: 0.3, type: 'triangle' }); bed(c, o, t + 0.05, 0.5, { f: 4200, gain: 0.06 }); }),
    'memory-clink': shot(1.1, 0.5, 'A coin on china', (c, o, t) => { for (const [f, g, d] of [[2489, 0.3, 0.7], [3951, 0.18, 0.4], [6100, 0.08, 0.2]]) { tone(c, o, t, { f, gain: g, d }); tone(c, o, t + 0.13, { f: f * 1.01, gain: g * 0.5, d: d * 0.7 }); } }),
    'memory-tag': shot(0.3, 0.4, 'A paper tag comes off', (c, o, t) => { puff(c, o, t, { f: 3200, to: 1700, gain: 0.5, d: 0.07 }); puff(c, o, t + 0.09, { f: 1900, to: 900, gain: 0.24, d: 0.05 }); }),
    'memory-move': shot(0.3, 0.45, 'Something is moved', (c, o, t) => { tone(c, o, t, { f: 240, to: 130, gain: 0.4, d: 0.07 }); puff(c, o, t, { f: 900, to: 400, gain: 0.4, d: 0.05 }); }),
  };
  for (const [id, d] of Object.entries(all)) audio.define(`hunt:${id}`, d);
}
