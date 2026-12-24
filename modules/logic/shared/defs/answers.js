// Things that answer with light, sound and words. Owner: W06.3. Ids, ports and data keys are frozen; sizes, colliders, lamps and words may change.
import { port } from '../ports.js';

export const CHIMES = [
  { value: 'bell', label: 'Bell' }, { value: 'buzzer', label: 'Buzzer' }, { value: 'win', label: 'Fanfare' }, { value: 'fail', label: 'Oh no' },
  { value: 'coin', label: 'Coin' }, { value: 'horn', label: 'Horn' }, { value: 'cheer', label: 'Cheer' }, { value: 'tick', label: 'Relay' },
];

export const ANSWERS = [
  {
    id: 'logic:lamp', title: 'Signal lamp', category: 'Answers', tags: ['light', 'bulb'],
    size: [0.6, 1, 0.6], colliders: [{ c: [0, 0.35, 0], h: [0.24, 0.35, 0.24] }],
    data: { color: '#ffd27a', start: false, power: 13 }, schema: { color: 'color', start: 'bool', power: 'int:1..15' },
    fields: [{ key: 'color', label: 'Light', type: 'color' }, { key: 'power', label: 'Brightness', type: 'number', min: 1, max: 15 }, { key: 'start', label: 'Lit without a wire', type: 'toggle' }],
    gadget: { icon: 'lightbulb', blurb: 'A lamp that a wire switches. It really lights the room.', ins: [port('light', 'Light', 'level')], outs: [] },
  },
  {
    id: 'logic:chime', title: 'Chime', category: 'Answers', tags: ['sound', 'bell', 'alarm', 'music'],
    size: [0.6, 1.05, 0.5], colliders: [{ c: [0, 0.4, 0], h: [0.28, 0.4, 0.2] }],
    data: { sound: 'bell' }, schema: { sound: CHIMES.map(c => c.value) },
    fields: [{ key: 'sound', label: 'Sound', type: 'choice', options: CHIMES }],
    gadget: { icon: 'bell', blurb: 'Makes a sound that everybody nearby hears.', ins: [port('play', 'Play')], outs: [] },
  },
  {
    id: 'logic:announcer', title: 'Announcer', category: 'Answers', tags: ['message', 'text', 'speaker', 'story'],
    size: [0.7, 2.3, 0.7], colliders: [{ c: [0, 1.1, 0], h: [0.12, 1.1, 0.12] }],
    data: { text: '', to: 'one' }, schema: { text: 'string:0..120', to: ['one', 'all'] },
    fields: [{ key: 'text', label: 'Says ({name} is whoever set it off)', type: 'text', max: 120 }, { key: 'to', label: 'Heard by', type: 'choice', options: [{ value: 'one', label: 'Whoever set it off' }, { value: 'all', label: 'Everybody' }] }],
    gadget: { icon: 'megaphone', blurb: 'Tells players something, in your words.', ins: [port('say', 'Say it')], outs: [] },
  },
  {
    id: 'logic:screen', title: 'Number screen', category: 'Answers', tags: ['score', 'display', 'counter'], mount: 'wall',
    size: [2.2, 1.3, 0.2], colliders: 'none',
    data: { title: 'SCORE', color: '#38d6c4' }, schema: { title: 'string:0..14', color: 'color' },
    fields: [{ key: 'title', label: 'Title', type: 'text', max: 14 }, { key: 'color', label: 'Letters', type: 'color' }],
    gadget: { icon: 'monitor', blurb: 'Shows a number, for example from a counter. Buttons make it count.', ins: [port('show', 'Number', 'number'), port('clear', 'Back to zero')], outs: [] },
  },
  {
    id: 'logic:confetti', title: 'Confetti cannon', category: 'Answers', tags: ['party', 'win'],
    size: [0.7, 1, 0.8], colliders: [{ c: [0, 0.35, 0], h: [0.26, 0.35, 0.3] }],
    data: {}, schema: {},
    gadget: { icon: 'party-popper', blurb: 'Throws confetti into the air. Good for a winner.', ins: [port('fire', 'Fire')], outs: [] },
  },
];
