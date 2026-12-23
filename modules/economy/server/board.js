// W11.4: the swap board. What is risky (paying, handing over) lives in offers.js; here are the questions a browser may ask, the board in the
// market, and the news of sales for people who were away.
import { ASK, BOARD, TELL, tradable } from '../shared/rules.js';
import { PAGE, SWAP_BOARD } from '../shared/props-board.js';
import { from, near, stallAt } from './places.js';

const COUNTER_REACH = 7;                         // metres to the middle of a counter somebody buys at
const BEHIND = -1.24;                            // where the board stands in its stall, just in front of the shelf
const AGAIN_MS = 1500;                           // after a line came back, before the news are told: the browser says hello first
const SORT = { new: 'at DESC, rowid DESC', cheap: 'price, at DESC, rowid DESC', dear: 'price DESC, at DESC, rowid DESC' };

const fold = text => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

export function create(eco) {
  const { k, goods, offers } = eco, { db } = k;

  // ── looking ─────────────────────────────────────────────────────────────
  /** The ids of all things that fit, as JSON for SQLite: names live in the registry, not in the table. */
  function things(search, kind) {
    const words = fold(search).split(/\s+/).filter(Boolean);
    return JSON.stringify(k.reg.items.where(def => tradable(def) && (!kind || def.kind === kind) && words.every(w => fold(def.title).includes(w))).map(def => def.id));
  }
  /** Sellers this person has no dealings with, because one of the two blocked the other. */
  function strangers(userId) {
    const blocked = k.tryUse('accounts')?.blocked;
    if (typeof blocked !== 'function') return '[]';
    return JSON.stringify(db.all('SELECT DISTINCT user_id FROM economy_offers WHERE place = ?', BOARD).map(r => r.user_id).filter(id => id !== userId && blocked(userId, id)));
  }

  k.net.on('economy.offers', { schema: ASK['economy.offers'], rate: [40, 10] }, ({ user }, { search = '', kind = '', sort = 'new', mine = false, from: first = 0 }) => {
    const rows = mine
      ? db.all(`SELECT * FROM economy_offers WHERE place = ? AND user_id = ? ORDER BY ${SORT[sort]} LIMIT ? OFFSET ?`, BOARD, user.id, PAGE + 1, first)
      : db.all(`SELECT * FROM economy_offers WHERE place = ? AND item IN (SELECT value FROM json_each(?)) AND user_id NOT IN (SELECT value FROM json_each(?))
          ORDER BY ${SORT[sort]} LIMIT ? OFFSET ?`, BOARD, things(search, kind), strangers(user.id), PAGE + 1, first);
    // pay and give: a sentence when this person cannot buy or sell yet, so that nobody fills in a form for nothing
    return { offers: rows.slice(0, PAGE).map(row => offers.view(row, user.id)), more: rows.length > PAGE, pay: goods.mayPay(user.id), give: goods.mayGive(user.id) };
  });

  /** worth: what was really paid lately, or null. free: how many of yours are not offered anywhere yet. */
  k.net.on('economy.worth', { schema: ASK['economy.worth'], rate: [40, 10] }, ({ user }, { item }) => {
    const taken = db.get('SELECT coalesce(sum(qty), 0) AS n FROM economy_offers WHERE user_id = ? AND item = ?', user.id, item).n;
    return { worth: offers.worth(item), free: Math.max(0, k.inventory.count(user.id, item) - taken) };
  });

  // ── dealing ─────────────────────────────────────────────────────────────
  k.net.on('economy.offer', { schema: ASK['economy.offer'], rate: [15, 10] }, ({ user }, { stack, qty, price }) => ({ offer: offers.put(user.id, BOARD, { stack, qty, price }) }));

  k.net.on('economy.withdraw', { schema: ASK['economy.withdraw'], rate: [20, 10] }, ({ user }, { offer }) => { offers.withdraw(user.id, offer); return {}; });

  k.net.on('economy.take', { schema: ASK['economy.take'], rate: [15, 10], room: true }, ({ user, room, player }, { offer, price }) => {
    const place = offers.get(offer)?.place;
    if (place?.startsWith('prop:')) {            // a counter sells only to people who stand at it
      const prop = room.props.get(place.slice(5));
      if (!prop) k.fail('That counter is in another world.');
      if (!near(player, prop, COUNTER_REACH)) k.fail('Step up to the counter first.');
    }
    return offers.take(user.id, offer, price);
  });

  // ── the board in the market ─────────────────────────────────────────────
  function furnish(room) {
    const stall = stallAt(room, 'board');
    if (stall && !room.props.all(SWAP_BOARD).some(p => p.data.hang)) room.props.add({ type: SWAP_BOARD, ...from(stall, 0, 0, BEHIND), data: { hang: true } }, { save: false });
  }
  k.bus.on('room:open', ({ room }) => furnish(room));

  // ── sales while somebody was away ───────────────────────────────────────
  /** Told exactly once: when the message cannot leave, the sales stay untold and wait for the next time. */
  function tell(userId) {
    if (!k.users.isOnline(userId)) return;
    const unheard = new Error('nobody listens');
    try {
      db.tx(() => {
        const sales = offers.news(userId);
        if (sales.length && !k.net.toUser(userId, TELL.sold, { sales, away: true })) throw unheard;
      });
    } catch (err) { if (err !== unheard) throw err; }
  }
  k.bus.on('room:join', ({ player }) => tell(player.id));
  // A line that broke for a few seconds keeps its place in the room, so nobody joins; something may have been sold in between.
  k.bus.on('user:online', ({ user }) => { if (k.rooms.playerOf(user.id)) k.after(AGAIN_MS, () => tell(user.id)); });

  return { start() { k.rooms.all().forEach(furnish); } };
}
