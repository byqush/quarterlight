// What outlives a great evening: the doors that were freed since the last one, an evening that was broken off, the names on the plaque, and who has still to be paid.
// Everything a win changes is one step (won), and so is every payment (pay), so a crash between two lines leaves nothing half done. Owner: L19.
//   global/great       { evenings, count }
//   global/great-run   { id, at, stands: [bool], left, helpers: [[user, { bolts, bags, looks }]] }     an evening that has begun and is neither won nor lost
//   global/great-due   [{ n, day, users }]                                                            won, and not paid yet. day: on which it was won, because it pays once a day
//   global/great:<n>   { names: [[user, name]] }                                                      one line of the plaque
import { share } from '../../shared/raid.js';
import { GREAT, wanted } from '../../shared/great.js';

const COINS = 45, TRY = { each: 3, most: 25 };       // once a day and player: about what a visit pays, because the rest cannot be counted
const G = 'global';

export function createBook(folk) {
  const { k } = folk, read = (key, fallback) => k.store.get(G, key, fallback);
  let doc = read('great', { evenings: 0, count: 0 });
  const write = next => { k.store.set(G, 'great', next); doc = next; };
  const alive = id => Boolean(k.users.get(id));

  /** A name that has left the city for good leaves the plaque, too. */
  k.bus.on('user:remove', ({ user }) => {
    for (let n = 1; n <= doc.evenings; n++) { const one = read(`great:${n}`, null); if (one?.names.some(([id]) => id === user.id)) k.store.set(G, `great:${n}`, { ...one, names: one.names.filter(([id]) => id !== user.id) }); }
  });

  return {
    get evenings() { return doc.evenings; },
    of: () => wanted(doc.evenings),
    left: () => Math.max(0, wanted(doc.evenings) - doc.count),
    /** One more door is free. */
    door() { if (this.left() > 0) write({ ...doc, count: doc.count + 1 }); return this.left(); },

    run: () => read('great-run', null),
    keep: run => k.store.set(G, 'great-run', run),
    /** helpers: ids, those who did most first. Answers the number of this evening. The names are written here and nowhere else. */
    won(helpers) {
      const n = doc.evenings + 1, old = doc;
      try {
        k.db.tx(() => {
          write({ evenings: n, count: this.left() ? doc.count : 0 });       // an evening that was asked for before its time leaves the doors as they are
          k.store.set(G, `great:${n}`, { names: helpers.filter(alive).map(id => [id, k.users.get(id).name]) });
          k.store.set(G, 'great-due', [...read('great-due', []), { n, day: folk.today(), users: helpers }]);
          k.store.del(G, 'great-run');
        });
      } catch (err) { doc = old; throw err; }
      return n;
    },
    /** Somebody was on the last bolt too, a blink after it was out: they come onto the plaque and among those who are due. */
    join(n, id) {
      const one = read(`great:${n}`, { names: [] });
      k.db.tx(() => {
        k.store.set(G, `great:${n}`, { ...one, names: [...one.names, [id, k.users.get(id).name]] });
        k.store.set(G, 'great-due', read('great-due', []).map(d => (d.n === n ? { ...d, users: [...d.users, id] } : d)));
      });
    },
    due: () => read('great-due', []).length > 0,
    /** Everybody who is still due. Answers [{ id, coins, lamp }], lamp: true for whoever has got theirs right now. */
    pay() {
      const due = read('great-due', []);
      if (!due.length) return [];
      return k.db.tx(() => {
        k.store.del(G, 'great-due');
        return due.flatMap(({ users, day = folk.today() }) => users.filter(alive).map(id => ({
          id, coins: folk.pay(id, COINS, 'Every lamp, for one minute', `great:${day}:${id}`),
          lamp: Boolean(k.inventory.add(id, GREAT.lamp, 1, { key: `folk:great:${id}` })),
        })));
      });
    },
    /** Time ran out, or nobody came back to an evening that was broken off: what was done is paid a little, as after any visit. Answers [{ id, coins }]. */
    lost(run = read('great-run', null)) {
      if (!run) return [];
      return k.db.tx(() => {
        k.store.del(G, 'great-run');
        return run.helpers.filter(([id, h]) => alive(id) && share(h) > 0).map(([id, h]) => ({ id, coins: folk.pay(id, Math.min(TRY.most, TRY.each * share(h)), 'You stood up to the Great Meter', `great-try:${folk.today()}:${id}`) }));
      });
    },
    /** Who won the last evening: [[id, name]]. */
    last: () => read(`great:${doc.evenings}`, { names: [] }).names,
    /** The plaque, newest first, from below `before`. Names are those people have now. */
    names(before = Infinity, most = 6) {
      const evenings = [];
      for (let n = Math.min(doc.evenings, before - 1); n > 0 && evenings.length < most; n--) evenings.push({ n, names: read(`great:${n}`, { names: [] }).names.map(([id, name]) => k.users.get(id)?.name ?? name) });
      return evenings;
    },
  };
}
