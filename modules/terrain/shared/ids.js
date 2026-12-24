// Names and numbers that more than one part of this module needs. Pure data, both sides.

/** What sculpt() can do. The first four are also the ways of the Earth tool in modules/build. */
export const OPS = ['raise', 'lower', 'smooth', 'flatten', 'paint', 'roughen', 'erode'];
/** The ways of our own tool in the build bar. */
export const GROUND_OPS = ['paint', 'roughen', 'erode'];

export const SCULPT = {
  radius: 12,                              // cells, the largest brush
  strength: 4,                             // metres in the middle, the largest single push
};

/** Block numbers, all inside 1 to 699. shared/blocks.js takes the free numbers up to 599, this module the ones from 600 on. */
export const NUMBERS = { firstLight: [600, 619] };

export const TEMPLATE = { country: 'terrain:country', firstLight: 'terrain:first-light' };

export const FIRST_LIGHT = {
  slug: 'first-light', name: 'First Light',
  size: [8, 3, 8],                         // chunks
  sparks: 3,                               // lights a person carries
  reach: 7,                                // metres: how far a light can be set down
  catch: 6,                                // metres from a set light to a sleeping lamp that wakes from it
  step: 320,                               // ms from one lamp of a street to the next
  streets: 9,
  pay: 20, most: 80,                       // coins for each street in which one woke a lamp oneself, and at most, once a day
};

/** Messages of First Light, browser to server unless noted. */
export const MSG = {
  set: 'terrain.light.set',                // { x, y, z }: put a spark down in this free cell. Answer { sparks }
  take: 'terrain.light.take',              // { x, y, z }: pick one's own spark up again. Answer { sparks }
  sleep: 'terrain.light.sleep',            // {}: at the clock, after the finale: the city goes dark again
  mine: 'terrain.light.mine',              // server to one person: { sparks, own }: how many are in the hand, and where the others stand, flat [x, y, z, ...], the oldest first
  woke: 'terrain.light.woke',              // server to the room: { street, name, by, x, y, z, awake }
  dawn: 'terrain.light.dawn',              // server to the room: { names }: every street is awake
};

/** Room state, readable by every browser in the room. */
export const STATE = {
  streets: 'terrain.streets',              // names of the streets that are awake, in the order in which they woke
  dawn: 'terrain.dawn',                    // server time of the finale, or absent
};
