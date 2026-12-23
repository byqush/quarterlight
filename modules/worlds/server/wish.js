// W07.1: making a world. Which templates there are, how many worlds somebody may own, and the cabinet on the terrace of Overglass.
import { MOST } from '../shared/messages.js';

export function createWish(k, w) {
  const most = user => (user.role === 'guest' ? MOST.guestWorlds : MOST.worlds);
  const left = user => Math.max(0, most(user) - k.worlds.list({ owner: user.id }).length);
  const offered = () => k.reg.templates.all().filter(t => !t.hidden && !t.system);

  w.on('templates', {}, ctx => ({
    templates: offered().map(({ id, title, blurb, env, rules, size }) => ({ id, title, blurb: blurb ?? '', env: env ?? {}, rules: rules ?? {}, size })),
    left: left(ctx.user),
  }));

  w.on('create', { rate: [6, 60] }, async (ctx, { name, template, seed, blurb = '', env, tags = [] }) => {
    if (!offered().some(t => t.id === template)) k.fail('That kind of world does not exist.');
    if (!left(ctx.user)) k.fail(`You own ${most(ctx.user)} worlds already. Take one down to make room.`);
    const world = await k.worlds.create({ name: w.words(name), template, seed, ownerId: ctx.user.id, blurb: blurb && w.words(blurb), env, tags, visibility: 'private' });
    return { card: w.card(world, ctx.user) };
  });
}
