// Things that move, and things that move people. Owner: W06.4. Ids, ports and data keys are frozen; sizes, still colliders, lamps and words may change.
// Only launch pad and teleporter have fixed colliders here. The sizes of the others depend on their settings: shared/movers.js knows their boxes.
import { port, whoField, whoRule } from '../ports.js';

const num = (key, label, min, max) => ({ key, label, type: 'number', min, max });
const DOOR = {
  data: { color: '#38d6c4', w: 2, h: 3, hand: true, start: false }, schema: { color: 'color', w: 'num:1..12', h: 'num:2..12', hand: 'bool', start: 'bool' },
  fields: [num('w', 'Width', 1, 12), num('h', 'Height', 2, 12), { key: 'color', label: 'Paint', type: 'color' }, { key: 'hand', label: 'Opens by hand', type: 'toggle' }, { key: 'start', label: 'Open at the beginning', type: 'toggle' }],
};
// No `use` here: E belongs to client/movers.js, because only some doors open by hand.
const DOOR_PORTS = { ins: [port('toggle', 'Open or close'), port('open', 'Keep open', 'level')], outs: [port('opened', 'Has opened'), port('closed', 'Has closed')] };

export const MOVERS = [
  {
    id: 'logic:door', title: 'Sliding door', category: 'Doors', tags: ['open', 'gate'], size: [2, 3, 0.4], colliders: 'none', ...DOOR,
    gadget: { group: 'Movers', icon: 'door-open', blurb: 'Two leaves that slide apart. Never closes on anybody.', ...DOOR_PORTS },
  },
  {
    id: 'logic:shutter', title: 'Roller shutter', category: 'Doors', tags: ['open', 'gate', 'garage'], size: [2, 3, 0.4], colliders: 'none', ...DOOR,
    gadget: { group: 'Movers', icon: 'panel-top-close', blurb: 'Rattles up out of the way. Good for wide openings.', ...DOOR_PORTS },
  },
  {
    id: 'logic:lift', title: 'Lift', category: 'Movers', tags: ['elevator', 'up'], size: [3, 0.3, 3], colliders: 'none',
    data: { rise: 6, speed: 3, auto: true, color: '#ffd27a' }, schema: { rise: 'num:1..64', speed: 'num:0.5..12', auto: 'bool', color: 'color' },
    fields: [num('rise', 'Height', 1, 64), num('speed', 'Metres per second', 0.5, 12), { key: 'auto', label: 'Goes by itself when people step on or wait', type: 'toggle' }, { key: 'color', label: 'Lights', type: 'color' }],
    gadget: { icon: 'arrow-up-down', blurb: 'Carries people up and down. Comes when somebody waits for it.', ins: [port('go', 'Go to the other end'), port('up', 'Up while on', 'level')], outs: [port('top', 'At the top'), port('bottom', 'At the bottom')] },
  },
  {
    id: 'logic:platform', title: 'Moving platform', category: 'Movers', tags: ['parkour', 'path'], size: [2, 0.4, 2], colliders: 'none',
    data: { dx: 6, dy: 0, dz: 0, w: 2, d: 2, seconds: 3, wait: 0.6, shift: 0, color: '#ff7a3d' },
    schema: { dx: 'num:-48..48', dy: 'num:-48..48', dz: 'num:-48..48', w: 'num:0.5..8', d: 'num:0.5..8', seconds: 'num:0.5..60', wait: 'num:0..20', shift: 'num:0..1', color: 'color' },
    fields: [
      num('dx', 'Goes sideways, metres', -48, 48), num('dy', 'Goes up, metres', -48, 48), num('dz', 'Goes back, metres (minus: forwards)', -48, 48), num('seconds', 'Seconds one way', 0.5, 60), num('wait', 'Rests, seconds', 0, 20),
      num('shift', 'Begins part-way (0.5 is half a round)', 0, 1), num('w', 'Width', 0.5, 8), num('d', 'Depth', 0.5, 8), { key: 'color', label: 'Lights', type: 'color' },
    ],
    gadget: { icon: 'move', blurb: 'Goes there and back. Always moving unless a wire tells it when.', ins: [port('run', 'Run', 'level')], outs: [] },
  },
  {
    id: 'logic:spinner', title: 'Sweeper', category: 'Movers', tags: ['rotate', 'parkour', 'arm', 'turntable'], size: [1, 1.3, 1], colliders: 'none',
    data: { kind: 'arm', length: 4, seconds: 4, back: false, color: '#ff4f7b' }, schema: { kind: ['arm', 'disc'], length: 'num:1..10', seconds: 'num:0.8..120', back: 'bool', color: 'color' },
    fields: [
      { key: 'kind', label: 'Shape', type: 'choice', options: [{ value: 'arm', label: 'Sweeping arm' }, { value: 'disc', label: 'Turning floor' }] },
      num('length', 'Reach', 1, 10), num('seconds', 'Seconds per turn', 0.8, 120), { key: 'back', label: 'Turns the other way', type: 'toggle' }, { key: 'color', label: 'Paint', type: 'color' },
    ],
    gadget: { icon: 'rotate-cw', blurb: 'A long arm that sweeps people off, or a floor that turns with them.', ins: [port('run', 'Run', 'level')], outs: [] },
  },
  {
    id: 'logic:phase', title: 'Fading tile', category: 'Movers', tags: ['vanish', 'parkour', 'block'], size: [2, 0.4, 2], colliders: 'none',
    data: { kind: 'step', on: 2, off: 1.5, shift: 0, color: '#6aa8ff' }, schema: { kind: ['step', 'beat', 'wire'], on: 'num:0.3..60', off: 'num:0.3..60', shift: 'num:0..1', color: 'color' },
    fields: [
      { key: 'kind', label: 'Fades', type: 'choice', options: [{ value: 'step', label: 'After you step on it' }, { value: 'beat', label: 'In a steady rhythm' }, { value: 'wire', label: 'When a wire says so' }] },
      num('on', 'Seconds solid', 0.3, 60), num('off', 'Seconds gone', 0.3, 60), num('shift', 'Begins part-way (0.5 is half a round)', 0, 1), { key: 'color', label: 'Light', type: 'color' },
    ],
    gadget: { icon: 'square-dashed', blurb: 'A floor tile that goes away for a moment and comes back.', ins: [port('solid', 'Solid', 'level')], outs: [port('gone', 'Has faded')] },
  },
  {
    id: 'logic:launch', title: 'Launch pad', category: 'Movers', tags: ['jump', 'parkour', 'throw'], size: [1.8, 0.3, 1.8], colliders: [{ c: [0, 0.08, 0], h: [0.9, 0.08, 0.9] }],
    data: { up: 16, ahead: 6, auto: true, who: 'anyone', color: '#38d6c4' }, schema: { up: 'num:4..40', ahead: 'num:0..40', auto: 'bool', who: whoRule, color: 'color' },
    fields: [num('up', 'Upwards', 4, 40), num('ahead', 'Forwards', 0, 40), { key: 'auto', label: 'Fires when stepped on', type: 'toggle' }, whoField, { key: 'color', label: 'Light', type: 'color' }],
    gadget: { icon: 'rocket', blurb: 'Throws people where its arrow points.', ins: [port('fire', 'Fire')], outs: [port('launched', 'Launched')] },
  },
  {
    id: 'logic:telepad', title: 'Teleporter', category: 'Movers', tags: ['warp', 'travel'], size: [1.8, 2.6, 1.8], colliders: [{ c: [0, 0.06, 0], h: [0.9, 0.06, 0.9] }],
    data: { who: 'anyone', color: '#d58bff' }, schema: { who: whoRule, color: 'color' },
    fields: [{ key: 'color', label: 'Light', type: 'color' }, whoField],
    gadget: { icon: 'send', blurb: 'Wire one to another: whoever steps on the first arrives at the second.', ins: [port('arrive', 'Bring them here')], outs: [port('sent', 'Stepped on')] },
  },
];
