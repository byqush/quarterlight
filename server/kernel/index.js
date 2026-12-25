// Puts the kernel together. The order of the parts and their hooks are described in docs/SEAMS.md.
import { randomInt } from 'node:crypto';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import blocks from '../../shared/blocks.js';
import { Bus } from '../../shared/bus.js';
import { PORT } from '../../shared/constants.js';
import { Registries } from '../../shared/registry.js';
import { buildBlockInfo } from '../../shared/voxel.js';
import { createDb } from './db.js';
import { createEnts } from './ents.js';
import { createHttp } from './http.js';
import { createInventory } from './inventory.js';
import { createStore } from './kv.js';
import { createLog, whereOf } from './log.js';
import { createMetrics } from './metrics.js';
import { createModules } from './modules.js';
import { createNet } from './net.js';
import { createProps } from './props.js';
import { createRooms } from './rooms.js';
import { createScores } from './scores.js';
import { createUsers } from './users.js';
import { createWallet } from './wallet.js';
import { createWorlds } from './worlds.js';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const LETTERS = '0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ';
const LONGEST_TIMER = 2147483647;        // setTimeout fires at once beyond this

/**
 * Starts one server. opts: port (0 = any free one), host, dataDir, only (list of module ids; what they require comes along),
 * quiet (only warnings and errors), dev (debug lines and stack traces), modulesDir (another folder of modules, for tests).
 */
export async function createKernel(opts = {}) {
  const { port = PORT, host = '127.0.0.1', dataDir = join(ROOT, 'data'), only = null, quiet = false, dev = false, modulesDir = join(ROOT, 'modules') } = opts;
  const log = createLog({ quiet, dev });
  const timers = new Set(), services = new Map();
  let closing = null, ready = false;

  const kernel = {
    id: 'kernel', owner: null, log,
    bus: new Bus((err, evt, owner) => kernel.modules._fail(owner ?? null, err, `event "${evt}"`)),
    config: { port, host, dataDir: resolve(dataDir), only: only?.length ? only : null, quiet, dev, modulesDir: resolve(modulesDir), root: ROOT },

    now: () => Math.floor(performance.timeOrigin + performance.now()),       // unlike Date.now() it never jumps while the server runs
    fail(message, status = 400) { throw Object.assign(new Error(message), { expose: true, status }); },
    uid(prefix) {
      let id = prefix ? `${prefix}_` : '';
      for (let i = 0; i < 14; i++) id += LETTERS[randomInt(LETTERS.length)];
      return id;
    },

    provide: (name, api) => kernel._provide(kernel.owner, name, api),
    use: name => kernel.tryUse(name) ?? (() => { throw new Error(`the service "${name}" is not there: does module.json require the module that provides it, and is that one running?`); })(),
    tryUse: name => services.get(name)?.api ?? null,
    every: (ms, fn) => kernel._schedule(kernel.owner, ms, fn, true),
    after: (ms, fn) => kernel._schedule(kernel.owner, ms, fn, false),

    _whereOf: whereOf,
    _provide(owner, name, api) {
      const old = services.get(name);
      if (old) throw new Error(`the service "${name}" is already provided by ${old.owner ?? 'the kernel'}`);
      if (api === null || api === undefined) throw new Error(`the service "${name}" needs a value`);
      services.set(name, { owner, api });
    },
    _schedule(owner, ms, fn, repeat) {
      const wait = Math.max(1, Math.min(LONGEST_TIMER, ms)), failed = err => kernel.modules._fail(owner, err, 'a timer');
      const run = () => {
        if (!repeat) timers.delete(timer);
        try { const r = fn(); if (typeof r?.catch === 'function') r.catch(failed); } catch (err) { failed(err); }
      };
      const timer = { owner, handle: repeat ? setInterval(run, wait) : setTimeout(run, wait) };
      timers.add(timer);
      return () => { clearTimeout(timer.handle); timers.delete(timer); };
    },
    /** Ends the timers and services of one module, or of everybody. */
    _release(owner) {
      for (const t of timers) if (owner === undefined || t.owner === owner) { clearTimeout(t.handle); timers.delete(t); }
      for (const [name, s] of services) if (owner === undefined || s.owner === owner) services.delete(name);
    },
    /** opts.back: the server is started again at once, and the pages say so. */
    close: opts => closing ??= close(opts),
  };

  /** Works at any moment, also after a start that failed halfway. One part that fails does not keep the others from saving. */
  async function close(opts) {
    const steps = [
      () => { if (ready) kernel.db._playing(false); },      // a start that failed has waited long enough already
      () => kernel.bus.emit('server:stop', {}),
      () => kernel.rooms?._close(), () => kernel.worlds?._close?.(), () => kernel.net?._close(opts), () => kernel.http?._close(), () => kernel.modules?._stop(),
      () => kernel._release(), () => kernel.db?._close(),
    ];
    for (const step of steps) {
      try { await step(); } catch (err) { log.error('while stopping:', err); }
    }
  }

  try {
    kernel.db = createDb(kernel);
    kernel.metrics = createMetrics();
    kernel.store = createStore(kernel);
    kernel.users = createUsers(kernel);
    kernel.http = createHttp(kernel);
    kernel.net = createNet(kernel);
    kernel.users._listen();
    kernel.wallet = createWallet(kernel);
    kernel.inventory = createInventory(kernel);
    kernel.scores = createScores(kernel);
    kernel.ents = createEnts(kernel);
    kernel.props = createProps(kernel);
    kernel.worlds = createWorlds(kernel);
    kernel.rooms = createRooms(kernel);
    kernel.modules = createModules(kernel);

    kernel.reg = new Registries();
    blocks(kernel.reg);
    await kernel.modules._define();
    kernel.blockInfo = buildBlockInfo(kernel.reg);
    await kernel.modules._setup();
    await kernel.modules._start();
    await kernel.worlds._ready();
    await kernel.http._listen();
    ready = true;
    kernel.db._playing(true);
    kernel.bus.emit('server:ready', { url: `http://127.0.0.1:${kernel.config.port}/` });
    return kernel;
  } catch (err) {
    await kernel.close();
    throw err;
  }
}
