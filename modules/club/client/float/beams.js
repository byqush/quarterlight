// Eight spotlights on the ring. While people dance they draw slow figures on the floor, at the Drop they turn up into the air after them.
// One draw call: every beam is a strip that turns to the eye, soft at its edges. Owner: W17.3.
import { GLOBE, around } from '../../shared/defs/float.js';
import { COLORS } from './glsl.js';

const COUNT = 8, LONG = 27;                              // beams, metres one reaches in the open air
const { ring: O } = GLOBE, FROM_Y = O.y - 0.1;

const VERT = /* glsl */`
attribute vec3 aFrom;
attribute float aNumber;
uniform vec4 uTo[${COUNT}];                              // where it ends, and its strength
varying vec2 vAt;
varying float vPower, vRose, vNear;
void main() {
  int i = int(aNumber + 0.5);
  vec3 to = uTo[i].xyz, way = to - aFrom, at = aFrom + way * position.y;
  vec3 side = normalize(cross(way, cameraPosition - at));
  at += side * position.x * (0.12 + 0.95 * position.y);
  vAt = position.xy; vPower = uTo[i].w; vRose = mod(aNumber, 2.0);
  vNear = smoothstep(1.0, 6.0, distance(cameraPosition, at));                // nobody stands inside a wall of light
  gl_Position = projectionMatrix * viewMatrix * vec4(at, 1.0);
}`;
const FRAG = /* glsl */`
uniform float uBeams, uUp;
varying vec2 vAt;
varying float vPower, vRose, vNear;
${COLORS}
void main() {
  float across = 1.0 - vAt.x * vAt.x, along = mix(0.35 + 0.65 * exp(-vAt.y * 3.0), exp(-vAt.y * 1.9) * (1.0 - vAt.y), uUp);
  gl_FragColor = vec4(mix(TEAL, ROSE, vRose) * across * across * along * vPower * uBeams * vNear * 0.17, 1.0);
}`;

export function createBeams({ THREE, uniforms, spots }) {
  const g = new THREE.InstancedBufferGeometry(), from = new Float32Array(COUNT * 3), rows = 6, position = [], index = [];
  for (let i = 0; i <= rows; i++) position.push(-1, i / rows, 0, 1, i / rows, 0);
  for (let i = 0; i < rows; i++) index.push(i * 2, i * 2 + 1, i * 2 + 3, i * 2, i * 2 + 3, i * 2 + 2);
  const home = Array.from({ length: COUNT }, (_, i) => { const [x, z] = around((i + 0.5) / COUNT * 360, O.r - 0.62); from.set([x, FROM_Y, z], i * 3); return { x, z, a: (i + 0.5) / COUNT * Math.PI * 2 }; });
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  g.setAttribute('aFrom', new THREE.InstancedBufferAttribute(from, 3));
  g.setAttribute('aNumber', new THREE.InstancedBufferAttribute(Float32Array.from({ length: COUNT }, (_, i) => i), 1));
  g.setIndex(index); g.instanceCount = COUNT;
  const ends = Array.from({ length: COUNT }, () => new THREE.Vector4());
  const material = new THREE.ShaderMaterial({ name: 'club.beams', vertexShader: VERT, fragmentShader: FRAG, uniforms: { ...uniforms, uTo: { value: ends } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
  const mesh = new THREE.Mesh(g, material);
  mesh.name = 'club.beams';
  mesh.frustumCulled = false;
  mesh.renderOrder = 9500;                               // after the globe, or it would paint over them
  return {
    mesh,
    /** t: bars since the start, with fraction; it stands still for people who want calm. up: 0 the floor, 1 the air. */
    update(t, up) {
      mesh.visible = uniforms.uBeams.value > 0.004;
      for (let i = 0; i < COUNT; i++) {
        const { x, z, a } = home[i], turn = t * Math.PI / 8;
        // on the floor: the four of one colour walk a slow figure together, the others against them
        const way = i % 2 ? -1 : 1, b = a + way * turn, reach = 8.2 + 4.6 * Math.sin(turn * 1.5 + (i >> 1) * Math.PI / 2);
        const fx = Math.sin(b) * reach, fz = -Math.cos(b) * reach;
        // in the air: outwards and up, crossing each other
        const lift = 0.85 + 0.35 * Math.sin(turn * 2 + a * 2), c = a + way * (0.5 + 0.4 * Math.sin(turn)), ux = Math.sin(c) * Math.cos(lift), uz = -Math.cos(c) * Math.cos(lift), uy = Math.sin(lift);
        const down = 1 - up;
        ends[i].set(down * (GLOBE.x + fx) + up * (x + ux * LONG), down * (GLOBE.floor + 0.05) + up * (FROM_Y + uy * LONG), down * (GLOBE.z + fz) + up * (z + uz * LONG), 1);
        spots[i].set(fx, fz, down * down, i % 2);
      }
    },
    dispose() { g.dispose(); material.dispose(); },
  };
}
