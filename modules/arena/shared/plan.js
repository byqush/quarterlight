// The plan of the yard: which place belongs where, in cells. North is -z. Frozen: ask the lead.
//
//                    z 0   heaps, the crane, the hall of the Press (W15.5)
//        the Ring          the Pit, 9 m deep (W15.3)            the Lot (W15.4)
//        (W15.4)           gallery all round it
//        the shed (W15.2)  the terrace, one arrives here (W15.1)   the court with the dummies (W15.2)
//                    z 159 the gate back to the city
export const SIZE = [5, 3, 5];             // chunks: 160 x 96 x 160 m
export const G = 32;                       // height of the ground: the first free cell
export const PIT_FLOOR = 23;
export const TERRACE = G + 3;

/** Boxes [x0, z0, x1, z1], both ends included. A place is built only inside its own box; heaps and walls round the yard belong to yard.js. */
export const PLACE = {
  pit: [54, 52, 105, 103],                 // with its gallery; the hole is PIT
  press: [54, 10, 105, 50],
  ring: [12, 54, 48, 94],
  lot: [111, 40, 148, 104],
  shed: [12, 100, 50, 134],
  court: [109, 110, 147, 134],
  terrace: [62, 124, 97, 150],
};
/** The hole of the Pit. Corners are cut by `cut` cells. */
export const PIT = { x0: 58, z0: 56, x1: 101, z1: 99, cut: 9, cx: 80, cz: 78 };
export const SPAWN = [80, TERRACE, 140, 0];

/** The air over a place as { x, y, z, w, h, d }, the way a bout wants its area: middle of the floor and full size. */
export const airOf = ([x0, z0, x1, z1], y, h) => ({ x: (x0 + x1 + 1) / 2, y, z: (z0 + z1 + 1) / 2, w: x1 - x0 + 1, h, d: z1 - z0 + 1 });
