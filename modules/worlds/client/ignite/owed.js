// What the one who dropped the coin has not seen yet. It is kept in the browser, because the best scene of all must not end with a page that is loaded anew.
//   { id, house, at, risen, taken }      id: the world, house: the coin was lent, at: when it fell (clock of this computer), risen: its name has gone up over the city, taken: its first picture is made
const FRESH_MS = 10 * 60000;        // after that nobody still stands there and waits for the lights

export function createOwed(me, shelf = globalThis.localStorage, now = Date.now) {
  const key = () => `worlds.lit.${me() ?? ''}`;
  let last = null;                  // a private window forgets it with the page
  const read = () => { try { return JSON.parse(shelf.getItem(key())); } catch { return last; } };
  const write = rec => { last = rec; try { if (rec) shelf.setItem(key(), JSON.stringify(rec)); else shelf.removeItem(key()); } catch { /* then it lasts as long as the page */ } };
  return {
    get: () => { const rec = read(); return rec?.id ? rec : null; },
    /** The coin is on its way. */
    begin(id) { write({ id, house: false, at: now(), risen: false, taken: false }); },
    note(id, patch) {
      const rec = read();
      if (rec?.id !== id) return;
      const next = { ...rec, ...patch };
      write(next.risen && next.taken ? null : next);
    },
    drop(id) { if (read()?.id === id) write(null); },
    /** The coin fell a moment ago. */
    fresh: rec => Math.abs(now() - rec.at) < FRESH_MS,
  };
}
