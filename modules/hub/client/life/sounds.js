// The voices of the ring line, made on the spot: a bell of two strokes when it leaves, brakes and one stroke when it arrives, wheels on the rail, a bench. And knuckles on a door.

function envelope(ctx, out, at, { gain, a = 0.004, d }) {
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(gain, at + a);
  g.gain.exponentialRampToValueAtTime(0.0001, at + a + d);
  g.connect(out);
  return g;
}
function tone(ctx, out, at, { f, to = f, d, gain, a, type = 'sine' }) {
  const osc = ctx.createOscillator();
  osc.type = type;
  osc.frequency.setValueAtTime(f, at);
  osc.frequency.exponentialRampToValueAtTime(to, at + d);
  osc.connect(envelope(ctx, out, at, { gain, a, d }));
  osc.start(at); osc.stop(at + d + 0.05);
}
function noise(ctx, seconds) {
  const buffer = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * seconds), ctx.sampleRate), data = buffer.getChannelData(0), src = ctx.createBufferSource();
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  src.buffer = buffer;
  return src;
}
function hiss(ctx, out, at, { f, to = f, q = 1, gain, a, d }) {
  const src = noise(ctx, d + 0.1), band = ctx.createBiquadFilter();
  band.type = 'bandpass'; band.Q.value = q;
  band.frequency.setValueAtTime(f, at); band.frequency.exponentialRampToValueAtTime(to, at + d);
  src.connect(band).connect(envelope(ctx, out, at, { gain, a, d }));
  src.start(at);
}
/** A small bronze bell: its partials do not quite agree with each other. */
function bell(ctx, out, at, f, gain) {
  [[1, 1, 1.1], [2.02, 0.5, 0.75], [2.74, 0.34, 0.5], [5.38, 0.16, 0.22]].forEach(([k, g, d]) => tone(ctx, out, at, { f: f * k, gain: gain * g, d, a: 0.002 }));
  hiss(ctx, out, at, { f: 5200, q: 0.8, gain: gain * 0.25, a: 0.001, d: 0.02 });
}

export function sounds(app) {
  const say = (id, d) => app.audio.define(id, { bus: 'sfx', near: 4, far: 60, ...d });
  say('hub:tram-bell', { volume: 0.5, seconds: 1.6, caption: 'the tram rings and leaves', make(ctx, out, at) { bell(ctx, out, at, 1046, 0.4); bell(ctx, out, at + 0.24, 1046, 0.34); } });
  say('hub:tram-stop', { volume: 0.45, seconds: 1.6, caption: 'the tram stops', make(ctx, out, at) {
    hiss(ctx, out, at, { f: 2600, to: 900, q: 3, gain: 0.2, a: 0.05, d: 0.4 });
    hiss(ctx, out, at + 0.34, { f: 3600, to: 1400, q: 0.6, gain: 0.26, a: 0.03, d: 0.5 });
    bell(ctx, out, at + 0.42, 784, 0.32);
  } });
  say('hub:knock', { volume: 0.55, seconds: 0.7, near: 2, far: 16, jitter: 0.04, caption: 'a knock on a door', make(ctx, out, at) {
    for (const [k, gain] of [[0, 0.42], [0.17, 0.36], [0.36, 0.44]]) { tone(ctx, out, at + k, { f: 210, to: 120, gain, d: 0.08, a: 0.002, type: 'triangle' }); hiss(ctx, out, at + k, { f: 1100, to: 600, q: 0.9, gain: gain * 0.5, a: 0.001, d: 0.03 }); }
  } });
  say('hub:tram-seat', { volume: 0.5, seconds: 0.3, near: 2, far: 14, jitter: 0.05, make(ctx, out, at) { tone(ctx, out, at, { f: 150, to: 90, gain: 0.4, d: 0.09, type: 'triangle' }); hiss(ctx, out, at + 0.02, { f: 900, to: 500, q: 0.8, gain: 0.2, d: 0.12 }); } });
  say('hub:tram-roll', { volume: 0.5, seconds: 4, near: 5, far: 48, loop: true, caption: 'a tram rolls by', make(ctx, out, at) {
    const low = noise(ctx, 4), pass = ctx.createBiquadFilter(), g = ctx.createGain(), motor = ctx.createGain();
    pass.type = 'lowpass'; pass.frequency.value = 260; g.gain.value = 0.5; motor.gain.value = 0.05;
    low.connect(pass).connect(g).connect(out); low.start(at); low.stop(at + 4);
    motor.connect(out);
    for (const f of [110, 165.5, 221]) { const o = ctx.createOscillator(); o.type = 'triangle'; o.frequency.value = f; o.connect(motor); o.start(at); o.stop(at + 4); }
    for (let i = 0; i < 4; i++) for (const k of [0, 0.13]) { hiss(ctx, out, at + 0.4 + i + k, { f: 420, to: 260, q: 1.4, gain: 0.3, a: 0.003, d: 0.07 }); tone(ctx, out, at + 0.4 + i + k, { f: 96, to: 62, gain: 0.16, d: 0.08 }); }      // the joints of the rail
  } });
}
