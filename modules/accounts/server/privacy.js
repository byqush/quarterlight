// Blocking people and deciding who may reach you. Owner: W09.5.
//
// A block works both ways, but only the one who set it knows about it: nothing is ever sent to the other person.
// Staff cannot be hidden from their duty: blocking a moderator or admin stops the whispers between the two and nothing else.
import { roleAtLeast } from '../../../shared/constants.js';
import { PRIVACY, TELL } from '../shared/messages.js';
import { createGate } from './gate.js';

const START = Object.fromEntries(Object.entries(PRIVACY).map(([key, p]) => [key, p.start]));
const KEEP = 5000;               // settings remembered in memory: every card of a person asks for one
const MOST_BLOCKS = 500;

export function createPrivacy(a) {
  const { k, data } = a, remembered = new Map();

  /** { whisper, invite, trade, where }, each 'everyone', 'friends' or 'nobody'. Do not change it. */
  function of(userId) {
    let mine = remembered.get(userId);
    if (!mine) {
      if (!k.users.get(userId)) return START;               // other modules ask before they know whether there is such a person
      if (remembered.size >= KEEP) remembered.clear();
      remembered.set(userId, mine = { ...START, ...k.store.get(`user:${userId}`, 'privacy', {}) });
    }
    return mine;
  }
  function save(userId, patch) {
    k.store.set(`user:${userId}`, 'privacy', { ...of(userId), ...patch });
    remembered.delete(userId);
  }

  const friends = (x, y) => [...(k.tryUse('social')?.friends(x) ?? [])].some(f => (f?.id ?? f) === y);
  const staff = id => { const user = k.users.get(id); return !!user && roleAtLeast(user.role, 'mod'); };

  /** True when a block stands between these two for `what`. The order of the two does not matter. */
  function blocked(x, y, what = null) {
    if (!data.blocks.between(x, y)) return false;
    if (what === 'whisper') return true;
    return (data.blocks.of(x).has(y) && !staff(y)) || (data.blocks.of(y).has(x) && !staff(x));
  }

  /** May somebody whisper to, invite, trade with or find this person? what: a key of PRIVACY. */
  function allows(toUserId, what, fromUserId) {
    if (toUserId === fromUserId) return true;
    if (blocked(toUserId, fromUserId, what)) return false;
    const circle = of(toUserId)[what];
    return circle === 'everyone' || (circle === 'friends' && friends(toUserId, fromUserId));
  }

  const tell = userId => k.net.toUser(userId, TELL.blocked, { ids: [...data.blocks.of(userId)] });

  a.ask('accounts.privacy', (ctx, { patch }) => {
    if (patch) save(ctx.user.id, patch);
    return { privacy: of(ctx.user.id) };
  });

  a.ask('accounts.block', (ctx, { id, on }) => {
    const me = ctx.user.id, mine = data.blocks.of(me);
    if (id === me) k.fail('That is you.');
    if (on) a.person(id);                                    // somebody who is gone can still be taken off the list
    if (on !== mine.has(id)) {
      if (on && mine.size >= MOST_BLOCKS) k.fail(`You have blocked ${MOST_BLOCKS} people, and that is the most a list can hold. Unblock somebody first.`);
      data.blocks.set(me, id, on);
      k.bus.emit('accounts:block', { userId: me, otherId: id, on });
    }
    tell(me);
    return {};
  });

  /** Only what is needed to recognise somebody: whether they are here and where is none of the business of a list like this. */
  const face = id => {
    const card = k.users.card(id);
    return card && { id, name: card.name, color: card.color, avatar: card.avatar, initials: card.initials, role: card.role };
  };
  a.ask('accounts.blocks', ctx => {
    const ids = [...data.blocks.of(ctx.user.id)];
    return { ids, people: ids.map(face).filter(Boolean) };
  });

  k.bus.on('user:online', ({ user }) => tell(user.id));
  k.bus.on('user:remove', ({ user }) => { remembered.delete(user.id); }, { order: 1001 });
  // The page of the friends has a switch of its own, "may friends see where I am". The two always say the same.
  k.bus.on('social:share', ({ userId, on }) => {
    if (on === (of(userId).where !== 'nobody')) return;
    save(userId, { where: on ? 'friends' : 'nobody' });
  });

  createGate(a, allows);
  return { of, allows, blocked, showsWorld: userId => of(userId).where === 'everyone' };
}
