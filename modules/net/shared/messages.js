// Every message a browser may send to this module: what it carries, how often, and who may send it.
// Server files register them with s.on(name, fn), browser files send them with app.net.request(name, data).
// What the server answers and what it sends on its own is listed in docs/squads/L08.md. The kernel message 'resume' lives in server/kernel/rooms-line.js.

export const MESSAGES = {
  // ── copies of a world, and watching (W08.4) ───────────────────────────
  'net.copies': { schema: {}, rate: [10, 10], room: true },                    // which copies of this world are open, and who of mine is in them
  'net.watch': { schema: { id: 'id' }, rate: [20, 10], room: true },           // my eyes are with this person from now on; again with somebody else to change
  'net.unwatch': { schema: {}, rate: [20, 10] },
  'net.watchable': { schema: { on: 'bool' }, rate: [10, 10] },                 // may others watch me; true unless switched off

  // ── how the server is doing (W08.5) ───────────────────────────────────
  'net.health': { schema: {}, rate: [6, 5] },
};

export const TIME = {
  hold: 30000,               // a lost player keeps the place this long: HOLD_MS of server/kernel/rooms-line.js, a test compares the two
  reserve: 20000,            // a place kept free for somebody of a group who is on the way
};

export const MOST = {
  group: 32,                 // people moved together by one call of gather()
  watchers: 30,              // people whose eyes may be with one person
};

/** Public fields of a player (players.get(id).extra) that this module sets. */
export const EXTRA = {
  lost: 'lost',              // server time in ms until which the place is kept, only while the line is broken
  watched: 'watched',        // how many people are watching, absent for none
};

/** Instances anybody may walk into. Copy 1 is 'main', copy 2 is 'main-2'. Every other name is a private round. */
const OPEN = /^main(?:-(\d+))?$/;
export const copyNumber = instance => { const m = OPEN.exec(instance); return m ? Number(m[1] ?? 1) : null; };

/** How good a line is, from the usual round trip, its scatter and the share of late updates. One rule for the sign and the panel. */
export function gradeOf({ online, ping, jitter, late }) {
  if (!online) return 'gone';
  if (ping > 350 || jitter > 150 || late > 0.25) return 'poor';
  if (ping > 140 || jitter > 50 || late > 0.08) return 'fair';
  return 'good';
}
