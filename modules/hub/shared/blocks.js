// Blocks that only the city uses, numbers 800 to 849. Numbers are saved in worlds: append, never renumber.
// Tower windows shine but throw no light: thousands of them would drown the lamps in the streets and slow down every door.

const metal = { category: 'Overglass', sound: 'metal', metal: 0.8, rough: 0.3 };
const tower = { category: 'Overglass', sound: 'stone', rough: 0.85, hidden: true };

export const BLOCKS = [
  { id: 'hub:pane', num: 800, title: 'The Glass', category: 'Overglass', color: '#1c3440', color2: '#ffffff', pattern: 'flat', rough: 0.03, opacity: 0.5, sound: 'glass' },
  { id: 'hub:coin-rim', num: 801, title: 'Coin edge', ...metal, color: '#e2ab4e', color2: '#a06d2a', pattern: 'brushed', glow: 0.16 },
  { id: 'hub:coin-field', num: 802, title: 'Coin field', ...metal, color: '#8a5f2e', color2: '#5d3d20', pattern: 'grain', rough: 0.45, glow: 0.07 },
  { id: 'hub:coin-relief', num: 803, title: 'Coin relief', ...metal, color: '#f3c468', color2: '#b98436', pattern: 'brushed', glow: 0.34 },
  { id: 'hub:coin-light', num: 804, title: 'Lit pane of the coin', category: 'Overglass', sound: 'glass', color: '#ffd27a', pattern: 'neon', rough: 0.3, glow: 1.7, light: [15, 12, 6] },
  { id: 'hub:asphalt-wet', num: 805, title: 'Wet asphalt', category: 'Overglass', sound: 'stone', color: '#26252f', color2: '#3d3b46', pattern: 'asphalt', rough: 0.14 },
  { id: 'hub:line-wet', num: 806, title: 'Wet road paint', category: 'Overglass', sound: 'stone', color: '#b9ad98', color2: '#6e6864', pattern: 'asphalt', rough: 0.18 },
  { id: 'hub:tower-ink', num: 810, title: 'Ink tower wall', ...tower, color: '#23243c', color2: '#181829', pattern: 'panel' },
  { id: 'hub:tower-plum', num: 811, title: 'Plum tower wall', ...tower, color: '#3a2a45', color2: '#271c31', pattern: 'panel' },
  { id: 'hub:tower-slate', num: 812, title: 'Slate tower wall', ...tower, color: '#30394e', color2: '#212838', pattern: 'panel' },
  { id: 'hub:tower-umber', num: 813, title: 'Umber tower wall', ...tower, color: '#4a3338', color2: '#322229', pattern: 'panel' },
  { id: 'hub:pane-warm', num: 814, title: 'Lit tower window', ...tower, sound: 'glass', color: '#2c2734', color2: '#ffbd6b', pattern: 'window', rough: 0.3, glow: 1 },
  { id: 'hub:pane-cool', num: 815, title: 'Office window', ...tower, sound: 'glass', color: '#232a3a', color2: '#a9cdf0', pattern: 'window', rough: 0.3, glow: 0.8 },
  { id: 'hub:pane-dark', num: 816, title: 'Dark tower window', ...tower, sound: 'glass', color: '#262536', color2: '#1d2338', pattern: 'window', rough: 0.12 },
  { id: 'hub:beacon', num: 817, title: 'Roof beacon', category: 'Overglass', hidden: true, sound: 'glass', color: '#ff3b3b', pattern: 'neon', glow: 2.4, light: [10, 1, 1], anim: 'pulse' },
];
