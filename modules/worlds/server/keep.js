// W07.2: looking after a world: people and roles, invitations, saved states, numbers, taking it down.

export function createKeep(k, w) {
  w.on('keep', {}, (ctx, { world: ref }) => {
    const world = w.need(ref, ctx.user);
    if (!k.worlds.can(ctx.user, world, 'settings')) k.fail('Only the builders of this world can change it.');
    return {
      card: w.card(world, ctx.user), env: world.env, rules: world.rules, spawn: world.spawn,
      members: k.worlds.members(world.id), invites: [], states: k.worlds.snapshots(world.id), days: w.life.days(world.id), stays: w.life.stays(world.id),
    };
  });
}
