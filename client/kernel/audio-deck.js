// One playing track: its mixer, its room, and the look-ahead sequencer that asks the track for one bar at a time.
// A bar depends only on the track and the bar number, so everybody who plays the same track hears the same notes,
// whenever they joined.
import { rng, hash } from '../../shared/rng.js';
import { roomBuffer } from './audio-kit.js';
import { PATCHES, playNote } from './audio-instruments.js';

const PER_BEAT = 4;                 // steps are sixteenths
const LATE = 0.03;
const CEILING = 0.95, STRAIGHT = 0.55;       // the tape takes everything below STRAIGHT as it is and never lets anything above CEILING through
const byTime = (a, b) => a.ms - b.ms;
const clamp = v => Math.min(1, Math.max(0, v));

let tapeCurve = null;
/** What a loud band does to tape: peaks are rounded off. The input arrives at half its size, so that twice full scale still fits. */
function saturation() {
  if (tapeCurve) return tapeCurve;
  tapeCurve = new Float32Array(4097);
  for (let i = 0; i < tapeCurve.length; i++) {
    const x = (i / 2048 - 1) * 2, a = Math.abs(x), room = CEILING - STRAIGHT;
    tapeCurve[i] = Math.sign(x) * (a < STRAIGHT ? a : STRAIGHT + room * Math.tanh((a - STRAIGHT) / room));
  }
  return tapeCurve;
}

/**
 * What a track's bar(s) function receives.
 *   s.bar bar number since the start    s.cycle how often the form has come round    s.n bar inside the form
 *   s.rnd() chance that differs per bar    s.form() chance that is the same in all bars of one cycle: draw from it in a fixed order
 *   s.heat 0..1 how much is going on right now, 0.5 = as usual. Never let it decide whether s.rnd or s.form is called, or two listeners
 *   hear different bars. Mostly a track needs no line of code for it: see `layers` in audio-tracks.js
 * Steps are sixteenths, 0..15 in a bar of four beats (s.steps of them), fractions allowed. Notes are MIDI numbers.
 */
export class Score {
  constructor(track) { this.track = track; this.steps = (track.beats ?? 4) * PER_BEAT; this.events = []; this.heat = 0.5; }
  open(bar, heat = 0.5) {
    const form = this.track.form ?? 32;
    this.heat = heat;
    this.bar = bar; this.n = bar % form; this.cycle = Math.floor(bar / form);
    this.rnd = rng(hash(this.track.id, 'bar', bar)); this.form = rng(hash(this.track.id, 'cycle', this.cycle));
    this.events = [];
  }
  put(kind, name, step, a, b, c, d) {
    const whole = Math.round(step), swing = whole % 2 && Math.abs(step - whole) < 0.05 ? this.track.swing ?? 0 : 0;
    this.events.push({ kind, name, step: step + swing, a, b, c, d });
  }
  note(strip, step, note, steps = 4, vel = 0.7, pan = 0) { this.put('note', strip, step + this.rnd() * 0.03, note, steps, vel * (0.94 + 0.12 * this.rnd()), pan); }
  /** spread: steps between the notes of a strummed chord. */
  chord(strip, step, notes, steps = this.steps, vel = 0.6, spread = 0) { notes.forEach((n, i) => this.note(strip, step + i * spread, n, steps - i * spread, vel, notes.length > 1 ? (i / (notes.length - 1) - 0.5) * 0.6 : 0)); }
  hit(drum, step, vel = 0.8, rate = 1) { this.put('hit', drum, step, vel * (0.92 + 0.16 * this.rnd()), rate); }
  /** Moves the filter of a strip towards hz, or its level (1 = as mixed), in about that many steps. Call it in every bar. */
  cut(strip, hz, steps = this.steps) { this.put('cut', strip, 0, hz, steps); }
  level(strip, v, steps = this.steps) { this.put('level', strip, 0, v, steps); }
  /** Cuts off everything, echoes and room as well, for so many steps. */
  hush(step, steps) { this.put('hush', '', step, steps); }
  /** 0 before bar a of the form, 1 from bar b on, even in between. */
  rise(a, b) { return Math.min(1, Math.max(0, (this.n - a) / (b - a))); }
  /** A degree of the track's scale as a note; any whole number, 0 = root. */
  degree(d) { const sc = this.track.scale, o = Math.floor(d / sc.length); return this.track.root + sc[d - o * sc.length] + o * 12; }
  /** The closest note that belongs to the chord. */
  snap(note, chord) {
    let best = note, gap = 99;
    for (const c of chord) { const d = ((c - note) % 12 + 18) % 12 - 6; if (Math.abs(d) < gap) { gap = Math.abs(d); best = note + d; } }
    return best;
  }
  /** Sings bar `part` of a motif [[step, steps, degree], ...]; notes on strong beats or long ones lean on the chord. */
  sing(strip, motif, part, chord, vel = 0.7, shift = 0) {
    for (const [at, steps, degree] of motif) {
      if (Math.floor(at / this.steps) !== part) continue;
      const n = this.degree(degree) + shift, step = at % this.steps;
      this.note(strip, step, step % 8 === 0 || steps >= 5 ? this.snap(n, chord) : n, steps, vel * (step % 4 ? 0.88 : 1));
    }
  }
}

export class Deck {
  /** sounds: { takes(id), def(id) } for the drums. */
  constructor(ctx, out, clock, track, startedAt, sounds) {
    Object.assign(this, { ctx, clock, track, startedAt, sounds });
    this.beats = track.beats ?? 4;
    this.barMs = this.beats * 60000 / track.bpm; this.stepMs = 60000 / track.bpm / PER_BEAT;
    this.score = new Score(track); this.queue = []; this.next = null; this.endsAt = Infinity; this.lfos = []; this.dust = null;
    this.heat = 0.5;                                            // may be set at any time, counts from the next bar on
    this.present = new Map(Object.keys(track.layers ?? {}).map(name => [name, { now: null, level: 1 }]));
    this.build(out);
    for (const name of Object.keys(track.drums ?? {})) sounds.takes(this.drumId(name));
  }
  drumId(name) { return this.track.drums[name].id ?? `drum:${name}`; }

  // ── mixer ───────────────────────────────────────────────────────────────
  gain(v, to) { const g = this.ctx.createGain(); g.gain.value = v; if (to) g.connect(to); return g; }
  /** One slow oscillator that moves several parameters: [[param, depth], ...]. With flutter it also trembles eleven times as fast. */
  wobble(hz, targets, flutter = 0) {
    const l = this.ctx.createOscillator();
    if (flutter) { const re = new Float32Array(12), im = new Float32Array(12); im[1] = 1; im[11] = flutter; l.setPeriodicWave(this.ctx.createPeriodicWave(re, im, { disableNormalization: true })); }
    l.frequency.value = hz;
    for (const [param, depth] of targets) l.connect(this.gain(depth, param));
    l.start();
    this.lfos.push(l);
  }
  build(out) {
    const { ctx, track } = this;
    this.out = this.gain(0, out);
    const mix = this.gain(track.volume ?? 1), tape = ctx.createDelay(0.05), wow = track.wow ?? 1, warm = ctx.createWaveShaper();
    tape.delayTime.value = 0.012;                               // a delay whose length drifts: the whole band is on tape
    this.wobble(0.53, [[tape.delayTime, 0.0005 * wow]], 0.045);
    warm.curve = saturation();
    this.gate = this.gain(1);
    mix.connect(this.gate).connect(tape).connect(this.gain(0.5)).connect(warm).connect(this.out);
    this.mix = mix;
    this.pump = this.gain(1, mix);
    this.room = this.gain(1); this.hall(track.room ?? {}, mix);
    const e = track.echo ?? {}, echo = ctx.createDelay(3), back = this.gain(e.feedback ?? 0.35), soft = ctx.createBiquadFilter();
    echo.delayTime.value = (e.steps ?? 3) * this.stepMs / 1000;
    soft.type = 'lowpass'; soft.frequency.value = e.tone ?? 2200; soft.Q.value = -4;
    this.echo = this.gain(1); this.echo.connect(echo); echo.connect(soft); soft.connect(back).connect(echo); soft.connect(mix); soft.connect(this.gain(0.35, this.room));
    this.strips = new Map(); this.drums = new Map();
    for (const [name, d] of Object.entries(track.strips ?? {})) this.strips.set(name, this.strip(d));
    for (const [name, d] of Object.entries(track.drums ?? {})) this.drums.set(name, this.strip(d));
  }
  /**
   * The room: a short dense reflection pattern smears every sound, four crossed delay lines carry it on for as long as wanted.
   * A convolution of the whole tail sounds the same and costs ten times as much.
   */
  hall({ seconds = 2.4, tone = 3000 }, to) {
    const { ctx } = this, early = ctx.createConvolver(), split = ctx.createChannelSplitter(2), join = ctx.createChannelMerger(2), cross = this.gain(-0.5);
    early.buffer = roomBuffer(ctx, 0.3, tone);
    this.room.connect(early).connect(split);
    early.connect(this.gain(0.6, to));
    join.connect(this.gain(0.5, to));
    for (const [i, time] of [0.0497, 0.0613, 0.0743, 0.0891].entries()) {
      const line = ctx.createDelay(0.1), walls = ctx.createBiquadFilter(), keep = this.gain(10 ** (-3 * time / seconds));
      line.delayTime.value = time; walls.type = 'lowpass'; walls.frequency.value = tone * 1.5; walls.Q.value = -4;                 // in decibels: any resonance here would grow for ever
      split.connect(line, i % 2);
      line.connect(walls).connect(keep);
      keep.connect(line); keep.connect(cross); cross.connect(line);
      keep.connect(join, 0, i % 2);
    }
  }
  /** input -> filter? -> chorus? -> level -> pan? -> mix, with sends to room and echo */
  strip(d) {
    const { ctx } = this, level = this.gain(d.level ?? 0.5), input = this.gain(1), s = { input, level: level.gain, base: d.level ?? 0.5, filter: null, patch: typeof d.patch === 'string' ? PATCHES[d.patch] : d.patch };
    let node = input;
    if (d.cut) {
      s.filter = ctx.createBiquadFilter(); s.filter.type = 'lowpass'; s.filter.frequency.value = d.cut; s.filter.Q.value = d.q ?? 0.6; s.filter.frequency.automationRate = 'k-rate';
      node = node.connect(s.filter);
    }
    if (d.chorus) {
      const merge = this.gain(1), swing = [];
      node.connect(this.gain(0.6, merge));
      for (const [ms, side] of [[11, -0.8], [16, 0.8]]) {
        const delay = ctx.createDelay(0.05), pan = ctx.createStereoPanner();
        delay.delayTime.value = ms / 1000; pan.pan.value = side;
        swing.push([delay.delayTime, 0.0022 * d.chorus * Math.sign(side)]);
        node.connect(delay).connect(pan).connect(this.gain(0.55, merge));
      }
      this.wobble(0.37, swing);
      node = merge;
    }
    node.connect(level);
    let tail = level;
    if (d.pan) { tail = ctx.createStereoPanner(); tail.pan.value = d.pan; level.connect(tail); }
    tail.connect(d.pump ? this.pump : this.mix);
    if (d.room) tail.connect(this.gain(d.room, this.room));
    if (d.echo) tail.connect(this.gain(d.echo, this.echo));
    return s;
  }

  // ── sequencer ───────────────────────────────────────────────────────────
  /** Called often. Writes every event that begins before now + ahead. */
  tick(ahead) {
    const now = this.ctx.currentTime, horizon = now + ahead, playing = Math.max(0, Math.floor((this.clock.server(now) - this.startedAt) / this.barMs));
    if (this.next === null || this.next < playing || this.next > playing + 3 + ahead * 1000 / this.barMs) { this.next = playing; this.queue.length = 0; }
    while (this.clock.local(this.startedAt + this.next * this.barMs) < horizon) this.write(this.next++);
    let done = 0;
    for (; done < this.queue.length; done++) {
      const e = this.queue[done], t = this.clock.local(e.ms);
      if (t >= horizon) break;
      this.perform(e, t, now);
    }
    if (done) this.queue.splice(0, done);
    if (this.track.dust && !this.dust) this.startDust();
  }
  write(bar) {
    this.score.open(bar, clamp(this.heat));
    try { this.track.bar(this.score); for (const e of this.score.events) this.check(e); this.arrange(this.score); } catch (err) { this.sounds.failed(this.track, err); this.score.events.length = 0; }
    const start = this.startedAt + bar * this.barMs;
    for (const e of this.score.events) { e.ms = start + e.step * this.stepMs; this.queue.push(e); }
    this.queue.sort(byTime);
  }
  /**
   * What the intensity does to a finished bar. The notes were written without knowing it, so everybody hears the same ones: it only decides
   * which strips play them, how loud, and how open the filters are. Levels travel for a whole bar, so nothing jumps.
   */
  arrange(score) {
    const { heat, events } = score, open = 2 ** ((heat - 0.5) * 2 * (this.track.bright ?? 0.6));
    for (const e of events) if (e.kind === 'cut') e.a *= open;
    for (const [name, [from, to]] of Object.entries(this.track.layers ?? {})) {
      const layer = this.present.get(name), k = clamp((heat - from) / (to - from)), share = k * k * (3 - 2 * k);
      let told = false;
      for (const e of events) if (e.kind === 'level' && e.name === name) { layer.level = e.a; e.a *= share; told = true; }
      if (!told && share !== layer.now) events.push({ kind: 'level', name, step: 0, a: layer.level * share, b: layer.now === null ? 0.1 : score.steps });
      layer.now = share;
      if (share === 0) for (let i = events.length - 1; i >= 0; i--) if (events[i].name === name && events[i].kind !== 'level') events.splice(i, 1);
    }
  }
  check({ kind, name }) {
    if (kind === 'hush') return;
    const strip = this.strips.get(name);
    if (kind === 'hit' ? !this.drums.has(name) : kind === 'note' ? !strip?.patch : !strip && !this.drums.has(name)) throw new Error(`plays "${name}", which is not in its strips or drums`);
    if (kind === 'cut' && !(strip ?? this.drums.get(name)).filter) throw new Error(`"${name}" has no filter: give its strip a cut`);
  }
  perform(e, t, now) {
    const sec = this.stepMs / 1000;
    if (e.kind === 'note') {
      const s = this.strips.get(e.name);
      let dur = e.b * sec;
      if (t < now - LATE) {                                      // joined in the middle of a long note: come in with the rest of it
        dur -= now - t;
        if (s.patch.s < 0.5 || dur < 0.5) return;
      }
      playNote(this.ctx, s.input, s.patch, Math.max(t, now + 0.003), e.a, dur, e.c, e.d);
    } else if (e.kind === 'hit') {
      if (t < now - LATE) return;
      this.hit(e, Math.max(t, now + 0.003));
    } else if (e.kind === 'hush') {
      const g = this.gate.gain, from = Math.max(t, now), end = t + e.a * sec;
      if (end < from + 0.08) return;
      g.setTargetAtTime(0, from, 0.006); g.setValueAtTime(0, from + 0.07);
      g.setTargetAtTime(1, end - 0.005, 0.0015); g.setValueAtTime(1, end + 0.01);
    } else {
      const s = this.strips.get(e.name) ?? this.drums.get(e.name), at = Math.max(t, now), tau = Math.max(0.01, e.b * sec / 3);
      if (e.kind === 'level') s.level.setTargetAtTime(s.base * e.a, at, tau); else s.filter.frequency.setTargetAtTime(e.a, at, tau);
    }
  }
  hit(e, t) {
    const id = this.drumId(e.name), takes = this.sounds.takes(id);
    if (!takes) return;
    const src = this.ctx.createBufferSource(), g = this.ctx.createGain();
    src.buffer = takes[Math.floor(e.ms / this.stepMs) % takes.length];
    src.playbackRate.value = e.b;
    g.gain.value = e.a * (this.sounds.def(id).volume ?? 1);
    src.connect(g).connect(this.drums.get(e.name).input);
    src.onended = () => g.disconnect();
    src.start(t);
    const { pump } = this.track;
    if (pump && e.name === (pump.on ?? 'kick')) {
      this.pump.gain.setTargetAtTime(1 - pump.depth, t, 0.008);
      this.pump.gain.setTargetAtTime(1, t + 0.07, this.stepMs * 1.1 / 1000);
    }
  }
  startDust() {
    const takes = this.sounds.takes('drum:crackle');
    if (!takes) return;
    this.dust = this.ctx.createBufferSource();
    this.dust.buffer = takes[0]; this.dust.loop = true;
    this.dust.connect(this.gain(this.track.dust, this.mix));
    this.dust.start();
  }

  /** Fades towards a level; `end` means the deck is finished afterwards. */
  fade(to, ms, end = false) {
    const t = this.ctx.currentTime;
    this.out.gain.cancelScheduledValues(t);
    this.out.gain.setTargetAtTime(to, t, Math.max(0.01, ms / 3500));
    this.endsAt = end ? t + ms / 1000 * 1.5 + 0.05 : Infinity;
  }
  dispose() {
    this.out.disconnect();
    for (const l of this.lfos) l.stop();
    this.dust?.stop();
    this.queue.length = 0;
  }
}
