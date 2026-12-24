// Loose change, the coinway, the hatch, the lever and Underglass, as far as the server decides them. Owner W12.5.
import { EVENT, MSG, PROP, SCHEMA, SLUG, STATE } from '../shared/ids.js';
import { ALL_TWELVE, railsOf, ridesOf } from '../shared/defs/below.js';
import { COINS, REACH, TAKE, coinsIn, hintFor } from './below/places.js';

const LOOK_MS = 400;                      // how often the server looks who stands near a coin
const PAY = { coin: 15, last: 250 };
const RUN_MS = 60000, REST_MS = 180000;   // the coins run, and the lever rests, both from the moment it is pulled
const TOGETHER = 7;                       // metres from the lever within which a friend is named as well
const LETTERS = 16;                       // of a name on the great sign
const NOTHING = 'There is nothing here to pick up. Go closer and look again.';

const metres = (p, c) => Math.hypot(p.x - c.x, p.y - c.y, p.z - c.z);
const short = name => (name.length > LETTERS ? `${name.slice(0, LETTERS - 1)}…` : name);

export function create({ k, service, inCity, cityRooms }) {
  const inBelow = room => room.world.system && room.world.slug === SLUG.below;
  const mine = room => inCity(room) || inBelow(room);
  let pulledAt = -Infinity, rush = null;

  // ── loose change ────────────────────────────────────────────────────────
  const foundBy = userId => k.store.get(`user:${userId}`, 'change', []);
  const pay = (userId, coins, key) => { const e = k.tryUse('economy'); if (e) return e.reward(userId, { coins, once: true }, 'Loose change', key).coins; k.wallet.grant(userId, coins, 'Loose change', key); return coins; };

  /** Tells a player which coins lie near, whenever that changes. Nobody hears of any other. */
  function tell(player, coins, force = false) {
    const found = foundBy(player.id), near = coins.filter(c => !found.includes(c.id) && metres(player, c) <= REACH), key = `${found.length}:${near.map(c => c.id)}`;
    if (!force && player.data.hubChange === key) return;
    player.data.hubChange = key;
    player.send(MSG.change, { got: found.length, of: COINS.length, near });
  }

  k.net.on(MSG.take, { schema: SCHEMA[MSG.take], room: true, rate: [20, 10] }, ({ user, room, player }, { id }) => {
    // One sentence for "too far" and for "no such coin": the difference would be an answer to somebody who guesses.
    const coin = coinsIn(room).find(c => c.id === id);
    if (!coin || metres(player, coin) > TAKE) k.fail(NOTHING);
    const found = foundBy(user.id);
    if (found.includes(id)) k.fail('That one is in your pocket already.');
    const now = [...found, id], last = now.length === COINS.length;
    const coins = pay(user.id, last ? PAY.last : PAY.coin, `hub:change:${user.id}:${id}`);
    k.store.set(`user:${user.id}`, 'change', now);
    k.bus.emit(EVENT.change, { userId: user.id, got: now.length, of: COINS.length });
    if (last) {
      service.news(`${short(user.name)} found all the loose change`);
      k.tryUse('accounts')?.award?.(user.id, ALL_TWELVE);
    }
    tell(player, coinsIn(room));
    return { got: now.length, of: COINS.length, coins, hint: last ? '' : hintFor(now) };
  });

  k.props.handle('hub:tally', { use(room, prop, player) { const found = foundBy(player.id); return { got: found.length, of: COINS.length, hint: hintFor(found) }; } });

  // ── what carries people ─────────────────────────────────────────────────
  const rideId = (prop, i) => `hub:ride:${prop.id}:${i}`;
  function lay(room, prop) {
    lift(room, prop);
    ridesOf({ ...prop, data: { ...k.reg.props.get(prop.type).data, ...prop.data } }).forEach(({ h, pose }, i) => room.colliders.mover(rideId(prop, i), { h }, pose, { kind: 'prop', id: prop.id }));
  }
  function lift(room, prop) { for (let i = 0; i < 4; i++) room.colliders.remove(rideId(prop, i)); }
  for (const type of [PROP.gear, PROP.piston]) k.props.handle(type, { open: lay, remove: lift });
  k.bus.on('prop:update', ({ room, prop }) => { if (prop.type === PROP.gear || prop.type === PROP.piston) lay(room, prop); });

  // ── the hatch and the lever ─────────────────────────────────────────────
  k.props.handle(PROP.hatch, { use() { return { world: (k.worlds.bySlug(SLUG.below) ?? k.fail('The hatch does not move. Try again in a moment.')).id }; } });

  const belowRooms = () => k.rooms.all().filter(inBelow);
  function show(value) { for (const room of [...cityRooms(), ...belowRooms()]) room.state.set(STATE.rush, value); }
  /** Who stands at the lever with the one who pulls it. */
  const beside = (room, player) => [...room.players.values()].filter(p => p.id !== player.id && metres(p, player) <= TOGETHER);
  /** "Ann", "Ann and Bob" or "Ann and 2 friends". */
  function hands(player, others) {
    return others.length > 1 ? `${short(player.name)} and ${others.length} friends` : others.length ? `${short(player.name)} and ${short(others[0].name)}` : short(player.name);
  }
  k.props.handle(PROP.lever, {
    use(room, prop, player) {
      const now = k.now(), left = Math.ceil((pulledAt + REST_MS - now) / 1000);
      if (left > 0) k.fail(`The lever is still warm. It moves again in ${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}.`);
      pulledAt = now;
      const others = beside(room, player), by = hands(player, others), ids = [player.id, ...others.map(p => p.id)], value = rush = { by, ids, until: now + RUN_MS };
      show(value);
      k.after(RUN_MS, () => { if (rush === value) { rush = null; show(null); } });
      service.say({ text: by, sub: 'LET THE COINS RUN', ms: RUN_MS });
      // the line for the screens and the tape is written by voice, which hears this
      k.bus.emit(EVENT.machine, { userId: player.id, users: ids, until: value.until });
      return { until: value.until, rest: now + REST_MS };
    },
  });

  // ── rooms ───────────────────────────────────────────────────────────────
  k.bus.on('room:open', ({ room }) => {
    if (!mine(room)) return;
    for (const { data } of room.world.marks.coinway ?? []) for (const { id, points } of railsOf(data)) room.colliders.line(id, points, { kind: 'rail' });
    if (rush) room.state.set(STATE.rush, rush);
    const coins = coinsIn(room);
    room.every(LOOK_MS, () => { for (const player of room.players.values()) tell(player, coins); });
  });
  k.bus.on('room:join', ({ room, player }) => { if (mine(room)) tell(player, coinsIn(room), true); });
  k.bus.on('room:back', ({ room, player }) => { if (mine(room)) tell(player, coinsIn(room), true); });
  return {};
}
