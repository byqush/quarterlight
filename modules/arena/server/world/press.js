// The hall of the Press, behind the Pit: an open hall with a hole in its roof, wide enough to fight in, its dark front with the name, and the bell. Owner: W15.5.
import { MARK, PROP } from '../../shared/ids.js';
import { G, PLACE } from '../../shared/plan.js';

export const VERSION = 2;

const [X0, , X1] = PLACE.press, MID = (X0 + X1 + 1) / 2;
/** The floor one fights on, in cells, both ends included. x: its middle, back: z where the Press comes down, in: z where people come in. */
export const HALL = { x0: X0 + 3, z0: 14, x1: X1 - 3, z1: 43, x: MID, back: 23, in: 40 };

const FRONT = 44, HIGH = 14;               // z of the front; metres to the roof
const DOOR = 15;                           // half the width of the opening
const HOLE = { x0: MID - 11, x1: MID + 10, z0: 17, z1: 36 };        // where the roof came down

export function build(w, b) {
  const { x0, x1, z0, z1 } = HALL, L = x0 - 1, R = x1 + 1, B = z0 - 1, TOP = G + HIGH;
  const sheet = b('corrugated'), dark = b('steel-dark'), brick = b('brick-soot'), hazard = b('hazard'), flood = b('arena:flood'), pane = b('window-warm'), blind = b('window-dark'), roof = b('corrugated-rust');
  w.box(PLACE.press[0], G, PLACE.press[1], PLACE.press[2], G + 27, FRONT, 0);

  // floor: oily concrete, a lit line where the fight ends, and the tracks on which the Press was rolled in
  w.box(L, G - 1, B, R, G - 1, FRONT + 1, b('arena:floor-pit'));
  const line = b('arena:line-ember');
  w.box(x0, G - 1, z0, x1, G - 1, z0, line); w.box(x0, G - 1, z1, x1, G - 1, z1, line); w.box(x0, G - 1, z0, x0, G - 1, z1, line); w.box(x1, G - 1, z0, x1, G - 1, z1, line);
  for (const x of [MID - 4, MID + 3]) w.box(x, G - 1, z0 + 1, x, G - 1, z1 - 1, b('tread'));

  // three walls: soot brick below, sheet metal above, a band of factory windows between them
  const wall = (ax, az, bx, bz) => { w.box(ax, G, az, bx, G + 4, bz, brick); w.box(ax, G + 5, az, bx, TOP, bz, sheet); };
  wall(L, B, R, B); wall(L, B, L, FRONT); wall(R, B, R, FRONT);
  for (let z = z0 + 1; z < z1; z++) for (const x of [L, R]) if ((z - z0) % 6 < 4) w.box(x, G + 7, z, x, G + 9, z, w.rng() < 0.72 ? pane : blind);
  for (let x = x0 + 2; x < x1 - 1; x++) if (Math.abs(x + 0.5 - MID) > 9 && (x - x0) % 6 < 4) w.box(x, G + 7, B, x, G + 9, B, w.rng() < 0.72 ? pane : blind);
  // pillars against the walls, each with a floodlight that looks down
  for (let z = z0 + 3; z <= z1; z += 8) for (const [x, s] of [[x0, 1], [x1, -1]]) { w.box(x, G, z, x, TOP - 1, z, dark); w.box(x, G, z, x, G + 1, z, hazard); w.set(x + s, G + 6, z, flood); }
  // the shutter it came through, and what Amalgam wrote over it
  w.box(MID - 6, G, B, MID + 5, G + 7, B, b('shutter'));
  w.box(MID - 7, G + 8, B, MID + 6, G + 8, B, hazard);
  for (const x of [MID - 7, MID + 6]) { w.box(x, G, B, x, G + 7, B, hazard); w.set(x, G + 6, z0, flood); }
  for (const [text, y] of [['PLAY ON,', 11.1], ['FOR A SMALL CHARGE', 9.3]]) w.prop('core:marquee', MID, G + y, z0 + 0.02, { scale: 1.2, data: { text, color: '#f5ecdd', back: '#3b3e4c', frame: '#8d8799' } });

  // the roof with its hole: beams that still hold, sheets that hang
  for (let z = B; z <= FRONT; z++) for (let x = L; x <= R; x++) {
    const inHole = x >= HOLE.x0 + w.noise.noise2(z / 3, 4) * 2 && x <= HOLE.x1 + w.noise.noise2(z / 3, 9) * 2 && z >= HOLE.z0 + w.noise.noise2(x / 3, 1) * 2 && z <= HOLE.z1 + w.noise.noise2(x / 3, 6) * 2;
    if (!inHole) w.set(x, TOP, z, roof);
  }
  for (let z = z0 + 3; z <= z1; z += 8) {
    const whole = z < HOLE.z0 || z > HOLE.z1;
    for (const [a, e] of whole ? [[x0, x1]] : [[x0, HOLE.x0 - 1], [HOLE.x1 + 2, x1]]) w.box(a, TOP - 1, z, e, TOP - 1, z, dark);
    if (whole) for (const x of [MID - 9, MID, MID + 8]) w.set(x, TOP - 2, z, b('lamp-sodium'));
  }

  // the front: a stepped gable with the name, and an opening as wide as a street
  w.box(L, G, FRONT, R, TOP + 2, FRONT, sheet);
  w.box(MID - 18, TOP + 3, FRONT, MID + 17, TOP + 7, FRONT, sheet);
  w.box(MID - 13, TOP + 8, FRONT, MID + 12, TOP + 9, FRONT, sheet);
  for (const [half, y] of [[(R - L + 1) / 2, TOP + 2], [18, TOP + 7], [13, TOP + 9]]) w.box(MID - half, y, FRONT, MID + half - 1, y, FRONT, dark);
  w.box(MID - DOOR, G, FRONT, MID + DOOR - 1, G + 10, FRONT, 0);
  w.box(MID - DOOR - 1, G + 11, FRONT, MID + DOOR, G + 11, FRONT, hazard);
  for (const x of [MID - DOOR - 1, MID + DOOR]) { w.box(x, G, FRONT, x, G + 10, FRONT, hazard); w.box(x, G, FRONT + 1, x, G + 2, FRONT + 1, b('arena:bale-ink')); w.set(x, G + 3, FRONT + 1, flood); }
  for (let x = MID - DOOR + 3; x < MID + DOOR - 1; x += 6) w.set(x, G + 11, FRONT + 1, b('lamp-sodium'));
  w.prop('core:marquee', MID, TOP + 1.2, FRONT + 1.15, { scale: 3, data: { text: 'AMALGAM', color: '#f5ecdd', back: '#3b3e4c', frame: '#8d8799' } });

  // what stands beside the way in, and never on the floor of the fight
  for (const [x, z, n, look] of [[L, 46, 3, 'rust'], [L + 2, 46, 2, 'ink'], [R - 1, 46, 3, 'teal'], [R - 3, 46, 1, 'rust']]) w.box(x, G, z, x + 1, G + n * 2 - 1, z + 1, b(`arena:bale-${look}`));

  // the bell, and a lit way to it from both sides of the Pit
  const [, , , far] = PLACE.press, bell = far - 3;
  for (const x of [X0 + 2, X1 - 2]) w.box(Math.min(x, MID), G - 1, far - 1, Math.max(x, MID), G - 1, far - 1, line);
  w.box(MID - 1, G - 1, bell - 1, MID, G - 1, far - 1, line);
  w.mark(MARK.bell, MID, G, bell);
  w.prop(PROP.bell, MID, G, bell, { data: { boss: 'press' } });
  w.prop(PROP.sign, MID - 9, G, bell - 0.5, { yaw: 0.12, scale: 1.5, data: { title: 'THE PRESS', text: 'Ring the bell. Bring somebody.', color: '#ff7a3d', arrow: 'up' } });
  for (const x of [MID - 5, MID + 5]) w.prop('core:lamp-low', x, G, bell + 0.5);
}
