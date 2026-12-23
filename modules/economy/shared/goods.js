// Parts for the workbench and toys to let off. data.spend: one piece is used up; data.wait: ms until the next one may be used.
import { POCKET } from './rules.js';

const part = (id, title, rarity, price, color, blurb) => ({ id: `economy:${id}`, title, blurb, kind: 'material', rarity, price, color, stack: 99 });
const toy = (id, title, rarity, price, color, verb, wait, blurb, more = {}) =>
  ({ id: `economy:${id}`, title, blurb, kind: 'tool', slot: POCKET, rarity, price, color, stack: 20, data: { verb, wait, spend: true }, ...more });

export const MATERIALS = [
  part('copper-wire', 'Copper wire', 'common', 4, '#d9824a', 'A short coil, still warm from something.'),
  part('spring', 'Spring', 'common', 5, '#b9c3cc', 'It wants to be somewhere else.'),
  part('glass-tube', 'Glass tube', 'common', 8, '#a9d8e6', 'Straight, empty and full of plans.'),
  part('marquee-bulb', 'Marquee bulb', 'common', 8, '#ffd27a', 'One of the thousands that spell somebody\'s name.'),
  part('velvet', 'Velvet scrap', 'uncommon', 10, '#a8325a', 'From a curtain that went up every night.'),
  part('brass-gear', 'Brass gear', 'uncommon', 12, '#c99a45', 'Twenty-four teeth, none missing.'),
  part('relay', 'Relay', 'uncommon', 18, '#38a99c', 'Click. That is the whole conversation.'),
  part('neon-flask', 'Flask of neon', 'rare', 30, '#ff4f7b', 'Do not shake. It sulks.'),
  part('prism', 'Prism', 'rare', 60, '#d58bff', 'Splits any light into its opinions.'),
  part('blank-coin', 'Blank coin', 'epic', 140, '#e8dcc0', 'Nobody has struck it yet. It could still be worth anything.'),
];

export const TOYS = [
  toy('sparkler', 'Sparkler', 'common', 6, '#ffd27a', 'Light', 1500, 'Twenty seconds of writing your name in the air.'),
  toy('popper', 'Confetti popper', 'common', 8, '#ff4f7b', 'Pop', 1200, 'For arrivals, departures and Tuesdays.'),
  toy('bubble-tin', 'Bubble tin', 'common', 10, '#6aa8ff', 'Blow', 4000, 'The good kind, with the ring in the lid.'),
  toy('rocket', 'Rocket', 'common', 12, '#ff7a3d', 'Launch', 1200, 'Stand it up, step back, look up.'),
  toy('smoke-tin', 'Smoke tin', 'uncommon', 12, '#38d6c4', 'Open', 5000, 'Colours the air for a while. Smells of oranges.'),
  toy('sky-lantern', 'Sky lantern', 'uncommon', 15, '#ffb27a', 'Let go', 2500, 'Paper, a flame and a wish. It knows the way up.'),
  toy('chrysanthemum', 'Chrysanthemum shell', 'rare', 45, '#d58bff', 'Launch', 6000, 'The big one. The whole street stops for it.'),
  toy('pocket-horn', 'Pocket horn', 'rare', 90, '#c99a45', 'Honk', 6000, 'Louder than it has any right to be. Never runs out.', { stack: 1, data: { verb: 'Honk', wait: 6000, spend: false } }),
];
