// W07.4: the coin. Puts the marquee into every world of a player, takes the coin, opens the world to everybody, tells the city,
// and gives the dark doors of the Glass a world to lead to.
import { HUB, TELL } from '../shared/messages.js';

const PRICE = 1;
const STATE = 'worlds.lit';        // room state: null while dark, else { by, name, at }
const ARRIVE_MS = 4500;            // the one who dropped the coin needs this long to land before the name rises
const WAIT_MS = 26000;             // if they never come to the city, it rises without them
const DOORS_MS = 400;              // the ring clears doors it does not know whenever a world changes; nobody should see one go dark

// ── where the marquee stands ──────────────────────────────────────────────
const HALF_W = 2.15, HALF_D = 0.75, TALL = 4.7;
const NEAR = 5.5, FAR = 17, BEST = 8.5;
const IDEAL = 0.52;                // radians beside the way people look when they arrive: in the picture, not in the way
const UNEVEN = 0.55;               // the feet of the posts reach this deep into the ground
const EYE = 1.6;

/**
 * Free, flat ground a few metres from the arrival point, in view of it. All in metres of the world.
 * voxels: VoxelWorld, spawn: [x, y, z, yaw], props: what stands there already, sizeOf(type) -> [w, h, d] or null.
 * -> { x, y, z, yaw } with the front towards the arrival point, or null.
 */
export function findSpot(voxels, spawn, props = [], sizeOf = () => null) {
  const [sx, sy, sz, look = 0] = spawn, { solid, liquid } = voxels.info;
  const things = [];
  for (const p of props) {
    const size = sizeOf(p.type), k = p.scale || 1;
    if (!size || size[1] * k < 0.3 || Math.abs(p.x - sx) > FAR + 14 || Math.abs(p.z - sz) > FAR + 14) continue;
    things.push({ x: p.x, y0: p.y, y1: p.y + size[1] * k, z: p.z, r: Math.hypot(size[0], size[2]) / 2 * k });
  }
  /** Height of the ground at a point, looking from a little above the arrival point; NaN when there is none near that height. */
  const ground = (x, z) => {
    const hit = voxels.raycast([x, sy + 3.2, z], [0, -1, 0], 7.5);
    if (!hit || hit.t === 0) return NaN;
    const y = sy + 3.2 - hit.t;
    return liquid[voxels.get(x, y + 0.1, z) & 1023] ? NaN : y;
  };

  function judge(x, z) {
    const dx = sx - x, dz = sz - z, d = Math.hypot(dx, dz), fx = dx / d, fz = dz / d;          // f: the front, (fz, -fx): along the board
    if (x < 3 || z < 3 || x > voxels.size[0] - 3 || z > voxels.size[2] - 3) return null;
    let lo = Infinity, hi = -Infinity;
    for (let u = -HALF_W; u <= HALF_W + 0.01; u += HALF_W / 4) for (let v = -HALF_D; v <= HALF_D + 0.01; v += HALF_D) {
      const y = ground(x + fz * u + fx * v, z - fx * u + fz * v);
      if (!(y >= lo - UNEVEN - 1 && y <= hi + UNEVEN + 1) && lo !== Infinity) return null;
      if (Number.isNaN(y)) return null;
      lo = Math.min(lo, y); hi = Math.max(hi, y);
      if (hi - lo > UNEVEN) return null;
    }
    // room to stand in front of the slot
    for (const v of [1.5, 2.4]) for (const u of [-0.8, 0, 0.8]) if (!(Math.abs(ground(x + fz * u + fx * v, z - fx * u + fz * v) - hi) <= 1)) return null;
    for (let y = hi + 0.55; y < hi + TALL; y += 0.8) for (let u = -HALF_W; u <= HALF_W + 0.01; u += HALF_W / 4) for (const v of [-HALF_D, 0, HALF_D]) {
      if (solid[voxels.get(x + fz * u + fx * v, y, z - fx * u + fz * v) & 1023]) return null;
    }
    let crowd = 0;
    for (const t of things) {
      if (t.y1 < hi + 0.1 || t.y0 > hi + TALL) continue;
      const u = (t.x - x) * fz - (t.z - z) * fx, v = (t.x - x) * fx + (t.z - z) * fz;
      if (Math.hypot(Math.max(0, Math.abs(u) - HALF_W), Math.max(0, Math.abs(v) - HALF_D)) < t.r + 0.25) return null;
      if (v > 0 && v < d - 1.2 && Math.abs(u) < t.r + 0.5) crowd += Math.abs(u) < 0.9 ? 1.5 : 0.6;             // between the board and the eye
    }
    for (const y of [1.2, 3.7]) {
      const way = [x + fx * 0.9 - sx, hi + y - sy - EYE, z + fz * 0.9 - sz];
      if (voxels.raycast([sx, sy + EYE, sz], way, Math.hypot(...way))) return null;
    }
    return { y: hi, cost: (hi - lo) * 1.6 + crowd, yaw: Math.atan2(fx, fz) };
  }

  const tries = [];
  for (let d = NEAR; d <= FAR; d += 0.75) for (let i = -23; i <= 24; i++) {
    const turn = i * Math.PI / 24, a = look + turn;
    tries.push({ x: sx - Math.sin(a) * d, z: sz - Math.cos(a) * d, cost: Math.abs(Math.abs(turn) - IDEAL) * 2.6 + Math.abs(d - BEST) * 0.22 + (turn > 0 ? 0.05 : 0) });
  }
  tries.sort((a, b) => a.cost - b.cost);
  let best = null, least = Infinity;
  for (const t of tries) {
    if (t.cost >= least) break;
    const found = judge(t.x, t.z);
    if (!found || t.cost + found.cost >= least) continue;
    least = t.cost + found.cost;
    best = { x: t.x, y: found.y, z: t.z, yaw: found.yaw };
  }
  return best;
}

export function createIgnite(k, w) {
  const waiting = new Map();       // world id -> { by, off }: lit, and the city does not know it yet
  const sizeOf = type => k.reg.props.get(type)?.size ?? null;
  const hubRooms = () => { const hub = k.worlds.bySlug(HUB); return hub ? k.rooms.byWorld(hub.id) : []; };

  // ── the marquee ───────────────────────────────────────────────────────
  function litState(world) {
    const lit = w.life.lit(world.id);
    return lit ? { by: lit.by, name: k.users.get(lit.by)?.name ?? 'Somebody', at: lit.at } : null;
  }
  function putSlot(room) {
    const { world } = room, scope = `world:${world.id}`;
    if (!world.ownerId || world.system || k.store.get(scope, 'slot')) return;
    if (room.props.all('worlds:slot').length) { k.store.claim(scope, 'slot', 1); return; }       // the wright was faster
    const spot = findSpot(room.voxels, world.spawn, room.props.all(), sizeOf);
    if (!spot) { k.log.info(`No free ground for a marquee near the arrival point of ${world.name}. Trying again next time.`); return; }
    if (k.store.claim(scope, 'slot', 1)) room.props.add({ type: 'worlds:slot', ...spot }, { save: true });
  }
  k.bus.on('room:open', ({ room }) => {
    if (!room.world.ownerId) return;
    room.state.set(STATE, litState(room.world));
    try { putSlot(room); } catch (err) { k.log.warn(`The marquee of ${room.world.name} could not be placed:`, err); }     // a full world, for example
  });

  // ── the name over the city ────────────────────────────────────────────
  function announce(worldId, delay) {
    const wait = waiting.get(worldId);
    if (!wait) return;
    waiting.delete(worldId);
    wait.off();
    const world = k.worlds.get(worldId), lit = w.life.lit(worldId);
    if (!world || !lit || world.visibility !== 'public') return;
    const news = { card: w.card(world), by: { id: lit.by, name: k.users.get(lit.by)?.name ?? 'Somebody' }, at: Math.round(k.now() + delay) };
    for (const room of hubRooms()) room.send(TELL.ignited, news);
  }
  k.bus.on('room:join', ({ room, player }) => {
    if (room.world.slug !== HUB) return;
    // One moment later: whoever joins must have been told about the room before the news arrives. The latest coin goes first.
    for (const [id, wait] of [...waiting].reverse()) if (wait.by === player.id) room.after(50, () => announce(id, ARRIVE_MS));
  });

  // ── the coin ──────────────────────────────────────────────────────────
  /** Takes the coin and lights the world, both or neither. True when the house had to lend it. */
  function pay(world, userId) {
    return k.db.tx(() => {
      const reason = `A light for ${world.name}`, key = `worlds:ignite:${world.id}`;
      let house = false;
      if (!k.wallet.spend(userId, PRICE, reason, key)) {
        house = true;
        k.wallet.grant(userId, PRICE, 'Lent by the house', `worlds:house:${world.id}`);
        if (!k.wallet.spend(userId, PRICE, reason, key)) k.fail('The coin got stuck. Try again.');
      }
      w.life.light(world.id, userId);
      return house;
    });
  }

  w.on('ignite', { rate: [4, 20] }, (ctx, { world: ref }) => {
    const me = ctx.user, world = w.own(ref, me);
    if (world.ownerId !== me.id) k.fail('Only the owner of this world can light it. In a world of your own the coin is yours to drop.');
    const again = !!w.life.lit(world.id), house = again ? false : pay(world, me.id);
    if (world.visibility !== 'public') {
      k.worlds.update(world.id, { visibility: 'public' });
      k.bus.emit('worlds:publish', { world, userId: me.id });
    }
    if (again) return { card: w.card(world, me), again, house };

    k.bus.emit('worlds:ignite', { world, userId: me.id });
    const by = { id: me.id, name: me.name };
    for (const room of k.rooms.byWorld(world.id)) {
      room.state.set(STATE, litState(world));
      room.send(TELL.lit, { card: w.card(world), by });
    }
    waiting.set(world.id, { by: me.id, off: k.after(WAIT_MS, () => announce(world.id, 600)) });
    if (k.rooms.ofUser(me.id)?.world.slug === HUB) announce(world.id, 1200);
    try { k.tryUse('atmos')?.spectacle?.('ignite', { color: '#ffd27a', name: world.name }); } catch (err) { k.log.warn('The sky did not answer the coin:', err); }
    return { card: w.card(world, me), again, house };
  });

  // ── my door ───────────────────────────────────────────────────────────
  const leads = p => k.reg.props.get(p.type)?.tags?.includes('portal') && p.data?.world;
  w.on('door', { rate: [6, 60] }, async ({ user }, { world: ref }) => {
    const world = w.need(ref, user), hub = k.worlds.bySlug(HUB), mine = k.rooms.ofUser(user.id);
    const room = mine?.world.id === hub?.id ? mine : hub && await k.rooms.open(hub.id);
    // one word, one door: 'my door' is the one under the coin, as long as it leads there; every other world has one in the ring at best
    const door = (room && k.tryUse('hub')?.ownDoorTo?.(room, user.id, world.id)) || room?.props.all().find(p => [world.id, world.slug].includes(leads(p)));
    if (!door) k.fail(`${world.name} has no door in the ring right now. The atlas shows the way to it.`);
    const free = [7.5, 6, 5, 4, 3].map(d => [door.x + Math.sin(door.yaw) * d, door.y, door.z + Math.cos(door.yaw) * d]).find(([x, y, z]) => room.roomAt(x, y, z));
    const [x, y, z] = free ?? [door.x, door.y, door.z];
    await k.rooms.send(user.id, hub.id, { at: [x, y, z, door.yaw], instance: room.instance });
    return { at: [door.x, door.y, door.z] };
  });

  // ── dark doors ────────────────────────────────────────────────────────
  /** Doors of the city that lead nowhere get one of the worlds worth seeing. A door that leads somewhere is never touched. */
  function fillDoors(room) {
    const doors = room.props.all('core:portal').filter(p => !p.by), dark = doors.filter(p => !p.data.world);
    if (!dark.length) return;
    const taken = new Set(doors.map(p => p.data.world)), free = w.cards.featured(doors.length + dark.length).filter(c => !taken.has(c.id) && !taken.has(c.slug)).map(c => c.id);
    const before = room.data.worldsDoors ??= new Map(), give = (p, id) => { free.splice(free.indexOf(id), 1); before.set(p.id, id); room.props.update(p.id, { data: { world: id } }); };
    // First every door gets back what stood behind it, so that people find it again.
    const rest = dark.filter(p => { const id = before.get(p.id); if (!free.includes(id)) return true; give(p, id); return false; });
    for (const p of rest) if (free.length) give(p, free[0]);
  }
  k.every(DOORS_MS, () => { for (const room of hubRooms()) if (room.players.size) fillDoors(room); });
}
