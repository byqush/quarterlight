// Rules as things you can put down. Owner: W06.5. Ids, ports and data keys are frozen; sizes, colliders, lamps and words may change.
// Every rule gadget belongs to the nearest game cabinet of the world (server/rules.js), so nobody has to wire the obvious.
import { port, whoField, whoRule } from '../ports.js';

const num = (key, label, min, max) => ({ key, label, type: 'number', min, max });

export const GAME_KINDS = [
  { value: 'run', label: 'Run: everybody on their own clock, fastest wins' },
  { value: 'round', label: 'Round: together at once, most points win' },
  { value: 'together', label: 'Together: all win or nobody does' },
];

export const GAMES = [
  {
    id: 'logic:game', title: 'Game cabinet', category: 'Games', tags: ['rules', 'score', 'timer', 'lobby'],
    size: [1, 2.1, 1], colliders: [{ c: [0, 1, 0], h: [0.46, 1, 0.42] }], light: { rgb: [10, 7, 4], at: [0, 1.6, 0.9] },   // E belongs to client/rules.js, because what it does changes with the game
    data: { title: 'MY GAME', kind: 'run', seconds: 0, goal: 0, teams: false, lives: 0, lobby: 6, people: 0, alone: true, color: '#ff7a3d' },
    schema: { title: 'string:1..24', kind: GAME_KINDS.map(k => k.value), seconds: 'int:0..3600', goal: 'int:0..9999', teams: 'bool', lives: 'int:0..99', lobby: 'int:0..60', people: 'int:0..16', alone: 'bool', color: 'color' },
    fields: [
      { key: 'title', label: 'Name', type: 'text', max: 24 }, { key: 'kind', label: 'Kind of game', type: 'choice', options: GAME_KINDS },
      num('seconds', 'Time limit in seconds (0: none)', 0, 3600), num('goal', 'Points to win (0: none)', 0, 9999), num('lives', 'Lives (0: endless)', 0, 99),
      num('lobby', 'Seconds to wait for others (0: starts at once)', 0, 60), num('people', 'How many it takes (0: two where people need each other, else one)', 0, 16),
      { key: 'alone', label: 'May begin with fewer', type: 'toggle' }, { key: 'teams', label: 'Two teams', type: 'toggle' }, { key: 'color', label: 'Paint', type: 'color' },
    ],
    gadget: {
      icon: 'gamepad-2', blurb: 'Every game needs one. It gathers players, counts, and says who won.',
      ins: [port('start', 'Start'), port('point', 'One point for whoever did it'), port('win', 'Whoever did it wins'), port('stop', 'Stop'), port('home', 'Whoever did it has arrived')],
      outs: [port('started', 'Game starts'), port('running', 'Game is on', 'level'), port('won', 'Somebody won'), port('ended', 'Game over'),
        port('ember', 'Ember points', 'number'), port('teal', 'Teal points', 'number')],
    },
  },
  {
    id: 'logic:start', title: 'Start line', category: 'Games', tags: ['race', 'run'], size: [6.2, 5, 0.7],
    colliders: [{ c: [-2.85, 2, 0], h: [0.22, 2, 0.28] }, { c: [2.85, 2, 0], h: [0.22, 2, 0.28] }], light: { rgb: [4, 12, 11], at: [0, 3.4, 0.6] },
    data: {}, schema: {},
    gadget: { icon: 'flag', blurb: 'In a run, your clock starts when you pass under it.', ins: [], outs: [port('passed', 'Somebody starts')] },
  },
  {
    id: 'logic:checkpoint', title: 'Checkpoint', category: 'Games', tags: ['race', 'respawn', 'save'], size: [3, 3.4, 0.5], colliders: 'none',
    data: { n: 1, w: 3 }, schema: { n: 'int:0..99', w: 'num:1..12' },
    fields: [num('n', 'Order (0: any time)', 0, 99), num('w', 'Width', 1, 12)],
    gadget: { icon: 'map-pin', blurb: 'If you fall, you come back here. A run counts them in order.', ins: [], outs: [port('reached', 'Reached')] },
  },
  {
    id: 'logic:finish', title: 'Finish line', category: 'Games', tags: ['race', 'win'], size: [6.2, 5, 0.7],
    colliders: [{ c: [-2.85, 2, 0], h: [0.22, 2, 0.28] }, { c: [2.85, 2, 0], h: [0.22, 2, 0.28] }], light: { rgb: [13, 10, 5], at: [0, 3.4, 0.6] },
    data: {}, schema: {},
    gadget: { icon: 'trophy', blurb: 'Stops your clock once you have passed every checkpoint.', ins: [], outs: [port('finished', 'Somebody finished')] },
  },
  {
    id: 'logic:pickup', title: 'Spark', category: 'Games', tags: ['collect', 'points', 'hunt'], size: [0.7, 1.4, 0.7], colliders: 'none',
    data: { points: 1, back: 0, each: false, color: '#ffd27a' }, schema: { points: 'int:-99..99', back: 'num:0..600', each: 'bool', color: 'color' },
    fields: [num('points', 'Points', -99, 99), num('back', 'Comes back after seconds (0: next game)', 0, 600), { key: 'each', label: 'Everybody can take it', type: 'toggle' }, { key: 'color', label: 'Light', type: 'color' }],
    gadget: { icon: 'sparkles', blurb: 'Touch it and it is yours.', ins: [port('back', 'Bring it back')], outs: [port('taken', 'Taken')] },
  },
  {
    id: 'logic:hold', title: 'Hold point', category: 'Games', tags: ['capture', 'king', 'team'], size: [5, 3.4, 5], colliders: [{ c: [0, 1.6, 0], h: [0.16, 1.6, 0.16] }],
    data: { radius: 2.5, every: 1 }, schema: { radius: 'num:1..12', every: 'num:0.5..30' },
    fields: [num('radius', 'Radius', 1, 12), num('every', 'Seconds per point', 0.5, 30)],
    gadget: { icon: 'crosshair', blurb: 'Stand alone in its light and it scores for you or your team.', ins: [], outs: [port('point', 'A point'), port('held', 'Is held', 'level')] },
  },
  {
    id: 'logic:team-pad', title: 'Team pad', category: 'Games', tags: ['team', 'color'], size: [1.8, 0.14, 1.8], colliders: [{ c: [0, 0.05, 0], h: [0.9, 0.05, 0.9] }],
    data: { team: 'a' }, schema: { team: ['a', 'b'] },
    fields: [{ key: 'team', label: 'Team', type: 'choice', options: [{ value: 'a', label: 'Ember' }, { value: 'b', label: 'Teal' }] }],
    gadget: { icon: 'shirt', blurb: 'Step on it to join a team.', ins: [], outs: [port('joined', 'Somebody joined')] },
  },
  {
    id: 'logic:reset', title: 'Fall zone', category: 'Games', tags: ['void', 'respawn', 'hazard', 'parkour'], size: [1, 1, 1], colliders: 'none',
    data: { w: 8, h: 1, d: 8, who: 'anyone' }, schema: { w: 'num:0.5..64', h: 'num:0.5..32', d: 'num:0.5..64', who: whoRule },
    fields: [num('w', 'Width', 0.5, 64), num('h', 'Height', 0.5, 32), num('d', 'Depth', 0.5, 64), whoField],
    gadget: { icon: 'rotate-ccw', blurb: 'An invisible box. Whoever falls into it is back at the last checkpoint.', ins: [port('run', 'Active', 'level')], outs: [port('caught', 'Caught somebody')] },
  },
  {
    id: 'logic:board', title: 'Best list', category: 'Games', tags: ['score', 'leaderboard', 'records'], mount: 'wall', size: [2.4, 3, 0.25], colliders: 'none', light: { rgb: [10, 7, 3], at: [0, 1.5, 0.9] },
    data: {}, schema: {},
    gadget: { icon: 'list-ordered', blurb: 'The five best of the nearest game, for as long as the world stands.', ins: [], outs: [] },
  },
];
