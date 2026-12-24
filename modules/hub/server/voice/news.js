// The news of the city: at most twelve lines about what really happened, the newest first. They are saved, so a restart forgets nothing.
// A line knows whose names stand in it: a new name is put in, and whoever deletes the account or closes the world takes the line along.
import { NEWS_LENGTH, NEWS_MAX } from '../../shared/ids.js';

const SCOPE = 'global', KEY = 'news';
const SHORTEST = 6;                      // letters of a world name that stay, however long the rest of the line is

/** Cuts to n letters, with a sign that something is missing. */
export const cut = (text, n) => { const letters = [...String(text)]; return letters.length <= n ? letters.join('') : `${letters.slice(0, Math.max(1, n - 1)).join('').trimEnd()}…`; };

/** Puts a world name into a line so that the whole stays within the limit: line('Ann lit ', name, ''). */
export function line(before, name, after = '') {
  const room = NEWS_LENGTH - [...before].length - [...after].length;
  return cut(`${before}${cut(name, Math.max(SHORTEST, room))}${after}`, NEWS_LENGTH);
}

/** Text that accounts lets everybody read, or null. Without that module only the shape is put in order. */
export function readable(k, text, { strict = false } = {}) {
  const plain = String(text ?? '').replace(/\s+/g, ' ').trim();
  if (!plain) return null;
  const accounts = k.tryUse('accounts');
  if (typeof accounts?.clean !== 'function') return plain;
  const r = accounts.clean(plain, { strict });
  return r.ok && r.text ? r.text : null;
}

const sane = n => n && typeof n.id === 'string' && typeof n.text === 'string' && Number.isFinite(n.at);

export function createNews(k, changed) {
  let list = (k.store.get(SCOPE, KEY, []) ?? []).filter(sane).slice(0, NEWS_MAX);

  function keep(next) {
    list = next.slice(0, NEWS_MAX);
    k.store.set(SCOPE, KEY, list);
    changed();
  }
  const open = id => k.worlds.get(id)?.visibility === 'public';

  /**
   * about, all optional. key: of lines with the same key only the newest stays. users: ids of the people named in it. world: id of the world it is about, which has to be public.
   */
  function add(text, { key = null, users = [], world = null, shown = '' } = {}) {
    if (typeof text !== 'string') return false;
    const said = readable(k, text);
    if (!said || (world && !open(world))) return false;
    const short = cut(said, NEWS_LENGTH);
    if (!key && list[0]?.text === short) return false;                                                    // said twice in a row is said once
    const names = Object.fromEntries(users.map(id => [id, k.users.get(id)?.name ?? '']));
    keep([{ id: k.uid('n'), text: short, at: k.now(), key, names, world, shown }, ...list.filter(n => !key || n.key !== key)]);
    return true;
  }

  const drop = gone => { if (list.some(gone)) keep(list.filter(n => !gone(n))); };
  k.bus.on('user:remove', ({ user }) => drop(n => user.id in (n.names ?? {})));
  k.bus.on('world:remove', ({ world }) => drop(n => n.world === world.id));
  k.bus.on('world:update', ({ world, patch }) => {
    if (patch.visibility && patch.visibility !== 'public') drop(n => n.world === world.id);
    else if (patch.name) drop(n => n.world === world.id && n.shown && !world.name.startsWith(n.shown));      // the old name may be the reason for the new one
  });
  k.bus.on('user:update', ({ user, patch }) => {
    if (!patch.name || !list.some(n => n.names?.[user.id] && n.names[user.id] !== user.name)) return;
    keep(list.map(n => {
      const old = n.names?.[user.id];
      return old && old !== user.name ? { ...n, text: cut(n.text.replace(old, () => user.name), NEWS_LENGTH), names: { ...n.names, [user.id]: user.name } } : n;
    }));
  });

  return {
    add,
    /** After a start: a world may have been closed or removed while nobody listened. */
    check() { drop(n => (n.world && !open(n.world)) || Object.keys(n.names ?? {}).some(id => !k.users.get(id))); },
    /** What browsers get. */
    get lines() { return list.map(({ id, text, at }) => ({ id, text, at })); },
  };
}
