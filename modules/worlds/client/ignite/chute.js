// The way between worlds: you fall through a brass coin chute until the next world is ready, and not a moment longer.
// Closing takes as long as the kernel's plain fade, opening too; what lies between is only the loading itself.
const CLOSE_MS = 300, OPEN_MS = 520, CALM_CLOSE = 320, CALM_OPEN = 480;
const INK = '#0d1020';

const FRAG = /* glsl */`
varying vec2 vUv;
uniform float uGo, uHole, uAspect, uSpin;
uniform vec3 uEnd;
float hash(vec2 p) { p = fract(p * vec2(234.34, 435.345)); p += dot(p, p + 34.23); return fract(p.x * p.y); }
vec3 lamp(float k) {
  if (k < 0.5) return vec3(1.0, 0.55, 0.16);
  if (k < 0.7) return vec3(1.0, 0.16, 0.3);
  if (k < 0.86) return vec3(0.08, 0.76, 0.62);
  return vec3(0.24, 0.48, 1.0);
}
void main() {
  vec2 p = (vUv * 2.0 - 1.0) * vec2(uAspect, 1.0);
  float r0 = max(length(p), 0.02);
  // the tube bends: what is far away lies a little to the side
  float far0 = 1.0 / (1.0 + r0 * 3.2);
  vec2 bend = vec2(sin(uGo * 0.21), cos(uGo * 0.17)) * 0.2;
  vec2 q = p - bend * far0;
  float r = max(length(q), 0.012), z = 1.0 / r, v = z * 1.5 + uGo;
  float ang = atan(q.y, q.x) / 6.28318 + 0.5 + uGo * 0.006;
  float px = clamp(fwidth(z) * 1.5, 0.004, 0.6);

  // brushed brass, plates of two metres with rivets along their seams
  float brush = hash(vec2(floor(ang * 260.0), floor(v * 0.5))) * 0.5 + hash(vec2(floor(ang * 90.0), 3.0)) * 0.5;
  float plate = fract(v * 0.5), seam = smoothstep(0.0, 0.03 + px * 0.5, min(plate, 1.0 - plate));
  float sheen = pow(0.5 + 0.5 * cos((ang - 0.14) * 18.85), 5.0) * 0.8 + pow(0.5 + 0.5 * cos((ang + 0.31) * 12.566), 18.0) * 0.9;
  vec3 c = mix(vec3(0.085, 0.036, 0.012), vec3(0.2, 0.098, 0.03), brush) * (0.35 + sheen);
  vec2 rivet = vec2((fract(ang * 36.0) - 0.5) * 6.28318 / 36.0, (min(plate, 1.0 - plate) - 0.09) * 0.75);
  float stud = 1.0 - smoothstep(0.022, 0.034 + px * 0.2, length(rivet));
  c += vec3(0.5, 0.29, 0.1) * stud * (0.25 + sheen) * (1.0 - smoothstep(0.1, 0.5, px));
  c *= 0.25 + 0.75 * seam;

  // rings of bulbs rush past and light the wall around them
  float ring = fract(v / 7.0) * 7.0 - 3.5, near = exp(-ring * ring * 1.3);
  c += vec3(1.0, 0.56, 0.18) * near * (0.09 + sheen * 0.16 + stud * 0.3);
  vec2 bulb = vec2((fract(ang * 24.0) - 0.5) * 6.28318 / 24.0, ring * 0.7);
  c += vec3(1.0, 0.66, 0.26) * exp(-dot(bulb, bulb) / (0.0022 + px * px * 0.12)) * 2.3 / (1.0 + px * 6.0);

  // coin slots in the wall, some with a light behind them
  vec2 cell = vec2(ang * 12.0, v / 3.5), id = floor(cell), f = fract(cell) - 0.5;
  float lit = step(0.62, hash(id + 7.0));
  float slot = (1.0 - smoothstep(0.035, 0.05 + px * 0.1, abs(f.x))) * (1.0 - smoothstep(0.22, 0.25 + px * 0.2, abs(f.y)));
  c = mix(c, lamp(hash(id + 3.0)) * lit * 1.9, slot * (0.55 + 0.45 * lit));

  float deep = exp(-z * 0.13);
  c *= deep * 1.25;
  c += uEnd * (exp(-r * 5.5) * 0.75 + exp(-r * 15.0) * 0.7);

  // the coin that falls ahead of us
  vec2 k = (p - bend * 0.55 - vec2(0.0, 0.3 + 0.02 * sin(uGo * 0.9))) / 0.17;
  float turn = cos(uSpin), wide = max(abs(turn), 0.08);
  vec2 m = vec2(k.x / wide, k.y);
  float d = length(m), edge = fwidth(d) * 1.2;
  float disc = 1.0 - smoothstep(1.0 - edge, 1.0, d);
  if (disc > 0.0) {
    float rim = smoothstep(0.8, 0.84, d), light = 0.5 + 0.5 * turn * 0.7 + 0.25 * m.x * sign(turn);
    vec3 gold = mix(vec3(0.42, 0.21, 0.055), vec3(1.0, 0.6, 0.2), rim * 0.75 + 0.12) * (0.4 + light);
    vec2 pane = abs(m - vec2(0.0, -0.06)) - vec2(0.2, 0.24);
    float window = step(max(abs(pane.x), abs(pane.y)), 0.155);
    float first = step(0.0, m.x * sign(turn)) * step(m.y, -0.06);
    gold = mix(gold, mix(vec3(0.09, 0.04, 0.015), vec3(1.9, 1.3, 0.55), first), window);
    c = mix(c, gold, disc);
  }

  // the way in and the way out: an opening that shrinks into the depth and grows out of it again
  float open = uHole * uHole * (uAspect + 0.55), side = length(p);
  float edgeGlow = exp(-max(side - open, 0.0) * 13.0) * smoothstep(0.0, 0.06, uHole) * (1.0 - uHole * 0.7);
  c += vec3(1.0, 0.62, 0.24) * edgeGlow * 1.7;
  gl_FragColor = vec4(c, uHole <= 0.0 ? 1.0 : smoothstep(open - 0.015, open + 0.015, side));
}`;

const smooth = t => { const k = Math.min(1, Math.max(0, t)); return k * k * (3 - 2 * k); };
const sleep = ms => new Promise(done => { setTimeout(done, ms); });

export function createChute(app, c) {
  const { ui, engine } = app, { h } = ui, { THREE } = engine;
  const u = { uGo: { value: 0 }, uHole: { value: 1 }, uAspect: { value: 1.7 }, uSpin: { value: 0 }, uEnd: { value: new THREE.Color('#ff9a50') } }, warm = new THREE.Color('#ff9a50'), goal = new THREE.Color();
  let state = 'off', from = 1, since = 0, info = null, material = null, hum = null, words = null, warming = 0, plain = false;

  const { calm } = c;
  /** The first trip comes out of the title screen, which brings its own fall; and after a lost line nobody goes anywhere. */
  const quiet = way => calm() || !way?.from || (way.world && way.world.id === way.from.id);

  engine.pass({
    id: 'worlds.way', order: 45, enabled: () => state !== 'off' || warming > 0,
    render(ctx) {
      material ??= ctx.material(u, FRAG, { transparent: true });
      u.uAspect.value = ctx.width / ctx.height;
      if (state === 'off') { warming--; u.uHole.value = 1; }
      ctx.blend(material);
    },
  });

  engine.onUpdate(dt => {
    if (state === 'off') return;
    const t = performance.now() - since;
    if (state === 'closing') u.uHole.value = from * (1 - smooth(t / (CLOSE_MS * 0.92)));
    if (state === 'opening') u.uHole.value = smooth(t / OPEN_MS);
    u.uGo.value = (u.uGo.value + dt * 13) % 5000;
    u.uSpin.value += dt * 5.2;
    if (info?.world?.env?.horizon) goal.set(info.world.env.horizon).lerp(warm, 0.35); else goal.copy(warm);
    u.uEnd.value.lerp(goal, 1 - Math.exp(-dt * 4));
    say();
  }, 0);

  // ── where it goes ─────────────────────────────────────────────────────
  ui.hud({
    id: 'worlds-way', slot: 'center', modes: ['travel'],
    mount(el) {
      const name = h('div.worlds-way-name'), sub = h('div.worlds-way-sub');
      const box = h('div.worlds-way', { hidden: true, role: 'status' }, name, sub);
      el.append(box);
      words = { box, name, sub };
      return () => { words = null; };
    },
  });
  function say() {
    if (!words) return;
    const text = state === 'closed' || state === 'closing' ? info?.world?.name ?? '' : '';
    if (words.name.textContent === text) return;
    words.name.textContent = text;
    const by = info?.world?.ownerName;
    words.sub.textContent = text ? (by ? `BY ${by.toUpperCase()}` : 'YOU\'VE GOT NEXT') : '';
    words.box.hidden = !text;
  }

  function end() {
    state = 'off';
    info = null;
    hum?.stop(250);
    hum = null;
    ui.root.classList.remove('worlds-falling');
    say();
  }

  app.travel.transition({
    async leave(way) {
      info = way;
      plain = quiet(way);
      if (plain) { await ui.fade(1, CALM_CLOSE, INK); return; }
      from = state === 'off' ? 1 : u.uHole.value;                // turned round while it was still opening
      if (state === 'off') u.uGo.value = Math.random() * 900;
      since = performance.now();
      state = 'closing';
      ui.root.classList.add('worlds-falling');
      hum ??= app.audio.loop('worlds:way-roll', { volume: 0.8 });
      const mine = since;
      await sleep(CLOSE_MS);
      if (since === mine) { state = 'closed'; u.uHole.value = 0; }
    },
    async arrive(way) {
      if (plain || state === 'off') { if (state !== 'off') end(); await ui.fade(0, CALM_OPEN, INK); info = null; return; }
      info = way;
      since = performance.now();
      state = 'opening';
      hum?.stop(420);
      hum = null;
      app.audio.play('coin:one', { volume: 0.8 });
      say();
      const mine = since;
      await sleep(OPEN_MS);
      if (since === mine && state === 'opening') end();
    },
  });

  // The first draw of a shader costs a moment. It is spent quietly some seconds after arriving, not in the middle of the first fall.
  app.bus.once('world:enter', () => setTimeout(() => { if (state === 'off') warming = 1; }, 2500));

  return { get state() { return state; } };
}

/** A coin rolling down a brass tube: a low rush, the ring of the metal, and the seams of the plates under it. */
export function defineRoll(audio) {
  audio.define('worlds:way-roll', {
    bus: 'sfx', volume: 0.55, seconds: 2.4, loop: true, stereo: true, priority: 2,
    make(ctx, out, at) {
      const span = 4, n = Math.floor(ctx.sampleRate * span), noise = ctx.createBuffer(1, n, ctx.sampleRate), d = noise.getChannelData(0), started = [];
      for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
      for (const [f, q, gain, pan] of [[240, 0.8, 0.5, 0], [1450, 5, 0.12, -0.5], [2180, 7, 0.09, 0.5]]) {
        const src = ctx.createBufferSource(), band = ctx.createBiquadFilter(), g = ctx.createGain(), side = ctx.createStereoPanner();
        src.buffer = noise;
        band.type = 'bandpass'; band.frequency.value = f; band.Q.value = q;
        g.gain.value = gain; side.pan.value = pan;
        src.connect(band).connect(g).connect(side).connect(out);
        src.start(at); src.stop(at + span);
        started.push(src);
      }
      for (let i = 0; i * 0.15 < span - 0.2; i++) {
        const t = at + i * 0.15, side = ctx.createStereoPanner();
        side.pan.value = Math.sin(i * 1.3) * 0.5;
        side.connect(out);
        for (const [f, gain, len] of [[1980 + (i % 4) * 160, 0.05, 0.09], [3120 + (i % 3) * 210, 0.025, 0.05], [310, 0.09, 0.04]]) {
          const o = ctx.createOscillator(), g = ctx.createGain();
          o.frequency.value = f;
          g.gain.setValueAtTime(gain * (i % 2 ? 0.6 : 1), t); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
          o.connect(g).connect(side);
          o.start(t); o.stop(t + len);
          started.push(o);
        }
      }
      return { stop(when) { for (const s of started) s.stop(when); } };
    },
  });
}
