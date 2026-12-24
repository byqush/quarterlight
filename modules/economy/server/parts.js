// W11.3: loose parts that lie around in the worlds, one round per person and day.
//
// Where they lie is found out once per world and day: from the spawn we walk over the world the way a person would, a little in every tick, and pick
// places under the open sky. The list is saved, so a restart changes nothing. A browser only hears of the spots its own player has not taken yet.
import { ASK, TELL } from '../shared/rules.js';
import { hash, rng } from '../../../shared/rng.js';
import { dayOf } from './pay.js';

const CITY = 'overglass', IN_CITY = 10, IN_WORLD = 1;
const PER_DAY = 60;                              // parts one person can find in a day, over all worlds: walking is fun, farming is not
const REACH = 3;                                 // metres
const FAR = [26, 14, 7];                         // metres from the spawn: the farthest that works. A tiny platform gets no part at all
const APART = 26;                                // metres between two parts
const WALK = { nodes: 60000, slice: 1200, every: 50, fall: 3 };
const TRIES = 500, KEEP_DAYS = 3, DAY_MS = 86400000;

/** What lies around, and how often. A blank coin is an event: about one in two hundred. */
export const LOOT = [['copper-wire', 44], ['spring', 40], ['glass-tube', 32], ['marquee-bulb', 30], ['velvet', 18], ['brass-gear', 16], ['relay', 12], ['neon-flask', 5], ['prism', 2], ['blank-coin', 1]];
const TOTAL = LOOT.reduce((sum, [, w]) => sum + w, 0);
function draw(r) {
  let n = r() * TOTAL;
  for (const [id, w] of LOOT) if ((n -= w) < 0) return `economy:${id}`;
  return `economy:${LOOT[0][0]}`;
}

// ── walking over a world ──────────────────────────────────────────────────
/** Every cell a person can stand in without flying, nearest to the spawn first. A generator: each step looks at one slice. */
export function* walk(v, spawn, { nodes = WALK.nodes, slice = WALK.slice } = {}) {
  const [sx, sy, sz] = v.size, wet = v.info.liquid, open = (x, y, z) => { const n = v.get(x, y, z) & 1023; return v.info.solid[n] !== 1 && wet[n] !== 1; };
  const stand = (x, y, z) => y > 0 && v.solid(x, y - 1, z) && open(x, y, z) && open(x, y + 1, z);
  const queue = [], seen = new Set(), x0 = Math.floor(spawn[0]), z0 = Math.floor(spawn[2]);
  const visit = (x, y, z) => { const key = x + sx * (z + sz * y); if (!seen.has(key)) { seen.add(key); queue.push(key); } };
  for (let y = Math.min(sy - 1, Math.floor(spawn[1]) + 1), n = 0; y > 0 && n < 12; y--, n++) if (stand(x0, y, z0)) { visit(x0, y, z0); break; }
  for (let i = 0; i < queue.length && queue.length < nodes; i++) {
    const key = queue[i], x = key % sx, z = Math.floor(key / sx) % sz, y = Math.floor(key / (sx * sz));
    for (let k = 0; k < 4; k++) {
      const nx = x + (k === 0) - (k === 1), nz = z + (k === 2) - (k === 3);
      if (nx < 1 || nz < 1 || nx >= sx - 1 || nz >= sz - 1) continue;
      if (stand(nx, y, nz)) { visit(nx, y, nz); continue; }
      if (v.solid(nx, y, nz)) { if (open(x, y + 2, z) && stand(nx, y + 1, nz)) visit(nx, y + 1, nz); continue; }
      if (!open(nx, y, nz) || !open(nx, y + 1, nz)) continue;
      for (let d = 1; d <= WALK.fall; d++) if (stand(nx, y - d, nz)) { visit(nx, y - d, nz); break; } else if (!open(nx, y - d, nz)) break;
    }
    if (i % slice === slice - 1) yield null;
  }
  return queue.map(key => [key % sx, Math.floor(key / (sx * sz)), Math.floor(key / sx) % sz]);
}

/** Picks n places from what can be walked to: level ground, nothing above, clear of things, away from the spawn and from each other. */
export function choose(v, cells, spawn, n, r, blocked = () => false) {
  const good = ([x, y, z]) => v.top(x, z) === y && v.solid(x + 1, y - 1, z) && v.solid(x - 1, y - 1, z) && v.solid(x, y - 1, z + 1) && v.solid(x, y - 1, z - 1) && !blocked(x + 0.5, y, z + 0.5);
  let out = [];
  for (const far of FAR) {
    out = [];
    for (let i = 0; i < TRIES && out.length < n && cells.length; i++) {
      const c = cells[Math.floor(r() * cells.length)];
      if (Math.hypot(c[0] - spawn[0], c[2] - spawn[2]) < far || out.some(o => Math.hypot(o[0] - c[0], o[2] - c[2]) < APART) || !good(c)) continue;
      out.push(c);
    }
    if (out.length) break;
  }
  return out;
}

export function create(eco) {
  const { k, goods } = eco, { db } = k, rounds = new WeakMap();      // room -> { day, list, busy }
  db.migrate([
    `CREATE TABLE economy_finds (user_id TEXT NOT NULL, day TEXT NOT NULL, world_id TEXT NOT NULL, spot INTEGER NOT NULL, item TEXT NOT NULL, at INTEGER NOT NULL,
      PRIMARY KEY (user_id, day, world_id, spot)) STRICT`,
  ]);
  db.run('DELETE FROM economy_finds WHERE day < ?', dayOf(k.now() - KEEP_DAYS * DAY_MS));

  const today = () => dayOf(k.now());
  /** How many parts a world hides from its visitors. */
  function amount(world) {
    if (world.slug === CITY && world.system) return IN_CITY;
    return !world.system && world.ownerId && world.visibility !== 'private' ? IN_WORLD : 0;
  }
  const seeks = (world, userId) => amount(world) > 0 && world.ownerId !== userId;
  const foundHere = (userId, day, worldId) => new Set(db.all('SELECT spot FROM economy_finds WHERE user_id = ? AND day = ? AND world_id = ?', userId, day, worldId).map(r => r.spot));
  const foundToday = (userId, day) => db.get('SELECT count(*) AS n FROM economy_finds WHERE user_id = ? AND day = ?', userId, day).n;

  /** People build while a part is lying there: it always lies on the ground of now. */
  function settle(room, spot) {
    const v = room.voxels, x = Math.floor(spot.x), z = Math.floor(spot.z);
    let y = Math.floor(spot.y + 0.01);
    while (y < v.size[1] && v.solid(x, y, z)) y++;
    const hit = v.raycast([spot.x, y + 0.98, spot.z], [0, -1, 0], y + 2);
    const height = hit ? Math.round((y + 0.98 - hit.t) * 100) / 100 : spot.y;
    if (Math.abs(height - spot.y) < 0.02) return false;
    spot.y = height;
    return true;
  }

  function tell(room, player) {
    const round = rounds.get(room);
    if (!round?.list || !seeks(room.world, player.id)) return;
    const taken = foundHere(player.id, round.day, room.world.id), full = foundToday(player.id, round.day) >= PER_DAY;
    player.send(TELL.spots, { spots: full ? [] : round.list.filter(s => !taken.has(s.spot)).map(({ spot, item, x, y, z }) => ({ spot, item, x, y, z })) });
  }
  function tellAll(room) { for (const player of room.players.values()) tell(room, player); }

  function finish(room, round, cells) {
    const { world } = room, r = rng(hash('parts', round.day, world.id)), things = room.props.all().map(p => {
      const def = k.reg.props.get(p.type);
      return { x: p.x, z: p.z, r: Math.hypot(def?.size?.[0] ?? 1, def?.size?.[2] ?? 1) / 2 * p.scale + 0.6 };
    });
    const blocked = (x, y, z) => things.some(t => Math.abs(t.x - x) < t.r && Math.abs(t.z - z) < t.r);
    round.list = choose(room.voxels, cells, world.spawn, amount(world), r, blocked).map(([x, y, z], spot) => ({ spot, item: draw(r), x: x + 0.5, y, z: z + 0.5 }));
    k.store.set(`world:${world.id}`, 'parts', { day: round.day, list: round.list });
  }

  /** Makes sure this room knows the round of today, and tells everybody when it does. */
  function prepare(room) {
    const day = today(), { world } = room, old = rounds.get(room);
    if (!amount(world) || old?.day === day) return;
    const round = { day, list: null }, kept = k.store.get(`world:${world.id}`, 'parts');
    rounds.set(room, round);
    if (kept?.day === day && (kept.list.length || amount(world) === IN_WORLD)) {
      round.list = kept.list;
      for (const s of round.list) settle(room, s);
      tellAll(room);
      return;
    }
    const steps = walk(room.voxels, world.spawn);
    const off = room.every(WALK.every, () => {
      const { done, value } = steps.next();
      if (!done) return;
      off();
      if (rounds.get(room) !== round) return;
      finish(room, round, value);
      for (const s of round.list) settle(room, s);
      tellAll(room);
    });
  }

  k.bus.on('room:open', ({ room }) => { room.every(30000, () => { if (room.players.size) prepare(room); }); });      // midnight may pass while somebody is there
  k.bus.on('room:join', ({ room, player }) => {
    const round = rounds.get(room);
    if (round?.day !== today()) { prepare(room); return; }
    if (!round.list) return;                     // still walking, the news goes to everybody at the end
    if (round.list.map(s => settle(room, s)).some(Boolean)) tellAll(room); else tell(room, player);
  });
  k.bus.on('world:update', ({ world, patch }) => {
    if (patch.visibility === undefined) return;
    for (const room of k.rooms.byWorld(world.id)) {
      if (amount(world)) prepare(room); else rounds.delete(room);
      for (const player of room.players.values()) if (amount(world)) tell(room, player); else player.send(TELL.spots, { spots: [] });
    }
  });

  k.net.on('economy.pick', { schema: ASK['economy.pick'], rate: [12, 5], room: true }, ({ player, room }, { spot: n }) => {
    const round = rounds.get(room), spot = round?.list?.find(s => s.spot === n), { world } = room;
    if (!spot || !seeks(world, player.id)) k.fail('There is nothing here.');
    if (Math.hypot(player.x - spot.x, player.y - spot.y, player.z - spot.z) > REACH) k.fail('You are not close enough.');
    db.tx(() => {
      if (foundToday(player.id, round.day) >= PER_DAY) k.fail(`You have found ${PER_DAY} parts today, and that is the most for one day. Come back tomorrow.`);
      const fresh = db.run('INSERT INTO economy_finds VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT DO NOTHING', player.id, round.day, world.id, n, spot.item, k.now()).changes;
      if (!fresh) k.fail('You have found this one already.');
      goods.give(player.id, spot.item, 1, { how: `found in ${world.name}` });
    });
    room.send(TELL.picked, { by: player.id, spot: n, item: spot.item });
    return { item: spot.item, left: round.list.length - foundHere(player.id, round.day, world.id).size };
  });

  // When a world goes, its finds stay in the book for the days it is kept: otherwise deleting worlds would empty the count of the day.
  k.bus.on('user:remove', ({ user }) => { db.run('DELETE FROM economy_finds WHERE user_id = ?', user.id); });

  return { roundOf: room => rounds.get(room) ?? null };
}
