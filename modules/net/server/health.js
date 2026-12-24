// How the server is doing, in the few numbers a person can read. Owner: W08.5.
//
// createHealth(s) -> { now() -> HEALTH }, HEALTH = { tick: { p50, p95, max }, people, rooms, lines, uptime, memory }
// The message 'net.health' answers HEALTH and `here`, the people in the room of whoever asks who have a line. Staff also get `refused`: who was turned back lately.
import { roleAtLeast } from '../../../shared/constants.js';

const FRESH = 1000;                      // ms: the numbers are worked out once a second at most, however many panels are open
const REFUSED = 6;                       // rows that fit into the panel

export function createHealth(s) {
  const { k } = s;
  let last = null, until = 0;

  /** Sorting every measurement of the server costs about a millisecond, so everybody shares one result. */
  function look() {
    const t = performance.now();
    if (last && t < until) return last;
    const m = k.metrics.snapshot(), tick = m.timings['server.tick'] ?? { p50: 0, p95: 0, max: 0 };
    until = t + FRESH;
    return last = { tick: { p50: tick.p50, p95: tick.p95, max: tick.max }, lines: m.gauges['net.lines'] ?? 0, uptime: m.uptime, memory: m.memory.rss };
  }
  /** Counting people costs nothing, so those numbers are always the true ones. */
  function now() {
    const { tick, lines, uptime, memory } = look();
    return { tick: { ...tick }, people: k.users.online().length, rooms: k.rooms.all().length, lines, uptime, memory };
  }

  /** Whoever has lost the line still stands in the room, but is not in the house: count them in neither. */
  function here(room) {
    let n = 0;
    if (room) for (const id of room.players.keys()) if (k.users.isOnline(id)) n++;
    return n;
  }

  s.on('net.health', ({ user, room }) => {
    const health = { ...now(), here: here(room) };
    // Names of people who were turned back are nobody's business but the staff's. Their role is looked up at every question.
    return roleAtLeast(user.role, 'mod') ? { ...health, refused: s.guard.recent().slice(0, REFUSED).map(({ id, name, what, count, at }) => ({ id, name, what, count, at })) } : health;
  });
  return { now };
}
