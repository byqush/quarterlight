// Offers of players: on the swap board, or at a counter in somebody's world. What is offered stays in the bag of its owner until the moment it is
// paid, so nothing can get lost between two places. When the owner gives it away otherwise, the offer shrinks or disappears.
import { BOARD, OFFERS, PRICE_MAX, TELL, boardFee, tradable } from '../shared/rules.js';

const KEEP_SALES = 400;                          // days

export function createOffers(k, goods) {
  k.db.migrate([
    `CREATE TABLE economy_offers (id TEXT PRIMARY KEY, user_id TEXT NOT NULL, place TEXT NOT NULL, item TEXT NOT NULL, qty INTEGER NOT NULL CHECK (qty > 0),
      price INTEGER NOT NULL CHECK (price > 0), stack TEXT, at INTEGER NOT NULL) STRICT`,
    'CREATE INDEX economy_offers_place ON economy_offers (place, at)',
    'CREATE INDEX economy_offers_user ON economy_offers (user_id, item)',
    `CREATE TABLE economy_sales (id INTEGER PRIMARY KEY AUTOINCREMENT, item TEXT NOT NULL, no INTEGER, qty INTEGER NOT NULL, price INTEGER NOT NULL, fee INTEGER NOT NULL,
      seller TEXT NOT NULL, buyer TEXT NOT NULL, place TEXT NOT NULL, told INTEGER NOT NULL DEFAULT 0, at INTEGER NOT NULL) STRICT`,
    'CREATE INDEX economy_sales_item ON economy_sales (item, at)',
    'CREATE INDEX economy_sales_seller ON economy_sales (seller, told)',
  ]);
  const { db } = k;
  db.run('DELETE FROM economy_sales WHERE at < ? AND told = 1', k.now() - KEEP_SALES * 86400000);

  const single = def => (def?.stack ?? 1) === 1;
  const rowOf = id => db.get('SELECT * FROM economy_offers WHERE id = ?', id) ?? null;
  const watchers = new Set();
  /** The swap board concerns everybody, a counter only those who stand in its world. */
  function changed(place) {
    if (place === BOARD) k.net.toAll(TELL.offers, { place });
    for (const fn of watchers) fn(place);
  }
  /** The goods of an offer as lots, or null when the owner has not enough of them any more. Things with a number are offered by their own id. */
  function lotsOf(row) {
    if (!row.stack) return goods.gather(row.user_id, row.item, row.qty);
    const stack = k.inventory.get(row.stack);
    return stack?.userId === row.user_id ? [{ stack: stack.id, qty: 1 }] : null;
  }

  /** What a browser may see of an offer. */
  function view(row, forUser = null) {
    const seller = k.users.get(row.user_id);
    return {
      id: row.id, item: row.item, qty: row.qty, price: row.price, place: row.place, at: row.at, mine: row.user_id === forUser,
      meta: row.stack ? k.inventory.get(row.stack)?.meta ?? null : null, seller: { id: row.user_id, name: seller?.name ?? 'somebody', color: seller?.color ?? '#8d8799' },
    };
  }

  /** place: BOARD or 'prop:<id>'. price is for the whole lot. Returns the offer. */
  function put(userId, place, { stack: id, qty, price }) {
    const stack = k.inventory.get(id), def = goods.defOf(stack?.item), most = place === BOARD ? OFFERS.board : OFFERS.counter;
    if (!stack || stack.userId !== userId) k.fail('You do not have that any more.');
    if (!tradable(def)) k.fail(`${def?.title ?? 'That'} cannot be sold.`);
    if (!Number.isInteger(price) || price < 1 || price > PRICE_MAX) k.fail(`A price is a whole number from 1 to ${PRICE_MAX.toLocaleString('en-US')}.`);
    const no = goods.mayGive(userId);
    if (no) k.fail(no);
    const row = db.tx(() => {
      if (db.get('SELECT count(*) AS n FROM economy_offers WHERE user_id = ? AND place = ?', userId, place).n >= most) k.fail(`You can have ${most} offers here at a time. Take one back first.`);
      if (single(def) && db.get('SELECT 1 FROM economy_offers WHERE stack = ?', id)) k.fail('That is already for sale.');
      const taken = db.get('SELECT coalesce(sum(qty), 0) AS n FROM economy_offers WHERE user_id = ? AND item = ? AND stack IS NULL', userId, stack.item).n;
      if (!single(def) && k.inventory.count(userId, stack.item) - taken < qty) k.fail('You do not have that many left to offer.');
      const offer = k.uid('o');
      db.run('INSERT INTO economy_offers VALUES (?, ?, ?, ?, ?, ?, ?, ?)', offer, userId, place, stack.item, single(def) ? 1 : qty, price, single(def) ? id : null, k.now());
      return rowOf(offer);
    });
    changed(place);
    return view(row, userId);
  }

  function withdraw(userId, offerId) {
    const row = rowOf(offerId);
    if (!row) return;
    if (row.user_id !== userId) k.fail('That offer belongs to somebody else.');
    db.run('DELETE FROM economy_offers WHERE id = ?', offerId);
    changed(row.place);
  }

  /** Coins and goods change places in one step or not at all. price must be what the buyer saw. */
  function take(buyer, offerId, price) {
    const row = rowOf(offerId);
    if (!row) k.fail('Somebody was faster, or it was taken back.');
    if (row.user_id === buyer) k.fail('That is your own offer.');
    if (row.price !== price) k.fail('The price has changed. Look again.');
    if (k.tryUse('accounts')?.blocked?.(buyer, row.user_id)) k.fail('Somebody was faster, or it was taken back.');
    const no = goods.mayPay(buyer);
    if (no) k.fail(no);
    const lots = lotsOf(row), def = goods.defOf(row.item);
    if (!lots) { db.run('DELETE FROM economy_offers WHERE id = ?', offerId); changed(row.place); k.fail('Its owner does not have it any more.'); }
    const fee = row.place === BOARD ? boardFee(price) : 0, piece = row.stack ? k.inventory.get(row.stack).meta?.no ?? null : null;
    const name = `${row.qty > 1 ? `${row.qty} × ` : ''}${def?.title ?? row.item}`;
    const sale = db.tx(() => {
      db.run('DELETE FROM economy_offers WHERE id = ?', offerId);        // first, so that handing over does not look like the goods went elsewhere
      if (!k.wallet.transfer(buyer, row.user_id, price, name)) k.fail(`You need ${price - k.wallet.balance(buyer)} more coins for that.`);
      if (fee) k.wallet.spend(row.user_id, fee, `The board keeps ${fee} of ${price}`);
      goods.handOver(row.user_id, buyer, lots, 'bought');
      return db.run('INSERT INTO economy_sales (item, no, qty, price, fee, seller, buyer, place, told, at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, ?)',
        row.item, piece, row.qty, price, fee, row.user_id, buyer, row.place, k.now()).lastInsertRowid;
    });
    // only what really left for the seller counts as told, otherwise it is news for the next visit
    const heard = k.net.toUser(row.user_id, TELL.sold, { sales: [{ item: row.item, qty: row.qty, price, fee, buyer: k.users.get(buyer)?.name ?? 'somebody' }], away: false });
    if (heard) db.run('UPDATE economy_sales SET told = 1 WHERE id = ?', sale);
    changed(row.place);
    k.bus.emit('economy:sale', { itemId: row.item, qty: row.qty, price, from: row.user_id, to: buyer });
    return { item: row.item, qty: row.qty, price };
  }

  /** Offers of one place, newest first. */
  const at = (place, forUser = null) => db.all('SELECT * FROM economy_offers WHERE place = ? ORDER BY at DESC', place).map(r => view(r, forUser));
  const byUser = userId => db.all('SELECT * FROM economy_offers WHERE user_id = ? ORDER BY at DESC', userId).map(r => view(r, userId));
  function clear(place) { if (db.run('DELETE FROM economy_offers WHERE place = ?', place).changes) changed(place); }

  /** What was really paid for one piece: { sold, low, high, average, last } of the last 30 days, or null when none was sold. */
  function worth(itemId) {
    const r = db.get('SELECT sum(qty) AS sold, min(price * 1.0 / qty) AS low, max(price * 1.0 / qty) AS high, sum(price) * 1.0 / sum(qty) AS average FROM economy_sales WHERE item = ? AND at > ?', itemId, k.now() - 30 * 86400000);
    if (!r?.sold) return null;
    const last = db.get('SELECT price, qty, at FROM economy_sales WHERE item = ? ORDER BY id DESC LIMIT 1', itemId), whole = v => Math.max(1, Math.round(v));
    return { sold: r.sold, low: whole(r.low), high: whole(r.high), average: whole(r.average), last: { price: whole(last.price / last.qty), at: last.at } };
  }

  /** Sales somebody has not heard of, because they were away; they count as told afterwards. */
  function news(userId) {
    const rows = db.all('SELECT item, qty, price, fee, buyer FROM economy_sales WHERE seller = ? AND told = 0 ORDER BY id', userId);
    if (rows.length) db.run('UPDATE economy_sales SET told = 1 WHERE seller = ? AND told = 0', userId);
    return rows.map(r => ({ ...r, buyer: k.users.get(r.buyer)?.name ?? 'somebody' }));
  }

  // An offer never promises more than its owner has.
  k.bus.on('item:remove', ({ userId, item }) => {
    let have = k.inventory.count(userId, item);
    const places = new Set(), down = [];
    for (const row of db.all('SELECT * FROM economy_offers WHERE user_id = ? AND item = ? ORDER BY at', userId, item)) {
      const ok = row.stack ? k.inventory.get(row.stack)?.userId === userId : row.qty <= have;
      if (!row.stack && ok) have -= row.qty;
      if (ok) continue;
      db.run('DELETE FROM economy_offers WHERE id = ?', row.id);
      places.add(row.place);
      down.push(row);
    }
    places.forEach(changed);
    if (down.length) k.net.toUser(userId, 'notice', { kind: 'info', text: `${goods.defOf(item)?.title ?? 'Something'} is no longer for sale: you do not have as many as you offered. ${down.length > 1 ? `${down.length} offers were` : 'The offer was'} taken down.` });
  });

  // Nor does it promise something else than what hangs there: a hat that was dyed, or is plain again, needs a new slip. Its new id refuses every click meant for the old one.
  k.bus.on('avatars:dye', ({ userId, stack }) => {
    const row = stack && db.get('SELECT * FROM economy_offers WHERE stack = ? AND user_id = ?', stack, userId);
    if (!row) return;
    db.run('DELETE FROM economy_offers WHERE id = ?', row.id);
    changed(row.place);
    k.net.toUser(userId, 'notice', { kind: 'info', text: `${goods.defOf(row.item)?.title ?? 'Something'} is no longer for sale: it looks different now, and buyers get what they saw. You can offer it again as it is.` });
  });

  k.bus.on('user:remove', ({ user }) => {
    for (const { place } of db.all('SELECT DISTINCT place FROM economy_offers WHERE user_id = ?', user.id)) { db.run('DELETE FROM economy_offers WHERE user_id = ? AND place = ?', user.id, place); changed(place); }
  });

  return { put, withdraw, take, at, byUser, clear, worth, news, get: rowOf, view, /** fn(place) after every change of what is offered there. */ watch: fn => { watchers.add(fn); } };
}
