// W11.5: what the twelve artifacts do on the server. The server decides the coin, places the lamps, the wind, the moon and the door, moves people
// who agreed to be moved, and takes everything away again: when the time is over, and when the owner leaves.
import { randomInt } from 'node:crypto';
import { BODY, FLAGS } from '../../../shared/constants.js';
import { DAWN, GALE, LAMPS, MOON, REWIND, galeBox, moonBox } from '../shared/artifacts.js';
import { TELL } from '../shared/rules.js';

const GRACE = 2500;                              // ms wind and moon stay for the movement check after they ended: slow lines still feel them
const CROWD = 40;                                // metres an ovation reaches
const DOOR = { type: 'core:portal', width: 3.3, height: 5.2, color: '#f5ecdd' };
const round = n => Math.round(n * 100) / 100;

// ── places ────────────────────────────────────────────────────────────────
/** Height of the feet of something of this size at or near a height, or null when there is no room or no ground. */
export function standing(room, x, y, z, { width = BODY.width, height = BODY.height, deep = 3 } = {}) {
  for (const up of [0.02, 0.56, 1.06]) {
    if (!room.space.fits(x, y + up, z, width, height)) continue;
    const down = room.space.drop({ x, y: y + up, z, width, height }, deep);
    return down < deep ? y + up - down : null;
  }
  return null;
}

/** A free place in front of somebody that is not behind a wall: { x, y, z } or null. turns: which way to look first, in radians. */
function ahead(room, p, distances, size, turns = [0, 0.5, -0.5]) {
  for (const turn of turns) for (const d of distances) {
    const x = p.x - Math.sin(p.yaw + turn) * d, z = p.z - Math.cos(p.yaw + turn) * d, y = standing(room, x, p.y, z, size);
    if (y !== null && room.space.cast(p.x, p.y + 1.2, p.z, 0.1, x - p.x, y - p.y, z - p.z) === 1) return { x: round(x), y: round(y), z: round(z) };
  }
  return null;
}

/** The ground under somebody who may be in the air. */
function below(room, p, deep) {
  const down = room.space.drop({ x: p.x, y: p.y + 0.02, z: p.z, width: BODY.width, height: BODY.height }, deep);
  return down < deep ? p.y + 0.02 - down : null;
}

/** A place beside the bell, so that nobody arrives inside somebody else. */
export function beside(room, at) {
  for (const r of [2, 3, 1.4]) for (let i = 0; i < 8; i++) {
    const a = i * 2.4 + r, x = at.x + Math.sin(a) * r, z = at.z + Math.cos(a) * r, y = standing(room, x, at.y, z, { deep: 1.5 });
    if (y === null || room.list.some(p => Math.hypot(p.x - x, p.y - y, p.z - z) < 0.8)) continue;
    if (room.space.cast(at.x, at.y + 1, at.z, 0.1, x - at.x, y - at.y, z - at.z) === 1) return { x, y, z, yaw: Math.atan2(x - at.x, z - at.z) };
  }
  return null;
}

export function createPowers(eco) {
  const { k, use } = eco, running = room => (room.data.economyPowers ??= []);
  let dawn = null;

  // ── beginning and ending ────────────────────────────────────────────────
  function finish(room, rec, early) {
    const list = running(room), i = list.indexOf(rec);
    if (i < 0) return;
    list.splice(i, 1);
    rec.cancel();
    if (early) {
      const live = use.going(room).find(u => u.by === rec.by && u.item === rec.item && u.t === rec.t);
      if (live) use.end(room, live.id);
    }
    if (rec.stop) if (early || !rec.grace) rec.stop(); else room.after(rec.grace, rec.stop);
  }

  /**
   * run(c) returns { data, ms, how, stop, grace, about, stays }. stop() takes away what run put into the room, grace: so many ms after the end;
   * about: another person who must stay as well; stays(): true when it goes on although the owner has left.
   */
  function power(name, run) {
    use.usable(`economy:${name}`, { run(c) {
      const { data = null, ms = c.def.data.ms, how, ...more } = run(c) ?? {};
      if (ms) {
        const rec = { by: c.player.id, item: c.def.id, t: c.now, ...more };
        rec.cancel = c.room.after(ms, () => finish(c.room, rec, false));
        running(c.room).push(rec);
      }
      return { data, ms, how };
    } });
  }

  k.bus.on('room:leave', ({ room, player }) => {
    for (const rec of [...running(room)]) {
      if (rec.about === player.id) finish(room, rec, true);
      else if (rec.by !== player.id) continue;
      else if (!rec.stays) finish(room, rec, true);
      else room.after(60, () => { if (!rec.stays()) finish(room, rec, true); });      // by then it is known where they went
    }
  });

  // ── the twelve ──────────────────────────────────────────────────────────
  power('twice-struck-coin', ({ room, player }) => {
    const at = ahead(room, player, [3.4, 2.6, 4.2], { width: 1.5, height: 2.2 }, [-0.42, 0.42, 0, -0.9, 0.9]) ?? k.fail('The coin is as tall as a door. It needs a little more floor.');
    return { data: { ...at, yaw: round(Math.atan2(player.x - at.x, player.z - at.z)), side: randomInt(2) ? 'heads' : 'tails' } };
  });

  power('lamplighters-match', ({ room, player }) => {
    const key = `economy.lamps.${k.uid('m')}`, lamps = [], last = { x: 0, y: 0, z: 0 };
    let side = 1;
    const look = room.every(200, () => {
      if (!(player.flags & FLAGS.GROUND) || player.mode === 'seat') return;
      const n = lamps.length;
      if (n && Math.hypot(player.x - last.x, player.y - last.y, player.z - last.z) < LAMPS.apart) return;
      Object.assign(last, { x: player.x, y: player.y, z: player.z });
      const x = player.x + Math.cos(player.yaw) * LAMPS.aside * side, z = player.z - Math.sin(player.yaw) * LAMPS.aside * side;
      const free = standing(room, x, player.y, z, { width: 0.3, height: 0.5, deep: 1.4 });
      side = -side;
      lamps.push(free === null ? [round(player.x), round(player.y), round(player.z)] : [round(x), round(free), round(z)]);
      if (lamps.length > LAMPS.most) lamps.shift();                       // the oldest goes out first
      room.state.set(key, lamps.map(l => l.slice()));
    });
    return { data: { key }, stop() { look(); room.state.del(key); } };
  });

  power('borrowed-gale', ({ room, player, now }) => {
    const y = below(room, player, 12) ?? k.fail('The wind has to stand on something. Come down first.');
    const free = room.space.cast(player.x, y + 1, player.z, 0.3, 0, GALE.height, 0) * GALE.height;
    if (free < GALE.least) k.fail('There is no room for wind in here. Try it under the open sky.');
    const data = { x: round(player.x), y: round(y), z: round(player.z), height: round(Math.min(GALE.height, free + 1)), push: room.world.rules.gravity + GALE.lift };
    const id = `economy:gale:${player.id}:${now}`, { box, props } = galeBox(data);
    room.colliders.zone(id, box, props);
    return { data, grace: GRACE, stop: () => room.colliders.remove(id) };
  });

  power('private-weather', () => ({}));

  power('understudy', ({ room, player }) => {
    const at = ahead(room, player, [1.7, 1.3], undefined, [-0.7, 0.7, -1.4, 1.4, 0]) ?? { x: round(player.x), y: round(below(room, player, 30) ?? k.fail('An understudy needs a floor to stand on.')), z: round(player.z) };
    return { data: { ...at, yaw: round(player.yaw), name: player.name, recipe: player.user.avatar ?? null } };
  });

  power('ovation', ({ player, target, room }) => {
    if (!target) k.fail('Look at somebody first. The label says: point at somebody else.');
    if (target.id === player.id) k.fail('Not yourself. The label is quite clear about that.');
    if (Math.hypot(target.x - player.x, target.y - player.y, target.z - player.z) > CROWD) k.fail(`${target.name} is too far away to hear the applause.`);
    if (k.tryUse('accounts')?.blocked?.(player.id, target.id)) k.fail('You cannot do that for this person.');
    if (running(room).some(r => r.about === target.id)) k.fail(`${target.name} is already being applauded.`);
    return { data: { target: target.id, name: target.name }, about: target.id };
  });

  power('pocket-moon', ({ room, player, now }) => {
    const data = { x: round(player.x), y: round(below(room, player, 12) ?? player.y), z: round(player.z), gravity: Math.min(MOON.gravity, room.world.rules.gravity) };
    const id = `economy:moon:${player.id}:${now}`, { box, props } = moonBox(data);
    room.colliders.zone(id, box, props);
    return { data, grace: GRACE, stop() { room.colliders.remove(id); } };
  });

  // Where everybody was, twice a second. It lives with the body in this room, so it can never lead into another world.
  k.bus.on('room:open', ({ room }) => {
    room.every(REWIND.step, () => {
      const now = k.now();
      for (const p of room.list) {
        if (p.mode === 'seat') continue;
        const trail = p.data.economyTrail ??= [];
        trail.push({ t: now, x: p.x, y: p.y, z: p.z, yaw: p.yaw });
        while (now - trail[0].t > REWIND.back + REWIND.step) trail.shift();
      }
    });
  });
  power('rewind-crank', ({ room, player, now }) => {
    if (player.mode === 'seat') k.fail('Get up first. It only turns back your own steps.');
    const trail = (player.data.economyTrail ?? []).filter(s => now - s.t <= REWIND.back + REWIND.step / 2), from = { x: player.x, y: player.y, z: player.z };
    const i = trail.findIndex(s => s.y > room.world.rules.voidY && room.space.fits(s.x, s.y + 0.02, s.z));      // blocks may have been put there since
    const to = trail[i];
    if (!to || !trail.slice(i).some(s => Math.hypot(s.x - from.x, s.y - from.y, s.z - from.z) > REWIND.least)) k.fail('You have been standing here all along. Walk a little first.');
    const path = [...trail.slice(i), from].map(s => [round(s.x), round(s.y), round(s.z)]);
    player.teleport(to.x, to.y + 0.02, to.z, to.yaw, 'rewind');
    player.data.economyTrail = [];
    return { data: { path } };
  });

  power('bell-of-here', ({ room, player }) => {
    const y = below(room, player, 40) ?? k.fail('Stand on something first, or nobody could come to you.');
    return { data: { x: round(player.x), y: round(y), z: round(player.z), name: player.name } };
  });
  /** Only those who ask for it are moved. */
  function follow({ player, room }, { use: id }) {
    const bell = use.going(room).find(u => u.id === id && u.item === 'economy:bell-of-here') ?? k.fail('The bell has stopped ringing.');
    if (bell.by === player.id) k.fail('You are the one who rang it.');
    if (room.data.economy?.quiet) k.fail(room.data.economy.quiet);
    const to = beside(room, bell.data) ?? k.fail('It is too crowded around the bell right now.');
    player.teleport(to.x, to.y, to.z, to.yaw, 'bell');
    return { name: bell.data.name };
  }

  power('paper-door', ({ room, player, pick }) => {
    const world = pick ? k.worlds.get(pick) : null;
    if (!world || world.ownerId !== player.id) k.fail('It leads home. Choose one of your own worlds.');
    if (world.id === room.world.id) k.fail('You are already there. Choose another world.');
    const at = ahead(room, player, [3.6, 4.4, 5.4], { width: DOOR.width, height: DOOR.height, deep: 2 }) ?? k.fail('A door needs more room than this. Step into the open.');
    const prop = room.props.add({ type: DOOR.type, ...at, yaw: player.yaw, data: { world: world.id, accent: DOOR.color } }, { save: false });
    return {
      data: { ...at, yaw: round(player.yaw), prop: prop.id, world: world.id }, stop: () => room.props.remove(prop.id),
      stays: () => k.rooms.ofUser(player.id)?.world.id === world.id,       // whoever goes first through the own door leaves it open for the others
    };
  });

  power('long-dusk', ({ player }) => ({ data: { name: player.name } }));

  /** Everybody online sees it, in every world, and so does whoever arrives while it lasts. */
  function rise(player) {
    dawn = { name: player.name, t: k.now(), ms: DAWN.ms };
    k.net.toAll(TELL.dawn, dawn);
    try { k.tryUse('atmos')?.spectacle?.('fireworks', { color: '#ffd9a0', name: player.name, text: 'THE SECOND DAWN' }); } catch (err) { k.log.warn('the dawn rose without its spectacle:', err); }
  }
  power('second-dawn', ({ player, stack }) => {
    k.after(1, () => { if (!k.inventory.get(stack.id)) rise(player); });   // only once it is really spent
    return { ms: 0, how: DAWN.how };
  });
  k.bus.on('room:join', ({ player }) => { if (dawn && k.now() < dawn.t + dawn.ms) player.send(TELL.dawn, dawn); });

  return { follow };
}
