// How people come and go, seen by everybody who is there. A small lit window opens in the air and the body is put together in front of it,
// out of small panes of light, from the shoes up. Whoever leaves is taken apart again, and the window folds into a line of light.
// Who wants less movement sees the window light up and fade, and nothing that sweeps.
import { ORDER } from '../../../../shared/constants.js';

const MOST = 8;                                      // windows at once, all in one draw call
const FAR = 70;                                      // metres: farther away it is not worth a window
const COME = 1.55, GO = 1, CALM = 1.1, QUICK = 0.45; // seconds
const BEHIND = 0.42;                                 // metres between the body and its window
const LANDING = 0.3;                                 // seconds the picture needs to clear when we arrive ourselves
const WARM = '#ffd27a';

const clamp = v => (v < 0 ? 0 : v > 1 ? 1 : v), ramp = (a, b, v) => { const k = clamp((v - a) / (b - a)); return k * k * (3 - 2 * k); };

/**
 * One moment of a window: tall (0 a point .. 1 a line as high as the window), wide (0 a line .. 1 open), light, body (how much of it is there).
 * kind: 'come', 'go', 'calm' (somebody comes) or 'gone' (somebody leaves), the last two without movement.
 */
export function momentOf(kind, t, out = {}) {
  out.tall = out.wide = out.light = 1;
  if (kind === 'come') {
    out.tall = ramp(0, 0.16, t) * (1 - ramp(COME - 0.2, COME, t));
    out.wide = ramp(0.1, 0.4, t) * (1 - ramp(COME - 0.45, COME - 0.16, t));
    out.body = clamp((t - 0.28) / (COME - 0.68));
  } else if (kind === 'go') {
    out.tall = 1 - ramp(GO - 0.28, GO, t);
    out.wide = ramp(0, 0.16, t) * (1 - ramp(0.5, 0.76, t));
    out.body = 1 - clamp((t - 0.06) / 0.54);
  } else {
    out.light = ramp(0, 0.25, t) * (1 - ramp(CALM - 0.5, CALM, t)) * 0.7;
    out.body = kind === 'calm' ? 1 : 0;
  }
  return out;
}
export const lengthOf = kind => (kind === 'come' ? COME : kind === 'go' ? GO : CALM);

/** A budget for busy moments: `most` at once, and then one more every `every` seconds. take(now) says whether this one may be shown. */
export function createBudget(most, every) {
  let left = most, last = 0;
  return { take(now) { left = Math.min(most, left + Math.max(0, now - last) / every); last = now; if (left < 1) return false; left--; return true; } };
}

// ── the window ────────────────────────────────────────────────────────────
const VERT = /* glsl */`
attribute vec4 wAt;       // feet of the body, and light
attribute vec4 wLook;     // colour, and how wide it is open
attribute float wTall;
uniform float uFogDensity;
varying vec2 vPos;
varying vec4 vLook;
varying vec2 vLight;
void main() {
  gl_Position = vec4(0.0, 0.0, 2.0, 1.0);
  if (wAt.w <= 0.0) return;
  vec3 to = cameraPosition - wAt.xyz;
  vec2 flat_ = normalize(to.xz + vec2(1e-4, 0.0));
  vPos = vec2(position.x * 1.25, position.y * 1.75 + 1.3);
  vec3 p = wAt.xyz + vec3(flat_.y, 0.0, -flat_.x) * vPos.x + vec3(0.0, vPos.y, 0.0) - vec3(flat_.x, 0.0, flat_.y) * ${BEHIND};
  vLook = wLook;
  vLight = vec2(wAt.w * exp(-pow(length(to) * uFogDensity, 1.35)), wTall);
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
}`;

const FRAG = /* glsl */`
varying vec2 vPos;
varying vec4 vLook;
varying vec2 vLight;
const float HALF = 0.66, SILL = 0.1, ARCH = 1.72;       // metres: half the width, lower edge, where the round top begins
float bar(float d, float r) { float aa = max(fwidth(d), 1e-4); return smoothstep(r + aa, r - aa, abs(d)); }
void main() {
  float open = max(vLook.w, 0.012), x = abs(vPos.x), y = vPos.y;
  // Distance to the frame in metres; the round top is an ellipse while the window is not fully open.
  vec2 q = vec2(x / open, max(y - ARCH, 0.0));
  float k = length(q), top = (k / HALF - 1.0) * HALF * length(vec2(q.x * open, q.y) / max(k, 1e-3));
  float d = y > ARCH ? top : max(x - HALF * open, SILL - y);
  if (y < SILL) d = length(vec2(max(x - HALF * open, 0.0), SILL - y));
  float reach = abs(y - 1.24) - 1.2 * vLight.y, there = smoothstep(0.05, -0.05, reach);    // the line grows from its middle
  float inside = smoothstep(0.01, -0.01, d) * vLook.w;
  float frame = bar(d, 0.03), bars = max(bar(x, 0.016) * step(SILL, y), max(bar(y - ARCH, 0.018), bar(y - 0.93, 0.016))) * inside;
  vec3 warm = mix(vec3(1.0, 0.5, 0.13), vLook.rgb, 0.08), hot = mix(vLook.rgb, vec3(1.0, 0.86, 0.6), 0.3);  // lamplight behind the glass, the frame in the colour of the person
  float pane = 0.5 + 0.35 * smoothstep(2.3, 0.2, y);
  if (vPos.x > 0.0 && y < 0.93) pane += 0.75;                                              // one pane is always lit
  vec3 c = warm * pane * inside * (1.0 - bars);
  c += hot * (frame * 2.3 + bars * 1.1);
  c += vLook.rgb * exp(-max(d, 0.0) * 6.5) * (1.0 - inside) * 0.34 * smoothstep(1.25, 0.8, x) * smoothstep(-0.4, 0.05, y) * smoothstep(3.0, 2.55, y);
  float a = there * vLight.x;
  gl_FragColor = vec4(c * a, clamp(inside * 0.42 + frame * 0.6, 0.0, 1.0) * a);
}`;

function createWindows({ THREE, scene, uniforms }) {
  const at = new Float32Array(MOST * 4), look = new Float32Array(MOST * 4), tall = new Float32Array(MOST), g = new THREE.InstancedBufferGeometry(), used = new Array(MOST).fill(false), color = new THREE.Color();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  for (const [name, data, size] of [['wAt', at, 4], ['wLook', look, 4], ['wTall', tall, 1]]) g.setAttribute(name, new THREE.InstancedBufferAttribute(data, size).setUsage(THREE.DynamicDrawUsage));
  g.instanceCount = MOST;
  const mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
    name: 'avatars-window', vertexShader: VERT, fragmentShader: FRAG, uniforms: { uFogDensity: uniforms.uFogDensity }, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
  }));
  mesh.name = 'avatars-windows';
  mesh.frustumCulled = mesh.visible = false;
  mesh.renderOrder = 890;
  scene.add(mesh);
  return {
    claim() { const i = used.indexOf(false); if (i >= 0) used[i] = true; return i; },
    put(i, x, y, z, tone, m) {
      color.set(tone);
      at.set([x, y, z, m.light], i * 4);
      look.set([color.r, color.g, color.b, m.wide], i * 4);
      tall[i] = m.tall;
    },
    free(i) { if (i < 0) return; used[i] = false; at[i * 4 + 3] = 0; },
    flush() {
      mesh.visible = used.includes(true);
      for (const name of ['wAt', 'wLook', 'wTall']) g.attributes[name].needsUpdate = true;
    },
  };
}

/** Tines with a breath of air. notes: [seconds, Hz, volume, length]. */
const chime = (notes, air) => (ctx, out, at) => {
  for (const [t, f, volume, length] of notes) for (const [ratio, part, life] of [[1, 1, 1], [2, 0.18, 0.5], [5.03, 0.06, 0.12]]) {
    const osc = ctx.createOscillator(), gain = ctx.createGain();
    osc.frequency.value = f * ratio;
    gain.gain.setValueAtTime(0, at + t);
    gain.gain.linearRampToValueAtTime(volume * part, at + t + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0004, at + t + length * life);
    gain.gain.linearRampToValueAtTime(0, at + t + length * life + 0.01);
    osc.connect(gain).connect(out);
    osc.start(at + t);
    osc.stop(at + t + length * life + 0.02);
  }
  const [low, high, volume, length] = air, noise = ctx.createBufferSource(), filter = ctx.createBiquadFilter(), gain = ctx.createGain(), n = Math.floor(ctx.sampleRate * length), buffer = ctx.createBuffer(1, n, ctx.sampleRate), d = buffer.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
  noise.buffer = buffer;
  filter.type = 'bandpass';
  filter.Q.value = 1.4;
  filter.frequency.setValueAtTime(low, at);
  filter.frequency.exponentialRampToValueAtTime(high, at + length);
  gain.gain.setValueAtTime(0, at);
  gain.gain.linearRampToValueAtTime(volume, at + length * 0.45);
  gain.gain.linearRampToValueAtTime(0, at + length);
  noise.connect(filter).connect(gain).connect(out);
  noise.start(at);
};

export function createArrivals(app) {
  const { engine, bus, fx, audio } = app, { scene } = engine, windows = createWindows(engine), shows = new Map(), moment = {}, comes = createBudget(4, 0.6), goes = createBudget(4, 0.6);
  audio.define('avatars:arrive', { soon: true, bus: 'sfx', volume: 0.42, seconds: 1.7, near: 4, far: 46, jitter: 0.01, make: chime([[0.02, 587.33, 0.2, 0.9], [0.13, 880, 0.2, 1.1], [0.3, 1174.66, 0.13, 1.2]], [500, 2600, 0.07, 0.5]) });
  audio.define('avatars:leave', { bus: 'sfx', volume: 0.36, seconds: 1.3, near: 4, far: 46, jitter: 0.01, make: chime([[0, 880, 0.17, 0.6], [0.14, 587.33, 0.18, 0.9]], [2400, 380, 0.07, 0.6]) });
  fx.define('avatars:motes', [
    { shape: 'soft', count: 12, color: ['tint', 'tint', '#fff0c8'], base: WARM, glow: 2, life: [0.7, 1.5], size: [0.012, 0.028], grow: 0.4, speed: [0.1, 0.5], cone: 0.7, lift: 0.7, radius: 0.5, drag: 0.8, extra: 0.2 },
    { shape: 'wave', count: 1, color: 'tint', base: WARM, glow: 0.8, life: [0.7, 0.7], size: [0.22, 0.22], grow: 3.6, speed: [0, 0] },
  ]);

  const calm = () => app.ui.root.classList.contains('calm');
  const away = p => { const c = engine.camera.position; return Math.hypot(p.x - c.x, p.y - c.y, p.z - c.z); };

  /** Ends a show. Whatever happens, somebody who is here is seen whole afterwards, and somebody who left is gone. */
  function end(show) {
    if (shows.get(show.id) === show) shows.delete(show.id);
    windows.free(show.slot);
    if (show.kind === 'go' || show.kind === 'gone') { show.avatar.object.removeFromParent(); show.avatar.dispose(); } else show.avatar.appear?.(1, show.color);
  }
  function begin(p, kind, more = {}) {
    const old = shows.get(p.id);
    if (old) end(old);
    const show = { id: p.id, player: p, avatar: p.avatar, color: p.color || WARM, kind, t: 0, slot: -1, x: p.x, y: p.y, z: p.z, quick: false, told: false, body: true, ...more };
    shows.set(p.id, show);
    return show;
  }

  function arrive(p, wait = 0) {
    if (!p?.avatar?.appear || away(p) > FAR) return;
    if (calm()) { if (comes.take(engine.time)) begin(p, 'calm', { slot: windows.claim(), t: -wait }); return; }
    const slot = comes.take(engine.time) ? windows.claim() : -1;           // in a rush most people just appear, quickly and without a sound
    begin(p, 'come', { slot, quick: slot < 0, t: -wait });
    p.avatar.appear(0, p.color || WARM);
  }

  /**
   * The kernel takes the figure away as soon as this event is over. We pick it up again for one second: a disposed three.js mesh is simply
   * sent to the graphics card anew, and it is disposed for good at the end.
   */
  function depart(p) {
    const old = shows.get(p.id);
    if (old) end(old);
    if (p.me || !p.avatar?.appear || away(p) > FAR || !goes.take(engine.time)) return;
    const slot = windows.claim();
    if (slot >= 0) begin(p, calm() ? 'gone' : 'go', { slot, body: false });
  }

  function step(show, dt) {
    const { avatar, slot } = show, here = show.kind === 'come' || show.kind === 'calm', p = here ? app.players.get(show.id) : null;
    if (here && (!p || p.avatar !== avatar)) { shows.delete(show.id); windows.free(slot); return; }     // left again, or was given a new body
    show.t += dt;
    if (show.t < 0) return;
    if (here) { show.x = p.x; show.y = p.y; show.z = p.z; }
    if (!show.told) {
      show.told = true;
      if (slot >= 0) {
        const at = [show.x, show.y + 0.08, show.z];
        audio.play(here ? 'avatars:arrive' : 'avatars:leave', { at });
        if (show.kind === 'come') fx.burst('avatars:motes', at, { color: show.color });
      }
    }
    if (show.quick) {
      avatar.appear(clamp(show.t / QUICK), show.color);
      if (show.t >= QUICK) end(show);
      return;
    }
    momentOf(show.kind, show.t, moment);
    if (show.kind === 'go') {
      if (!show.body && moment.body > 0) { show.body = true; scene.add(avatar.object); }
      avatar.appear(moment.body, show.color);
      if (moment.body <= 0) avatar.object.visible = false;
    } else if (show.kind === 'come') avatar.appear(moment.body, show.color);
    windows.put(slot, show.x, show.y, show.z, show.color, moment);
    if (show.t >= lengthOf(show.kind)) end(show);
  }

  engine.onUpdate(dt => {
    if (!shows.size) return;
    for (const show of [...shows.values()]) {
      try { step(show, dt); } catch (err) { end(show); throw err; }
    }
    windows.flush();
  }, ORDER.FX);

  /** Seen by everybody the moment somebody has chosen who he is. In the first person one would only stand inside of the light. */
  app.net.on('avatars.fresh', ({ user }) => { const p = app.players.get(user); if (p && !(p.me && app.camera.mode === 'first')) arrive(p, p.me ? LANDING : 0); });
  bus.on('player:join', ({ player }) => arrive(player));
  bus.on('player:leave', ({ player }) => depart(player));
  // Our own arrival begins when the curtain opens. It stays closed after world:enter until the shaders are built, and the show would be over behind it.
  let arriving = false;
  bus.on('world:enter', () => { arriving = true; });
  bus.on('world:shown', () => {
    if (!arriving) return;                            // the picture came back without a new world: a journey was refused
    arriving = false;
    if (app.camera.mode !== 'first') arrive(app.players.get(app.store.get('me')?.id), LANDING);
  });
  bus.on('world:leave', () => { for (const show of [...shows.values()]) end(show); windows.flush(); });

  return {
    /** Is this body still being put together? Then its name waits as well. */
    building(userId) { const show = shows.get(userId); return !!show && show.kind === 'come' && !show.quick && show.t < 0.95; },
  };
}
