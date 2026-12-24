// The glass around everything, seen from inside: the night, chrome ribs, and the light of the hall that runs up the panes. One sphere, one shader.
// It hides the sky of the world completely, so the sky costs nothing here. Owner: W17.3.
import { GLOBE } from '../../shared/defs/float.js';
import { COLORS, HASH, NIGHT } from './glsl.js';

const RIBS = 24, HOOPS = 9;              // from pole to pole, and around

const VERT = /* glsl */`
varying vec3 vWorld;
varying vec3 vOut;
void main() {
  vOut = position;
  vec4 at = modelMatrix * vec4(position, 1.0);
  vWorld = at.xyz;
  gl_Position = projectionMatrix * viewMatrix * at;
}`;

const { tunnel: T } = GLOBE;
const FRAG = /* glsl */`
uniform float uTime, uTurn, uStars, uPulse, uTubes, uRose, uWash, uShock, uHeart, uBulbs;
varying vec3 vWorld;
varying vec3 vOut;
${COLORS}${HASH}${NIGHT}
void main() {
  if (vWorld.z > ${GLOBE.z.toFixed(1)} && abs(vWorld.x - ${GLOBE.x.toFixed(1)}) < ${T.half.toFixed(1)} && vWorld.y < ${T.top.toFixed(1)}) discard;      // the way in
  vec3 n = normalize(vOut), dir = normalize(vWorld - cameraPosition);
  float wide = length(fwidth(dir)) * 0.7, c = cos(uTurn), s = sin(uTurn);
  vec3 sky = vec3(dir.x, dir.y * c - dir.z * s, dir.y * s + dir.z * c);
  vec3 col = night(sky, wide, uTime) * uStars;
  float west = max(dot(normalize(dir.xz + 1e-4), vec2(-0.8, -0.6)), 0.0);                     // the last quarter hour of daylight
  col += (vec3(0.62, 0.15, 0.05) * exp(-abs(dir.y + 0.02) * 15.0) + vec3(0.1, 0.02, 0.05) * exp(-abs(dir.y) * 3.5)) * west * west * west * 0.27;

  // ribs: lines on the sphere, never thinner than a pixel, darker than the night with one lit edge
  float lon = atan(n.x, n.z) / 6.2831853 * ${RIBS}.0, lat = asin(clamp(n.y, -1.0, 1.0)) / 3.14159265 * ${HOOPS * 2}.0, flat_ = sqrt(max(1.0 - n.y * n.y, 1e-4));
  float dl = abs(fract(lon + 0.5) - 0.5) / ${RIBS}.0 * 6.2831853 * flat_ * ${GLOBE.r.toFixed(1)}, dh = abs(fract(lat + 0.5) - 0.5) / ${HOOPS * 2}.0 * 3.14159265 * ${GLOBE.r.toFixed(1)};
  float px = length(fwidth(vWorld)) * 0.7;
  float rib = max(1.0 - smoothstep(0.09, 0.09 + px, dl), 1.0 - smoothstep(0.06, 0.06 + px, dh)) * smoothstep(0.02, 0.09, flat_);
  float h = vWorld.y - ${GLOBE.floor.toFixed(1)}, low = exp(-max(h, 0.0) * 0.1);
  vec3 house = duo(uRose);
  vec3 chrome = vec3(0.01, 0.012, 0.02) + house * (0.02 + 0.16 * uTubes * low) + BULB * uBulbs * 0.03 * exp(-abs(h - 10.0) * 0.09);
  col = mix(col, chrome, rib);

  // the hall in the panes: strongest low down and where one looks along the glass
  float along = pow(1.0 - abs(dot(dir, n)), 2.0);
  col += house * (0.006 + 0.03 * uTubes * low + 0.035 * uWash * low) * (0.25 + along) + ROSE * uHeart * 0.02 * low;
  if (uShock >= 0.0) { float w = h - uShock * 22.0; col += mix(TEAL, vec3(1.0), 0.35) * exp(-w * w * 0.05) * exp(-uShock * 1.1) * (0.12 + 0.7 * rib); }
  gl_FragColor = vec4(col, 1.0);
}`;

export function createGlobe({ THREE, uniforms }) {
  const geometry = new THREE.SphereGeometry(GLOBE.r, 72, 48), material = new THREE.ShaderMaterial({ name: 'club.globe', vertexShader: VERT, fragmentShader: FRAG, side: THREE.BackSide, uniforms: { ...uniforms, uTurn: { value: 0 } } });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = 'club.globe';
  mesh.position.set(GLOBE.x, GLOBE.y, GLOBE.z);
  mesh.renderOrder = 9000;               // after the other solid things, only the empty part of the picture has to be shaded
  mesh.frustumCulled = false;
  return { mesh, turn(v) { material.uniforms.uTurn.value = v; }, dispose() { geometry.dispose(); material.dispose(); } };
}
