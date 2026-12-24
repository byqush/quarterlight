// What the great sign says to a whole room: the name of whoever has just arrived, or something another module wants everybody to read.
// Whoever arrives sees the own name at once on the own screen; the others get at most one arrival every eight seconds, the latest one.
import { STATE } from '../../shared/ids.js';
import { cut, readable } from './news.js';

const EVERY = 8000;                      // ms between two arrivals on the sign of a room
const SHOWN = 8000;                      // ms an arrival stays
const AGAIN = 10 * 60000;                // ms before the same person is announced once more: a broken line is no arrival
const SAY = { least: 3000, usual: 12000, most: 60000 };
const TEXT = 40, SUB = 40;               // letters

export function createSign(k, cityRooms) {
  let speech = null;                     // { text, sub, until }: something said to every city, it goes before arrivals
  const seen = new Map();                // user id -> when the arrival was announced
  const dataOf = room => (room.data.hubSign ??= { next: 0, waiting: null });

  function put(room, value) {
    room.state.set(STATE.sign, value);
    room.after(Math.max(50, value.until - k.now()), () => { if (room.state.get(STATE.sign)?.until === value.until) room.state.set(STATE.sign, null); });
  }

  /** Says something to everybody in the city. -> false when there is nothing to show. */
  function say({ text, sub = '', ms = SAY.usual } = {}) {
    const said = readable(k, text), small = sub ? readable(k, sub) : '';
    if (!said || small === null) return false;
    const time = Number.isFinite(ms) ? Math.min(SAY.most, Math.max(SAY.least, ms)) : SAY.usual;
    speech = { text: cut(said, TEXT), sub: cut(small, SUB), until: k.now() + time };
    for (const room of cityRooms()) put(room, speech);
    return true;
  }

  function show(room) {
    const d = dataOf(room), now = k.now();
    if (!d.waiting) return;
    const free = Math.max(d.next, speech?.until ?? 0);
    if (now < free) { if (!d.timer) d.timer = room.after(free - now + 20, () => { d.timer = null; show(room); }); return; }
    const { id, sub } = d.waiting, name = room.players.has(id) ? readable(k, k.users.get(id)?.name, { strict: true }) : null;
    d.waiting = null;
    if (!name) return;
    d.next = now + EVERY;
    put(room, { text: cut(name, TEXT), sub, until: now + SHOWN });
  }

  return {
    say,
    arrived(room, userId, first) {
      const now = k.now();
      if (!first && now - (seen.get(userId) ?? -Infinity) < AGAIN) return;
      if (seen.size > 500) for (const [id, at] of seen) if (now - at > AGAIN) seen.delete(id);
      seen.set(userId, now);
      dataOf(room).waiting = { id: userId, sub: first ? 'WELCOME' : 'WELCOME BACK' };
      show(room);
    },
    /** A copy of the city that opens while something is being said. */
    open(room) { if (speech && speech.until > k.now()) put(room, speech); },
  };
}
