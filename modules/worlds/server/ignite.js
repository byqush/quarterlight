// W07.4: the coin. Puts the marquee into every world of a player, takes the coin, opens the world to everybody, and fills the dark doors of the city.

export function createIgnite(k, w) {
  w.on('ignite', { rate: [4, 20] }, (ctx, { world: ref }) => {
    const world = w.own(ref, ctx.user), again = !w.life.light(world.id, ctx.user.id);
    k.worlds.update(world.id, { visibility: 'public' });
    return { card: w.card(world, ctx.user), again, house: false };
  });
}
