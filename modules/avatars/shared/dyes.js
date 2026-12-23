// Dyeing: every owned wearable can be given new colours for nothing, as often as its owner likes. A finish changes how the cloth shines and costs one pot.
// The result is kept with the thing itself: stack.meta = { dye: ['#rrggbb', ...], finish: 'glow' }. It goes along when the thing changes hands.

/** The house colours, in rows of eight: light, warm, cool, dark. Free choice is allowed too. */
export const COLORS = [
  '#f5ecdd', '#e0cfa8', '#d8b98c', '#c6bdb6', '#8d8799', '#b9cf8b', '#8fb8c9', '#d9a0a6',
  '#ffd27a', '#f2c94c', '#e8a33d', '#ff7a3d', '#d9483b', '#ff4f7b', '#a43f5f', '#7a2f45',
  '#38d6c4', '#2f8f83', '#6aa8ff', '#3c6fa8', '#8f6bd8', '#5b3f8c', '#7a9e7e', '#3f6b4a',
  '#33466b', '#24344d', '#4b3b52', '#3a2738', '#6a4a3a', '#4a2c2a', '#262433', '#14121c',
];

/** tone goes to app.avatars.finish(). `plain` is what every thing starts with and needs no pot. */
export const FINISHES = [
  { id: 'plain', title: 'As made', tone: null },
  { id: 'velvet', title: 'Velvet', tone: { rough: 1, metal: 0 }, rarity: 'common', price: 30, color: '#a43f5f' },
  { id: 'lacquer', title: 'Lacquer', tone: { rough: 0.12, metal: 0.05 }, rarity: 'uncommon', price: 60, color: '#d9483b' },
  { id: 'chrome', title: 'Chrome', tone: { rough: 0.16, metal: 0.9 }, rarity: 'rare', price: 140, color: '#c6bdb6' },
  { id: 'glow', title: 'Neon glow', tone: { rough: 0.6, metal: 0, glow: 0.55 }, rarity: 'epic', price: 260, color: '#38d6c4' },
];
export const finishOf = id => FINISHES.find(f => f.id === (id ?? 'plain')) ?? null;
export const potOf = finish => `avatars:pot-${finish}`;

export const POTS = FINISHES.filter(f => f.tone).map(f => ({
  id: potOf(f.id), kind: 'material', title: `${f.title} finish`, blurb: 'One pot covers one thing. Open the wardrobe and choose Dye.', rarity: f.rarity, price: f.price,
  stack: 20, tradable: true, icon: 'paint-bucket', color: f.color, data: { finish: f.id },
}));
