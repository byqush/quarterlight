// Taking back and bringing back, among friends. The rule: I only ever undo what is still mine.
//
// A cell goes back only while it holds what I wrote and nobody else has built there since. The server puts all edits into one order, and
// two people can hit the same cell within one trip of the line, so this file listens to the raw edit frames:
//   - a friend's cell that arrives while my own write is still on its way was there BEFORE mine: taking mine back has to bring theirs back;
//   - if the write on its way was itself an undo, theirs has just been painted over by it, and is put back as soon as mine is confirmed.
import { LIMITS } from '../../../../shared/constants.js';
import { OP as WIRE, decodeEdits } from '../../../../shared/protocol.js';
import { LIMIT, TONE } from '../../shared/ids.js';
import { bodiesNow, bodyIn } from '../bodies.js';
import { BUSY, wait } from '../pace.js';
import { leave, leftBehind, unpack } from './remember.js';
import { stepSign } from '../place/signs.js';

const PACE = 60;                          // ms between two slices, as in client/edit.js
const SLICE = 4096;                       // changed cells of one slice: half of what an edit takes, because looking them up comes on top
const LOOK = 24576;                       // cells looked at in one go, changed or not
const ANSWER_MS = 4000;                   // the line may be slow, but nobody waits for ever
const KEEP = 4_000_000;                   // cells all steps together may hold; the oldest go first
const REMEMBER = 600_000;                 // cells of friends that are remembered by name
const FAR = 48;                           // metres from which a step happened out of sight and is told in words
const HINT_MS = 2500;
const SHOW_MS = 420;
const TOGETHER = 8;                       // things that are asked for at the same time
const RETURN_MS = 1500, RETURN_LATEST = 15000;      // ms after the line is back: so long a step waits for a thing that is on its way back, and so long one is known again
const GONE = 'That thing does not exist here.';      // what the server says to somebody who asks for a thing nobody can put down by hand, or no longer

const words = (n, one, many) => `${n.toLocaleString('en-US')} ${n === 1 ? one : many}`;
const list = names => (names.length < 3 ? names.join(' and ') : `${names.slice(0, 2).join(', ')} and others`);

/**
 * One row per cell out of everything an entry wrote: what stood there before my first write and what my last one left. Where a friend came
 * in between two of my writes, their cell is what counts as "before". Rows with before = after were refused and are skipped.
 * cells: [x, y, z, before, after, ...] in the order written. Returns { n, at: [x, y, z, ...], from, to, out }; out[i] = 1 while row i is taken back.
 */
export function condense(cells) {
  const most = cells.length / 5, at = new Uint16Array(most * 3), from = new Uint16Array(most), to = new Uint16Array(most), seen = new Map();
  let n = 0;
  for (let i = 0; i < cells.length; i += 5) {
    const x = cells[i], y = cells[i + 1], z = cells[i + 2], before = cells[i + 3], after = cells[i + 4];
    if (before === after) continue;
    const chunk = (x >> 5) | (y >> 5) << 6 | (z >> 5) << 12, k = (x & 31) | (z & 31) << 5 | (y & 31) << 10;
    let rows = seen.get(chunk);
    if (!rows) seen.set(chunk, rows = new Int32Array(32768));        // row + 1; far quicker than a Map over a quarter of a million cells
    const old = rows[k] - 1;
    if (old >= 0) { if (before !== to[old]) from[old] = before; to[old] = after; continue; }
    rows[k] = n + 1;
    at[n * 3] = x; at[n * 3 + 1] = y; at[n * 3 + 2] = z; from[n] = before; to[n] = after;
    n++;
  }
  return { n, at, from, to, out: new Uint8Array(n) };
}

export function createHistory(app, core, sounds) {
  const { bus } = app, { pace } = core.editor;
  let undos = [], redos = [], jobs = [], lost = [], running = false, held = null, current = null, seq = 0, trip = 0, hintAt = 0, showUntil = 0;
  const flights = new Map();              // operation id -> what of mine is on its way to the server
  const theirs = new Map();               // cell key -> name of the friend who built there after me ('' when nobody knows)
  const struck = new WeakSet();           // entries of which the server refused something: a near server answers before the mouse button is up, and so before push()
  const covered = new WeakMap();          // entry -> cells of friends that it wrote over: key -> { name, cell }
  const alias = new Map();                // id of a thing -> the id it has since it was put back
  const missing = new Map();              // id -> how a thing stood that a server that was cut off has forgotten
  let backAt = Infinity;

  const news = () => bus.emit('build:history', {});
  const say = (text, kind = 'info') => app.ui.toast(text, { kind });
  const now = id => { while (alias.has(id)) id = alias.get(id); return id; };
  const keyOf = (x, y, z) => { const { size } = app.voxels.world; return x + size[0] * (z + size[2] * y); };
  /** Whose block an entry covered: when mine goes, theirs is theirs again. */
  const cover = (entry, key, name, cell) => { let map = covered.get(entry); if (!map) covered.set(entry, map = new Map()); map.set(key, { name, cell }); };
  const myNet = () => app.players.get(app.store.get('me')?.id)?.netId ?? -1;

  // ── what the server forgot ────────────────────────────────────────────
  // A server that is cut off loses about its last second. The kernel (client/kernel/props.js, _redo) then places again what I had just placed, and the
  // server gives it a new id. Whatever a step remembers has to follow: the thing that comes back the way mine stood is mine.
  const alike = (a, b) => a.type === b.type && ['x', 'y', 'z', 'yaw', 'scale'].every(k => Math.abs(a[k] - b[k]) < 1e-3) && JSON.stringify(a.data ?? {}) === JSON.stringify(b.data ?? {});
  const copyOf = p => ({ type: p.type, x: p.x, y: p.y, z: p.z, yaw: p.yaw, scale: p.scale, data: structuredClone(p.data ?? {}) });
  const idOf = what => now(what.id ?? what.prop.id);
  const touched = () => { const ids = new Set(); for (const { entry } of [...undos, ...redos]) for (const what of entry.things) ids.add(idOf(what)); return ids; };
  let known = null;                       // touched() while the line is broken: nothing changes it then, and a whole world of things may go one by one
  bus.on('prop:remove', ({ prop }) => { if (core.line?.broken && (known ??= touched()).has(prop.id)) missing.set(prop.id, copyOf(prop)); });
  bus.on('prop:add', ({ prop }) => {
    if (!missing.size || prop.by !== app.store.get('me')?.id) return;
    if (performance.now() - backAt > RETURN_LATEST) { missing.clear(); return; }
    for (const [id, was] of missing) if (alike(was, prop)) { missing.delete(id); alias.set(id, prop.id); return; }
  });
  bus.on('net:lost', () => { backAt = Infinity; known = null; });
  bus.on('net:back', () => { backAt = performance.now(); known = null; });
  /** Somebody quick takes a step back before its thing is there again: a moment of patience instead of "no longer there". */
  async function returned(step) {
    const here = trip;
    while (here === trip && missing.size && performance.now() - backAt < RETURN_MS && step.things.some(t => missing.has(idOf(t.what)))) await wait(20);
  }

  // ── what is on its way ────────────────────────────────────────────────
  function launch(op, flight) {
    if (!op) return;
    if (flights.size > 400) flights.delete(flights.keys().next().value);       // only after a broken line: nobody answers those any more
    flights.set(op, flight);
  }
  function land(op) {
    const f = flights.get(op);
    if (!f) return;
    flights.delete(op);
    f.landed?.();
  }
  /** Key of a cell -> its place in the flight. Made only when a friend builds in the same moment. */
  function index(f) {
    if (f.map) return f.map;
    f.map = new Map();
    if (f.step) for (let i = 0; i < f.rows.length; i++) { const r = f.rows[i] * 3, { at } = f.step.sum; f.map.set(keyOf(at[r], at[r + 1], at[r + 2]), i); }
    else for (let i = f.start, end = f.start + f.count * 5; i < end; i += 5) f.map.set(keyOf(f.entry.cells[i], f.entry.cells[i + 1], f.entry.cells[i + 2]), i);
    return f.map;
  }

  bus.on('build:edit', ({ entry, cells }) => {
    const count = cells.length / 4;
    const start = (entry?.cells.length ?? 0) - count * 5;
    if (entry?.ops?.length && start >= 0) {
      for (const { key, name, i } of lost) cover(entry, key, name, entry.cells[start + i * 5 + 3]);
      launch(entry.ops.at(-1), { entry, start, count, map: null });
    }
    lost = [];
  });
  bus.on('edit', ({ cells, mine }) => {
    if (!mine) return;
    lost = [];                                             // client/edit.js says right after this which entry it was
    if (theirs.size) for (let i = 0; i < cells.length; i += 4) {
      const key = keyOf(cells[i], cells[i + 1], cells[i + 2]), name = theirs.get(key);
      if (name !== undefined) { lost.push({ key, name, i: i / 4 }); theirs.delete(key); }
    }
  });

  app.net.binary(WIRE.EDITS, bytes => {
    if (!app.voxels.world || (!flights.size && !undos.length && !redos.length)) return;
    const by = bytes.getUint16(2, true), op = bytes.getUint32(4, true);
    if (by === myNet()) { land(op); return; }
    if (!by) return;                                       // the world itself, or the true cells after a refusal: the block that is there says enough
    const { cells } = decodeEdits(bytes), name = app.players.byNet(by)?.name ?? '', known = [...flights.values()].map(index);
    for (let i = 0; i < cells.length; i += 4) {
      const key = keyOf(cells[i], cells[i + 1], cells[i + 2]);
      let mine = null, place = 0, k = 0;
      for (const f of flights.values()) { const at = known[k++].get(key); if (at !== undefined) { mine = f; place = at; break; } }       // the first of my writes on its way is the one that covers theirs
      if (!mine) theirs.set(key, name);
      else if (mine.step) (mine.heal ??= new Map()).set(place, { cell: cells[i + 3], name });
      else { mine.entry.cells[place + 3] = cells[i + 3]; cover(mine.entry, key, name, cells[i + 3]); }
    }
    if (theirs.size > REMEMBER) { let spare = theirs.size - REMEMBER; for (const key of theirs.keys()) { if (spare-- <= 0) break; theirs.delete(key); } }
  });

  app.net.on('edit.reject', ({ op, reason }) => {
    const f = flights.get(op);
    if (!f) return;
    if (f.step) f.refused = BUSY.test(reason ?? '') ? 'later' : 'never';
    else {
      const cells = [];
      for (let i = f.start, end = f.start + f.count * 5; i < end; i += 5) cells.push(f.entry.cells[i], f.entry.cells[i + 1], f.entry.cells[i + 2], f.entry.cells[i + 4]);
      strike(f);
      struck.add(f.entry);
      core.editor.refused?.(f.entry, cells, BUSY.test(reason ?? ''));
    }
    land(op);
    if (!f.step && !alive(f.entry)) { const { entry } = f; undos = undos.filter(s => s.entry !== entry); redos = redos.filter(s => s.entry !== entry); news(); }
  });

  /** The server did not take these cells: they never happened. A later write of the same action on the same cell began from what was really there. */
  function strike({ entry, start, count }) {
    const { cells } = entry, end = start + count * 5, gone = end < cells.length ? new Map() : null;
    for (let i = start; i < end; i += 5) { gone?.set(keyOf(cells[i], cells[i + 1], cells[i + 2]), i); }
    if (gone) for (let i = end; i < cells.length; i += 5) {
      const key = keyOf(cells[i], cells[i + 1], cells[i + 2]), old = gone.get(key);
      if (old === undefined) continue;
      if (cells[i + 3] === cells[old + 4]) cells[i + 3] = cells[old + 3];
      gone.delete(key);
    }
    for (let i = start; i < end; i += 5) cells[i + 4] = cells[i + 3];
  }
  function alive(entry) {
    if (entry.things.length || core.editor?.busy) return true;
    for (let i = 0; i < entry.cells.length; i += 5) if (entry.cells[i + 3] !== entry.cells[i + 4]) return true;
    return false;
  }

  // ── the blocks of one step ────────────────────────────────────────────
  /** Waits until everything an action does has been done and answered. */
  async function settle(step) {
    const { entry } = step, t0 = performance.now(), here = trip;
    let done;
    do { done = entry.done; await done; } while (entry.done !== done);
    while (here === trip && performance.now() - t0 < ANSWER_MS && [...flights.values()].some(f => f.entry === entry)) await wait(8);
    if (here !== trip) return false;
    step.sum ??= condense(entry.cells);
    step.things ??= entry.things.map(what => ({ what, out: false, dead: false }));
    return true;
  }

  const widen = (box, x, y, z) => {
    box.min[0] = Math.min(box.min[0], x); box.min[1] = Math.min(box.min[1], y); box.min[2] = Math.min(box.min[2], z);
    box.max[0] = Math.max(box.max[0], x); box.max[1] = Math.max(box.max[1], y); box.max[2] = Math.max(box.max[2], z);
  };

  /** Waits for the answers to everything that is on its way for a step. Returns false when the world is gone. */
  async function answered(step) {
    const here = trip, t0 = performance.now();
    while (here === trip && performance.now() - t0 < ANSWER_MS && [...flights.values()].some(f => f.step === step)) await wait(8);
    return here === trip;
  }

  /** Turns the cells of a step over, last written first when taking back. Returns false when the world is gone. */
  async function swing(step, back, told) {
    const { sum } = step, { at, from, to, out } = sum, here = trip, solid = app.voxels.info.solid;
    let i = 0, late = false;
    while (i < sum.n) {
      // Something carried stands in one place only. Before the next slice may take it away there, the last one must have arrived in the other.
      if (step.entry.careful && i) { if (!(await answered(step))) return false; if (told.again || told.shut) break; }
      const cells = [], rows = [], bodies = bodiesNow(app), { world } = app.voxels, until = Math.min(sum.n, i + LOOK);
      for (; i < until && rows.length < SLICE; i++) {
        const r = back ? sum.n - 1 - i : i;
        if (out[r] !== (back ? 0 : 1)) continue;
        const x = at[r * 3], y = at[r * 3 + 1], z = at[r * 3 + 2], is = world.get(x, y, z), should = back ? to[r] : from[r], next = back ? from[r] : to[r];
        if (is === next) { out[r] = back ? 1 : 0; continue; }
        const friend = theirs.size ? theirs.get(keyOf(x, y, z)) : undefined;
        if (is !== should || friend !== undefined) { told.stay++; if (friend) told.names.add(friend); continue; }
        const body = next ? bodyIn(x, y, z, next, bodies, solid) : null;
        if (body) { told.room ??= body; continue; }
        cells.push(x, y, z, next); rows.push(r);
        widen(told.box, x, y, z);
      }
      if (!rows.length) continue;
      const pause = pace.blocks().wait(rows.length);
      if (pause > 400 && !late) { late = true; say(`That is a lot at once. The rest follows within ${words(Math.ceil(pace.blocks().until(rows.length + sum.n - i) / 1000), 'second', 'seconds')}.`); }
      if (pause) { await wait(pause); if (here !== trip) return false; }
      for (const r of rows) out[r] = back ? 1 : 0;
      show(told.box);
      send(step, cells, rows, back, told);
      if (i < sum.n) { await wait(PACE); if (here !== trip) return false; }
    }
    return answered(step);
  }

  function send(step, cells, rows, back, told) {
    const { sum } = step, flight = { step, rows, map: null, heal: null, refused: null };
    flight.landed = () => {
      if (flight.refused) {
        const { careful } = step.entry, later = flight.refused === 'later';
        for (const r of rows) sum.out[r] = !later && !careful ? 2 : back ? 0 : 1;
        if (later) told.again = true; else if (careful) told.shut = true;
        return;
      }
      if (!flight.heal) return;
      // A friend was quicker by a blink, and my undo has painted over it. Theirs comes back.
      const cure = [];
      for (const [i, { cell, name }] of flight.heal) {
        const r = rows[i], x = sum.at[r * 3], y = sum.at[r * 3 + 1], z = sum.at[r * 3 + 2];
        if (cell === cells[i * 4 + 3] || app.voxels.get(x, y, z) !== cells[i * 4 + 3]) continue;
        cure.push(x, y, z, cell);
        sum.out[r] = back ? 0 : 1;
        told.stay++;
        if (name) told.names.add(name);
      }
      if (!cure.length) return;
      app.voxels.edit(cure);
      for (const [i, { name }] of flight.heal) { const r = rows[i] * 3; theirs.set(keyOf(sum.at[r], sum.at[r + 1], sum.at[r + 2]), name); }
    };
    launch(app.voxels.edit(cells), flight);
  }

  /** What I had built over is there again, and it belongs to whoever put it there: the next step back must not take it for mine. */
  function giveBack(step) {
    const map = covered.get(step.entry), { world } = app.voxels, [sx, , sz] = world.size;
    if (map) for (const [key, { name, cell }] of map) if (world.get(key % sx, Math.floor(key / (sx * sz)), Math.floor(key / sx) % sz) === cell) theirs.set(key, name);
  }

  // ── the things of one step ────────────────────────────────────────────
  async function ask(kind, fn, told) {
    const here = trip;
    try { return await pace.ask(kind, fn, () => here === trip); } catch (err) { told.error ??= err.message; return null; }
  }

  const near = (a, b) => Math.abs(a - b) < 1e-4;
  const equal = (a, b) => (typeof a === 'number' && typeof b === 'number' ? near(a, b) : JSON.stringify(a) === JSON.stringify(b));
  /** A second after a thing has moved, the server notes anew where the ends of its wires stand (`at`). They are the same wires. */
  const ends = (key, v) => (key === 'at' ? undefined : v);
  const same = (q, a, b) => equal(a, b) || (q === 'wires' && JSON.stringify(a, ends) === JSON.stringify(b, ends));
  /** Does a thing still look the way this patch left it? */
  const holds = (live, patch) => Object.entries(patch).every(([k, v]) => (k === 'data' ? Object.entries(v ?? {}).every(([q, w]) => same(q, live.data?.[q], w)) : equal(live[k], v)));
  /** The same patch with the names that things have now: the lamp at the end of a wire may have been away in between. */
  const fresh = patch => JSON.parse(JSON.stringify(patch, (_, v) => (typeof v === 'string' ? now(v) : v)));
  const spot = ({ x, y, z, yaw, scale }) => ({ x, y, z, yaw, scale });

  // A thing that is refused stays what it was: too far away, a full world or a right that is gone for a while are no reason to give it up for good.
  async function putBack(t, told) {
    const { id, ...p } = t.what.prop, mine = { error: null }, prop = await ask('place', () => app.props.place(p), mine);
    if (!prop) {
      const def = app.reg?.props.get(p.type);
      if (mine.error === GONE) { t.dead = true; if (def?.hidden) mine.error = `The ${def.title.toLowerCase()} cannot be brought back any more.`; }
      told.error ??= mine.error;
      return;
    }
    if (now(id) !== prop.id) alias.set(now(id), prop.id);
    t.out = !t.out;
    widen(told.box, Math.floor(p.x), Math.floor(p.y), Math.floor(p.z));
  }
  async function change(t, back, told) {
    const before = fresh(t.what.before), after = fresh(t.what.after), id = now(t.what.id), live = app.props.get(id);
    if (!live) { told.gone++; t.dead = true; return; }
    if (!holds({ ...live, data: fresh(live.data ?? {}) }, back ? after : before)) { told.things++; return; }      // the server takes a second to find the lamp under its new name
    if (await ask('update', () => app.props.update(id, back ? before : after), told)) { t.out = back; widen(told.box, Math.floor(live.x), Math.floor(live.y), Math.floor(live.z)); }
  }
  async function takeAway(group, told) {
    const ids = [];
    for (const t of group) {
      const id = now(t.what.prop.id), live = app.props.get(id);
      if (live && !holds(live, spot(t.what.prop))) { told.things++; t.stays = true; continue; }
      if (live) t.what.prop = { ...t.what.prop, data: structuredClone(live.data ?? {}) };      // its name, its wires, what a friend has written on it: all of it comes back with it
      if (live) { ids.push(id); widen(told.box, Math.floor(live.x), Math.floor(live.y), Math.floor(live.z)); } else told.gone++;            // a friend was quicker: say so, for nothing else will be seen
    }
    const ok = !ids.length || await ask('remove', () => app.props.remove(ids).then(() => true), told);
    for (const t of group) { if (t.stays) t.stays = false; else if (ok) t.out = !t.out; }
  }

  /** The things in the order in which they were touched, or against it. Neighbours of one kind go together. */
  async function swingThings(step, back, told) {
    if (missing.size) await returned(step);
    const here = trip, todo = step.things.filter(t => !t.dead && t.out !== back), kind = t => (t.what.do === 'update' ? 'change' : (t.what.do === 'place') === back ? 'away' : 'put');
    if (back) todo.reverse();
    for (let i = 0; i < todo.length && here === trip;) {
      const now_ = kind(todo[i]), group = [], ids = new Set();
      while (i < todo.length && kind(todo[i]) === now_ && group.length < (now_ === 'away' ? LIMITS.propsPerWorld : TOGETHER)) {
        const id = todo[i].what.id ?? todo[i].what.prop.id;
        if (ids.has(id)) break;                                            // the same thing twice: one after the other
        ids.add(id); group.push(todo[i++]);
      }
      if (now_ === 'away') await takeAway(group, told); else await Promise.all(group.map(t => (now_ === 'put' ? putBack(t, told) : change(t, back, told))));
    }
  }

  // ── steps of other modules ────────────────────────────────────────────
  // A whole game is neither cells nor things of mine: the server put it down, and only its module knows the way back. Such an entry carries
  // own: { kind, data }. The data is plain, so that the step outlives F5 like every other one.
  const kinds = new Map();                // kind -> { back(data), forth(data) }: promises. false: there is no way any more, and that has been said
  async function swingOwn(step, back) {
    const { kind, data } = step.entry.own, here = trip;
    let done = false, error = null;
    try { done = await kinds.get(kind)?.[back ? 'back' : 'forth'](data) !== false; } catch (err) { error = err.message; }
    if (here !== trip || done) return;
    undos = undos.filter(s => s !== step);
    redos = redos.filter(s => s !== step);
    if (error) { (back ? undos : redos).push(step); say(error, 'warn'); }       // refused for now: it stays the next one in line
    news();
  }

  // ── one press of the key ──────────────────────────────────────────────
  async function run({ step, back, rest = false }) {
    if (step.entry.own) { await swingOwn(step, back); return; }
    const here = trip, told = { stay: 0, names: new Set(), room: null, things: 0, gone: 0, error: null, again: false, shut: false, box: { min: [Infinity, Infinity, Infinity], max: [-Infinity, -Infinity, -Infinity] } };
    const slow = setTimeout(() => { if (here === trip) say('One moment, the last step is still being finished.'); }, 900), ready = await settle(step);
    clearTimeout(slow);
    if (!ready) return;
    for (let tries = 0; tries < 6; tries++) {                              // refused for its speed only: a pause, and what is missing once more
      told.again = false;
      told.stay = 0;
      if (!(await swing(step, back, told))) return;
      if (!told.again || told.shut) break;
      await wait(2000 * (tries + 1));
      if (here !== trip) return;
    }
    if (told.shut) {                                                       // its things stay with its blocks, and the same key tries once more
      step.owes = back;
      step.stuck = rest;
      news();
      say(`"${step.entry.label}" stays as it is: its ${back ? 'old' : 'new'} place cannot be filled now. Nothing is lost, and the same key ${step.stuck && (back ? undos : redos).length ? 'goes on without it' : 'tries again'}.`, 'warn');
      return;
    }
    if (back) giveBack(step);
    await swingThings(step, back, told);
    if (here !== trip) return;
    // Somebody stood in the way of a part of it. That part is still owed: the same key brings the rest, the other one takes back what came.
    // When the second try brought nothing either, the key goes on to the next step: a friend who has gone for tea must not hold up the history.
    step.owes = told.room ? back : null;
    step.stuck = rest && told.box.min[0] > told.box.max[0];
    if (step.owes !== null || rest) news();
    report(step, back, told);
  }

  function report(step, back, told) {
    const names = list([...told.names]), done = told.box.min[0] <= told.box.max[0];
    if (told.stay) say(`${words(told.stay, 'block stays as it is', 'blocks stay as they are')}: ${names ? `${names} worked there after you` : 'something changed there after you'}.`);
    else if (told.things) say(`${words(told.things, 'thing stays', 'things stay')}: somebody moved ${told.things === 1 ? 'it' : 'them'} after you.`);
    else if (told.room && step.stuck && (back ? undos : redos).length) say(`${told.room.me ? 'You are' : `${told.room.name} is`} still standing there. The same key goes on without the rest now.`);
    else if (told.room) say(told.room.me ? `Left room for you. Step aside and press ${stepSign(app, back)} again for the rest.` : `Left room for ${told.room.name}. The same key brings the rest.`);
    else if (told.gone && !done) say(told.gone === 1 ? 'That thing is no longer there.' : 'Those things are no longer there.');
    if (told.error) say(told.error, 'warn');
    if (!done || told.stay) return;
    const p = app.player, { min, max } = told.box, away = Math.hypot(Math.max(min[0] - p.x, 0, p.x - max[0]), Math.max(min[1] - p.y, 0, p.y - max[1]), Math.max(min[2] - p.z, 0, p.z - max[2]));
    if (away > FAR) say(`${back ? 'Took back' : 'Brought back'}: ${step.entry.label}, ${Math.round(away)} metres from here.`);
  }

  async function work() {
    if (running) return;
    running = true;
    while (jobs.length) { const job = jobs.shift(), here = trip; job.step.owes = null; current = job; try { await run(job); } catch (err) { app.log.error('A step could not be taken back', err); if (here === trip) say('That step could not be taken back.', 'warn'); } }
    current = null;
    running = false;
  }

  /** The step on top of the other stack, when a part of it is still owed in this direction. */
  const owed = back => { const step = (back ? redos : undos).at(-1); return step && step.owes === back ? step : null; };

  function turn(back) {
    const stack = back ? undos : redos, rest = owed(back);
    if (rest && !(rest.stuck && stack.length)) {
      if (core.refuse()) return;
      if (back) sounds.undo(); else sounds.redo();
      jobs.push({ step: rest, back, rest: true });
      work();
      return;
    }
    if (!stack.length) {
      sounds.none();
      if (performance.now() - hintAt > HINT_MS) { hintAt = performance.now(); say(back ? 'There is nothing left to take back.' : 'There is nothing to bring back.'); }
      return;
    }
    if (core.refuse()) return;
    const step = stack.pop();
    if (back && core.editor.stop?.(step.entry)) say(`"${step.entry.label}" stops here, and what was done of it is taken back.`);
    (back ? redos : undos).push(step);
    if (back) sounds.undo(); else sounds.redo();
    jobs.push({ step, back });
    news();
    work();
  }

  /** For a moment, a pale frame around what has just changed: the eye finds it even at the edge of the picture. */
  function show(box) {
    if (box.min[0] > box.max[0]) return;
    core.frames.set('company:step', box, { color: TONE.paper, width: 0.8 });
    showUntil = performance.now() + SHOW_MS;
  }

  function trim() {
    if (undos.length > LIMIT.steps) undos.splice(0, undos.length - LIMIT.steps);
    let held = 0;
    for (let i = undos.length - 1; i >= 0; i--) { held += undos[i].entry.cells.length / 5; if (held > KEEP && i < undos.length - 1) { undos.splice(0, i + 1); break; } }
  }
  function clear() {
    undos = []; redos = []; jobs = [];
    theirs.clear();
    news();
  }
  bus.on('world:leave', () => {
    trip++;
    flights.clear();
    core.frames.set('company:step', null);
    showUntil = 0;
    // The line broke and the world may come back: what was done there can still be taken back then. A step that was on its way is owed.
    if (core.line?.broken) {
      for (const id of touched()) { const live = app.props.get(id); if (live) missing.set(id, copyOf(live)); }
      held = app.store.get('world')?.id ?? null;
      for (const { step, back } of jobs) step.owes = back;
      if (current) current.step.owes = current.back;
      jobs = [];
      return;
    }
    const open = [current, ...jobs].filter(Boolean)[0];
    if (open) say(`You left before "${open.step.entry.label}" was ${open.back ? 'taken back' : 'brought back'}. The rest of it stays as it is.`, 'warn');
    held = null;
    alias.clear();
    missing.clear();
    clear();
  });
  // The page closes: F5, or a tab that is gone for good. The last steps are kept for the next one, see remember.js.
  let before = globalThis.window ? leftBehind() : null;
  const whose = () => ({ me: app.store.get('me')?.id, world: app.store.get('world')?.id });
  globalThis.window?.addEventListener('pagehide', () => { if (app.store.get('world')) leave({ ...whose(), undos, redos }, fresh); });
  bus.on('world:enter', ({ world }) => {
    if (held !== null && held !== world.id) { alias.clear(); missing.clear(); clear(); }
    held = null;
    const was = before && unpack(before, { ...whose(), world: world.id });
    before = null;
    if (was && !undos.length && !redos.length) { undos = was.undos; redos = was.redos; news(); }
    for (const id of [...missing.keys()]) if (app.props.get(id)) missing.delete(id);             // the server still has it
  });

  return {
    history: {
      /** Is something of this entry still on its way to the server? */
      flying: entry => [...flights.values()].some(f => f.entry === entry),
      push(entry) {
        if (struck.has(entry) && !alive(entry)) return;                       // nothing of it stands, so there is nothing to take back
        undos.push({ entry, n: ++seq, sum: null, things: null });
        redos = [];
        trim();
        news();
      },
      /** For other modules: ways('logic.kit', { back, forth }) -> { push(label, data), drop(fits) }. drop: these were taken back somewhere else. */
      ways(kind, way) {
        kinds.set(kind, way);
        const others = fits => s => s.entry.own?.kind !== kind || !fits(s.entry.own.data);
        return {
          push(label, data) { undos.push({ entry: { id: 0, label, at: Date.now(), cells: [], things: [], ops: [], done: Promise.resolve(), own: { kind, data } }, n: ++seq, sum: null, things: null }); redos = []; trim(); news(); },
          drop(fits) { undos = undos.filter(others(fits)); redos = redos.filter(others(fits)); news(); },
        };
      },
      undo: () => turn(true),
      redo: () => turn(false),
      clear,
      get undos() { return undos.length || (owed(true) ? 1 : 0); },
      get redos() { return redos.length || (owed(false) ? 1 : 0); },
      /** Resolves when every step that was asked for has been carried out. */
      async quiet() { while (running || jobs.length) await wait(5); },
    },
    frame() { if (showUntil && performance.now() > showUntil) { showUntil = 0; core.frames.set('company:step', null); } },
  };
}
