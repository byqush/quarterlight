// Somebody has come to this server, and people in other worlds hear of it: one quiet line each. Owner: L10.
//
// Only while few people are online, only about somebody who was away for a while, and only for those who may see where they are. Friends have news of their own
// (friends.js), and whoever stands in the same world sees them come. The browser says it when there is a moment for it: client/friends.js.
import { FEW, TIME } from '../shared/messages.js';

export function createArrivals(s) {
  const { k } = s;
  const coming = new Set();         // online, but not in any world yet
  // User id -> when they went. After a restart everybody is back within moments, so those who were here just before it are known from their accounts.
  const left = new Map(k.db.all('SELECT id, seen FROM users WHERE seen > ? AND gone IS NULL', k.now() - TIME.away).map(u => [u.id, u.seen]));
  const wasHere = id => k.now() - (left.get(id) ?? -Infinity) < TIME.away;

  k.bus.on('user:online', ({ user }) => { if (!wasHere(user.id)) coming.add(user.id); });
  k.bus.on('user:offline', ({ user }) => {
    if (coming.delete(user.id)) return;                  // they only looked at the title, and nobody has heard of them
    for (const id of left.keys()) if (!wasHere(id)) left.delete(id);
    left.set(user.id, k.now());
  });
  k.bus.on('user:remove', ({ user }) => { coming.delete(user.id); left.delete(user.id); });

  k.bus.on('room:join', ({ room, player: { id } }) => {
    if (!coming.delete(id)) return;
    const online = k.users.online();
    if (online.length > FEW) return;
    for (const { id: viewer } of online) {
      const there = k.rooms.ofUser(viewer);
      if (viewer === id || !there || there.world.id === room.world.id || !s.shows(viewer, id) || s.friends.are(viewer, id)) continue;
      if (viewer === room.world.ownerId && k.tryUse('economy')?.toldOf?.(viewer, id)) continue;            // "+4 Dan visited Garden" says it already
      s.tell(viewer, 'social.arrived', { id });
    }
  });
}
