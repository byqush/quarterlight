// Using what is in the hand: the server checks that it is really there and that the last use is over, and tells everybody nearby.
import { REACH } from '../shared/gear.js';

const EARLY = 250;                                  // ms the next use may come early: the clocks of the browsers are not exact

export function createGear(k, closet) {
  const { net, now, tryUse, reg } = k, busy = new Map();        // user id -> server time at which the present use is over

  net.on('avatars.use', { rate: [6, 5], room: true }, ctx => {
    const { id } = ctx.user, held = closet.worn(id).held, def = held && reg.items.get(held.id), at = now();
    if (!def?.data.use || !(def.data.ms > 0)) k.fail(held ? 'That does nothing. It only looks good.' : 'Your hands are empty.');
    if (at < (busy.get(id) ?? 0) - EARLY) k.fail('It is still going. Give it a moment.');
    busy.set(id, at + def.data.ms);
    const { x, y, z } = ctx.player, blocked = tryUse('accounts')?.blocked, news = { user: id, id: held.id, c: held.c, at };
    for (const p of ctx.room.players.values()) {
      if ((p.x - x) ** 2 + (p.y - y) ** 2 + (p.z - z) ** 2 > REACH * REACH) continue;
      if (p.id !== id && blocked?.(p.id, id)) continue;         // who does not want to see somebody does not want to hear his megaphone either
      p.send('avatars.use', news);
    }
    return { at, ms: def.data.ms };
  });
  k.bus.on('user:offline', ({ user }) => busy.delete(user.id));
}
