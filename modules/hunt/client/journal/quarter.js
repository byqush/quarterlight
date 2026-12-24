// One quarter as a thing in the world: the one somebody holds out, and the one that goes from hand to hand; and the empty setting it leaves behind. Owner: W13.1.
import { quarterOf } from '../../shared/ids.js';

/** A quarter circle of brass with a burning pane, r metres in radius, upright, its middle at 0. Two draw calls. */
export function quarterModel(kit, r = 0.13) {
  const { THREE } = kit, gold = kit.mat({ color: '#d9a24a', rough: 0.3, metal: 0.8 }), deep = r * 0.22, piece = kit.group();
  const slice = new THREE.Mesh(new THREE.CylinderGeometry(r, r, deep, 14, 1, false, 0, Math.PI / 2), gold);
  slice.rotation.x = Math.PI / 2;
  slice.position.set(-r * 0.42, r * 0.42, 0);
  const pane = kit.mat({ color: quarterOf('fourth').color, glow: true, glowPower: 1.8 });
  piece.add(slice,
    kit.box(r, r * 0.06, deep, gold, [r * 0.08, r * 0.42, 0]), kit.box(r * 0.06, r, deep, gold, [-r * 0.42, -r * 0.08, 0]),       // the two cut edges
    kit.box(r * 0.44, r * 0.44, deep * 1.25, pane, [-r * 0.12, r * 0.12, 0]));
  return kit.join(piece);
}

/** The setting of a coin in which a quarter lay: brass, and a hole in the shape of what is gone. For the bag. */
export function settingModel(kit) {
  const gold = kit.mat({ color: '#a2762b', rough: 0.45, metal: 0.7 }), dark = kit.mat({ color: '#15121d', rough: 0.9 }), felt = kit.mat({ color: '#4a1a30', rough: 1 });
  return kit.join(kit.group(
    kit.box(0.44, 0.08, 0.34, dark, [0, 0.04, 0], { bevel: 0.01 }), kit.box(0.38, 0.012, 0.28, felt, [0, 0.085, 0]),
    kit.box(0.2, 0.03, 0.022, gold, [0, 0.1, 0.1]), kit.box(0.2, 0.03, 0.022, gold, [0, 0.1, -0.1]), kit.box(0.022, 0.03, 0.2, gold, [-0.1, 0.1, 0]), kit.box(0.022, 0.03, 0.2, gold, [0.1, 0.1, 0]),
    kit.box(0.16, 0.05, 0.02, gold, [0, 0.03, 0.172])));
}
