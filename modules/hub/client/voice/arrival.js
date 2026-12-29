// The city is dark when somebody arrives for the first time, and then its light runs towards them: a far window, a street, a district, the lamp beside them.
// Nothing holds the visitor. Walking and looking work from the first moment, and any key makes the rest of the way short.
import { ORDER } from '../../../../shared/constants.js';
import { MSG } from '../../shared/ids.js';

const BEFORE_BLOOM = 30;                 // order of the pass: the picture is still light, so that lamps which are off do not glow
const FAR = 350, PAST = -14;             // metres from the eye where the light sets out, and where the last thing beside the visitor is lit
const FIRST = { wait: 700, run: 5400 }, SHORT = { wait: 0, run: 1450 }, SOFT = { wait: 250, run: 2600 }, SKIP = 380;       // ms
const ANSWER = 12000;                    // ms for the answer of the server. It says "first" only once, so it is not thrown away because the browser was busy building the city
const DARK = 2500;                       // ms somebody may look at a dark city without that answer
const RELAYS = [310, 262, 215, 172, 138, 109, 85, 65, 49, 36, 25, 16, 8];        // metres at which a district is heard switching on
const NAME = 16000, AGAIN = 9000;        // ms the own name stays on the great sign

const FRAG = /* glsl */`
varying vec2 vUv;
uniform sampler2D tInput;
uniform highp sampler2D tDepth;
uniform mat4 uBack;
uniform vec3 uEye;
uniform float uFront, uSky, uSoft;
float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
void main() {
  vec3 c = texture2D(tInput, vUv).rgb;
  float z = texture2D(tDepth, vUv).x, on = uSky, flare = 0.0;
  if (uSoft >= 0.0) on = uSoft;
  else if (z < 1.0) {
    vec4 h = uBack * vec4(vec3(vUv, z) * 2.0 - 1.0, 1.0);
    vec3 p = h.xyz / h.w;
    float front = max(uFront, 0.0), d = distance(p.xz, uEye.xz);
    // whole houses wait a little for each other, and so do the floors and windows in them
    float late = (hash(floor(p.xz / 11.0) + 3.0) - 0.5) * 0.42 + (hash(floor(p.xz / 3.0) + floor(p.y / 3.0) * 7.0) - 0.5) * 0.2;
    on = smoothstep(0.0, 1.0, (d - uFront + late * min(front, 120.0)) / max(5.0, front * 0.07));
    flare = on * (1.0 - on) * 4.0;
  }
  float grey = min(dot(c, vec3(0.3, 0.55, 0.15)), 0.6);
  vec3 night = grey * vec3(0.045, 0.05, 0.085) + vec3(0.0012, 0.0014, 0.003);
  if (z >= 1.0) night = c * vec3(0.10, 0.10, 0.15);
  gl_FragColor = vec4(mix(night, c, on) + c * vec3(1.0, 0.72, 0.4) * flare * 0.8, 1.0);
}`;

const smooth = k => k * k * (3 - 2 * k), clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

export function createArrival({ app, calm, flashes }, boards) {
  const { engine, audio, ui } = app, { THREE } = engine;
  const u = { tInput: { value: null }, tDepth: { value: null }, uBack: { value: new THREE.Matrix4() }, uEye: { value: new THREE.Vector3() }, uFront: { value: FAR }, uSky: { value: 0 }, uSoft: { value: -1 } };
  let run = null, took = 0, landed = false;      // landed: this page has been in the city before
  sounds(audio);

  // Its shader is ordered with the title. Built on the way into the city it would be one more wait for the graphics card, and it is needed at every arrival, so it is kept.
  const material = engine._screen(u, FRAG);
  engine.pass({
    id: 'hub.arrival', order: BEFORE_BLOOM, enabled: () => run !== null,
    render(ctx) {
      const { camera } = engine;
      u.uBack.value.multiplyMatrices(camera.matrixWorld, camera.projectionMatrixInverse);
      u.uEye.value.setFromMatrixPosition(camera.matrixWorld);
      ctx.apply(material);
    },
  });

  const pressed = e => { if (run?.t > 0 && !e.repeat) skip(); };
  const padDown = () => { for (const pad of navigator.getGamepads?.() ?? []) if (pad?.buttons.some(b => b.pressed)) return true; return false; };

  function begin(first) {
    const soft = calm() || !flashes(), time = first ? (soft ? SOFT : FIRST) : SHORT;
    Object.assign(run, { first, soft, wait: time.wait, ms: time.run, ready: true });
  }
  /** Any key: what is left of the way takes a blink. */
  function skip() {
    if (!run?.ready || run.skipped) return;
    run.skipped = true;
    run.from = run.k ?? 0;
    run.left = SKIP;
  }
  function end() {
    if (!run) return;
    run.hum?.stop(500);
    if (run.scene) ui.root.classList.remove('cinema');
    run = null;
    window.removeEventListener('keydown', pressed, true);
    window.removeEventListener('pointerdown', pressed, true);
  }

  /** The visitor can see the city: the title is gone, no panel lies over it. */
  const watching = () => !['title', 'travel'].includes(app.store.get('mode')) && !app.travel.busy && !ui.anyOpen() && !ui.root.classList.contains('is-warping');

  function start() {
    if (run.first) {
      run.scene = true;
      ui.root.classList.add('cinema');
      run.hum = audio.loop('hub:lights-rise', { volume: 0.9 });
    }
    window.addEventListener('keydown', pressed, true);
    window.addEventListener('pointerdown', pressed, true);
    run.pad = padDown();
    greet();
  }
  function greet() {
    if (run.greeted) return;
    run.greeted = true;
    greeting(run.first, run.known);
  }
  /** "back" only to people of whom it is known. */
  const greeting = (first, known) => boards.greet(app.store.get('me')?.name ?? '', first || !known ? 'Welcome' : 'Welcome back', first ? NAME : AGAIN);

  engine.onUpdate(dt => {
    if (!run) return;
    if (!run.ready) {
      u.uFront.value = FAR * 2; u.uSky.value = 0; u.uSoft.value = calm() || !flashes() ? 0 : -1;
      if (watching() && (run.dark += Math.min(dt, 0.1) * 1000) > DARK) begin(false);
      return;
    }
    if (!(run.t > 0)) {
      if (!watching()) return;
      start();
      run.t = 0.001;
    }
    const step = Math.min(dt, 0.1) * 1000;
    run.t += step;
    if (!run.pad && padDown()) skip(); else if (run.pad) run.pad = padDown();
    let k;
    if (run.skipped) { run.left -= step; k = run.from + (1 - run.from) * smooth(clamp(1 - run.left / SKIP, 0, 1)); } else k = clamp((run.t - run.wait) / run.ms, 0, 1);
    run.k = k;
    const front = PAST + (FAR - PAST) * (1 - k) ** 2.3;
    u.uSoft.value = run.soft ? smooth(k) : -1;
    u.uFront.value = front;
    u.uSky.value = smooth(clamp(k * 1.25, 0, 1));
    if (run.first && !run.soft && !run.skipped) while (run.relay < RELAYS.length && front < RELAYS[run.relay]) {
      const near = run.relay++ / RELAYS.length;
      audio.play('hub:relay', { volume: 0.16 + near * 0.75, rate: 0.82 + near * 0.3 });
    }
    if (k < 1) return;
    if (run.first) audio.play('hub:lamp-catch');
    end();
  }, ORDER.FX);

  /** Called when the city is entered. */
  async function enter(mine, ask) {
    if (app.params.still) { landed = true; return; }
    const quick = !landed;
    landed = true;
    end();
    if (quick) run = mine;                                                       // dark until it is known who comes, hidden by the way in
    let first = false;
    const asked = performance.now();
    try { ({ first } = await ask(ANSWER)); mine.known = true; } catch (err) { app.log.debug('Nobody said whether this is the first visit:', err.message); }
    took = Math.round(performance.now() - asked);
    if (mine.gone || mine.ready) return;                                         // it came too late, the city is lit already
    if (first) run = mine; else if (run !== mine) { greeting(false, mine.known); return; }
    begin(first === true);
  }

  return {
    /** ask(timeout) resolves with { first }. A test brings its own. */
    enter(ask = timeout => app.net.request(MSG.arrived, {}, { timeout })) {
      const mine = { ready: false, known: false, first: false, dark: 0, t: 0, relay: 0, greeted: false, gone: false };
      enter(mine, ask).catch(err => { app.log.error('The light of the arrival broke off:', err); end(); });
      return () => { mine.gone = true; end(); };
    },
    skip,
    /** For tests. */
    get _took() { return took; },
    get _state() { return run ? { first: run.first, k: run.k ?? 0, front: u.uFront.value, soft: run.soft === true, waiting: !(run.t > 0) } : null; },
  };
}

// ── sounds ────────────────────────────────────────────────────────────────
function sounds(audio) {
  /** The breaker of a whole street: a heavy contact, the plate it sits on, and the first hum of the lamps. */
  audio.define('hub:relay', { bus: 'sfx', volume: 0.7, seconds: 0.9, variants: 4, jitter: 0.05, caption: 'a street switches on', make(ctx, out, at) {
    const hit = (type, from, to, gain, long, t = at) => {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = type; o.frequency.setValueAtTime(from, t); o.frequency.exponentialRampToValueAtTime(to, t + long);
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(gain, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, t + long);
      o.connect(g).connect(out); o.start(t); o.stop(t + long + 0.02);
    };
    hit('square', 1900, 700, 0.12, 0.02); hit('triangle', 190, 46, 0.9, 0.28); hit('sine', 640, 610, 0.1, 0.22);
    hit('square', 1500, 620, 0.06, 0.018, at + 0.055);
    hit('sawtooth', 100, 100, 0.05, 0.8, at + 0.03); hit('sawtooth', 200, 200, 0.03, 0.55, at + 0.03);
  } });
  /** Tubes that catch at the very end, right beside the ear. */
  audio.define('hub:lamp-catch', { bus: 'sfx', volume: 0.5, seconds: 2.6, priority: 2, caption: 'the lamp beside you catches', make(ctx, out, at) {
    [[0, 0.05], [0.09, 0.04], [0.22, 0.9]].forEach(([t, long], i) => {
      const o = ctx.createOscillator(), g = ctx.createGain(), f = ctx.createBiquadFilter();
      o.type = 'sawtooth'; o.frequency.value = 120; f.type = 'bandpass'; f.frequency.value = 1300; f.Q.value = 2;
      g.gain.setValueAtTime(0.0001, at + t); g.gain.exponentialRampToValueAtTime(i === 2 ? 0.25 : 0.35, at + t + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, at + t + long);
      o.connect(f).connect(g).connect(out); o.start(at + t); o.stop(at + t + long + 0.02);
    });
    [523.3, 659.3, 784, 1046.5].forEach((freq, i) => {
      const o = ctx.createOscillator(), g = ctx.createGain(), t = at + 0.24 + i * 0.05;
      o.frequency.value = freq; g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.13 - i * 0.02, t + 0.03); g.gain.exponentialRampToValueAtTime(0.0001, t + 2.2 - i * 0.2);
      o.connect(g).connect(out); o.start(t); o.stop(t + 2.3);
    });
  } });
  /** A chord that climbs as long as the light is on its way. */
  audio.define('hub:lights-rise', { bus: 'sfx', volume: 0.42, seconds: 7, loop: true, priority: 2, make(ctx, out, at) {
    const f = ctx.createBiquadFilter(), started = [];
    f.type = 'lowpass'; f.Q.value = 1.1;
    f.frequency.setValueAtTime(140, at); f.frequency.exponentialRampToValueAtTime(420, at + 3); f.frequency.exponentialRampToValueAtTime(3000, at + 6.4);
    f.connect(out);
    [[65.4, 0.4], [98, 0.3], [130.8, 0.24], [196, 0.18], [261.6, 0.13], [329.6, 0.11]].forEach(([freq, gain], i) => {
      for (const off of [0.997, 1.003]) {
        const o = ctx.createOscillator(), g = ctx.createGain(), from = at + i * 0.55;
        o.type = 'sawtooth'; o.frequency.value = freq * off;
        g.gain.setValueAtTime(0.0001, at); g.gain.setValueAtTime(0.0001, from); g.gain.exponentialRampToValueAtTime(gain * 0.3, from + 2.4);
        o.connect(g).connect(f); o.start(at); started.push(o);
      }
    });
    return { stop(when) { for (const o of started) o.stop(when); } };
  } });
}
