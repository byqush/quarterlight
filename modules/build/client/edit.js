// The one door through which tools change the world. It leaves out what would change nothing, asks the mirrors of the symmetry tool,
// cuts large actions into slices that grow layer by layer, and writes down what is needed to take the action back.
//
// An entry of the history: { id, label, at, cells: [x, y, z, before, after, ...], things: [step], ops: [operation ids], done: Promise }
// step: { do: 'place', prop } | { do: 'remove', prop } | { do: 'update', id, before, after }     prop: a copy as it stood in the world
import { LIMIT } from '../shared/ids.js';

const PACE = 60;                       // ms between two slices: the server takes 40 messages a second from one person

export function createEdit(app, core) {
  let nextId = 1, queue = [], timer = 0;

  const copy = p => ({ id: p.id, type: p.type, x: p.x, y: p.y, z: p.z, yaw: p.yaw, scale: p.scale, data: structuredClone(p.data ?? {}) });
  const entry = label => ({ id: nextId++, label, at: Date.now(), cells: [], things: [], ops: [], done: Promise.resolve() });

  /** Cells that really change. The last word on a cell counts when a list names it twice. */
  function changes(cells, into) {
    const { world } = app.voxels, [sx, sy, sz] = world.size, seen = new Map(), out = [], start = into.cells.length;
    for (let i = 0; i < cells.length; i += 4) {
      const x = cells[i], y = cells[i + 1], z = cells[i + 2], cell = cells[i + 3];
      if (x < 0 || y < 0 || z < 0 || x >= sx || y >= sy || z >= sz) continue;
      const before = world.get(x, y, z), key = x + sx * (z + sz * y), old = seen.get(key);
      if (old !== undefined) { out[old * 4 + 3] = cell; into.cells[start + old * 5 + 4] = cell; continue; }
      if (before === cell) continue;
      seen.set(key, out.length / 4);
      out.push(x, y, z, cell);
      into.cells.push(x, y, z, before, cell);
    }
    return out;
  }

  function put(cells, into, opts) {
    const list = changes(cells, into);
    if (!list.length) return 0;
    into.ops.push(app.voxels.edit(list));
    app.bus.emit('build:edit', { entry: into, cells: list, quiet: opts.quiet === true, label: into.label });
    return list.length / 4;
  }

  function pump() {
    timer = 0;
    const job = queue[0];
    if (!job) return;
    if (app.voxels.world !== job.world) { queue.shift(); job.resolve(); } else {
      put(job.cells.slice(job.next, job.next += LIMIT.slice * 4), job.into, job.opts);
      if (job.next >= job.cells.length) { queue.shift(); job.resolve(); }
    }
    if (queue.length) timer = setTimeout(pump, PACE);
  }

  /**
   * Changes blocks. cells: flat [x, y, z, cell, ...]. Returns the entry, or null when nothing would change or building is not allowed.
   * opts: label (words for the history), into (an entry: add to it instead of beginning a new one), quiet (no sound and no sparks),
   * mirror (false: leave the symmetry out). More than LIMIT.slice cells appear in slices in the order given; entry.done tells when.
   */
  function edit(cells, { label = 'Building', into = null, quiet = false, mirror = true } = {}) {
    if (!cells.length || !app.voxels.world || core.refuse()) return null;
    const list = mirror && core.symmetry ? core.symmetry(cells) : cells;
    if (list.length / 4 > LIMIT.volume * 1.01) { app.ui.toast(`That is ${Math.round(list.length / 4).toLocaleString('en-US')} blocks at once. ${LIMIT.volume.toLocaleString('en-US')} is the most.`, { kind: 'warn' }); return null; }
    const mine = into ?? entry(label), opts = { quiet };
    if (list.length <= LIMIT.slice * 4) { if (!put(list, mine, opts) && !into) return null; } else {
      const { world } = app.voxels;
      mine.done = new Promise(resolve => queue.push({ cells: list, next: 0, into: mine, opts, world, resolve }));
      if (!timer) pump();
    }
    if (!into) core.history.push(mine);
    return mine;
  }

  // ── things ──────────────────────────────────────────────────────────────
  /** Runs a request and turns a refusal into words. Returns what fn returned, or null. */
  async function ask(fn) {
    if (core.refuse()) return null;
    try { return await fn(); } catch (err) { app.ui.toast(err.message, { kind: 'warn' }); return null; }
  }
  function keep(step, label, into) {
    const mine = into ?? entry(label);
    mine.things.push(step);
    if (!into) core.history.push(mine);
    app.bus.emit('build:thing', { entry: mine, step });
  }

  const things = {
    copy,
    /** p: { type, x, y, z, yaw, scale, data }. Resolves to the prop, or null when the server refused (the player has been told). */
    async place(p, { label = 'Placing', into = null } = {}) {
      const prop = await ask(() => app.props.place(p));
      if (prop) keep({ do: 'place', prop: copy(prop) }, label, into);
      return prop;
    },
    /** before: the state to return to, for when a preview has already moved the prop on this screen. */
    async update(id, patch, { label = 'Moving', into = null, before = null } = {}) {
      const now = app.props.get(id);
      if (!now) return null;
      const old = before ?? copy(now), prop = await ask(() => app.props.update(id, patch));
      if (prop) keep({ do: 'update', id, before: Object.fromEntries(Object.keys(patch).map(k => [k, structuredClone(old[k])])), after: structuredClone(patch) }, label, into);
      return prop;
    },
    async remove(ids, { label = 'Removing', into = null } = {}) {
      const old = ids.map(id => app.props.get(id)).filter(Boolean).map(copy);
      if (!old.length || !(await ask(() => app.props.remove(old.map(p => p.id)).then(() => true)))) return false;
      const mine = into ?? entry(label);
      for (const prop of old) keep({ do: 'remove', prop }, label, mine);
      if (!into) core.history.push(mine);
      return true;
    },
  };

  const drop = () => { for (const job of queue) job.resolve(); queue = []; };
  let parked = null;                   // the world whose slices wait for it to be loaded again after the line broke
  app.bus.on('world:leave', () => {
    clearTimeout(timer);
    timer = 0;
    parked = core.line?.broken && queue.length ? app.store.get('world')?.id ?? null : null;
    if (!parked) drop();
  });
  app.bus.on('world:enter', ({ world }) => {
    if (!parked) return;
    if (parked === world.id && app.player.can('build')) { for (const job of queue) job.world = app.voxels.world; timer = setTimeout(pump, PACE); } else drop();
    parked = null;
  });
  return { edit, entry, things, get busy() { return queue.length > 0; } };
}
