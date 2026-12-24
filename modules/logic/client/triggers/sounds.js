// The sounds of triggers and answers. Everything is tuned around D, the key of the city.
const note = n => 440 * 2 ** ((n - 69) / 12);

/** A tone that starts with a short attack and dies away. bend: where its pitch ends. */
function tone(ctx, out, at, f, { gain = 0.3, long = 0.3, hold = 0, type = 'sine', bend = 0, attack = 0.002 } = {}) {
  const osc = ctx.createOscillator(), g = ctx.createGain(), end = at + attack + hold + long;
  osc.type = type;
  osc.frequency.setValueAtTime(f, at);
  if (bend) osc.frequency.exponentialRampToValueAtTime(bend, end);
  g.gain.setValueAtTime(0, at);
  g.gain.linearRampToValueAtTime(gain, at + attack);
  if (hold) g.gain.setValueAtTime(gain, at + attack + hold);
  g.gain.exponentialRampToValueAtTime(gain * 0.001, end);
  g.gain.linearRampToValueAtTime(0, end + 0.004);
  osc.connect(g).connect(out);
  osc.start(at);
  osc.stop(end + 0.006);
}

let seed = 7;
const random = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };

/** Air: noise through a filter that glides from one frequency to another. */
function air(ctx, out, at, { from = 1500, to = from, q = 0.8, gain = 0.3, long = 0.1, attack = 0.001, type = 'bandpass' } = {}) {
  const n = Math.ceil(ctx.sampleRate * (long + attack + 0.02)), buffer = ctx.createBuffer(1, n, ctx.sampleRate), d = buffer.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = random() * 2 - 1;
  const src = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
  src.buffer = buffer;
  f.type = type; f.Q.value = q;
  f.frequency.setValueAtTime(from, at);
  f.frequency.exponentialRampToValueAtTime(to, at + attack + long);
  g.gain.setValueAtTime(0, at);
  g.gain.linearRampToValueAtTime(gain, at + attack);
  g.gain.exponentialRampToValueAtTime(gain * 0.001, at + attack + long);
  g.gain.linearRampToValueAtTime(0, at + attack + long + 0.004);
  src.connect(f).connect(g).connect(out);
  src.start(at);
}
/** Two pieces of metal or bakelite that meet. */
function clack(ctx, out, at, f, gain) {
  air(ctx, out, at, { from: 2300, to: 1500, gain: gain * 0.6, long: 0.018 });
  for (const [ratio, part, long] of [[1, 1, 0.07], [2.71, 0.42, 0.035], [5.3, 0.18, 0.02]]) tone(ctx, out, at, f * ratio, { gain: gain * part, long });
}
/** Struck brass: partials that do not fit together, the high ones gone first. */
function brassBell(ctx, out, at, f, gain, long) {
  for (const [ratio, part, share] of [[0.5, 0.3, 1.1], [1, 1, 1], [1.19, 0.35, 0.8], [2, 0.5, 0.6], [2.74, 0.28, 0.4], [4.07, 0.15, 0.22]]) tone(ctx, out, at, f * ratio, { gain: gain * part, long: long * share });
  air(ctx, out, at, { from: 5200, to: 3000, gain: gain * 0.4, long: 0.012 });
}
/** A choir of saws behind a filter: horns and fanfares. */
function reeds(ctx, out, at, notes, { gain = 0.2, hold = 0.3, long = 0.3, bright = 1800 } = {}) {
  const f = ctx.createBiquadFilter();
  f.type = 'lowpass'; f.Q.value = 0.8;
  f.frequency.setValueAtTime(400, at);
  f.frequency.exponentialRampToValueAtTime(bright, at + 0.08);
  f.frequency.exponentialRampToValueAtTime(500, at + hold + long);
  f.connect(out);
  for (const n of notes) for (const by of [0.996, 1.004]) tone(ctx, f, at, note(n) * by, { type: 'sawtooth', gain: gain / notes.length, hold, long, attack: 0.02 });
}

export function defineSounds(app) {
  const add = (name, seconds, d, make) => app.audio.define(`logic:${name}`, { bus: 'sfx', seconds, volume: 0.5, jitter: 0.02, near: 3, far: 30, caption: '', ...d, make: (ctx, out, at) => { make(ctx, out, at); } });

  add('press', 0.25, { variants: 3 }, (c, o, t) => { clack(c, o, t, 210, 0.5); clack(c, o, t + 0.028, 340, 0.3); tone(c, o, t, 95, { gain: 0.35, long: 0.09, bend: 60 }); });
  add('ready', 0.4, { volume: 0.3, far: 14 }, (c, o, t) => { clack(c, o, t, 420, 0.3); tone(c, o, t + 0.02, note(81), { gain: 0.22, long: 0.3 }); });
  add('lever-on', 0.6, { variants: 2, volume: 0.6, caption: 'A lever is pulled' }, (c, o, t) => { air(c, o, t, { from: 500, to: 1400, gain: 0.16, long: 0.09, attack: 0.03 }); clack(c, o, t + 0.1, 140, 0.8); clack(c, o, t + 0.13, 260, 0.4); tone(c, o, t + 0.12, note(50), { gain: 0.2, long: 0.35, type: 'triangle' }); });
  add('lever-off', 0.5, { variants: 2, volume: 0.6, caption: 'A lever is pulled' }, (c, o, t) => { air(c, o, t, { from: 1400, to: 500, gain: 0.16, long: 0.09, attack: 0.03 }); clack(c, o, t + 0.1, 115, 0.8); clack(c, o, t + 0.13, 205, 0.35); });
  add('plate-down', 0.4, { variants: 2, volume: 0.6 }, (c, o, t) => { tone(c, o, t, 110, { gain: 0.6, long: 0.16, bend: 62 }); clack(c, o, t + 0.03, 180, 0.5); tone(c, o, t + 0.05, note(74), { gain: 0.12, long: 0.25 }); });
  add('plate-up', 0.3, { variants: 2, volume: 0.45 }, (c, o, t) => { tone(c, o, t, 70, { gain: 0.4, long: 0.1, bend: 105 }); clack(c, o, t + 0.04, 230, 0.35); });
  add('plate-one', 0.3, { variants: 2, volume: 0.4, far: 20 }, (c, o, t) => { clack(c, o, t, 260, 0.35); tone(c, o, t + 0.01, note(69), { gain: 0.14, long: 0.18 }); });
  add('beam-cut', 0.6, { volume: 0.5, caption: 'Somebody crosses a light beam' }, (c, o, t) => { tone(c, o, t, 1900, { type: 'sawtooth', gain: 0.12, long: 0.16, bend: 260 }); air(c, o, t, { from: 6000, to: 900, gain: 0.3, long: 0.2 }); clack(c, o, t + 0.02, 300, 0.4); });
  add('beam-back', 0.4, { volume: 0.25, far: 18 }, (c, o, t) => { tone(c, o, t, 300, { type: 'triangle', gain: 0.25, long: 0.22, bend: 1300, attack: 0.02 }); });
  add('zone', 0.35, { volume: 0.3, far: 20 }, (c, o, t) => { tone(c, o, t, note(74), { gain: 0.25, long: 0.12 }); tone(c, o, t + 0.07, note(81), { gain: 0.25, long: 0.2 }); });
  add('arrival', 2.4, { volume: 0.55, far: 45, caption: 'A shop bell: somebody arrives' }, (c, o, t) => { brassBell(c, o, t, note(86), 0.26, 1.3); brassBell(c, o, t + 0.17, note(81), 0.24, 1.9); });

  add('lamp-on', 0.4, { volume: 0.35, far: 20, variants: 2 }, (c, o, t) => { clack(c, o, t, 330, 0.45); tone(c, o, t + 0.02, 1400, { gain: 0.05, long: 0.3, bend: 2100 }); });
  add('lamp-off', 0.25, { volume: 0.35, far: 20, variants: 2 }, (c, o, t) => { clack(c, o, t, 260, 0.45); });
  add('screen', 0.12, { volume: 0.22, far: 16, variants: 2 }, (c, o, t) => { clack(c, o, t, 520, 0.4); });
  add('speak', 0.7, { volume: 0.35, far: 30 }, (c, o, t) => { clack(c, o, t, 240, 0.4); tone(c, o, t + 0.05, note(69), { gain: 0.24, long: 0.22, type: 'triangle' }); tone(c, o, t + 0.19, note(74), { gain: 0.24, long: 0.38, type: 'triangle' }); });
  add('cannon', 1.1, { volume: 0.75, far: 60, priority: 2, caption: 'A confetti cannon goes off' }, (c, o, t) => { tone(c, o, t, 170, { gain: 0.9, long: 0.24, bend: 42 }); air(c, o, t, { from: 2600, to: 400, gain: 0.7, long: 0.16 }); for (let i = 0; i < 16; i++) air(c, o, t + 0.12 + random() * 0.7, { from: 3500 + random() * 3000, gain: 0.05 + random() * 0.06, long: 0.03 }); });

  const chime = (name, seconds, caption, make, more) => add(`chime-${name}`, seconds, { volume: 0.75, far: 55, near: 5, priority: 2, caption, ...more }, make);
  chime('bell', 3, 'A bell rings', (c, o, t) => brassBell(c, o, t, note(74), 0.4, 2.6));
  chime('buzzer', 0.9, 'A buzzer', (c, o, t) => { for (const f of [104, 107, 156]) tone(c, o, t, f, { type: 'sawtooth', gain: 0.16, hold: 0.55, long: 0.12, attack: 0.008 }); });
  chime('win', 2.2, 'A fanfare', (c, o, t) => { [[0, [62, 66, 69]], [0.16, [62, 66, 69]], [0.32, [64, 67, 71]]].forEach(([w, n]) => reeds(c, o, t + w, n, { gain: 0.42, hold: 0.06, long: 0.1, bright: 2600 })); reeds(c, o, t + 0.5, [62, 66, 69, 74, 78], { gain: 0.6, hold: 0.55, long: 0.8, bright: 3200 }); });
  chime('fail', 1.8, 'A losing tune', (c, o, t) => { [57, 56, 55].forEach((n, i) => reeds(c, o, t + i * 0.24, [n - 12, n], { gain: 0.4, hold: 0.12, long: 0.1, bright: 1100 })); tone(c, o, t + 0.72, note(54), { type: 'sawtooth', gain: 0.12, hold: 0.2, long: 0.7, bend: note(49), attack: 0.02 }); });
  chime('coin', 1, 'A coin drops', (c, o, t) => { [0, 0.09].forEach((w, i) => { for (const [ratio, part] of [[1, 1], [1.48, 0.55], [2.58, 0.3]]) tone(c, o, t + w, note(i ? 98 : 93) * ratio, { gain: 0.22 * part, long: i ? 0.7 : 0.12 }); }); });
  chime('horn', 1.6, 'A horn blows', (c, o, t) => reeds(c, o, t, [50, 54, 57], { gain: 0.75, hold: 0.85, long: 0.45, bright: 1500 }), { far: 80 });
}

/** Which sound a chime makes. */
export const chimeSound = id => (id === 'cheer' ? 'crowd:cheer' : id === 'tick' ? 'relay:click' : `logic:chime-${id}`);
