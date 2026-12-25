// The way back is offered before it is needed: a password to a guest who has lit a world, a recovery code to somebody with an account who has earned a first
// badge, and a password of one's own to whoever got a new one on the computer of the server (forgotten.js). Once each, never at the door. The one who looks
// after the place reads about the code on the card of the host instead (safety.js).
//
// createWay(a) returns
//   done(userId, kind)     this person has been asked, or needs not be asked any more. kind: 'password', 'code' or 'own'
//   greet(user)            called for every new line: what nobody has answered yet comes again
import { AT_THE_DOOR } from '../shared/badges.js';
import { TELL } from '../shared/messages.js';

const EVENING_MS = 12 * 3600000;          // a card that ran out unanswered comes back once, and not on the same evening

export function createWay(a) {
  const { k, data } = a, scope = userId => `user:${userId}`;
  const asked = userId => k.store.get(scope(userId), 'asked', []);
  const missed = userId => k.store.get(scope(userId), 'missed', {});           // kind -> when its card ran out
  const printed = userId => k.db.get('SELECT recovery_at AS at FROM users WHERE id = ?', userId).at !== null;

  function done(userId, kind) {
    const { [kind]: was, ...others } = missed(userId), before = asked(userId);
    if (was) k.store.set(scope(userId), 'missed', others);
    if (kind === 'own') k.store.del(scope(userId), 'reset');                    // the next new password asks again
    else if (!before.includes(kind)) k.store.set(scope(userId), 'asked', [...before, kind]);
  }

  /** What this person should be asked now, or null: { kind, world }, world = the newest lit one of a guest, which would be lost with the name. */
  function due(user) {
    const kind = user.guest ? 'password' : k.store.get(scope(user.id), 'reset') ? 'own' : 'code', ran = missed(user.id)[kind];
    if (asked(user.id).includes(kind) || (ran && k.now() - ran < EVENING_MS)) return null;
    if (kind === 'own') return { kind, world: null };
    if (kind === 'password') {
      const { lit } = k.tryUse('worlds') ?? {}, world = k.worlds.list({ owner: user.id, sort: 'new' }).find(w => !w.system && (!lit || lit(w.id)));       // before the coin has dropped, the coin is the next thing
      return world ? { kind, world: world.name } : null;
    }
    return data.badges.of(user.id).some(b => !AT_THE_DOOR.has(b.id)) && !printed(user.id) ? { kind, world: null } : null;
  }
  function greet(user) {
    const ask = due(user);
    if (ask) k.net.toUser(user.id, TELL.way, ask);
  }

  k.bus.on('accounts:badge', ({ userId }) => { const user = k.users.get(userId); if (user) greet(user); });
  a.ask('accounts.way', (ctx, { kind, missed: ranOut = false }) => {
    const { id } = ctx.user, before = missed(id);
    if (ranOut && !before[kind]) k.store.set(scope(id), 'missed', { ...before, [kind]: k.now() }); else done(id, kind);
    return {};
  });
  return { done, greet };
}
