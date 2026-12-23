// The banner of a Row: a field in two colours and a painted sign on it. The same few words describe it in the database, on the wire and on the cloth.

export const FIELDS = ['plain', 'halves', 'stripes', 'chevron', 'checks', 'sunrise', 'border', 'waves'];
export const SIGNS = ['cabinet', 'coin', 'window', 'lamp', 'bolt', 'star', 'moon', 'bird', 'wrench', 'joystick', 'cup', 'cat'];
export const COLOURS = ['#ff7a3d', '#ffd27a', '#ff4f7b', '#38d6c4', '#6aa8ff', '#f5ecdd', '#241a38', '#0d1020', '#7c3f98', '#2f7d4f', '#a8322f', '#1f4f8a'];

export const DEFAULT_LOOK = { field: 'halves', a: '#241a38', b: '#ff7a3d', sign: 'cabinet', c: '#ffd27a' };

const hex = (v, or) => (typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v) ? v.toLowerCase() : or);

/** Whatever came in, a banner that can be drawn comes out. */
export function cleanLook(look) {
  const l = look && typeof look === 'object' ? look : {};
  return {
    field: FIELDS.includes(l.field) ? l.field : DEFAULT_LOOK.field,
    a: hex(l.a, DEFAULT_LOOK.a), b: hex(l.b, DEFAULT_LOOK.b),
    sign: SIGNS.includes(l.sign) ? l.sign : DEFAULT_LOOK.sign,
    c: hex(l.c, DEFAULT_LOOK.c),
  };
}

/** How bright a colour looks, 0 to 1. */
export function brightness(color) {
  const n = parseInt(color.slice(1), 16);
  return ((n >> 16) * 0.3 + (n >> 8 & 255) * 0.59 + (n & 255) * 0.11) / 255;
}

/** The colour a Row is known by in lists and on tags: the brightest of its banner. */
export function brightest(look) {
  const l = cleanLook(look);
  return [l.a, l.b, l.c].reduce((best, c) => (brightness(c) > brightness(best) ? c : best));
}

/** Props that show a banner. The server fills in the Row of whoever places one. */
export const BANNER_PROPS = [
  {
    id: 'social:banner', title: 'Row banner', category: 'Signs', tags: ['row', 'banner', 'flag', 'cloth'],
    size: [1.5, 4.4, 0.7],
    colliders: [{ c: [-0.62, 2.15, 0], h: [0.07, 2.15, 0.07] }],        // the mast; the cloth hangs beside it, above everybody's head
    use: 'Read the banner',
    data: { row: '', look: DEFAULT_LOOK },
    schema: { row: 'string:0..40', look: 'json:0..400' },
  },
];
