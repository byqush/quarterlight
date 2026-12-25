// W07.4: the coin. Puts the marquee into every world of a player, takes the coin, opens the world to everybody, tells the city,
// and gives the dark doors of the Glass a world to lead to.
import { HUB, TELL } from '../shared/messages.js';
import { createCompany } from './company.js';

const PRICE = 1;
const STATE = 'worlds.lit';        // room state: null while dark, else { by, name, at }
const ARRIVE_MS = 4500;            // the one who dropped the coin needs this long to land before the name rises
export const TIME = { wait: 26000 };        // ms: if they never come to the city, it rises without them
const LATE_MS = 4000;              // whoever comes to the city a moment after the others sees the name go up as well
const DOORS_MS = 400;              // the ring clears doors it does not know whenever a world changes; nobody should see one go dark

// ── where the marquee stands ──────────────────────────────────────────────
const HALF_W = 2.15, HALF_D = 0.75, TALL = 4.7;
const NEAR = 5.5, FAR = 17, BEST = 8.5;
// The first picture, as the lens takes it from behind the right shoulder: how far to the side a thing stands for every metre in front of the lens. 1.29 is the edge of a wide screen.
const LENS = { back: 2.7, side: 1 };
const EDGE = 1.08;                 // the board ends before the edge
const SELF = [-0.56, -0.18];       // here stands one's own figure
const IDEAL = 0.42, OTHER = -0.84; // the middle of the board: beside the figure, or else on its far side
const SIGHT = { wide: 34, most: 0.42, near: 12 };        // a landmark (a mark of the land) is so many metres wide, and one closer than that is a place and no view
const VIEW = 0.8, LOST = 0.9;       // so far to the side a landmark is still a view, and what it costs when a landmark that was to be seen is not any more
const TURN = { step: 0.06, most: 1.2, any: 0.3, cost: 0.6 };      // radians the arrival may turn for a better picture, what it costs to turn at all, and what a radian costs
const UNEVEN = 0.55, ROUGH = 1.02; // how much higher one end of the ground under the board may be; ROUGH only where nothing better is left, and the feet of the posts reach that deep
const OUT = 5;                     // what a picture costs in which the board is not whole
const EYE = 1.6;
const PROP_WEIGHT = 3;             // a thing says as much about where somebody built as so many blocks
const MOST_COLUMNS = 80;

/** Where the board stands in the first picture of somebody who arrives at spawn and looks along `look`: [left end, right end], or null when an end is behind the lens. */
export function inPicture(x, z, [sx, , sz], look) {
  const sin = Math.sin(look), cos = Math.cos(look), d = Math.hypot(sx - x, sz - z), along = [(sz - z) / d * HALF_W, -(sx - x) / d * HALF_W], out = [];
  for (const k of [-1, 1]) {
    const dx = x + along[0] * k - sx, dz = z + along[1] * k - sz, ahead = -dx * sin - dz * cos + LENS.back;
    if (ahead < 1) return null;
    out.push((dx * cos - dz * sin - LENS.side) / ahead);
  }
  return out.sort((a, b) => a - b);
}
const over = ([a, b], from, to) => Math.max(0, Math.min(b, to) - Math.max(a, from)) / (b - a);
const whole = p => !!p && p[0] >= -EDGE && p[1] <= EDGE;
/** How far a place is from a good first picture: the board whole, beside the own figure, and not before what the land wants to show. */
function framing(x, z, spawn, look, marks) {
  const p = inPicture(x, z, spawn, look);
  if (!whole(p)) return OUT + (p ? Math.min(3, Math.max(-EDGE - p[0], p[1] - EDGE)) : 3);
  const mid = (p[0] + p[1]) / 2, [sx, , sz] = spawn, sin = Math.sin(look), cos = Math.cos(look);
  let cost = Math.min(Math.abs(mid - IDEAL), Math.abs(mid - OTHER) + 0.15) * 1.8 + over(p, ...SELF) * 1.4;
  for (const m of marks) {
    const dx = m.x - sx, dz = m.z - sz, d = Math.hypot(dx, dz), ahead = -dx * sin - dz * cos + LENS.back;
    if (d < SIGHT.near || ahead < SIGHT.near) continue;
    const at = (dx * cos - dz * sin - LENS.side) / ahead, half = Math.min(SIGHT.most, SIGHT.wide / d);
    cost += over(p, at - half, at + half) * 2 + (at > SELF[0] && at < SELF[1] ? 0.3 : 0);
  }
  return cost;
}
/** The marks that stand in the picture of somebody who looks along `look`. */
const seen = (marks, [sx, , sz], look) => marks.filter(m => {
  const dx = m.x - sx, dz = m.z - sz, ahead = -dx * Math.sin(look) - dz * Math.cos(look) + LENS.back;
  return ahead >= SIGHT.near && Math.abs((dx * Math.cos(look) - dz * Math.sin(look) - LENS.side) / ahead) < VIEW;
});

/**
 * Free, flat ground a few metres from the arrival point, in view of it. All in metres of the world.
 * voxels: VoxelWorld, spawn: [x, y, z, yaw], props: what stands there already, sizeOf(type) -> [w, h, d] or null, marks: [{ x, z }], what the land wants to show.
 * turns: whether the arrival may turn a little for a better picture. -> { x, y, z, yaw, look } with the front towards the arrival point, look: how people look when they arrive; or null.
 */
export function findSpot(voxels, spawn, props = [], sizeOf = () => null, marks = [], turns = false) {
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

  function judge(x, z, uneven) {
    const dx = sx - x, dz = sz - z, d = Math.hypot(dx, dz), fx = dx / d, fz = dz / d;          // f: the front, (fz, -fx): along the board
    if (x < 3 || z < 3 || x > voxels.size[0] - 3 || z > voxels.size[2] - 3) return null;
    let lo = Infinity, hi = -Infinity;
    for (let u = -HALF_W; u <= HALF_W + 0.01; u += HALF_W / 4) for (let v = -HALF_D; v <= HALF_D + 0.01; v += HALF_D) {
      const y = ground(x + fz * u + fx * v, z - fx * u + fz * v);
      if (!(y >= lo - uneven - 1 && y <= hi + uneven + 1) && lo !== Infinity) return null;
      if (Number.isNaN(y)) return null;
      lo = Math.min(lo, y); hi = Math.max(hi, y);
      if (hi - lo > uneven) return null;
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
    return { y: hi, cost: (hi - lo) * 1.6 + crowd + Math.max(0, Math.abs(hi - sy) - 1) * 0.9, yaw: Math.atan2(fx, fz) };
  }

  /** The best place, or null. most: how far the arrival may turn, any: also one from which the board is not whole in the first picture. */
  function search(most, uneven, any) {
    const tries = [], looks = [];
    for (let by = 0; by <= most; by += TURN.step) for (const way of by ? [1, -1] : [1]) {
      const to = look + by * way;
      looks.push({ look: to, cost: (by && TURN.any + by * TURN.cost) + (seen(marks, spawn, look).length - seen(seen(marks, spawn, look), spawn, to).length) * LOST });
    }
    for (let d = NEAR; d <= FAR; d += 0.75) for (let i = -23; i <= 24; i++) {
      const turn = i * Math.PI / 24, a = look + turn, x = sx - Math.sin(a) * d, z = sz - Math.cos(a) * d;
      let best = looks[0], least = Infinity;
      for (const l of looks) {
        if (l.cost >= least) continue;
        const picture = framing(x, z, spawn, l.look, marks), cost = l.cost + picture;
        if (cost < least && (any || picture < OUT)) { least = cost; best = l; }
      }
      if (least < Infinity) tries.push({ x, z, look: best.look, cost: least + Math.abs(d - BEST) * 0.16 });
    }
    tries.sort((a, b) => a.cost - b.cost);
    let best = null, least = Infinity;
    for (const t of tries) {
      if (t.cost >= least) break;
      const found = judge(t.x, t.z, uneven);
      if (!found || t.cost + found.cost >= least) continue;
      least = t.cost + found.cost;
      best = { x: t.x, y: found.y, z: t.z, yaw: found.yaw, look: t.look };
    }
    return best;
  }

  // A wild land has little flat ground, and it may lie behind the back of whoever arrives. Then it may be rougher, and then people may look the other way.
  if (!turns) return search(0, UNEVEN, true) ?? search(0, ROUGH, true);
  return search(TURN.most, UNEVEN, false) ?? search(TURN.most, ROUGH, false) ?? search(Math.PI, ROUGH, true);
}

// ── in front of what was built ────────────────────────────────────────────
// Built things are counted in columns of 8 by 8 metres: [x, z, n, lowest, highest], x and z in columns.
const COLUMN = 8, FEW = 12;        // fewer blocks than this are no place to arrive at
const CLOSE = 14;                  // metres: so near the arrival point it is seen from there anyway
const STEPS = [4, 6, 8, 11];       // metres between its edge and the feet

/**
 * A place to stand and look at what was built, on the side people come from, or null when that is close to the arrival point, or nowhere is room.
 * columns: see above, roomAt(x, y, z) -> [x, y, z] or null: Room.roomAt. -> { at: [x, y, z, yaw], far } in metres of the world.
 */
export function findView(voxels, spawn, columns, roomAt) {
  let most = 0, group = [];
  for (const [cx, cz] of columns) {
    const near = columns.filter(c => Math.abs(c[0] - cx) <= 1 && Math.abs(c[1] - cz) <= 1), n = near.reduce((sum, c) => sum + c[2], 0);
    if (n > most) { most = n; group = near; }
  }
  if (most < FEW) return null;
  let x = 0, z = 0, lo = Infinity, hi = -Infinity;
  for (const [cx, cz, n, y0, y1] of group) { x += (cx + 0.5) * COLUMN * n / most; z += (cz + 0.5) * COLUMN * n / most; lo = Math.min(lo, y0); hi = Math.max(hi, y1); }
  const half = Math.min(12, COLUMN / 2 * Math.sqrt(group.length)), dx = spawn[0] - x, dz = spawn[2] - z, far = Math.hypot(dx, dz), front = Math.atan2(dx, dz), eyeTo = Math.min(hi, lo + 3) + 0.5;
  if (far - half < CLOSE) return null;
  const { liquid } = voxels.info;
  for (let i = 0; i < 16; i++) for (const step of STEPS) {
    const a = front + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * Math.PI / 8, d = half + step, px = x + Math.sin(a) * d, pz = z + Math.cos(a) * d;
    if (px < 2 || pz < 2 || px > voxels.size[0] - 2 || pz > voxels.size[2] - 2) continue;
    const top = Math.min(voxels.size[1] - 0.1, hi + 8), hit = voxels.raycast([px, top, pz], [0, -1, 0], top - lo + 10);
    if (!hit || hit.t === 0) continue;
    const y = top - hit.t, stand = roomAt(px, y, pz);
    if (!stand || Math.abs(stand[1] - y) > 0.6 || liquid[voxels.get(px, y + 0.1, pz) & 1023]) continue;
    const eye = [px, stand[1] + EYE, pz], way = [x - px, eyeTo - eye[1], z - pz], clear = voxels.raycast(eye, way, Math.hypot(...way));
    if (clear && clear.t < d - half - 1) continue;                                   // something else stands before it
    return { at: [stand[0], stand[1], stand[2], a], far: Math.round(far) };
  }
  return null;
}

export function createIgnite(k, w) {
  const company = createCompany(k, w);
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
    const { spawn } = world, spot = findSpot(room.voxels, spawn, room.props.all(), sizeOf, Object.values(world.marks ?? {}).flat(), !world.visits);      // where somebody has been already, the arrival is the business of the wright
    if (!spot) { k.log.info(`No free ground for a marquee near the arrival point of ${world.name}. Trying again next time.`); return; }
    if (!k.store.claim(scope, 'slot', 1)) return;
    const { look, ...place } = spot;
    room.props.add({ type: 'worlds:slot', ...place }, { save: true });
    if (look !== (spawn[3] ?? 0)) k.worlds.update(world.id, { spawn: [...spawn.slice(0, 3), Math.round(look * 100) / 100] });
  }
  k.bus.on('room:open', ({ room }) => {
    if (!room.world.ownerId) return;
    room.state.set(STATE, litState(room.world));
    try { putSlot(room); } catch (err) { k.log.warn(`The marquee of ${room.world.name} could not be placed:`, err); }     // a full world, for example
  });

  // ── what was built, and where ─────────────────────────────────────────
  // Counted only while the marquee is dark: afterwards the owner is asked once whether people shall arrive there.
  const works = new Map();         // world id -> Map 'x z' -> column, see findView
  const saved = id => new Map(k.store.get(`world:${id}`, 'works', []).map(c => [`${c[0]} ${c[1]}`, c]));
  function count(columns, x, y, z, n) {
    const cx = Math.floor(x / COLUMN), cz = Math.floor(z / COLUMN), key = `${cx} ${cz}`, c = columns.get(key);
    if (c) { c[2] = Math.max(0, c[2] + n); if (n > 0) { c[3] = Math.min(c[3], y); c[4] = Math.max(c[4], y); } } else if (n > 0) columns.set(key, [cx, cz, n, y, y]);
  }
  k.bus.on('edit', ({ room, userId, cells }) => {
    const { world } = room;
    if (!userId || !world.ownerId || world.system || w.life.lit(world.id)) return;
    let columns = works.get(world.id);
    if (!columns) works.set(world.id, columns = saved(world.id));
    for (let i = 0; i < cells.length; i += 4) count(columns, cells[i], cells[i + 1], cells[i + 2], cells[i + 3] ? 1 : -1);
  });
  k.bus.on('room:close', ({ room: { world } }) => {
    const columns = works.get(world.id);
    if (!columns || !k.worlds.get(world.id)) return;
    works.delete(world.id);
    k.store.set(`world:${world.id}`, 'works', [...columns.values()].filter(c => c[2]).sort((a, b) => b[2] - a[2]).slice(0, MOST_COLUMNS));
  });
  k.bus.on('world:remove', ({ world }) => works.delete(world.id));

  w.on('arrive', { rate: [10, 60] }, async ({ user }, { world: ref, move }) => {
    const world = w.own(ref, user), room = await k.rooms.open(world.id), columns = new Map([...works.get(world.id) ?? saved(world.id)].map(([key, c]) => [key, [...c]]));
    for (const p of room.props.all()) if (p.by && k.users.get(p.by)) count(columns, p.x, p.y, p.z, PROP_WEIGHT);
    const view = findView(room.voxels, world.spawn, [...columns.values()].filter(c => c[2]), (x, y, z) => room.roomAt(x, y, z, 1));
    if (!view) { if (move) k.fail('There is no free ground in front of what you built. In the settings of your world you can choose the place yourself.'); return { far: 0 }; }
    if (move) k.worlds.update(world.id, { spawn: view.at.map(n => Math.round(n * 100) / 100) });
    return { far: view.far };
  });

  // ── the name over the city ────────────────────────────────────────────
  let up = [];                     // the names that go up right now: [{ news, to }]. to: a Set of the people who see it, or null for everybody
  const rises = (world, by, delay) => ({ card: w.card(world), by: { id: by, name: k.users.get(by)?.name ?? 'Somebody' }, at: Math.round(k.now() + delay) });
  const push = (news, to = null) => { up = [...up.filter(n => n.news.at + LATE_MS > k.now()), { news, to }]; };
  function announce(worldId, delay) {
    const wait = waiting.get(worldId);
    if (!wait) return;
    waiting.delete(worldId);
    wait.off();
    const world = k.worlds.get(worldId), lit = w.life.lit(worldId);
    if (!world || !lit || world.visibility !== 'public') return;
    const news = rises(world, lit.by, delay);
    for (const room of hubRooms()) room.send(TELL.ignited, news);
    push(news);
  }
  k.bus.on('room:join', ({ room, player }) => {
    if (room.world.slug !== HUB) return;
    const late = new Map();        // world id -> what goes up for them: once each, the one that was sent last
    for (const { news, to } of up) if (news.at + LATE_MS > k.now() && news.by.id !== player.id && to?.has(player.id) !== false) late.set(news.card.id, news);
    for (const news of late.values()) room.after(50, () => player.send(TELL.ignited, news));
    // One moment later: whoever joins must have been told about the room before the news arrives. The latest coin goes first.
    for (const [id, wait] of [...waiting].reverse()) if (wait.by === player.id) room.after(50, () => announce(id, ARRIVE_MS));
    // Whoever loaded their page anew in the middle of it comes when the name has gone up already. Their party was promised to see it, so it goes up once more, for them alone.
    for (const [id, party] of company.arrived(player.id)) if (!waiting.has(id) && w.life.lit(id) && k.worlds.get(id).visibility === 'public') {
      const news = rises(k.worlds.get(id), player.id, ARRIVE_MS);
      push(news, party);
      room.after(50, () => player.send(TELL.ignited, news));
    }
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
    for (const room of k.rooms.byWorld(world.id)) room.state.set(STATE, litState(world));
    company.lit(world, me, { card: w.card(world), by });
    waiting.set(world.id, { by: me.id, off: k.after(TIME.wait, () => announce(world.id, 600)) });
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

  return { rides: company.rides };
}
