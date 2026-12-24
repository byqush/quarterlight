// The voices of a game that the kernel has none for: a gate that rings, a spark, a wrong gate, the last seconds, a ticket out of its slot.

function bell(ctx, out, at, f, gain, d, type = 'sine') {
  const osc = ctx.createOscillator(), g = ctx.createGain();
  osc.type = type;
  osc.frequency.value = f;
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(gain, at + 0.004);
  g.gain.exponentialRampToValueAtTime(0.0001, at + d);
  osc.connect(g).connect(out);
  osc.start(at);
  osc.stop(at + d + 0.02);
}
function tick(ctx, out, at, f, gain, d) {
  const buffer = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * d), ctx.sampleRate), data = buffer.getChannelData(0), src = ctx.createBufferSource(), band = ctx.createBiquadFilter(), g = ctx.createGain();
  for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length) ** 2;
  src.buffer = buffer;
  band.type = 'bandpass'; band.frequency.value = f; band.Q.value = 1.4;
  g.gain.value = gain;
  src.connect(band).connect(g).connect(out);
  src.start(at);
}

export function sounds(app) {
  const say = (id, volume, seconds, caption, make) => app.audio.define(id, { bus: 'sfx', volume, seconds, caption, make: (ctx, out, at) => { make(ctx, out, at); } });
  say('logic:game-gate', 0.55, 0.9, 'a checkpoint rings', (ctx, out, at) => {
    for (const [i, f] of [659, 988, 1319].entries()) { bell(ctx, out, at + i * 0.055, f, 0.34, 0.6); bell(ctx, out, at + i * 0.055, f * 2.76, 0.07, 0.22); }
    tick(ctx, out, at, 2600, 0.5, 0.03);
  });
  say('logic:game-spark', 0.5, 0.5, 'a spark chimes', (ctx, out, at) => {
    bell(ctx, out, at, 1175, 0.3, 0.16, 'triangle');
    bell(ctx, out, at + 0.06, 1760, 0.32, 0.36, 'triangle');
    bell(ctx, out, at + 0.06, 3520, 0.08, 0.2);
  });
  say('logic:game-miss', 0.5, 0.45, 'a wrong turn', (ctx, out, at) => {
    bell(ctx, out, at, 196, 0.4, 0.2, 'triangle');
    bell(ctx, out, at + 0.13, 156, 0.42, 0.28, 'triangle');
  });
  say('logic:game-hurry', 0.35, 0.2, '', (ctx, out, at) => { bell(ctx, out, at, 880, 0.4, 0.09, 'square'); });
  say('logic:game-ticket', 0.6, 1.1, 'a ticket is printed', (ctx, out, at) => {
    for (let i = 0; i < 14; i++) tick(ctx, out, at + i * 0.055, 1500 + (i % 3) * 420, 0.75, 0.035);
    tick(ctx, out, at + 0.86, 900, 1, 0.09);
    bell(ctx, out, at + 0.88, 1568, 0.22, 0.2);
  });
}
