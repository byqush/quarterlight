import { createCommon } from './common.js';
import { createCopies } from './copies.js';
import { createEcho } from './echo.js';
import { createGuard } from './guard.js';
import { createHealth } from './health.js';
import { createWatch } from './watch.js';

export default {
  setup(k) {
    // s is shared by all parts. Use each other only inside handlers, never while loading: the later parts do not exist yet.
    const s = createCommon(k);
    s.echo = createEcho(s);
    s.guard = createGuard(s);
    s.copies = createCopies(s);
    s.watch = createWatch(s);
    s.health = createHealth(s);

    k.provide('net', {
      gather: (userIds, worldId, opts) => s.copies.gather(userIds, worldId, opts),
      copies: worldId => s.copies.list(worldId),
      watchers: userId => s.watch.of(userId),
      watch: (watcherId, targetId) => s.watch.start(watcherId, targetId),
      unwatch: watcherId => s.watch.stop(watcherId),
      health: () => s.health.now(),
      refused: () => s.guard.recent(),
    });
  },
};
