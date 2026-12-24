// The things of Nerve that stand in a world by themselves: the hatch in The Chutes, Amalgam's clock and its very loud way out. Owner: W13.2.
import { pointOf, lightOf } from '../lib.js';
import { labelModel } from '../label.js';

export const ASH = '#8d8799', ASH_DARK = '#5a5665', IRON = '#2b2d38', BRASS = '#c89b4a', BULB = '#ffd27a', EMBER = '#ff7a3d', ROSE = '#ff4f7b', PAPER = '#f5ecdd', INK = '#0d1020', DEAD = '#2c2422', CREAM = '#dccdae';
const RIM = 1.6;                                           // radius of the hatch
const LID = { open: 520, stay: 1500, shut: 900 };          // ms

/** A shape turned so that its round face looks at us. */
export const facing = m => { m.rotation.x = Math.PI / 2; return m; };
const words = (kit, text, size, at, opts) => { const s = kit.sign(text, { font: 'barlow', color: INK, size, ...opts }); s.position.set(...at); return s; };
const lamps = kit => ({ on: kit.mat({ color: BULB, glow: BULB, glowPower: 2.4 }), off: kit.mat({ color: '#3b332c', rough: 0.2 }) });

/** Bulbs as one mesh: twenty triangles each that shade round. */
export function bulbs(kit, places, r) {
  const { THREE } = kit, one = new THREE.IcosahedronGeometry(r, 0), n = one.attributes.position.count, position = new Float32Array(places.length * n * 3), normal = new Float32Array(places.length * n * 3);
  places.forEach(([x, y, z], i) => {
    for (let j = 0; j < n; j++) {
      const px = one.attributes.position.getX(j), py = one.attributes.position.getY(j), pz = one.attributes.position.getZ(j), o = (i * n + j) * 3;
      position[o] = px + x; position[o + 1] = py + y; position[o + 2] = pz + z;
      normal[o] = px / r; normal[o + 1] = py / r; normal[o + 2] = pz / r;
    }
  });
  one.dispose();
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(position, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(normal, 3));
  g.computeBoundingSphere();
  return g;
}

// ── the hatch ─────────────────────────────────────────────────────────────
/** state: { on: does the lamp burn for this player }. The lid swings when the server says so, for everybody who sees it. */
export function hatchModel(hunt, state) {
  const { app } = hunt, lampAt = [2.15, 2.86, 0.02], id = prop => `hunt.hatch:${prop.id}`;
  const light = (view, prop) => {
    const { on, off } = view.userData.mats;
    view.userData.on = state.on;
    view.userData.bulb.material = state.on ? on : off;
    app.voxels.emitter(id(prop), state.on ? pointOf(prop, [lampAt[0] - 0.3, lampAt[1], 0.9]) : null, lightOf(BULB, 13));
  };
  return {
    build(kit, data, prop) {
      const { THREE } = kit, still = kit.group(), copper = kit.mat({ color: '#6f5a48', rough: 0.55, metal: 0.55 }), patina = kit.mat({ color: '#5f8f80', rough: 0.75, metal: 0.25 }), iron = kit.mat({ color: IRON, rough: 0.45, metal: 0.6 }), brass = kit.mat({ color: BRASS, rough: 0.3, metal: 0.8 });
      const cy = 1.98;
      // the mouth: a thick ring, and behind it the chute that bends down into the ground
      const bend = new THREE.Mesh(new THREE.TorusGeometry(1.35, 1.42, 14, 12, Math.PI / 2), patina);
      bend.rotation.y = Math.PI / 2; bend.position.set(0, cy - 1.35, -0.62);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(RIM, 0.17, 10, 40), copper);
      ring.position.set(0, cy, 0.05);
      still.add(bend, facing(kit.cyl(RIM, RIM, 0.7, copper, [0, cy, -0.3], 36)), facing(kit.cyl(RIM - 0.12, RIM - 0.12, 0.74, kit.mat({ color: '#0a090f', rough: 1 }), [0, cy, -0.3], 32)), ring);
      for (let i = 0; i < 14; i++) { const a = i / 14 * Math.PI * 2; still.add(facing(kit.cyl(0.075, 0.075, 0.1, brass, [Math.cos(a) * RIM, cy + Math.sin(a) * RIM, 0.22], 8))); }
      still.add(kit.box(3.5, 0.34, 1.3, iron, [0, 0.17, -0.35]), kit.box(0.3, 1.2, 0.5, iron, [-1.42, 0.8, -0.1]), kit.box(0.3, 1.2, 0.5, iron, [1.42, 0.8, -0.1]));
      // the lamp on its post, in a cage
      still.add(kit.cyl(0.06, 0.09, 2.6, iron, [lampAt[0], 1.3, lampAt[2]]), kit.cyl(0.2, 0.24, 0.12, brass, [lampAt[0], 2.6, lampAt[2]]), kit.cyl(0.06, 0.26, 0.16, brass, [lampAt[0], 3.16, lampAt[2]]));
      for (let i = 0; i < 4; i++) { const a = (i + 0.5) / 4 * Math.PI * 2; still.add(kit.cyl(0.014, 0.014, 0.5, iron, [lampAt[0] + Math.cos(a) * 0.2, lampAt[1], lampAt[2] + Math.sin(a) * 0.2], 6)); }
      const mats = lamps(kit), bulb = kit.ball(0.145, mats.off, lampAt);

      const lid = kit.group(), leaf = kit.group();                    // hinged on the left
      leaf.add(facing(kit.cyl(RIM - 0.1, RIM - 0.1, 0.12, iron, [RIM, 0, 0], 36)));
      const band = new THREE.Mesh(new THREE.TorusGeometry(RIM - 0.24, 0.06, 6, 36), copper); band.position.set(RIM, 0, 0.07);
      leaf.add(band, kit.box(2.5, 0.16, 0.08, copper, [RIM - 0.1, 0.78, 0.09]), kit.box(2.5, 0.16, 0.08, copper, [RIM - 0.1, -0.78, 0.09]));
      const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.27, 0.04, 8, 20), brass); wheel.position.set(RIM + 0.92, -0.05, 0.22);
      leaf.add(wheel, facing(kit.cyl(0.05, 0.05, 0.18, brass, [RIM + 0.92, -0.05, 0.13], 8)), kit.box(0.52, 0.05, 0.05, brass, [RIM + 0.92, -0.05, 0.22]), kit.box(0.05, 0.52, 0.05, brass, [RIM + 0.92, -0.05, 0.22]));
      const enamel = kit.mat({ color: CREAM, rough: 0.2 }), edge = kit.mat({ color: '#a03a36', rough: 0.25 });
      leaf.add(kit.box(1.94, 0.8, 0.05, edge, [RIM - 0.22, 0.3, 0.16]), kit.box(1.84, 0.7, 0.06, enamel, [RIM - 0.22, 0.3, 0.17]));
      const sign = words(kit, 'OUT OF ORDER', 0.42, [RIM - 0.22, 0.3, 0.206], { font: 'bungee', color: '#8a2c2a' }), [sw] = sign.userData.size;
      sign.scale.setScalar(Math.min(1, 1.76 / sw));
      lid.add(kit.join(leaf), sign, labelModel(kit, 'Since Tuesday', { size: 0.22, at: [RIM - 0.22, -0.4, 0.13] }));
      lid.position.set(-RIM, cy, 0.16);
      const view = kit.group(kit.join(still), bulb, lid);
      view.userData = { bulb, lid, mats, on: null, swing: 0 };
      if (prop) light(view, prop);
      return view;
    },
    update(view, prop) {
      const u = view.userData, t = performance.now() - u.swing;
      if (u.on !== state.on) light(view, prop);
      if (!u.swing) return;
      const ease = v => v * v * (3 - 2 * v), k = t < LID.open ? ease(t / LID.open) : t < LID.stay ? 1 : t < LID.stay + LID.shut ? 1 - ease((t - LID.stay) / LID.shut) : 0;
      u.lid.rotation.y = -k * 1.9;
      if (t > LID.stay + LID.shut) u.swing = 0;
    },
    dispose(view, prop) { app.voxels.emitter(id(prop), null); },
  };
}

// ── the clock ─────────────────────────────────────────────────────────────
export function clockModel(hunt) {
  return {
    build(kit) {
      const still = kit.group(), ash = kit.mat({ color: ASH, rough: 0.5, metal: 0.2 }), dark = kit.mat({ color: ASH_DARK, rough: 0.5, metal: 0.3 }), face = kit.mat({ color: '#e8e4ea', glow: '#cfd6ee', glowPower: 0.42, rough: 0.6 }), ink = kit.mat({ color: '#23212c', rough: 0.6 }), cy = 4.5;
      still.add(facing(kit.cyl(2.2, 2.2, 0.36, ash, [0, cy, 0.18], 44)), facing(kit.cyl(1.95, 1.95, 0.4, face, [0, cy, 0.19], 44)));
      for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2, bar = kit.box(i % 3 ? 0.08 : 0.17, i % 3 ? 0.22 : 0.4, 0.03, ink, [Math.sin(a) * 1.65, cy + Math.cos(a) * 1.65, 0.41]); bar.rotation.z = -a; still.add(bar); }
      still.add(kit.box(4.9, 1.3, 0.2, dark, [0, 1.2, 0.1]), kit.box(4.7, 1.1, 0.22, kit.mat({ color: '#2a2733', rough: 0.4 }), [0, 1.2, 0.11]));
      for (const x of [-1.7, 1.7]) still.add(kit.box(0.12, 1, 0.12, dark, [x, 2.15, 0.1]));
      const short = kit.group(kit.box(0.16, 1.05, 0.05, ink, [0, 0.42, 0])), long = kit.group(kit.box(0.075, 1.75, 0.05, kit.mat({ color: '#c23348', glow: '#c23348', glowPower: 0.7 }), [0, 0.66, 0]), facing(kit.cyl(0.15, 0.15, 0.08, ink, [0, 0, 0], 14)));
      short.position.set(0, cy, 0.44); long.position.set(0, cy, 0.5);
      const text = words(kit, 'PLEASE HURRY', 0.86, [0, 1.32, 0.235], { font: 'bungee', color: '#fff0c8', glow: 0.45 }), [w] = text.userData.size;
      text.scale.setScalar(Math.min(1, 4.5 / w));
      const small = words(kit, 'TIME IS MONEY. NOTICE 0012, AMALGAMATED AMUSEMENTS', 0.21, [0, 0.8, 0.235], { color: '#c9c4d6', glow: 0.5 });
      const view = kit.group(kit.join(still), short, long, text, small);
      view.userData = { short, long, last: -1 };
      return view;
    },
    update(view) {
      const beat = Math.floor(hunt.app.net.now() / (hunt.calm() ? 1000 : 1000 / 6)), u = view.userData;
      if (beat === u.last) return;
      u.last = beat;
      u.long.rotation.z = -(beat % 24) / 24 * Math.PI * 2; u.short.rotation.z = -(beat % 288) / 288 * Math.PI * 2;
    },
  };
}

// ── the way out that nobody can overlook ──────────────────────────────────
export function exitModel(hunt) {
  const FRONT = 1.22;
  return {
    build(kit) {
      const still = kit.group(), back = kit.mat({ color: '#3a1428', rough: 0.4 }), rim = kit.mat({ color: ROSE, rough: 0.3 }), iron = kit.mat({ color: IRON, rough: 0.4 });
      still.add(kit.box(5.4, 1.9, 0.3, rim, [0, 5.05, FRONT - 0.17]), kit.box(5.2, 1.7, 0.34, back, [0, 5.05, FRONT - 0.16]));
      for (const x of [-2.1, 2.1]) still.add(kit.box(0.34, 4.1, 0.34, rim, [x, 2.05, FRONT - 0.2]), kit.box(0.14, 0.14, FRONT, iron, [x, 5.6, FRONT / 2]));
      still.add(kit.box(4.54, 0.34, 0.34, rim, [0, 3.95, FRONT - 0.2]));
      const text = kit.sign('WAY OUT', { color: '#fff0c8', size: 1.35, glow: 0.7 }), [w] = text.userData.size;
      text.scale.setScalar(Math.min(1, 4.7 / w)); text.position.set(0, 5.12, FRONT + 0.03);
      const sub = kit.sign('QUICK! EASY! THIS WAY!', { color: BULB, font: 'vt323', size: 0.42, glow: 0.7 });
      sub.position.set(0, 4.42, FRONT + 0.035);
      // three sets of bulbs that take turns, and three sets of arrows on the floor
      const places = [[], [], []], put = (x, y) => { const i = places[0].length + places[1].length + places[2].length; places[i % 3].push([x, y, FRONT + 0.06]); };
      for (let y = 0.4; y < 4; y += 0.4) put(-2.1, y);
      for (let x = -2.1; x <= 2.11; x += 0.42) put(x, 3.95);
      for (let y = 3.6; y > 0.3; y -= 0.4) put(2.1, y);
      for (let x = -2.6; x <= 2.61; x += 0.4) put(x, 5.94);
      for (let x = 2.6; x >= -2.61; x -= 0.4) put(x, 4.16);
      const hot = kit.mat({ color: BULB, glow: BULB, glowPower: 3 }), low = kit.mat({ color: BULB, glow: BULB, glowPower: 0.4 }), red = kit.mat({ color: ROSE, glow: ROSE, glowPower: 1.7 }), dull = kit.mat({ color: ROSE, glow: ROSE, glowPower: 0.3 });
      const rows = places.map(p => new kit.THREE.Mesh(bulbs(kit, p, 0.095), low));
      const arrows = [0, 1, 2].map(i => {
        const g = kit.group();
        for (const k of [0, 1]) for (const s of [-1, 1]) { const m = kit.box(1.25, 0.03, 0.3, red, [s * 0.42, 0.018, 2.3 + (i + k * 3) * 1.15], { bevel: 0 }); m.rotation.y = s * 0.75; g.add(m); }
        return kit.join(g).children[0];
      });
      const view = kit.group(kit.join(still), text, sub, ...rows, ...arrows);
      view.userData = { rows, arrows, hot, low, red: arrows[0].material, dull, step: -1, reach: 9 };
      return view;
    },
    update(view) {
      const u = view.userData, still = hunt.calm() || !hunt.flashes(), step = still ? 3 : Math.floor(hunt.app.net.now() / 170) % 3;
      if (step === u.step) return;
      u.step = step;
      u.rows.forEach((m, i) => { m.material = still || (i + 2 - step) % 3 === 0 ? u.hot : u.low; });
      u.arrows.forEach((m, i) => { m.material = still || (3 - i + step) % 3 === 0 ? u.red : u.dull; });
    },
  };
}
