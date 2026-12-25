// "Tonight", the punch card: which fields somebody has punched. The server hears of every one by itself, from the first minute, also before the card
// has come out and after it was put away. A browser may only say that the card was looked at or put away.
//
// Saved for each player: { done: [field id], shown: it has come out, away: it stays in the menu, paid: coins and badge are given, thing: the wearable is given }
// CARD, what a browser gets: { fields: [ids that are printed here], done, shown, away, full, paid, quarters: n or null without the Hunt, home: { id, name } or null,
//   house: [ids of the worlds of the house], so that a heart goes to a person first }
import { MSG, SCHEMA } from '../shared/ids.js';
import { FIELDS, FULL, RING, isFull, printed } from '../shared/tonight.js';

const HUB = 'overglass';
const EVERY = 1000;                // ms between two looks at who stands before their own door
const BEFORE = 6, LEVEL = 4;       // metres around such a door, and above or below it
const DOOR = 'core:portal', OWN = 'hub:own-door';        // the doors of the ring; OWN, the one under the coin, shows everybody their own world
const PATIENCE = 90000;            // ms a full card waits for its moment on the screen, before it is paid without one
const PIN_AFTER = 16000;           // ms from the coins to the badge: the moment on the screen is over by then, and has been read
const REASON = 'A full card', WORN = 'It goes around your neck';       // what the messages say

export function create(k) {
  const cards = new Map();                             // of the people who are online: user id -> card as saved
  const waits = new Map();                             // user id -> end of the wait for the moment on the screen
  const scope = userId => `user:${userId}`;
  const save = (userId, card) => k.store.set(scope(userId), 'tonight', card);

  // ── what is printed ─────────────────────────────────────────────────────
  const fields = () => { const on = new Set(k.modules.list().filter(m => m.on).map(m => m.id)); return printed(name => on.has(name)); };

  // ── what somebody did before this card was printed ──────────────────────
  function begin(userId) {
    const pins = new Set((k.tryUse('accounts')?.badges?.(userId) ?? []).map(b => b.id)), done = FIELDS.filter(f => f.badge && pins.has(f.badge)).map(f => f.id);
    if (!done.includes(RING) && k.tryUse('hunt')?.quarters?.(userId)?.length) done.push(RING);
    return { done, shown: false, away: false, paid: false, thing: false };
  }

  function load(userId) {
    let card = cards.get(userId);
    if (card) return card;
    const saved = k.store.get(scope(userId), 'tonight', null);
    card = saved ?? begin(userId);
    if (!saved) save(userId, card);
    if (k.users.isOnline(userId)) cards.set(userId, card);
    return card;
  }

  function view(userId, card) {
    const all = fields(), [home] = k.worlds.list({ owner: userId, sort: 'new', limit: 1 }), quarters = k.tryUse('hunt')?.quarters?.(userId);
    return {
      fields: all, done: all.filter(id => card.done.includes(id)), shown: card.shown, away: card.away, full: isFull(all, card.done), paid: card.paid,
      quarters: Array.isArray(quarters) ? quarters.length : null, home: home ? { id: home.id, name: home.name } : null, house: all.includes('heart') ? k.worlds.list({ system: true }).map(w => w.id) : [],
    };
  }
  const tell = (userId, card) => k.net.toUser(userId, MSG.tonight, view(userId, card));

  // ── the full card ───────────────────────────────────────────────────────
  /** Coins and badge, once in a lifetime: the note in the store holds even when the economy comes or goes between two starts of the server. */
  function pay(userId, card) {
    if (card.paid) return;
    try {
      k.db.tx(() => {
        if (!k.store.claim(scope(userId), 'paid.card', k.now())) return;
        const key = `shell:card:${userId}`, economy = k.tryUse('economy');
        if (economy?.reward) economy.reward(userId, { coins: FULL.coins, once: true }, REASON, key); else k.wallet.grant(userId, FULL.coins, REASON, key);
      });
      card.paid = true;
      k.after(PIN_AFTER, () => k.tryUse('accounts')?.award?.(userId, FULL.badge));      // a server that stops before that gives it when they come back
    } catch (err) { k.log.error('A full card could not be paid, it will be tried again:', err); }
  }
  /** The card itself, to be worn. It needs somebody who hands things out and somebody who draws clothes; until both run it is owed. */
  function hand(userId, card) {
    const economy = k.tryUse('economy');
    if (card.thing || !economy?.reward || !k.modules.list().some(m => m.on && m.id === 'avatars')) return;
    try {
      k.db.tx(() => { if (k.store.claim(scope(userId), 'paid.thing', k.now())) economy.reward(userId, { items: [FULL.item], once: true }, WORN, `shell:card-thing:${userId}`); });
      card.thing = true;
    } catch (err) { k.log.error('The card to wear could not be given, it will be tried again:', err); }
  }

  function settle(userId, card) {
    waits.get(userId)?.();
    waits.delete(userId);
    pay(userId, card);
    hand(userId, card);
    save(userId, card);
  }
  /**
   * The reward comes together with the moment on the screen, so that the pin does not hang there before the card is seen. Nobody has to trust the browser
   * for that: whoever never shows it is paid a little later, and whoever has put the card away at once.
   */
  function full(userId, card) {
    if (card.paid && card.thing) return;
    if (card.away || card.paid) { settle(userId, card); return; }
    if (!waits.has(userId)) waits.set(userId, k.after(PATIENCE, () => { waits.delete(userId); const now = load(userId); settle(userId, now); tell(userId, now); }));
  }

  // ── punching ────────────────────────────────────────────────────────────
  function punch(userId, id) {
    if (!userId || !k.users.get(userId)) return;
    const card = load(userId);
    if (card.done.includes(id)) return;
    card.done = [...card.done, id];
    save(userId, card);
    if (isFull(fields(), card.done)) full(userId, card);
    tell(userId, card);
  }

  const ownerOf = ref => (typeof ref === 'string' ? k.worlds.get(ref) : ref)?.ownerId ?? null;
  k.bus.on('worlds:like', ({ worldId, userId }) => { if (ownerOf(worldId) !== userId) punch(userId, 'heart'); });
  k.bus.on('race:mile', ({ userId }) => punch(userId, 'mile'));
  k.bus.on('folk:quest', ({ userId }) => punch(userId, 'favour'));
  k.bus.on('club:drop', ({ room }) => { for (const id of [...room.players.keys()]) punch(id, 'float'); });
  k.bus.on('hunt:clue', ({ userId }) => punch(userId, RING));
  k.bus.on('arcade:score', ({ userId }) => punch(userId, 'arcade'));
  k.bus.on('arcade:run', ({ userId, state }) => { if (state?.over) punch(userId, 'arcade'); });       // played to its end, also without a single point. Whoever walks away in the middle has not
  k.bus.on('combat:wave', ({ players }) => { for (const p of players ?? []) punch(p?.id ?? p, 'breakers'); });
  k.bus.on('logic:kit', ({ room, userId }) => { if (ownerOf(room.world) === userId) punch(userId, 'kit'); });
  // The same game put together by hand from the shelf, and one that has stood there since before the card.
  const GAME = 'logic:game';
  k.bus.on('prop:place', ({ room, prop, player }) => { if (prop.type === GAME && ownerOf(room.world) === player?.id) punch(player.id, 'kit'); });
  k.bus.on('room:join', ({ room, player }) => { if (ownerOf(room.world) === player.id && room.props.all(GAME).some(p => p.by === player.id)) punch(player.id, 'kit'); });

  /** Before one's own door, the one under the coin or one of the ring with the same world behind it: nobody sends a word about that, so the server looks where people stand. It costs a few subtractions, and only in the city. */
  const before = (p, door) => Math.abs(p.x - door.x) <= BEFORE && Math.hypot(p.x - door.x, p.z - door.z) <= BEFORE && Math.abs(p.y - door.y) <= LEVEL;
  k.every(EVERY, () => {
    const world = k.worlds.bySlug(HUB), door = world?.marks?.['own-door']?.[0];
    if (!world) return;
    for (const room of k.rooms.byWorld(world.id)) {
      const ring = room.props.all(DOOR);
      for (const p of room.players.values()) {
        const close = door && before(p, door) ? door : ring.find(d => before(p, d) && ownerOf(d.data?.world) === p.id);
        if (close && !load(p.id).done.includes('own') && (close !== door || k.worlds.list({ owner: p.id, limit: 1 }).length)) punch(p.id, 'own');      // without a world the one under the coin is an empty frame, and not one's own
      }
    }
  });
  /** Whoever runs through is gone before the next look. */
  k.bus.on('prop:use', ({ room, prop, player }) => {
    if (room?.world.slug === HUB && (prop.type === DOOR ? ownerOf(prop.data?.world) === player.id : prop.type === OWN && k.worlds.list({ owner: player.id, limit: 1 }).length > 0)) punch(player.id, 'own');
  });

  // Read as soon as somebody comes, so that what begin() finds is really older than the first event. A card that was filled while nobody looked, or
  // because a module is gone today, is settled in the same way as any other.
  k.bus.on('user:online', ({ user }) => {
    const card = load(user.id);
    if (isFull(fields(), card.done)) full(user.id, card);
    if (card.paid) k.tryUse('accounts')?.award?.(user.id, FULL.badge);       // for whoever filled it while accounts was away; a second time it does nothing
  });
  k.bus.on('user:offline', ({ user }) => {
    if (waits.has(user.id)) settle(user.id, load(user.id));
    cards.delete(user.id);
  });

  // ── what a browser may ask ──────────────────────────────────────────────
  k.net.on(MSG.tonight, { schema: SCHEMA.tonight, role: 'guest', rate: [10, 10] }, ctx => view(ctx.user.id, load(ctx.user.id)));
  k.net.on(MSG.card, { schema: SCHEMA.card, role: 'guest', rate: [10, 10] }, (ctx, { did }) => {
    const { id } = ctx.user, card = load(id), before = JSON.stringify(card);
    if (did === 'shown') card.shown = true;
    if (did === 'away') card.shown = card.away = true;
    if (JSON.stringify(card) !== before) save(id, card);
    if ((did === 'full' || did === 'away') && isFull(fields(), card.done)) settle(id, card);
    return view(id, card);
  });
}
