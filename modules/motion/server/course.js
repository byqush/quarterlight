// Runs, medals, records and ghosts of The Proving Stairs, and the trampoline. The clock is in course/runs.js, the ghosts in course/ghosts.js. Owner: W03.5.
import { COURSES, MEDALS, MSG } from '../shared/ids.js';
import { CLOTH, FLIGHT, PRIZES, TIMES, medalOf } from '../shared/defs/course.js';
import { createGhosts } from './course/ghosts.js';
import { createRuns } from './course/runs.js';

const TOP = 10;                          // lines in the panel
const SHOWN = 5;                         // lines on the table in the world
const BOUNCE = 0.96;                     // what the cloth gives back, as in its fields
const NEAR = 1.2;                        // metres around the cloth in which somebody may touch it before the next look
const AHEAD = 0.12;                      // seconds a falling body is looked ahead

export const boardOf = course => `motion:${course}`;

export function course(k, motion) {
  const ghosts = createGhosts(k), runs = createRuns({ props: motion.props, tell: { started, passed, fell, ended, finished } });
  for (const id of COURSES) k.scores.define(boardOf(id), { title: `The Proving Stairs: ${FLIGHT[id].name}`, order: 'low', format: 'time' });

  // ── what the runner hears ───────────────────────────────────────────────
  const state = run => ({ course: run.course, startedAt: run.startedAt, gate: run.gate, of: run.gates.length - 1, splits: run.splits, falls: run.falls });

  function started(p, run) {
    const mine = ghosts.best(p.id, run.course);
    run.mine = mine;
    p.send(MSG.run, { ...state(run), best: mine?.ms ?? 0, against: mine?.splits ?? [] });
    ghosts.show(p, run.course, mine, runs.memory(p).sent);
  }
  function passed(p, run) { p.send(MSG.run, { ...state(run), best: run.mine?.ms ?? 0 }); }
  function fell(p, run) { p.send(MSG.run, { ...state(run), best: run.mine?.ms ?? 0, fell: true }); }
  function ended(p, run, why) { p.send(MSG.run, { course: null, why }); }

  function finished(p, run, ms) {
    const { course: id } = run, before = run.mine?.ms ?? 0, medal = medalOf(id, ms);
    const { best, rank } = k.db.tx(() => {                   // the time and its way belong together
      const got = k.scores.submit(boardOf(id), p.id, ms, { medal });
      if (got.best || !before) ghosts.keep(p.id, id, { ms, splits: run.splits, places: run.places });
      return got;
    });
    p.send(MSG.done, { course: id, ms, medal, best, rank, before, falls: run.falls });
    k.metrics.count(`motion.course.${id}`);
    if (best && rank <= SHOWN) publish(id);
    if (medal) prize(p.id, id, medal);
    k.bus.emit('motion:course', { userId: p.id, course: id, ms, medal });
  }

  /** Every medal pays once. Whoever wins gold at once gets what the lesser ones would have paid as well. */
  function prize(userId, id, medal) {
    const economy = k.tryUse('economy');
    if (!economy) return;
    k.db.tx(() => {                                          // the note and the coins together: a power cut in between would lose the prize for ever
      const fresh = MEDALS.slice(MEDALS.indexOf(medal)).filter(m => k.store.claim(`user:${userId}`, `medal:${id}:${m}`, k.now()));
      const coins = fresh.reduce((sum, m) => sum + PRIZES[m], 0);
      if (coins) economy.reward(userId, { coins, once: true }, `${medal[0].toUpperCase()}${medal.slice(1)} on the flight ${FLIGHT[id].name}`, `motion:${id}:${medal}:${userId}`);
    });
  }

  // ── records ─────────────────────────────────────────────────────────────
  const line = ({ rank, name, initials, score }) => ({ rank, name, initials, ms: score });
  /** The five best stand on the tables in the world, for everybody in the room. */
  function publish(id, only = null) {
    const top = k.scores.top(boardOf(id), SHOWN).map(line);
    for (const room of only ? [only] : k.rooms.all()) if (motion.props(room, 'motion:records').some(q => q.data.course === id)) room.state.set(`motion.top.${id}`, top);
  }
  motion.handle('motion:records', { open(room, prop) { publish(prop.data.course, room); }, changed(room, prop) { publish(prop.data.course, room); } });
  motion.handle('motion:gate', { open: runs.changed, remove: runs.changed, changed: runs.changed });

  const inTop = userId => COURSES.filter(id => { const rank = k.scores.rank(boardOf(id), userId); return rank > 0 && rank <= SHOWN; });
  k.bus.on('user:update', ({ user, patch }) => { if ('name' in patch || 'initials' in patch) for (const id of inTop(user.id)) publish(id); });
  k.bus.on('user:remove', ({ user }) => { const lost = inTop(user.id); if (lost.length) k.after(500, () => { for (const id of lost) publish(id); }); });

  k.net.on(MSG.board, { schema: { course: COURSES }, rate: [20, 10] }, ({ user }, { course: id }) => {
    const board = boardOf(id), rank = k.scores.rank(board, user.id), mine = rank ? ghosts.best(user.id, id) : null;
    return { title: FLIGHT[id].name, medals: TIMES[id], mine: mine && { rank, ms: mine.ms, medal: medalOf(id, mine.ms) }, top: k.scores.top(board, TOP).map(line) };
  });

  // ── giving up, starting again, breaking lines ───────────────────────────
  k.net.on(MSG.quit, { schema: { again: 'bool?', course: { opt: COURSES } }, rate: [20, 10], room: true }, ({ player }, { again, course: known }) => {
    if (again) { if (!runs.again(player, known))k.fail('You have not started a flight here yet. Walk through a first gate.'); } else runs.end(player, 'quit');
    return {};
  });
  k.bus.on('player:respawn', ({ player }) => { if (runs.runOf(player)) runs.bringBack(player); });
  k.bus.on('room:lost', ({ player }) => { runs.end(player, 'lost'); });
  k.bus.on('room:back', ({ player }) => { runs.memory(player).sent = {}; });          // the page may be a new one, with nothing in it

  // ── the trampoline ──────────────────────────────────────────────────────
  /** Tells the movement check how high the next throw goes, before it happens: at least as fast as the setting, or nearly as fast as the fall. */
  function spring(room) {
    const cloths = motion.props(room, 'motion:trampoline');
    if (!cloths.length) return;
    for (const p of room.players.values()) {
      const m = runs.memory(p), fall = Math.max(0, -p.vy), pull = room.zoneAt(p.x, p.y + 0.9, p.z).gravity ?? room.world.rules.gravity;
      m.fall = Math.max(fall, (m.fall ?? 0) - pull * 0.05);                             // reports come late: the fastest moment of this fall still counts
      for (const { x, y, z, scale, data } of cloths) {
        const top = y + CLOTH.top * scale, reach = CLOTH.half * 1.42 * scale + NEAR;
        if (p.y < y - 1 || p.y > top + NEAR + fall * AHEAD || Math.abs(p.x - x) > reach + Math.abs(p.vx) * AHEAD || Math.abs(p.z - z) > reach + Math.abs(p.vz) * AHEAD) continue;
        p.allowSpeed(Math.max(data.power, m.fall * BOUNCE + 4) + 1, 200);
        break;
      }
    }
  }

  k.bus.on('room:open', ({ room }) => {
    room.onTick((dt, now) => {
      for (const p of room.players.values()) runs.step(p, now);
      spring(room);
    });
  });
  return runs;
}
