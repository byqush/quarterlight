// What every part of the Hunt uses. Owner: L13, frozen.
import { PROP } from '../ids.js';

/** Colours of the tape: ink for what is so, rose for what must not be, teal for what is meant kindly, ash is Amalgam's inventory. */
export const TAPE = { ink: '#1b1e2e', rose: '#8a2440', teal: '#17605a', ash: '#6b6579' };

export const PROPS = [
  {
    id: PROP.label, title: 'Label of Ida', category: 'Signs', tags: ['ida', 'label'], size: [1.6, 0.2, 0.03], still: true, mount: 'wall', colliders: 'none', hidden: true,
    data: { text: 'THIS SIDE UP', color: TAPE.ink, size: 0.16 }, schema: { text: 'string:1..64', color: 'color', size: 'num:0.08..1' },
  },
];
