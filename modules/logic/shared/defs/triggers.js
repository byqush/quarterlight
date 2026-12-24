// Things that notice people. Owner: W06.3. Ids, ports and data keys are frozen; sizes, colliders, lamps and words may change.
import { port, whoField, whoRule } from '../ports.js';

const side = (key, label, max = 32) => ({ key, label, type: 'number', min: 0.5, max });

export const TRIGGERS = [
  {
    id: 'logic:button', title: 'Button', category: 'Triggers', tags: ['press', 'arcade'],
    size: [0.6, 1.15, 0.6], colliders: [{ c: [0, 0.5, 0], h: [0.26, 0.5, 0.26] }], use: 'Press',
    data: { color: '#ff4f7b', label: '', rest: 0.5, who: 'anyone' }, schema: { color: 'color', label: 'string:0..18', rest: 'num:0.2..600', who: whoRule },
    fields: [{ key: 'label', label: 'Label', type: 'text', max: 18 }, { key: 'color', label: 'Cap', type: 'color' }, { key: 'rest', label: 'Seconds between presses', type: 'number', min: 0.2, max: 600 }, whoField],
    gadget: { icon: 'circle-dot', blurb: 'A big arcade button on a stand.', outs: [port('pressed', 'Pressed')], ins: [] },
  },
  {
    id: 'logic:button-wall', title: 'Wall button', category: 'Triggers', tags: ['press', 'arcade'], mount: 'wall',
    size: [0.5, 0.6, 0.24], colliders: 'none', use: 'Press',
    data: { color: '#ff7a3d', label: '', rest: 0.5, who: 'anyone' }, schema: { color: 'color', label: 'string:0..18', rest: 'num:0.2..600', who: whoRule },
    fields: [{ key: 'label', label: 'Label', type: 'text', max: 18 }, { key: 'color', label: 'Cap', type: 'color' }, { key: 'rest', label: 'Seconds between presses', type: 'number', min: 0.2, max: 600 }, whoField],
    gadget: { icon: 'circle-dot', blurb: 'The same button for a wall.', outs: [port('pressed', 'Pressed')], ins: [] },
  },
  {
    id: 'logic:lever', title: 'Lever', category: 'Triggers', tags: ['switch', 'on', 'off'],
    size: [0.6, 1.25, 0.6], colliders: [{ c: [0, 0.42, 0], h: [0.25, 0.42, 0.25] }], use: 'Pull',
    data: { start: false, who: 'anyone' }, schema: { start: 'bool', who: whoRule },
    fields: [{ key: 'start', label: 'On at the beginning', type: 'toggle' }, whoField],
    gadget: { icon: 'toggle-left', blurb: 'Stays where you leave it.', outs: [port('on', 'On', 'level')], ins: [] },
  },
  {
    id: 'logic:plate', title: 'Pressure plate', category: 'Triggers', tags: ['step', 'floor'],
    size: [1.6, 0.12, 1.6], colliders: [{ c: [0, 0.04, 0], h: [0.8, 0.04, 0.8] }],
    data: { color: '#ffd27a', people: 1, who: 'anyone' }, schema: { color: 'color', people: 'int:1..20', who: whoRule },
    fields: [{ key: 'people', label: 'People needed', type: 'number', min: 1, max: 20 }, { key: 'color', label: 'Ring', type: 'color' }, whoField],
    gadget: { icon: 'footprints', blurb: 'On while somebody stands on it.', outs: [port('on', 'Pressed', 'level'), port('stepped', 'Stepped on'), port('left', 'Left')], ins: [] },
  },
  {
    id: 'logic:zone', title: 'Trigger zone', category: 'Triggers', tags: ['area', 'invisible', 'sensor', 'proximity'],
    size: [1, 1, 1], colliders: 'none',
    data: { w: 4, h: 3, d: 4, who: 'anyone', once: false, show: false }, schema: { w: 'num:0.5..32', h: 'num:0.5..32', d: 'num:0.5..32', who: whoRule, once: 'bool', show: 'bool' },
    fields: [side('w', 'Width'), side('h', 'Height'), side('d', 'Depth'), whoField, { key: 'once', label: 'Once per person', type: 'toggle' }, { key: 'show', label: 'Visible to everybody', type: 'toggle' }],
    gadget: {
      icon: 'square-dashed', blurb: 'An invisible box that notices who walks in.', ins: [],
      outs: [port('entered', 'Somebody enters'), port('inside', 'Somebody is inside', 'level'), port('left', 'Somebody leaves'), port('people', 'How many', 'number')],
    },
  },
  {
    id: 'logic:beam', title: 'Light beam', category: 'Triggers', tags: ['tripwire', 'laser', 'alarm'],
    size: [0.36, 1.2, 0.36], colliders: [{ c: [0, 0.6, 0], h: [0.14, 0.6, 0.14] }],
    data: { length: 5, color: '#ff4f7b', who: 'anyone' }, schema: { length: 'num:1..24', color: 'color', who: whoRule },
    fields: [{ key: 'length', label: 'Length', type: 'number', min: 1, max: 24 }, { key: 'color', label: 'Light', type: 'color' }, whoField],
    gadget: { icon: 'scan-line', blurb: 'Two posts and a line of light between them. Notices who walks through.', ins: [port('run', 'Switch', 'level')], outs: [port('cut', 'Somebody walks through'), port('broken', 'Somebody is in the light', 'level')] },
  },
  {
    id: 'logic:arrival', title: 'Arrival bell', category: 'Triggers', tags: ['join', 'welcome', 'start'],
    size: [0.5, 1.5, 0.5], colliders: [{ c: [0, 0.7, 0], h: [0.12, 0.7, 0.12] }],
    data: {}, schema: {},
    gadget: { icon: 'log-in', blurb: 'Rings when somebody arrives in the world.', ins: [], outs: [port('arrived', 'Somebody arrived'), port('left', 'Somebody went'), port('people', 'People here', 'number')] },
  },
];
