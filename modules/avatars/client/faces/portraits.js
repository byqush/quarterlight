// Pictures of people and of clothes, drawn once and then kept. Other squads show them as ordinary <img>.
//   portrait(look, size, { name })     head and shoulders. look may be null: then the name decides, as it does in the world
//   picture(itemId, size, { c, f })    one wearable on a shop figure, or one thing to carry on its own, in its own or in given colours
//
// The figure is measured before the camera is placed: heads always have the same size, and only a hat that would not fit moves the camera.
// A picture is a data: address, not a blob: whoever keeps one may show it for ever, also after it has left the cache.

const KEEP = 320;                                    // finished pictures kept, about 20 kB each
const FRAMES = 240, TRIES = 3;                       // frames to wait for a drawing, and drawings to try when the graphics card was lost
const OPEN = 2;                                      // drawings under way at the same moment
const SAME_MOMENT = 60;                              // ms: what is asked for within this time belongs to one panel
const FOV = 22, T = Math.tan(FOV * Math.PI / 360);
const TURN = 0.36, HEAD = 0.85, MIDDLE = 1.56, CHIN = 1.27;     // portraits: turn of the body, metres seen from top to bottom, height of the centre, lowest point that must be seen
const SHOP = '#6e6984';                              // the shop figure

// How each place on the body is shown: turn of the figure, how far the camera is raised (radians), metres that are seen at least, air around the piece.
const SHOTS = {
  hat: { turn: 0.5, lift: 0.1, least: 0.56, air: 0.13 }, face: { turn: 0.42, lift: 0.02, least: 0.44, air: 0.16 }, neck: { turn: 0.3, lift: 0.12, least: 0.5, air: 0.12 },
  top: { turn: 0.38, lift: 0.08, least: 0.7, air: 0.12 }, outer: { turn: 0.42, lift: 0.06, least: 0.9, air: 0.12 }, hands: { turn: 0.5, lift: 0.22, least: 0.42, air: 0.12 },
  bottom: { turn: 0.42, lift: 0.05, least: 0.8, air: 0.12 }, shoes: { turn: 0.85, lift: 0.3, least: 0.42, air: 0.12 }, back: { turn: Math.PI - 0.55, lift: 0.1, least: 0.7, air: 0.12 },
};

// Pieces that are not seen best the way their place on the body is. above: only what lies higher counts, in metres.
const SPECIAL = {
  'avatars:repair-bomber': { turn: Math.PI - 0.5 },                          // the cog is on its back
  'avatars:here-sign': { above: 1.45, turn: 0.4, lift: 0 },                  // the sign, not the long pole
};

// ── the camera ────────────────────────────────────────────────────────────
/**
 * What a camera must see. For points seen along one direction this finds how far away it has to stand, exactly and without trying:
 * right, left, up and down are the distances at which the outermost point on that side touches the edge of a picture centred on the axis.
 */
export function reachOf(points, lift, t) {
  const c = Math.cos(lift), s = Math.sin(lift), out = { right: -Infinity, left: -Infinity, up: -Infinity, down: -Infinity };
  for (let i = 0; i < points.length; i += 3) {
    const x = points[i], u = points[i + 1] * c - points[i + 2] * s, f = points[i + 1] * s + points[i + 2] * c;
    out.right = Math.max(out.right, x / t + f); out.left = Math.max(out.left, f - x / t);
    out.up = Math.max(out.up, u / t + f); out.down = Math.max(out.down, f - u / t);
  }
  return out;
}

/** The closest place from which everything can be seen: { far, x, y }, x and y measured across the picture. */
export function fitAll(points, lift, { least = 0, air = 0 } = {}) {
  const t = T * (1 - air), r = reachOf(points, lift, t);
  return { far: Math.max((r.right + r.left) / 2, (r.up + r.down) / 2, least / 2 / T), x: t * (r.right - r.left) / 2, y: t * (r.up - r.down) / 2 };
}

/**
 * Head and shoulders of a body that is `size` times as large as usual. points: everything that belongs to the head.
 * The usual picture is always the same; a tall hat first moves it up as far as the chin allows, and only then away.
 */
export function fitHead(points, size, air = 0.05) {
  const t = T * (1 - air), r = reachOf(points, 0, t), usual = HEAD * size / 2 / T, chin = CHIN * size, low = -chin / T;
  const far = Math.max(usual, r.right, r.left, (r.up + low) / 2);
  return { far, x: 0, y: Math.min(Math.max(MIDDLE * size, t * (r.up - far)), Math.max(T * (far - low), t * (r.up - far))) };
}

// ── the shelf ─────────────────────────────────────────────────────────────
/** Finished and unfinished pictures by what they show. The ones nobody asked for lately go first; what is still being drawn always stays. */
export class Shelf {
  constructor(most) { this.most = most; this.all = new Map(); }
  get(key) {
    const e = this.all.get(key);
    if (!e) return null;
    this.all.delete(key);
    this.all.set(key, e);
    return e.promise;
  }
  put(key, promise) {
    const e = { promise, done: false };
    this.all.set(key, e);
    promise.then(() => { e.done = true; this.tidy(); }, () => { if (this.all.get(key) === e) this.all.delete(key); });
    return promise;
  }
  tidy() {
    let over = this.all.size - this.most;
    for (const [key, e] of this.all) {
      if (over <= 0) return;
      if (e.done) { this.all.delete(key); over--; }
    }
  }
}

/** The next one to draw: the panel that was opened last comes first, and within it the order in which it asked. */
export function takeNext(jobs) {
  let best = 0;
  for (let i = 1; i < jobs.length; i++) if (jobs[i].group > jobs[best].group) best = i;
  return jobs.splice(best, 1)[0];
}

const frame = () => new Promise(done => { requestAnimationFrame(done); });
const asAddress = blob => new Promise((done, failed) => {
  const reader = new FileReader();
  reader.onload = () => done(reader.result);
  reader.onerror = () => failed(new Error('No picture could be drawn.'));
  reader.readAsDataURL(blob);
});

export function createPortraits(app, { keep = KEEP } = {}) {
  const { avatars, engine } = app, { THREE } = engine, { B, SMILE, BROW, set, add, arm } = avatars.pose;
  const shelf = new Shelf(keep), jobs = [], shots = new Map(), STAND = { mode: 'walk', speed: 0, vy: 0, flags: 1, yaw: 0, pitch: 0 };
  let group = 0, groupUntil = 0, open = 0, pumping = false;

  // Two ways of standing still that nobody can choose. The body is turned a little, the head comes back towards the camera and smiles.
  avatars.emote('avatars:~sitter', { ms: 60000, loop: true, run(p) { set(p, B.chest, 0.02); add(p, B.head, 0.02, -TURN * 0.52, 0.035); p[SMILE] = 1; p[BROW] = 0.3; } });
  for (const [id, side] of [['right', 1], ['left', -1]]) avatars.emote(`avatars:~${id}`, { ms: 60000, loop: true, run(p) { arm(p, side, 0.75, 0.1, 1.1, 0.5); arm(p, -side, -0.5, 0.05, 0.1, 0); } });

  // ── drawing ───────────────────────────────────────────────────────────
  /** One picture through the preview renderer of the engine. make(scene, camera) returns what must be thrown away afterwards. */
  async function draw({ px, make, finish }) {
    const canvas = document.createElement('canvas'), gl = engine.renderer.getContext(), side = px / Math.min(devicePixelRatio || 1, 2);
    let drawn = 0, clear = null, view = null;
    try {
      view = engine.preview({ width: side, height: side, canvas, build(scene, camera) { clear = make(scene, camera); return () => { drawn++; }; } });
      for (let waited = 0; !drawn;) {
        await frame();                               // stands still while the tab is hidden, and goes on when it is seen again
        if (!gl.isContextLost() && ++waited > FRAMES) throw new Error('No picture could be drawn.');
      }
      view.stop();
      if (gl.isContextLost()) return null;           // it may have been lost while drawing: once more when it is back
      const blob = await new Promise(done => { finish(canvas, px).toBlob(done, 'image/webp', 0.93); });
      if (!blob) throw new Error('No picture could be drawn.');
      return await asAddress(blob);
    } finally { view?.stop(); clear?.(); }
  }

  /** A soft light around the edge, so that dark hair and dark cloth stand out from a dark panel. */
  function ringed(canvas, px, fade = 0) {
    const out = document.createElement('canvas'), g = out.getContext('2d');
    out.width = out.height = px;
    g.imageSmoothingQuality = 'high';
    g.shadowColor = 'rgba(188, 178, 236, 0.62)';
    g.shadowBlur = px * 0.035;
    g.drawImage(canvas, 0, 0, px, px);
    g.shadowColor = 'transparent';
    g.drawImage(canvas, 0, 0, px, px);
    if (fade) {                                      // a shop figure that goes on outside of the picture ends softly
      g.globalCompositeOperation = 'destination-in';
      for (const [x, y] of [[px, 0], [0, px]]) {
        const ramp = g.createLinearGradient(0, 0, x, y);
        for (const [at, a] of [[0, 0], [fade, 1], [1 - fade, 1], [1, 0]]) ramp.addColorStop(at, `rgba(0, 0, 0, ${a})`);
        g.fillStyle = ramp;
        g.fillRect(0, 0, px, px);
      }
    }
    return out;
  }

  async function run(job) {
    open++;
    try {
      const url = await draw(job);
      if (url) job.done(url);
      else if (++job.tries < TRIES) { jobs.unshift(job); pump(); }
      else job.failed(new Error('No picture could be drawn.'));
    } catch (err) { job.failed(err); } finally { open--; }
  }

  /** At most one new figure is made per frame, so that a full panel never makes the world stutter. */
  async function pump() {
    if (pumping) return;
    pumping = true;
    while (jobs.length) {
      await frame();
      if (open < OPEN && jobs.length) run(takeNext(jobs));
    }
    pumping = false;
  }

  function ask(key, px, make, finish) {
    const known = shelf.get(key);
    if (known) return known;
    const now = performance.now();
    if (now > groupUntil) { group++; groupUntil = now + SAME_MOMENT; }
    const promise = new Promise((done, failed) => { jobs.push({ px, make, finish, group, tries: 0, done, failed }); });
    pump();
    return shelf.put(key, promise);
  }

  // ── measuring ─────────────────────────────────────────────────────────
  const meshOf = object => object.children.find(o => o.geometry?.attributes.aSkin) ?? null;

  /**
   * Where the points of a figure are in its present pose, seen with the given turn. want(bone, height, colours, index) picks them.
   * A figure of another maker has no bones to ask: then its box stands for it.
   */
  function pointsOf(object, turn, want) {
    const mesh = meshOf(object), c = Math.cos(turn), s = Math.sin(turn), out = [];
    const add_ = (x, y, z) => { out.push(x * c + z * s, y, z * c - x * s); };
    if (!mesh?.material.uniforms?.uBones) {
      const box = new THREE.Box3().setFromObject(object);
      if (!box.isEmpty()) for (const x of [box.min.x, box.max.x]) for (const y of [box.min.y, box.max.y]) for (const z of [box.min.z, box.max.z]) add_(x, y, z);
      return out;
    }
    const m = mesh.material.uniforms.uBones.value, { position: { array: p }, aSkin: { array: k }, aColor: { array: tone } } = mesh.geometry.attributes;
    for (let i = 0; i * 3 < p.length; i++) {
      const x = p[i * 3], y = p[i * 3 + 1], z = p[i * 3 + 2], w = k[i * 4 + 2] / 255, a = k[i * 4], b = k[i * 4 + 1];
      if (!want(w > 0.5 ? b : a, y, tone, i * 4)) continue;
      const at = row => (m[a * 12 + row] * x + m[a * 12 + row + 1] * y + m[a * 12 + row + 2] * z + m[a * 12 + row + 3]) * (1 - w)
        + (m[b * 12 + row] * x + m[b * 12 + row + 1] * y + m[b * 12 + row + 2] * z + m[b * 12 + row + 3]) * w;
      add_(at(0), at(4), at(8));
    }
    return out;
  }

  /** Bones carry the size of the body: the length of one of their axes. */
  function sizeOf(object) {
    const m = meshOf(object)?.material.uniforms?.uBones?.value;
    return m ? Math.hypot(m[0], m[4], m[8]) || 1 : 1;
  }

  function pose(look, name, emote) {
    const a = avatars.create(look, { name });
    a.motion(STAND);
    a.play(emote);
    for (let i = 0; i < 3; i++) a.update(0.25);      // long enough to stand and smile, too short for the first blink
    return a;
  }

  function shine(object, amount) {
    object.traverse(o => { if (o.material?.uniforms?.uRim) o.material.uniforms.uRim.value = amount; });
  }

  function aim(camera, { far, x, y }, lift = 0) {
    const c = Math.cos(lift), s = Math.sin(lift);
    camera.fov = FOV;
    camera.position.set(x, y * c + far * s, far * c - y * s);
    camera.rotation.set(-lift, 0, 0);
  }

  // ── what others call ──────────────────────────────────────────────────
  const pixels = size => Math.max(32, Math.min(512, Math.round(size) || 128));

  function portrait(look, size = 128, opts = null) {
    const px = pixels(size), from = look?.kind || look?.mannequin ? '' : String(look?.from ?? opts?.name ?? '');
    // The same look may arrive with its fields in another order or half empty, so the key is made from its complete form.
    const whole = avatars.normalize(from ? { worn: look?.worn } : look), key = `p${px}|${from}|${JSON.stringify(from ? whole.worn : whole)}`;
    return ask(key, px, (scene, camera) => {
      const a = pose(look, from || undefined, 'avatars:~sitter');
      try {
        const turn = Math.PI + TURN, size_ = sizeOf(a.object);
        const points = pointsOf(a.object, turn, (bone, y) => (bone === B.head || bone === B.hair) && y > 1.34);
        a.object.rotation.y = turn;
        shine(a.object, 0.75);
        scene.add(a.object);
        aim(camera, fitHead(points, size_));
      } catch (err) { a.dispose(); throw err; }
      return () => a.dispose();
    }, (canvas, side) => ringed(canvas, side));
  }

  const doll = (piece, itemId, c, f, skin, move) => pose({ mannequin: true, skin, worn: { [piece.slot]: { id: itemId, c, f } } }, undefined, move);

  /**
   * Which part of the shop figure to look at, found once per item: the figure is made in magenta, and whatever is not magenta is the piece.
   * Of a pair of gloves one hand is shown, the right one unless there is nothing on it.
   */
  function shotOf(piece, itemId) {
    let shot = shots.get(itemId);
    if (shot) return shot;
    const how = { ...(SHOTS[piece.slot] ?? SHOTS.top), ...SPECIAL[itemId] }, low = how.above ?? -1, hands = [['avatars:~right', 1, [B.handR, B.foreR, B.armR]], ['avatars:~left', -1, [B.handL, B.foreL, B.armL]]];
    for (const [move, side, bones] of piece.slot === 'hands' ? hands : [['', 1, null]]) {
      const turn = Math.PI + how.turn * side, a = doll(piece, itemId, ['#00ff00', '#00ff00', '#00ff00'], null, '#ff00ff', move);
      try {
        const points = pointsOf(a.object, turn, (bone, y, tone, i) => y > low && tone[i + 1] > 0.3 * Math.min(tone[i], tone[i + 2]) && (!bones || bones.includes(bone)));
        shot = { move, turn, lift: how.lift, ...fitAll(points.length ? points : pointsOf(a.object, turn, () => true), how.lift, how) };
        if (points.length) break;
      } finally { a.dispose(); }
    }
    shots.set(itemId, shot);
    return shot;
  }

  function wornShot(piece, itemId, c, f) {
    return (scene, camera) => {
      const shot = shotOf(piece, itemId), a = doll(piece, itemId, c, f, SHOP, shot.move);
      a.object.rotation.y = shot.turn;
      shine(a.object, 0.6);
      scene.add(a.object);
      aim(camera, shot, shot.lift);
      return () => a.dispose();
    };
  }

  /** Something to carry is shown without a hand, as large as it can be. Long things lie across the picture. */
  function heldShot(itemId, c, f) {
    return (scene, camera) => {
      const a = avatars.create({ mannequin: true, worn: { held: { id: itemId, c, f } } }), thing = a.anchor('handR').children[0], box = new THREE.Box3(), size = new THREE.Vector3();
      try {
        if (!thing) throw new Error('There is no picture of that.');
        const turned = new THREE.Group(), stand = new THREE.Group();
        turned.rotation.y = 2.25;
        turned.add(thing);
        stand.add(turned);
        thing.visible = true;
        box.setFromObject(stand).getSize(size);
        if (size.y > size.x * 1.9) stand.rotation.z = -0.62; else if (size.x > size.y * 1.9) stand.rotation.z = 0.5;
        stand.updateMatrixWorld(true);
        const { array } = thing.geometry.attributes.position, points = [], v = new THREE.Vector3();
        for (let i = 0; i < array.length; i += 3) { v.set(array[i], array[i + 1], array[i + 2]).applyMatrix4(thing.matrixWorld); points.push(v.x, v.y, v.z); }
        shine(stand, 0.6);
        scene.add(stand);
        aim(camera, fitAll(points, 0.16, { least: 0.1, air: 0.1 }), 0.16);
      } catch (err) { a.dispose(); throw err; }
      return () => { thing.removeFromParent(); a.dispose(); };
    };
  }

  function picture(itemId, size = 128, opts = null) {
    const def = app.reg.items.get(itemId), piece = avatars.pieceOf(itemId), px = pixels(size);
    if (!def?.data?.colors || !piece) return Promise.reject(new Error('There is no picture of that.'));
    const c = opts?.c ?? def.data.colors, f = opts?.f ?? null, held = piece.slot === 'held';
    return ask(`i${px}|${itemId}|${c.join()}|${f ?? ''}`, px, held ? heldShot(itemId, c, f) : wornShot(piece, itemId, c, f), (canvas, side) => ringed(canvas, side, held ? 0 : 0.05));
  }

  return { portrait, picture, waiting: () => jobs.length + open };
}
