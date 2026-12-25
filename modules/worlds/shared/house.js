// What one does in each open world of the house, in one word and one plain line, and with which words people look for it.
// Both sides read this one table: the server searches in it, the browser prints it and knows from it where a world stands in the sky.
//
//   does   one word: what one does there. It stands on the picture in the list and under the name in the sky
//   line   what happens there, said plainly. Without one the blurb of the world is plain enough
//   tags   words out of TAGS in messages.js, for "Every kind"
//   find   more words somebody might type, the most fitting first. The beginning of one is enough, and "races" finds "race"
//   hall   one of the five places the fingerpost in the city points at. They open the list and are named first in a crowded sky
//   at     the place in the sky, in its own units (client/atlas/layout.js): at least one label apart, those on the left of the fingerpost on the left
//   open   lies under the sky, so its miniature is worth turning around
//
// The order is the order of the shelf "Built by the house". Every browser gets this file: a world that is unlisted, because somebody should find it, stays out of it.

export const HOUSE = [
  { slug: 'tuppenny', does: 'Arcade', hall: true, at: [-530, -170], tags: ['game'], line: 'Eight arcade games. Playing is free.',
    find: 'arcade games gaming play cabinet machine score highscore ticket prize retro coin fun minigame mini' },
  { slug: 'chutes', does: 'Race', hall: true, open: true, at: [540, -140], tags: ['race', 'game'], line: 'Take a seat in a cart and race the Unwinding Mile.',
    find: 'race racing racer racetrack kart karting go-kart gokart cart drive driving driver car vehicle speed fast track lap road wheel mile unwinding racecar loop' },
  { slug: 'breakers', does: 'Fight', hall: true, open: true, at: [-390, -15], tags: ['fight', 'game'], line: 'Go down into the Pit and break machines, together.',
    find: 'fight fighting arena battle combat brawl duel pvp boss pit ring team weapon shoot shooting shooter enemy monster robot' },
  { slug: 'float', does: 'Dance', hall: true, at: [395, 5], tags: ['club', 'music'], line: 'A club where gravity lets go.',
    find: 'club dance dancing dancer disco dj party music song concert nightclub dancefloor zero gravity weightless float fly flying jump' },
  { slug: 'repair-shop', does: 'Story', hall: true, at: [430, -345], tags: ['story'], line: 'Ida\'s workshop. One lamp is still on.',
    find: 'story stories ida hunt mystery secret memory quest adventure workshop lore' },
  { slug: 'proving-stairs', does: 'Climb', at: [22, -228], tags: ['parkour', 'game'], line: 'Jump, climb and swing through four courses, against the clock.',
    find: 'jump jumping climb climbing climber run running runner parkour obstacle course clock time trial challenge skill stairs swing glide tower platformer' },
  { slug: 'first-light', does: 'Puzzle', open: true, at: [30, -460], tags: ['puzzle'], line: 'Three sparks in your hand, nine dark streets to wake.',
    find: 'puzzle riddle brain think thinking logic lamp light spark dark coop co-op together' },
  { slug: 'overglass', does: 'City', open: true, tags: ['town'], line: 'Everybody arrives here. Shops, trams, and people to talk to.',
    find: 'city hub start home shop market buy tram people meet talk chat plaza centre center' },
  { slug: 'picture-house', does: 'Film', at: [-430, 285], tags: ['story', 'art'],
    find: 'film cinema movie movies screen theatre theater watch' },
  { slug: 'light-library', does: 'Climb', at: [420, 275], tags: ['parkour', 'calm'],
    find: 'climb climbing jump jumping library book read reading quiet weightless float' },
  { slug: 'night-bus', does: 'Quiet', at: [550, 145], tags: ['calm', 'music'],
    find: 'quiet calm relax relaxing chill rest sit ride rain bus music listen peaceful' },
  { slug: 'desire-lines', does: 'Garden', at: [-545, 130], tags: ['calm', 'build together'],
    find: 'garden flower walk walking quiet relax relaxing chill peaceful together nature' },
  { slug: 'round-the-clock', does: 'Stroll', at: [-550, -355], tags: ['calm', 'town'],
    find: 'stroll walk walking time clock quiet relax relaxing chill peaceful' },
  { slug: 'model-room', does: 'Look', at: [20, 395], tags: ['art', 'spooky'],
    find: 'look strange weird odd surprise secret model miniature museum quiet' },
];

const BY_SLUG = new Map(HOUSE.map((entry, rank) => [entry.slug, { ...entry, rank, words: [entry.does.toLowerCase(), ...entry.tags, ...entry.find.split(' ')] }]));

/** By address, for the lights of the sky, which the server marks. */
export const houseAt = slug => BY_SLUG.get(slug) ?? null;
/** For a world or a card. When a module is switched off, a player may have the address of its world: then this is not the place that is meant here. */
export const houseOf = world => (world?.system ? houseAt(world.slug) : null);

const ENDINGS = /^(s|es|er|ers|ing)$/;
/** How well one typed word, in small letters, fits a place: 0 is what one does there, a larger number one of its other words, -1 none. */
export const fits = (entry, typed) => entry.words.findIndex(word => word.startsWith(typed) || (word.length > 2 && typed.startsWith(word) && ENDINGS.test(typed.slice(word.length))));
/** Does it mean this place? "rac", "race" and "races" all mean the race, "raccoon" does not. */
export const means = (entry, typed) => fits(entry, typed) >= 0;
