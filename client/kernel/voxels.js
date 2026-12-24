// app.voxels: the world of blocks as the rest of the client sees it. Cells live here on the page, so walking, aiming and building never
// wait; meshes and light are worked out by a pool of workers that mirror the same cells.
//
//   voxels.js           this file: the API, edits with prediction and rollback, lamps
//   voxels-build.js     what is built next and when it is shown
//   voxels-pages.js     many meshes in few draw calls; voxels-far.js and voxels-lod.js the coarse world beyond the drawn chunks
//   voxels-worker.js    one worker; voxels-mesh.js, voxels-light.js, voxels-patterns.js do its work
//   voxels-volume.js    light as 3D textures and for the CPU; voxels-material.js the shader; voxels-preview.js ghosts and icons
import { LIMITS, ORDER } from '../../shared/constants.js';
import { decodeEdits, encodeEdits } from '../../shared/protocol.js';
import { VoxelWorld } from '../../shared/voxel.js';
import { SkyMap } from './voxels-light.js';
import { meshTable } from './voxels-mesh.js';
import { createBuilder, createPool } from './voxels-build.js';
import { createLooks } from './voxels-material.js';
import { createFar } from './voxels-far.js';
import { LightVolume } from './voxels-volume.js';
import { createGhosts, createIcons } from './voxels-preview.js';
import { LAYERS } from './voxels-patterns.js';

const HOME = 'overglass';          // the one place without a day. It keeps the light it was painted in: beyond its shadows everything lies in the last sun

export function createVoxels(app) {
  const { engine } = app, { renderer, scene } = engine;
  const report = err => app._report('kernel', err, 'voxels');
  const pool = createPool(Math.max(2, Math.min(5, (navigator.hardwareConcurrency || 4) - 3)), report);
  const looks = createLooks(renderer, engine.uniforms), volume = new LightVolume(renderer, looks.volume, engine._steady);
  const builder = createBuilder({ pool, renderer, scene, looks, volume, report, view: () => engine.quality.get('view') });
  const far = createFar({ pool, scene, looks, engine, builder, report });
  const ghosts = createGhosts({ scene, looks });
  engine._samples.push(...looks.twins());
  const listeners = new Set(), lamps = new Map();
  let frameMs = 0, info = null, plants = null, world = null, sky = null, drawIcon = null, ready = false;

  // Operation ids start anywhere, so those of two players practically never meet.
  let nextOp = Math.floor(Math.random() * 0xffffffff);
  const pending = new Map();         // cell key -> { op, truth, was }: cells that show my guess, what the server last said about them, and what stood there before this edit
  let byChunk = null;                // chunk index -> keys of pending in it, made when a whole chunk arrives over my guesses
  const operations = new Map();      // operation id -> { keys: Set of cell keys, frames still to be answered }
  let spots = [], outbox = [], lampbox = [], flares = [], planned = false;     // flares: lamps that were just lit, their light is seen spreading

  function paintAll() {
    looks.forget();
    LAYERS.forEach((_, i) => pool.ask(i % pool.count, { t: 'paint', layer: i }, res => { if (res) looks.setLayer(i, res.bytes); }));
  }
  paintAll();
  engine.canvas.addEventListener('webglcontextrestored', () => { paintAll(); volume.restore(); builder.rebuild(); far.rebuild(); });
  looks.detail.value = engine.quality.level;
  engine.quality.on(level => { looks.detail.value = level; });

  // ── changing cells ────────────────────────────────────────────────────
  /** Everything that changes within one task is worked out together, right after it. */
  function plan() {
    if (planned) return;
    planned = true;
    queueMicrotask(() => {
      planned = false;
      const cells = outbox, list = lampbox, at = spots, wave = flares.length && ready ? flares : null;
      outbox = []; lampbox = []; spots = []; flares = [];
      if (!world) return;
      if (cells.length) pool.all({ t: 'edits', cells });
      if (list.length) pool.all({ t: 'lamps', list });
      if (at.length) { builder.changed(at, wave); far.changed(at); }
    });
  }

  const shine = cell => { const n = (cell & 1023) * 3; return Math.max(info.light[n], info.light[n + 1], info.light[n + 2]); };
  const blocks = cell => info.opaque[cell & 1023] === 1 && (cell & 0x1c00) === 0;

  /** Puts one cell into the world and notes what has to be redrawn. Returns true when it was different. */
  function put(x, y, z, cell) {
    if (!world.inside(x, y, z)) return false;
    const old = world.set(x, y, z, cell);
    if (old === cell) return false;
    const wall = blocks(old) !== blocks(cell), glow = Math.max(shine(old), shine(cell)), other = (old & 1023) !== (cell & 1023);
    const low = wall ? sky.cell(x, y, z) : glow > 0 && other ? y : -1;
    outbox.push(x, y, z, cell);
    spots.push(x, y, z, low, wall ? 15 : glow, 1);
    if (shine(cell) > shine(old)) { const n = (cell & 1023) * 3; flares.push({ x, y, z, r: info.light[n], g: info.light[n + 1], b: info.light[n + 2] }); }
    return true;
  }

  function tell(cells, by, mine, opId) {
    if (!cells.length) return;
    const e = { cells, by, mine, opId };
    for (const fn of [...listeners]) { try { fn(e); } catch (err) { report(err); } }
    app.bus.emit('edit', e);
  }

  const keyOf = (x, y, z) => x + world.size[0] * (z + world.size[2] * y);

  function edit(cells) {
    if (!world || !cells.length) return 0;
    const opId = nextOp = (nextOp + 1) >>> 0 || 1, keys = new Set(), valid = [], stood = [], [sx, sy, sz] = world.size;
    byChunk = null;
    for (let i = 0; i + 3 < cells.length; i += 4) {
      const x = cells[i], y = cells[i + 1], z = cells[i + 2], cell = cells[i + 3];
      if (!Number.isInteger(x + y + z) || x < 0 || y < 0 || z < 0 || x >= sx || y >= sy || z >= sz) continue;
      const key = keyOf(x, y, z), before = pending.get(key), was = before?.op === opId ? before.was : world.get(x, y, z);
      if (before) operations.get(before.op)?.keys.delete(key);
      pending.set(key, { op: opId, truth: before ? before.truth : was, was });
      keys.add(key);
      put(x, y, z, cell);
      valid.push(x, y, z, cell);
      stood.push(was);
    }
    // Grass does not float: a plant goes with the ground it stands on.
    for (let i = 0, n = valid.length; i < n; i += 4) {
      const x = valid[i], y = valid[i + 1] + 1, z = valid[i + 2], over = world.get(x, y, z), key = keyOf(x, y, z);
      if (plants[over & 1023] === 0 || info.solid[world.get(x, y - 1, z) & 1023] === 1 || keys.has(key)) continue;
      const before = pending.get(key);
      if (before) operations.get(before.op)?.keys.delete(key);
      pending.set(key, { op: opId, truth: before ? before.truth : over, was: over });
      keys.add(key);
      put(x, y, z, 0);
      valid.push(x, y, z, 0);
      stood.push(over);
    }
    if (!valid.length) return 0;
    const step = LIMITS.editBatch * 4;
    operations.set(opId, { keys, frames: Math.ceil(valid.length / step) });
    for (let i = 0; i < valid.length; i += step) app.net.sendBinary(encodeEdits(opId, 0, valid.slice(i, i + step)), Uint16Array.from(stood.slice(i / 4, (i + step) / 4)));
    plan();
    tell(valid, app.players?.get?.(app.store.get('me')?.id)?.netId ?? 0, true, opId);
    return opId;
  }

  /** Takes back whatever is still only my guess in these cells. net.js counts what did not make it over a broken line. late: the server left them out because somebody had been quicker. */
  function restore(keys, opId, late = false) {
    const [sx, , sz] = world.size, back = [];
    byChunk = null;
    for (const key of keys) {
      const p = pending.get(key);
      if (!p || p.op !== opId) continue;
      pending.delete(key);
      const x = key % sx, z = Math.floor(key / sx) % sz, y = Math.floor(key / (sx * sz));
      if (put(x, y, z, p.truth)) back.push(x, y, z, p.truth);
    }
    plan();
    tell(back, 0, false, opId);
    if (back.length) app.net._missed?.(opId, back.length / 4, late);
  }

  // ── after a broken line ───────────────────────────────────────────────
  // net.js keeps the edits that were never answered, as frames [{ op, buf, was }]. Here they become guesses again.
  const each = (cells, fn) => {
    for (let i = 0; i < cells.length; i += 4) if (world.inside(cells[i], cells[i + 1], cells[i + 2])) fn(cells[i], cells[i + 1], cells[i + 2], cells[i + 3], keyOf(cells[i], cells[i + 1], cells[i + 2]), i / 4);
  };
  const operation = opId => { let op = operations.get(opId); if (!op) operations.set(opId, op = { keys: new Set(), frames: 0 }); op.frames++; return op; };
  function guess(key, opId, op, truth) {
    const before = pending.get(key);
    if (before) operations.get(before.op)?.keys.delete(key);
    pending.set(key, { op: opId, truth: before ? before.truth : truth, was: truth });
    op.keys.add(key);
  }

  /** The world was loaded anew: what still waits for an answer stands in it again. */
  function expect(list) {
    if (!world || !list.length) return;
    const shown = [];
    byChunk = null;
    for (const { op: opId, buf } of list) {
      const op = operation(opId);
      each(decodeEdits(buf).cells, (x, y, z, cell, key) => {
        guess(key, opId, op, world.get(x, y, z));
        if (put(x, y, z, cell)) shown.push(x, y, z, cell);
      });
    }
    plan();
    tell(shown, 0, false, 0);
  }

  /**
   * The server was cut off and may have lost what it had taken last. list: my latest answered edits, in their order. Gives back the part of them that has to be
   * asked for once more: cells that still stand as I left them. Where somebody else has built since, theirs is the last word.
   */
  function revive(list) {
    if (!world) return [];
    const last = new Map(), out = [], read = list.map(({ op, buf, was }) => ({ op, was, cells: decodeEdits(buf).cells })), newer = new Set(pending.keys());
    for (const { cells } of read) each(cells, (x, y, z, cell, key) => { last.set(key, cell); });
    byChunk = null;
    for (const { op: opId, was, cells } of read) {
      const mine = [], stood = [], op = operation(opId);
      each(cells, (x, y, z, cell, key, i) => {
        if ((pending.get(key)?.truth ?? world.get(x, y, z)) !== last.get(key)) return;
        mine.push(x, y, z, cell);
        stood.push(was[i]);
        if (!newer.has(key)) guess(key, opId, op, world.get(x, y, z));
      });
      if (mine.length) out.push({ op: opId, buf: encodeEdits(opId, 0, mine), was: Uint16Array.from(stood) });
      else if (--op.frames <= 0) operations.delete(opId);
    }
    return out;
  }

  /** My guesses inside one chunk, before it is exchanged as a whole: [pending, x, y, z, cell, ...]. */
  function guessesIn(cx, cy, cz) {
    const [sx, , sz] = world.size, place = key => [key % sx, Math.floor(key / (sx * sz)), Math.floor(key / sx) % sz], out = [];
    if (!byChunk) {
      byChunk = new Map();
      for (const key of pending.keys()) {
        const [x, y, z] = place(key), i = world.chunkIndex(x >> 5, y >> 5, z >> 5), list = byChunk.get(i);
        if (list) list.push(key); else byChunk.set(i, [key]);
      }
    }
    for (const key of byChunk.get(world.chunkIndex(cx, cy, cz)) ?? []) { const p = pending.get(key), at = place(key); if (p) out.push([p, ...at, world.get(...at)]); }
    return out;
  }

  function onServerEdits({ by, opId, cells }) {
    if (!world) return;
    const op = operations.get(opId), mine = op !== undefined && (app.players?.byNet?.(by)?.me ?? true), fresh = [];
    if (pending.size) byChunk = null;
    for (let i = 0; i < cells.length; i += 4) {
      const x = cells[i], y = cells[i + 1], z = cells[i + 2], cell = cells[i + 3];
      if (!world.inside(x, y, z)) continue;
      const key = keyOf(x, y, z), p = pending.get(key);
      if (p && !(mine && p.op === opId)) { p.truth = cell; continue; }         // a newer guess of mine stays on top until it is answered
      if (p) { pending.delete(key); op.keys.delete(key); }
      if (put(x, y, z, cell)) fresh.push(x, y, z, cell);
    }
    plan();
    if (mine && --op.frames <= 0) {
      operations.delete(opId);
      if (op.keys.size) restore(op.keys, opId, true);                                // cells the server left out were not accepted
    }
    tell(fresh, by, false, opId);
  }

  function reject(opId) {
    const op = operations.get(opId);
    if (!op || !world) return;
    operations.delete(opId);
    restore(op.keys, opId);
  }

  // ── lamps that are not blocks ─────────────────────────────────────────
  /** wave: its light is seen spreading. Left out, that happens for a prop with a lamp that has just been put down. */
  function emitter(id, at, rgb, { wave = !lamps.has(id) && !!app.props?.get?.(id) } = {}) {
    const old = lamps.get(id), level = v => Math.max(0, Math.min(15, Math.round(v)));
    const next = at && rgb && world ? { id, x: Math.floor(at[0]), y: Math.floor(at[1]), z: Math.floor(at[2]), r: level(rgb[0]), g: level(rgb[1]), b: level(rgb[2]) } : null;
    const lit = next !== null && Math.max(next.r, next.g, next.b) > 0;
    if (!old && !lit) return;
    if (old && lit && old.x === next.x && old.y === next.y && old.z === next.z && old.r === next.r && old.g === next.g && old.b === next.b) return;
    for (const l of [old, lit ? next : null]) if (l) spots.push(l.x, l.y, l.z, l.y, Math.max(l.r, l.g, l.b), 0);
    if (lit && wave) flares.push(next);
    if (lit) { lamps.set(id, next); lampbox.push(next); } else { lamps.delete(id); lampbox.push({ id }); }
    plan();
  }

  engine.onUpdate((dt, t) => {
    const t0 = performance.now();
    looks.steady.value = engine._steady() ? 1 : 0;
    builder.frame(engine.camera);
    frameMs += (performance.now() - t0 - frameMs) * 0.08;
    far.frame(engine.camera);
    volume.frame(performance.now());
    ghosts.frame(t);
    if (!world && !drawIcon && info && looks.painted) icon(1);              // the palette's pictures, while nobody is walking yet
  }, ORDER.CAMERA + 50);

  const icon = (num, shape = 0) => {
    if (!info) return '';
    drawIcon ??= createIcons({ renderer, looks, table: meshTable(info), defs: info.defs });
    return drawIcon(num, shape);
  };

  function leave() {
    if (!world) return;
    pool.all({ t: 'leave' });
    builder.leave();
    far.leave();
    volume.leave();
    ghosts.clear();
    lamps.clear(); pending.clear(); operations.clear();
    byChunk = null;
    spots = []; outbox = []; lampbox = []; flares = [];
    world = sky = null;
    ready = false;
  }

  return {
    get world() { return world; },
    get ready() { return ready; },
    get info() { return info; },
    get: (x, y, z) => (world ? world.get(x, y, z) : 0),
    /** Pass an array of four to reuse it. */
    light: (x, y, z, out = [0, 0, 0, 1]) => volume.sample(x, y, z, out),
    edit, emitter, icon,
    /** The light of the lamps as textures over the whole world, for shaders of modules: { uVolRgb, uVolSd, uVolSize }, one and the same object for good. */
    lightUniforms: looks.volume,
    onEdit(fn) { listeners.add(fn); return () => listeners.delete(fn); },
    ghost: (id, cells, opts) => ghosts.set(id, cells, opts),
    ghostMove: (id, dx, dy, dz) => ghosts.move(id, dx, dy, dz),

    _setInfo(blockInfo) {
      info = blockInfo;
      plants = Uint8Array.from(info.defs, def => (def?.form === 'plant' ? 1 : 0));
      looks.setBlocks(info.defs);
      const { solid, liquid, opaque, light } = info, table = meshTable(info);
      pool.all({ t: 'info', info: { solid, liquid, opaque, light }, table });
      builder.setTable(table);
      drawIcon = null;
    },
    _enter(next) {
      leave();
      world = new VoxelWorld(next.size, info);
      sky = new SkyMap(world);
      pool.all({ t: 'enter', chunks: world.chunks });
      looks.setDay(next.slug !== HOME);
      volume.enter(world);
      builder.enter(world);
      far.enter(world);
    },
    _chunk({ cx, cy, cz, version, pairs }) {
      if (!world?.hasChunk(cx, cy, cz)) return;
      const mine = pending.size ? guessesIn(cx, cy, cz) : null;
      world.setRuns(cx, cy, cz, pairs, version);
      pool.chunk({ cx, cy, cz, pairs });
      builder.arrived(cx, cy, cz, sky.chunk(cx, cy, cz));
      far.arrived(cx, cy, cz);
      if (!mine?.length) return;
      for (const [p, x, y, z, cell] of mine) { p.truth = world.get(x, y, z); put(x, y, z, cell); }       // what I have just built stays in sight
      plan();
    },
    _edits: onServerEdits,
    _reject: reject,
    _expect: expect,
    _revive: revive,
    _leave: leave,
    _settled: (x, y, z, radius) => builder.settled(x, y, z, radius).then(() => { ready = world !== null; }),
    /** Numbers for the performance panel and the benchmark. */
    _stats() {
      const { jobs, meshMs, lightMs, worstMesh, worstLight } = builder.totals, { blocks, panes } = builder.sizes();
      return { workers: pool.count, waiting: builder.pending(), frameMs, jobs, meshMs, lightMs, worstMesh, worstLight, triangles: (blocks.quads + panes.quads) * 2, blocks, panes, far: far.stats() };
    },
  };
}
