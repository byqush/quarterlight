// Rockets: takes the shots of shared/shows.js and draws them. JavaScript only writes how a star starts; the graphics chip works out where it and its tail are
// from its age, so a sky full of them is one draw call and costs nothing per frame. Two kinds of place: over the world (a battery) and in the sky, where a
// rocket stands in the same direction for everybody, far behind everything that is built. Owner: W02.4.
import { DRAW } from '../../shared/messages.js';
import { LIFE, stars } from '../../shared/shows.js';

const CAP = 8192, STRIDE = 24, BEND = 6;     // stars at once, numbers per star, pieces of a tail (a willow is not a straight line)
const SOUND = 343;                           // metres per second: first the light, then the bang
const BANG_GAP = 110;                        // ms between two bangs, or the last seconds would be one single roar

const VERT = /* glsl */`
attribute vec4 aStart, aMove, aFirst, aLast, aForm, aKind;
uniform float uNow, uPixel, uFogDensity, uCalm, uNight;
varying vec3 vAt;       // across, along the tail, life 0..1
varying vec4 vTint;     // light, kind
varying float vCover;   // how much of what lies behind it a star hides
vec3 rest() { return vec3(0.0, -aForm.y / aForm.x, 0.0); }
vec3 way(float t) { return aStart.xyz + rest() * t + (aMove.xyz - rest()) * (1.0 - exp(-aForm.x * t)) / aForm.x; }
void main() {
  float age = uNow - aStart.w, k = age / aMove.w;
  gl_Position = vec4(0.0, 0.0, 2.0, 1.0);
  if (age < 0.0 || k >= 1.0) return;
  bool ball = aKind.x > 0.5 && aKind.x < 1.5 || aKind.x > 2.5;
  float kind = aKind.x, inSky = aKind.z, seed = aKind.w;
  vec3 home = cameraPosition * inSky, p, eye;
  float shine;
  float glitter = fract(sin(floor(uNow * 14.0 + seed * 71.0) * 12.9898 + seed * 78.233) * 43758.5453);
  if (ball) {                                                       // the light of a burst, the glow around a climbing lamp, or a round star (kind 3)
    p = home + way(age);
    float size = kind > 2.5 ? max(aForm.w, distance(cameraPosition, p) * uPixel * 2.0) : aForm.w * (aKind.y > 0.5 ? 1.0 : 0.55 + 0.45 * sqrt(k));
    vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]), up = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
    eye = cameraPosition - p;
    p += (right * position.x + up * (position.y * 2.0 - 1.0)) * size;
    shine = kind > 2.5 ? 1.0 - k * k * k * k : aKind.y > 0.5 ? smoothstep(0.0, 0.12, k) * smoothstep(1.0, 0.92, k) * (0.9 + 0.1 * sin(uNow * 5.0 + seed * 9.0)) : smoothstep(0.0, 0.02 + 0.1 * uCalm, k) * (1.0 - k) * (1.0 - k);
  } else {                                                          // a star, or a rocket on its way up (kind 2)
    float back = max(age - position.y * aForm.z, 0.0);
    p = home + way(back);
    vec3 v = rest() + (aMove.xyz - rest()) * exp(-aForm.x * back), along = normalize(v + vec3(0.0, 1e-4, 0.0));
    eye = cameraPosition - p;
    float wide = max(aForm.w, length(eye) * uPixel * 0.8) * mix(1.9, 1.0, uNight);
    vec3 side = normalize(cross(along, eye) + vec3(1e-4, 0.0, 0.0));
    p += side * position.x * wide * (position.y < 0.01 ? 0.45 : 1.08 - 0.85 * position.y) + along * wide * (1.0 - 2.0 * position.y);
    shine = kind > 1.5 ? 1.0 : (1.0 - k * k * k) * mix(1.0, mix(1.0, 0.15 + 2.1 * step(0.55, glitter), smoothstep(0.42, 0.6, k)), aKind.y * (1.0 - uCalm));
  }
  float dist = length(eye), low = -eye.y / max(dist, 1e-3);
  shine *= mix(exp(-pow(dist * uFogDensity * mix(0.35, 0.7, uNight), 1.35)), smoothstep(-0.02, 0.13, low), inSky);     // what is far away comes out of the haze of the horizon
  vec3 c = mix(aFirst.rgb, aLast.rgb, smoothstep(0.3, 0.72, k));
  c = mix(vec3(max(max(c.r, c.g), c.b)) * vec3(1.0, 0.95, 0.85), c, kind < 0.5 || kind > 2.5 ? smoothstep(0.0, 0.1, k) * 0.94 + 0.06 : 1.0);     // white hot at first
  vAt = vec3(position.xy, k);
  vTint = vec4(c * aFirst.w * shine, kind);
  vCover = (ball && kind < 2.5 ? (aKind.y > 0.5 ? 0.0 : 0.6 * (1.0 - k)) : min(shine * 1.4, 1.0)) * (1.0 - uNight);          // by day light added to a bright sky is nothing: there a star stands before it like a lamp
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
}`;

const FRAG = /* glsl */`
varying vec3 vAt;
varying vec4 vTint;
varying float vCover;
void main() {
  float a;
  if (vTint.a > 2.5) { vec2 q = vec2(vAt.x, vAt.y * 2.0 - 1.0); float r = dot(q, q); a = smoothstep(0.24, 0.1, r) + 0.3 * max(0.0, exp(-r * 4.0) - 0.02); }
  else if (vTint.a > 0.5 && vTint.a < 1.5) { vec2 q = vec2(vAt.x, vAt.y * 2.0 - 1.0); float r = dot(q, q); a = max(0.0, 0.7 * exp(-r * 6.0) + 0.5 * exp(-r * 30.0) - 0.004); }
  else { float x = 1.0 - abs(vAt.x), s = 1.0 - vAt.y; a = x * (0.35 + 0.65 * x) * s * s * smoothstep(0.0, 0.08, vAt.y + 0.03); }
  gl_FragColor = vec4(vTint.rgb * a, min(a * 1.6, 1.0) * vCover);
}`;

export function createRockets(app, a) {
  const { engine, audio } = app, { THREE } = engine;
  const data = new Float32Array(CAP * STRIDE), buffer = new THREE.InstancedInterleavedBuffer(data, STRIDE);
  buffer.setUsage(THREE.DynamicDrawUsage);
  const mesh = new THREE.Mesh(tail(THREE, buffer), new THREE.ShaderMaterial({
    name: 'atmos-rockets', vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    uniforms: { uNow: { value: 0 }, uPixel: { value: 0.001 }, uCalm: { value: 0 }, uFogDensity: engine.uniforms.uFogDensity, uNight: engine.uniforms.uNight },
  }));
  Object.assign(mesh, { name: 'atmos-rockets', frustumCulled: false, renderOrder: DRAW.rockets, visible: false });
  a.add(mesh);
  sounds(audio);

  const { uNow, uPixel, uCalm } = mesh.material.uniforms;
  const runs = [], tint = [new THREE.Color(), new THREE.Color(), new THREE.Color('#fff4da')], ear = new THREE.Vector3(), spot = [0, 0, 0];
  let head = 0, used = 0, from = 0, fresh = 0, base = 0, lastDeath = 0, lastBang = 0;

  /** One star. kind: 0 a star with a tail, 1 a glow, 2 a rocket on its way, 3 a round star. */
  function put(birth, x, y, z, vx, vy, vz, life, first, last, shine, drag, fall, trail, size, kind, more, inSky) {
    const o = head * STRIDE;
    data[o] = x; data[o + 1] = y; data[o + 2] = z; data[o + 3] = birth - base;
    data[o + 4] = vx; data[o + 5] = vy; data[o + 6] = vz; data[o + 7] = life;
    data[o + 8] = first.r; data[o + 9] = first.g; data[o + 10] = first.b; data[o + 11] = shine;
    data[o + 12] = last.r; data[o + 13] = last.g; data[o + 14] = last.b; data[o + 15] = 0;
    data[o + 16] = drag; data[o + 17] = fall; data[o + 18] = trail; data[o + 19] = size;
    data[o + 20] = kind; data[o + 21] = more; data[o + 22] = inSky; data[o + 23] = Math.random();
    if (!fresh) from = head;
    fresh = Math.min(fresh + 1, CAP);
    head = (head + 1) % CAP;
    used = Math.max(used, head || CAP);
    lastDeath = Math.max(lastDeath, birth - base + life);
  }

  // ── what a shot does ────────────────────────────────────────────────────
  const CLIMB = 0.9;                          // drag of a rocket on its way up: it slows down before it opens
  function launch(run, s, birth) {
    const T = s.rise / 1000, slow = (1 - Math.exp(-CLIMB * T)) / CLIMB, [x, y, z] = s.from, fall = run.sky ? 6 : 3, down = -fall / CLIMB, { ox, oy, oz } = run;
    const vx = (s.to[0] - x) / slow, vy = (s.to[1] - y - down * T) / slow + down, vz = (s.to[2] - z) / slow, size = run.sky ? 0.9 : 0.05;
    tint[0].set(s.light ? s.colors[0] : '#ffc98a');
    put(birth, ox + x, oy + y, oz + z, vx, vy, vz, T, tint[0], tint[0], s.light ? 3.4 : 1.7, CLIMB, fall, s.light ? 0.7 : 0.42, s.light ? size * 4.4 : size, 2, 0, run.sky);
    if (s.light) put(birth, ox + x, oy + y, oz + z, vx, vy, vz, T, tint[0], tint[0], 1.3, CLIMB, fall, 0, 60, 1, 1, run.sky);
  }

  function open(run, s, birth) {
    const [x, y, z] = s.to, { ox, oy, oz } = run, share = Math.max(0.4, engine.quality.get('particles')), steady = a.steady();
    tint[0].set(s.colors[0]);
    tint[1].set(s.colors[1]);
    const bright = run.sky ? 3 : 2.6;
    stars(s, share, (vx, vy, vz, drag, fall, life, size, trail, glitter, first, last, shine) => put(birth, ox + x, oy + y, oz + z, vx, vy, vz, life, tint[first], tint[last], bright * shine, drag, fall, trail, size, trail > 0 ? 0 : 3, glitter, run.sky));
    if (s.flash) {
      put(birth, ox + x, oy + y, oz + z, 0, 0, 0, steady ? 1.6 : 0.75, tint[0], tint[0], steady ? 0.14 : 0.42, 1, 0, 0, s.r * 1.5, 1, 0, run.sky);
      const near = run.sky ? 0.2 : 0.8 * 45 / (45 + Math.hypot(ear.x - ox - x, ear.y - oy - y, ear.z - oz - z));
      a.flash(s.colors[0], near, run.sky ? 700 : 520);
    }
  }

  /** Puts `spot` where something is heard, and answers after how many ms the sound has come here. What is in the sky is heard from its side, without falling silent over the distance. */
  function hear(run, p) {
    if (!run.sky) {
      spot[0] = run.ox + p[0]; spot[1] = run.oy + p[1]; spot[2] = run.oz + p[2];
      return Math.hypot(ear.x - spot[0], ear.y - spot[1], ear.z - spot[2]) / SOUND * 1000;
    }
    const far = Math.hypot(p[0], p[1], p[2]) || 1, k = 24 / far;
    spot[0] = ear.x + p[0] * k; spot[1] = ear.y + p[1] * k; spot[2] = ear.z + p[2] * k;
    return Math.min(far / SOUND * 1000, 1950);
  }
  function play(id, when, volume, rate) { if (audio.ready && when > app.net.now() - 60) audio.play(id, { at: [spot[0], spot[1], spot[2]], when, volume, rate }); }

  function bang(run, s, moment) {
    const when = moment + hear(run, s.to), big = run.sky ? s.r / 105 : 1, soft = s.kind === 'glint';
    if (when - lastBang > BANG_GAP) {
      lastBang = when;
      if (soft) play('atmos:chime', when, 0.8, 1); else play(run.sky ? 'atmos:boom' : 'atmos:bang', when, run.sky ? 0.75 * big : 0.9, (run.sky ? 1.1 : 1) / Math.sqrt(big));
    }
    if (s.kind === 'crackle') play('atmos:crackle', when + 1100, run.sky ? 0.4 : 0.7, 1);
    if (s.kind === 'willow') play('atmos:crackle', when + 1500, run.sky ? 0.22 : 0.4, 0.7);
  }

  // ── every frame ─────────────────────────────────────────────────────────
  function follow(run, now, time) {
    const { shots, opens } = run;
    while (run.i < shots.length && now >= run.at + shots[run.i].at) {
      const s = shots[run.i++], late = (now - run.at - s.at) / 1000;
      if (late * 1000 < s.rise) launch(run, s, time - late);
      if (!run.sky) { hear(run, s.from); play('atmos:launch', run.at + s.at, 0.8, 1); run.onLaunch?.(s, late); } else if (s.light) { hear(run, s.to); play('atmos:climb', run.at + s.at, 0.8, 1); }
    }
    while (run.j < opens.length && now >= run.at + opens[run.j].at + opens[run.j].rise) {
      const s = opens[run.j++], moment = run.at + s.at + s.rise, late = (now - moment) / 1000;
      if (late < LIFE[s.kind]) open(run, s, time - late);
      bang(run, s, moment);
    }
    return run.j >= opens.length;
  }

  function send() {
    mesh.geometry.instanceCount = used;
    if (!fresh) return;
    const first = Math.min(fresh, CAP - from);
    buffer.clearUpdateRanges();
    buffer.addUpdateRange(from * STRIDE, first * STRIDE);
    if (fresh > first) buffer.addUpdateRange(0, (fresh - first) * STRIDE);
    buffer.needsUpdate = true;
    fresh = 0;
  }

  return {
    /**
     * Fires shots. at: server time of their beginning, may lie in the past. id: who fires, for stop(). origin: [x,y,z] of a battery, or null for the sky.
     * onLaunch(shot, late in seconds): when a rocket of a battery leaves the box.
     */
    fire(id, shots, at, origin = null, onLaunch = null) {
      runs.push({ id, shots, opens: [...shots].sort((p, q) => p.at + p.rise - q.at - q.rise), at, sky: origin ? 0 : 1, ox: origin?.[0] ?? 0, oy: origin?.[1] ?? 0, oz: origin?.[2] ?? 0, i: 0, j: 0, onLaunch });
    },
    /** The battery `id` stands somewhere else now: what has not left it yet leaves from there. */
    move(id, [x, y, z]) { for (const run of runs) if (run.id === id) { run.ox = x; run.oy = y; run.oz = z; } },
    /** Nothing more is fired by this one, or by nobody; without an id everything vanishes at once. */
    stop(id) {
      for (let i = runs.length - 1; i >= 0; i--) if (id === undefined || runs[i].id === id) runs.splice(i, 1);
      if (id === undefined) { lastDeath = 0; head = used = fresh = 0; data.fill(0); mesh.visible = false; }
    },
    /** Called in every frame, also when there is nothing to do. */
    update(time) {
      if (!runs.length && !used) return;
      const now = app.net.now(), { camera } = engine;
      ear.copy(camera.position);
      for (let i = runs.length - 1; i >= 0; i--) if (follow(runs[i], now, time)) runs.splice(i, 1);
      uNow.value = time - base;
      if (!fresh && uNow.value >= lastDeath) {          // nothing flies: start over with small numbers and a short list
        base = time; head = used = 0; lastDeath = 0; mesh.geometry.instanceCount = 0; mesh.visible = false;
        return;
      }
      uPixel.value = 2 * Math.tan(camera.fov * Math.PI / 360) / Math.min(engine.canvas.height || 900, 1100);
      uCalm.value = a.steady() ? 1 : 0;
      send();
      mesh.visible = a.inWorld();
    },
    /** For tests: how many stars are on their way at most, and how many runs wait. */
    get load() { return { stars: used, runs: runs.length, visible: mesh.visible }; },
  };
}

/** A strip of BEND pieces: x across, y from the head (0) to the end of the tail (1). */
function tail(THREE, buffer) {
  const geometry = new THREE.InstancedBufferGeometry(), at = [], index = [];
  for (let i = 0; i <= BEND; i++) at.push(-1, i / BEND, 0, 1, i / BEND, 0);
  for (let i = 0; i < BEND; i++) { const o = i * 2; index.push(o, o + 1, o + 3, o, o + 3, o + 2); }
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
  geometry.setIndex(index);
  ['aStart', 'aMove', 'aFirst', 'aLast', 'aForm', 'aKind'].forEach((name, i) => geometry.setAttribute(name, new THREE.InterleavedBufferAttribute(buffer, 4, i * 4)));
  geometry.instanceCount = 0;
  return geometry;
}

// ── sounds ────────────────────────────────────────────────────────────────
let whites = null;
/** Noise through a filter that moves, with a fast beginning and a long end. */
export function noise(ctx, out, at, { type = 'lowpass', from, to = from, q = 0.7, gain, up = 0.003, long }) {
  if (!whites || whites.sampleRate !== ctx.sampleRate) {
    whites = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = whites.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  const src = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
  src.buffer = whites; src.loop = true;
  f.type = type; f.Q.value = q;
  f.frequency.setValueAtTime(from, at); f.frequency.exponentialRampToValueAtTime(to, at + long);
  swell(g.gain, at, gain, up, long);
  src.connect(f).connect(g).connect(out);
  src.start(at, Math.random() * 1.5); src.stop(at + long + 0.05);
}
export function tone(ctx, out, at, { type = 'sine', from, to = from, glide, gain, up = 0.004, long }) {
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(from, at); o.frequency.exponentialRampToValueAtTime(to, at + (glide ?? long));
  swell(g.gain, at, gain, up, long);
  o.connect(g).connect(out);
  o.start(at); o.stop(at + long + 0.05);
}
function swell(param, at, gain, up, long) {
  param.setValueAtTime(0, at);
  param.linearRampToValueAtTime(gain, at + up);
  param.exponentialRampToValueAtTime(gain * 0.001, at + long);
  param.linearRampToValueAtTime(0, at + long + 0.03);
}

function sounds(audio) {
  const air = { bus: 'sfx', near: 40, far: 420 };
  audio.define('atmos:launch', { ...air, near: 8, far: 140, volume: 0.6, seconds: 0.9, variants: 3, jitter: 0.08, caption: 'a rocket goes up', make(ctx, out, at) {
    tone(ctx, out, at, { from: 150, to: 48, gain: 0.9, long: 0.22 });
    noise(ctx, out, at, { from: 900, to: 180, gain: 0.7, long: 0.16 });
    noise(ctx, out, at + 0.03, { type: 'bandpass', from: 900, to: 3600, q: 1.4, gain: 0.4, up: 0.12, long: 0.8 });
  } });
  audio.define('atmos:bang', { ...air, volume: 0.85, seconds: 2, variants: 4, jitter: 0.08, priority: 1, caption: 'fireworks', make(ctx, out, at) {
    noise(ctx, out, at, { type: 'highpass', from: 1800, to: 900, gain: 0.45, up: 0.001, long: 0.07 });
    tone(ctx, out, at, { from: 118, to: 34, glide: 0.4, gain: 0.65, up: 0.002, long: 0.75 });
    noise(ctx, out, at + 0.004, { from: 1500, to: 120, gain: 0.5, long: 0.5 });
    for (const [late, gain] of [[0.21, 0.24], [0.42, 0.15], [0.68, 0.09]]) noise(ctx, out, at + late, { from: 520, to: 90, gain, up: 0.03, long: 0.9 });       // it comes back from the houses
  } });
  audio.define('atmos:boom', { ...air, volume: 0.7, seconds: 3.2, variants: 4, jitter: 0.1, caption: 'fireworks far away', make(ctx, out, at) {
    tone(ctx, out, at, { from: 82, to: 27, glide: 0.7, gain: 1, up: 0.012, long: 1.3 });
    noise(ctx, out, at, { from: 480, to: 60, gain: 1, up: 0.015, long: 1 });
    for (const [late, gain] of [[0.4, 0.3], [0.85, 0.22], [1.4, 0.14]]) noise(ctx, out, at + late, { from: 260, to: 55, gain, up: 0.16, long: 1.6 });
  } });
  audio.define('atmos:crackle', { ...air, volume: 0.42, seconds: 1.7, variants: 3, jitter: 0.1, make(ctx, out, at) {
    for (let i = 0; i < 64; i++) noise(ctx, out, at + 1.45 * Math.random() ** 0.8, { type: 'bandpass', from: 2400 + Math.random() * 3800, q: 2, gain: 0.15 + Math.random() * 0.75, up: 0.0008, long: 0.012 + Math.random() * 0.025 });
  } });
  audio.define('atmos:climb', { ...air, volume: 0.34, seconds: 5.4, caption: 'something rises over the horizon', make(ctx, out, at) {
    for (const [f, gain, detune] of [[196, 0.5, 1], [196, 0.5, 1.004], [294, 0.26, 1.002], [588, 0.1, 0.998]]) tone(ctx, out, at, { type: 'triangle', from: f * detune, to: f * detune * 2, glide: 5, gain, up: 2.6, long: 5.3 });
    noise(ctx, out, at, { type: 'bandpass', from: 1400, to: 5200, q: 3, gain: 0.05, up: 3, long: 5.3 });
  } });
  audio.define('atmos:chime', { ...air, volume: 0.5, seconds: 3, caption: 'a clear note', make(ctx, out, at) {
    [[784, 0.5, 2.8], [1175, 0.34, 2.3], [1568, 0.2, 1.8], [2350, 0.09, 1.1]].forEach(([from, gain, long], i) => { tone(ctx, out, at + i * 0.045, { from, gain, long }); tone(ctx, out, at + i * 0.045, { from: from * 1.0035, gain: gain * 0.5, long }); });
    tone(ctx, out, at, { from: 98, to: 65, gain: 0.35, up: 0.02, long: 1.2 });
  } });
}
