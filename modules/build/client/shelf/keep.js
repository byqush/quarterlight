// What the shelf remembers for each person in this browser: the nine slots with their shapes, the favourites and what was used last.
// Whatever cannot be read is left out piece by piece: a damaged entry never costs the good ones beside it.
import { cellNum } from '../../../../shared/cells.js';

export const RECENT = 16, FAVOURITES = 96;
const SLOTS = 9, SOON = 400;           // ms until a change is written
const KINDS = new Set(['block', 'prop']);

const list = v => (Array.isArray(v) ? v : []), whole = (v, n) => (Number.isInteger(v) && v >= 0 && v < n ? v : 0);
export const nameOf = e => `${e.kind} ${e.id}`;

/** raw: whatever was in the storage. known(kind, id): may this be shown. Returns { slots: nine entries or null, styles, slot, favourites, recent }. */
export function clean(raw, known) {
  const entry = v => (Array.isArray(v) && KINDS.has(v[0]) && typeof v[1] === 'string' && known(v[0], v[1]) ? { kind: v[0], id: v[1] } : null);
  const many = (v, most) => { const seen = new Set(); return list(v).map(entry).filter(e => e && !seen.has(nameOf(e)) && seen.add(nameOf(e))).slice(0, most); };
  const from = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {}, slots = list(from.slots).slice(0, SLOTS).map(entry);
  return {
    slots: slots.some(Boolean) ? Array.from({ length: SLOTS }, (_, i) => slots[i] ?? null) : null,          // nothing usable: the slots a new builder starts with
    styles: Array.from({ length: SLOTS }, (_, i) => { const [shape, turn, tip] = list(list(from.styles)[i]); return { shape: whole(shape, 8), turn: whole(turn, 4), tip: tip === 1 }; }),
    slot: Number.isInteger(from.slot) && from.slot >= 0 && from.slot < SLOTS ? from.slot : 0,
    favourites: many(from.favourites, FAVOURITES), recent: many(from.recent, RECENT),
  };
}

export function createKeep(app, core) {
  const { bus, store, reg } = app, watchers = new Set();
  const known = (kind, id) => { const def = (kind === 'prop' ? reg.props : reg.blocks).get(id); return !!def && !def.hidden; };
  const start = core.own().slots;          // a second person on this computer begins with these, not with the slots of the first
  let who = null, favourites = [], recent = [], timer = 0, loading = false;

  const key = () => `ql.build.shelf.${who}`;
  const pack = e => (e ? [e.kind, e.id] : null);
  const tell = what => { for (const fn of watchers) fn(what); };

  function save() {
    clearTimeout(timer);
    timer = 0;
    if (!who) return;
    const { slots, styles } = core.own();                          // a block that somebody else put into the hand is gone with the visit, so it is not remembered
    try { localStorage.setItem(key(), JSON.stringify({ v: 1, slots: slots.map(pack), styles: styles.map(s => [s.shape, s.turn, s.tip ? 1 : 0]), slot: core.slot, favourites: favourites.map(pack), recent: recent.map(pack) })); } catch { /* a private window forgets it, building goes on */ }
  }
  const soon = () => { if (!loading && who && !timer) timer = setTimeout(save, SOON); };

  function load(id) {
    if (timer) save();                 // the last changes belong to the person before
    who = id;
    let raw = null;
    try { raw = JSON.parse(localStorage.getItem(key())); } catch { /* no storage, or not what we once wrote */ }
    const kept = clean(raw, known);
    favourites = kept.favourites;
    recent = kept.recent;
    loading = true;
    try {
      (kept.slots ?? start).forEach((e, i) => core.putSlot(i, e, kept.styles[i]));
      core.setSlot(kept.slot);
    } finally { loading = false; }
    tell('all');
  }

  store.on('me', me => { if (me?.id && me.id !== who) load(me.id); }, true);
  bus.on('build:slots', soon);
  bus.on('build:style', soon);
  window.addEventListener('pagehide', () => { if (timer) save(); });

  function used(entry) {
    if (recent[0]?.kind === entry.kind && recent[0].id === entry.id) return;
    if (!known(entry.kind, entry.id)) return;
    recent = [entry, ...recent.filter(e => nameOf(e) !== nameOf(entry))].slice(0, RECENT);
    soon();
    tell('recent');
  }
  bus.on('build:edit', ({ cells }) => {                          // used is what was really put down, not what was only looked at
    const def = core.block();
    if (def && cells.length && cellNum(cells[3]) === def.num) used({ kind: 'block', id: def.id });
  });
  bus.on('build:thing', ({ step }) => { if (step.do === 'place') used({ kind: 'prop', id: step.prop.type }); });

  return {
    known,
    get favourites() { return favourites; },
    get recent() { return recent; },
    isFavourite: e => favourites.some(f => f.kind === e.kind && f.id === e.id),
    /** Returns whether it is one now. */
    toggle(entry) {
      const on = !favourites.some(f => nameOf(f) === nameOf(entry));
      favourites = on ? [...favourites, { kind: entry.kind, id: entry.id }].slice(-FAVOURITES) : favourites.filter(f => nameOf(f) !== nameOf(entry));
      soon();
      tell('favourites');
      return on;
    },
    /** fn('favourites' | 'recent' | 'all') after every change. */
    watch(fn) { watchers.add(fn); return () => watchers.delete(fn); },
    save,
  };
}
