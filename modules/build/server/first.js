// The first block somebody ever puts into a world of the platform is worth an event. It is told once per person, for good.
// Taking something away is no first block, and neither is what a tool for earthworks moves.

function lays(cells) {
  for (let i = 3; i < cells.length; i += 4) if (cells[i] !== 0) return true;
  return false;
}

export function setup(k) {
  const known = new Set();                      // spares the database a question on every edit
  k.bus.on('edit', ({ room, userId, cells }) => {
    if (!userId || known.has(userId) || !lays(cells) || k.tryUse('accounts')?.shaping?.(userId)) return;
    known.add(userId);
    if (k.store.claim(`user:${userId}`, 'first', k.now())) k.bus.emit('build:first', { userId, worldId: room.world.id });
  });
}
