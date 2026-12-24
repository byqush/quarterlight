// The signs on the floor: where a blow will land, and when. One mesh per sign out of a small pool, one shader for all shapes. Owner: W15.1.
// The light runs from the attacker outwards and reaches the edge in the moment of the blow, so shape AND movement tell the time, not colour alone.
import { TELL } from '../shared/ids.js';

const MOST = 48, LIFT = 0.06, AFTER = 0.22;                 // signs at once; metres over the floor; seconds the flash of the blow stays
const SHAPES = { circle: 0, ring: 1, cone: 2, line: 3 }, TONES = { foe: '#ff4f7b', boss: '#ff7a3d', gift: '#38d6c4' };

const VERT = /* glsl */`
varying vec2 vAt;
void main() { vec4 w = modelMatrix * vec4(position, 1.0); vAt = position.xz; gl_Position = projectionMatrix * viewMatrix * w; }`;
const FRAG = /* glsl */`
uniform vec3 uColor; uniform vec4 uShape; uniform float uK, uAfter;       // uShape: kind, r or len, w, 0
varying vec2 vAt;
void main() {
  float kind = uShape.x, r = uShape.y, w = uShape.z, d = length(vAt), along = -vAt.y, edge, run;
  if (kind < 0.5) { edge = r - d; run = d / r; }
  else if (kind < 1.5) { edge = min(r - d, d - (r - w)); run = (d - (r - w)) / w; }
  else if (kind < 2.5) { float off = abs(atan(vAt.x, along)); edge = min(r - d, (radians(w) - off) * max(d, 0.01)); if (w > 179.0) edge = r - d; run = d / r; }
  else { edge = min(min(along, r - along), w - abs(vAt.x)); run = along / r; }
  if (edge < 0.0) discard;
  float px = max(fwidth(edge), 0.001), rim = 1.0 - smoothstep(0.09, 0.09 + px * 1.5, edge), inner = exp(-edge * 2.2) * 0.35;
  float filled = 1.0 - smoothstep(uK - 0.015, uK + 0.015, run), front = exp(-pow((run - uK) * r * 3.0, 2.0));
  float stripe = smoothstep(0.42, 0.5, abs(fract((vAt.x + vAt.y) * 0.9) - 0.5));
  float a = rim * 0.95 + inner + filled * (0.2 + stripe * 0.1) + front * 0.75 * step(0.001, uK) + uAfter * 0.8;
  gl_FragColor = vec4(uColor * (0.9 + front * 0.9 + uAfter * 1.4), clamp(a, 0.0, 1.0) * (1.0 - smoothstep(0.0, 1.0, 1.0 - uAfter) * step(1.0, uK)));
}`;

export function create(arena) {
  const { app } = arena, { THREE, scene } = app.engine, live = new Map(), idle = [];
  let plane = null;

  function mesh() {
    plane ??= new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
    const m = new THREE.Mesh(plane.clone(), new THREE.ShaderMaterial({
      vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
      uniforms: { uColor: { value: new THREE.Color() }, uShape: { value: new THREE.Vector4() }, uK: { value: 0 }, uAfter: { value: 0 } },
    }));
    m.renderOrder = 4;
    return m;
  }
  /** Draws a sign, see shared/shapes.js. The server sends them; a part may also call this for a sign of its own. */
  function show(s) {
    if (live.has(s.id) || live.size >= MOST) return;
    const m = idle.pop() ?? mesh(), far = s.shape === 'line' ? s.len : s.r, wide = (s.shape === 'line' ? Math.max(s.len, s.w) : s.r) * 2 + 0.4, u = m.material.uniforms, p = plane.attributes.position, own = m.geometry.attributes.position;
    for (let i = 0; i < p.count; i++) own.setXYZ(i, p.getX(i) * wide, 0, p.getZ(i) * wide);
    own.needsUpdate = true;
    m.geometry.computeBoundingSphere();
    m.position.set(s.x, s.y + LIFT + (live.size % 6) * 0.004, s.z);
    m.rotation.y = s.yaw ?? 0;
    u.uColor.value.set(TONES[s.tone] ?? TONES.foe); u.uShape.value.set(SHAPES[s.shape] ?? 0, far, s.w ?? 0, 0); u.uK.value = 0; u.uAfter.value = 0;
    scene.add(m);
    live.set(s.id, { s, m, over: 0 });
  }
  function hide(id) {
    const e = live.get(id);
    if (!e) return;
    live.delete(id);
    e.m.removeFromParent();
    idle.push(e.m);
  }

  app.net.on(TELL.sign, show);
  app.net.on(TELL.unsign, ({ id }) => hide(id));
  app.bus.on('world:leave', () => { for (const id of [...live.keys()]) hide(id); });
  // The first sign of the evening must not make the picture stand still: its shader is built on arrival, drawn deep under the floor for two frames.
  let warm = null, frames = 0;
  app.bus.on('world:enter', () => {
    if (!arena.inYard() || warm || idle.length) return;
    warm = mesh(); frames = 2;
    warm.frustumCulled = false; warm.position.set(app.player.x, app.player.y - 40, app.player.z);
    scene.add(warm);
  });
  app.engine.onUpdate(dt => {
    if (warm && frames-- <= 0) { warm.removeFromParent(); warm.frustumCulled = true; idle.push(warm); warm = null; }
    if (!live.size) return;
    const now = arena.now();
    for (const [id, e] of live) {
      const u = e.m.material.uniforms, k = (now - e.s.from) / (e.s.until - e.s.from);
      u.uK.value = Math.min(1, Math.max(0, k));
      if (k < 1) continue;
      e.over += dt;
      u.uAfter.value = arena.flashes() ? Math.max(0, 1 - e.over / AFTER) : Math.max(0, 0.4 - e.over / AFTER * 0.4);
      if (e.over >= AFTER) hide(id);
    }
  }, 610);
  return { api: { show, hide } };
}
