// Earning. Every reward of every squad comes through reward(): paid once per key, with a limit per day, and always with a reason the player can read.
import { DAY_CAP, EARN_NOT, PAY, TELL } from '../shared/rules.js';

const KEEP_DAYS = 8, DAY_MS = 86400000;
const two = n => String(n).padStart(2, '0');

/** The calendar day where the server stands, '2026-12-22'. */
export function dayOf(ms) { const d = new Date(ms); return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`; }
/** When the next day begins. */
export function nextDay(ms) { const d = new Date(ms); return new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1).getTime(); }

export function createPay(k, goods) {
  k.db.migrate([
    'CREATE TABLE economy_people (user_id TEXT PRIMARY KEY, earned INTEGER NOT NULL DEFAULT 0) STRICT',
    'CREATE TABLE economy_days (user_id TEXT NOT NULL, day TEXT NOT NULL, source TEXT NOT NULL, coins INTEGER NOT NULL, PRIMARY KEY (user_id, day, source)) STRICT',
    'CREATE TABLE economy_paid (key TEXT PRIMARY KEY, user_id TEXT NOT NULL, at INTEGER NOT NULL) STRICT',
  ]);
  const { db } = k;
  db.run('DELETE FROM economy_days WHERE day < ?', dayOf(k.now() - KEEP_DAYS * DAY_MS));

  const today = userId => Object.fromEntries(db.all('SELECT source, coins FROM economy_days WHERE user_id = ? AND day = ?', userId, dayOf(k.now())).map(r => [r.source, r.coins]));
  const capOf = source => DAY_CAP[source === 'all' ? 'each' : source] ?? DAY_CAP.each;

  /** Accepts 'id', { item, qty } and lists of both. */
  function parcel(items) {
    return [items ?? []].flat().map(x => {
      const { item, qty = 1 } = typeof x === 'string' ? { item: x } : x;
      if (!k.reg.items.has(item)) throw new Error(`economy.reward: there is no item "${item}"`);
      if (!Number.isInteger(qty) || qty < 1) throw new Error(`economy.reward: ${qty} pieces of "${item}" cannot be given`);
      return { item, qty };
    });
  }

  /**
   * reward(userId, { coins, items, once }, reason, key) -> { coins, items, capped, repeated }
   * reason is shown to the player: 'Won the Unwinding Mile'. key like 'race:mile:<run>' pays once, ever; what stands before the first colon is the
   * source that is limited per day. once: true is for prizes a person can win a single time in their life: they need a key and ignore the limits.
   * Coins above the limit are not paid, things are always given.
   */
  function reward(userId, { coins = 0, items = null, once = false, quiet = false } = {}, reason, key) {
    if (!Number.isInteger(coins) || coins < 0) throw new Error(`economy.reward: coins must be a whole number, got ${coins}`);
    if (typeof reason !== 'string' || !reason) throw new Error('economy.reward: the player needs a reason');
    if (once && !key) throw new Error('economy.reward: a prize that ignores the daily limit needs a key');
    const list = parcel(items), source = key?.includes(':') ? key.slice(0, key.indexOf(':')) : 'other';
    const result = db.tx(() => {
      if (key && !db.run('INSERT INTO economy_paid VALUES (?, ?, ?) ON CONFLICT DO NOTHING', key, userId, k.now()).changes) return { coins: 0, items: [], capped: false, repeated: true };
      let pay = coins, full = null;               // full: 'all' or the source, whichever has paid all it can today
      if (!once && pay) {
        const spent = today(userId), all = Object.values(spent).reduce((a, b) => a + b, 0);
        const one = capOf(source) - (spent[source] ?? 0), any = DAY_CAP.all - all;
        pay = Math.max(0, Math.min(pay, one, any));
        if (pay < coins) full = any <= one ? 'all' : source;
        if (pay) db.run('INSERT INTO economy_days VALUES (?, ?, ?, ?) ON CONFLICT DO UPDATE SET coins = coins + excluded.coins', userId, dayOf(k.now()), source, pay);
      }
      if (pay) {
        k.wallet.grant(userId, pay, reason);
        if (!EARN_NOT.test(key ?? '')) db.run('INSERT INTO economy_people VALUES (?, ?) ON CONFLICT DO UPDATE SET earned = earned + excluded.earned', userId, pay);
      }
      const given = [];
      for (const { item, qty } of list) { const stack = goods.give(userId, item, qty, { how: reason }); if (stack) given.push({ item, qty, meta: stack.meta }); }
      return { coins: pay, items: given, capped: pay < coins, repeated: false, full };
    });
    const { full = null } = result;
    delete result.full;
    if (!result.repeated && (result.coins || result.items.length || result.capped)) k.net.toUser(userId, TELL.paid, { coins: result.coins, items: result.items, full, reason, quiet });
    return result;
  }

  // ── what this module pays by itself ─────────────────────────────────────
  const greeted = new Map();                // user id -> day of the last greeting, saves looking it up at every door

  function greet(userId) {
    const day = dayOf(k.now());
    if (greeted.get(userId) === day) return;
    greeted.set(userId, day);
    const first = reward(userId, { coins: PAY.welcome, once: true }, 'Something to start with', `welcome:${userId}`);
    if (first.repeated) reward(userId, { coins: PAY.daily }, 'First visit of the day', `daily:${userId}:${day}`);
    else db.run('INSERT INTO economy_paid VALUES (?, ?, ?) ON CONFLICT DO NOTHING', `daily:${userId}:${day}`, userId, k.now());
  }

  const told = new Map();                   // owner -> [visitor, when]: who came into a world of theirs last, if they have read it
  function visited(world, player) {
    if (world.system || !world.ownerId || world.ownerId === player.id) return;
    const quiet = k.rooms.ofUser(world.ownerId)?.world.id === world.id;            // whoever stands there sees them come
    const { coins } = reward(world.ownerId, { coins: PAY.visitor, quiet }, `${player.name} visited ${world.name}`, `visit:${world.id}:${player.id}:${dayOf(k.now())}`);
    if (coins && !quiet) told.set(world.ownerId, [player.id, k.now()]); else told.delete(world.ownerId);
  }
  /** Has this owner just read, with the coins for it, that this person came into a world of theirs? Then nobody else needs to say so. */
  const toldOf = (ownerId, visitorId) => { const [id, at] = told.get(ownerId) ?? []; return id === visitorId && k.now() - at < 5000; };

  const ownerOf = ref => { const world = typeof ref === 'string' ? k.worlds.get(ref) : ref; return world && !world.system && world.ownerId ? world : null; };

  k.bus.on('room:join', ({ room, player }) => { greet(player.id); visited(room.world, player); });
  k.bus.on('build:first', ({ userId }) => reward(userId, { coins: PAY.built, once: true }, 'Your first block', `build:first:${userId}`));
  k.bus.on('worlds:ignite', ({ world: ref }) => {
    const world = ownerOf(ref);
    if (world) reward(world.ownerId, { coins: PAY.ignite }, `The marquee of ${world.name} is lit`, `ignite:${world.ownerId}:${dayOf(k.now())}`);
  });
  k.bus.on('worlds:like', ({ worldId, userId }) => {
    const world = ownerOf(worldId);
    if (world && world.ownerId !== userId) reward(world.ownerId, { coins: PAY.like }, `Somebody likes ${world.name}`, `like:${world.id}:${userId}`);
  });
  k.bus.on('social:friend', ({ a, b }) => {
    const pair = [a, b].sort().join(':');
    for (const [one, other] of [[a, b], [b, a]]) reward(one, { coins: PAY.friend }, `You and ${k.users.get(other)?.name ?? 'somebody'} are friends`, `friend:${pair}:${one}`);
  });

  k.bus.on('user:remove', ({ user }) => {
    for (const table of ['economy_people', 'economy_days', 'economy_paid']) db.run(`DELETE FROM ${table} WHERE user_id = ?`, user.id);
    told.delete(user.id);
  });

  /** For the money page: what came in today by source, and the limits. */
  const day = userId => ({ sources: today(userId), all: DAY_CAP.all, each: DAY_CAP.each, resets: nextDay(k.now()) });
  /** Coins a source can still pay this player today. */
  const payLeft = (userId, source) => { const spent = today(userId), all = Object.values(spent).reduce((a, b) => a + b, 0); return Math.max(0, Math.min(capOf(source) - (spent[source] ?? 0), DAY_CAP.all - all)); };

  return { reward, day, payLeft, toldOf };
}
