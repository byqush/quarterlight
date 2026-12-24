// The awning on the back of everybody who glides: striped canvas on a brass frame, two draw calls, and one more for all the trails together. Owner: W03.1.
//
// Both shapes are grids over the wing: across (-1 left tip .. 1 right tip) and back (0 front edge .. 1 rear edge). Where such a point is in space
// the graphics card works out, from how far the wing is open, how the air loads it and how it flutters. So a wing costs the processor a few numbers.
import { ORDER } from '../../../../shared/constants.js';

const STRIPES = 11, HALF = 1.5;            // odd, so both tips have the colour of the player; metres from the middle to a tip
const RIBS = [-1, -5 / 11, 5 / 11, 1];     // on the seams between two stripes
const BRASS = '#c9974c', PAPER = '#f5ecdd';
const SEEN = 130, FLOCK = 24;              // metres, and wings at once
const HEARD = 45, VOICES = 3;
const TRAILS = 8, POINTS = 16, STEP = 0.9; // wings with trails, points of one trail, metres between two points
const FAST = [15, 25];                     // m/s: the first shimmer at the tips, the full trail

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const ease = (k, dt) => 1 - Math.exp(-k * dt);
const wrap = a => (a > Math.PI ? a - 2 * Math.PI : a < -Math.PI ? a + 2 * Math.PI : a);

const SHAPE = /* glsl */`
uniform float uOpen, uLoad, uFlap, uBeat;
vec3 awning(float u, float v) {
  float out1 = clamp(uOpen * 1.6 - abs(u) * 0.6, 0.0, 1.15), uu = u * u;            // the tips come last
  float puff = 0.035 * abs(sin((u + 1.0) * ${(STRIPES / 2).toFixed(1)} * 3.14159)) * sin(3.14159 * v);
  vec3 wide = vec3(u * ${HALF.toFixed(1)} * (1.0 - 0.05 * uLoad * uu), 0.80 - (0.36 - 0.24 * uLoad) * uu + 0.13 * sin(2.7 * v + 0.2) + puff, -0.66 + v * 1.2 + 0.26 * uu);
  wide.y += uFlap * (0.006 + 0.03 * v * v) * sin(v * 6.0 - uBeat + u * 5.0);
  vec3 shut = vec3(u * 0.13, 0.13 + 0.035 * sin(u * 34.0), -0.34 + v * 0.8);
  return mix(shut, wide, out1);
}`;

function clothShape(THREE) {
  const at = [], normal = [], color = [], uv = [], index = [];
  const point = (u, v, n, tint, drop, soft) => { at.push(u, v, 0); normal.push(0, n ? 0 : 1, n); color.push(tint, 1, 1); uv.push(drop, soft); return at.length / 3 - 1; };
  for (let s = 0; s < STRIPES; s++) {
    const from = -1 + 2 * s / STRIPES, wide = 2 / STRIPES, tint = s % 2 ? 0 : 1, rows = 5, cols = 2;
    const first = at.length / 3;
    for (let i = 0; i <= cols; i++) for (let j = 0; j <= rows; j++) point(from + wide * i / cols, j / rows, 0, tint, 0, 0);
    for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) { const a = first + i * (rows + 1) + j, d = a + rows + 1; index.push(a, a + 1, d + 1, a, d + 1, d); }
    for (const v of [0, 1]) {                                        // scallops in front and behind
      const edge = at.length / 3, n = v ? 1 : -1, deep = v ? 0.075 : 0.1, cut = 4;
      for (let i = 0; i <= cut; i++) { const u = from + wide * i / cut; point(u, v, n, tint, 0, 0); point(u, v, n, tint, 0.05 + deep * Math.sqrt(Math.sin(Math.PI * i / cut)), 1); }
      for (let i = 0; i < cut; i++) { const a = edge + i * 2, b = a + 1, d = a + 2, c = a + 3; if (v) index.push(a, c, d, a, b, c); else index.push(a, d, c, a, c, b); }
    }
  }
  return finish(THREE, at, normal, uv, index, { color });
}

/** Tubes between points of the wing. A point with w 0 is at its base, a place on the harness. */
function frameShape(THREE) {
  const at = [], normal = [], uv = [], base = [], index = [], SIDES = 6;
  function tube(points, r, x, y) {                                  // x, y: the two directions across the tube
    const first = at.length / 3;
    for (const p of points) for (let k = 0; k < SIDES; k++) {
      const a = k / SIDES * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
      at.push(p.u, p.v, p.w); base.push(...(p.base ?? [0, 0, 0])); uv.push(r, 0.028);
      normal.push(x[0] * c + y[0] * s, x[1] * c + y[1] * s, x[2] * c + y[2] * s);
    }
    for (let i = 0; i + 1 < points.length; i++) for (let k = 0; k < SIDES; k++) {
      const a = first + i * SIDES + k, b = first + i * SIDES + (k + 1) % SIDES;
      index.push(a, a + SIDES, b, b, a + SIDES, b + SIDES);
    }
  }
  const X = [1, 0, 0], Y = [0, 1, 0], Z = [0, 0, 1], line = (n, fn) => Array.from({ length: n + 1 }, (_, i) => fn(i / n));
  for (const v of [0.015, 0.94]) tube(line(STRIPES, k => ({ u: k * 2 - 1, v, w: 1 })), 0.02, Z, Y);
  for (const u of RIBS) tube(line(5, k => ({ u, v: k, w: 1 })), 0.017, Y, X);
  for (const side of [-1, 1]) {
    for (const [z, v] of [[-0.2, 0.06], [0.2, 0.86]]) tube([{ u: 0, v: 0, w: 0, base: [side * 0.13, 0.05, z] }, { u: side * 5 / 11, v, w: 1 }], 0.018, side > 0 ? Z : [0, 0, -1], [-side * 0.7, 0.7, 0]);
    tube([-0.24, 0.24].map(z => ({ u: 0, v: 0, w: 0, base: [side * 0.13, 0.04, z] })), 0.028, Y, X);
  }
  for (const z of [-0.2, 0.2]) tube([-0.13, 0.13].map(x => ({ u: 0, v: 0, w: 0, base: [x, 0.04, z] })), 0.024, Z, Y);
  return finish(THREE, at, normal, uv, index, { aBase: base });
}

function finish(THREE, at, normal, uv, index, more) {
  const g = new THREE.BufferGeometry(), put = (name, list, n) => g.setAttribute(name, new THREE.Float32BufferAttribute(list, n));
  put('position', at, 3); put('normal', normal, 3); put('uv', uv, 2);
  for (const [name, list] of Object.entries(more)) put(name, list, 3);
  g.setIndex(index);
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.5, 0), 1.9);        // the numbers in position are no places
  g.userData.shared = true;
  return g;
}

const CLOTH = /* glsl */`
  vec3 transformed = awning(position.x, position.y), objectNormal;
  { float e = 0.02; vec3 du = awning(position.x + e, position.y) - awning(position.x - e, position.y), dv = awning(position.x, position.y + e) - awning(position.x, position.y - e);
    objectNormal = normal.z == 0.0 ? normalize(cross(dv, du) + vec3(0.0, 1e-5, 0.0)) : normalize(cross(du, vec3(0.0, 1.0, 0.0)) * normal.z + vec3(0.0, 0.0, 1e-5));
    float free = uv.y * clamp(uOpen, 0.0, 1.0);
    transformed.y -= uv.x * clamp(uOpen, 0.0, 1.0) * (1.0 - 0.25 * uFlap);
    transformed.z += free * (0.05 * uFlap + 0.045 * (0.3 + uFlap) * sin(position.x * 19.0 - uBeat * 2.0)); }`;
const FRAME = /* glsl */`
  vec3 transformed = mix(aBase, awning(position.x, position.y) - vec3(0.0, uv.y, 0.0), position.z) + normal * uv.x, objectNormal = normal;`;

/** Blending for light that is added to the picture. It leaves the alpha alone, or it would be a black patch in the pictures on the shelf. */
export const LIGHT = THREE => ({ blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor });

/**
 * Puts our own shape into the shader that lights everything else in the world, so our things stand in the same light.
 * head: declarations, body: sets transformed and objectNormal (null keeps them), tint: what the colour of a vertex is multiplied by.
 */
export function reshape(material, head, body, uniforms = {}, tint = null) {
  const swap = (from, to) => {
    if (!material.vertexShader.includes(from)) throw new Error(`the shader of the engine has changed: "${from}" is gone`);
    material.vertexShader = material.vertexShader.replace(from, () => to);
  };
  swap('void main() {', `${head}\nvoid main() {`);
  if (body) swap('  vec3 transformed = position, objectNormal = normal;', body);
  if (tint) swap('vTint.rgb *= color;', `vTint.rgb *= ${tint};`);
  Object.assign(material.uniforms, uniforms);
  return material;
}

export function createWings(app) {
  const { engine, players } = app, { THREE, scene } = engine, cloth = clothShape(THREE), frame = frameShape(THREE);
  const wings = new Map(), spare = [], eye = engine.camera.position, up = new THREE.Vector3(0, 1, 0), v3 = new THREE.Vector3(), turn = new THREE.Euler(0, 0, 0, 'YXZ');
  const trails = createTrails(engine);
  let list = [], fresh = 0, voices = 0;

  function make() {
    const uniforms = { uOpen: { value: 0 }, uLoad: { value: 0 }, uFlap: { value: 0 }, uBeat: { value: 0 } };
    const stripe = { uStripe: { value: new THREE.Color() }, uPaper: { value: new THREE.Color(PAPER) } };
    const canvas = reshape(engine.material({ rough: 0.85, side: THREE.DoubleSide, vertexColors: true, rim: 0.3, glow: true, glowPower: 0.07, name: 'motion-awning' }), `${SHAPE}\nuniform vec3 uStripe, uPaper;`, CLOTH, { ...uniforms, ...stripe }, 'mix(uPaper, uStripe, color.r)');
    const brass = reshape(engine.material({ color: BRASS, rough: 0.3, metal: 0.8, name: 'motion-awning-frame' }), `${SHAPE}\nattribute vec3 aBase;`, FRAME, uniforms);
    const shade = new THREE.ShaderMaterial({
      name: 'motion-awning-shadow', side: THREE.DoubleSide, uniforms,
      vertexShader: `${SHAPE}\nvoid main() {${CLOTH}\n  gl_Position = projectionMatrix * modelViewMatrix * vec4(transformed + objectNormal * 1e-6, 1.0);\n}`, fragmentShader: 'void main() { gl_FragColor = vec4(1.0); }',
    });
    const group = new THREE.Group(), top = new THREE.Mesh(cloth, canvas), bars = new THREE.Mesh(frame, brass);
    group.name = 'motion.wing';
    group.rotation.order = 'YXZ';
    group.add(top, bars);
    engine.lit(group);
    top.customDepthMaterial = shade;
    top.castShadow = true; bars.castShadow = false;
    return { group, bars, u: uniforms, stripe: stripe.uStripe.value, shade, player: null, open: 0, speed: 0, yaw: 0, bank: 0, nose: 0, beat: 0, loop: null, trail: -1, fold: true, back: null, avatar: null, color: '' };
  }

  const at = [0, 0, 0], said = { at, volume: 1, rate: 1 };
  function sound(id, w, volume, rate) {
    const { player: p } = w;
    at[0] = p.x; at[1] = p.y + 1.4; at[2] = p.z;
    said.volume = volume; said.rate = rate;
    app.audio.play(id, said);
  }

  function take(p) {
    let w = wings.get(p.id);
    if (!w) {
      if (wings.size >= FLOCK || (!p.me && p.distance > SEEN)) return null;
      w = spare.pop() ?? make();
      w.player = p; w.open = 0; w.speed = 0; w.yaw = p.yaw; w.bank = 0; w.nose = 0; w.avatar = null; w.fold = true;
      wings.set(p.id, w);
      scene.add(w.group);
    }
    return w;
  }
  function hush(w) { if (w.loop) { w.loop.stop(180); w.loop = null; voices--; } }
  function put(w) {
    wings.delete(w.player.id);
    hush(w);
    trails.free(w);
    w.group.removeFromParent();
    w.player = w.avatar = w.back = null;
    spare.push(w);
  }
  function destroy(w) {
    w.shade.dispose();
    engine.dispose(w.group);
  }

  /** Where the harness sits. In first person nobody sees the own body: there only the canvas is drawn, and its front edge hangs into the top of the picture. */
  function seat(w, p) {
    const { group } = w, { avatar } = p, body = avatar?.object, inside = p.me && !!body && !body.visible;
    w.bars.visible = !inside;
    if (inside) {
      group.position.set(-Math.sin(p.yaw) * 0.62, 0.0, -Math.cos(p.yaw) * 0.62).add(eye);
      return;
    }
    if (avatar && w.avatar !== avatar) { w.avatar = avatar; w.back = avatar.anchor('back'); }
    if (!w.back) { group.position.set(p.x, p.y + 1.3, p.z); return; }
    v3.setFromMatrixPosition(w.back.matrix).multiply(body.scale).applyAxisAngle(up, p.yaw);
    group.position.set(p.x, p.y, p.z).add(v3);
    group.position.y += 0.03;
  }

  function draw(w, dt) {
    const { player: p, group, u } = w, flying = p.mode === 'glide', s = Math.hypot(p.vx, p.vy, p.vz);
    // a spring opens it and lets it swing once, a hand folds it
    if (flying) {
      if (w.fold) { w.fold = false; w.speed = 0; sound('motion:wing-open', w, 1, 1); }
      w.speed += ((1 - w.open) * 300 - w.speed * 21) * dt;
      w.open = clamp(w.open + w.speed * dt, 0, 1.12);
    } else {
      if (!w.fold) { w.fold = true; sound('motion:wing-fold', w, 0.8, 1); hush(w); }
      w.open -= dt * 5.5;
      if (w.open <= 0) { put(w); return; }
    }
    const far = p.me ? 0 : p.distance;
    group.visible = far < SEEN;
    const rate = clamp(wrap(p.yaw - w.yaw) / Math.max(dt, 1e-3), -3, 3);
    w.yaw = p.yaw;
    const bank = !flying ? 0 : p.me ? app.player.lean : clamp(Math.atan(rate * s / 24) * 0.95, -0.72, 0.72);
    w.bank += (bank - w.bank) * ease(p.me ? 18 : 6, dt);
    const path = s > 2 ? Math.atan2(p.vy, Math.hypot(p.vx, p.vz)) : 0;
    w.nose += ((flying ? clamp(path * 0.55 + 0.05, -0.75, 0.6) : 0) - w.nose) * ease(8, dt);
    if (!group.visible) { trails.free(w); hush(w); return; }

    seat(w, p);
    group.rotation.set(w.nose, p.yaw, w.bank);
    const fast = clamp(s / 26, 0, 1), calm = app.ui.root.classList.contains('calm');
    w.beat = (w.beat + dt * (7 + fast * 26)) % (Math.PI * 2);
    u.uOpen.value = w.open;
    u.uLoad.value += (clamp(0.25 + s * 0.022 + Math.abs(w.bank) * 0.5, 0, 1) - u.uLoad.value) * ease(6, dt);
    u.uFlap.value = calm ? 0.15 : 0.25 + fast * 0.75;
    u.uBeat.value = w.beat;
    if (w.color !== p.color) { w.color = p.color; w.stripe.set(p.color || '#ff7a3d'); }

    if (flying && w.open > 0.8) trails.follow(w, clamp((s - FAST[0]) / (FAST[1] - FAST[0]), 0, 1), dt); else trails.fade(w, dt);
    if (flying && far < HEARD) {
      if (!w.loop && voices < VOICES) { w.loop = app.audio.loop('motion:wing-flap', { at: [p.x, p.y + 1, p.z], volume: 0 }); if (w.loop) voices++; }
      if (w.loop) { at[0] = p.x; at[1] = p.y + 1; at[2] = p.z; said.volume = 0.12 + fast * fast * 0.88; said.rate = 0.8 + fast * 0.45; w.loop.set(said); }
    } else hush(w);
  }

  engine.onUpdate(dt => {
    if ((fresh -= dt) <= 0) { fresh = 0.5; list = players.all(); }
    for (let i = 0; i < list.length; i++) if (list[i].mode === 'glide') take(list[i]);
    for (const w of wings.values()) draw(w, Math.min(dt, 0.05));
    trails.draw();
  }, ORDER.CAMERA + 5);

  const again = () => { fresh = 0; };
  app.bus.on('player:join', again);
  app.bus.on('world:enter', again);
  app.bus.on('player:leave', ({ player }) => {
    list = list.filter(p => p.id !== player.id);
    const w = wings.get(player.id);
    if (w) put(w);
  });
  app.bus.on('world:leave', () => {
    list = [];
    for (const w of [...wings.values()]) put(w);
    for (const w of spare.splice(0)) destroy(w);
    trails.clear();
  });
  return { get count() { return wings.size; } };
}

// ── trails ────────────────────────────────────────────────────────────────
/** Two thin lines of light behind the tips of fast wings. All of them are one shape, and it is not drawn while nobody is fast. */
function createTrails(engine) {
  const { THREE, scene } = engine, LINES = TRAILS * 2, COUNT = LINES * POINTS * 2, slots = new Array(TRAILS).fill(null), power = new Float32Array(TRAILS);
  const spine = new Float32Array(LINES * POINTS * 3), filled = new Uint8Array(LINES), tip = new THREE.Vector3();
  const place = new THREE.BufferAttribute(new Float32Array(COUNT * 3), 3), way = new THREE.BufferAttribute(new Float32Array(COUNT * 3), 3), look = new THREE.BufferAttribute(new Float32Array(COUNT * 2), 2);
  const index = [];
  for (let l = 0; l < LINES; l++) for (let i = 0; i < POINTS; i++) {
    const a = (l * POINTS + i) * 2;
    look.array[a * 2] = 1; look.array[a * 2 + 2] = -1;
    if (i + 1 < POINTS) index.push(a, a + 1, a + 2, a + 2, a + 1, a + 3);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', place); geometry.setAttribute('aWay', way); geometry.setAttribute('aLook', look);
  geometry.setIndex(index);
  for (const a of [place, way, look]) a.setUsage(THREE.DynamicDrawUsage);
  const mesh = new THREE.Mesh(geometry, new THREE.ShaderMaterial({
    name: 'motion-trails', transparent: true, depthWrite: false, side: THREE.DoubleSide, ...LIGHT(THREE),
    vertexShader: /* glsl */`
      attribute vec3 aWay; attribute vec2 aLook; varying vec2 vLook;
      void main() {
        vec3 side = cross(aWay, cameraPosition - position);
        vLook = aLook;
        gl_Position = projectionMatrix * viewMatrix * vec4(position + side / max(length(side), 1e-4) * aLook.x * (0.012 + 0.03 * aLook.y), 1.0);
      }`,
    fragmentShader: /* glsl */`
      varying vec2 vLook;
      void main() { float edge = 1.0 - vLook.x * vLook.x; gl_FragColor = vec4(vec3(1.0, 0.9, 0.74) * vLook.y * edge * 0.55, 1.0); }`,
  }));
  mesh.name = 'motion.trails';
  mesh.frustumCulled = false;
  mesh.renderOrder = 880;
  mesh.visible = false;
  scene.add(mesh);
  let dirty = false;

  function write(l, slot) {
    const s = l * POINTS * 3;
    for (let i = 0; i < POINTS; i++) {
      const p = s + i * 3, a = s + Math.max(0, i - 1) * 3, b = s + Math.min(POINTS - 1, i + 1) * 3, o = (l * POINTS + i) * 2, strong = power[slot] * (1 - i / (POINTS - 1)) ** 1.5;
      for (let side = 0; side < 2; side++) {
        for (let d = 0; d < 3; d++) { place.array[(o + side) * 3 + d] = spine[p + d]; way.array[(o + side) * 3 + d] = spine[a + d] - spine[b + d]; }
        look.array[(o + side) * 2 + 1] = strong;
      }
    }
    dirty = true;
  }

  function step(w, to, dt, moving) {
    let slot = w.trail;
    if (slot < 0) {
      if (to < 0.02 || (slot = slots.indexOf(null)) < 0) return;
      slots[slot] = w; w.trail = slot; power[slot] = 0;
      filled[slot * 2] = filled[slot * 2 + 1] = 0;
    }
    power[slot] += (to - power[slot]) * ease(to > power[slot] ? 5 : 3, dt);
    if (to < 0.02 && power[slot] < 0.02) { free(w); return; }
    for (let k = 0; k < 2; k++) {
      const l = slot * 2 + k, s = l * POINTS * 3;
      if (moving) {
        w.group.updateMatrixWorld();
        tip.set((k ? 1 : -1) * HALF * 0.97, 0.53 + 0.2 * w.u.uLoad.value, 0.55).applyMatrix4(w.group.matrixWorld);
        if (!filled[l]) { filled[l] = 1; for (let i = 0; i < POINTS; i++) tip.toArray(spine, s + i * 3); }
        const far = Math.hypot(tip.x - spine[s + 3], tip.y - spine[s + 4], tip.z - spine[s + 5]);
        if (far > 12) for (let i = 0; i < POINTS; i++) tip.toArray(spine, s + i * 3);         // sent somewhere else: no line across the world
        else if (far > STEP) spine.copyWithin(s + 3, s, s + (POINTS - 1) * 3);
        tip.toArray(spine, s);
      }
      write(l, slot);
    }
  }
  function free(w) {
    if (w.trail < 0) return;
    power[w.trail] = 0;
    write(w.trail * 2, w.trail); write(w.trail * 2 + 1, w.trail);
    slots[w.trail] = null;
    w.trail = -1;
  }
  return {
    follow(w, to, dt) { step(w, to, dt, true); },
    fade(w, dt) { if (w.trail >= 0) step(w, 0, dt, false); },
    free,
    clear() { slots.fill(null); power.fill(0); mesh.visible = false; },
    draw() {
      if (!dirty) return;
      dirty = false;
      mesh.visible = slots.some(Boolean);
      place.needsUpdate = way.needsUpdate = look.needsUpdate = true;
    },
  };
}
