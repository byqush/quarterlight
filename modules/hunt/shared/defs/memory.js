// Definitions of the Repair Shop and Memory: things, blocks, items, badges and pages of the handbook. This file is served to browsers: no answers here. Owner: W13.3.
import { TAPE } from './common.js';

/** East of the open sea. Everything of the shop is measured from here, so the pier has water enough before the world ends. */
export const X0 = 64, FLOOR = 8;

/**
 * The four memories in the order one meets them from the bench, left to right. title stands over the doorway, name is the same words for a sentence, color is the light
 * that falls out of the doorway, box says where somebody is inside (feet: x0, z0, x1, z1), door is the middle of the opening and the yaw of its front.
 */
export const ROOMS = [
  { id: 'pier', title: 'THE LAST DAY OF SUMMER', name: 'The Last Day of Summer', color: '#ff9a52', box: [X0 + 0, 40, X0 + 51, 90], door: [X0 + 53, 64.5, Math.PI / 2], bed: 'hunt:memory-sea' },
  { id: 'launderette', title: 'TANSY STREET', name: 'Tansy Street', color: '#58e0d0', box: [X0 + 53, 46, X0 + 59, 59], door: [X0 + 56.5, 62, 0], bed: 'hunt:memory-drums' },
  { id: 'hall', title: 'AFTER CLOSING', name: 'After Closing', color: '#ff5f86', box: [X0 + 69, 44, X0 + 85, 59], door: [X0 + 71.5, 62, 0], bed: 'hunt:memory-hum' },
  { id: 'van', title: 'NO CALLS BEFORE NOON', name: 'No Calls Before Noon', color: '#7fb0ff', box: [X0 + 77.5, 62, X0 + 89, 67], door: [X0 + 75, 64.5, -Math.PI / 2], bed: 'hunt:memory-rain' },
];
/** Her corner, behind the shutter. */
export const CORNER = { box: [X0 + 60.5, 49, X0 + 67.5, 60.6], shutter: [X0 + 64, 62] };
export const inBox = ([x0, z0, x1, z1], x, z) => x >= x0 && x <= x1 && z >= z0 && z <= z1;

/** Messages of this part. All but `door` go from the server to browsers. */
export const MEMORY = {
  seen: 'hunt.memory.seen',            // { rooms: [ids], fresh: id or null, who, line } to one player: which memories they have been in, and what is heard in the one they just entered
  evening: 'hunt.memory.evening',      // { on, warm } to one player: they are in a round of the last room, it is warm already
  wrong: 'hunt.memory.wrong',          // { line, more } to the round: the switch was pulled and it is not right
  right: 'hunt.memory.right',          // { line, by } to the round: it is
  told: 'hunt.memory.told',            // { text } to one player: a sentence that has to be read
};

const text = 'string:0..40', color = 'color', yes = 'bool';
const still = (id, title, size, more = {}) => ({ id: `hunt:${id}`, title, category: 'Repair Shop', tags: ['ida', 'workshop'], size, still: true, hidden: true, ...more });
const moving = (id, title, size, more = {}) => still(id, title, size, { ...more, still: false });
const wall = { mount: 'wall', colliders: 'none' };

// What stands in the memories and, to be touched, in the last room looks the same: one shape, two things.
const SHAPES = {
  clock: { size: [0.9, 0.9, 0.12], ...wall, data: { time: '12:00' }, schema: { time: 'string:4..5' } },
  cups: { size: [0.6, 0.2, 0.36], colliders: 'none', data: { n: 0, color: '#d9d1c2' }, schema: { n: 'int:0..4', color } },
  seat: { size: [0.56, 1, 0.56], colliders: [{ c: [0, 0.24, 0], h: [0.23, 0.24, 0.23] }, { c: [0, 0.75, -0.22], h: [0.23, 0.26, 0.04] }], data: { kind: 'wood', color: '#8f2138' }, schema: { kind: ['wood', 'canvas', 'office'], color } },
  lamp: { size: [0.7, 1.8, 0.7], colliders: 'none', data: { kind: 'bench', on: false }, schema: { kind: ['bench', 'standing', 'ceiling'], on: yes } },
};
const BURN = { bench: 'Light the bench lamp', standing: 'Light the standing lamp', ceiling: 'Light the ceiling lamp' };
/**
 * Metres within which everything in the last room can be used, the same for all of them. The room is small: with a shorter arm one looked at the chair from the
 * middle of it, the chair was just out of reach, and E turned the hands of the clock.
 */
export const REACH = 3.8;
const touch = (shape, use) => ({ ...SHAPES[shape], use, range: REACH });

export const PROPS = [
  // ── the workshop ────────────────────────────────────────────────────────
  still('workbench', 'Long workbench', [6, 1.3, 0.95], { colliders: [{ c: [0, 0.46, 0], h: [3, 0.46, 0.46] }] }),
  still('drawers', 'Wall of drawers', [3, 2.4, 0.42], { colliders: [{ c: [0, 1.2, 0.21], h: [1.5, 1.2, 0.21] }], mount: 'wall' }),
  still('tools', 'Tools in their outlines', [2.6, 1.5, 0.14], { ...wall, data: { board: '#3b7672' }, schema: { board: color } }),
  still('odds', 'Shelf of things to be mended', [2.8, 2.3, 0.6], { colliders: [{ c: [0, 1.15, 0.3], h: [1.4, 1.15, 0.3] }], mount: 'wall' }),
  still('kettle', 'Kettle', [0.36, 0.36, 0.3], { colliders: 'none' }),
  still('shade', 'Lamp over the bench', [1.1, 3, 1.1], { colliders: 'none', light: { rgb: [12, 9, 6], at: [0, -0.4, 0] } }),
  moving('screen-door', 'Doorway of a memory', [4.2, 4.6, 0.8], {
    colliders: [{ c: [-1.75, 1.6, 0.2], h: [0.3, 1.6, 0.3] }, { c: [1.75, 1.6, 0.2], h: [0.3, 1.6, 0.3] }, { c: [0, 3.75, 0.2], h: [2.05, 0.6, 0.35] }],
    data: { room: '', title: '', color: '#ff9a52' }, schema: { room: text, title: text, color },
  }),
  moving('shutter', 'Shutter of the inventory room', [4.6, 4, 0.5], { colliders: [{ c: [0, 1.7, -0.1], h: [2.3, 1.7, 0.2] }], use: 'Lift the shutter', range: 3.2 }),
  moving('shutter-up', 'Shutter, rolled up', [4.6, 4, 0.5], { colliders: [{ c: [-2.15, 1.6, 0], h: [0.15, 1.6, 0.2] }, { c: [2.15, 1.6, 0], h: [0.15, 1.6, 0.2] }] }),
  still('small-door', 'Small door', [1.3, 2.3, 0.3], { colliders: [{ c: [0, 1.1, 0.06], h: [0.62, 1.1, 0.07] }], mount: 'wall', use: 'Open the small door', range: 3.4, light: { rgb: [3, 8, 7], at: [0, 0.3, 0.5] } }),
  still('roof-sign', 'Sign on the roof of the Repair Shop', [7, 2.1, 0.3], { colliders: 'none', light: { rgb: [13, 9, 4], at: [0, 1.1, 1] } }),

  // ── what is in the memories ─────────────────────────────────────────────
  still('cabinet', 'Cabinet', [0.9, 1.95, 0.9], {
    colliders: [{ c: [0, 0.95, 0], h: [0.38, 0.95, 0.4] }],
    data: { color: '#8f2138', name: '', words: '', on: false, meter: false, open: false, coin: false },
    schema: { color, name: text, words: text, on: yes, meter: yes, open: yes, coin: yes },
  }),
  still('clock', 'Clock', SHAPES.clock.size, SHAPES.clock),
  still('cups', 'Tray', SHAPES.cups.size, SHAPES.cups),
  still('seat', 'Chair', SHAPES.seat.size, SHAPES.seat),
  still('lamp', 'Lamp', SHAPES.lamp.size, SHAPES.lamp),
  moving('washer', 'Washing machine', [0.98, 1.5, 0.86], { colliders: [{ c: [0, 0.75, 0], h: [0.49, 0.75, 0.4] }], data: { phase: 0 }, schema: { phase: 'num:0..10' } }),
  still('stool', 'Small stool', [0.36, 0.34, 0.36], { colliders: [{ c: [0, 0.17, 0], h: [0.16, 0.17, 0.16] }] }),
  still('folding-table', 'Folding table', [1.2, 0.78, 0.7], { colliders: [{ c: [0, 0.39, 0], h: [0.6, 0.39, 0.34] }], data: { color: '#a87b4b', stacked: false }, schema: { color, stacked: yes } }),
  still('bulb-string', 'String of lamps', [8, 0.9, 0.2], { colliders: 'none', light: { rgb: [12, 8, 4], at: [0, 0, 0] } }),
  still('footprints', 'Wet footprints', [0.8, 0.03, 9], { colliders: 'none' }),
  moving('van-cab', 'Front of the van', [5, 3, 2.4], { colliders: [{ c: [0, 0.5, -0.6], h: [2.5, 0.5, 0.35] }, { c: [-1.2, 0.55, 0.5], h: [0.36, 0.55, 0.36] }, { c: [1.2, 0.55, 0.5], h: [0.36, 0.55, 0.36] }], light: { rgb: [4, 6, 10], at: [0, 1.7, 0.4] } }),
  moving('rain-window', 'Window in the rain', [2, 1, 0.1], { ...wall, light: { rgb: [3, 4, 7], at: [0, 0.5, 0.6] } }),
  still('tape', 'Tape recorder', [0.46, 0.2, 0.34], { colliders: 'none', use: 'Play the tape', range: 2.6 }),

  // ── the last room ───────────────────────────────────────────────────────
  still('evening-clock', 'Clock', SHAPES.clock.size, touch('clock', 'Turn the hands')),
  still('evening-cups', 'Tray', SHAPES.cups.size, touch('cups', 'Set out the cups')),
  still('evening-seat', 'Chair', SHAPES.seat.size, touch('seat', 'Turn the chair')),
  still('evening-lamp', 'Lamp', SHAPES.lamp.size, touch('lamp', prop => BURN[prop?.data?.kind] ?? 'Light this lamp')),
  still('evening-coin', 'Coin', [0.16, 0.16, 0.16], { colliders: 'none', use: 'Move the coin', range: REACH, data: { hang: 0 }, schema: { hang: 'int:0..2' } }),
  moving('evening-kettle', 'Kettle on the boil', [0.36, 0.36, 0.3], { colliders: 'none', use: 'Turn off the kettle', range: REACH }),
  still('corner-bits', 'Cash box and hook', [1.6, 1.2, 0.5], { ...wall }),
  still('tag', 'Inventory tag', [0.24, 0.3, 0.05], { colliders: 'none', data: { text: 'ITEM 0417' }, schema: { text } }),
  moving('tube', 'Regulation light', [2.4, 0.2, 0.3], { colliders: 'none', light: { rgb: [7, 10, 13], at: [0, -0.4, 0] } }),
  still('order', 'Notice of Amalgamated Amusements', [1.3, 0.9, 0.06], wall),
  still('switch', 'Light switch', [0.3, 0.44, 0.16], { ...wall, use: 'Pull the switch', range: REACH }),
  moving('left-quarter', 'The quarter of Memory', [0.3, 0.3, 0.3], { colliders: 'none', light: { rgb: [14, 10, 4], at: [0, 0.3, 0] } }),
];
export const BLOCKS = [];
export const ITEMS = [];
export const HELP = [
  {
    id: 'hunt:repair-shop', title: 'The Repair Shop', group: 'The Hunt',
    body: 'Below the terrace of Overglass stands the lowest house of the city: the workshop of Ida Arkwright, kept as she left it, all but one room.\n\nFour doorways near the bench lead into her memories, and the pale boards run past all of them. Behind the grey shutter is her own room, which Amalgam has tidied. The shutter opens for you once you have been in all four memories.\n\nYou can go in alone. If a friend stands beside you when you lift the shutter, they are asked to come along, and what one of you moves the other sees.',
  },
];
export const GREY = TAPE.ash;
