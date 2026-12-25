// Every cart as one sees it, mine and all others: the model on its wheels, how it leans, squats and rocks, and the driver in it, whichever way up. Owner: W14.1.
//
// How a cart moves is read from its place and its speed alone, so a friend's cart drifts, leans and lands on my screen exactly like my own.
import { ORDER } from '../../../../shared/constants.js';
import { CART, MSG } from '../../shared/ids.js';
import { DRIVE, FEEL } from '../../shared/defs/drive.js';
import { axesOf } from '../../shared/ribbon.js';
import { createCrew } from './crew.js';

const SHADE = 20;                            // metres from the lens to where another cart throws a shadow while one drives
const CLEAR = [1.6, 4];                      // metres from the lens: from the second on a cart thins out, at the first it is gone
const HIDES = { left: 0.3, beside: [0.9, 1.9], before: [1, 2] };        // a cart between the lens and mine: what is left of it; metres from that line, and before my cart, over which this begins
const WHEEL = 0.26;                         // metres, the radius
const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
const ease = (k, dt) => 1 - Math.exp(-k * dt);

export function createBodies(race, drive, effects) {
  const { app } = race, { THREE } = app.engine, { ents, players } = app, carts = new Set(), seated = new Set(), crew = createCrew(race, drive);
  const manned = ent => ent.owner || ent.state.house;      // somebody sits in it, a person or a driver of the house
  const q = new THREE.Quaternion(), seat = new THREE.Vector3(), ax = {};

  // ── the model ───────────────────────────────────────────────────────────
  const textOf = look => JSON.stringify(look ?? null);
  function dress(ent) {
    const { data } = ent, look = textOf(ent.state.look);
    if (data.model && look === data.look) return;
    let model;
    try { model = race.garage.model(ent.state.look); } catch (err) { app.log.error('A cart could not be built', err); if (data.model) return; model = plain(); }
    if (data.model) { data.model.object.removeFromParent(); data.model.dispose?.(); }
    data.model = model; data.look = look; data.lit = -1;
    for (const w of model.wheels ?? []) w.rotation.order = 'YXZ';                    // first it rolls, then it steers
    data.tilt.add(model.object);
  }
  /** Something to sit in, should the garage ever fail. */
  function plain() {
    const { kit } = app.props, object = kit.box(1.4, 0.5, 2.1, kit.mat({ color: '#ff7a3d', rough: 0.4 }), [0, 0.45, 0]);
    return { object, wheels: [], glow() {}, dispose() {} };
  }

  ents.type(CART, {
    create(ent) {
      const { data } = ent;
      data.shell = new THREE.Group(); data.tilt = new THREE.Group();
      data.shell.add(data.tilt);
      data.sense = { known: false, fx: 0, fy: 0, fz: -1, ux: 0, uy: 1, uz: 0, sink: 0, speed: 0, turn: 0, off: 0, sliding: 0, drift: 0, held: 0, boost: false, boosted: false };
      data.roll = data.pitch = data.squat = data.squatSpeed = data.spin = 0; data.steer = 0;
      dress(ent);
      crew.sit(ent);
      // Not `use` of the entity type: that one cannot be switched off while somebody sits in it.
      data.off = app.interact.add({
        id: `race.cart.${ent.id}`, label: 'Take a seat', range: 3.6, at: () => [ent.x, ent.y + 0.8, ent.z],
        enabled: () => !manned(ent) && !drive.active && app.player.mode !== 'seat', run: () => { app.ui.closeAll(); race.ask(MSG.sit, { id: ent.id }); },
      });
      carts.add(ent);
      return data.shell;
    },
    dispose(ent) {
      carts.delete(ent);
      ent.data.off?.();
      effects.forget(ent);
      crew.rise(ent);
      ent.data.model?.dispose?.();
      unhide(ent);
      drive.gone(ent);
    },
    state(ent, patch) { if (!patch || 'look' in patch) dress(ent); crew.state(ent, patch); },
    update(ent, dt) {
      read(ent, dt);
      move(ent, Math.min(dt, 0.1));
      thin(ent);
      crew.frame(ent, dt);
      effects.trail(ent, dt);
      ent.data.model.update?.(dt, ent);
    },
  });

  // ── what it is doing ────────────────────────────────────────────────────
  /** Speed, turning, sliding, pushing and landing of any cart, from what everybody knows about it. */
  function read(ent, dt) {
    const m = ent.data.sense, own = ent.id === drive.id ? drive.cart : null;
    axesOf(ent.q, ax);
    const { tx, ty, tz, ux, uy, uz } = ax, speed = Math.hypot(ent.vx, ent.vy, ent.vz), ahead = ent.vx * tx + ent.vy * ty + ent.vz * tz, sink = ent.vx * m.ux + ent.vy * m.uy + ent.vz * m.uz;
    const step = Math.max(dt, 0.004);
    m.hit = 0;
    if (m.known) {
      // Turning about its own axis: how far the nose went to the left since the last look.
      const left = (m.fy * tz - m.fz * ty) * ux + (m.fz * tx - m.fx * tz) * uy + (m.fx * ty - m.fy * tx) * uz, rate = Math.asin(clamp(left, -1, 1)) / step;
      m.turn += (clamp(rate, -4, 4) - m.turn) * ease(14, dt);
      m.pull = clamp((ahead - m.speed) / step, -45, 45);
      if (own ? own.landed > 2 : m.sink < -5 && sink > m.sink + 4) m.hit = own ? own.landed : sink - m.sink;
    } else m.pull = 0;
    // The angle between the way it slides and the way it looks, positive when it slides to the left of its nose.
    m.off = speed > 3 && ahead > 0 ? Math.atan2((ty * ent.vz - tz * ent.vy) * ux + (tz * ent.vx - tx * ent.vz) * uy + (tx * ent.vy - ty * ent.vx) * uz, ahead) : 0;
    m.sliding = own ? own.slip * (own.on === 'air' ? 0 : 1) : clamp(Math.abs(m.off) / 0.6, 0, 1);
    m.held = own ? own.charge : m.sliding > 0.42 && speed > FEEL.drift.from ? Math.min(1, m.held + dt / FEEL.drift.full * 0.85) : 0;
    m.drift = own ? own.drift : m.held > 0.08 ? Math.sign(m.off) || 1 : 0;
    m.boost = own ? own.boost > 0 : speed > DRIVE.top + 3.2 && ahead > 0 && m.pull > -3;
    m.fx = tx; m.fy = ty; m.fz = tz; m.ux = ux; m.uy = uy; m.uz = uz; m.speed = ahead; m.sink = sink; m.pace = speed; m.known = true;
  }

  /** Leans, squats and rolls the wheels. */
  function move(ent, dt) {
    const { data } = ent, { model, tilt, sense: m } = data, own = ent.id === drive.id ? drive.cart : null;
    // Out of the bend, nose up on the pedal. Whoever stands still with somebody in it rocks a little: that is what it was made for.
    const idle = manned(ent) && m.pace < 0.4 ? Math.sin(app.engine.time * 3.1 + ent.netId) * 0.022 : 0;
    const roll = clamp(-m.turn * m.pace * 0.0026, -0.13, 0.13) + (m.drift ? m.off * 0.16 : 0), pitch = clamp(m.pull * 0.0036, -0.075, 0.085) + idle;
    data.roll += (roll - data.roll) * ease(9, dt); data.pitch += (pitch - data.pitch) * ease(8, dt);
    if (m.hit) data.squatSpeed += Math.min(4.2, m.hit * 0.3);
    const h = Math.min(dt, 0.035);
    data.squatSpeed += (-data.squat * 260 - data.squatSpeed * 15) * h; data.squat = clamp(data.squat + data.squatSpeed * h, -0.12, 0.2);
    tilt.rotation.set(data.pitch, 0, data.roll);
    tilt.scale.set(1 + data.squat * 0.4, 1 - data.squat, 1 + data.squat * 0.4);

    data.spin = (data.spin - m.speed * dt / WHEEL) % (Math.PI * 2);
    const steer = clamp(m.drift ? m.off * 0.9 : own ? -own.steer * 0.46 : m.turn * 2.6 / Math.max(5, m.pace), -0.55, 0.55);
    data.steer += (steer - data.steer) * ease(16, dt);
    const { wheels } = model;
    if (wheels) for (let i = 0; i < wheels.length; i++) { wheels[i].rotation.x = data.spin; if (i < 2) wheels[i].rotation.y = data.steer; }

    const lit = m.boost ? 1 : m.drift ? 0.25 + 0.6 * m.held : manned(ent) ? 0.25 : 0.12;
    if (Math.abs(lit - data.lit) > 0.02) { data.lit = lit; model.glow?.(lit); }
  }

  const part = (v, [from, to]) => clamp((v - from) / (to - from), 0, 1);
  /** 1 for a cart that leaves mine to be seen, less for one that stands right before it. dx, dy, dz: from the lens to it, d: how far that is. */
  function seenPast(eye, dx, dy, dz, d) {
    const mine = drive.drawn, x = mine.x - eye.x, y = mine.y + 0.7 - eye.y, z = mine.z - eye.z, far = Math.hypot(x, y, z) || 1, along = (dx * x + dy * y + dz * z) / far;
    return 1 - (1 - HIDES.left) * part(far - along, HIDES.before) * (1 - part(Math.sqrt(Math.max(0, d * d - along * along)), HIDES.beside));
  }
  /** Whoever drives so close behind me that they would fill the picture, or hide my own cart, thins out, and their driver steps out of it. */
  function thin(ent) {
    const { data } = ent, eye = app.engine.camera.position, dx = ent.x - eye.x, dy = ent.y + 0.7 - eye.y, dz = ent.z - eye.z, d = drive.active && ent.id !== drive.id ? Math.hypot(dx, dy, dz) : Infinity;
    data.model.shade?.(d < SHADE || d === Infinity);
    const k = d < 12 ? Math.min(part(d, CLEAR), seenPast(eye, dx, dy, dz, d)) : 1;
    if (k === 1 && !data.thinned) return;
    data.thinned = k < 1;
    data.model.fade?.(k, k < 1 ? d : 0);
    crew.hide(ent, k < 0.75);                                                          // a figure cannot thin out, and a head right before the lens is all one sees
    const p = k < 0.75 && ent.owner ? players.get(ent.owner) : null;
    if (p === (data.unseen ?? null)) return;
    unhide(ent);
    if (p) { p.avatar.visible(false); data.unseen = p; }
  }
  function unhide(ent) { ent.data.unseen?.avatar?.visible(true); ent.data.unseen = null; }

  // ── the drivers ─────────────────────────────────────────────────────────
  /** Drivers sit in their carts, whichever way up these are. The figures are the kernel's, only their place is ours. */
  app.engine.onUpdate(() => {
    const [right, high, back] = DRIVE.seat;
    for (const ent of carts) {
      const p = ent.owner ? players.get(ent.owner) : null;
      if (!p || p.mode !== 'seat' || !ent.data.tilt) continue;
      const o = p.avatar.object, { tilt } = ent.data;
      q.set(ent.q[0], ent.q[1], ent.q[2], ent.q[3]);
      seat.set(right, high * tilt.scale.y, back).applyQuaternion(tilt.quaternion).applyQuaternion(q);
      o.position.set(ent.x + seat.x, ent.y + seat.y, ent.z + seat.z);
      o.quaternion.copy(q).multiply(tilt.quaternion);
      o.rotateZ(clamp(ent.data.sense.turn * 0.09, -0.16, 0.16));                     // people lean into a bend, carts out of it
      seated.add(p);
    }
    for (const p of seated) if (p.mode !== 'seat' || !sits(p)) { p.avatar.object.rotation.set(0, p.yaw, 0); seated.delete(p); }
  }, ORDER.ENTITIES + 5);
  function sits(p) { for (const ent of carts) if (ent.owner === p.id) return true; return false; }
  app.bus.on('world:leave', () => { for (const p of seated) p.avatar.object?.rotation.set(0, p.yaw, 0); seated.clear(); });

  return { carts };
}
