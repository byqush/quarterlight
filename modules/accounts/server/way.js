// The way back is offered before it is needed: a password to a guest who has made a first world, a recovery code to somebody with an account who has earned
// a first badge. Once each, never at the door. The one who looks after the place reads it on the card of the host instead (safety.js).
//
// createWay(a) returns
//   done(userId, kind)     this person has been asked, or needs not be asked any more. kind: 'password' or 'code'
//   greet(user)            called for every new line: what nobody has answered yet comes again
import { AT_THE_DOOR } from '../shared/badges.js';
import { TELL } from '../shared/messages.js';

export function createWay(a) {
  const { k, data } = a, scope = userId => `user:${userId}`;
  const asked = userId => k.store.get(scope(userId), 'asked', []);
  const printed = userId => k.db.get('SELECT recovery_at AS at FROM users WHERE id = ?', userId).at !== null;

  function done(userId, kind) {
    const before = asked(userId);
    if (!before.includes(kind)) k.store.set(scope(userId), 'asked', [...before, kind]);
  }

  /** What this person should be asked now, or null: { kind, world }, world = the newest one of a guest, which would be lost with the name. */
  function due(user) {
    const kind = user.guest ? 'password' : 'code';
    if (asked(user.id).includes(kind)) return null;
    if (kind === 'password') {
      const [world] = k.worlds.list({ owner: user.id, sort: 'new' }).filter(w => !w.system);
      return world ? { kind, world: world.name } : null;
    }
    return data.badges.of(user.id).some(b => !AT_THE_DOOR.has(b.id)) && !printed(user.id) ? { kind, world: null } : null;
  }
  function greet(user) {
    const ask = due(user);
    if (ask) k.net.toUser(user.id, TELL.way, ask);
  }

  k.bus.on('accounts:badge', ({ userId }) => { const user = k.users.get(userId); if (user) greet(user); });
  a.ask('accounts.way', (ctx, { kind }) => { done(ctx.user.id, kind); return {}; });
  return { done, greet };
}
