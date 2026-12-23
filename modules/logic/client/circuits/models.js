// The six circuits as things in the world. Each says what it is doing by where something stands, not only by its light:
//   gate      a signal arm that rises            delay    a hand that runs once around
//   clock     a pendulum that swings             counter  a column that grows beside the number
//   memory    a switch that points up or down    dice     a die that shows the last throw
import { BRASS, DIM, FACE, INK, IVORY, LIGHT, PAPER, Print, TILT, enamel, face, glide, head, lamp, shine, stand, still, tint } from './parts.js';

const HEAR = 14;                                 // metres
const TEAL = tint(LIGHT.level), GOLD = tint(LIGHT.pulse), SKY = tint(LIGHT.number);
const middle = prop => [prop.x, prop.y + 0.5, prop.z];

export function models(app) {
  const near = prop => (app.player.x - prop.x) ** 2 + (app.player.y - prop.y) ** 2 + (app.player.z - prop.z) ** 2 < HEAR * HEAR;
  const sound = (prop, id, volume = 0.5, rate = 1) => { if (near(prop)) app.audio.play(id, { at: middle(prop), volume, rate }); };
  /** Puts case, lettering and moving part together. */
  function body(kit, type, parts, print, mover, holder) {
    const { lean, front } = holder ?? face(kit);
    front.add(print.mesh, mover);
    const out = kit.group(still(kit, type, parts), lean);
    out.userData = { print, mover, mat: null, pose: 0, goal: 0 };
    return out;
  }

  // ── gate ────────────────────────────────────────────────────────────────
  const gate = {
    build(kit, data) {
      const mat = lamp(kit), arm = kit.group(kit.join(kit.group(
        kit.box(0.5, 0.075, 0.035, mat, [0.19, 0, 0.03], { bevel: 0.012 }), kit.box(0.1, 0.13, 0.035, mat, [0.43, 0, 0.03], { bevel: 0.012 }), turned(kit.cyl(0.07, 0.07, 0.06, mat, [0, 0, 0.03], 16)))));
      arm.position.set(-0.24, 0.13, 0);
      const print = new Print(app).pane(0, -0.225, 0.62, 0.09).pane(0, -0.06, 0.62, 0.21).word('GATE', -0.15, -0.225, 0.075, PAPER, 0.3).word(data.rule.toUpperCase(), 0.17, -0.225, 0.075, GOLD, 0.24).keep();
      const out = body(kit, 'gate', () => [...stand(kit), head(kit)], print, arm);
      out.userData.mat = mat;
      return out;
    },
    show(b, prop, { on = false, n = 0, of = 0 }, first) {
      const u = b.userData, changed = u.on !== on;
      u.on = on; u.goal = on ? 1 : 0;
      shine(u.mat, LIGHT.level, on ? 1.5 : 0);
      u.print.clear().digits(`${n}/${of}`, 0, -0.06, 0.24, on ? TEAL : n ? PAPER : DIM, 0.6).done();
      if (first) u.pose = u.goal;
      else if (changed) sound(prop, 'relay:click', 0.6, on ? 1.1 : 0.9);
      u.mover.rotation.z = u.pose * 1.05;
    },
    update(b, prop, state, dt) {
      const u = b.userData;
      if (u.pose !== u.goal) u.mover.rotation.z = (u.pose = glide(u.pose, u.goal, dt)) * 1.05;
    },
  };

  // ── delay ───────────────────────────────────────────────────────────────
  const seconds = s => (s >= 100 ? String(Math.ceil(s)) : s.toFixed(1));
  const delay = {
    build(kit) {
      const mat = lamp(kit), hand = kit.group(kit.join(kit.group(kit.box(0.034, 0.2, 0.02, mat, [0, 0.09, 0.03], { bevel: 0.006 }), turned(kit.cyl(0.034, 0.034, 0.05, mat, [0, 0, 0.025], 14)))));
      hand.position.set(-0.115, 0.045, 0);
      const print = new Print(app).pane(0, -0.225, 0.62, 0.085).pane(0, 0.045, 0.62, 0.42).word('DELAY', -0.12, -0.225, 0.07, PAPER, 0.3).word('SEC', 0.2, -0.075, 0.055, PAPER).keep(), out = body(kit, 'delay', () => [...stand(kit), head(kit, { ins: 2 })], print, hand);
      out.userData.mat = mat;
      return out;
    },
    show(b, prop, { n = 0, t0 = null, t1 = null, out = 0 }, first) {
      const u = b.userData, on = t1 !== null;
      if (!first && on && !u.on) sound(prop, 'tape:click', 0.5);
      if (!first && out > (u.out ?? 0)) sound(prop, 'relay:click', 0.7);
      u.on = on; u.out = out; u.t0 = t0; u.t1 = t1; u.n = n; u.text = '';
      shine(u.mat, LIGHT.pulse, on ? 1.6 : 0);
      delay.draw(b, prop);
    },
    draw(b, prop) {
      const u = b.userData, now = u.on ? app.net.now() : 0, left = u.on ? Math.max(0, u.t1 - now) / 1000 : prop?.data.seconds ?? 2, text = seconds(left);
      // At rest the hand hangs down. While a signal waits it runs once around and gives it free at the top.
      u.mover.rotation.z = u.on ? -Math.PI * 2 * Math.min(1, Math.max(0, (now - u.t0) / (u.t1 - u.t0))) : Math.PI;
      if (text === u.text) return;
      u.text = text;
      u.print.clear().put('dial', -0.115, 0.045, 0.4, 0.4, u.on ? GOLD : DIM).digits(text, 0.2, 0.045, 0.17, u.on ? GOLD : PAPER, 0.2);
      if (u.n > 1) u.print.digits(String(u.n), 0.2, 0.18, 0.1, SKY, 0.2);
      u.print.done();
    },
    update(b, prop) { if (b.userData.on) delay.draw(b, prop); },
  };

  // ── clock ───────────────────────────────────────────────────────────────
  const SWING = 0.4, REST = -0.62;
  const clock = {
    build(kit, data) {
      const mat = lamp(kit), arm = kit.group(kit.join(kit.group(
        kit.box(0.022, 0.46, 0.02, mat, [0, 0.23, 0.05], { bevel: 0.004 }), kit.box(0.12, 0.08, 0.05, mat, [0, 0.3, 0.05], { bevel: 0.014 }), kit.ball(0.045, mat, [0, 0.47, 0.05]))));
      const print = new Print(app).pane(0, -0.135, 0.36, 0.2).word('CLOCK', 0, -0.075, 0.07, PAPER, 0.33).digits(String(data.seconds), 0, -0.175, 0.12, GOLD, 0.33);
      for (let i = 0; i < 7; i++) print.put('white', 0, 0.07 + i * 0.06, i % 3 ? 0.07 : 0.13, 0.009, DIM);
      print.done();
      const front = kit.group(), lean = kit.group(front);
      front.position.set(0, 0.36, 0.178);
      front.rotation.x = -0.126;
      const out = body(kit, 'clock', () => tower(kit), print, arm, { lean, front });
      out.userData.mat = mat;
      return out;
    },
    show(b, prop, { on = false, t0 = null }, first) {
      const u = b.userData;
      if (!first && u.on !== undefined && u.on !== on) sound(prop, 'switch:flip', 0.35);
      u.on = on && t0 !== null; u.t0 = t0; u.beat = null;
      shine(u.mat, LIGHT.pulse, u.on ? 1.3 : 0);
      if (first) u.mover.rotation.z = u.pose = u.on ? 0 : REST;
    },
    update(b, prop, state, dt) {
      const u = b.userData;
      if (!u.on) { if (u.pose !== REST) u.mover.rotation.z = u.pose = glide(u.pose, REST, dt, 7); return; }
      const ms = prop.data.seconds * 1000, turn = Math.max(0, app.net.now() - u.t0) / ms, beat = Math.floor(turn);
      u.mover.rotation.z = u.pose = Math.cos(turn * Math.PI) * SWING;                 // at one end exactly when it ticks
      if (u.beat !== null && beat !== u.beat && ms >= 400) sound(prop, 'tape:click', 0.28, beat % 2 ? 1 : 1.12);
      u.beat = beat;
    },
  };
  function tower(kit) {
    const ink = enamel(kit, INK), brass = enamel(kit, BRASS), parts = [taper(kit.box(0.56, 0.8, 0.42, ink, [0, 0.45, 0], { bevel: 0.03 }), 0.8, 0.52)];
    parts.push(kit.box(0.62, 0.06, 0.48, brass, [0, 0.05, 0], { bevel: 0.012 }), kit.box(0.33, 0.035, 0.26, brass, [0, 0.86, 0], { bevel: 0.01 }), kit.cyl(0.03, 0.045, 0.05, brass, [0, 0.9, 0], 10));
    for (const x of [-1, 1]) for (const z of [-1, 1]) parts.push(kit.cyl(0.04, 0.05, 0.04, brass, [x * 0.24, 0.02, z * 0.17], 8));
    const hook = kit.tube([[0.19, 0.5, 0.08], [0.28, 0.54, 0.13], [0.33, 0.62, 0.18], [0.31, 0.69, 0.22]], 0.012, brass);    // where the pendulum rests
    parts.push(hook);
    for (const x of [-1, 1]) { const stud = kit.cyl(0.03, 0.038, 0.05, brass, [x * 0.28, 0.2, 0], 10); stud.rotation.z = -x * Math.PI / 2; parts.push(stud); }
    return parts;
  }

  // ── counter ─────────────────────────────────────────────────────────────
  const RING_MS = 900, COLUMN = 0.44;
  const counter = {
    build(kit) {
      const mat = lamp(kit), column = kit.group(kit.box(0.07, COLUMN, 0.05, mat, [0, COLUMN / 2, 0.02], { bevel: 0.01 }));
      column.position.set(0.27, -0.2, 0);
      const slot = [0.27, 0.02], print = new Print(app).pane(-0.08, 0, 0.48, 0.54).word('COUNTER', -0.08, -0.225, 0.065, PAPER, 0.44).put('white', slot[0], slot[1], 0.1, COLUMN + 0.03, [0.02, 0.02, 0.03]).keep();
      const out = body(kit, 'counter', () => [...stand(kit), head(kit, { ins: 3, outs: 2 })], print, column);
      out.userData.mat = mat;
      return out;
    },
    show(b, prop, { n = 0, full = 0 }, first) {
      const u = b.userData;
      if (first) u.pose = -1;
      else if (full > (u.full ?? 0)) { u.ring = RING_MS / 1000; sound(prop, 'count:go', 0.4); } else if (n !== u.n && !(u.ring > 0)) sound(prop, 'relay:click', 0.5, n > (u.n ?? 0) ? 1.25 : 0.85);
      u.n = n; u.full = full;
      counter.draw(b, prop);
    },
    draw(b, prop) {
      const u = b.userData, target = prop?.data.target ?? 3, n = u.ring > 0 ? target : u.n;      // it stays full for a moment before it starts over
      u.goal = Math.min(1, n / target);
      u.print.clear().digits(String(n), -0.08, 0.1, 0.3, n ? SKY : DIM, 0.46).digits(`/${target}`, -0.08, -0.115, 0.12, PAPER, 0.4).done();
      shine(u.mat, u.ring > 0 ? LIGHT.pulse : LIGHT.number, n ? 1.4 : 0);
      if (u.pose < 0) { u.pose = u.goal; u.mover.scale.y = Math.max(0.03, u.pose); }
    },
    update(b, prop, state, dt) {
      const u = b.userData;
      if (u.ring > 0 && (u.ring -= dt) <= 0) counter.draw(b, prop);
      if (u.pose !== u.goal) u.mover.scale.y = Math.max(0.03, u.pose = glide(u.pose, u.goal, dt, 10));
    },
  };

  // ── memory ──────────────────────────────────────────────────────────────
  const THROW = 0.8;
  const memory = {
    build(kit) {
      const mat = lamp(kit), bat = kit.group(kit.join(kit.group(lying(kit.cyl(0.06, 0.036, 0.27, mat, [0, 0, 0.16], 14)), kit.ball(0.066, mat, [0, 0, 0.3]))));
      bat.position.set(0.09, 0.035, 0.01);
      const print = new Print(app).pane(0, -0.225, 0.62, 0.085).pane(-0.21, 0.035, 0.2, 0.4).word('MEMORY', 0, -0.225, 0.065, PAPER, 0.5).keep();
      const collar = () => { const c = lying(kit.cyl(0.085, 0.12, 0.05, enamel(kit, BRASS), [0.09, 0.035, FACE.d / 2 + 0.02], 18)), lean = kit.group(c); lean.position.y = FACE.y; lean.rotation.x = TILT; return lean; };
      const out = body(kit, 'memory', () => [...stand(kit), head(kit, { ins: 3 }), collar()], print, bat);
      out.userData.mat = mat;
      return out;
    },
    show(b, prop, { on = false }, first) {
      const u = b.userData, changed = u.on !== on;
      u.on = on; u.goal = on ? -THROW : THROW;
      shine(u.mat, LIGHT.level, on ? 1.4 : 0);
      if (first) u.pose = u.goal;
      if (first || changed) u.print.clear().word('ON', -0.21, 0.17, 0.085, on ? TEAL : DIM).word('OFF', -0.21, -0.1, 0.085, on ? DIM : PAPER).done();
      if (!first && changed) sound(prop, 'switch:flip', 0.6, on ? 1.1 : 0.92);
      u.mover.rotation.x = u.pose;
    },
    update(b, prop, state, dt) {
      const u = b.userData;
      if (u.pose !== u.goal) u.mover.rotation.x = u.pose = glide(u.pose, u.goal, dt, 18);
    },
  };

  // ── dice ────────────────────────────────────────────────────────────────
  const { THREE } = app.engine, ROLL = 0.65, HIGH = 0.34;
  /** How the die lies for each throw, seen from the front; 0: never thrown, it balances on a corner. */
  const LIES = [[0.6155, 0, Math.PI / 4], [0, 0, 0], [Math.PI / 2, 0, 0], [0, -Math.PI / 2, 0], [0, Math.PI / 2, 0]].map(r => new THREE.Quaternion().setFromEuler(new THREE.Euler(...r)));
  const LEAN = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -0.42), TWIST = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), -0.3);
  const spin = new THREE.Quaternion(), axis = new THREE.Vector3(0.6, 0.35, 0.72).normalize();
  const dice = {
    build(kit) {
      const mat = kit.mat({ vertexColors: true, color: '#ffffff', glow: true, glowPower: 0, rough: 0.35, own: true }), [mesh] = kit.join(kit.group(...die(kit))).children, cube = kit.group(new THREE.Mesh(mesh.geometry, mat));
      const print = new Print(app).pane(0, 0, 0.6, 0.2).word('DICE', -0.12, 0, 0.09, PAPER, 0.3).keep(), front = kit.group(), lean = kit.group(front);
      front.position.set(0, 0.2, 0.243);
      const out = body(kit, 'dice', () => tray(kit), print, cube, { lean, front });
      out.add(cube);                                                                  // it lies on the tray, not on its front
      cube.position.set(0, 0.62, 0);
      out.userData.mat = mat;
      return out;
    },
    show(b, prop, { face: thrown = 0, n = 0 }, first) {
      const u = b.userData;
      if (!first && n !== u.n) { u.roll = ROLL; sound(prop, 'logic:die', 0.7); }
      u.n = n; u.face = thrown;
      if (first || !(u.roll > 0)) dice.rest(b);
    },
    rest(b) {
      const u = b.userData;
      u.roll = 0;
      u.mover.quaternion.copy(u.face ? LEAN : LIES[0]);
      if (u.face) u.mover.quaternion.multiply(TWIST).multiply(LIES[u.face]);
      u.mover.position.y = u.face ? 0.6 : 0.66;
      u.mat.glowPower = u.face ? 0.42 : 0;
      u.print.clear().digits(u.face ? String(u.face) : '.', 0.17, 0, 0.19, u.face ? GOLD : DIM).done();
    },
    update(b, prop, state, dt) {
      const u = b.userData;
      if (!(u.roll > 0)) return;
      u.roll -= dt;
      if (u.roll <= 0) { dice.rest(b); return; }
      const k = u.roll / ROLL;
      u.mover.quaternion.copy(LEAN).multiply(TWIST).multiply(LIES[u.face]).multiply(spin.setFromAxisAngle(axis, k * k * 17));
      u.mover.position.y = 0.6 + Math.abs(Math.sin(k * Math.PI * 2)) * HIGH * k;
      u.mat.glowPower = 0.42 + k;
    },
  };
  function tray(kit) {
    const ink = enamel(kit, INK), brass = enamel(kit, BRASS), felt = enamel(kit, '#5a1f33'), parts = [kit.box(0.72, 0.3, 0.46, ink, [0, 0.21, 0], { bevel: 0.03 }), kit.box(0.76, 0.06, 0.5, brass, [0, 0.04, 0], { bevel: 0.012 })];
    for (const z of [-1, 1]) parts.push(kit.box(0.76, 0.05, 0.035, brass, [0, 0.375, z * 0.23], { bevel: 0.008 }));
    for (const x of [-1, 1]) {
      parts.push(kit.box(0.035, 0.05, 0.43, brass, [x * 0.362, 0.375, 0], { bevel: 0.008 }));
      parts.push(kit.tube([[x * 0.35, 0.38, 0.0], [x * 0.35, 0.7, 0], [x * 0.24, 0.9, 0], [0, 0.96, 0]], 0.014, brass));       // a cage, so nobody takes the die home
    }
    parts.push(kit.box(0.68, 0.02, 0.42, felt, [0, 0.368, 0], { bevel: 0 }));
    for (let i = 0; i < 4; i++) { const stud = kit.cyl(0.024, 0.03, 0.04, brass, [0.375, 0.21, (i - 1.5) * 0.1], 8); stud.rotation.z = -Math.PI / 2; parts.push(stud); }
    return parts;
  }

  return { gate, delay, clock, counter, memory, dice };
}

/** A cylinder that looks out of the face instead of up. */
const lying = mesh => { mesh.rotation.x = Math.PI / 2; return mesh; };
const turned = lying;

/** Narrows a box towards its top: k of its width is left there. */
function taper(mesh, h, k) {
  const geometry = mesh.geometry.clone(), p = geometry.attributes.position;
  geometry.userData = {};
  for (let i = 0; i < p.count; i++) { const s = 1 - (1 - k) * (p.getY(i) / h + 0.5); p.setX(i, p.getX(i) * s); p.setZ(i, p.getZ(i) * s); }
  mesh.geometry = geometry;
  return mesh;
}

/** An ivory cube with ink pips. 1 looks to the front, 2 up, 3 right, 4 left, 5 down, 6 back. */
function die(kit) {
  const S = 0.34, h = S / 2 + 0.001, q = 0.09, ivory = enamel(kit, IVORY), ink = enamel(kit, '#14131c'), out = [kit.box(S, S, S, ivory, undefined, { bevel: 0.035 })];
  const SPOTS = { 1: [[0, 0]], 2: [[-q, q], [q, -q]], 3: [[-q, q], [0, 0], [q, -q]], 4: [[-q, q], [q, q], [-q, -q], [q, -q]] };
  SPOTS[5] = [...SPOTS[4], [0, 0]]; SPOTS[6] = [...SPOTS[4], [-q, 0], [q, 0]];
  const turn = { 1: [0, 0], 2: [-Math.PI / 2, 0], 3: [0, Math.PI / 2], 4: [0, -Math.PI / 2], 5: [Math.PI / 2, 0], 6: [0, Math.PI] };
  for (const [n, spots] of Object.entries(SPOTS)) {
    const side = kit.group(...spots.map(([x, y]) => new kit.THREE.Mesh(pip(kit.THREE), ink)).map((m, i) => { m.position.set(spots[i][0], spots[i][1], h); return m; }));
    side.rotation.set(turn[n][0], turn[n][1], 0);
    out.push(side);
  }
  return out;
}
let disc = null;
const pip = THREE => { if (!disc) { disc = new THREE.CircleGeometry(0.036, 10); disc.userData.shared = true; } return disc; };
