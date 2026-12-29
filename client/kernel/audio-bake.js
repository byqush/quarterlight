// Renders a sound definition once, away from the main thread, into a few ready buffers: playing it then costs next to nothing.
// It also brings every sound to the same loudness, so `volume` in a definition means the same thing for all of them.
import { rng, hash } from '../../shared/rng.js';

const LEAD = 0.5;                   // loops are recorded after their filters have settled
const SEAM = 0.4;                   // seconds of crossfade that hide the joint of a loop
const WINDOW = 0.1;
const SHOT_LEVEL = 0.2, LOOP_LEVEL = 0.1, PEAK = 0.9;

/** Waits until the page has nothing better to do, at most `most` milliseconds. */
export const freeMoment = most => new Promise(go => { if (globalThis.requestIdleCallback) requestIdleCallback(go, { timeout: most }); else setTimeout(go, 16); });

/** Two biquads after ITU-R BS.1770: how loud the ear finds each frequency, for any sample rate. The formulas are those of libebur128 by Jan Kokemüller, MIT, see docs/CREDITS.md. */
export function weighting(rate) {
  const shelf = (() => {
    const K = Math.tan(Math.PI * 1681.97 / rate), Q = 0.7072, Vh = 10 ** (3.99984 / 20), Vb = Vh ** 0.49967, a0 = 1 + K / Q + K * K;
    return [(Vh + Vb * K / Q + K * K) / a0, 2 * (K * K - Vh) / a0, (Vh - Vb * K / Q + K * K) / a0, 2 * (K * K - 1) / a0, (1 - K / Q + K * K) / a0];
  })();
  const pass = (() => {
    const K = Math.tan(Math.PI * 38.1355 / rate), Q = 0.50033, a0 = 1 + K / Q + K * K;
    return [1, -2, 1, 2 * (K * K - 1) / a0, (1 - K / Q + K * K) / a0];
  })();
  return [shelf, pass];
}

/** Loudest `window` seconds and overall level of the weighted signal, and its peak, all linear. */
export function measure(channels, rate, window = WINDOW) {
  const [s, p] = weighting(rate), n = channels[0].length, size = Math.max(1, Math.floor(rate * window));
  const blocks = new Float64Array(Math.ceil(n / size));
  let peak = 0;
  for (const d of channels) {
    let a1 = 0, a2 = 0, b1 = 0, b2 = 0;
    for (let i = 0; i < n; i++) {
      const x = d[i], y = s[0] * x + a1;
      a1 = s[1] * x - s[3] * y + a2; a2 = s[2] * x - s[4] * y;
      const z = p[0] * y + b1;
      b1 = p[1] * y - p[3] * z + b2; b2 = p[2] * y - p[4] * z;
      blocks[(i / size) | 0] += z * z;
      const m = x < 0 ? -x : x;
      if (m > peak) peak = m;
    }
  }
  let top = 0, sum = 0;
  for (const b of blocks) { if (b > top) top = b; sum += b; }
  return { loud: Math.sqrt(top / size / channels.length), mean: Math.sqrt(sum / n / channels.length), peak };
}

function scale(channels, g) { for (const d of channels) for (let i = 0; i < d.length; i++) d[i] *= g; }

/** Length without the silent tail. */
function trimmed(channels, floor) {
  let n = 0;
  for (const d of channels) { let i = d.length - 1; while (i > n && Math.abs(d[i]) < floor) i--; n = Math.max(n, i); }
  return n + 1;
}

function cut(ctx, src, from, length) {
  const out = ctx.createBuffer(src.numberOfChannels, length, src.sampleRate);
  for (let c = 0; c < src.numberOfChannels; c++) out.copyToChannel(src.getChannelData(c).subarray(from, from + length), c);
  return out;
}
const channelsOf = b => Array.from({ length: b.numberOfChannels }, (_, c) => b.getChannelData(c));

function finishShot(ctx, whole, from, length) {
  const buf = cut(ctx, whole, from, length), ch = channelsOf(buf), m = measure(ch, buf.sampleRate);
  if (m.peak === 0) throw new Error('is silent');
  const g = Math.min(SHOT_LEVEL / m.loud, PEAK / m.peak);
  scale(ch, g);
  const used = trimmed(ch, 0.0003), fade = Math.min(used >> 1, Math.floor(buf.sampleRate * 0.006));
  for (const d of ch) for (let i = 0; i < fade; i++) d[used - 1 - i] *= i / fade;
  return used < length * 0.9 ? cut(ctx, buf, 0, used) : buf;
}

/** The end is folded over the beginning. Tones that fit the loop exactly need a linear fold, noise an equal-power one. */
function finishLoop(ctx, whole, def) {
  const rate = whole.sampleRate, from = Math.floor(LEAD * rate), n = Math.floor(def.seconds * rate), fold = Math.floor(SEAM * rate);
  const buf = cut(ctx, whole, from, n), ch = channelsOf(buf);
  ch.forEach((d, c) => {
    const tail = whole.getChannelData(c);
    for (let i = 0; i < fold; i++) {
      const t = i / fold, up = def.tonal ? t : Math.sin(t * Math.PI / 2), down = def.tonal ? 1 - t : Math.cos(t * Math.PI / 2);
      d[i] = d[i] * up + tail[from + n + i] * down;
    }
  });
  const m = measure(ch, rate);
  if (m.peak === 0) throw new Error('is silent');
  scale(ch, Math.min(LOOP_LEVEL / m.mean, PEAK / m.peak));
  return buf;
}

/**
 * def.seconds is required. def.variants (default 1) different takes; def.loop makes one seamless loop; def.stereo keeps two channels;
 * def.hz is the sample rate, lower for long beds without treble. Resolves to a list of AudioBuffers.
 * rest() is awaited between two takes: a sound that nobody has asked for yet is made in portions. Left out, it is made as fast as possible.
 */
export async function bake(ctx, def, rest = null) {
  const rate = Math.min(def.hz ?? ctx.sampleRate, ctx.sampleRate), takes = def.loop ? 1 : def.variants ?? 1;
  const slot = Math.ceil((def.loop ? LEAD + def.seconds + SEAM : def.seconds) * rate);
  const off = new OfflineAudioContext(def.stereo ? 2 : 1, slot * takes, rate);
  for (let i = 0; i < takes; i++) {
    if (i && rest) await rest();
    const at = i * slot / rate, gate = off.createGain();
    if (takes > 1) {                // a take must not ring into the next one
      gate.gain.setValueAtTime(1, Math.max(0, at + def.seconds - 0.006));
      gate.gain.linearRampToValueAtTime(0, at + def.seconds - 0.0005);
    }
    gate.connect(off.destination);
    def.make(off, gate, at, { variant: i, rnd: rng(hash(def.id, i)), rate: 1, volume: 1 });
  }
  const whole = await off.startRendering();
  if (def.loop) return [finishLoop(ctx, whole, def)];
  return Array.from({ length: takes }, (_, i) => finishShot(ctx, whole, i * slot, slot));
}
