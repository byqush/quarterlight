// The first block somebody ever puts into a world of the platform is worth an event. It is told once per person, for good.

export function setup(k) {
  const known = new Set();                      // spares the database a question on every edit
  k.bus.on('edit', ({ room, userId, count }) => {
    if (!userId || !count || known.has(userId)) return;
    known.add(userId);
    if (k.store.claim(`user:${userId}`, 'first', k.now())) k.bus.emit('build:first', { userId, worldId: room.world.id });
  });
}
