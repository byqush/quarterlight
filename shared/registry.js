// Content registries. The same modules fill them on the server and in the browser,
// so both sides know every block, prop and item by the same id.

export class Registry {
  constructor(kind) {
    this.kind = kind;
    this.map = new Map();
    this.owner = null;        // module id currently registering, set by the loader
    this.listeners = new Set();
  }
  /** Adds a definition. Ids look like 'module:thing'. Returns the stored definition. */
  add(def) {
    if (!def || typeof def.id !== 'string' || !/^[a-z0-9-]+:[a-z0-9-]+$/.test(def.id)) {
      throw new Error(`${this.kind}: id must look like "module:thing", got ${JSON.stringify(def?.id)}`);
    }
    if (this.map.has(def.id)) throw new Error(`${this.kind}: "${def.id}" is already registered`);
    const stored = { ...def, module: def.module ?? this.owner ?? def.id.split(':')[0] };
    this.map.set(def.id, stored);
    for (const fn of this.listeners) fn(stored);
    return stored;
  }
  addAll(defs) { return defs.map(d => this.add(d)); }
  get(id) { return this.map.get(id) ?? null; }
  has(id) { return this.map.has(id); }
  all() { return [...this.map.values()]; }
  where(fn) { return this.all().filter(fn); }
  ids() { return [...this.map.keys()]; }
  /** Calls fn for every definition, those already present and those still to come. */
  each(fn) { for (const d of this.map.values()) fn(d); this.listeners.add(fn); return () => this.listeners.delete(fn); }
  get size() { return this.map.size; }
}

/** reg.blocks, reg.props, reg.items, reg.templates and any further kind through reg.kind('gadgets'). */
export class Registries {
  constructor() {
    this.kinds = new Map();
    this.owner = null;
    for (const k of ['blocks', 'props', 'items', 'templates', 'emotes', 'sounds', 'tracks']) this[k] = this.kind(k);
  }
  kind(name) {
    let r = this.kinds.get(name);
    if (!r) { r = new Registry(name); r.owner = this.owner; this.kinds.set(name, r); }
    return r;
  }
  setOwner(id) { this.owner = id; for (const r of this.kinds.values()) r.owner = id; }
}
