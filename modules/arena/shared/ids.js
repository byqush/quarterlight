// Names that travel or are saved: props, marks, messages with their schemas, public fields, boards, times. Frozen: ask the lead.
import { ARM_IDS, MELEE_IDS, SHIELD_IDS, SHOT_IDS } from './arms.js';

export const SLUG = 'breakers';
export const TEMPLATE = 'arena:breakers';
export const TRACK = 'music:arena';

/** Things. Worlds of players are saved with the names of the kit (post, spawner, bell, rack, dummy), so they never change. */
export const PROP = {
  sign: 'arena:sign',                      // W15.1: the painted board at the door in the city and at the gate of the yard
  rack: 'arena:rack', dummy: 'arena:dummy',                               // W15.2: arms to choose from, something to hit
  lever: 'arena:lever', plate: 'arena:plate',                             // W15.3: the lift down into the Pit, the plate on which one walks out with the take
  corner: 'arena:corner', lamp: 'arena:lamp',                             // W15.4: where one signs up for the Ring or the Lot, the lamp to hold
  post: 'arena:post', spawner: 'arena:spawner', bell: 'arena:bell',       // W15.5: the kit for builders, and the bell that calls a boss
};
export const ENT = { foe: 'arena:foe', boss: 'arena:boss' };

/** Marks of the Breakers. All of them are set in server/world/*, each by the owner of that place. */
export const MARK = {
  pit: 'arena-pit',                        // centre of the floor of the Pit
  pitIn: 'arena-pit-in',                   // where people land in it, x8
  pitOut: 'arena-pit-out',                 // where they come back up, on the gallery
  pitDoor: 'arena-pit-door',               // the four shutters the machines come out of, data { yaw } looks into the Pit
  lever: 'arena-pit-lever', plate: 'arena-pit-plate',
  ring: 'arena-ring', ringSpot: 'arena-ring-spot', ringOut: 'arena-ring-out', ringCorner: 'arena-ring-corner',          // spot x2, one per side, data { yaw }
  lot: 'arena-lot', lotSpot: 'arena-lot-spot', lotOut: 'arena-lot-out', lotCorner: 'arena-lot-corner', lotLamp: 'arena-lot-lamp',   // spot x8, data { yaw, side }; lamp x3
  bell: 'arena-press-bell',
};

/** Public fields of a player (players.get(id).extra), null while no fight is on. `hp` is also read by the party frames. */
export const EXTRA = {
  hp: 'hp',                                // 0..100
  shield: 'arena.sh',                      // 0..100, coins of the crowd and what one finds
  bout: 'arena.b',                         // id of the bout
  side: 'arena.side',                      // 'crew' together against the machines, 'ember' and 'teal' in teams, one's own user id when it is each for himself
  state: 'arena.st',                       // 'up' | 'down'
  until: 'arena.t',                        // while down: server time at which the light goes out
  lift: 'arena.lift',                      // while somebody helps: { by, from, to }
  arm: 'arena.arm',                        // the arm in the hand, an id of shared/arms.js
  guard: 'arena.g',                        // the shield that is held up, or null
};
export const SIDE = { crew: 'crew', foe: 'foe', ember: 'ember', teal: 'teal' };

/** Client to server. Every one is answered; refusals are sentences. */
export const MSG = {
  act: 'arena.act',                        // one use of the arm in the hand -> { hits: [[id, dealt, res]] } W15.2
  guard: 'arena.guard',                    // shield up or down -> {} W15.2
  arm: 'arena.arm',                        // take an arm into the hand -> {} W15.2
  arms: 'arena.arms',                      // choose the three arms one carries -> { arms } W15.2
  lift: 'arena.lift',                      // begin or stop helping somebody up -> {} W15.1
  drop: 'arena.drop',                      // lying down: do not wait any longer -> {} W15.1
  cheer: 'arena.cheer',                    // a coin of the crowd into somebody's shield -> { shield, left } W15.1
  pit: 'arena.pit',                        // W15.3, see server/pit.js
  ring: 'arena.ring',                      // W15.4, see server/rings.js
  boss: 'arena.boss',                      // W15.5, see server/bosses.js
};
/** Server to client. */
export const TELL = {
  bout: 'arena.bout',                      // to one: { id, kind, side } you are in a fight now; id null: no longer
  hurt: 'arena.hurt',                      // near: { to, by, n, hp, sh, res, kind, at: [x, y, z], from: [x, y, z] } to and by are user ids or entity ids. res: see RES
  acted: 'arena.acted',                    // near, except to who did it: { by, arm, how, dir }
  sign: 'arena.sign', unsign: 'arena.unsign',      // near: a blow is coming, see shared/shapes.js; { id } it is not coming after all
  shot: 'arena.shot', burst: 'arena.burst',        // near: something flies, see shared/shapes.js; { id, at, hit, by } it has arrived
  ask: 'arena.ask',                        // to one: { key, by, seconds } somebody goes down into the Pit, come along? { key, off: true } too late
  out: 'arena.out',                        // to one: { by, name, kind, word, bout } what ended it for you
  pit: 'arena.pit.tell', ring: 'arena.ring.tell', boss: 'arena.boss.tell',
};
/** What became of a blow. */
export const RES = { hit: 'hit', block: 'block', parry: 'parry', down: 'down', broken: 'broken', safe: 'safe', miss: 'miss' };

export const SCHEMA = {
  act: { arm: ARM_IDS, how: ['light', 'heavy'], dir: 'vec3', seen: 'int:0..1000', hits: { list: 'id', max: 8 } },   // seen: how many ms ago the others were where they are drawn
  guard: { on: 'bool' },
  arm: { arm: ARM_IDS },
  arms: { melee: MELEE_IDS, shot: SHOT_IDS, shield: SHIELD_IDS },
  lift: { id: 'id', on: 'bool' },
  drop: {},
  cheer: { id: 'id' },
  pit: { do: ['down', 'out', 'skip', 'along', 'no', 'read', 'look'], from: 'int:1..10?' },  // down: go in, or come back in; out: walk out with the take; skip: the pause is long enough; along, no: the answer to arena.ask; read, look: a panel is open, or closed
  ring: { do: ['sign', 'leave', 'ready', 'again', 'machine', 'terms'], place: ['ring', 'lot'], stake: 'int:0..50?', mode: { opt: ['teams', 'lamp'] } },
  boss: { do: ['ring'], boss: ['magnet', 'press'], prop: 'id' },
};

/** Room state, there for late arrivals. Their shapes are described at the top of the server file of the owner. */
export const STATE = { pit: 'arena.pit', ring: 'arena.ring', lot: 'arena.lot', boss: 'arena.boss' };

/** Boards of k.scores, defined in server/index.js. wave: the highest wave somebody has stood through; its row is the proof for the journeys. */
export const BOARD = { wave: 'arena:wave', duel: 'arena:duel', press: 'arena:press' };

export const FULL = 100;                   // health of everybody
export const TIME = {
  grace: 110,                              // ms after a blow lands until the server looks who is still standing there: the way of a report
  down: 20000,                             // ms somebody lies there and can be lifted
  alone: 1600,                             // the same when nobody is left who could
  lift: 2200,                              // ms of holding on to lift somebody
  safe: 1800,                              // ms nobody can hurt you after arriving or getting up
  mendAfter: 6000,                         // ms without a blow until one mends
};
export const LIFTED = 50;                  // health after being lifted
export const MEND = 9;                     // health per second then
export const LIFT_REACH = 2.4;             // metres
export const NEAR = 70;                    // metres within which blows are told
export const CHEER = { price: 5, shield: 20, per: 3 };       // coins, shield, how often one watcher may do it per fight
