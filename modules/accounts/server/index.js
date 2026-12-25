// The server side of accounts and safety: puts the parts together and offers the service every other squad uses.
import { ASK } from '../shared/messages.js';
import { clean } from './clean.js';
import { createData } from './data.js';
import { createBadges } from './badges.js';
import { createCards } from './cards.js';
import { createPrivacy } from './privacy.js';
import { createSafety } from './safety.js';
import { createTurned } from './turned.js';
import { createWay } from './way.js';

export default {
  setup(k) {
    const a = {
      k, clean, data: createData(k),
      /** Registers the handler of a message listed in shared/messages.js. Its schema, role and rate come from there. */
      ask(type, fn) { k.net.on(type, ASK[type] ?? (() => { throw new Error(`"${type}" is not listed in shared/messages.js`); })(), fn); },
      /** The person behind an id, or a sentence for the player. */
      person: id => k.users.get(id) ?? k.fail('That person is no longer here.'),
    };
    a.privacy = createPrivacy(a);
    a.badges = createBadges(a);
    a.way = createWay(a);
    a.safety = createSafety(a);
    a.cards = createCards(a);
    createTurned(a);

    k.users.policy({
      refuse: (user, ip, step) => a.safety.refuse(user, ip, step),
      name: name => clean(name, { strict: true }).reason,
      text(text) {
        const r = clean(text);
        return r.ok ? r.text : k.fail(r.reason);
      },
      showsWorld: userId => a.privacy.showsWorld(userId),
    });
    k.bus.on('user:remove', ({ user }) => a.data.forget(user.id), { order: 1000 });

    k.provide('accounts', {
      award: (userId, badgeId) => a.badges.award(userId, badgeId),
      badges: userId => a.data.badges.of(userId),
      shaping: userId => a.badges.shaping(userId),          // whoever moves earth with a tool places no blocks
      clean,
      muted: userId => a.safety.muted(userId),
      blocked: (x, y) => a.privacy.blocked(x, y),           // whoever blocks a moderator still reads what that moderator says in the room
      allows: (toUserId, what, fromUserId) => a.privacy.allows(toUserId, what, fromUserId),
    });
  },
};
