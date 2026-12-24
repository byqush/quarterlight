// The two big ones: what both sides know about them. Owner: W15.5. Ids are frozen; r and h are the part one can hit.
//
// State of the entity ENT.boss: { b: bout id, kind, hp, max, phase: 1..3, act: { n, at, until, ... } }. The browser draws everything from `act` and server time.
//   both    enter, idle, turn (it changes its ways), open (lies open: now), reel (a blow was turned back: open for a moment), fall
//   magnet  gather, throw, pull { r }, drop { x, z }, charge { x, z }, flip
//   press   line, cross, rings, walls, call
export const BOSSES = {
  magnet: { id: 'magnet', title: 'THE MAGNET', name: 'The Magnet', sub: 'It picks things up. Then it lets go.', r: 1.8, h: 4.2, hp: 700, each: 620, worth: 25 },      // each: health on top for every further person
  press: { id: 'press', title: 'THE PRESS', name: 'The Press', sub: 'Everything fits, says Amalgam.', r: 2.6, h: 7, hp: 1300, each: 850, worth: 25 },
};
export const BOSS_IDS = Object.keys(BOSSES);

/** Parts of its health at which it changes its ways. */
export const TURNS = [2 / 3, 1 / 3];
/** What is left of a blow while it is closed. A blow against the armour rings and is shown in blue, like one against a shield. */
export const ARMOUR = 0.35;
export const ENTER = 2600;                 // ms from the sign on the floor until it stands there
export const TURN = 1700;                  // ms of changing its ways, nothing hurts it meanwhile
export const FALL = 3200;                  // ms it takes to come apart
export const HOVER = 1.3;                  // metres of air under the Magnet
export const PULL = { r: 14, sign: 900, ms: 2300, speed: 3.1 };           // the reach of its pull, how long it is announced and lasts, m/s with which it draws
export const isOpen = act => act?.n === 'open' || act?.n === 'reel';

/** 83400 -> '1:23.4' */
export function clock(ms) {
  const tenths = Math.round(ms / 100), s = Math.floor(tenths / 10);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}.${tenths % 10}`;
}

/** The kit of the builders: reach and limits, the same in the words on the screen and in the rules of the server. */
export const KIT_LIMIT = { reach: 14, machines: 24, posts: 6, bosses: 1, empty: 15000 };       // metres from the edge of the light; machines, posts and bosses at work in one room; ms without anybody until everything packs up
/** Room state of one part of the kit: KIT_STATE + prop id. { s: what it is up to, n }, see server/kit.js. */
export const KIT_STATE = 'arena.k.';
