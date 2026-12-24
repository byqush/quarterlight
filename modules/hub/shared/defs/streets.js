// Blocks of the streets and the canal. Owner: W12.1. Numbers are saved in worlds: append, never renumber.

const lit = { category: 'Overglass', sound: 'glass', pattern: 'flat', rough: 0.35, hidden: true };

export const BLOCKS = [                   // numbers 818 to 829
  // the round window at the end of the canal, from the crown of the evening down to the water
  { id: 'hub:sun-gold', num: 818, title: 'Evening pane, gold', ...lit, color: '#ffc56a', glow: 1.15, light: [13, 9, 4] },
  { id: 'hub:sun-ember', num: 819, title: 'Evening pane, ember', ...lit, color: '#ff8a45', glow: 1.15, light: [13, 6, 2] },
  { id: 'hub:sun-rose', num: 820, title: 'Evening pane, rose', ...lit, color: '#e2566c', glow: 0.8, light: [12, 4, 5] },
  // cabinets
  { id: 'hub:bezel', num: 821, title: 'Cabinet bezel', category: 'Overglass', sound: 'wood', color: '#17162a', color2: '#24233c', pattern: 'grain', rough: 0.32 },
  { id: 'hub:opal', num: 822, title: 'Lit marquee glass', ...lit, color: '#ffdf9f', glow: 0.8, light: [11, 9, 5] },
  // one lit dot of the pictures on the big screens: bright to look at, but it does not drown the street
  { id: 'hub:dot-bulb', num: 823, title: 'Screen dot, bulb', ...lit, color: '#ffd27a', glow: 1.1, light: [5, 4, 2] },
  { id: 'hub:dot-rose', num: 824, title: 'Screen dot, rose', ...lit, color: '#ff4f7b', glow: 1.1, light: [5, 1, 2] },
  { id: 'hub:dot-teal', num: 825, title: 'Screen dot, teal', ...lit, color: '#38d6c4', glow: 1.1, light: [1, 5, 4] },
  { id: 'hub:quay', num: 826, title: 'Wet quay stone', category: 'Overglass', sound: 'stone', color: '#5d5a66', color2: '#3a3844', pattern: 'slab', rough: 0.24 },
  // darker and greener than plain water, with a shimmer of its own: between lamps of sodium it would otherwise look like pavement
  { id: 'hub:canal', num: 827, title: 'Canal water', category: 'Liquids', liquid: true, solid: false, sound: 'water', anim: 'flow', pattern: 'water', color: '#117482', color2: '#7ff5e2', rough: 0.08, opacity: 0.94, glow: 1.1, light: [0, 4, 4] },
];
export const PROPS = [];
export const HELP = [];
