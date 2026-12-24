// Three parts: doors (the network), vault (copies and tapes), pulse (numbers for the control room). A part that breaks is reported and left out.
import { SCHEMA } from '../shared/ids.js';
import { createClosing } from './closing.js';

const PARTS = { doors: () => import('./doors.js'), vault: () => import('./vault.js'), pulse: () => import('./pulse.js') };
const running = [];

export default {
  async setup(k) {
    running.length = 0;                  // the test kit starts several servers in one process
    const stats = new Map();             // name -> { fn, owner }: numbers other squads show in the control room
    const o = {
      k, stats, closing: createClosing(k),
      /** Registers a request that is listed in shared/ids.js: on('door', { role }, fn). */
      on(name, { role = 'admin', rate = [20, 10], room = false } = {}, fn) { k.net.on(`ops.${name}`, { schema: SCHEMA[name], role, rate, room }, fn); },
    };
    for (const [name, load] of Object.entries(PARTS)) {
      try { running.push([name, (await load()).create(o) ?? {}]); } catch (err) { k.log.error(`The part "${name}" could not be set up`, err); }
    }
    k.provide('ops', {
      /** A number or short text for the control room: stat('Races today', () => 12). Asked every two seconds while somebody looks. */
      stat(name, fn) {
        if (typeof name !== 'string' || typeof fn !== 'function') throw new Error('ops.stat needs a name and a function');
        stats.set(name, fn);
        return () => { if (stats.get(name) === fn) stats.delete(name); };
      },
    });
  },
  async start(k) { for (const [name, part] of running) try { await part.start?.(); } catch (err) { k.log.error(`The part "${name}" could not start`, err); } },
  async stop(k) { for (const [name, part] of running) try { await part.stop?.(); } catch (err) { k.log.error(`The part "${name}" could not stop`, err); } },
};
