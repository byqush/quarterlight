// What the card of a person shows, and to whom. Owner: W09.2.
// Everything on a card is public or has been asked for: private and unlisted worlds do not exist here, a place is shown only to the circle
// its person chose, and a viewer who is blocked gets the same answer as one who may not see the place.

const MOST_WORLDS = 6;

export function createCards(a) {
  const { k } = a;

  /** Other squads add a line to the card. If one of them fails, the card is shown without it. */
  function from(service, read) {
    const api = k.tryUse(service);
    if (!api) return null;
    try { return read(api) ?? null; } catch (err) { k.log.warn(`The card goes without "${service}":`, err); return null; }
  }

  /** { id, name } of the public world somebody is in, if this viewer may know it. */
  function whereabouts(viewer, userId) {
    const room = k.rooms.ofUser(userId), world = room && k.worlds.get(room.world.id);
    return world?.visibility === 'public' && a.privacy.allows(userId, 'where', viewer.id) ? { id: world.id, name: world.name } : null;
  }

  /** Quarters come as a number or as a list; a card only ever tells how many. */
  const count = q => (Array.isArray(q) ? q.length : Number.isInteger(q) ? q : null);

  /** viewer: a user. Returns only what this viewer may see. */
  function card(viewer, userId) {
    const user = a.person(userId), world = whereabouts(viewer, user.id), row = from('social', s => s.row?.(user.id));
    const worlds = k.worlds.list({ owner: user.id, visibility: 'public', sort: 'glow', for: viewer });
    return {
      ...k.users.card(user.id), worldId: world?.id ?? null, world,
      bio: user.bio, since: user.created, badges: a.badges.shown(user.id), blocked: a.data.blocks.of(viewer.id).has(user.id),
      worlds: worlds.slice(0, MOST_WORLDS).map(w => ({ id: w.id, name: w.name, glow: w.glow, visits: w.visits })), worldCount: worlds.length,
      row: row && { id: row.id, name: row.name, tag: row.tag, color: row.color },
      quarters: from('hunt', s => count(s.quarters?.(user.id))),
    };
  }

  a.ask('accounts.card', (ctx, { id }) => ({ card: card(ctx.user, id) }));
  return { card };
}
