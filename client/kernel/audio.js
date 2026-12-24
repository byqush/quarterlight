// app.audio: everything one hears. This file owns the sound card, the buses and the volume settings; the rest is next door:
//   audio-voices  one-shots and loops in space     audio-music, audio-deck  the shared-clock sequencer     audio-scene  ambience by surroundings
//   audio-around  what other people do     audio-space  the room around the ear, walls in the way     audio-kit, audio-bake  how sounds are made      audio-sounds-*, audio-beds, audio-instruments, audio-tracks  the library
//
// Sound ids. ui: hover click tab open close confirm error type notice / coin: one many insert / step, land, place, break: every BlockDef.sound /
//   move: jump glide* splash swim / portal: hum* warp / marquee:ignite / neon:buzz* / relay:click / switch:flip / door: open close / machine:loop* /
//   tape:click / engine:loop* / game: success fail levelup quarter / count: beep go / fight: hit shield hurt down respawn / crowd:cheer /
//   bed: city* wind* rain* night* machine* arcade* water* under* / far: horn cricket drip arcade gust / drum: ...        (* = for loop())
// Tracks: music:dusk music:build music:race music:memory music:arena music:wander music:arcade
//
// define(id, { bus, volume, make }) plays make() live each time. With `seconds` it is rendered once and replayed for almost nothing, and is brought
// to the same loudness as the library; then also: variants, jitter (random pitch), loop, stereo, near, far (metres), priority, duck: { to, ms },
// soon: true (heard on the way into the city: made before all others).
// yields: 1..3 for a general sound of the interface, which stays away when something more telling is asked for in the same moment.
// play(id, { at, volume, rate, when }): `when` is the server time (ms, up to about 2 s ahead) at which it shall be heard, on the same clock as the music.
import { createVoices } from './audio-voices.js';
import { createMusic } from './audio-music.js';
import { createScene } from './audio-scene.js';
import { createSpace } from './audio-space.js';
import { freeMoment } from './audio-bake.js';
import uiSounds from './audio-sounds-ui.js';
import worldSounds from './audio-sounds-world.js';
import beds from './audio-beds.js';
import drums from './audio-instruments.js';
import tracks from './audio-tracks.js';
import { ORDER } from '../../shared/constants.js';

const BUSES = {
  master: { label: 'Everything', default: 0.9 }, music: { label: 'Music', default: 0.7 }, ambience: { label: 'Surroundings', default: 0.7 },
  sfx: { label: 'Effects', default: 0.8 }, ui: { label: 'Interface', default: 0.7 },
};
const LANES = ['music', 'ambience', 'sfx', 'ui'];
const key = bus => `sound.${bus}`;
const loudness = v => v * v;        // equal steps of the slider sound equal

/** Straight up to 0.8, then bends so that nothing can leave the range. */
function safety() {
  const c = new Float32Array(2049);
  for (let i = 0; i < c.length; i++) { const x = i / 1024 - 1, a = Math.abs(x); c[i] = Math.sign(x) * (a < 0.8 ? a : 0.8 + 0.18 * Math.tanh((a - 0.8) / 0.18)); }
  return c;
}

/**
 * lanes -> master -> limiter (which also adds 3.2 dB of its own) -> safety -> out. All but the interface pass `deep`, which closes under water.
 * Also used by the tests on an offline context.
 */
export function createMixer(ctx) {
  const master = ctx.createGain(), limiter = ctx.createDynamicsCompressor(), clip = ctx.createWaveShaper(), lanes = {}, roof = ctx.createBiquadFilter(), deep = ctx.createBiquadFilter();
  limiter.threshold.value = -8; limiter.knee.value = 6; limiter.ratio.value = 12; limiter.attack.value = 0.003; limiter.release.value = 0.18;
  clip.curve = safety();
  master.connect(limiter).connect(clip).connect(ctx.destination);
  for (const name of LANES) lanes[name] = ctx.createGain();
  roof.type = 'lowpass'; roof.frequency.value = 18000; roof.Q.value = 0.4;
  deep.type = 'lowpass'; deep.frequency.value = 20000; deep.Q.value = 0.5;
  deep.connect(master);
  lanes.ambience.connect(roof).connect(deep);
  for (const name of ['music', 'sfx']) lanes[name].connect(deep);
  lanes.ui.connect(master);
  return { master, lanes, roof, deep };
}

export function createAudio(app) {
  const mute = !!app.params?.mute, sounds = app.reg.sounds;
  let mixer = null, starting = false, indoors = 0;

  for (const [bus, d] of Object.entries(BUSES)) {
    app.settings.define(key(bus), { label: d.label, group: 'Sound', type: 'range', default: d.default, min: 0, max: 1, step: 0.05 });
    app.settings.on(key(bus), () => level(bus, 0.05));
  }
  app.settings.define('sound.background', { label: 'Keep playing in the background', group: 'Sound', type: 'toggle', default: true, help: 'When off, everything falls silent while another window or tab is in front.' });
  app.settings.on('sound.background', () => level('master', 0.05));
  for (const list of [uiSounds, worldSounds, beds, drums]) sounds.addAll(list);
  app.reg.tracks.addAll(tracks);

  const away = () => document.hidden && !app.settings.get('sound.background');
  function level(bus, glide) {
    if (!mixer) return;
    const v = bus === 'master' && away() ? 0 : loudness(app.settings.get(key(bus))), param = (bus === 'master' ? mixer.master : mixer.lanes[bus]).gain;
    param.setTargetAtTime(v, audio.ctx.currentTime, glide);
    if (bus === 'master' || bus === 'music') music.audible(app.settings.get(key('master')) > 0 && app.settings.get(key('music')) > 0 && !away());
  }

  const space = createSpace(app);
  app.engine.onUpdate(space.tick, ORDER.LATE);          // before the voices, which spend its rays
  app.bus.on('world:leave', space.forget);
  const voices = createVoices(app, sounds, d => music.duck(d), space);
  const music = createMusic(app, { takes: voices.takes, def: id => sounds.get(id) });

  const audio = {
    ctx: null, ready: false,
    play: voices.play, loop: voices.loop, onPlay: voices.onPlay, music: music.api,
    define(id, d) { sounds.add({ ...d, id }); },
    /** Reads, or with v (0..1) sets, a volume: master, music, ambience, sfx or ui. */
    volume(bus, v) {
      if (!BUSES[bus]) { app.log.warn(`unknown sound bus "${bus}"`); return 0; }
      if (v !== undefined) app.settings.set(key(bus), v);
      return app.settings.get(key(bus));
    },
    _stats: () => ({ ...voices.stats(), track: music.playing, state: audio.ctx?.state ?? 'none', room: space.room }),
  };

  /** Browsers allow sound only after a gesture, and may take it away again; so every gesture makes sure it runs. */
  function wake() {
    if (mute || starting || app._halted || audio.ctx?.state === 'running') return;
    starting = true;
    try {
      if (!audio.ctx) open(new AudioContext({ latencyHint: 'interactive' }));
      audio.ctx.resume().catch(() => {}).finally(() => { starting = false; });
    } catch (err) {                 // no sound card or not allowed: the game is simply quiet
      app.log.info('Sound is not available here.', err?.message ?? err);
      window.removeEventListener('pointerdown', wake, true); window.removeEventListener('keydown', wake, true); window.removeEventListener('touchend', wake, true);
    }
  }
  function open(ctx) {
    mixer = createMixer(ctx);
    audio.ctx = ctx;
    for (const bus of Object.keys(BUSES)) level(bus, 0.001);
    ctx.onstatechange = () => { audio.ready = ctx.state === 'running'; };
    audio.ready = ctx.state === 'running';
    voices.open(ctx, mixer.lanes, music.clock);
    music.open(ctx, mixer.lanes.music);
    space.open(ctx, mixer.lanes.sfx, mixer.deep, mixer.deep, () => freeMoment(1000)).catch(err => app.log.error('The reverb could not be made, sounds stay dry.', err));
  }
  if (!mute) {
    for (const evt of ['pointerdown', 'keydown', 'touchend']) window.addEventListener(evt, wake, { capture: true, passive: true });
    document.addEventListener('visibilitychange', () => level('master', 0.15));
    // Somebody who has clicked on this page before it was ready hears the world when they are in it. On the title the first gesture is still to come.
    if (navigator.userActivation?.hasBeenActive) app.bus.once('ready', wake);
  }

  createScene(app, {
    voices, music, space,
    muffle(amount) {
      if (!mixer || Math.abs(amount - indoors) < 0.02) return;
      indoors = amount;
      mixer.roof.frequency.setTargetAtTime(18000 * (1 - amount) ** 2 + 700, audio.ctx.currentTime, 0.3);
    },
  });
  return audio;
}
