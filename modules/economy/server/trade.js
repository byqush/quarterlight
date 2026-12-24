// W11.4: trading face to face. A table between two people exists only in memory. Until the last moment everything stays with its owner; then all of
// it changes hands in one transaction, or nothing does. So whatever breaks in between, a line, a browser or the server, nothing can be lost or doubled.
import { ASK, TELL, TRADE, tradable } from '../shared/rules.js';

const ANSWER_MS = 30000, COUNT_MS = 3000, LOOK_MS = 500;
const PAUSE_MS = 20000;                          // after a no, before the same person may ask the same person again
const RECALL_MS = 300000;                        // how long a page that was cut off may ask how its trade ended
const NOTHING = 'Nothing changed hands.';

export function create(eco) {
  const { k, goods } = eco, trades = new Map(), refused = new Map();
  const ended = new Map();                       // trade id -> { people, done, at }: tables of the last minutes

  // { id, people: [who asked, who was asked], open, until, version, closes, stop, sides: Map(user id -> { lots: [{ stack, item, qty, look }], coins, ready }) }
  // look: what the thing was like when it was put down. A dyed hat that is plain again is not what the other one agreed to.
  const nameOf = id => k.users.get(id)?.name ?? 'Somebody';
  const faceOf = id => { const u = k.users.get(id); return { id, name: u?.name ?? 'Somebody', color: u?.color ?? '#8d8799' }; };
  const otherOf = (t, id) => (t.people[0] === id ? t.people[1] : t.people[0]);
  const ofUser = id => [...trades.values()].filter(t => t.people.includes(id));
  const tableOf = id => ofUser(id).find(t => t.open) ?? null;
  const titleOf = item => goods.defOf(item)?.title ?? 'Something';
  const lookOf = stack => JSON.stringify(stack?.meta ?? null);
  const reachable = (to, from) => k.tryUse('accounts')?.allows?.(to, 'trade', from) ?? true;

  /** Why two people cannot sit at one table, or null. */
  function apart(a, b) {
    const p = k.rooms.playerOf(a), q = k.rooms.playerOf(b);
    if (!p || !q || p.room !== q.room || !k.users.isOnline(a) || !k.users.isOnline(b)) return 'gone';
    return Math.hypot(p.x - q.x, p.y - q.y, p.z - q.z) > TRADE.metres ? 'far' : null;
  }

  // ── what the two of them see ────────────────────────────────────────────
  const show = side => ({ lots: side.lots.map(({ stack, item, qty }) => ({ stack, item, qty, meta: k.inventory.get(stack)?.meta ?? null })), coins: side.coins, ready: side.ready });
  /** give: a sentence when this person cannot hand over anything yet. other.may: whether the other one can. note: why the table changed by itself. */
  function push(t, note = null) {
    for (const id of t.people) {
      const other = otherOf(t, id), give = goods.mayGive(id);
      t.sides.get(id).no = give;
      k.net.toUser(id, TELL.trade, { trade: t.id, version: t.version, you: show(t.sides.get(id)), other: { ...show(t.sides.get(other)), ...faceOf(other), may: !goods.mayGive(other) }, closes: t.closes, give, note });
    }
  }
  /** Ends a trade or a question. reason: a sentence for both, or a function from user id to sentence or null. */
  function end(t, reason, done = false) {
    if (!trades.delete(t.id)) return;
    t.stop?.();
    if (t.open) ended.set(t.id, { people: t.people, done, at: k.now() });
    for (const id of t.people) k.net.toUser(id, TELL.over, { trade: t.id, done, reason: typeof reason === 'function' ? reason(id) : reason });
  }
  /** Somebody goes away: every table and every question of theirs ends, and the others learn why. */
  function quit(userId, why) {
    for (const t of ofUser(userId)) end(t, id => (id === userId ? null : t.open ? `${nameOf(userId)} ${why} ${NOTHING}` : t.people[0] === id ? `${nameOf(userId)} is not here any more.` : null));
  }

  /** Every change of the table puts out both lamps and stops the countdown. */
  function touch(t) {
    t.version++;
    t.stop?.();
    t.stop = t.closes = null;
    for (const side of t.sides.values()) side.ready = false;
  }
  function begin(t) {
    for (const id of t.people) for (const q of ofUser(id)) if (q !== t) end(q, reader => (reader === q.people[0] && reader !== id ? `${nameOf(id)} is trading with somebody else now.` : null));
    t.open = true;
    push(t);
  }

  /** The table of this message, which must be one of the sender's. */
  function need(id, userId, open = true) {
    const t = trades.get(id);
    if (!t?.people.includes(userId) || t.open !== open) k.fail(open ? 'This trade is over.' : 'That question is not open any more.');
    return t;
  }

  // ── asking ──────────────────────────────────────────────────────────────
  k.net.on('economy.trade', { schema: ASK['economy.trade'], rate: [10, 30], room: true }, ({ user }, { user: to }) => {
    if (to === user.id) k.fail('It takes two to trade.');
    const why = apart(user.id, to), name = nameOf(to);
    if (why === 'gone') k.fail('That person is not here any more.');
    if (!reachable(to, user.id)) k.fail(`${name} cannot be reached.`);
    if (why === 'far') k.fail(`Step closer to ${name} first.`);
    if (tableOf(user.id)) k.fail('Finish the trade you are in first.');
    if (tableOf(to)) k.fail(`${name} is trading with somebody else right now.`);
    const asked = ofUser(user.id), back = asked.find(t => t.people[0] === to);
    if (back) { begin(back); return { trade: back.id, open: true }; }                    // they had asked for the same
    // a table where neither can put anything down is no table: say what is missing before anybody is asked
    const mine = goods.mayGive(user.id), may = { from: !mine, to: !goods.mayGive(to) };
    if (!may.from && !may.to) return { trade: null, open: false, name, why: mine };
    const again = asked.find(t => t.people[1] === to);
    if (again) return { trade: again.id, open: false, until: again.until, may, why: mine };
    if ((refused.get(`${user.id}|${to}`) ?? 0) > k.now()) k.fail(`${name} said no a moment ago. Give it a little time.`);
    for (const t of asked) if (t.people[0] === user.id) end(t, null);                    // one question at a time
    const side = () => ({ lots: [], coins: 0, ready: false, no: null });      // no: why this person cannot give yet, as last told
    const t = { id: k.uid('t'), people: [user.id, to], open: false, until: k.now() + ANSWER_MS, version: 0, closes: null, stop: null, sides: new Map([[user.id, side()], [to, side()]]) };
    trades.set(t.id, t);
    k.net.toUser(to, TELL.asked, { trade: t.id, from: faceOf(user.id), until: t.until, may });
    return { trade: t.id, open: false, until: t.until, may, why: mine };
  });

  k.net.on('economy.trade-answer', { schema: ASK['economy.trade-answer'], rate: [20, 10], room: true }, ({ user }, { trade, yes }) => {
    const t = need(trade, user.id, false), asker = t.people[0];
    if (asker === user.id) k.fail('The other one has to answer that.');
    if (!yes) {
      refused.set(`${asker}|${user.id}`, k.now() + PAUSE_MS);
      end(t, id => (id === asker ? `${user.name} would rather not trade now.` : null));
      return {};
    }
    const why = apart(asker, user.id);
    if (why) { end(t, id => (id === asker ? `You and ${user.name} are too far apart.` : null)); k.fail(why === 'far' ? `${nameOf(asker)} is too far away now.` : `${nameOf(asker)} is not here any more.`); }
    if (tableOf(user.id)) k.fail('Finish the trade you are in first.');
    begin(t);
    return {};
  });

  /** Answers how the table ended: done true or false, null when nobody knows any more. A page whose line broke in the middle asks this way as well. */
  k.net.on('economy.trade-leave', { schema: ASK['economy.trade-leave'], rate: [20, 10] }, ({ user }, { trade }) => {
    const t = trades.get(trade);
    if (t?.people.includes(user.id)) end(t, id => (id !== user.id && t.open ? `${user.name} stepped away from the table. ${NOTHING}` : null));
    const past = ended.get(trade);
    return { done: past?.people.includes(user.id) ? past.done : null };
  });

  // ── the table ───────────────────────────────────────────────────────────
  k.net.on('economy.trade-put', { schema: ASK['economy.trade-put'], rate: [60, 10] }, ({ user }, { trade, lots, coins }) => {
    const t = need(trade, user.id), side = t.sides.get(user.id), want = new Map(), next = [];
    const no = lots.length || coins ? goods.mayGive(user.id) : null;
    if (no) k.fail(no);
    for (const { stack, qty } of lots) want.set(stack, (want.get(stack) ?? 0) + qty);    // the same thing twice is one lot
    for (const [id, qty] of want) {
      const stack = k.inventory.get(id), def = goods.defOf(stack?.item);
      if (!stack || stack.userId !== user.id || stack.qty < qty) k.fail('You do not have that many any more.');
      if (!tradable(def)) k.fail(`${def?.title ?? 'That'} cannot change hands.`);
      next.push({ stack: id, item: stack.item, qty, look: lookOf(stack) });
    }
    if (coins > k.wallet.balance(user.id)) k.fail(`You have only ${k.wallet.balance(user.id)} coins.`);
    side.lots = next;
    side.coins = coins;
    touch(t);
    push(t);
    return { version: t.version };
  });

  k.net.on('economy.trade-ready', { schema: ASK['economy.trade-ready'], rate: [30, 10] }, ({ user }, { trade, version, ready }) => {
    const t = need(trade, user.id), sides = [...t.sides.values()];
    if (ready && version !== t.version) k.fail('The table has changed. Look again.');
    if (ready && sides.every(s => !s.lots.length && !s.coins)) k.fail('There is nothing on the table yet.');
    const side = t.sides.get(user.id);
    if (side.ready === ready) return {};
    side.ready = ready;
    t.stop?.();
    t.stop = t.closes = null;
    if (sides.every(s => s.ready)) { t.closes = k.now() + COUNT_MS; t.stop = k.after(COUNT_MS, () => finish(t)); }
    push(t);
    return {};
  });

  /** What somebody promised and does not have any more, or not like that, as a sentence, or null. */
  function missing(t, userId) {
    const { lots, coins } = t.sides.get(userId);
    for (const { stack: id, item, qty, look } of lots) {
      const stack = k.inventory.get(id);
      if (!stack || stack.userId !== userId || stack.qty < qty) return `${nameOf(userId)} does not have ${qty > 1 ? `${qty} × ` : ''}${titleOf(item)} any more.`;
      if (lookOf(stack) !== look) return `${nameOf(userId)} has changed ${titleOf(item)}.`;
    }
    return k.wallet.balance(userId) < coins ? `${nameOf(userId)} does not have ${coins} coins any more.` : null;
  }

  /** The three seconds are over. Everything is looked at once more, both sides first, so that nobody can pay with what the other one just gave. */
  function finish(t) {
    if (trades.get(t.id) !== t || !t.closes) return;
    const why = apart(...t.people), [a, b] = t.people;
    if (why) { end(t, `You two are not standing together any more. ${NOTHING}`); return; }
    trades.delete(t.id);                                     // before the swap: from here on what leaves a bag is no surprise
    try {
      k.db.tx(() => {
        for (const id of t.people) { const gone = missing(t, id); if (gone) k.fail(gone); }
        for (const [from, to] of [[a, b], [b, a]]) {
          const { lots, coins } = t.sides.get(from);
          if (!lots.length && !coins) continue;
          if (goods.mayGive(from)) k.fail(`${nameOf(from)} cannot hand things over yet.`);
          goods.handOver(from, to, lots.map(({ stack, qty }) => ({ stack, qty })), 'traded');
          if (!k.wallet.transfer(from, to, coins, `Trade between ${nameOf(a)} and ${nameOf(b)}`)) k.fail(`${nameOf(from)} does not have ${coins} coins any more.`);
        }
      });
    } catch (err) {
      if (!err?.expose) k.log.error('a trade could not be finished:', err);
      trades.set(t.id, t);
      end(t, `${err?.expose ? err.message : 'Something went wrong with the swap.'} ${NOTHING}`);
      return;
    }
    trades.set(t.id, t);
    end(t, null, true);
  }

  // ── what can come in between ────────────────────────────────────────────
  /** Something was used up, sold, spent or dyed elsewhere. While both are ready that ends the trade; before, the table shows what is left, and how it looks now. */
  function recheck(userId) {
    const t = tableOf(userId), gone = t && missing(t, userId);
    if (!gone) return;
    if (t.closes) { end(t, `${gone} ${NOTHING}`); return; }
    const side = t.sides.get(userId);
    side.lots = side.lots.flatMap(lot => {
      const stack = k.inventory.get(lot.stack), qty = stack?.userId === userId ? Math.min(lot.qty, stack.qty) : 0;
      return qty ? [{ ...lot, qty, look: lookOf(stack) }] : [];
    });
    side.coins = Math.min(side.coins, k.wallet.balance(userId));
    touch(t);
    push(t, gone);
  }
  for (const event of ['item:remove', 'avatars:dye']) k.bus.on(event, ({ userId }) => { if (trades.size) recheck(userId); });
  k.bus.on('wallet:change', ({ userId, amount }) => {
    if (!trades.size) return;
    if (amount < 0) { recheck(userId); return; }
    const t = tableOf(userId), no = t?.sides.get(userId).no;
    if (no && no !== goods.mayGive(userId)) push(t);         // the first coins earned open the dealing, also at a table
  });

  k.bus.on('user:offline', ({ user }) => quit(user.id, 'lost the connection.'));
  // Also when a new line takes the place of an old one that died without a word: nobody goes offline then, but the page has cleared its table.
  k.bus.on('room:lost', ({ player }) => quit(player.id, 'lost the connection.'));
  k.bus.on('room:leave', ({ player }) => quit(player.id, 'went away.'));
  // Whoever opens a second tab keeps the place in the room, but the new page knows nothing of the table. It always begins by travelling.
  k.net.use((ctx, type) => { if (type === 'travel' && trades.size) quit(ctx.user.id, 'went away.'); });
  // Said while both can still hear it. Otherwise one of them would read that the other went away, and that one nothing at all.
  k.bus.on('server:stop', () => { for (const t of [...trades.values()]) end(t, t.open ? `The house is closing for a moment. ${NOTHING}` : null); });
  k.bus.on('user:claim', ({ user }) => { const t = tableOf(user.id); if (t) push(t); });      // a guest with a password may give from now on

  k.every(LOOK_MS, () => {
    const now = k.now();
    for (const t of [...trades.values()]) {
      const [a, b] = t.people;
      if (!t.open && now >= t.until) end(t, id => (id === a ? `${nameOf(b)} did not answer.` : null));
      else if (t.open && apart(a, b)) end(t, `You two are too far apart to trade. ${NOTHING}`);
      else if (t.open && k.tryUse('accounts')?.blocked?.(a, b)) end(t, `The table was cleared. ${NOTHING}`);
    }
    for (const [key, until] of refused) if (until < now) refused.delete(key);
    for (const [id, { at }] of ended) if (at < now - RECALL_MS) ended.delete(id);
  });

  return { busy: userId => tableOf(userId) !== null };
}
