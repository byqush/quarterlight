// Everything browser and server say to each other about worlds. Messages are called 'worlds.<verb>'; ASK holds what a browser may send.
// The server registers a handler with w.on('<verb>', opts, fn), the browser asks with w.ask('<verb>', data): both read the schema here.
import { LIMITS } from '../../../shared/constants.js';

export const MOST = {
  worlds: 60,                  // worlds one account may own
  guestWorlds: 12,             // the same for somebody who plays without a password
  invites: 20,                 // open invitations of one world
  entries: 3,                  // lines one person may leave in one guest book
  line: 140,                   // characters of such a line
  tags: 5,
  page: 60,                    // worlds in one answer of the list
  lights: 1500,                // lights in the night sky of the atlas
  picture: 60000,              // characters of a cover picture as base64
};
export const COVER = { w: 480, h: 270 };                     // pixels of every picture of a world, 16:9
export const HUB = 'overglass';

export const TABS = ['bright', 'new', 'friends', 'mine', 'liked', 'house'];
export const SORTS = ['glow', 'new', 'likes', 'visits', 'name'];
/** Words a wright can put on a world. Free tags are allowed too; these are offered. */
export const TAGS = ['adventure', 'art', 'build together', 'calm', 'club', 'fight', 'game', 'home', 'maze', 'music', 'parkour', 'puzzle', 'race', 'spooky', 'story', 'town'];

const WORLD = 'string:1..64';                                // id or slug
const ENV = 'json:0..2048?';                                 // checked again, value by value, by the kernel

export const ASK = {
  // ── core: any part may use these ──
  card: { world: WORLD },                                    // -> { card }
  like: { world: WORLD, on: 'bool' },                        // -> { likes, liked }
  book: { world: WORLD, before: 'int:0..9007199254740991?' }, // -> { entries: [{ id, userId, name, color, text, at, mine }], more, may }
  sign: { world: WORLD, text: `string:1..${MOST.line}` },    // -> { entry }
  unsign: { world: WORLD, entry: 'id' },                     // -> {}   the writer or the owner of the world

  // ── W07.1, the wish ──
  templates: {},                                             // -> { templates: [{ id, title, blurb, env, rules, size }], left, wait }   wait: why this person cannot make one now, or null
  create: { name: `string:1..${LIMITS.worldName}`, template: 'id', seed: 'int:0..4294967295', blurb: `string:0..${LIMITS.blurb}?`, env: ENV, tags: { opt: { list: 'string:1..24', max: MOST.tags } } },   // -> { card, party }   party: I lead one, and it will come along

  unseen: { later: 'id?' },                                  // -> { world: { id, name, created, party } or null }   a world I made and never entered, once it is built; later: I know about this one, say no more

  // ── W07.2, keeping a world ──
  keep: { world: WORLD },                                    // -> { card, world, members, here, invites, states, days, stays, wait }   see server/keep.js
  role: { world: WORLD, who: 'string:1..64', role: ['owner', 'editor', 'visitor', 'banned'] },          // who = user id or name -> { members }
  home: { world: WORLD, who: { list: 'id', max: 100 } },     // sends people to the city who are in my world and could not come in by themselves any more -> { here }
  spawn: { world: WORLD },                                   // people arrive where I stand now -> { spawn }
  invite: { world: WORLD, role: ['editor', 'visitor'], days: 'int:1..30' },                             // -> { invites }
  uninvite: { world: WORLD, code: 'string:4..16' },          // -> { invites }
  redeem: { code: 'string:4..16' },                          // -> { card } and the server moves you there
  call: { world: WORLD, userId: 'id' },                      // asks an online player to come -> {}; they get 'worlds.called'
  answer: { call: 'id', yes: 'bool' },                       // -> {}; yes moves you there, and the one who asked follows, see 'worlds.follow'
  along: { go: 'bool' },                                     // the answer to 'worlds.follow': at once, or not at all -> {}
  ask: { world: WORLD },                                     // a visitor would like to build here -> {}; the owner, who is there too, gets 'worlds.asked'
  grant: { ask: 'id', yes: 'bool' },                         // the owner's answer -> {}; yes makes a builder
  save: { world: WORLD, label: 'string:1..60' },             // -> { states }
  restore: { world: WORLD, state: 'id' },                    // -> { states }
  remove: { world: WORLD, name: `string:1..${LIMITS.worldName}` },   // the name typed again -> {}

  away: { seen: 'int?' },                                                  // -> { news: { text, world: { id, name }, open: 'book' | 'page' | 'go', at } or null }   seen: the news with this `at` has been on the screen, say it no more. See server/away.js

  // ── W07.3, the atlas ──
  list: { tab: TABS, search: 'string:0..60?', tag: 'string:1..24?', sort: { opt: SORTS }, offset: 'int:0..100000?', limit: `int:1..${MOST.page}?` },   // -> { cards, total }
  sky: {},                                                   // -> { lights: [light], at }   small records, see server/atlas.js

  // ── W07.4, the coin ──
  door: { world: WORLD },                                    // sends me in front of the door of this world in the ring of the city -> { at: [x, y, z] }
  ignite: { world: WORLD },                                  // -> { card, again, house }   again: it was lit before, no coin taken; house: the house lent the coin
  see: { world: WORLD, go: 'bool' },                         // I stand where somebody else dropped the coin: to the city with them, or not -> {}
  arrive: { world: WORLD, move: 'bool' },                    // -> { far }   metres between the arrival point and what was built, 0 when they are close; move: from now on people arrive there

  // ── W07.5, the showcase worlds: one verb for all of them, the set decides what it means ──
  stage: { act: 'string:1..24', data: 'json:0..2048?' },
};

/** What the server says without being asked, always with 'worlds.' in front. */
export const TELL = {
  called: 'worlds.called',      // { call, from: { id, name, color }, card }                  W07.2
  follow: 'worlds.follow',      // { title, at } the people I asked are there, and I go there too at this server time, or { off: true }                       W07.2
  asked: 'worlds.asked',        // { ask, until, from: { id, name, color, initials }, world: name } or { ask, off: true }     W07.2
  welcomed: 'worlds.welcomed',  // { card, by: name, here }  you are a builder now; here: you stand in that world                W07.2
  ignited: 'worlds.ignited',    // { card, by: { id, name }, at }  to everybody in Overglass   W07.4
  lit: 'worlds.lit',            // { card, by, along }             to everybody in that world, along: the party of the owner, who go to the city with them  W07.4
  ride: 'worlds.ride',          // { card, by }                    to those of the party who are still there: the owner stands in the city now           W07.4
  stage: 'worlds.stage',        // { act, data }                                               W07.5
};
