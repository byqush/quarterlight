// Glints that leave the floor together with the people and hang in the air as long as they do: they show how high and how far everything is.
// One draw call, all of it on the graphics chip. Owner: W17.3.
import { GLOBE } from '../../shared/defs/float.js';
import { COLORS, HASH } from './glsl.js';

const COUNT = 320;

const VERT = /* glsl */`
uniform float uLift, uTime, uWash, uSway;
attribute float aSeed;
varying vec3 vColor;
${COLORS}${HASH}
void main() {
  float a = hash1(aSeed + 0.13), b = hash1(aSeed + 7.7), c = hash1(aSeed + 19.1), d = hash1(aSeed + 41.3);
  float turn = a * 6.2831853, r = ${GLOBE.disc.toFixed(1)} * sqrt(b) * 1.15;
  float rise = (3.0 + 30.0 * c) * (1.0 - exp(-uLift * (0.12 + 0.14 * d)));             // quick at first, then hardly at all
  vec3 at = vec3(${GLOBE.x.toFixed(1)} + sin(turn) * r, ${GLOBE.floor.toFixed(1)} + 0.1 + rise, ${GLOBE.z.toFixed(1)} + cos(turn) * r);
  at.xz += uSway * vec2(sin(uTime * 0.4 + a * 30.0), cos(uTime * 0.33 + c * 30.0)) * 0.7;
  vec4 eye = viewMatrix * vec4(at, 1.0);
  float far = -eye.z;
  gl_Position = projectionMatrix * eye;
  gl_PointSize = clamp(projectionMatrix[1][1] * 420.0 * (0.035 + 0.05 * d * d) / max(far, 0.1), 1.5, 14.0);
  vColor = mix(mix(BULB, TEAL, step(0.55, d)), ROSE, step(0.86, d)) * uWash * smoothstep(0.6, 2.5, far) * (0.7 + 0.5 * b);
}`;
const FRAG = /* glsl */`
varying vec3 vColor;
void main() {
  float d = length(gl_PointCoord - 0.5) * 2.0;
  gl_FragColor = vec4(vColor * smoothstep(1.0, 0.0, d) * (0.6 + 1.6 * smoothstep(0.5, 0.0, d)), 1.0);
}`;

export function createMotes({ THREE, uniforms }) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(COUNT * 3), 3));
  g.setAttribute('aSeed', new THREE.Float32BufferAttribute(Float32Array.from({ length: COUNT }, (_, i) => i), 1));
  const material = new THREE.ShaderMaterial({ name: 'club.motes', vertexShader: VERT, fragmentShader: FRAG, uniforms, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
  const mesh = new THREE.Points(g, material);
  mesh.name = 'club.motes';
  mesh.frustumCulled = false;
  mesh.renderOrder = 9600;
  mesh.visible = false;
  return { mesh, dispose() { g.dispose(); material.dispose(); } };
}
