// Line and coin of everybody who swings. However many there are: one draw call for all lines, one for all coins, none when nobody swings.
// My own line comes from rope.js and is where my hand is this very moment; the others hang from extra.rope of their player. Owner: W03.3.
import { ORDER } from '../../../../shared/constants.js';
import { HAND } from '../../shared/defs/weight.js';

const MOST = 48;                         // lines at once; more swinging people than that are not seen apart
const PIECES = 22;                       // bends of one line
const FAR = 170;                         // metres
const COIN = 0.1;                        // radius. A little large for a coin, or nobody would see what flies there
const OUT = 0.16, BACK = 0.2, SHIVER = 0.45;   // seconds, for the lines of others
const HEAD = 0.75;                       // the camera this close to the head means looking through one's own eyes

const VERT = /* glsl */`
attribute vec4 lFrom, lTo, lLight;       // xyz and how far it waves, xyz and how far it sags, block light and open sky
uniform float uTime;
uniform vec3 uSkyLight, uGroundLight, uSunColor;
varying vec3 vUse;
varying vec3 vShine;
varying vec3 vPlace;
void main() {
  float t = position.y, belly = 4.0 * t * (1.0 - t);
  vec3 along = lTo.xyz - lFrom.xyz;
  float len = max(length(along), 0.01);
  vec3 way = along / len, side = normalize(cross(way, abs(way.y) > 0.95 ? vec3(1.0, 0.0, 0.0) : vec3(0.0, 1.0, 0.0))), over = cross(side, way);
  vec3 p = lFrom.xyz + along * t;
  float turn = t * len * 1.5 - uTime * 34.0;
  p += (side * sin(turn) + over * cos(turn * 0.83)) * lFrom.w * belly;
  p.y -= lTo.w * belly;
  vec3 eye = cameraPosition - p;
  float dist = length(eye), wide = max(min(0.014, 0.003 + dist * 0.0065), dist * 0.00125);     // never thinner than a pixel and a half, and no beam right before the eyes
  p += normalize(cross(way, eye) + vec3(1e-5, 0.0, 0.0)) * position.x * wide;
  vUse = vec3(position.x, t * len, dist);
  vPlace = p;
  float sky = lLight.a;
  vShine = mix(uGroundLight, uSkyLight, 0.6) * (sky * sky * 0.9 + 0.1) + uSunColor * 0.3 * sky + lLight.rgb * lLight.rgb * 2.2 + lLight.rgb * 0.25 + 0.16;
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
}`;
const FRAG = /* glsl */`
uniform vec3 uFogColor;
uniform float uFogDensity;
varying vec3 vUse;
varying vec3 vShine;
varying vec3 vPlace;
void main() {
  float x = vUse.x, round_ = sqrt(max(0.0, 1.0 - x * x)), twist = fract(vUse.y * 9.0 + x * 0.32), near = 1.0 - smoothstep(6.0, 18.0, vUse.z);
  vec3 c = mix(vec3(0.86, 0.72, 0.46), vec3(0.42, 0.24, 0.1), smoothstep(0.55, 0.7, twist) * (1.0 - smoothstep(0.9, 1.0, twist)) * near);
  c *= vShine * (0.45 + 0.55 * round_);
  float fog = 1.0 - exp(-pow(vUse.z * uFogDensity, 1.35));
  gl_FragColor = vec4(mix(c, uFogColor, fog), 1.0);
}`;

/** A coin lying on its side: rim, field, and the four small panes of the window on both faces. */
function coinShape(THREE, kit) {
  const gold = kit.mat({ color: '#f0b04a', rough: 0.3, metal: 0.8 }), field = kit.mat({ color: '#a8702a', rough: 0.3, metal: 0.8 }), pane = kit.mat({ color: '#ffe2a0', rough: 0.3, metal: 0.8 });
  const parts = kit.group(kit.lathe([[0.72 * COIN, -0.011], [0.95 * COIN, -0.016], [COIN, -0.01], [COIN, 0.01], [0.95 * COIN, 0.016], [0.72 * COIN, 0.011]], gold), kit.cyl(0.8 * COIN, 0.8 * COIN, 0.016, field, [0, 0, 0], 18));
  for (const x of [-1, 1]) for (const z of [-1, 1]) parts.add(kit.box(0.27 * COIN, 0.026, 0.27 * COIN, pane, [x * 0.19 * COIN, 0, z * 0.19 * COIN], { bevel: 0 }));
  return kit.join(parts).children[0].geometry;
}

export function createDraw(app, motion, line) {
  const { engine } = app, { THREE, scene, camera } = engine, others = new Map();
  const quat = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), way = new THREE.Vector3(), hand = new THREE.Vector3(), place = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1), m4 = new THREE.Matrix4(), spin = new THREE.Quaternion();
  const light = [0, 0, 0, 1], sound = { at: null, volume: 0.8 };
  let cords = null, coins = null, buffer = null, n = 0, slack = 0;

  function build() {
    const at = [], index = [], data = new Float32Array(MOST * 12), g = new THREE.InstancedBufferGeometry();
    for (let i = 0; i <= PIECES; i++) { at.push(-1, i / PIECES, 0, 1, i / PIECES, 0); if (i) index.push(i * 2 - 2, i * 2 - 1, i * 2 + 1, i * 2 - 2, i * 2 + 1, i * 2); }
    buffer = new THREE.InstancedInterleavedBuffer(data, 12);
    buffer.setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(at), 3));
    g.setIndex(index);
    ['lFrom', 'lTo', 'lLight'].forEach((name, i) => g.setAttribute(name, new THREE.InterleavedBufferAttribute(buffer, 4, i * 4)));
    const { uTime, uSkyLight, uGroundLight, uSunColor, uFogColor, uFogDensity } = engine.uniforms;
    cords = new THREE.Mesh(g, new THREE.ShaderMaterial({ name: 'motion.line', vertexShader: VERT, fragmentShader: FRAG, side: THREE.DoubleSide, uniforms: { uTime, uSkyLight, uGroundLight, uSunColor, uFogColor, uFogDensity } }));
    cords.name = 'motion.lines';
    cords.frustumCulled = false;
    coins = new THREE.InstancedMesh(coinShape(THREE, app.props.kit), engine.material({ vertexColors: true, rough: 0.3, metal: 0.8, glow: '#ffb648', glowPower: 0.22 }), MOST);
    coins.name = 'motion.coins';
    coins.frustumCulled = false;
    coins.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    coins.count = MOST;
    engine.lit(coins, { every: 250 });
    cords.visible = coins.visible = false;
    scene.add(cords, coins);
  }

  // ── the others ────────────────────────────────────────────────────────
  /** fresh: it has just caught, so it flies out first. Otherwise the line has been hanging there since before we came. */
  function learn(player, fresh) {
    if (player.me) return;
    const at = player.extra?.rope, l = others.get(player.id);
    if (at) {
      if (l && l.goes && l.at[0] === at[0] && l.at[1] === at[1] && l.at[2] === at[2]) return;
      others.set(player.id, { player, at: at.slice(), k: fresh ? 0 : 1, goes: true, age: fresh ? 0 : 9, told: !fresh });
    } else if (l?.goes) { l.goes = false; l.age = 0; }
  }
  const all = () => { others.clear(); for (const p of app.players.all()) learn(p, false); };
  app.bus.on('world:enter', all);
  app.bus.on('net:back', all);
  app.bus.on('player:join', ({ player }) => learn(player, false));
  app.bus.on('player:update', ({ player, patch }) => { if (patch.extra && 'rope' in patch.extra) learn(player, true); });
  app.bus.on('player:leave', ({ player }) => others.delete(player.id));
  app.bus.on('world:leave', () => { others.clear(); line.reset(); });

  // ── one line ──────────────────────────────────────────────────────────
  function handOf(avatar, body) {
    const a = avatar?.anchor('handR');
    if (!a) { hand.set(body.x, body.y + HAND, body.z); return; }
    a.updateWorldMatrix(true, false);
    hand.setFromMatrixPosition(a.matrixWorld);
  }

  /** From the hand to the coin at x, y, z. whirl: radians the coin has turned, wave and sag in metres. */
  function put(x, y, z, wave, sag, whirl) {
    if (n >= MOST) return;
    const o = n * 12, d = buffer.array;
    way.set(x - hand.x, y - hand.y, z - hand.z);
    const len = way.length();
    if (len < 0.02) return;
    way.divideScalar(len);
    app.voxels.light(hand.x + way.x * len * 0.3, hand.y + way.y * len * 0.3, hand.z + way.z * len * 0.3, light);
    d[o] = hand.x; d[o + 1] = hand.y; d[o + 2] = hand.z; d[o + 3] = wave;
    d[o + 4] = x - way.x * COIN * 0.9; d[o + 5] = y - way.y * COIN * 0.9; d[o + 6] = z - way.z * COIN * 0.9; d[o + 7] = sag;
    d[o + 8] = light[0]; d[o + 9] = light[1]; d[o + 10] = light[2]; d[o + 11] = light[3];
    // The coin stands on its edge in the wall, the line at its rim.
    place.set(way.z, 0, -way.x);
    if (place.lengthSq() < 0.01) place.set(1, 0, 0);
    quat.setFromUnitVectors(up, place.normalize());
    if (whirl) quat.premultiply(spin.setFromAxisAngle(way, whirl));
    m4.compose(place.set(x - way.x * COIN * 0.35, y - way.y * COIN * 0.35, z - way.z * COIN * 0.35), quat, one);
    coins.setMatrixAt(n++, m4);
  }

  function drawMine(dt) {
    if (line.phase === 'idle') return;
    const { player } = app;
    handOf(player.avatar, player);
    if (camera.position.distanceTo(place.set(player.x, player.y + 1.6, player.z)) < HEAD) {      // through my own eyes the hand is at the edge of the picture
      const e = camera.matrixWorld.elements;
      hand.set(camera.position.x + e[0] * 0.3 - e[4] * 0.42 - e[8] * 0.42, camera.position.y + e[1] * 0.3 - e[5] * 0.42 - e[9] * 0.42, camera.position.z + e[2] * 0.3 - e[6] * 0.42 - e[10] * 0.42);
    }
    const [x, y, z] = line.at, k = line.phase === 'held' ? 1 : Math.min(1, line.flown / line.far), d = Math.hypot(x - hand.x, y - hand.y, z - hand.z) * k;
    const wave = line.phase === 'out' ? 0.16 * (1 - k * 0.7) : line.phase === 'back' ? 0.3 : shiver(line.age), loose = line.phase === 'held' && !line.taut ? Math.max(0, line.length - Math.hypot(x - player.body.x, y - player.body.y - HAND, z - player.body.z)) : 0;
    slack += (loose - slack) * Math.min(1, dt * 14);                                        // it snaps tight, but not from one picture to the next
    put(hand.x + (x - hand.x) * k, hand.y + (y - hand.y) * k, hand.z + (z - hand.z) * k, wave, Math.min(Math.sqrt(slack * d * 0.375), 5), line.phase === 'held' ? 0 : line.flown * 1.9);
  }
  const shiver = age => (age < SHIVER ? 0.1 * (1 - age / SHIVER) ** 2 : 0);

  function drawOther(l, dt) {
    const p = l.player, { at } = l;
    l.age += dt;
    l.k = l.goes ? Math.min(1, l.k + dt / OUT) : l.k - dt / BACK;
    if (l.k <= 0 && !l.goes) { others.delete(p.id); return; }
    if (!l.told && l.k >= 1) { l.told = true; l.age = 0; sound.at = at; app.audio.play('motion:coin-bite', sound); app.fx.burst('motion:coin-bite', at); }
    if (p.distance > FAR) return;
    handOf(p.avatar, p);
    const { k } = l, d = Math.hypot(at[0] - hand.x, at[1] - hand.y, at[2] - hand.z);
    if (d > 60) return;                                          // put somewhere else by the server, the line follows in a moment
    put(hand.x + (at[0] - hand.x) * k, hand.y + (at[1] - hand.y) * k, hand.z + (at[2] - hand.z) * k, k < 1 ? 0.2 : shiver(l.age), 0, k < 1 ? k * 30 : 0);
  }

  engine.onUpdate(dt => {
    if (line.phase === 'idle' && !others.size) { if (cords?.visible) cords.visible = coins.visible = false; return; }
    if (!cords) build();
    n = 0;
    drawMine(dt);
    for (const l of others.values()) drawOther(l, dt);
    cords.visible = coins.visible = n > 0;
    if (!n) return;
    cords.geometry.instanceCount = coins.count = n;
    buffer.needsUpdate = true;
    coins.instanceMatrix.needsUpdate = true;
  }, ORDER.FX);

  return { others };
}
