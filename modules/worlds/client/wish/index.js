// W07.1: the world maker, the cabinet it stands in, and the guest book.
import { createMaker } from './maker.js';
import { createBook } from './book.js';
import { setupCabinet } from './cabinet.js';

export function setupWish(app, c) {
  defineSounds(app.audio);
  const maker = createMaker(app, c), { book } = createBook(app, c);
  setupCabinet(app, c, () => maker.open());
  return {
    /** Opens the world maker. opts: { template, seed, name }, all optional. */
    create: opts => maker.open(opts),
    /** Somebody does not want to go to their new world now: where it is, and no more about it. */
    later: maker.later,
    /** Puts the guest book of a world into an element. Returns the clean-up. */
    book,
  };
}

function defineSounds(audio) {
  function hiss(ctx, out, at, { f, to = f, q = 1, gain, a = 0.004, long }) {
    const n = Math.ceil(ctx.sampleRate * (long + 0.02)), buffer = ctx.createBuffer(1, n, ctx.sampleRate), d = buffer.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    const src = ctx.createBufferSource(), band = ctx.createBiquadFilter(), g = ctx.createGain();
    src.buffer = buffer;
    band.type = 'bandpass'; band.Q.value = q;
    band.frequency.setValueAtTime(f, at);
    band.frequency.exponentialRampToValueAtTime(to, at + long);
    g.gain.setValueAtTime(0.0001, at);
    g.gain.linearRampToValueAtTime(gain, at + a);
    g.gain.exponentialRampToValueAtTime(0.0005, at + long);
    src.connect(band).connect(g).connect(out);
    src.start(at); src.stop(at + long + 0.02);
  }
  function tone(ctx, out, at, { f, to = f, gain, a = 0.004, long, type = 'sine' }) {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f, at);
    o.frequency.exponentialRampToValueAtTime(to, at + long);
    g.gain.setValueAtTime(0.0001, at);
    g.gain.linearRampToValueAtTime(gain, at + a);
    g.gain.exponentialRampToValueAtTime(0.0005, at + long);
    o.connect(g).connect(out);
    o.start(at); o.stop(at + long + 0.02);
  }
  // Two dice in a wooden cup.
  audio.define('worlds:wish-dice', { bus: 'ui', volume: 0.4, seconds: 0.5, variants: 3, jitter: 0.05, make(ctx, out, at) {
    for (const t of [0, 0.05, 0.085, 0.15, 0.24, 0.27]) { hiss(ctx, out, at + t, { f: 2300 - t * 2600, q: 5, gain: 0.7 - t * 1.6, long: 0.035 }); tone(ctx, out, at + t, { f: 720 - t * 700, to: 420, gain: 0.3 - t * 0.7, long: 0.045, type: 'triangle' }); }
  } });
  // Something large comes up out of the table: a warm fifth that opens.
  audio.define('worlds:wish-rise', { bus: 'sfx', volume: 0.5, seconds: 2.6, make(ctx, out, at) {
    for (const [f, late, gain] of [[73.4, 0, 0.42], [110, 0.12, 0.3], [146.8, 0.3, 0.22], [220, 0.55, 0.15], [293.7, 0.85, 0.12], [440, 1.15, 0.08]]) tone(ctx, out, at + late, { f, to: f * 1.004, gain, a: 0.5, long: 2.5 - late, type: f < 150 ? 'triangle' : 'sine' });
    hiss(ctx, out, at, { f: 260, to: 1500, q: 0.8, gain: 0.16, a: 1.3, long: 2.4 });
  } });
  // A pen on paper, and a page that is turned.
  audio.define('worlds:book-pen', { bus: 'ui', volume: 0.32, seconds: 0.55, variants: 3, jitter: 0.06, make(ctx, out, at) {
    for (const [t, long, f] of [[0, 0.11, 3300], [0.12, 0.08, 4100], [0.21, 0.16, 3000], [0.4, 0.07, 4400]]) hiss(ctx, out, at + t, { f, to: f * 1.25, q: 2.2, gain: 0.5, a: 0.02, long });
  } });
  audio.define('worlds:book-page', { bus: 'ui', volume: 0.36, seconds: 0.45, variants: 2, jitter: 0.05, make(ctx, out, at) {
    hiss(ctx, out, at, { f: 900, to: 3800, q: 0.9, gain: 0.5, a: 0.09, long: 0.24 });
    hiss(ctx, out, at + 0.23, { f: 1500, to: 600, q: 1.1, gain: 0.42, a: 0.008, long: 0.12 });
  } });
}
