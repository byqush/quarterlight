// W11.2: shops with daily stock. A shop is only a list of goods; where somebody stands when it opens is remembered, and nobody buys from afar.
// What is on the shelf of a daily shop is chosen once per day and written down, so it is the same for everybody, also after a restart.
import { rng } from '../../../shared/rng.js';
import { ASK, TELL, priceOf } from '../shared/rules.js';
import { SHOP_REACH } from '../shared/props-shops.js';
import { dayOf, nextDay } from './pay.js';
import { createStalls } from './stalls.js';
import { createCounters } from './counter.js';

const KEEP_DAYS = 8, DAY_MS = 86400000;
const LOOK_AT_CLOCK = 5000;                      // ms between two looks whether a new day has begun
const PROP = 'prop:';                            // a shop id that begins like this is a counter

const whole = n => Number.isInteger(n) && n > 0;
const byId = (a, b) => (a.item < b.item ? -1 : a.item > b.item ? 1 : 0);

export function create(eco) {
  const { k, goods } = eco, { db } = k, shops = new Map();
  const opened = new Map();                      // user id -> { shop, room, x, y, z }: the last shop somebody opened, and where
  const changed = new Set(), warned = new Set();
  let today = null;
  db.migrate([
    'CREATE TABLE economy_shelf (shop TEXT NOT NULL, day TEXT NOT NULL, goods TEXT NOT NULL, PRIMARY KEY (shop, day)) STRICT',
    'CREATE TABLE economy_sold (shop TEXT NOT NULL, day TEXT NOT NULL, what TEXT NOT NULL, n INTEGER NOT NULL, PRIMARY KEY (shop, day, what)) STRICT',
  ]);

  /**
   * { id, title, blurb, sells: [{ item, price?, qty?, left? }] or () => [...], daily?, pay?, mix? }
   *   price of one sale, qty pieces per sale, left sales per day for everybody together
   *   daily: that many of the goods are on the shelf each day       pay: an item that is taken instead of coins
   *   mix: def => text, a daily shelf holds at most two things with the same answer as long as there are others
   */
  function shop(def) {
    if (typeof def?.id !== 'string' || !def.id || def.id.length > 80 || def.id.startsWith(PROP)) throw new Error(`economy.shop: "${def?.id}" is not a good id`);
    if (typeof def.title !== 'string' || !def.title) throw new Error(`economy.shop: "${def.id}" needs a title`);
    if (!Array.isArray(def.sells) && typeof def.sells !== 'function') throw new Error(`economy.shop: "${def.id}" needs a list of goods in sells`);
    if (def.daily !== undefined && !whole(def.daily)) throw new Error(`economy.shop: daily of "${def.id}" must be a whole number`);
    if (shops.has(def.id)) throw new Error(`economy.shop: "${def.id}" exists already`);
    shops.set(def.id, def);
    return def;
  }

  // ── the shelf ───────────────────────────────────────────────────────────
  /** One name for one kind of sale: three relays at a time are something else than one. */
  const keyOf = g => (g.qty > 1 ? `${g.item}*${g.qty}` : g.item);

  function catalogue(def) {
    const out = [];
    for (const g of typeof def.sells === 'function' ? def.sells() ?? [] : def.sells) {
      const item = goods.defOf(g.item), price = g.price ?? priceOf(item), qty = g.qty ?? 1, left = g.left ?? null;
      if (item && whole(price) && whole(qty) && (left === null || whole(left))) { out.push({ item: g.item, price, qty, left }); continue; }
      const what = `${def.id} ${g.item}`;
      if (!warned.has(what)) { warned.add(what); k.log.warn(`the shop "${def.id}" cannot sell "${g.item}": ${item ? 'price, qty and left must be whole numbers' : 'there is no such item'}`); }
    }
    return out;
  }

  /** Sorted first, so the choice does not depend on the order in which modules were loaded. */
  function choose(def, list, day) {
    const pile = rng(def.id + day).shuffle([...list].sort(byId)), taken = new Map(), first = [], rest = [];
    for (const g of pile) {
      const kind = def.mix ? def.mix(goods.defOf(g.item)) : g.item, n = taken.get(kind) ?? 0;
      taken.set(kind, n + 1);
      (n < 2 ? first : rest).push(g);
    }
    return [...first, ...rest].slice(0, def.daily).sort((a, b) => a.price - b.price || byId(a, b));
  }

  function shelf(def, day) {
    if (!def.daily) return catalogue(def);
    const row = db.get('SELECT goods FROM economy_shelf WHERE shop = ? AND day = ?', def.id, day);
    if (row) return JSON.parse(row.goods).filter(g => goods.defOf(g.item));
    const list = choose(def, catalogue(def), day);
    if (list.length) db.run('INSERT INTO economy_shelf VALUES (?, ?, ?)', def.id, day, JSON.stringify(list));       // an empty shelf may still fill today
    return list;
  }

  /** How often this can still be sold today; null when there is no end to it. */
  function leftOf(def, g, day) {
    const edition = goods.left(g.item);
    if (g.left === null) return Number.isFinite(edition) ? edition : null;
    const sold = db.get('SELECT n FROM economy_sold WHERE shop = ? AND day = ? AND what = ?', def.id, day, keyOf(g))?.n ?? 0;
    return Math.max(0, Math.min(edition, g.left - sold));
  }

  /** What a browser gets to see. */
  function view(shopId) {
    const def = shops.get(shopId);
    if (!def) k.fail('This shop is closed.');
    const now = k.now(), day = dayOf(now);
    const offers = shelf(def, day).map(g => ({ offer: `${day}/${keyOf(g)}`, item: g.item, qty: g.qty, price: g.price, left: leftOf(def, g, day) }));
    return { shop: def.id, title: def.title, blurb: def.blurb ?? '', pay: def.pay ?? null, until: def.daily || offers.some(o => o.left !== null) ? nextDay(now) : null, offers };
  }

  // ── who stands where ────────────────────────────────────────────────────
  const look = (player, shopId) => (shopId.startsWith(PROP) ? counters.view(player, shopId.slice(PROP.length)) : view(shopId));

  function open(player, shopId) {
    const seen = look(player, shopId);
    opened.set(player.id, { shop: shopId, room: player.room.key, x: player.x, y: player.y, z: player.z });
    player.send(TELL.shop, seen);
  }

  /** Throws a sentence unless this player opened that shop and still stands there. */
  function standing(player, shopId) {
    const at = opened.get(player.id);
    if (at?.shop !== shopId || at.room !== player.room.key) k.fail('Walk up to the counter first.');
    if (Math.hypot(player.x - at.x, player.y - at.y, player.z - at.z) > SHOP_REACH) k.fail('You have walked away from the counter. Go back to buy something.');
  }
  k.bus.on('room:leave', ({ player }) => { opened.delete(player.id); });

  /** Tells the models and everybody who has this shop open that something on the shelf is different. */
  function tell(shopId, except = null) {
    for (const fn of changed) fn(shopId);
    const place = `shop:${shopId}`;
    k.net.toUsers([...opened].filter(([id, at]) => at.shop === shopId && id !== except).map(([id]) => id), TELL.offers, { place });
  }

  // ── buying ──────────────────────────────────────────────────────────────
  /** Takes n sales off the shelf of today. False when there are not that many. */
  function takeOff(def, g, day, n) {
    if (g.left === null) return true;
    if (n > g.left) return false;
    return db.run('INSERT INTO economy_sold VALUES (?, ?, ?, ?) ON CONFLICT DO UPDATE SET n = n + excluded.n WHERE n + excluded.n <= ?', def.id, day, keyOf(g), n, g.left).changes > 0;
  }

  function pay(def, user, price, what) {
    if (!def.pay) {
      if (!k.wallet.spend(user.id, price, `${what}, ${def.title}`)) k.fail(`You need ${price - k.wallet.balance(user.id)} more coins for that.`);
      return;
    }
    if (!k.inventory.remove(user.id, def.pay, price)) k.fail(`That costs ${price} × ${goods.defOf(def.pay)?.title ?? 'something you do not have'}. You have ${k.inventory.count(user.id, def.pay)}.`);
  }

  k.net.on('economy.buy', { schema: ASK['economy.buy'], rate: [20, 5], room: true }, ({ user, player }, { shop: id, offer, qty, price }) => {
    standing(player, id);
    const def = shops.get(id), day = dayOf(k.now());
    if (!def) k.fail('This shop is closed.');
    if (!offer.startsWith(`${day}/`)) k.fail('A new day has begun and the shelves have changed. Have another look.');
    const g = shelf(def, day).find(x => `${day}/${keyOf(x)}` === offer);
    if (!g) k.fail('That is not on the shelf any more.');
    if (price !== g.price * qty) k.fail('The price has changed. Look again before you buy.');
    const item = goods.defOf(g.item), pieces = qty * g.qty;
    if (item.kind === 'artifact' && pieces > 1) k.fail('Every one of these has its own number. Buy them one at a time.');
    const stack = db.tx(() => {
      const left = leftOf(def, g, day);
      if (left === 0) k.fail(goods.left(g.item) === 0 ? 'The last one there will ever be has just been sold.' : 'Sold out for today. New stock comes at midnight.');
      if (!takeOff(def, g, day, qty) || (left !== null && qty > left)) k.fail(`Only ${left} left today.`);
      pay(def, user, price, pieces > 1 ? `${pieces} × ${item.title}` : item.title);
      return goods.give(user.id, g.item, pieces, { how: `bought at ${def.title}` }) ?? k.fail('The last one there will ever be has just been sold.');
    });
    k.bus.emit('economy:buy', { userId: user.id, item: g.item, qty: pieces, coins: def.pay ? 0 : price });
    if (g.left !== null || item.kind === 'artifact') tell(id, user.id);
    return { item: g.item, qty: pieces, price, meta: stack.meta, shop: view(id) };
  });

  k.net.on('economy.shop', { schema: ASK['economy.shop'], rate: [30, 5], room: true }, ({ player }, { shop: id }) => {
    standing(player, id);
    return look(player, id);
  });

  // ── midnight ────────────────────────────────────────────────────────────
  function turnPage() {
    const day = dayOf(k.now());
    if (day === today) return;
    const first = today === null, old = dayOf(k.now() - KEEP_DAYS * DAY_MS);
    today = day;
    for (const table of ['economy_shelf', 'economy_sold']) db.run(`DELETE FROM ${table} WHERE day < ?`, old);
    if (!first) for (const id of shops.keys()) tell(id);
  }

  const counters = createCounters(eco, { standing });
  const stalls = createStalls(eco, { shop, open, view, onChange: fn => changed.add(fn) });
  return {
    shop, open, view, turnPage,
    start() {
      turnPage();
      k.every(LOOK_AT_CLOCK, turnPage);
      stalls.start();
    },
  };
}
