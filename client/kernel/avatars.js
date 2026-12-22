// app.avatars: figures made from recipes. One mesh, one draw call and one more for its shadow; bones, cloth and face are computed here
// and sent as a few numbers. The owner of a figure places object.position and object.rotation.y (the look yaw) and calls motion() and update().
import { sculpt } from './avatars-figure.js';
import { randomRecipe } from './avatars-recipe.js';
import { Animator } from './avatars-motion.js';
import { makeMaterials, setFace } from './avatars-shader.js';
import { B, carry } from './avatars-rig.js';

// Where things attach, in the bind pose: bone, point, and whether the frame is that of a hand: +Y up and -Z ahead when the forearm is level.
const ANCHORS = {
  head: [B.head, 0, 1.795, 0, false], chest: [B.chest, 0, 1.13, -0.14, false], back: [B.chest, 0, 1.13, 0.14, false],
  handR: [B.handR, 1, 0.715, 0, true], handL: [B.handL, -1, 0.715, 0, true],
};
// Far figures move in fewer steps: [distance in metres, seconds between two updates].
const PACE = [[24, 0], [48, 0.03], [90, 0.062], [Infinity, 0.125]];
const UNSEEN = [0.05, 0.25], NEAR = 30;                                     // outside the picture; near ones may still throw a shadow into it

export function createAvatars(app) {
  const { engine } = app, { THREE } = engine, eye = new THREE.Vector3(), centre = new THREE.Vector3(), view = new THREE.Frustum(), viewMatrix = new THREE.Matrix4();
  const ball = new THREE.Sphere(), spot = [0, 0, 0];
  let provider = null, seenAt = -1;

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

  /** Seconds this figure may wait until its next update. */
  function patience(object, height) {
    if (!inWorld(object)) return 0;                                        // previews in panels always move
    const planes = frustum();
    object.getWorldPosition(centre);
    ball.center.copy(centre); ball.center.y += height / 2; ball.radius = height * 1.4;
    const d = centre.distanceTo(eye);
    if (d > 6 && !planes.intersectsSphere(ball)) return UNSEEN[d < NEAR ? 0 : 1];
    for (const [far, wait] of PACE) if (d < far) return wait;
    return 0;
  }

  function create(input, opts = {}) {
    // Who has not chosen a look yet gets one from the name, the same on every screen, so strangers are not all twins.
    const look = recipe => recipe ?? (opts.name ? randomRecipe(opts.name) : null);
    const object = new THREE.Group(), size = Number.isFinite(opts.scale) && opts.scale > 0 ? opts.scale : 1, anchors = {}, held = [null, null];
    object.name = opts.name ? `avatar ${opts.name}` : 'avatar';
    let figure = sculpt(look(input)), scale = figure.recipe.height * size, waited = 0, first = true, told = false;
    const animator = new Animator(figure.pivots, { clock, beat, flare: figure.flare }), { surface, depth } = makeMaterials(THREE, engine.uniforms, animator.rig.palette);
    const mesh = new THREE.Mesh(makeGeometry(figure.mesh), surface), motion = { mode: 'walk', speed: 0, vy: 0, flags: 1, yaw: 0, pitch: 0 };
    mesh.customDepthMaterial = depth;
    mesh.matrixAutoUpdate = false;                                         // the bones place it
    mesh.castShadow = true;
    object.add(mesh);
    setFace(surface, figure.face);
    engine.lit?.(mesh);

    function makeGeometry(sculpture) {
      const a = sculpture.arrays(), g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(a.position, 3));
      g.setAttribute('normal', new THREE.BufferAttribute(a.normal, 4, true));
      g.setAttribute('aColor', new THREE.BufferAttribute(a.color, 4, true));
      g.setAttribute('aMat', new THREE.BufferAttribute(a.mat, 4, true));
      g.setAttribute('aSkin', new THREE.BufferAttribute(a.skin, 4));
      g.setIndex(new THREE.BufferAttribute(a.index, 1));
      g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.95 * scale, 0), 1.45 * scale);   // roomy enough for every pose
      g.boundingBox = new THREE.Box3().setFromCenterAndSize(new THREE.Vector3(0, 0.95 * scale, 0), new THREE.Vector3(1.6 * scale, 2.1 * scale, 1.6 * scale));
      return g;
    }

    function placeAnchor(name) {
      const [bone, x, y, z, hand] = ANCHORS[name], o = anchors[name], r = animator.rig.rot, i = bone * 9;
      carry(animator.rig, bone, hand ? x * animator.s.shoulder : x, y, z, spot);
      const a = r[i], b = r[i + 1], c = r[i + 2], d = r[i + 3], e = r[i + 4], f = r[i + 5], g = r[i + 6], h = r[i + 7], k = r[i + 8];
      if (hand) o.matrix.set(a, -c, b, spot[0], d, -f, e, spot[1], g, -k, h, spot[2], 0, 0, 0, 1);
      else o.matrix.set(a, b, c, spot[0], d, e, f, spot[1], g, h, k, spot[2], 0, 0, 0, 1);
      o.matrixWorldNeedsUpdate = true;
    }

    const handle = {
      object, height: figure.height * size,

      motion(m) {
        if (!told) { told = true; animator.fresh = first = true; }          // the first report is where it stands, not a movement
        motion.mode = m.mode; motion.speed = m.speed; motion.vy = m.vy; motion.flags = m.flags; motion.yaw = m.yaw; motion.pitch = m.pitch;
      },

      update(dt) {
        waited += dt;
        if (!first && (!object.visible || waited < patience(object, handle.height))) return;
        animator.update(waited, motion, object.position.x, object.position.z, scale);
        waited = 0;
        first = false;
        for (const name in anchors) placeAnchor(name);
        const f = animator.face, u = surface.uniforms;
        u.uFaceB.value.set(f.shut, f.open, f.gazeX, f.gazeY);
        u.uFaceC.value.x = f.brow; u.uFaceC.value.y = f.smile;
        surface.uniformsNeedUpdate = depth.uniformsNeedUpdate = true;
      },

      play(emote, options) { animator.play(emote, options); },
      stop() { animator.stop(); },

      anchor(name) {
        if (!ANCHORS[name]) throw new Error(`An avatar has no anchor "${name}". Choose head, chest, back, handR or handL.`);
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
      },

      recipe(next) {
        const old = mesh.geometry;
        figure = sculpt(look(next));
        scale = figure.recipe.height * size;
        handle.height = figure.height * size;
        mesh.geometry = makeGeometry(figure.mesh);
        old.dispose();
        animator.skeleton(figure.pivots, figure.flare);
        surface.uniforms.uBones.value = depth.uniforms.uBones.value = animator.rig.palette;
        setFace(surface, figure.face);
        first = true;
        handle.update(0);
      },

      visible(on) { object.visible = !!on; },

      dispose() {
        handle.hold(null, 'R'); handle.hold(null, 'L');                    // held things belong to whoever made them
        object.removeFromParent();
        mesh.geometry.dispose(); surface.dispose(); depth.dispose();
      },
    };
    handle.update(0);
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
  };
}
