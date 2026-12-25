// The one door through which tools change the world. It leaves out what would change nothing, asks the mirrors of the symmetry tool,
// cuts large actions into slices that grow layer by layer, and writes down what is needed to take the action back.
//
// An entry of the history: { id, label, at, cells: [x, y, z, before, after, ...], things: [step], ops: [operation ids], done: Promise, careful? }
// step: { do: 'place', prop } | { do: 'remove', prop } | { do: 'update', id, before, after }     prop: a copy as it stood in the world
import { isSoil } from '../shared/ground.js';
import { LIMIT } from '../shared/ids.js';
import { areThere, bodiesNow, namesOf, spare } from './bodies.js';
import { createPace } from './pace.js';
import { stepSign } from './place/signs.js';

const PACE = 60;                       // ms between two slices: the server takes 40 messages a second from one person
const ANSWER_MS = 4000;                // a careful step waits so long for the answer to its last slice
const LATE_MS = 400;                   // a pause longer than this is told
const LOOK_MS = 250;                   // how often a step looks again whether somebody still stands in its way
const AGAIN_MS = 2000;                 // after a slice was refused for its speed

export function createEdit(app, core) {
  const pace = createPace(app);
  let nextId = 1, queue = [], timer = 0;
  const large = new WeakMap();         // entry -> the options of its slices
  const held = new WeakMap();          // entry -> the reasons for which it had to wait: such a step can be stopped, and that has been said

  const copy = p => ({ id: p.id, type: p.type, x: p.x, y: p.y, z: p.z, yaw: p.yaw, scale: p.scale, data: structuredClone(p.data ?? {}) });
  const entry = label => ({ id: nextId++, label, at: Date.now(), cells: [], things: [], ops: [], done: Promise.resolve() });
  const say = (text, kind = 'info') => app.ui.toast(text, { kind });

  /** Cells that really change. The last word on a cell counts when a list names it twice. */
  function changes(cells, into) {
    const { world, info } = app.voxels, [sx, sy, sz] = world.size, seen = new Map(), out = [], start = into.cells.length;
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
    // A flower goes with the ground it stands on: client/kernel/voxels.js takes it along. Named here, it also comes back with the ground.
    // And when its meadow becomes a street, no daisy grows out of the stone. One that somebody has set on stone stays.
    for (let i = 0, n = out.length; i < n; i += 4) {
      const x = out[i], y = out[i + 1] + 1, z = out[i + 2], now = out[i + 3] & 1023, was = into.cells[start + i / 4 * 5 + 3] & 1023;
      if (y >= sy || seen.has(x + sx * (z + sz * y)) || (info.solid?.[now] === 1 && !(isSoil(info.defs?.[was]) && !isSoil(info.defs?.[now])))) continue;
      const over = world.get(x, y, z);
      if (over === 0 || info.defs[over & 1023]?.form !== 'plant') continue;
      out.push(x, y, z, 0);
      into.cells.push(x, y, z, over, 0);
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

  // ── large steps ─────────────────────────────────────────────────────────
  const left = jobs => jobs.reduce((n, job) => n + Math.max(0, job.cells.length - job.next) / 4, 0);
  function end(job) {
    queue = queue.filter(j => j !== job);
    if (job.met.size) say(`Left room for ${namesOf(job.met)}.`);
    job.resolve();
  }
  /** Says once for each reason why a step takes longer, and that it can be stopped. */
  function hold(into, reason, why) {
    if (!held.has(into)) held.set(into, new Set());
    if (held.get(into).has(reason)) return;
    held.get(into).add(reason);
    const sign = stepSign(app);
    say(`${why} ${sign[0].toUpperCase()}${sign.slice(1)} stops it.`);
  }

  /** The next slice of a job. Returns the ms after which to come again. */
  function advance(job) {
    const now = performance.now(), { careful } = job.opts;
    if (job.notBefore > now) return job.notBefore - now;
    // What is carried is taken away only after all of it has arrived: a refusal in between must not cost a single block.
    if (careful && now - job.sentAt < ANSWER_MS && core.history.flying?.(job.into)) return 10;
    const slice = job.cells.slice(job.next, job.next + LIMIT.slice * 4), pause = pace.blocks().wait(slice.length / 4);
    if (pause) {
      if (pause > LATE_MS) hold(job.into, 'pace', `That is a lot at once. The rest follows within ${secondsFor(pace.blocks().until(left(queue)))}.`);
      return pause;
    }
    const { cells, met } = spare(slice, bodiesNow(app), app.voxels.info.solid);      // somebody may have walked in since it began
    if (met.length && careful) { hold(job.into, 'body', `${areThere(met)} standing where this goes. It waits until there is room.`); return LOOK_MS; }
    for (const body of met) if (![...job.met].some(b => b.name === body.name)) job.met.add(body);
    job.next += slice.length;
    job.sentAt = now;
    put(cells, job.into, job.opts);
    if (job.next >= job.cells.length) end(job);
    return PACE;
  }
  function pump() {
    timer = 0;
    const job = queue[0];
    if (!job) return;
    let pause = PACE;
    if (app.voxels.world === job.world) pause = advance(job); else end(job);
    if (queue.length) timer = setTimeout(pump, pause);
  }
  const jobOf = (cells, into, opts, notBefore = 0) => { const job = { cells, next: 0, into, opts, world: app.voxels.world, met: new Set(), sentAt: -Infinity, notBefore }; job.done = new Promise(resolve => { job.resolve = resolve; }); return job; };

  /** Leaves out whatever is still to come of a step. Returns whether there was anything. */
  function cut(into) {
    const gone = queue.filter(job => job.into === into);
    queue = queue.filter(job => job.into !== into);
    for (const job of gone) job.resolve();
    return gone.length > 0;
  }
  /** The history asks before it takes a step back: one that has to wait for its turn, for a minute perhaps, ends here. One that is in full swing is finished first. */
  const stop = into => held.has(into) && cut(into);
  /** The history says that the server did not take a slice. later: only because it came too fast. Otherwise the rest would be refused as well, or worse, only a part of it. */
  function refused(into, cells, later) {
    const opts = large.get(into);
    if (!opts || !app.voxels.world) return;
    if (!later) { cut(into); return; }
    const job = jobOf(cells, into, opts, performance.now() + AGAIN_MS);
    queue.unshift(job);
    into.done = Promise.all([into.done, job.done]);
    clearTimeout(timer);
    timer = setTimeout(pump, PACE);
  }

  /**
   * Changes blocks. cells: flat [x, y, z, cell, ...]. Returns the entry, or null when nothing would change or building is not allowed.
   * opts: label (words for the history), into (an entry: add to it instead of beginning a new one), quiet (no sound and no sparks),
   * mirror (false: leave the symmetry out), careful (something is carried: no cell may be left out, and none comes before the ones named earlier).
   * More than LIMIT.slice cells appear in slices in the order given, as fast as the server allows; entry.done tells when.
   */
  function edit(cells, { label = 'Building', into = null, quiet = false, mirror = true, careful = false } = {}) {
    if (!cells.length || !app.voxels.world || core.refuse()) return null;
    const list = mirror && core.symmetry ? core.symmetry(cells) : cells;
    if (list.length / 4 > LIMIT.volume * 1.01) { app.ui.toast(`That is ${Math.round(list.length / 4).toLocaleString('en-US')} blocks at once. ${LIMIT.volume.toLocaleString('en-US')} is the most.`, { kind: 'warn' }); return null; }
    const mine = into ?? entry(label), opts = { quiet, careful };
    if (careful) mine.careful = true;                                                // the history takes the same care on the way back
    if (list.length <= LIMIT.slice * 4 && !(careful && queue.length)) { if (!put(list, mine, opts) && !into) return null; } else {
      const job = jobOf(list, mine, opts);
      large.set(mine, opts);
      mine.done = job.done;
      queue.push(job);
      if (!timer) pump();
    }
    if (!into) core.history.push(mine);
    return mine;
  }

  // ── things ──────────────────────────────────────────────────────────────
  /** Runs a request when its turn has come and turns a refusal into words. Returns what fn returned, or null. */
  async function ask(kind, fn) {
    if (core.refuse()) return null;
    const { world } = app.voxels;
    try { return await pace.ask(kind, fn, () => app.voxels.world === world); } catch (err) { say(err.message, 'warn'); return null; }
  }
  function keep(step, label, into) {
    const mine = into ?? entry(label);
    mine.things.push(step);
    if (!into) core.history.push(mine);
    app.bus.emit('build:thing', { entry: mine, step });
  }
  /** Of a thing, only what a patch touches: the settings of a friend beside mine are none of my business. */
  function touched(p, patch) {
    const out = {};
    for (const key of Object.keys(patch)) {
      if (key !== 'data') out[key] = structuredClone(p[key] ?? patch[key]);
      else out.data = Object.fromEntries(Object.keys(patch.data ?? {}).filter(k => p.data?.[k] !== undefined).map(k => [k, structuredClone(p.data[k])]));
    }
    return out;
  }
  /** What nobody can put down by hand is gone with more than one click would think, the names on a cornerstone for example. */
  function warn(gone) {
    const rare = gone.filter(p => app.reg?.props.get(p.type)?.hidden);
    if (!rare.length) return;
    const title = app.reg.props.get(rare[0].type).title.toLowerCase();
    say(rare.length === 1 ? `The ${title} is gone, and nobody can set one by hand. While you are here, ${stepSign(app)} brings it back.` : `${rare.length} things are gone that nobody can set by hand, a ${title} among them. While you are here, ${stepSign(app)} brings them back.`);
  }

  const things = {
    copy,
    /** p: { type, x, y, z, yaw, scale, data }. Resolves to the prop, or null when the server refused (the player has been told). */
    async place(p, { label = 'Placing', into = null } = {}) {
      const prop = await ask('place', () => app.props.place(p));
      if (prop) keep({ do: 'place', prop: copy(prop) }, label, into);
      return prop;
    },
    /** before: the state to return to, for when a preview has already moved the prop on this screen. */
    async update(id, patch, { label = 'Moving', into = null, before = null } = {}) {
      const now = app.props.get(id);
      if (!now) return null;
      const old = touched(before ?? now, patch), prop = await ask('update', () => app.props.update(id, patch));
      if (prop) keep({ do: 'update', id, before: old, after: touched(prop, patch) }, label, into);      // after: as the server tidied it, or it would not be known again
      return prop;
    },
    async remove(ids, { label = 'Removing', into = null } = {}) {
      const old = ids.map(id => app.props.get(id)).filter(Boolean).map(copy);
      if (!old.length || !(await ask('remove', () => app.props.remove(old.map(p => p.id)).then(() => true)))) return false;
      const mine = into ?? entry(label);
      for (const prop of old) keep({ do: 'remove', prop }, label, mine);
      if (!into) core.history.push(mine);
      warn(old);
      return true;
    },
  };

  const drop = () => { const gone = queue; queue = []; for (const job of gone) job.resolve(); };
  let parked = null;                   // the world whose slices wait for it to be loaded again after the line broke
  app.bus.on('world:leave', () => {
    clearTimeout(timer);
    timer = 0;
    parked = core.line?.broken && queue.length ? app.store.get('world')?.id ?? null : null;
    if (parked || !queue.length) return;
    const n = left(queue);
    if (n) say(`You left before "${queue[0].into.label}" was done. The last ${n.toLocaleString('en-US')} blocks of it did not change.`, 'warn');
    drop();
  });
  app.bus.on('world:enter', ({ world }) => {
    if (!parked) return;
    if (parked === world.id && app.player.can('build')) { for (const job of queue) job.world = app.voxels.world; timer = setTimeout(pump, PACE); } else drop();
    parked = null;
  });
  return { edit, entry, things, pace, stop, refused, get busy() { return queue.length > 0; } };
}

const secondsFor = ms => { const n = Math.ceil(ms / 1000); return n === 1 ? '1 second' : `${n} seconds`; };
