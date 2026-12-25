// What the closed front doors of the city answer. They are scenery, but no press may stay without an answer, and a door under the name of a game
// has a real one to give: where that game stands. Pure, so that a test can knock at every door.

/** The names on the marquees of the cabinet houses (server/city/cabinets.js) that are games of The Tuppenny. */
export const GAMES = ['LAST TRAM', 'NIGHT WATCH', 'HOP THE GAP', 'LAMPLIGHTERS', 'WRONG NUMBER'];

/** The first knock of a visit says which doors do open. Not "the ones with a marquee": the cabinet houses have one over a shut door. No line may sound as if patience helped. */
export const FIRST = 'This one stays shut. The doors around the Glass lead into worlds.';
export const LINES = [
  'Nobody home.',
  'Not at home to visitors.',
  'Nobody home. The lamp burns for the street.',
  'They went to bed at dusk. It has been dusk ever since.',
  'Solid wood, good hinges, shut.',
  'No answer. It is that kind of street.',
  'A fine door. It leads to a hall, and the hall is private.',
  'Somebody lives here quietly, and means to go on.',
  'The slot is for letters. The rest is for whoever lives here.',
  'Nobody answers. The lamp hums a little.',
];
/** At a door with a card on it, whether a name hangs over it or not: nobody lives behind it. One of the lines says who is open: test/rooms.test.js compares it with the rooms of the city. */
export const SHOP_LINES = ['Shut until morning. It is always evening here.', 'The light is on, the shop is shut.', 'Shut. Open tonight: lamps, records, model trains, books and the Second Sun Cafe.'];

const HIGH = 10, SHOP = [3, 6];                 // metres above the step: the marquee of a cabinet house, the name of a shop
const MIDDLE = 2, SIDE = 5.5, OUT = 4;          // metres along the front and out of it at which a name belongs to a door

/** The name that belongs to a door: { game } or { shop } or {}. door and signs: props with x, y, z, yaw; signs carry data.text. */
export function nameOver(door, signs) {
  const s = Math.sin(door.yaw), c = Math.cos(door.yaw), found = {};
  for (const sign of signs) {
    const dx = sign.x - door.x, dz = sign.z - door.z, up = sign.y - door.y, along = Math.abs(dx * c - dz * s), out = Math.abs(dx * s + dz * c), text = sign.data?.text ?? '';
    if (out > OUT || Math.cos(sign.yaw - door.yaw) < 0.9) continue;
    if (up > HIGH && along < MIDDLE && GAMES.includes(text)) found.game = text;
    else if (up > SHOP[0] && up < SHOP[1] && along < SIDE) found.shop = text;
  }
  return found;
}

/**
 * What a door says now. times: how often it has been knocked at before, last: what was said last, at any door, null before the first knock.
 * Every door begins with a line of its own, and nothing is said twice in a row, except where a game stands. taken: a mark leads somewhere else already, and stays.
 */
export function answer(door, { game, shop, taken }, times = 0, last = null) {
  if (game) return `${game} is played in The Tuppenny. ${taken ? 'The fingerpost on the terrace leads there.' : 'The mark shows the way.'}`;
  if (last === null) return FIRST;
  const lines = shop || door.data?.card ? SHOP_LINES : LINES, first = Math.abs(Math.round(door.x) * 7 + Math.round(door.z) * 3), at = (first + times) % lines.length;
  return lines[at] === last ? lines[(at + 1) % lines.length] : lines[at];
}
