// Dyeing: every owned wearable can be given new colours for nothing, as often as its owner likes. A finish changes how the cloth shines and costs one pot.
// The result is kept with the thing itself: stack.meta = { dye: ['#rrggbb', ...], finish: 'glow' }. It goes along when the thing changes hands.

/** The house colours, in rows of eight: light, warm, cool, dark. Free choice is allowed too. */
export const COLORS = [
  '#f5ecdd', '#e0cfa8', '#d8b98c', '#c6bdb6', '#8d8799', '#b9cf8b', '#8fb8c9', '#d9a0a6',
  '#ffd27a', '#f2c94c', '#e8a33d', '#ff7a3d', '#d9483b', '#ff4f7b', '#a43f5f', '#7a2f45',
  '#38d6c4', '#2f8f83', '#6aa8ff', '#3c6fa8', '#8f6bd8', '#5b3f8c', '#7a9e7e', '#3f6b4a',
  '#33466b', '#24344d', '#4b3b52', '#3a2738', '#6a4a3a', '#4a2c2a', '#262433', '#14121c',
];

/**
 * tone goes to app.avatars.finish(): how rough, how metallic, how much light of its own, and its shine as bands from the underside (-1) to the top (1):
 * [place, colour, how much of it]. rough and metal are odd numbers on purpose, no other surface has the same pair. `plain` is what every thing starts with and needs no pot.
 */
export const FINISHES = [
  { id: 'plain', title: 'As made', tone: null },
  {
    id: 'velvet', title: 'Velvet', rarity: 'common', price: 30, color: '#a43f5f',
    tone: { rough: 1, metal: 0.02, shade: { wave: 0.1, stops: [[-1, '#120a1c', 0.6], [-0.15, '#120a1c', 0.42], [0.3, '#120a1c', 0.2], [0.75, '#ffe9dc', 0.14], [1, '#ffe9dc', 0.2]] } },
  },
  {
    id: 'lacquer', title: 'Lacquer', rarity: 'uncommon', price: 60, color: '#d9483b',
    tone: { rough: 0.12, metal: 0.06, shade: { wave: 0.42, stops: [[-1, '#120a1c', 0.35], [0.05, '#120a1c', 0.08], [0.22, '#ffffff', 0], [0.34, '#ffffff', 0.62], [0.44, '#ffffff', 0.5], [0.56, '#ffffff', 0], [1, '#ffffff', 0.18]] } },
  },
  {
    // The horizon is what makes chrome: night below it, bright sky above.
    id: 'chrome', title: 'Chrome', rarity: 'rare', price: 140, color: '#c6bdb6',
    tone: { rough: 0.16, metal: 0.93, shade: { wave: 0.5, stops: [[-1, '#cfd6ee', 0.55], [-0.5, '#7d86a8', 0.6], [-0.14, '#141a33', 0.82], [-0.02, '#141a33', 0.86], [0.1, '#ffffff', 0.86], [0.34, '#dfe6fa', 0.62], [0.7, '#93a0c6', 0.5], [1, '#ffffff', 0.72]] } },
  },
  { id: 'glow', title: 'Neon glow', tone: { rough: 0.6, metal: 0, glow: 0.55 }, rarity: 'epic', price: 260, color: '#38d6c4' },
];
export const finishOf = id => FINISHES.find(f => f.id === (id ?? 'plain')) ?? null;
export const potOf = finish => `avatars:pot-${finish}`;

export const POTS = FINISHES.filter(f => f.tone).map(f => ({
  id: potOf(f.id), kind: 'material', title: `${f.title} finish`, blurb: 'One pot covers one thing. Open the wardrobe and choose Dye.', rarity: f.rarity, price: f.price,
  stack: 20, tradable: true, icon: 'paint-bucket', color: f.color, data: { finish: f.id },
}));
