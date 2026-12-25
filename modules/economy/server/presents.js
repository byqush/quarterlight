// One present a day. Everybody, guests too, has a parcel in the bag that is good for nothing but being given away. It is held out, the other one takes
// it or does not, and in the moment of the yes the parcel is gone and the thing is there, in one step: whatever breaks before that leaves the parcel
// where it was, whatever breaks after it finds the thing with its new owner. Between two people one present a day, whichever way it went.
import { hash } from '../../../shared/rng.js';
import { DEEDS, GIVE, HELD_OUT, PARCEL, THINGS } from '../shared/presents.js';
import { ASK, TELL } from '../shared/rules.js';
import { dayOf } from './pay.js';
import { createTogether } from './presents-together.js';
import { createPutUp } from './presents-put.js';

const EVENING_MS = 12 * 3600000;                 // so long nobody hears again that there is still a present in the bag
const LATE = 12;                                 // gifts nobody has told somebody about yet, that are told in one go after coming back
const NOT_NOW = 'That was not the moment. Your present is still with you, for later or for somebody else.';      // the same words after a no and after silence

export function create(eco) {
  const { k, goods, use } = eco, { db, inventory } = k;
  db.migrate([
    'CREATE TABLE economy_present_days (user_id TEXT PRIMARY KEY, day TEXT NOT NULL) STRICT',
    `CREATE TABLE economy_gifts (id TEXT PRIMARY KEY, giver TEXT NOT NULL, giver_name TEXT NOT NULL, receiver TEXT NOT NULL, receiver_name TEXT NOT NULL, pair TEXT NOT NULL, day TEXT NOT NULL,
      item TEXT NOT NULL, stack TEXT NOT NULL, at INTEGER NOT NULL, giver_told INTEGER NOT NULL DEFAULT 0, receiver_told INTEGER NOT NULL DEFAULT 0, UNIQUE (pair, day)) STRICT`,
    'CREATE INDEX economy_gifts_giver ON economy_gifts (giver, giver_told)',
    'CREATE INDEX economy_gifts_receiver ON economy_gifts (receiver, receiver_told)',
  ]);
  const offers = new Map();                      // giver -> { id, from, to, room, stop }: a present in an outstretched hand
  const pauses = new Map();                      // 'giver>receiver' -> until
  const seen = new Map();                        // user id -> the day they were last looked at, saves asking at every door

  const today = () => dayOf(k.now()), pairOf = (a, b) => [a, b].sort().join(':');
  const nameOf = id => k.users.get(id)?.name ?? 'Somebody';
  const far = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
  const reachable = (to, from) => k.tryUse('accounts')?.allows?.(to, 'trade', from) ?? true;
  const givenToday = (a, b) => db.get('SELECT giver FROM economy_gifts WHERE pair = ? AND day = ?', pairOf(a, b), today())?.giver ?? null;

  // ── a new one every day ─────────────────────────────────────────────────
  /** Presents do not pile up: whoever still has yesterday's keeps that one, and it is the one of today. */
  function morning(userId) {
    const day = today();
    if (seen.get(userId) === day) return;
    db.tx(() => {
      if (!db.run('INSERT INTO economy_present_days VALUES (?, ?) ON CONFLICT DO UPDATE SET day = excluded.day WHERE day < excluded.day', userId, day).changes) return;
      if (!inventory.count(userId, PARCEL)) inventory.add(userId, PARCEL);
    });
    seen.set(userId, day);
  }

  // ── how it ends without a present ───────────────────────────────────────
  /** Takes the hand down. giver and taker: the sentence each of them reads, or null. */
  function end(o, giver = null, taker = null) {
    if (offers.get(o.from) !== o) return;
    offers.delete(o.from);
    o.stop();
    k.rooms.playerOf(o.from)?.extra({ [HELD_OUT]: null });
    k.net.toUser(o.from, TELL.down, { gift: o.id, text: giver });
    k.net.toUser(o.to, TELL.down, { gift: o.id, text: taker });
  }
  function quit(userId) {
    for (const o of [...offers.values()]) {
      if (o.from === userId) end(o, null, `${nameOf(userId)} had to go. The present went along.`);
      else if (o.to === userId) end(o, `${nameOf(userId)} had to go. Your present is still with you.`);
    }
  }

  /** Between two people one present a day. Says it so that nobody feels they did something wrong. */
  function pairSpent(from, to) {
    const by = givenToday(from, to), name = nameOf(to);
    if (by) k.fail(by === from ? `${name} has had a present from you today.` : `${name} gave you one today, and between two people it is one a day. Yours keeps: for ${name} tomorrow, or for somebody else now.`);
  }

  // ── holding it out ──────────────────────────────────────────────────────
  k.net.on('economy.give', { schema: ASK['economy.give'], rate: [12, 30], room: true }, ({ user, room, player }, { user: to }) => {
    if (to === user.id) k.fail('This one is for somebody else.');
    const other = room.players.get(to), name = nameOf(to);
    if (!other) k.fail('That person is not here any more.');
    if (!reachable(to, user.id)) k.fail(`${name} cannot be reached.`);
    const out = offers.get(user.id);
    if (out) k.fail(`You are holding it out to ${nameOf(out.to)} already.`);
    if (!inventory.count(user.id, PARCEL)) k.fail('Yours is given away. Tomorrow there is a new one in your bag.');
    pairSpent(user.id, to);
    if (offers.get(to)?.to === user.id) k.fail(`${name} is holding one out to you. Take that one first.`);
    const hush = room.data.economy?.quiet;
    if (hush) k.fail(hush);
    if (other._lostAt || !k.users.isOnline(to)) k.fail(`${name} is away for a moment. Wait until they are back.`);
    if (far(player, other) > GIVE.reach) k.fail(`Step closer to ${name}. A present goes from hand to hand.`);
    if ((pauses.get(`${user.id}>${to}`) ?? 0) > k.now()) k.fail(`You have just held it out to ${name}. Give it a minute.`);
    const o = { id: k.uid('g'), from: user.id, to, room, stop: k.after(GIVE.seconds * 1000, () => late(o)) };
    offers.set(user.id, o);
    player.extra({ [HELD_OUT]: to });
    other.send(TELL.held, { gift: o.id, from: { id: user.id, name: user.name, color: user.color }, seconds: GIVE.seconds });
    return { gift: o.id, seconds: GIVE.seconds };
  });
  function notNow(o, taker) { pauses.set(`${o.from}>${o.to}`, k.now() + GIVE.pause); end(o, NOT_NOW, taker); }
  const late = o => notNow(o, `The present is back with ${nameOf(o.from)}. There is always another day.`);

  k.net.on('economy.give-back', { schema: ASK['economy.give-back'], rate: [12, 30] }, ({ user }) => {
    const o = offers.get(user.id);
    if (o) end(o, null, `${user.name} has put the present away again.`);
    return {};
  });

  // ── the answer ──────────────────────────────────────────────────────────
  /** One of the twelve, as long as possible one that this person has never been given. */
  function pick(receiver, id) {
    const had = new Set(db.all('SELECT DISTINCT item FROM economy_gifts WHERE receiver = ?', receiver).map(r => r.item)), fresh = THINGS.filter(d => !had.has(d.id)), list = fresh.length ? fresh : THINGS;
    return list[hash('present', id) % list.length].id;
  }
  /** The name of a world is told on a postcard only when everybody may read it. */
  const placeOf = world => (world.visibility === 'public' ? { id: world.id, name: world.name } : { id: null, name: null });

  /** The one step in which it happens. */
  function handOver(o) {
    const item = pick(o.to, o.id), now = k.now(), from = nameOf(o.from), to = nameOf(o.to), place = placeOf(o.room.world);
    return db.tx(() => {
      if (!inventory.remove(o.from, PARCEL, 1)) k.fail(`${from} does not have it any more.`);
      const stack = inventory.add(o.to, item, 1, { meta: { from, by: o.from, to, at: now, world: place.name, place: place.id, seed: hash(o.id) } });
      db.run('INSERT INTO economy_gifts (id, giver, giver_name, receiver, receiver_name, pair, day, item, stack, at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)', o.id, o.from, from, o.to, to, pairOf(o.from, o.to), today(), item, stack.id, now);
      return stack;
    });
  }

  k.net.on('economy.give-answer', { schema: ASK['economy.give-answer'], rate: [12, 10], room: true }, ({ user, room, player }, { gift, yes }) => {
    const o = [...offers.values()].find(x => x.id === gift && x.to === user.id);
    if (!o) {
      if (db.get('SELECT id FROM economy_gifts WHERE id = ? AND receiver = ?', gift, user.id)) return { again: true };       // the first answer had arrived, only its echo was lost
      k.fail('That present is no longer held out to you.');
    }
    const name = nameOf(o.from);
    if (!yes) { notNow(o, null); return {}; }
    const giver = room.players.get(o.from);
    if (room !== o.room || !giver) k.fail(`${name} is not here any more.`);
    if (far(giver, player) > GIVE.slack) k.fail(`Go back to ${name} first. A present goes from hand to hand.`);            // the hand stays out
    if (!reachable(user.id, o.from)) { end(o, 'That did not work out. Your present is still with you.'); k.fail('That did not work out.'); }
    let stack;
    try { pairSpent(o.from, user.id); stack = handOver(o); } catch (err) { end(o, err?.expose ? 'That did not work out. Your present is still with you.' : 'Something went wrong. Your present is still with you.'); throw err; }
    end(o);
    use.show(room, { by: user.id, item: PARCEL, x: player.x, y: player.y, z: player.z, yaw: player.yaw, ms: GIVE.scene, data: { from: o.from, thing: stack.item, meta: { seed: stack.meta.seed, world: stack.meta.world, place: stack.meta.place }, at: [giver.x, giver.y, giver.z] } });
    for (const id of [o.from, user.id]) tell(id);
    k.bus.emit('economy:present', { from: o.from, to: user.id, item: stack.item });
    return {};
  });

  // ── that both of them learn of it ───────────────────────────────────────
  /** Whatever nobody has told somebody yet: right after it happened, and again after a broken line, F5 or a restart. The page waits until the scene is over. */
  function tell(userId) {
    const rows = db.all('SELECT * FROM economy_gifts WHERE (giver = ? AND giver_told = 0) OR (receiver = ? AND receiver_told = 0) ORDER BY at DESC LIMIT ?', userId, userId, LATE);
    for (const r of rows.reverse()) {
      const mine = r.receiver === userId;
      k.net.toUser(userId, TELL.given, { gift: r.id, mine, name: mine ? r.giver_name : r.receiver_name, item: r.item, stack: mine ? r.stack : null, at: r.at });
    }
  }
  k.net.on('economy.give-seen', { schema: ASK['economy.give-seen'], rate: [30, 10] }, ({ user }, { gift }) => {
    db.run('UPDATE economy_gifts SET giver_told = 1 WHERE id = ? AND giver = ?', gift, user.id);
    db.run('UPDATE economy_gifts SET receiver_told = 1 WHERE id = ? AND receiver = ?', gift, user.id);
    return {};
  });

  // ── the quiet word ──────────────────────────────────────────────────────
  /** After two people did something together: once an evening, to whoever still has one, and only when it could really be given. */
  function nudge(ids, deed) {
    if (!DEEDS[deed]) return;
    for (const id of ids) {
      if (!k.users.isOnline(id) || !inventory.count(id, PARCEL) || offers.has(id)) continue;
      const room = k.rooms.ofUser(id), to = ids.find(x => x !== id && room?.players.has(x) && !givenToday(id, x) && reachable(x, id));
      if (!to || k.now() - k.store.get(`user:${id}`, 'nudged', 0) < EVENING_MS) continue;
      const first = !k.store.get(`user:${id}`, 'nudged', 0) && !db.get('SELECT id FROM economy_gifts WHERE giver = ? LIMIT 1', id);
      k.store.set(`user:${id}`, 'nudged', k.now());
      k.net.toUser(id, TELL.nudge, { id: to, name: nameOf(to), deed, first });
    }
  }
  createTogether(k, nudge);
  const put = createPutUp(eco);

  // ── what can be used ────────────────────────────────────────────────────
  /** Lit or thrown once. The thing stays, it only says something else from now on, and it leaves the pocket. */
  function once(c, sentence) {
    const { stack, def } = c;
    if (stack.meta?.used) k.fail(sentence);
    db.tx(() => {
      inventory.setMeta(stack.id, { ...stack.meta, used: c.now });
      if (stack.equipped) inventory.unequip(c.player.id, def.slot);
    });
  }
  const seedOf = c => hash('present', c.stack.id, c.now), dirOf = p => [-Math.sin(p.yaw), -Math.cos(p.yaw)];
  use.usable('economy:last-sparkler', { run(c) { once(c, 'It has been lit. The wire is yours to keep.'); return { ms: 20000, data: { seed: seedOf(c) } }; } });
  use.usable('economy:confetti-fist', {
    run(c) {
      once(c, 'It has been thrown. This one piece is yours to keep.');
      const [dx, dz] = dirOf(c.player), { x, y, z } = c.player;
      return { ms: 1200, data: { at: [x + dx * 0.55, y + 1.35, z + dz * 0.55], dir: [dx * 0.62, 0.78, dz * 0.62], seed: seedOf(c) } };
    },
  });
  use.usable('economy:paper-bird', { run: c => ({ ms: 6000, data: { seed: seedOf(c), dir: dirOf(c.player) } }) });
  use.usable('economy:music-box', { run: c => ({ ms: 5000, data: { name: c.stack.meta?.from ?? 'somebody' } }) });

  // ── what happens around it ──────────────────────────────────────────────
  k.bus.on('room:join', ({ player }) => { morning(player.id); tell(player.id); });
  k.bus.on('room:back', ({ player }) => tell(player.id));
  k.bus.on('room:lost', ({ player }) => quit(player.id));
  k.bus.on('room:leave', ({ player }) => quit(player.id));
  k.bus.on('user:offline', ({ user }) => quit(user.id));
  k.bus.on('server:stop', () => { for (const o of [...offers.values()]) end(o, 'The server is stopping. Your present is still with you.'); });
  k.bus.on('accounts:block', ({ userId, otherId, on }) => {
    if (on === false) return;
    for (const o of [...offers.values()]) if (pairOf(o.from, o.to) === pairOf(userId, otherId)) end(o, 'That did not work out. Your present is still with you.');
  });
  k.bus.on('user:remove', ({ user }) => {
    quit(user.id);
    seen.delete(user.id);
    db.run('DELETE FROM economy_present_days WHERE user_id = ?', user.id);
    db.run('DELETE FROM economy_gifts WHERE giver = ? OR receiver = ?', user.id, user.id);
  });
  k.every(60000, () => {
    const day = today(), now = k.now();
    for (const user of k.users.online()) if (seen.has(user.id) && seen.get(user.id) !== day) morning(user.id);
    for (const [id, at] of seen) if (at !== day) seen.delete(id);
    for (const [key, until] of pauses) if (until < now) pauses.delete(key);
  });

  return { nudge, morning, put };
}
