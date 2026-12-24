// What was chosen in the mirror room and not yet decided about stays in the browser, so that F5 or a crash does not cost it.
import { SLOTS } from '../../shared/closet.js';
import { NAME_COLORS } from '../../shared/colours.js';

const DAY = 86400000;                                // a first look waits as long as it has to; after a day nobody remembers a change of clothes

/** Text from the browser's store to { draft, first, tab, sign }, or null. Whatever is in there may be old or broken, so every part is checked. */
export function unpack(text, normalize, now = Date.now()) {
  let v = null;
  try { v = JSON.parse(text); } catch { return null; }
  if (typeof v?.look?.kind !== 'string' || (!v.first && !(now - v.at < DAY))) return null;
  const { worn, ...look } = normalize(v.look), wear = {};
  for (const { id } of SLOTS) { const w = v.wear?.[id]; wear[id] = typeof w?.item === 'string' ? { item: w.item, stack: typeof w.stack === 'string' ? w.stack : null } : null; }
  const sign = v.first && v.sign ? { colour: NAME_COLORS.includes(v.sign.colour) ? v.sign.colour : null, initials: typeof v.sign.initials === 'string' ? v.sign.initials.slice(0, 3).toUpperCase() : null } : null;
  return { draft: { look, wear }, first: !!v.first, tab: typeof v.tab === 'string' ? v.tab : null, sign };
}
export const pack = ({ draft, first, tab, sign }, now = Date.now()) => JSON.stringify({ at: now, first: !!first, tab, look: draft.look, wear: draft.wear, sign });

/** One place per person, because several may play in the same browser. */
export function createKeep(app) {
  const key = () => `avatars.draft:${app.store.get('me')?.id}`;
  return {
    save(what) { try { localStorage.setItem(key(), pack(what)); } catch { /* a private window or a full store: then it lasts until the page closes */ } },
    load() { try { const text = localStorage.getItem(key()); return text ? unpack(text, app.avatars.normalize) : null; } catch { return null; } },
    drop() { try { localStorage.removeItem(key()); } catch { /* nothing was kept there either */ } },
  };
}
