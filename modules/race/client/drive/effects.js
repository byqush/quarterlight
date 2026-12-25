// What a cart leaves behind: marks of its tyres, sparks that tell how much a drift has saved up, a tail of light while something pushes, dust beside the road.
// All marks of all carts are one mesh whose buffer goes round and round; everything that flies comes from the pool of app.fx. Owner: W14.1.
import { ORDER } from '../../../../shared/constants.js';
import { axesOf } from '../../shared/ribbon.js';

const MOST = 1400;                           // pieces of tyre mark in the world at once
const PIECE = 0.4, WIDTH = 0.21, LIFT = 0.03, LIFE = 14;       // metres a piece is long, wide, above the road; seconds until it is gone
const REAR = [[-0.64, 0.74], [0.64, 0.74]];                    // where the rear wheels touch: metres right and back
const SEEN = 75;                             // metres from the eye within which somebody sees any of this
const EMBER = '#ff7a3d', BULB = '#ffd27a', WHITE = '#fff4dc', DUST = '#a8968a', SMOKE = '#8f86a0';

const VERT = /* glsl */`
attribute vec4 mark;                         // born, how strong, how hot, across -1 .. 1
uniform float uNow, uFogDensity;
varying vec4 vMark;
varying float vClear;
void main() {
  float age = uNow - mark.x;
  vMark = vec4(clamp(age / ${LIFE.toFixed(1)}, 0.0, 1.0), mark.y, mark.z * exp(-age * 2.3), mark.w);
  vec4 at = viewMatrix * vec4(position, 1.0);
  vClear = exp(-pow(length(at.xyz) * uFogDensity, 1.35));
  gl_Position = projectionMatrix * at;
}`;
// Light adds itself, rubber covers: one mesh does both, because its colours are multiplied by the alpha already.
const FRAG = /* glsl */`
varying vec4 vMark;
varying float vClear;
void main() {
  float edge = 1.0 - smoothstep(0.55, 1.0, abs(vMark.w)), fade = (1.0 - vMark.x) * (1.0 - vMark.x);
  float rubber = edge * fade * vMark.y * 0.62 * vClear, heat = vMark.z * vClear * (1.0 - vMark.w * vMark.w);
  if (rubber + heat < 0.004) discard;
  vec3 hot = mix(vec3(0.95, 0.16, 0.03), vec3(1.0, 0.62, 0.2), clamp(vMark.z * 1.4 - 0.5, 0.0, 1.0));
  gl_FragColor = vec4(vec3(0.012, 0.010, 0.018) * rubber + hot * heat * 0.95, rubber);
}`;

export function createEffects(race) {
  const { app } = race, { THREE, uniforms, scene } = app.engine, { fx } = app, now = { value: 0 }, camera = app.engine.camera;

  // ── tyre marks ──────────────────────────────────────────────────────────
  const place = new Float32Array(MOST * 12), mark = new Float32Array(MOST * 16).fill(-1e3), index = new Uint16Array(MOST * 6);
  for (let i = 0; i < MOST; i++) index.set([i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 2, i * 4 + 1, i * 4 + 3], i * 6);
  const geometry = new THREE.BufferGeometry(), at = new THREE.BufferAttribute(place, 3).setUsage(THREE.DynamicDrawUsage), about = new THREE.BufferAttribute(mark, 4).setUsage(THREE.DynamicDrawUsage);
  geometry.setAttribute('position', at); geometry.setAttribute('mark', about); geometry.setIndex(new THREE.BufferAttribute(index, 1));
  const material = new THREE.ShaderMaterial({
    name: 'race-marks', vertexShader: VERT, fragmentShader: FRAG, uniforms: { uNow: now, uFogDensity: uniforms.uFogDensity }, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = 'race-marks'; mesh.frustumCulled = false; mesh.visible = false; mesh.renderOrder = 5;
  let head = 0, first = 0, fresh = 0, last = -1e3;             // where the next piece goes; what was written since the last picture

  function piece(a, b, strong, hot) {
    const p = head * 12, m = head * 16;
    place[p] = a.lx; place[p + 1] = a.ly; place[p + 2] = a.lz; place[p + 3] = a.rx; place[p + 4] = a.ry; place[p + 5] = a.rz;
    place[p + 6] = b.lx; place[p + 7] = b.ly; place[p + 8] = b.lz; place[p + 9] = b.rx; place[p + 10] = b.ry; place[p + 11] = b.rz;
    for (let i = 0; i < 4; i++) { mark[m + i * 4] = now.value; mark[m + i * 4 + 1] = i < 2 ? a.strong : strong; mark[m + i * 4 + 2] = i < 2 ? a.hot : hot; mark[m + i * 4 + 3] = i & 1 ? 1 : -1; }
    if (!fresh) first = head;
    fresh = Math.min(MOST, fresh + 1); head = (head + 1) % MOST; last = now.value;
  }
  const upload = attribute => {
    const n = attribute.itemSize * 4, tail = Math.min(fresh, MOST - first);
    attribute.clearUpdateRanges();
    attribute.addUpdateRange(first * n, tail * n);
    if (fresh > tail) attribute.addUpdateRange(0, (fresh - tail) * n);
    attribute.needsUpdate = true;
  };
  app.engine.onUpdate(dt => {
    now.value += dt;
    mesh.visible = now.value - last < LIFE;
    if (mesh.visible && !mesh.parent) scene.add(mesh); else if (!mesh.visible && mesh.parent) { mesh.removeFromParent(); now.value = 0; last = -1e3; mark.fill(-1e3); head = 0; fresh = MOST; first = 0; }
    if (!fresh || !mesh.parent) return;
    upload(at); upload(about);
    fresh = 0;
  }, ORDER.FX);
  function clear() { mark.fill(-1e3); first = 0; fresh = MOST; last = -1e3; mesh.visible = false; }
  app.bus.on('world:leave', clear);

  /** One wheel in one picture: a new piece as soon as it has gone far enough. */
  function rub(w, x, y, z, sx, sy, sz, strong, hot) {
    const lx = x - sx * WIDTH / 2, ly = y - sy * WIDTH / 2, lz = z - sz * WIDTH / 2, d = Math.hypot(x - w.x, y - w.y, z - w.z);
    if (w.on && d < PIECE) return;
    next.lx = lx; next.ly = ly; next.lz = lz; next.rx = lx + sx * WIDTH; next.ry = ly + sy * WIDTH; next.rz = lz + sz * WIDTH;
    if (w.on && d < 4) piece(w, next, strong, hot);
    Object.assign(w, next, { x, y, z, strong: w.on ? strong : 0, hot: w.on ? hot : 0, on: true });
  }
  const next = { lx: 0, ly: 0, lz: 0, rx: 0, ry: 0, rz: 0 };

  // ── what flies ──────────────────────────────────────────────────────────
  fx.define('race:spark', [
    { shape: 'streak', count: 2, color: ['tint', 'tint', '#fff2c8'], base: BULB, glow: 2.6, life: [0.18, 0.42], size: [0.014, 0.026], grow: 0.4, speed: [5, 13], cone: 0.13, lift: 1.4, gravity: 16, drag: 0.6, extra: 0.05 },
  ]);
  fx.define('race:ready', [
    { shape: 'glint', count: 1, color: 'tint', base: BULB, glow: 2.6, life: [0.2, 0.2], size: [0.5, 0.6], grow: 1.3, speed: [0, 0], extra: 2 },
    { shape: 'streak', count: 9, color: 'tint', base: BULB, glow: 2.8, life: [0.2, 0.42], size: [0.014, 0.026], grow: 0.3, speed: [4, 11], cone: 0.5, lift: 1.5, gravity: 14, drag: 0.8, extra: 0.05 },
  ]);
  fx.define('race:tail', [
    { shape: 'soft', count: 2, color: ['tint', '#ff7a3d'], base: BULB, glow: 2, life: [0.16, 0.34], size: [0.1, 0.17], grow: 0.15, speed: [2, 7], cone: 0.06, radius: 0.05, drag: 1.5 },
    { shape: 'streak', count: 1, color: 'tint', base: BULB, glow: 2.4, life: [0.2, 0.36], size: [0.016, 0.028], grow: 0.3, speed: [4, 12], cone: 0.09, radius: 0.1, extra: 0.09 },
  ]);
  fx.define('race:shove', [
    { shape: 'ring', count: 1, color: 'tint', base: BULB, glow: 1.8, life: [0.3, 0.3], size: [0.3, 0.3], grow: 5, speed: [0, 0] },
    { shape: 'streak', count: 14, color: ['tint', '#fff2c8'], base: BULB, glow: 2.4, life: [0.25, 0.5], size: [0.016, 0.03], grow: 0.3, speed: [5, 14], cone: 0.16, radius: 0.3, drag: 1, extra: 0.06 },
  ]);
  fx.define('race:smoke', [
    { shape: 'puff', count: 1, color: 'tint', base: SMOKE, life: [0.35, 0.8], size: [0.12, 0.2], grow: 3.4, speed: [0.4, 1.6], cone: 0.7, lift: 0.5, radius: 0.12, gravity: -0.4, drag: 2.2, extra: 0.7 },
  ]);

  let ground = 0;                            // sparks of the wall that are due
  const wheel = [0, 0, 0], way = [0, 1, 0], ax = {}, spark = { color: BULB, dir: way }, tail = { color: BULB, dir: way }, smoke = { color: SMOKE, dir: way, scale: 1 }, level = held => (held >= 1 ? WHITE : held >= 0.5 ? BULB : EMBER);

  /** Whether somebody else's cart is on a road. Looked up seven times a second, not in every picture. */
  function over(t, ent, road, dt) {
    t.look -= dt;
    if (t.look > 0) return t.onRoad;
    t.look = 0.12 + Math.random() * 0.04;
    return (t.onRoad = !!road?.near(ent.x, ent.y, ent.z, t.spot) && Math.abs(t.spot.h) < 0.4);
  }

  /** Called for every cart in sight, after body.js has read what it is doing. */
  function trail(ent, dt) {
    const { data } = ent, m = data.sense, t = data.trace ??= { wheels: [{ on: false }, { on: false }], due: 0, tail: 0, smoke: 0, step: 0, spot: { ribbon: null, i: 0 }, pushed: false, look: 0, onRoad: false };
    const near = Math.abs(camera.position.x - ent.x) + Math.abs(camera.position.y - ent.y) + Math.abs(camera.position.z - ent.z);
    if (near > SEEN * 1.5 || (m.pace < 1 && !m.boost)) { t.wheels[0].on = t.wheels[1].on = false; t.pushed = m.boost; return; }
    const { wheels } = t, k = Math.min(dt, 0.1), sliding = m.sliding > 0.34 && m.pace > 6, own = ent.id === race.drive.id ? race.drive.cart : null, braking = own ? own.gas < -0.5 && own.speed > 9 && own.on !== 'air' : m.pull < -26 && m.speed > 9;
    if (!sliding && !braking && !m.boost && !m.drift && !m.hit && !t.pushed) { wheels[0].on = wheels[1].on = false; t.step = 0; return; }
    axesOf(ent.q, ax);
    const { tx, ty, tz, ux, uy, uz } = ax, rx = ty * uz - tz * uy, ry = tz * ux - tx * uz, rz = tx * uy - ty * ux;
    const road = race.layout().road, onRoad = own ? own.on === 'road' : over(t, ent, road, dt), flying = own ? own.on === 'air' : !!road && !onRoad && t.spot.ribbon && t.spot.gap;
    const v = Math.max(1, m.pace), dx = ent.vx / v, dy = ent.vy / v, dz = ent.vz / v, hot = m.drift ? 0.25 + 0.75 * m.held : 0;
    // My own wheels spray in full, those of others less, and the farther away the less.
    const rich = own ? 1 : 0.45 / (1 + near / 40);
    t.due += k * rich * (m.held >= 1 ? 52 : m.held >= 0.5 ? 40 : 26); t.smoke += k * rich * (onRoad ? 14 : 24); t.tail += k * rich * 44;
    const sparks = m.drift && m.held > 0.14 && !flying, dusty = (sliding || braking) && !flying;

    for (let i = 0; i < 2; i++) {
      const [a, b] = REAR[i], x = ent.x + rx * a - tx * b + ux * LIFT, y = ent.y + ry * a - ty * b + uy * LIFT, z = ent.z + rz * a - tz * b + uz * LIFT, w = wheels[i];
      if (dusty) rub(w, x, y, z, rx, ry, rz, Math.min(1, 0.35 + m.sliding), hot); else w.on = false;
      wheel[0] = x + ux * 0.05; wheel[1] = y + uy * 0.05; wheel[2] = z + uz * 0.05;
      if (sparks && t.due >= 1) {
        const side = i ? 0.35 : -0.35;
        way[0] = dx + ux * 0.35 + rx * side; way[1] = dy + uy * 0.35 + ry * side; way[2] = dz + uz * 0.35 + rz * side;
        spark.color = level(m.held);
        fx.burst('race:spark', wheel, spark);
      }
      if (dusty && t.smoke >= 1) {
        way[0] = ux + dx * 0.4; way[1] = uy + dy * 0.4; way[2] = uz + dz * 0.4;
        smoke.color = onRoad ? SMOKE : DUST; smoke.scale = onRoad ? 0.8 : 1.35;
        fx.burst('race:smoke', wheel, smoke);
      }
      // Each time the colour changes, the wheels say so.
      const step = m.held >= 1 ? 2 : m.held >= 0.5 ? 1 : 0;
      if (m.drift && step > t.step) { way[0] = ux; way[1] = uy; way[2] = uz; spark.color = level(m.held); fx.burst('race:ready', wheel, spark); if (i) t.step = step; } else if (!m.drift) t.step = 0;
    }
    if (t.due >= 1) t.due %= 1;
    if (t.smoke >= 1) t.smoke %= 1;

    // ── while something pushes
    if (m.boost) {
      way[0] = dx; way[1] = dy; way[2] = dz;
      wheel[0] = ent.x - tx * 1.15 + ux * 0.42; wheel[1] = ent.y - ty * 1.15 + uy * 0.42; wheel[2] = ent.z - tz * 1.15 + uz * 0.42;
      if (!t.pushed) fx.burst('race:shove', wheel, tail);
      if (t.tail >= 1) for (let i = -1; i < 2; i += 2) { wheel[0] += rx * 0.42 * i; wheel[1] += ry * 0.42 * i; wheel[2] += rz * 0.42 * i; fx.burst('race:tail', wheel, tail); wheel[0] -= rx * 0.42 * i; wheel[1] -= ry * 0.42 * i; wheel[2] -= rz * 0.42 * i; }
    }
    if (t.tail >= 1) t.tail %= 1;
    t.pushed = m.boost;
    if (m.hit > 4) { way[0] = ux; way[1] = uy; way[2] = uz; wheel[0] = ent.x; wheel[1] = ent.y; wheel[2] = ent.z; if (onRoad) fx.burst('sparks', wheel, { color: BULB, dir: way, count: 10 }); else fx.burst('dust', wheel, { color: DUST, dir: way, scale: 1.6 }); }
  }

  return {
    trail, clear,
    /** The side of my cart scrapes along something. u: -1 left, 1 right. */
    scrape(cart, u, hard) {
      axesOf(cart.q, ax);
      const { tx, ty, tz, ux, uy, uz } = ax, rx = ty * uz - tz * uy, ry = tz * ux - tx * uz, rz = tx * uy - ty * ux;
      fx.burst('sparks', [cart.x + rx * 0.8 * u + ux * 0.4 + tx * 0.5, cart.y + ry * 0.8 * u + uy * 0.4 + ty * 0.5, cart.z + rz * 0.8 * u + uz * 0.4 + tz * 0.5], { color: BULB, dir: [ux * 0.6 - rx * u + tx, uy * 0.6 - ry * u + ty, uz * 0.6 - rz * u + tz], count: Math.min(26, 6 + hard * 1.5) });
    },
    /** The same for as long as it goes on: a spray of sparks where the side touches, thrown back along the wall. */
    grind(cart, dt) {
      ground += dt * 34 * cart.rub;
      if (ground < 1) return;
      ground %= 1;
      axesOf(cart.q, ax);
      const { tx, ty, tz, ux, uy, uz } = ax, u = cart.rubs, rx = ty * uz - tz * uy, ry = tz * ux - tx * uz, rz = tx * uy - ty * ux, along = 0.9 - Math.random() * 1.7, high = 0.2 + Math.random() * 0.35;
      wheel[0] = cart.x + rx * 0.8 * u + ux * high + tx * along; wheel[1] = cart.y + ry * 0.8 * u + uy * high + ty * along; wheel[2] = cart.z + rz * 0.8 * u + uz * high + tz * along;
      way[0] = tx * 0.8 - rx * u * 0.45 + ux * 0.4; way[1] = ty * 0.8 - ry * u * 0.45 + uy * 0.4; way[2] = tz * 0.8 - rz * u * 0.45 + uz * 0.4;
      spark.color = EMBER;
      fx.burst('race:spark', wheel, spark);
    },
    forget(ent) { ent.data.trace = null; },
  };
}
