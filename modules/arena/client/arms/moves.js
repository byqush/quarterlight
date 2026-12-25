// How the arms move: ready stance, drawing back, five ways to strike, shield up, blow turned back, changing hands. Owner: W15.2.
// One table of poses drives everything: the body others see (as a move of the avatar that never ends) and the hand in front of the camera in first person.
//
//   moves.swing(id, arm, how, n, ms)   somebody strikes; it lands in ms. n: which light blow in a row (1, 2, 3)      moves.wind(id, on)   draws back
//   moves.turn(id)                 a blow bounced off this shield                                    moves.stall(id, ms)  the hand meets something hard
//   moves.mine({ arm, guard })     what our own hand does before the server has said so; null: what the server says
//   moves.muzzle(id, out)          where a shot leaves the hand on the screen, or null
import { ARMS, HOLD, KIT } from '../../shared/arms.js';
import { EXTRA } from '../../shared/ids.js';

const TAU = Math.PI * 2, SWAP_MS = 230, TURN_MS = 260, WAKE = 600;
const SEE = 60;                           // metres within which arms are drawn
const RIBBONS = 8, STEPS = 16, TRAIL = 150;                    // trails at once, samples of one, ms until it is gone
const LENS = 0.4;                         // metres from the lens within which nothing in a hand is drawn
const VIEW = 0.5;                         // everything in front of the camera is drawn so much smaller and nearer: it does not poke into walls

// One pose of the right hand: where it is (metres, x right, y above the ground, -z ahead), where the fingers point, where the thumb points, turn and lean of the chest.
const at = (x, y, z, f, u, turn = 0, lean = 0) => [x, y, z, ...f, ...u, turn, lean];
const SWEEP = { wind: at(0.44, 1.36, -0.02, [0.5, 0.45, -0.6], [0.7, 0.6, 0.6], -0.55), hit: at(0.1, 1.2, -0.5, [-0.8, 0, -0.55], [0.5, 0.15, -0.9], 0.15, -0.08), after: at(-0.24, 1.0, -0.3, [-0.9, -0.15, -0.25], [-0.5, -0.2, -1], 0.6, -0.1) };
const BACK = { wind: at(-0.24, 1.3, -0.28, [-0.9, 0.2, -0.2], [-0.4, 0.8, 0.5], 0.6), hit: at(0.14, 1.16, -0.5, [-0.7, 0, -0.6], [0.3, 0.1, -1], 0.05, -0.08), after: at(0.48, 1.12, -0.16, [0.6, 0, -0.6], [0.9, 0, 0.3], -0.55, -0.05) };
const OVER = { wind: at(0.24, 1.7, 0.0, [0, 0.9, 0.2], [0, 0.4, 1], -0.25, 0.14), hit: at(0.12, 1.16, -0.48, [-0.1, -0.7, -0.6], [0, 0.45, -1], 0.12, -0.24), after: at(0.06, 0.82, -0.4, [-0.1, -0.9, -0.3], [0, -0.4, -1], 0.2, -0.34) };

const STANCE = {
  lever: { ready: at(0.3, 1.04, -0.29, [-0.2, 0.2, -1], [0.05, 1, -0.4]), light: [SWEEP, BACK, OVER], heavy: { wind: at(0.28, 1.74, 0.06, [0.1, 0.9, 0.35], [0.2, 0.1, 1], -0.5, 0.2), hit: OVER.hit, after: at(-0.06, 0.72, -0.36, [-0.3, -0.9, -0.2], [-0.2, -0.5, -1], 0.4, -0.42) } },
  board: {
    ready: at(0.26, 1.0, -0.29, [-0.3, 0.1, -1], [-0.05, 1, -0.2]),
    light: [{ wind: at(0.46, 1.24, 0.02, [0.7, 0.2, -0.4], [0.7, 0.5, 0.7], -0.75), hit: at(0.06, 1.14, -0.48, [-0.85, 0, -0.5], [0.45, 0.1, -0.9], 0.2, -0.1), after: at(-0.26, 1.04, -0.22, [-1, -0.1, 0], [-0.4, 0, -1], 0.85, -0.08) }],
    heavy: { wind: at(0.42, 1.2, 0.12, [0.6, 0, 0.3], [0.5, 0.35, 0.9], -1.05), hit: at(0.36, 1.12, -0.34, [0.5, 0, -0.85], [0.9, 0.05, -0.4], -0.2, -0.05), after: at(0.36, 1.1, -0.34, [0.5, 0, -0.85], [0.9, 0, -0.4], -0.1), spin: true },
  },
  plunger: {
    ready: at(0.28, 1.02, -0.2, [-0.08, 0.06, -1], [0, 1, 0.1], -0.15), aim: 1,
    light: [{ wind: at(0.33, 1.12, 0.04, [-0.06, 0, -1], [0, 1, 0], -0.5), hit: at(0.1, 1.2, -0.52, [-0.04, 0, -1], [0, 1, 0], 0.45, -0.12), after: at(0.1, 1.18, -0.48, [-0.04, 0, -1], [0, 1, 0], 0.4, -0.1) }],
    heavy: { wind: at(0.34, 1.12, 0.12, [-0.06, 0.02, -1], [0, 1, 0], -0.7, 0.06), hit: at(0.06, 1.2, -0.54, [-0.02, 0, -1], [0, 1, 0], 0.65, -0.24), after: at(0.06, 1.18, -0.52, [-0.02, 0, -1], [0, 1, 0], 0.6, -0.22) },
  },
  slinger: {
    ready: at(0.2, 1.2, -0.4, [-0.06, 0, -1], [0, 1, 0], -0.1), aim: 1,
    light: [{ wind: at(0.2, 1.22, -0.38, [-0.06, 0.05, -1], [0, 1, 0], -0.1), hit: at(0.21, 1.25, -0.3, [-0.06, 0.35, -1], [0, 1, 0.35], -0.2, 0.04), after: at(0.2, 1.21, -0.36, [-0.06, 0.1, -1], [0, 1, 0.1], -0.12) }],
    heavy: { wind: at(0.24, 1.14, -0.24, [-0.06, 0.1, -1], [0.7, 0.75, 0], -0.35, 0.05), hit: at(0.2, 1.28, -0.28, [-0.06, 0.6, -1], [0.5, 0.8, 0.5], -0.3, 0.12), after: at(0.2, 1.22, -0.34, [-0.06, 0.2, -1], [0.2, 1, 0.2], -0.2, 0.05) },
  },
  bulb: {
    ready: at(0.32, 1.12, -0.24, [-0.1, 0.4, -1], [0, 1, 0.3]),
    light: [{ wind: at(0.33, 1.62, 0.08, [0.1, 0.9, 0.4], [0, -0.1, 1], -0.5, 0.12), hit: at(0.16, 1.56, -0.42, [-0.1, 0.2, -1], [0, 1, 0], 0.25, -0.12), after: at(0, 1.04, -0.42, [-0.4, -0.6, -0.8], [0, 0.6, -0.8], 0.5, -0.22) }],
    heavy: { wind: at(0.36, 1.6, 0.16, [0.1, 0.9, 0.6], [0, -0.3, 1], -0.8, 0.24), hit: at(0.14, 1.62, -0.42, [-0.1, 0.3, -1], [0, 1, 0], 0.35, -0.16), after: at(-0.06, 0.98, -0.4, [-0.4, -0.7, -0.7], [0, 0.5, -0.9], 0.65, -0.3) },
  },
};
// The left hand: carried at the side, held up, and thrown forward for a moment when a blow bounces off
const LEFT = { rest: at(-0.3, 1.0, -0.17, [0.3, -0.25, -1], [0, 1, -0.2]), up: at(-0.06, 1.27, -0.38, [1, 0.12, -0.12], [0, 1, 0.1], -0.25), turn: at(0.03, 1.36, -0.52, [1, 0.25, -0.1], [0, 1, -0.2], -0.4) };
const N = 11;

const smooth = k => k * k * (3 - 2 * k), clamp01 = v => Math.min(1, Math.max(0, v));
function blend(out, a, b, k) { for (let i = 0; i < N; i++) out[i] = a[i] + (b[i] - a[i]) * k; return out; }

export function createMoves(arena, models) {
  const { app } = arena, { THREE, scene, camera } = app.engine, { B, DX, DY, DZ, add, palmTo, orbit } = app.avatars.pose, hands = new Map();
  let own = null, seen = 0;
  const v = new THREE.Vector3(), mx = new THREE.Vector3(), my = new THREE.Vector3(), mz = new THREE.Vector3(), basis = new THREE.Matrix4();

  // ── one pair of hands ───────────────────────────────────────────────────
  class Hand {
    constructor(p) {
      this.id = p.id; this.name = `arena:~hand:${p.id}`; this.p = p; this.avatar = null; this.ran = 0; this.woke = 0;
      this.arm = null; this.shield = null; this.weapon = null; this.guardThing = null; this.view = null;
      this.cur = new Float32Array(N); this.goal = new Float32Array(N); this.from = new Float32Array(N); this.left = new Float32Array(LEFT.rest); this.fresh = true;
      this.act = null; this.wound = 0; this.up = 0; this.turned = 0; this.swapped = 0; this.next = null; this.heat = 0; this.pull = 0; this.spin = 0; this.still = 0; this.empty = 0; this.shown = null; this.skin = null;
      this.off = app.avatars.emote(this.name, { title: '', ms: 4000, loop: true, run: (pose, t, s) => this.run(pose, s) });
    }

    /** Which arm and shield are in the hands, on the body and, for ourselves, in front of the camera. */
    wear(arm, shield, now) {
      if (arm !== this.arm) {
        if (this.next !== arm) { this.next = arm; this.swapped = this.arm ? now : now - SWAP_MS; this.act = null; this.wound = 0; }
        if (now - this.swapped >= SWAP_MS / 2) { this.weapon?.free(); this.arm = arm; this.weapon = models.make(arm); this.avatar = null; this.empty = 0; if (this.view) this.view.set('R', arm); }
      }
      if (shield !== this.shield) { this.guardThing?.free(); this.shield = shield; this.guardThing = models.make(shield); this.avatar = null; if (this.view) this.view.set('L', shield); }
    }
    /** The model of a person can be exchanged, and other things may have been put into the hand: a cup, a lantern. */
    grip(now) {
      const { avatar } = this.p;
      if (!avatar || !this.weapon) return;
      if (avatar !== this.avatar || !this.weapon.object.parent) { this.avatar = avatar; avatar.hold(this.weapon.object, 'R'); avatar.hold(this.guardThing.object, 'L'); this.woke = 0; }
      if (now - this.ran > WAKE && now - this.woke > WAKE && !this.p.extra?.['avatars.emote'] && this.p.extra?.[EXTRA.state] === 'up') { this.woke = now; avatar.play(this.name, { loop: true }); }
    }

    /** Where the right hand wants to be now. */
    want(now, out) {
      const s = STANCE[this.arm], breath = Math.sin(now * 0.0021 + this.id.length) * 0.008;
      blend(out, s.ready, s.ready, 0);
      out[1] += breath;
      this.spin = 0; this.pull = 0;
      let heat = 0, fast = 0;
      if (this.act) {
        const { a, how, at: hit } = this.act, t = now - this.act.t0, lit = hit * 0.42;
        if (t > hit + 420) this.act = null;
        else {
          fast = 1;
          if (how === 'heavy') { if (t < hit) blend(out, this.from, a.hit, clamp01(t / hit) ** 1.7); } else if (t < lit) blend(out, this.from, a.wind, smooth(t / lit)); else if (t < hit) blend(out, a.wind, a.hit, ((t - lit) / (hit - lit)) ** 1.3);
          if (t >= hit) { const k = t - hit; if (k < 85) blend(out, a.hit, a.after, smooth(k / 85)); else if (k < 170) blend(out, a.after, a.after, 0); else { fast = 0.4; blend(out, a.after, out, smooth(clamp01((k - 170) / 230))); } }
          if (a.spin) this.spin = -TAU * smooth(clamp01(t / (hit + 190)));
          if (this.arm === 'plunger') this.pull = t < hit ? clamp01((how === 'heavy' ? 1 : t / lit) * (1 - (t / hit) ** 3)) * (how === 'heavy' ? 1 : 0.45) : 0;
          heat = clamp01(1 - t / (hit + 180)) * (how === 'heavy' ? 1 : 0.35);
        }
      } else if (this.wound) {
        const k = clamp01((now - this.wound) / HOLD), a = how2(this.arm);
        blend(out, out, a.wind, smooth(clamp01(k * 1.25)));
        if (k >= 1 && !arena.calm()) { out[0] += Math.sin(now * 0.09) * 0.006; out[1] += Math.cos(now * 0.11) * 0.006; }
        this.pull = k; heat = k ** 2; fast = 0.5;
      }
      const w = now - this.swapped;
      if (w < SWAP_MS) { const d = Math.sin(Math.PI * w / SWAP_MS); out[1] -= d * 0.42; out[2] += d * 0.18; }
      this.heat += (heat - this.heat) * 0.5;
      return fast;
    }

    frame(now, dt) {
      if (now < this.still && this.act) this.act.t0 += dt * 1000;
      if (!this.arm) return;
      const fast = this.want(now, this.goal), k = this.fresh ? 1 : 1 - Math.exp(-(fast >= 1 ? 75 : fast ? 30 : 14) * dt);
      for (let i = 0; i < N; i++) this.cur[i] += (this.goal[i] - this.cur[i]) * k;
      this.fresh = false;
      // the shield
      const t = now - this.turned, up = this.guarding ? 1 : 0;
      this.up += (up - this.up) * (1 - Math.exp(-(up ? 32 : 13) * dt));
      for (let i = 0; i < N; i++) this.left[i] = LEFT.rest[i] + (LEFT.up[i] - LEFT.rest[i]) * this.up;
      const bash = t < TURN_MS ? Math.sin(Math.PI * Math.sqrt(t / TURN_MS)) : 0;
      if (bash) for (let i = 0; i < N; i++) this.left[i] += (LEFT.turn[i] - this.left[i]) * bash;
      const { weapon, guardThing } = this, gone = now < this.empty;
      weapon.heat(this.heat); weapon.draw(this.pull); weapon.empty(gone);
      guardThing.heat(Math.max(bash, this.up * 0.35));
      this.view?.follow(this, gone, bash);
    }

    /** The move of the body: arms and chest, everything below stays as it walks. */
    run(p, s) {
      this.ran = performance.now();
      if (!this.arm) return;
      const c = this.cur, l = this.left, y = s.lookYaw, chest = B.chest * 3, was = p[chest + 1], turn = y * 0.6 + c[9] + l[9] * this.up;
      p[chest] += c[10] * 0.8; p[chest + 1] = turn;
      add(p, B.head, -c[10] * 0.6, was - turn, 0);
      const pitch = s.lookPitch * (STANCE[this.arm].aim ? 0.9 : this.act ? 0.45 : 0.1);
      place(p, s, 1, c, y, pitch);
      place(p, s, -1, l, y, s.lookPitch * 0.5 * this.up);
      if (this.spin) orbit(p, this.spin);
    }

    free() {
      this.off();
      const { avatar } = this;
      if (avatar && this.weapon?.object.parent) { avatar.hold(null, 'R'); avatar.hold(null, 'L'); }
      avatar?.stop?.();
      this.weapon?.free(); this.guardThing?.free(); this.view?.free();
    }
  }
  const how2 = arm => STANCE[arm].heavy;

  const SHOULDER = 1.3;
  /** Turns a pose by where somebody looks and gives it to one arm. */
  function place(p, s, side, c, yaw, pitch) {
    const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
    // pitch first (up: ahead becomes up), then yaw
    const tx = (x, y, z) => { const z1 = z * cp + y * sp, y1 = y * cp - z * sp; v.set(x * cy + z1 * sy, y1, z1 * cy - x * sy); };
    tx(c[0], c[1] - SHOULDER, c[2]); const x = v.x + p[DX], y = v.y + SHOULDER + p[DY], z = v.z + p[DZ];
    tx(c[3], c[4], c[5]); const fx = v.x, fy = v.y, fz = v.z;
    tx(c[6], c[7], c[8]);
    // palm = thumb x fingers for the right hand, the other way round for the left
    const nx = (v.y * fz - v.z * fy) * side, ny = (v.z * fx - v.x * fz) * side, nz = (v.x * fy - v.y * fx) * side;
    palmTo(p, s, side, x, y, z, fx, fy, fz, nx, ny, nz);
  }

  // ── in front of the camera ──────────────────────────────────────────────
  class View {
    constructor() {
      const { kit } = app.props, glove = kit.mat({ color: '#7a4a2c', rough: 0.85 }), cuff = kit.mat({ color: '#2f3240', rough: 0.9 });
      this.root = new THREE.Group(); this.root.visible = false; this.root.scale.setScalar(VIEW); this.sides = {};
      for (const side of ['R', 'L']) {
        const g = new THREE.Group(), arm = kit.group(kit.box(0.085, 0.1, 0.1, glove, [0, 0, 0], { bevel: 0.03 }), kit.cyl(0.05, 0.043, 0.08, glove, [0, 0, 0.08]), kit.cyl(0.062, 0.055, 0.42, cuff, [0, 0, 0.32]));
        for (const m of arm.children.slice(1)) m.rotation.x = Math.PI / 2;
        const joined = kit.join(arm);
        g.add(joined); g.matrixAutoUpdate = false;
        app.engine.lit(joined);
        this.root.add(g);
        this.sides[side] = { g, thing: null };
      }
      this.root.traverse(o => { o.frustumCulled = false; });
      scene.add(this.root);
    }
    set(side, id) {
      const s = this.sides[side];
      s.thing?.free();
      s.thing = models.make(id);
      if (id === 'board') s.thing.object.scale.setScalar(0.62);         // at its true size it would hide half of the world
      s.thing.object.traverse(o => { o.castShadow = false; o.frustumCulled = false; });
      s.g.add(s.thing.object);
    }
    put(side, c, dx, dy, dz) {
      const { g } = this.sides[side];
      mz.set(-c[3], -c[4], -c[5]).normalize(); my.set(c[6], c[7], c[8]).addScaledVector(mz, -(c[6] * mz.x + c[7] * mz.y + c[8] * mz.z)).normalize(); mx.crossVectors(my, mz);
      g.matrix.copy(basis.makeBasis(mx, my, mz)).setPosition(c[0] + dx, c[1] + dy, c[2] + dz);
      g.matrixWorldNeedsUpdate = true;
    }
    follow(h, gone, bash) {
      const { R, L } = this.sides;
      R.thing?.heat(h.heat); R.thing?.draw(h.pull); R.thing?.empty(gone); L.thing?.heat(Math.max(bash, h.up * 0.35));
      // Drawn back all the way it would be behind the eyes, and nobody would see it glow
      const c = h.wound && !h.act ? blend(this.half ??= new Float32Array(N), STANCE[h.arm].ready, h.cur, 0.35) : h.cur;
      this.put('R', c, 0.06, -1.58, -0.26);
      // held up it covers the lower left; the middle, where the blow comes from, stays free
      this.put('L', h.left, -0.2 - h.up * 0.02, -1.58 - h.up * 0.12, -0.26 - h.up * 0.1);
      this.spin = h.spin;
    }
    stand(on) {
      this.root.visible = on;
      if (!on) return;
      this.root.position.copy(camera.position); this.root.quaternion.copy(camera.quaternion);
      if (this.spin) this.root.rotateY(this.spin * 0.98);
      this.root.updateMatrixWorld(true);
    }
    free() { for (const s of Object.values(this.sides)) s.thing?.free(); this.root.removeFromParent(); }
  }

  // ── trails ──────────────────────────────────────────────────────────────
  // One mesh for all of them. Each ribbon keeps the last places of the edge of an arm; it is brightest at the edge and gone after TRAIL ms.
  const ribbons = Array.from({ length: RIBBONS }, () => ({ of: null, n: 0, t: new Float64Array(STEPS), p: new Float32Array(STEPS * 6), color: new THREE.Color(), power: 1, left: 1 }));
  const quads = RIBBONS * (STEPS - 1), geo = new THREE.BufferGeometry(), pos = new Float32Array(quads * 12), col = new Float32Array(quads * 12), idx = [];
  for (let q = 0; q < quads; q++) idx.push(q * 4, q * 4 + 1, q * 4 + 2, q * 4 + 1, q * 4 + 3, q * 4 + 2);
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage)); geo.setAttribute('color', new THREE.BufferAttribute(col, 3).setUsage(THREE.DynamicDrawUsage)); geo.setIndex(idx);
  const strip = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }));
  strip.frustumCulled = false; strip.visible = false; strip.renderOrder = 5;
  scene.add(strip);
  const COLORS = { lever: '#ff6a5c', board: '#ffc873', plunger: '#ffe2a0', slinger: '#ffd27a', bulb: '#fff0c8' };

  function sample(h, now, first) {
    const { act } = h, t = act ? now - act.t0 : -1, on = act && ARMS[h.arm].kind === 'melee' && t > act.at * (act.how === 'heavy' ? 0.1 : 0.36) && t < act.at + (act.a.spin ? 200 : 90);
    if (!on) return;
    let r = ribbons.find(e => e.of === act);
    if (!r) {
      r = ribbons.reduce((a, b) => (b.n === 0 && a.n > 0 ? b : a.n > 0 && b.t[b.n - 1] < a.t[a.n - 1] ? b : a));
      r.of = act; r.n = 0; r.color.set(COLORS[h.arm]); r.power = act.how === 'heavy' ? 1.5 : act.n === 3 ? 1.1 : 0.6;
    }
    const model = first && h.view ? h.view.sides.R.thing : h.weapon, { object, base, tip } = model;
    if (!object.parent) return;
    object.updateWorldMatrix(true, false);
    if (r.n === STEPS) { r.p.copyWithin(0, 6); r.t.copyWithin(0, 1); r.n--; }
    v.copy(base).applyMatrix4(object.matrixWorld).toArray(r.p, r.n * 6); v.copy(tip).applyMatrix4(object.matrixWorld).toArray(r.p, r.n * 6 + 3);
    r.t[r.n++] = now;
  }
  // When the camera is so close to a body that it fades, what the hands hold and the light behind a blow go with it, or they fill the picture alone.
  // How much of the body is left stands on its skin (client/kernel/camera-fade.js); gone halfway, as all things on a body there.
  function skinOf(o) { if (o.material?.name === 'avatar') return o.material; for (const c of o.children) { const m = skinOf(c); if (m) return m; } return null; }
  function fade(h, first) {
    let left = first ? 1 : clamp01(((h.skin?.uniforms?.uFade?.value ?? 1) - 0.5) * 2);
    if (left && !first && h.weapon && (h.p.me || h.p.distance < 3)) left *= clamp01((v.copy(h.weapon.tip).applyMatrix4(h.weapon.object.matrixWorld).distanceTo(camera.position) - LENS) / LENS);       // an arm's length beside the body the end of a lever may still touch the lens
    if (h.weapon) h.weapon.object.visible = h.guardThing.object.visible = left > 0;
    for (const r of ribbons) if (r.of && r.of === h.act) r.left = left;
  }
  function drawTrails(now) {
    let q = 0;
    for (const r of ribbons) {
      if (!r.n) continue;
      if (now - r.t[r.n - 1] > TRAIL) { r.n = 0; r.of = null; continue; }
      for (let i = 0; i + 1 < r.n; i++) {
        const power = r.power * r.left, a = clamp01(1 - (now - r.t[i]) / TRAIL) * power, b = clamp01(1 - (now - r.t[i + 1]) / TRAIL) * power, o = q * 12;
        pos.set(r.p.subarray(i * 6, i * 6 + 12), o);
        for (const [j, k] of [[0, a * 0.03], [3, a], [6, b * 0.03], [9, b]]) { col[o + j] = r.color.r * k; col[o + j + 1] = r.color.g * k; col[o + j + 2] = r.color.b * k; }
        q++;
      }
    }
    strip.visible = q > 0;
    geo.setDrawRange(0, q * 6);
    if (q) geo.attributes.position.needsUpdate = geo.attributes.color.needsUpdate = true;
  }

  // ── every frame ─────────────────────────────────────────────────────────
  const drop = id => { hands.get(id)?.free(); hands.delete(id); };
  app.engine.onUpdate(dt => {
    const now = performance.now();
    if (now >= seen) {
      seen = now + 100;
      for (const p of app.players.all()) {
        const kit = p.extra?.[KIT], near = p.me || p.distance < (hands.has(p.id) ? SEE + 6 : SEE);
        if (Array.isArray(kit) && p.extra[EXTRA.bout] && near) { if (!hands.has(p.id)) hands.set(p.id, new Hand(p)); } else if (hands.has(p.id)) drop(p.id);
      }
      for (const [id, h] of hands) { const p = app.players.get(id); if (!p) drop(id); else h.skin = p.avatar ? skinOf(p.avatar.object) : null; }
    }
    for (const h of hands.values()) {
      const p = h.p = app.players.get(h.id) ?? h.p, e = p.extra ?? {}, kit = e[KIT], mine = p.me ? own : null, arm = mine?.arm ?? e[EXTRA.arm];
      if (!Array.isArray(kit) || !ARMS[arm] || !ARMS[kit[2]]) continue;
      if (p.me && !h.view) { h.view = new View(); if (h.arm) h.view.set('R', h.arm); if (h.shield) h.view.set('L', h.shield); }
      h.guarding = mine?.guard ?? !!e[EXTRA.guard];
      h.wear(arm, kit[2], now); h.grip(now); h.frame(now, dt);
    }
  }, 395);
  app.engine.onUpdate(() => {
    if (!hands.size && !strip.visible) return;
    const now = performance.now();
    for (const h of hands.values()) {
      const first = h.p.me && !!h.view && h.p.avatar?.object.visible === false && h.p.extra?.[EXTRA.state] === 'up' && app.player.mode !== 'seat';
      if (h.view) h.view.stand(first);
      if (h.arm) { sample(h, now, first); fade(h, first); }
    }
    drawTrails(now);
  }, 612);
  app.bus.on('world:leave', () => { for (const id of [...hands.keys()]) drop(id); own = null; for (const r of ribbons) r.n = 0; });

  return {
    swing(id, arm, how, n = 1, ms = ARMS[arm][how].at) {
      const h = hands.get(id), now = performance.now();
      if (!h || h.arm !== arm) return;
      const s = STANCE[arm], a = how === 'heavy' ? s.heavy : s.light[Math.max(0, n - 1) % s.light.length];
      if (how === 'heavy' && !h.wound) h.from.set(a.wind); else h.from.set(h.cur);
      h.act = { a, how, n, at: ms, t0: now }; h.wound = 0;
      if (arm === 'bulb') setTimeout(() => { h.empty = performance.now() + ARMS.bulb[how].wait - 260; }, ms);
    },
    wind(id, on) { const h = hands.get(id); if (h) h.wound = on ? performance.now() : 0; },
    turn(id) { const h = hands.get(id); if (h) h.turned = performance.now(); },
    stall(id, ms) { const h = hands.get(id); if (h) h.still = performance.now() + ms; },
    mine(state) { own = state; },
    muzzle(id, out) {
      const h = hands.get(id);
      if (!h?.weapon?.object.parent) return null;
      const m = h.view?.root.visible ? h.view.sides.R.thing : h.weapon;
      m.object.updateWorldMatrix(true, false);
      v.copy(m.tip).applyMatrix4(m.object.matrixWorld).toArray(out);
      return out;
    },
    /** How far somebody has drawn back, 0..1. */
    drawn: id => { const h = hands.get(id); return h?.wound ? clamp01((performance.now() - h.wound) / HOLD) : 0; },
    has: id => hands.has(id),
  };
}
