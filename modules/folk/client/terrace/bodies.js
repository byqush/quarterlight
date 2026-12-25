// What people without a name are drawn with: one drawing for those near by, a plainer one for those far away, and one for the things they carry. That is at
// most three draw calls for everybody. Every joint is turned on the graphics chip from the numbers of a POSE (moves.js), every coat, hat and bag comes from a
// LOOK (looks.js), and what is sewn on them and what is in a face is painted (paint.js). They have no name: whoever has one is a player or somebody of the city with a plate.
import { PAINT, RADIUS } from './paint.js';

const TAU = Math.PI * 2;
const NEAR = 24;                              // metres from the camera within which somebody has a face
const MOST = { near: 20, far: 20, things: 14 };
const AFTER = 50;                             // place in the order of drawing: after everything solid, before the sky (10000)
export const HIP = 0.86, SHOULDER = 1.31, NECK = 1.4;
const KNEE = 0.45, ELBOW = 1.05, SIDE = 0.215;          // metres above the ground, and from the middle to a shoulder

/** What somebody wears or carries: one bit each. AIR: the feet are off the ground, so there is no shadow under them. */
export const WEAR = { hat: 1, cap: 2, long: 4, bun: 8, beard: 16, coat: 32, skirt: 64, satchel: 128, pack: 256, basket: 512, scarf: 1024, bald: 2048, air: 4096 };
/** Things, by number. */
export const THING = { umbrella: 1, cart: 2, wing: 3, crate: 4, ladder: 5, bowl: 6, kite: 7, pot: 8, coin: 9 };

// Joints: 0 body, 1 3 right leg and shin, 2 4 left, 5 7 right arm and forearm, 6 8 left, 9 head, 10 hem of a coat, 11 shadow
const BODY = 0, THIGH = 1, SHIN = 3, ARM = 5, FOREARM = 7, HEAD = 9, HEM = 10, SHADE = 11;
// Colours: skin, coat, legs, hair, what goes with it, shoes, dark, and the crown of the head: hair, or a cap
const SKIN = 0, COAT = 1, LEGS = 2, HAIR = 3, ACCENT = 4, SHOES = 5, DARK = 6, CROWN = 7, STRAW = 8, TRIM = 9;

// Whoever stands or walks right before the lens thins out, as players do and nearly as late (client/kernel/camera-fade.js), instead of filling the picture with the back of a
// head. Whoever one talks to with one's own eyes stands a little more than a metre away, and has a whole face.
const CLEAR = /* glsl */`float clear() {
  vec3 at = (modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
  at.y = clamp(cameraPosition.y, at.y + 0.3, at.y + 1.7);
  return smoothstep(0.5, 1.1, distance(at, cameraPosition));
}`;
const DECLARE = /* glsl */`
attribute vec4 aPart, aLegs, aArms, aBend, aMore, aPaint, aDress;
varying float vHere;
varying vec3 vAt, vTrim, vShirt;
varying vec4 vKind, vBag;
vec2 turned(vec2 p, float a) { float s = sin(a), c = cos(a); return vec2(p.x * c - p.y * s, p.x * s + p.y * c); }
void swing(inout vec3 p, inout vec3 n, float y, float a) { p.yz = turned(p.yz - vec2(y, 0.0), a) + vec2(y, 0.0); n.yz = turned(n.yz, a); }
bool wears(float bit) { return mod(floor(aMore.z / bit), 2.0) > 0.5; }
vec3 paint(float p) { vec3 c = vec3(floor(p / 65536.0), mod(floor(p / 256.0), 256.0), mod(p, 256.0)) / 255.0; return c * c; }
${CLEAR}
void main() {`;
// aLegs: right hip, left hip, right knee, left knee.   aArms: right and left forward, right and left outward.   aBend: elbows, head to the side, head down.   aMore: lean, how much is there, what is worn, how low
const MOVE = /* glsl */`
  float joint = aPart.x, right = mod(joint, 2.0), option = aPart.z;
  vHere = aMore.y * clear();
  if (joint > 0.5 && joint < 4.5) {
    if (joint > 2.5) swing(transformed, objectNormal, ${KNEE.toFixed(2)}, -mix(aLegs.w, aLegs.z, right));
    swing(transformed, objectNormal, ${HIP.toFixed(2)}, mix(aLegs.y, aLegs.x, right));
  } else if (joint > 4.5 && joint < 8.5) {
    if (joint > 6.5) swing(transformed, objectNormal, ${ELBOW.toFixed(2)}, mix(aBend.y, aBend.x, right));
    swing(transformed, objectNormal, ${SHOULDER.toFixed(2)}, mix(aArms.y, aArms.x, right));
    float side = right * 2.0 - 1.0, out1 = side * mix(aArms.w, aArms.z, right);
    vec2 pivot = vec2(side * ${SIDE.toFixed(3)}, ${SHOULDER.toFixed(2)});
    transformed.xy = turned(transformed.xy - pivot, out1) + pivot;
    objectNormal.xy = turned(objectNormal.xy, out1);
  } else if (joint > 8.5 && joint < 9.5) {
    swing(transformed, objectNormal, ${NECK.toFixed(2)}, -aBend.w);
    transformed.zx = turned(transformed.zx, aBend.z);
    objectNormal.zx = turned(objectNormal.zx, aBend.z);
  } else if (joint > 9.5 && joint < 10.5) {
    float low = clamp((${HIP.toFixed(2)} - transformed.y) * 2.4, 0.0, 1.0);
    if (wears(${WEAR.skirt.toFixed(1)})) transformed.xz *= 1.0 + low * 0.3; else if (!wears(${WEAR.coat.toFixed(1)})) transformed.y = max(transformed.y, 0.74);
    float leg = clamp(mix(aLegs.y, aLegs.x, smoothstep(-0.13, 0.13, position.x)), -0.9, 1.45);
    swing(transformed, objectNormal, ${HIP.toFixed(2)}, leg * mix(0.72, 1.0, smoothstep(1.0, 1.4, leg)) * low);                    // over the knees of whoever sits
  }
  if (joint < 0.5 || joint > 4.5 && joint < 9.5) swing(transformed, objectNormal, ${HIP.toFixed(2)}, -aMore.x);
  if (joint > 10.5) { vHere *= wears(${WEAR.air.toFixed(1)}) ? 0.0 : 1.0; transformed.y += 0.0006 * distance(cameraPosition, instanceMatrix[3].xyz); } else transformed.y -= aMore.w;
  if (option > 0.5 && !wears(option) || option < -0.5 && wears(-option)) transformed = vec3(0.0, 1.0, 0.0);`;
const TINT = /* glsl */`{ float s = aPart.y;
      vTint.rgb *= s < 0.5 ? paint(aPaint.x) : s < 1.5 ? instanceColor : s < 2.5 ? paint(aPaint.y) : s < 3.5 ? paint(aPaint.z) : s < 4.5 ? paint(aPaint.w) : s < 5.5 ? paint(aDress.z) : s < 6.5 ? vec3(0.008, 0.006, 0.012)
        : s < 7.5 ? (wears(${WEAR.cap.toFixed(1)}) ? paint(aPaint.w) : paint(aPaint.z)) : s < 8.5 ? vec3(0.42, 0.25, 0.1) : paint(aDress.x);
      vTint.rgb *= aPart.w;
      vAt = position; vTrim = paint(aDress.x); vShirt = paint(aDress.y);
      vKind = vec4(joint, s > 6.5 && s < 7.5 && !wears(${WEAR.cap.toFixed(1)}) ? 3.0 : s, aDress.w, wears(${WEAR.coat.toFixed(1)}) || wears(${WEAR.skirt.toFixed(1)}) ? 0.42 : 0.74);
      vBag = vec4(paint(aPaint.w), wears(${WEAR.satchel.toFixed(1)}) ? 1.0 : wears(${WEAR.pack.toFixed(1)}) ? 2.0 : 0.0); }`;

const THING_DECLARE = /* glsl */`
attribute vec4 aPart;
attribute vec4 aPose;
varying float vHere;
${CLEAR}
void main() {`;
const THING_MOVE = /* glsl */`
  vHere = aPose.y * clear();
  if (abs(aPart.x - aPose.x) > 0.5) transformed = vec3(0.0);
  if (aPart.x > 2.5 && aPart.x < 3.5) { transformed.x *= max(0.06, aPose.z); transformed.y -= (1.0 - aPose.z) * 0.5; }`;
const THING_TINT = 'vTint.rgb *= mix(vec3(aPart.y, aPart.z, aPart.w) * vec3(aPart.y, aPart.z, aPart.w), instanceColor * aPart.z, step(1.5, aPart.y));';

const SHAPE = 'vec3 transformed = position, objectNormal = normal;', COLOUR = 'vTint.rgb *= instanceColor;', BASE = 'vec4 base = vec4(uColor, uOpacity);', CUT = 'if (base.a < uCut) discard;';
/** The places in the shader of the kernel's material where ours goes in. The test looks whether they are still there. */
export const SEAMS = { vertex: ['void main() {', SHAPE, COLOUR], fragment: ['void main() {', BASE, CUT] };
// The same dots leave everywhere in the picture, so somebody who goes through a door thins out instead of turning into glass.
const THIN = /* glsl */`if (!SPOT && vHere < 0.999 && fract(52.9829189 * fract(dot(floor(gl_FragCoord.xy), vec2(0.06711056, 0.00583715)))) >= vHere) discard;\n  ${BASE}`;

// ── shapes ────────────────────────────────────────────────────────────────
/** Joins [geometry, place, turn, size, the four numbers every point of it carries] into one drawing. */
function join(THREE, parts) {
  const position = [], normal = [], part = [], m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), s = new THREE.Vector3();
  for (const { g, at, rot, size, tag } of parts) {
    const one = g.index ? g.toNonIndexed() : g.clone();
    one.applyMatrix4(m.compose(v.set(...at), q.setFromEuler(e.set(...(rot ?? [0, 0, 0]))), s.set(...(size ?? [1, 1, 1]))));
    const p = one.attributes.position.array, n = one.attributes.normal.array;
    for (let i = 0; i < p.length; i += 3) {
      position.push(p[i], p[i + 1], p[i + 2]); normal.push(n[i], n[i + 1], n[i + 2]);
      part.push(...tag);
    }
    g.dispose(); one.dispose();
  }
  const out = new THREE.BufferGeometry();
  for (const [name, list, size] of [['position', position, 3], ['normal', normal, 3], ['aPart', part, 4]]) out.setAttribute(name, new THREE.Float32BufferAttribute(list, size));
  return out;
}

/** Somebody who stands upright and looks along -Z. fine: with a face, rounder. Every triangle is paid for by thirty people at once, so nothing is rounder than one sees. */
function person(THREE, fine) {
  const list = [], n = fine ? 7 : 4;
  const put = (g, at, [joint, slot, option = 0, shade = 1], rot, size) => list.push({ g, at, rot, size, tag: [joint, slot, option, shade] });
  const tube = (r0, r1, h, seg = n) => new THREE.CylinderGeometry(r0, r1, h, seg, 1, true);
  const ball = (r, a, b, ...cut) => new THREE.SphereGeometry(r, a, b, ...cut);
  const box = (x, y, z) => new THREE.BoxGeometry(x, y, z);
  const turned = (points, seg) => new THREE.LatheGeometry(points.map(([r, y]) => new THREE.Vector2(r, y)), seg);
  for (const [s, k] of [[1, 0], [-1, 1]]) {
    put(tube(0.095, 0.077, 0.44), [s * 0.1, 0.66, 0], [THIGH + k, LEGS]);
    put(tube(0.077, 0.062, 0.38), [s * 0.1, 0.26, 0], [SHIN + k, LEGS, 0, 0.94]);
    put(fine ? ball(0.1, 7, 3) : ball(0.105, 5, 2), [s * 0.1, 0.055, -0.045], [SHIN + k, SHOES], null, [0.72, 0.6, 1.45]);
    put(tube(0.07, 0.056, 0.28), [s * 0.235, 1.18, 0], [ARM + k, COAT, 0, 0.96], [0, 0, s * 0.07]);
    if (fine) put(ball(0.078, 7, 2, 0, TAU, 0, Math.PI / 2), [s * 0.222, 1.3, 0], [ARM + k, COAT, 0, 0.98]);
    put(tube(0.057, 0.047, 0.25), [s * 0.246, 0.94, 0], [FOREARM + k, COAT, 0, 0.96]);
    put(fine ? ball(0.052, 6, 3) : ball(0.055, 4, 2), [s * 0.248, 0.79, -0.005], [FOREARM + k, SKIN], null, [0.85, 1.15, 1]);
    if (fine) {
      put(ball(0.036, 4, 2), [s * 0.185, 1.555, 0.005], [HEAD, SKIN, 0, 0.92], null, [0.45, 1, 0.8]);
    }
  }
  const waist = [[0.17, 0.75], [0.198, 0.86], [0.18, 1.0], [0.207, 1.18], [0.196, 1.3], [0.115, 1.385], [0.075, 1.41]];
  put(turned(fine ? waist : [waist[0], waist[2], waist[4], waist[6]], fine ? 9 : 6), [0, 0, 0], [BODY, COAT], null, [1.08, 1, 0.8]);
  if (fine) { put(tube(0.068, 0.072, 0.12, 6), [0, 1.42, 0.005], [BODY, SKIN, 0, 0.82]); put(tube(0.088, 0.122, 0.06, 9), [0, 1.398, 0.004], [BODY, TRIM], [-0.12, 0, 0]); }      // the neck, and a collar round it
  put(turned([[0.205, 0.9], [0.222, 0.72], [0.25, 0.42]].reverse(), fine ? 9 : 6), [0, 0, 0], [HEM, COAT, 0, 0.93], null, [1.08, 1, 0.86]);
  put(ball(0.186, fine ? 11 : 7, fine ? 7 : 4), [0, 1.565, 0], [HEAD, SKIN], null, [1, 1.1, 0.98]);
  // the crown: hair for some, a knitted cap for others
  put(ball(0.203, fine ? 10 : 6, fine ? 4 : 2, 0, TAU, 0, Math.PI * 0.53), [0, 1.6, 0.018], [HEAD, CROWN, -WEAR.bald], [0.2, 0, 0], [1, 1, 1]);
  put(ball(0.17, fine ? 6 : 4, fine ? 3 : 2, 0, Math.PI), [0, 1.52, 0.06], [HEAD, HAIR, -WEAR.bald, 0.93], [0, Math.PI, 0], [1.05, 1.1, 0.85]);
  put(ball(0.05, fine ? 5 : 4, fine ? 3 : 2), [0, 1.815, 0.055], [HEAD, ACCENT, WEAR.cap, 1.15]);
  put(turned((fine ? [[0.2, 1.62], [0.228, 1.45], [0.205, 1.3], [0.12, 1.27]] : [[0.2, 1.62], [0.228, 1.45], [0.19, 1.28]]).reverse(), fine ? 8 : 5), [0, 0, 0.05], [HEAD, HAIR, WEAR.long, 0.96], null, [1, 1, 0.82]);
  put(ball(0.09, fine ? 6 : 4, fine ? 4 : 2), [0, 1.74, 0.17], [HEAD, HAIR, WEAR.bun, 0.96]);
  put(ball(0.13, fine ? 7 : 4, fine ? 3 : 2), [0, 1.465, -0.095], [HEAD, HAIR, WEAR.beard, 0.95], null, [1.02, 0.72, 0.75]);
  put(new THREE.ConeGeometry(0.335, 0.05, fine ? 11 : 6, 1, !fine), [0, 1.672, 0.01], [HEAD, ACCENT, WEAR.hat], [0.08, 0, 0]);
  const [rim, lid, sides] = fine ? [0.222, 0.172, 9] : [0.25, 0.19, 5];                    // wide enough that no hair comes through between two corners
  put(new THREE.CylinderGeometry(lid, rim, 0.17, sides, 1, true), [0, 1.755, 0.02], [HEAD, ACCENT, WEAR.hat, 1.05], [0.08, 0, 0]); put(new THREE.CircleGeometry(lid, sides), [0, 1.84, 0.027], [HEAD, ACCENT, WEAR.hat, 1.05], [0.08 - Math.PI / 2, 0, 0]);
  if (fine) {
    put(ball(0.026, 4, 2), [0, 1.53, -0.185], [HEAD, SKIN, 0, 0.94]);
    put(new THREE.TorusGeometry(0.1, 0.012, 3, 5, Math.PI), [0.25, 0.67, 0], [FOREARM, STRAW, WEAR.basket, 0.8], [0, Math.PI / 2, 0]);
    put(box(0.075, 0.3, 0.03), [0.07, 1.21, -0.172], [BODY, ACCENT, WEAR.scarf, 0.92], [0.1, 0, 0.05]);
  }
  put(turned(fine ? [[0.11, 1.33], [0.15, 1.37], [0.13, 1.43], [0.08, 1.44]] : [[0.14, 1.34], [0.1, 1.45]], fine ? 8 : 5), [0, 0, 0], [BODY, ACCENT, WEAR.scarf]);
  put(box(0.1, 0.22, 0.28), [0.265, 0.83, 0.03], [BODY, ACCENT, WEAR.satchel, 0.85]);
  put(box(0.29, 0.36, 0.15), [0, 1.13, 0.22], [BODY, ACCENT, WEAR.pack, 0.9]);
  put(tube(0.14, 0.11, 0.15, fine ? 8 : 4), [0.25, 0.6, 0], [FOREARM, STRAW, WEAR.basket], null, [1, 1, 1.25]); put(new THREE.CircleGeometry(0.13, fine ? 8 : 4), [0.25, 0.65, 0], [FOREARM, STRAW, WEAR.basket, 0.6], [-Math.PI / 2, 0, 0], [1, 1.25, 1]);
  put(new THREE.CircleGeometry(RADIUS * 1.05, fine ? 10 : 6), [0, 0.012, 0], [SHADE, DARK], [-Math.PI / 2, 0, 0]);
  return join(THREE, list);
}

/**
 * Everything people have with them. A colour is written into the points; the first number 2 instead of a red means: the colour of whoever owns it. Each of them carries
 * the triangles of all the others along, collapsed into one point, so all are as plain as they can be. Both sides of everything are drawn.
 */
function things(THREE) {
  const list = [], own = shade => [2, shade, 0], rgb = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255), flat = -Math.PI / 2;
  const put = (no, g, at, paint, rot, size) => list.push({ g, at, rot, size, tag: [no, ...(typeof paint === 'string' ? rgb(paint) : paint)] });
  const box = (x, y, z) => new THREE.BoxGeometry(x, y, z), sheet = (x, y) => new THREE.PlaneGeometry(x, y), rod = (r, h) => new THREE.CylinderGeometry(r, r, h, 3, 1, true), cup = (r0, r1, h, seg = 8) => new THREE.CylinderGeometry(r0, r1, h, seg, 1, true), disc = (r, seg = 8) => new THREE.CircleGeometry(r, seg);
  // the umbrella stands on the hand that holds it
  for (let i = 0; i < 8; i++) put(THING.umbrella, new THREE.ConeGeometry(0.62, 0.26, 1, 1, true, i * TAU / 8, TAU / 8), [0, 0.86, 0], own(i % 2 ? 1 : 0.72));
  put(THING.umbrella, rod(0.014, 1), [0, 0.45, 0], '#5b3a2e');
  // a pushcart with a striped roof; its owner walks behind it, at +Z
  put(THING.cart, box(0.78, 0.44, 1.05), [0, 0.68, 0], own(0.8)); put(THING.cart, box(0.84, 0.05, 1.12), [0, 0.92, 0], '#d8b27a');
  for (const s of [-1, 1]) {
    put(THING.cart, cup(0.27, 0.27, 0.05, 10), [s * 0.43, 0.28, -0.12], '#3a2a24', [0, 0, Math.PI / 2]); put(THING.cart, disc(0.24, 7), [s * 0.457, 0.28, -0.12], '#d8a44c', [0, s * Math.PI / 2, 0]);
    put(THING.cart, rod(0.024, 1.05), [s * 0.36, 1.42, -0.45], '#d8a44c'); put(THING.cart, rod(0.024, 1.05), [s * 0.36, 1.42, 0.45], '#d8a44c');
    put(THING.cart, rod(0.024, 0.5), [s * 0.3, 0.92, 0.74], '#5b3a2e', [Math.PI / 2 - 0.15, 0, 0]);
  }
  for (let i = 0; i < 5; i++) put(THING.cart, sheet(0.2, 1.3), [(i - 2) * 0.2, 1.97 - Math.abs(i - 2) * 0.035, 0], i % 2 ? '#f5ecdd' : own(1), [flat, 0, 0]);
  put(THING.cart, rod(0.02, 0.62), [0, 0.95, 0.98], '#5b3a2e', [0, 0, Math.PI / 2]);
  for (const [x, z, c] of [[-0.2, -0.25, '#e8a33d'], [0.08, -0.22, '#d9483b'], [-0.06, 0.12, '#7a9e4e'], [0.2, 0.14, '#e8a33d']]) put(THING.cart, new THREE.OctahedronGeometry(0.13, 0), [x, 1.0, z], c);
  // the wing of somebody who glides: striped canvas, like the one every visitor carries
  const strips = 9, half = 1.5;
  for (let i = 0; i < strips; i++) { const u = (i + 0.5) / strips * 2 - 1; put(THING.wing, sheet(half * 2 / strips * 1.05, 1.2), [u * half, 0.8 - 0.3 * u * u, -0.06 + 0.26 * u * u], i % 2 ? '#f5ecdd' : own(1), [flat, 0.4 * u, 0]); }
  for (const s of [-1, 1]) { put(THING.wing, rod(0.018, 0.92), [s * 0.36, 0.42, -0.15], '#c9974c', [0.25, 0, s * -0.72]); put(THING.wing, rod(0.018, 0.92), [s * 0.36, 0.42, 0.25], '#c9974c', [-0.25, 0, s * -0.72]); }
  // a crate for a table, with a board and what is played on it, and two to sit on
  put(THING.crate, box(0.64, 0.5, 0.64), [0, 0.25, 0], '#a87a4a'); put(THING.crate, sheet(0.46, 0.46), [0, 0.506, 0], '#f0dfbe', [flat, 0, 0]);
  for (const [x, z] of [[-0.11, -0.11], [0.11, 0.11], [0.11, -0.11], [-0.11, 0.11]]) put(THING.crate, sheet(0.11, 0.11), [x, 0.511, z], '#5b2a3c', [flat, 0, 0]);
  for (const [x, z, c] of [[-0.11, 0, '#d9483b'], [0.02, 0.12, '#d9483b'], [0.12, -0.1, '#38a89a'], [-0.05, -0.14, '#38a89a']]) put(THING.crate, new THREE.ConeGeometry(0.04, 0.07, 4, 1, true), [x, 0.545, z], c);
  for (const s of [-1, 1]) put(THING.crate, box(0.42, 0.42, 0.42), [0, 0.21, s * 0.86], '#8a5f38');
  // a ladder of 3.2 metres that leans to -Z
  for (const s of [-1, 1]) put(THING.ladder, box(0.05, 3.3, 0.07), [s * 0.23, 1.58, -0.42], '#c98b4a', [-0.26, 0, 0]);
  for (let i = 0; i < 9; i++) { const h = 0.3 + i * 0.34; put(THING.ladder, sheet(0.44, 0.05), [0, h, -h * 0.266], '#e0ab6a', [-0.26, 0, 0]); }
  // a bowl with two sticks, before the chest
  put(THING.bowl, cup(0.105, 0.06, 0.085, 7), [0, 0, 0], '#f0dfbe'); put(THING.bowl, disc(0.098, 7), [0, 0.03, 0], '#d98a2b', [flat, 0, 0]);
  for (const x of [0.02, 0.05]) put(THING.bowl, sheet(0.011, 0.19), [x, 0.11, 0.02], '#8a3f2c', [0.5, 0, -0.35]);
  // where the bowls come from: a counter with a cloth, a big pot and what is stacked beside it. Whoever cooks stands at +Z.
  put(THING.pot, box(1.0, 0.82, 0.5), [0, 0.41, 0], '#a8432f'); put(THING.pot, box(1.1, 0.06, 0.6), [0, 0.85, 0], '#d8b27a');
  for (let i = 0; i < 5; i++) put(THING.pot, sheet(0.2, 0.26), [(i - 2) * 0.2, 0.72, -0.275], i % 2 ? '#f5ecdd' : '#d9483b', [0.08, 0, 0]);
  put(THING.pot, cup(0.215, 0.18, 0.3), [-0.22, 1.02, 0], '#6d5a4a'); put(THING.pot, disc(0.2), [-0.22, 1.14, 0], '#e8a33d', [flat, 0, 0]); put(THING.pot, cup(0.105, 0.07, 0.2, 6), [0.28, 0.98, 0.02], '#f5ecdd');
  // the coin of whoever has got next: it leans on the glass of a machine
  put(THING.coin, disc(0.036, 9), [0, 0, 0], '#ffc24d'); put(THING.coin, disc(0.022, 7), [0, 0, 0.004], '#b9781f');
  // a paper pinwheel on a stick for whoever is small and runs
  put(THING.kite, rod(0.013, 0.5), [0, 0.25, 0], '#f5ecdd');
  for (let i = 0; i < 4; i++) put(THING.kite, new THREE.CircleGeometry(0.17, 3, i * TAU / 4, TAU / 6), [0, 0.5, -0.02], i % 2 ? '#ffd27a' : '#ff4f7b');
  return join(THREE, list);
}
/** For tests: the triangles of one of each kind, whatever is worn. */
export const triangles = THREE => [person(THREE, true), person(THREE, false), things(THREE)].map(g => g.attributes.position.count / 3);

// ── drawings ──────────────────────────────────────────────────────────────
const packed = new Map();
/** A colour as one number, its three parts as square roots of the light: 0 to 255 each. */
function pack(THREE, hex) {
  let v = packed.get(hex);
  if (v === undefined) { const c = new THREE.Color(hex), of = k => Math.round(Math.sqrt(k) * 255); packed.set(hex, v = of(c.r) * 65536 + of(c.g) * 256 + of(c.b)); }
  return v;
}
const STANDS = new Set([THING.crate, THING.ladder, THING.pot]);
/** The dark side of a flat or closed thing is drawn too: sticks and cloth are open. */
export function createBodies(app) {
  const { THREE, scene } = app.engine, at = new THREE.Vector3(), turn = new THREE.Quaternion(), way = new THREE.Euler(0, 0, 0, 'YXZ'), size = new THREE.Vector3(), matrix = new THREE.Matrix4(), tint = new THREE.Color(), tints = new Map();

  // The platform measures the light of a place in the drawing, twice a second. Here people change places whenever somebody comes into view, so the light goes with
  // the person: without that a green coat turns blue for a moment.
  const lights = new Map();
  let owner = '';

  function drawing(name, most, shape, names, [declare, move, colour, more, paint]) {
    let mesh = null, n = 0, fresh = false;
    const own = {}, keys = new Array(most);
    function make() {
      const geometry = shape(THREE), mat = app.engine.material({ color: '#ffffff', rough: 0.9, name: `folk-${name}`, ...(name === 'things' && { side: THREE.DoubleSide }) });
      for (const key of names) { own[key] = new THREE.InstancedBufferAttribute(new Float32Array(most * 4), 4); own[key].setUsage(THREE.DynamicDrawUsage); geometry.setAttribute(key, own[key]); }
      if (SEAMS.vertex.every(s => mat.vertexShader.includes(s)) && SEAMS.fragment.every(s => mat.fragmentShader.includes(s))) {
        mat.vertexShader = mat.vertexShader.replace('void main() {', () => declare).replace(SHAPE, () => `${SHAPE}${move}`).replace(COLOUR, () => colour);
        mat.fragmentShader = mat.fragmentShader.replace('void main() {', () => `varying float vHere;\n${more}\nvoid main() {`).replace(BASE, () => THIN).replace(CUT, () => `${paint}\n  ${CUT}`);
      } else app.log.warn('The material of the kernel has changed: people without a name stand still and have one colour');
      if (paint) {                                                            // the spot under the feet is mixed into the ground, the rest covers it: all in one call, after the ground has been drawn
        mat.blending = THREE.CustomBlending; mat.blendSrc = THREE.SrcAlphaFactor; mat.blendDst = THREE.OneMinusSrcAlphaFactor; mat.blendSrcAlpha = THREE.ZeroFactor; mat.blendDstAlpha = THREE.OneFactor;
      }
      mesh = new THREE.InstancedMesh(geometry, mat, most);
      if (paint) mesh.renderOrder = AFTER;
      mesh.name = `folk.${name}`;
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.setColorAt(0, tint.set('#ffffff'));
      mesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
      mesh.frustumCulled = false;
      mesh.count = 0; mesh.visible = false;
      app.engine.lit(mesh, { every: 500 });
      mesh.castShadow = false;
      scene.add(mesh);
      return mesh;
    }
    return {
      own, make: () => mesh ?? make(),
      begin() {
        if (mesh) {
          const { array } = mesh.geometry.attributes.instanceLight;
          for (let i = 0; i < n; i++) { const l = lights.get(keys[i]) ?? new Float32Array(4); lights.delete(keys[i]); lights.set(keys[i], l); for (let c = 0; c < 4; c++) l[c] = array[i * 4 + c]; }
        }
        n = 0;
      },
      /** The place in the drawing for one more, or -1. key: whose it is, the same in every frame. */
      next(color, key) {
        if (n >= most) return -1;
        if (!mesh) make();
        mesh.setMatrixAt(n, matrix);
        let c = tints.get(color);
        if (!c) tints.set(color, c = new THREE.Color(color));
        mesh.setColorAt(n, c);
        const l = lights.get(key);
        if (l) mesh.geometry.attributes.instanceLight.array.set(l, n * 4); else fresh = true;
        keys[n] = key;
        return n++;
      },
      end() {
        if (!mesh) return;
        mesh.count = n;
        mesh.visible = n > 0;
        if (!n) return;
        mesh.instanceMatrix.needsUpdate = mesh.instanceColor.needsUpdate = true;
        for (const key of names) own[key].needsUpdate = true;
        mesh.geometry.attributes.instanceLight.needsUpdate = true;
        if (fresh) { fresh = false; app.engine.lit(mesh, { every: 500 }); mesh.castShadow = false; }        // somebody new: measured now, not in half a second
      },
      get used() { return n; },
      get count() { return mesh?.visible ? n : 0; },
    };
  }

  const people = ['aLegs', 'aArms', 'aBend', 'aMore', 'aPaint', 'aDress'], shader = [DECLARE, MOVE, TINT, PAINT.declare, PAINT.main];
  const near = drawing('near', MOST.near, T => person(T, true), people, shader), far = drawing('far', MOST.far, T => person(T, false), people, shader), loose = drawing('things', MOST.things, things, ['aPose'], [THING_DECLARE, THING_MOVE, THING_TINT, '#define SPOT false', '']);
  const all = [near, far, loose];

  return {
    begin() { for (const d of all) d.begin(); if (lights.size > 300) for (const key of lights.keys()) { if (lights.size <= 150) break; lights.delete(key); } },
    end() { for (const d of all) d.end(); },
    /** Made while somebody reads the title: the way into the city does not wait for shaders. */
    warm: () => all.map(d => d.make),
    /** Is there a place left for somebody at this distance? Scenes come first, then the passers-by, the nearest of them first. */
    free: d => d < NEAR || far.used < MOST.far,
    /** Somebody for this frame. id: the same for the same person; p: { x, y, z, yaw, tip, here }, look: a LOOK, pose: a POSE, d: metres from the camera. */
    put(id, p, look, pose, d) {
      if (p.here <= 0) return;
      owner = id;
      matrix.compose(at.set(p.x, p.y, p.z), turn.setFromEuler(way.set(p.tip ?? 0, p.yaw, p.bank ?? 0)), size.set(look.wide, look.tall, look.wide));
      let to = d < NEAR ? near : far, i = to.next(look.coat, id);
      if (i < 0 && to === near) { to = far; i = to.next(look.coat, id); }
      if (i < 0) return;
      const o = i * 4, { aLegs, aArms, aBend, aMore, aPaint, aDress } = to.own, a = aLegs.array, b = aArms.array, c = aBend.array, m = aMore.array, q = aPaint.array;
      a[o] = pose.hipR; a[o + 1] = pose.hipL; a[o + 2] = pose.kneeR; a[o + 3] = pose.kneeL;
      b[o] = pose.armR; b[o + 1] = pose.armL; b[o + 2] = pose.outR; b[o + 3] = pose.outL;
      c[o] = pose.elbowR; c[o + 1] = pose.elbowL; c[o + 2] = pose.head; c[o + 3] = pose.nod;
      m[o] = pose.lean; m[o + 1] = p.here; m[o + 2] = look.wear + (pose.air ? WEAR.air : 0); m[o + 3] = pose.low;
      q[o] = look.paint[0]; q[o + 1] = look.paint[1]; q[o + 2] = look.paint[2]; q[o + 3] = look.paint[3];
      aDress.array[o] = look.dress[0]; aDress.array[o + 1] = look.dress[1]; aDress.array[o + 2] = look.dress[2]; aDress.array[o + 3] = look.style;
    },
    /** A thing for this frame; one that is carried comes right after whoever carries it. open: 0 to 1, for a wing. */
    thing(no, x, y, z, yaw, color, here = 1, open = 1, tip = 0, bank = 0) {
      if (here <= 0) return;
      matrix.compose(at.set(x, y, z), turn.setFromEuler(way.set(tip, yaw, bank)), size.set(1, 1, 1));
      const i = loose.next(color, STANDS.has(no) ? no * 1000 + Math.round(x + z) : `${owner}|${no}`);
      if (i < 0) return;
      const { array } = loose.own.aPose;
      array[i * 4] = no; array[i * 4 + 1] = here; array[i * 4 + 2] = open; array[i * 4 + 3] = 0;
    },
    paint: hex => pack(THREE, hex),
    count: () => ({ passers: near.count + far.count, near: near.count, things: loose.count }),
  };
}
