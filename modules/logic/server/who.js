// Small questions about people that several gadgets ask: may this person set it off, and who is inside this box?

/** player.data.logicGame = { cabinet, team } while somebody is in a game; server/rules.js sets it. */
export function createWho(k) {
  const builder = (room, player) => k.worlds.can(player.user, room.world, 'build', { room });
  return {
    /** Does the setting `who` of a gadget let this player set it off? */
    passes(room, player, who = 'anyone') {
      if (!player) return who === 'anyone';
      const game = player.data.logicGame;
      switch (who) {
        case 'players': return !!game;
        case 'team-a': return game?.team === 'a';
        case 'team-b': return game?.team === 'b';
        case 'builders': return builder(room, player);
        default: return true;
      }
    },
    builder,
    /** Is the body of a player in a box that stands on a prop and turns with it? w, h, d are full sizes; y0 lifts its floor. A body is 0.6 wide. */
    inBox(player, prop, w, h, d, y0 = 0) {
      const k2 = prop.scale || 1, dx = player.x - prop.x, dz = player.z - prop.z, c = Math.cos(prop.yaw), s = Math.sin(prop.yaw);
      return Math.abs(dx * c - dz * s) <= w * k2 / 2 + 0.25 && Math.abs(dx * s + dz * c) <= d * k2 / 2 + 0.25
        && player.y < prop.y + (y0 + h) * k2 && player.y + 1.8 > prop.y + y0 * k2;
    },
    /** Does somebody stand on a plate of w x d whose top is `top` above the prop? */
    standsOn(player, prop, w, d, top) {
      const k2 = prop.scale || 1, dx = player.x - prop.x, dz = player.z - prop.z, c = Math.cos(prop.yaw), s = Math.sin(prop.yaw), y = player.y - prop.y - top * k2;
      return y > -0.25 && y < 0.35 && Math.abs(dx * c - dz * s) <= w * k2 / 2 + 0.2 && Math.abs(dx * s + dz * c) <= d * k2 / 2 + 0.2;
    },
  };
}
