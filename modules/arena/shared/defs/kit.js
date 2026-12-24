// The arena kit for builders: a place for fights, machines, a boss. Owner: W15.5. Ids, ports and data keys are frozen, worlds are saved with them.
// Ports of GADGETS are written like in modules/logic: { id, label, kind: 'pulse' | 'level' | 'number' }. Their behaviour goes to the service "logic" in start().
import { PROP } from '../ids.js';
import { FOES } from '../foes.js';

const port = (id, label, kind = 'pulse') => ({ id, label, kind });
/** Wires of the no-code logic live in the thing they leave (docs/squads/L06.md), and the rule for them is the same everywhere. */
const WIRES = { opt: { list: { o: 'id', to: 'id', i: 'id', at: 'vec3' }, max: 24 } };

/** post: a lamp whose circle of light is the fighting ground. sides: crew = together against machines, each = everybody for himself, teams = ember and teal in turn. */
export const PROPS = [
  {
    id: PROP.post, title: 'Arena post', category: 'Arena', tags: ['arena', 'fight', 'machine', 'logic'], size: [0.8, 3.4, 0.8], colliders: [{ c: [0, 1.6, 0], h: [0.2, 1.6, 0.2] }], light: { rgb: [14, 11, 6], at: [0, 2.8, 0] },
    data: { r: 12, sides: 'crew', wires: [] }, schema: { r: 'num:4..40', sides: ['crew', 'each', 'teams'], wires: WIRES },
    fields: [
      { key: 'r', label: 'Radius of the ground, metres', type: 'number', min: 4, max: 40 },
      { key: 'sides', label: 'Who fights', type: 'choice', options: [{ value: 'crew', label: 'Together against machines' }, { value: 'each', label: 'Everybody for themselves' }, { value: 'teams', label: 'Two teams' }] },
    ],
  },
  {
    id: PROP.spawner, title: 'Machine crate', category: 'Arena', tags: ['arena', 'fight', 'enemy', 'machine', 'logic', 'wave'], size: [1.6, 1.6, 1.6],
    data: { foe: 'meter', count: 3, wires: [] }, schema: { foe: Object.keys(FOES), count: 'int:1..12', wires: WIRES },
    fields: [{ key: 'foe', label: 'What is in it', type: 'choice', options: Object.values(FOES).map(f => ({ value: f.id, label: f.title })) }, { key: 'count', label: 'How many', type: 'number', min: 1, max: 12 }],
  },
  {
    id: PROP.bell, title: 'Boss bell', category: 'Arena', tags: ['arena', 'boss', 'fight', 'machine', 'logic'], size: [1.2, 2.6, 1.2], colliders: [{ c: [0, 1.2, 0], h: [0.5, 1.2, 0.5] }], use: 'Ring for it',
    data: { boss: 'magnet', wires: [] }, schema: { boss: ['magnet', 'press'], wires: WIRES },
    fields: [{ key: 'boss', label: 'Who comes', type: 'choice', options: [{ value: 'magnet', label: 'The Magnet' }, { value: 'press', label: 'The Press' }] }],
  },
];
export const GADGETS = [
  { id: PROP.post, title: 'Arena post', group: 'Arena', icon: 'swords', blurb: 'Whoever steps into its light can fight.', ins: [port('run', 'Switch', 'level')], outs: [port('entered', 'Somebody enters'), port('people', 'People standing', 'number'), port('down', 'Somebody goes down')] },
  { id: PROP.spawner, title: 'Machine crate', group: 'Arena', icon: 'package-open', blurb: 'Machines climb out. Needs an arena post nearby.', ins: [port('open', 'Open')], outs: [port('broken', 'One is broken'), port('empty', 'All are broken')] },
  { id: PROP.bell, title: 'Boss bell', group: 'Arena', icon: 'bell', blurb: 'Calls a big one. Needs an arena post nearby.', ins: [port('ring', 'Ring')], outs: [port('came', 'It comes'), port('won', 'It is broken')] },
];
export const HELP = [
  {
    id: 'arena:bosses', title: 'The Magnet and the Press', group: 'Playing',
    body: 'Two big machines. The Magnet comes in the fifth wave of the Pit, the Press in the tenth, and the Press also comes when somebody rings the bell of the dark hall behind the Pit.\n\n'
      + '- Before every blow a shape lights up on the floor. The light runs to its edge, and then it lands.\n- While it is closed, two thirds of what you do bounce off. After a big blow it lies open for a few seconds: hit it then.\n'
      + '- Twice a horn sounds: new attacks begin, and lamps with teal light roll out of it. Stand in one until it is full, and it heals you.\n- A blow that you turn back with your shield opens it as well.\n\n'
      + 'The hall takes up to eight people, and the Press gets heavier with every one of them. The time counts for everybody who was there from the beginning, and coins go to everybody who hit it, also when they did not stand to the end.',
  },
  {
    id: 'arena:kit', title: 'A fight in your own world', group: 'Building',
    body: '1. Put down an **Arena post**. Its circle of light is the ground one fights on, and nobody can be hurt outside of it. In its settings you choose how wide it is and who fights whom.\n'
      + '2. Put a **Machine crate** or a **Boss bell** in the light or close to it.\n3. Step into the light. That is all: a crate without wires opens by itself, and the bell can be rung by hand.\n\nWhile you are building the light leaves you alone. Put your tools away and you are in the fight.\n\n'
      + 'With wires you decide more. The post says when somebody enters, how many stand and when somebody goes down. The crate opens when its wire says so, and tells you when one machine or all of them are broken: wire that to the next crate, and you have waves. '
      + 'The bell tells you when its boss is broken: wire that to a door.\n\nThe line over each part says what is missing. When nobody has been in the light for 15 seconds, the machines pack up. A fight in your own world pays no coins.',
  },
];
