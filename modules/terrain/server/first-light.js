// The rules of First Light. A browser only says "I set a spark here"; which lamps exist, which wake and who has how many sparks left is known here alone.
//
// Nothing is kept on disk. A room remembers its lamps while somebody is there; once the last one has left it goes dark by itself.
import { SHAPE, makeCell } from '../../../shared/cells.js';
import { rng } from '../../../shared/rng.js';
import { FIRST_LIGHT, MSG, STATE, TEMPLATE } from '../shared/ids.js';
import { CLOCK, GLINT, HELD, HOLD, LAMPS, NUM, SIDES, SPARKS, STREETS } from '../shared/first-light.js';
import { SCHEMA } from '../shared/messages.js';
import { DUSK, NIGHT } from './templates/first-light.js';

const EYE = 1.6, SLACK = 0.6;            // metres; the report of a runner is a moment old
/** All in ms. Exported so that a test does not have to sit through an evening. */
export const TIMES = {
  pause: 250,                            // between two sparks of one person
  home: 900,                             // the last lamp of a street has this long to itself before the sparks fly home
  finale: 1600, floor: 260,              // before the clock begins to light, and from one floor of it to the next
  lost: 75000, again: 25000,             // without a new lamp until a sleeping one makes itself heard, and until it does again
  grace: 20000,                          // an empty city waits this long: a page that is loaded anew must not cost the evening
};
const POST = 5;                          // metres from the top of a lamp to its foot: near the foot is near the lamp
const two = n => String(n).padStart(2, '0');
/** The day by the clock of this computer, '2026-12-24', as the economy counts it. With the day of Greenwich the prize could be had twice in one evening. */
export function dayOf(ms) { const d = new Date(ms); return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`; }

const keyOf = (x, y, z) => x + y * 512 + z * 512 * 512;
const mixColor = (a, b, t) => { let out = '#'; for (let i = 1; i < 7; i += 2) out += Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - t) + parseInt(b.slice(i, i + 2), 16) * t).toString(16).padStart(2, '0'); return out; };

/** The sky between night (0) and the last daylight (1). The clock runs backwards for it, which is the short way. */
function sky(t) {
  const env = {};
  for (const key of ['zenith', 'horizon', 'ground', 'sun', 'fog']) env[key] = mixColor(NIGHT[key], DUSK[key], t);
  for (const key of ['sunPower', 'ambient', 'fogDensity', 'stars', 'clouds']) env[key] = NIGHT[key] + (DUSK[key] - NIGHT[key]) * t;
  env.time = (NIGHT.time + 24 + (DUSK.time - NIGHT.time - 24) * t) % 24;
  env.music = t < 1 ? NIGHT.music : DUSK.music; env.ambience = t < 1 ? NIGHT.ambience : DUSK.ambience;
  return env;
}

class City {
  constructor(k, room) {
    this.k = k; this.room = room;
    const { marks } = room.world, [clock] = marks._clock;
    this.streets = STREETS.map(() => []);
    for (const { x, y, z, data } of marks._lamp) this.streets[data.s][data.i] = { x, y, z, street: data.s, i: data.i, whole: data.whole, panes: data.panes, awake: false };
    this.steps = clock.data.steps;
    this.rest = marks._rest[0].data.panes;
    this.clock = [Math.floor(clock.x), clock.y, Math.floor(clock.z) - 10];
    this.sleeping = new Map();                       // what every cell that can wake looks like while it sleeps
    const keep = (x, y, z) => this.sleeping.set(keyOf(x, y, z), room.voxels.get(x, y, z));
    const panes = list => { for (let i = 0; i < list.length; i += 3) keep(list[i], list[i + 1], list[i + 2]); };
    for (const l of this.streets.flat()) { keep(l.x, l.y, l.z); panes(l.panes); }
    for (const s of this.steps) for (let i = 0; i < s.length; i += 4) keep(s[i], s[i + 1], s[i + 2]);
    panes(this.rest);
    this.stock = new Map();                          // user id -> sparks in the hand
    this.sparks = new Map();                         // cell -> { userId, x, y, z, street }
    this.fresh();
  }

  /** The state in which everybody finds the city who comes first. */
  fresh() {
    this.phase = 'night';                            // night, dawn (every street is awake), dusk (falling asleep again)
    this.order = [];
    this.helpers = new Map();                        // user id -> { name, streets } of everybody whose spark woke something, and where
    this.round = (this.round ?? 0) + 1;              // timers of an earlier night find out that they are too late
    this.dawnAt = 0;
    this.lastWoke = this.room.now;
    this.glinted = new Map();
    for (const l of this.streets.flat()) l.awake = false;
  }

  later(ms, fn) { const { round } = this; this.room.after(ms, () => { if (this.round === round) fn(); }); }
  edit(cells) { if (cells.length) this.room.edit(cells, { save: false }); }
  count(s) { let n = 0; for (const l of this.streets[s]) if (l.awake) n++; return n; }
  tellLamps() { this.room.state.set(LAMPS, this.streets.map((list, s) => [this.count(s), list.length])); }
  tellSparks() { this.room.state.set(SPARKS, [...this.sparks.values()].flatMap(s => [s.x, s.y, s.z])); }
  tellStock(userId) {
    const p = this.room.players.get(userId), sparks = this.stock.get(userId);
    if (!p || sparks === undefined) return;
    const own = [];
    for (const s of this.sparks.values()) if (s.userId === userId) own.push(s.x, s.y, s.z);
    p.send(MSG.mine, { sparks, own });
    p.extra({ [HELD]: sparks });
  }

  // ── sparks ──────────────────────────────────────────────────────────────
  set(player, x, y, z) {
    const { k, room } = this, { voxels } = room, now = room.now, left = this.stock.get(player.id) ?? 0;
    if (this.phase !== 'night') k.fail(this.phase === 'dawn' ? 'Everything is awake. Keep your sparks.' : 'The city is falling asleep. One moment.');
    if (left < 1) k.fail('No sparks left. Take one of yours back first.');
    if (now - (player.data.terrainSparkAt ?? 0) < TIMES.pause) k.fail('One spark at a time.');
    const eye = [player.x, player.y + EYE, player.z], to = [x + 0.5 - eye[0], y + 0.5 - eye[1], z + 0.5 - eye[2]], far = Math.hypot(...to);
    if (far > FIRST_LIGHT.reach + SLACK) k.fail('That is too far away. Go closer.');
    if (!voxels.inside(x, y, z) || voxels.get(x, y, z) !== 0) k.fail('There is no room for a spark. Try beside it.');
    if (!SIDES.some(([i, j, l]) => voxels.solid(x + i, y + j, z + l))) k.fail('A spark needs something to sit on.');
    const wall = voxels.raycast(eye, to, far);
    if (wall && wall.t < far - 0.9) k.fail('There is a wall in between.');

    player.data.terrainSparkAt = now;
    const spark = { userId: player.id, x, y, z, street: -1, at: now };
    this.sparks.set(keyOf(x, y, z), spark);
    this.stock.set(player.id, left - 1);
    this.edit([x, y, z, makeCell(NUM.spark, SHAPE.POST)]);
    this.tellSparks();
    const lamp = this.nearest(x + 0.5, y + 0.5, z + 0.5, FIRST_LIGHT.catch);
    if (lamp) {
      spark.street = lamp.street;
      this.later(FIRST_LIGHT.step, () => this.wake(lamp, 0, player));
    }
    this.tellStock(player.id);
    return { sparks: left - 1, wakes: !!lamp };
  }

  take(player, x, y, z) {
    const spark = this.sparks.get(keyOf(x, y, z));
    if (!spark) this.k.fail('There is no spark.');
    if (spark.userId !== player.id) this.k.fail('That spark belongs to somebody else.');
    this.home(spark);                                // from any distance: nobody can lose a spark behind a wall
    return { sparks: this.stock.get(player.id) };
  }

  /** Back into the hand of its owner, or nowhere when he has left. */
  home(spark) {
    if (!this.sparks.delete(keyOf(spark.x, spark.y, spark.z))) return;
    this.edit([spark.x, spark.y, spark.z, 0]);
    this.tellSparks();
    const have = this.stock.get(spark.userId);
    if (have === undefined) return;
    this.stock.set(spark.userId, Math.min(FIRST_LIGHT.sparks, have + 1));
    this.tellStock(spark.userId);
  }

  /** The nearest sleeping lamp to a point, up to `most` metres away. */
  nearest(x, y, z, most) {
    let best = null, least = most * most;
    for (const list of this.streets) for (const l of list) {
      if (l.awake) continue;
      const d = (l.x + 0.5 - x) ** 2 + (y > l.y ? l.y + 0.5 - y : Math.max(0, l.y - POST - y)) ** 2 + (l.z + 0.5 - z) ** 2;
      if (d <= least) { least = d; best = l; }
    }
    return best;
  }

  // ── lamps ───────────────────────────────────────────────────────────────
  windows(list, out) {
    for (let i = 0; i < list.length; i += 3) {
      // Neighbouring panes belong to one room, so they get one colour.
      const luck = rng((list[i] >> 2) * 73 + (list[i + 1] >> 2) * 1031 + (list[i + 2] >> 2) * 7919)();
      out.push(list[i], list[i + 1], list[i + 2], luck < 0.68 ? NUM.window : luck < 0.86 ? NUM.windowRose : NUM.windowCool);
    }
    return out;
  }

  /** dir: which way along the street the light goes on, 0 for both. */
  wake(lamp, dir, player) {
    if (lamp.awake || this.phase !== 'night') return;
    const list = this.streets[lamp.street];
    lamp.awake = true;
    if (!dir) {                                      // woken by a spark, not by its neighbour: of two sparks at one lamp only the first counts
      if (!this.helpers.has(player.id)) this.helpers.set(player.id, { name: player.name, streets: new Set() });
      this.helpers.get(player.id).streets.add(lamp.street);
    }
    this.lastWoke = this.room.now;
    this.edit(this.windows(lamp.panes, [lamp.x, lamp.y, lamp.z, NUM.awake + lamp.street]));
    this.tellLamps();
    if (list.every(l => l.awake)) { this.street(lamp, player); return; }
    for (const step of dir ? [dir] : [-1, 1]) {
      const next = list[lamp.i + step];
      if (!next || next.awake) continue;
      if ((step > 0 ? lamp : next).whole) this.later(FIRST_LIGHT.step, () => this.wake(next, step, player));
      else this.room.players.get(player.id)?.send(HOLD, { x: (lamp.x + next.x) >> 1, y: Math.min(lamp.y, next.y), z: (lamp.z + next.z) >> 1, street: lamp.street });
    }
  }

  street(lamp, player) {
    const { room, k } = this, s = lamp.street, { name } = STREETS[s];
    this.order.push(name);
    room.state.set(STATE.streets, this.order.slice());
    room.send(MSG.woke, { street: s, name, by: player.name, x: lamp.x, y: lamp.y, z: lamp.z, awake: this.order.length });
    k.bus.emit('terrain:street', { room, userId: player.id, street: name, awake: this.order.length });
    this.later(TIMES.home, () => { for (const spark of [...this.sparks.values()]) if (spark.street === s) this.home(spark); });
    if (this.order.length === STREETS.length) this.dawn(); else room.setEnv(sky(this.order.length * 0.028));
  }

  // ── the clock ───────────────────────────────────────────────────────────
  dawn() {
    const { room, k } = this, floors = this.steps.length;
    this.phase = 'dawn';
    this.dawnAt = room.now;
    room.state.set(STATE.dawn, this.dawnAt);
    room.send(MSG.dawn, { names: [...this.helpers.values()].slice(0, 24).map(h => h.name) });
    this.steps.forEach((cells, n) => this.later(TIMES.finale + n * TIMES.floor, () => {
      const out = [];
      for (let i = 0; i < cells.length; i += 4) out.push(cells[i], cells[i + 1], cells[i + 2], cells[i + 3] === 0 ? NUM.dialAwake : cells[i + 3] === 1 ? NUM.window : NUM.awake + 2);
      this.edit(out);
    }));
    for (let n = 1; n <= 4; n++) this.later(TIMES.finale + floors * TIMES.floor * n / 4, () => room.setEnv(sky(0.25 + 0.75 * n / 4)));
    this.later(TIMES.finale + floors * TIMES.floor + 400, () => { this.edit(this.windows(this.rest, [])); for (const spark of [...this.sparks.values()]) this.home(spark); });
    const userIds = [...this.helpers.keys()], pay = k.tryUse('economy')?.reward, day = dayOf(room.now);
    k.bus.emit('terrain:dawn', { room, userIds });
    if (!pay) return;
    for (const [id, { streets }] of this.helpers) if (room.players.has(id)) {
      const coins = Math.min(FIRST_LIGHT.most, streets.size * FIRST_LIGHT.pay);
      try { pay(id, { coins }, 'Woke the city of First Light', `terrain:dawn:${id}:${day}`); } catch (err) { k.log.warn(`First Light could not pay: ${err.message}`); }
    }
  }

  sleep(player) {
    const { k, room } = this, [x, y, z] = this.clock;
    if (this.phase !== 'dawn') k.fail(this.phase === 'night' ? 'The city still sleeps.' : 'It is falling asleep already.');
    if (Math.max(Math.abs(player.x - x - 0.5), Math.abs(player.z - z - 0.5)) > 9 + CLOCK.range || Math.abs(player.y - y) > 8) k.fail('Come closer to the clock.');
    if (room.now - this.dawnAt < CLOCK.wait) k.fail('It has only just woken up. Give it a moment.');
    this.phase = 'dusk';
    room.send('notice', { text: `${player.name} let the city sleep. It can be woken again.`, kind: 'info' });
    // the clock first, from the top down, then the streets in the order in which they woke
    const parts = [...this.steps].reverse().map(s => this.dark(s, 4)), half = Math.ceil(parts.length / 4), order = this.order.map(name => STREETS.findIndex(s => s.name === name));
    const turns = [];
    for (let i = 0; i < parts.length; i += half) turns.push(parts.slice(i, i + half).flat());
    turns.push(this.dark(this.rest, 3), ...order.map(s => this.streets[s].flatMap(l => this.dark([l.x, l.y, l.z, ...l.panes], 3))));
    turns.forEach((cells, n) => this.later(200 + n * 240, () => { this.edit(cells); room.setEnv(sky(Math.max(0, 1 - (n + 1) / turns.length))); }));
    this.later(400 + turns.length * 240, () => this.reset());
  }

  dark(list, stride) {
    const out = [];
    for (let i = 0; i < list.length; i += stride) out.push(list[i], list[i + 1], list[i + 2], this.sleeping.get(keyOf(list[i], list[i + 1], list[i + 2])));
    return out;
  }

  /** Dark again, whatever was going on. */
  reset() {
    const { room } = this, out = [];
    for (const [key, cell] of this.sleeping) {
      const x = key % 512, y = Math.floor(key / 512) % 512, z = Math.floor(key / 262144);
      if (room.voxels.get(x, y, z) !== cell) out.push(x, y, z, cell);
    }
    for (const { x, y, z } of this.sparks.values()) out.push(x, y, z, 0);
    this.sparks.clear();
    this.tellSparks();
    this.edit(out);
    this.fresh();
    room.setEnv(sky(0));
    room.state.del(STATE.dawn);
    room.state.set(STATE.streets, []);
    this.tellLamps();
    for (const p of room.list) { this.stock.set(p.id, FIRST_LIGHT.sparks); this.tellStock(p.id); }
  }

  // ── people ──────────────────────────────────────────────────────────────
  join(player) { this.stock.set(player.id, FIRST_LIGHT.sparks); this.tellStock(player.id); }

  leave(player) {
    this.stock.delete(player.id);
    this.glinted.delete(player.id);
    for (const spark of [...this.sparks.values()]) if (spark.userId === player.id) this.home(spark);
    if (!this.room.list.length) { const at = this.room.emptySince; this.room.after(TIMES.grace, () => { if (!this.room.list.length && this.room.emptySince === at) this.reset(); }); }
  }

  /** For whoever has not found a lamp in a while: the nearest one ticks and glints. */
  help() {
    const { now, list } = this.room;
    if (this.phase !== 'night' || now - this.lastWoke < TIMES.lost) return;
    for (const p of list) {
      if (now - (this.glinted.get(p.id) ?? 0) < TIMES.again) continue;
      const lamp = this.nearest(p.x, p.y, p.z, 400);
      if (lamp) { this.glinted.set(p.id, now); p.send(GLINT, { x: lamp.x, y: lamp.y, z: lamp.z }); }
    }
  }
}

/** Called once in the setup of the module. */
export function createFirstLight(k) {
  const cities = new WeakMap(), city = room => cities.get(room);
  /** The city a message is about: the one its sender stands in, never one that the message names. */
  const here = ctx => city(ctx.room) ?? k.fail('There are no sparks in this world.');

  k.bus.on('room:open', ({ room }) => {
    if (room.world.template !== TEMPLATE.firstLight || !room.world.marks?._lamp) return;
    const c = new City(k, room);
    cities.set(room, c);
    room.state.set(STATE.streets, []);
    c.tellLamps(); c.tellSparks();
    room.every(5000, () => c.help());
  });
  k.bus.on('room:join', ({ room, player }) => city(room)?.join(player));
  k.bus.on('room:back', ({ room, player }) => city(room)?.tellStock(player.id));
  k.bus.on('room:leave', ({ room, player }) => { if (!room.closed) city(room)?.leave(player); });

  const spark = { rate: [8, 4], room: true };
  k.net.on(MSG.set, { ...spark, schema: SCHEMA[MSG.set] }, (ctx, { x, y, z }) => here(ctx).set(ctx.player, x, y, z));
  k.net.on(MSG.take, { ...spark, schema: SCHEMA[MSG.take] }, (ctx, { x, y, z }) => here(ctx).take(ctx.player, x, y, z));
  k.net.on(MSG.sleep, { rate: [3, 5], room: true, schema: SCHEMA[MSG.sleep] }, ctx => { here(ctx).sleep(ctx.player); return {}; });
}
