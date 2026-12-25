// Badges: listens to what happens, counts it and hands the pins out. Owner: W09.3.
// The rules stand in badge-rules.js, the definitions in shared/badges.js and secret-badges.js.
import { AIR, cellNum, cellShape } from '../../../shared/cells.js';
import { MOST_PER_EDIT } from '../shared/badges.js';
import { TELL } from '../shared/messages.js';
import { RULES, openEyes, remembered, watchOwners } from './badge-rules.js';
import { SECRETS, SECRET_RULES, VEILED } from './secret-badges.js';

const WRITE_MS = 4000;                        // what hands do is written down this often, not at every block
const SEND_MS = 500;                          // counters reach the browser in bundles
const GREET_MS = 700;                         // after coming online: first the world, then the news
const TOGETHER_MS = 60000;                    // two people build side by side when both did something within a minute
const LOOK_BACK_MS = 86400000;                // the long list of visits is read once a day for each person, not at every reload
const CHUNKS = 256, SPOTS = 2000;             // how much of somebody's work is remembered, so that doing it over again does not count
const NATURAL = new Set(['Earth', 'Ores and crystals', 'Plants']);       // what lies where earth was moved, and comes back when a stroke is taken back
const WIRE = ['id', 'title', 'blurb', 'icon', 'tone', 'group', 'order', 'shape', 'goal', 'key', 'needs'];

const pick = (d, keys) => Object.fromEntries(keys.filter(key => d[key] !== undefined).map(key => [key, d[key]]));

export function createBadges(a) {
  const { k, data } = a, defs = k.reg.kind('badges'), secrets = new Map(SECRETS.map(d => [d.id, d]));
  const defOf = id => defs.get(id) ?? secrets.get(id) ?? null;
  const running = def => !def.needs || k.modules.list().some(m => m.id === def.needs && m.on);
  /** For the person who has it. Where a secret comes from stays here. */
  const wire = def => (secrets.has(def.id) ? pick(def, WIRE.filter(key => key !== 'key' && key !== 'goal')) : pick(def, WIRE));

  // ── handing out ─────────────────────────────────────────────────────────
  /** What somebody has, newest first, without the badges of modules that are not running now. */
  const mineOf = userId => data.badges.of(userId).filter(b => { const def = defOf(b.id); return def && running(def); });
  const news = (userId, id, at, away) => k.net.toUser(userId, TELL.badge, { def: wire(defOf(id)), at, count: mineOf(userId).length, away });

  /** Who is not here finds the pin at the next visit. arriving: they are just coming in. */
  function tell(userId, id, arriving) {
    const at = k.now();
    if (!news(userId, id, at, false)) k.store.set(`user:${userId}`, 'new', [...k.store.get(`user:${userId}`, 'new', []), { id, at, ...(arriving && { arriving }) }]);
    k.bus.emit('accounts:badge', { userId, badge: id });
  }

  /** True when it is new. Unknown badges and unknown people get nothing. */
  function award(userId, badgeId, arriving = false) {
    if (!defOf(badgeId) || !k.users.get(userId) || !data.badges.give(userId, badgeId)) return false;
    // Another squad may do this inside a step that fails later. This runs after that step and looks whether the badge is really there.
    queueMicrotask(() => {
      try { if (data.badges.has(userId, badgeId)) tell(userId, badgeId, arriving); } catch (err) { k.log.error(`the badge "${badgeId}" could not be announced:`, err); }
    });
    return true;
  }

  function handOverLate(userId) {
    const scope = `user:${userId}`, late = k.store.get(scope, 'new', []);
    if (!late.length || !k.users.isOnline(userId)) return;
    k.store.del(scope, 'new');
    for (const { id, at, arriving } of late) if (defOf(id) && data.badges.has(userId, id)) news(userId, id, at, !arriving);
  }

  // ── counting ────────────────────────────────────────────────────────────
  let ladders = null;                         // key -> the badges its counter leads to. Built late: every module may add some
  function ladder(key) {
    if (!ladders) {
      ladders = new Map();
      for (const d of [...defs.all(), ...secrets.values()]) if (d.key && d.goal) ladders.set(d.key, [...(ladders.get(d.key) ?? []), d]);
    }
    return ladders.get(key) ?? [];
  }
  const isPublic = key => ladder(key).some(d => !secrets.has(d.id));

  const outbox = new Map();                   // userId -> { key: n }
  function send(userId, key, n) {
    if (!isPublic(key) || !k.users.isOnline(userId)) return;
    if (!outbox.size) k.after(SEND_MS, () => { for (const [id, progress] of outbox) k.net.toUser(id, TELL.progress, { progress }); outbox.clear(); });
    outbox.set(userId, { ...outbox.get(userId), [key]: n });
  }
  /** A counter stands at n now. before: what it was, so that only the steps in between are looked at. */
  function reached(userId, key, n, before) {
    if (n <= before) return;
    send(userId, key, n);
    for (const d of ladder(key)) if (d.goal > before && d.goal <= n) award(userId, d.id);
  }
  function count(userId, key, n = 1) {
    if (n > 0) { const now = data.progress.add(userId, key, n); reached(userId, key, now, now - Math.floor(n)); }
  }
  function mark(userId, key, item) {
    if (item === null || item === undefined) return;
    const now = data.progress.mark(userId, key, item);
    reached(userId, key, now, now - 1);
  }
  function best(userId, key, n) {
    if (!(n > 0)) return;
    const before = data.progress.get(userId, key);         // a record can jump: from 1 to 12 passes 5 as well
    reached(userId, key, data.progress.best(userId, key, n), before);
  }

  function follow(rule, p) {
    if (rule.when && !rule.when(p, k)) return;
    for (const userId of new Set([rule.who(p, k)].flat())) {
      if (!userId || !k.users.get(userId)) continue;
      if (rule.badge) award(userId, rule.badge, rule.arriving);
      else if (rule.mark) mark(userId, rule.key, rule.mark(p, userId));
      else if (rule.best) best(userId, rule.key, rule.best(p));
      else count(userId, rule.key, rule.count ? rule.count(p) : 1);
    }
  }
  for (const rule of [...RULES, ...SECRET_RULES]) k.bus.on(rule.event, p => follow(rule, p));
  watchOwners(k);
  openEyes(k, { apart: (x, y) => data.blocks.between(x, y) });

  // ── hands: blocks and things ────────────────────────────────────────────
  // Edits come many times a second. They are added up here and written every few seconds. A spot counts once, so taking a block away
  // and putting it back, or undoing and redoing, gets nobody anywhere.
  const hands = new Map();                    // userId -> what these hands did and what is not written yet
  function handsOf(userId, room) {
    let h = hands.get(userId);
    if (!h) {
      hands.set(userId, h = {
        id: userId, spots: new Map(), things: new Set(), kinds: new Set(), shapes: new Set(), types: new Set(), beside: new Set(), room: null, at: 0,
        first: !data.progress.get(userId, 'blocks'), sum: { blocks: 0, lamps: 0, things: 0 }, seen: [], top: false, waiting: false,
      });
    }
    h.room = room.key;
    h.at = k.now();
    return h;
  }
  const oldest = many => many.delete(many.keys().next().value);
  const shaping = new Set();                  // who has a tool in the hand that moves earth. The page says so; a page that lies only keeps what it had
  a.ask('accounts.earth', (ctx, { on }) => { if (on) shaping.add(ctx.user.id); else shaping.delete(ctx.user.id); return {}; });

  /** The spots of one chunk somebody has built on, one bit each. */
  function spotsIn(h, key) {
    let bits = h.spots.get(key);
    if (!bits) {
      if (h.spots.size >= CHUNKS) oldest(h.spots);
      h.spots.set(key, bits = new Uint32Array(1024));
    }
    return bits;
  }
  function see(h, set, key, item) {
    if (set.has(item)) return;
    set.add(item);
    h.seen.push([key, item]);
  }

  k.bus.on('edit', ({ room, userId, cells }) => {
    if (!userId || !k.users.get(userId)) return;
    const h = handsOf(userId, room), { defs: blocks } = k.blockInfo, top = room.voxels.size[1] - 1, earth = shaping.has(userId);
    let fresh = 0, chunk = -1, bits = null, moved = null;
    for (let i = 0; i < cells.length; i += 4) {
      const cell = cells[i + 3], num = cellNum(cell);
      if (cell === AIR && !earth) continue;
      const x = cells[i], y = cells[i + 1], z = cells[i + 2], c = (y >> 5) * 4096 + (z >> 5) * 64 + (x >> 5);
      if (c !== chunk) {
        chunk = c;
        const key = `${room.world.id}:${c}`, shaped = `earth ${key}`;
        if (earth) moved = spotsIn(h, shaped); else { moved = h.spots.get(shaped) ?? null; bits = spotsIn(h, key); }
      }
      const spot = (y & 31) << 10 | (z & 31) << 5 | (x & 31), at = spot >> 5, bit = 1 << (spot & 31);
      if (earth) { moved[at] |= bit; continue; }
      if (bits[at] & bit || (moved && moved[at] & bit && NATURAL.has(blocks[num]?.category))) continue;      // earth where earth was moved is a stroke taken back. A floor laid there is work like any other
      bits[at] |= bit;
      if (fresh++ < MOST_PER_EDIT && blocks[num]?.light) h.sum.lamps++;
      see(h, h.kinds, 'kinds', num);
      see(h, h.shapes, 'shapes', cellShape(cell));
      if (y === top) h.top = true;
    }
    if (!fresh) return;
    h.sum.blocks += Math.min(fresh, MOST_PER_EDIT);
    h.waiting = true;
    if (h.first) { h.first = false; write(h); }           // nobody waits for the pin of the first block
  });

  k.bus.on('prop:place', ({ room, prop, player }) => {
    if (!player) return;
    const h = handsOf(player.id, room), spot = `${room.world.id} ${prop.type} ${Math.round(prop.x)} ${Math.round(prop.y)} ${Math.round(prop.z)}`;
    if (h.things.has(spot)) return;
    if (h.things.size >= SPOTS) oldest(h.things);
    h.things.add(spot);
    h.sum.things++;
    see(h, h.types, 'thing-kinds', prop.type);
    h.waiting = true;
  });

  function write(h) {
    if (!h.waiting) return;
    h.waiting = false;
    const { sum, seen } = h;
    h.sum = { blocks: 0, lamps: 0, things: 0 };
    h.seen = [];
    if (!k.users.get(h.id)) return;
    k.db.tx(() => {
      for (const key in sum) count(h.id, key, sum[key]);
      for (const [key, item] of seen) mark(h.id, key, item);
      if (h.top) { h.top = false; award(h.id, 'accounts:ceiling'); }
      for (const o of hands.values()) {
        if (o === h || o.room !== h.room || h.beside.has(o.id) || h.at - o.at > TOGETHER_MS) continue;
        h.beside.add(o.id); o.beside.add(h.id);
        mark(h.id, 'built-with', o.id); mark(o.id, 'built-with', h.id);
      }
    });
  }
  const writeAll = () => { for (const h of hands.values()) write(h); };
  k.every(WRITE_MS, writeAll);
  k.bus.on('server:stop', writeAll);

  // ── coming, going, asking ───────────────────────────────────────────────
  /** Goals that were reached before anybody counted. */
  function catchUp(user) {
    const me = user.id, scope = `user:${me}`, visits = k.now() - k.store.get(scope, 'looked', 0) > LOOK_BACK_MS;
    try {
      k.db.tx(() => {
        if (visits) k.store.set(scope, 'looked', k.now());
        remembered(k, user, { visits, give: id => award(me, id), mark: (key, item) => mark(me, key, item), best: (key, n) => best(me, key, n) });
        for (const [key, n] of Object.entries(data.progress.of(me))) for (const d of ladder(key)) if (d.goal <= n) award(me, d.id);
      });
    } catch (err) { k.log.error(`what ${user.name} did before could not be looked up:`, err); }
  }
  k.bus.on('user:online', ({ user }) => {
    k.after(GREET_MS, () => {
      if (!k.users.isOnline(user.id)) return;
      handOverLate(user.id);
      catchUp(user);
    });
  });
  k.bus.on('user:offline', ({ user }) => {
    const h = hands.get(user.id);
    if (h) { write(h); hands.delete(user.id); }
    shaping.delete(user.id);
  });
  k.bus.on('user:remove', ({ user }) => { hands.delete(user.id); outbox.delete(user.id); });

  const pins = userId => k.store.get(`user:${userId}`, 'pins', []).filter(id => { const def = defOf(id); return def && running(def) && data.badges.has(userId, id); });

  a.ask('accounts.badges', ctx => {
    const me = ctx.user.id, mine = mineOf(me), waiting = hands.get(me)?.sum ?? {}, progress = {}, holders = {}, have = data.badges.holders();
    for (const [key, n] of Object.entries(data.progress.of(me))) if (isPublic(key)) progress[key] = n;
    for (const key in waiting) if (waiting[key]) progress[key] = (progress[key] ?? 0) + waiting[key];
    for (const d of defs.all()) if (running(d)) holders[d.id] = have[d.id] ?? 0;
    return { mine, progress, holders, secrets: mine.filter(b => secrets.has(b.id)).map(b => wire(secrets.get(b.id))), pins: pins(me) };
  });
  a.ask('accounts.pins', (ctx, { ids }) => {
    const me = ctx.user.id;
    k.store.set(`user:${me}`, 'pins', [...new Set(ids)].filter(id => defOf(id) && data.badges.has(me, id)));
    return { pins: pins(me) };
  });

  return {
    award,
    /** Has this person a tool in the hand that moves earth? What it moves is no block somebody has placed. */
    shaping: userId => shaping.has(userId),
    /** For cards: the badges somebody wears, at most three, and how many there are. A secret one keeps its secret. */
    shown: userId => ({
      pins: pins(userId).map(id => (secrets.has(id) ? { ...pick(secrets.get(id), ['id', 'icon', 'tone', 'group', 'shape']), ...VEILED } : wire(defs.get(id)))),
      count: mineOf(userId).length,
    }),
  };
}
