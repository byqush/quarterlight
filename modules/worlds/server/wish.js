// W07.1: making a world. Which templates there are, how many worlds somebody may own, and the cabinet on the terrace of Overglass.
import { HUB, MOST } from '../shared/messages.js';

export function createWish(k, w) {
  const building = new Map();                                 // user id -> promise, kept when the world they are waiting for is built, or could not be
  const most = user => (user.role === 'guest' ? MOST.guestWorlds : MOST.worlds);
  const left = user => Math.max(0, most(user) - k.worlds.list({ owner: user.id }).length);
  const offered = () => k.reg.templates.all().filter(t => !t.hidden && !t.system);

  w.on('templates', {}, ctx => ({
    templates: offered().map(({ id, title, blurb, env, rules, size }) => ({ id, title, blurb: blurb ?? '', env: env ?? {}, rules: rules ?? {}, size })),
    left: left(ctx.user),
    wait: w.wait(ctx.user, 'A new world needs a name, so it has to wait until then. You can close this: what you choose here waits until you leave the game.'),
  }));

  w.on('create', { rate: [6, 60] }, async (ctx, { name, template, seed, blurb = '', env, tags = [] }) => {
    const { user } = ctx;
    if (!offered().some(t => t.id === template)) k.fail('That kind of world does not exist.');
    // Building takes a moment. Without this, somebody who asks many times at once would get past the limit.
    if (building.has(user.id)) k.fail('Your last world is still being built. One moment.');
    if (!left(user)) k.fail(`You own ${most(user)} worlds already, and that is the limit${user.role === 'guest' ? ' for a guest' : ''}. Take one down to make room.`);
    const words = { name: w.words(name), blurb: blurb && w.words(blurb), tags: tags.map(t => w.words(t)) };
    const { promise, resolve } = Promise.withResolvers();
    building.set(user.id, promise);
    try {
      const world = await k.worlds.create({ ...words, template, seed, ownerId: user.id, env, visibility: 'private' });
      k.store.set(`user:${user.id}`, 'unseen', [...unseen(user.id), world.id]);
      return { card: w.card(world, user), party: leads(user.id, world.id) };
    } finally { building.delete(user.id); resolve(); }
  });

  /** Does this person lead a party that will follow them into this world? Then it is not true that nobody else can see it. */
  function leads(userId, worldId) {
    const party = k.tryUse('social')?.party?.(userId);
    return party?.leader === userId && party.members.some(id => id !== userId && !w.bring(worldId, userId, id));
  }

  // ── worlds nobody has entered yet ───────────────────────────────────────
  // Whoever loads the page anew while their world is being built, or loses the connection, does not learn that it is there, and makes it a second time.
  const unseen = userId => k.store.get(`user:${userId}`, 'unseen', []);
  function seen(userId, worldId) {
    const all = unseen(userId);
    if (all.includes(worldId)) k.store.set(`user:${userId}`, 'unseen', all.filter(id => id !== worldId));
  }
  k.bus.on('room:join', ({ room, player }) => { if (room.world.ownerId === player.id) seen(player.id, room.world.id); });
  k.bus.on('world:remove', ({ world }) => { if (world.ownerId) seen(world.ownerId, world.id); });
  w.on('unseen', { rate: [10, 60] }, async (ctx, { later }) => {
    const me = ctx.user.id;
    if (later) { seen(me, later); return { world: null }; }
    await building.get(me);
    const world = unseen(me).map(id => k.worlds.get(id)).findLast(x => x?.ownerId === me);
    return { world: world ? { id: world.id, name: world.name, created: world.created, party: leads(me, world.id) } : null };
  });

  // The city belongs to another squad, so the cabinet is put there whenever it opens and never saved.
  k.bus.on('room:open', ({ room }) => {
    const mark = room.world.slug === HUB ? room.world.marks['create-door']?.[0] : null;
    if (mark) room.props.add({ type: 'worlds:wish', x: mark.x, y: mark.y, z: mark.z, yaw: mark.data?.yaw ?? 0 }, { save: false });
  });
}
