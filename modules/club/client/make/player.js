// Keeps everything that plays by itself in time: sequencers through their speakers, the suitcase band, the thump behind the door of the Float.
//
// Nobody sends a beat. Every step belongs to a moment on the server clock, and a sound is handed to the sound card up to 300 ms before that moment
// (app.audio.play with `when`), so that everybody hears it together. Only what is near enough to be heard is worked out at all.
import { CHANNEL_COLOR, ROWS, STEPS, WIRELESS, lit, rowOf, stepAt } from '../../shared/defs/make.js';
import { EPOCH } from '../../shared/beat.js';

const PUMP_MS = 80;
const AHEAD_MS = 300, AHEAD_HIDDEN_MS = 1800;      // a window in the background is only woken about once a second
const SORT_MS = 220;                               // how often it is decided anew who sounds and through what
const BAND = 4;                                    // machines that sound at the same time, the nearest ones
const VOICES = 20;                                 // notes that ring at the same time; the kernel has 36 voices for everything
const OWN_REACH = 26;                              // metres a sequencer without a speaker carries
const SPEAKER_REACH = 46;
const PAIR = 0.55;                                 // a second speaker joins in when it is at least this loud at the ear, compared with the nearest
const LOWER = 24;                                  // metres from which the music of the world steps back
const LOWER_EVERY_MS = 400;

/** Counts through steps of equal length and calls play(step, when) once for each of them, a little ahead of time. */
export class Runner {
  constructor() { this.next = null; this.key = ''; }
  run(now, ahead, stepMs, origin, key, play) {
    const first = Math.ceil((now + 4 - origin) / stepMs), last = Math.floor((now + ahead - origin) / stepMs);
    if (this.key !== key || this.next === null || this.next < first || this.next > last + 2 + AHEAD_HIDDEN_MS / stepMs) { this.key = key; this.next = first; }      // another tempo, a pause or a clock that jumped
    for (; this.next <= last; this.next++) play(this.next, origin + this.next * stepMs);
  }
}

const loudAt = (d, reach) => (d >= reach ? 0 : (d > 4 ? 4 / (4 + 0.8 * (d - 4)) : 1) * (1 - (d / reach) ** 2));

export function createPlayer(club, sounds) {
  const { app } = club, sequencers = new Map(), speakers = new Map(), others = new Set(), ringing = [];
  let timer = 0, sorted = -1e9, lowered = -1e9, band = [], present = 0;

  const ahead = () => (document.hidden ? AHEAD_HIDDEN_MS : AHEAD_MS);

  // ── voices ──────────────────────────────────────────────────────────────
  /** One note at a server time. Returns false when too much is ringing already. weight 1: may use the last free voices. */
  function note(instrument, what, when, at, volume, weight = 1) {
    for (let i = ringing.length - 1; i >= 0; i--) if (ringing[i] < present) { ringing[i] = ringing[ringing.length - 1]; ringing.pop(); }
    if (ringing.length >= VOICES * weight) return false;
    const v = sounds.voice(instrument, what);
    app.audio.play(v.id, { when, at, volume, rate: v.rate });
    ringing.push(when + v.seconds * 700);              // the last third is so quiet that nobody misses it
    return true;
  }

  // ── who plays what ──────────────────────────────────────────────────────
  /** What the steps of a sequencer play: a list of rows for each column, and the notes of the rows. */
  function read(rec) {
    const { rows, instrument } = rec.prop.data;
    rec.columns = Array.from({ length: STEPS }, (_, step) => { const out = []; for (let row = 0; row < ROWS; row++) if (lit(rows, row, step)) out.push(row); return out; });
    rec.notes = Array.from({ length: ROWS }, (_, row) => rowOf(instrument, row));
    rec.empty = rec.columns.every(c => !c.length);
    sorted = -1e9;
  }
  /** Every speaker finds the nearest running sequencer of its channel; every sequencer with none sounds by itself. */
  function sort(now) {
    if (now - sorted < SORT_MS) return;
    sorted = now;
    const { x, y, z } = app.player, ear = y + 1.5;
    for (const s of sequencers.values()) { s.outs.length = 0; s.wired = false; s.loud = 0; }
    for (const b of speakers.values()) {
      const p = b.prop;
      let best = null, near = WIRELESS * WIRELESS;
      for (const s of sequencers.values()) {
        const q = s.prop;
        if (!q.data.on || q.data.channel !== p.data.channel) continue;
        const d = (q.x - p.x) ** 2 + (q.y - p.y) ** 2 + (q.z - p.z) ** 2;
        if (d < near || (d === near && best && q.id < best.prop.id)) { near = d; best = s; }
      }
      b.source = best;
      if (!best) continue;
      best.wired = true;
      const h = 1.1 * p.scale, volume = 0.2 + p.data.volume * 0.115, loud = loudAt(Math.hypot(p.x - x, p.y + h - ear, p.z - z), SPEAKER_REACH) * volume;
      if (loud > 0.012) best.outs.push({ at: [p.x, p.y + h, p.z], volume, loud });
    }
    band.length = 0;
    for (const s of sequencers.values()) {
      const p = s.prop;
      if (!p.data.on || s.empty) continue;
      if (!s.wired) {
        const d = Math.hypot(p.x - x, p.y + p.scale - ear, p.z - z), loud = loudAt(d, OWN_REACH);
        if (loud > 0.012) s.outs.push({ at: [p.x, p.y + p.scale, p.z], volume: 0.62 * (1 - (d / OWN_REACH) ** 2), loud: loud * 0.62 });
      }
      if (!s.outs.length) continue;
      s.outs.sort((a, b) => b.loud - a.loud);
      s.loud = s.outs[0].loud;
      while (s.outs.length > 1 && (s.outs.length > 4 || s.outs.at(-1).loud < s.loud * PAIR)) s.outs.pop();
      band.push(s);
    }
    band.sort((a, b) => b.loud - a.loud);
    if (band.length > BAND) band.length = BAND;
  }

  // ── the pump ────────────────────────────────────────────────────────────
  function step(s, place, n, when) {
    const rows = s.columns[((n % STEPS) + STEPS) % STEPS];
    if (!rows.length) return;
    const chord = 1 / Math.sqrt(rows.length);
    for (let i = 0; i < rows.length; i++) {
      const out = s.outs[rows[i] % s.outs.length];      // several speakers share the rows between them: wide, and not one voice more
      note(s.prop.data.instrument, s.notes[rows[i]], when, out.at, out.volume * chord, place === 0 ? 1 : 0.7);
    }
  }
  function pump() {
    if (!app.voxels.ready) return;
    const now = club.now(), far = ahead();
    present = now;
    sort(now);                                           // who plays what is seen as well, and that needs no sound card
    if (!app.audio.ready) return;
    for (let i = 0; i < band.length; i++) {
      const s = band[i], { bpm } = s.prop.data;
      s.runner.run(now, far, 15000 / bpm, EPOCH, `${bpm}`, (n, when) => step(s, i, n, when));
    }
    for (const fn of others) try { fn(now, far); } catch (err) { others.delete(fn); app.log.error('A machine stopped playing', err); }
    if (band.length && band[0].loud > loudAt(LOWER, SPEAKER_REACH)) lower(now);
  }
  /** The music of the world steps back while something else plays close by. */
  function lower(now) {
    if (now - lowered < LOWER_EVERY_MS && now >= lowered) return;
    lowered = now;
    club.music.duck(LOWER_EVERY_MS * 2.2);
  }
  function awake() {
    const wanted = sequencers.size > 0 || others.size > 0;
    if (wanted && !timer) timer = setInterval(pump, PUMP_MS);
    if (!wanted && timer) { clearInterval(timer); timer = 0; }
  }

  // ── what the models show ────────────────────────────────────────────────
  /** How hard the cone of a speaker is pushed right now, 0..1. */
  function push(b, now) {
    const s = b.source;
    if (!s || !s.prop.data.on || s.empty || sequencers.get(s.prop.id) !== s) return 0;
    const at = stepAt(now, s.prop.data.bpm), n = Math.floor(at), rows = s.columns[((n % STEPS) + STEPS) % STEPS];
    if (!rows.length) return 0;
    const low = s.prop.data.instrument === 'bass' || (s.prop.data.instrument === 'drums' && rows[0] === 0);
    return (low ? 1 : 0.45 + 0.08 * Math.min(4, rows.length)) * Math.exp(-(at - n) * 15000 / s.prop.data.bpm / 70);
  }

  return {
    sequencers, speakers, note, push, lower, ahead, color: channel => CHANNEL_COLOR[channel] ?? CHANNEL_COLOR.ember,
    addSequencer(prop) { const rec = { prop, columns: [], notes: [], empty: true, outs: [], wired: false, loud: 0, runner: new Runner() }; read(rec); sequencers.set(prop.id, rec); awake(); return rec; },
    changed(prop) { const rec = sequencers.get(prop.id); if (rec) { rec.prop = prop; read(rec); } sorted = -1e9; },
    removeSequencer(id) { sequencers.delete(id); sorted = -1e9; awake(); },
    addSpeaker(prop) { const rec = { prop, source: null }; speakers.set(prop.id, rec); sorted = -1e9; return rec; },
    resort() { sorted = -1e9; },
    notesOf: data => Array.from({ length: ROWS }, (_, row) => rowOf(data.instrument, row)),
    removeSpeaker(id) { speakers.delete(id); sorted = -1e9; },
    /** fn(now, ahead) is called with every turn of the pump until the returned function is. */
    also(fn) { others.add(fn); awake(); return () => { others.delete(fn); awake(); }; },
    get playing() { return band.map(s => s.prop.id); },
    get voices() { return ringing.length; },
  };
}
