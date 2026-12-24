// The Model Room. The room is read from its own blocks and drawn three more times: on the table, on the table in the model on the
// table, and once eight times larger around everything, which is why somebody very large looks in through the windows.
import { ORDER } from '../../../../shared/constants.js';
import { MODEL } from '../../shared/props-stage.js';
import { meshMini, miniPalette } from '../core/mini.js';

const { times: K, floor: P, table: T } = MODEL;
const FROM = 17, WIDE = 30;                   // the walls of the room stand in cells 17 to 46
const CUT = 14, FULL = MODEL.wall;            // the model on the table is cut open above the parapet, the large one is whole
const GIANTS = 6, NEAR = 12;                  // so many giants at once, and only of people who are this close to the table
const THING = '#7a5a44';
const GIANT_LIGHT = [0.62, 0.46, 0.3];        // warm, and not so bright that the face stops being a surprise

const VERTEX = /* glsl */`
attribute vec4 tint; attribute vec4 lamp;
varying vec3 vTint, vLamp, vN, vAt; varying float vGlow, vOpen;
void main() {
  vTint = pow(tint.rgb, vec3(2.2)); vGlow = tint.a * 2.2; vLamp = lamp.rgb * lamp.rgb; vOpen = lamp.a; vN = normal;
  vec4 at = modelMatrix * vec4(position, 1.0); vAt = at.xyz;
  gl_Position = projectionMatrix * viewMatrix * at;
}`;
const FRAGMENT = /* glsl */`
varying vec3 vTint, vLamp, vN, vAt; varying float vGlow, vOpen;
uniform vec3 uFogColor, uSpot; uniform float uFogDensity, uHaze;
void main() {
  vec3 n = normalize(vN);
  vec3 light = vec3(1.0, 0.86, 0.68) * (0.34 + 0.42 * max(n.y, 0.0) + 0.07 * n.x + 0.05 * n.z) * vOpen + vLamp * vec3(1.5, 1.35, 1.1);
  vec2 off = (vAt.xz - uSpot.xy) / 2.1;                                               // the lamp over the table: strongest in the middle of the model
  light += vec3(1.0, 0.8, 0.52) * uSpot.z * exp(-dot(off, off)) * (0.35 + 0.65 * max(n.y, 0.0));
  vec3 c = vTint * (light + vGlow);
  float fog = 1.0 - exp(-pow(distance(vAt, cameraPosition) * uFogDensity * uHaze, 1.35));
  gl_FragColor = vec4(mix(c, uFogColor, fog), 1.0);
}`;

/** Where the room lands when it is made `level` times smaller: 1 is the model, 2 the model in the model, -1 the room of the giants. */
function placeOf(level) {
  const at = [0, 0, 0], turned = [-1, 1, -1];                                        // the model stands on the table the other way round
  let size = 1;
  for (let i = 0; i < level; i++) { for (let a = 0; a < 3; a++) at[a] = T[a] + (at[a] - P[a]) * turned[a] / K; size /= K; }
  for (let i = 0; i > level; i--) { for (let a = 0; a < 3; a++) at[a] = P[a] + (at[a] - T[a]) * turned[a] * K; size *= K; }
  return { at, size, yaw: level * Math.PI };
}

/** The blocks of the room up to a height, as the miniature format of core/mini.js. */
function readRoom(app, top) {
  const { world, info } = app.voxels, y0 = P[1] - 1, ny = top - y0, cells = new Uint16Array(WIDE * WIDE * ny), things = [], lamps = [];
  for (let y = 0, i = 0; y < ny; y++) for (let z = 0; z < WIDE; z++) for (let x = 0; x < WIDE; x++, i++) {
    const num = world.get(FROM + x, y0 + y, FROM + z) & 1023;
    if (num && info.opaque[num]) cells[i] = num;                                       // glass stays out: these windows are for looking in
  }
  for (const p of app.props.all()) {
    const def = app.reg.props.get(p.type);
    if (!def || p.type === 'worlds:model-table') continue;
    if (p.type === 'core:portal') {                                                     // a door is a gate here too, not a block
      const k = p.scale || 1, c = Math.cos(p.yaw), n = Math.sin(p.yaw);
      for (const [u, v, w, h, color] of [[-1.5, 0, 0.6, 3.6, '#2a2233'], [1.5, 0, 0.6, 3.6, '#2a2233'], [0, 3.6, 3.8, 1.3, p.data.accent ?? THING], [0, 0, 2.4, 3.6, '#ff9d5c']]) things.push(p.x - FROM + u * c * k, p.y + v * k, p.z - FROM - u * n * k, w * k, h * k, (u || v ? 0.9 : 0.15) * k, p.yaw, color);
      continue;
    }
    const k = p.scale || 1, [w, h, d] = def.size, x = p.x - FROM, z = p.z - FROM, thin = p.type.includes('lamp');
    things.push(x, p.y, z, w * k * (thin ? 0.3 : 0.9), h * k * (p.type === 'core:planter' ? 0.8 : 0.96), d * k * (thin ? 0.3 : 0.85), p.yaw, /^#[0-9a-f]{6}$/i.test(p.data?.color ?? p.data?.accent ?? p.data?.cover ?? '') ? p.data.color ?? p.data.accent ?? p.data.cover : THING);
    if (def.light) lamps.push(x, p.y + (def.light.at?.[1] ?? 1) * k, z, ...def.light.rgb);
  }
  lamps.push(P[0] - FROM, top - 1, P[2] - FROM, 13, 10, 7);
  return { size: [WIDE, ny, WIDE], step: 1, y0, cells, things, lamps, trees: [], floats: false };
}

function shapeOf(THREE, mini, palette) {
  const m = meshMini(mini, palette), g = new THREE.BufferGeometry(), at = m.position;
  for (let i = 0; i < at.length; i += 3) { at[i] += FROM; at[i + 2] += FROM; }       // from here on in the coordinates of the room itself
  g.setAttribute('position', new THREE.BufferAttribute(at, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(m.normal, 4, true));
  g.setAttribute('tint', new THREE.BufferAttribute(m.color, 4, true));
  g.setAttribute('lamp', new THREE.BufferAttribute(m.lamp, 4, true));
  g.setIndex(new THREE.BufferAttribute(m.index, 1));
  g.computeBoundingSphere();
  return g;
}

export function modelRoom(s) {
  const { app, THREE } = s, { engine } = app, { uFogColor, uFogDensity } = engine.uniforms;
  const paint = (haze, spot = 0) => new THREE.ShaderMaterial({ vertexShader: VERTEX, fragmentShader: FRAGMENT, uniforms: { uFogColor, uFogDensity, uHaze: { value: haze }, uSpot: { value: new THREE.Vector3(T[0], T[2], spot) } } });
  const levels = { small: placeOf(1), tiny: placeOf(2), giant: placeOf(-1) };
  const put = (o, { at, size, yaw = 0 }) => { o.position.set(...at); o.scale.setScalar(size); o.rotation.y = yaw; return s.add(o); };

  // The room is complete only when the server's props are there, so the model follows whatever changes in it, a moment later.
  const small = put(new THREE.Mesh(new THREE.BufferGeometry(), paint(1, 3)), levels.small), tiny = put(new THREE.Mesh(small.geometry, paint(1, 3)), levels.tiny), large = put(new THREE.Mesh(new THREE.BufferGeometry(), paint(0.55)), levels.giant);
  small.castShadow = false;
  let palette = null, wait = 0.1;
  function build() {
    palette ??= miniPalette(app.reg.blocks.all());
    const cut = shapeOf(THREE, readRoom(app, CUT), palette), whole = shapeOf(THREE, readRoom(app, FULL), palette);
    small.geometry.dispose(); large.geometry.dispose();
    small.geometry = tiny.geometry = cut;
    large.geometry = whole;
  }
  const later = () => { wait = 0.4; };
  for (const e of ['prop:add', 'prop:update', 'prop:remove']) s.on(e, later);
  s.end(app.voxels.onEdit(later));

  // the table in the model, and the lamp above the table in all three sizes
  const wood = engine.material({ color: '#4a2f23', rough: 0.45 }), board = new THREE.BoxGeometry(4.5, 0.18, 4.5).translate(P[0], P[1] + 0.86, P[2]), stand = new THREE.BoxGeometry(1.3, 0.77, 1.3).translate(P[0], P[1] + 0.385, P[2]);
  put(new THREE.Mesh(board, wood), levels.small); put(new THREE.Mesh(stand, wood), levels.small);
  const HANG = P[1] + 4.7, profile = [[0.05, 0.5], [0.12, 0.44], [0.2, 0.36], [0.62, 0.06], [0.66, 0], [0.6, 0], [0.16, 0.3], [0, 0.32]].map(([x, y]) => new THREE.Vector2(x, y));
  const shade = new THREE.LatheGeometry(profile, 28).translate(P[0], HANG, P[2]), bulb = new THREE.SphereGeometry(0.17, 16, 12).translate(P[0], HANG + 0.13, P[2]), cord = new THREE.CylinderGeometry(0.018, 0.018, FULL - HANG - 0.45, 6).translate(P[0], (FULL + HANG + 0.45) / 2, P[2]);
  const enamel = engine.material({ color: '#1f5c55', glow: '#ff9d4a', glowPower: 0.08, rough: 0.3, side: THREE.DoubleSide }), hot = engine.material({ color: '#fff0cf', glow: '#ffd79a', glowPower: 3.2 }), iron = engine.material({ color: '#23252f', rough: 0.5 });
  for (const level of [{ at: [0, 0, 0], size: 1 }, levels.small, levels.giant]) for (const [g, m] of [[shade, enamel], [bulb, hot], [cord, iron]]) put(new THREE.Mesh(g, m), level);
  s.glow('pendant', [P[0], HANG - 1, P[2]], [15, 12, 8]);

  if (Math.abs(app.player.pitch) < 0.01) app.player.pitch = -0.24;                     // the first look falls on the table

  for (const [i, x, z] of [[0, P[0], 6], [1, P[0], 58], [2, 6, P[2]], [3, 58, P[2]]]) s.glow(`giant-${i}`, [x, 7, z], [15, 11, 8]);        // the same lamp falls on whoever looks in

  // ── everybody, twice ────────────────────────────────────────────────────
  const doubles = new Map(), move = { mode: 'walk', speed: 0, vy: 0, flags: 0, yaw: 0, pitch: 0 }, disc = new THREE.RingGeometry(0.42, 0.56, 28).rotateX(-Math.PI / 2);
  s.end(() => { for (const d of doubles.values()) drop(d); doubles.clear(); disc.dispose(); });

  function drop(d) {
    for (const a of [d.small, d.giant]) if (a) { a.object.removeFromParent(); a.dispose(); }
    d.mark.removeFromParent();
    d.mark.material.dispose();
  }
  function figure(p, size) {
    const a = app.avatars.create(p.recipe, { name: p.name, scale: size });
    engine.scene.add(a.object);
    if (size === K) faceLight(a);
    return a;
  }
  /** A giant stands far outside the blocks, where no lamp is measured. The lamp of the large room falls softly on it all the same. */
  function faceLight(a) {
    a.object.traverse(o => {
      const u = o.material?.uniforms?.uLight;
      if (!u || o.userData.softly) return;
      o.userData.softly = true;
      const before = o.onBeforeRender;
      o.onBeforeRender = function (...with_) { before.apply(this, with_); u.value.set(GIANT_LIGHT[0], GIANT_LIGHT[1], GIANT_LIGHT[2], u.value.w); o.material.uniformsNeedUpdate = true; };
    });
  }
  function doubleOf(p) {
    let d = doubles.get(p.id);
    if (!d) {
      const mark = new THREE.Mesh(disc, engine.material({ color: p.color, glow: p.color, glowPower: 1.1 }));
      mark.scale.setScalar(1 / K);
      engine.scene.add(mark);
      doubles.set(p.id, d = { small: figure(p, 1 / K), giant: null, mark, recipe: p.recipe, stride: 0 });
    }
    if (d.recipe !== p.recipe) { d.recipe = p.recipe; d.small.recipe(p.recipe); if (d.giant) { d.giant.recipe(p.recipe); faceLight(d.giant); } }
    return d;
  }
  /** Lets a copy do what its person does: same steps, other size. */
  function follow(a, p, x, y, z, size, dt) {
    a.object.position.set(x, y, z);
    a.object.rotation.y = move.yaw = p.yaw + Math.PI;
    move.mode = p.mode; move.speed = Math.hypot(p.vx, p.vz) * size; move.vy = p.vy * size; move.flags = p.flags; move.pitch = p.pitch;
    a.motion(move);
    a.update(dt);
  }
  s.on('player:leave', ({ player }) => { const d = doubles.get(player.id); if (d) { drop(d); doubles.delete(player.id); } });

  s.update(dt => {
    if (wait > 0 && (wait -= dt) <= 0) build();
    let giants = 0;
    for (const p of s.people) {
      const d = doubleOf(p), dx = p.x - P[0], dy = p.y - P[1], dz = p.z - P[2], away = Math.hypot(dx, dz);
      const x = T[0] - dx / K, y = T[1] + dy / K, z = T[2] - dz / K, inside = Math.max(Math.abs(dx), Math.abs(dz)) < 18;
      d.small.visible(inside);
      d.mark.visible = inside;
      if (inside) { follow(d.small, p, x, y, z, 1 / K, dt); d.mark.position.set(x, y + 0.004, z); }

      const large_ = away < NEAR && away > 1 && giants < GIANTS;
      if (large_) {
        giants++;
        d.giant ??= figure(p, K);
        d.giant.visible(true);
        const gx = P[0] - (p.x - T[0]) * K, gy = P[1] + (p.y - T[1]) * K, gz = P[2] - (p.z - T[2]) * K;
        follow(d.giant, p, gx, gy, gz, K, dt);
        d.stride += Math.hypot(p.vx, p.vz) * dt;
        if (d.stride > 1.45) { d.stride = 0; if (p.flags & 1) app.audio.play('worlds:stage-giant', { at: [P[0] - dx * 3, P[1], P[2] - dz * 3], volume: 0.9 }); }
      } else d.giant?.visible(false);
    }
  }, ORDER.ENTITIES + 1);
}
