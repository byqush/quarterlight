// Friends, requests and where everybody is. Owner: W10.2.
//
// createFriends(s) returns
//   list(userId)   ids of the friends
//   are(a, b)      true when the two are friends
//
// Both leave out people who are gone and pairs of whom one has blocked the other. The friendship itself is kept, so lifting a block brings it back.
import { MOST } from '../shared/messages.js';

// What became of a request. A refusal is never announced: for the one who asked it goes on waiting, and asking again changes nothing for a while.
const WAITING = 0, REFUSED = 1, WITHDRAWN = 2;       // withdrawn: refused first, then taken back. Kept, so that nobody can ask again and again
const REST = 7 * 86400000;                           // after this long a refused person may really ask once more
const CALL = 60000, CALL_REST = 10000;               // how long a call opens the way to the caller, and the pause between two of them

// Leaving, travelling and arriving are several events of one trip. The news waits this long, so friends hear of it once.
const SOON = 120, LEAVING = 600, SIGNING_IN = 900;
const GONE = 2500;                                   // somebody who only reloads the page never left

export function createFriends(s) {
  const { k, person, whereIs } = s, { db } = k;
  db.migrate(['ALTER TABLE social_asks ADD COLUMN state INTEGER NOT NULL DEFAULT 0']);

  const list = userId => db.all('SELECT b FROM social_friends WHERE a = ?', userId).map(r => r.b)      // every friendship is kept in both directions
    .filter(id => k.users.get(id) && !s.blocked(userId, id));
  const written = (a, b) => Boolean(db.get('SELECT 1 AS yes FROM social_friends WHERE a = ? AND b = ?', a, b));
  const are = (a, b) => written(a, b) && Boolean(k.users.get(b)) && !s.blocked(a, b);
  const askOf = (from, to) => db.get('SELECT at, state FROM social_asks WHERE from_id = ? AND to_id = ?', from, to);

  // ── what one person may know ────────────────────────────────────────────
  const told = new Map();                            // viewer -> Map(friend -> the place they were told last), only for those who have asked for their list
  const keyOf = p => `${p.state}|${p.world?.id ?? ''}|${p.world?.name ?? ''}|${p.join}|${p.why ?? ''}${p.state === 'offline' ? `|${p.seen}` : ''}`;

  function stateFor(userId) {
    const mine = new Map(), reachable = id => k.users.get(id) && !s.blocked(userId, id);
    const friends = list(userId).map(id => {
      const place = whereIs(userId, id);
      mine.set(id, keyOf(place));
      return { ...person(id), place };
    });
    if (k.users.isOnline(userId)) told.set(userId, mine);
    return {
      friends,
      asks: db.all('SELECT from_id AS id, at FROM social_asks WHERE to_id = ? AND state = ? ORDER BY at DESC', userId, WAITING)
        .filter(a => reachable(a.id)).map(a => ({ ...person(a.id), at: a.at })),
      sent: db.all('SELECT to_id AS id FROM social_asks WHERE from_id = ? AND state <> ? ORDER BY to_id', userId, WITHDRAWN)
        .filter(a => reachable(a.id)).map(a => person(a.id)),
      share: s.shares(userId),
    };
  }
  const push = (...ids) => { for (const id of ids) if (k.users.isOnline(id)) s.tell(id, 'social.friends', stateFor(id)); };

  // ── news about where somebody is ────────────────────────────────────────
  const news = new Map();                            // user id -> { due, off, looks }
  const left = new Map();                            // user id -> when the last line closed

  /** Friends hear about this person soon. looks: name, colours or Row have changed too. */
  function mark(id, wait, looks = false) {
    const due = k.now() + wait, old = news.get(id);
    if (old && old.due <= due) { old.looks ||= looks; return; }
    old?.off();
    news.set(id, { due, looks: looks || Boolean(old?.looks), off: k.after(wait, () => tellFriends(id)) });
  }

  function tellOne(viewer, id, looks) {
    const place = whereIs(viewer, id), key = keyOf(place), known = told.get(viewer);
    if (!looks && known?.get(id) === key) return;
    known?.set(id, key);
    s.tell(viewer, 'social.presence', looks ? { id, place, person: person(id) } : { id, place });
  }

  function tellFriends(id) {
    const { looks } = news.get(id) ?? {};
    news.delete(id);
    const online = k.users.isOnline(id), back = (left.get(id) ?? 0) + GONE - k.now();
    if (!online && back > 0) { mark(id, back, looks); return; }
    left.delete(id);
    if (!k.users.get(id)) return;
    for (const friend of list(id)) {
      if (!k.users.isOnline(friend)) continue;
      tellOne(friend, id, looks);
      if (online && told.has(id)) tellOne(id, friend, false);      // whoever travels sees the same friends from another place
    }
  }

  k.bus.on('user:online', ({ user }) => mark(user.id, SIGNING_IN));
  k.bus.on('user:offline', ({ user }) => { told.delete(user.id); left.set(user.id, k.now()); mark(user.id, GONE); });
  k.bus.on('room:join', ({ player }) => mark(player.id, SOON));
  k.bus.on('room:leave', ({ player }) => mark(player.id, LEAVING));
  k.bus.on('world:role', ({ userId }) => mark(userId, SOON));
  k.bus.on('world:update', ({ world, patch }) => {
    if (!('visibility' in patch) && !('name' in patch)) return;
    for (const room of k.rooms.byWorld(world.id)) for (const id of room.players.keys()) mark(id, SOON);
  });
  k.bus.on('user:update', ({ user, patch }) => { if (['name', 'color', 'avatar', 'initials'].some(key => key in patch)) mark(user.id, LEAVING, true); });
  k.bus.on('social:row', ({ userId }) => mark(userId, SOON, true));
  k.bus.on('accounts:block', ({ userId, otherId }) => push(userId, otherId));
  k.bus.on('user:remove', ({ user }) => {
    const others = db.all('SELECT b AS id FROM social_friends WHERE a = ? UNION SELECT to_id FROM social_asks WHERE from_id = ? UNION SELECT from_id FROM social_asks WHERE to_id = ?', user.id, user.id, user.id);
    db.tx(() => {
      db.run('DELETE FROM social_friends WHERE a = ? OR b = ?', user.id, user.id);
      db.run('DELETE FROM social_asks WHERE from_id = ? OR to_id = ?', user.id, user.id);
    });
    news.get(user.id)?.off();
    news.delete(user.id);
    told.delete(user.id);
    left.delete(user.id);
    push(...others.map(o => o.id));
  });

  // ── becoming friends ────────────────────────────────────────────────────
  function needRoom(me, other) {
    if (list(me).length >= MOST.friends) k.fail(`You have ${MOST.friends} friends, and that is the most a list can hold.`);
    if (list(other).length >= MOST.friends) k.fail(`${s.nameOf(other)} has no room for more friends right now.`);
  }
  function befriend(me, other) {
    needRoom(me, other);
    const at = k.now();
    db.tx(() => {
      db.run('DELETE FROM social_asks WHERE (from_id = ? AND to_id = ?) OR (from_id = ? AND to_id = ?)', me, other, other, me);
      db.run('INSERT INTO social_friends VALUES (?, ?, ?), (?, ?, ?) ON CONFLICT DO NOTHING', me, other, at, other, me, at);
    });
    push(me, other);
    k.bus.emit('social:friend', { a: me, b: other });
    return { state: 'friends' };
  }

  s.on('social.friends', ctx => stateFor(ctx.user.id));

  s.on('social.friend.ask', (ctx, { to }) => {
    const me = ctx.user.id;
    s.mayReach(me, to);
    if (are(me, to)) return { state: 'friends' };
    const theirs = askOf(to, me), mine = askOf(me, to);
    if (theirs && theirs.state !== WITHDRAWN) return befriend(me, to);                 // both want it
    const rests = mine && mine.state !== WAITING && k.now() - mine.at < REST;
    if (mine?.state === WAITING || (rests && mine.state === REFUSED)) return { state: 'sent' };
    needRoom(me, to);
    if (db.get('SELECT count(*) AS n FROM social_asks WHERE from_id = ? AND state <> ?', me, WITHDRAWN).n >= MOST.asks) {
      k.fail(`${MOST.asks} of your requests are still waiting. Take one back first.`);
    }
    if (rests) db.run('UPDATE social_asks SET state = ? WHERE from_id = ? AND to_id = ?', REFUSED, me, to);
    else {
      if (db.get('SELECT count(*) AS n FROM social_asks WHERE to_id = ? AND state = ?', to, WAITING).n >= MOST.asks) k.fail(`${s.nameOf(to)} has too many requests waiting. Try again another day.`);
      db.run('INSERT INTO social_asks (from_id, to_id, at, state) VALUES (?, ?, ?, ?) ON CONFLICT DO UPDATE SET at = excluded.at, state = excluded.state', me, to, k.now(), WAITING);
      push(to);
    }
    push(me);
    return { state: 'sent' };
  });

  s.on('social.friend.answer', (ctx, { from, yes }) => {
    const me = ctx.user.id;
    if (are(me, from)) return { state: 'friends' };
    if (askOf(from, me)?.state !== WAITING) k.fail('That request was taken back.');
    if (yes) { s.mayReach(me, from); return befriend(me, from); }
    db.run('UPDATE social_asks SET state = ?, at = ? WHERE from_id = ? AND to_id = ?', REFUSED, k.now(), from, me);
    push(me);
    return { state: 'none' };
  });

  s.on('social.friend.cancel', (ctx, { to }) => {
    const me = ctx.user.id, mine = askOf(me, to);
    if (mine?.state === WAITING) { db.run('DELETE FROM social_asks WHERE from_id = ? AND to_id = ?', me, to); push(me, to); }
    if (mine?.state === REFUSED) { db.run('UPDATE social_asks SET state = ? WHERE from_id = ? AND to_id = ?', WITHDRAWN, me, to); push(me); }
    return { state: 'none' };
  });

  s.on('social.friend.drop', (ctx, { id }) => {
    const me = ctx.user.id;
    if (!written(me, id)) return { state: 'none' };
    db.run('DELETE FROM social_friends WHERE (a = ? AND b = ?) OR (a = ? AND b = ?)', me, id, id, me);
    push(me, id);
    k.bus.emit('social:unfriend', { a: me, b: id });
    return { state: 'none' };
  });

  s.on('social.friend.find', (ctx, { name }) => {
    const user = k.users.byName(name);
    if (!user || s.blocked(ctx.user.id, user.id)) k.fail(`Nobody here is called "${name}". The name has to be complete.`);      // a block looks like a wrong name
    s.mayReach(ctx.user.id, user.id);
    return { person: person(user.id) };
  });

  // ── who is online in other worlds ───────────────────────────────────────
  /** For the page Here. Friends, party and Row first, then whoever lets everybody know where they are. The others are only counted; people behind a block are not. */
  s.on('social.elsewhere', ctx => {
    const me = ctx.user.id, row = s.rows.of(me)?.id, friends = new Set(list(me)), near = [], far = [];
    let more = 0;
    for (const { id } of k.users.online()) {
      if (id === me || (ctx.room && k.rooms.ofUser(id) === ctx.room) || s.blocked(me, id)) continue;
      const close = friends.has(id) || s.party.together(me, id) || Boolean(row && row === s.rows.of(id)?.id);
      if (!close && !s.shows(me, id)) more++;
      else (close ? near : far).push({ id, close });
    }
    const all = [...near, ...far];
    return { people: all.slice(0, MOST.elsewhere).map(({ id, close }) => ({ ...person(id), place: whereIs(me, id), close })), more: more + Math.max(0, all.length - MOST.elsewhere) };
  });

  // ── going to each other ─────────────────────────────────────────────────
  const calls = new Map();                           // 'from to' -> { at: when it was made, world: where to, party: the one that a yes joins too, or null }
  const callAge = (from, to) => k.now() - (calls.get(`${from} ${to}`)?.at ?? -Infinity);

  /** yes: they press Go on the card of a call, and that card may have said that the party is part of it. */
  s.on('social.join', async (ctx, { id, yes = false }) => {
    const me = ctx.user.id, name = s.nameOf(id), call = calls.get(`${id} ${me}`);
    s.mayReach(me, id);
    const together = s.party.together(me, id), row = s.rows.of(me)?.id;
    if (!are(me, id) && !together && !(row && row === s.rows.of(id)?.id)) k.fail('You can only join friends, your party and your Row.');
    if (!k.users.isOnline(id)) k.fail(`${name} is not online right now.`);
    const there = k.rooms.ofUser(id), called = callAge(id, me) < CALL;
    if (there && there === k.rooms.ofUser(me)) {
      if (!s.mayEnter(me, there)) k.fail(`In a private round you have to go to ${name} on foot.`);
    } else if (!together && !called && !s.shows(me, id)) k.fail(`${name} does not show where they are. But they can ask you to come.`);
    const trip = await s.visit(me, id, { called: called && call.world === there?.world.id });
    calls.delete(`${id} ${me}`);
    if (yes && called && call.party) s.party.along(id, me, call.party);
    const now = k.rooms.ofUser(id);
    if (now && now === there && k.rooms.ofUser(me) !== now) s.note(me, `There was no space left beside ${name}, so this is another room of ${trip.world.name}.`);
    return trip;
  });

  s.on('social.call', async (ctx, { id }) => {
    const me = ctx.user.id, name = s.nameOf(id), { room } = ctx;
    s.mayReach(me, id);
    if (!are(me, id) && !s.party.together(me, id)) k.fail('You can only ask friends and your party to come here.');
    if (k.tryUse('accounts')?.allows?.(id, 'invite', me) === false) k.fail(`${name} cannot be reached.`);
    if (!k.users.isOnline(id)) k.fail(`${name} is not online right now.`);
    if (!room) k.fail('You are between worlds right now. Try again in a moment.');
    if (!s.isOpen(room)) k.fail('You are in a private round. Ask them when it is over.');
    if (k.rooms.ofUser(id) === room) k.fail(`${name} is here already.`);
    if (s.party.coming(id) === room) k.fail(`${name} is on the way already.`);          // nobody is asked twice for the same journey
    const no = s.refusal(me, id, room.world);
    if (no) k.fail(no);
    const party = s.party.takes(me, id);                                               // one yes for both: whoever comes to somebody in a party belongs to it afterwards
    if (!party && !k.worlds.can(s.known(id), room.world, 'visit')) {                   // one's own private world: the call that opens doors belongs to modules/worlds
      const worlds = k.tryUse('worlds');
      if (worlds?.call) { await worlds.call(room.world.id, me, id); return {}; }
    }
    if (callAge(me, id) < CALL_REST) k.fail(`You asked ${name} a moment ago. Give them time to answer.`);
    if (calls.size > 500) for (const [key, { at }] of calls) if (k.now() - at > CALL) calls.delete(key);
    calls.set(`${me} ${id}`, { at: k.now(), world: room.world.id, party });
    s.tell(id, 'social.called', { from: person(me), world: { id: room.world.id, name: room.world.name }, party: Boolean(party) });
    return {};
  });

  s.on('social.share', (ctx, { on }) => {
    const me = ctx.user.id;
    if (on !== s.shares(me)) {
      k.store.set(`user:${me}`, 'share', on);
      k.bus.emit('social:share', { userId: me, on });        // parties and Rows show places too
      mark(me, SOON);
    }
    return { share: on };
  });

  return { list, are };
}
