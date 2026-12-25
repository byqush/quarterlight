// Looks of carts: what somebody owns, what they chose, the row of free carts in the yard, and the plinth and the door in Overglass. Owner: W14.3.
// Saved per person: 'look' (only once somebody has chosen one) and 'parts', the ids of what they bought or earned.
import { CART, MSG, PROP, SCHEMA, SLUG } from '../shared/ids.js';
import { DISPLAY, PLAIN, PARTS, ROW_LOOKS, firstLook, lookOf, missing, partOf } from '../shared/defs/carts.js';
import { G, ROW, SPAWN } from '../shared/site.js';

const CITY = 'overglass', HOUSE = 'race';
const AWAY = 2.6;                            // metres from its place in the row after which a cart counts as taken
const LOOK_ROUND = 1000;                     // ms between two looks at the row
const STARTS = [2.5, -2.5, 7.5, -7.5, 12.5, -12.5].map(x => [SPAWN[0] + x, SPAWN[2] - 4]);        // where one sits after "Take a seat": behind the gaps of the row

export function create(race) {
  const { k } = race, scope = id => `user:${id}`, coming = new Set();        // coming: who took the seat in the city and is on the way
  const saved = userId => k.store.get(scope(userId), 'look', null);
  const mine = userId => { const look = saved(userId); return look ? lookOf(look) : firstLook(userId); };
  const owned = userId => k.store.get(scope(userId), 'parts', []).filter(id => partOf(id));
  const save = (userId, look) => k.store.set(scope(userId), 'look', look);
  const answer = userId => ({ look: mine(userId), owned: owned(userId) });

  /** True when it is new to them. */
  function add(userId, id) {
    const parts = k.store.get(scope(userId), 'parts', []);
    if (parts.includes(id)) return false;
    k.store.set(scope(userId), 'parts', [...parts, id]);
    return true;
  }

  // ── what people ask ─────────────────────────────────────────────────────
  k.net.on(MSG.garage, { schema: SCHEMA.none, rate: [10, 5] }, ({ user }) => answer(user.id));

  k.net.on(MSG.look, { schema: SCHEMA.look, rate: [20, 10] }, ({ user, player }, { look }) => {
    const next = lookOf(look), lacking = missing(next, owned(user.id));
    if (lacking.length) k.fail(lacking.map(p => (p.price === null ? `${p.title} is not yours yet. ${p.earn}` : `${p.title} is not yours yet. It costs ${p.price} coins.`)).join(' '));
    save(user.id, next);
    if (player) race.carts.of?.(player)?.set({ look: next });
    return answer(user.id);
  });

  k.net.on(MSG.buy, { schema: SCHEMA.buy, rate: [10, 10] }, ({ user }, { part: id }) => {
    const part = partOf(id) ?? k.fail('The garage does not have that.');
    if (part.price === null && !owned(user.id).includes(id)) k.fail(`${part.title} cannot be bought. ${part.earn}`);
    // Coins and part change hands together or not at all. The key makes a second click harmless, also after a crash between the two.
    if (part.price) k.db.tx(() => {
      if (owned(user.id).includes(id)) return;
      if (!k.wallet.spend(user.id, part.price, `${part.title}, for your cart`, `race:part:${user.id}:${id}`)) k.fail(`${part.title} costs ${part.price} coins, and you have ${k.wallet.balance(user.id)}. Finishing a race in The Chutes pays some.`);
      add(user.id, id);
    });
    return { owned: owned(user.id) };
  });

  // ── what is earned ──────────────────────────────────────────────────────
  /** Hands over what is earned by these things. Answers the parts that are new to them. */
  const give = (userId, by) => (by.length ? k.db.tx(() => PARTS.filter(part => by.includes(part.by) && add(userId, part.id))) : []);
  function earned(userId, by) {
    const fresh = give(userId, by).map(part => part.title);
    if (fresh.length) k.net.toUser(userId, 'notice', { text: `New in the garage, and yours: ${fresh.join(' and ')}. The turntable stands behind the yard.`, kind: 'good' });
  }
  k.bus.on('race:finish', ({ userId, track, ms, place, count }) => {
    if (!userId || !k.users.get(userId)) return;
    const gold = track === 'change' && ms <= (race.houseTracks().find(t => t.id === 'change')?.medals?.gold ?? 0);
    earned(userId, [track === 'mile' && 'mile', gold && 'gold', place === 1 && count > 1 && 'first'].filter(Boolean));       // in one message
  });

  // ── the row in the yard ─────────────────────────────────────────────────
  const placeOf = i => ({ x: ROW.x + (i - (ROW.count - 1) / 2) * ROW.by, y: G, z: ROW.z, yaw: 0 });
  function fill(room) {
    const row = room.data.raceRow ??= [];
    for (let i = 0; i < ROW.count; i++) {
      const at = placeOf(i), cart = row[i];
      if (cart && !cart.gone) {
        if (!cart.owner || Math.hypot(cart.x - at.x, cart.y - at.y, cart.z - at.z) < AWAY) continue;
        cart.data.own = true;                                                        // it belongs to its driver now and goes when they get out
        cart.data.row = null;
      }
      if (room.ents.all(CART).some(c => c !== cart && Math.hypot(c.x - at.x, c.z - at.z) < AWAY)) continue;        // somebody just drives by
      row[i] = race.carts.park?.(room, at, ROW_LOOKS[i % ROW_LOOKS.length]);
      if (row[i]) row[i].data.row = ROW_LOOKS[i % ROW_LOOKS.length];
    }
  }
  /** Whoever never chose a cart keeps the one they sat down in. */
  race.on('cart:sit', ({ player, cart }) => {
    const look = cart.data.row;
    if (!look || saved(player.id)) return;
    save(player.id, look);
    cart.set({ look });
  });
  race.on('cart:leave', ({ cart }) => { if (cart.data.row && !cart.gone && !cart.owner) cart.set({ look: cart.data.row }); });

  // ── a seat in the yard ──────────────────────────────────────────────────
  function freeSpot(room) {
    const carts = room.ents.all(CART), clear = ([x, z]) => !carts.some(c => Math.hypot(c.x - x, c.z - z) < 2.4), [x, z] = STARTS.find(clear) ?? STARTS[Math.floor(Math.random() * STARTS.length)];
    return { x, y: G, z, yaw: 0 };
  }
  k.props.handle(PROP.bay, {
    use(room, prop, player, payload) {
      if (payload?.drive !== true || !race.inChutes(room)) return {};
      if (!race.carts.of(player)) race.carts.give(room, player, freeSpot(room));
      return { seated: true };
    },
  });
  k.props.handle(PROP.display, {
    async use(room, prop, player) {
      const world = k.worlds.bySlug(SLUG) ?? k.fail('The Chutes are closed right now. Try again in a moment.');
      coming.add(player.id);
      try { await k.rooms.send(player.id, world.id); } catch (err) { coming.delete(player.id); throw err; }
      return { world: world.id };
    },
  });
  k.bus.on('room:join', ({ room, player }) => {
    if (!coming.delete(player.id) || !race.inChutes(room)) return;
    if (!saved(player.id)) save(player.id, lookOf(DISPLAY));
    race.carts.give(room, player, freeSpot(room));
  });
  k.bus.on('user:offline', ({ user }) => coming.delete(user.id));

  k.bus.on('room:open', ({ room }) => {
    if (race.inChutes(room)) { fill(room); room.every(LOOK_ROUND, () => fill(room)); return; }
    if (!room.world.system || room.world.slug !== CITY || !k.worlds.bySlug(SLUG)) return;
    const put = (type, at, data) => { if (at && k.reg.props.has(type)) room.props.add({ type, x: at.x, y: at.y, z: at.z, yaw: at.data?.yaw ?? 0, by: HOUSE, data }, { save: false }); };
    put('core:portal', room.world.marks['race-door']?.[0], { world: SLUG, accent: '#ff7a3d' });
    put(PROP.display, room.world.marks['race-display']?.[0], {});
  });

  return { api: { lookOf: mine, owned, give, plain: () => ({ ...PLAIN }) } };
}
