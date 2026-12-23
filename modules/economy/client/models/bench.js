// W11.3: the workbench. A table that has been used for forty years: thick planks, a vice, a lamp on a bent arm, drawers with labels,
// tools hanging in their painted outlines, and something half finished. Nothing moves, and there are three finishes only
// (matt, metal, shining), so all of it is drawn with a few calls.
import { press } from './press.js';
import { nameBoard } from './stand.js';

const TAU = Math.PI * 2;
const WOOD = { color: '#8a5636', rough: 0.7 }, PALE = { color: '#b07a4c', rough: 0.7 }, TEAL = { color: '#17786d', rough: 0.7 }, DEEP = { color: '#115a53', rough: 0.7 };
const STEEL = { color: '#9aa6b2', metal: 0.75, rough: 0.35 }, BRASS = { color: '#c99a45', metal: 0.75, rough: 0.35 }, DARK = { color: '#2b2740', rough: 0.7 }, RED = { color: '#c8433f', rough: 0.7 };
const PAPER = { color: '#f5ecdd', rough: 0.7 };

/** Shapes without bevels: twelve triangles are enough for what is smaller than a hand. */
function tools(kit) {
  const { THREE } = kit, put = (o, at = [0, 0, 0], turn = [0, 0, 0]) => { o.position.set(...at); o.rotation.set(...turn); return o; };
  return {
    put,
    box: (w, h, d, opts, at, turn) => put(new THREE.Mesh(new THREE.BoxGeometry(w, h, d), kit.mat(opts)), at, turn),
    can: (top, bottom, h, opts, at, turn, seg = 6) => put(new THREE.Mesh(new THREE.CylinderGeometry(top, bottom, h, seg), kit.mat(opts)), at, turn),
    ring: (r, thick, opts, at, turn, arc = TAU) => put(new THREE.Mesh(new THREE.TorusGeometry(r, thick, 3, 8, arc), kit.mat(opts)), at, turn),
    pipe: (points, r, opts, along = 8) => new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(...p))), along, r, 4), kit.mat(opts)),
  };
}

export function workbench(kit) {
  const s = tools(kit), out = kit.group(), add = (...parts) => out.add(...parts), solid = opts => kit.mat(opts);

  // the table: two planks of different age, legs, a shelf below
  add(kit.box(2.3, 0.08, 0.46, solid(WOOD), [0, 0.92, 0.22]), s.box(2.3, 0.08, 0.4, PALE, [0, 0.92, -0.215]));
  for (const x of [-1.05, -0.12]) for (const z of [-0.34, 0.34]) add(s.box(0.1, 0.88, 0.1, WOOD, [x, 0.44, z]));
  add(s.box(0.96, 0.04, 0.72, PALE, [-0.58, 0.22, 0]), s.box(2.12, 0.09, 0.05, WOOD, [0, 0.83, 0.37]));
  // a crate and a coil of wire on the shelf
  add(s.box(0.4, 0.22, 0.4, PALE, [-0.78, 0.35, 0.02]), s.box(0.42, 0.03, 0.42, WOOD, [-0.78, 0.4, 0.02]), s.ring(0.13, 0.04, { color: '#d9763a', metal: 0.75, rough: 0.35 }, [-0.35, 0.28, 0.08], [Math.PI / 2, 0, 0]));

  // drawers, each with a label and a brass knob
  add(s.box(0.98, 0.84, 0.76, TEAL, [0.62, 0.44, -0.01]));
  for (let row = 0; row < 3; row++) for (let col = 0; col < 2; col++) {
    const x = 0.39 + col * 0.46, y = 0.19 + row * 0.25;
    add(s.box(0.42, 0.21, 0.03, DEEP, [x, y, 0.375]), s.box(0.05, 0.022, 0.035, BRASS, [x, y - 0.03, 0.405]), s.box(0.15, 0.05, 0.006, PAPER, [x, y + 0.05, 0.393]));
  }

  // the vice at the left front corner, jaws open a little, the bar across
  add(s.box(0.2, 0.13, 0.13, STEEL, [-0.86, 1.02, 0.36]), s.box(0.2, 0.13, 0.05, STEEL, [-0.86, 1.02, 0.51]), s.can(0.02, 0.02, 0.26, BRASS, [-0.86, 0.985, 0.55], [Math.PI / 2, 0, 0], 8),
    s.can(0.009, 0.009, 0.24, STEEL, [-0.86, 0.985, 0.66], [0, 0, 0.5], 6), s.can(0.07, 0.09, 0.05, STEEL, [-0.86, 0.975, 0.36]));

  // the wall of tools behind it, with a shelf of jars
  add(s.box(2.3, 0.92, 0.05, DEEP, [0, 1.42, -0.42]), s.box(2.34, 0.05, 0.08, WOOD, [0, 1.89, -0.41]), s.box(0.05, 0.92, 0.08, WOOD, [-1.15, 1.42, -0.41]), s.box(0.05, 0.92, 0.08, WOOD, [1.15, 1.42, -0.41]));
  const hang = (x, y, turn, ...parts) => add(s.put(kit.group(...parts), [x, y, -0.37], [0, 0, turn]));
  hang(-0.86, 1.52, 0.08, s.box(0.035, 0.36, 0.03, PALE), s.box(0.17, 0.07, 0.055, STEEL, [0.015, 0.19, 0]), s.box(0.05, 0.05, 0.05, STEEL, [-0.09, 0.19, 0]));                                    // hammer
  hang(-0.55, 1.5, -0.06, s.box(0.045, 0.3, 0.02, STEEL), s.ring(0.05, 0.018, STEEL, [0, 0.19, 0], [0, 0, 2.2], 4.4), s.ring(0.036, 0.014, STEEL, [0, -0.18, 0]));                             // spanner
  hang(-0.24, 1.5, 0, s.box(0.09, 0.13, 0.03, RED, [0, 0.17, 0]), s.box(0.1, 0.34, 0.008, STEEL, [0, -0.06, 0]));                                                                                 // saw
  hang(0.0, 1.5, 0, s.can(0.024, 0.02, 0.14, RED, [0, 0.12, 0], undefined, 6), s.box(0.014, 0.22, 0.014, STEEL, [0, -0.05, 0]));                                                  // screwdrivers
  hang(0.1, 1.51, 0, s.can(0.02, 0.017, 0.12, { color: '#ffb13d', rough: 0.7 }, [0, 0.11, 0], undefined, 6), s.box(0.013, 0.18, 0.013, STEEL, [0, -0.04, 0]));
  add(s.box(0.84, 0.035, 0.17, WOOD, [0.66, 1.42, -0.32]));
  [['#d9763a', 0.34], ['#ffd27a', 0.52], ['#38a99c', 0.7], ['#d58bff', 0.88]].forEach(([color, x], i) =>
    add(s.can(0.062, 0.062, 0.1 + (i % 2) * 0.025, { color, rough: 0.7 }, [x, 1.49 + (i % 2) * 0.0125, -0.31]), s.box(0.115, 0.022, 0.115, BRASS, [x, 1.56 + (i % 2) * 0.025, -0.31])));
  // the lamp: a foot, a bent arm, a red shade and a warm bulb over the work
  add(s.can(0.085, 0.1, 0.03, DARK, [-0.52, 0.975, -0.22], undefined, 9), s.pipe([[-0.52, 0.98, -0.22], [-0.6, 1.28, -0.2], [-0.52, 1.56, -0.06], [-0.36, 1.6, 0.1]], 0.014, BRASS, 9));
  add(s.can(0.035, 0.135, 0.13, RED, [-0.33, 1.54, 0.14], [-0.3, 0, 0], 8), s.can(0.055, 0.055, 0.05, { color: '#ffe2a8', glow: true, glowPower: 1.5 }, [-0.325, 1.475, 0.16], [-0.3, 0, 0], 8));

  // half finished: a rocket without its hat, the hat beside it, a plan under it, a gear and a few springs
  add(s.box(0.46, 0.006, 0.32, { color: '#2f62b8', rough: 0.7 }, [-0.12, 0.964, 0.18], [0, 0.18, 0]), s.box(0.3, 0.004, 0.006, PAPER, [-0.12, 0.969, 0.12], [0, 0.18, 0]), s.box(0.24, 0.004, 0.006, PAPER, [-0.14, 0.969, 0.22], [0, 0.18, 0]));
  add(s.can(0.06, 0.06, 0.24, { color: '#ff7a3d', rough: 0.7 }, [-0.1, 1.03, 0.17], [0, 0.18, Math.PI / 2], 9), s.can(0.063, 0.063, 0.035, PAPER, [-0.04, 1.03, 0.16], [0, 0.18, Math.PI / 2], 9), s.can(0, 0.078, 0.12, { color: '#d63a4f', rough: 0.7 }, [0.16, 1.02, 0.24], undefined, 9));
  add(s.can(0.09, 0.09, 0.025, BRASS, [0.42, 0.973, 0.2], undefined, 9), s.can(0.035, 0.035, 0.04, DARK, [0.42, 0.976, 0.2], undefined, 6), s.ring(0.035, 0.011, STEEL, [0.62, 0.972, 0.28], [Math.PI / 2, 0, 0]));
  add(s.box(0.26, 0.09, 0.2, RED, [0.9, 1.005, 0.02]), s.box(0.27, 0.02, 0.21, STEEL, [0.9, 1.055, 0.02]), s.ring(0.055, 0.01, STEEL, [0.9, 1.07, 0.02], [0, 0, 0], Math.PI));
  return kit.join(out);
}

/** What hangs around the bench in the market: its name under the awning, a warm lamp, and finished things on the shelf at the back. */
export function stall(kit, looks) {
  const s = tools(kit), out = kit.group(), board = nameBoard(kit, 'THE MENDING BENCH', { color: '#ffb27a', width: 4.3 });
  board.position.set(0, 2.45, 1.35);
  // Ida's label tape along the top of the tool wall; the bench stands a little in front of the mark
  const label = kit.sign('PUT IT BACK WHERE IT WAS', { color: '#f3f0e8', back: '#14161f', size: 0.075, font: 'vt323' });
  label.position.set(0.66, 1.75, -0.26);
  out.add(board, label);
  [['rocket', -2.1, 1.15], ['sky-lantern', -1.45, 1.25], ['sparkler', 1.85, 1.25]].forEach(([name, x, size]) => {
    const thing = looks.build(`economy:${name}`);
    thing.scale.setScalar(size);
    out.add(s.put(thing, [x, 1.5, -1.85], [0, -x * 0.12, 0]));
  });
  return press(kit, out);
}
