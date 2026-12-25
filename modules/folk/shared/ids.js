// Names that travel or are saved: props, items, messages with their schemas, keys of the room state. Frozen: ask the lead.

export const CITY = 'overglass';
export const HOUSE = 'folk';                  // written into `by` of every prop we put into the city, so nobody takes it for a free door or a thing of a player

/** Props. Worlds are saved with these names, so they never change. */
export const PROP = {
  meter: 'folk:meter',                        // the grey hood and coin meter over a dimmed marquee (W19.5)
  bell: 'folk:bell',                          // "Ring for service" on the counter of the Amalgam office: calls the Collectors (W19.5)
  tray: 'folk:tray',                          // the letters of Sterling Grist beside that bell (L19)
  bench: 'folk:bench',                        // the tray of small machines beside the mechanic (W19.3)
  crack: 'folk:crack',                        // a crack in the pavement before the flower seller, and what Ida stuck over it (L19)
  grain: 'folk:grain',                        // the grain box beside the pigeon keeper (W19.4)
  pigeons: 'folk:pigeons', cat: 'folk:cat', moths: 'folk:moths', passers: 'folk:passers',        // for builders: put life into your own world (W19.4)
};

/** Items. The six companions are listed in defs/pets.js, their ids are `folk:pet-<kind>` and their slot is PET_SLOT. */
export const BOLT = 'folk:bolt';              // a brass bolt from a meter: taken in raids, spent at the mechanic
export const PET_SLOT = 'pet';                // whatever is equipped here follows its owner; players.get(id).equipped.pet = { item, stack, meta: { name } }

/** Client to server unless it says otherwise. Every one is answered, errors are sentences. */
export const MSG = {
  talk: 'folk.talk',                          // { who } start a conversation -> SCENE
  choose: 'folk.choose',                      // { who, pick } -> SCENE, or { end: true }
  bye: 'folk.bye',                            // { who } -> {}
  bubble: 'folk.bubble',                      // server to people near by: { id, text, ms } somebody of the city says something aloud
  model: 'folk.model',                        // admin: { on?, name? } -> { on, name, models: [string], error }. The local language model, off until an admin says so

  favours: 'folk.favours',                    // {} -> LIST; the server also pushes it after every change
  offer: 'folk.favour.offer',                 // {} whoever stands about is asked for something -> { favour: CARD or null }
  take: 'folk.favour.take',                   // { id } -> LIST
  drop: 'folk.favour.drop',                   // { id } -> LIST
  done: 'folk.favour.done',                   // server to player: { id, who, title, thanks, coins, next: CARD or null }

  adopt: 'folk.pet.adopt',                    // { kind, pay: 'gift' | 'bolts' | 'coins' } -> { stack }
  name: 'folk.pet.name',                      // { stack, name } -> { name }
  call: 'folk.pet.call',                      // { stack } it follows you, '' sends it home -> {}
  stroke: 'folk.pet.stroke',                  // { user } -> {}
  stroked: 'folk.pet.stroked',                // server to people near by: { user, by, at }
  find: 'folk.pet.find',                      // { id } take the lost thing a companion points at -> { item, title, note }
  scent: 'folk.pet.scent',                    // server to player: { id, x, y, z, until } or { id: null }

  bolt: 'folk.raid.bolt',                     // { meter, at } a press while the needle runs; at = server time of the press -> { hit, left }
  bag: 'folk.raid.bag',                       // { no } pull the cord of a coin bag -> { ok, seen }
  raid: 'folk.raid',                          // server to the room: { what: 'bolt'|'meter'|'bag'|'seen'|'again', ... } things to see and hear, not the state
};

const PICK = 'string:1..80';
export const SCHEMA = {
  talk: { who: 'id' },
  choose: { who: 'id', pick: PICK },
  bye: { who: 'id' },
  model: { on: 'bool?', name: 'string:0..60?' },
  favours: {}, offer: {},
  take: { id: 'id' }, drop: { id: 'id' },
  adopt: { kind: 'string:1..20', pay: ['gift', 'bolts', 'coins'] },
  name: { stack: 'id', name: 'string:1..16' },
  call: { stack: 'string:0..64' },
  stroke: { user: 'id' },
  find: { id: 'id' },
  bolt: { meter: 'id', at: 'num:0..100000000000000' },
  bag: { no: 'int:1..99' },
};

/** Room state: seen by everybody in the room, and there for whoever comes later. */
export const STATE = {
  person: id => `folk.p.${id}`,               // the LEG of a townsperson, see walk.js. For people added by other squads it also has who: { name, trade, recipe }
  collector: no => `folk.c.${no}`,            // the LEG of a Collector, with bag: true while he carries one and busy: true while he bolts
  raid: 'folk.raid',                          // null, or { id, phase: 'warn'|'on'|'won'|'gone', at, until, meters: { <prop id>: { door, left, of } }, helpers }
};
export const PERSON_KEY = 'folk.p.', COLLECTOR_KEY = 'folk.c.';

// SCENE  = { who, text, mood: 'plain'|'glad'|'grave'|'sly', friend: 0..100, options: [{ id, label, kind: 'say'|'favour'|'gift'|'bye' }], from: 'book'|'model' }
// CARD   = { id, who, title, ask, hint, goal, coins, later }      coins: what it pays today; later: nothing any more, only friendship, and coins again after midnight
// LIST   = { open: [CARD + { n, to: [person id], where: WHERE or null }], today: number done today, most: how many are paid a day, dry: the pay of the day is reached }
// WHERE  = { mark?, prop?, world? } or { person } : what the browser turns into a goal mark in the city

/** Friendship, 0 to 100. The names are shown, never the numbers. */
export const FRIEND = [[0, 'You have just met'], [10, 'Knows your name'], [35, 'Friend'], [70, 'Close friend']];
export const CLOSE = 70;
export const friendWord = points => FRIEND.findLast(([least]) => points >= least)[1];

export const TALK_REACH = 5;                  // metres from which one may speak to somebody; the browser offers it from 3
