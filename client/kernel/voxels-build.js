// Decides what to build next and hands it to the workers: chunks near and in view first, edits before everything else.
// What the workers send back goes into the pages of voxels-pages.js. A chunk is never in two workers at once, and light never goes back in time.
import * as THREE from 'three';
import { CHUNK } from '../../shared/constants.js';
import { cellIndex } from '../../shared/voxel.js';
import { REACH } from './voxels-light.js';
import { PLANTS_SEEN } from './voxels-material.js';
import { PADDED, meshChunk, padChunk } from './voxels-mesh.js';
import { PageMesh, createPages, createPanes } from './voxels-pages.js';

const MESH = 1, LIGHT = 2, URGENT = 4;
const QUIET = 60, PATIENCE = 300;          // ms: wait until no neighbour of a chunk has arrived for this long, but not longer than that
const MARGIN = 40;                         // metres beyond the view distance that are kept ready
const MAX_BOXES = 6;                       // an edit that needs more light boxes than this is relit chunk by chunk
const MAX_GROUP = 14;                      // jobs of one edit that appear together
const AT_ONCE = { chunks: 4, spots: 64, ms: 3 };     // an edit up to this size is meshed here on the page and stands there with the next picture
// What may be sent to the graphics card per frame: while people walk about, and while the picture is still covered.
const BUDGET = { ms: 3, bytes: 2.5e6 }, COVERED = { ms: 6, bytes: 9e6 };

/** The workers, each with its own queue of answers to wait for. */
export function createPool(count, report) {
  const waiting = new Map(), workers = [];
  let next = 1, held = [];
  for (let i = 0; i < count; i++) {
    const rec = { busy: 0, worker: new Worker(new URL('./voxels-worker.js', import.meta.url), { type: 'module', name: `voxels-${i}` }) };
    const answer = ({ data }) => {
      if (data.error) report(new Error(data.error));
      const job = waiting.get(data.id);
      if (!job) return;
      waiting.delete(data.id);
      rec.busy--;
      job(data.error ? null : data);
    };
    rec.worker.onmessage = answer;
    rec.worker.onerror = ev => report(new Error(`world worker: ${ev.message || 'could not be loaded'}`));
    workers.push(rec);
  }
  /** Chunks travel to the workers in parcels: a message costs more than what is in it. Everything else that is sent takes them along, so the order stays. */
  function flush() {
    if (!held.length) return;
    const list = held;
    held = [];
    for (const { worker } of workers) worker.postMessage({ t: 'chunks', list });
  }
  return {
    count, flush,
    chunk(c) { held.push(c); },
    all(msg) { flush(); for (const { worker } of workers) worker.postMessage(msg); },
    ask(i, msg, done) { flush(); const id = next++; waiting.set(id, done); workers[i].busy++; workers[i].worker.postMessage({ ...msg, id }); },
    busy: i => workers[i].busy,
    /** The worker with the least to do, or -1 when all have `limit` jobs. */
    idle(limit) { let best = -1, least = limit; for (let i = 0; i < count; i++) if (workers[i].busy < least) { least = workers[i].busy; best = i; } return best; },
  };
}

export function createBuilder({ pool, renderer, scene, looks, volume, view, report }) {
  const materials = { solid: looks.material(), clear: looks.material({ clear: true }), plants: looks.material({ plants: true }) };
  // Most worlds have no plants. Their shader is made in the background when the first one comes, and until then they wait.
  const plants = {
    material: materials.plants, ready: false, asked: false, reach: () => PLANTS_SEEN[0] + PLANTS_SEEN[1] * looks.detail.value,
    wanted() {
      if (plants.asked) return;
      plants.asked = true;
      warm(materials.plants).finally(() => { plants.ready = true; blocks.showPlants(); });
    },
  };
  function warm(...list) {
    const stage = new THREE.Scene(), dot = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Uint16Array(12), 4));
    for (const material of list) stage.add(new PageMesh(dot, material));
    return renderer.compileAsync(stage, new THREE.Camera()).catch(report);
  }
  const root = new THREE.Group();
  root.name = 'voxels';
  scene.add(root);
  const blocks = createPages({ parent: root, material: materials.solid, name: 'blocks', castShadow: true, plants }), panes = createPanes({ parent: root, material: materials.clear, name: 'panes' });
  let world = null, flags, inWork, known, touched, since, lightSeq, lightDone, meshSeq, table = null, spent = 0, drawn, near, groups, seq = 1, epoch = 0;
  let ready = [], answered = [], settles = [];       // answered: edits whose last job is done. They go before everything else, in the order in which they were finished
  const eye = new THREE.Vector3(), ahead = new THREE.Vector3(), focus = new THREE.Vector3();
  const padded = new Uint16Array(PADDED), glimpse = [0, 0, 0, 0], one = { rgb: new Uint16Array(1), sd: new Uint8Array(2) };
  const totals = { jobs: 0, meshMs: 0, lightMs: 0, worstMesh: 0, worstLight: 0 };

  // Compiling the block shader takes about a second. Starting now, in the background, keeps that out of the first walk past a window.
  warm(materials.solid, materials.clear);

  // ── what has to be done ───────────────────────────────────────────────
  function mark(cx, cy, cz, what) {
    if (!world.hasChunk(cx, cy, cz)) return;
    const i = world.chunkIndex(cx, cy, cz);
    if (what & MESH && !world.data[i] && !drawn[i] && !inWork[i]) { what &= ~MESH; known[i] = 1; }      // air has no mesh, before or after
    if (!what) return;
    if (!flags[i]) since[i] = performance.now();
    flags[i] |= what;
  }

  /** A chunk came from the server. */
  function arrived(cx, cy, cz, skyChanged) {
    const now = performance.now();
    for (let y = -1; y <= 1; y++) for (let z = -1; z <= 1; z++) for (let x = -1; x <= 1; x++) {
      mark(cx + x, cy + y, cz + z, LIGHT | (Math.abs(x) + Math.abs(y) + Math.abs(z) <= 1 ? MESH : 0));
      if (world.hasChunk(cx + x, cy + y, cz + z)) touched[world.chunkIndex(cx + x, cy + y, cz + z)] = now;
    }
    if (skyChanged) for (let y = cy - 2; y >= 0; y--) for (let z = -1; z <= 1; z++) for (let x = -1; x <= 1; x++) mark(cx + x, y, cz + z, LIGHT);
  }

  /** The boxes of at most 32 cells that cover a region, or null when there would be too many. */
  function split(r) {
    const [sx, sy, sz] = world.size, x0 = Math.max(0, r[0]), y0 = Math.max(0, r[1]), z0 = Math.max(0, r[2]), x1 = Math.min(sx, r[3]), y1 = Math.min(sy, r[4]), z1 = Math.min(sz, r[5]);
    if (Math.ceil((x1 - x0) / CHUNK) * Math.ceil((y1 - y0) / CHUNK) * Math.ceil((z1 - z0) / CHUNK) > MAX_BOXES) return null;
    const out = [];
    for (let y = y0; y < y1; y += CHUNK) for (let z = z0; z < z1; z += CHUNK) for (let x = x0; x < x1; x += CHUNK) out.push([x, y, z, Math.min(x1, x + CHUNK), Math.min(y1, y + CHUNK), Math.min(z1, z + CHUNK)]);
    return out;
  }
  const eachChunk = (r, fn) => {
    const lo = v => Math.max(0, v >> 5);
    for (let y = lo(r[1]); y <= Math.min(world.chunks[1] - 1, (r[4] - 1) >> 5); y++) for (let z = lo(r[2]); z <= Math.min(world.chunks[2] - 1, (r[5] - 1) >> 5); z++) {
      for (let x = lo(r[0]); x <= Math.min(world.chunks[0] - 1, (r[3] - 1) >> 5); x++) fn(x, y, z);
    }
  };

  /**
   * Something changed. spots: flat [x, y, z, lowest height whose light changed (or -1 for no change of light), reach, mesh 0|1, ...].
   * A small change stands there with the next picture, its light follows as soon as a worker has it. Everything a larger one touches appears in the same frame.
   * wave: lamps that were just lit, handed on to volume.putBox, or null.
   */
  function changed(spots, wave = null) {
    const region = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity], group = { left: 0, run: [], wave }, meshes = new Set();
    let relit = false;
    for (let i = 0; i < spots.length; i += 6) {
      const x = spots[i], y = spots[i + 1], z = spots[i + 2], low = spots[i + 3], reach = Math.min(spots[i + 4], REACH) - 1;
      if (low >= 0) {
        relit = true;
        region[0] = Math.min(region[0], x - reach); region[1] = Math.min(region[1], low - reach); region[2] = Math.min(region[2], z - reach);
        region[3] = Math.max(region[3], x + reach + 1); region[4] = Math.max(region[4], y + reach + 1); region[5] = Math.max(region[5], z + reach + 1);
      }
      if (!spots[i + 5]) continue;
      const cx = x >> 5, cy = y >> 5, cz = z >> 5, lx = x & 31, ly = y & 31, lz = z & 31;
      const touch = (a, b, c) => { if (world.hasChunk(a, b, c)) meshes.add(world.chunkIndex(a, b, c)); };
      touch(cx, cy, cz);
      if (lx === 0) touch(cx - 1, cy, cz); else if (lx === 31) touch(cx + 1, cy, cz);
      if (ly === 0) touch(cx, cy - 1, cz); else if (ly === 31) touch(cx, cy + 1, cz);
      if (lz === 0) touch(cx, cy, cz - 1); else if (lz === 31) touch(cx, cy, cz + 1);
    }
    if (atOnce(spots, meshes)) meshes.clear();
    for (const i of meshes) mark(...world.chunkCoords(i), MESH | URGENT);
    const boxes = relit ? split(region) : [];
    if (boxes === null) {
      for (let i = 0; i < spots.length; i += 6) {
        if (spots[i + 3] < 0) continue;
        const x = spots[i], y = spots[i + 1], z = spots[i + 2], reach = Math.min(spots[i + 4], REACH) - 1;
        eachChunk([x - reach, spots[i + 3] - reach, z - reach, x + reach + 1, y + reach + 1, z + reach + 1], (a, b, c) => { mark(a, b, c, LIGHT | URGENT); lightSeq[world.chunkIndex(a, b, c)] = seq; });
      }
    } else for (const box of boxes) relight(box, group);
    seq++;
    if (boxes !== null && meshes.size + boxes.length <= MAX_GROUP) for (const i of meshes) {
      if (!(flags[i] & MESH)) continue;
      group.left++;
      const list = groups.get(i);
      if (list) list.push(group); else groups.set(i, [group]);
    }
    pump();
  }

  /** Meshes the chunks of a small edit right here: a third of a millisecond each, where the way to a worker and back costs two pictures. */
  function atOnce(spots, meshes) {
    if (table === null || meshes.size === 0 || meshes.size > AT_ONCE.chunks || spots.length > AT_ONCE.spots * 6 || spent > AT_ONCE.ms) return false;
    for (const i of meshes) if (known[i] === 0 || near[i % near.length] === 0) return false;
    const t0 = performance.now();
    for (const i of meshes) {
      const [cx, cy, cz] = world.chunkCoords(i);
      meshSeq[i] = seq;                                                    // what a worker still has in hand is older than this
      show(i, cx, cy, cz, padChunk(world, cx, cy, cz, padded) ? meshChunk(padded, table) : { solid: null, clear: null });
    }
    for (let k = 0; k < spots.length; k += 6) if (spots[k + 5] && spots[k + 3] >= 0) dab(spots[k], spots[k + 1], spots[k + 2]);
    spent += performance.now() - t0;
    return true;
  }

  /** Light of a single changed cell until the real one comes: a wall is dark inside, and a hole is about as bright as the air beside it. */
  function dab(x, y, z) {
    const i = world.chunkIndex(x >> 5, y >> 5, z >> 5), { rgb, sd } = one;
    if (world.opaque(x, y, z)) { rgb[0] = 0; sd[0] = 255; sd[1] = 0; } else {
      if (!volume.sd[i] || volume.sd[i][cellIndex(x, y, z) * 2] === 0) return;
      let r = 0, g = 0, b = 0, sky = 0;
      for (let d = 0; d < 6; d++) {
        const s = d & 1 ? 1 : -1, a = d >> 1;
        volume.sample(x + 0.5 + (a === 0 ? s : 0), y + 0.5 + (a === 1 ? s : 0), z + 0.5 + (a === 2 ? s : 0), glimpse);
        r = Math.max(r, glimpse[0]); g = Math.max(g, glimpse[1]); b = Math.max(b, glimpse[2]); sky = Math.max(sky, glimpse[3]);
      }
      rgb[0] = Math.round(r * 29) << 11 | Math.round(g * 59) << 5 | Math.round(b * 29);
      sd[0] = 0; sd[1] = 255 - Math.round(sky * 255);
    }
    volume.putBox([x, y, z, x + 1, y + 1, z + 1], one, null);
  }

  // Light boxes all go to the first worker, one after another, so a newer one can never be overtaken by an older one.
  function relight(box, group) {
    const mine = epoch, asked = seq;
    eachChunk(box, (a, b, c) => { lightSeq[world.chunkIndex(a, b, c)] = seq; });
    group.left++;
    pool.ask(0, { t: 'relight', box }, res => {
      if (mine !== epoch) return;
      if (res) { count(res); finish(group, () => putLight(box, res.light, group.wave, asked), true); } else finish(group, null, true);
      unseen();
    });
  }

  /** An edit that had to wait for a mesh can come after a newer one. Its light is out of date by then: the chunks are lit once more instead. */
  function putLight(box, light, wave, asked) {
    let late = false;
    eachChunk(box, (a, b, c) => { if (lightDone[world.chunkIndex(a, b, c)] > asked) late = true; });
    eachChunk(box, (a, b, c) => { if (late) mark(a, b, c, LIGHT | URGENT); else lightDone[world.chunkIndex(a, b, c)] = asked; });
    if (!late) volume.putBox(box, light, wave);
  }

  /** One job of a group is done; when it was the last, everything goes on screen together. first: light goes before meshes. */
  function finish(group, run, first) {
    if (run) { if (first) group.run.unshift(run); else group.run.push(run); }
    if (--group.left === 0) answered.push({ bytes: 0, run() { for (const fn of group.run) fn(); } });
  }

  // ── choosing and applying ─────────────────────────────────────────────
  const reachOf = () => view() + MARGIN;
  function distance(i) {
    const [cx, , cz] = world.chunkCoords(i);
    return Math.hypot(Math.max(Math.abs(cx * CHUNK + 16 - focus.x) - 16, 0), Math.max(Math.abs(cz * CHUNK + 16 - focus.z) - 16, 0));
  }

  /** The most important chunk that waits. Without `calm` only those of an edit count. */
  function pick(now, calm) {
    const far = reachOf(), [sx, , sz] = world.chunks, first = settles[0];          // first: the place somebody waits for to land there
    let best = -1, least = Infinity;
    for (let i = 0; i < flags.length; i++) {
      const f = flags[i];
      if (f === 0 || inWork[i]) continue;
      if (f & URGENT) return i;
      if (!calm) continue;
      if (now - touched[i] < QUIET && now - since[i] < PATIENCE) continue;
      const dx = (i % sx) * CHUNK + 16 - focus.x, dz = (Math.floor(i / sx) % sz) * CHUNK + 16 - focus.z, dy = Math.floor(i / (sx * sz)) * CHUNK + 16 - focus.y, flat = Math.hypot(dx, dz);
      if (flat > far + 23) continue;
      let score = Math.hypot(flat, dy * 0.7);
      if (first !== undefined && Math.abs(dx) < first.r + 16 && Math.abs(dy) < first.r + 16 && Math.abs(dz) < first.r + 16) score -= 1000;
      else if (score > 48 && dx * ahead.x + dy * ahead.y + dz * ahead.z < score * 0.35) score += 160;   // behind the viewer
      if (score < least) { least = score; best = i; }
    }
    return best;
  }

  function pump() {
    if (!world) return;
    const now = performance.now();
    for (;;) {
      const w = pool.idle(4);
      if (w < 0) return;
      const i = pick(now, pool.busy(w) < 2);              // two at a time keeps a worker busy and still leaves room for an edit
      if (i < 0) return;
      start(i, w);
    }
  }

  function start(i, w) {
    const [cx, cy, cz] = world.chunkCoords(i), f = flags[i], mine = epoch, asked = seq, waiting = groups.get(i) ?? null, urgent = (f & URGENT) !== 0;
    flags[i] = 0;
    inWork[i] = 1;
    groups.delete(i);
    seq++;
    pool.ask(w, { t: 'build', cx, cy, cz, mesh: (f & MESH) !== 0, light: (f & LIGHT) !== 0 }, res => {
      if (mine !== epoch) return;
      const apply = res && (() => {
        if (f & LIGHT) { if (lightSeq[i] >= asked) mark(cx, cy, cz, LIGHT); else { lightDone[i] = asked; volume.putChunk(i, res.light); } }
        if (f & MESH && meshSeq[i] < asked) show(i, cx, cy, cz, res.mesh);
      });
      const bytes = res ? (res.mesh?.solid?.pos.byteLength ?? 0) * 1.5 + (res.light ? 131072 : 0) : 0, done = () => { inWork[i] = 0; };
      if (res) count(res);
      if (waiting) { for (let g = 0; g < waiting.length; g++) finish(waiting[g], g === 0 ? () => { apply?.(); done(); } : null, false); } else ready.push({ bytes, now: urgent, run() { apply?.(); done(); } });
      unseen();
      pump();
    });
  }

  /** Puts what the workers have sent into the world, as much as one picture can take. all: everything. */
  function apply(all = false) {
    const t0 = performance.now(), budget = settles.length ? COVERED : BUDGET;
    let bytes = 0, n = 0;
    while (answered.length || ready.length) {
      if (!all && !answered.length && !ready[0].now && n > 0 && (performance.now() - t0 > budget.ms || bytes > budget.bytes)) break;
      const item = answered.shift() ?? ready.shift();
      bytes += item.bytes; n++;
      try { item.run(); } catch (err) { report(err); }
    }
  }

  /** A hidden page draws no pictures, and what waited for the next one would pile up for hours while others build. */
  function unseen() { if (globalThis.document?.hidden) { apply(true); pump(); } }

  function show(i, cx, cy, cz, { solid, clear }) {
    const x = cx * CHUNK, y = cy * CHUNK, z = cz * CHUNK, on = near[cx + cz * world.chunks[0]] === 1;
    known[i] = 1;
    drawn[i] = solid || clear ? 1 : 0;
    if (solid) { blocks.put(i, solid, x, y, z); blocks.show(i, on); } else blocks.drop(i);
    if (clear) { panes.put(i, clear, x, y, z); panes.show(i, on); } else panes.drop(i);
  }

  function count({ meshMs, lightMs }) {
    totals.jobs++; totals.meshMs += meshMs; totals.lightMs += lightMs;
    totals.worstMesh = Math.max(totals.worstMesh, meshMs); totals.worstLight = Math.max(totals.worstLight, lightMs);
  }

  // ── every frame ───────────────────────────────────────────────────────
  function frame(camera) {
    if (!world) return;
    pool.flush();
    spent = 0;
    camera.getWorldPosition(eye); camera.getWorldDirection(ahead);
    if (settles.length) focus.copy(settles[0].at); else focus.copy(eye);
    apply();
    pump();
    hideFar();
    panes.frame(camera);
    if (settles.length && looks.painted) checkSettled();
  }

  /** Columns of chunks beyond the view distance are not drawn. Most frames change none. */
  function hideFar() {
    const [sx, sy, sz] = world.chunks, far = view();
    for (let cz = 0, c = 0; cz < sz; cz++) for (let cx = 0; cx < sx; cx++, c++) {
      const dx = Math.max(Math.abs(cx * CHUNK + 16 - eye.x) - 16, 0), dz = Math.max(Math.abs(cz * CHUNK + 16 - eye.z) - 16, 0), on = dx * dx + dz * dz < far * far ? 1 : 0;
      if (near[c] === on) continue;
      near[c] = on;
      for (let cy = 0; cy < sy; cy++) { const i = c + cy * sx * sz; if (drawn[i]) { blocks.show(i, on === 1); panes.show(i, on === 1); } }
    }
  }

  function checkSettled() {
    const far = reachOf();
    settles = settles.filter(s => {
      const x0 = s.at.x - s.r, x1 = s.at.x + s.r, y0 = s.at.y - s.r, y1 = s.at.y + s.r, z0 = s.at.z - s.r, z1 = s.at.z + s.r;
      for (let i = 0; i < flags.length; i++) {
        if (!flags[i] && !inWork[i]) continue;
        const [cx, cy, cz] = world.chunkCoords(i);
        if (cx * 32 <= x1 && cx * 32 + 32 >= x0 && cy * 32 <= y1 && cy * 32 + 32 >= y0 && cz * 32 <= z1 && cz * 32 + 32 >= z0 && distance(i) < far) return true;
      }
      s.resolve();
      return false;
    });
  }

  return {
    arrived, changed, frame, totals,
    /** meshTable of the blocks, for the chunks that are meshed on the page. */
    setTable(next) { table = next; },
    enter(next) {
      world = next;
      const n = world.count;
      flags = new Uint8Array(n); inWork = new Uint8Array(n); known = new Uint8Array(n); touched = new Float64Array(n); since = new Float64Array(n); lightSeq = new Float64Array(n); lightDone = new Float64Array(n); meshSeq = new Float64Array(n);
      drawn = new Uint8Array(n); near = new Uint8Array(next.chunks[0] * next.chunks[2]); groups = new Map(); ready = []; answered = [];
    },
    leave() {
      epoch++;
      blocks.clear(); panes.clear();
      world = null; ready = []; answered = [];
      for (const s of settles) s.resolve();
      settles = [];
    },
    /** Does chunk i stand there in full detail right now? The far view leaves these out. */
    fine: i => known[i] === 1 && near[i % near.length] === 1,
    settled: (x, y, z, r) => new Promise(resolve => { if (world) settles.push({ at: new THREE.Vector3(x, y, z), r: Math.min(r, view()), resolve }); else resolve(); }),
    /** After the graphics context was lost. The pages keep their content and three.js sends it again by itself. */
    rebuild() {},
    sizes: () => ({ blocks: blocks.totals(), panes: panes.totals() }),
    pending() { let n = ready.length + answered.length; if (world) for (let i = 0; i < flags.length; i++) if (flags[i] || inWork[i]) n++; return n; },
  };
}
