// Riding rails and wires in the browser: the things themselves, the trolley over a rider's hand, sparks and sound. Parts in client/lines/. Owner: W03.2.
import { ORDER } from '../../../shared/constants.js';
import { RIDE } from '../shared/ids.js';
import { createRide } from './lines/ride.js';
import { railModel, trolley, wireModel } from './lines/models.js';
import { sounds } from './lines/sounds.js';

const TYPES = { 'motion:rail': railModel, 'motion:wire': wireModel };
const CHECK_MS = 400;                    // every so often one thing looks whether the ground under its posts is still there
const SEEN = 260;                        // metres at which a line can still be made out
const SHOWN = 90, HEARD = 40;            // metres for sparks and trolleys, and for sounds
const SPARK_S = 0.034;
const VOICES = 4;                        // rides one can hear at once
const LEVEL_END = 1.5;                   // a wire that ends this little lower may also be ridden from there

export function lines(app, motion) {
  const { THREE, scene } = app.engine, stage = new THREE.Group(), drawn = new Map(), eye = app.engine.camera.position;
  stage.name = 'motion.lines';
  scene.add(stage);
  sounds(app);
  app.fx.define('motion:grind', [
    { shape: 'streak', count: 5, color: ['#fff2c8', '#ffd27a', '#ff9d3d', 'tint'], base: '#ffb648', glow: 3, life: [0.22, 0.6], size: [0.013, 0.024], grow: 0.35, speed: [2.2, 7.5], cone: 0.2, lift: 1.3, gravity: 14, drag: 0.6, extra: 0.8 },
    { shape: 'soft', count: 1, color: '#ffc66b', glow: 1.6, life: [0.05, 0.08], size: [0.09, 0.15], grow: 1.2, speed: [0, 0] },
  ]);

  // ── the things ────────────────────────────────────────────────────────
  // A line may be a hundred metres long while its thing is as big as its first post, and the kernel hides things by that size. So the
  // kernel gets an empty group for it, and the line is drawn here with its true extent.
  const spot = [0, 0, 0], down = [0, -1, 0];
  /** Height of the ground below a point of a thing, both in its own measures, or null when there is none within deep metres. */
  function probe(prop, x, y, z, deep) {
    const c = Math.cos(prop.yaw), s = Math.sin(prop.yaw), k = prop.scale || 1;
    spot[0] = prop.x + (x * c + z * s) * k; spot[1] = prop.y + y * k; spot[2] = prop.z + (z * c - x * s) * k;
    const hit = app.voxels.world?.raycast(spot, down, deep * k);
    return hit ? y - hit.t / k : null;
  }
  /** A line that is only looked at, as a picture or before it is put down, stands on level ground. */
  const level = (x, y, z, deep) => (y > 0 && y < deep ? 0 : null);

  function put(rec) {
    const { prop, object } = rec;
    object.position.set(prop.x, prop.y, prop.z);
    object.rotation.y = prop.yaw;
    object.scale.setScalar(prop.scale || 1);
    object.updateMatrixWorld(true);
    let far = 0;
    for (const mesh of object.children) far = Math.max(far, mesh.geometry.boundingSphere.radius);
    object.children[0].geometry.boundingSphere.center.toArray(rec.middle);
    const [x, y, z] = rec.middle;
    object.localToWorld(rec.at.set(x, y, z));
    rec.r = far * (prop.scale || 1);
  }
  function draw(rec, kit) {
    const { prop } = rec, asked = [], data = { ...app.reg.props.get(prop.type).data, ...prop.data };
    const next = TYPES[prop.type](kit, data, (...at) => { const h = probe(prop, ...at); asked.push([at, h]); return h; });
    if (rec.object) app.engine.dispose(rec.object);
    rec.object = next; rec.asked = asked;
    stage.add(next);
    put(rec);
    app.engine.lit(next);
  }
  function forget(id) {
    const rec = drawn.get(id);
    if (!rec) return;
    drawn.delete(id);
    rec.off?.();
    app.engine.dispose(rec.object);
  }

  for (const [type, make] of Object.entries(TYPES)) {
    app.props.model(type, {
      build(kit, data, prop) {
        if (!prop) return make(kit, data, level);
        forget(prop.id);
        const rec = { prop, object: null, asked: [], middle: [0, 0, 0], at: new THREE.Vector3(), r: 1, off: null };
        draw(rec, kit);
        drawn.set(prop.id, rec);
        if (type === 'motion:wire') otherEnd(rec);
        return kit.group();
      },
      ...(type === 'motion:wire' && { use: prop => { hangOn(prop, 1); } }),
      dispose(_, prop) { forget(prop.id); },
    });
  }
  app.bus.on('prop:update', ({ prop }) => {
    const rec = drawn.get(prop.id);
    if (!rec) return;
    rec.prop = prop;
    draw(rec, app.props.kit);
    if (prop.type === 'motion:wire') otherEnd(rec);
  });
  // Things are built before the world is entered, and only then their lines are laid (tools.js): the far ends of the wires are known from here on.
  app.bus.on('world:enter', () => { for (const rec of drawn.values()) if (rec.prop.type === 'motion:wire') otherEnd(rec); });
  app.bus.on('world:leave', () => { for (const id of [...drawn.keys()]) forget(id); });

  // ── taking hold by hand ───────────────────────────────────────────────
  const lineOf = prop => { for (const line of app.physics.colliders.lines.values()) if (line.tag?.prop === prop.id) return line; return null; };
  function hangOn(prop, dir) {
    const line = lineOf(prop);
    if (line) ride.grab(line, dir > 0 ? 0.1 : line.length - 0.1, dir);
  }
  /** Down at the lower end nothing would move, so only a level wire can be taken from both ends. */
  function otherEnd(rec) {
    rec.off?.();
    rec.off = null;
    const line = lineOf(rec.prop), out = {};
    if (!line || line.at(line.length, out).y < line.at(0, {}).y - LEVEL_END) return;
    line.at(line.length, out);
    rec.off = app.interact.add({ id: `motion:end:${rec.prop.id}`, at: [out.x, out.y - RIDE.hang + 1.4, out.z], range: 3, label: app.reg.props.get('motion:wire').use, enabled: () => !ride.state.on && app.player.mode !== 'seat', run: () => hangOn(rec.prop, -1) });
  }

  // ── me ────────────────────────────────────────────────────────────────
  const noise = { volume: 1, rate: 1 }, feet = [0, 0, 0];
  const me = (id, volume, rate = 1) => { noise.volume = volume; noise.rate = rate; app.audio.play(id, noise); };
  const ride = createRide(app, motion, {
    caught(kind, hard) {
      me(`motion:${kind}-on`, 0.55 + hard * 0.45, 1.08 - hard * 0.16);
      motion.rumble(0.25 + hard * 0.5, 0.3, 110);
      const b = app.player.body;
      feet[0] = b.x; feet[1] = b.y + 0.03; feet[2] = b.z;
      if (kind === 'rail') app.fx.burst('sparks', feet, { count: Math.round(6 + hard * 16), color: '#ffcf70', scale: 0.8 });
      if (!motion.calm()) app.camera.fov(2 + hard * 3, 260);
      motion.hint('lines', '[[jump]] lets go. You keep your speed for the next rail or zip line.');
    },
    left(kind, how) { me('motion:line-off', how === 'jump' ? 0.7 : 0.45, kind === 'rail' ? 1 : 0.85); motion.rumble(0.1, 0.25, 60); },
    bumped() { me('motion:line-bump', 0.9); motion.rumble(0.8, 0.4, 160); app.camera.shake(0.3, 260); },
  });

  // ── everybody ─────────────────────────────────────────────────────────
  const riders = new Map(), found = {}, spark = { count: 5, dir: [0, 1, 0], scale: 1, color: '#ffb648' }, hum = { volume: 0, rate: 1, at: [0, 0, 0] }, plain = { volume: 0, rate: 1 };
  const hand = new THREE.Vector3(), wire = new THREE.Vector3(), way = new THREE.Vector3(), pull = new THREE.Vector3();
  const DOWN = new THREE.Vector3(0, -1, 0), turned = new THREE.Quaternion(), straight = new THREE.Quaternion(), wheel = new THREE.Matrix4(), UP = new THREE.Vector3(0, 1, 0), NONE = new THREE.Vector3();
  let voices = 0, frame = 0, checked = 0, cursor = 0, buzz = 0;

  function board(p) {
    const r = { p, mode: p.mode, kind: p.mode === 'grind' ? 'rail' : 'wire', color: '#ffb648', trolley: null, loop: null, wait: 0, frame, yaw: p.yaw, dir: 1 };
    riders.set(p.id, r);
    if (!p.me && p.distance < HEARD) { hum.volume = 0.7; hum.rate = 1; hum.at[0] = p.x; hum.at[1] = p.y; hum.at[2] = p.z; app.audio.play(`motion:${r.kind}-on`, hum); }
    return r;
  }
  function alight(r) {
    const object = r.p.avatar?.object;
    if (object && r.kind === 'rail') object.rotation.set(0, r.p.yaw, 0, 'XYZ');
    riders.delete(r.p.id);
    if (r.loop) { r.loop.stop(180); voices--; }
    if (r.trolley) app.engine.dispose(r.trolley);
  }

  function sing(r, speed) {
    const near = r.p.me || r.p.distance < HEARD;
    if (!r.loop) {
      if (!near || voices >= VOICES || speed < 0.4) return;
      hum.volume = 0; plain.volume = 0; hum.at[0] = r.p.x; hum.at[1] = r.p.y; hum.at[2] = r.p.z;
      r.loop = app.audio.loop(`motion:${r.kind}-ride`, r.p.me ? plain : hum);
      voices++;
    }
    if (!near) { r.loop.stop(300); r.loop = null; voices--; return; }
    const o = r.p.me ? plain : hum;
    o.volume = Math.min(1, speed / 15) * (r.p.me ? 0.75 : 1); o.rate = 0.62 + Math.min(1, speed / 25) * 0.85;
    if (o === hum) { hum.at[0] = r.p.x; hum.at[1] = r.p.y; hum.at[2] = r.p.z; }
    r.loop.set(o);
  }

  function shower(r, speed, dt) {
    if ((r.wait += dt) < SPARK_S || speed < 1.5) return;
    r.wait = 0;
    const { p } = r, prop = found.line.tag?.prop ? app.props.get(found.line.tag.prop) : null, back = 0.24 / speed;
    spark.color = prop?.data.color ?? '#ffb648';
    feet[0] = p.x - p.vx * back; feet[1] = found.y + 0.02; feet[2] = p.z - p.vz * back;
    spark.dir[0] = -p.vx / speed; spark.dir[1] = 0.45; spark.dir[2] = -p.vz / speed;
    spark.count = 2 + Math.min(6, speed * 0.3); spark.scale = 0.7 + Math.min(0.5, speed / 40);
    app.fx.burst('motion:grind', feet, spark);
  }

  /** Feet stand along the rail, wherever the eyes look, and the whole figure follows slopes and leans into bends. The kernel places it anew every frame. */
  function stand(r, dt) {
    const { p } = r, line = found.line.at(found.s, found), along = p.vx * line.tx + p.vy * line.ty + p.vz * line.tz, object = p.avatar?.object;
    if (Math.abs(along) > 0.3) r.dir = Math.sign(along);
    const goal = Math.atan2(-line.tx * r.dir, -line.tz * r.dir), off = Math.atan2(Math.sin(goal - r.yaw), Math.cos(goal - r.yaw));
    r.yaw += off * (1 - Math.exp(-14 * dt));
    if (object) object.rotation.set(Math.asin(Math.max(-1, Math.min(1, line.ty * r.dir))), r.yaw, p.me ? app.player.lean * 0.8 : 0, 'YXZ');
  }

  /** The wheels sit on the wire, the strap goes from there to wherever the hand of this figure is. */
  function carry(r) {
    const { p } = r;
    if (!r.trolley) { r.trolley = trolley(app.props.kit); stage.add(r.trolley); app.engine.lit(r.trolley); }
    const t = r.trolley, { strap, grip } = t.userData;
    found.line.at(found.s, found);
    wire.set(found.x, found.y, found.z); way.set(found.tx, found.ty, found.tz);
    t.position.copy(wire);
    t.quaternion.setFromRotationMatrix(wheel.lookAt(NONE, way, UP));
    if (p.avatar) p.avatar.anchor('handR').getWorldPosition(hand); else hand.set(p.x, p.y + 1.7, p.z);
    if (p.avatar) {                                              // the figure hangs so that its hand, not its middle, is under the wire
      const { position } = p.avatar.object;
      position.x += wire.x - hand.x; position.z += wire.z - hand.z;
      hand.x = wire.x; hand.z = wire.z;
    }
    pull.copy(hand).sub(wire);
    const long = Math.min(0.9, Math.max(0.12, pull.length()));
    straight.copy(t.quaternion).invert();
    turned.setFromUnitVectors(DOWN, pull.normalize());
    strap.quaternion.copy(straight).multiply(turned);
    strap.scale.y = long;
    grip.position.copy(pull).multiplyScalar(long).applyQuaternion(straight);
  }

  app.engine.onUpdate(dt => {
    frame++;
    const all = app.players.all();
    for (let i = 0; i < all.length; i++) {
      const p = all[i], grinds = p.mode === 'grind';
      if ((!grinds && p.mode !== 'hook') || (!p.me && p.distance > SHOWN)) continue;
      if (!app.physics.colliders.lineNear(p.x, p.y + (grinds ? 0 : RIDE.hang), p.z, 1.3, found, grinds ? 'rail' : 'wire')) continue;       // on a coin line, not on a wire
      let r = riders.get(p.id);
      if (r && (r.mode !== p.mode || r.p !== p)) { alight(r); r = null; }
      r ??= board(p);
      r.frame = frame;
      const speed = Math.hypot(p.vx, p.vy, p.vz);
      sing(r, speed);
      if (grinds) { shower(r, speed, dt); stand(r, dt); } else carry(r);
      if (p.me && (buzz += dt) > 0.12) { buzz = 0; motion.rumble(0, Math.min(0.35, speed / 60), 130); }
    }
    for (const r of riders.values()) if (r.frame !== frame) alight(r);
    if (frame % 15 === 0) for (const rec of drawn.values()) rec.object.visible = rec.at.distanceTo(eye) - rec.r < SEEN;
    watch();
  }, ORDER.CAMERA + 1);

  /** Blocks under a line come and go, and far away they arrive later than the line does: its posts follow. One line at a time. */
  function watch() {
    const now = performance.now();
    if (!drawn.size || now - checked < CHECK_MS) return;
    checked = now;
    let i = cursor++ % drawn.size;
    for (const rec of drawn.values()) {
      if (i--) continue;
      if (rec.at.distanceTo(eye) - rec.r > SEEN || !changedGround(rec)) return;
      draw(rec, app.props.kit);
      return;
    }
  }
  const changedGround = ({ prop, asked }) => asked.some(([at, was]) => { const h = probe(prop, ...at); return h === null || was === null ? h !== was : Math.abs(h - was) > 0.05; });
}
