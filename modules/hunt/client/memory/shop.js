// The furniture of the workshop. Owner: W13.3. Everything is still.
import { faces, fit, picture } from '../traces/things.js';

const flat = { bevel: 0 }, ROUND = 'IDA ARKWRIGHT. DOOR ROUND THE FRONT';
const turn = (mesh, x = 0, y = 0, z = 0) => { mesh.rotation.set(x, y, z); return mesh; };
/** Always the same numbers, so that a shelf looks alike on every screen. */
function dice(seed) { let s = seed; return () => { s = (s * 16807) % 2147483647; return s / 2147483647; }; }

export function workbench(kit) {
  const ply = kit.mat({ color: '#c49d68', rough: 0.5 }), wood = kit.mat({ color: '#6b4630', rough: 0.6 }), dark = kit.mat({ color: '#201d28', rough: 0.55 }), brass = kit.mat({ color: '#c89b4a', rough: 0.3, metal: 0.7 }), steel = kit.mat({ color: '#a3a7ae', rough: 0.3, metal: 0.7 });
  const g = kit.group(kit.box(6, 0.07, 0.94, ply, [0, 0.885, 0]), kit.box(5.8, 0.24, 0.05, wood, [0, 0.72, 0.4]), kit.box(5.6, 0.04, 0.7, wood, [0, 0.2, 0]));
  for (const x of [-2.85, -0.95, 0.95, 2.85]) for (const z of [-0.36, 0.36]) g.add(kit.box(0.1, 0.85, 0.1, wood, [x, 0.42, z], flat));
  for (const x of [-1.9, 0, 1.9]) g.add(kit.box(0.9, 0.17, 0.02, ply, [x, 0.72, 0.43], flat), kit.box(0.14, 0.02, 0.03, brass, [x, 0.775, 0.45], flat));
  // the vice at one end
  g.add(kit.box(0.22, 0.12, 0.2, dark, [-2.55, 0.98, 0.3]), kit.box(0.24, 0.12, 0.05, steel, [-2.55, 1.06, 0.36]), kit.box(0.24, 0.12, 0.05, steel, [-2.55, 1.06, 0.5]), kit.box(0.3, 0.018, 0.018, steel, [-2.55, 0.98, 0.6], flat));
  // a set with its lid off, the thing on the bench tonight
  g.add(kit.box(0.7, 0.06, 0.44, dark, [0.1, 0.95, -0.08]), kit.box(0.6, 0.02, 0.34, kit.mat({ color: '#1f5a44', rough: 0.5 }), [0.1, 0.99, -0.08], flat));
  for (const [x, h, c] of [[-0.12, 0.17, '#ff9a52'], [0.02, 0.13, '#ffb46a'], [0.17, 0.18, '#ff9a52'], [0.3, 0.11, '#ffb46a']]) g.add(kit.cyl(0.026, 0.03, h, kit.mat({ color: c, glow: true, glowPower: 1.5 }), [x, 1 + h / 2, -0.12], 8), kit.cyl(0.034, 0.034, 0.025, dark, [x, 1.01, -0.12], 8));
  g.add(kit.tube([[0.42, 0.98, 0.05], [0.7, 0.95, 0.2], [0.95, 1.02, 0.1], [1.05, 1.06, 0.05]], 0.008, dark), turn(kit.cyl(0.013, 0.018, 0.2, wood, [1.14, 1.05, 0.05], 8), 0, 0, 1.2), turn(kit.cyl(0.004, 0.008, 0.1, kit.mat({ color: '#ff7a3d', glow: true, glowPower: 1.6 }), [1.27, 1.1, 0.05], 6), 0, 0, 1.2));
  // hammer, and the other hammer
  for (const [x, k] of [[-1.7, 1], [-1.25, 1.7]]) g.add(turn(kit.box(0.03 * k, 0.03 * k, 0.3 * k, wood, [x, 0.94, 0.12], flat), 0, 0.3), turn(kit.box(0.13 * k, 0.05 * k, 0.05 * k, steel, [x - 0.045 * k, 0.95, 0.12 - 0.14 * k]), 0, 0.3));
  for (const [x, z, c] of [[-0.75, -0.25, '#c96c3f'], [-0.6, -0.3, '#5f9b86'], [-0.68, -0.12, '#c8963b']]) g.add(kit.cyl(0.055, 0.055, 0.12, kit.mat({ color: c, rough: 0.15 }), [x, 0.98, z], 12), kit.cyl(0.058, 0.058, 0.025, dark, [x, 1.05, z], 12));
  g.add(kit.cyl(0.09, 0.09, 0.07, kit.mat({ color: '#c1744c', rough: 0.35, metal: 0.6 }), [1.7, 0.955, -0.2], 14), kit.box(0.4, 0.03, 0.28, kit.mat({ color: '#e8e2d2', rough: 0.9 }), [1.55, 0.935, 0.2], flat));
  return g;
}

export function drawers(kit) {
  const wood = kit.mat({ color: '#5a3a26', rough: 0.6 }), brass = kit.mat({ color: '#c89b4a', rough: 0.3, metal: 0.7 }), face = ['#c49d68', '#b98f5c', '#ad8250', '#8a5d38'].map(color => kit.mat({ color, rough: 0.55 })), r = dice(41), g = kit.group(kit.box(3, 2.4, 0.34, wood, [0, 1.2, 0.17]));
  for (let row = 0; row < 7; row++) for (let i = 0; i < 9; i++) {
    const x = -1.3 + i * 0.325, y = 0.2 + row * 0.325, out = r() < 0.1 ? 0.06 : 0;
    g.add(kit.box(0.29, 0.28, 0.03 + out, face[Math.floor(r() * 4)], [x, y, 0.35 + out / 2], flat), kit.box(0.06, 0.024, 0.02, brass, [x, y - 0.03, 0.375 + out], flat));
  }
  return g;
}

/** Every tool has its painted outline. One outline is empty: something is always out on a job. */
export function tools(kit, { board }) {
  const pale = kit.mat({ color: '#e8dcc0', rough: 0.9 }), steel = kit.mat({ color: '#b4b8be', rough: 0.3, metal: 0.7 }), grip = ['#a5322f', '#c8963b', '#2b3f6b'].map(color => kit.mat({ color, rough: 0.5 })), g = kit.group(kit.box(2.6, 1.5, 0.04, kit.mat({ color: board, rough: 0.8 }), [0, 0.75, 0.02]));
  const thing = (parts, x, y, a = 0, gone = false) => {
    const t = kit.group();
    for (const [w, h, px, py, mat, tilt = 0] of parts) { t.add(turn(kit.box(w + 0.045, h + 0.045, 0.006, pale, [px, py, 0.044], flat), 0, 0, tilt)); if (!gone) t.add(turn(kit.box(w, h, 0.035, mat, [px, py, 0.066], flat), 0, 0, tilt)); }
    t.position.set(x, y, 0); t.rotation.z = a;
    g.add(t);
  };
  thing([[0.035, 0.42, 0, 0, grip[0]], [0.2, 0.06, 0, 0.22, steel]], -1.08, 0.95);
  thing([[0.5, 0.11, 0.04, 0, steel], [0.13, 0.17, -0.26, 0, grip[1]]], -0.6, 1.22);
  thing([[0.045, 0.4, 0, 0, steel], [0.11, 0.09, 0, 0.21, steel], [0.09, 0.07, 0, -0.2, steel]], -0.76, 0.6, 0.15);
  [0, 1, 2, 3].forEach(i => thing([[0.016, 0.2, 0, 0.12, steel], [0.045, 0.16, 0, -0.05, grip[i % 3]]], -0.35 + i * 0.14, 0.62));
  thing([[0.03, 0.26, -0.035, -0.08, grip[0], -0.16], [0.03, 0.26, 0.035, -0.08, grip[0], 0.16], [0.06, 0.12, 0, 0.12, steel]], 0.45, 1.15);
  thing([[0.03, 0.26, -0.035, -0.08, grip[2], -0.16], [0.03, 0.26, 0.035, -0.08, grip[2], 0.16], [0.035, 0.18, 0, 0.14, steel]], 0.72, 1.15, 0.05);
  thing([[0.05, 0.44, 0, 0, steel], [0.14, 0.08, 0, 0.22, steel]], 1.05, 0.95, 0, true);
  thing([[0.3, 0.06, 0, 0, steel], [0.06, 0.2, 0.12, -0.08, grip[1]]], 0.5, 0.55);
  g.add(kit.box(2.6, 0.03, 0.12, kit.mat({ color: '#6b4630', rough: 0.6 }), [0, 0.16, 0.08], flat));
  return g;
}

export function odds(kit) {
  const wood = kit.mat({ color: '#6b4630', rough: 0.6 }), dark = kit.mat({ color: '#201d28', rough: 0.5 }), brass = kit.mat({ color: '#c89b4a', rough: 0.3, metal: 0.7 }), colors = ['#a5322f', '#2f6f6d', '#c8963b', '#dcccae', '#2f5b7f', '#6a3b5e'].map(color => kit.mat({ color, rough: 0.4 })), r = dice(97), g = kit.group();
  for (const x of [-1.38, 1.38]) g.add(kit.box(0.05, 2.3, 0.55, wood, [x, 1.15, 0.29], flat));
  for (const y of [0.08, 0.66, 1.24, 1.82]) {
    g.add(kit.box(2.76, 0.04, 0.55, wood, [0, y, 0.29], flat));
    for (let x = -1.15; x < 1.2;) {
      const w = 0.24 + r() * 0.3, h = 0.2 + r() * 0.24, c = colors[Math.floor(r() * 6)], px = x + w / 2;
      if (r() < 0.84) {
        g.add(kit.box(w, h, 0.32, c, [px, y + 0.02 + h / 2, 0.3]), kit.box(w * 0.5, h * 0.55, 0.012, dark, [px - w * 0.17, y + 0.02 + h * 0.54, 0.465], flat));
        g.add(kit.box(0.035, 0.035, 0.02, brass, [px + w * 0.3, y + h * 0.7, 0.468], flat), kit.box(0.035, 0.035, 0.02, brass, [px + w * 0.3, y + h * 0.38, 0.468], flat));
        if (r() < 0.25) g.add(kit.box(w * 0.34, 0.02, 0.012, kit.mat({ color: '#ffb46a', glow: true, glowPower: 1.6 }), [px - w * 0.17, y + 0.02 + h * 0.54, 0.474], flat));
      }
      x += w + 0.07;
    }
  }
  return g;
}

export function shade(kit) {
  const enamel = kit.mat({ color: '#2f6f6d', rough: 0.25, side: kit.THREE.DoubleSide }), dark = kit.mat({ color: '#17151f', rough: 0.8 });
  return kit.group(kit.lathe([[0.07, 0.34], [0.14, 0.28], [0.5, 0.04], [0.54, 0]], enamel), kit.ball(0.12, kit.mat({ color: '#ffe0a0', glow: true, glowPower: 3 }), [0, 0.06, 0]), kit.cyl(0.018, 0.018, 2.9, dark, [0, 1.75, 0], 6));
}

/** Unpainted pine, one lamp behind it: light comes through under the door and between the boards. */
export function smallDoor(kit) {
  const pine = kit.mat({ color: '#d3a56a', rough: 0.75 }), raw = kit.mat({ color: '#b9874c', rough: 0.8 }), light = kit.mat({ color: '#7cf0dd', glow: true, glowPower: 1.7 }), g = kit.group();
  for (const s of [-1, 1]) g.add(kit.box(0.12, 2.2, 0.16, raw, [s * 0.58, 1.1, 0.08]));
  g.add(kit.box(1.28, 0.13, 0.16, raw, [0, 2.24, 0.08]), kit.box(1.04, 2.14, 0.012, light, [0, 1.09, 0.02], flat));
  for (let i = 0; i < 4; i++) g.add(kit.box(0.245, 2.08, 0.05, i % 2 ? pine : raw, [-0.386 + i * 0.257, 1.12, 0.06]));
  for (const y of [0.45, 1.75]) g.add(kit.box(0.98, 0.13, 0.03, pine, [0, y, 0.1]));
  g.add(kit.ball(0.045, kit.mat({ color: '#c89b4a', rough: 0.25, metal: 0.8 }), [0.4, 1.05, 0.15]), kit.box(0.2, 0.28, 0.008, kit.mat({ color: '#efe5d3', rough: 0.9 }), [-0.18, 1.45, 0.125], flat));
  return g;
}

let roof = null;
/** One word for whoever stands far away, one line for whoever comes closer. */
function roofPicture(THREE) {
  const { g, map, W, H } = picture(THREE, 1024, 292);
  g.fillStyle = '#ffdca6'; g.fillRect(0, 0, W, H);
  g.fillStyle = '#1a1228'; g.textAlign = 'center'; g.textBaseline = 'middle';
  fit(g, 'REPAIRS', W * 0.8, 170, px => `400 ${px}px 'Bungee', sans-serif`); g.fillText('REPAIRS', W / 2, 106);
  fit(g, ROUND, W * 0.93, 82, px => `700 ${px}px 'Barlow Condensed', 'Barlow', 'Arial Narrow', sans-serif`); g.fillText(ROUND, W / 2, 232);
  map.needsUpdate = true;
  return map;
}
export function roofSign(kit) {
  const iron = kit.mat({ color: '#2b2a33', rough: 0.5, metal: 0.4 }), g = kit.group(kit.box(7.3, 2.3, 0.14, iron, [0, 1.9, 0]));
  // Board and words are one picture: the sign costs the view from the terrace two draw calls. It is painted once and kept.
  roof ??= kit.mat({ own: true, map: roofPicture(kit.THREE), rough: 0.6, glow: '#ffffff', glowPower: 0.5 });
  g.add(faces(kit.THREE, 1, 1, [{ at: [0, 1.9, 0.08], w: 7, h: 2, px: [0, 0, 1, 1] }], roof));
  for (const x of [-3, -1, 1, 3]) g.add(kit.box(0.1, 1.8, 0.1, iron, [x, 0, -0.1], flat), turn(kit.box(0.08, 2, 0.08, iron, [x, 0.4, -0.55], flat), 0.55));
  return g;
}
