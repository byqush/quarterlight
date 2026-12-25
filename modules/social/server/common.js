// What every part of this module needs on the server: checked messages, people as others may see them, and the way to somebody's side.
import { MESSAGES } from '../shared/messages.js';
import { groundUnder, isTaken, placeAround } from './rally.js';

const OPEN_ROOM = /^main(-\d+)?$/;       // instances anybody may walk into; others are private rounds
const RINGS = [1.4, 2.4], AROUND = 8;    // metres from somebody who floats, swims or flies, and the places on each ring

export function createCommon(k) {
  const accounts = () => k.tryUse('accounts');

  /** Registers a message from shared/messages.js. */
  function on(name, fn) {
    const m = MESSAGES[name];
    if (!m) throw new Error(`"${name}" is missing in shared/messages.js`);
    k.net.on(name, m, fn);
  }

  const known = id => k.users.get(id) ?? k.fail('That person has no account here any more.');
  const nameOf = id => k.users.get(id)?.name ?? 'Somebody';

  /** Safe to send to anyone: { id, name, color, avatar, initials, role, online, row }, or null when there is no such person. Where somebody is, only whereIs says. */
  function person(id) {
    const card = k.users.card(id);
    if (!card) return null;
    const { worldId, ...rest } = card;
    return { ...rest, row: s.rows.of(id) };
  }

  const blocked = (a, b) => Boolean(accounts()?.blocked?.(a, b));
  /** Throws when one of the two has blocked the other. It never says who. */
  function mayReach(from, to) {
    if (from === to) k.fail('That is you.');
    known(to);
    if (blocked(from, to)) k.fail(`${nameOf(to)} cannot be reached.`);
  }

  /** Text that others will read. Throws a readable sentence when it is refused. */
  function clean(text) {
    const r = accounts()?.clean?.(text);
    if (!r) return text;
    if (r.ok === false) k.fail(r.reason || 'Please say that in another way.');
    return r.text ?? text;
  }
  function mayTalk(userId) {
    const muted = accounts()?.muted?.(userId);
    if (muted) k.fail(muted.say ?? 'You are muted for now. You can still read along.');
  }

  /** False for a private round, where nobody drops in. */
  const isOpen = room => OPEN_ROOM.test(room.instance);
  /** Whether viewer may be taken to this room. */
  const mayEnter = (viewerId, room) => isOpen(room) && k.worlds.can(known(viewerId), room.world, 'visit');

  /**
   * Whether host may bring guest into this world: null when nothing stands in the way, otherwise a sentence for the host.
   * The door of a private world opens for whoever comes with one of its builders. modules/worlds decides that, for every squad alike.
   */
  function refusal(hostId, guestId, world) {
    const name = nameOf(guestId);
    if (k.worlds.can(known(guestId), world, 'visit')) return null;
    const worlds = k.tryUse('worlds'), no = worlds?.bring?.(world.id, hostId, guestId);
    if (no) return no;
    if (world.visibility !== 'private' || k.worlds.role(guestId, world.id) === 'banned') return `${world.name} is closed to ${name}.`;
    if (worlds?.bring) return null;
    if (blocked(hostId, guestId)) return `${name} cannot be reached.`;
    return ['owner', 'editor'].includes(k.worlds.role(hostId, world.id)) ? null : `Only the builders of ${world.name} can bring ${name} in.`;
  }

  const shares = id => k.store.get(`user:${id}`, 'share', true);
  function company(a, b) {
    const row = s.rows.of(a);
    return s.party.together(a, b) || Boolean(row && row.id === s.rows.of(b)?.id);
  }
  /** Whether this person lets the viewer know which world they are in. The choice "friends" on the privacy page of the account includes party and Row. */
  const shows = (viewerId, id) => shares(id) && !blocked(viewerId, id) && (company(viewerId, id) || accounts()?.allows?.(id, 'where', viewerId) !== false);

  /**
   * Where somebody is, as far as the viewer may know. For friends, party and Row lists.
   * { state: 'offline' | 'online' | 'here', seen, world: { id, name } | null, join: boolean, why? }
   * why: the reason when no world is named: 'way' between two worlds, 'round' a private round, 'private', 'closed' to the viewer, or 'hidden', because they do not show it.
   */
  function whereIs(viewerId, id) {
    const seen = k.users.get(id)?.seen ?? 0;
    if (!k.users.isOnline(id)) return { state: 'offline', seen, world: null, join: false };
    const room = k.rooms.ofUser(id);
    if (room && room === k.rooms.ofUser(viewerId)) return { state: 'here', seen, world: { id: room.world.id, name: room.world.name }, join: false };
    const why = !shows(viewerId, id) ? 'hidden' : !room ? 'way' : !isOpen(room) ? 'round' : mayEnter(viewerId, room) ? null : room.world.visibility === 'private' ? 'private' : 'closed';
    if (why) return { state: 'online', seen, world: null, join: false, why };
    return { state: 'online', seen, world: { id: room.world.id, name: room.world.name }, join: true };
  }

  /**
   * The nearest free place next to a player, looking at them: on the ground where nobody stands yet, or at the same height beside somebody who has no ground under them.
   * Under somebody who flies it is the ground below: whoever comes may not be able to fly. The very same place only when there is no other, for example in a chamber as small as one person.
   */
  function beside(room, p) {
    const at = { x: p.x, y: (p.mode === 'fly' && groundUnder(room, p)) || p.y, z: p.z }, ground = placeAround(room, at) ?? placeAround(room, at, 0.95), v = room.voxels, solid = (x, y, z) => v.solid(Math.floor(x), Math.floor(y), Math.floor(z));
    if (ground) return ground;
    const y = p.y + 0.05;
    if (!solid(p.x, p.y - 0.6, p.z)) for (const r of RINGS) for (let i = 0; i < AROUND; i++) {
      const a = i / AROUND * Math.PI * 2, dx = Math.cos(a) * r, dz = Math.sin(a) * r, x = p.x + dx, z = p.z + dz;
      if (!isTaken(room, x, y, z) && !solid(x, y + 0.1, z) && !solid(x, y + 1.6, z) && !v.raycast([p.x, y + 1, p.z], [dx / r, 0, dz / r], r)) return [x, y, z, Math.atan2(dx, dz)];
    }
    return [p.x, y, p.z, p.yaw];
  }

  /**
   * Takes a person to the side of another one, wherever that is. Asks the world for permission; the caller asks whether the two know each other.
   * called: the other one has asked them to come there, so whoever may bring people in opens the door.
   */
  async function visit(userId, targetId, { called = false } = {}) {
    const room = k.rooms.ofUser(targetId), other = k.rooms.playerOf(targetId), name = nameOf(targetId);
    if (!room || !other) k.fail(`${name} is between worlds right now. Try again in a moment.`);
    if (k.rooms.ofUser(userId) !== room) {
      if (!isOpen(room)) k.fail(`${name} is in a private round. Try again when it is over.`);
      if (called ? refusal(targetId, userId, room.world) : !k.worlds.can(known(userId), room.world, 'visit')) k.fail(`${name} is in a private world. Its owner can invite you.`);
    }
    await k.rooms.send(userId, room.world.id, { instance: room.instance, at: beside(room, other) });
    return { world: { id: room.world.id, name: room.world.name } };
  }

  // The parts add themselves here (s.chat, s.friends, s.party, s.rows, s.letters, s.voice). Use each other only inside handlers, never while loading.
  const s = {
    k, on, known, nameOf, person, blocked, mayReach, clean, mayTalk, shares, shows, isOpen, mayEnter, refusal, whereIs, beside, visit,
    tell: (userId, type, data) => k.net.toUser(userId, type, data),
    tellMany: (ids, type, data) => k.net.toUsers(ids, type, data),
    note: (userId, text, kind = 'info') => k.net.toUser(userId, 'notice', { text, kind }),
  };
  return s;
}
