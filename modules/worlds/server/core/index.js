// What every server part of this squad works with. createCore(k) makes one object, `w`:
//   w.on(verb, opts, fn)          a handler for 'worlds.<verb>' with the schema from shared/messages.js
//   w.need(ref, user?)            the live World for an id or slug, or a readable error; with a user it must be one they may know about
//   w.own(ref, user)              the same, but only for its owner (or an admin)
//   w.words(text)                 a text others will read, through the filter of the accounts squad; throws when it is refused
//   w.wait(user, more)            why a muted person cannot write now, or null
//   w.card(world, user)           what a browser may know about a world, see cards.js
//   w.cards  w.life  w.sketches   the parts below
import { ASK } from '../../shared/messages.js';
import { createLife } from './life.js';
import { createCards } from './cards.js';
import { createSketches } from './sketches.js';
import { createPictures } from './pictures.js';

export function createCore(k) {
  const w = {
    k,
    on(verb, opts, fn) {
      if (!ASK[verb]) throw new Error(`worlds: shared/messages.js has no message "${verb}"`);
      k.net.on(`worlds.${verb}`, { role: 'guest', rate: [20, 10], schema: ASK[verb], ...opts }, fn);
    },
    need(ref, user) {
      const world = k.worlds.get(ref) ?? k.worlds.bySlug(ref);
      // The same words for a world that is private and for one that is not there. That an address is taken can still be found out, because a second world of that name gets another one: the handbook says so.
      // Whoever was called in stands in it and knows.
      if (!world || (user && !k.worlds.can(user, world, 'visit') && k.rooms.ofUser(user.id)?.world.id !== world.id)) k.fail('That world is not here, or it is private.');
      return world;
    },
    own(ref, user) {
      const world = k.worlds.get(ref) ?? k.worlds.bySlug(ref);
      if (!world || !k.worlds.can(user, world, 'manage')) k.fail('Only the owner of this world can do that.');
      return world;
    },
    words(text) {
      const r = k.tryUse('accounts')?.clean?.(text);
      if (!r) return text;
      if (r.ok === false) k.fail(r.reason || 'Those words cannot stay up here. Try others.');
      return r.text ?? text;
    },
    /** Why this person may write nothing that others read, and until when, with what that means here; or null. Said before they begin, not after they have finished. */
    wait(user, more = '') {
      const m = k.tryUse('accounts')?.muted?.(user.id);
      return m ? `${m.say ?? 'You are muted for now.'} ${more}`.trim() : null;
    },
    card: (world, user) => w.cards.card(world, user),
  };
  w.life = createLife(k, w);
  w.cards = createCards(k, w);
  w.sketches = createSketches(k, w);
  createPictures(k, w);

  w.on('card', { rate: [60, 10] }, (ctx, { world }) => ({ card: w.card(w.need(world, ctx.user), ctx.user) }));
  return w;
}
