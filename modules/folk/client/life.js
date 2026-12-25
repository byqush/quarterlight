// Pigeons, cats, moths and passers-by. Nothing here is known to the server, and nothing here pretends to be a player. Owner: W19.4.
// This file holds what all of them need: one drawing per kind whose limbs move on the graphics chip, a list of the places where they live, and who is
// walking how fast near by. The kinds are in life/. Everything goes by the clock of the server, so everybody sees the same birds in the same place;
// only fright and trust are worked out by each browser from the people it sees.
import { ORDER } from '../../../shared/constants.js';
import { hash } from '../../../shared/rng.js';
import { every } from './lib.js';
import { LOOKS } from '../shared/defs/life.js';
import { createBirds } from './life/birds.js';
import { createBeasts } from './life/beasts.js';
import { createPassers } from './life/passers.js';
import { registerCrack } from './life/crack.js';

const DEEP = -50000;                          // whoever stands below this is hidden on this screen
const JUMP = 40;                              // m/s: faster than this is not running, it is arriving
const EARS = 60;                              // metres from the camera within which anybody counts

/** A number from 0 to 1 that is the same in every browser. */
export const chance = (...of) => (hash(...of) >>> 0) / 4294967296;
export const smooth = k => { const t = k < 0 ? 0 : k > 1 ? 1 : k; return t * t * (3 - 2 * t); };

const HEAD = /* glsl */`
attribute vec4 aPose;
attribute vec2 aPart;
uniform float uTime;
varying float vHere;
vec2 turned(vec2 p, float a) { float s = sin(a), c = cos(a); return vec2(p.x * c - p.y * s, p.x * s + p.y * c); }
void main() {`;
// The same dots leave everywhere in the picture, so somebody who goes through a door thins out instead of turning into glass.
const THIN = /* glsl */`if (vHere < 0.999 && fract(52.9829189 * fract(dot(floor(gl_FragCoord.xy), vec2(0.06711056, 0.00583715)))) >= vHere) discard;
  vec4 base = vec4(uColor, uOpacity);`;

/**
 * Joins simple shapes into one drawing. parts: [{ g: geometry, at, rot, size, color, part, bare }].
 * part: a number the shader knows a limb by. bare: keeps its own colour whatever coat this one wears.
 */
function sculpt(THREE, parts) {
  const position = [], normal = [], color = [], part = [], m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), c = new THREE.Color(), one = [1, 1, 1], none = [0, 0, 0];
  for (const { g, at = none, rot = none, size = one, color: paint = '#ffffff', part: no = 0, bare = false } of parts) {
    const flat = g.index ? g.toNonIndexed() : g.clone();
    flat.applyMatrix4(m.compose(new THREE.Vector3(...at), q.setFromEuler(e.set(...rot)), new THREE.Vector3(...size)));
    const p = flat.attributes.position.array, n = flat.attributes.normal.array;
    c.set(paint);
    for (let i = 0; i < p.length; i += 3) { position.push(p[i], p[i + 1], p[i + 2]); normal.push(n[i], n[i + 1], n[i + 2]); color.push(c.r, c.g, c.b); part.push(no, bare ? 1 : 0); }
    g.dispose(); flat.dispose();
  }
  const out = new THREE.BufferGeometry();
  for (const [name, list, size] of [['position', position, 3], ['normal', normal, 3], ['color', color, 3], ['aPart', part, 2]]) out.setAttribute(name, new THREE.Float32BufferAttribute(list, size));
  return out;
}

/** One kind of small life: up to `most` of them in one draw call. Made when the first one is needed. */
function createHerd(app, { name, parts, move, most, rough = 0.85, glow = null, glowPower = 0, side }) {
  const { THREE, scene } = app.engine, matrix = new THREE.Matrix4(), at = new THREE.Vector3(), turn = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), size = new THREE.Vector3(), tint = new THREE.Color();
  let mesh = null, pose = null, n = 0;
  function make() {
    const geometry = sculpt(THREE, parts(THREE)), mat = app.engine.material({ color: '#ffffff', rough, vertexColors: true, ...(glow && { glow, glowPower }), ...(side && { side }) });
    pose = new THREE.InstancedBufferAttribute(new Float32Array(most * 4), 4);
    pose.setUsage(THREE.DynamicDrawUsage);
    geometry.setAttribute('aPose', pose);
    mat.vertexShader = mat.vertexShader.replace('void main() {', HEAD).replace('vec3 transformed = position, objectNormal = normal;', `vec3 transformed = position, objectNormal = normal;\n  float part = aPart.x;\n  vHere = aPose.w;\n${move}`)
      .replace('vTint.rgb *= instanceColor;', 'vTint.rgb *= mix(instanceColor, vec3(1.0), aPart.y);');
    mat.fragmentShader = mat.fragmentShader.replace('void main() {', 'varying float vHere;\nvoid main() {').replace('vec4 base = vec4(uColor, uOpacity);', THIN);
    mesh = new THREE.InstancedMesh(geometry, mat, most);
    mesh.name = `folk.${name}`;
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.setColorAt(0, tint.set('#ffffff'));
    mesh.frustumCulled = false;
    mesh.count = 0;
    app.engine.lit(mesh, { every: 500 });
    mesh.castShadow = false;
    scene.add(mesh);
  }
  return {
    begin() { n = 0; },
    /** One more this frame. a, b, c: what its shader moves by; here: 0 gone to 1 there. */
    put(x, y, z, yaw, scale, a, b, c, here, color, tall = 1) {
      if (n >= most || here <= 0) return;
      if (!mesh) make();
      matrix.compose(at.set(x, y, z), turn.setFromAxisAngle(up, yaw), size.set(scale, scale * tall, scale));
      mesh.setMatrixAt(n, matrix);
      pose.setXYZW(n, a, b, c, here);
      mesh.setColorAt(n, typeof color === 'string' ? tint.set(color) : color);
      n++;
    },
    end() {
      if (!mesh) return;
      mesh.count = n;
      mesh.visible = n > 0;
      if (!n) return;
      mesh.instanceMatrix.needsUpdate = pose.needsUpdate = mesh.instanceColor.needsUpdate = true;
    },
    get count() { return mesh?.visible ? n : 0; },
  };
}

export function create(folk) {
  const { app } = folk, eye = { x: 0, y: 0, z: 0 }, walkers = [], before = new Map();
  let kinds = [], when = 0;

  // ── who is near, and how fast ───────────────────────────────────────────
  const watch = every(100, () => {
    const now = performance.now(), dt = (now - when) / 1000;
    when = now;
    walkers.length = 0;
    for (const p of app.players.all()) {
      const x = p.me ? app.player.x : p.x, y = p.me ? app.player.y : p.y, z = p.me ? app.player.z : p.z;
      if (y < DEEP || Math.abs(x - eye.x) > EARS || Math.abs(z - eye.z) > EARS) { before.delete(p.id); continue; }
      let w = before.get(p.id);
      if (!w) before.set(p.id, w = { id: p.id, me: Boolean(p.me), x, y, z, speed: 0, seen: 0 });
      const v = dt > 0.02 && dt < 1 ? Math.hypot(x - w.x, z - w.z) / dt : 0;
      w.speed = v > JUMP ? 0 : w.speed + (v - w.speed) * 0.6;
      w.x = x; w.y = y; w.z = z;
      walkers.push(w);
    }
    if (before.size > walkers.length + 40) before.clear();
  });

  // ── where they live ─────────────────────────────────────────────────────
  /** All props of a type in this world, looked up again only after something has changed. */
  function homes(type, make) {
    const known = new Map();
    let stale = true;
    const mark = ({ prop }) => { if (prop.type === type) { stale = true; } };
    app.bus.on('prop:add', mark);
    app.bus.on('prop:update', mark);
    app.bus.on('prop:remove', mark);
    app.bus.on('world:enter', () => { stale = true; });
    app.bus.on('world:leave', () => { known.clear(); stale = false; });
    return () => {
      if (!stale) return known;
      stale = false;
      const here = new Set();
      for (const prop of app.props.all(type)) {
        here.add(prop.id);
        const old = known.get(prop.id), form = JSON.stringify([prop.x, prop.y, prop.z, prop.yaw, prop.scale, prop.data]);
        if (!old || old.form !== form) { const next = make(prop, old?.own ?? null); known.set(prop.id, { form, own: next }); }
      }
      for (const id of known.keys()) if (!here.has(id)) known.delete(id);
      return known;
    };
  }

  /** Height of the ground near y, or NaN when there is none within a step or somebody has put a wall there. */
  function ground(x, y, z, step = 1.05) {
    const hit = app.physics.ray([x, y + step + 0.3, z], [0, -1, 0], step * 2 + 0.3);
    return hit && hit.t > 0.02 ? hit.point[1] : NaN;
  }
  /** Can something small go straight from a to b? The heights on the way, or null. */
  function lane(ax, ay, az, bx, bz, pace = 0.5) {
    const len = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.ceil(len / pace)), out = [ay];
    let h = ay;
    for (let i = 1; i <= n; i++) {
      const next = ground(ax + (bx - ax) * i / n, h, az + (bz - az) * i / n, 0.55);
      if (!(Math.abs(next - h) <= 0.55)) return null;
      out.push(h = next);
    }
    return out;
  }

  const tools = {
    folk, app, eye, walkers, homes, ground, lane, chance, smooth, every,
    herd: spec => createHerd(app, spec),
    now: () => folk.now(),
    level: () => app.engine.quality.level,
    /** Metres from the camera to a place. */
    far: (x, y, z) => Math.hypot(x - eye.x, y - eye.y, z - eye.z),
  };

  /** Tells the server once per arrival in the city that somebody can see the terrace now: not before the first light is over and whatever lay on the screen is gone. */
  function greet() {
    let waits = false, clear = 0;
    app.bus.on('world:enter', () => { waits = true; clear = 0; });
    app.bus.on('world:leave', () => { waits = false; });
    app.engine.onUpdate(every(250, () => {
      if (!waits) return;
      const busy = app.store.get('mode') !== 'play' || !folk.inCity() || app.travel.busy || app.ui.anyOpen();      // the wardrobe lies over the first arrival
      clear = busy ? 0 : clear + 1;
      const first = document.querySelector('#ui')?.classList.contains('cinema');
      if (clear < (first ? 17 : 3)) return;                                         // on the very first evening the light reaches the terrace just as the wing opens
      waits = false;
      app.net.request(LOOKS, {}).catch(() => {});
    }), ORDER.FX);
  }

  function update(dt) {
    const m = app.engine.camera.matrixWorld.elements;
    eye.x = m[12]; eye.y = m[13]; eye.z = m[14];
    watch(dt);
    for (const kind of kinds) kind.update(Math.min(dt, 0.1));
  }

  return {
    start() {
      registerCrack(app);
      for (const [name, make] of [['birds', createBirds], ['beasts', createBeasts], ['passers', createPassers]]) {
        try { kinds.push(make(tools)); } catch (err) { app.log.error(`Small life: "${name}" could not begin`, err); }
      }
      app.bus.on('world:leave', () => { before.clear(); walkers.length = 0; for (const kind of kinds) kind.leave?.(); });
      app.engine.onUpdate(update, ORDER.FX);
      greet();
    },
    /** For tests: the work of one frame, to be measured. */
    step: update,
    /** For tests: how many of each are in the picture. */
    count: () => Object.assign({}, ...kinds.map(kind => kind.count())),
    /** For tests: where they are, by kind. */
    where: () => Object.assign({}, ...kinds.map(kind => kind.where?.() ?? {})),
  };
}
