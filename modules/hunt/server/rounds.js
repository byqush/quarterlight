// Private rounds: a trial that belongs to one person and whoever came along. A round is a private copy of a world, one per person, so whoever
// comes back finds their own again. Those who stand beside somebody who goes in are asked whether they want to come. Owner: L13, frozen.
import { MSG, SCHEMA } from '../shared/ids.js';

const NEAR = 8, MOST = 7, ASK_S = 25;    // metres, people, seconds
const SETTLE_MS = 60;

export function createRounds(k) {
  const own = new Map();                 // slug -> { prefix, title, may }
  const asks = new Map();                // id -> { room, by, ids: Set, until }

  const instanceOf = (prefix, userId) => `${prefix}-${userId}`.replace(/[^\w-]/g, '_').slice(0, 40);
  const worldOf = slug => k.worlds.bySlug(slug) ?? k.fail('That place is not on this server.');

  function askOthers(player, title, room) {
    const from = player.room, accounts = k.tryUse('accounts'), ids = new Set();
    for (const p of from.players.values()) {
      if (p.id === player.id || ids.size >= MOST || Math.hypot(p.x - player.x, p.y - player.y, p.z - player.z) > NEAR) continue;
      if (accounts?.blocked?.(p.id, player.id)) continue;
      ids.add(p.id);
    }
    if (!ids.size) return;
    const id = k.uid('r');
    asks.set(id, { room, by: player.id, ids, until: k.now() + ASK_S * 1000 });
    k.net.toUsers(ids, MSG.come, { id, by: { id: player.id, name: player.name }, title, seconds: ASK_S });
    k.after(ASK_S * 1000 + 500, () => asks.delete(id));
  }

  /**
   * Takes a player into their round of a world. prefix: names the kind of round, title: what the others read ("the Unfinished World"),
   * mark or at: where they arrive (default: the spawn), alone: true asks nobody. Resolves with the room.
   */
  async function start(player, slug, { prefix, title = '', mark, at, alone = false }) {
    const world = worldOf(slug), instance = instanceOf(prefix, player.id);
    const room = await k.rooms.open(world.id, { instance, members: [player.id] });
    room.data.hunt ??= {};
    room.data.hunt.owner ??= player.id;
    if (!alone) askOthers(player, title, room);
    await k.rooms.send(player.id, world.id, { instance, mark, at });
    return room;
  }

  k.net.on(MSG.along, { schema: SCHEMA.along, rate: [6, 10], room: true }, async (ctx, { id }) => {
    const a = asks.get(id), host = a && k.rooms.playerOf(a.by);
    if (!a || !a.ids.has(ctx.user.id) || a.until < k.now()) k.fail('They have already gone. Ask them to come back for you.');
    if (a.room.closed || host?.room !== a.room) k.fail('They are not in there any more.');
    if (k.tryUse('accounts')?.blocked?.(a.by, ctx.user.id)) k.fail('They are not in there any more.');      // since the question
    a.ids.delete(ctx.user.id);
    await k.rooms.send(ctx.user.id, a.room.world.id, { instance: a.room.instance, at: [host.x, host.y, host.z, host.yaw] });
    return {};
  });

  /**
   * This world has no common copy: whoever arrives in it by an address or after a restart is brought into their own round, at the same place.
   * may(user) -> true, or the sentence that is read instead.
   */
  function only(slug, { prefix, title = '', may = () => true }) {
    own.set(slug, { prefix, title, may });
  }
  k.worlds.guard(({ user, world, action }) => {
    const o = action === 'visit' && world.system ? own.get(world.slug) : null;
    if (!o || user?.role === 'admin') return undefined;
    return o.may(user);
  });
  k.bus.on('room:join', ({ room, player }) => {
    const o = room.world.system && !room.members ? own.get(room.world.slug) : null;
    if (!o) return;
    const at = [player.x, player.y, player.z, player.yaw];
    k.after(SETTLE_MS, () => {
      if (k.rooms.playerOf(player.id)?.room !== room) return;
      start(player, room.world.slug, { prefix: o.prefix, title: o.title, at, alone: true }).catch(err => k.log.error('A round could not be opened:', err));
    });
  });

  /** Is this room a round of this kind? The owner stands in room.data.hunt.owner. */
  const isRound = (room, prefix) => room.members !== null && room.instance.startsWith(`${prefix}-`);
  return { start, only, isRound };
}
