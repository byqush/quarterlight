// A name in letters of light over Overglass. The lights come up from the windows and lamps of the city, form the name, burn for a while,
// and stream down to the door of the new world. One draw call for the lights, all motion in the vertex shader; one more for the tubes behind them.

const MAX_LIGHTS = 3200;
const ROWS = 20;                    // lights per line of letters, from top to bottom
const LETTER = 9.6, WIDEST = 110, TALLEST = 23.5;       // metres: height of a line, width and height of the whole sign. From the terrace it stays below the compass
const RISE = 3.4, HOLD = 6.2, FLY = 2.6;      // seconds
export const LASTS = RISE + HOLD + FLY;
const CALM_IN = 1.4, CALM_OUT = 1.4, CALM_LASTS = 9;
const ABOVE = 40.5;                 // metres above the Glass at which the sign begins: Ida's coin ends at 40
const QUEUE = 5;

const VERT = /* glsl */`
attribute vec3 aHome;               // where in the city this light burned before
attribute vec2 aSeed;
uniform vec3 uCenter, uRight, uUp, uGoal;
uniform float uT, uFlyAt, uPixels, uCalm, uEven, uTime, uBeat;
varying vec3 vColor;
varying float vShare;
float ease(float t) { t = clamp(t, 0.0, 1.0); return t * t * (3.0 - 2.0 * t); }
void main() {
  vec3 seat = uCenter + uRight * position.x + uUp * position.y;
  float up = ease((uT - aSeed.x * 1.25) / 2.1);
  vec3 mid = mix(aHome, seat, 0.45) + vec3(0.0, 16.0 + 10.0 * aSeed.y, 0.0);
  float a = aSeed.y * 6.283 + uT * 1.6;
  mid += vec3(cos(a), 0.0, sin(a)) * 9.0;
  vec3 at = mix(mix(aHome, mid, up), mix(mid, seat, up), up);
  float go = ease((uT - uFlyAt - aSeed.x * 1.1) / 1.45);
  vec3 way = mix(uCenter, uGoal, 0.35) + vec3(0.0, 9.0, 0.0);
  way += vec3(cos(a), sin(a * 1.3), sin(a)) * 3.5;
  at = mix(at, mix(mix(at, way, go), mix(way, uGoal, go), go), step(0.0001, go));
  at = mix(at, seat, uCalm);
  vec4 view = viewMatrix * vec4(at, 1.0);
  gl_Position = projectionMatrix * view;
  float far = max(-view.z, 1.0);
  float seen = mix(smoothstep(0.0, 0.12, up) * (1.0 - smoothstep(0.93, 1.0, go)), 1.0, uCalm);
  float size = mix(0.62, 0.44, up) * uPixels / far;                       // the diameter in pixels, halo included
  gl_PointSize = clamp(size, 2.2, 42.0);
  float thin = min(1.0, size / 2.2);
  float twinkle = 0.86 + 0.14 * sin(uTime * (3.0 + 5.0 * aSeed.y) + aSeed.x * 40.0) * (1.0 - uEven);
  float wave = uBeat * exp(-pow((position.x - mix(-60.0, 60.0, fract((uT - 3.2) / 3.0))) / 5.0, 2.0)) * (1.0 - uCalm);
  vColor = mix(vec3(1.0, 0.42, 0.13), vec3(1.0, 0.72, 0.34), up) * (1.5 + wave * 2.4) * twinkle * thin * thin * exp(-far * 0.0011);
  vShare = seen;
}`;
const FRAG = /* glsl */`
varying vec3 vColor;
varying float vShare;
uniform float uFade;
void main() {
  float d = length(gl_PointCoord - 0.5) * 2.0;
  if (d > 1.0) discard;
  float core = smoothstep(0.52, 0.3, d), halo = (1.0 - d) * (1.0 - d) * 0.35;
  gl_FragColor = vec4((vColor * (core * 1.7 + halo) + vec3(0.5, 0.42, 0.3) * core * core) * vShare * uFade, 1.0);
}`;
const TUBE_VERT = /* glsl */`
varying vec2 vUv;
varying float vFar;
void main() { vUv = uv; vec4 view = modelViewMatrix * vec4(position, 1.0); vFar = -view.z; gl_Position = projectionMatrix * view; }`;
const TUBE_FRAG = /* glsl */`
varying vec2 vUv;
varying float vFar;
uniform sampler2D map;
uniform float uPower;
void main() {
  vec3 c = texture2D(map, vUv).rgb;                                        // r: letters, g: haze around them, b: the line below
  vec3 light = vec3(1.0, 0.5, 0.12) * c.r * 0.95 + vec3(1.0, 0.2, 0.05) * c.g * c.g * 0.6 + vec3(1.0, 0.8, 0.5) * c.b * 1.1;
  gl_FragColor = vec4(light * uPower * exp(-vFar * 0.0011), 1.0);
}`;

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const smooth = t => { const k = clamp(t, 0, 1); return k * k * (3 - 2 * k); };

/** One line, or two of about equal length when the name is long. */
function wrap(text) {
  const words = text.split(/\s+/).filter(Boolean);
  if (text.length <= 22 || words.length < 2) return [words.join(' ')];
  let best = null;
  for (let i = 1; i < words.length; i++) {
    const rows = [words.slice(0, i).join(' '), words.slice(i).join(' ')], long = Math.max(rows[0].length, rows[1].length);
    if (!best || long < best.long) best = { rows, long };
  }
  return best.rows;
}

/** The words as a picture (for the tubes) and as places for lights, in metres around the middle of the sign. */
function letters(THREE, name, by) {
  const rows = wrap(name.toUpperCase()), PX = 72, pad = 34, c = document.createElement('canvas'), g = c.getContext('2d', { willReadFrequently: true });
  const face = `400 ${Math.round(PX * 0.86)}px Bungee`, small = `700 ${Math.round(PX * 0.4)}px Barlow`;
  g.font = face;
  const wide = Math.max(...rows.map(r => g.measureText(r).width));
  g.font = small;
  const line = by ? `LIT BY ${by.toUpperCase()}` : '', w = Math.ceil(Math.max(wide, g.measureText(line).width) + pad * 2), h = Math.ceil(rows.length * PX + pad * 2 + (by ? PX * 0.62 : 0));
  c.width = w; c.height = h;
  const write = (color, blur) => {
    g.font = face; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = color; g.shadowColor = color; g.shadowBlur = blur;
    rows.forEach((r, i) => g.fillText(r, w / 2, pad + (i + 0.5) * PX));
  };
  g.fillStyle = '#000'; g.fillRect(0, 0, w, h);
  write('#f00', 0);
  const mask = g.getImageData(0, 0, w, h).data;
  g.globalCompositeOperation = 'lighter';
  write('#0f0', 26);
  g.shadowBlur = 0;
  if (line) { g.font = small; g.fillStyle = '#00f'; g.fillText(line, w / 2, h - pad - PX * 0.12); }

  const metres = Math.min(LETTER / PX, WIDEST / w, TALLEST / h), out = [];
  const collect = step => {
    out.length = 0;
    for (let y = step / 2, odd = 0; y < h; y += step * 0.88, odd ^= 1) for (let x = step / 2 + odd * step / 2; x < w; x += step) {
      if (mask[(Math.floor(y) * w + Math.floor(x)) * 4] > 150) out.push((x - w / 2) * metres, (h / 2 - y) * metres);
    }
  };
  let step = PX / ROWS;
  collect(step);
  if (out.length / 2 > MAX_LIGHTS) collect(step *= Math.sqrt(out.length / 2 / MAX_LIGHTS) * 1.02);
  const map = new THREE.CanvasTexture(c);
  map.generateMipmaps = true;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.anisotropy = 4;
  return { map, points: out, w: w * metres, h: h * metres };
}

export function createSkySign(app, c) {
  const { engine } = app, { THREE } = engine, waiting = [];
  let show = null, frame = 0;

  const { calm } = c;
  /** The middle of the city: the mark of the Glass, or the middle of the map. */
  function middle() {
    const w = app.store.get('world'), m = w?.marks?.glass?.[0];
    return m ? [m.x, m.y, m.z] : [w.size[0] * 16, app.player.y, w.size[2] * 16];
  }
  const doorOf = card => app.props.all().find(p => p.data?.world && (p.data.world === card.id || p.data.world === card.slug) && app.reg.props.get(p.type)?.tags?.includes('portal')) ?? null;

  function make({ card, by, at, done, begun: told }) {
    const [mx, my, mz] = middle(), text = letters(THREE, card.name, by?.name ?? ''), n = text.points.length / 2, quiet = calm();
    const seat = new Float32Array(n * 3), home = new Float32Array(n * 3), seed = new Float32Array(n * 2);
    for (let i = 0; i < n; i++) {
      const x = text.points[i * 2], a = Math.random() * Math.PI * 2, r = 40 + Math.sqrt(Math.random()) * 105;
      seat[i * 3] = x; seat[i * 3 + 1] = text.points[i * 2 + 1];
      home[i * 3] = mx + Math.cos(a) * r; home[i * 3 + 1] = my + 3 + Math.random() * 26; home[i * 3 + 2] = mz + Math.sin(a) * r;
      seed[i * 2] = clamp((x / text.w + 0.5) * 0.7 + Math.random() * 0.3, 0, 1); seed[i * 2 + 1] = Math.random();
    }
    const geometry = new THREE.BufferGeometry(), add = { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending };
    geometry.setAttribute('position', new THREE.BufferAttribute(seat, 3));
    geometry.setAttribute('aHome', new THREE.BufferAttribute(home, 3));
    geometry.setAttribute('aSeed', new THREE.BufferAttribute(seed, 2));
    const lights = new THREE.Points(geometry, new THREE.ShaderMaterial({
      ...add, vertexShader: VERT, fragmentShader: FRAG,
      uniforms: {
        uTime: engine.uniforms.uTime, uCenter: { value: new THREE.Vector3() }, uRight: { value: new THREE.Vector3(1, 0, 0) }, uUp: { value: new THREE.Vector3(0, 1, 0) }, uGoal: { value: new THREE.Vector3(mx, my + 20, mz) },
        uT: { value: 0 }, uFlyAt: { value: RISE + HOLD }, uPixels: { value: 900 }, uCalm: { value: quiet ? 1 : 0 }, uEven: { value: c.steady() ? 1 : 0 }, uBeat: { value: 0 }, uFade: { value: 1 },
      },
    }));
    const tubes = new THREE.Mesh(new THREE.PlaneGeometry(text.w, text.h), new THREE.ShaderMaterial({ ...add, side: THREE.DoubleSide, vertexShader: TUBE_VERT, fragmentShader: TUBE_FRAG, uniforms: { map: { value: text.map }, uPower: { value: 0 } } }));
    lights.frustumCulled = tubes.frustumCulled = false;
    lights.renderOrder = 7; tubes.renderOrder = 6;
    lights.visible = tubes.visible = false;
    engine.scene.add(lights, tubes);
    return { card, by, at, lights, tubes, map: text.map, quiet, center: new THREE.Vector3(mx, my + ABOVE + text.h * 0.4, mz), goal: null, door: null, t: 0, landed: false, formed: false, begun: false, done, told, wide: text.w };
  }

  function drop(s) {
    if (show === s) show = null;
    s.map.dispose();
    engine.dispose(s.lights);
    engine.dispose(s.tubes);
    s.done();
  }

  // ── every frame ───────────────────────────────────────────────────────
  const right = new THREE.Vector3(), up = new THREE.Vector3(), away = new THREE.Vector3(), basis = new THREE.Matrix4();
  /** The sign turns to whoever looks, everybody sees it from the front, and never quite lies on its back. */
  function face(s) {
    away.copy(engine.camera.position).sub(s.center);
    const flat = Math.hypot(away.x, away.z);
    away.y = clamp(away.y, -flat * 1.5 - 14, flat * 0.5);
    if (flat < 0.5) away.z += 1;
    away.normalize();
    right.set(away.z, 0, -away.x).normalize();
    up.crossVectors(away, right);
    basis.makeBasis(right, up, away);
    s.tubes.quaternion.setFromRotationMatrix(basis);
    s.tubes.position.copy(s.center).addScaledVector(away, -0.4);
    const u = s.lights.material.uniforms;
    u.uRight.value.copy(right); u.uUp.value.copy(up);
  }

  function begin(s) {
    s.begun = true;
    frame = 0;
    s.lights.visible = s.tubes.visible = true;
    app.audio.play('worlds:ignite-rise');
    s.told?.();
  }
  function aim(s) {
    s.door = doorOf(s.card);
    const g = s.lights.material.uniforms.uGoal.value;
    if (s.door) g.set(s.door.x, s.door.y + 4.4, s.door.z);
    s.goal = g;
  }
  function land(s) {
    s.landed = true;
    if (!s.door) return;
    const at = [s.goal.x, s.goal.y, s.goal.z];
    app.audio.play('coin:insert', { at });
    app.audio.play('marquee:ignite', { at });
    if (s.quiet) return;
    app.fx.burst('sparks', at, { color: '#ffc24d', count: 40, scale: 1.1 });
    app.fx.burst('embers', at, { color: '#ff9a3d', count: 40, scale: 1.8 });
  }

  function step(dt) {
    if (!show) {
      if (!waiting.length) return;
      const next = waiting.shift();
      try { show = make(next); } catch (err) { app.log.warn('The name could not rise:', err.message); next.done(); return; }
    }
    const s = show, t = s.t = (app.net.now() - s.at) / 1000;
    if (t < 0) return;
    if (!s.begun) begin(s);
    face(s);
    const u = s.lights.material.uniforms, { camera } = engine;
    u.uT.value = t;
    if (frame++ % 30 === 0) s.pixels = engine.stats().height;
    u.uPixels.value = s.pixels * camera.projectionMatrix.elements[5] * 0.5;
    u.uCenter.value.copy(s.center);
    if (s.quiet) {
      const v = smooth(t / CALM_IN) * smooth((CALM_LASTS - t) / CALM_OUT);
      u.uFade.value = v;
      s.tubes.material.uniforms.uPower.value = v;
      if (t > CALM_LASTS) drop(s);
      return;
    }
    const flyAt = RISE + HOLD;
    if (!s.formed && t >= RISE - 0.35) { s.formed = true; app.audio.play('marquee:ignite', { volume: 0.8 }); }
    if (t >= flyAt - 0.4) aim(s);                                                   // the ring may have given it a door only now
    u.uBeat.value = smooth((t - RISE) / 0.6) * smooth((flyAt - t) / 0.4);
    const pop = t > RISE - 0.3 ? 1 + 0.9 * Math.exp(-(t - RISE + 0.3) * 3) : 0;
    s.tubes.material.uniforms.uPower.value = pop * smooth((flyAt + 0.35 - t) / 0.7);
    if (!s.landed && t >= flyAt + 1.5) land(s);
    if (t > LASTS + 0.2) drop(s);
  }
  app.engine.onUpdate(step, 640);

  app.bus.on('world:leave', () => { for (const next of waiting.splice(0)) next.done(); if (show) drop(show); });

  return {
    /**
     * Lets a name rise. news: { card, by: { id, name }, at } with at on the server clock. Resolves when it is over, or when the city is left.
     * begun: called when it starts, which can be later when other names are up there. Whoever gives it lit this one, and theirs goes first.
     */
    rise(news, begun = null) {
      const lasts = (calm() ? CALM_LASTS : LASTS) * 1000, now = app.net.now();
      if (begun) {
        const at = Math.max(news.at, now, show ? show.at + lasts : now);
        waiting.forEach((next, i) => { next.at = Math.max(next.at, at + lasts * (i + 1)); });
        return new Promise(done => { waiting.unshift({ ...news, at, done, begun }); });
      }
      if (waiting.length >= QUEUE) return Promise.resolve();                        // everybody drops coins at once: the doors still show them all
      const free = waiting.length ? waiting.at(-1).at + lasts : show ? show.at + lasts : now;
      return new Promise(done => { waiting.push({ ...news, at: Math.max(news.at, now, free), done }); });
    },
    /** What is happening up there: { t, center, goal, quiet, wide } or null. The camera of the one who lit it follows this. */
    now: () => (show?.begun ? { t: show.t, center: show.center, goal: show.goal, quiet: show.quiet, wide: show.wide } : null),
    doorOf,
    FLY_AT: RISE + HOLD,
  };
}

/** The sound of many small lights going up: soft tines climbing through the key of the city over a breath of air. */
export function defineRise(audio) {
  audio.define('worlds:ignite-rise', {
    bus: 'sfx', volume: 0.7, seconds: 4.6, stereo: true, priority: 3,
    make(ctx, out, at) {
      const notes = [50, 57, 62, 64, 66, 69, 74, 76, 78, 81, 86, 88];
      notes.forEach((n, i) => {
        const t = at + 0.1 + i * 0.24, f = 440 * 2 ** ((n - 69) / 12), pan = ctx.createStereoPanner();
        pan.pan.value = (i % 2 ? 1 : -1) * 0.55;
        pan.connect(out);
        for (const [k, gain, d] of [[1, 0.16, 1.5], [2, 0.05, 0.8], [5.03, 0.015, 0.2]]) {
          const o = ctx.createOscillator(), g = ctx.createGain();
          o.frequency.value = f * k;
          g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
          o.connect(g).connect(pan);
          o.start(t); o.stop(t + d + 0.02);
        }
      });
      const n = Math.floor(ctx.sampleRate * 3.8), noise = ctx.createBuffer(1, n, ctx.sampleRate), d = noise.getChannelData(0);
      for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
      const src = ctx.createBufferSource(), band = ctx.createBiquadFilter(), g = ctx.createGain();
      src.buffer = noise;
      band.type = 'bandpass'; band.Q.value = 1.6;
      band.frequency.setValueAtTime(260, at); band.frequency.exponentialRampToValueAtTime(3400, at + 3.4);
      g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(0.1, at + 2.8); g.gain.linearRampToValueAtTime(0, at + 3.7);
      src.connect(band).connect(g).connect(out);
      src.start(at); src.stop(at + 3.8);
      return { stop(when) { src.stop(when); } };
    },
  });
}
