// Who belongs to you: your party and your friends, for the frames and the compass. Owner: W18.1.
//
// The answer to MSG.company, and the same message pushed to everybody for whom it changed. Parties and friends live in the service "social",
// which has no events for every change that counts here (somebody travels, renames, goes offline), so the truth is read again about once a
// second and compared with what was sent last. Everything about a person comes from users.card: it knows what may be told to others.
import { MSG, SCHEMA } from '../shared/ids.js';

const ROUND_MS = 1000;             // everybody online is looked at once in this time
const SLICES = 4;                  // spread over so many steps, so that a full server never stops to think
const COMPLAIN_MS = 60000;
const NOBODY = JSON.stringify({ party: null, friends: [] });

const idOf = entry => (typeof entry === 'string' ? entry : entry?.id);

export function create(k) {
  const sent = new Map();          // user id -> the last answer as text
  let slice = 0, complained = -Infinity;

  /** cards: the people already looked up in this step, because friends and parties overlap. */
  function member(id, cards) {
    if (cards.has(id)) return cards.get(id);
    const card = id ? k.users.card(id) : null, world = card?.worldId ? k.worlds.get(card.worldId) : null;
    const m = card && {
      id: card.id, name: card.name, color: card.color, initials: card.initials, avatar: card.avatar, online: card.online,
      world: world && { id: world.id, name: world.name },
      ...(card.online && (!k.rooms.ofUser(id) || k.tryUse('social')?.coming?.(id)) && { travels: true }),      // between two worlds, or about to follow the leader
    };
    cards.set(id, m);
    return m;
  }

  function companyOf(userId, cards = new Map()) {
    const social = k.tryUse('social');
    if (!social) return { party: null, friends: [] };
    const party = social.party?.(userId) ?? null;
    return {
      party: party && { id: party.id, leader: idOf(party.leader) ?? null, members: (party.members ?? []).map(e => member(idOf(e), cards)).filter(Boolean) },
      friends: [...(social.friends?.(userId) ?? [])].map(idOf).filter(Boolean).sort(),
    };
  }

  function push(userId, cards) {
    const company = companyOf(userId, cards), text = JSON.stringify(company);
    if (text === (sent.get(userId) ?? NOBODY)) return;
    if (k.net.toUser(userId, MSG.company, company)) sent.set(userId, text);
  }

  function step() {
    slice = (slice + 1) % SLICES;
    if (!sent.size && !k.tryUse('social')) return;
    const online = k.users.online(), cards = new Map();
    for (let i = slice; i < online.length; i += SLICES) try { push(online[i].id, cards); } catch (err) { complain(err); }
  }

  function complain(err) {
    if (k.now() - complained < COMPLAIN_MS) return;              // the same mistake every second helps nobody
    complained = k.now();
    k.log.warn('The party and the friends of somebody could not be read', err);
  }

  k.net.on(MSG.company, { schema: SCHEMA.company, role: 'guest', rate: [10, 10] }, ctx => {
    const company = companyOf(ctx.user.id);
    sent.set(ctx.user.id, JSON.stringify(company));
    return company;
  });
  k.bus.on('user:offline', ({ user }) => sent.delete(user.id));
  k.every(ROUND_MS / SLICES, step);
}
