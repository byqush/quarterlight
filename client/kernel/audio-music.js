// The music player: which track plays, crossfades, ducking, and one clock for sound and server so that everybody shares the beat.
import { Deck } from './audio-deck.js';

const TICK_MS = 80;
const AHEAD = 0.35, AHEAD_HIDDEN = 1.8;       // a hidden page is only woken about once a second
const FADE = 2500;
const USUAL = 0.5;                            // the intensity a track was mixed at
const DUCKED = 0.32;
const EPOCH = Date.UTC(2026, 0, 1);           // tracks without startedAt all count from here: the same beat for everyone
const IDLE = { bpm: 90, beats: 4 };

/** Relates the sound card's clock to the server's. Small drift is followed gently, a jump at once. */
export class SoundClock {
  constructor(now) { this.now = now; this.offset = null; this.ctx = null; this.latency = 0; }
  open(ctx) { this.ctx = ctx; this.offset = null; }
  sync() {
    this.latency = this.ctx.outputLatency || this.ctx.baseLatency || 0;
    const raw = this.ctx.currentTime - this.latency - this.now() / 1000;
    if (this.offset === null || Math.abs(raw - this.offset) > 0.12) this.offset = raw; else this.offset += (raw - this.offset) * 0.04;
  }
  /** Sound-card time at which something must start to be heard at this server time. */
  local(ms) { return ms / 1000 + this.offset; }
  server(t) { return (t - this.offset) * 1000; }
  /** Server time of what is leaving the loudspeaker right now. */
  heard() { return this.ctx?.state === 'running' && this.offset !== null ? this.server(this.ctx.currentTime - this.latency) : this.now(); }
}

/** sounds: { takes(id), def(id) }; the returned `api` is app.audio.music. */
export function createMusic(app, sounds) {
  const clock = new SoundClock(() => app.net?.now?.() ?? Date.now());
  const pulse = { bpm: 90, beat: 0, phase: 0, bar: 0 }, state = { id: '', world: '', own: false, heat: USUAL };
  let ctx = null, duck = null, timer = 0, deck = null, leaving = [], audible = true, heat = USUAL, lowUntil = 0;
  let base = null, asked = null, wanted = null;     // the world's own track, what a module asked for, what plays: { id, startedAt }
  const missing = new Set();

  const players = {
    takes: sounds.takes, def: sounds.def,
    failed(track, err) { if (!missing.has(track.id)) { missing.add(track.id); app.log.error(`track "${track.id}" of ${track.module} failed`, err); } },
  };
  const find = id => {
    const t = id ? app.reg.tracks.get(id) : null;
    if (id && !t && !missing.has(id)) { missing.add(id); app.log.warn(`unknown music track "${id}"`); }
    return t;
  };

  function retire(ms) {
    if (!deck) return;
    deck.fade(0, ms, true);
    leaving.push(deck);
    deck = null;
  }
  function follow(fade = FADE) {
    const next = asked ?? base, same = next && wanted && next.id === wanted.id && next.startedAt === wanted.startedAt;
    wanted = next?.id ? next : null;
    if (!ctx || (same && deck)) return;
    retire(fade);
    if (!wanted || !audible) return;
    deck = new Deck(ctx, duck, clock, find(wanted.id), wanted.startedAt, players);
    deck.heat = heat;
    clock.sync();
    deck.fade(1, fade);
    tick();
  }
  function tick() {
    if (ctx.state !== 'running') return;
    clock.sync();
    const ahead = document.hidden ? AHEAD_HIDDEN : AHEAD, now = ctx.currentTime;
    deck?.tick(ahead);
    for (const d of leaving) if (d.endsAt > now) d.tick(ahead); else d.dispose();
    if (leaving.length) leaving = leaving.filter(d => d.endsAt > now);
  }

  function warmth(v) { heat = v; if (deck) deck.heat = v; }
  /** Two moments that overlap: the music comes back after the later one. */
  function lower({ to, ms }) {
    if (!duck) return;
    const t = ctx.currentTime, end = Math.max(lowUntil, t + ms / 1000);
    lowUntil = end;
    duck.gain.cancelScheduledValues(t);
    duck.gain.setTargetAtTime(to, t, 0.05);
    duck.gain.setTargetAtTime(1, end, 0.6);
  }

  const api = {
    /** An empty name returns to the music of the world. Without startedAt (server ms) the track has always been playing. */
    play(id, { fade = FADE, startedAt = EPOCH } = {}) {
      if (id && !find(id)) return;
      asked = id ? { id, startedAt } : null;
      if (!id) warmth(USUAL);
      follow(fade);
    },
    /** 0 calm, 0.5 as usual, 1 everything. Heard from the next bar on, until the world is left or the music goes back to that of the world. */
    intensity(v) { if (Number.isFinite(+v)) warmth(Math.min(1, Math.max(0, +v))); },
    /** Steps back for a moment, for something that has to be heard. */
    duck(ms = 1200) { if (ms > 0) lower({ to: DUCKED, ms: Math.min(ms, 60000) }); },
    /** id: what plays for this listener ('' = nothing), world: the music of the place, own: is it something only they hear? heat: how full it is. The object is reused. */
    now() { state.id = wanted?.id ?? ''; state.world = base?.id ?? ''; state.own = !!asked; state.heat = heat; return state; },
    stop(fade = FADE) { asked = { id: '' }; follow(fade); },
    /** beat and bar count from the start of the track; beat % 4 is the place in the bar. The object is reused. */
    beat() {
      const t = (wanted && app.reg.tracks.get(wanted.id)) || IDLE, beats = Math.max(0, (clock.heard() - (wanted?.startedAt ?? EPOCH)) * t.bpm / 60000);
      pulse.bpm = t.bpm; pulse.beat = Math.floor(beats); pulse.phase = beats - pulse.beat; pulse.bar = Math.floor(pulse.beat / (t.beats ?? 4));
      return pulse;
    },
  };
  return {
    api, clock, tick,
    open(context, out) {
      ctx = context;
      duck = ctx.createGain();
      duck.connect(out);
      clock.open(ctx);
      timer ||= setInterval(tick, TICK_MS);
      follow();
    },
    /** The track of the place one is in; a track somebody asked for goes first. */
    setBase(id, fade) { base = id && find(id) ? { id, startedAt: EPOCH } : null; follow(fade); },
    release(fade) { asked = null; warmth(USUAL); follow(fade); },
    duck: lower,
    /** Music nobody can hear is not worked out at all. */
    audible(on) { if (on === audible) return; audible = on; if (on) follow(600); else retire(150); },
    get playing() { return deck?.track.id ?? null; },
  };
}
