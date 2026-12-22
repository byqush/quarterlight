// Personal settings of this browser. Every setting is described once with define(), so panels can draw themselves
// and a damaged or outdated saved value falls back to its default instead of breaking the game.

const KEY = 'ql.settings';

/** Returns a value that fits the definition, or the default when it cannot be made to fit. */
export function fit(def, value) {
  if (value === undefined || value === null) return def.default;
  if (def.type === 'toggle') return typeof value === 'boolean' ? value : def.default;
  if (def.type === 'range') {
    if (typeof value !== 'number' || !Number.isFinite(value)) return def.default;
    const min = def.min ?? 0, max = def.max ?? 1, step = def.step ?? 0;
    const snapped = step > 0 ? min + Math.round((value - min) / step) * step : value;
    return Math.min(max, Math.max(min, +snapped.toFixed(6)));
  }
  if (def.type === 'choice') return (def.options ?? []).some(o => (o?.value ?? o) === value) ? value : def.default;
  return value;
}

export function createSettings(app, storage = globalThis.localStorage) {
  const defs = new Map(), watchers = new Map();
  const saved = load();
  let timer = 0;

  function load() {
    try {
      const all = JSON.parse(storage?.getItem(KEY) ?? '{}');
      return all && typeof all === 'object' && !Array.isArray(all) ? all : {};
    } catch { return {}; }                          // private windows may refuse, and old data may be broken
  }
  function save() {
    clearTimeout(timer);
    timer = 0;
    try { storage?.setItem(KEY, JSON.stringify(saved)); } catch { app.log.warn('Settings could not be saved in this browser.'); }
  }
  const saveSoon = () => { if (!timer) timer = setTimeout(save, 200); };   // sliders change many times a second
  globalThis.addEventListener?.('pagehide', () => { if (timer) save(); });

  const get = key => {
    const def = defs.get(key);
    return def ? fit(def, saved[key]) : saved[key];
  };

  return {
    define(key, def) {
      if (defs.has(key)) throw new Error(`The setting "${key}" is already defined.`);
      if (!('default' in def)) throw new Error(`The setting "${key}" needs a default.`);
      defs.set(key, { ...def });
    },
    get,
    set(key, value) {
      const def = defs.get(key), old = get(key), next = def ? fit(def, value) : value;
      if (Object.is(old, next)) return;
      saved[key] = next;
      saveSoon();
      for (const fn of [...(watchers.get(key) ?? [])]) {
        try { fn(next); } catch (err) { app.log.error(`A watcher of the setting "${key}" failed`, err); }
      }
    },
    on(key, fn, now = false) {
      let list = watchers.get(key);
      if (!list) watchers.set(key, list = new Set());
      const watch = value => fn(value);
      list.add(watch);
      if (now) watch(get(key));
      return () => list.delete(watch);
    },
    /** Every definition with its current value, in the order they were defined: what a settings panel shows. */
    all: () => [...defs].map(([key, def]) => ({ key, ...def, value: get(key) })),
    reset(key) { this.set(key, defs.get(key)?.default); },
  };
}
