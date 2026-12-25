// What moves in the six worlds of the house and has to be the same for everybody: the flowers of Desire Lines, which come up where
// people really walked and are never taken away, and the thin air of the Light Library.
import { makeCell, SHAPE } from '../../../shared/cells.js';
import { FLAGS } from '../../../shared/constants.js';
import { LINES, linesFeet, linesGrow, libraryZones } from '../shared/props-stage.js';

const KEY = 'worlds.stage.lines';
const LOOK_MS = 100;                 // how often feet are looked at
const PER_LOOK = 8;                  // cells that may change per look: 80 a second, however many people run around
const RISE_MS = 450;                 // the ground answers a moment after the foot has left
const SAVE_MS = 20000;
const FULL = 255;
const N = LINES.size;

/** Cells beside a used one, and which share of them turns green too: most next to it, few further out. Always the same cells, so nothing flickers. */
const EDGE = [[1, 0, 0.72], [-1, 0, 0.72], [0, 1, 0.72], [0, -1, 0.72], [1, 1, 0.4], [-1, 1, 0.4], [1, -1, 0.4], [-1, -1, 0.4], [2, 0, 0.22], [-2, 0, 0.22], [0, 2, 0.22], [0, -2, 0.22]];
const FRESH = 0.6;                   // how much of that comes with the very first step
const scatter = i => { const v = Math.imul(i ^ (i >>> 7), 2654435761) >>> 0; return ((v ^ (v >>> 15)) >>> 0) / 4294967296; };

/** Which stage a number of steps looks like, 0 to 4. */
const stageOf = steps => { let s = 0; while (s < LINES.steps.length && steps >= LINES.steps[s]) s++; return s; };

function createLines(k) {
  const grounds = LINES.ground.map(name => k.reg.blocks.get(`core:${name}`).num), rooms = new Set();
  // The line that is there before anybody walks: worn in the middle, ragged at the edge, like one of ours.
  const first = new Map();
  for (const [x, z] of LINES.walked) {
    first.set(x + z * N, LINES.steps[2]);
    for (const [dx, dz, share] of EDGE.slice(0, 8)) { const j = x + dx + (z + dz) * N; if (!first.has(j) && scatter(j) < share && linesGrow(x + dx, z + dz)) first.set(j, LINES.steps[scatter(j + N) < 0.4 ? 1 : 0]); }
  }
  let steps = load(), dirty = false;

  function load() {
    const text = k.store.get('global', KEY), kept = text ? Buffer.from(text, 'base64') : null, all = kept?.length === N * N ? new Uint8Array(kept) : new Uint8Array(N * N);
    for (const [i, n] of first) all[i] = Math.max(all[i], n);
    return all;
  }
  function save() {
    if (!dirty) return;
    dirty = false;
    k.store.set('global', KEY, Buffer.from(steps).toString('base64'));
  }

  /** The block that shows a cell of the grid, in the form room.edit takes. */
  function show(i, out) {
    const x = i % N, z = Math.floor(i / N), feet = linesFeet(x, z), full = Math.floor(feet), num = grounds[stageOf(steps[i])];
    if (feet > full) out.push(x, full, z, makeCell(num, SHAPE.SLAB)); else out.push(x, full - 1, z, makeCell(num));
  }

  /** One more step on a cell. Tells every room when the cell looks different from now on. foot: somebody really stepped there. */
  function tread(i, now, foot = false) {
    const before = steps[i];
    if (before >= FULL) return;
    steps[i] = before + 1;
    dirty = true;
    if (stageOf(before) === stageOf(before + 1)) return;
    for (const r of rooms) r.due.set(i, now + RISE_MS);
    const first = foot && before === 0;
    if (steps[i] < LINES.steps[2] && !first) return;
    const x = i % N, z = Math.floor(i / N);                            // a path gets a ragged edge from the first walk on, and a wide one when people use it
    for (const [dx, dz, share] of EDGE) {
      const j = i + dx + dz * N;
      if (scatter(j) < (first ? share * FRESH : share) && linesGrow(x + dx, z + dz) && steps[j] < (first ? 1 : LINES.steps[1])) tread(j, now + 300);
    }
  }

  function look(r) {
    const now = k.now();
    for (const p of r.room.players.values()) {
      if (!(p.flags & FLAGS.GROUND) || p.mode === 'seat') { r.on.delete(p.id); continue; }
      const x = Math.floor(p.x), z = Math.floor(p.z), i = x + z * N;
      if (r.on.get(p.id) === i || !linesGrow(x, z)) continue;
      const first = !r.on.has(p.id);
      r.on.set(p.id, i);
      if (!first && Math.abs(p.y - linesFeet(x, z)) < 0.7) tread(i, now, true);   // standing up or arriving is no step yet
    }
    if (!r.due.size) return;
    const cells = [];
    for (const [i, at] of r.due) {
      if (at > now) continue;
      r.due.delete(i);
      show(i, cells);
      if (cells.length >= PER_LOOK * 4) break;
    }
    if (cells.length) r.room.edit(cells, { save: false });
  }

  function open(room) {
    const r = { room, on: new Map(), due: new Map() }, cells = [];
    for (let i = 0; i < steps.length; i++) if (stageOf(steps[i])) show(i, cells);
    for (let at = 0; at < cells.length; at += 4000) room.edit(cells.slice(at, at + 4000), { save: false });
    rooms.add(r);
    room.every(LOOK_MS, () => look(r));
  }
  function close(room) {
    for (const r of rooms) if (r.room === room) rooms.delete(r);
    save();
  }

  k.every(SAVE_MS, save);
  k.bus.on('server:stop', save);
  return { open, close, forget: (room, id) => { for (const r of rooms) if (r.room === room) r.on.delete(id); }, grown: () => steps.reduce((n, v, i) => n + (v > (first.get(i) ?? 0) ? 1 : 0), 0) };
}

export function createStage(k, w) {
  let lines = null;
  const linesOf = () => lines ??= createLines(k);
  k.bus.on('server:ready', linesOf);

  const OPEN = {
    'desire-lines': room => linesOf().open(room),
    'light-library': room => { for (const [id, box, how] of libraryZones()) room.colliders.zone(id, box, how); },
  };
  k.bus.on('room:open', ({ room }) => { if (room.world.system) OPEN[room.world.slug]?.(room); });
  k.bus.on('room:close', ({ room }) => { if (room.world.system && room.world.slug === 'desire-lines') linesOf().close(room); });
  k.bus.on('room:leave', ({ room, player }) => { if (room.world.slug === 'desire-lines') linesOf().forget(room, player.id); });

  const ACTS = { lines: () => ({ grown: linesOf().grown() }) };       // how many square metres people have made green so far
  w.on('stage', { rate: [30, 5] }, (ctx, { act }) => (Object.hasOwn(ACTS, act) ? ACTS[act]() : k.fail('Nothing on this stage answers to that.')));
}
