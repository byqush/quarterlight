// What a badge is earned with. Every rule listens to one event of the server bus; nothing a browser claims ever reaches these lines.
//
//   { event, who(p, k), badge, when(p, k) }                  hands the badge out
//   { event, who(p, k), key, count(p) }                      adds to the counter `key`, 1 without count
//   { event, who(p, k), key, mark(p, userId) }               counts different things: people, worlds, places
//   { event, who(p, k), key, best(p) }                       keeps the highest value
//
// arriving: earned by coming in, so nobody was away although the world is not open yet.
// who gives a user id, a list of them, or nothing. Which badges a counter leads to stands in their definitions (key and goal).
// Blocks and things are not here: they come so often that badges.js collects them first.

const idOf = who => (typeof who === 'string' ? who : who?.id ?? null);
const idsOf = many => (many instanceof Map ? [...many.keys()] : [...(many ?? [])].map(idOf));
const others = (list, me) => list.filter(id => id !== me);

/** The owner of a world of a player. Worlds of the house belong to nobody. */
const ownerOf = world => (world && !world.system ? world.ownerId : null);
const ownerBy = (k, worldId) => ownerOf(k.worlds.get(worldId));

const STAGE = new Set(['picture-house', 'round-the-clock', 'model-room', 'desire-lines', 'night-bus', 'light-library']);
const HALLS = ['arcade-door', 'club-door', 'arena-door', 'race-door', 'repair-door'];
const BENCH = 2;                              // metres between two people on one bench
const WAVE = 10;
const GLOW = 0.5;

/** Everybody else sitting on the same bench. Whoever has just walked past it does not count: they would have to use it as well. */
function onBench({ room, prop, player }) {
  return [...room.players.values()].filter(q => q !== player && q.data.accountsBench === prop.id && Math.hypot(q.x - prop.x, q.z - prop.z) < BENCH).map(q => q.id);
}

const owners = new WeakMap();                 // world -> its owner as far as everybody has been told
/** A world that changes hands makes its old owner an editor, just before the change is announced. That is no invitation. */
const invitation = ({ world, userId, role }) => role === 'editor' && Boolean(ownerOf(world)) && userId !== world.ownerId && (owners.get(world) ?? world.ownerId) === world.ownerId;

export function watchOwners(k) {
  const note = world => owners.set(world, world.ownerId);
  k.bus.on('server:ready', () => k.worlds.list().forEach(note));
  k.bus.on('world:create', ({ world }) => note(world));
  k.bus.on('world:update', ({ world, patch }) => { if ('ownerId' in patch) note(world); });
}

export const RULES = [
  // ── people ──
  { event: 'user:signup', who: p => p.user.id, badge: 'accounts:own-name', arriving: true },
  { event: 'user:claim', who: p => p.user.id, badge: 'accounts:own-name', arriving: true },
  { event: 'user:update', who: p => p.user.id, when: p => Boolean(p.patch.bio), badge: 'accounts:introduced' },
  { event: 'avatars:chosen', who: p => p.userId, badge: 'accounts:look' },
  { event: 'accounts:met', who: p => [p.a, p.b], key: 'met', mark: (p, me) => (me === p.a ? p.b : p.a) },
  { event: 'social:friend', who: p => [p.a, p.b], key: 'friends', mark: (p, me) => (me === p.a ? p.b : p.a) },
  { event: 'avatars:duo', who: p => [p.a, p.b], key: 'duos', mark: (p, me) => (me === p.a ? p.b : p.a) },
  { event: 'social:party', who: p => p.members, when: p => p.members.length >= 4, badge: 'accounts:party' },
  { event: 'social:row', who: p => p.userId, when: p => p.joined, badge: 'accounts:row' },
  { event: 'social:rally', who: p => p.userId, badge: 'accounts:rally' },
  { event: 'social:gift', who: p => p.from, badge: 'accounts:gift' },

  // ── building ──
  { event: 'prop:place', who: p => p.player?.id, when: p => p.prop.type === 'core:portal', badge: 'accounts:doorway' },
  { event: 'prop:place', who: p => p.player?.id, when: p => p.prop.type === 'core:neon', badge: 'accounts:neon' },
  { event: 'build:blueprint', who: p => p.userId, badge: 'accounts:blueprint' },
  { event: 'build:raised', who: p => p.userIds, badge: 'accounts:raising' },
  { event: 'logic:kit', who: p => p.userId, badge: 'accounts:kit' },

  // ── worlds ──
  { event: 'world:create', who: p => ownerOf(p.world), badge: 'accounts:made' },
  { event: 'worlds:ignite', who: p => p.userId, badge: 'accounts:lit' },
  { event: 'world:update', who: p => ownerOf(p.world), when: p => Boolean(p.patch.env), badge: 'accounts:sky' },
  { event: 'world:update', who: p => ownerOf(p.world), when: p => p.patch.glow >= GLOW, badge: 'accounts:glow' },
  { event: 'room:join', who: p => others([ownerOf(p.room.world)], p.player.id), key: 'visitors', mark: p => p.player.id },
  { event: 'room:join', who: p => (ownerOf(p.room.world) && ownerOf(p.room.world) !== p.player.id ? p.player.id : null), key: 'visited', mark: p => p.room.world.id },
  { event: 'room:join', who: p => (p.room.players.size > 1 ? ownerOf(p.room.world) : null), key: 'crowd', best: p => p.room.players.size },
  { event: 'worlds:like', who: (p, k) => others([ownerBy(k, p.worldId)], p.userId), key: 'likes' },
  { event: 'worlds:like', who: p => p.userId, key: 'liked', mark: p => p.worldId },
  { event: 'worlds:signed', who: p => p.userId, when: (p, k) => ownerBy(k, p.worldId) !== p.userId, key: 'signed', mark: p => p.worldId },
  { event: 'worlds:signed', who: (p, k) => others([ownerBy(k, p.worldId)], p.userId), badge: 'accounts:guest-book' },
  { event: 'world:role', who: p => ownerOf(p.world), when: invitation, badge: 'accounts:invited' },
  { event: 'world:role', who: p => p.userId, when: invitation, badge: 'accounts:trusted' },

  // ── play ──
  { event: 'logic:win', who: p => p.userId, key: 'wins', mark: p => p.worldId },
  { event: 'logic:win', who: (p, k) => others([ownerBy(k, p.worldId)], p.userId), key: 'hosted', mark: p => p.userId },
  { event: 'race:finish', who: p => p.userId, badge: 'accounts:race-1' },
  { event: 'race:finish', who: p => p.userId, when: p => p.place === 1 && p.count > 1, badge: 'accounts:race-won' },
  { event: 'race:mile', who: p => p.userId, badge: 'accounts:mile' },
  { event: 'arcade:score', who: p => p.userId, key: 'cabinets', mark: p => p.cabinet },
  { event: 'arcade:score', who: p => p.userId, when: p => Boolean(p.record), badge: 'accounts:record' },
  { event: 'combat:wave', who: p => idsOf(p.players), badge: 'accounts:duel' },                      // the first cleared wave. A single machine is no fight won
  { event: 'combat:kill', who: p => idOf(p.by), when: p => p.kind === 'player' && idOf(p.target) !== idOf(p.by), badge: 'accounts:duel' },
  { event: 'combat:wave', who: p => idsOf(p.players), when: p => p.wave >= WAVE, badge: 'accounts:wave' },
  { event: 'motion:course', who: p => p.userId, when: p => Boolean(p.medal), badge: 'accounts:course' },

  // ── the city ──
  { event: 'shell:toured', who: p => p.userId, badge: 'accounts:toured' },
  { event: 'prop:use', who: p => p.player.id, when: p => p.prop.type === 'core:telescope', badge: 'accounts:telescope' },
  {
    event: 'prop:use', badge: 'accounts:bench', when: p => p.prop.type === 'core:bench',
    who(p) {
      p.player.data.accountsBench = p.prop.id;
      const beside = onBench(p);
      return beside.length ? [p.player.id, ...beside] : null;
    },
  },
  { event: 'prop:use', who: p => p.player.id, when: (p, k) => p.prop.type === 'core:portal' && Boolean(p.prop.data?.world) && !leadsHere(p, k), key: 'doors', mark: p => p.prop.data.world },
  { event: 'accounts:place', who: p => p.userId, when: p => p.mark === 'coin-plaque', badge: 'accounts:coin' },
  { event: 'accounts:place', who: p => p.userId, when: p => p.mark === 'tram-stop', key: 'stops', mark: p => p.n },
  { event: 'accounts:place', who: p => p.userId, when: p => p.mark === 'market-stall', key: 'stalls', mark: p => p.n },
  { event: 'accounts:place', who: p => p.userId, when: p => HALLS.includes(p.mark), key: 'halls', mark: p => p.mark },
  { event: 'room:join', who: p => p.player.id, when: p => p.room.world.system && STAGE.has(p.room.world.slug), key: 'house-worlds', mark: p => p.room.world.slug },
  { event: 'economy:sale', who: p => (p.from === p.to ? null : p.from), key: 'sold', mark: p => p.to },
  { event: 'folk:quest', who: p => p.userId, key: 'favours', mark: p => p.id },
  { event: 'club:drop', who: p => idsOf(p.room.players), badge: 'accounts:drop' },
  { event: 'hunt:clue', who: p => p.userId, badge: 'accounts:clue' },
  { event: 'hunt:quarter', who: p => p.userId, badge: 'accounts:quarter' },
];

const NEW_VISITORS = `SELECT DISTINCT v.user_id AS id FROM world_visits v WHERE v.world_id = ? AND v.user_id <> ?
  AND NOT EXISTS (SELECT 1 FROM accounts_marks m WHERE m.user_id = ? AND m.key = 'visitors' AND m.item = v.user_id) LIMIT 500`;                                                      // more than any badge asks for

/** A door may be written with the id or the address of its world. */
export const leadsHere = ({ room, prop }) => [room.world.id, room.world.slug].includes(prop.data?.world);

/**
 * What an old account has reached already, as far as somebody wrote it down. Asked when a person comes online, after that events do the work.
 * give(badgeId), mark(key, item), best(key, n). visits: also read the list of visits, which is long.
 */
export function remembered(k, user, { give, mark, best, visits }) {
  if (!user.guest) give('accounts:own-name');
  if (user.bio) give('accounts:introduced');

  const mine = k.worlds.list({ owner: user.id }).filter(w => !w.system), social = k.tryUse('social'), worlds = k.tryUse('worlds');
  if (mine.length) give('accounts:made');
  if (mine.some(w => w.glow >= GLOW)) give('accounts:glow');
  if (worlds?.lit && mine.some(w => worlds.lit(w.id)?.by === user.id)) give('accounts:lit');
  if (worlds?.card) best('likes', mine.reduce((n, w) => n + (worlds.card(w.id, user)?.likes || 0), 0));

  // The kernel remembers who was where for some days. Only names that are not counted yet: a world may have had thousands of guests.
  if (visits) for (const w of mine) for (const r of k.db.all(NEW_VISITORS, w.id, user.id, user.id)) mark('visitors', r.id);
  if (visits) for (const r of k.db.all('SELECT DISTINCT world_id AS id FROM world_visits WHERE user_id = ?', user.id)) {
    const world = k.worlds.get(r.id), owner = ownerOf(world);
    if (owner && owner !== user.id) mark('visited', world.id);
    else if (world?.system && STAGE.has(world.slug)) mark('house-worlds', world.slug);
  }

  for (const f of social?.friends?.(user.id) ?? []) mark('friends', idOf(f));
  if (social?.row?.(user.id)) give('accounts:row');
}

// ── eyes ──────────────────────────────────────────────────────────────────
// Two things no event tells: who stands next to whom, and who stands at a certain place of the city. Looked up once a second.

const LOOK_MS = 1000;
const NEAR = 6;                               // metres
const STAY = 3;                               // looks in a row before two people have met; passing by is not meeting
const MEETINGS = 30;                          // new ones per look, so that a crowd is spread over a few seconds
const PLACES = { 'coin-plaque': 5, 'tram-stop': 3.5, 'market-stall': 3.5, 'amalgam-office': 5, underglass: 4, ...Object.fromEntries(HALLS.map(m => [m, 5])) };     // mark -> radius
const CITY = 'overglass';

/** Emits 'accounts:met' { a, b } once per meeting and 'accounts:place' { userId, mark, n } on arriving at a place. */
export function openEyes(k, { apart }) {
  let beside = new Map();                     // "a b" -> looks in a row, Infinity once it was told
  const at = new WeakMap();                   // player -> the place it was told for

  function meet(room, next, left) {
    const list = [...room.players.values()];
    for (let i = 1; i < list.length; i++) {
      const p = list[i];
      for (let j = 0; j < i; j++) {
        const q = list[j], dx = p.x - q.x, dz = p.z - q.z;
        if (dx * dx + dz * dz > NEAR * NEAR || Math.abs(p.y - q.y) > 3) continue;
        const pair = p.id < q.id ? `${p.id} ${q.id}` : `${q.id} ${p.id}`, looks = (beside.get(pair) ?? 0) + 1;
        const tell = looks >= STAY && looks < Infinity && left.n > 0 && !apart(p.id, q.id);
        next.set(pair, tell ? Infinity : looks);
        if (!tell) continue;
        left.n--;
        k.bus.emit('accounts:met', { a: p.id, b: q.id });
      }
    }
  }

  function visit(room) {
    const { marks } = room.world;
    for (const p of room.players.values()) {
      let found = null;
      for (const mark in PLACES) {
        const spots = marks[mark], r = PLACES[mark];
        for (let n = 0; spots && n < spots.length && !found; n++) {
          const s = spots[n], dx = p.x - s.x, dz = p.z - s.z;
          if (dx * dx + dz * dz < r * r && Math.abs(p.y - s.y) < 4) found = s;
          if (found && at.get(p) !== s) k.bus.emit('accounts:place', { userId: p.id, mark, n });
        }
        if (found) break;
      }
      at.set(p, found);
    }
  }

  return k.every(LOOK_MS, () => {
    const next = new Map(), left = { n: MEETINGS };
    for (const room of k.rooms.all()) {
      if (room.players.size > 1) meet(room, next, left);
      if (room.world.slug === CITY && room.world.system) visit(room);
    }
    beside = next;
  });
}
