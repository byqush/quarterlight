// What every world sees at once. The server says which spectacle begins when (server/spectacle.js), shared/shows.js knows its course, and this file puts it
// over the world one stands in: the light of the sky, the aurora, the rockets, the grey, the sign and the sounds. Everything follows the shared clock, so
// two people in two worlds see the same moment, and whoever arrives in between is in the middle at once. Nothing of the world itself is ever changed. Owner: W02.4.
import { ORDER } from '../../../../shared/constants.js';
import { LAYER, TELL } from '../../shared/messages.js';
import { COURSE, cues, dips, mood, skyShots } from '../../shared/shows.js';
import { createRockets, noise, tone } from './rockets.js';
import { createAurora } from './aurora.js';
import { setupBattery } from './battery.js';

const GREY_PASS = 250;                       // after the tone curve, before the edges are smoothed: PASS in engine-post.js
const SKY = 'atmos.spectacle';
const FEW_SECONDS = 2.5;                     // a sign that could not stay longer than this is not shown any more

/** The line over the name, and what stands there when the caller gave no name. */
const SIGNS = {
  quarter: { over: 'Look up, everyone', nameless: 'A quarter has been earned' },
  finale: { over: 'In every world, right now', nameless: 'The last cabinet is running' },
  grey: { over: 'Amalgamated Amusements', nameless: '' },
  fireworks: { over: 'Look up', nameless: '' },
};

const GREY = /* glsl */`
varying vec2 vUv;
uniform sampler2D tInput;
uniform float uGrey, uDim;
void main() {
  vec3 c = texture2D(tInput, vUv).rgb;
  float l = dot(c, vec3(0.299, 0.587, 0.114)), k = smoothstep(0.0, 0.45, uGrey * 1.45 - (1.0 - vUv.y));          // it runs down the picture from the sky
  gl_FragColor = vec4(mix(c, l * vec3(0.9, 0.92, 0.98) * 0.92, k * 0.94) * uDim, 1.0);
}`;

export function setupSpectacle(app, a) {
  const { engine, audio, ui } = app, rockets = createRockets(app, a), aurora = createAurora(app, a), burn = setupBattery(app, a, rockets);
  const cue = { sky: false, aurora: 0, unroll: 0, grey: 0, dim: 1 }, done = new Set();
  let show = null, begun = false, signed = false, returned = false, relay = 0;
  let sky = null, skyFade = 0, release = null, offSign = null, offGrey = null, grey = null;
  sounds(audio);

  // ── the light of the sky ────────────────────────────────────────────────
  function turnSky(t) {
    const course = COURSE[show.kind], left = course.turn - (t - course.sky[0]), hour = engine.env.hour();
    const patch = mood(show.kind, show.color, engine.env.get(), hour);
    if (!patch) return;
    sky = patch;
    skyFade = course.turn;
    release = engine.env.override(SKY, patch, { priority: LAYER.spectacle, fade: left > 0.3 ? left : 0 });
  }
  function giveBack(seconds) {
    if (!release) return;
    release = engine.env.override(SKY, sky, { priority: LAYER.spectacle, fade: seconds });      // the way back takes the time given last
    release();
    release = sky = null;
  }

  // ── the grey ────────────────────────────────────────────────────────────
  function drain() {
    if (!offGrey) {
      let material = null;
      offGrey = engine.pass({
        id: 'atmos.grey', order: GREY_PASS, enabled: () => cue.grey > 0.001,
        render(ctx) {
          material ??= grey = ctx.material({ tInput: { value: null }, uGrey: { value: 0 }, uDim: { value: 1 } }, GREY);
          material.uniforms.uGrey.value = cue.grey;
          material.uniforms.uDim.value = cue.dim;
          ctx.apply(material);
        },
      });
    }
  }

  // ── the sign ────────────────────────────────────────────────────────────
  function sign(t) {
    const words = SIGNS[show.kind], course = COURSE[show.kind].words, title = show.name || words?.nameless || show.text;
    if (!words || !course || !title) return;
    const { h } = ui, seconds = course[0] + course[1] - t, line = title === show.text ? '' : show.text, end = show.at + (course[0] + course[1]) * 1000;
    if (seconds < FEW_SECONDS) return;
    let el = null, over = false;
    const timers = [], waits = ui.banner(turn => {
      const left = end - app.net.now();
      if (over || left < FEW_SECONDS * 1000) { turn.end(); return; }
      el = h('div.banner.atmos-show', { class: show?.kind === 'grey' ? 'tone-ash' : '', role: 'status', style: { '--chars': String(Math.max(10, [...title].length)), '--show': show?.color ?? '' } },
        h('i.bulbs.chase', { 'aria-hidden': 'true' }),
        h('div.atmos-show-face', null, words.over ? h('span.atmos-show-over', null, words.over) : null, h('strong.banner-title', null, title), line ? h('span.banner-sub', null, line) : null),
        h('i.bulbs.chase', { 'aria-hidden': 'true' }));
      turn.layer.append(el);
      timers.push(setTimeout(() => el.classList.add('is-leaving'), left - 400), setTimeout(() => { el.remove(); turn.end(); }, left));
    });
    offSign = () => { over = true; timers.forEach(clearTimeout); el?.remove(); waits(); };
  }

  // ── its course ──────────────────────────────────────────────────────────
  function begin(t) {
    begun = true;
    const { kind, seed, color, at, id } = show;
    app.bus.emit('atmos:show', { show });
    rockets.fire(id, skyShots(kind, seed, color), at);
    if (COURSE[kind].aurora) aurora.dye(color, kind === 'finale');
    if (kind === 'grey') { drain(); relay = dips().findIndex(d => d > t); if (relay < 0) relay = dips().length; }
    if (t < 1.5) {
      if (kind === 'quarter' || kind === 'finale') audio.play('atmos:swell', { rate: kind === 'finale' ? 0.84 : 1 });
      if (kind === 'grey') audio.play('atmos:drain');
    }
    signed = returned = false;
  }

  function finish() {
    giveBack(0.5);
    offGrey?.(); offGrey = null; grey?.dispose(); grey = null;
    aurora.end();
    offSign?.(); offSign = null;
    if (show) { done.add(show.id); if (done.size > 40) done.delete(done.values().next().value); }
    show = null; begun = false;
    cue.sky = false; cue.aurora = cue.unroll = cue.grey = 0; cue.dim = 1;
  }

  function step(t) {
    if (!begun) begin(t);
    const steady = a.steady();
    cues(show.kind, t, cue, steady);
    if (cue.sky && !release) turnSky(t); else if (!cue.sky && release) giveBack(skyFade);
    aurora.draw(cue.aurora, cue.unroll, t);
    const course = COURSE[show.kind];
    if (!signed && course.words && t >= course.words[0]) { signed = true; sign(t); }
    if (show.kind !== 'grey') return;
    if (relay < dips().length && t >= dips()[relay]) { relay++; if (!steady) audio.play('atmos:relay', { rate: 0.9 + Math.random() * 0.2 }); }
    if (!returned && t >= 15.4) { returned = true; if (t < 16.4) audio.play('atmos:return'); }
  }

  engine.onUpdate((dt, time) => {
    if (show && a.inWorld()) {
      const t = (app.net.now() - show.at) / 1000;
      if (t >= show.ms / 1000) finish(); else if (t >= 0) step(t);
    }
    burn();
    rockets.update(time);
  }, ORDER.FX);

  app.net.on(TELL.show, next => {
    if (!COURSE[next?.kind] || next.id === show?.id || done.has(next.id)) return;
    if (show) { rockets.stop(show.id); finish(); }           // the server never overlaps two of them; after a broken line the new one counts
    show = next;
  });
  /** Between two worlds the sky is that of the way. The next world gets the rest, over its own sky. */
  app.bus.on('world:leave', () => {
    giveBack(0);
    aurora.draw(0, 0, 0);
    cue.grey = 0;
    offSign?.(); offSign = null;
    rockets.stop();
    begun = false;
  });

  return {
    /** The spectacle that is on right now, or null: what the server sent, see TELL.show in shared/messages.js. */
    get now() { return show && begun && app.net.now() < show.at + show.ms ? show : null; },
    /** For tests: what is drawn at the moment. */
    get _state() { return { ...cue, sky: Boolean(release), stars: rockets.load, passing: Boolean(offGrey) }; },
  };
}

// ── sounds that come from everywhere ──────────────────────────────────────
function sounds(audio) {
  audio.define('atmos:swell', { bus: 'sfx', volume: 0.5, seconds: 11, priority: 2, caption: 'the sky begins to sing', make(ctx, out, at) {
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass'; f.Q.value = 0.8;
    f.frequency.setValueAtTime(180, at); f.frequency.exponentialRampToValueAtTime(2600, at + 5.2); f.frequency.exponentialRampToValueAtTime(260, at + 11);
    f.connect(out);
    for (const [note, gain] of [[73.4, 0.5], [110, 0.34], [146.8, 0.3], [220, 0.2], [277.2, 0.15], [329.6, 0.13]]) for (const off of [0.9965, 1.0035]) tone(ctx, f, at, { type: 'sawtooth', from: note * off, gain: gain * 0.32, up: 4.6, long: 10.8 });
    [587, 880, 1109, 1319, 1760].forEach((from, i) => tone(ctx, out, at + 3 + i * 0.62, { from, gain: 0.09, up: 0.02, long: 3.4 }));
  } });
  audio.define('atmos:drain', { bus: 'sfx', volume: 0.55, seconds: 5, priority: 2, caption: 'the lights run down', make(ctx, out, at) {
    for (const [from, gain] of [[220, 0.4], [331, 0.25], [110, 0.5]]) tone(ctx, out, at, { type: 'triangle', from, to: from / 5, glide: 3.6, gain, up: 0.05, long: 4.9 });
    noise(ctx, out, at, { from: 2400, to: 90, gain: 0.35, up: 0.1, long: 4.2 });
    noise(ctx, out, at + 0.02, { type: 'bandpass', from: 1800, q: 4, gain: 0.7, up: 0.001, long: 0.03 });
  } });
  audio.define('atmos:relay', { bus: 'sfx', volume: 0.4, seconds: 0.5, variants: 3, jitter: 0.06, make(ctx, out, at) {
    noise(ctx, out, at, { type: 'bandpass', from: 2300, q: 3, gain: 0.9, up: 0.0008, long: 0.03 });
    tone(ctx, out, at + 0.01, { type: 'sawtooth', from: 100, gain: 0.22, up: 0.01, long: 0.3 });
    noise(ctx, out, at + 0.21, { type: 'bandpass', from: 1700, q: 3, gain: 0.6, up: 0.0008, long: 0.03 });
  } });
  audio.define('atmos:return', { bus: 'sfx', volume: 0.5, seconds: 4, priority: 2, caption: 'the colours come back', make(ctx, out, at) {
    for (const [to, gain] of [[220, 0.35], [277, 0.24], [330, 0.2], [440, 0.14]]) tone(ctx, out, at, { type: 'triangle', from: to / 4, to, glide: 1.9, gain, up: 1.2, long: 3.9 });
    [880, 1109, 1319, 1760].forEach((from, i) => tone(ctx, out, at + 1.7 + i * 0.11, { from, gain: 0.16, long: 1.9 }));
  } });
}
