// The soft dark spot under everybody who stands on something, so that nobody seems to float where the sun does not reach. Owner: W02.5.
// One instanced call for all of them. A spot knows the slope it lies on and ends where the floor ends.
import { ORDER } from '../../../../shared/constants.js';
import { DRAW } from '../../shared/messages.js';

const MOST = 64, REACH = 42;                 // spots at once, metres from the eye
const RADIUS = 0.46, DARK = 0.68;            // of a grown person standing still
const HIGH = 2.4;                            // metres above the floor at which the last trace is gone
const UP = 0.4;                              // the look down begins this far above the feet: a step or a slope may be higher than they are
const PROBE = 0.3;                           // metres to each side at which the floor is looked for
const DOWN = [0, -1, 0], RAY = { props: true };
const NEVER = new Set(['swim', 'seat']);

const VERT = /* glsl */`
attribute vec4 aAt;       // centre and radius
attribute vec4 aFloor;    // normal of the floor and strength
attribute vec4 aSides;    // metres until the floor ends towards +x, -x, +z, -z
varying vec2 vAt;
varying float vRadius, vDark;
varying vec4 vSides;
uniform float uFogDensity;
void main() {
  vec3 n = aFloor.xyz, u = normalize(vec3(n.y, -n.x, 0.0)), w = cross(u, n);
  vAt = position.xz * aAt.w;
  vRadius = aAt.w; vSides = aSides;
  vec3 at = aAt.xyz + u * vAt.x + w * vAt.y;
  float d = distance(at, cameraPosition);
  vDark = aFloor.w * exp(-d * uFogDensity) * (1.0 - smoothstep(${(REACH * 0.7).toFixed(1)}, ${REACH.toFixed(1)}, d));
  at += n * (0.008 + d * 0.0006) + normalize(cameraPosition - at) * 0.01;
  gl_Position = projectionMatrix * viewMatrix * vec4(at, 1.0);
}`;
const FRAG = /* glsl */`
varying vec2 vAt;
varying float vRadius, vDark;
varying vec4 vSides;
void main() {
  float r = min(dot(vAt, vAt) / (vRadius * vRadius), 1.0), soft = (1.0 - r) * (1.0 - r);
  vec4 left = vSides - vec4(vAt.x, -vAt.x, vAt.y, -vAt.y);
  soft *= step(0.0, min(min(left.x, left.y), min(left.z, left.w)));
  if (soft < 0.004) discard;
  gl_FragColor = vec4(0.012, 0.008, 0.02, soft * vDark);
}`;

/** How dark and how wide a spot is when the feet are so many metres above the floor: it fades and spreads on the way up. */
export function spot(height, tall = 1) {
  const h = Math.min(Math.max(height, 0) / HIGH, 1);
  return { dark: DARK * (1 - h) ** 2, radius: RADIUS * tall * (1 + h * 0.8) };
}
/** Metres from x to the end of its cell towards the side where the floor stops. */
export const untilEdge = (x, side) => (side > 0 ? Math.floor(x) + 1 - x : x - Math.floor(x));

export function setupContact(app, a) {
  const { engine } = app, { THREE } = engine;
  const geometry = new THREE.InstancedBufferGeometry(), data = {};
  geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, 0, -1, -1, 0, 1, 1, 0, 1, 1, 0, -1]), 3));
  geometry.setIndex([0, 1, 2, 0, 2, 3]);
  for (const name of ['aAt', 'aFloor', 'aSides']) geometry.setAttribute(name, data[name] = new THREE.InstancedBufferAttribute(new Float32Array(MOST * 4), 4).setUsage(THREE.DynamicDrawUsage));
  geometry.instanceCount = 0;
  const material = new THREE.ShaderMaterial({ name: 'contact', vertexShader: VERT, fragmentShader: FRAG, uniforms: { uFogDensity: engine.uniforms.uFogDensity }, transparent: true, depthWrite: false });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = 'contact';
  mesh.frustumCulled = false;
  mesh.matrixAutoUpdate = false;
  mesh.visible = false;
  mesh.renderOrder = DRAW.contact;
  a.add(mesh);

  const known = new Map(), from = [0, 0, 0];
  let round = 0;

  /** Looks down once. Returns the height of the floor, or null. */
  function floorAt(x, y, z, max) {
    from[0] = x; from[1] = y; from[2] = z;
    return app.physics.ray(from, DOWN, max, RAY);
  }

  /** What the floor under a body is like. Asked again only when he has moved, or now and then because the floor may have. */
  function feel(s, x, y, z, now) {
    if (now < s.next && (x - s.x) ** 2 + (y - s.y) ** 2 + (z - s.z) ** 2 < 0.0009) return;
    s.x = x; s.y = y; s.z = z; s.next = now + 0.3;
    const hit = floorAt(x, y + UP, z, HIGH + UP);
    s.on = hit !== null && hit.normal[1] > 0.3;
    if (!s.on) return;
    s.floor = hit.point[1];
    s.nx = hit.normal[0]; s.ny = hit.normal[1]; s.nz = hit.normal[2];
    for (let i = 0; i < 4; i++) {
      const side = i & 1 ? -1 : 1, onX = i < 2, there = floorAt(x + (onX ? PROBE * side : 0), s.floor + 0.3, z + (onX ? 0 : PROBE * side), 0.6);
      s.sides[i] = there && Math.abs(there.point[1] - s.floor) < 0.28 ? 9 : untilEdge(onX ? x : z, side);
    }
  }

  function put(i, x, z, s, dark, radius) {
    const o = i * 4, at = data.aAt.array, floor = data.aFloor.array, sides = data.aSides.array;
    at[o] = x; at[o + 1] = s.floor; at[o + 2] = z; at[o + 3] = radius;
    floor[o] = s.nx; floor[o + 1] = s.ny; floor[o + 2] = s.nz; floor[o + 3] = dark;
    for (let k = 0; k < 4; k++) sides[o + k] = s.sides[k];
  }

  engine.onUpdate((dt, t) => {
    let n = 0;
    if (a.inWorld() && app.voxels.world) {
      const everybody = app.players.all(), eye = engine.camera.position;
      round++;
      for (let i = 0; i < everybody.length && n < MOST; i++) {
        const p = everybody[i], object = p.avatar?.object;
        if (!object || NEVER.has(p.mode) || (p.me ? a.parts.photo?.hidesMe : !object.visible)) continue;
        const { x, y, z } = object.position;                       // where the figure is drawn, not where the last message put it
        if ((x - eye.x) ** 2 + (y - eye.y) ** 2 + (z - eye.z) ** 2 > REACH * REACH) continue;
        let s = known.get(p.id);
        if (!s) known.set(p.id, s = { x: 1e9, y: 0, z: 0, next: 0, on: false, floor: 0, nx: 0, ny: 1, nz: 0, sides: [9, 9, 9, 9], round: 0 });
        s.round = round;
        feel(s, x, y, z, t);
        if (!s.on) continue;
        const { dark, radius } = spot(y - s.floor, p.avatar.height > 0 ? p.avatar.height / 1.83 : 1);
        if (dark > 0.01) put(n++, x, z, s, dark, radius);
      }
      if (known.size > everybody.length) for (const [id, s] of known) if (s.round !== round) known.delete(id);
    }
    mesh.visible = n > 0;
    geometry.instanceCount = n;
    if (n) for (const k in data) { const d = data[k]; d.clearUpdateRanges(); d.addUpdateRange(0, n * 4); d.needsUpdate = true; }
  }, ORDER.CAMERA + 70);
  app.bus.on('world:leave', () => known.clear());

  return {
    /** How many spots lie in the picture right now. */
    get count() { return mesh.visible ? geometry.instanceCount : 0; },
  };
}
