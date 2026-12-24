// What the colours of this module are called. Nobody can say, hear or remember '#fbe3d2', so every field that offers a colour asks here for its name.
// Within one field no two colours may share a name; test/colours.test.js watches over that.

/** The colours a new person can get from the server, with the same names as on the account page. */
export const NAME_COLORS = ['#ff7a3d', '#ffd27a', '#ff4f7b', '#38d6c4', '#6aa8ff', '#b98cff', '#8fd65c', '#ff9ec4', '#f2a541', '#5fd0ff'];

const NAMES = {
  // the house and the names above heads
  '#ff7a3d': 'Ember', '#ffd27a': 'Bulb', '#ff4f7b': 'Rose', '#38d6c4': 'Teal', '#6aa8ff': 'Sky', '#b98cff': 'Violet', '#8fd65c': 'Leaf', '#ff9ec4': 'Blossom', '#f2a541': 'Amber', '#5fd0ff': 'Ice',
  // cloth and dye, in the order of COLORS in dyes.js
  '#f5ecdd': 'Paper', '#e0cfa8': 'Straw', '#d8b98c': 'Camel', '#c6bdb6': 'Nickel', '#8d8799': 'Ash', '#b9cf8b': 'Pistachio', '#8fb8c9': 'Rain', '#d9a0a6': 'Dusty pink',
  '#f2c94c': 'Canary', '#e8a33d': 'Tram yellow', '#d9483b': 'Signal red', '#a43f5f': 'Raspberry', '#7a2f45': 'Wine',
  '#2f8f83': 'Petrol', '#3c6fa8': 'Harbour blue', '#8f6bd8': 'Amethyst', '#5b3f8c': 'Aubergine', '#7a9e7e': 'Sage', '#3f6b4a': 'Bottle green',
  '#33466b': 'Denim', '#24344d': 'Navy', '#4b3b52': 'Plum', '#3a2738': 'Mulberry', '#6a4a3a': 'Leather', '#4a2c2a': 'Mahogany', '#262433': 'Midnight', '#14121c': 'Black',
  // skin, then the skins nobody is born with
  '#fbe3d2': 'Shell', '#f6d0b1': 'Linen', '#eab98f': 'Sand', '#dba476': 'Fawn', '#c68a5c': 'Copper', '#a86f45': 'Sienna', '#8b5636': 'Chestnut', '#6e412b': 'Umber', '#5e3a29': 'Walnut', '#48291f': 'Ebony',
  '#7fc8c0': 'Lagoon', '#9a8fe0': 'Lilac', '#e58aa8': 'Petal', '#86b46a': 'Moss', '#6d9fe0': 'Cornflower', '#c9c4d6': 'Moonlight', '#e8a04e': 'Marigold',
  // hair
  '#17131c': 'Raven', '#2b1d18': 'Dark brown', '#4a2c1d': 'Brown', '#6f4326': 'Chestnut brown', '#94572c': 'Auburn', '#b9772f': 'Bronze', '#dcae5e': 'Blond', '#efe0bd': 'Platinum', '#a33a22': 'Red', '#9b9aa6': 'Silver',
  '#f2efe6': 'White', '#7ac05a': 'Clover',
  // eyes and lights
  '#3b2417': 'Deep brown', '#6b4423': 'Hazel', '#5d6675': 'Grey', '#a8702a': 'Dark amber', '#38a89a': 'Sea green', '#8a5bd0': 'Iris', '#b9f27c': 'Lime', '#d58bff': 'Orchid',
  // fur, enamel, stone and paper
  '#e79a4b': 'Ginger', '#5a5566': 'Smoke', '#efe0c8': 'Cream', '#2c2833': 'Soot', '#a8743f': 'Tawny', '#9aa0ad': 'Fog',
  '#e8dfcd': 'Eggshell', '#4f8f8b': 'Verdigris', '#6f7a8f': 'Steel',
  '#7b8a7a': 'Lichen', '#a08a72': 'Sandstone', '#5d6078': 'Slate', '#a8503c': 'Brick', '#d8c9a8': 'Limestone',
  '#ffcf8a': 'Candlelight', '#ff9a6b': 'Apricot', '#f7b0b8': 'Blush', '#f5e6b8': 'Parchment', '#8fd8e8': 'Frost', '#c9b0f0': 'Lavender',
};

const parts = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
const KNOWN = Object.entries(NAMES).map(([hex, name]) => ({ name, rgb: parts(hex) }));

/** True when the colour has a name of its own. */
export const isNamed = hex => typeof hex === 'string' && hex.toLowerCase() in NAMES;

/** The name of a colour. One that has none, picked freely or brought by another module, is called after the nearest that has: 'Like Teal'. */
export function colourName(hex) {
  if (isNamed(hex)) return NAMES[hex.toLowerCase()];
  if (typeof hex !== 'string' || !/^#[0-9a-f]{6}$/i.test(hex)) return 'Some colour';
  const [r, g, b] = parts(hex);
  let best = null, least = Infinity;
  for (const k of KNOWN) { const d = (k.rgb[0] - r) ** 2 * 0.3 + (k.rgb[1] - g) ** 2 * 0.59 + (k.rgb[2] - b) ** 2 * 0.11; if (d < least) { least = d; best = k.name; } }
  return `Like ${best}`;
}
