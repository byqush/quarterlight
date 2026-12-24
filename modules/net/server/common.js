// What every part of this module needs on the server. Owner: L08.
import { MESSAGES, copyNumber } from '../shared/messages.js';

export function createCommon(k) {
  const s = {
    k,
    /** Registers a message from shared/messages.js. */
    on(name, fn) {
      const m = MESSAGES[name];
      if (!m) throw new Error(`"${name}" is missing in shared/messages.js`);
      k.net.on(name, m, fn);
    },
    nameOf: id => k.users.get(id)?.name ?? 'Somebody',
    /** One of the two has blocked the other. Never say who. */
    blocked: (a, b) => Boolean(k.tryUse('accounts')?.blocked?.(a, b)),
    friends: id => k.tryUse('social')?.friends?.(id) ?? [],
    /** Friends, one party or one Row: the people whom "Join" takes along (social.join), also into a world that is shown nowhere. */
    close(a, b) {
      const social = k.tryUse('social'), row = social?.row?.(a)?.id;
      return s.friends(b).includes(a) || Boolean(social?.party?.(a)?.members.includes(b)) || Boolean(row && row === social.row(b)?.id);
    },
    /** False for a private round, where nobody drops in. */
    isOpen: room => copyNumber(room.instance) !== null,
    /** Whether this person may walk into this room by themselves. */
    mayEnter(userId, room) {
      const user = k.users.get(userId);
      return Boolean(user) && (s.isOpen(room) || Boolean(room.members?.has(userId))) && k.worlds.can(user, room.world, 'visit');
    },
  };
  return s;
}
