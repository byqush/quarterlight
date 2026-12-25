// Loads the modules the server offers and gives each one its own app object. A module that fails is named and left out; everything else runs on.

/** Accepts what the server sent for an entry: a path, true for the usual place, or nothing. */
const entry = (m, side) => (typeof m[side] === 'string' ? m[side] : m[side] ? `/modules/${m.id}/${side}/index.js` : null);

/** Calls that register something for later. Each part remembers app.owner with it. */
const REGISTERS = {
  engine: ['onUpdate', 'onFixed', 'pass'], net: ['on', 'binary'], input: ['action', 'capture'], ents: ['type'], props: ['model'], interact: ['add'],
  ui: ['panel', 'hud', 'playerMenu', 'screen', 'occupies'],
};

/** An object that behaves exactly like a kernel part, except that the named methods run through `as`. */
function facade(part, names, as) {
  const face = Object.create(part);
  for (let o = part; o && o !== Object.prototype; o = Object.getPrototypeOf(o)) {
    for (const [key, d] of Object.entries(Object.getOwnPropertyDescriptors(o))) {
      if (key === 'constructor' || Object.hasOwn(face, key)) continue;
      // Methods and accessors must see the real part as `this`, or what they remember would end up on the copy.
      if (typeof d.value === 'function') face[key] = names.includes(key) ? as(part[key].bind(part)) : part[key].bind(part);
      else if (d.get || d.set) Object.defineProperty(face, key, { get: () => part[key], set: v => { part[key] = v; } });
    }
  }
  return face;
}

/** Lets the title draw and answer between two modules. A timer, because it stands behind everything that waits already; scheduler.yield() would go first. */
const breathe = () => new Promise(done => setTimeout(done));

export function createModules(app) {
  const list = [], byId = new Map();

  function fail(rec, step, err) {
    rec.failed = `${step}: ${err?.message ?? err}`;
    app._report(rec.id, err, step);
  }

  /** While a module registers things, everybody can see whose they are. */
  async function owned(id, fn) {
    app.owner = app.bus.owner = id;
    app.reg.setOwner(id);
    try { return await fn(); } finally {
      app.owner = app.bus.owner = null;
      app.reg.setOwner(null);
    }
  }

  /** The app as one module sees it: the same parts, but whatever it registers later still carries its name, so mistakes are blamed on the right module. */
  function scope(m) {
    const { id } = m, own = Object.create(app);
    const as = fn => (...args) => {
      const before = app.owner;
      app.owner = id;
      try { return fn(...args); } finally { app.owner = before; }
    };
    own.id = id;
    own.log = app.log.child(id);
    own.url = path => `${app._base ?? '/'}modules/${id}/client/${String(path).replace(/^\/+/, '')}`;
    own.provide = as(app.provide);
    own.bus = Object.create(app.bus, { owner: { value: id, writable: true } });
    for (const [part, names] of Object.entries(REGISTERS)) if (app[part]) own[part] = facade(app[part], names, as);
    return own;
  }

  async function load(m, side) {
    const path = entry(m, side);
    if (!path) return null;
    const mod = await import(path);
    if (mod.default === undefined) throw new Error(`${path} has no default export`);
    return mod.default;
  }

  return {
    all: () => list.map(r => ({ id: r.id, title: r.title, failed: r.failed })),

    /** Fetches every file at once, then fills the registries in the order given by the server. */
    async _load(entries = []) {
      for (const m of entries) {
        const rec = { id: m.id, title: m.title ?? m.id, failed: null, app: null, client: null, files: null };
        rec.files = Promise.allSettled([load(m, 'shared'), load(m, 'client')]);
        list.push(rec);
        byId.set(m.id, rec);
      }
      for (const rec of list) {
        const [shared, client] = await rec.files;
        rec.files = null;
        if (shared.status === 'rejected') { fail(rec, 'loading the shared part', shared.reason); continue; }
        if (client.status === 'rejected') fail(rec, 'loading', client.reason);
        else rec.client = client.value;
        // Definitions are kept even when the client part is broken: the world may contain its blocks and props.
        if (shared.value) try { await owned(rec.id, () => shared.value(app.reg)); } catch (err) { fail(rec, 'shared/index.js', err); }
      }
    },

    async _setup() {
      for (const rec of list) {
        if (rec.failed) continue;
        rec.app = scope(rec);
        if (typeof rec.client?.setup !== 'function') continue;
        try { await owned(rec.id, () => rec.client.setup(rec.app)); } catch (err) { fail(rec, 'setup', err); }
        await breathe();
      }
    },

    async _start() {
      for (const rec of list) {
        if (rec.failed || typeof rec.client?.start !== 'function') continue;
        try { await owned(rec.id, () => rec.client.start(rec.app)); } catch (err) { fail(rec, 'start', err); }
        await breathe();
      }
    },

    get: id => byId.get(id) ?? null,
  };
}
