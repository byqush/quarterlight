// Finds, orders, starts and guards the modules. A module that breaks is switched off with a clear reason; the platform keeps running.
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const STEP_LIMIT_MS = 30000;             // a setup or start that takes longer hangs
const STOP_LIMIT_MS = 5000;
const ERRORS_PER_MINUTE = 200;           // more than this and a module is switched off
const ID = /^[a-z][a-z0-9-]*$/;

function limit(promise, ms, text) {
  let timer;
  const late = new Promise((_, stop) => { timer = setTimeout(() => stop(new Error(`${text} did not finish within ${ms / 1000} s`)), ms); });
  return Promise.race([promise, late]).finally(() => clearTimeout(timer));
}

export function createModules(kernel) {
  const { log, bus, config } = kernel, byId = new Map();
  let order = [];                        // requirements before those who need them

  // ── discovery ───────────────────────────────────────────────────────────
  function read(id) {
    const dir = join(config.modulesDir, id), has = (...file) => existsSync(join(dir, ...file));
    const m = {
      id, title: id, squad: '', requires: [], dir, on: true, reason: null, errors: 0, recent: [], repeated: new Map(), offs: new Set(), k: null, entry: null, running: false,
      files: { shared: has('shared', 'index.js'), worlds: has('server', 'worlds.js'), server: has('server', 'index.js'), client: has('client', 'index.js') },
      defined: false,                    // its blocks, props and items are registered
    };
    try {
      const info = JSON.parse(readFileSync(join(dir, 'module.json'), 'utf8'));
      if (info.id !== id || !ID.test(id)) throw new Error(`the id must be the folder name "${id}" in small letters, got ${JSON.stringify(info.id)}`);
      if (info.requires !== undefined && !(Array.isArray(info.requires) && info.requires.every(r => typeof r === 'string'))) throw new Error('"requires" must be a list of module ids');
      Object.assign(m, { title: String(info.title ?? id), squad: String(info.squad ?? ''), requires: info.requires ?? [] });
    } catch (err) { switchOff(m, `module.json: ${err.message}`); }
    return m;
  }

  function discover() {
    const found = new Map();
    if (existsSync(config.modulesDir)) {
      for (const entry of readdirSync(config.modulesDir, { withFileTypes: true })) {
        if (existsSync(join(config.modulesDir, entry.name, 'module.json'))) found.set(entry.name, read(entry.name));
      }
    }
    const wanted = config.only ?? [...found.keys()].sort();
    for (const id of wanted) if (!found.has(id)) log.warn(`there is no module "${id}"`);

    const state = new Map(), path = [];  // 1 = being visited, 2 = done
    const visit = id => {
      const m = found.get(id);
      if (!m || state.get(id) === 2) return;
      if (state.get(id) === 1) {
        const ring = path.slice(path.indexOf(id));
        for (const member of ring) if (found.get(member).on) switchOff(found.get(member), `it requires itself: ${[...ring, id].join(' -> ')}`);
        return;
      }
      state.set(id, 1); path.push(id);
      for (const need of m.requires) visit(need);
      state.set(id, 2); path.pop();
      byId.set(id, m);
      order.push(m);
    };
    wanted.forEach(visit);
    order.forEach(needsMet);
  }

  /** Switches a module off when something it requires is missing or off. */
  function needsMet(m) {
    if (!m.on) return false;
    const missing = m.requires.find(id => !byId.get(id)?.on);
    if (missing === undefined) return true;
    switchOff(m, byId.has(missing) ? `it requires "${missing}", which is switched off` : `it requires "${missing}", which does not exist`);
    return false;
  }

  // ── failures ────────────────────────────────────────────────────────────
  function switchOff(m, reason) {
    if (!m.on) return;
    m.on = false;
    m.reason = reason;
    log.error(`module "${m.id}" is switched off: ${reason}`);
    for (const off of [...m.offs]) off();
    kernel._release(m.id);
    if (m.running) void stop(m);
  }

  /** Every unexpected error of module code ends here. owner is null when the kernel itself failed. */
  function fail(owner, err, where) {
    kernel.metrics.count('errors');
    const m = byId.get(owner);
    if (!m) { log.error(`${where}:`, err); return; }
    const now = kernel.now();
    m.errors++;
    m.recent.push(now);
    while (m.recent[0] < now - 60000) m.recent.shift();
    if (m.recent.length === 1) m.repeated.clear();
    // The same error over and over is reported three times, then only now and then.
    const what = `${where}: ${err?.message}`, n = (m.repeated.get(what) ?? 0) + 1;
    m.repeated.set(what, n);
    if (n <= 3 || n % 50 === 0) log.child(m.id).error(`${where}${n > 3 ? ` (${n} times)` : ''}:`, err);
    if (m.recent.length > ERRORS_PER_MINUTE) switchOff(m, `more than ${ERRORS_PER_MINUTE} errors in one minute, the last one in ${where}: ${err?.message}`);
  }

  // ── life of a module ────────────────────────────────────────────────────
  /** While a module registers things, everybody can see whose they are. */
  async function owned(id, fn) {
    kernel.owner = bus.owner = id;
    kernel.reg.setOwner(id);
    try { return await fn(); } finally {
      if (kernel.owner === id) {         // a step that hung may end while another module registers
        kernel.owner = bus.owner = null;
        kernel.reg.setOwner(null);
      }
    }
  }
  /** Runs one step of a module; a failure switches the module off. */
  async function step(m, name, fn) {
    try {
      await limit(owned(m.id, fn), STEP_LIMIT_MS, name);
      return true;
    } catch (err) {
      if (config.dev) log.error(err);
      else log.debug(err);
      switchOff(m, `${name} failed: ${err?.message ?? err}${whereIn(err)}`);
      return false;
    }
  }
  const whereIn = err => { const at = kernel._whereOf(err); return at ? ` (${at})` : ''; };
  const load = async (m, ...file) => {
    const entry = (await import(pathToFileURL(join(m.dir, ...file)).href)).default;
    if (!entry) throw new Error(`${file.join('/')} has no default export`);
    return entry;
  };

  /** The kernel as one module sees it: the same parts, with its own id, log, tables, saved values, listeners and timers. */
  function view(m) {
    const { id } = m, k = Object.create(kernel);
    const keep = off => { const release = () => { m.offs.delete(release); off(); }; m.offs.add(release); return release; };
    return Object.assign(k, {
      id, log: log.child(id),
      db: Object.assign(Object.create(kernel.db), { migrate: steps => kernel.db._migrate(id, steps) }),
      store: kernel.store._for(id),
      bus: Object.assign(Object.create(bus), { on: (evt, fn, opts) => keep(bus.on(evt, fn, { ...opts, owner: id })) }),
      provide: (name, api) => kernel._provide(id, name, api),
      every: (ms, fn) => kernel._schedule(id, ms, fn, true),
      after: (ms, fn) => kernel._schedule(id, ms, fn, false),
    });
  }

  /** Definitions of a broken shared part are taken back, because browsers will not load it either. */
  async function define(m) {
    const kinds = kernel.reg.kinds, before = new Map([...kinds].map(([name, r]) => [name, r.size]));
    const ok = await step(m, 'shared/index.js', async () => {
      await (await load(m, 'shared', 'index.js'))(kernel.reg);
      const numbers = new Map();
      for (const b of kernel.reg.blocks.all()) {
        if (numbers.has(b.num)) throw new Error(`block number ${b.num} of "${b.id}" already belongs to "${numbers.get(b.num)}"`);
        numbers.set(b.num, b.id);
      }
    });
    if (ok) m.defined = true;
    else for (const [name, r] of kinds) for (const id of r.ids().slice(before.get(name) ?? 0)) r.map.delete(id);
  }

  async function stop(m) {
    m.running = false;
    if (typeof m.entry?.stop !== 'function') return;
    try { await limit((async () => m.entry.stop(m.k))(), STOP_LIMIT_MS, 'stop'); } catch (err) { log.child(m.id).error('stop:', err); }
  }

  // What breaks in a browser is worth a line here too: whoever runs the server cannot see that browser.
  kernel.net.on('client.error', { schema: { module: 'string:1..40', where: 'string:0..200', message: 'string:0..400', stack: 'text:0..1600?' }, rate: [20, 60] }, (ctx, e) => {
    kernel.metrics.count('client.errors');
    const at = kernel._whereOf(e);
    log.child(byId.has(e.module) ? e.module : 'browser').warn(`browser of ${ctx.user.name}, ${e.where || 'page'}: ${e.message}${at ? ` (${at})` : ''}`);
  });

  discover();

  return {
    async _define() {
      for (const m of order) if (needsMet(m) && m.files.shared) await define(m);
      for (const m of order) if (needsMet(m) && m.files.worlds) await step(m, 'server/worlds.js', async () => (await load(m, 'server', 'worlds.js'))(kernel.reg));
    },
    async _setup() {
      for (const m of order) {
        if (!needsMet(m)) continue;
        m.k = view(m);
        if (!m.files.server) continue;
        const ok = await step(m, 'setup', async () => { m.entry = await load(m, 'server', 'index.js'); await m.entry.setup?.(m.k); });
        m.running = ok;
      }
    },
    async _start() {
      for (const m of order) if (needsMet(m) && typeof m.entry?.start === 'function') await step(m, 'start', () => m.entry.start(m.k));
      const on = order.filter(m => m.on).map(m => m.id);
      log.info(on.length ? `modules: ${on.join(', ')}` : 'no modules');
    },
    async _stop() {
      for (const m of order.toReversed()) if (m.running) await stop(m);
    },

    _fail: fail,
    /** False once the module is switched off: its handlers must not run any more. */
    _active: owner => owner === null || owner === undefined || (byId.get(owner)?.on ?? true),
    /** The part of GET /api/boot. A module that broke later still tells browsers about its blocks and props, so worlds keep their look. */
    _boot: () => order.filter(m => m.on || m.defined).map(m => ({ id: m.id, title: m.title, shared: m.defined, client: m.on && m.files.client })),
    /** What the generator thread has to load, in the same order: a module that is switched off brings no templates. */
    _content: () => order.filter(m => m.defined || (m.on && m.files.worlds)).map(m => ({
      id: m.id, shared: m.defined ? join(m.dir, 'shared', 'index.js') : null, worlds: m.on && m.files.worlds ? join(m.dir, 'server', 'worlds.js') : null,
    })),
    /** Every module that was considered, with the reason when it is off. */
    list: () => order.map(m => ({
      id: m.id, title: m.title, squad: m.squad, requires: m.requires, on: m.on, reason: m.reason, errors: m.errors,
      shared: m.defined, client: m.on && m.files.client, server: m.files.server,
    })),
  };
}
