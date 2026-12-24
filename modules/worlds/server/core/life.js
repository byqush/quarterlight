// The life of a world: whose coin lit it, who likes it, what visitors wrote, how many came and how long they stayed.
// Every number is counted here from what really happened; nothing is estimated.
import { MOST } from '../../shared/messages.js';

const DAY = 86400000;
const PAGE = 20;

export function createLife(k, w) {
  const { db, now } = k;
  db.migrate([
    'CREATE TABLE worlds_lit (world_id TEXT PRIMARY KEY, user_id TEXT NOT NULL, at INTEGER NOT NULL) STRICT',
    'CREATE TABLE worlds_likes (world_id TEXT NOT NULL, user_id TEXT NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (world_id, user_id)) STRICT, WITHOUT ROWID',
    'CREATE INDEX worlds_likes_user ON worlds_likes (user_id)',
    'CREATE TABLE worlds_book (id TEXT PRIMARY KEY, world_id TEXT NOT NULL, user_id TEXT NOT NULL, text TEXT NOT NULL, at INTEGER NOT NULL) STRICT',
    'CREATE INDEX worlds_book_world ON worlds_book (world_id, at)',
    'CREATE TABLE worlds_stays (world_id TEXT NOT NULL, user_id TEXT NOT NULL, day INTEGER NOT NULL, times INTEGER NOT NULL, ms INTEGER NOT NULL, PRIMARY KEY (world_id, user_id)) STRICT, WITHOUT ROWID',
    'CREATE TABLE worlds_days (world_id TEXT NOT NULL, day INTEGER NOT NULL, people INTEGER NOT NULL, times INTEGER NOT NULL, ms INTEGER NOT NULL, PRIMARY KEY (world_id, day)) STRICT, WITHOUT ROWID',
    'ALTER TABLE worlds_stays ADD COLUMN last INTEGER NOT NULL DEFAULT 0',                  // when the last visit began, for "while you were away"
  ]);
  const TABLES = ['worlds_lit', 'worlds_likes', 'worlds_book', 'worlds_stays', 'worlds_days'];

  const lit = new Map(db.all('SELECT world_id, user_id, at FROM worlds_lit').map(r => [r.world_id, { by: r.user_id, at: r.at }]));
  const likes = new Map(db.all('SELECT world_id, count(*) AS n FROM worlds_likes GROUP BY world_id').map(r => [r.world_id, r.n]));
  const today = () => Math.floor(now() / DAY);

  // ── visits ──────────────────────────────────────────────────────────────
  // The owner is no visitor. Somebody who comes back after a lost line within the same stay never left, the kernel sees to that.
  k.bus.on('room:join', ({ room, player }) => {
    player.data.worldsSince = now();
    if (room.world.ownerId === player.id) return;
    const day = today(), known = db.get('SELECT day FROM worlds_stays WHERE world_id = ? AND user_id = ?', room.world.id, player.id);
    db.tx(() => {
      db.run('INSERT INTO worlds_stays (world_id, user_id, day, times, ms, last) VALUES (?, ?, ?, 1, 0, ?) ON CONFLICT DO UPDATE SET day = excluded.day, times = times + 1, last = excluded.last', room.world.id, player.id, day, now());
      db.run('INSERT INTO worlds_days VALUES (?, ?, 1, 1, 0) ON CONFLICT DO UPDATE SET people = people + ?, times = times + 1', room.world.id, day, known?.day === day ? 0 : 1);
    });
  });
  k.bus.on('room:leave', ({ room, player }) => {
    const ms = Math.max(0, Math.round(now() - (player.data.worldsSince ?? now())));
    if (!ms || room.world.ownerId === player.id || !k.worlds.get(room.world.id)) return;
    db.tx(() => {
      db.run('UPDATE worlds_stays SET ms = ms + ? WHERE world_id = ? AND user_id = ?', ms, room.world.id, player.id);
      db.run('INSERT INTO worlds_days VALUES (?, ?, 0, 0, ?) ON CONFLICT DO UPDATE SET ms = ms + excluded.ms', room.world.id, today(), ms);
    });
  });
  k.bus.on('world:remove', ({ world }) => {
    lit.delete(world.id);
    likes.delete(world.id);
    db.tx(() => { for (const table of TABLES) db.run(`DELETE FROM ${table} WHERE world_id = ?`, world.id); });
  });

  const wasThere = (worldId, userId) => !!db.get('SELECT 1 FROM worlds_stays WHERE world_id = ? AND user_id = ?', worldId, userId);

  const life = {
    // ── the coin ──
    /** { by, at } when somebody dropped a coin in, otherwise null. */
    lit: worldId => lit.get(worldId) ?? null,
    /** True for the first coin only. */
    light(worldId, userId) {
      const at = now();
      if (!db.run('INSERT INTO worlds_lit VALUES (?, ?, ?) ON CONFLICT DO NOTHING', worldId, userId, at).changes) return false;
      lit.set(worldId, { by: userId, at });
      return true;
    },

    // ── likes ──
    likes: worldId => likes.get(worldId) ?? 0,
    liked: (worldId, userId) => !!userId && !!db.get('SELECT 1 FROM worlds_likes WHERE world_id = ? AND user_id = ?', worldId, userId),
    /** Likes of the last so many days. */
    fresh: (worldId, days) => db.get('SELECT count(*) AS n FROM worlds_likes WHERE world_id = ? AND at > ?', worldId, now() - days * DAY).n,
    likedBy: userId => db.all('SELECT world_id FROM worlds_likes WHERE user_id = ? ORDER BY at DESC', userId).map(r => r.world_id),
    wasThere,

    /** The last `n` days, oldest first, days without anybody included: [{ day (ms at its start), people, times, ms }]. */
    days(worldId, n = 28) {
      const last = today(), rows = new Map(db.all('SELECT day, people, times, ms FROM worlds_days WHERE world_id = ? AND day > ?', worldId, last - n).map(r => [r.day, r]));
      return Array.from({ length: n }, (_, i) => { const day = last - n + 1 + i, r = rows.get(day); return { day: day * DAY, people: r?.people ?? 0, times: r?.times ?? 0, ms: r?.ms ?? 0 }; });
    },
    /** Everybody who ever came: { people, times, ms, returned } where returned = people who came more than once. */
    stays(worldId) {
      const r = db.get('SELECT count(*) AS people, coalesce(sum(times), 0) AS times, coalesce(sum(ms), 0) AS ms, coalesce(sum(times > 1), 0) AS returned FROM worlds_stays WHERE world_id = ?', worldId);
      return { ...r };
    },
  };

  w.on('like', { rate: [15, 10] }, (ctx, { world: ref, on }) => {
    const world = w.need(ref, ctx.user), { id } = world, me = ctx.user.id;
    if (world.ownerId === me) k.fail('It is your own. Of course you like it.');
    if (on && !wasThere(id, me)) k.fail('Go in and have a look first.');
    const changed = on
      ? db.run('INSERT INTO worlds_likes VALUES (?, ?, ?) ON CONFLICT DO NOTHING', id, me, now()).changes
      : db.run('DELETE FROM worlds_likes WHERE world_id = ? AND user_id = ?', id, me).changes;
    if (changed) {
      likes.set(id, life.likes(id) + (on ? 1 : -1));
      // Told once per person and world, however often somebody changes their mind.
      if (on && k.store.claim(`world:${id}`, `liked:${me}`, 1)) k.bus.emit('worlds:like', { worldId: id, userId: me });
    }
    return { likes: life.likes(id), liked: on };
  });

  // ── the guest book ──────────────────────────────────────────────────────
  const entryFor = (r, me) => {
    const by = k.users.get(r.user_id);
    return { id: r.id, userId: r.user_id, name: by?.name ?? 'Somebody', color: by?.color ?? '#8d8799', text: r.text, at: r.at, mine: r.user_id === me };
  };
  const written = (worldId, userId) => db.get('SELECT count(*) AS n FROM worlds_book WHERE world_id = ? AND user_id = ?', worldId, userId).n;
  /** Why this person cannot write now, or '' when they can. */
  function obstacle(world, user) {
    const wait = w.wait(user, 'The guest book has to wait until then. You can still read it.');
    if (wait) return wait;
    if (!wasThere(world.id, user.id) && world.ownerId !== user.id) return 'Only people who have been here can write in the book.';
    if (written(world.id, user.id) >= MOST.entries) return `You have written ${MOST.entries} lines here. Cross one out to write another.`;
    return '';
  }

  w.on('book', { rate: [30, 10] }, (ctx, { world: ref, before }) => {
    const world = w.need(ref, ctx.user), me = ctx.user.id, accounts = k.tryUse('accounts');
    const rows = db.all('SELECT * FROM worlds_book WHERE world_id = ? AND at < ? ORDER BY at DESC LIMIT ?', world.id, before ?? Number.MAX_SAFE_INTEGER, PAGE + 1);
    const entries = rows.slice(0, PAGE).filter(r => !accounts?.blocked?.(me, r.user_id)).map(r => entryFor(r, me));
    return { entries, more: rows.length > PAGE ? rows[PAGE - 1].at : null, may: obstacle(world, ctx.user), keeper: k.worlds.can(ctx.user, world, 'settings') };
  });
  w.on('sign', { rate: [6, 60] }, (ctx, { world: ref, text }) => {
    const world = w.need(ref, ctx.user), no = obstacle(world, ctx.user);
    if (no) k.fail(no);
    const row = { id: k.uid('g'), user_id: ctx.user.id, text: w.words(text), at: now() };
    db.run('INSERT INTO worlds_book VALUES (?, ?, ?, ?, ?)', row.id, world.id, row.user_id, row.text, row.at);
    k.bus.emit('worlds:signed', { worldId: world.id, userId: ctx.user.id });
    return { entry: entryFor(row, ctx.user.id) };
  });
  w.on('unsign', {}, (ctx, { world: ref, entry }) => {
    const world = w.need(ref, ctx.user), row = db.get('SELECT user_id FROM worlds_book WHERE id = ? AND world_id = ?', entry, world.id);
    if (row && row.user_id !== ctx.user.id && !k.worlds.can(ctx.user, world, 'settings')) k.fail('You can only cross out your own lines.');
    db.run('DELETE FROM worlds_book WHERE id = ? AND world_id = ?', entry, world.id);
    return {};
  });

  return life;
}
