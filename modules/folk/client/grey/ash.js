// The colour leaves the street: around every door under a hood, and in a smaller circle around every Collector at work, the world turns to ash.
// When the last bolt is out it comes back in a wave that runs outwards from that door. One pass over the picture, which asks the depth how far each point
// is from the doors. It runs only while a circle is in the picture. What one hears of the city goes away with the colour.
import { ORDER } from '../../../../shared/constants.js';
import { every } from '../lib.js';

const MOST = 8;                               // circles in one picture, the nearest ones; more doors are never hooded at once by one visit
const HOOD = 14, MAN = 5;                     // metres of street around a hood, and around somebody who works for them
const SPREAD_S = 3.6, MAN_S = 1.4;            // how long the ash creeps outwards
const WAVE_S = 0.95, WAVE_TO = 24;            // the way back: seconds, and metres it runs, well beyond the ash, always at the same pace: one has to see it go by
const SOFT_S = 1.1;                           // where nothing may flash or move, the colour only comes back
const AFTER = 200;                            // ms: first the bolt jumps out, then the colour follows
const PASS = 210;                             // after the tone curve: the halo of a lamp is ash as well, and there a pass costs half of what it does in linear light
const HUSH = 'folk:hush', QUIET = 0.5;

const FRAGMENT = /* glsl */`
varying vec2 vUv;
uniform sampler2D tInput, tDepth;
uniform vec3 uEye, uAhead, uRight, uUp;
uniform vec2 uLens;                  // near, far
uniform int uCount;
uniform vec4 uSpot[${MOST}];         // the foot of the door, and how far the ash reaches
uniform vec4 uTurn[${MOST}];         // how grey, where the wave stands (-1: none), how bright it is
void main() {
  vec3 c = texture2D(tInput, vUv).rgb;
  float z = texture2D(tDepth, vUv).r, depth = uLens.x * uLens.y / (uLens.y - z * (uLens.y - uLens.x));
  vec2 q = vUv * 2.0 - 1.0;
  vec3 p = uEye + (uAhead + uRight * q.x + uUp * q.y) * depth;
  float torn = 1.1 * sin(p.x * 0.9 + 1.7 * sin(p.z * 0.7)) + 0.8 * sin(p.z * 1.3 + 1.1 * sin(p.x * 1.1 + p.y)), ash = 0.0, wave = 0.0, warm = 0.0;
  for (int i = 0; i < ${MOST}; i++) {
    if (i >= uCount) break;
    float d = length((p - uSpot[i].xyz) * vec3(1.0, 0.72, 1.0)), r = uSpot[i].w, front = uTurn[i].y;
    if (d > max(r, front) + 3.0) continue;
    float here = uTurn[i].x * (1.0 - smoothstep(r * 0.62, r, d + torn));
    if (front >= 0.0) {
      here *= smoothstep(front - 0.6, front + 0.5, d + torn * 0.3);
      float off = d + torn * 0.3 - front;
      wave += uTurn[i].z * exp(-off * off * (off > 0.0 ? 1.6 : 0.09));       // sharp in front, and a long warm tail behind
      warm = max(warm, uTurn[i].z * step(off, 0.0));
    }
    ash = max(ash, here);
  }
  float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
  c = max(mix(vec3(l), c, 1.0 + 0.3 * warm), 0.0);
  c = mix(c, vec3(0.93, 0.955, 1.0) * (l * 0.8 + 0.05 + 0.2 * smoothstep(30.0, 85.0, depth)), ash * 0.97);      // paler from afar: from the terrace one counts the doors
  c = 1.0 - (1.0 - min(c, 1.0)) * (1.0 - vec3(1.0, 0.7, 0.32) * min(wave, 1.0) * min(0.16 + 1.1 * l, 0.8));
  gl_FragColor = vec4(c, 1.0);
}`;

const ease = k => 1 - (1 - k) ** 2.4;

export function createAsh(folk) {
  const { app } = folk, { engine } = app, { THREE, camera } = engine, spots = new Map();
  const frustum = new THREE.Frustum(), view = new THREE.Matrix4(), ball = new THREE.Sphere(), axis = new THREE.Vector3(), near = [];
  const v3 = () => ({ value: new THREE.Vector3() }), v4 = () => ({ value: Array.from({ length: MOST }, () => new THREE.Vector4()) });
  const u = { tInput: { value: null }, tDepth: { value: null }, uEye: v3(), uAhead: v3(), uRight: v3(), uUp: v3(), uLens: { value: new THREE.Vector2() }, uCount: { value: 0 }, uSpot: v4(), uTurn: v4() };
  let material = null, bed = null;
  sounds(app.audio);

  // ── the circles ─────────────────────────────────────────────────────────
  /** at: [x, y, z] of the foot. fresh: it begins now, before our eyes, and spreads. */
  function add(id, at, reach, seconds, fresh) {
    const old = spots.get(id);
    material ??= engine._screen(u, FRAGMENT);                              // a man who walks up is there seconds before the hood: until then the shader is ready
    if (old && old.out < 0) { old.x = at[0]; old.y = at[1]; old.z = at[2]; return; }
    spots.set(id, { x: at[0], y: at[1], z: at[2], reach, seconds, grown: fresh ? 0 : 1, out: -1, from: 0, wait: 0, wave: false, d: 0 });
  }
  /** wave: with everything there is; otherwise it only fades, as when a man walks on. */
  function drop(id, wave) {
    const s = spots.get(id);
    if (!s || s.out >= 0) return;
    s.out = 0; s.from = s.grown; s.wave = wave && !folk.calm() && folk.flashes(); s.wait = wave ? AFTER / 1000 : 0;
    if (wave) app.audio.play('folk:colour', { at: [s.x, s.y + 2, s.z] });
  }

  function step(dt) {
    for (const [id, s] of spots) {
      if (s.out < 0) { if (s.grown < 1) s.grown = Math.min(1, s.grown + dt / s.seconds); continue; }
      if (s.wait > 0) { s.wait -= dt; continue; }
      s.out += dt / (s.wave ? WAVE_S : SOFT_S);
      if (s.out >= 1) spots.delete(id);
    }
  }
  /** How grey it is where somebody stands, 0 to 1. */
  function at(x, z) {
    let most = 0;
    for (const s of spots.values()) if (s.out < 0) { const r = s.reach * ease(s.grown), d = Math.hypot(x - s.x, z - s.z); if (d < r) most = Math.max(most, Math.min(1, (r - d) / 3)); }
    return most;
  }

  /** What of it is in the picture now, nearest first. */
  function look() {
    near.length = 0;
    camera.updateMatrixWorld();
    frustum.setFromProjectionMatrix(view.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    for (const s of spots.values()) {
      ball.center.set(s.x, s.y, s.z); ball.radius = s.wave && s.out >= 0 ? WAVE_TO : s.reach;
      if (frustum.intersectsSphere(ball)) { s.d = ball.center.distanceTo(camera.position); near.push(s); }
    }
    if (near.length > MOST) { near.sort((a, b) => a.d - b.d); near.length = MOST; }
    u.uCount.value = near.length;
  }
  function fill() {
    const high = Math.tan(camera.fov * Math.PI / 360) / camera.zoom, q = camera.quaternion;
    u.uEye.value.copy(camera.position);
    u.uLens.value.set(camera.near, camera.far);
    u.uRight.value.copy(axis.set(1, 0, 0).applyQuaternion(q)).multiplyScalar(high * camera.aspect);
    u.uUp.value.copy(axis.set(0, 1, 0).applyQuaternion(q)).multiplyScalar(high);
    u.uAhead.value.copy(axis.set(0, 0, -1).applyQuaternion(q));
    for (let i = 0; i < near.length; i++) {
      const s = near[i], back = s.out >= 0, k = back ? s.out : 0;
      u.uSpot.value[i].set(s.x, s.y, s.z, s.reach * ease(back ? s.from : s.grown) + 0.01);
      u.uTurn.value[i].set(back && !s.wave ? 1 - s.out : 1, back && s.wave && s.wait <= 0 ? k * WAVE_TO : -1, back && s.wave ? (1 - s.out) ** 0.55 : 0, 0);
    }
  }

  engine.pass({
    id: 'folk.ash', order: PASS, enabled: () => spots.size > 0 && u.uCount.value > 0,
    render(ctx) { fill(); ctx.apply(material); },
  });

  // ── what one hears ──────────────────────────────────────────────────────
  /** The surroundings of the city are replaced by those of an empty street, and its music steps back. */
  function hush(on) {
    if (on === Boolean(bed)) return;
    if (on) bed = engine.env.override('folk.hush', { ambience: HUSH }, { fade: 0.1 }); else { bed(); bed = null; }
    app.audio.music.intensity(on ? 0 : 0.5);
  }
  const listen = every(400, () => { const g = at(app.player.x, app.player.z); hush(g > (bed ? QUIET * 0.6 : QUIET)); });

  engine.onUpdate(dt => {
    if (!spots.size) { if (bed) hush(false); return; }
    step(dt); look(); listen(dt);
  }, ORDER.LATE);

  return {
    hood: (id, place, fresh) => add(id, place, HOOD, SPREAD_S, fresh),
    man: (id, place) => add(id, place, MAN, MAN_S, true),
    drop, at,
    clear() { spots.clear(); u.uCount.value = 0; if (bed) hush(false); },
    /** For tests: how many circles there are, and how many are in the picture. */
    state: () => ({ all: spots.size, seen: u.uCount.value, quiet: Boolean(bed) }),
  };
}

function sounds(audio) {
  // An empty street: air, and somewhere a meter that counts.
  audio.define(HUSH, {
    bus: 'ambience', volume: 0.3, seconds: 8, loop: true, caption: 'It is very quiet here',
    make(ctx, out, at) {
      const n = Math.ceil(ctx.sampleRate * 8.1), buf = ctx.createBuffer(1, n, ctx.sampleRate), data = buf.getChannelData(0), src = ctx.createBufferSource(), low = ctx.createBiquadFilter(), g = ctx.createGain();
      let v = 90210, last = 0;
      for (let i = 0; i < n; i++) { v = Math.imul(v, 1103515245) + 12345 | 0; last += (v / 2147483648 - last) * 0.03; data[i] = last * 5; }
      low.type = 'lowpass'; low.frequency.value = 340; g.gain.value = 0.5;
      src.buffer = buf; src.connect(low).connect(g).connect(out); src.start(at);
      for (let s = 0; s < 8; s++) {
        const o = ctx.createOscillator(), e = ctx.createGain(), t = at + s + 0.02;
        o.type = 'square'; o.frequency.value = s % 2 ? 1180 : 1420;
        e.gain.setValueAtTime(0.0001, t); e.gain.exponentialRampToValueAtTime(0.035, t + 0.002); e.gain.exponentialRampToValueAtTime(0.0001, t + 0.03);
        o.connect(e).connect(out); o.start(t); o.stop(t + 0.05);
      }
    },
  });
  // The colour runs back: a breath that opens, and the chord of the bulbs above it.
  audio.define('folk:colour', {
    bus: 'sfx', volume: 0.75, seconds: 2.6, near: 14, far: 90, priority: 2, caption: 'The colour comes back',
    make(ctx, out, at) {
      const n = Math.ceil(ctx.sampleRate * 1.3), buf = ctx.createBuffer(1, n, ctx.sampleRate), data = buf.getChannelData(0), src = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
      let v = 777;
      for (let i = 0; i < n; i++) { v = Math.imul(v, 1103515245) + 12345 | 0; data[i] = v / 2147483648; }
      f.type = 'bandpass'; f.Q.value = 0.8; f.frequency.setValueAtTime(180, at); f.frequency.exponentialRampToValueAtTime(3600, at + 0.95);
      g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(0.5, at + 0.3); g.gain.exponentialRampToValueAtTime(0.0001, at + 1.25);
      src.buffer = buf; src.connect(f).connect(g).connect(out); src.start(at);
      [261.6, 392, 523.3, 659.3, 784].forEach((to, i) => {
        const o = ctx.createOscillator(), e = ctx.createGain(), t = at + 0.12 + i * 0.09;
        o.type = 'triangle'; o.frequency.setValueAtTime(to * 0.5, t); o.frequency.exponentialRampToValueAtTime(to, t + 0.22);
        e.gain.setValueAtTime(0.0001, t); e.gain.exponentialRampToValueAtTime(0.2, t + 0.1); e.gain.exponentialRampToValueAtTime(0.0001, t + 2);
        o.connect(e).connect(out); o.start(t); o.stop(t + 2.1);
      });
    },
  });
}
