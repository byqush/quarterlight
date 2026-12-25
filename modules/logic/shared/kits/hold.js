// Hold the Lamp: a walled yard with one great lamp over the middle and a base on either side.
// Everything one can stand on, hide behind or bump into is built twice, mirrored at x = 16, so both teams walk the same way.
const W = 32, MID = 16, LAMP_Z = 14;
const EAST = W - 1;

const SIDES = [
  { team: 'a', name: 'EMBER', color: '#ff7a3d', cell: x => x, at: x => x, yaw: Math.PI / 2, floor: 'terrazzo-rose', paint: 'enamel-ember', neon: 'neon-ember', wall: 'plate-red', pillar: 'brick-red', flag: '#241a38' },
  { team: 'b', name: 'TEAL', color: '#38d6c4', cell: x => EAST - x, at: x => W - x, yaw: -Math.PI / 2, floor: 'terrazzo-teal', paint: 'enamel-teal', neon: 'neon-teal', wall: 'plate-teal', pillar: 'brick-teal', flag: '#241a38' },
];

export default {
  id: 'hold', title: 'Hold the Lamp', icon: 'crosshair', players: '2 to 16', minutes: 4, size: [W, 10, 32],
  blurb: 'One lamp in the middle. The side with more people in its light scores. A tie, and it throws everybody out.',
  build(b) {
    yard(b);
    for (const side of SIDES) { base(b, side); cover(b, side); }
    middle(b);
    scoreWall(b);
    entrance(b);
    machines(b);
  },
};

/** Floor and outer walls. */
function yard(b) {
  b.box(0, 0, 0, EAST, 0, 31, 'paving-dark');
  for (let x = 0; x < W; x++) for (let z = 0; z < 32; z++) {
    const r = Math.hypot(x + 0.5 - MID, z + 0.5 - LAMP_Z);
    if (r < 8.6) b.block(x, 0, z, r < 7.5 ? 'terrazzo-night' : 'brass');
  }
  b.walls(0, 1, 0, EAST, 4, 31, 'brick-soot');
  b.walls(0, 5, 0, EAST, 5, 31, 'steel-dark');
  for (let z = 3; z <= 28; z += 5) for (const { cell, pillar } of SIDES) {
    b.box(cell(0), 1, z, cell(0), 6, z, pillar);
    if (z < 28) b.box(cell(0), 3, z + 2, cell(0), 3, z + 3, 'window-warm');
  }
}

/** Where a team starts: a low stage under a tower that carries the beam of the lamp. */
function base(b, { team, name, color, cell, at, yaw, floor, paint, neon, wall }) {
  const strip = (x0, y0, z0, x1, y1, z1, id, shape) => b.box(Math.min(cell(x0), cell(x1)), y0, z0, Math.max(cell(x0), cell(x1)), y1, z1, id, shape);
  strip(1, 0, 8, 6, 0, 19, floor);
  strip(1, 1, 10, 5, 1, 17, paint, 'slab');
  strip(1, 1, 11, 4, 1, 16, floor, 'slab');
  strip(0, 1, 9, 0, 9, 18, wall);
  for (const z of [9, 18]) { strip(0, 1, z, 0, 9, z, 'steel-dark'); strip(1, 1, z, 1, 6, z, 'steel-dark'); strip(1, 7, z, 1, 7, z, neon); }
  for (let x = 7; x <= 11; x += 2) strip(x, 0, 13, x, 0, 14, neon);                  // the way to the light
  b.prop(null, 'core:neon', at(1), 4.6, LAMP_Z, { yaw, scale: 1.7, data: { text: name, color, border: true } });
  b.prop(`pad-${team}`, 'logic:team-pad', at(3.5), 1.5, LAMP_Z, { yaw, data: { team } });
}

/** Two metres high, so nobody simply walks over it: a wall for each flank, crates to climb, a barrel to lean on. */
function cover(b, { cell, at, color, paint }) {
  const strip = (x0, y0, z0, x1, y1, z1, id, shape) => b.box(Math.min(cell(x0), cell(x1)), y0, z0, Math.max(cell(x0), cell(x1)), y1, z1, id, shape);
  for (const [z0, z1] of [[8, 10], [17, 19]]) {
    strip(8, 1, z0, 8, 2, z1, 'concrete-dark');
    strip(8, 3, z0, 8, 3, z1, paint, 'slab');
  }
  strip(9, 1, 8, 9, 2, 8, 'concrete-dark'); strip(9, 3, 8, 9, 3, 8, paint, 'slab');
  strip(9, 1, 19, 9, 2, 19, 'concrete-dark'); strip(9, 3, 19, 9, 3, 19, paint, 'slab');
  strip(4, 1, 4, 5, 2, 5, 'crate'); strip(6, 1, 4, 6, 1, 5, 'crate'); strip(4, 3, 4, 4, 3, 4, 'crate');
  strip(4, 1, 22, 5, 2, 23, 'crate'); strip(6, 1, 23, 6, 1, 23, 'crate');
  strip(11, 1, 23, 12, 1, 23, 'crate'); strip(11, 2, 23, 11, 2, 23, 'crate');
  b.prop(null, 'core:barrel', at(9.5), 1, 5.5, { data: { color } });
  b.prop(null, 'core:barrel', at(10.3), 1, 5.1, { data: { color: '#4a4d58' } });
  b.prop(null, 'core:barrel', at(3.5), 1, 24.6, { data: { color } });
  for (const z of [2.5, 27.5]) b.prop(null, 'core:lamp-globe', at(2.5), 1, z);
}

/** The stage in the middle, the walls that keep the straight view from north to south short, and the lamp on its beam. */
function middle(b) {
  for (let x = 12; x <= 19; x++) for (let z = 10; z <= 17; z++) {
    const dx = Math.abs(x + 0.5 - MID), dz = Math.abs(z + 0.5 - LAMP_Z);
    if (dx + dz < 6.5) b.block(x, 1, z, dx > 3 || dz > 3 || dx + dz > 5.5 ? 'tread-brass' : 'terrazzo-night', 'slab');
  }
  for (const z of [6, 21]) {
    b.box(14, 1, z, 17, 2, z, 'concrete-dark');
    b.box(14, 3, z, 17, 3, z, 'hazard', 'slab');
  }
  b.box(0, 9, 13, EAST, 9, 14, 'steel-dark');
  for (let x = 2; x < 13; x += 3) for (const c of [x, EAST - x]) b.box(c, 9, 13, c, 9, 14, 'grate-brass');
  b.box(13, 8, 11, 18, 8, 16, 'copper', 'slab');
  b.box(14, 8, 12, 17, 8, 15, 'copper');
  b.box(15, 7, 13, 16, 7, 14, 'lamp-warm');
}

/** The north wall tells how it stands. */
function scoreWall(b) {
  b.box(5, 1, 0, 26, 8, 0, 'brick-ink');
  b.box(6, 4, 0, 25, 7, 0, 'enamel-ink');
  b.box(5, 9, 0, 26, 9, 0, 'steel-dark');
  b.box(6, 8, 0, 25, 8, 0, 'bulbs-chase');
  for (const x of [5, 26]) b.box(x, 1, 0, x, 9, 0, 'steel-dark');
}

function entrance(b) {
  b.box(12, 1, 31, 19, 9, 31, null);
  for (const x of [11, 20]) { b.box(x, 1, 31, x, 5, 31, 'brick-ink'); b.block(x, 6, 31, 'lamp-sodium'); }
  for (let z = 24; z <= 30; z += 3) for (const x of [13, 18]) b.block(x, 0, z, 'neon-bulb');
  b.prop(null, 'core:arch', MID, 1, 31.4, { data: { text: 'HOLD THE LAMP', color: '#ff7a3d' } });
}

function machines(b) {
  b.prop('game', 'logic:game', 21.5, 1, 28.2, { data: { title: 'HOLD THE LAMP', kind: 'round', seconds: 180, goal: 60, teams: true, color: '#ffd27a' } });
  b.prop('lamp', 'logic:hold', MID, 1.5, LAMP_Z, { data: { radius: 2.5, every: 1 } });
  b.prop(null, 'core:neon', MID, 5.2, 1.02, { scale: 1.3, data: { text: 'STAND IN THE LIGHT', color: '#ff7a3d' } });
  b.prop(null, 'logic:board', MID, 1.3, 1);
  b.prop('horn', 'logic:chime', 10.5, 1, 1.6, { data: { sound: 'horn' } });
  b.prop('fanfare', 'logic:chime', W - 10.5, 1, 1.6, { data: { sound: 'win' } });
  b.wire('game.started', 'horn.play').wire('game.won', 'fanfare.play');
  for (const { team, name, color, at } of SIDES) {
    // Who stands in the light right now: two lamps on the walls of that team.
    b.prop(`in-${team}`, 'logic:zone', MID, 1.5, LAMP_Z, { data: { w: 4.6, h: 3, d: 4.6, who: `team-${team}` } });
    b.prop(`score-${team}`, 'logic:screen', at(9.2), 4.35, 1, { scale: 2.2, data: { title: name, color } });
    b.wire(`game.${name.toLowerCase()}`, `score-${team}.show`);
    [10.4, 17.6].forEach((z, i) => {
      b.prop(`lamp-${team}${i}`, 'logic:lamp', at(8.5), 3.5, z, { data: { color, power: 12 } });
      b.wire(`in-${team}.inside`, `lamp-${team}${i}.light`);
    });
    b.prop(`party-${team}`, 'logic:confetti', at(12.4), 1, 2.4);
    b.wire('game.won', `party-${team}.fire`);
  }
}
