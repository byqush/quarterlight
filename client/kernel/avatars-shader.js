// The avatar material: bones from a small palette, surface values per vertex, the shared lighting model, and a face
// drawn from distance fields, so eyes and mouths stay sharp from arm's length to across the street and can blink, look and talk.
import { QL_UNIFORMS, QL_FUNCS } from './engine-glsl.js';
import { BONES } from './avatars-rig.js';

const POSED = /* glsl */`
uniform vec4 uBones[${BONES * 3}];
attribute vec4 aSkin;
vec4 row0, row1, row2;
void blendBones() {
  int a = int(aSkin.x + 0.5) * 3, b = int(aSkin.y + 0.5) * 3;
  float w = aSkin.z / 255.0;
  row0 = mix(uBones[a], uBones[b], w);
  row1 = mix(uBones[a + 1], uBones[b + 1], w);
  row2 = mix(uBones[a + 2], uBones[b + 2], w);
}
vec3 posed(vec3 p) { vec4 q = vec4(p, 1.0); return vec3(dot(row0, q), dot(row1, q), dot(row2, q)); }
`;

const VERT = /* glsl */`
${POSED}
attribute vec4 aColor;
attribute vec4 aMat;
varying vec3 vWorld, vNormal3, vBind;
varying vec4 vTint, vMat;
varying float vFront;
void main() {
  blendBones();
  vec4 at = modelMatrix * vec4(posed(position), 1.0);
  vNormal3 = mat3(modelMatrix) * vec3(dot(row0.xyz, normal), dot(row1.xyz, normal), dot(row2.xyz, normal));
  vWorld = at.xyz;
  vBind = position;
  vFront = -normal.z;
  vTint = vec4(pow(aColor.rgb, vec3(2.2)), aColor.a);
  vMat = aMat;
  gl_Position = projectionMatrix * viewMatrix * at;
}`;

const FACE = /* glsl */`
uniform vec4 uFaceA;      // eyes, brows, mouth, marks: style numbers
uniform vec4 uFaceB;      // closed eyes, open mouth, gaze x, gaze y
uniform vec4 uFaceC;      // raised brows, extra smile, stubble, whiskers
uniform vec3 uFaceD;      // eye height, size, 1 = glowing screen
uniform vec3 uEye, uBrow, uAccent;
float aa;
float fill(float d) { return smoothstep(aa, -aa, d); }
bool is(float v, float n) { return abs(v - n) < 0.5; }
float oval(vec2 p, vec2 r) { float k = length(p / r); return (k - 1.0) * min(r.x, r.y) * (k > 1.0 ? 1.0 : 0.9); }
float stroke(vec2 p, vec2 a, vec2 b, float r) { vec2 q = p - a, d = b - a; return length(q - d * clamp(dot(q, d) / dot(d, d), 0.0, 1.0)) - r; }
/** A bowed line from -w to w, its middle lower by bend. */
float bow(vec2 p, float w, float bend, float r) {
  float x = clamp(p.x, -w, w), y = bend * (x * x / (w * w) - 1.0), slope = 2.0 * bend * x / (w * w);
  return length(vec2(p.x - x, (p.y - y) / sqrt(1.0 + slope * slope))) - r;
}
float star(vec2 p, float r) { float a = atan(p.x, p.y), k = cos(floor(0.5 + a / 1.2566) * 1.2566 - a); return length(p) * (1.55 * k - 0.55 + 0.35 * (1.0 - k)) - r; }

struct Face { vec3 color; float ink; float rough; };

void eyes(inout Face f, vec2 p) {
  float side = p.x < 0.0 ? -1.0 : 1.0, style = uFaceA.x, open = 1.0 - uFaceB.x;
  vec2 e = vec2(abs(p.x) - 0.76, p.y), s = vec2(e.x * side, e.y), gaze = uFaceB.zw;            // e is mirrored, s is not
  vec3 dark = mix(uEye * 0.16, vec3(0.012, 0.009, 0.016), 0.55), bright = uEye * 1.25 + 0.03;
  bool screen = uFaceD.z > 0.5;
  if (screen) { dark = uEye; bright = uEye; }
  if (is(style, 3.0) || open < 0.12) {                                                         // smiling or shut: one bowed line
    float bend = is(style, 3.0) && open >= 0.12 ? -0.2 : 0.09, d = bow(e + vec2(0.0, 0.05 - bend * 0.4), 0.3, bend, 0.062);
    float k = fill(d); f.color = mix(f.color, screen ? uEye : dark, k); f.ink = max(f.ink, k); return;
  }
  vec2 size = vec2(0.27, 0.385);
  if (is(style, 1.0)) size = vec2(0.37, 0.4);
  if (is(style, 2.0)) size = vec2(0.36, 0.36);
  if (is(style, 4.0)) size = vec2(0.4, 0.34);
  if (is(style, 5.0)) size = vec2(0.155, 0.185);
  if (is(style, 7.0)) size = vec2(0.33, 0.42);
  size.y *= mix(0.12, 1.0, open);
  vec2 q = e;
  float body = oval(q, size);
  if (is(style, 4.0)) {                                                                        // sharp: cut by a slanted lid
    q = mat2(0.978, -0.208, 0.208, 0.978) * e;
    body = max(oval(q + vec2(0.0, 0.03), size), q.y - 0.13 * open);
  }
  if (is(style, 2.0)) body = max(body, e.y - 0.07 * open + e.x * 0.12);
  float k = fill(body);
  bool white = is(style, 1.0) || is(style, 2.0) || is(style, 4.0);
  if (screen) {
    float hole = white ? fill(oval(s - gaze * vec2(0.16, 0.12), vec2(0.13, 0.15) * mix(0.4, 1.0, open))) : 0.0;
    k *= 1.0 - hole; f.color = mix(f.color, uEye, k); f.ink = max(f.ink, k); return;
  }
  if (white) {
    vec3 c = vec3(0.86, 0.84, 0.82) * mix(0.62, 1.0, smoothstep(size.y, size.y - 0.3, e.y));
    vec2 i = s - gaze * vec2(0.17, 0.12);
    float r = is(style, 1.0) ? 0.235 : 0.215;
    c = mix(c, dark, fill(length(i) - r));
    c = mix(c, bright * mix(0.5, 1.3, smoothstep(r, -r, i.y)), fill(length(i) - r * 0.82));
    c = mix(c, vec3(0.008), fill(length(i) - r * 0.45));
    c = mix(c, vec3(1.0), fill(length(i - vec2(0.075, 0.09)) - 0.062) + 0.55 * fill(length(i + vec2(0.08, 0.1)) - 0.03));
    f.color = mix(f.color, c, k);
    f.rough = mix(f.rough, 0.2, k);
    float lid = is(style, 2.0) ? stroke(e, vec2(-0.36, 0.12 * open), vec2(0.37, 0.025 * open), 0.05) : is(style, 4.0) ? stroke(q, vec2(-0.37, 0.12 * open), vec2(0.44, 0.13 * open), 0.052) : max(abs(body) - 0.052, -(e.y - 0.1 * open));
    f.color = mix(f.color, dark, fill(lid));
    return;
  }
  vec3 c = mix(dark, bright * 0.75, 0.75 * smoothstep(0.02, -size.y * 0.95, e.y - gaze.y * 0.05) * (is(style, 5.0) ? 0.0 : 1.0));
  vec2 g = s - gaze * vec2(0.05, 0.04);
  if (is(style, 7.0)) c = mix(c, vec3(1.0, 0.95, 0.8), fill(star(g - vec2(0.09, 0.13), 0.085)) + 0.8 * fill(length(g + vec2(0.1, 0.15)) - 0.05));
  else c = mix(c, vec3(1.0), fill(length((g - size * vec2(0.32, 0.4)) / vec2(1.0, max(open, 0.3))) - size.x * 0.3) + 0.5 * fill(length(g + size * vec2(0.34, 0.45)) - size.x * 0.14));
  f.color = mix(f.color, min(f.color * 1.5 + 0.035, vec3(1.0)), 0.65 * fill(body - 0.045));                                       // a soft light edge, or dark eyes drown in dark skin
  f.color = mix(f.color, c, k);
  f.rough = mix(f.rough, 0.2, k);
  if (is(style, 6.0)) {
    float l = min(stroke(e, vec2(0.2, 0.24 * open), vec2(0.42, 0.36 * open), 0.034), min(stroke(e, vec2(0.25, 0.1 * open), vec2(0.47, 0.17 * open), 0.03), stroke(e, vec2(0.1, 0.34 * open), vec2(0.26, 0.5 * open), 0.034)));
    f.color = mix(f.color, dark, fill(l));
  }
}

void brows(inout Face f, vec2 p) {
  float style = uFaceA.y;
  if (is(style, 0.0)) return;
  vec2 e = vec2(abs(p.x) - 0.76, p.y - 0.66 - uFaceC.x * 0.16);
  float d;
  if (is(style, 2.0)) d = stroke(e, vec2(-0.28, -0.02), vec2(0.32, 0.03), 0.1 - 0.05 * smoothstep(-0.1, 0.4, e.x));
  else if (is(style, 3.0)) d = bow(e - vec2(0.0, 0.17), 0.31, -0.13, 0.052);
  else if (is(style, 4.0)) d = stroke(e, vec2(-0.31, -0.15), vec2(0.3, 0.08), 0.068);
  else if (is(style, 5.0)) d = bow(e - vec2(0.02, 0.09), 0.33, -0.08, 0.032);
  else d = bow(e - vec2(0.0, 0.07), 0.29, -0.06, 0.06);
  float k = fill(d);
  f.color = mix(f.color, uFaceD.z > 0.5 ? uEye : uBrow, k * (uFaceD.z > 0.5 ? 0.8 : 0.92));
  f.ink = max(f.ink, k * 0.8);
}

/** Open mouth: a rounded half disc with teeth and tongue. */
void laugh(inout Face f, vec2 p, float w, float h, bool screen) {
  float d = max(oval(p, vec2(w, h)), p.y - 0.06 * (1.0 - p.x * p.x / (w * w)) + 0.05), k = fill(d);
  vec3 c = mix(vec3(0.12, 0.016, 0.03), vec3(0.62, 0.13, 0.15), fill(oval(p + vec2(0.0, h * 1.02), vec2(w * 0.7, h * 0.62))));
  c = mix(c, vec3(0.86, 0.84, 0.8), fill(max(d + 0.03, -(p.y + 0.05 + min(h * 0.3, 0.11)))));
  f.color = mix(f.color, screen ? uEye : c, k);
  f.ink = max(f.ink, k);
}

void mouth(inout Face f, vec2 p) {
  float style = uFaceA.z, open = uFaceB.y, smile = uFaceC.y;
  bool screen = uFaceD.z > 0.5;
  vec2 m = p + vec2(0.0, uFaceC.w > 0.5 ? 0.98 : 0.93);
  if (open > 0.06) { laugh(f, m - vec2(0.0, 0.1), mix(0.2, 0.42, max(smile, open * 0.6)), mix(0.08, 0.42, open), screen); return; }
  if (is(style, 1.0)) { laugh(f, m - vec2(0.0, 0.1), 0.42, 0.3, screen); return; }
  float d;
  if (is(style, 2.0)) d = bow(m, 0.21, 0.02 + smile * 0.14, 0.042);
  else if (is(style, 3.0)) d = min(bow(m - vec2(0.05, 0.0), 0.27, 0.09, 0.045), stroke(m, vec2(0.3, 0.02), vec2(0.37, 0.11), 0.042));
  else if (is(style, 4.0)) d = min(bow(m - vec2(0.135, 0.02), 0.135, 0.11, 0.04), bow(m + vec2(0.135, -0.02), 0.135, 0.11, 0.04));
  else if (is(style, 5.0)) d = oval(m, vec2(0.12, 0.15));
  else if (is(style, 7.0)) d = min(bow(m - vec2(0.0, 0.06), 0.19, -0.07 + smile * 0.18, 0.045), stroke(m, vec2(-0.07, -0.1), vec2(0.07, -0.1), 0.025));
  else d = bow(m - vec2(0.0, 0.04), 0.34, 0.16 + smile * 0.05, 0.046);
  float k = fill(d);
  float deep = smoothstep(0.12, 0.03, dot(f.color, vec3(0.3, 0.59, 0.11)));
  vec3 lip = mix(mix(f.color * vec3(0.3, 0.12, 0.13), vec3(0.05, 0.012, 0.02), 0.45), f.color * 1.6 + vec3(0.11, 0.03, 0.035), deep);
  f.color = mix(f.color, screen ? uEye : lip, k);
  f.ink = max(f.ink, k);
  if (is(style, 6.0)) {                                                                        // two front teeth with a gap
    float t = fill(max(max(abs(abs(m.x) - 0.058) - 0.042, abs(m.y + 0.16) - 0.055), 0.0) - 0.012);
    f.color = mix(f.color, screen ? uEye : vec3(0.88, 0.86, 0.8), t); f.ink = max(f.ink, t);
  }
}

void marks(inout Face f, vec2 p) {
  float style = uFaceA.w;
  vec2 e = vec2(abs(p.x), p.y);
  if (uFaceC.z > 0.01) {
    float jaw = smoothstep(-0.5, -0.85, p.y + abs(p.x) * 0.1 - 0.12) * (1.0 - fill(oval(p + vec2(0.0, 0.93), vec2(0.46, 0.17)) - 0.02) * 0.6) + smoothstep(1.25, 1.5, e.x) * smoothstep(0.25, -0.3, p.y);
    f.color = mix(f.color, uBrow, clamp(jaw, 0.0, 1.0) * 0.42 * uFaceC.z);
  }
  if (is(style, 1.0)) f.color = mix(f.color, f.color * vec3(1.35, 0.52, 0.5) + vec3(0.05, 0.0, 0.0), 0.62 * smoothstep(0.36, 0.05, length((e - vec2(1.12, -0.48)) * vec2(1.0, 1.35))));
  if (is(style, 2.0)) {
    vec2 q = (e - vec2(0.72, -0.46)) / 0.17, cell = floor(q + 0.5), j = fract(sin(vec2(dot(cell, vec2(12.9, 78.2)), dot(cell, vec2(39.3, 11.1)))) * 437.5) - 0.5;
    if (abs(cell.x) < 2.5 && abs(cell.y) < 1.5) f.color = mix(f.color, f.color * vec3(0.55, 0.36, 0.28), 0.75 * smoothstep(0.045, 0.02, length(q - cell - j * 0.5) * 0.17));
  }
  if (is(style, 3.0)) f.color = mix(f.color, uAccent, fill(abs(p.y + 0.5 + 0.03 * sin(p.x * 9.0)) - 0.09) * fill(abs(e.x - 1.1) - 0.42));
  if (is(style, 4.0)) f.color = mix(f.color, uAccent, fill(star(p - vec2(1.12, -0.5), 0.13)) + fill(star(p - vec2(1.34, -0.24), 0.07)) + fill(star(p + vec2(1.16, 0.52), 0.1)));
  if (uFaceC.w > 0.5) {
    float w = min(stroke(e, vec2(0.62, -0.66), vec2(1.45, -0.56), 0.016), min(stroke(e, vec2(0.62, -0.76), vec2(1.45, -0.8), 0.016), stroke(e, vec2(0.6, -0.86), vec2(1.38, -1.03), 0.016)));
    f.color = mix(f.color, mix(f.color, vec3(0.9), 0.75), fill(w));
  }
}
`;

const FRAG = /* glsl */`
${QL_UNIFORMS}
${QL_FUNCS}
uniform vec4 uLight;
uniform vec4 uAppear;     // colour of the edge, and how much of the body is there: 0 nobody, 1 all
uniform float uRim;
varying vec3 vWorld, vNormal3, vBind;
varying vec4 vTint, vMat;
varying float vFront;
${FACE}
void main() {
  float edge0 = 1.0;
  if (uAppear.w < 1.0) {                                                                       // put together from the feet up, out of small panes that light up and cool down
    vec3 pane = floor(vBind * 22.0 + vec3(0.37, 0.0, 0.41));
    edge0 = uAppear.w * 2.8 - 0.12 - pane.y / 22.0 - 0.26 * fract(sin(dot(pane, vec3(12.9898, 78.233, 37.719))) * 43758.5453);
    if (edge0 < 0.0) discard;
  }
  Face f = Face(vTint.rgb, 0.0, vMat.x);
  float glow = vMat.z;
  if (vMat.w > 0.5 && vBind.z < 0.0) {
    vec2 p = vec2(vBind.x, vBind.y - uFaceD.x) * 10.0 / uFaceD.y;
    aa = clamp(length(fwidth(p)) * 0.6, 0.004, 0.5);
    if (vFront > 0.12) { marks(f, p); mouth(f, p); eyes(f, p); brows(f, p); }
  }
  vec3 n = normalize(vNormal3), v = normalize(cameraPosition - vWorld);
  if (!gl_FrontFacing) n = -n;
  vec3 c = qlLight(f.color, n, v, vWorld, cameraPosition, uLight.rgb, uLight.a, vTint.a, f.rough, vMat.y);
  float edge = 1.0 - max(dot(n, v), 0.0);
  c += uRim * edge * edge * edge * (uSkyLight * uLight.a * 0.9 + uLight.rgb * uLight.rgb * 1.6 + uSunColor * 0.12) * (f.color * 0.6 + 0.4) * vTint.a;
  // Ink on a glowing lantern stays dark; ink on a screen shines.
  c += f.color * (uFaceD.z > 0.5 ? glow * 1.9 + f.ink * 1.5 : glow * 1.9 * (1.0 - f.ink * 0.9));
  if (uAppear.w < 1.0) {
    float hot = smoothstep(0.34, 0.0, edge0);
    c = mix(c, uAppear.rgb * 1.5 + vec3(0.5, 0.4, 0.26) * hot, hot * hot) + uAppear.rgb * hot * 0.55;
    if (!gl_FrontFacing) c = uAppear.rgb * (0.5 + hot);                                        // through the gaps one sees the light inside
  }
  gl_FragColor = vec4(qlFog(c, vWorld, cameraPosition), 1.0);
}`;

const DEPTH_VERT = /* glsl */`
${POSED}
void main() { blendBones(); gl_Position = projectionMatrix * modelViewMatrix * vec4(posed(position), 1.0); }`;
const DEPTH_FRAG = 'void main() { gl_FragColor = vec4(1.0); }';

const linear = c => Math.pow(c / 255, 2.2);

/** The surface and the shadow of one avatar. Both read the same bone palette, a Float32Array that the rig fills. */
export function makeMaterials(THREE, shared, palette) {
  const uBones = { value: palette }, vec = () => ({ value: new THREE.Vector4() }), tone = () => ({ value: new THREE.Color() });
  const surface = new THREE.ShaderMaterial({
    name: 'avatar', vertexShader: VERT, fragmentShader: FRAG, side: THREE.DoubleSide,
    uniforms: { ...shared, uBones, uLight: { value: new THREE.Vector4(0, 0, 0, 1) }, uRim: { value: 0.28 }, uAppear: { value: new THREE.Vector4(0, 0, 0, 1) }, uFaceA: vec(), uFaceB: vec(), uFaceC: vec(), uFaceD: { value: new THREE.Vector3() }, uEye: tone(), uBrow: tone(), uAccent: tone() },
  });
  const depth = new THREE.ShaderMaterial({ name: 'avatar-shadow', vertexShader: DEPTH_VERT, fragmentShader: DEPTH_FRAG, side: THREE.DoubleSide, uniforms: { uBones } });
  return { surface, depth };
}

export function setFace(material, f) {
  const u = material.uniforms;
  u.uFaceA.value.set(f.eyes, f.brows, f.mouth, f.marks);
  u.uFaceC.value.set(0, 0, f.stubble, f.whiskers);
  u.uFaceD.value.set(f.eyeY, f.scale, f.screen);
  for (const [name, c] of [['uEye', f.eyeColor], ['uBrow', f.browColor], ['uAccent', f.accent]]) u[name].value.setRGB(linear(c[0]), linear(c[1]), linear(c[2]));
}
