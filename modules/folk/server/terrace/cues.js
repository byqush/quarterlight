// What the people on the terrace need from a server: the moment at which one of them jumps, so that whoever has just arrived sees it and everybody else sees the same,
// and whether real players need the room at the railing. Where anybody stands and what they do is worked out by the browsers (client/terrace/plays.js).
import { CUE, FULL, LOOKS } from '../../shared/defs/life.js';

export const GAP = 45000;                     // ms between two jumps: until then the next one is up the stairs and at the railing
const SOON = 400;                             // ms: so that the word is with every browser before it begins
const OFTEN = 78000;                          // somebody who stays on the terrace sees one about this often
const UNASKED = 150000;                       // the same while nobody has jumped yet: after a restart the pages are still there and do not say again that they have arrived
const LOOK_MS = 2000, HERE = 30, CLOSE = 24;  // how often the terrace is looked at, and metres from the mark: to be there at all, and to take up room at the railing
export const CROWD = [[4, 2], [8, 5]];        // players from whom on it is full, and down to which it is free again: first those who show and sit, then the two who lean

/** When the next one jumps: at once, if the last jump is long enough ago. */
export const nextJump = (last, now) => ({ n: (last?.n ?? -1) + 1, at: Math.max(now + SOON, (last?.at ?? 0) + GAP), from: last?.at ?? 0 });

/** The two degrees again, after somebody has counted: more than 0 since when it is full, less than 0 since when it is free. The same array when nothing has changed. */
export function crowd(old, players, now) {
  const next = CROWD.map(([full, free], i) => (old[i] > 0 ? (players <= free ? -now : old[i]) : players >= full ? now : old[i]));
  return next.some((v, i) => v !== old[i]) ? next : old;
}

/** Is it time for the next one although nobody has asked? here: how many are on the terrace, since: from when on there has been somebody. */
export const isDue = (last, here, since, now) => here > 0 && (last ? now - last.at > OFTEN : now - since > UNASKED);

export function createCues(folk) {
  const { k } = folk;
  const near = (p, m, metres) => Math.abs(p.y - m.y) < 6 && Math.hypot(p.x - m.x, p.z - m.z) < metres;

  function jump(room) {
    const last = room.state.get(CUE) ?? null, now = k.now();
    if (last && last.at > now) return;                                       // one is about to
    room.state.set(CUE, nextJump(last, now));
  }

  k.net.on(LOOKS, { schema: {}, rate: [3, 20], room: true }, ctx => {
    const { room, player } = ctx, m = folk.isCity(room) && folk.mark(room.world, 'lookout');
    if (m && player && near(player, m, HERE)) jump(room);
    return {};
  });

  /** A room of the city has opened. */
  return function watch(room) {
    const m = folk.mark(room.world, 'lookout');
    if (!m) return;
    let since = 0;
    room.every(LOOK_MS, () => {
      let here = 0, close = 0;
      for (const p of room.players.values()) { if (near(p, m, HERE)) here++; if (near(p, m, CLOSE)) close++; }
      const now = k.now(), old = room.state.get(FULL) ?? [0, 0], next = crowd(old, close, now);
      if (next !== old) room.state.set(FULL, next);
      const last = room.state.get(CUE) ?? null;
      since = here ? since || now : 0;
      if (isDue(last, here, since, now)) jump(room);
    });
  };
}
