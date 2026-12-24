// Names and numbers every part of the build tools agrees on. Both sides use them; nobody writes one of these by hand elsewhere.

/** Binary operations 32 to 39 belong to this module. */
export const OP = { CURSOR: 32 };

/** Messages. Requests of the browser first, news from the server below. */
export const MSG = {
  LIST: 'build.list',             // {} -> { mine: [Card], shared: [Card] }
  GET: 'build.get',               // { id } -> { card, clip }  clip as packed by shared/clip.js
  SAVE: 'build.save',             // { title, clip, shared } -> { card }
  EDIT: 'build.rename',           // { id, title?, shared? } -> { card }
  DROP: 'build.drop',             // { id } -> {}
  RAISE: 'build.raise',           // { id, at, turns, mirror } -> { site }
  SITE: 'build.site',             // { site } -> { site, clip, missing }
  POUR: 'build.pour',             // { site, at: [x, y, z] } -> { placed, left }
  CALL_OFF: 'build.calloff',      // { site } -> {}
  SITE_NEWS: 'build.site.news',   // server: { site }  one site as everybody may see it, new or changed
  SITE_GONE: 'build.site.gone',   // server: { id }
  SHUT: 'build.shut',             // server: { by }  somebody has built all around this player
  OUT: 'build.out',               // {} -> { out }  climb out on top. Only for whoever has been told SHUT, and while it is still closed
  FINALE: 'build.finale',         // server: { site, startAt }  startAt in server ms, so all browsers rise together
};

export const LIMIT = {
  reach: 48,                      // metres from the player to what can be worked on
  hand: 6,                        // metres at which a block may hang in the air while flying
  volume: 262144,                 // cells of one action: 64 x 64 x 64
  side: 128,                      // longest edge of a selection or a blueprint
  ghost: 12000,                   // more cells than this are shown as a frame instead of a ghost
  slice: 8192,                    // cells per message of a large action, see client/edit.js
  brush: 12,                      // largest radius of a brush
  steps: 100,                     // actions that can be taken back
  clipProps: 256,
  clipText: 180000,               // characters of a packed clip
  title: 32,
  blueprints: 60,                 // per person
  sites: 4,                       // Raisings at the same time in one world
};

/** The slots a new builder starts with. The first one glows, because the first block should. */
export const FIRST_SLOTS = [
  ['block', 'core:neon-teal'], ['block', 'core:brick-red'], ['block', 'core:plank-oak'], ['block', 'core:stone-brick'], ['block', 'core:roof-slate'],
  ['block', 'core:window-warm'], ['block', 'core:glass-amber'], ['block', 'core:bulbs'], ['prop', 'core:lamp-street'],
];

/** Said when a click finds nothing within reach. One sentence for every tool, and it says what to do instead. */
export const FAR = { place: 'Look down at the ground close to you.', take: 'Look at a block closer to you.', edge: 'The world ends here.' };

/** Colours of the tools, from the bible. Canvas and three.js cannot read CSS variables. */
export const TONE = { bulb: '#ffd27a', ember: '#ff7a3d', rose: '#ff4f7b', teal: '#38d6c4', sky: '#6aa8ff', paper: '#f5ecdd', ash: '#8d8799' };
