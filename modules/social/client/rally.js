// The Rally as people see it: the call, the way there, and the light over the place. Owner: W10.3.
//
// callRally(c) calls my Row to where I stand. The page of the Row does it with app.bus.emit('social:rally:call').
import { drawBanner } from './banner-draw.js';
import { brightness, cleanLook } from '../shared/banner.js';
import { TIME } from '../shared/messages.js';
import { ORDER } from '../../../shared/constants.js';

const KEY = 'social.rally.';
const HEIGHT = 190;                      // metres: above every roof a world can have
const RISE = 1.6, FADE = 1.8;            // seconds
const LAMP = 13;                         // block light that pools around the foot, 0..15
const FRESH = 6000;                      // ms: younger than this, a Rally has just been called and the horn is heard
const AGAIN = 3500;                      // ms until the card comes back when the way there was blocked

// ── the light ─────────────────────────────────────────────────────────────
// A column of light has no surface, so nothing here has an edge: one upright card that always turns to the eye, brightest in the middle and
// gone before its rim, with slow threads in the two colours of the Row, and a disc on the ground.
const COLUMN_VERTEX = /* glsl */`
uniform vec3 uFoot;
uniform float uGrow;
varying vec2 vUse;                 // x: -1..1 across, y: metres above the ground
varying float vWide;
varying float vFar;
void main() {
  vec2 to = cameraPosition.xz - uFoot.xz;
  float far = max(length(to), 0.001);
  vWide = 4.2 + far * 0.075;                                         // a distant light spreads in the air, and in the eye
  vUse = vec2(position.x, position.y * ${HEIGHT.toFixed(1)} * uGrow);
  vFar = far;
  vec3 at = uFoot + vec3(to.y, 0.0, -to.x) / far * position.x * vWide + vec3(0.0, vUse.y, 0.0);
  gl_Position = projectionMatrix * viewMatrix * vec4(at, 1.0);
}`;
const COLUMN_FRAGMENT = /* glsl */`
uniform vec3 uOne, uTwo;
uniform float uTime, uPower, uGrow, uFogDensity, uNight;
varying vec2 vUse;
varying float vWide;
varying float vFar;
float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
}
void main() {
  float x = vUse.x, y = vUse.y, m = x * vWide, top = ${HEIGHT.toFixed(1)} * uGrow;
  float sway = (noise(vec2(y * 0.05 - uTime * 0.25, 3.0)) - 0.5) * 0.5;
  float rim = 1.0 - x * x;
  rim *= rim;
  float d = (m - sway * 0.45) / (0.26 + vFar * 0.0105), heart = 1.0 / (1.0 + d * d);                       // wide, soft shoulders: a tube would have a wall
  heart *= heart;
  float air = exp(-sqrt(m * m + 0.12) / (1.15 + vFar * 0.02));
  float threads = noise(vec2(m * 1.7 + sway * 2.0, y * 0.11 - uTime * 0.55)) * 0.65 + noise(vec2(m * 4.1 - sway, y * 0.23 - uTime * 0.9)) * 0.35;
  threads = mix(1.0, 0.25 + 1.5 * threads, smoothstep(2.5, 9.0, vFar) * smoothstep(170.0, 60.0, vFar));
  float weave = 0.5 + 0.5 * sin(y * 0.16 - uTime * 0.7 + m * 0.4);
  vec3 tone = mix(uOne, uTwo, weave * 0.85);
  vec2 grid = vec2(m * 1.5, y * 0.75 - uTime * 0.7), cell = floor(grid);                       // dust that rises in the light
  vec2 off = fract(grid) - 0.5 - (vec2(hash(cell), hash(cell + 7.7)) - 0.5) * 0.6;
  float dust = step(0.72, hash(cell + 3.1)) * smoothstep(0.075, 0.0, length(off * vec2(0.67, 1.33))) * smoothstep(45.0, 12.0, vFar) * exp(-abs(m) * 0.7);
  float tall = exp(-y / 120.0) * smoothstep(top, top * 0.45, y) * mix(0.35, 1.0, smoothstep(0.0, 2.2, y)) * (1.0 + 0.8 * exp(-y / 5.0));
  float close = mix(0.22, 1.0, smoothstep(0.8, 6.0, vFar));                                 // whoever stands inside still sees the world
  float fog = exp(-pow(vFar * uFogDensity * 0.42, 1.35)), day = mix(1.9, 1.0, uNight) * mix(1.0, 1.9, smoothstep(30.0, 150.0, vFar));   // it is a beacon: the city must not swallow it
  vec3 c = (tone * (air * 0.4 + heart * 0.34) * threads + mix(tone, vec3(1.0), 0.6) * heart * heart * 0.45 * mix(1.0, threads, 0.7) + mix(tone, vec3(1.0), 0.5) * dust * 1.6);
  gl_FragColor = vec4(c * rim * tall * close * fog * day * uPower, 0.0);
}`;

const DISC = 9;                          // metres from the middle of the ground light to its end
const DISC_VERTEX = /* glsl */`
uniform vec3 uFoot;
varying vec2 vAt;
varying float vFar;
void main() {
  vAt = position.xz * ${DISC.toFixed(1)};
  vec3 at = uFoot + vec3(vAt.x, 0.07, vAt.y);
  vFar = distance(cameraPosition, at);
  gl_Position = projectionMatrix * viewMatrix * vec4(at, 1.0);
}`;
const DISC_FRAGMENT = /* glsl */`
uniform vec3 uOne, uTwo;
uniform float uTime, uPower, uGrow, uFogDensity, uNight;
varying vec2 vAt;
varying float vFar;
float band(float r, float at, float w) { float d = (r - at) / w; return exp(-d * d); }
void main() {
  float r = length(vAt), a = atan(vAt.y, vAt.x), soft = 0.05 + vFar * 0.0035;
  float end = smoothstep(${DISC.toFixed(1)}, ${(DISC * 0.6).toFixed(1)}, r);
  float seam = smoothstep(-0.1, 0.35, sin(a * 18.0 + uTime * 0.35));                          // the dashed seam of a Row, turning slowly
  float ring = band(r, 3.3, 0.07 + soft) * (0.25 + 0.75 * seam) + band(r, 3.75, 0.025 + soft) * 0.45;
  float go = fract(uTime * 0.22), wave = band(r, go * ${DISC.toFixed(1)}, 0.35) * (1.0 - go) * smoothstep(0.0, 0.12, go);
  float pool = exp(-r * r * 0.16) * 0.42 + exp(-r * r * 1.6) * 0.55;
  vec3 c = uOne * (pool + wave * 0.35) + mix(uTwo, uOne, 0.35) * ring * 0.95;
  float fog = exp(-pow(vFar * uFogDensity * 0.6, 1.35)), day = mix(1.9, 1.0, uNight);
  gl_FragColor = vec4(c * end * fog * day * uPower * smoothstep(0.0, 0.25, uGrow), 0.0);
}`;

/** The two colours of a banner that shine: the brightest one, and the next that is neither the same nor nearly black. */
function shining(row) {
  const l = cleanLook(row.look), all = [l.c, l.b, l.a].sort((a, b) => brightness(b) - brightness(a)), one = all[0];
  return [one, all.find(x => x !== one && brightness(x) > 0.2) ?? one];
}

function createLight(app, id, value) {
  const { THREE, scene, uniforms: shared } = app.engine, [one, two] = shining(value.row);
  const uniforms = {
    uTime: shared.uTime, uFogDensity: shared.uFogDensity, uNight: shared.uNight, uFoot: { value: new THREE.Vector3(value.x, value.y, value.z) },
    uOne: { value: new THREE.Color(one) }, uTwo: { value: new THREE.Color(two) }, uPower: { value: 0 }, uGrow: { value: 0.02 },
  };
  const layer = (geometry, vertexShader, fragmentShader, order) => {
    const mesh = new THREE.Mesh(geometry, new THREE.ShaderMaterial({
      name: 'social-rally', vertexShader, fragmentShader, uniforms, transparent: true, depthWrite: false, side: THREE.DoubleSide,
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,        // alpha is 0: light only adds
    }));
    mesh.frustumCulled = false;                             // the shader decides where it stands
    mesh.renderOrder = order;
    return mesh;
  };
  const card = new THREE.PlaneGeometry(2, 1, 1, 24), disc = new THREE.PlaneGeometry(2, 2), group = new THREE.Group();
  card.translate(0, 0.5, 0);
  disc.rotateX(-Math.PI / 2);
  group.name = 'social-rally';
  group.add(layer(disc, DISC_VERTEX, DISC_FRAGMENT, 890), layer(card, COLUMN_VERTEX, COLUMN_FRAGMENT, 895));
  scene.add(group);
  const glow = new THREE.Color(one), most = Math.max(glow.r, glow.g, glow.b, 0.01), lamp = `social.rally.${id}`;
  const at = [value.x, value.y + 2, value.z], tint = k => [glow.r / most * LAMP * k, glow.g / most * LAMP * k, glow.b / most * LAMP * k];
  app.voxels.emitter(lamp, at, tint(1));

  let age = 0, ending = false, power = 0;
  return {
    /** False when there is nothing left to draw. */
    update(dt, now) {
      age += dt;
      if (now > value.until && !ending) this.end();
      power = ending ? power - dt / FADE : Math.min(1, power + dt / (RISE * 0.6));
      const k = Math.max(0, power), rise = Math.min(1, age / RISE);
      uniforms.uPower.value = k * k * (3 - 2 * k);
      uniforms.uGrow.value = 1 - (1 - rise) ** 3 * 0.98;
      return !ending || power > 0;
    },
    end() { if (!ending) { ending = true; app.voxels.emitter(lamp, null); } },
    dispose() { this.end(); app.engine.dispose(group); },
  };
}

// ── the horn ──────────────────────────────────────────────────────────────
/** Three notes in D, the key of the city, on something between a ship and a fairground organ. */
function horn(ctx, out, at) {
  for (const [t, f, hold] of [[0, 146.83, 0.34], [0.5, 220, 0.34], [1, 293.66, 1.15]]) {
    const start = at + t, end = start + hold + 0.9, filter = ctx.createBiquadFilter(), gain = ctx.createGain();
    filter.type = 'lowpass';
    filter.Q.value = 0.8;
    filter.frequency.setValueAtTime(f * 1.4, start);
    filter.frequency.linearRampToValueAtTime(f * 7, start + 0.16);
    filter.frequency.exponentialRampToValueAtTime(f * 1.6, end);
    gain.gain.setValueAtTime(0, start);
    gain.gain.linearRampToValueAtTime(0.3, start + 0.07);
    gain.gain.setValueAtTime(0.3, start + hold);
    gain.gain.exponentialRampToValueAtTime(0.0005, end);
    gain.gain.linearRampToValueAtTime(0, end + 0.01);
    filter.connect(gain).connect(out);
    for (const [ratio, detune, type, level] of [[1, -7, 'sawtooth', 0.42], [1, 6, 'sawtooth', 0.42], [0.5, 0, 'triangle', 0.6], [1.5, 3, 'sawtooth', 0.12]]) {
      const osc = ctx.createOscillator(), part = ctx.createGain();
      osc.type = type;
      osc.frequency.value = f * ratio;
      osc.detune.setValueAtTime(detune - 35, start);        // breath first, then the note
      osc.detune.linearRampToValueAtTime(detune, start + 0.09);
      part.gain.value = level;
      osc.connect(part).connect(filter);
      osc.start(start);
      osc.stop(end + 0.02);
    }
  }
}

/** Calls my Row to this place. Rejects with a readable sentence when it cannot be. */
export async function callRally(c) {
  const { told } = await c.app.net.request('social.rally');
  c.app.ui.banner('RALLY', { sub: told === 1 ? 'One of your Row has been called' : `${told} of your Row have been called`, tone: 'bulb' });
}

export function createRally(c) {
  const { app } = c, { net, bus, ui, audio } = app, { h } = ui;
  const lights = new Map(), cards = new Map(), refused = new Set(), arrivals = new Map();     // by row id, by Rally id, Rally ids, came by row id
  let off = null;                        // the frame callback, only while there is light

  audio.define('social:rally', { bus: 'sfx', volume: 0.85, seconds: 3.4, near: 14, far: 260, priority: 3, make: horn });

  // ── the light in this world ─────────────────────────────────────────────
  function frame(dt) {
    const now = net.now();
    for (const [id, light] of lights) if (!light.update(dt, now)) { light.dispose(); lights.delete(id); }
    if (!lights.size) { off?.(); off = null; }
  }
  function stateChanged({ key, value }) {
    if (!key.startsWith(KEY)) return;
    const id = key.slice(KEY.length);
    if (!value) { lights.get(id)?.end(); arrivals.delete(id); return; }
    const known = arrivals.get(id);
    arrivals.set(id, value.came);
    if (known !== undefined) { if (value.came > known && value.last) greet(value); return; }
    if (value.until <= net.now()) { arrivals.delete(id); return; }
    lights.get(id)?.dispose();
    lights.set(id, createLight(app, id, value));
    off ??= app.engine.onUpdate(frame, ORDER.FX);
    if (value.until - net.now() > TIME.rally - FRESH) audio.play('social:rally', { at: [value.x, value.y + 3, value.z] });
  }
  function greet({ row, last }) {
    const [one] = shining(row);
    app.fx.burst('warp', [last[0], last[1] + 0.1, last[2]], { color: one, scale: 1.25 });
    audio.play('social:party-join', { at: last });
  }
  bus.on('state', stateChanged);
  bus.on('world:leave', () => {
    for (const light of lights.values()) light.dispose();
    lights.clear();
    arrivals.clear();
    off?.(); off = null;
  });

  // ── the call ────────────────────────────────────────────────────────────
  function show(d, quiet = false) {
    const seconds = (d.until - net.now()) / 1000;
    cards.get(d.id)?.();
    if (seconds < 1.5 || refused.has(d.id)) return;
    const standing = app.store.get('state')?.[KEY + d.row.id], { player } = app;
    if (standing && Math.hypot(standing.x - player.x, standing.z - player.z) < 15) return;        // already there
    const banner = drawBanner(h('canvas.social-rally-banner', { 'aria-hidden': 'true' }), d.row.look, 192);
    cards.set(d.id, c.ask({
      id: `rally:${d.id}`, face: banner, title: h('span.social-rally-word', null, 'RALLY'), text: `${d.by} calls ${d.row.name} to ${d.world.name}.`,
      tone: 'bulb', yes: 'GO', no: 'Not now', seconds, sound: standing || quiet ? 'ui:notice' : 'social:rally',
      async onYes() {
        cards.delete(d.id);
        try { await net.request('social.rally.go', { rally: d.id }); } catch (err) {
          const again = setTimeout(() => { if (cards.get(d.id) === stop) { cards.delete(d.id); show(d, true); } }, AGAIN), stop = () => { clearTimeout(again); cards.delete(d.id); };
          if (d.until - net.now() > AGAIN + 2000) cards.set(d.id, stop); else clearTimeout(again);
          throw err;                                         // the card's owner says it out loud
        }
      },
      onNo() { cards.delete(d.id); refused.add(d.id); },
      onGone() { cards.delete(d.id); },
    }));
  }
  net.on('social.rally', d => {
    if (!d.off) { show(d); return; }
    cards.get(d.id)?.();
    cards.delete(d.id);
    refused.delete(d.id);
  });

  const call = () => callRally(c).catch(err => ui.toast(err.message, { kind: 'warn' }));
  bus.on('social:rally:call', call);
  app.input.action('social.rally.call', { label: 'Call your Row to a Rally', group: 'People', keys: [], when: () => Boolean(c.rows?.mine()) }, { down: call });
}
