// Carts on the server: who sits in which, how they are put somewhere, and whether a reported movement is possible. Owner: W14.1.
//
// The browser of the driver moves the cart; this file believes it as long as a cart could have done it: not before GO, not faster than a cart, not through walls,
// not hanging in the air. Everything that puts a cart somewhere goes through place().
import { CART, MSG, RULES, SCHEMA } from '../shared/ids.js';
import { DRIVE } from '../shared/defs/drive.js';
import { axesOf, quatYaw, yawOf } from '../shared/ribbon.js';
import { startBefore } from '../shared/track.js';

const REACH = 5;                             // metres from which one gets in
const EARLY = 1;                             // metres a cart may creep before GO because two clocks never agree completely
const PACE = DRIVE.boost * 1.06;             // m/s somebody can go on and on; downhill more, see believe()
const SLACK = 1.12, FREE = 6;                // the line is never even; metres that are always there
const SILENCE = 0.25, LONGEST = 6;           // seconds: a pause longer than the first was the line; at most the second is paid back
const STEP = DRIVE.most * 1.15 * 1.35;       // m/s for a single report
const FLIGHT = { rise: DRIVE.most, fall: 12, more: 9 };        // the highest a cart can be so many seconds after it left the ground
const BODY_HIGH = 1.15;                      // metres above the wheels at which the browser feels for walls as well
const STAND = [[-1.5, 0], [1.5, 0], [0, 2.1], [0, -2.1], [-1.5, 1.8], [1.5, 1.8]];         // where one gets out: right and back of the cart, metres
const IDLE = 25000;                          // ms after which a cart that was left somewhere goes home
const NEAR = 7;                              // metres: not while somebody stands beside it
const TAKEN = new Set(['travel', 'asked', 'again', 'bell']);                       // reasons of a teleport: to a friend or a room, into a game that asked, before its start line, to a bell

export function create(race) {
  const { k } = race, seats = new Map(), lost = new Map();         // user id -> Ent; user id -> how to stop waiting for a broken line
  const ax = {}, spot = {};

  // ── is that possible? ───────────────────────────────────────────────────
  /** What is remembered about the way of a cart. From here on everything is counted anew. */
  function trust(cart) {
    const now = k.now(), d = cart.data;
    d.at = null; d.heard = now; d.left = FREE; d.cap = PACE * 0.6 + FREE;
    d.flyAt = now; d.flyY = cart.y;
    (d.spot ??= {}).ribbon = null;
  }
  /** Whether a cart can have come from where it is to `to` since the last report. */
  function believe(cart, to, now) {
    const { room } = cart, d = cart.data, dx = to.x - cart.x, dy = to.y - cart.y, dz = to.z - cart.z, far = Math.hypot(dx, dy, dz), gap = Math.min(LONGEST, (now - d.heard) / 1000);
    d.heard = now;
    // A single step, and what is left of the budget that grows with time and with every metre down.
    if (far > STEP * Math.max(0.05, gap) + 2.5) return false;
    d.cap = Math.max(PACE * 0.6 + FREE, d.cap - PACE * 0.5 * gap, gap > SILENCE ? PACE * SLACK * gap + FREE : 0);
    d.left = Math.min(d.cap, d.left + PACE * SLACK * gap + Math.max(0, -dy) * 1.3);
    if (far > d.left) return false;
    d.left -= far;
    // Something has to carry it. Without that it flies like a stone.
    const { road } = race.layout(room), onRoad = !!road && road.near(to.x, to.y, to.z, d.spot) && !d.spot.gap && Math.abs(d.spot.h) < 1.5;
    if (onRoad) { d.lastRoad = d.spot.ribbon; d.lastS = d.spot.s; }
    if (onRoad || !room.space.fits(to.x, to.y - 1, to.z, 0.9, 1.3)) { d.flyAt = now; d.flyY = to.y; }
    else { const t = (now - d.flyAt) / 1000; if (to.y - d.flyY > FLIGHT.rise * t - FLIGHT.fall * t * t + FLIGHT.more) return false; }
    if (!onRoad) {
      const y = cart.y + BODY_HIGH;
      if (room.walled(to.x, to.y + BODY_HIGH, to.z) && !room.walled(cart.x, y, cart.z)) return false;
      const n = Math.ceil(far / 0.25);
      let inside = 0;
      for (let i = 1; i < n; i++) if (room.walled(cart.x + dx * i / n, y + dy * i / n, cart.z + dz * i / n)) inside++;
      if (inside > 3) return false;
    }
    return true;
  }

  k.ents.define(CART, {
    maxSpeed: DRIVE.most * 1.1,
    onOwnerMove(cart, next) {
      const { room, data } = cart, player = room.players.get(cart.owner), now = k.now();
      if (!player || seats.get(player.id) !== cart) return false;
      if (data.hold > now) {
        if (Math.hypot(next.x - cart.x, next.y - cart.y, next.z - cart.z) > EARLY) return false;
        // Its clock runs a little ahead: it stays where it is, and nobody has to be corrected.
        Object.assign(next, { x: cart.x, y: cart.y, z: cart.z, qx: cart.qx, qy: cart.qy, qz: cart.qz, qw: cart.qw, vx: 0, vy: 0, vz: 0 });
        data.heard = now;
        return true;
      }
      if (!believe(cart, next, now)) return false;
      const since = data.at ?? Math.max(now - 50, data.hold ?? 0);
      data.at = now;
      race.emit('cart:move', { room, player, cart, from: { x: cart.x, y: cart.y, z: cart.z }, to: { x: next.x, y: next.y, z: next.z }, since, now, speed: Math.hypot(next.vx ?? 0, next.vy ?? 0, next.vz ?? 0) });
      return true;
    },
    onRemove(cart) { cart.data.going = true; if (cart.owner) out(cart.owner, 'gone'); },
  });

  // ── putting carts somewhere ─────────────────────────────────────────────
  const of = player => { const c = player && seats.get(player.id); return c && !c.gone && c.room === player.room ? c : null; };
  const poseOf = cart => ({ x: cart.x, y: cart.y, z: cart.z, q: [cart.qx, cart.qy, cart.qz, cart.qw] });

  /** A cart that stands there. pose: { x, y, z, q } or { x, y, z, yaw }. more: what else everybody sees of it, { house } for a driver of the house, who sits in it although it has no owner. Whoever leaves it somewhere else: after a while it goes back there. */
  function park(room, pose, look = race.garage.plain?.(), more = null) {
    const cart = room.ents.spawn({ type: CART, x: pose.x, y: pose.y, z: pose.z, yaw: pose.yaw ?? (pose.q ? yawOf(pose.q) : 0), state: { look, ...more } });
    if (pose.q) cart.move({ q: pose.q });
    cart.data.home = poseOf(cart);
    trust(cart);
    watch(room);
    return cart;
  }
  /** Puts a person into a free cart where it stands. */
  function sit(player, cart, hold = 0) {
    if (cart.gone || cart.room !== player.room) k.fail('That cart is gone. Take another one.');
    if (cart.state.house) k.fail('Somebody sits in that one, and has a race to drive. Take another.');
    if (cart.owner && cart.owner !== player.id) k.fail('Somebody was quicker and sits in that one. Take another.');
    const old = of(player);
    if (old && old !== cart) leave(player, 'other');
    seats.set(player.id, cart);
    cart.setOwner(player.id);
    const look = race.garage.lookOf?.(player.id);
    if (look) cart.set({ look });
    place(cart, poseOf(cart), hold);
    if (old !== cart) race.emit('cart:sit', { room: cart.room, player, cart });
    return cart;
  }
  /** Puts a cart and whoever sits in it somewhere, at rest. hold: server time until which it stands still. */
  function place(cart, pose, hold = 0) {
    const q = pose.q ?? quatYaw(pose.yaw ?? 0), player = cart.owner ? cart.room.players.get(cart.owner) : null;
    cart.data.hold = hold;
    cart.move({ x: pose.x, y: pose.y, z: pose.z, q, vx: 0, vy: 0, vz: 0 });
    trust(cart);
    if (!player) return;
    axesOf(q, ax);
    const [, up, back] = DRIVE.seat;
    player.teleport(pose.x + ax.ux * up - ax.tx * back, pose.y + ax.uy * up - ax.ty * back, pose.z + ax.uz * up - ax.tz * back, yawOf(q), 'cart');       // the browser lets go of the cart then, and takes it again with the message below
    player.send(MSG.seat, { id: cart.id, at: { x: pose.x, y: pose.y, z: pose.z, q }, hold });
  }
  /** A new cart for somebody, who sits in it at once. It goes when they get out. */
  function give(room, player, pose, { hold = 0 } = {}) {
    const cart = park(room, pose, race.garage.lookOf?.(player.id));
    cart.data.own = true;
    return sit(player, cart, hold);
  }

  // ── getting out ─────────────────────────────────────────────────────────
  /** Metres down to something solid at a place where a person fits, or null. */
  function floor(room, x, y, z, most) {
    if (!room.space.fits(x, y, z)) return null;
    const down = room.space.drop({ x, y, z, width: 0.6, height: 1.8 }, most);
    return down < most ? down : null;
  }
  /** Puts somebody on their feet: beside the cart, or where one arrives when there is only air around it. Roads carry carts, not people. */
  function stand(player, cart) {
    const { room } = player, yaw = yawOf([cart.qx, cart.qy, cart.qz, cart.qw]), cos = Math.cos(yaw), sin = Math.sin(yaw), y = cart.y + 0.6;
    axesOf([cart.qx, cart.qy, cart.qz, cart.qw], ax);
    for (const [side, back] of ax.uy > 0.3 ? [...STAND, [0, 0]] : [[0, 0]]) {
      const x = cart.x + side * cos + back * sin, z = cart.z - side * sin + back * cos, down = floor(room, x, y, z, 3);
      if (down === null || !room.sees(cart.x, y, cart.z, { x, z })) continue;
      player.teleport(x, y - down, z, yaw, 'cart');
      return;
    }
    const [x, h, z, turn] = room.arrival();
    player.teleport(x, h, z, turn ?? 0, 'cart');
  }
  /** A cart nobody sits in any more stands on its wheels on something solid, or goes home. */
  function rest(cart) {
    axesOf([cart.qx, cart.qy, cart.qz, cart.qw], ax);
    const down = ax.uy > 0.6 ? cart.room.space.drop({ x: cart.x, y: cart.y + 0.5, z: cart.z, width: 0.8, height: 0.8 }, 2) : 2;
    cart.data.idle = k.now();
    if (down >= 2) goHome(cart); else if (ax.uy < 0.97 || Math.abs(down - 0.5) > 0.05) cart.move({ y: cart.y + 0.5 - down, yaw: yawOf([cart.qx, cart.qy, cart.qz, cart.qw]) });
  }
  function goHome(cart) { const { x, y, z, q } = cart.data.home; cart.move({ x, y, z, q, vx: 0, vy: 0, vz: 0 }); }

  function out(userId, why) {
    const cart = seats.get(userId);
    if (!cart) return;
    seats.delete(userId);
    const { room } = cart, player = room.players.get(userId);
    if (!cart.gone && cart.owner === userId) cart.setOwner(null);
    if (player && why !== 'other') { if (why !== 'taken') stand(player, cart); player.send(MSG.seat, { id: null, why }); }
    race.emit('cart:leave', { room, player, userId, cart, why });
    if (cart.gone || cart.data.going || cart.owner) return;
    if (cart.data.own) cart.remove(); else rest(cart);                              // the first was only there for this person
  }
  const leave = (player, why = 'out') => out(player.id, why);
  // Somebody who has said yes to a place, to a friend or to a game goes there without the cart. Whatever else moves a driver, a fall for example, puts both back onto the road.
  k.bus.on('player:pushed', ({ player, how, why }) => { if (how === 'teleport' && TAKEN.has(why) && of(player)) leave(player, 'taken'); });

  /** Once per room: carts that were left somewhere go back to their places. */
  function watch(room) {
    if (room.data.raceCarts) return;
    room.data.raceCarts = api;                                                      // whoever holds the room finds the same functions here, the tests for example
    room.every(5000, () => {
      const now = k.now(), carts = room.ents.all(CART);
      for (const cart of carts) {
        const { home, idle } = cart.data;
        if (cart.owner || !home || !idle || now - idle < IDLE || Math.hypot(cart.x - home.x, cart.y - home.y, cart.z - home.z) < 0.6) continue;
        if (carts.some(o => o !== cart && Math.hypot(o.x - home.x, o.z - home.z) < 2.4)) continue;
        let near = false;
        for (const p of room.players.values()) near ||= Math.hypot(p.x - cart.x, p.y - cart.y, p.z - cart.z) < NEAR || Math.hypot(p.x - home.x, p.y - home.y, p.z - home.z) < 2;
        if (!near) goHome(cart);
      }
    });
  }

  // ── back onto the road ──────────────────────────────────────────────────
  /** The place on the road a little before where the cart was last on it; else the ground below it, or its home. */
  function backOf(cart) {
    const { room, data } = cart, { road } = race.layout(room);
    if (road) {
      let ribbon = data.lastRoad, s = data.lastS;
      if (!ribbon || !road.ribbons.includes(ribbon)) { ribbon = null; spot.ribbon = null; if (road.near(cart.x, cart.y + 0.5, cart.z, spot)) ({ ribbon, s } = spot); }
      if (ribbon) {
        return ribbon.pose(startBefore(ribbon, s - 5), 0, 0.05);
      }
    }
    const yaw = yawOf([cart.qx, cart.qy, cart.qz, cart.qw]), down = room.space.drop({ x: cart.x, y: cart.y + 0.6, z: cart.z, width: 0.9, height: 1 }, 200);
    return down < 200 ? { x: cart.x, y: cart.y + 0.6 - down, z: cart.z, yaw } : data.home;
  }

  // ── what people ask ─────────────────────────────────────────────────────
  k.net.on(MSG.sit, { schema: SCHEMA.sit, rate: [10, 5], room: true }, ({ room, player }, { id }) => {
    const cart = room.ents.get(id);
    if (!cart || cart.type !== CART) k.fail('That cart is gone. Take another one.');
    if (Math.hypot(cart.x - player.x, cart.y - player.y, cart.z - player.z) > REACH) k.fail('That cart is too far away. Go closer.');
    sit(player, cart);
    return {};
  });
  k.net.on(MSG.leave, { schema: SCHEMA.none, rate: [10, 5], room: true }, ({ player }) => { leave(player); return {}; });
  k.net.on(MSG.back, { schema: SCHEMA.none, rate: [6, 5], room: true }, ({ room, player }) => {
    const cart = of(player) ?? k.fail('You are not in a cart.');
    if (cart.data.hold > k.now()) return {};                                         // on the grid one stands right already
    if (!race.emit('cart:back', { room, player, cart })) place(cart, backOf(cart));
    return {};
  });
  k.net.on(MSG.horn, { schema: SCHEMA.none, rate: [6, 3], room: true }, ({ room, player }) => { if (of(player)) room.send(MSG.horn, { user: player.id }, { except: player.id, near: [player.x, player.y, player.z, 120] }); return {}; });

  // ── lines that break ────────────────────────────────────────────────────
  k.bus.on('room:leave', ({ player }) => { lost.get(player.id)?.(); lost.delete(player.id); out(player.id, 'gone'); });
  k.bus.on('room:lost', ({ room, player }) => {
    if (!of(player)) return;
    lost.get(player.id)?.();
    lost.set(player.id, room.after(RULES.lost, () => { lost.set(player.id, () => {}); out(player.id, 'lost'); }));
  });
  k.bus.on('room:back', ({ player }) => {
    const stop = lost.get(player.id), cart = of(player);
    lost.delete(player.id);
    stop?.();
    if (cart) place(cart, poseOf(cart), cart.data.hold > k.now() ? cart.data.hold : 0);                // the page does not know any more that it drives
    else if (stop) player.send(MSG.seat, { id: null, why: 'lost' });
  });

  k.bus.on('world:role', ({ world, userId, role }) => {                                // no builder here any more: the page has built the world anew, and knows as little
    const player = k.rooms.playerOf(userId), cart = role === 'visitor' ? of(player) : null;
    if (cart && cart.room.world.id === world.id) place(cart, poseOf(cart), cart.data.hold > k.now() ? cart.data.hold : 0);
  });

  const api = {
    of, park, sit, place, leave, give, floor,
    vehicle(room, type, at, owner) {
      const p = owner ? room.players.get(owner) : null;
      if (p) return give(room, p, at);
      const look = race.garage.plain?.();
      return park(room, at, type && type !== 'cart' ? { ...look, body: type } : look);
    },
  };
  return { api };
}
