// Names that travel or are saved: entity, props, marks, messages with their schemas, room state, numbers of a race. Owner: L14, frozen.

export const SLUG = 'chutes';
export const CART = 'race:cart';             // the only entity type. Its owner is whoever drives it; owner null: free to take

/** Props. Worlds are saved with these names, so they never change. */
export const PROP = {
  board: 'race:board',                       // the sign that starts a race, data { track }. W14.4
  records: 'race:records',                   // table of the best times, data { track }. W14.4
  bay: 'race:bay',                           // the turntable in the garage where a cart gets its looks. W14.3
  display: 'race:display',                   // the cart on the plinth in Overglass. W14.3
  stand: 'race:stand',                       // a cart stand for any world: always one cart ready. W14.5
  start: 'race:start', gate: 'race:gate',    // start arch with laps, numbered checkpoint. W14.5
  straight: 'race:straight', bend: 'race:bend', ramp: 'race:ramp', loop: 'race:loop', jump: 'race:jump', boost: 'race:boost',      // pieces of road. W14.5
};

/** C > S asks and is always answered, errors are sentences. S > C tells. */
export const MSG = {
  // carts, W14.1
  sit: 'race.sit',                           // C > S { id } take this free cart
  leave: 'race.leave',                       // C > S {} get out. In a race that is giving up
  back: 'race.back',                         // C > S {} put me back on the road: the last gate in a race, else the nearest road or the ground
  horn: 'race.horn',                         // C > S {}; S > C { user } to the others in the room
  seat: 'race.seat',                         // S > C { id, at: Pose, hold } you sit in this cart, now, here. hold: server time until which it stands still, 0 = drive. { id: null, why } you no longer do
  // looks, W14.3
  look: 'race.look',                         // C > S { look } save my look > { look, owned }
  garage: 'race.garage',                     // C > S {} > { look, owned: [partId] }
  buy: 'race.buy',                           // C > S { part } > { owned }
  // races, W14.4
  open: 'race.open',                         // C > S { track } start a race here, or join the one that is waiting > { race }
  join: 'race.join',                         // C > S { race } the answer to an invitation, also from another world > { race }
  ready: 'race.ready',                       // C > S {} I need no more time
  alone: 'race.alone',                       // C > S { on } on: no drivers of the house on my grid, from now on > { on }
  quit: 'race.quit',                         // C > S { race? } with race: no to this one invitation, and nothing else. Without: out of the waiting race or the running one, or no to everybody who has asked
  board: 'race.times',                       // C > S { track } > { title, medals, won: [medal], mine, old, top }, old: my best on the road as it lay before, ms or 0
  ask: 'race.ask',                           // S > C { race, track, title, by, name, until, begun? } somebody near or in the party starts a race. until 0: taken back, begun: because it has started without them
  run: 'race.run',                           // S > C my own run, see RUN below, or { race: null, why, track }: why 'quit' | 'time' | 'gone' (offline, or the page is a new one) | 'road' (somebody changed it, a notice says so) | 'odd' (no cart can drive like that, see server/control/limits.js) | 'late' | ''
  order: 'race.order',                       // S > C { race, list: [[userId, metres]] } twice a second, best first
  done: 'race.done',                         // S > C my result, see RESULT below
  ghost: 'race.ghost',                       // S > C { track, step, path } my own best run
  found: 'race.found',                       // S > C { text } I have taken a way for the first time that no help page knows
  // the stranded racer, W14.2
  help: 'race.help',                         // C > S {} > {}
  helped: 'race.helped',                     // S > C { user } this racer got her going again; everybody in the race hears it
};

export const SCHEMA = {
  sit: { id: 'id' }, none: {}, open: { track: 'id' }, join: { race: 'id' }, alone: { on: 'bool' }, quit: { race: 'id?' }, board: { track: 'id' }, buy: { part: 'id' },
  look: { look: { body: 'id', paint: 'color', trim: 'color', glow: 'color', trail: 'id', horn: 'id', number: 'int:0..99' } },
};

/**
 * RUN: { race, track, startAt, lap (1..), laps, gate (last one passed, counted on `branch`), branch ('' = main road), gates, splits: [ms], lapAt (ms at which this lap began), best (ms of my best run or 0),
 *        against: [ms] (when it passed the same gates, 0: it did not), helped, falls }
 * RESULT: { race, track, ms, place, count, best (true: my best ever), before (ms or 0), rank, medal ('gold'|'silver'|'bronze'|''), splits, helped, coins, lost (where most was lost, see lostIn in places.js, or null),
 *           old (first time on a road that was laid anew: my best on the old one, or 0), beat: [id] (drivers of the house I came in ahead of for the first time, see defs/drivers.js), left (how many of them are still to be beaten after that), kept (id of the driver of the house who has waited for me in my very first race and is only therefore behind me, or ''), chute (true: they came down the service chute) }
 *         place and count are those of everybody on the road, drivers of the house included. 'race:finish' on the bus says the same as soon as another person was in the race, and 1 of 1 for whoever drove without one.
 *
 * Room state, seen by everybody in the room and there for late arrivals:
 * 'race.r.<race id>': { id, track, title, laps, phase: 'open' | 'count' | 'run' | 'done', by, openUntil, goAt, endsAt, alone, racers: [{ id, name, color, ready, ms, place, out, house? }] }, null when it is over.
 *                       house: true = a driver of the house, whose id begins with 'house:'. alone: whoever started it wants none.
 * 'race.top.<track id>': [{ rank, name, initials, ms }], the five best.
 */
export const STATE = { race: id => `race.r.${id}`, top: track => `race.top.${track}`, isRace: key => key.startsWith('race.r.') };

export const RULES = {
  most: 8,                                   // racers in one race
  full: 4,                                   // carts on the grid of a house track up to which drivers of the house fill it, 0: nobody comes
  open: 20000,                               // ms others have to join; ends early when everybody is ready
  alone: 1500,                               // the same when there is nobody to ask
  count: 3000,                               // 3, 2, 1
  after: 45000,                              // ms the others have once the first is through
  longest: 8 * 60000,
  lost: 12000,                               // ms a broken line is waited for
  near: 60,                                  // metres around the start in which people are asked
};

/** Board of the kernel's scores for a house track. */
export const boardOf = track => `race:${track}`;
