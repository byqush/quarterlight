// The ring over the floor: 96 bulbs that show what the dancers have made, and between them a band of little lamps that talks. Owner: W17.3.
import { GLOBE, around } from '../../shared/defs/float.js';
import { COLORS, RING } from './glsl.js';
import { sweep } from './sweep.js';

const { ring: O } = GLOBE, HALF = 0.4;                  // half the thickness of the hoop
const COLS = 1024, ROWS = 16, GAP = 60;                 // lamps around and up, and the least space between two sentences

const BAND_VERT = /* glsl */`
varying vec2 vUv;
varying vec3 vWorld;
varying vec3 vN;
void main() {
  vUv = uv; vN = normal;
  vec4 at = modelMatrix * vec4(position, 1.0);
  vWorld = at.xyz;
  gl_Position = projectionMatrix * viewMatrix * at;
}`;
const BAND_FRAG = /* glsl */`
uniform sampler2D uText;
uniform float uSlide, uTubes, uRose, uBulbs, uWash, uPulse;
varying vec2 vUv;
varying vec3 vWorld;
varying vec3 vN;
${COLORS}
void main() {
  float strip = floor(min(vUv.y, 3.9999)), t = vUv.y - strip;
  vec3 v = normalize(cameraPosition - vWorld), house = duo(uRose);
  float edge = pow(1.0 - abs(dot(normalize(vN), v)), 3.0);
  vec3 col = vec3(0.012, 0.013, 0.021) + house * (0.02 * uTubes + 0.12 * edge * uTubes) + BULB * uBulbs * 0.05 * (0.4 + edge);
  if (strip == 1.0 || strip == 3.0) {
    float row = strip == 1.0 ? 1.0 - t : t, turn = strip == 1.0 ? vUv.x : 1.0 - vUv.x;
    row = (row - 0.1) / 0.8;
    if (row > 0.0 && row < 1.0) {
      vec2 at = vec2(fract(turn + uSlide) * ${COLS}.0, row * ${ROWS}.0), cell = floor(at), q = at - cell - 0.5;
      float px = max(fwidth(row) * ${ROWS}.0, 0.001);
      float far = smoothstep(0.25, 0.8, px), lit = smoothstep(0.3, 0.6, texture2D(uText, mix(cell + 0.5, at, far) / vec2(${COLS}.0, ${ROWS}.0)).r);
      float dots = mix(smoothstep(0.5, 0.32, length(q)), 0.75, far);          // far away the lamps melt into letters
      col = vec3(0.004, 0.004, 0.007) + vec3(0.012, 0.009, 0.006) * dots * (1.0 - smoothstep(0.2, 0.6, px)) + mix(BULB, vec3(1.0, 0.86, 0.6), 0.35) * lit * dots * 1.7;
    }
  }
  gl_FragColor = vec4(col, 1.0);
}`;

const BULB_VERT = /* glsl */`
uniform float uBulbs, uChase, uBeat;
attribute vec2 aPlace;                                  // how late it burns, its number
varying float vOn;
varying vec3 vN;
varying vec3 vV;
void main() {
  vec4 at = modelMatrix * instanceMatrix * vec4(position, 1.0);
  vN = normal; vV = cameraPosition - at.xyz;
  float on = smoothstep(uBulbs + 0.004, uBulbs - 0.004, aPlace.x) * step(0.004, uBulbs);
  vOn = on * mix(1.0, 0.35 + 0.65 * step(1.5, mod(aPlace.y - floor(uBeat * 2.0), 3.0)), uChase);
  gl_Position = projectionMatrix * viewMatrix * at;
}`;
const BULB_FRAG = /* glsl */`
varying float vOn;
varying vec3 vN;
varying vec3 vV;
${COLORS}
void main() {
  float face = max(dot(normalize(vN), normalize(vV)), 0.0);
  vec3 glass = vec3(0.03, 0.026, 0.028) + vec3(0.12, 0.13, 0.17) * pow(1.0 - face, 3.0);
  gl_FragColor = vec4(glass + mix(BULB, vec3(1.0, 0.9, 0.72), face * face) * vOn * (0.9 + 1.7 * face), 1.0);
}`;

export function createRing({ THREE, uniforms }) {
  const canvas = Object.assign(document.createElement('canvas'), { width: COLS, height: ROWS }), pen = canvas.getContext('2d', { willReadFrequently: true });
  const text = new THREE.CanvasTexture(canvas);
  text.minFilter = text.magFilter = THREE.LinearFilter;     // near by the shader asks for the middle of a lamp, far away for what lies between them
  text.generateMipmaps = false; text.flipY = false; text.wrapS = THREE.RepeatWrapping;

  const h = O.h / 2, r = O.r, y = O.y, slide = { value: 0 };
  const body = sweep(THREE, [[r + HALF, y - h], [r - HALF, y - h], [r - HALF, y + h], [r + HALF, y + h], [r + HALF, y - h]]);
  const band = new THREE.ShaderMaterial({ name: 'club.ring', vertexShader: BAND_VERT, fragmentShader: BAND_FRAG, uniforms: { ...uniforms, uText: { value: text }, uSlide: slide } });
  const glass = new THREE.ShaderMaterial({ name: 'club.bulbs', vertexShader: BULB_VERT, fragmentShader: BULB_FRAG, uniforms });
  const ball = new THREE.IcosahedronGeometry(0.15, 1), n = O.bulbs, bulbs = new THREE.InstancedMesh(ball, glass, n * 2), place = new Float32Array(n * 4), m = new THREE.Matrix4();
  for (let i = 0; i < n * 2; i++) {
    const deg = (i % n + 0.5) / n * 360, [x, z] = around(deg, r);
    bulbs.setMatrixAt(i, m.makeTranslation(x, y + (i < n ? -h - 0.06 : h + 0.06), z));
    place[i * 2] = Math.min(deg, 360 - deg) / 180; place[i * 2 + 1] = i % n;
  }
  ball.setAttribute('aPlace', new THREE.InstancedBufferAttribute(place, 2));
  bulbs.computeBoundingSphere();
  const mesh = new THREE.Group();
  mesh.name = 'club.ring';
  mesh.add(new THREE.Mesh(body, band), bulbs);

  let said = null;
  return {
    mesh,
    /** Writes a sentence as often around the ring as it fits. */
    say(words) {
      if (words === said) return;
      said = words;
      pen.fillStyle = '#000'; pen.fillRect(0, 0, COLS, ROWS);
      if (words) {
        pen.fillStyle = '#fff'; pen.font = '400 16px VT323'; pen.textBaseline = 'alphabetic'; pen.textAlign = 'left';      // on whole lamps: half a lamp beside it, and an M is a block
        const { width } = pen.measureText(words), times = Math.max(1, Math.min(12, Math.floor(COLS / (width + GAP))));
        for (let i = 0; i <= times; i++) pen.fillText(words, Math.round(i * COLS / times - width / 2), 13);      // the first is cut in two by the seam and ends as the last
      }
      text.needsUpdate = true;
    },
    slide(turns) { slide.value = turns; },
    dispose() { body.dispose(); ball.dispose(); band.dispose(); glass.dispose(); text.dispose(); bulbs.dispose(); },
  };
}
