// The dark of the great evening and the light after it. One pass over the picture, which asks the depth where every point of it stands: the lamps go out house by
// house towards the coin, every cable that falls gives its third of the city back, and in the end the light runs from the coin outwards. Nothing in the city is
// touched: when this pass does not run, every lamp burns. It works before the bloom, so a lamp that is off has no halo. Owner: L19.
import { NIGHT, SHOW, STANDS } from '../../shared/great.js';

const PASS = 32;                              // right after the light of the arrival (hub/client/voice/arrival.js), which works the same way
const FAR = 330;                              // metres from the coin to the last lamp one can see
const THIRD_S = 3.4, THIRD_TO = 340;          // one third of the city comes back: seconds, and metres it runs from its stand
const POOLS = 8, WIRES = 3;
const LAMPS = 10;                             // real lamps in the plaza for the one minute

const FRAGMENT = /* glsl */`
varying vec2 vUv;
uniform sampler2D tInput;
uniform highp sampler2D tDepth;
uniform mat4 uBack;
uniform vec3 uGlass, uSign;                   // uSign: the board between the towers has no windows
uniform float uNight, uWave, uSoft, uBoost, uLag, uFlare, uHold, uPanes;      // uHold: what is left of the thirds; uPanes: how many of the dark windows burn
uniform vec4 uStand[${STANDS.length}];       // x, z of the stand, how far its light has come (-1: not at all)
uniform vec4 uPool[${POOLS}];                // places that keep a little light, and how far it reaches
uniform float uGlow[${POOLS}];
uniform vec4 uFrom[${WIRES}];                // the three cables; w: how much one sees of them
uniform vec3 uTo[${WIRES}];
float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
void main() {
  vec3 c = texture2D(tInput, vUv).rgb;
  float z = texture2D(tDepth, vUv).x, on, flare = 0.0;
  vec4 h = uBack * vec4(vec3(vUv, z) * 2.0 - 1.0, 1.0);
  vec3 p = h.xyz / h.w;
  if (z >= 1.0) p = uGlass + normalize(p - uGlass) * ${FAR.toFixed(1)};       // the sky goes with the farthest street under it
  vec2 g = p.xz - uGlass.xz;
  float r = length(g), late = (hash(floor(p.xz / 11.0) + 3.0) - 0.5) * 0.7 + (hash(floor(p.xz / 3.0) + floor(p.y / 3.0) * 7.0) - 0.5) * 0.3;
  if (z >= 1.0) late = 0.0;
  on = 1.0 - smoothstep(-5.0, 5.0, r + late * uLag - uNight);
  vec2 way = g / max(r, 0.01);
  for (int i = 0; i < ${STANDS.length}; i++) {
    if (uStand[i].z < 0.0) continue;
    float third = smoothstep(0.42, 0.495, dot(way, normalize(uStand[i].xy - uGlass.xz)) + (z >= 1.0 ? 0.0 : late * 0.05)) * smoothstep(8.0, 13.0, r);
    float lit = smoothstep(0.0, 9.0, uStand[i].z - distance(p.xz, uStand[i].xy) + late * 34.0) * step(0.5 + late, uHold);
    flare = max(flare, third * lit * (1.0 - lit) * 4.0);
    on = max(on, third * lit);
  }
  if (uWave >= 0.0) {
    float lit = smoothstep(0.0, 10.0, uWave - length(vec3(g, (p.y - uGlass.y - 20.0) * 0.6)) + late * min(uWave, 90.0) * 0.45);
    flare = max(flare, lit * (1.0 - lit) * 4.0);
    on = max(on, lit);
  }
  if (uSoft >= 0.0) { on = max(on, uSoft); flare = 0.0; }
  float open = on;
  for (int i = 0; i < ${POOLS}; i++) if (uGlow[i] > 0.0) on = max(on, uGlow[i] * (1.0 - smoothstep(uPool[i].w * 0.4, uPool[i].w, distance(p, uPool[i].xyz))));
  if (z < 1.0) for (int i = 0; i < ${WIRES}; i++) if (uFrom[i].w > 0.0) {
    vec3 a = p - uFrom[i].xyz, b = uTo[i] - uFrom[i].xyz;
    on = max(on, uFrom[i].w * (1.0 - smoothstep(0.7, 1.7, length(a - b * clamp(dot(a, b) / dot(b, b), 0.0, 1.0)))));
  }
  float l = dot(c, vec3(0.3, 0.55, 0.15));
  vec3 night = min(l, 0.6) * vec3(0.075, 0.085, 0.14) + vec3(0.0014, 0.0017, 0.0036);
  if (z >= 1.0) night = c * vec3(0.10, 0.10, 0.17);
  c = mix(night, c, on) + c * vec3(1.0, 0.72, 0.4) * flare * uFlare;
  c += c * vec3(1.0, 0.8, 0.52) * uBoost * smoothstep(0.25, 1.1, l) * open;
  if (uPanes > 0.0) {                                                     // the minute: every dark window of the towers, too, and the sky over them takes the colour
    if (z >= 1.0) c += vec3(1.0, 0.42, 0.14) * uBoost * 0.42 * open * exp(-max(0.0, normalize(p - cameraPosition).y) * 4.5);
    else {
      vec3 n = abs(normalize(cross(dFdx(p), dFdy(p))));
      if (r > 80.0 && n.y < 0.3 && p.y > uGlass.y + 21.5 && distance(p, uSign) > 24.0) {
        vec2 q = n.x > n.z ? p.zy : p.xy, cell = floor(q), f = abs(fract(q) - 0.5), w = fwidth(q);
        float pane = (1.0 - smoothstep(0.26 - w.x, 0.26 + w.x, f.x)) * (1.0 - smoothstep(0.32 - w.y, 0.32 + w.y, f.y)), key = hash(cell + floor((n.x > n.z ? p.x : p.z) * 0.25) * 17.0);
        c += mix(vec3(1.0, 0.62, 0.26), vec3(1.0, 0.8, 0.5), fract(key * 7.0)) * pane * step(key, uPanes) * (0.5 + 0.5 * fract(key * 13.0)) * (1.0 - smoothstep(0.15, 0.5, l)) * open;
      }
    }
  }
  gl_FragColor = vec4(c, 1.0);
}`;

const clamp = (v, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v)), smooth = k => k * k * (3 - 2 * k);

export function createNight(folk) {
  const { app } = folk, { engine } = app, { THREE } = engine, arr = (n, make) => ({ value: Array.from({ length: n }, make) });
  const u = {
    tInput: { value: null }, tDepth: { value: null }, uBack: { value: new THREE.Matrix4() }, uGlass: { value: new THREE.Vector3() }, uSign: { value: new THREE.Vector3(0, -1e4, 0) },
    uNight: { value: 1e4 }, uWave: { value: -1 }, uSoft: { value: -1 }, uBoost: { value: 0 }, uLag: { value: 26 }, uFlare: { value: 0.8 }, uHold: { value: 1 }, uPanes: { value: 0 },
    uStand: arr(STANDS.length, () => new THREE.Vector4(0, 0, -1, 0)), uPool: arr(POOLS, () => new THREE.Vector4()), uGlow: arr(POOLS, () => 0),
    uFrom: arr(WIRES, () => new THREE.Vector4()), uTo: arr(WIRES, () => new THREE.Vector3()),
  };
  let board = null, material = null, on = false, sky = null, lamps = false, dark = 0;

  engine.pass({
    id: 'folk.great', order: PASS, enabled: () => on,
    render(ctx) {
      const { camera } = engine;
      u.uBack.value.multiplyMatrices(camera.matrixWorld, camera.projectionMatrixInverse);
      ctx.apply(material);
    },
  });

  /** Real lamps for the minute: their light falls on the ground and on everybody who stands there. */
  function plaza(want, glass) {
    if (want === lamps) return;
    lamps = want;
    for (let i = 0; i < LAMPS; i++) { const a = i / LAMPS * Math.PI * 2 + 0.3, r = i % 2 ? 13 : 24; app.voxels.emitter(`folk.great:${i}`, want ? [glass.x + Math.cos(a) * r, glass.y + 4, glass.z + Math.sin(a) * r] : null, [15, 12, 7], { wave: folk.flashes() }); }
  }
  function brighter(want) {
    if (want === Boolean(sky)) return;
    if (want) sky = engine.env.override('folk.great', { bloom: 1.9, ambient: 0.75, fogDensity: 0.003 }, { priority: 25, fade: 4 }); else { sky(); sky = null; }
  }

  return {
    ready() { material ??= engine._screen(u, FRAGMENT); },
    /** Something with the shader on it, for the kernel to prepare while nobody is in a hurry. */
    sample() { this.ready(); return new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material); },
    /**
     * Every frame of the evening. state: GREAT.state. now: server time. pools: [{ x, y, z, r, k }] places that keep some light, k how much. wires: [{ a, b, k }].
     */
    draw(state, glass, now, pools, wires) {
      this.ready();
      if (!board && (board = app.props.all('hub:sign-board')[0] ?? null)) u.uSign.value.set(board.x, board.y, board.z);
      const { phase, at } = state, t = now - at, soft = folk.calm() || !folk.flashes();
      let night = 0, wave = -1, calm = -1, boost = 0;
      if (phase === 'gather') night = 1e4;
      else if (phase === 'dark') { const k = clamp(t / NIGHT.lamps); night = k < 1 ? FAR * (1 - k) ** 1.35 - 12 * k : -60; if (soft) { calm = 1 - smooth(k); night = -60; } }
      else if (phase === 'lost') { const k = clamp((t - 1500) / 11000); night = -20 + (FAR + 60) * k ** 1.6; if (soft) { calm = smooth(k); night = -60; } }
      else {
        night = -60;
        if (phase === 'light') {
          const k = clamp((t - SHOW.wave) / (SHOW.lit - SHOW.wave));
          if (soft) calm = smooth(k); else wave = t < SHOW.wave ? -1 : 4 + (FAR + 60) * (0.35 * k + 0.65 * k ** 2.2);
          boost = clamp((t - SHOW.wave) / 6000) * clamp((SHOW.puff + 9000 - t) / 7000) * 0.7;
        }
      }
      u.uHold.value = phase !== 'light' ? 2 : 1.6 * clamp((SHOW.ground + 450 - t) / 450);          // the meter hits the ground, and what burned already goes out with it
      u.uPanes.value = boost > 0 ? clamp((t - SHOW.wave - 2500) / 14000) * clamp((SHOW.puff + 9000 - t) / 7000) * 0.86 : 0;      // one window after the other, a quarter of a minute long
      u.uGlass.value.set(glass.x, glass.y, glass.z);
      u.uNight.value = night; u.uWave.value = wave; u.uSoft.value = calm; u.uBoost.value = boost;
      u.uLag.value = phase === 'lost' ? 90 : 34;                             // one lamp after the other
      u.uFlare.value = soft ? 0 : phase === 'light' ? 1.5 : 0.8;
      STANDS.forEach((s, i) => {
        const since = state.stands[i] ? (now - state.stands[i]) / 1000 / THIRD_S : -1;
        u.uStand.value[i].set(glass.x + s.x, glass.z + s.z, since < 0 ? -1 : soft && since < 0.1 ? 0 : clamp(since) ** 1.7 * THIRD_TO, 0);
      });
      for (let i = 0; i < POOLS; i++) { const p = pools[i]; u.uGlow.value[i] = p ? p.k : 0; if (p) u.uPool.value[i].set(p.x, p.y, p.z, p.r); }
      for (let i = 0; i < WIRES; i++) { const w = wires[i]; u.uFrom.value[i].set(w?.a[0] ?? 0, w?.a[1] ?? 0, w?.a[2] ?? 0, w?.k ?? 0); if (w) u.uTo.value[i].set(w.b[0], w.b[1], w.b[2]); }
      on = phase !== 'gather' && !(phase === 'lost' && t > 12800) && !(phase === 'light' && t > SHOW.puff + 9000);
      const minute = phase === 'light' && t > SHOW.wave && t < SHOW.puff + 6000;
      plaza(minute, glass); brighter(minute);
      // for whoever stands here: how dark it is, and how far the light has come
      dark = phase === 'dark' ? clamp(t / NIGHT.lamps) : phase === 'lost' ? 1 - clamp(t / 9000) : phase === 'light' ? (t < SHOW.wave ? 1 : 0) : phase === 'gather' ? 0 : 1 - state.stands.filter(Boolean).length / 3 * 0.6;
      return { night, wave };
    },
    get dark() { return dark; },
    clear() { on = false; dark = 0; board = null; plaza(false); brighter(false); },
    /** For tests. */
    state: () => ({ on, night: u.uNight.value, wave: u.uWave.value, soft: u.uSoft.value, boost: u.uBoost.value, thirds: u.uStand.value.map(v => v.z) }),
  };
}
