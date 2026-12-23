// W07.4: the marquee with the coin slot, the moment it lights up, and the way between worlds.

export function setupIgnite(app, c) {
  return {
    /** Drops the coin for a world of one's own. */
    async ignite(worldId) {
      try { c.changed((await c.ask('ignite', { world: worldId })).card); } catch (err) { c.say(err); }
    },
  };
}
