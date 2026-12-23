// Playing sounds: one-shots with a voice limit, loops that sleep while nobody can hear them, and where they are in space.
import { rng } from '../../shared/rng.js';
import { ORDER } from '../../shared/constants.js';
import { bake } from './audio-bake.js';

const MAX_SHOTS = 36, MAX_LOOPS = 14;
const LIVE_SECONDS = 1.5;           // how long a sound of unknown length counts as a voice
const LATE_MS = 300;                // a sound that was not ready within this time is no longer worth playing
const TWIN_MS = 18;                 // the same sound twice within this time is one sound
const FAINT = 0.004;
const idle = () => new Promise(go => (globalThis.requestIdleCallback ? requestIdleCallback(go, { timeout: 250 }) : setTimeout(go, 16)));

/** `lanes` are the bus inputs by name; `onDuck({ to, ms })` lowers the music for a big moment. */
export function createVoices(app, sounds, onDuck) {
  let ctx = null, lanes = null, frame = 0, seed = 1;
  const bank = new Map();           // id -> { takes, wait, last, lastTake }
  const shots = [], loops = [], unknown = new Set(), hearers = new Set();

  // ── the ear ─────────────────────────────────────────────────────────────
  const ear = { x: 0, y: 0, z: 0, rx: 1, rz: 0, ry: 0, bx: 0, by: 0, bz: 1 };
  const spot = { gain: 1, pan: 0, cut: 20000 };
  function listen() {
    const m = app.engine.camera.matrixWorld.elements;
    ear.rx = m[0]; ear.ry = m[1]; ear.rz = m[2];
    ear.bx = m[8]; ear.by = m[9]; ear.bz = m[10];
    ear.x = m[12]; ear.y = m[13]; ear.z = m[14];
  }
  /** Fills `spot`: inverse distance that reaches zero at `far`, side by angle, and air that swallows the highs. */
  function locate(def, x, y, z) {
    const near = def.near ?? 3, far = def.far ?? 48, dx = x - ear.x, dy = y - ear.y, dz = z - ear.z, d = Math.sqrt(dx * dx + dy * dy + dz * dz);
    if (d >= far) { spot.gain = 0; return spot; }
    const edge = 1 - (d / far) ** 2, away = d > 0.01 ? 1 / d : 0;
    const behind = Math.max(0, (dx * ear.bx + dy * ear.by + dz * ear.bz) * away);
    spot.gain = (d > near ? near / (near + 0.8 * (d - near)) : 1) * edge;
    spot.pan = (dx * ear.rx + dy * ear.ry + dz * ear.rz) * away * Math.min(1, d / 2) * 0.85;
    spot.cut = Math.max(900, 20000 * Math.exp(-d / 26) * (1 - 0.45 * behind));
    return spot;
  }

  // ── rendering ───────────────────────────────────────────────────────────
  function entry(id) {
    let e = bank.get(id);
    if (!e) bank.set(id, e = { takes: null, wait: null, last: -1e9, lastTake: 0 });
    return e;
  }
  /** Renders a sound if that has not happened yet; resolves when it can be played. */
  function prepare(def) {
    const e = entry(def.id);
    if (e.takes || !def.seconds) return Promise.resolve(e);
    e.wait ??= bake(ctx, def).then(takes => { e.takes = takes; return e; }, err => {
      e.takes = [];                 // silent from now on, reported once
      app.log.error(`sound "${def.id}" of ${def.module} could not be made`, err);
      return e;
    });
    return e.wait;
  }
  /** Everything but the ambience is made in the background after the first gesture, one sound per idle moment. */
  async function warmUp() {
    for (const def of sounds.all()) {
      if (!def.seconds || def.bus === 'ambience') continue;
      await idle();
      await prepare(def);
    }
  }
  function find(id) {
    const def = sounds.get(id);
    if (!def && !unknown.has(id)) { unknown.add(id); app.log.warn(`unknown sound "${id}"`); }
    return def;
  }

  // ── one voice ───────────────────────────────────────────────────────────
  /** source -> (air filter -> panner)? -> gain -> bus */
  function chain(def, placed, lane = def.bus) {
    const gain = ctx.createGain();
    gain.connect(lanes[lane] ?? lanes.sfx);
    if (!placed) return { gain, input: gain, pan: null, air: null };
    const pan = ctx.createStereoPanner(), air = ctx.createBiquadFilter();
    air.type = 'lowpass'; air.Q.value = 0.5;
    air.connect(pan).connect(gain);
    return { gain, input: air, pan, air };
  }
  function live(def, input, at, opts) {
    try { return def.make(ctx, input, at, { ...opts, rnd: rng(seed++) }) ?? null; }
    catch (err) { entry(def.id).broken = true; app.log.error(`sound "${def.id}" of ${def.module} failed`, err); return null; }
  }
  function drop(v, when = 0.02) {
    const t = ctx.currentTime;
    v.gain.gain.cancelScheduledValues(t);
    v.gain.gain.setTargetAtTime(0, t, when / 4);
    try { (v.src ?? v.live)?.stop(t + when * 1.6); } catch { /* it has already ended */ }
    const { gain } = v;
    setTimeout(() => gain.disconnect(), when * 1600 + 400);
  }

  function room(score) {
    const t = ctx.currentTime;
    let weakest = null;
    for (let i = shots.length - 1; i >= 0; i--) {
      const v = shots[i];
      if (v.release <= t) { v.gain.disconnect(); shots[i] = shots[shots.length - 1]; shots.pop(); continue; }
      if (v.end <= t) v.score = -1;           // probably only a tail is left: the first to go
      if (!weakest || v.score < weakest.score) weakest = v;
    }
    if (shots.length < MAX_SHOTS) return true;
    if (!weakest || weakest.score >= score) return false;
    drop(weakest);
    shots.splice(shots.indexOf(weakest), 1);
    return true;
  }

  function start(def, e, o, volume, rate) {
    let gain = volume, placed = false;
    if (o.at) {
      listen();
      const p = locate(def, o.at[0], o.at[1], o.at[2]);
      gain *= p.gain;
      placed = true;
    }
    if (gain < FAINT || !room(gain + (def.priority ?? 0) * 2)) return;
    const t = ctx.currentTime, v = chain(def, placed, o.lane);
    v.score = gain + (def.priority ?? 0) * 2;
    if (placed) { v.pan.pan.value = spot.pan; v.air.frequency.value = spot.cut; }
    v.gain.gain.value = gain;
    if (def.seconds) {
      const n = e.takes.length, take = n > 1 ? (e.lastTake + 1 + Math.floor(Math.random() * (n - 1))) % n : 0;
      e.lastTake = take;
      v.src = ctx.createBufferSource();
      v.src.buffer = e.takes[take];
      v.src.playbackRate.value = rate * (1 + (Math.random() * 2 - 1) * (def.jitter ?? 0));
      v.src.connect(v.input);
      const length = v.src.buffer.duration / v.src.playbackRate.value;
      if (def.loop) {               // one pass of a loop starts and ends somewhere in its middle: hide both cuts
        v.gain.gain.setValueAtTime(0, t); v.gain.gain.linearRampToValueAtTime(gain, t + 0.03);
        v.gain.gain.setValueAtTime(gain, t + length - 0.08); v.gain.gain.linearRampToValueAtTime(0, t + length);
      }
      v.src.start(t);
      v.end = v.release = t + length;
    } else {
      v.live = live(def, v.input, t, { ...o, rate, volume });
      v.end = t + LIVE_SECONDS; v.release = t + 12;
    }
    shots.push(v);
    if (def.duck && gain > 0.2) onDuck(def.duck);
  }

  /** Whoever wants to know what is asked for, for example to write it down for people who cannot hear it. */
  function tell(id, o, loop) { for (const fn of hearers) try { fn(id, o, loop); } catch (err) { app.log.error('somebody who listens to the sounds failed', err); } }

  function play(id, o = {}) {
    const def = find(id);
    if (!def) return;
    if (hearers.size) tell(id, o, null);
    if (!ctx) return;
    const e = entry(id), now = performance.now();
    if (now - e.last < TWIN_MS || e.broken) return;
    e.last = now;
    const volume = (def.volume ?? 1) * (o.volume ?? 1), rate = o.rate ?? 1;
    if (e.takes?.length || !def.seconds) start(def, e, o, volume, rate);
    else if (!e.takes) {
      const later = { ...o, at: o.at && [...o.at] };             // callers reuse their options
      prepare(def).then(() => { if (e.takes.length && performance.now() - now < LATE_MS) start(def, e, later, volume, rate); });
    }
  }

  // ── loops ───────────────────────────────────────────────────────────────
  class Loop {
    constructor(def, o) {
      this.def = def; this.volume = o.volume ?? 1; this.rate = o.rate ?? 1; this.placed = !!o.at; this.x = this.y = this.z = 0;
      if (o.at) [this.x, this.y, this.z] = o.at;
      this.score = 0; this.level = 0; this.voice = null; this.over = false;
    }
    /** Where it sounds from, null when it is everywhere. */
    get at() { return this.placed ? [this.x, this.y, this.z] : null; }
    set(o) {
      if (o.at) { this.placed = true; this.x = o.at[0]; this.y = o.at[1]; this.z = o.at[2]; }
      if (o.volume !== undefined) this.volume = o.volume;
      if (o.rate !== undefined && o.rate !== this.rate) {
        this.rate = o.rate;
        const v = this.voice;
        if (v?.src) v.src.playbackRate.setTargetAtTime(this.rate, ctx.currentTime, 0.04); else v?.live?.set?.({ rate: this.rate });
      }
    }
    stop(ms = 250) {
      if (this.over) return;
      this.over = true;
      if (this.voice) { drop(this.voice, ms / 1000); this.voice = null; }
      const i = loops.indexOf(this);
      if (i >= 0) loops.splice(i, 1);
    }
    weigh() {
      this.level = (this.def.volume ?? 1) * this.volume;
      if (this.placed) this.level *= locate(this.def, this.x, this.y, this.z).gain;
      this.score = this.level < FAINT ? 0 : this.level + (this.def.priority ?? 0) * 2;
    }
    /** Follows the listener, and starts or stops the real voice behind the handle. */
    follow(wanted) {
      const e = entry(this.def.id), t = ctx.currentTime;
      if (!wanted) { if (this.voice) { drop(this.voice, 0.4); this.voice = null; } return; }
      if (e.broken) return;
      if (this.def.seconds && !e.takes) { prepare(this.def); return; }
      if (!this.voice) {
        if (this.def.seconds && !e.takes.length) return;
        const v = this.voice = chain(this.def, this.placed);
        v.gain.gain.value = 0;
        if (this.def.seconds) {
          v.src = ctx.createBufferSource();
          v.src.buffer = e.takes[0]; v.src.loop = true; v.src.playbackRate.value = this.rate;
          v.src.connect(v.input);
          v.src.start(t, Math.random() * v.src.buffer.duration);
        } else v.live = live(this.def, v.input, t, { rate: this.rate, volume: this.volume });
        if (v.pan) { locate(this.def, this.x, this.y, this.z); v.pan.pan.value = spot.pan; v.air.frequency.value = spot.cut; }
      }
      const v = this.voice;
      if (this.placed && !v.pan) { drop(v, 0.2); this.voice = null; return; }     // it has been given a place: rebuilt next time
      v.gain.gain.setTargetAtTime(this.level, t, 0.06);
      if (v.pan) {
        locate(this.def, this.x, this.y, this.z);
        v.pan.pan.setTargetAtTime(spot.pan, t, 0.05); v.air.frequency.setTargetAtTime(spot.cut, t, 0.08);
      }
    }
  }
  const byScore = (a, b) => b.score - a.score;
  function update() {
    if (!ctx || frame++ % 4 || !loops.length) return;
    listen();
    for (let i = 0; i < loops.length; i++) loops[i].weigh();
    if (loops.length > MAX_LOOPS) loops.sort(byScore);
    for (let i = 0; i < loops.length; i++) loops[i].follow(i < MAX_LOOPS && loops[i].score > 0);
  }
  function loop(id, o = {}) {
    const def = find(id);
    if (!def) return { stop() {}, set() {} };
    const l = new Loop(def, o);
    loops.push(l);
    if (hearers.size) tell(id, o, l);
    return l;
  }
  app.engine.onUpdate(update, ORDER.LATE);

  return {
    play, loop, prepare, update,
    onPlay(fn) { hearers.add(fn); return () => hearers.delete(fn); },
    /** Rendered takes of a sound, or null while it is being made. The sequencer plays its drums from here. */
    takes(id) { const def = find(id); if (!def) return null; const e = entry(id); if (!e.takes) prepare(def); return e.takes?.length ? e.takes : null; },
    open(context, inputs) { ctx = context; lanes = inputs; return warmUp(); },
    stats: () => ({ shots: shots.length, loops: loops.length, sounding: loops.filter(l => l.voice).length, ready: [...bank.values()].filter(e => e.takes?.length).length }),
  };
}
