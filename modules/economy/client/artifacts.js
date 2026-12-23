// W11.5: the twelve artifacts in the browser. This file has what all of them share: the model in the hand while something is used, light that is
// drawn without a lamp, sounds, and the page with the history of a piece. What each one does is in powers.js and powers-sky.js.
//
// Every effect is an object with step(age, dt) and end(), made by draw(name, use => effect). age is counted from the server's clock, so two browsers
// show the same moment, and somebody who comes in later sees the effect as it is by then.
import { ORDER } from '../../../shared/constants.js';
import { soundsOf } from './synth.js';
import { createPowers } from './powers.js';
import { createSkies } from './powers-sky.js';

const LATE = 0.5;                                // seconds after which a missed moment is not made up for
const HAND = 'L';                                // the right hand belongs to the look, to sparklers and to drinks

// ── light without a lamp: pillars, cones, pools and rings ─────────────────
const VEIL_VERT = /* glsl */`
uniform float uFogDensity;
varying vec2 vOn;
varying vec2 vSee;
void main() {
  vec4 at = modelMatrix * vec4(position, 1.0);
  vec3 way = cameraPosition - at.xyz, n = normalize(mat3(modelMatrix) * normal);
  float far = length(way);
  vOn = uv;
  vSee = vec2(abs(dot(n, way / max(far, 0.001))), exp(-pow(far * uFogDensity, 1.35)) * smoothstep(0.2, 1.4, far));
  gl_Position = projectionMatrix * viewMatrix * at;
}`;
const VEIL_FRAG = /* glsl */`
uniform vec3 uColor;
uniform float uPower, uTime, uForm, uLow, uHigh, uSoft, uStripes, uRun;
varying vec2 vOn;
varying vec2 vSee;
void main() {
  float a;
  if (uForm < 0.5) {                               // a wall of light: from uLow at its foot to uHigh at its top, soft where it is seen from the side
    a = mix(uLow, uHigh, smoothstep(0.0, 1.0, vOn.y)) * pow(vSee.x, uSoft);
    if (uStripes > 0.0) {
      float lane = vOn.x * uStripes + vOn.y * 1.6, seed = fract(sin(floor(lane) * 91.7) * 437.5), run = fract(vOn.y * (0.7 + seed) - uTime * uRun * (0.6 + 0.7 * seed) + seed * 7.0);
      a *= 0.12 + smoothstep(0.5, 0.1, abs(fract(lane) - 0.5)) * smoothstep(0.0, 0.35, run) * smoothstep(1.0, 0.55, run);
    }
  } else {
    float r = length(vOn - 0.5) * 2.0;
    a = uForm < 1.5 ? smoothstep(1.0, uLow, r) : smoothstep(uSoft, 0.0, abs(r - uHigh));       // a pool of light, or a ring at uHigh
  }
  gl_FragColor = vec4(uColor * a * uPower * vSee.y, 0.0);
}`;
const FORMS = { wall: 0, pool: 1, ring: 2 };

function createTools(eco) {
  const { app, use, looks } = eco, { engine, voxels, players } = app, { THREE, scene, uniforms } = engine, { kit } = app.props, live = new Set(), rgb = new THREE.Color();
  const calm = () => app.ui.root.classList.contains('calm');

  /** Light as a surface. The caller adds it to the scene, moves it, and gives it back with end(). */
  function veil(geometry, color, { form = 'wall', power = 1, low = 1, high = 0, soft = 1.6, stripes = 0, run = 0.5 } = {}) {
    const u = { uColor: { value: new THREE.Color(color) }, uPower: { value: power }, uTime: uniforms.uTime, uFogDensity: uniforms.uFogDensity, uForm: { value: FORMS[form] }, uLow: { value: low }, uHigh: { value: high }, uSoft: { value: soft }, uStripes: { value: stripes }, uRun: { value: run } };
    const material = new THREE.ShaderMaterial({ name: 'economy-veil', vertexShader: VEIL_VERT, fragmentShader: VEIL_FRAG, uniforms: u, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.renderOrder = 890;
    return { mesh, u, set power(v) { u.uPower.value = v; mesh.visible = v > 0.002; }, end() { mesh.removeFromParent(); geometry.dispose(); material.dispose(); } };
  }
  /** Lies on the ground. */
  function pool(r, color, opts) {
    const v = veil(new THREE.PlaneGeometry(r * 2, r * 2).rotateX(-Math.PI / 2), color, { form: 'pool', low: 0.2, ...opts });
    return v;
  }

  /** Many copies of one model in few draw calls. set() places one, count() says how many there are. */
  function many(object, n) {
    const group = new THREE.Group(), m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), s = new THREE.Vector3(), meshes = [];
    object.traverse(o => { if (o.isMesh) meshes.push(new THREE.InstancedMesh(o.geometry, o.material, n)); });
    for (const mesh of meshes) { mesh.count = 0; mesh.frustumCulled = false; mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); group.add(mesh); }
    scene.add(group);
    engine.lit(group);
    return {
      group,
      set(i, x, y, z, scale = 1, yaw = 0, tip = 0, roll = 0) { m.compose(p.set(x, y, z), q.setFromEuler(e.set(tip, yaw, roll, 'YXZ')), s.setScalar(Math.max(0.0001, scale))); for (const mesh of meshes) mesh.setMatrixAt(i, m); },
      count(c) { for (const mesh of meshes) { mesh.count = c; mesh.instanceMatrix.needsUpdate = true; } },
      end() { group.removeFromParent(); for (const mesh of meshes) mesh.dispose(); engine.dispose(object); },
    };
  }

  /** Lamps of one effect in the light of the blocks: set(key, at, colour, 0..15), end() puts all of them out. */
  function lamps(id) {
    const on = new Set();
    return {
      set(i, at, color, power) {
        const key = `economy.artifact:${id}:${i}`;
        if (!at || power < 1) { if (on.delete(key)) voxels.emitter(key, null); return; }
        rgb.set(color).convertLinearToSRGB();
        const k = power / Math.max(rgb.r, rgb.g, rgb.b, 0.01);
        voxels.emitter(key, at, [rgb.r * k, rgb.g * k, rgb.b * k]);
        on.add(key);
      },
      end() { for (const key of on) voxels.emitter(key, null); on.clear(); },
    };
  }

  /** Something that happens at one moment, unless one came in too late for it. */
  function cue(at, fn) {
    let done = false;
    return age => { if (done || age < at) return; done = true; if (age < at + LATE) fn(); };
  }

  // ── the model in the hand ───────────────────────────────────────────────
  const hands = new Map();                       // user id -> what is held, the newest last
  function hold(userId, item, no) {
    const model = looks.build(item, no ? { no } : null), object = kit.group(model), pile = hands.get(userId) ?? [], mine = { object };
    model.scale.setScalar(0.72);
    model.position.y = -0.07;
    engine.lit(object);
    hands.set(userId, pile);
    pile.push(mine);
    let figure = null;
    return {
      /** Also when that person comes back into view or gets a new figure; a toy that wants the same hand goes first. */
      step() {
        const next = players.get(userId)?.avatar ?? null, free = next && pile.at(-1) === mine && !object.parent && !next.anchor('handL').children.length;
        if (next && (next !== figure ? pile.at(-1) === mine : free)) next.hold(object, HAND);
        figure = next;
      },
      end() {
        pile.splice(pile.indexOf(mine), 1);
        if (!pile.length) hands.delete(userId);
        if (object.parent && figure && players.get(userId)?.avatar === figure) figure.hold(null, HAND);
        object.removeFromParent();
        engine.dispose(object);
      },
    };
  }

  /** Registers what a power looks like. */
  function draw(name, make) {
    use.on(`economy:${name}`, u => {
      const rec = { t: u.t, hand: hold(u.by, u.item, u.no), effect: null };
      try { rec.effect = make(u); } catch (err) { rec.hand.end(); throw err; }
      live.add(rec);
      return () => { live.delete(rec); rec.hand.end(); rec.effect?.end?.(); };
    });
  }
  engine.onUpdate(dt => {
    if (!live.size) return;
    const now = app.net.now();
    for (const rec of live) { rec.hand.step(); rec.effect?.step?.(Math.max(0, now - rec.t) / 1000, dt); }
  }, ORDER.ENTITIES + 10);

  /** Free height above a point, for things that hang there. */
  const ceiling = (x, y, z, most) => voxels.world?.raycast([x, y, z], [0, 1, 0], most)?.t ?? most;
  const nameOf = userId => players.get(userId)?.name ?? 'Somebody';
  return { ...eco, THREE, kit, scene, veil, pool, many, lamps, cue, hold, draw, calm, ceiling, nameOf, live, hands };
}

// ── sounds ────────────────────────────────────────────────────────────────
function defineSounds(audio) {
  const def = soundsOf(audio);
  const bell = (k, f, gain, d, t = 0) => { for (const [part, loud, long] of [[0.5, 0.5, 1], [1, 0.7, 0.8], [1.19, 0.4, 0.6], [1.5, 0.25, 0.5], [2, 0.45, 0.45], [2.74, 0.2, 0.25], [4.1, 0.1, 0.12]]) k.tone({ f: f * part, gain: gain * loud, a: 0.003, d: d * long, t }); };
  def('flip', { volume: 0.5, seconds: 1.1, near: 4, far: 40 }, k => { bell(k, 1480, 0.4, 0.9); k.noise({ f: 900, to: 3000, gain: 0.25, a: 0.05, d: 0.35 }); });
  def('coin-lands', { volume: 0.8, seconds: 2.6, near: 7, far: 70 }, k => {
    k.tone({ f: 110, to: 52, gain: 0.8, a: 0.002, d: 0.22 }); bell(k, 392, 0.45, 2);
    for (let i = 0, t = 0.5, gap = 0.21; i < 12; i++, t += gap, gap *= 0.84) bell(k, 640 + i * 14, 0.1 + i * 0.004, 0.16, t);        // faster and faster, as coins do
  });
  def('verdict', { volume: 0.55, seconds: 1.4, near: 6, far: 50 }, k => [784, 1175, 1568].forEach((f, i) => bell(k, f, 0.22, 0.9, i * 0.08)));
  def('strike', { volume: 0.6, seconds: 1.3, near: 3, far: 26 }, k => { k.noise({ type: 'highpass', f: 2600, gain: 0.5, a: 0.02, d: 0.16 }); k.noise({ f: 700, to: 1700, q: 0.5, gain: 0.5, a: 0.05, d: 0.9, t: 0.16 }); });
  def('lamp', { volume: 0.35, seconds: 0.8, jitter: 0.06, near: 2.5, far: 24 }, k => { k.noise({ f: 2400, gain: 0.25, a: 0.002, d: 0.05 }); k.tone({ f: 659, gain: 0.2, a: 0.01, d: 0.5, type: 'triangle' }); k.tone({ f: 988, gain: 0.1, a: 0.02, d: 0.6, t: 0.05 }); });
  def('uncork', { volume: 0.7, seconds: 1.8, near: 4, far: 50 }, k => { k.tone({ f: 260, to: 980, gain: 0.7, a: 0.001, d: 0.07 }); k.noise({ type: 'lowpass', f: 300, to: 2200, gain: 0.5, a: 0.9, d: 0.7, t: 0.06 }); });
  def('gale', { volume: 0.55, seconds: 3, loop: true, near: 6, far: 55 }, k => { k.noise({ f: 420, q: 0.5, gain: 0.5 }); k.noise({ f: 1100, q: 2.2, gain: 0.16 }); });
  def('snow', { volume: 0.4, seconds: 2.6, near: 4, far: 30 }, k => [1319, 1760, 1568, 2093, 2637].forEach((f, i) => { k.tone({ f, gain: 0.16, a: 0.004, d: 1.2, t: i * 0.17 }); k.tone({ f: f * 3, gain: 0.03, a: 0.002, d: 0.3, t: i * 0.17 }); }));
  def('introduce', { volume: 0.5, seconds: 1.5, near: 4, far: 36 }, k => { for (const [t, f] of [[0, 392], [0.13, 523], [0.26, 659], [0.52, 784]]) { k.tone({ f, gain: 0.32, a: 0.004, d: t > 0.5 ? 0.6 : 0.14, t, type: 'triangle' }); k.noise({ f: f * 4, q: 4, gain: 0.12, a: 0.001, d: 0.03, t }); } });
  def('applause', { volume: 0.6, seconds: 3.6, loop: true, near: 7, far: 60 }, k => k.grains(260, 0, 3.5, (t, r) => k.noise({ f: 900 + r * 1600, q: 1.4, gain: 0.16 + r * 0.2, a: 0.001, d: 0.022 + r * 0.014, t })));
  def('moonrise', { volume: 0.55, seconds: 4.6, near: 7, far: 60 }, k => [196, 294, 440, 587, 880].forEach((f, i) => k.tone({ f, gain: 0.17 - i * 0.018, a: 0.7, d: 3, t: i * 0.16, vib: [4.4, f * 0.004] })));
  def('rewind', { volume: 0.6, seconds: 1.7, near: 4, far: 40 }, k => { for (let i = 0; i < 24; i++) k.noise({ f: 2600 - i * 60, q: 5, gain: 0.45, a: 0.001, d: 0.018, t: i * 0.05 }); k.tone({ f: 1100, to: 180, gain: 0.2, a: 0.02, d: 1.2, type: 'triangle' }); bell(k, 880, 0.2, 0.4, 1.22); });
  def('bell', { volume: 1, seconds: 6.5, near: 45, far: 600, priority: 3 }, k => { bell(k, 330, 0.62, 5.6); k.noise({ f: 1400, gain: 0.2, a: 0.001, d: 0.05 }); });
  def('paper', { volume: 0.55, seconds: 1.3, near: 4, far: 34 }, k => { for (let i = 0; i < 5; i++) { k.noise({ type: 'highpass', f: 1900, to: 3800, gain: 0.32, a: 0.03, d: 0.1, t: i * 0.17 }); k.noise({ f: 500, gain: 0.3, a: 0.001, d: 0.03, t: i * 0.17 + 0.1 }); } });
  def('dusk', { volume: 0.5, seconds: 6.5 }, k => { [110, 164.8, 220, 277.2, 329.6].forEach((f, i) => k.tone({ f, gain: 0.2 - i * 0.02, a: 1.4, d: 4.4, t: i * 0.12, type: i < 2 ? 'triangle' : 'sine' })); bell(k, 554, 0.07, 3, 1.4); });
  def('dawn', { volume: 0.8, seconds: 17, priority: 4 }, k => {
    [[0, [98, 146.8, 220]], [4, [110, 164.8, 247]], [8, [130.8, 196, 293.7, 392]], [12, [146.8, 220, 293.7, 370, 587]]].forEach(([t, chord], i) => chord.forEach((f, j) => k.tone({ f, gain: (0.13 + i * 0.02) / (1 + j * 0.25), a: 1.8, hold: 1.2, d: i === 3 ? 1.8 : 2.2, t, type: j < 2 ? 'triangle' : 'sine', vib: [4.8, f * 0.003] })));
    bell(k, 587, 0.13, 3.4, 12.2);
  });
  def('birds', { volume: 0.4, seconds: 3, variants: 3, jitter: 0.08 }, k => k.grains(5, 0, 1.9, (t, r) => { const f = 2300 + r * 1900; for (let i = 0; i < 2 + r * 4; i++) k.tone({ f, to: f * (r > 0.5 ? 1.35 : 0.75), glide: 0.07, gain: 0.12, a: 0.012, d: 0.07, t: t + i * 0.11 }); }));
}

// ── the page: where a piece has been ──────────────────────────────────────
function createPage({ app, cards }) {
  const { h, icon } = app.ui;
  const day = at => new Date(at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
  const when = at => h('time', { datetime: new Date(at).toISOString() }, day(at));

  function owner(o, i, all, spent) {
    const me = o.userId === app.store.get('me')?.id, last = i === all.length - 1;
    return h('li', { class: last && !spent ? 'is-now' : '' }, h('span.economy-past-who', null, h('strong', null, me ? 'You' : o.name), when(o.at)), h('span.economy-past-how', null, o.how));
  }

  /** The history of one piece as an element. It fills itself and can be asked again when the line was bad. */
  function about(item, no) {
    const def = cards.defOf(item), of = def?.data?.edition ?? 0, list = h('div.economy-past-list', { 'aria-live': 'polite' });
    const el = h('section.economy-past', { 'aria-label': 'Where it has been' }, h('h4', null, of === 1 ? 'The only one, and where it has been' : `No. ${no} of ${of}, and where it has been`), def?.data?.label ? h('p.economy-label.economy-past-label', null, def.data.label) : null, list);
    async function load() {
      list.replaceChildren(h('p.sub', null, 'Asking around ...'));
      try {
        const { made, spent, owners } = await app.net.request('economy.history', { item, no });
        list.replaceChildren(h('ol', null, h('li.is-made', null, h('span.economy-past-who', null, h('strong', null, 'Ida'), when(made)), h('span.economy-past-how', null, 'made it and put her label on it')), owners.map((o, i) => owner(o, i, owners, spent))),
          ...(spent ? [h('p.economy-past-end', null, icon('sparkles', 18), 'It is gone. It was there for exactly this.')] : []));
      } catch (err) {
        list.replaceChildren(h('p.sub', null, err.message), h('button.small', { type: 'button', onclick: load }, icon('rotate-ccw', 16), 'Ask again'));
      }
    }
    load();
    return el;
  }
  return about;
}

export function create(eco) {
  const tools = createTools(eco);
  defineSounds(eco.app.audio);
  createPowers(tools);
  createSkies(tools);
  return {
    about: createPage(eco),
    /** For tests: what is still there. */
    stats: () => ({ live: tools.live.size, hands: tools.hands.size }),
  };
}
