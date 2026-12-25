// The things that stand in a world: lamps, benches, doors, machines. The server says what stands where; this file gives it a body.
// Still props are melted into one shape per look and drawn instanced. The others are ordinary objects, updated less often the farther away they are.
import * as THREE from 'three';
import { ORDER } from '../../shared/constants.js';
import { Look, createKit, fontsReady, inPicture, melt, photo, readPlanes } from './prop-kit.js';
import { stride } from './players.js';

const BUILD_MS = 3;                // per frame for new models while playing
const BUILD_MS_COVERED = 24;       // and while the picture is covered during travel
const LIGHTS_PER_FRAME = 48;       // still props whose block light is measured each frame
const ICON = 128;
const LONGEST_SHADOW = 12;         // times the height of a thing: by then even the light of a low sun has lost it
const CRUMBS_FROM = 26, CRUMB = 0.4;       // metres from the camera on, and radius: parts whose shadow is a few dots wide
const MINE_MS = 10000;             // how long I remember what I changed: a server that is cut off loses about its last second
const BACK_MS = 12000;             // how long a thing waits for the line, as long as every other request
const UP = new THREE.Vector3(0, 1, 0);

/** A point given relative to a prop, in the world. */
export function propPoint(p, at) {
  const c = Math.cos(p.yaw), s = Math.sin(p.yaw), k = p.scale || 1;
  return [p.x + (at[0] * c + at[2] * s) * k, p.y + at[1] * k, p.z + (at[2] * c - at[0] * s) * k];
}

/** The solid boxes of a prop in world coordinates. */
export function propBoxes(def, p) {
  const k = p.scale || 1, shape = def?.colliders ?? 'box', [w, h, d] = def?.size ?? [1, 1, 1];
  if (shape === 'none') return [];
  const list = shape === 'box' ? [{ c: [0, h / 2, 0], h: [w / 2, h / 2, d / 2] }] : shape;
  return list.map(b => ({ c: propPoint(p, b.c), h: [b.h[0] * k, b.h[1] * k, b.h[2] * k], yaw: p.yaw }));
}

// ── parts that rest ───────────────────────────────────────────────────────
// Nearly everything on a thing stands still, but three.js puts the matrices of all of it together again in every frame. These do the same work and
// leave out what has not changed since the last time. matrixWorldNeedsUpdate cannot say that alone: whoever asks a part for its place in the world
// clears it, and the parts beside that one would never hear that their parent has moved. So a change is remembered until it has been handed down.
function restingMatrix() {
  const { position: p, quaternion: q, scale: s, _rest: r } = this;
  if (r[0] === p.x && r[1] === p.y && r[2] === p.z && r[3] === q._x && r[4] === q._y && r[5] === q._z && r[6] === q._w && r[7] === s.x && r[8] === s.y && r[9] === s.z && this.pivot === null) return;
  r[0] = p.x; r[1] = p.y; r[2] = p.z; r[3] = q._x; r[4] = q._y; r[5] = q._z; r[6] = q._w; r[7] = s.x; r[8] = s.y; r[9] = s.z;
  THREE.Object3D.prototype.updateMatrix.call(this);
  r[10] = 1;
}
function restingWorld(force) {
  if (this.matrixAutoUpdate) this.updateMatrix();
  if (force || this._rest[10] === 1 || this.matrixWorldNeedsUpdate || this._under !== this.parent) {
    toWorld(this);
    this._under = this.parent;
    this._rest[10] = 0;
    force = true;
  }
  const { children } = this;
  for (let i = 0; i < children.length; i++) children[i].updateMatrixWorld(force);
}
/** Somebody asks between two frames where a part is: then nothing may be left out, because the last change may still wait to be handed down. */
function restingAsked(parents, children) {
  if (parents && this.parent) this.parent.updateWorldMatrix(true, false);
  if (this.matrixAutoUpdate) this.updateMatrix();
  toWorld(this);
  if (children) for (const child of this.children) child.updateWorldMatrix(false, true, true);
  return true;
}
function toWorld(o) {
  if (o.matrixWorldAutoUpdate) { if (o.parent) o.matrixWorld.multiplyMatrices(o.parent.matrixWorld, o.matrix); else o.matrixWorld.copy(o.matrix); }
  o.matrixWorldNeedsUpdate = false;
}
/** Only for objects that do it the usual way: bones, cameras and lights have their own. */
function resting(o) {
  const usual = THREE.Object3D.prototype;
  if (o._rest || o.updateMatrix !== usual.updateMatrix || o.updateMatrixWorld !== usual.updateMatrixWorld) return;
  o._rest = new Float64Array(11).fill(NaN);
  o._under = null;
  o.updateMatrix = restingMatrix;
  o.updateMatrixWorld = restingWorld;
  o.updateWorldMatrix = restingAsked;
}

const ARM = 1.1;                   // metres to each side of its middle where looking at a wide thing counts: whoever looks past the edge of a gate means something else
/** What can be used of a prop: the point, how far it reaches, and the box one looks at. */
export function propUse(def, p) {
  const [w, h, d] = def?.size ?? [1, 1, 1], k = p.scale || 1;
  return {
    at: propPoint(p, [0, Math.min(h * 0.6, 1.4), 0]), range: (def?.range ?? 3) + Math.max(w, d) * 0.4 * k,
    box: { c: propPoint(p, [0, h / 2, def?.mount === 'wall' ? d / 2 : 0]), h: [Math.min(w * k / 2, ARM), h * k / 2, Math.min(d * k / 2, ARM)], yaw: p.yaw },
  };
}

export function createProps(app) {
  const { engine } = app, kit = createKit(app), models = new Map(), recs = new Map(), looks = new Map();
  const group = new THREE.Group(), eye = new THREE.Vector3(), looked = new THREE.Matrix4(), clip = new THREE.Matrix4();
  const m4 = new THREE.Matrix4(), pos = new THREE.Vector3(), quat = new THREE.Quaternion(), size = new THREE.Vector3();
  let queue = [], live = [], still = [], fonts = false, frame = 0, cursor = 0, changed = true, zoomed = 0;
  group.name = 'props';
  engine.scene.add(group);
  fontsReady().then(() => { fonts = true; });

  const defOf = type => app.reg.props.get(type);
  const dataOf = (def, data) => ({ ...def?.data, ...data });
  const sizeOf = def => def?.size ?? [1, 1, 1];

  function ask(model, step, ...args) {
    if (typeof model?.[step] !== 'function') return undefined;
    try { return model[step](...args); } catch (err) { app._report(model.owner, err, `${model.type}.${step}`); return undefined; }
  }

  // ── bodies ────────────────────────────────────────────────────────────
  /** What stands in for a prop without a model: an honest grey crate of the right size. */
  function crate(def) {
    const [w, h, d] = sizeOf(def), t = Math.min(0.1, Math.min(w, h, d) * 0.16), wood = kit.mat({ color: '#6b6875', rough: 0.9 }), rim = kit.mat({ color: '#8d8799', rough: 0.8 });
    const out = kit.group(kit.box(w - t, h - t, d - t, wood, [0, h / 2, 0]));
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) out.add(kit.box(t, h, t, rim, [sx * (w - t) / 2, h / 2, sz * (d - t) / 2]));
    for (const y of [t / 2, h - t / 2]) for (const s of [-1, 1]) out.add(kit.box(w - t * 2, t, t, rim, [0, y, s * (d - t) / 2]), kit.box(t, t, d - t * 2, rim, [s * (w - t) / 2, y, 0]));
    return out;
  }
  /** Runs the builder of a model. Whatever goes wrong there ends in a crate and a line in the log, never in a hole. */
  function construct(type, data, prop) {
    const def = defOf(type), model = models.get(type);
    if (model) {
      const view = ask(model, 'build', kit, data, prop);
      if (view?.isObject3D) return { view, model };
      if (view !== undefined) app._report(model.owner, new Error('build must return an object of the kit'), `${type}.build`);
    }
    return { view: crate(def), model: null };
  }

  function lookFor(rec, data) {
    const key = models.has(rec.prop.type) ? `${rec.prop.type}|${JSON.stringify(data)}` : `crate|${sizeOf(rec.def)}`;
    let look = looks.get(key);
    if (!look) {
      const { view } = construct(rec.prop.type, data, rec.prop);
      look = new Look(melt(view, kit).map(part => ({ ...part, material: kit._instanced(part.material) })), group);
      engine.dispose(view);
      looks.set(key, look);
    }
    return look;
  }

  function build(rec) {
    rec.queued = false;
    if (rec.look || rec.view || recs.get(rec.prop.id) !== rec) return;
    const { prop, def } = rec, data = dataOf(def, prop.data);
    if ((def?.still || !models.has(prop.type)) && !rec.single) {
      rec.look = lookFor(rec, data);
      rec.look.add(rec);
      still.push(rec);
      measure(rec);
    } else {
      const { view, model } = construct(prop.type, data, prop);
      rec.view = view;
      rec.model = model;
      rec.reach = Number(view.userData.reach) || 0;
      view.traverse(resting);
      place(rec);
      group.add(view);
      engine.lit(view);
      live.push(rec);
    }
    changed = true;
  }
  function unbuild(rec) {
    if (rec.look) { rec.look.remove(rec); rec.look = null; still = still.filter(r => r !== rec); }
    if (rec.view) {
      ask(rec.model, 'dispose', rec.view, rec.prop);
      engine.dispose(rec.view);
      rec.view = rec.model = null;
      rec.unlit.length = rec.dim = 0;
      live = live.filter(r => r !== rec);
    }
    changed = true;
  }
  function enqueue(rec) { if (!rec.queued) { rec.queued = true; queue.push(rec); } }

  /** Position, reach and matrix of a prop, after it was added or moved. */
  function place(rec) {
    const { prop: p } = rec, [w, h, d] = sizeOf(rec.def), k = p.scale || 1;
    rec.r = Math.max(Math.hypot(w, h, d) / 2, rec.reach) * k;
    rec.tall = h * k;
    rec.x = p.x; rec.y = p.y + h / 2 * k; rec.z = p.z;
    m4.compose(pos.set(p.x, p.y, p.z), quat.setFromAxisAngle(UP, p.yaw), size.setScalar(k)).toArray(rec.m);
    if (rec.view) { rec.view.position.copy(pos); rec.view.quaternion.copy(quat); rec.view.scale.copy(size); }
    if (rec.look) rec.look.dirty = true;
    changed = true;
  }

  function measure(rec) {
    const l = app.voxels.light(rec.prop.x, rec.prop.y + 0.7, rec.prop.z);
    if (!l) return;
    let diff = 0;
    for (let i = 0; i < 4; i++) { diff += Math.abs(rec.light[i] - l[i]); rec.light[i] = l[i]; }
    if (diff > 0.01 && rec.look) rec.look.dirty = changed = true;
  }

  const free = () => app.player.mode !== 'seat';               // who sits or drives has the hands full

  // ── what the world needs to know about it ─────────────────────────────
  function connect(rec) {
    const { prop, def } = rec, id = `prop:${prop.id}`, boxes = propBoxes(def, prop);
    if (boxes.length) app.physics.colliders.set(id, boxes, { kind: 'prop', id: prop.id }); else app.physics.colliders.remove(id);
    if (def?.light) app.voxels.emitter(id, propPoint(prop, def.light.at ?? [0, sizeOf(def)[1] * 0.7, 0]), def.light.rgb);
    rec.off?.();
    rec.off = def?.use ? app.interact.add({
      id, ...propUse(def, prop), label: typeof def.use === 'function' ? () => def.use(rec.prop) : def.use, enabled: free, run: () => run(rec),
    }) : null;
  }
  function disconnect(rec) {
    const id = `prop:${rec.prop.id}`;
    app.physics.colliders.remove(id);
    if (rec.def?.light) app.voxels.emitter(id, null);
    rec.off?.();
    rec.off = null;
  }
  /** E: the model decides, for example to open a panel first. Without its own `use` the server is asked directly. */
  async function run(rec) {
    const model = models.get(rec.prop.type);
    try {
      if (typeof model?.use === 'function') await model.use(rec.prop); else await props.use(rec.prop.id);
    } catch (err) { app.ui.toast(err?.message ?? String(err), { kind: 'warn' }); }
  }

  function add(prop) {
    if (recs.has(prop.id)) remove(prop.id);
    const rec = {
      prop: { by: null, ...prop, yaw: prop.yaw ?? 0, scale: prop.scale || 1, data: prop.data ?? {} }, def: defOf(prop.type), m: new Float32Array(16), light: new Float32Array([0, 0, 0, 1]),
      x: 0, y: 0, z: 0, r: 1, reach: 0, tall: 1, place: -1, slot: -1, look: null, view: null, model: null, single: false, queued: false, off: null, wait: 0, d: 0, dim: 0, unlit: [],
    };
    recs.set(prop.id, rec);
    place(rec);
    connect(rec);
    enqueue(rec);
    return rec;
  }
  function remove(id) {
    const rec = recs.get(id);
    if (!rec) return null;
    recs.delete(id);
    disconnect(rec);
    unbuild(rec);
    for (const [key, mark] of marks) if (key === id) { engine.dispose(mark); marks.delete(key); }
    return rec.prop;
  }
  function patch(id, d) {
    const rec = recs.get(id);
    if (!rec) return;
    const { data, ...rest } = d;
    for (const key of ['x', 'y', 'z', 'yaw', 'scale']) if (key in rest) rec.prop[key] = rest[key];
    if (data) rec.prop.data = { ...rec.prop.data, ...data };
    if ('x' in rest || 'y' in rest || 'z' in rest || 'yaw' in rest || 'scale' in rest) { place(rec); connect(rec); if (rec.look) measure(rec); }
    if (data) {
      if (rec.view && typeof rec.model?.data === 'function') ask(rec.model, 'data', rec.view, rec.prop);
      else if (rec.view || rec.look) { unbuild(rec); build(rec); }
    }
    if (marks.has(id)) mark(id);
    app.bus.emit('prop:update', { prop: rec.prop, patch: d });
  }

  // ── every frame ───────────────────────────────────────────────────────
  /** Nearest first, a few milliseconds per frame, so a crowded world fills in without a stutter. */
  function work() {
    if (!queue.length || !fonts) return;
    const { player } = app, t0 = performance.now(), limit = app.travel?.busy ? BUILD_MS_COVERED : BUILD_MS;
    if (queue.length > 1 && frame % 10 === 1) {
      for (const r of queue) r.d = (r.x - player.x) ** 2 + (r.y - player.y) ** 2 + (r.z - player.z) ** 2;
      queue.sort((a, b) => b.d - a.d);
    }
    while (queue.length && performance.now() - t0 < limit) build(queue.pop());
  }

  /** Has the camera moved or turned enough to look again? Small steps are covered by the air that Look.draw leaves around the picture. */
  function moved(camera) {
    const a = looked.elements, b = camera.matrixWorld.elements, zoom = camera.projectionMatrix.elements[0] + camera.projectionMatrix.elements[5];
    const way = (a[12] - b[12]) ** 2 + (a[13] - b[13]) ** 2 + (a[14] - b[14]) ** 2, turn = (a[8] - b[8]) ** 2 + (a[9] - b[9]) ** 2 + (a[10] - b[10]) ** 2 + (a[0] - b[0]) ** 2;
    if (way < 0.25 && turn < 0.0004 && Math.abs(zoom - zoomed) < 0.01) return false;
    looked.copy(camera.matrixWorld);
    zoomed = zoom;
    return true;
  }

  // ── who throws a shadow ───────────────────────────────────────────────
  // Shadows are drawn for the ground around the camera only. A thing far outside of it would still cost a call per part, so its parts sit out.
  const shade = { far: 0, long: 2 };                            // metres around the camera with shadows, and metres of shadow for every metre of height
  function readSun() {
    const { uSunDir, uShadowParams } = engine.uniforms, { x, y, z } = uSunDir.value;
    shade.far = uShadowParams.value.w;
    shade.long = Math.min(LONGEST_SHADOW, Math.hypot(x, z) / Math.max(0.01, y));
  }
  /** rec.dim: 0 all parts throw a shadow, 1 only the large ones, 2 none. rec.unlit: the parts that sit out. */
  function shadows(rec, d, look) {
    const dim = d > shade.far + rec.r + rec.tall * shade.long ? 2 : d > CRUMBS_FROM ? 1 : 0;
    if (dim === rec.dim && !(dim && look)) return;              // some models exchange their parts, so it is looked at again now and then
    if (dim !== rec.dim) { for (const mesh of rec.unlit) mesh.castShadow = true; rec.unlit.length = 0; }
    rec.dim = dim;
    if (dim) rec.view.traverse(o => { if (o.isMesh && o.castShadow && (dim === 2 || isCrumb(o))) { o.castShadow = false; rec.unlit.push(o); } });
  }
  function isCrumb(mesh) {
    const g = mesh.geometry;
    if (!g.boundingSphere) g.computeBoundingSphere();
    return g.boundingSphere.radius * mesh.matrixWorld.getMaxScaleOnAxis() < CRUMB;
  }

  function drawStill(view, reach) {
    for (let n = Math.min(LIGHTS_PER_FRAME, still.length); n > 0; n--) measure(still[cursor = (cursor + 1) % still.length]);
    if (!changed && frame % 20) return;
    changed = false;
    for (const look of looks.values()) look.draw(eye, view, reach, shade);
  }

  function updateLive(dt, t, view, reach) {
    for (let i = 0; i < live.length; i++) {
      const rec = live[i], d = Math.hypot(rec.x - eye.x, rec.y - eye.y, rec.z - eye.z), shown = d < Math.min(view, Math.max(45, rec.r * reach)) + rec.r;
      if (rec.view.visible !== shown) rec.view.visible = shown;
      if (shown) shadows(rec, d, (frame + i) % 64 === 0);
      if (!shown || !rec.model?.update) continue;
      rec.wait += dt;
      const every = stride(d) * (d > 12 && !inPicture(rec.x, rec.y, rec.z, rec.r + 2) ? 6 : 1);
      if ((frame + i) % every) continue;
      const step = rec.wait;
      rec.wait = 0;
      ask(rec.model, 'update', rec.view, rec.prop, step, t);
    }
  }

  engine.onUpdate((dt, t) => {
    const { camera } = engine, view = engine.quality.get('view') ?? 288, reach = engine.quality.level === 0 ? 70 : 110;
    frame++;
    kit._reach.value = view;
    work();
    camera.updateMatrixWorld();
    if (moved(camera)) changed = true;
    eye.setFromMatrixPosition(camera.matrixWorld);
    readPlanes(camera, clip);
    readSun();
    drawStill(view, reach);
    updateLive(dt, t, view, reach);
  }, ORDER.FX);

  // ── ghost and outline ─────────────────────────────────────────────────
  let ghost = null;
  const marks = new Map();

  function setGhost(type, at) {
    if (!at || !type) { if (ghost) { group.remove(ghost.object); for (const g of ghost.shapes) g.dispose(); ghost.mat.dispose(); } ghost = null; return; }
    const def = defOf(type), data = dataOf(def, at.data), key = `${type}|${JSON.stringify(data)}`;
    if (ghost?.key !== key) {
      setGhost(null, null);
      const { view } = construct(type, data, null), object = new THREE.Group(), mat = engine.material({ color: '#38d6c4', glow: true, glowPower: 0.3, opacity: 0.5, rough: 0.6 });
      const shapes = melt(view, kit).map(part => part.geometry);
      for (const g of shapes) { const mesh = new THREE.Mesh(g, mat); mesh.renderOrder = 5; object.add(mesh); }
      engine.dispose(view);
      group.add(object);
      ghost = { key, object, shapes, mat };
    }
    const { object, mat } = ghost;
    object.position.set(at.x, at.y, at.z);
    object.rotation.y = at.yaw ?? 0;
    object.scale.setScalar(at.scale ?? 1);
    mat.color.set(at.ok === false ? '#ff4f7b' : '#38d6c4');
  }

  /** Bright corners around the box of a prop: readable on any background and at any distance, unlike a thin line. */
  function mark(id, color = marks.get(id)?.userData.color ?? '#ffd27a') {
    const rec = recs.get(id);
    if (!rec) return;
    const old = marks.get(id), [w, h, d] = sizeOf(rec.def).map(v => v + 0.12), t = 0.026, mat = kit.mat({ color, glow: true, glowPower: 0.9 });
    if (old) engine.dispose(old);
    const parts = kit.group();
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) for (const sz of [-1, 1]) {
      const at = [sx * w / 2, h / 2 + sy * h / 2 - 0.06, sz * d / 2], arm = v => Math.min(v * 0.3, 0.45);
      parts.add(kit.box(arm(w), t, t, mat, [at[0] - sx * arm(w) / 2, at[1], at[2]], { bevel: 0 }), kit.box(t, arm(h), t, mat, [at[0], at[1] - sy * arm(h) / 2, at[2]], { bevel: 0 }),
        kit.box(t, t, arm(d), mat, [at[0], at[1], at[2] - sz * arm(d) / 2], { bevel: 0 }));
    }
    const box = kit.join(parts), k = rec.prop.scale || 1;
    box.position.set(rec.prop.x, rec.prop.y, rec.prop.z);
    box.rotation.y = rec.prop.yaw;
    box.scale.setScalar(k);
    box.userData.color = color;
    group.add(box);
    engine.lit(box);
    marks.set(id, box);
  }

  // ── icons ─────────────────────────────────────────────────────────────
  const icons = new Map();
  const NO_PICTURE = 'data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==';
  function icon(type) {
    let url = icons.get(type);
    if (url) return url;
    const def = defOf(type), { view, model } = construct(type, dataOf(def, null), null);
    try { url = photo(engine, view, ICON); } catch (err) { app._report('kernel', err, `icon of ${type}`); url = NO_PICTURE; }
    engine.dispose(view);
    if (model && fonts) icons.set(type, url);                   // a crate or a sign in the wrong letters is not worth remembering
    return url;
  }

  const pictures = new Map();
  /** The same picture a moment later: the page never waits for the graphics card. */
  function picture(type) {
    if (icons.has(type)) return Promise.resolve(icons.get(type));
    let promise = pictures.get(type);
    if (promise) return promise;
    promise = (async () => {
      const def = defOf(type), { view, model } = construct(type, dataOf(def, null), null), keep = model && fonts;
      let url;
      try { url = await photo(engine, view, ICON, { async: true }); } catch (err) { app._report('kernel', err, `picture of ${type}`); return NO_PICTURE; } finally { engine.dispose(view); }
      if (keep && models.get(type) === model) icons.set(type, url);
      return url;
    })().finally(() => pictures.delete(type));
    pictures.set(type, promise);
    return promise;
  }

  // ── what I changed last ───────────────────────────────────────────────
  const mine = new Map();                                       // id -> when I placed, changed or removed it. Nothing is forgotten while the server cannot save this world, see net.js
  const forget = () => { if (app.net._unsaved) return; const t = performance.now() - MINE_MS; for (const [id, at] of mine) { if (at > t) break; mine.delete(id); } };
  const note = id => { forget(); mine.delete(id); mine.set(id, performance.now()); };
  app.bus.on('net:lost', forget);
  /** True when the line is back in time. */
  const lineBack = () => new Promise(done => { const off = app.bus.on('net:back', () => { off(); clearTimeout(timer); done(true); }), timer = setTimeout(() => { off(); done(false); }, BACK_MS); });

  // ── the part modules see ──────────────────────────────────────────────
  const props = {
    model(type, h) {
      if (models.has(type)) throw new Error(`The prop "${type}" already has a model.`);
      if (typeof h?.build !== 'function') throw new Error(`The model of "${type}" needs a build function.`);
      models.set(type, { ...h, type, owner: app.owner });
      icons.delete(type);
      for (const rec of recs.values()) if (rec.prop.type === type) { unbuild(rec); enqueue(rec); }
    },
    get: id => recs.get(id)?.prop ?? null,
    all(type) { const out = []; for (const r of recs.values()) if (type === undefined || r.prop.type === type) out.push(r.prop); return out; },
    /** The object of one prop. A still prop has none of its own until somebody asks; from then on it is drawn by itself. */
    view(id) {
      const rec = recs.get(id);
      if (!rec) return null;
      if (!rec.view) { unbuild(rec); rec.single = true; build(rec); }
      return rec.view;
    },
    async place({ type, x, y, z, yaw = 0, scale = 1, data }) {
      const ask = () => app.net.request('prop.place', { type, x, y, z, yaw, scale, data: dataOf(defOf(type), data) }), here = app.store.get('world')?.id;
      let prop;
      try { ({ prop } = await ask()); } catch (err) {
        if (!err.offline || !(await lineBack()) || app.store.get('world')?.id !== here) throw err;
        // It left just before the line broke, and nobody knows whether it arrived. By now the page has everything that stands here.
        const me = app.store.get('me')?.id;
        prop = props.all(type).find(p => p.by === me && Math.hypot(p.x - x, p.y - y, p.z - z) < 1e-4) ?? (await ask()).prop;
      }
      note(prop.id);
      return props.get(prop.id) ?? prop;
    },
    async update(id, d) { const { prop } = await app.net.request('prop.update', { id, patch: d }); note(id); return props.get(id) ?? prop; },
    async remove(ids) { await app.net.request('prop.remove', { ids }); for (const id of ids) note(id); },
    use: (id, payload) => app.net.request('prop.use', payload === undefined ? { id } : { id, payload }),
    ghost: setGhost,
    icon, picture,
    /** Marks props as selected; an empty list or null clears all marks. */
    outline(ids, color) {
      const want = new Set(ids === null || ids === undefined ? [] : [ids].flat());
      for (const [id, box] of marks) if (!want.has(id)) { engine.dispose(box); marks.delete(id); }
      for (const id of want) if (!marks.has(id) || (color && marks.get(id).userData.color !== color)) mark(id, color);
    },
    kit,

    /** The server was cut off. list: the things in its world now. Answers the requests that make it as I left it. */
    _redo(list) {
      const there = new Map(list.map(p => [p.id, p])), jobs = [], { request } = app.net;
      for (const id of mine.keys()) {
        const now = recs.get(id)?.prop, old = there.get(id);
        if (!now) { if (old) jobs.push(() => request('prop.remove', { ids: [id] })); continue; }
        const { type, x, y, z, yaw, scale, data } = now, at = { x, y, z, yaw, scale, data: structuredClone(data) };
        if (!old) jobs.push(() => request('prop.place', { type, ...at }));
        else if (['x', 'y', 'z', 'yaw', 'scale'].some(k => old[k] !== now[k]) || JSON.stringify(old.data) !== JSON.stringify(data)) jobs.push(() => request('prop.update', { id, patch: at }));
      }
      mine.clear();
      return jobs;
    },
    _enter(all) { for (const p of all) add(p); },
    _add(prop) { app.bus.emit('prop:add', { prop: add(prop).prop }); },
    _patch: patch,
    _remove(ids) { for (const id of ids) { const prop = remove(id); if (prop) app.bus.emit('prop:remove', { prop }); } },
    /** Resolves when everything around a point has its body. */
    async _settled(x, y, z, r) {
      const missing = () => !fonts || queue.some(q => (q.x - x) ** 2 + (q.y - y) ** 2 + (q.z - z) ** 2 < r * r);
      while (missing()) await new Promise(done => setTimeout(done, 30));
    },
    _clear() {
      setGhost(null, null);
      props.outline(null);
      queue = [];
      still = [];
      for (const id of [...recs.keys()]) remove(id);
      for (const look of looks.values()) look.free();
      looks.clear();
      kit._forget();
    },
  };
  return props;
}
