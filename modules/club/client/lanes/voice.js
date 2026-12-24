// The sound of the tune one plays on the lanes. Played live, because a held note ends when the finger lets go.

export const NOTE = 'club:lanes-note', DULL = 'club:lanes-dull';

/**
 * osc: [wave, detune in cents, level, octaves up]. fm: [ratio, depth, decay s] bends the first one: tines and bells. cut: lowpass [base Hz, extra Hz at the start, s to fall].
 * a d s r: attack, decay, sustain level, release. echo: level of the one repeat, three sixteenths later. gain brings the four to the same loudness.
 */
const VOICES = {
  tine: { osc: [['sine', 0, 0.62, 0], ['sine', 4, 0.12, 1]], fm: [2, 0.85, 0.5], a: 0.003, d: 1.3, s: 0.26, r: 0.22, echo: 0.2, gain: 0.5 },
  felt: { osc: [['triangle', 0, 0.6, 0], ['sine', 5, 0.3, 1], ['triangle', -7, 0.25, 0]], cut: [1100, 2200, 0.14], a: 0.004, d: 1.5, s: 0.22, r: 0.3, echo: 0.24, gain: 0.48 },
  reed: { osc: [['sawtooth', -6, 0.3, 0], ['square', 5, 0.17, 0], ['sine', 0, 0.3, -1]], cut: [1500, 2600, 0.12], a: 0.006, d: 0.4, s: 0.6, r: 0.1, echo: 0.2, gain: 0.62 },
  bell: { osc: [['sine', 0, 0.55, 0], ['triangle', 3, 0.16, 0]], fm: [3.01, 0.55, 0.35], a: 0.003, d: 1.1, s: 0.2, r: 0.3, echo: 0.22, gain: 0.52 },
};
const hz = midi => 440 * 2 ** ((midi - 69) / 12);

/** One note into `out` at the time `at` of the sound card. Returns { stop(t) }, which lets go of it early. */
function ring(ctx, out, at, v, midi, seconds, loud) {
  const f = hz(midi), amp = ctx.createGain(), g = amp.gain, end = at + seconds, sources = [];
  g.setValueAtTime(0, at);
  g.linearRampToValueAtTime(loud, at + v.a);
  g.setTargetAtTime(loud * v.s, at + v.a, v.d / 3);
  g.setTargetAtTime(0, end, v.r / 3);
  let input = amp;
  if (v.cut) {
    input = ctx.createBiquadFilter();
    input.type = 'lowpass'; input.Q.value = 0.9;
    input.frequency.setValueAtTime(v.cut[0] + f * 0.8 + v.cut[1] * loud, at);
    input.frequency.setTargetAtTime(v.cut[0] + f * 0.8, at + 0.01, v.cut[2]);
    input.connect(amp);
  }
  amp.connect(out);
  v.osc.forEach(([type, detune, level, up], i) => {
    const osc = ctx.createOscillator(), mix = ctx.createGain();
    osc.type = type; osc.detune.value = detune; osc.frequency.value = f * 2 ** up; mix.gain.value = level;
    osc.connect(mix).connect(input);
    if (i === 0 && v.fm) {
      const m = ctx.createOscillator(), depth = ctx.createGain(), [ratio, much, fall] = v.fm;
      m.frequency.value = f * ratio;
      depth.gain.setValueAtTime(f * ratio * much * loud, at);
      depth.gain.setTargetAtTime(0, at, fall / 3);
      m.connect(depth).connect(osc.frequency);
      sources.push(m);
    }
    sources.push(osc);
  });
  for (const s of sources) { s.start(at); s.stop(end + v.r * 2.5); }
  sources.at(-1).onended = () => amp.disconnect();
  return {
    stop(t) {
      if (t >= end) return;
      g.cancelScheduledValues(t);
      g.setTargetAtTime(0, Math.max(t, at), v.r / 4);
      for (const s of sources) s.stop(Math.max(t, at) + v.r * 1.6);
    },
  };
}

export function defineVoices(app) {
  // opts of play: { voice, note (MIDI), seconds, step (s of a sixteenth), when, volume, got(handle) }
  app.audio.define(NOTE, {
    bus: 'music', volume: 1, priority: 1,
    make(ctx, out, at, { voice = 'tine', note = 72, seconds = 0.5, step = 0.15, volume = 0.8, got }) {
      const v = VOICES[voice], loud = v.gain * (0.55 + 0.45 * volume);
      const notes = [ring(ctx, out, at, v, note, seconds, loud), ring(ctx, out, at + step * 3, v, note, Math.min(seconds, 0.22), loud * v.echo)];
      const handle = { stop(t = ctx.currentTime) { for (const n of notes) n.stop(t); } };
      got?.(handle);
      return handle;
    },
  });
  // A finger on an empty lane: felt on wood.
  app.audio.define(DULL, {
    bus: 'sfx', volume: 0.5, seconds: 0.09,
    make(ctx, out, at) {
      const osc = ctx.createOscillator(), g = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(190, at); osc.frequency.exponentialRampToValueAtTime(90, at + 0.05);
      g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(0.5, at + 0.002); g.gain.exponentialRampToValueAtTime(0.0005, at + 0.075); g.gain.linearRampToValueAtTime(0, at + 0.08);
      osc.connect(g).connect(out);
      osc.start(at); osc.stop(at + 0.085);
    },
  });
}

/**
 * Sounds one note of a chart with everything that hangs on it. at: server ms at which its beat falls. Returns stop(), which cuts off what is still to come.
 * volume: 0..1 on top of the note's own.
 */
export function sound(app, song, note, at, volume = 1) {
  const handles = [], sec = song.beatMs / 1000, now = app.net.now();
  for (const [after, len, midi, loud] of note.tune) {
    const when = at + after * song.beatMs;
    if (when + len * song.beatMs < now) continue;
    app.audio.play(NOTE, { voice: song.voice, note: midi, seconds: Math.max(0.12, len * sec * 0.92), step: sec / 4, volume: loud * volume, when: when > now ? when : undefined, got: h => handles.push(h) });
  }
  return () => { for (const h of handles) h.stop(); };
}
