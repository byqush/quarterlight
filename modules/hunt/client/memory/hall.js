// Work in progress in the hall of the Repair Shop: the radio under the lamp and the dust over it, the sorting table, a sign without its last letter, what hangs, lies
// and leans around it. Three rough surfaces and one glow for all of them, so that each is drawn in a few calls. Owner: W13.3.
import { labelModel } from '../label.js';
import { faces, fit, picture } from '../traces/things.js';

const flat = { bevel: 0 };
const turn = (mesh, x = 0, y = 0, z = 0) => { mesh.rotation.set(x, y, z); return mesh; };
const matt = (kit, color) => kit.mat({ color, rough: 0.5 }), metal = (kit, color = '#a3a7ae') => kit.mat({ color, rough: 0.33, metal: 0.75 }), glow = (kit, color) => kit.mat({ color, glow: true, glowPower: 1.5 });

/** A radio, its back towards whoever comes in: five valves that glow, a loudspeaker, and the back that leans beside it. The dial on the other side is lit, too. */
export function radio(kit) {
  const wood = matt(kit, '#8a4f31'), dark = matt(kit, '#1d1a24'), steel = metal(kit), copper = metal(kit, '#c1744c'), g = kit.group();
  g.add(kit.box(0.98, 0.035, 0.36, wood, [0, 0.018, 0]), kit.box(0.98, 0.045, 0.36, wood, [0, 0.52, 0]), kit.box(0.035, 0.5, 0.36, wood, [-0.475, 0.27, 0]), kit.box(0.035, 0.5, 0.36, wood, [0.475, 0.27, 0]), kit.box(0.93, 0.48, 0.02, dark, [0, 0.27, -0.16], flat));
  g.add(kit.box(0.88, 0.07, 0.26, steel, [0, 0.075, 0.01]), kit.box(0.14, 0.15, 0.13, dark, [0.35, 0.185, 0]), kit.box(0.09, 0.17, 0.06, copper, [0.35, 0.185, 0], flat));
  g.add(turn(kit.cyl(0.13, 0.05, 0.07, matt(kit, '#b9a88a'), [-0.29, 0.33, -0.11], 16), Math.PI / 2), turn(kit.cyl(0.055, 0.055, 0.06, steel, [-0.29, 0.33, -0.05], 10), Math.PI / 2));
  for (const [x, z, h, c] of [[-0.12, 0.05, 0.17, '#ff9a52'], [-0.01, -0.02, 0.13, '#ffb46a'], [0.09, 0.06, 0.18, '#ff8a48'], [0.19, -0.02, 0.12, '#ffb46a'], [-0.24, 0.07, 0.1, '#ffb46a']]) g.add(kit.cyl(0.026, 0.028, h, glow(kit, c), [x, 0.135 + h / 2, z], 8), kit.cyl(0.034, 0.034, 0.03, dark, [x, 0.125, z], 8));
  [['#c9353f', 0.02], ['#38d6c4', 0.06], ['#ffd27a', 0.1]].forEach(([c, x], i) => g.add(kit.tube([[x - 0.3, 0.12, 0.13], [x - 0.1, 0.2 + i * 0.03, 0.17], [x + 0.16, 0.1, 0.16], [x + 0.4, 0.02, 0.26 + i * 0.03]], 0.006, matt(kit, c))));
  g.add(kit.box(0.62, 0.05, 0.012, glow(kit, '#ffd27a'), [0.1, 0.4, -0.185], flat));
  for (const x of [-0.12, 0.32]) g.add(turn(kit.cyl(0.035, 0.035, 0.03, copper, [x, 0.27, -0.19], 10), Math.PI / 2));
  // the back leans against the side, six rows of holes in it
  const back = kit.group(kit.box(0.7, 0.46, 0.014, matt(kit, '#a8763f'), [0, 0.23, 0], flat));
  for (let i = 0; i < 6; i++) back.add(kit.box(0.42, 0.014, 0.018, dark, [0, 0.1 + i * 0.05, 0], flat));
  back.position.set(-0.86, 0, -0.02); back.rotation.set(-0.24, 0.3, 0);
  // the drawing she worked from, and four screws in the order they came out
  g.add(back, kit.box(0.44, 0.006, 0.3, matt(kit, '#d8dfe4'), [0.86, 0.004, 0.2], flat));
  for (let i = 0; i < 4; i++) g.add(kit.box(0.3 - (i % 2) * 0.1, 0.003, 0.008, matt(kit, '#2f5b7f'), [0.84, 0.009, 0.11 + i * 0.05], flat), kit.cyl(0.011, 0.011, 0.014, steel, [-0.42 + i * 0.05, 0.007, 0.3], 6));
  return g;
}

/** Trays with what fell out of machines. One of the bulbs works. At the end a round tube that draws a green wave. */
export function sorting(kit) {
  const top = matt(kit, '#b98f5c'), wood = matt(kit, '#5a3a26'), dark = matt(kit, '#1d1a24'), steel = metal(kit), brass = metal(kit, '#c89b4a'), g = kit.group(kit.box(3, 0.06, 0.86, top, [0, 0.81, 0]), kit.box(2.8, 0.04, 0.66, wood, [0, 0.24, 0]));
  for (const x of [-1.4, 0, 1.4]) for (const z of [-0.34, 0.34]) g.add(kit.box(0.09, 0.8, 0.09, wood, [x, 0.4, z], flat));
  for (const [x, h, c] of [[-1.1, 0.34, '#6d4736'], [-0.55, 0.26, '#2f6f6d'], [0.5, 0.4, '#6d4736'], [1.05, 0.3, '#8b3b34']]) g.add(kit.box(0.46, h, 0.5, matt(kit, c), [x, 0.26 + h / 2, 0]));
  // three trays
  for (const x of [-1.12, -0.48, 0.16]) {
    g.add(kit.box(0.56, 0.02, 0.62, wood, [x, 0.85, 0], flat));
    for (const s of [-1, 1]) g.add(kit.box(0.56, 0.08, 0.025, wood, [x, 0.88, s * 0.3], flat), kit.box(0.025, 0.08, 0.62, wood, [x + s * 0.27, 0.88, 0], flat));
    g.add(kit.box(0.52, 0.06, 0.02, wood, [x, 0.875, 0], flat));
  }
  const paints = ['#d3cdbf', '#c9353f', '#38a89c', '#d3cdbf', '#e6aa45', '#5f86c0'].map(c => matt(kit, c));
  for (let i = 0; i < 12; i++) { const x = -1.3 + (i % 4) * 0.12, z = -0.2 + Math.floor(i / 4) * 0.2, on = i === 6; g.add(kit.cyl(0.034, 0.02, 0.07, on ? glow(kit, '#ffd27a') : paints[i % 6], [x, 0.915, z], 6), kit.cyl(0.018, 0.018, 0.03, brass, [x, 0.875, z], 6)); }
  for (let i = 0; i < 9; i++) g.add(turn(kit.box(0.05 + (i % 3) * 0.03, 0.022, 0.022, i % 2 ? steel : brass, [-0.66 + (i % 3) * 0.17, 0.875, -0.2 + Math.floor(i / 3) * 0.2], flat), 0, i * 1.3));
  [['#c9353f', 0.02, -0.16], ['#38a89c', 0.29, -0.16], ['#e6aa45', 0.02, 0.15], ['#5f86c0', 0.29, 0.15]].forEach(([c, x, z]) => g.add(kit.cyl(0.075, 0.075, 0.11, matt(kit, c), [x, 0.915, z], 10), kit.cyl(0.09, 0.09, 0.016, wood, [x, 0.977, z], 10)));
  // the scope
  g.add(kit.box(0.56, 0.46, 0.5, matt(kit, '#3b4a55'), [1.12, 1.07, -0.04]), kit.box(0.5, 0.4, 0.02, dark, [1.12, 1.07, 0.215], flat));
  const tube = turn(kit.cyl(0.14, 0.14, 0.03, matt(kit, '#0b2018'), [1.05, 1.11, 0.225], 20), Math.PI / 2), wave = [];
  for (let i = 0; i <= 12; i++) wave.push([0.94 + i * 0.0183, 1.11 + Math.sin(i / 12 * Math.PI * 4) * 0.055, 0.246]);
  g.add(tube, kit.tube(wave, 0.006, glow(kit, '#66ef8e')));
  for (const y of [0.95, 1.07, 1.19]) g.add(turn(kit.cyl(0.028, 0.028, 0.03, brass, [1.3, y, 0.23], 8), Math.PI / 2));
  g.add(kit.tube([[0.9, 0.93, 0.22], [0.7, 0.86, 0.36], [0.5, 0.87, 0.3], [0.38, 0.93, 0.2]], 0.008, matt(kit, '#c9353f')));
  return kit.group(g, labelModel(kit, 'BULBS. ONE OF THEM WORKS.', { size: 0.09, at: [-1.0, 0.7, 0.432] }), labelModel(kit, 'SCREWS, FOUND ON FLOORS', { size: 0.09, at: [0.1, 0.7, 0.432] }));
}

/** The letters of the sign, painted once: three with their bulbs on, one still bare. */
let letters = null;
function lettersOf(kit) {
  const { g, map, W, H } = picture(kit.THREE, 1024, 320);
  [...'NEXT'].forEach((c, i) => {
    const x = i * 256, on = i < 3;
    g.fillStyle = on ? '#fff0cf' : '#6c6056'; g.fillRect(x, 0, 256, H);
    g.fillStyle = on ? '#a3243f' : '#4a2a33'; g.fillRect(x + 12, 12, 232, H - 24);
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = on ? '#fff3d8' : '#8d8070';
    fit(g, c, 190, 250, px => `400 ${px}px 'Bungee', sans-serif`); g.fillText(c, x + 128, H / 2 + 10);
    for (let k = 0; k < 7; k++) for (const [dx, dy] of [[34 + k * 31.5, 28], [34 + k * 31.5, H - 28], ...(k ? [[28, 28 + k * 37.5], [228, 28 + k * 37.5]] : [])]) {
      g.fillStyle = on ? '#ffd27a' : '#1d1a24'; g.beginPath(); g.arc(x + dx, dy, on ? 9 : 6, 0, 7); g.fill();
    }
  });
  map.needsUpdate = true;
  return kit.mat({ own: true, map, rough: 0.5, glow: '#ffffff', glowPower: 0.42 });
}
export function nextSign(kit) {
  letters ??= lettersOf(kit);
  const wood = matt(kit, '#b98f5c'), leg = matt(kit, '#6b4630'), back = matt(kit, '#5a1f2d'), g = kit.group(kit.box(3.1, 0.05, 0.74, wood, [0, 0.78, 0])), list = [];
  for (const x of [-1.15, 1.15]) { g.add(kit.box(0.08, 0.07, 0.7, leg, [x, 0.72, 0], flat)); for (const s of [-1, 1]) for (const t of [-1, 1]) g.add(turn(kit.box(0.05, 0.76, 0.05, leg, [x + t * 0.1, 0.36, s * 0.26], flat), s * -0.16, 0, t * 0.26)); }
  for (let i = 0; i < 3; i++) { const x = -1.16 + i * 0.72; g.add(kit.box(0.68, 0.86, 0.13, back, [x, 1.235, -0.16])); list.push({ at: [x, 1.235, -0.092], w: 0.64, h: 0.8, px: [i * 256, 0, 256, 320] }); }
  g.add(turn(kit.box(0.68, 0.86, 0.13, back, [1.08, 0.872, 0]), Math.PI / 2, 0, 0.12));
  list.push({ at: [1.08, 0.94, 0], w: 0.64, h: 0.68, px: [768, 0, 256, 320], tilt: Math.PI / 2 });
  g.add(kit.box(1.9, 0.05, 0.05, leg, [-0.44, 0.83, -0.27], flat), kit.tube([[0.6, 0.9, -0.12], [0.76, 0.83, 0.1], [0.62, 0.815, 0.26], [0.78, 0.82, 0.3]], 0.009, matt(kit, '#1d1a24')));
  for (let i = 0; i < 5; i++) g.add(kit.cyl(0.03, 0.018, 0.065, matt(kit, '#d3cdbf'), [-0.2 + i * 0.11, 0.84, 0.24 + (i % 2) * 0.05], 6));
  return kit.group(g, faces(kit.THREE, 1024, 320, list, letters), labelModel(kit, 'T TO FOLLOW', { size: 0.11, at: [1.05, 0.63, 0.375] }));
}

/** A cabinet laid on its face across two trestles, so that one can reach in from above. Its back stands against it, a hand lamp lies in it. */
export function patient(kit) {
  const paint = matt(kit, '#2f5b7f'), dark = matt(kit, '#17151f'), wood = matt(kit, '#b98f5c'), leg = matt(kit, '#6b4630'), board = matt(kit, '#1f5a44'), steel = metal(kit), brass = metal(kit, '#c89b4a'), g = kit.group();
  for (const z of [-0.62, 0.62]) { g.add(kit.box(0.96, 0.07, 0.09, wood, [0, 0.5, z], flat)); for (const s of [-1, 1]) for (const t of [-1, 1]) g.add(turn(kit.box(0.045, 0.52, 0.045, leg, [s * 0.38, 0.24, z + t * 0.09], flat), t * -0.2)); }
  for (const s of [-1, 1]) g.add(kit.box(0.04, 0.74, 1.02, paint, [s * 0.36, 0.91, 0.46]), kit.box(0.04, 0.5, 0.94, paint, [s * 0.36, 1.03, -0.5]));
  g.add(kit.box(0.7, 0.06, 1.9, dark, [0, 0.78, 0]), kit.box(0.7, 0.62, 0.04, paint, [0, 0.95, 0.95]), kit.box(0.74, 0.42, 0.24, paint, [0, 1.04, -0.87]), kit.box(0.7, 0.4, 0.03, paint, [0, 1, 0.02], flat));
  g.add(kit.box(0.42, 0.03, 0.5, board, [0.06, 1.0, 0.42], flat), kit.box(0.2, 0.16, 0.16, steel, [-0.2, 0.9, 0.78]), kit.box(0.36, 0.3, 0.34, dark, [0, 0.96, -0.36]), turn(kit.cyl(0.1, 0.17, 0.2, steel, [0, 1.12, -0.36], 12), 0));
  for (let i = 0; i < 6; i++) g.add(kit.box(0.09, 0.03, 0.05, dark, [-0.06 + (i % 3) * 0.12, 1.03, 0.3 + Math.floor(i / 3) * 0.2], flat));
  [['#c9353f', -0.2], ['#ffd27a', -0.08], ['#38a89c', 0.04], ['#5f86c0', 0.16]].forEach(([c, x], i) => g.add(kit.tube([[x, 1.02, 0.62], [x - 0.04, 1.2 + i * 0.02, 0.4], [x * 0.5, 1.22, 0.1], [x * 0.3, 1.16, -0.24]], 0.009, matt(kit, c))));
  // the hand lamp and its lead
  g.add(turn(kit.cyl(0.05, 0.05, 0.16, glow(kit, '#ffd9a0'), [0.24, 1.12, 0.74], 8), Math.PI / 2, 0, 0.3), turn(kit.cyl(0.03, 0.03, 0.14, leg, [0.28, 1.12, 0.9], 8), Math.PI / 2, 0, 0.3), kit.tube([[0.31, 1.12, 0.96], [0.42, 0.9, 1.04], [0.46, 0.2, 0.98], [0.5, 0.012, 0.6], [0.52, 0.012, -0.4]], 0.01, dark));
  g.add(turn(kit.box(0.025, 0.62, 1.3, matt(kit, '#a8763f'), [-0.52, 0.32, 0.1], flat), 0, 0, -0.18));
  g.add(kit.box(0.24, 0.02, 0.05, brass, [-0.18, 1.35 - 0.04, -0.87], flat));
  const words = labelModel(kit, 'HAVING A LIE-DOWN', { size: 0.11, at: [0, 0, 0] });
  words.position.set(-0.395, 1.03, -0.5); words.rotation.y = -Math.PI / 2;
  return kit.group(g, words);
}

/** Two trays on wheels: spools, a transformer, a loudspeaker, a jar of brushes, and the cup of screws one always kicks over. */
export function trolley(kit) {
  const frame = metal(kit), tray = matt(kit, '#2f6f6d'), dark = matt(kit, '#1d1a24'), g = kit.group();
  for (const y of [0.24, 0.78]) { g.add(kit.box(1, 0.025, 0.54, tray, [0, y, 0], flat)); for (const s of [-1, 1]) g.add(kit.box(1, 0.06, 0.02, tray, [0, y + 0.03, s * 0.27], flat), kit.box(0.02, 0.06, 0.54, tray, [s * 0.5, y + 0.03, 0], flat)); }
  for (const x of [-0.48, 0.48]) for (const z of [-0.25, 0.25]) g.add(kit.cyl(0.015, 0.015, 0.78, frame, [x, 0.46, z], 6), turn(kit.cyl(0.05, 0.05, 0.03, dark, [x, 0.05, z], 10), 0, 0, Math.PI / 2));
  g.add(kit.tube([[0.48, 0.8, -0.25], [0.56, 0.95, -0.25], [0.56, 0.95, 0.25], [0.48, 0.8, 0.25]], 0.014, frame));
  [['#c9353f', -0.36, 0.1], ['#e6aa45', -0.16, 0.14], ['#5f86c0', -0.3, -0.13]].forEach(([c, x, z]) => g.add(kit.cyl(0.07, 0.07, 0.13, matt(kit, c), [x, 0.87, z], 10), kit.cyl(0.09, 0.09, 0.014, matt(kit, '#b98f5c'), [x, 0.942, z], 10)));
  g.add(turn(kit.cyl(0.16, 0.06, 0.09, matt(kit, '#b9a88a'), [0.14, 0.88, -0.06], 14), 0.5), kit.cyl(0.05, 0.045, 0.12, matt(kit, '#d9ccae'), [0.36, 0.85, 0.14], 10));
  for (let i = 0; i < 4; i++) g.add(turn(kit.box(0.012, 0.24, 0.012, matt(kit, i % 2 ? '#b98f5c' : '#8a2440'), [0.35 + i * 0.012, 0.95, 0.14], flat), 0.2 - i * 0.12, 0, 0.18 - i * 0.12));
  g.add(kit.box(0.3, 0.24, 0.26, matt(kit, '#3b4a55'), [-0.24, 0.37, 0]), kit.box(0.24, 0.16, 0.3, matt(kit, '#8a4f31'), [0.2, 0.33, 0]), kit.box(0.12, 0.17, 0.31, metal(kit, '#c1744c'), [0.2, 0.33, 0], flat));
  return g;
}

/** A cabinet's worth of something, and a cloth over it. */
export function sheet(kit, { text }) {
  const cloth = matt(kit, '#b9b3b8'), fold = matt(kit, '#9f99a3'), cord = matt(kit, '#8a2440'), g = kit.group(kit.box(0.9, 1.06, 0.88, cloth, [0, 0.55, 0], { bevel: 0.1 }), kit.box(0.84, 0.94, 0.56, cloth, [0, 1.4, -0.12], { bevel: 0.12 }));
  for (let i = 0; i < 16; i++) {
    const a = i / 16 * Math.PI * 2 + (i % 3) * 0.07, x = Math.max(-0.46, Math.min(0.46, Math.sin(a) * 0.62)), z = Math.max(-0.45, Math.min(0.45, Math.cos(a) * 0.62));
    g.add(turn(kit.cyl(0.03, 0.075, 1 + (i % 4) * 0.06, i % 2 ? cloth : fold, [x, 0.5 + (i % 4) * 0.03, z], 6), Math.cos(a) * -0.06, 0, Math.sin(a) * 0.06));
  }
  g.add(kit.tube([[0.47, 1.02, 0.45], [0.5, 1, -0.44], [-0.5, 1.03, -0.44], [-0.47, 1, 0.45], [0, 0.97, 0.49], [0.47, 1.02, 0.45]], 0.014, cord));
  return kit.group(g, labelModel(kit, text, { size: 0.1, at: [0, 1.1, 0.48] }));
}

export function ladder(kit, { text }) {
  const wood = matt(kit, '#9a6b3c'), step = matt(kit, '#b98f5c'), lean = kit.group();
  for (const s of [-1, 1]) lean.add(kit.box(0.05, 2.75, 0.08, wood, [s * 0.26, 1.37, 0]));
  for (let i = 0; i < 8; i++) lean.add(turn(kit.box(0.5, 0.03, 0.09, step, [0, 0.3 + i * 0.31, 0], flat), 0.26, 0, i === 2 ? 0.07 : 0));
  lean.add(labelModel(kit, text, { size: 0.062, at: [0, 0.955, 0.052] }));
  lean.position.z = 0.78; lean.rotation.x = -0.26;
  return kit.group(lean);
}

/** An apron, an umbrella, and one peg with nothing on it. */
export function pegs(kit, { text }) {
  const wood = matt(kit, '#6b4630'), brass = metal(kit, '#c89b4a'), apron = matt(kit, '#2f5b7f'), edge = matt(kit, '#23436a'), red = matt(kit, '#8a2440'), g = kit.group(kit.box(1.4, 0.13, 0.03, wood, [0, 0.98, 0.015]));
  for (const x of [-0.5, 0, 0.5]) g.add(turn(kit.cyl(0.018, 0.024, 0.12, brass, [x, 0.98, 0.08], 8), Math.PI / 2));
  g.add(kit.tube([[-0.62, 0.76, 0.06], [-0.5, 0.98, 0.1], [-0.38, 0.76, 0.06]], 0.012, edge), kit.box(0.3, 0.3, 0.03, apron, [-0.5, 0.63, 0.06]), kit.box(0.52, 0.5, 0.04, apron, [-0.5, 0.26, 0.07]), kit.box(0.32, 0.17, 0.02, edge, [-0.5, 0.3, 0.096], flat), turn(kit.box(0.025, 0.2, 0.02, brass, [-0.44, 0.4, 0.1], flat), 0, 0, 0.12));
  g.add(kit.cyl(0.055, 0.02, 0.62, red, [0, 0.5, 0.08], 8), kit.cyl(0.012, 0.012, 0.14, brass, [0, 0.13, 0.08], 6), kit.tube([[0, 0.8, 0.08], [0, 0.96, 0.09], [0.05, 1.02, 0.09], [0.09, 0.96, 0.09]], 0.014, wood));
  return kit.group(g, labelModel(kit, text, { size: 0.1, at: [0.42, 0.78, 0.004] }));
}

/** Cushions, a folded blanket, and a book lying on its face. */
export function windowSeat(kit) {
  const plum = matt(kit, '#6a3556'), rose = matt(kit, '#a8475a'), teal = matt(kit, '#3b7672'), cream = matt(kit, '#d9ccae'), navy = matt(kit, '#2b3f6b'), g = kit.group();
  for (const x of [-1.28, 0, 1.28]) g.add(kit.box(1.25, 0.12, 0.84, plum, [x, 0.56, 0], { bevel: 0.05 }));
  g.add(turn(kit.box(0.46, 0.4, 0.15, rose, [-1.72, 0.8, -0.26], { bevel: 0.07 }), -0.3, 0.5), turn(kit.box(0.42, 0.36, 0.14, teal, [1.7, 0.78, -0.26], { bevel: 0.07 }), -0.3, -0.45), turn(kit.box(0.38, 0.32, 0.13, cream, [1.38, 0.76, -0.3], { bevel: 0.06 }), -0.35, -0.1));
  [teal, cream, rose, cream, teal].forEach((c, i) => g.add(kit.box(0.12, 0.09, 0.56, c, [-0.24 + i * 0.12, 0.665, -0.08], { bevel: 0.03 })));
  g.add(turn(kit.box(0.17, 0.014, 0.24, navy, [0.56, 0.665, 0.06], flat), 0, 0.3, 0.42), turn(kit.box(0.17, 0.014, 0.24, navy, [0.71, 0.665, 0.015], flat), 0, 0.3, -0.42), turn(kit.box(0.29, 0.02, 0.21, cream, [0.635, 0.645, 0.037], flat), 0, 0.3));
  return g;
}

export function mat(kit) {
  return kit.group(kit.box(1.7, 0.024, 0.8, matt(kit, '#4c3d33'), [0, 0.012, 0], flat), kit.box(1.5, 0.026, 0.6, matt(kit, '#6d5743'), [0, 0.013, 0], flat));
}

// ── light one can see ─────────────────────────────────────────────────────
const GRAINS = 110, HIGH = 1.8, WIDE = 1.35;                  // metres: from the bench up to the lamp, and half as wide as the light gets
const CONE = /* glsl */`
varying float vUp; varying vec3 vNormalV, vEye;
void main() { vUp = uv.y; vec4 at = modelViewMatrix * vec4(position, 1.0); vNormalV = normalMatrix * normal; vEye = -at.xyz; gl_Position = projectionMatrix * at; }`;
const HAZE = /* glsl */`
uniform vec3 uColor;
varying float vUp; varying vec3 vNormalV, vEye;
void main() {
  float face = abs(dot(normalize(vNormalV), normalize(vEye)));
  gl_FragColor = vec4(uColor * 0.075 * face * face * smoothstep(0.0, 0.75, vUp) * smoothstep(0.6, 2.5, length(vEye)), 1.0);
}`;
const GRAIN = /* glsl */`
attribute vec3 seed; uniform float uTime, uCalm, uTall; varying float vShine;
void main() {
  float t = uTime * 0.02 * uCalm, y = fract(seed.y - t * (0.5 + seed.x)), a = seed.x * 6.283 + t * (seed.z - 0.5) * 9.0, r = sqrt(seed.z) * mix(${WIDE.toFixed(2)}, 0.35, y) * 0.92;
  vec4 at = modelViewMatrix * vec4(cos(a) * r, y * ${HIGH.toFixed(2)}, sin(a) * r + sin(t * 7.0 + seed.x * 40.0) * 0.05, 1.0);
  vShine = (0.35 + 0.65 * pow(0.5 + 0.5 * sin(uTime * uCalm * (0.4 + seed.z) + seed.x * 90.0), 3.0)) * smoothstep(0.0, 0.12, y) * smoothstep(1.0, 0.85, y);
  gl_PointSize = clamp(uTall * 0.0065 / -at.z, 1.0, 5.0); gl_Position = projectionMatrix * at;
}`;
const SPECK = /* glsl */`
uniform vec3 uColor; varying float vShine;
void main() { float d = length(gl_PointCoord - 0.5) * 2.0; gl_FragColor = vec4(uColor * vShine * 0.75 * smoothstep(1.0, 0.2, d), 1.0); }`;

/** The light below the lamp, and the dust that turns in it. Its foot is the bench. Two draw calls, nothing to update but whether it may move. */
export function beam(kit, app) {
  const { THREE } = kit, { uTime } = app.engine.uniforms, uCalm = { value: 1 }, uTall = { value: 900 }, color = { value: new THREE.Color('#ffd9a0') }, seen = { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending };
  const cone = new THREE.Mesh(new THREE.CylinderGeometry(0.36, WIDE, HIGH, 28, 1, true), new THREE.ShaderMaterial({ ...seen, side: THREE.DoubleSide, vertexShader: CONE, fragmentShader: HAZE, uniforms: { uColor: color } }));
  cone.position.y = HIGH / 2;
  const at = new Float32Array(GRAINS * 3), seed = new Float32Array(GRAINS * 3), g = new THREE.BufferGeometry();
  for (let i = 0, s = 71; i < seed.length; i++) { s = (s * 16807) % 2147483647; seed[i] = s / 2147483647; }
  g.setAttribute('position', new THREE.BufferAttribute(at, 3)); g.setAttribute('seed', new THREE.BufferAttribute(seed, 3));
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, HIGH / 2, 0), 2);
  const dust = new THREE.Points(g, new THREE.ShaderMaterial({ ...seen, vertexShader: GRAIN, fragmentShader: SPECK, uniforms: { uTime, uCalm, uTall, uColor: color } }));
  cone.castShadow = dust.castShadow = false;
  const view = kit.group(cone, dust);
  let ask = 0;                                               // frames until the size of the picture is asked for again: the answer costs a sorted list of all frames
  view.userData.rest = calm => { uCalm.value = calm ? 0 : 1; if (ask-- <= 0) { ask = 90; uTall.value = app.engine.stats().height || 900; } };
  return view;
}
