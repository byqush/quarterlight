// Rails to slide along and wires to hang from. Owner: W03.2. Ids and data keys are frozen; sizes, looks and words may change.
// Both begin at the prop and end at dx, dy, dz as seen from it (turned with the prop). sag hangs the middle down, bend pushes it to the right.
const num = (key, label, min, max) => ({ key, label, type: 'number', min, max });
const ends = [num('dx', 'Ends to the right, metres', -96, 96), num('dy', 'Ends higher, metres (minus: lower)', -96, 96), num('dz', 'Ends behind, metres (minus: ahead)', -96, 96), num('sag', 'Hangs down in the middle', -24, 24), num('bend', 'Bends to the right', -48, 48)];
const schema = { dx: 'num:-96..96', dy: 'num:-96..96', dz: 'num:-96..96', sag: 'num:-24..24', bend: 'num:-48..48', color: 'color' };
const PIECES = 28;

export const LINES = [
  {
    id: 'motion:rail', title: 'Grind rail', category: 'Movement', tags: ['slide', 'speed', 'skate', 'grind', 'parkour'], size: [0.4, 0.8, 0.4], colliders: 'none',
    data: { dx: 0, dy: 0, dz: -16, sag: 0, bend: 0, color: '#38d6c4' }, schema, fields: [...ends, { key: 'color', label: 'Light', type: 'color' }],
  },
  {
    id: 'motion:wire', title: 'Zip line', category: 'Movement', tags: ['zip', 'rope', 'cable', 'ride', 'parkour'], size: [0.5, 3.2, 0.5], colliders: 'none', use: 'Hang on',
    data: { dx: 0, dy: -0.7, dz: -30, sag: 0.3, bend: 0, color: '#ffd27a' }, schema, fields: [...ends, { key: 'color', label: 'Light', type: 'color' }],
  },
];

/** Height above the foot of the prop at which the line begins: the top of a rail post, the head of a mast. */
export const TOP = { 'motion:rail': 0.8, 'motion:wire': 3 };

/** The path of a rail or wire in world coordinates: [[x, y, z], ...]. The model, the rider and the server all use this one. */
export function pathOf(prop) {
  const d = prop.data, k = prop.scale, c = Math.cos(prop.yaw), s = Math.sin(prop.yaw), len = Math.hypot(d.dx, d.dz) || 1, rx = -d.dz / len, rz = d.dx / len, out = [];
  for (let i = 0; i <= PIECES; i++) {
    const t = i / PIECES, bow = 4 * t * (1 - t), x = (d.dx * t + rx * d.bend * bow) * k, z = (d.dz * t + rz * d.bend * bow) * k, y = (TOP[prop.type] + d.dy * t - d.sag * bow) * k;
    out.push([prop.x + x * c + z * s, prop.y + y, prop.z + z * c - x * s]);
  }
  return out;
}

export const lineFields = {
  'motion:rail': prop => ({ lines: [{ points: pathOf(prop), kind: 'rail' }] }),
  'motion:wire': prop => ({ lines: [{ points: pathOf(prop), kind: 'wire' }] }),
};

export const LINES_HELP = [
  {
    id: 'motion:lines', title: 'Rails and zip lines', group: 'Moving',
    body: 'Fall or jump onto a rail and you ride it. Jump close under a zip line and you hang from it, or press [[interact.use]] at its mast.\n\n'
      + '- Downhill makes you fast, uphill costs. Leaning forward helps when you are slow, leaning back brakes.\n'
      + '- [[jump]] throws you off and keeps the speed. [[crouch]] simply lets go.\n'
      + '- Where one line ends and another begins, you change over without doing anything.',
  },
  {
    id: 'motion:foot', title: 'Over walls', group: 'Moving',
    body: 'Run or jump at an edge that is no higher than two blocks and your hands do the rest. While you build, they stay where they are.\n\n'
      + '- In the air, press [[jump]] against a wall and it throws you off. Three times, then you need ground again. The same wall twice in a row does not work, two walls facing each other do.\n'
      + '- [[crouch]] while running slides: far downhill, and under anything that leaves a little more than a metre.\n'
      + '- A jump out of a slide keeps its speed.',
  },
  {
    id: 'motion:lay-lines', title: 'Laying rails and zip lines', group: 'Building',
    body: 'Both begin where you put them down. In their settings you say where they end, seen from the start: to the right, higher, behind.\n\n'
      + '- A minus turns the direction around: minus 16 behind means 16 metres ahead.\n'
      + '- Bend curves a line to the right, sag lets its middle hang down. A valley gives speed and takes it back.\n'
      + '- Put the start of the next line within half a metre of the end of the last one, and riders pass from one to the other.\n'
      + '- A zip line wants to end a few metres lower than it starts.',
  },
];
