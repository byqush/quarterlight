// Names that travel or are saved: props, items, marks, messages with their schemas, keys of the room state. Frozen: ask the lead.
export const SLUG = 'tuppenny';
export const CITY = 'overglass';
export const TICKET = 'arcade:ticket';                // the item tickets are; a stack in the bag
export const boardOf = game => `arcade:${game}`;      // the board of a game in kernel scores: the best run ever of every player
export const DOUBLES = ['lamps', 'watch'];            // the games for two; they stand in the wide cabinet

/** Props. Worlds are saved with these names, so they never change. More decorations of the hall may be added in defs/hall.js. */
export const PROP = {
  cabinet: 'arcade:cabinet',                          // data { game }, for one, 0.95 m wide
  double: 'arcade:double',                            // data { game }, for one or two, 1.6 m wide
  counter: 'arcade:counter',                          // the prize counter
  table: 'arcade:table',                              // data { game } or '' for all: a lit wall board with the best lines
  broken: 'arcade:broken',                            // the cabinet that is out of order
  part: 'arcade:part',                                // data { part }: one of its missing parts, somewhere in the hall
  exit: 'arcade:exit',                                // the way back: it ends on the pavement in front of the Tuppenny, not on the arrival pad
};

/** Marks of the hall, set by server/hall/world.js. */
export const MARK = { cabinet: 'arcade-cabinet', counter: 'arcade-counter', wall: 'arcade-wall', broken: 'arcade-broken', part: 'arcade-part', exit: 'arcade-exit' };

/** Everything is answered; errors are sentences. Shapes of answers and of the messages of the server: docs/squads/L16.md. */
export const MSG = {
  play: 'arcade.play',                                // { id } E at a cabinet: start, join the friend who stands there, or put a coin on the glass
  keys: 'arcade.keys',                                // { id, run, upto, keys: [[frame, keys]] } what I pressed since the last message, at least four times a second
  start: 'arcade.start',                              // { id, run } the first press after the rules: answers { run, seed, startAt }, and from then on the clock runs
  leave: 'arcade.leave',                              // { id } get up, or take the coin off the glass
  join: 'arcade.join', decline: 'arcade.decline',     // { id } the answer to arcade.ring: step in, from wherever one stands, or "Not now"
  watch: 'arcade.watch',                              // { id, run? } the tape of the run that is on, for somebody who comes later. run: my own; when it is over, was says what the house wrote down
  tables: 'arcade.tables',                            // { game } the tables of one game
  // from the server
  ring: 'arcade.ring',                                // to the party and whoever is near: { key: prop id, game, by, seconds } somebody begins at a machine for two; { key, off: true, taken? } too late; taken: the sentence when somebody else was quicker
  begin: 'arcade.begin',                              // to both players: a run for two starts, the same shape as the answer of play
  live: 'arcade.live',                                // to everybody near: { id, run, upto, keys: [[side, frame, keys]] }
  result: 'arcade.result',                            // to whoever has played
  next: 'arcade.next',                                // to whoever waited: { id, game, until } the machine is yours until then
  record: 'arcade.record',                            // to the room: { id, game, name, initials, color, score, before }
};

export const SCHEMA = {
  play: { id: 'id' },
  keys: { id: 'id', run: 'int:1..999999999', upto: 'int:0..200000', keys: { list: { list: 'int:0..200000', min: 2, max: 2 }, max: 120 } },
  start: { id: 'id', run: 'int:1..999999999' },
  join: { id: 'id' },
  decline: { id: 'id' },
  leave: { id: 'id' },
  watch: { id: 'id', run: 'int:1..999999999?' },
  tables: { game: 'string:1..16' },
};

/** Room state, seen by everybody in the room and there for late arrivals. */
export const STATE = {
  cabinet: id => `arcade.cab.${id}`,                  // what goes on at one machine, gone while nobody is there. Shape: docs/squads/L16.md
  tops: 'arcade.tops',                                // { <game>: { initials, score, ida } } the top line of every game
  broken: 'arcade.broken',                            // { by, until } while the broken cabinet runs in this room
};
