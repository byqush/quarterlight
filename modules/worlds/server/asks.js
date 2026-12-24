// "Bob would like to build here": a visitor asks the owner, who is in the same world right now. Yes makes them a builder at once.
// The other way round, the owner simply says so (verb 'role'). Both ends meet in welcome() of keep.js.
import { TELL } from '../shared/messages.js';

const OPEN_MS = 60000;                                     // so long the card waits
const REST_MS = 45000, NO_MS = 180000;                     // before the same person may ask the same owner again: after silence, after a no
const MOST_ASKS = 4;                                       // questions one owner has to look at at once

/** rights: { apart(a, b), welcome(world, userId, byId) } */
export function createAsks(k, w, { apart, welcome }) {
  const { now, fail } = k, asks = new Map(), rests = new Map();      // asks: id -> { id, from, to, worldId, off }   rests: 'from world' -> when again
  const note = (userId, text, kind = 'info') => k.net.toUser(userId, 'notice', { text, kind });
  const isIn = (userId, worldId) => k.rooms.ofUser(userId)?.world.id === worldId;

  function end(ask, told) {
    if (!asks.delete(ask.id)) return;
    ask.off();
    if (told) k.net.toUser(ask.to, TELL.asked, { ask: ask.id, off: true });
  }

  w.on('ask', { rate: [10, 30] }, (ctx, { world: ref }) => {
    const world = w.need(ref, ctx.user), me = ctx.user, owner = k.users.get(world.ownerId), key = `${me.id} ${world.id}`;
    if (!owner) fail(`${world.name} belongs to the house. Build in a world of your own.`);
    if (ctx.room?.world.id !== world.id) fail('Go to that world first, then ask.');
    if (k.worlds.can(me, world, 'build')) fail('You can build here already.');
    if (k.worlds.role(me.id, world.id) !== 'visitor') fail('You are a builder already. The rules of this world keep you from building at the moment.');
    if (world.rules.build === 'none') fail('Nobody can build here at the moment. Its owner has switched that off.');
    if (!isIn(owner.id, world.id)) fail(`${owner.name} is not here right now. Ask when you meet, or build in a world of your own.`);
    if (apart(me.id, owner.id)) fail(`${owner.name} cannot be reached.`);
    const open = [...asks.values()].filter(a => a.to === owner.id);
    if (open.some(a => a.from === me.id)) fail(`${owner.name} has your question already.`);
    if ((rests.get(key) ?? 0) > now()) fail(`You have just asked ${owner.name}. Give it a few minutes.`);
    if (open.length >= MOST_ASKS) fail(`${owner.name} has a lot of questions to answer. Try again in a moment.`);
    if (rests.size > 500) for (const [old, until] of rests) if (until < now()) rests.delete(old);

    const ask = { id: k.uid('q'), from: me.id, to: owner.id, worldId: world.id, off: null }, { id, name, color, initials } = me;
    ask.off = k.after(OPEN_MS, () => { end(ask, true); note(me.id, `${owner.name} did not answer.`); });
    asks.set(ask.id, ask);
    rests.set(key, now() + REST_MS);
    k.net.toUser(owner.id, TELL.asked, { ask: ask.id, until: now() + OPEN_MS, from: { id, name, color, initials }, world: world.name });
    return {};
  });

  w.on('grant', { rate: [20, 10] }, (ctx, { ask: id, yes }) => {
    const ask = asks.get(id), me = ctx.user;
    if (!ask || ask.to !== me.id) fail('That question is over.');
    end(ask);
    const world = k.worlds.get(ask.worldId), guest = k.users.get(ask.from);
    if (!world || !guest || world.ownerId !== me.id) fail('That question is over.');
    if (!yes) {
      rests.set(`${ask.from} ${world.id}`, now() + NO_MS);
      note(ask.from, `${me.name} says: not now. You are welcome to look around.`);
      return {};
    }
    if (apart(ask.from, me.id)) fail(`${guest.name} cannot be reached.`);
    if (k.worlds.role(ask.from, world.id) === 'visitor') welcome(world, ask.from, me.id);
    return {};
  });

  // A question ends with the visit of either of the two, with the world, and when the answer is given in another way.
  const drop = test => { for (const ask of [...asks.values()]) if (test(ask)) end(ask, true); };
  k.bus.on('room:leave', ({ player }) => drop(a => a.from === player.id || a.to === player.id));
  k.bus.on('world:remove', ({ world }) => drop(a => a.worldId === world.id));
  k.bus.on('world:role', ({ world, userId }) => drop(a => a.worldId === world.id && (a.from === userId || a.to === userId)));
}
