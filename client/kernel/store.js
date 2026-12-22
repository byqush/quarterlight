// Small observable values shared by the whole page: 'me', 'coins', 'items', 'world', 'role', 'state', 'online', 'mode'.

export function createStore() {
  const values = new Map(), watchers = new Map();

  return {
    get(key, fallback) { return values.has(key) ? values.get(key) : fallback; },

    /** Objects always notify, because their contents may have changed. Plain values only when they differ. */
    set(key, value) {
      const old = values.get(key);
      if (Object.is(old, value) && (value === null || typeof value !== 'object')) return;
      values.set(key, value);
      const list = watchers.get(key);
      if (!list) return;
      for (const fn of [...list]) {
        if (!list.has(fn)) continue;               // a watcher before it may have removed it
        try { fn(value, old); } catch (err) { console.error(`[store] a watcher of "${key}" failed`, err); }
      }
    },

    on(key, fn, now = false) {
      let list = watchers.get(key);
      if (!list) watchers.set(key, list = new Set());
      const watch = (value, old) => fn(value, old);
      list.add(watch);
      if (now && values.has(key)) watch(values.get(key), undefined);
      return () => list.delete(watch);
    },
  };
}
