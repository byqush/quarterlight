// Bodies of people nobody plays: townsfolk and Collectors. The nearest few are real avatars; everybody else is one simple shape in one single draw call
// (figures/far.js). Plates and bubbles are in figures/plates.js. Owner: W19.1. The interface at the end is used by street.js, talk.js and raid.js and stays as it is.
import { ORDER } from '../../../shared/constants.js';
import { poseAt } from '../shared/walk.js';
import { createFar } from './figures/far.js';
import { createPlates } from './figures/plates.js';
import { every } from './lib.js';

const MOST = 48;                              // figures at once
const NEAR = 28, BACK = 5, FULL = 7;          // metres from the camera within which somebody is a real avatar, how much farther one stays it, and how many at most
const FORGET = 20000;                         // ms after which a body nobody has needed is given back
const NOTICE = 4, LOSE = 5.5, INTEREST = 9000;      // metres at which somebody who passes is looked at, metres at which they are lost, and ms until everybody has seen enough
const CALM = 7, FARTHER = 12;                 // metres from which a body is not posed in every frame: every second one while it walks, every third or fifth while it stands
const TURN = 7;                               // how fast a body turns

export function create(folk) {
  const { app } = folk, { THREE, scene, camera } = app.engine, all = new Map(), group = new THREE.Group(), eye = new THREE.Vector3(), plates = createPlates(folk);
  let far = null, order = [], dressed = false, count = 0;
  const voices = [];                          // people without a body of ours who say something: a bubble and nothing else
  group.name = 'folk';
  scene.add(group);

  /** Made while somebody reads the title, or with the first figure if that comes sooner. Without anybody in it, it is not drawn. */
  function crowd() {
    if (far) return far.mesh;
    far = createFar(app, MOST);
    app.engine.lit(far.mesh, { every: 700 });
    group.add(far.mesh);
    return far.mesh;
  }
  app.engine._later([crowd]);                 // its shader is ready then, and the way into the city does not wait for it

  function body(f, on, now) {
    f.close = on;
    f.wait = 0;
    dressed = false;
    if (on && !f.avatar) { f.avatar = app.avatars.create(f.recipe, { name: f.name }); f.thins = app.camera?.thins?.(f.avatar); group.add(f.avatar.object); f.motion.yaw = f.yaw; f.acting = ''; f.onNear?.(f.avatar); }
    f.avatar?.visible(on);
    f.idle = now + FORGET;
  }

  /** Whoever comes close to somebody who has nothing else to do is looked at for a while. It is worked out from what every screen knows, so all see the same. */
  function notice(f, people, now) {
    const { pose } = f, busy = pose.speed > 0 || f.leg.busy || f.kind !== 'folk';
    let best = null, d = f.watch ? LOSE : NOTICE;
    if (!busy) for (let i = 0; i < people.length; i++) {
      const p = people[i], away = Math.hypot(p.x - pose.x, p.z - pose.z);
      if (away < d && Math.abs(p.y - pose.y) < 2.5) { best = p; d = away; }
    }
    if (!best) f.watch = null; else if (!f.watch) { f.watch = best; f.watchUntil = now + INTEREST; } else f.watch = best;
  }

  /** Who deserves a real body? Asked a few times a second; whoever is one already is given up a little later than somebody new is taken. */
  const choose = every(250, () => {
    const now = folk.now(), people = app.players.all();
    order = [...all.values()];
    for (const f of order) f.d = Math.hypot(f.pose.x - eye.x, f.pose.y + 1.2 - eye.y, f.pose.z - eye.z);
    order.sort((a, b) => a.d - b.d);
    for (let i = order.length - 1; i >= 0; i--) {                             // from behind, so that never more than FULL are seen
      const f = order[i], want = i < FULL && f.d < NEAR + (f.close ? BACK : 0);
      if (want !== f.close) body(f, want, now);
      else if (!want && f.avatar && now > f.idle) { f.thins?.(); f.avatar.dispose(); f.avatar = null; }
      if (f.close) notice(f, people, now);
    }
    for (const v of voices) v.d = Math.hypot(v.pose.x - eye.x, v.pose.y + 1.2 - eye.y, v.pose.z - eye.z);
    plates.choose(voices.length ? [...order, ...voices] : order, people);
  });

  function turnTo(f, goal, dt) {
    let d = (goal - f.yaw) % (Math.PI * 2);
    if (d > Math.PI) d -= Math.PI * 2; else if (d < -Math.PI) d += Math.PI * 2;
    f.yaw += d * Math.min(1, dt * TURN);
    return Math.abs(d) > 0.01;
  }

  function near(f, now, dt) {
    // Nobody sees sixty poses a second across a square. Whoever walks is moved in every frame all the same, only the limbs wait.
    f.wait += dt;
    if (f.pose.speed > 0) f.avatar.object.position.set(f.pose.x, f.pose.y, f.pose.z);
    if (f.d > CALM && !f.facing && ++f.turn % (f.pose.speed > 0 ? 2 : f.d > FARTHER ? 5 : 3)) return;
    dt = f.wait;
    f.wait = 0;
    const { avatar, pose, motion } = f, { object } = avatar, me = app.player, look = pose.speed > 0 ? null : f.facing ? me : f.watch && now < f.watchUntil ? f.watch : null;
    turnTo(f, look ? Math.atan2(pose.x - look.x, pose.z - look.z) : pose.yaw, dt);
    object.position.set(pose.x, pose.y, pose.z);
    object.rotation.y = f.yaw;
    motion.speed = pose.speed; motion.yaw = f.yaw; motion.flags = pose.speed > 0 ? 9 : 1;
    const act = pose.there ? f.leg.act ?? '' : '';
    if (act !== f.acting) { f.acting = act; if (act) avatar.play(act, { loop: true }); else avatar.stop(); }
    avatar.motion(motion);
    avatar.update(dt);
  }

  app.engine.onUpdate(dt => {
    if (!all.size && count) { count = 0; far.count(0); }
    if (!all.size && !voices.some(v => v.said)) return;
    const now = folk.now();
    for (const v of voices) if (v.said && now > v.saidUntil) v.hush();
    camera.updateMatrixWorld();
    eye.setFromMatrixPosition(camera.matrixWorld);
    let n = 0;
    const dress = !dressed;
    dressed = true;
    for (const f of all.values()) {
      poseAt(f.leg, now, f.pose);
      if (f.saidUntil && now > f.saidUntil) { f.said = ''; f.saidUntil = 0; f.loud = false; }
      if (f.close && f.avatar) { near(f, now, dt); continue; }
      crowd();
      const turns = turnTo(f, f.pose.yaw, dt), moves = f.pose.speed > 0;
      if (dress) far.dress(n, f.look);
      if (dress || turns || moves || f.moved) far.place(n, f.pose, f.yaw, f.look, moves ? (now - f.leg.t0) / 1000 * f.leg.v : 0, f.pose.speed);
      f.moved = turns || moves;                                               // one more time after the last step: then the feet stand still
      n++;
    }
    if (far && n !== count) { count = n; far.count(n); }
    choose(dt);
    plates.layout(dt, eye);
  }, ORDER.UI - 1);

  return {
    /**
     * Adds somebody: { id, name, trade, recipe, leg, kind: 'folk'|'collector', use: { label, run(), range, enabled() }, onNear(avatar) }.
     * onNear is called whenever the real body is made, which happens again when somebody has been far away for a while: the place to hang a bag on its back.
     */
    add(def) {
      this.get(def.id)?.remove();
      const sign = plates.make(def), f = {
        id: def.id, name: def.name, kind: def.kind ?? 'folk', recipe: def.recipe, look: null, leg: def.leg, onNear: def.onNear, avatar: null, close: false, facing: false, watch: null, watchUntil: 0, yaw: def.leg.yaw, d: 1e9,
        pose: poseAt(def.leg, folk.now(), {}), motion: { mode: 'walk', speed: 0, vy: 0, flags: 1, yaw: 0, pitch: 0 }, moved: true, wait: 0, turn: all.size, idle: 0, acting: '', sign, said: '', saidUntil: 0, loud: false,
        /** A new way, from the server. */
        go(leg) { f.leg = leg; f.moved = true; },
        /** One line over the head, for ms. */
        say(text, ms = 4200) { f.said = text; f.saidUntil = folk.now() + ms; sign.text.textContent = text; },
        /** Looks at this player while standing. */
        face(on) { f.facing = on; },
        play(emote, opts) { if (f.close) f.avatar?.play(emote, opts); },
        remove() { off?.(); f.thins?.(); f.avatar?.dispose(); f.avatar = null; plates.remove(sign); if (all.get(f.id) === f) { all.delete(f.id); order = order.filter(o => o !== f); plates.choose(order, app.players.all()); dressed = false; } },
      };
      crowd();
      f.look = far.colours(def.recipe);
      f.yaw = f.pose.yaw;
      const off = def.use ? app.interact.add({ id: `folk:${def.id}`, range: def.use.range ?? 3, at: () => [f.pose.x, f.pose.y + 1.1, f.pose.z], label: def.use.label, enabled: def.use.enabled, run: def.use.run }) : null;
      all.set(f.id, f);
      dressed = false;
      return f;
    },
    /** Somebody without a name and without a body of ours speaks: { pose (theirs to move), say(text, ms), tall(k), hush() }. */
    voice() {
      const pose = { x: 0, y: -1e5, z: 0 }, sign = plates.make({ name: '', kind: 'stranger' }), v = {
        id: `voice.${voices.length}`, kind: 'stranger', pose, look: { tall: 1 }, sign, close: false, avatar: null, d: 1e9, said: '', saidUntil: 0, loud: false,
        tall(k) { v.look.tall = k; },
        say(text, ms = 4200) { v.said = text; v.saidUntil = folk.now() + ms; sign.text.textContent = text; sign.looked = false; sign.seen = true; choose(1); },      // seen: whoever was spoken to answers in the next frame, not a quarter of a second later; the next look for a wall corrects it
        /** Can the words be read right now? */
        get shown() { return sign.on && sign.said; },
        hush() { v.said = ''; v.saidUntil = 0; v.loud = false; plates.choose([...order, ...voices], app.players.all()); },
      };
      voices.push(v);
      return v;
    },
    get: id => all.get(id) ?? null,
    all: () => [...all.values()],
  };
}
