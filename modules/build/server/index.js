// The build tools on the server. The kernel itself checks and keeps every block and prop; here live the first block of a wright,
// cursors, blueprints and Raisings. Each part: setup(k) -> what it adds to the service "build", and optionally start(k).
import * as first from './first.js';
import * as cursors from './cursors.js';
import * as plans from './plans/index.js';
import * as shut from './shut.js';

const PARTS = { first, cursors, plans, shut };

export default {
  setup(k) {
    const api = { stamp() { k.fail('Blueprints are not available right now.'); } };
    for (const [name, part] of Object.entries(PARTS)) {
      try { Object.assign(api, part.setup(k)); } catch (err) { k.log.error(`The part "${name}" could not be set up`, err); }
    }
    k.provide('build', api);
  },
  async start(k) {
    for (const [name, part] of Object.entries(PARTS)) try { await part.start?.(k); } catch (err) { k.log.error(`The part "${name}" could not start`, err); }
  },
};
