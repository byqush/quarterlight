// What of a party outlives a restart or a lost line: who travels with whom, and the words for somebody who comes back too late. Owner: L10.
//
// createKeep(k) returns
//   save(p)            writes a party down when something about it has changed
//   drop(id)           it is over
//   load()             the parties of the server before this one: [{ id, leader, at, members: [{ id, follow, beside }], age }]. age: ms since it was last alive
//   miss(userId, m)    somebody lost their place while they were away. m: { party, text, with: [userId] }
//   missed(userId)     what they have to hear about it, or null
//   told(userId)       they are in a party again
const PARTY = 'party:', ALIVE = 'parties.alive';
const PULSE = 60000;                     // how often a server with parties notes that it is alive: after a power cut nobody else can say when that was
export const FRESH = 600000;             // a server that was away longer than this does not put yesterday's party together again
export const LATE = 3600000;             // and after this long nobody wants to hear of it any more

export function createKeep(k) {
  const written = new Map();             // party id -> what stands in the store, as text
  const late = new Map();                // user id -> { party, text, with, at }
  let closing = false;

  const pulse = () => k.store.set('global', ALIVE, k.now());
  k.every(PULSE, () => { if (written.size) pulse(); });
  // From here on everybody goes offline, one after the other. That is no news about a party.
  k.bus.on('server:stop', () => { if (written.size) pulse(); closing = true; });

  return {
    save(p) {
      if (closing) return;
      const entry = { leader: p.leader, at: p.at, members: [...p.members].map(([id, m]) => ({ id, follow: m.follow, beside: m.beside })) }, text = JSON.stringify(entry);
      if (written.get(p.id) === text) return;
      if (!written.size) pulse();
      written.set(p.id, text);
      k.store.set('global', PARTY + p.id, entry);
    },
    drop(id) {
      if (closing || !written.delete(id)) return;
      k.store.del('global', PARTY + id);
    },
    load() {
      const all = k.store.all('global'), age = k.now() - (all[ALIVE] ?? 0), out = [];
      for (const [key, entry] of Object.entries(all)) {
        if (!key.startsWith(PARTY)) continue;
        const id = key.slice(PARTY.length);
        written.set(id, JSON.stringify(entry));
        out.push({ id, ...entry, age });
      }
      return out;
    },
    miss(userId, m) {
      for (const [id, old] of late) if (k.now() - old.at > LATE) late.delete(id);
      late.set(userId, { ...m, at: k.now() });
    },
    missed(userId) {
      const m = late.get(userId);
      return m && k.now() - m.at <= LATE ? m : null;
    },
    told: userId => late.delete(userId),
  };
}
