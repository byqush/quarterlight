// Turns what happens in the platform into one line each. Nothing is made up here: every line follows an event another module sent after it was true.
// What helps with the Hunt is never said, for example who stopped on the way through the Mile.
import { EVENT } from '../../shared/ids.js';
import { line, readable } from './news.js';

const WAVE_FROM = 3;                     // waves of the Pit that are worth a line
const CROWD = 3;                         // people who fall together in The Float
const PUBLISH_MS = 400;                  // a coin opens a world and lights it in one moment: then only the light is news

/** 83456 -> 1:23.4 */
export function clock(ms) {
  const tenths = Math.floor(Math.max(0, ms) / 100), s = Math.floor(tenths / 10);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}.${tenths % 10}`;
}
export const grouped = n => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');

export function listen(k, news, sign) {
  const soon = new Map();                // world id -> takes the waiting line back
  const nameOf = id => readable(k, k.users.get(id)?.name, { strict: true });
  const worldOf = w => { const id = typeof w === 'string' ? w : w?.id; return id ? k.worlds.get(id) : null; };
  const isOpen = room => room?.world?.visibility === 'public';

  /** A line about somebody, or nothing when the name may not be shown. more: the ids of others who are named in it. */
  function about(userId, key, make, more = []) {
    const name = nameOf(userId);
    return name ? news.add(make(name), { key, users: [userId, ...more] }) : false;
  }
  function aboutWorld(w, userId, verb) {
    const world = worldOf(w), name = nameOf(userId), title = world && readable(k, world.name);
    if (!name || !title || world.visibility !== 'public') return;
    const before = `${name} ${verb} `, text = line(before, title);
    news.add(text, { key: `world:${world.id}`, users: [userId], world: world.id, shown: text.slice(before.length).replace(/…$/, '') });
  }
  /** The title of a high-score table, as its module has named it. */
  const titleOf = board => k.scores.boards().find(b => b.id === board)?.title ?? null;

  k.bus.on('worlds:publish', ({ world, userId }) => {
    const id = worldOf(world)?.id;
    if (!id || soon.has(id)) return;
    soon.set(id, k.after(PUBLISH_MS, () => { soon.delete(id); aboutWorld(id, userId, 'opened'); }));
  });
  k.bus.on('worlds:ignite', ({ world, userId }) => {
    const id = worldOf(world)?.id;
    soon.get(id)?.();
    soon.delete(id);
    aboutWorld(id, userId, 'lit');
  });
  k.bus.on('motion:course', ({ userId, course, ms, medal }) => {
    if (!medal) return;
    const flight = titleOf(`motion:${course}`)?.split(': ').at(-1);
    about(userId, `course:${userId}:${course}`, name => `${name}: ${medal} on the Proving Stairs${flight ? `, ${flight}` : ''}, ${clock(ms)}`);
  });
  k.bus.on('race:mile', ({ userId, ms }) => about(userId, `mile:${userId}`, name => `${name} ran the Unwinding Mile in ${clock(ms)}`));
  k.bus.on('race:finish', ({ userId, track, ms, place, count }) => {
    if (track === 'mile' || place !== 1 || !(count > 1)) return;                                         // the Mile has its own line, and alone everybody is first
    const title = titleOf(`race:${track}`);
    about(userId, `race:${userId}`, name => `${name} won a race of ${count}${title ? ` on ${title}` : ''}, ${clock(ms)}`);
  });
  k.bus.on('arcade:score', ({ userId, cabinet, score, record }) => {
    if (!record) return;
    const title = titleOf(`arcade:${cabinet}`);
    about(userId, `record:${cabinet}`, name => `New record${title ? ` on ${title}` : ' in The Tuppenny'}: ${name}, ${grouped(score)}`);
  });
  k.bus.on('combat:wave', ({ room, wave, players }) => {
    if (wave < WAVE_FROM || !players?.length || (room && !isOpen(room))) return;
    const names = players.map(nameOf).filter(Boolean);
    if (!names.length) return;
    const who = names.length === 1 ? names[0] : names.length === 2 ? `${names[0]} and ${names[1]}` : `${names[0]} and ${names.length - 1} others`;
    news.add(`${who} held wave ${wave} in the Breakers`, { key: `wave:${players[0]}`, users: players.slice(0, names.length === 2 ? 2 : 1) });
  });
  k.bus.on('hunt:quarter', ({ userId, first }) => {
    about(userId, null, name => (first ? `${name} earned a quarter, the first ever of its kind` : `${name} earned one of Ida's quarters`));
    const name = nameOf(userId);
    if (name) sign.say({ text: name, sub: 'earned a quarter', ms: 20000 });
  });
  k.bus.on('hunt:finale', ({ userId }) => {
    about(userId, null, name => `${name} started Ida's last cabinet`);
    const name = nameOf(userId);
    if (name) sign.say({ text: name, sub: 'started the last cabinet', ms: 45000 });
  });
  k.bus.on('club:drop', ({ room, count }) => { if (count >= CROWD && (!room || isOpen(room))) news.add(`${count} people fell upwards together in The Float`, { key: 'club:drop' }); });
  k.bus.on(EVENT.machine, ({ userId, users = [] }) => {
    const friends = users.filter(id => id !== userId), other = friends.length === 1 ? nameOf(friends[0]) : null;
    about(userId, 'machine', name => (friends.length ? `${name} and ${other ?? `${friends.length > 1 ? friends.length : 'a'} friend${friends.length > 1 ? 's' : ''}`} let the coins run` : `${name} pulled the lever. The coins are running`), other ? friends : []);
  });
}
