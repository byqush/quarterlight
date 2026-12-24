// The lit part of one side of the table: four lanes under glass and the notes that run over them. Everything moves in the shaders, from one number: the
// time in the song. Side coordinates: x to the right, z towards the player, the near edge of the lanes at +d/2.
import { TABLE } from '../../shared/defs/lanes.js';

export const LANE_COLORS = ['#ff7a3d', '#ffd27a', '#38d6c4', '#6aa8ff'];
/** Where the bright line lies on the way from the near edge (0) to the far one (1). */
export const LINE = 0.15;
export const NOTE = { waiting: 0, held: 1, gone: 2, missed: 3 };
const NEVER = 9;                       // seconds; a flash this old cannot be seen
const { w: W, d: D } = TABLE.bed;

const COMMON = /* glsl */`
const float W = ${W.toFixed(3)}, D = ${D.toFixed(3)}, LINE = ${LINE.toFixed(3)};
uniform vec3 uLane[4];
uniform float uSong, uAhead;
float placeOf(float ms) { return LINE + (ms - uSong) / uAhead * (1.0 - LINE); }
`;
const FOG = /* glsl */`
uniform float uFogDensity;
uniform vec3 uFogColor;
varying vec3 vWorld;
vec3 far(vec3 c) { return mix(uFogColor, c, exp(-pow(distance(vWorld, cameraPosition) * uFogDensity, 1.35))); }
`;

const BED_VERT = /* glsl */`
varying vec2 vUv;
varying vec3 vWorld;
void main() { vUv = uv; vec4 at = modelMatrix * vec4(position, 1.0); vWorld = at.xyz; gl_Position = projectionMatrix * viewMatrix * at; }`;
const BED_FRAG = /* glsl */`
${COMMON}
${FOG}
uniform float uPlay, uBeatMs, uBeats, uTime;
uniform vec4 uPress, uHit, uGood;
varying vec2 vUv;
const vec3 PAPER = vec3(0.913, 0.838, 0.723);
void main() {
  float u = vUv.x * 4.0, v = vUv.y, f = fract(u) - 0.5, up = max(v - LINE, 0.0);
  int lane = int(clamp(floor(u), 0.0, 3.0));
  vec3 c = uLane[lane];
  float press = uPress[lane], hit = uHit[lane], good = uGood[lane], pu = fwidth(u), pv = fwidth(v);
  float soft = 1.0 - 4.0 * f * f;
  vec3 col = mix(vec3(0.0035, 0.0045, 0.0115), vec3(0.007, 0.007, 0.018), v);
  col += c * (0.012 + 0.05 * exp(-abs(v - LINE) * 11.0)) * (0.5 + 0.5 * soft);

  // where one lane ends
  float ditch = 1.0 - smoothstep(0.012 + pu * 0.5, 0.012 + pu * 1.6, 0.5 - abs(f));
  col += vec3(0.075, 0.07, 0.11) * ditch * (1.0 - 0.6 * v);

  // the beats run with the notes, the first of a bar is brighter
  float ms = uSong + (v - LINE) / (1.0 - LINE) * uAhead, beat = floor(ms / uBeatMs + 0.5), off = abs(ms - beat * uBeatMs) / uAhead * (1.0 - LINE);
  float thread = (1.0 - smoothstep(0.0012 + pv * 0.4, 0.0012 + pv * 1.5, off)) * step(-0.5, beat) * (mod(beat, uBeats) < 0.5 ? 1.0 : 0.3);
  col += vec3(0.12, 0.11, 0.16) * thread * uPlay * smoothstep(1.0, 0.8, v) * smoothstep(LINE - 0.02, LINE + 0.05, v);

  // nobody plays: lights wander over the lanes by themselves
  float drift = fract(v * 0.8 + uTime * 0.09 + float(lane) * 0.37 + 0.11 * sin(float(lane) * 5.0));
  col += c * (1.0 - uPlay) * soft * (smoothstep(0.0, 0.05, drift) * smoothstep(0.2, 0.05, drift) * 0.42);

  // the line, and on it one round button per lane
  col += PAPER * 0.75 * (1.0 - smoothstep(0.004, 0.004 + pv * 1.3, abs(v - LINE)));
  vec2 p = vec2(f * W * 0.25, (v - LINE) * D);
  float r = length(p), px = fwidth(r), inside = 1.0 - smoothstep(0.078, 0.078 + px, r), ring = inside * smoothstep(0.066 - px, 0.066, r);
  col = mix(col, vec3(0.006, 0.007, 0.016) + c * (0.05 + 0.75 * press), inside);
  col += c * ring * (0.85 + 1.3 * press);

  // a finger: the lane glows upwards. A hit: a ring runs outwards
  col += c * soft * press * exp(-up * 4.0) * smoothstep(0.0, LINE, v) * 0.32;
  float wave = 0.078 + hit * 0.32, burn = exp(-hit * 7.0) * good;
  col += mix(c, vec3(1.0), 0.45) * burn * (1.0 - smoothstep(0.0, 0.016 + hit * 0.03, abs(r - wave))) * 1.5;
  col += c * soft * burn * exp(-up * 2.2) * smoothstep(0.0, LINE, v) * 0.5;
  gl_FragColor = vec4(far(col), 1.0);
}`;

// aNote: lane, ms, length in ms, what became of it (NOTE)
const NOTE_VERT = /* glsl */`
${COMMON}
attribute vec4 aNote;
uniform float uMine;
varying vec3 vWorld, vColor;
varying vec3 vAt;
varying float vLost, vUp;
void main() {
  bool held = aNote.w > 0.5 && aNote.w < 1.5, gone = aNote.w > 1.5 && aNote.w < 2.5;
  float v = held ? LINE : placeOf(aNote.y), size = smoothstep(1.02, 0.95, v);
  vLost = aNote.w > 2.5 ? 1.0 : 0.0;
  if (gone || v > 1.02) size = 0.0;
  size *= uMine > 0.5 ? smoothstep(-0.05, 0.0, v) : smoothstep(LINE - 0.035, LINE, v);
  vec3 p = position * size;
  vAt = position; vUp = normal.y;
  vColor = uLane[int(aNote.x + 0.5)];
  p.x += (aNote.x - 1.5) * W * 0.25;
  p.y += vLost > 0.5 ? 0.004 : 0.016;
  p.z += (0.5 - v) * D;
  vec4 at = modelMatrix * vec4(p, 1.0);
  vWorld = at.xyz;
  gl_Position = projectionMatrix * viewMatrix * at;
}`;
const NOTE_FRAG = /* glsl */`
${FOG}
varying vec3 vColor, vAt;
varying float vLost, vUp;
void main() {
  float core = step(0.5, vUp) * (1.0 - smoothstep(0.009, 0.014, abs(vAt.z))) * (1.0 - smoothstep(0.066, 0.074, abs(vAt.x)));
  vec3 lit = mix(vColor * (vUp > 0.5 ? 0.95 : 0.34), vec3(1.25, 1.18, 1.05), core);
  vec3 lost = vec3(0.045, 0.042, 0.06) * (vUp > 0.5 ? 1.0 : 0.5);
  gl_FragColor = vec4(far(mix(lit, lost, vLost)), 1.0);
}`;

const TAIL_VERT = /* glsl */`
${COMMON}
attribute vec4 aNote;
uniform float uMine;
varying vec3 vWorld, vColor;
varying vec2 vPart;
varying float vHeld, vLost;
void main() {
  bool held = aNote.w > 0.5 && aNote.w < 1.5, gone = aNote.w > 1.5 && aNote.w < 2.5;
  float low = placeOf(aNote.y), high = placeOf(aNote.y + aNote.z), floorV = uMine > 0.5 ? 0.0 : LINE;
  if (held) floorV = LINE;
  low = clamp(low, floorV, 1.0); high = clamp(high, floorV, 1.0);
  if (gone) high = low;
  vHeld = held ? 1.0 : 0.0; vLost = aNote.w > 2.5 ? 1.0 : 0.0;
  vPart = vec2(position.x * 2.0, mix(low, high, position.z));
  vColor = uLane[int(aNote.x + 0.5)];
  vec3 p = vec3(position.x * 0.115 + (aNote.x - 1.5) * W * 0.25, 0.008, (0.5 - vPart.y) * D);
  vec4 at = modelMatrix * vec4(p, 1.0);
  vWorld = at.xyz;
  gl_Position = projectionMatrix * viewMatrix * at;
}`;
const TAIL_FRAG = /* glsl */`
${FOG}
uniform float uTime;
varying vec3 vColor;
varying vec2 vPart;
varying float vHeld, vLost;
void main() {
  float x = abs(vPart.x), px = fwidth(vPart.x), rim = smoothstep(0.72 - px, 0.72, x);
  vec3 c = vColor * mix(0.2 + 0.5 * rim, 0.62 + 0.5 * rim + 0.12 * sin(vPart.y * 60.0 + uTime * 16.0), vHeld);
  gl_FragColor = vec4(far(mix(c, vec3(0.03, 0.028, 0.04) * (1.0 + rim), vLost)), 1.0);
}`;

/** env: { uFogDensity, uFogColor, uTime } of the engine. kit: the box of parts of the props. */
export function createBed(kit, env) {
  const { THREE } = kit, group = new THREE.Group();
  const shared = {
    uFogDensity: env.uFogDensity, uFogColor: env.uFogColor, uTime: env.uTime, uLane: { value: LANE_COLORS.map(c => new THREE.Color(c)) },
    uSong: { value: 0 }, uAhead: { value: 2000 }, uMine: { value: 0 },
  };
  const own = { uPlay: { value: 0 }, uBeatMs: { value: 600 }, uBeats: { value: 4 }, uPress: { value: new THREE.Vector4() }, uHit: { value: new THREE.Vector4(NEVER, NEVER, NEVER, NEVER) }, uGood: { value: new THREE.Vector4() } };
  const plane = new THREE.PlaneGeometry(W, D).rotateX(-Math.PI / 2);
  group.add(new THREE.Mesh(plane, new THREE.ShaderMaterial({ name: 'club.lanes', vertexShader: BED_VERT, fragmentShader: BED_FRAG, uniforms: { ...shared, ...own } })));

  let meshes = [], notes = null;
  function clear() {
    for (const m of meshes) { group.remove(m); m.geometry.dispose(); m.material.dispose(); }
    meshes = []; notes = null;
  }
  function instanced(shape, list, name, vertexShader, fragmentShader) {
    const g = new THREE.InstancedBufferGeometry(), data = new Float32Array(list.length * 4);
    g.index = shape.index;
    for (const key of ['position', 'normal']) if (shape.attributes[key]) g.setAttribute(key, shape.attributes[key]);
    list.forEach((n, i) => data.set([n.lane, n.ms, n.hold, NOTE.waiting], i * 4));
    const a = new THREE.InstancedBufferAttribute(data, 4);
    a.setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('aNote', a);
    g.instanceCount = list.length;
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), Math.hypot(W, D) / 2 + 0.1);
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ name, vertexShader, fragmentShader, uniforms: shared, side: THREE.DoubleSide }));
    meshes.push(m);
    group.add(m);
    return a;
  }

  const down = [false, false, false, false], press = own.uPress.value, hit = own.uHit.value, good = own.uGood.value;
  return {
    group,
    /** Lays the notes of a chart on the lanes; null takes them away. mine: hits and misses are told with `state`, otherwise notes just end at the line. */
    lay(c, mine) {
      clear();
      own.uPlay.value = c ? 1 : 0;
      shared.uMine.value = mine ? 1 : 0;
      hit.set(NEVER, NEVER, NEVER, NEVER); press.set(0, 0, 0, 0); down.fill(false);
      if (!c) return;
      own.uBeatMs.value = c.song.beatMs; own.uBeats.value = c.song.beats; shared.uAhead.value = c.level.ahead;
      const strip = new THREE.BufferGeometry();
      strip.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, 0, 0, 0.5, 0, 0, 0.5, 0, 1, -0.5, 0, 1], 3));
      strip.setIndex([0, 1, 2, 0, 2, 3]);
      const long = c.notes.filter(n => n.hold), where = new Map(long.map((n, i) => [n, i]));
      const tails = long.length ? instanced(strip, long, 'club.lanes.tail', TAIL_VERT, TAIL_FRAG) : null;
      const gems = instanced(kit.box(0.205, 0.034, 0.082, null, null, { bevel: 0.012 }).geometry.clone(), c.notes, 'club.lanes.note', NOTE_VERT, NOTE_FRAG);
      notes = { gems, tails, tailOf: c.notes.map(n => where.get(n) ?? -1) };
    },
    /** What became of note i, one of NOTE. */
    state(i, what) {
      if (!notes) return;
      notes.gems.array[i * 4 + 3] = what; notes.gems.needsUpdate = true;
      const t = notes.tailOf[i];
      if (t >= 0) { notes.tails.array[t * 4 + 3] = what; notes.tails.needsUpdate = true; }
    },
    /** A finger goes down on a lane or leaves it. */
    press(lane, on) { press.setComponent(lane, on ? 1 : 0.6); down[lane] = on; },
    /** strength 0..1 of the flash on a lane. */
    flash(lane, strength) { hit.setComponent(lane, 0); good.setComponent(lane, strength); },
    /** ms: time in the song. */
    tick(ms, dt) {
      shared.uSong.value = ms;
      if (!notes) return;
      for (let i = 0; i < 4; i++) {
        if (!down[i] && press.getComponent(i) > 0) press.setComponent(i, Math.max(0, press.getComponent(i) - dt * 5));
        const age = hit.getComponent(i);
        if (age < NEVER) hit.setComponent(i, Math.min(NEVER, age + dt));
      }
    },
    dispose: clear,
  };
}
