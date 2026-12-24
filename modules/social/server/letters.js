// Letters with gifts. Coins and things change hands at the moment of sending, in one step with the letter itself: nothing is ever held
// or claimed later, the letter only tells what came. Whatever is refused has changed nothing. Owner: W10.5.
//
// createLetters(s) returns
//   post(userId, { from, name, text, coins, items: [{ item, qty, meta }], key })   a letter from the house or a townsperson. from: user id or null,
//                                                                                  name: who signs it, key: the same key never posts twice. Returns the letter id or null
import { createHash } from 'node:crypto';
import { MOST } from '../shared/messages.js';

const HOUSE = 'The house';
const HOUSE_TEXT = 4000;                 // characters; a letter of the story may be longer than one of a player
const KEEP_KEYS = 30 * 86400000;         // ms a thrown away letter of a player is still remembered, so that a late repeat does not send it again

export function createLetters(s) {
  const { k } = s, { db } = k;
  k.db.migrate([
    'CREATE TABLE social_letter_keys (once TEXT PRIMARY KEY, at INTEGER NOT NULL) STRICT, WITHOUT ROWID',
    // What was asked for under this key, as a hash, and who got it: a repeat hears whether it is the same letter, also when that one was thrown away.
    'ALTER TABLE social_letters ADD COLUMN what TEXT',
    'ALTER TABLE social_letter_keys ADD COLUMN what TEXT',
    'ALTER TABLE social_letter_keys ADD COLUMN to_id TEXT',
  ]);
  db.run("DELETE FROM social_letter_keys WHERE at < ? AND once NOT LIKE 'post:%'", k.now() - KEEP_KEYS);

  const row = id => db.get('SELECT * FROM social_letters WHERE id = ?', id);
  const shape = r => ({
    id: r.id, from: r.from_id ? s.person(r.from_id) : null, name: r.from_name, text: r.text, coins: r.coins, gifts: JSON.parse(r.gifts), world: r.world, at: r.at, opened: r.opened === 1,
  });
  const boxOf = userId => ({
    letters: db.all('SELECT * FROM social_letters WHERE to_id = ? ORDER BY at DESC, rowid DESC', userId).map(shape),
    most: MOST.letters, noGifts: whyNoGifts(userId),
  });

  // ── the box ─────────────────────────────────────────────────────────────
  /** The letter that was sent under this key, as { to_id, what }, or undefined. */
  const sent = once => db.get('SELECT to_id, what FROM social_letters WHERE once = ?', once) ?? db.get('SELECT to_id, what FROM social_letter_keys WHERE once = ?', once);
  const hashOf = (to, text, coins, gifts) => createHash('sha256').update(JSON.stringify([to, text, coins, gifts.map(g => `${g.stack} ${g.qty}`).sort()])).digest('base64url');

  /** Throws a letter away. Its key is remembered: the same letter must not come, and pay, a second time. */
  function forget(r) {
    if (r.once) db.run('INSERT INTO social_letter_keys (once, at, what, to_id) VALUES (?, ?, ?, ?) ON CONFLICT DO NOTHING', r.once, k.now(), r.what, r.to_id);
    db.run('DELETE FROM social_letters WHERE id = ?', r.id);
  }

  /** Room for one more: the oldest letters that were read go first. False when everything in the box is still unread. */
  function makeRoom(userId) {
    const over = db.get('SELECT count(*) AS n FROM social_letters WHERE to_id = ?', userId).n - MOST.letters + 1;
    if (over <= 0) return true;
    const old = db.all('SELECT id, once, what, to_id FROM social_letters WHERE to_id = ? AND opened = 1 ORDER BY at, rowid LIMIT ?', userId, over);
    if (old.length < over) return false;
    old.forEach(forget);
    return true;
  }

  function put(id, to, { from, name, text, coins, gifts, world, once, what = null }) {
    db.run('INSERT INTO social_letters (id, to_id, from_id, from_name, text, coins, gifts, world, at, opened, once, what) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?)',
      id, to, from, name, text, coins, JSON.stringify(gifts), world, k.now(), once, what);
    // Another squad may post inside a step of its own that fails later. This runs after that step, and looks whether the letter is really there.
    queueMicrotask(() => {
      try {
        const r = row(id);
        if (!r) return;
        if (db.get('SELECT count(*) AS n FROM social_letters WHERE to_id = ?', to).n >= MOST.letters) s.tell(to, 'social.letters', boxOf(to));     // an old one may have gone
        s.tell(to, 'social.letter', shape(r));
      } catch (err) { k.log.error('a letter could not be announced:', err); }
    });
  }

  // ── from one player to another ──────────────────────────────────────────
  function mayWrite(from, to) {
    if (s.friends.are(from, to)) return true;
    const mine = s.rows.of(from);
    if (mine && mine.id === s.rows.of(to)?.id) return true;
    return Boolean(db.get('SELECT 1 AS yes FROM social_letters WHERE to_id = ? AND from_id = ? LIMIT 1', from, to));
  }

  /** A sentence that says why this person cannot put gifts in an envelope, or null. The economy may have rules of its own. */
  function whyNoGifts(userId) {
    const no = k.tryUse('economy')?.mayGive?.(userId);                         // first, because it names every reason at once
    return no ?? (k.users.get(userId)?.guest ? 'Add a password to your name first. Then you can send coins and things.' : null);
  }

  /** Hands over one kind of thing and returns what the letter says about it. Runs inside the step that sends the letter. */
  function hand(from, to, { stack: id, qty }) {
    const stack = k.inventory.get(id), def = stack && k.reg.items.get(stack.item);
    if (!stack || stack.userId !== from) k.fail('One of these things is not in your bag any more.');
    const title = def?.title ?? 'That';
    if (!def || def.tradable === false) k.fail(`${title} cannot be given away.`);
    if (stack.equipped) k.fail(`You are wearing ${title}. Take it off first.`);
    if (stack.qty < qty) k.fail(`You do not have that many: ${title}.`);
    if (!k.inventory.move(id, to, qty)) k.fail(`${title} could not be sent. Take it out of the letter and try again.`);
    return { item: stack.item, qty };
  }

  s.on('social.letter.send', (ctx, { to, text, coins, gifts, key }) => {
    const from = ctx.user.id, once = `${from}:${key}`, what = hashOf(to, text, coins, gifts), first = sent(once);
    // The answer to the first one was lost. Only the very same letter counts as delivered; the browser asks the writer about any other.
    if (first) return { again: true, same: first.what === what, to: s.nameOf(first.to_id) };
    s.mayReach(from, to);
    s.mayTalk(from);
    const { name } = s.known(to);
    if (!mayWrite(from, to)) k.fail(`Letters go to friends, to your Row and to people who wrote to you. Make friends with ${name} first.`);
    const words = s.clean(text);
    const no = coins || gifts.length ? whyNoGifts(from) : null;
    if (no) k.fail(no);
    const id = k.uid('l'), world = s.whereIs(to, from).world?.name ?? '';        // on the postmark only when the reader may know it
    db.tx(() => {
      if (!makeRoom(to)) k.fail(`The letter box of ${name} is full. Try again when some have been read.`);
      if (coins && !k.wallet.transfer(from, to, coins, 'A gift in a letter', `social:letter:${id}`)) k.fail('You do not have that many coins.');
      put(id, to, { from, name: ctx.user.name, text: words, coins, gifts: gifts.map(g => hand(from, to, g)), world, once, what });
    });
    if (coins || gifts.length) k.bus.emit('social:gift', { from, to });
    return { id };
  });

  s.on('social.letters', ctx => boxOf(ctx.user.id));
  s.on('social.letter.open', (ctx, { id }) => { db.run('UPDATE social_letters SET opened = 1 WHERE id = ? AND to_id = ?', id, ctx.user.id); return {}; });
  s.on('social.letter.drop', (ctx, { id }) => {
    const r = row(id);
    if (r?.to_id === ctx.user.id) db.tx(() => forget(r));
    return {};
  });

  // ── from the house ──────────────────────────────────────────────────────
  /** Creates one gift of the house. Numbered things get their number from the economy. False when there is none left. */
  function make(userId, { item, qty = 1, meta = null }, how, key) {
    const economy = k.reg.items.get(item)?.kind === 'artifact' && meta === null ? k.tryUse('economy') : null;
    return Boolean(economy?.give ? economy.give(userId, item, qty, { how, key }) : k.inventory.add(userId, item, qty, { meta, key }));
  }

  function post(userId, { from = null, name, text, coins = 0, items = [], key } = {}) {
    if (!k.users.get(userId)) return null;
    const once = key === undefined || key === null ? null : `post:${userId}:${key}`;
    if (once && sent(once)) return null;
    if (from && s.blocked(from, userId)) return null;
    const id = k.uid('l'), sender = from ? k.users.get(from) : null, signed = String(name ?? sender?.name ?? HOUSE).slice(0, 60), mark = `social:letter:${once ?? id}`;
    return db.tx(() => {
      if (!makeRoom(userId)) { k.log.warn(`a letter from ${signed} did not fit into a full box`); return null; }
      if (coins) k.wallet.grant(userId, coins, `Letter from ${signed}`, mark);
      const gifts = items.map((g, i) => ({ item: g.item, qty: g.qty ?? 1, there: make(userId, g, `in a letter from ${signed}`, `${mark}:${i}`) }))
        .filter(g => g.there).map(({ item, qty }) => ({ item, qty }));
      put(id, userId, { from: sender?.id ?? null, name: signed, text: String(text ?? '').slice(0, HOUSE_TEXT), coins, gifts, world: '', once });
      return id;
    });
  }

  // A deleted account takes its box along. Letters it wrote belong to those who got them, but no longer carry the name.
  k.bus.on('user:remove', ({ user }) => {
    db.run('DELETE FROM social_letters WHERE to_id = ?', user.id);
    db.run("UPDATE social_letters SET from_id = NULL, from_name = 'Somebody who has left' WHERE from_id = ?", user.id);
  });

  return { post };
}
