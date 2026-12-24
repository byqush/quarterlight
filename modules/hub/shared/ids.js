// Names both sides and all five parts of the module agree on. Frozen: ask the lead. Whatever only one part needs stays in that part.

export const SLUG = { city: 'overglass', below: 'underglass' };

/** Things of this module. What they look like and what their data means stands in shared/defs/. */
export const PROP = {
  sign: 'hub:sign',               // W12.2  a name on a house: board, enamel or neon, all of them in one draw call
  ownDoor: 'hub:own-door',        // W12.2  the door that shows every visitor their own world
  greatSign: 'hub:sign-board',    // W12.3  the board between the two towers
  screen: 'hub:screen',           // W12.3  a screen on a facade that shows what really happened
  tape: 'hub:tape',               // W12.3  the paper tape across a street
  door: 'hub:door',               // W12.4  a front door with frame, handle, step and fanlight
  goods: 'hub:goods',             // W12.4  what lies in a shop window
  hatch: 'hub:hatch',             // W12.5  the way into Underglass
  lever: 'hub:lever',             // W12.5  the lever that lets the coins run
  gear: 'hub:gear', piston: 'hub:piston',
  post: 'hub:fingerpost',         // doors.js puts it beside the arrival pad, client/post.js draws it and leads the way
};

/** State of the room, seen by everybody in the city. null when there is nothing. */
export const STATE = {
  news: 'hub.news',               // W12.3  [{ id, text, at }], the newest first, at most NEWS_MAX
  sign: 'hub.sign',               // W12.3  { text, sub, until } what the great sign says until that server time
  scores: 'hub.scores',           // W12.3  [{ title, rows: [[initials, score]] }] for the screens
  rush: 'hub.rush',               // W12.5  { by, ids, until } ids: who stood at the lever. The coins run through the coinway until that server time
};

/** Messages. The kind of change (loose change) is known to the server only: a browser gets a coin when it is close to it. */
export const MSG = {
  arrived: 'hub.arrived',         // W12.3  browser asks once per visit -> { first } true exactly once per person
  change: 'hub.change',           // W12.5  server tells one person { got, of, near: [{ id, x, y, z }] }
  take: 'hub.take',               // W12.5  browser asks { id } -> { got, of, coins, hint }
};

export const SCHEMA = {
  [MSG.arrived]: {},
  [MSG.take]: { id: 'int:0..63' },
};

export const NEWS_MAX = 12;
export const NEWS_LENGTH = 64;    // letters

/** Bus of the server. machine { userId, users, until }: somebody pulled the lever, users is everybody who stood there with them. change { userId, got, of }: a coin of the loose change was found. */
export const EVENT = { machine: 'hub:machine', change: 'hub:change' };
