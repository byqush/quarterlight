// Using things. A toy or an artifact names what happens on the server with usable(); this file checks who owns it, whether it is ready and whether
// the place allows it, uses one up when it should, and shows the effect to everybody in the room, also to those who come in while it lasts.
import { ASK, TELL } from '../shared/rules.js';

const REACH = 48;                                // metres an aimed point may be away

export function createUse(k, goods) {
  const handlers = new Map();                    // item id -> { run }
  const ready = new Map();                       // 'stack id' or 'user:item' -> server time when it works again
  const of = room => (room.data.economy ??= { going: [], quiet: null });

  /**
   * usable('economy:rocket', { run(c) {} }).  c = { player, room, stack, def, aim: [x,y,z] | null, target: RoomPlayer | null, pick: text | null, now }
   * run may refuse with k.fail(sentence). It returns nothing or { ms, data, wait }: how long the effect stays, what the browsers need to know, and
   * another waiting time than def.data.wait. Whatever run put into the room must be cleaned up by itself with room.after.
   */
  function usable(itemId, h) {
    if (handlers.has(itemId)) throw new Error(`economy: "${itemId}" can already be used`);
    handlers.set(itemId, h);
  }

  /** Other squads switch toys and powers off while a race or a fight is on: quiet(room, 'Not during a race.'), quiet(room, null). */
  function quiet(room, sentence) { of(room).quiet = sentence || null; }

  function forgetOld(now) { if (ready.size > 2000) for (const [key, t] of ready) if (t <= now) ready.delete(key); }

  k.net.on('economy.use', { schema: ASK['economy.use'], rate: [12, 5], room: true }, ({ player, room }, { stack: id, aim = null, target, pick = null }) => {
    const stack = k.inventory.get(id), def = goods.defOf(stack?.item), h = handlers.get(stack?.item), own = def?.data ?? {}, now = k.now();
    if (!stack || stack.userId !== player.id) k.fail('You do not have that any more.');
    if (!h) k.fail(`${def?.title ?? 'That'} is not something you can use.`);
    if (of(room).quiet) k.fail(of(room).quiet);
    const key = def.kind === 'artifact' ? stack.id : `${player.id}:${def.id}`, until = ready.get(key) ?? 0;
    if (until > now) k.fail(`${def.title} needs ${Math.ceil((until - now) / 1000)} more seconds.`);
    if (aim && Math.hypot(aim[0] - player.x, aim[1] - player.y, aim[2] - player.z) > REACH) aim = null;
    const who = target ? room.players.get(target) ?? null : null;
    const out = h.run({ player, room, stack, def, aim, target: who, pick, now }) ?? {}, ms = out.ms ?? own.ms ?? 0, wait = out.wait ?? own.wait ?? 1000;
    if (own.spend && !goods.spend(stack, out.how)) k.fail('You do not have that any more.');
    forgetOld(now);
    ready.set(key, now + wait);
    const use = show(room, { by: player.id, item: def.id, no: stack.meta?.no ?? null, x: player.x, y: player.y, z: player.z, yaw: player.yaw, t: now, ms, data: out.data ?? null });
    return { wait, use: use.id };
  });

  /** Shows an effect to everybody in the room, and to those who come in while it lasts. */
  function show(room, { by, item, no = null, x, y, z, yaw, t = k.now(), ms, data = null }) {
    const use = { id: k.uid('u'), by, item, no, x, y, z, yaw, t, ms, data };
    if (ms) { going(room); of(room).going.push(use); }          // a city that never closes must not collect the effects of weeks
    room.send(TELL.used, use);
    return use;
  }

  /** Effects that still last, newest last. */
  function going(room) {
    const s = of(room), now = k.now();
    s.going = s.going.filter(u => u.t + u.ms > now);
    return s.going;
  }
  /** Ends an effect early for everybody. */
  function end(room, useId) {
    const s = of(room);
    s.going = s.going.filter(u => u.id !== useId);
    room.send(TELL.ended, { id: useId });
  }
  k.bus.on('room:join', ({ room, player }) => { const list = going(room); if (list.length) player.send(TELL.going, { list }); });

  k.net.on('economy.equip', { schema: ASK['economy.equip'], rate: [20, 5] }, ({ user }, { stack }) => { k.inventory.equip(user.id, stack); return {}; });
  k.net.on('economy.unequip', { schema: ASK['economy.unequip'], rate: [20, 5] }, ({ user }, { slot }) => { k.inventory.unequip(user.id, slot); return {}; });

  return { usable, quiet, show, going, end };
}
