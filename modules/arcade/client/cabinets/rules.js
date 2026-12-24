// How long the rule of a game stands on the glass before a run. The first time there is time for every word, and whoever is ready sooner begins with the first
// press (stick.eager). From then on a glance is enough: from the key on the pavement to the game it stays far below three seconds. Owner: W16.1.

const READ_MS = 4600;                  // for about twenty words. A run may lose three times as much before it does not count any more (server/referee.js)
const GLANCE_MS = 1250;
const KEY = 'ql.arcade.rules.';        // + id of the player: the games whose rule has stood there once

export function createRules(app) {
  let kept = null;                     // { key, games }; a private window remembers it until it is closed

  function games() {
    const key = KEY + app.store.get('me')?.id;
    if (kept?.key === key) return kept.games;
    let old = null;
    try { old = JSON.parse(localStorage.getItem(key)); } catch { /* then everything is new again */ }
    kept = { key, games: new Set(Array.isArray(old) ? old : []) };
    return kept.games;
  }

  return {
    /** Milliseconds for the rule of this game. */
    time: id => (games().has(id) ? GLANCE_MS : READ_MS),
    /** A run of this game has begun, so its rule has been seen. */
    seen(id) {
      if (games().has(id)) return;
      kept.games.add(id);
      try { localStorage.setItem(kept.key, JSON.stringify([...kept.games])); } catch { /* the same */ }
    },
  };
}
