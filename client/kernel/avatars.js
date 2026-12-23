// app.avatars: figures made from recipes. One mesh, one draw call and one more for its shadow; bones, cloth and face are computed here
// and sent as a few numbers. The owner of a figure places object.position and object.rotation.y (the look yaw) and calls motion() and update().
//
// Crowds: sculpting a figure takes a few milliseconds, so in the world it waits its turn, the nearest first; a simple body in the same colours
// stands in meanwhile. Equal looks and equal things in the hand share one geometry. Every geometry carries three triangle lists over the same
// points: all of them, coarser, and very coarse, and each picture draws the one that suits the distance.
import { ORDER } from '../../shared/constants.js';
import { sculpt, sculptHeld } from './avatars-figure.js';
import * as recipes from './avatars-recipe.js';
import { definePiece, pieceOf, pieceIds, defineFinish, fits } from './avatars-pieces.js';
import { defineEmote, emoteOf, EMOTES, POSE_KIT } from './avatars-emotes.js';
import { Mesh, rgb } from './avatars-mesh.js';
import { Animator } from './avatars-motion.js';
import { makeMaterials, setFace } from './avatars-shader.js';
import { B, BONES, carry, skeleton } from './avatars-rig.js';

// Where things attach, in the bind pose: bone, point, and whether the frame is that of a hand: +Y up and -Z ahead when the forearm is level.
const ANCHORS = {
  head: [B.head, 0, 1.795, 0, false], chest: [B.chest, 0, 1.13, -0.14, false], back: [B.chest, 0, 1.13, 0.14, false],
  handR: [B.handR, 1, 0.715, 0, true], handL: [B.handL, -1, 0.715, 0, true],
};
// Far figures move in fewer steps: [distance in metres, seconds between two updates].
const PACE = [[24, 0], [48, 0.03], [90, 0.062], [Infinity, 0.125]];
const STILL = new Float32Array(BONES * 12);                                 // the palette of things that have no bones: every bone rests
for (let b = 0; b < BONES; b++) STILL[b * 12] = STILL[b * 12 + 5] = STILL[b * 12 + 10] = 1;
const UNSEEN = [0.05, 0.25], NEAR = 30;                                     // outside the picture; near ones may still throw a shadow into it

// How coarse: points closer together than this many metres become one. Seen from where a list is used, that is less than two pixels.
const CELLS = [0.034, 0.07], FROM = [15, 32], BACK = 1.5;                    // FROM: metres from the camera at which a coarser list takes over, BACK: and how much nearer it gives way again
const SHADE = [42, 18];                                                      // metres within which a body, and a thing in a hand, throw a shadow
const HELD_SEEN = 70;                                                        // farther away nobody can see what a hand holds
const SCULPT_MS = 2.5, STANDIN_MS = 2.5, TRAVEL_MS = 14;                      // work per frame; at least one figure is made in each. While travelling nobody sees the stutter

const FEW = 3;                                                               // so many newcomers at once are made without a stand-in

const { randomRecipe } = recipes;

/**
 * The same surface with fewer triangles: all points of one bone and one colour in a small cube are replaced by the first of them.
 * Only the list of corners is new, so it costs little to make and to keep, and colours, cloth and movement stay as they are.
 */
export function coarser({ position: p, skin, color, index }, cell) {
  const n = p.length / 3, first = new Map(), to = new Uint16Array(n), out = [];
  for (let i = 0; i < n; i++) {
    const s = i * 4, bone = skin[s + 2] > 127 ? skin[s + 1] : skin[s], tone = (color[s] >> 4) * 256 + (color[s + 1] >> 4) * 16 + (color[s + 2] >> 4);
    const key = (((Math.floor((p[i * 3] + 4) / cell) * 512 + Math.floor((p[i * 3 + 1] + 4) / cell)) * 512 + Math.floor((p[i * 3 + 2] + 4) / cell)) * 32 + bone) * 4096 + tone, known = first.get(key);
    if (known === undefined) { first.set(key, i); to[i] = i; } else to[i] = known;
  }
  for (let i = 0; i < index.length; i += 3) {
    const a = to[index[i]], b = to[index[i + 1]], c = to[index[i + 2]];
    if (a !== b && b !== c && a !== c) out.push(a, b, c);
  }
  return out;
}

const mark = (rough, metal) => (rough << 8) | metal;
/**
 * Draws the shine of a finish into the colours of a sculpted thing: dusk has too little light in it for chrome and lacquer to show by themselves.
 * shades: by the rough and metal bytes of a finish, { stops: [[place, r, g, b, amount], ...], wave }. place runs from -1, a surface that looks down,
 * to 1, one that looks up; amount is how much of that colour covers the own one; wave bends the bands across upright parts, as a reflection would.
 */
export function polish({ position: p, normal, color, mat }, shades) {
  for (let v = 0, n = mat.length / 4; v < n; v++) {
    const i = v * 4, shade = shades.get(mark(mat[i], mat[i + 1]));
    if (!shade) continue;
    const { stops, wave } = shade, place = normal[i + 1] / 127 + wave * Math.sin(p[v * 3 + 1] * 13 + normal[i] / 127 * 0.7);
    let k = 1;
    while (k < stops.length - 1 && place > stops[k][0]) k++;
    const a = stops[k - 1], b = stops[k], t = Math.max(0, Math.min(1, (place - a[0]) / (b[0] - a[0]))), amount = a[4] + (b[4] - a[4]) * t;
    for (let c = 0; c < 3; c++) color[i + c] += (a[c + 1] + (b[c + 1] - a[c + 1]) * t - color[i + c]) * amount;
  }
}

/** The body that stands in until the real one is made: the right size and colours, hardly any work. */
function standIn(r) {
  const m = new Mesh(0.7), worn = slot => r.worn?.[slot]?.c?.[0], coat = r.outer.style === 'none' || r.outer.style === 'scarf' ? null : r.outer.color;
  const top = worn('outer') ?? worn('top') ?? coat ?? r.top.color, legs = worn('bottom') ?? r.bottom.color, plain = r.mannequin || !['human', 'cat'].includes(r.kind);
  m.bone(B.head).paint(r.skin).ball([0, 1.565, 0], [0.186, 0.225, 0.184], { seg: 8, rows: 4 });
  if (!plain && r.hair.style !== 'none') m.paint(r.hair.color).ball([0, 1.625, 0.035], [0.2, 0.2, 0.19], { seg: 8, rows: 4 });
  if (worn('hat')) m.paint(worn('hat')).ball([0, 1.74, 0], [0.19, 0.1, 0.19], { seg: 7, rows: 3 });
  m.bone(B.hips).paint(plain && !worn('bottom') ? r.skin : legs).loft([[0.76, 0.12, 0.08, 0.1], [0.92, 0.165, 0.12, 0.125]], { seg: 8 });
  m.bone(B.chest).paint(plain && !worn('top') && !worn('outer') ? r.skin : top).loft([[0.86, 0.17, 0.125, 0.13], [1.06, 0.18, 0.13, 0.13], [1.2, 0.2, 0.135, 0.135], [1.32, 0.08, 0.07, 0.08]], { seg: 8 });
  const sleeve = m.pen, trousers = plain && !worn('bottom') ? r.skin : legs;
  for (const s of [1, -1]) {
    const x = s * 0.2, h = s * 0.088, [arm, fore, hand, leg, shin, foot] = s > 0 ? [B.armR, B.foreR, B.handR, B.legR, B.shinR, B.footR] : [B.armL, B.foreL, B.handL, B.legL, B.shinL, B.footL];
    m.pen = sleeve;
    m.bone(arm).tube([[x, 1.25, 0], [x, 0.99, 0]], [0.052, 0.048], { seg: 6 }).bone(fore).tube([[x, 1.01, 0], [x, 0.8, 0]], [0.048, 0.042], { seg: 6 });
    m.bone(hand).paint(r.skin).ball([x, 0.735, 0], [0.042, 0.06, 0.05], { seg: 5, rows: 3 });
    m.paint(trousers).bone(leg).tube([[h, 0.82, 0], [h, 0.43, 0]], [0.082, 0.066], { seg: 6 }).bone(shin).tube([[h, 0.45, 0], [h, 0.07, 0]], [0.066, 0.055], { seg: 6 });
    m.bone(foot).paint(worn('shoes') ?? r.shoes.color).block([h, 0, -0.035], [0.105, 0.09, 0.23], 0.03);
  }
  return { recipe: r, mesh: m, pivots: skeleton(), flare: 0, height: 1.83 * r.height, face: null };
}

export function createAvatars(app) {
  const { engine } = app, { THREE } = engine, eye = new THREE.Vector3(), centre = new THREE.Vector3(), view = new THREE.Frustum(), viewMatrix = new THREE.Matrix4();
  const ball = new THREE.Sphere(), spot = [0, 0, 0], tint = new THREE.Color();
  const shapes = new Map(), things = new Map();                             // geometry in use, by look and by thing
  const shades = new Map();                                                // the shine of finishes, see polish()
  const waiting = new Set(), lazy = typeof engine.onUpdate === 'function';  // without a frame loop (tests, tools) everything is made at once
  let provider = null, seenAt = -1, workedAt = -1, shadowAt = -1, waitedOnce = false, usual = 6;                       // usual: ms one figure takes on this machine

  const clock = () => app.net?.now?.() ?? performance.now();
  const beat = () => app.audio?.music?.beat?.() ?? null;

  /** The frustum of the world camera, computed once per frame however many figures ask. */
  function frustum() {
    if (seenAt === engine.time) return view;
    seenAt = engine.time;
    const { camera } = engine;
    camera.updateMatrixWorld();
    eye.setFromMatrixPosition(camera.matrixWorld);
    return view.setFromProjectionMatrix(viewMatrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
  }
  const inWorld = object => { let o = object; while (o.parent) o = o.parent; return o === engine.scene; };

  // ── geometry ────────────────────────────────────────────────────────────
  function attributes(a) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(a.position, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(a.normal, 4, true));
    g.setAttribute('aColor', new THREE.BufferAttribute(a.color, 4, true));
    g.setAttribute('aMat', new THREE.BufferAttribute(a.mat, 4, true));
    g.setAttribute('aSkin', new THREE.BufferAttribute(a.skin, 4));
    return g;
  }

  /** The geometry of a figure. parts: [start, count] of the three lists of corners in one index. */
  function bodyOf(figure, size) {
    const a = figure.mesh.arrays(), scale = figure.recipe.height * size, lists = [a.index, ...CELLS.map(c => coarser(a, c))];
    polish(a, shades);                                                     // after coarser(), which tells surfaces apart by their colour
    const g = attributes(a);
    const index = new Uint16Array(lists.reduce((n, l) => n + l.length, 0)), parts = [];
    let at = 0;
    for (const l of lists) { index.set(l, at); parts.push([at, l.length]); at += l.length; }
    g.setIndex(new THREE.BufferAttribute(index, 1));
    g.setDrawRange(0, a.index.length);
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.95 * scale, 0), 1.45 * scale);   // roomy enough for every pose
    g.boundingBox = new THREE.Box3().setFromCenterAndSize(new THREE.Vector3(0, 0.95 * scale, 0), new THREE.Vector3(1.6 * scale, 2.1 * scale, 1.6 * scale));
    figure.mesh = null;                                                    // the arrays live on in the geometry
    return { figure, geometry: g, parts };
  }

  /** One geometry for everybody who asks for the same thing; it goes when the last one has let go of it. */
  function share(store, key, make) {
    let e = store.get(key);
    if (!e) {
      e = make();
      e.key = key; e.store = store; e.refs = 0;
      store.set(key, e);
    }
    e.refs++;
    return e;
  }
  function drop(e) {
    if (!e || --e.refs > 0) return;
    if (e.store.get(e.key) === e) e.store.delete(e.key);
    e.geometry.dispose();
  }
  const shapeOf = (r, size) => share(shapes, `${size}|${JSON.stringify(r)}`, () => bodyOf(sculpt(r), size));
  const thingOf = worn => share(things, JSON.stringify(worn.held), () => {
    const made = sculptHeld(worn);
    if (!made) return { geometry: null, refs: 0 };
    const a = made.arrays();
    polish(a, shades);
    const geometry = attributes(a);
    geometry.setIndex(new THREE.BufferAttribute(a.index, 1));
    geometry.computeBoundingBox();
    geometry.computeBoundingSphere();
    return { geometry };
  });

  // ── the queue ───────────────────────────────────────────────────────────
  /** Runs once per frame after everybody has moved and before the picture is drawn. */
  function work() {
    if (!waiting.size) return;
    const line = [], start = performance.now(), budget = app.store?.get?.('mode') === 'travel' ? TRAVEL_MS : SCULPT_MS;
    frustum();
    for (const w of waiting) if (inWorld(w.object)) { w.far = w.object.getWorldPosition(centre).distanceTo(eye) + (w.object.visible ? 0 : 1000); line.push(w); }
    if (!line.length) return;
    line.sort((a, b) => a.far - b.far);
    // The shadows are drawn every second or third picture. With a whole crowd to make, the pictures that draw them are left to themselves.
    const shadowsNow = shadowAt >= 0 && shadowAt < workedAt && workedAt - shadowAt < 0.2 && line.length > FEW && !waitedOnce && budget === SCULPT_MS;
    workedAt = engine.time;
    waitedOnce = shadowsNow;
    let bare = 0, i = 0;
    for (const w of line) if (w.bare) bare++;
    if (bare <= FEW && !shadowsNow) {                                        // in a rush everybody first gets a simple body
      // The next one is only begun when it will probably fit as well.
      do { const t = performance.now(); line[i++].finish(); usual += (performance.now() - t - usual) * 0.15; } while (i < line.length && performance.now() - start + (budget === SCULPT_MS ? usual : 0) < budget);
    }
    const second = performance.now();
    for (; i < line.length && bare && performance.now() - second < STANDIN_MS; i++) line[i].cover();
  }
  if (lazy) engine.onUpdate(work, ORDER.LATE);

  function create(input, opts = {}) {
    // Who has not chosen a look yet gets one from the name, the same on every screen, so strangers are not all twins.
    // Clothes put on before the first visit to the mirror come as { from: name, worn }.
    const look = recipe => {
      const name = recipe?.kind || recipe?.mannequin ? null : recipe?.from ?? opts.name;
      return recipes.normalizeRecipe(name ? { ...randomRecipe(name), worn: recipe?.worn } : recipe);
    };
    const object = new THREE.Group(), size = Number.isFinite(opts.scale) && opts.scale > 0 ? opts.scale : 1, anchors = {}, held = [null, null], carried = { mesh: null, key: '', entry: null };
    object.name = opts.name ? `avatar ${opts.name}` : 'avatar';
    let next = look(input), shape = null, scale = next.height * size, height = 1.83 * scale;
    let waited = 0, first = true, told = false, gone = false, level = 0, there = true, shade = true, small = true;
    const animator = new Animator(skeleton(), { clock, beat }), { surface, depth } = makeMaterials(THREE, engine.uniforms, animator.rig.palette);
    const mesh = new THREE.Mesh(new THREE.BufferGeometry(), surface), motion = { mode: 'walk', speed: 0, vy: 0, flags: 1, yaw: 0, pitch: 0 };
    mesh.customDepthMaterial = depth;
    mesh.matrixAutoUpdate = false;                                         // the bones place it
    mesh.castShadow = true;
    mesh.visible = false;                                                  // until there is something to see
    // Several figures may share the geometry, so each says which of its lists it wants just before it is drawn. Shadows are soft: they never need all of it.
    const use = n => { const [start, count] = shape.parts[n]; shape.geometry.setDrawRange(start, count); };
    mesh.onBeforeRender = (renderer, scene) => use(scene === engine.scene ? level : 0);
    mesh.onAfterRender = () => use(0);
    mesh.onBeforeShadow = () => { shadowAt = engine.time; use(Math.max(level, 1)); };
    mesh.onAfterShadow = () => use(0);
    object.add(mesh);
    engine.lit?.(mesh);

    // ── the shape ──
    const outside = () => !inWorld(object);                                // in a panel, a picture or nowhere yet: there it must be right at once
    function wear(entry) {
      const old = shape, { figure } = entry;
      if (!old) mesh.geometry.dispose();
      shape = entry;
      scale = figure.recipe.height * size;
      height = figure.height * size;
      mesh.geometry = entry.geometry;
      mesh.visible = true;
      drop(old);
      animator.skeleton(figure.pivots, figure.flare);
      surface.uniforms.uBones.value = depth.uniforms.uBones.value = animator.rig.palette;
      if (figure.face) setFace(surface, figure.face);
      first = true;
      move(0);
    }
    const job = {
      object, far: 0,
      get bare() { return !shape; },
      /** Makes the figure that was asked for last. However many changes came before, it is made once. */
      finish() {
        waiting.delete(job);
        const r = next;
        next = null;
        try { wear(shapeOf(r, size)); } catch (err) {
          if (!lazy) throw err;
          app.log?.error?.('A figure could not be made.', err);
          if (!shape) wear(share(shapes, `~${size}|${JSON.stringify(r)}`, () => bodyOf(standIn(r), size)));
        }
        showCarried(r.worn);
      },
      /** Somebody else is first: something simple in the same colours, unless a figure is there already. */
      cover() {
        if (shape) return;
        wear(share(shapes, `~${size}|${JSON.stringify(next)}`, () => bodyOf(standIn(next), size)));
      },
    };
    const settle = () => { if (next && !gone && outside()) job.finish(); };
    const raise = object.updateMatrixWorld;
    object.updateMatrixWorld = function (force) { settle(); raise.call(this, force); };          // the last moment before a picture is taken of it

    /** The thing in the right hand belongs to the look. It steps aside while somebody uses hold() for that hand. */
    function showCarried(worn) {
      if (worn) {
        const key = worn.held ? JSON.stringify(worn.held) : '';
        if (key !== carried.key) {
          clearCarried();
          carried.key = key;
          carried.entry = key ? thingOf(worn) : null;
          if (carried.entry?.geometry) {
            carried.mesh = new THREE.Mesh(carried.entry.geometry, makeMaterials(THREE, engine.uniforms, STILL).surface);
            carried.mesh.name = worn.held.id;
            engine.lit?.(carried.mesh);
            handle.anchor('handR').add(carried.mesh);
          }
        }
      }
      if (carried.mesh) { carried.mesh.visible = !held[0] && there && small; carried.mesh.castShadow = shade && level === 0; }
      animator.wantGrip[0] = !!held[0] || !!carried.mesh;
    }
    function clearCarried() {
      const { mesh: old, entry } = carried;
      carried.mesh = carried.entry = null;
      carried.key = '';
      if (old) { old.removeFromParent(); old.material.dispose(); }
      if (entry?.geometry) drop(entry);
    }

    // ── distance ──
    /** Seconds this figure may wait until its next update. Also decides how much of it is worth drawing. */
    function patience() {
      if (outside()) { if (level || !shade || !small) grade(0); return 0; }                    // previews in panels always move and are always complete
      const planes = frustum();
      object.getWorldPosition(centre);
      const d = centre.distanceTo(eye);
      grade(d);
      ball.center.copy(centre); ball.center.y += height / 2; ball.radius = height * 1.4;
      if (d > 6 && !planes.intersectsSphere(ball)) return UNSEEN[d < NEAR ? 0 : 1];
      for (const [far, wait] of PACE) if (d < far) return wait;
      return 0;
    }
    function grade(d) {
      let to = d < FROM[0] ? 0 : d < FROM[1] ? 1 : 2;
      if (to < level && d > FROM[level - 1] - BACK) to = level;
      const near = d < SHADE[0] - (shade ? 0 : BACK), hand = d < HELD_SEEN - (small ? 0 : BACK);
      if (to === level && near === shade && hand === small) return;
      level = to; shade = near; small = hand;
      mesh.castShadow = there && shade;
      showCarried();
    }

    function placeAnchor(name) {
      const [bone, x, y, z, hand] = ANCHORS[name], o = anchors[name], r = animator.rig.rot, i = bone * 9;
      carry(animator.rig, bone, hand ? x * animator.s.shoulder : x, y, z, spot);
      const a = r[i], b = r[i + 1], c = r[i + 2], d = r[i + 3], e = r[i + 4], f = r[i + 5], g = r[i + 6], h = r[i + 7], k = r[i + 8];
      if (hand) o.matrix.set(a, -c, b, spot[0], d, -f, e, spot[1], g, -k, h, spot[2], 0, 0, 0, 1);
      else o.matrix.set(a, b, c, spot[0], d, e, f, spot[1], g, h, k, spot[2], 0, 0, 0, 1);
      o.matrixWorldNeedsUpdate = true;
    }

    /** One step of the body, dt seconds long. */
    function move(dt) {
      animator.update(dt, motion, object.position.x, object.position.z, scale);
      waited = 0;
      first = false;
      for (const name in anchors) placeAnchor(name);
      const f = animator.face, u = surface.uniforms;
      u.uFaceB.value.set(f.shut, f.open, f.gazeX, f.gazeY);
      u.uFaceC.value.x = f.brow; u.uFaceC.value.y = f.smile;
      surface.uniformsNeedUpdate = depth.uniformsNeedUpdate = true;
    }

    const handle = {
      object,
      get height() { settle(); return height; },
      /** The mesh of the thing in the right hand that belongs to the look, or null while there is none or something else is held. */
      get carried() { return held[0] ? null : carried.mesh; },

      motion(m) {
        if (!told) { told = true; animator.fresh = first = true; }          // the first report is where it stands, not a movement
        motion.mode = m.mode; motion.speed = m.speed; motion.vy = m.vy; motion.flags = m.flags; motion.yaw = m.yaw; motion.pitch = m.pitch;
      },

      update(dt) {
        settle();
        waited += dt;
        if (!shape || (!first && (!object.visible || waited < patience()))) return;
        move(waited);
      },

      play(emote, options) { animator.play(emote, options); },
      stop() { animator.stop(); },

      anchor(name) {
        if (!ANCHORS[name]) throw new Error(`An avatar has no anchor "${name}". Choose head, chest, back, handR or handL.`);
        settle();
        if (!anchors[name]) {
          const o = anchors[name] = new THREE.Object3D();
          o.name = `anchor ${name}`;
          o.matrixAutoUpdate = false;
          object.add(o);
          if (!first) placeAnchor(name);
        }
        return anchors[name];
      },

      hold(thing, hand = 'R') {
        const i = hand === 'L' ? 1 : 0;
        if (held[i] && held[i] !== thing && held[i].parent === anchors[i ? 'handL' : 'handR']) held[i].removeFromParent();
        held[i] = thing ?? null;
        animator.wantGrip[i] = !!thing;
        if (thing) handle.anchor(i ? 'handL' : 'handR').add(thing);
        if (!i) showCarried();
      },

      /** How much of the body is there: 0 nobody, 1 everything. The edge glows in the colour. */
      appear(k, color = '#ffd27a') {
        tint.set(color);
        const on = k < 1 ? 1 : 0;
        surface.uniforms.uAppear.value.set(tint.r * on, tint.g * on, tint.b * on, Math.max(0, Math.min(1, k)));
        surface.uniformsNeedUpdate = true;
        there = k >= 1;
        mesh.castShadow = k > 0.5 && shade;
        if (carried.mesh) carried.mesh.visible = there && small && !held[0];
      },

      /** Changes the look. In the world the new figure comes with one of the next pictures, until then the old one stays. */
      recipe(input) {
        if (gone) return;                                                  // it would wait in the queue for ever
        next = look(input);
        if (lazy) waiting.add(job); else job.finish();
      },

      visible(on) { object.visible = !!on; },

      dispose() {
        handle.hold(null, 'R'); handle.hold(null, 'L');                    // held things belong to whoever made them
        object.removeFromParent();
        if (gone) { if (shape?.refs === 0) shape.geometry.dispose(); } else drop(shape);       // whoever shows a figure for a moment longer throws it away twice
        gone = true;
        waiting.delete(job);
        clearCarried();
        if (!shape) mesh.geometry.dispose();
        surface.dispose(); depth.dispose();
      },
    };
    if (lazy) waiting.add(job); else job.finish();
    return handle;
  }

  return {
    create(recipe, opts) {
      if (provider) {
        try { const made = provider.create(recipe, opts ?? {}); if (made) return made; } catch (err) { app.log?.error?.('The avatar provider failed, the built-in figure stands in.', err); }
      }
      return create(recipe, opts ?? {});
    },
    /** Replaces how figures are made from now on. A provider that returns nothing leaves that one to the kernel. */
    provider(p) { provider = p ?? null; },
    random: seed => randomRecipe(seed),

    // ── for modules that dress people ──
    /** Registers a wearable piece under the id of its item, see avatars-pieces.js. Register before the first figure is made. */
    piece(id, def) { shapes.clear(); things.clear(); return definePiece(id, def); }, pieceOf, pieceIds,           // what was shared before may look different now
    fits: (recipe, id) => { const p = pieceOf(id); return !!p && fits(recipe?.kind ?? 'human', p); },
    /** A finish: tone { rough, metal, glow }, any of them. shade: also draws its shine into the colours, see polish(); such a finish needs a rough and metal nobody else has. */
    finish(id, { shade = null, ...tone }) {
      shapes.clear(); things.clear();
      defineFinish(id, tone);
      if (shade) shades.set(mark(Math.floor(tone.rough * 255), Math.floor(tone.metal * 255)), { wave: shade.wave ?? 0, stops: shade.stops.map(([place, hex, amount]) => [place, ...rgb(hex), amount]) });
    },
    /** Registers a move for play(), see defineEmote in avatars-emotes.js. pose: the tools to write it with. */
    emote: defineEmote, emotes: EMOTES, emoteOf, pose: POSE_KIT,
    /** Every choice of a plain recipe, colours included, and the function that makes any value a complete recipe. */
    parts: recipes.PARTS, colors: { skin: recipes.SKINS, dreamSkin: recipes.DREAM_SKINS, hair: recipes.HAIR_COLORS, dreamHair: recipes.DREAM_HAIR, eyes: recipes.EYE_COLORS },
    heights: recipes.HEIGHT, normalize: recipes.normalizeRecipe,
  };
}
