// W07.1: making a world. Which templates there are, how many worlds somebody may own, and the cabinet on the terrace of Overglass.
import { HUB, MOST } from '../shared/messages.js';

export function createWish(k, w) {
  const building = new Set();                                 // ids of the users whose world is being built right now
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
    building.add(user.id);
    try {
      const world = await k.worlds.create({ ...words, template, seed, ownerId: user.id, env, visibility: 'private' });
      return { card: w.card(world, user) };
    } finally { building.delete(user.id); }
  });

  // The city belongs to another squad, so the cabinet is put there whenever it opens and never saved.
  k.bus.on('room:open', ({ room }) => {
    const mark = room.world.slug === HUB ? room.world.marks['create-door']?.[0] : null;
    if (mark) room.props.add({ type: 'worlds:wish', x: mark.x, y: mark.y, z: mark.z, yaw: mark.data?.yaw ?? 0 }, { save: false });
  });
}
