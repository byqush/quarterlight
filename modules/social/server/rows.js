// Rows: teams that last, with ranks, a banner and worlds of their own. Owner: W10.4.
//
// createRows(s) returns
//   of(userId)         { id, name, tag, color } or null. Called for every line of every list, so it answers from memory
//   members(rowId)     [{ id, rank, since }], captain first
//   look(rowId)        the banner, see shared/banner.js, or null
//
// Everything is read once at the start and kept in memory; the database is only written to. Order of every change: check, write, then
// change the memory, then tell people. Besides the messages in docs/squads/L10.md this file sends
//   social.row.places  { places: { userId: place } }   somebody of the Row moved, came or left: far smaller than the whole Row
import { cleanLook, brightest } from '../shared/banner.js';
import { MOST, RANKS, TIME } from '../shared/messages.js';
import { mixes, soundsOfficial, tagSoundsOfficial, twin, twinTag, visible } from './names.js';

const BANNER = 'social:banner';
const TOGETHER = 60;                     // ms: changes that happen this close together are sent once
const PLACES = 900;                      // the same for people who move between worlds
const SLICE = 3;                         // ms of sending at a time, so that a large Row never holds up the tick
const NOT_AGAIN = 120000;                // ms before somebody who said no can be asked again by the same Row
const NAME = /^[\p{L}\p{M}\p{Nd} '’&!?.,:+-]+$/u;
const TAG = /^[\p{L}\p{Nd}]{2,4}$/u;

const fold = name => name.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{M}\p{Nd}]+/gu, ' ').trim();
/** What a name and a tag look like. Rows are kept apart by this, not by their letters. */
const lookOf = row => ({ name: twin(fold(row.name)), tag: twinTag(row.tag) });
const same = (a, b) => JSON.stringify(cleanLook(a)) === JSON.stringify(cleanLook(b));

export function createRows(s) {
  const { k } = s, { db } = k;
  const rows = new Map();                // id -> row
  const standing = new Map();            // user id -> row
  const names = new Map(), tags = new Map();         // what the name and the tag look like -> row
  const links = new Map();               // world id -> row. A world hangs under one Row only: the one its owner stands in
  const invites = new Map();             // 'row user' -> { row, from, until, no }

  // ── memory ──────────────────────────────────────────────────────────────
  function keep({ id, name, tag, motto, look, created }) {
    const row = { id, name, tag, motto, look: cleanLook(look), created, rallyAt: 0, members: new Map(), worlds: new Map(), card: null, order: null };
    describe(row);
    rows.set(id, row);
    claim(row);
    return row;
  }
  function claim(row) {
    const look = lookOf(row);
    names.set(look.name, row);
    tags.set(look.tag, row);
  }
  function release(row) {
    const look = lookOf(row);
    if (names.get(look.name) === row) names.delete(look.name);           // two old Rows may look the same: each gives up only its own
    if (tags.get(look.tag) === row) tags.delete(look.tag);
  }
  /** What of() hands out. One frozen object for everybody, replaced when the Row changes. */
  function describe(row) { row.card = Object.freeze({ id: row.id, name: row.name, tag: row.tag, color: brightest(row.look) }); }
  function forget(row) {
    rows.delete(row.id);
    release(row);
    for (const id of row.worlds.keys()) links.delete(id);
    for (const [key, i] of invites) if (i.row === row) invites.delete(key);
  }
  function put(row, userId, rank, since) {
    row.members.set(userId, { id: userId, rank, since });
    row.order = null;
    standing.set(userId, row);
  }
  /** Captain first, then keepers, then members, each group by the time they have stood here. */
  function inOrder(row) {
    return row.order ??= [...row.members.values()].sort((a, b) => RANKS.indexOf(a.rank) - RANKS.indexOf(b.rank) || a.since - b.since || (a.id < b.id ? -1 : 1));
  }

  for (const r of db.all('SELECT * FROM social_rows')) keep({ ...r, look: JSON.parse(r.look) });
  for (const m of db.all('SELECT * FROM social_row_members')) { const row = rows.get(m.row_id); if (row) put(row, m.user_id, m.rank, m.since); }
  for (const w of db.all('SELECT * FROM social_row_worlds ORDER BY at')) { const row = rows.get(w.row_id); if (row) { row.worlds.set(w.world_id, w.by_id); links.set(w.world_id, row); } }

  /** People and worlds that went away while this module was switched off. */
  k.bus.once('server:ready', () => {
    for (const userId of [...standing.keys()]) if (!k.users.get(userId)) remove(standing.get(userId), userId);
    for (const row of [...rows.values()]) if (!row.members.size) { db.run('DELETE FROM social_rows WHERE id = ?', row.id); forget(row); }
    for (const [worldId, row] of [...links]) {
      const owner = k.worlds.get(worldId)?.ownerId;
      if (!owner || !row.members.has(owner)) unlink(row, worldId);
    }
  });

  // ── what others see ─────────────────────────────────────────────────────
  const peopleIn = worldId => k.rooms.byWorld(worldId).reduce((n, room) => n + room.players.size, 0);

  /** The whole Row as one of its members sees it. */
  function state(userId) {
    const row = standing.get(userId);
    if (!row) return { row: null };
    const me = k.users.get(userId), members = [], worlds = [];
    for (const m of inOrder(row)) {
      const person = s.person(m.id);
      if (person) members.push({ ...person, rank: m.rank, since: m.since, place: s.whereIs(userId, m.id) });
    }
    for (const id of row.worlds.keys()) {
      const world = k.worlds.get(id);
      if (world) worlds.push({ id, name: world.name, by: world.ownerName, people: peopleIn(id), open: Boolean(me) && k.worlds.can(me, world, 'visit'), own: world.ownerId === userId });
    }
    const { id, name, tag, motto, look, created } = row, rallyAt = row.rallyAt > k.now() ? row.rallyAt : 0;
    return { row: { id, name, tag, motto, look, color: row.card.color, rank: row.members.get(userId).rank, created, members, worlds, rallyAt } };
  }
  /** The page of a Row for everybody else: no list of members, nobody's place. */
  function page(row) {
    const captain = inOrder(row)[0], { id, name, tag, motto, look, created } = row;
    return { id, name, tag, motto, look, color: row.card.color, created, size: row.members.size, captain: captain ? s.person(captain.id) : null };
  }

  // ── telling the Row ─────────────────────────────────────────────────────
  const changed = new Set();             // rows with news
  const moved = new Set();               // user ids
  const outbox = new Map();              // user id -> function that sends
  let flushing = false, placing = false, sending = false;

  function send() {
    sending = false;
    const until = performance.now() + SLICE;
    for (const [userId, fn] of outbox) {
      outbox.delete(userId);
      fn(userId);
      if (outbox.size && performance.now() > until) { sending = true; k.after(15, send); return; }
    }
  }
  const online = row => [...row.members.keys()].filter(id => k.users.isOnline(id));

  /** Sends the Row to everybody in it who is here, a moment later and only once. */
  function touch(row) {
    changed.add(row);
    if (flushing) return;
    flushing = true;
    k.after(TOGETHER, () => {
      flushing = false;
      for (const r of changed) for (const id of online(r)) outbox.set(id, userId => s.tell(userId, 'social.row', state(userId)));
      changed.clear();
      if (!sending) send();
    });
  }
  function walked(userId) {
    if (!standing.has(userId)) return;
    moved.add(userId);
    if (placing) return;
    placing = true;
    k.after(PLACES, () => {
      placing = false;
      const news = new Map();            // row -> ids that moved
      for (const id of moved) { const row = standing.get(id); if (row) { if (!news.has(row)) news.set(row, []); news.get(row).push(id); } }
      for (const [row, ids] of news) {
        const all = online(row);
        for (const viewer of all) {
          if (outbox.has(viewer)) continue;                                    // the whole Row is on its way to them
          const about = moved.has(viewer) ? [...new Set([...all, ...ids])] : ids;         // who changes the room sees everybody anew
          outbox.set(viewer, to => s.tell(to, 'social.row.places', { places: Object.fromEntries(about.map(id => [id, s.whereIs(to, id)])) }));
        }
      }
      moved.clear();
      if (!sending) send();
    });
  }

  /** The tag on the name plate, for everybody in the same room. */
  function wear(userId) {
    const card = standing.get(userId)?.card;
    k.rooms.playerOf(userId)?.extra({ row: card ? { id: card.id, tag: card.tag, color: card.color } : null });
  }

  k.bus.on('room:join', ({ player }) => { if (standing.has(player.id)) wear(player.id); walked(player.id); });
  k.bus.on('room:leave', ({ player }) => walked(player.id));
  k.bus.on('user:online', ({ user }) => walked(user.id));
  k.bus.on('user:offline', ({ user }) => walked(user.id));
  k.bus.on('social:share', ({ userId }) => walked(userId));
  k.bus.on('user:update', ({ user, patch }) => {
    const row = standing.get(user.id);
    if (row && ['name', 'color', 'avatar', 'initials'].some(key => key in patch)) touch(row);
  });
  // rallyAt is the server time from which the next Rally can be called, 0 when that is now.
  k.bus.on('social:rally', ({ rowId }) => { const row = rows.get(rowId); if (row) { row.rallyAt = k.now() + TIME.rallyRest; touch(row); } });

  // ── checks ──────────────────────────────────────────────────────────────
  const mine = userId => standing.get(userId) ?? k.fail('You are not in a Row.');
  function mineAs(userId, ranks, sentence) {
    const row = mine(userId);
    if (!ranks.includes(row.members.get(userId).rank)) k.fail(sentence);
    return row;
  }
  const memberOf = (row, id) => row.members.get(id) ?? k.fail(`${s.nameOf(id)} is not in your Row.`);

  /** Names and tags last, so a rude word in them is refused and not only covered with stars. */
  function label(text, what) {
    if (s.clean(text) !== text) k.fail(`That ${what} is not allowed here. Please choose another one.`);
    return text;
  }
  function goodName(raw, self) {
    const plain = visible(raw).normalize('NFC').replace(/\s+/g, ' ').trim();
    if (self && plain === self.name) return plain;                             // whoever only changes the banner keeps the name, also one from before a new rule
    const name = label(plain, 'name'), key = fold(name);
    if ([...name].length < 3) k.fail('The name of a Row has at least 3 characters.');
    if (!NAME.test(name) || /\p{M}{3}/u.test(name)) k.fail('The name of a Row can use letters, digits, spaces and simple punctuation.');
    if (key.replace(/ /g, '').length < 2) k.fail('The name of a Row needs at least two letters or digits.');
    const seen = k.users._fold?.(name) ?? '';                                   // in small letters, so it is asked only where it found more than capitals
    if (soundsOfficial(name) || (seen !== name.toLowerCase() && soundsOfficial(seen))) k.fail('That name is reserved: it sounds like the people who look after this place, or like somebody from its story. Please choose another one.');
    const other = names.get(twin(key));
    if (other && other !== self) k.fail(`There already is a Row called ${other.name}${fold(other.name) === key ? '' : ', and the two look the same'}. Please choose another name.`);
    if (mixes(name)) k.fail('One word of that name mixes two alphabets whose letters look alike, so people would take it for another name. Write each word in one alphabet.');
    return name;
  }
  function goodTag(raw, self) {
    const plain = visible(raw).normalize('NFKC').toUpperCase().trim();
    if (self && plain === self.tag) return plain;
    const tag = label(plain, 'tag');
    if (!TAG.test(tag)) k.fail('A tag has 2 to 4 letters or digits.');
    if (tagSoundsOfficial(tag)) k.fail(`The tag ${tag} is reserved: beside a name it looks like the sign of somebody who looks after this place. Please choose another one.`);
    const other = tags.get(twinTag(tag));
    if (other && other !== self) k.fail(`The tag ${other.tag} belongs to ${other.name}${other.tag === tag ? '' : `, and ${tag} looks the same`}. Please choose another one.`);
    if (mixes(tag)) k.fail('That tag mixes two alphabets whose letters look alike. Write it in one alphabet.');
    return tag;
  }

  // ── founding and changing ───────────────────────────────────────────────
  s.on('social.row.get', (ctx, { id }) => {
    const me = ctx.user.id;
    if (id && standing.get(me)?.id !== id) return { row: page(rows.get(id) ?? k.fail('That Row does not exist any more.')) };
    const row = standing.get(me);
    // Worlds this person could still link, for the list to choose from.
    const yours = row && row.members.get(me).rank !== 'member' ? k.worlds.list({ owner: me, sort: 'name' }).filter(w => !row.worlds.has(w.id)).map(w => ({ id: w.id, name: w.name })) : [];
    return { ...state(me), yours };
  });

  s.on('social.row.found', (ctx, d) => {
    const me = ctx.user.id;
    if (standing.has(me)) k.fail('You are in a Row already. Leave it before you start another one.');
    s.mayTalk(me);
    const made = { id: k.uid('row'), name: goodName(d.name), tag: goodTag(d.tag), motto: s.clean(d.motto), look: cleanLook(d.look), created: k.now() };
    db.tx(() => {
      db.run('INSERT INTO social_rows (id, name, name_key, tag, motto, look, created) VALUES (?, ?, ?, ?, ?, ?, ?)', made.id, made.name, fold(made.name), made.tag, made.motto, JSON.stringify(made.look), made.created);
      db.run('INSERT INTO social_row_members VALUES (?, ?, ?, ?)', me, made.id, 'captain', made.created);
    });
    const row = keep(made);
    put(row, me, 'captain', made.created);
    joined(row, me);
    return state(me);
  });

  s.on('social.row.change', (ctx, d) => {
    const row = mineAs(ctx.user.id, ['captain'], 'Only the captain can change the name and the banner.');
    if (d.name !== undefined || d.tag !== undefined || d.motto !== undefined) s.mayTalk(ctx.user.id);
    const next = {
      name: d.name === undefined ? row.name : goodName(d.name, row), tag: d.tag === undefined ? row.tag : goodTag(d.tag, row),
      motto: d.motto === undefined ? row.motto : s.clean(d.motto), look: d.look === undefined ? row.look : cleanLook(d.look),
    };
    db.run('UPDATE social_rows SET name = ?, name_key = ?, tag = ?, motto = ?, look = ? WHERE id = ?', next.name, fold(next.name), next.tag, next.motto, JSON.stringify(next.look), row.id);
    const repaint = !same(row.look, next.look);
    release(row);
    Object.assign(row, next);
    claim(row);
    describe(row);
    for (const id of row.members.keys()) wear(id);
    if (repaint) for (const room of k.rooms.all()) for (const prop of room.props.all(BANNER)) paint(room, prop);
    touch(row);
    return state(ctx.user.id);
  });

  // ── coming and going ────────────────────────────────────────────────────
  function joined(row, userId) {
    wear(userId);
    touch(row);
    k.bus.emit('social:row', { rowId: row.id, userId, joined: true });
  }

  /** Takes somebody out of the Row. A captain is followed by the longest-serving keeper, then member; the last one out dissolves it. */
  function remove(row, userId) {
    const was = row.members.get(userId), rest = inOrder(row).filter(m => m.id !== userId && k.users.get(m.id));
    const heir = was.rank === 'captain' ? rest[0] ?? null : null, taken = [...row.worlds].filter(([, by]) => by === userId).map(([id]) => id);
    db.tx(() => {
      if (!rest.length) { db.run('DELETE FROM social_rows WHERE id = ?', row.id); return; }        // members and worlds go with it
      db.run('DELETE FROM social_row_members WHERE user_id = ?', userId);
      db.run('DELETE FROM social_row_worlds WHERE row_id = ? AND by_id = ?', row.id, userId);
      if (heir) db.run("UPDATE social_row_members SET rank = 'captain' WHERE user_id = ?", heir.id);
    });
    const out = rest.length ? [userId] : [...row.members.keys()];
    for (const id of out) { row.members.delete(id); standing.delete(id); }
    for (const id of taken) { row.worlds.delete(id); links.delete(id); }
    row.order = null;
    if (heir) { heir.rank = 'captain'; s.note(heir.id, `You are the captain of ${row.name} now.`, 'good'); }
    for (const id of out) { wear(id); outbox.delete(id); s.tell(id, 'social.row', { row: null }); }
    if (rest.length) touch(row); else { changed.delete(row); forget(row); }
    k.bus.emit('social:row', { rowId: row.id, userId, joined: false });
  }

  s.on('social.row.invite', (ctx, { to }) => {
    const me = ctx.user.id, row = mineAs(me, ['captain', 'keeper'], 'Only the captain and the keepers can invite people.');
    s.mayReach(me, to);
    const name = s.nameOf(to), key = `${row.id} ${to}`, now = k.now(), theirs = standing.get(to);
    if (theirs) k.fail(theirs === row ? `${name} is in your Row already.` : `${name} is in another Row already.`);
    if (row.members.size >= MOST.rowMembers) k.fail(`A Row holds ${MOST.rowMembers} people, and yours is full.`);
    if (!k.users.isOnline(to)) k.fail(`${name} is not online right now.`);
    for (const [id, i] of invites) if (i.until <= now) invites.delete(id);
    const open = invites.get(key);
    if (open) k.fail(open.no ? `${name} said no a moment ago. Try again another time.` : `${name} has not answered yet.`);
    invites.set(key, { row, from: me, until: now + TIME.invite, no: false });
    s.tell(to, 'social.row.invited', { row: { ...row.card, look: row.look, motto: row.motto }, from: s.person(me), size: row.members.size });
    return {};
  });

  s.on('social.row.answer', (ctx, { row: rowId, yes }) => {
    const me = ctx.user.id, key = `${rowId} ${me}`, invite = invites.get(key), row = rows.get(rowId);
    if (!invite || invite.no || invite.until <= k.now()) k.fail('That invitation has run out. Ask them to send another one.');
    if (!yes) {
      Object.assign(invite, { no: true, until: k.now() + NOT_AGAIN });
      s.note(invite.from, `${ctx.user.name} would rather not join a Row right now.`);
      return {};
    }
    invites.delete(key);
    if (!['captain', 'keeper'].includes(row.members.get(invite.from)?.rank)) k.fail(`Whoever invited you can no longer do that. Ask the captain of ${row.name}.`);
    s.mayReach(me, invite.from);                             // one of the two may have blocked the other since
    if (standing.has(me)) k.fail('You are in a Row already. Leave it first.');
    if (row.members.size >= MOST.rowMembers) k.fail(`${row.name} is full by now: ${MOST.rowMembers} people is the most.`);
    const since = k.now();
    db.run('INSERT INTO social_row_members VALUES (?, ?, ?, ?)', me, row.id, 'member', since);
    for (const id of online(row)) s.note(id, `${ctx.user.name} is in your Row now.`, 'good');
    put(row, me, 'member', since);
    joined(row, me);
    return state(me);
  });

  s.on('social.row.leave', ctx => { remove(mine(ctx.user.id), ctx.user.id); return { row: null }; });

  s.on('social.row.kick', (ctx, { id }) => {
    const me = ctx.user.id, row = mineAs(me, ['captain', 'keeper'], 'Only the captain and the keepers can send people away.');
    if (id === me) k.fail('To go yourself, leave the Row.');
    if (memberOf(row, id).rank !== 'member' && row.members.get(me).rank !== 'captain') k.fail('Keepers can only send members away. Ask the captain.');
    remove(row, id);
    s.note(id, `You are no longer in the Row ${row.name}.`);
    return {};
  });

  s.on('social.row.rank', (ctx, { id, rank }) => {
    const me = ctx.user.id, row = mineAs(me, ['captain'], 'Only the captain can change ranks.');
    if (id === me) k.fail('A Row needs a captain. Hand it to somebody else first.');
    const them = memberOf(row, id);
    if (them.rank === rank) return {};
    db.tx(() => {
      if (rank === 'captain') db.run("UPDATE social_row_members SET rank = 'keeper' WHERE user_id = ?", me);
      db.run('UPDATE social_row_members SET rank = ? WHERE user_id = ?', rank, id);
    });
    if (rank === 'captain') row.members.get(me).rank = 'keeper';
    them.rank = rank;
    row.order = null;
    s.note(id, { captain: `${row.name} is yours now, captain.`, keeper: `You are a keeper of ${row.name} now. You can invite people and link your worlds.`, member: `You are a member of ${row.name} again.` }[rank], rank === 'member' ? 'info' : 'good');
    touch(row);
    return {};
  });

  // ── worlds of the Row ───────────────────────────────────────────────────
  function unlink(row, worldId) {
    db.run('DELETE FROM social_row_worlds WHERE row_id = ? AND world_id = ?', row.id, worldId);
    row.worlds.delete(worldId);
    if (links.get(worldId) === row) links.delete(worldId);
    touch(row);
  }

  s.on('social.row.link', (ctx, { world: worldId, on }) => {
    const me = ctx.user.id, row = mine(me), { rank } = row.members.get(me);
    if (!on) {
      if (!row.worlds.has(worldId)) return {};
      if (rank === 'member' && row.worlds.get(worldId) !== me) k.fail('Only its owner, the captain and the keepers can take a world off the list.');
      unlink(row, worldId);
      return {};
    }
    if (rank === 'member') k.fail('Only the captain and the keepers can link worlds.');
    const world = k.worlds.get(worldId) ?? k.fail('That world is no longer here.');
    if (world.ownerId !== me) k.fail('Only the owner of a world can link it.');
    if (row.worlds.has(worldId)) return {};
    if (row.worlds.size >= MOST.rowWorlds) k.fail(`A Row has room for ${MOST.rowWorlds} worlds. Take one off the list first.`);
    db.run('INSERT INTO social_row_worlds VALUES (?, ?, ?, ?)', row.id, worldId, me, k.now());
    row.worlds.set(worldId, me);
    links.set(worldId, row);
    touch(row);
    return {};
  });

  s.on('social.row.go', async (ctx, { world: worldId }) => {
    const me = ctx.user.id;
    if (!mine(me).worlds.has(worldId)) k.fail('That world does not belong to your Row any more.');
    const world = k.worlds.get(worldId) ?? k.fail('That world is no longer here.');
    if (!k.worlds.can(ctx.user, world, 'visit')) k.fail(`${world.name} is private. ${world.ownerName || 'Its owner'} can invite you.`);
    if (ctx.room?.world.id === worldId) k.fail(`You are in ${world.name} already.`);
    await k.rooms.send(me, worldId);
    return { world: { id: worldId, name: world.name } };
  });

  k.bus.on('world:remove', ({ world }) => { const row = links.get(world.id); if (row) unlink(row, world.id); });
  k.bus.on('world:update', ({ world, patch }) => {
    const row = links.get(world.id);
    if (!row) return;
    if ('ownerId' in patch) {
      if (!row.members.has(world.ownerId)) { unlink(row, world.id); return; }
      db.run('UPDATE social_row_worlds SET by_id = ? WHERE row_id = ? AND world_id = ?', world.ownerId, row.id, world.id);
      row.worlds.set(world.id, world.ownerId);
    }
    if ('ownerId' in patch || 'name' in patch || 'visibility' in patch) touch(row);
  });
  k.bus.on('user:remove', ({ user }) => {
    for (const [key, i] of invites) if (i.from === user.id || key.endsWith(` ${user.id}`)) invites.delete(key);
    const row = standing.get(user.id);
    if (row) remove(row, user.id);
  });

  // ── the banner in the world ─────────────────────────────────────────────
  /** Gives a banner that hangs somewhere the look its Row has now. The banner of a dissolved Row keeps its last one. */
  function paint(room, prop) {
    const row = rows.get(prop.data.row);
    if (row && !same(prop.data.look, row.look)) room.props.update(prop.id, { data: { look: row.look } });
  }
  k.props.handle(BANNER, {
    place(room, prop, player) {
      if (!player) return;                                   // hung up by a module, which knows whose it is
      const row = standing.get(player.id) ?? k.fail('This banner belongs to a Row. Start one in the People panel, then hang it here.');
      prop.data = { row: row.id, look: { ...row.look } };
    },
    open: paint,
  });
  // Whose banner it is and how it looks is not for builders to edit; moving it is fine.
  k.worlds.guard(({ action, detail }) => {
    const data = action === 'build' && detail?.prop?.type === BANNER ? detail.patch?.data : null;
    if (!data) return undefined;
    const now = detail.prop.data;
    return (data.row === undefined || data.row === now.row) && (data.look === undefined || same(data.look, now.look)) ? undefined : false;
  });

  return {
    of: userId => standing.get(userId)?.card ?? null,
    members: rowId => { const row = rows.get(rowId); return row ? inOrder(row).map(m => ({ ...m })) : []; },
    look: rowId => { const row = rows.get(rowId); return row ? { ...row.look } : null; },
  };
}
