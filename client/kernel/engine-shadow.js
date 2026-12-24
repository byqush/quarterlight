// One sun shadow map around the camera. three.js draws it (so castShadow and customDepthMaterial work as everywhere),
// this file decides where it looks, how big it is, and what has to be drawn into it again.
//
// Nearly everything that throws a shadow stands still. So there are two maps: one holds all that rests and stays as it is for seconds, the other
// is a copy of it with whatever moves drawn on top. The first is only drawn anew when the camera has left its middle, when the sun has moved,
// or when something that rested moves or is gone. Something new is simply added to it.
//   moving   changed its place, shape or number a moment ago; whoever has bones always counts as moving
//   resting  has not changed for `calm` seconds, and every time it starts again it has to wait twice as long
import * as THREE from 'three';

const DEPTH = 380;                    // metres between the nearest and the farthest caster
const BEHIND = 150;                   // how far towards the sun casters are collected
const SLACK = 0.16;                   // share of the range that the camera may move away before the map follows
const TURN = Math.cos(0.3 * Math.PI / 180);          // so far the sun may move on before its shadows do
const FIRST_CALM = 0.3, CALM = 1.5, LONGEST_CALM = 24;       // seconds
const SMALL = 0.006;                  // a caster whose radius is less than this share of its distance is left out: its shadow would be a few pixels
const KEPT = 26, WATCHED = 44;        // metres: instances nearer than the first, or in the picture and nearer than the second, are never left out by whoever fills the buffer
const LAZY = 4;                       // seconds until the map is drawn again only because something far away may be gone

const nothing = () => {};
const always = { test: () => true };

/** A number that stands for the place, turn and size of one instance. */
const bits = new Float32Array(8), words = new Int32Array(bits.buffer);
function keyOf(a, i) {
  bits[0] = a[i + 12]; bits[1] = a[i + 13]; bits[2] = a[i + 14]; bits[3] = a[i]; bits[4] = a[i + 2]; bits[5] = a[i + 5]; bits[6] = a[i + 8]; bits[7] = a[i + 4];
  let h = 17;
  for (let k = 0; k < 8; k++) h = Math.imul(h ^ words[k], 0x9e3779b1) ^ h >>> 15;
  return h;
}

/** The instances of a mesh that are known: which there are, where, and which of them are in its buffer right now. */
class Crowd {
  constructor() { this.slots = new Map(); this.at = []; this.seen = []; this.turn = 0; this.lost = 0; }
  clear() { this.slots.clear(); this.at.length = this.seen.length = 0; this.lost = 0; }
  /** Reads the buffer again. Returns how many were not known. */
  read(mesh, radius) {
    const { slots, at, seen } = this, a = mesh.instanceMatrix.array, w = mesh.matrixWorld.elements, turn = ++this.turn;
    let added = 0, met = 0;
    for (let i = 0; i < mesh.count; i++) {
      const o = i * 16, key = keyOf(a, o);
      let s = slots.get(key);
      if (s === undefined) {
        slots.set(key, s = seen.length);
        const x = a[o + 12], y = a[o + 13], z = a[o + 14], size = Math.sqrt(Math.max(a[o] ** 2 + a[o + 1] ** 2 + a[o + 2] ** 2, a[o + 4] ** 2 + a[o + 5] ** 2 + a[o + 6] ** 2, a[o + 8] ** 2 + a[o + 9] ** 2 + a[o + 10] ** 2));
        at.push(w[0] * x + w[4] * y + w[8] * z + w[12], w[1] * x + w[5] * y + w[9] * z + w[13], w[2] * x + w[6] * y + w[10] * z + w[14], radius * size);
        added++;
      }
      if (seen[s] !== turn) { seen[s] = turn; met++; }
    }
    this.lost = seen.length - met;
    return added;
  }
  /** Not one of them is in the buffer any more. */
  empty() { this.turn++; this.lost = this.seen.length; }
}

export function createShadow({ renderer, scene, uniforms, clock }) {
  // Ordinary three.js materials are lit by these two; everything of Quarterlight reads the uniforms instead.
  const sun = new THREE.DirectionalLight(0xffffff, 1), sky = new THREE.HemisphereLight(0xffffff, 0x000000, 1);
  sun.name = 'sun';
  sky.name = 'sky-light';
  sun.castShadow = true;                              // also at the quality without shadows: the lights are a part of every shader, and with another number of them all would be built anew
  scene.add(sun, sun.target, sky);

  let shadowMap = null, inner = null;
  const shadow = sun.shadow, cam = shadow.camera;
  shadow.autoUpdate = false;

  let size = 0, range = 0, every = 1, since = 0, wanted = true, due = false, lazyAt = Infinity, placedAt = -Infinity, time = 0, tick = 0;
  const right = new THREE.Vector3(), up = new THREE.Vector3(), dir = new THREE.Vector3(), centre = new THREE.Vector3(), ahead = new THREE.Vector3(), eye = new THREE.Vector3(), point = new THREE.Vector3();
  const drawn = new THREE.Vector3(1e9, 0, 0), drawnDir = new THREE.Vector3(), lead = new THREE.Vector3(), picture = new THREE.Frustum(), matrix = new THREE.Matrix4(), ball = new THREE.Sphere();
  const maps = { rest: null, all: null }, root = { visible: true, layers: always, children: [] };
  const casters = new Map(), moving = [], resting = [], joining = [], totals = { ticks: 0, whole: 0, added: 0, moving: 0, resting: 0 };

  function free(name) {
    const map = maps[name];
    maps[name] = null;
    if (map) { map.depthTexture?.dispose(); map.dispose(); }
  }

  function setup(newSize, newRange, newEvery) {
    every = newEvery;
    if (newSize === size && newRange === range) return;
    size = newSize;
    range = newRange;
    free('rest'); free('all');                          // three.js makes new ones
    shadow.map = uniforms.uShadowMap.value = null;
    wanted = true;
    if (!size) return;
    shadow.mapSize.set(size, size);
    cam.left = cam.bottom = -range;
    cam.right = cam.top = range;
    cam.near = 0.5;
    cam.far = DEPTH;
    cam.updateProjectionMatrix();
    uniforms.uShadowMatrix.value = shadow.matrix;
  }

  // ── who throws a shadow ───────────────────────────────────────────────
  function meet(o) {
    const own = o.customDepthMaterial && !o.isBatchedMesh;
    return {
      o, tick: 0, alive: own || o.isSkinnedMesh === true || !!o.morphTargetInfluences?.length, rests: false, inMap: false, calm: CALM, calmAt: time + FIRST_CALM,
      m: new Float64Array(16), geometry: null, shape: -1, from: 0, much: 0, buffer: -1, count: 0, crowd: o.isInstancedMesh ? new Crowd() : null, stand: null,
    };
  }
  const radiusOf = g => { if (!g.boundingSphere) g.computeBoundingSphere(); return g.boundingSphere.radius; };

  /** Has it moved, or got another shape, since the last look? For a crowd: did somebody really leave or move. */
  function changed(r) {
    const { o, m } = r, g = o.geometry, e = o.matrixWorld.elements, shape = g.attributes.position?.version ?? 0;
    let news = r.geometry !== g || r.shape !== shape || r.from !== g.drawRange.start || r.much !== g.drawRange.count;
    for (let i = 0; i < 16; i++) if (m[i] !== e[i]) { news = true; break; }
    if (news) { r.geometry = g; r.shape = shape; r.from = g.drawRange.start; r.much = g.drawRange.count; for (let i = 0; i < 16; i++) m[i] = e[i]; }
    if (!r.crowd) return news;
    if (news) r.crowd.clear();
    if (news || r.buffer !== o.instanceMatrix.version || r.count !== o.count) {
      r.buffer = o.instanceMatrix.version;
      r.count = o.count;
      if (r.crowd.read(o, radiusOf(g)) > 0 && r.rests) joining.push(r);
    }
    return news || missed(r.crowd);
  }

  const near = (x, y, z) => {
    const d2 = (x - eye.x) ** 2 + (y - eye.y) ** 2 + (z - eye.z) ** 2;
    return d2 < KEPT * KEPT || (d2 < WATCHED * WATCHED && picture.containsPoint(point.set(x, y, z)));
  };
  /**
   * Buffers of props hold only what can be seen, so an instance that is not in there any more may just stand behind the viewer: its shadow stays.
   * Only where it would have to be there, it is really gone.
   */
  function missed({ lost, seen, at, turn }) {
    if (!lost) return false;
    for (let s = 0; s < seen.length; s++) if (seen[s] !== turn && near(at[s * 4], at[s * 4 + 1], at[s * 4 + 2])) return true;
    lazyAt = Math.min(lazyAt, time + LAZY);
    return false;
  }

  function walk(o, layers) {
    if (o.visible === false) return;
    if (o.castShadow && o.isMesh && o.layers.test(layers)) look(o);
    const { children } = o;
    for (let i = 0; i < children.length; i++) walk(children[i], layers);
  }

  function look(o) {
    let r = casters.get(o);
    const isNew = !r, back = !isNew && r.tick !== tick - 1;
    if (isNew) casters.set(o, r = meet(o));
    r.tick = tick;
    if (r.alive) { moving.push(r); return; }
    if (changed(r) && !isNew) {
      if (r.rests) { r.rests = false; if (r.inMap) wanted = true; r.calm = Math.min(r.calm * 2, LONGEST_CALM); }
      r.calmAt = time + r.calm;
      if (r.crowd) { r.crowd.clear(); r.crowd.read(o, radiusOf(o.geometry)); }
    } else if (r.rests ? back && !r.inMap : time >= r.calmAt) { r.rests = true; joining.push(r); }
    (r.rests ? resting : moving).push(r);
  }

  /** It was there and is not any more: hidden because it is far away, or taken away. */
  function gone(r) {
    const { o } = r;
    let top = o;
    while (top.parent) top = top.parent;
    if (top !== scene) { if (r.inMap) wanted = true; casters.delete(o); return; }
    if (!r.inMap) return;
    if (r.crowd) { if (!r.crowd.lost || r.count) { r.crowd.empty(); r.count = 0; r.buffer = -1; } if (missed(r.crowd)) { wanted = true; r.rests = false; } return; }
    if (near(r.m[12], r.m[13], r.m[14])) { wanted = true; r.rests = false; } else lazyAt = Math.min(lazyAt, time + LAZY);
  }

  // ── what is worth drawing ─────────────────────────────────────────────
  function counts(x, y, z, radius) {
    const least = SMALL * Math.hypot(x - eye.x, y - eye.y, z - eye.z);
    if (radius < least || radius < range / size) return false;
    x -= sun.target.position.x; y -= sun.target.position.y; z -= sun.target.position.z;
    return Math.abs(x * right.x + y * right.y + z * right.z) < range + radius && Math.abs(x * up.x + y * up.y + z * up.z) < range + radius;
  }
  function worth(r) {
    const { o, crowd } = r;
    if (r.alive || o.isBatchedMesh) return true;
    if (crowd) {
      const { at, seen, turn } = crowd;
      for (let s = 0; s < seen.length; s++) if (seen[s] === turn && counts(at[s * 4], at[s * 4 + 1], at[s * 4 + 2], at[s * 4 + 3])) return true;
      return false;
    }
    radiusOf(o.geometry);
    ball.copy(o.geometry.boundingSphere).applyMatrix4(o.matrixWorld);
    return counts(ball.center.x, ball.center.y, ball.center.z, ball.radius);
  }

  /** three.js goes on into the children of what it draws, but here every caster speaks for itself. */
  const alone = r => (r.o.children.length ? r.stand ??= Object.create(r.o, { children: { value: [] } }) : r.o);

  /** Draws casters into one of the two maps. fresh: empty it before. */
  function paint(name, fresh, camera) {
    const clear = renderer.clear;
    shadow.map = maps[name];
    shadow.needsUpdate = true;
    if (!fresh) renderer.clear = nothing;               // three.js has no other way to add to a map that is there
    try { inner.call(shadowMap, [sun], root, camera); } finally { renderer.clear = clear; maps[name] = shadow.map; root.children.length = 0; }
  }

  /** Moves the map in whole texels, seen from the sun, or the edges of shadows would jump each time it follows. */
  function place() {
    if (time - placedAt < 3) lead.copy(centre).sub(drawn).multiplyScalar(0.5).clampLength(0, range * SLACK * 0.5); else lead.set(0, 0, 0);       // whoever walks on needs the next one later
    placedAt = time;
    drawn.copy(centre).add(lead);
    drawnDir.copy(dir);
    right.set(0, 1, 0).cross(dir).normalize();
    up.copy(dir).cross(right);
    const texel = range * 2 / size;
    const x = Math.round(drawn.dot(right) / texel) * texel, y = Math.round(drawn.dot(up) / texel) * texel, z = Math.round(drawn.dot(dir));
    sun.target.position.set(0, 0, 0).addScaledVector(right, x).addScaledVector(up, y).addScaledVector(dir, z - 1);
    sun.position.copy(sun.target.position).addScaledVector(dir, BEHIND + 1);
    sun.target.updateMatrixWorld(); sun.updateMatrixWorld();
    uniforms.uShadowParams.value.set(uniforms.uShadowParams.value.x, 1 / size, (0.035 + texel * 0.9) / DEPTH, range * 1.2);
  }

  /** Called by three.js in the middle of drawing the world, when every matrix is up to date. */
  function draw(camera) {
    time = clock();
    tick++;
    totals.ticks++;
    moving.length = resting.length = joining.length = 0;
    eye.setFromMatrixPosition(camera.matrixWorld);
    picture.setFromProjectionMatrix(matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    walk(scene, camera.layers);
    for (const r of casters.values()) if (r.tick !== tick) gone(r);

    if (wanted || time >= lazyAt || !maps.rest || drawn.distanceToSquared(centre) > (range * SLACK) ** 2 || drawnDir.dot(dir) < TURN) {
      wanted = false;
      lazyAt = Infinity;
      place();
      for (const r of casters.values()) {
        r.inMap = false;
        if (!r.crowd?.lost) continue;
        r.crowd.clear();
        if (r.tick === tick) r.crowd.read(r.o, radiusOf(r.o.geometry));
      }
      for (const r of resting) if (r.inMap = worth(r)) root.children.push(alone(r));
      totals.whole++;
      paint('rest', true, camera);
    } else if (joining.length) {
      for (const r of joining) if (r.rests && worth(r)) { r.inMap = true; root.children.push(alone(r)); }
      if (root.children.length) { totals.added++; paint('rest', false, camera); }
    }

    let shown = 'rest', n = 0;
    for (const r of moving) if (worth(r)) { root.children.push(alone(r)); n++; }
    if (n) {
      shown = 'all';
      if (!maps.all) { const list = root.children; root.children = []; paint('all', true, camera); root.children = list; }
      renderer.copyTextureToTexture(maps.rest.depthTexture, maps.all.depthTexture);
      paint('all', false, camera);
    }
    totals.moving = n; totals.resting = resting.length;
    shadow.map = maps[shown];
    uniforms.uShadowMap.value = shadow.map.depthTexture;
    uniforms.uShadowParams.value.x = 1;
  }

  function render(lights, from, camera) {
    if (from !== scene || !lights.includes(sun)) { inner.call(shadowMap, lights, from, camera); return; }
    if (!due || !shadowMap.enabled) return;             // somebody takes a picture of the world with a camera of his own
    due = false;
    draw(camera);
  }

  /** Takes the place of three.js in its shadow map. three.js makes a new one when the graphics card comes back after it was lost. */
  function hook() {
    if (renderer.shadowMap === shadowMap) return;
    shadowMap = renderer.shadowMap;
    inner = shadowMap.render;
    shadowMap.render = render;
    shadowMap.type = THREE.PCFShadowMap;                // a depth texture that compares in hardware, as engine-glsl.js expects
    shadowMap.enabled = true;
  }
  hook();

  return {
    setup, totals,
    /** Everything has to be drawn again with the next frame. lost: the graphics card has forgotten the maps as well. */
    touch(lost = false) { wanted = true; since = every; if (lost) { maps.rest = maps.all = shadow.map = null; hook(); } },

    update(camera, light) {
      sun.color.copy(uniforms.uSunColor.value);
      sky.color.copy(uniforms.uSkyLight.value);
      sky.groundColor.copy(uniforms.uGroundLight.value);
      sun.intensity = sky.intensity = Math.PI;            // three.js divides by pi, our own light does not
      dir.copy(uniforms.uSunDir.value);
      due = false;
      if (!size || light < 0.02) {
        uniforms.uShadowParams.value.x = 0;
        sun.position.copy(dir);
        sun.target.position.set(0, 0, 0);
        wanted = true;
        return;
      }
      if (++since < every && shadow.map) return;
      since = 0;
      camera.getWorldDirection(ahead);
      ahead.y = 0;
      centre.copy(camera.position).addScaledVector(ahead.normalize(), range * 0.45);
      due = true;
    },
  };
}
