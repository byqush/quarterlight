// The things that stand in the memories and in her corner. Owner: W13.3. Everything is still: equal things are drawn together.
// The front looks towards +Z, 0 is the middle of the foot. Whatever may differ comes with the data; a shape never knows whether it is right.
import { labelModel } from '../label.js';

const turn = (mesh, x = 0, y = 0, z = 0) => { mesh.rotation.set(x, y, z); return mesh; };
const flat = { bevel: 0 };

// ── the cabinet ───────────────────────────────────────────────────────────
export function cabinet(kit, { color, name, words, on, meter, open, coin }) {
  const paint = kit.mat({ color, rough: 0.45 }), dark = kit.mat({ color: '#17151f', rough: 0.6 }), brass = kit.mat({ color: '#c89b4a', rough: 0.3, metal: 0.75 });
  const glass = kit.mat({ color: on ? '#12333a' : '#0c0d14', rough: 0.08, ...(on ? { glow: true, glowPower: 0.55 } : {}) });
  const g = kit.group(
    kit.box(0.62, 0.06, 0.6, dark, [0, 0.03, -0.02]),
    kit.box(0.68, 0.92, 0.66, paint, [0, 0.5, -0.02]),
    kit.box(0.66, 0.92, 0.3, dark, [0, 1.42, -0.2]),
    kit.box(0.62, 0.5, 0.04, dark, [0, 1.38, -0.05]),
    turn(kit.box(0.56, 0.43, 0.02, glass, [0, 1.38, -0.014]), -0.1),
    turn(kit.box(0.66, 0.05, 0.36, dark, [0, 1.0, 0.18]), 0.1),
    kit.box(0.62, 0.07, 0.13, paint, [0, 1.055, 0.08]),
    kit.box(0.6, 0.014, 0.17, kit.mat({ color: '#9fc4c6', rough: 0.04, metal: 0.25 }), [0, 1.1, 0.1]),        // the glass sill under the screen
    kit.box(0.62, 0.026, 0.014, brass, [0, 1.102, 0.19], flat),
    kit.box(0.74, 0.24, 0.42, paint, [0, 1.83, -0.12]),
    kit.box(0.26, 0.32, 0.02, dark, [0, 0.55, 0.32], flat), kit.box(0.28, 0.02, 0.025, brass, [0, 0.72, 0.32], flat),
    kit.box(0.014, 0.07, 0.02, brass, [0.02, 0.56, 0.33], flat), kit.box(0.09, 0.07, 0.02, brass, [0, 0.45, 0.33], flat),
    kit.cyl(0.012, 0.012, 0.1, brass, [-0.17, 1.07, 0.26], 8), kit.ball(0.032, kit.mat({ color: '#c9353f', rough: 0.3 }), [-0.17, 1.13, 0.26]),
  );
  for (const s of [-1, 1]) g.add(kit.box(0.04, 1.02, 0.74, paint, [s * 0.36, 0.53, 0]), kit.box(0.04, 0.96, 0.5, paint, [s * 0.36, 1.46, -0.12]));
  ['#ffd27a', '#38d6c4', '#ff7a3d'].forEach((c, i) => g.add(kit.cyl(0.024, 0.026, 0.02, kit.mat({ color: c, rough: 0.3 }), [0.04 + i * 0.09, 1.04, 0.27 - (i % 2) * 0.03], 8)));
  if (name) {
    const top = kit.sign(name, { color: on ? '#2a1608' : '#6f6a78', back: on ? '#ffd9a0' : '#2b2834', size: 0.17, ...(on ? { glow: 0 } : {}) }), k = Math.min(1, 0.66 / top.userData.size[0]);
    top.scale.setScalar(k);
    top.position.set(0, 1.83, 0.122);
    g.add(top);
    if (on) g.add(kit.box(0.7, 0.012, 0.012, kit.mat({ color: '#ffd27a', glow: true, glowPower: 1.6 }), [0, 1.945, 0.1], flat), kit.box(0.7, 0.012, 0.012, kit.mat({ color: '#ffd27a', glow: true, glowPower: 1.6 }), [0, 1.715, 0.1], flat));
  }
  if (on && words) {
    const text = kit.sign(words, { color: '#8df5e4', font: 'vt323', size: 0.13, glow: 1.3 }), k = Math.min(1, 0.54 / text.userData.size[0], 0.4 / text.userData.size[1]);
    text.scale.setScalar(k);
    text.position.set(0, 1.385, 0.004);
    turn(text, -0.1);
    g.add(text);
  }
  if (coin) { const c = coinLying(kit); c.position.set(0.17, 1.107, 0.12); g.add(c); }
  if (meter) {
    const ash = kit.mat({ color: '#8d8799', rough: 0.55 }), bolt = kit.mat({ color: '#4d4a57', rough: 0.4, metal: 0.6 });
    g.add(kit.box(0.17, 0.36, 0.14, ash, [0.47, 1.08, 0.1]), kit.box(0.11, 0.06, 0.01, kit.mat({ color: '#ff4f5e', glow: true, glowPower: 1.5 }), [0.47, 1.19, 0.175], flat),
      kit.box(0.07, 0.012, 0.01, bolt, [0.47, 1.1, 0.175], flat), kit.box(0.1, 0.05, 0.03, bolt, [0.47, 0.96, 0.18], flat), kit.box(0.12, 0.04, 0.05, bolt, [0.4, 1.22, 0.08], flat), kit.box(0.12, 0.04, 0.05, bolt, [0.4, 0.94, 0.08], flat));
  }
  if (open) back(kit, g, paint, brass);
  return g;
}
/** The open back of Moth: a board, wires, and where one contact was missing something that is no wire. */
function back(kit, g, paint, brass) {
  const z = -0.355, black = kit.mat({ color: '#0b0a10', rough: 0.9 }), foil = kit.mat({ color: '#f2f5ff', glow: true, glowPower: 1.1 });
  g.add(kit.box(0.58, 1.46, 0.012, black, [0, 0.95, z], flat), kit.box(0.42, 0.52, 0.03, kit.mat({ color: '#1f5a44', rough: 0.5 }), [-0.03, 1.2, z - 0.015], flat));
  for (let i = 0; i < 7; i++) g.add(kit.box(0.07 + (i % 3) * 0.02, 0.05, 0.025, black, [-0.17 + (i % 3) * 0.13, 1.04 + Math.floor(i / 3) * 0.13, z - 0.04], flat));
  [['#c9353f', -0.2], ['#ffd27a', -0.1], ['#38d6c4', 0.04], ['#6aa8ff', 0.14]].forEach(([c, x], i) => g.add(kit.tube([[x, 0.95, z - 0.03], [x + 0.05, 0.72 - i * 0.03, z - 0.08], [x * 0.4, 0.48, z - 0.03]], 0.008, kit.mat({ color: c, rough: 0.5 }))));
  g.add(kit.box(0.3, 0.2, 0.05, brass, [0, 0.4, z - 0.03]), kit.box(0.05, 0.026, 0.014, foil, [0.13, 0.99, z - 0.045], flat), turn(kit.box(0.04, 0.03, 0.012, foil, [0.16, 0.97, z - 0.05], flat), 0, 0, 0.6));
  g.add(kit.ball(0.02, kit.mat({ color: '#ff9a52', glow: true, glowPower: 2.4 }), [-0.2, 1.52, z - 0.03]));
  g.add(turn(kit.box(0.58, 1.4, 0.025, paint, [0.62, 0.7, z + 0.12]), 0, 0.2, 0.09));                        // the panel leans beside it
}

const GOLD = { color: '#ffc861', rough: 0.25, metal: 0.55, glow: '#ffb23a', glowPower: 0.28 };
function coinLying(kit) {
  const gold = kit.mat(GOLD), rim = kit.mat({ color: '#a87224', rough: 0.35, metal: 0.7 });
  return kit.group(kit.cyl(0.06, 0.06, 0.016, gold, [0, 0.009, 0], 20), kit.box(0.045, 0.004, 0.008, rim, [0, 0.018, 0], flat), kit.box(0.008, 0.004, 0.045, rim, [0, 0.018, 0], flat));
}
/** hang 0: it lies. 1: it hangs from a string with a tag. 2: it stands in a slot, half of it gone. */
export function looseCoin(kit, { hang }) {
  const coin = coinLying(kit);
  if (hang === 0) return kit.group(coin);
  coin.rotation.x = Math.PI / 2;
  if (hang === 2) { coin.rotation.set(Math.PI / 2, 0, Math.PI / 2); return kit.group(coin); }
  const cord = kit.mat({ color: '#d9d1c2', rough: 0.9 });
  return kit.group(coin, kit.tube([[0, 0.06, 0], [0, 0.28, -0.02]], 0.004, cord), kit.box(0.09, 0.06, 0.006, kit.mat({ color: '#8d8799', rough: 0.8 }), [0.05, 0.15, 0.012], flat));
}

// ── clock, tray, chairs, lamps ────────────────────────────────────────────
export function clock(kit, { time }) {
  const [h, m] = String(time).split(':').map(Number), face = kit.mat({ color: '#f2e8d2', rough: 0.5, glow: '#f2e8d2', glowPower: 0.13 }), ink = kit.mat({ color: '#1b1e2e', rough: 0.5 }), g = kit.group();
  const rim = kit.cyl(0.42, 0.42, 0.08, kit.mat({ color: '#5a3a26', rough: 0.35 }), [0, 0, 0.04], 28), dial = kit.cyl(0.36, 0.36, 0.09, face, [0, 0, 0.042], 28);
  rim.rotation.x = dial.rotation.x = Math.PI / 2;
  g.add(rim, dial);
  for (let i = 0; i < 12; i++) {
    const a = i / 12 * Math.PI * 2, long = i % 3 ? 0.035 : 0.07;
    g.add(turn(kit.box(i % 3 ? 0.014 : 0.026, long, 0.006, ink, [Math.sin(a) * (0.33 - long / 2), Math.cos(a) * (0.33 - long / 2), 0.09], flat), 0, 0, -a));
  }
  const hand = (part, len, wide, z, mat) => { const a = part * Math.PI * 2; g.add(turn(kit.box(wide, len, 0.008, mat, [Math.sin(a) * len * 0.42, Math.cos(a) * len * 0.42, z], flat), 0, 0, -a)); };
  hand((h % 12 + m / 60) / 12, 0.2, 0.036, 0.096, ink);
  hand(m / 60, 0.31, 0.022, 0.104, ink);
  g.add(kit.ball(0.024, kit.mat({ color: '#a8475a', rough: 0.4 }), [0, 0, 0.104]));
  g.position.y = 0.45;
  return kit.group(g);
}

const SPREAD = { 1: [0], 2: [-0.14, 0.14], 3: [-0.19, 0, 0.19], 4: [-0.21, -0.07, 0.07, 0.21] };
/** A tray. The first cup has been drunk from, the others are clean. */
export function cups(kit, { n, color }) {
  const tin = kit.mat({ color: '#7d5a3c', rough: 0.5 }), china = kit.mat({ color, rough: 0.25 }), g = kit.group(kit.box(0.58, 0.018, 0.34, tin, [0, 0.009, 0]));
  for (const s of [-1, 1]) g.add(kit.box(0.58, 0.03, 0.014, tin, [0, 0.025, s * 0.165], flat), kit.box(0.014, 0.03, 0.34, tin, [s * 0.285, 0.025, 0], flat));
  (SPREAD[n] ?? []).forEach((x, i) => {
    const tea = i === 0;
    g.add(kit.cyl(0.066, 0.05, 0.115, china, [x, 0.076, 0], 16), kit.cyl(0.056, 0.056, 0.004, kit.mat({ color: tea ? '#4a2a18' : '#fffaf0', rough: tea ? 0.1 : 0.4 }), [x, 0.1345, 0], 16),
      kit.tube([[x + 0.05, 0.11, 0.02], [x + 0.095, 0.1, 0.045], [x + 0.095, 0.065, 0.045], [x + 0.05, 0.05, 0.02]], 0.009, china));
    if (tea) g.add(turn(kit.box(0.008, 0.12, 0.012, kit.mat({ color: '#cfd4da', rough: 0.2, metal: 0.8 }), [x - 0.03, 0.155, 0.01], flat), 0, 0, 0.35));
  });
  return g;
}

export function seat(kit, { kind, color }) {
  const cloth = kit.mat({ color, rough: 0.85 }), g = kit.group();
  if (kind === 'office') {
    const iron = kit.mat({ color: '#2b2a33', rough: 0.4, metal: 0.5 });
    g.add(kit.box(0.48, 0.08, 0.46, cloth, [0, 0.47, 0.01], { bevel: 0.03 }), kit.cyl(0.03, 0.03, 0.36, iron, [0, 0.26, 0], 8), kit.box(0.05, 0.4, 0.03, iron, [0, 0.65, -0.23]), turn(kit.box(0.44, 0.36, 0.07, cloth, [0, 0.82, -0.23], { bevel: 0.03 }), -0.1));
    for (const a of [0.3, 1.87, 3.44, 5.01]) g.add(turn(kit.box(0.26, 0.035, 0.05, iron, [Math.cos(a) * 0.13, 0.07, -Math.sin(a) * 0.13], flat), 0, a), kit.ball(0.03, iron, [Math.cos(a) * 0.25, 0.03, -Math.sin(a) * 0.25]));
    return g;
  }
  const wood = kit.mat({ color: kind === 'canvas' ? '#8a5d38' : '#6b4630', rough: 0.55 });
  if (kind === 'canvas') {
    g.add(turn(kit.box(0.46, 0.022, 0.42, cloth, [0, 0.45, 0]), 0.05), turn(kit.box(0.46, 0.3, 0.022, cloth, [0, 0.82, -0.23]), -0.1));
    for (const s of [-1, 1]) g.add(turn(kit.box(0.032, 0.66, 0.04, wood, [s * 0.235, 0.24, 0]), 0.75), turn(kit.box(0.032, 0.66, 0.04, wood, [s * 0.235, 0.24, 0]), -0.75), turn(kit.box(0.032, 0.6, 0.036, wood, [s * 0.235, 0.7, -0.215]), -0.1));
    return g;
  }
  g.add(kit.box(0.44, 0.04, 0.42, wood, [0, 0.45, 0]), kit.box(0.4, 0.045, 0.38, cloth, [0, 0.49, 0], { bevel: 0.02 }), kit.box(0.42, 0.09, 0.03, wood, [0, 0.94, -0.21]));
  for (const x of [-1, 1]) { g.add(kit.box(0.04, 0.45, 0.04, wood, [x * 0.19, 0.22, 0.18]), kit.box(0.04, 0.98, 0.04, wood, [x * 0.19, 0.49, -0.2])); }
  for (const x of [-0.1, 0, 0.1]) g.add(kit.box(0.035, 0.4, 0.018, wood, [x, 0.7, -0.205], flat));
  return g;
}

/** One lamp of three kinds. Its light on the room comes from lights.js. */
export function lamp(kit, { kind, on }) {
  const brass = kit.mat({ color: '#b98a45', rough: 0.3, metal: 0.7 }), bulb = kit.mat(on ? { color: '#ffdf9e', glow: true, glowPower: 3 } : { color: '#5c5963', rough: 0.2 });
  if (kind === 'ceiling') {
    const shade = kit.lathe([[0.05, 0.24], [0.1, 0.2], [0.3, 0.02], [0.31, 0]], kit.mat({ color: '#2f6f6d', rough: 0.3, side: kit.THREE.DoubleSide }));
    return kit.group(shade, kit.ball(0.075, bulb, [0, 0.06, 0]), kit.cyl(0.012, 0.012, 1.45, kit.mat({ color: '#17151f', rough: 0.8 }), [0, 0.95, 0], 6));
  }
  if (kind === 'standing') {
    const cloth = kit.mat(on ? { color: '#ffcf8a', glow: true, glowPower: 0.7 } : { color: '#a08f78', rough: 0.9 });
    return kit.group(kit.cyl(0.13, 0.17, 0.05, brass, [0, 0.025, 0], 18), kit.cyl(0.016, 0.016, 1.45, brass, [0, 0.75, 0], 8), kit.cyl(0.17, 0.27, 0.32, cloth, [0, 1.6, 0], 18));
  }
  const shade = kit.cyl(0.04, 0.11, 0.13, kit.mat({ color: '#a5322f', rough: 0.3 }), [0, 0.38, 0.13], 14);
  return kit.group(kit.cyl(0.08, 0.1, 0.03, brass, [0, 0.015, 0], 16), kit.tube([[0, 0.02, -0.02], [0, 0.24, -0.09], [0, 0.42, 0.09]], 0.012, brass), turn(shade, -0.35), kit.ball(0.05, bulb, [0, 0.325, 0.15]));
}

// ── tables and small things ───────────────────────────────────────────────
export function table(kit, { color, stacked }) {
  const top = kit.mat({ color, rough: 0.5 }), iron = kit.mat({ color: '#3a3843', rough: 0.45, metal: 0.5 }), g = kit.group(kit.box(1.2, 0.045, 0.7, top, [0, 0.757, 0]));
  for (const x of [-0.48, 0.48]) g.add(turn(kit.box(0.035, 0.94, 0.035, iron, [x, 0.38, 0]), 0.62), turn(kit.box(0.035, 0.94, 0.035, iron, [x, 0.38, 0]), -0.62));
  g.add(kit.box(0.96, 0.025, 0.025, iron, [0, 0.38, 0], flat));
  if (stacked) for (const [x, yaw, c] of [[-0.3, 0.2, '#7e2b3a'], [0.3, 2.9, '#2f6f6d']]) {
    const chair = seat(kit, { kind: 'wood', color: c });
    chair.rotation.set(Math.PI, yaw, 0);
    chair.position.set(x, 0.78 + 0.515, 0);
    g.add(chair);
  }
  return g;
}

export function stool(kit) {
  const wood = kit.mat({ color: '#c8963b', rough: 0.5 }), g = kit.group(kit.cyl(0.17, 0.16, 0.04, wood, [0, 0.32, 0], 18));
  for (let i = 0; i < 3; i++) { const a = i / 3 * Math.PI * 2; g.add(turn(kit.box(0.035, 0.32, 0.035, wood, [Math.sin(a) * 0.12, 0.155, Math.cos(a) * 0.12]), Math.cos(a) * -0.12, 0, Math.sin(a) * 0.12)); }
  return g;
}

export function tape(kit) {
  const body = kit.mat({ color: '#d9d1c2', rough: 0.45 }), dark = kit.mat({ color: '#201d28', rough: 0.5 }), g = kit.group(kit.box(0.44, 0.13, 0.32, body, [0, 0.065, 0]), kit.box(0.4, 0.012, 0.2, dark, [0, 0.134, -0.04], flat));
  for (const x of [-0.1, 0.1]) g.add(kit.cyl(0.078, 0.078, 0.016, kit.mat({ color: '#5a3a26', rough: 0.4 }), [x, 0.15, -0.04], 18), kit.cyl(0.022, 0.022, 0.024, body, [x, 0.154, -0.04], 8));
  ['#a5322f', '#201d28', '#201d28', '#201d28'].forEach((c, i) => g.add(kit.box(0.05, 0.022, 0.035, kit.mat({ color: c, rough: 0.4 }), [-0.12 + i * 0.065, 0.14, 0.115], flat)));
  g.add(kit.box(0.02, 0.012, 0.01, kit.mat({ color: '#ff4f5e', glow: true, glowPower: 2.4 }), [0.17, 0.137, 0.115], flat));
  return g;
}

export function kettle(kit) {
  const tin = kit.mat({ color: '#c96c3f', rough: 0.25 }), dark = kit.mat({ color: '#201d28', rough: 0.5 });
  return kit.group(kit.lathe([[0, 0], [0.13, 0], [0.14, 0.05], [0.12, 0.15], [0.07, 0.2], [0, 0.21]], tin), kit.ball(0.02, dark, [0, 0.225, 0]),
    kit.tube([[0.11, 0.09, 0], [0.18, 0.13, 0], [0.21, 0.2, 0]], 0.02, tin), kit.tube([[-0.11, 0.15, 0], [-0.1, 0.29, 0], [0.04, 0.31, 0], [0.1, 0.18, 0]], 0.012, dark));
}

export function footprints(kit) {
  const wet = kit.mat({ color: '#141722', rough: 0.03, metal: 0.35 }), g = kit.group();
  for (let i = 0; i < 13; i++) {
    const s = i % 2 ? 1 : -1, z = -4.2 + i * 0.68, sole = kit.cyl(0.055, 0.055, 0.006, wet, [s * 0.13, 0.008, z], 12), heel = kit.cyl(0.04, 0.04, 0.006, wet, [s * 0.12, 0.008, z - 0.15], 10);
    sole.scale.set(1, 1, 1.9);
    g.add(sole, heel);
  }
  return g;
}

export function bulbString(kit) {
  const cord = kit.mat({ color: '#17151f', rough: 0.8 }), lit = kit.mat({ color: '#ffcf7a', glow: true, glowPower: 2.4 }), at = x => 0.72 - 0.62 * (1 - (x / 4) ** 2), g = kit.group();
  g.add(kit.tube([-4, -2.7, -1.35, 0, 1.35, 2.7, 4].map(x => [x, at(x), 0]), 0.012, cord));
  for (let i = 0; i < 8; i++) { const x = -3.5 + i; g.add(kit.cyl(0.028, 0.028, 0.06, cord, [x, at(x) - 0.03, 0], 6), kit.cyl(0.03, 0.062, 0.05, lit, [x, at(x) - 0.08, 0], 8), kit.cyl(0.062, 0.025, 0.07, lit, [x, at(x) - 0.14, 0], 8)); }
  return g;
}

// ── what Amalgam left ─────────────────────────────────────────────────────
export function tag(kit, { text }) {
  const face = labelModel(kit, text, { color: '#8d8799', size: 0.075, at: [0, 0, 0.004] });
  return kit.group(face, kit.box(0.36, 0.11, 0.008, kit.mat({ color: '#8d8799', rough: 0.8 }), [0, 0.038, 0.002], flat), kit.tube([[0, 0.09, 0.004], [0.02, 0.16, 0], [0, 0.22, -0.01]], 0.003, kit.mat({ color: '#d9d1c2', rough: 0.9 })));
}
export function order(kit) {
  const s = kit.sign('AMALGAMATED AMUSEMENTS\nFIVE ITEMS PUT IN ORDER.\nPLEASE DO NOT RESTORE.', { back: '#b9b5c2', color: '#2b2834', font: 'barlow', size: 0.18 });
  s.position.set(0, 0.35, 0.05);
  return kit.group(s);
}
export function bits(kit) {
  const wood = kit.mat({ color: '#6b4630', rough: 0.6 }), tin = kit.mat({ color: '#3b7672', rough: 0.4 }), dark = kit.mat({ color: '#17151f', rough: 0.7 }), brass = kit.mat({ color: '#c89b4a', rough: 0.3, metal: 0.7 });
  const g = kit.group(kit.box(1.5, 0.04, 0.46, wood, [0, 0.3, 0.23]));
  for (const x of [-0.6, 0.6]) g.add(kit.box(0.04, 0.24, 0.3, wood, [x, 0.17, 0.16]));
  g.add(kit.box(0.44, 0.035, 0.32, tin, [0.36, 0.337, 0.3]), kit.box(0.4, 0.004, 0.28, dark, [0.36, 0.357, 0.3], flat));                    // the cash box, its lid open
  for (const s of [-1, 1]) g.add(kit.box(0.02, 0.11, 0.32, tin, [0.36 + s * 0.21, 0.39, 0.3], flat), kit.box(0.44, 0.11, 0.02, tin, [0.36, 0.39, 0.3 + s * 0.15], flat));
  g.add(turn(kit.box(0.44, 0.3, 0.02, tin, [0.36, 0.57, 0.1]), -0.2));
  g.add(kit.box(0.34, 0.16, 0.03, wood, [-0.4, 1.04, 0.02]), kit.tube([[-0.4, 1.05, 0.03], [-0.4, 1.02, 0.19], [-0.4, 1.08, 0.22]], 0.012, brass));
  return g;
}
export function lightSwitch(kit) {
  const plate = kit.mat({ color: '#2a2430', rough: 0.35 }), brass = kit.mat({ color: '#c89b4a', rough: 0.3, metal: 0.7 });
  return kit.group(kit.box(0.26, 0.4, 0.04, plate, [0, 0.22, 0.02]), kit.box(0.07, 0.16, 0.02, brass, [0, 0.22, 0.045], flat), turn(kit.box(0.045, 0.16, 0.035, kit.mat({ color: '#f5ecdd', rough: 0.4 }), [0, 0.18, 0.09]), 0.7),
    kit.box(0.02, 0.02, 0.01, kit.mat({ color: '#ff7a3d', glow: true, glowPower: 2.5 }), [0, 0.36, 0.045], flat));
}
