// The last cabinet: it comes up through the plaque for one person at a time, everybody in the city sees it, and it goes down when they step back, walk away,
// or have answered. Owner: W13.5.
import { PLAQUE, REACH, SHOW, THING, TRACE } from '../../shared/defs/traces.js';

const STAND = [0.1, 2.9];                    // where one stands meanwhile, seen from the front of the plaque
const LOOK_MS = 1000;
const PATIENCE_MS = 20 * 60000;              // to think about an answer. What was typed is kept in the browser, so nobody loses it
const ANSWERED_MS = SHOW.leave + 1500;       // the cabinet shows the name of the new world until its maker has left

export function createCabinets({ k }) {
  const seen = new Set();                    // ids of those who have watched it come up: when they return, it does not take ten seconds again
  const open = new Map();                    // room -> { by, plaque, prop, at, waiting: Set of user ids, answered }

  function up(room, plaque, player) {
    const c = Math.cos(plaque.yaw), s = Math.sin(plaque.yaw), at = k.now() - (seen.has(player.id) ? SHOW.rise - 200 : 0), [sx, sz] = STAND;
    seen.add(player.id);
    player.teleport(plaque.x + c * sx + s * sz, plaque.y, plaque.z + c * sz - s * sx, plaque.yaw);       // off the hatch, and before the slots
    const prop = room.props.add({
      type: THING.last, x: plaque.x + c * PLAQUE.hatch, y: plaque.y + PLAQUE.foot, z: plaque.z - s * PLAQUE.hatch, yaw: plaque.yaw,
      data: { by: player.name.slice(0, 40), id: player.id, at, down: 0, name: '' },
    }, { save: false });
    const e = { by: player.id, plaque, prop: prop.id, at, waiting: new Set(), answered: 0 };
    open.set(room, e);
    return e;
  }

  function down(room) {
    const e = open.get(room);
    if (!e) return;
    open.delete(room);
    if (room.closed) return;
    if (room.props.update(e.prop, { data: { down: k.now() } })) room.after(SHOW.sink, () => room.props.remove(e.prop));
    for (const id of e.waiting) { const p = room.players.get(id); if (p) p.send(TRACE.turn, {}); }
  }

  const far = (p, plaque) => Math.hypot(p.x - plaque.x, p.y - plaque.y, p.z - plaque.z) > REACH;
  function look(room) {
    const e = open.get(room);
    if (!e) return;
    const player = room.players.get(e.by), t = k.now();
    if (e.answered ? t - e.answered > ANSWERED_MS : !player || far(player, e.plaque) || t - e.at > PATIENCE_MS) down(room);
  }
  k.bus.on('room:open', ({ room }) => { if (room.world.system) room.every(LOOK_MS, () => look(room)); });
  k.bus.on('room:leave', ({ room, player }) => {
    const e = open.get(room);
    if (!e) return;
    e.waiting.delete(player.id);
    if (e.by === player.id) down(room);
  });
  k.bus.on('room:close', ({ room }) => open.delete(room));

  return {
    /** -> { kind: 'cabinet', prop, at } it is yours, or { kind: 'wait', name } somebody else is thinking. */
    ask(room, plaque, player) {
      let e = open.get(room);
      if (e && e.by !== player.id) {
        e.waiting.add(player.id);
        return { kind: 'wait', name: room.players.get(e.by)?.name ?? 'Somebody' };
      }
      e ??= up(room, plaque, player);
      return { kind: 'cabinet', prop: e.prop, at: e.at };
    },
    /** Is this person standing before the cabinet that came up for them? */
    has: (room, userId) => open.get(room)?.by === userId,
    leave(room, userId) { if (open.get(room)?.by === userId && !open.get(room).answered) down(room); },
    /** The answer is on its screen now, for everybody to read. */
    answered(room, userId, name) {
      const e = open.get(room);
      if (!e || e.by !== userId || room.closed) return;
      e.answered = k.now();
      room.props.update(e.prop, { data: { name } });
    },
  };
}
