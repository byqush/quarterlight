// What the great evening sounds like: streets that switch off, one heavy chain, a needle one can hear coming, something very large that falls, and every lamp. Owner: L19.
export function sounds(audio) {
  const tone = (c, out, at, f, gain, d, { type = 'sine', to = 0, a = 0.004, t = 0 } = {}) => {
    const o = c.createOscillator(), g = c.createGain(), s = at + t;
    o.type = type; o.frequency.setValueAtTime(f, s);
    if (to) o.frequency.exponentialRampToValueAtTime(to, s + a + d);
    g.gain.setValueAtTime(0.0001, s); g.gain.exponentialRampToValueAtTime(gain, s + a); g.gain.exponentialRampToValueAtTime(0.0001, s + a + d);
    o.connect(g).connect(out); o.start(s); o.stop(s + a + d + 0.03);
  };
  const hiss = (c, out, at, f, gain, d, { type = 'bandpass', q = 1, to = 0, t = 0, a = 0.004 } = {}) => {
    const n = Math.max(1, Math.ceil(c.sampleRate * (a + d + 0.03))), buf = c.createBuffer(1, n, c.sampleRate), data = buf.getChannelData(0), src = c.createBufferSource(), fl = c.createBiquadFilter(), g = c.createGain(), s = at + t;
    let v = 991 + Math.round(f);
    for (let i = 0; i < n; i++) { v = Math.imul(v, 1103515245) + 12345 | 0; data[i] = v / 2147483648; }
    fl.type = type; fl.Q.value = q; fl.frequency.setValueAtTime(f, s);
    if (to) fl.frequency.exponentialRampToValueAtTime(to, s + a + d);
    g.gain.setValueAtTime(0.0001, s); g.gain.exponentialRampToValueAtTime(gain, s + a); g.gain.exponentialRampToValueAtTime(0.0001, s + a + d);
    src.buffer = buf; src.connect(fl).connect(g).connect(out); src.start(s);
  };
  const def = (name, o, make) => audio.define(`folk:great-${name}`, { bus: 'sfx', volume: 0.6, ...o, make });

  def('off', { seconds: 0.7, variants: 3, caption: 'A street goes dark' }, (c, o, t) => { hiss(c, o, t, 1700, 0.3, 0.02, { q: 2 }); tone(c, o, t, 170, 0.8, 0.3, { to: 44, type: 'triangle' }); tone(c, o, t, 120, 0.12, 0.5, { to: 38, type: 'sawtooth' }); });
  def('hang', { seconds: 3.4, volume: 0.8, caption: 'Something very large comes down on chains' }, (c, o, t) => {
    for (let i = 0; i < 9; i++) { hiss(c, o, t, 2100 + (i * 517) % 700, 0.22, 0.05, { t: i * 0.15, q: 6 }); tone(c, o, t, 300 - i * 12, 0.12, 0.07, { t: i * 0.15, type: 'square' }); }
    tone(c, o, t, 72, 1, 1.7, { to: 30, t: 1.45 }); hiss(c, o, t, 300, 0.7, 0.8, { to: 70, t: 1.45, type: 'lowpass' }); for (const [f, g] of [[196, 0.22], [207, 0.2], [311, 0.1]]) tone(c, o, t, f, g, 1.7, { t: 1.46, type: 'triangle' });
  });
  def('cable', { seconds: 2.6, volume: 0.85, near: 20, far: 160, caption: 'A cable falls' }, (c, o, t) => { tone(c, o, t, 880, 0.35, 0.5, { to: 60, type: 'sawtooth' }); hiss(c, o, t, 3000, 0.4, 0.5, { to: 300 }); tone(c, o, t, 60, 0.9, 0.7, { to: 34, t: 0.75 }); hiss(c, o, t, 500, 0.6, 0.3, { t: 0.75, type: 'lowpass' }); [392, 523.3, 659.3].forEach((f, i) => tone(c, o, t, f, 0.16, 1.3, { t: 0.95 + i * 0.1, a: 0.04 })); });
  // Four steps that climb towards the light, then the light itself: the place for the press is the fifth note of something everybody can hum.
  def('step', { seconds: 0.3, volume: 0.5, caption: '' }, (c, o, t) => { hiss(c, o, t, 2600, 0.16, 0.015, { q: 4 }); tone(c, o, t, 392, 0.4, 0.16, { type: 'triangle' }); tone(c, o, t, 784, 0.12, 0.1); });
  def('now', { seconds: 0.9, volume: 0.6, caption: 'The needle is in the light' }, (c, o, t) => { for (const [f, g] of [[784, 0.36], [987.8, 0.2], [1174.7, 0.16]]) tone(c, o, t, f, g, 0.6, { type: 'triangle', a: 0.008 }); });
  def('press', { seconds: 0.25, volume: 0.45, caption: '' }, (c, o, t) => { hiss(c, o, t, 900, 0.4, 0.03, { q: 1.5 }); tone(c, o, t, 220, 0.4, 0.07, { type: 'triangle', to: 150 }); });
  def('bolt', { seconds: 2, volume: 0.9, caption: 'A bolt as large as a bucket jumps out' }, (c, o, t) => { hiss(c, o, t, 1500, 0.6, 0.07, { q: 1.4 }); for (const [f, g, d] of [[330, 0.5, 1.2], [742, 0.3, 0.9], [1217, 0.16, 0.6]]) tone(c, o, t, f, g, d, { t: 0.01 }); tone(c, o, t, 88, 0.8, 0.4, { to: 46 }); [1.25, 1.5, 1.66].forEach((s, i) => { tone(c, o, t, 520 - i * 60, 0.3 - i * 0.08, 0.16, { t: s }); hiss(c, o, t, 1300, 0.2 - i * 0.06, 0.03, { t: s, q: 3 }); }); });
  def('fall', { seconds: 3.6, volume: 1, priority: 3, caption: 'The Great Meter falls' }, (c, o, t) => {
    tone(c, o, t, 196, 0.3, 1.4, { to: 58, type: 'sawtooth' }); hiss(c, o, t, 700, 0.3, 1.4, { to: 180, a: 0.2 });
    tone(c, o, t, 64, 1, 0.9, { to: 26, t: 1.48 }); hiss(c, o, t, 900, 0.9, 0.5, { to: 80, t: 1.48, type: 'lowpass' }); for (let i = 0; i < 8; i++) tone(c, o, t, 260 + (i * 173) % 900, 0.1, 0.2, { t: 1.5 + i * 0.05, type: 'triangle' });
  });
  // Every lamp: one chord that opens from the lowest string to the highest and does not hurry.
  def('light', { seconds: 16, volume: 0.8, priority: 3, caption: 'Every lamp in the city catches' }, (c, o, t) => {
    [[65.4, 0], [98, 0.3], [130.8, 0.7], [196, 1.2], [261.6, 1.8], [329.6, 2.5], [392, 3.2], [523.3, 3.9], [659.3, 4.5], [784, 5], [1046.5, 5.5]].forEach(([f, s], i) => {
      for (const off of [0.998, 1.002]) tone(c, o, t, f * off, 0.13 - i * 0.005, 9.5 - s * 0.4, { t: s, a: 1.6, type: i < 5 ? 'sawtooth' : 'triangle' });
    });
    for (let i = 0; i < 26; i++) tone(c, o, t, [1046.5, 1318.5, 1568, 2093][(i * 7) % 4], 0.05, 1.1, { t: 1.2 + i * 0.17, a: 0.003 });
  });
  // The bed under the minute: warm, slow, and nothing that asks for attention.
  audio.define('folk:great-minute', {
    bus: 'ambience', volume: 0.22, seconds: 16, loop: true, caption: '',
    make(c, o, t) {
      [[130.8, 196, 329.6], [110, 164.8, 261.6], [87.3, 174.6, 261.6], [98, 146.8, 246.9]].forEach((chord, i) => { for (const f of chord) for (const off of [0.998, 1.002]) tone(c, o, t, f * off, 0.1, 3.2, { t: i * 4, a: 1, type: 'triangle' }); });
      [[784, 1], [659.3, 3], [523.3, 5.5], [587.3, 9], [523.3, 11], [392, 13]].forEach(([f, s]) => tone(c, o, t, f, 0.07, 1.8, { t: s, a: 0.02 }));
    },
  });
  def('puff', { seconds: 0.7, volume: 0.9, caption: 'Somebody blows a lamp out' }, (c, o, t) => { hiss(c, o, t, 1400, 0.5, 0.26, { to: 420, a: 0.05, q: 0.7 }); tone(c, o, t, 1800, 0.05, 0.12, { to: 700, t: 0.12 }); });
}
