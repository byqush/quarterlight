// The wires as one sees them: which machines stand here, what the crosshair rests on, the cable in the hand. Everything it adds to the
// picture lives between open() and close(). Keys, words and messages are the business of client/wiring.js.
import { ORDER } from '../../../../shared/constants.js';
import { KIND_COLOR, wireKey, wiresOf } from '../../shared/ports.js';
import { createCables } from './cables.js';
import { isArea, pairs, sizeOf } from './words.js';

const FAR = 70;                          // metres one can reach for a machine
const HAND = 9;                          // metres a loose cable reaches when nothing is there
const LOOK_EVERY = 3;                    // frames between two looks for what the crosshair rests on
const CORE = 0.9;                        // an area is taken hold of at a cube on its floor
const AIRY = 1.6;                        // a lamp larger than this is mostly air: it is taken hold of at its post and at its light
const BULB_R = 0.4;
const LAMPS_NEAR = 30;                   // metres in which lamps without a wire say that they would take this one
const PAPER = '#f5ecdd', BULB = '#ffd27a', ROSE = '#ff4f7b';

export function createView(app, tools, { changed }) {
  const { engine, bus } = app, cables = createCables(app), forward = new engine.THREE.Vector3();
  const o = [0, 0, 0], d = [0, 0, 0], from = [0, 0, 0], tip = [0, 0, 0], hand = [0, 0, 0];
  const machines = [], byId = new Map(), wires = new Map(), offs = [];
  let on = false, dirty = false, frameNo = 0, aimed = null, wire = null, thing = null, source = null, hot = null, tipFloor = 0, reach = HAND, seenYaw = NaN, seenPitch = NaN, seenX = NaN, seenY = NaN, seenZ = NaN;

  // ── what stands here ────────────────────────────────────────────────────
  const place = (m, x, y, z, out) => {
    const { prop } = m, c = Math.cos(prop.yaw), s = Math.sin(prop.yaw), k = prop.scale || 1;
    out[0] = prop.x + (x * c + z * s) * k; out[1] = prop.y + y * k; out[2] = prop.z + (z * c - x * s) * k;
    return out;
  };

  function measure(prop) {
    const def = app.reg.props.get(prop.type), gadget = tools.gadgets.def(prop.type), size = sizeOf(def, prop.data), area = isArea(def), k = prop.scale || 1;
    const m = { id: prop.id, prop, def: gadget, area, size, z: def.mount === 'wall' ? size[2] / 2 : 0, middle: [0, 0, 0], half: [0, 0, 0], boxes: null, wired: false };
    place(m, 0, (area ? CORE : size[1]) / 2, m.z, m.middle);
    for (let a = 0; a < 3; a++) m.half[a] = Math.max(0.3, (area ? CORE / 2 : size[a] / 2 + 0.08) * k);
    m.boxes = [m];
    if (gadget.lamp && Math.max(...size) > AIRY && Array.isArray(def.colliders) && def.colliders.length) {
      m.boxes = def.colliders.map(({ c, h }) => ({ middle: place(m, ...c, [0, 0, 0]), half: h.map(v => Math.max(0.2, v * k)) }));
      if (def.light?.at) m.boxes.push({ middle: place(m, ...def.light.at, [0, 0, 0]), half: [BULB_R * k, BULB_R * k, BULB_R * k] });
    }
    return m;
  }

  /** Where the cable of a port is plugged in: side by side on top of the machine, always at the same place. */
  function plug(m, side, id, out = [0, 0, 0]) {
    const { ins, outs } = m.def, n = ins.length + outs.length, i = side === 'in' ? ins.findIndex(p => p.id === id) : ins.length + outs.findIndex(p => p.id === id);
    const [w, h] = m.area ? [CORE, CORE] : m.size, step = Math.min(0.17, w * 0.8 / Math.max(1, n));
    return place(m, (i - (n - 1) / 2) * step, Math.max(0.16, Math.min(h, 3.4)) + 0.05, m.z, out);
  }

  function rebuild() {
    dirty = false;
    machines.length = 0;
    byId.clear();
    wires.clear();
    for (const prop of tools.gadgets.all()) { const m = measure(prop); machines.push(m); byId.set(prop.id, m); }
    const list = [];
    for (const a of machines) for (const w of wiresOf(a.prop.data)) {
      const b = byId.get(w.to), out = a.def.outs.find(p => p.id === w.o);
      if (!b || !out || !b.def.ins.some(p => p.id === w.i)) continue;                // its other end was taken away
      const key = wireKey(a.id, w);
      wires.set(key, { key, from: a.id, out: w.o, to: b.id, in: w.i });
      a.wired = b.wired = true;
      list.push({ key, a: plug(a, 'out', w.o), b: plug(b, 'in', w.i), floor: (a.prop.y + b.prop.y) / 2, color: KIND_COLOR[out.kind] });
    }
    cables.set(list);
    if (aimed) aimed = byId.get(aimed.id) ?? null;
    if (wire) wire = wires.get(wire.key) ?? null;
    if (hot && !wires.has(hot)) hot = null;
    if (source) {
      const m = byId.get(source.id);
      if (m) source.machine = m; else { source = null; cables.drop(); bus.emit('logic:lost', {}); }
    }
    mark();
    changed();
  }

  /** The corners around the machines. While a cable is in the hand they say who could take it. */
  function mark() {
    const list = [];
    for (const m of machines) {
      let color = PAPER, power = 0.55;
      // A street full of lamps is no field of machines: one that has never seen a wire keeps quiet until somebody looks at it, or stands near with a wire that fits.
      const quiet = m.def.lamp && !m.wired && m !== aimed && source?.id !== m.id;
      if (quiet && !(source && Math.hypot(m.prop.x - app.player.x, m.prop.z - app.player.z) < LAMPS_NEAR)) continue;
      if (source?.id === m.id) { color = source.color; power = 1.7; } else if (source) {
        const fits = pairs(source.machine.def, m.def, source.port).length > 0;
        if (quiet && !fits) continue;
        if (m === aimed) { color = fits ? BULB : ROSE; power = 1.5; } else power = fits ? 0.85 : 0.14;
      } else if (m === aimed) { color = BULB; power = 1.5; }
      const k = m.prop.scale || 1, { yaw } = m.prop;
      list.push({ at: m.middle, yaw, size: m.area ? [CORE * k, CORE * k, CORE * k] : m.size.map(v => v * k + 0.14), color, power });
      if (m.area) list.push({ at: place(m, 0, m.size[1] / 2, 0, [0, 0, 0]), yaw, size: m.size.map(v => v * k), color, power: power * 0.7 });
    }
    cables.frames(list);
    cables.dim(source !== null);
    cables.hot(source ? null : hot ?? wire?.key ?? null);
  }

  // ── what the crosshair rests on ─────────────────────────────────────────
  /** Metres along the line of sight to one box of a machine, or Infinity. */
  function touch({ middle, half }, yaw, near) {
    const c = Math.cos(yaw), s = Math.sin(yaw), x = o[0] - middle[0], y = o[1] - middle[1], z = o[2] - middle[2];
    let t0 = near, t1 = FAR;
    for (let a = 0; a < 3; a++) {
      const p = a === 0 ? x * c - z * s : a === 1 ? y : x * s + z * c, v = a === 0 ? d[0] * c - d[2] * s : a === 1 ? d[1] : d[0] * s + d[2] * c, h = half[a];
      if (Math.abs(v) < 1e-7) { if (Math.abs(p) > h) return Infinity; continue; }
      const q = (-h - p) / v, r = (h - p) / v;
      t0 = Math.max(t0, Math.min(q, r)); t1 = Math.min(t1, Math.max(q, r));
      if (t0 > t1) return Infinity;
    }
    return t0;
  }

  function look() {
    const cam = engine.camera, { player } = app;
    forward.set(0, 0, -1).applyQuaternion(cam.quaternion);
    d[0] = forward.x; d[1] = forward.y; d[2] = forward.z;
    o[0] = cam.position.x; o[1] = cam.position.y; o[2] = cam.position.z;
    const near = Math.max(0, (player.x - o[0]) * d[0] + (player.y + 1.5 - o[1]) * d[1] + (player.z - o[2]) * d[2] - 0.2);      // nothing between the camera and the shoulder
    for (let a = 0; a < 3; a++) from[a] = o[a] + d[a] * near;
    const wall = app.voxels.world?.raycast(from, d, FAR), far = wall ? wall.t + near + 0.35 : FAR;
    let best = null, at = far;
    for (let i = 0; i < machines.length; i++) {
      const { boxes, prop } = machines[i];
      for (let j = 0; j < boxes.length; j++) { const t = touch(boxes[j], prop.yaw, near); if (t < at) { at = t; best = machines[i]; } }
    }
    const cable = best || source ? null : cables.pick(o, d, near, far), other = best || !source ? null : app.physics.ray(from, d, FAR)?.prop ?? null;
    reach = Math.min(near + HAND, wall ? wall.t + near - 0.05 : FAR);
    if (best === aimed && cable?.key === wire?.key && other === thing) return;
    aimed = best;
    thing = other;
    wire = cable ? wires.get(cable.key) : null;
    mark();
    changed();
  }
  function lookAway() { if (aimed || wire || thing) { aimed = wire = thing = null; mark(); changed(); } }

  function frame() {
    if (dirty) rebuild();
    cables.frame();
    const { camera } = engine, q = camera.quaternion, p = camera.position, busy = app.ui.anyOpen() || tools.placer.active;
    if (busy) lookAway();
    else if (frameNo++ % LOOK_EVERY === 0 && (q.x !== seenPitch || q.y !== seenYaw || p.x !== seenX || p.y !== seenY || p.z !== seenZ || frameNo % 30 < LOOK_EVERY)) {
      seenPitch = q.x; seenYaw = q.y; seenX = p.x; seenY = p.y; seenZ = p.z;
      look();
    }
    if (!source) return;
    if (busy) { cables.drop(); return; }
    // The cable in the hand: one end in its machine, the other at the crosshair, or already where a click would plug it in.
    if (source.plan?.target !== aimed) source.plan = plan();
    const { target, end } = source.plan;
    if (target && end) { tip[0] += (end[0] - tip[0]) * 0.35; tip[1] += (end[1] - tip[1]) * 0.35; tip[2] += (end[2] - tip[2]) * 0.35; tipFloor = target.prop.y; } else {
      forward.set(0, 0, -1).applyQuaternion(q);
      hand[0] = p.x + forward.x * reach; hand[1] = p.y + forward.y * reach; hand[2] = p.z + forward.z * reach;
      for (let a = 0; a < 3; a++) tip[a] += (hand[a] - tip[a]) * 0.6;
      tipFloor = Math.min(source.machine.prop.y, tip[1] - 0.3);
    }
    const floor = (source.machine.prop.y + tipFloor) / 2, start = source.plan.start ?? source.start;
    if (source.plan.back) cables.hold(tip, start, floor, source.plan.color); else cables.hold(start, tip, floor, source.plan.color);
  }

  /** What a click on the aimed machine would do to the loose cable. */
  function plan() {
    if (!aimed || aimed.id === source.id) return { target: aimed, end: null, start: null, back: source.side === 'in', color: source.color };
    const [best] = pairs(source.machine.def, aimed.def, source.port);
    if (!best) return { target: aimed, end: null, start: null, back: source.side === 'in', color: ROSE };
    return {
      target: aimed, best, back: best.flip, color: KIND_COLOR[best.kind],
      start: plug(source.machine, best.flip ? 'in' : 'out', best.flip ? best.i : best.o), end: plug(aimed, best.flip ? 'out' : 'in', best.flip ? best.o : best.i),
    };
  }

  const view = {
    get on() { return on; },
    get machine() { return aimed; },
    get wire() { return wire; },
    get source() { return source; },
    /** While a wire is in the hand: the thing one looks at that takes none, or null. */
    get thing() { return thing; },
    get machines() { return machines; },
    /** How many machines stand here. A lamp counts from its first wire on. */
    get count() { let n = 0; for (const m of machines) if (!m.def.lamp || m.wired) n++; return n; },
    get wires() { return wires; },
    machineOf: id => byId.get(id) ?? null,
    cables,

    open() {
      if (on) return;
      on = true;
      cables.open();
      const env = engine.env.get(), touched = ({ prop }) => { if (tools.gadgets.def(prop.type)) dirty = true; };
      offs.push(
        engine.env.override('logic.wires', { ambient: env.ambient * 0.62, sunPower: env.sunPower * 0.55 }, { fade: 0.35, priority: 5 }),
        bus.on('prop:add', touched), bus.on('prop:update', touched), bus.on('prop:remove', touched),
        app.net.on('logic.flow', ({ wires: ran }) => { for (const [a, out, b, input] of ran) cables.flash(wireKey(a, { o: out, to: b, i: input })); }),
        engine.onUpdate(frame, ORDER.UI + 5),
      );
      rebuild();
    },
    close() {
      if (!on) return;
      on = false;
      for (const off of offs.splice(0)) off();
      cables.close();
      machines.length = 0;
      byId.clear();
      wires.clear();
      aimed = wire = thing = source = hot = null;
      dirty = false;
      seenX = NaN;
    },
    /** Takes the end of a cable into the hand. port: { side, id } when it has to be this one. */
    grab(m, port = null) {
      const side = port?.side ?? (m.def.outs.length ? 'out' : 'in'), id = port?.id ?? m.def[side === 'out' ? 'outs' : 'ins'][0].id, p = m.def[side === 'out' ? 'outs' : 'ins'].find(q => q.id === id);
      source = { id: m.id, machine: m, side, port, color: KIND_COLOR[p.kind], start: plug(m, side, id), plan: null };
      for (let a = 0; a < 3; a++) tip[a] = source.start[a];
      wire = null;
      mark();
      changed();
    },
    release() {
      if (!source) return;
      source = thing = null;
      cables.drop();
      mark();
      changed();
    },
    /** Makes one wire stand out, for example while its line in the settings has the focus. */
    point(key) { if (on && hot !== key) { hot = key; mark(); } },
    /** Shows a change of the wires before the next frame would. */
    now() { if (on && dirty) rebuild(); },
  };
  return view;
}
