// The drivers of the house as one sees them: they sit in their carts, look round, lean into bends and throw up an arm at the finish, they wear the plate of people of the house, and
// what they say stands beside them for a moment. Who drives where and what is said, only the server decides (state.house, .say, .sayAt and .up of a cart). Owner: f-drivers.
import { ORDER } from '../../../../shared/constants.js';
import { driverOf } from '../../shared/defs/drivers.js';
import { DRIVE } from '../../shared/defs/drive.js';

const PLATE = { grid: [3.4, 26], road: [8, 30] };       // metres from the lens in which a plate can be read: nearer it would cover what one came to see
const SAID = [4.5, 45], READ = 2600, LETTER = 45;      // metres for a bubble; ms it stays, and more for every letter
const MIDDLE = 0.16, ASIDE = 0.17;                     // parts of the window: in the middle one looks for the road, so words step aside there
const EDGE = [0.3, 0.74];                              // parts of the window: words from behind, beside the middle and down from the top
const SMALL = [92, 30], LARGE = [112, 50];             // pixels one plate takes, on a small and on a large screen
const OVER = 2.35;                                     // metres over the ground of the cart
const NOTICE = 16;                                     // metres in which they look at somebody
const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);

export function createCrew(race, drive) {
  const { app } = race, { h, root } = app.ui, { THREE, camera } = app.engine, all = new Map(), at = new THREE.Vector3(), layer = h('div.layer.is-hud.race-crew-layer', { 'aria-hidden': 'true' });
  root.prepend(layer);
  // One arm straight up and a fist that shakes. The cheer of the platform needs the whole body, and whoever sits cannot do that one.
  const { B, SMILE, OPEN, BROW, set, add, arm } = app.avatars.pose;
  app.avatars.emote('race:arm', { title: 'Arm up', ms: 2600, run(p, t) {
    arm(p, 1, 0.1, 2.75 + Math.sin(t * 13) * 0.14, 0.2, 0, 0.12);
    set(p, B.handR, 0, -0.4, 0); add(p, B.head, 0.14, 0, 0.06); add(p, B.chest, 0.05, 0, 0.06);
    p[SMILE] = 1; p[OPEN] = 0.7; p[BROW] = 1;
  } });

  /** A driver takes their place in a cart that has just been drawn: ent.data.tilt is there. */
  function sit(ent) {
    const who = driverOf(ent.state.house);
    if (!who || all.has(ent)) return;
    const avatar = app.avatars.create(who.look, { name: who.name }), [right, high, back] = DRIVE.seat;
    avatar.object.position.set(right, high, back);
    ent.data.tilt.add(avatar.object);
    const line = h('span'), words = h('p.race-crew-said', { style: { '--who': who.color } }, h('b', null, who.name.split(' ')[0]), line), sign = h('div.race-crew-sign', null, h('b', null, who.name), h('span', null, who.trade)), el = h('div.race-crew', null, words, sign);
    layer.append(el);
    all.set(ent, { ent, who, avatar, el, words, line, sign, plate: false, said: false, named: false, text: '', until: 0, x: NaN, y: NaN, yaw: 0, motion: { mode: 'seat', speed: 0, vy: 0, flags: 1, yaw: 0, pitch: 0 }, old: 0, glance: 0, next: 1 + (ent.netId % 5) * 0.6, up: ent.state.up });
    if (app.engine.time > 1 && ent.vx === 0) app.fx.burst('dust', [ent.x, ent.y + 0.3, ent.z], { count: 14 });
  }
  function rise(ent) {
    const c = all.get(ent);
    if (!c) return;
    all.delete(ent);
    c.avatar.dispose(); c.el.remove();
    app.fx.burst('dust', [ent.x, ent.y + 0.5, ent.z], { count: 18 });
  }
  function state(ent, patch) {
    const c = all.get(ent);
    if (!c || !patch) return;
    if (patch.say && 'sayAt' in patch) { c.text = patch.say; c.until = patch.sayAt + READ + c.text.length * LETTER; c.line.textContent = c.text; }
    if (patch.up && patch.up !== c.up) { if (!c.up) race.garage.horn?.(ent.state.house); c.up = patch.up; c.avatar.play('race:arm'); }
  }

  /** Where they look: at whoever is close, else into the bend, and now and then simply round. Whoever sleeps hangs their head until it is time. */
  function look(c, dt, asleep) {
    const { ent, who, motion } = c, m = ent.data.sense, mine = drive.drawn;
    let yaw = clamp(m.turn * 0.5, -0.7, 0.7), pitch = 0;
    c.next -= dt;
    if (c.next < 0) { c.glance = c.glance ? 0 : (Math.sin(ent.netId * 7.3 + app.engine.time) > 0 ? 1 : -1) * (who.temper.wild ? 1.1 : 0.75); c.next = c.glance ? 0.7 : who.temper.wild ? 1.4 : 2.6; }
    if (drive.active) {
      const dx = mine.x - ent.x, dy = mine.y - ent.y, dz = mine.z - ent.z, d = Math.hypot(dx, dy, dz);
      if (d < NOTICE && d > 0.5 && (c.glance || m.pace < 1)) yaw = Math.atan2(-(dx * -m.fz + dz * m.fx), dx * m.fx + dy * m.fy + dz * m.fz); else yaw += c.glance;
    } else yaw += c.glance;
    if (asleep) { yaw = 0.25; pitch = -1.1 + Math.sin(app.engine.time * 1.6) * 0.06; }
    c.yaw += (clamp(yaw, -1.25, 1.25) - c.yaw) * (1 - Math.exp(-7 * dt));
    motion.pitch += (pitch - motion.pitch) * (1 - Math.exp(-(asleep ? 2 : 9) * dt));
    motion.yaw = c.old > 0.6 ? c.yaw : 0;                                               // the body looks where the cart looks, and only then the head may turn
    c.old += dt;
  }
  /** Once per frame and cart, after its model has been moved. */
  function frame(ent, dt) {
    const c = all.get(ent);
    if (!c) return;
    const m = ent.data.sense, asleep = !!c.who.temper.sleeps && m.pace < 1 && !c.up;
    look(c, Math.min(dt, 0.1), asleep);
    c.avatar.object.rotation.set(0, c.motion.yaw, 0);
    c.avatar.object.rotateZ(clamp(m.turn * 0.09, -0.16, 0.16));                        // people lean into a bend, carts out of it
    c.avatar.motion(c.motion);
    c.avatar.update(dt);
  }

  // ── plates and words ────────────────────────────────────────────────────
  const flag = (c, key, el, on) => { if (c[key] !== on) { c[key] = on; el.classList.toggle(key === 'named' ? key : 'on', on); } };
  /** Two plates never lie on each other: whoever took the cart later has theirs above. */
  function clear(c, x, y, [w, h]) {
    for (const o of all.values()) { if (o === c) break; if ((o.plate || o.said) && Math.abs(o.x - x) < w && Math.abs(o.y - y) < h) y = o.y - h; }
    return y;
  }
  const right = new THREE.Vector3();
  /** Are they to the left (-1) or to the right (1) of where one looks? */
  function sideOf(ent) { right.setFromMatrixColumn(camera.matrixWorld, 0); return (ent.x - camera.position.x) * right.x + (ent.y - camera.position.y) * right.y + (ent.z - camera.position.z) * right.z < 0 ? -1 : 1; }
  app.engine.onUpdate(() => {
    if (!all.size) return;
    const wide = innerWidth, high = innerHeight, now = race.now();
    for (const c of all.values()) {
      const { ent } = c, m = ent.data.sense, far = at.set(ent.x + m.ux * OVER, ent.y + m.uy * OVER, ent.z + m.uz * OVER).distanceTo(camera.position), [from, to] = m.pace < 3 ? PLATE.grid : PLATE.road;
      at.project(camera);
      const seen = at.z < 1 && Math.abs(at.x) < 1 && Math.abs(at.y) < 1 && !ent.data.thinned, talks = now < c.until && far < SAID[1], plate = seen && far > from && far < to;
      // Whoever has just been overtaken speaks from behind: their words come in at the lower edge, on their side. On a phone the thumbs are there, so it stays quiet.
      const behind = talks && drive.active && (!seen || far <= SAID[0]) && app.input.device !== 'touch', said = behind || talks && seen && far > SAID[0];
      const px = (at.x + 1) / 2, mid = !behind && m.pace > 3 && said && Math.abs(px - 0.5) < MIDDLE;
      if (said) flag(c, 'named', c.words, c.said && c.named || behind || mid || !plate);       // once there the name stays, or it would flicker
      flag(c, 'plate', c.sign, plate && !behind); flag(c, 'said', c.words, said);
      if (!plate && !said) continue;
      if (behind && !c.behind) c.side = race.run ? sideOf(ent) : -1;             // behind the finish the right edge belongs to what was earned
      c.behind = behind;
      const x = Math.round((behind ? 0.5 + c.side * EDGE[0] : px) * wide), y = behind ? Math.round(EDGE[1] * high) : clear(c, x, Math.round((1 - at.y) * high / 2), wide < 900 ? SMALL : LARGE);
      if (mid !== c.mid) { c.mid = mid; c.words.style.setProperty('--aside', mid ? `${Math.round((px < 0.5 ? -1 : 1) * ASIDE * wide)}px` : '0px'); }
      if (x !== c.x || y !== c.y) { c.x = x; c.y = y; c.el.style.transform = `translate3d(${x}px,${y}px,0) translate(-50%,-100%)`; }
    }
  }, ORDER.CAMERA + 20);

  return { sit, rise, state, frame, hide(ent, on) { all.get(ent)?.avatar.visible(!on); } };
}
