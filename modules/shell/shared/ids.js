// Names and numbers that more than one part of the shell uses. Frozen while the workers build: ask the lead.

/** Messages. shell.company, shell.first, shell.tour and shell.tonight travel in both directions: a request from the browser, and the same answer pushed when something changed. */
export const MSG = {
  company: 'shell.company',    // {} -> COMPANY { party: { id, leader, members: [MEMBER] } | null, friends: [userId] }
  first: 'shell.first',        // { has?: [service names the browser really has] } -> TOUR { state: 'on' | 'skipped' | 'finished', done: [stepId], step: stepId | null,
                               //   steps: [stepId] that can be taken here, home: { id, name } of the newest own world or null, paid,
                               //   hush: ms for which nobody is taught anything, lit: [world ids] own worlds open to everybody, seen: stood in front of their own door,
                               //   novisit: [world ids] doors to these do not count as a visit }
  tour: 'shell.tour',          // { on } -> TOUR   skip the first steps, or take them up again
  did: 'shell.did',            // { step } -> TOUR  only for steps with by: 'client' in steps.js, 'own', and the two of TOLD
  tonight: 'shell.tonight',    // {} -> CARD, the punch card, see server/tonight.js
  card: 'shell.card',          // { did: 'shown' | 'away' | 'full' } -> CARD   it came out, it was put away for good, its last moment is on the screen
};
// MEMBER = { id, name, color, initials, avatar, online, world: { id, name } | null }   world only while it is a public one

/** What a browser says of the end of the first steps: its last sign is on the screen, and it has been quiet for a while since. */
export const TOLD = { sign: 'sign', rest: 'rest' };

export const SCHEMA = {
  company: {},
  first: { has: { opt: { list: 'id', max: 12 } } },
  tour: { on: 'bool' },
  did: { step: 'id' },
  tonight: {},
  card: { did: ['shown', 'away', 'full'] },
};

/**
 * Who sits where on the screen: slot and order of every HUD part of the platform, those of later squads included.
 * The table with the reasons is in docs/squads/L18.md. Lower orders stand further up in their slot.
 */
export const HUD = {
  world: ['top-left', -100], party: ['top-left', 10], favour: ['top-left', 20],
  perf: ['left', 100],
  chat: ['bottom-left', 0],
  line: ['top', -100], compass: ['top', -50], objective: ['top', -40], boss: ['top', 0], match: ['top', 10],
  moment: ['center', 0],
  caption: ['bottom', -30], hint: ['bottom', -20], prompt: ['bottom', 0], health: ['bottom', 20], hotbar: ['bottom', 50],
  coins: ['top-right', -100], tickets: ['top-right', -90], quarters: ['top-right', -80], tally: ['top-right', 10],
  laps: ['right', 0], card: ['right', 60],
  voice: ['bottom-right', -10], gauge: ['bottom-right', 0], gear: ['bottom-right', 10],
};

/** Marks of other modules on a way somebody has chosen: at the fingerpost, and in the journal. One way at a time, so the guide is silent and "Show me" takes them away. */
export const WAYS = ['hub.post', 'hunt.journal'];

/** Kinds of marks on the compass and in the world. Every kind has a colour AND a shape, so nobody has to tell colours apart. */
export const MARKS = {
  goal: { color: 'var(--ember)', shape: 'diamond' },
  favour: { color: 'var(--bulb)', shape: 'seal' },
  lost: { color: 'var(--sky)', shape: 'found' },
  friend: { color: 'var(--teal)', shape: 'disc' },
  party: { color: 'var(--teal)', shape: 'ring' },
  door: { color: 'var(--bulb)', shape: 'door' },
  danger: { color: 'var(--rose)', shape: 'cross' },
  place: { color: 'var(--paper)', shape: 'square' },
};
/** Kinds somebody is on their way to: they keep their name at the edge, never leave the compass, and lead along the streets. */
export const LEADS = new Set(['goal', 'favour', 'lost']);
