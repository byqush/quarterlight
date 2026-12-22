// Decides what to build next and hands it to the workers: chunks near and in view first, edits before everything else.
// It owns the chunk meshes in the scene. A chunk is never in two workers at once, and light never goes back in time.
import * as THREE from 'three';
import { CHUNK } from '../../shared/constants.js';
import { REACH } from './voxels-light.js';

const MESH = 1, LIGHT = 2, URGENT = 4;
const QUIET = 60, PATIENCE = 300;          // ms: wait until no neighbour of a chunk has arrived for this long, but not longer than that
const MARGIN = 40;                         // metres beyond the view distance that are kept ready
const MAX_BOXES = 6;                       // an edit that needs more light boxes than this is relit chunk by chunk
const MAX_GROUP = 14;                      // jobs of one edit that appear together
const BUDGET = { ms: 3, bytes: 1.5e6 };    // uploads per frame
const SORT_RANGE = 56, SORT_STEP = 1.5;    // metres: translucent chunks this near are sorted again after the eye moved this far

/** The workers, each with its own queue of answers to wait for. */
export function createPool(count, report) {
  const waiting = new Map(), workers = [];
  let next = 1;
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
  return {
    count,
    all(msg) { for (const { worker } of workers) worker.postMessage(msg); },
    ask(i, msg, done) { const id = next++; waiting.set(id, done); workers[i].busy++; workers[i].worker.postMessage({ ...msg, id }); },
    busy: i => workers[i].busy,
    /** The worker with the least to do, or -1 when all have `limit` jobs. */
    idle(limit) { let best = -1, least = limit; for (let i = 0; i < count; i++) if (workers[i].busy < least) { least = workers[i].busy; best = i; } return best; },
  };
}

export function createBuilder({ pool, renderer, scene, looks, volume, view, report }) {
  const materials = { solid: looks.material(), clear: looks.material({ clear: true }) };
  const root = new THREE.Group();
  root.name = 'voxels';
  scene.add(root);
  let world = null, flags, inWork, touched, since, lightSeq, chunks, groups, seq = 1, epoch = 0;
  let ready = [], settles = [], sortAt = 0;
  const eye = new THREE.Vector3(), ahead = new THREE.Vector3(), focus = new THREE.Vector3();
  const totals = { jobs: 0, meshMs: 0, lightMs: 0, quads: 0, worstMesh: 0, worstLight: 0 };

  // Compiling the block shader takes about a second. Starting now, in the background, keeps that out of the first walk past a window.
  {
    const warm = new THREE.Scene(), dot = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Uint16Array(12), 4));
    warm.add(new THREE.Mesh(dot, materials.solid), new THREE.Mesh(dot, materials.clear));
    renderer.compileAsync(warm, new THREE.Camera()).catch(report);
  }

  // ── geometry ──────────────────────────────────────────────────────────
  let index = null;
  /** One index for all opaque chunks: 0 1 2, 0 2 3, and so on. It only ever grows, older chunks keep the one they have. */
  function sharedIndex(quads) {
    if (index && index.count >= quads * 6) return index;
    const n = Math.max(8192, 1 << Math.ceil(Math.log2(quads))), a = new Uint32Array(n * 6);
    for (let q = 0, i = 0, v = 0; q < n; q++, v += 4) { a[i++] = v; a[i++] = v + 1; a[i++] = v + 2; a[i++] = v; a[i++] = v + 2; a[i++] = v + 3; }
    return index = new THREE.BufferAttribute(a, 1);
  }
  function free() { this.array = null; }

  function makeMesh(part, clear, cx, cy, cz) {
    const g = new THREE.BufferGeometry(), pos = new THREE.BufferAttribute(part.pos, 4), dat = new THREE.BufferAttribute(part.dat, 4);
    pos.onUpload(free); dat.onUpload(free);                             // the graphics card has them, the page does not need a second copy
    g.setAttribute('position', pos);
    g.setAttribute('aData', dat);
    const [x0, y0, z0] = part.min, [x1, y1, z1] = part.max;
    g.boundingBox = new THREE.Box3(new THREE.Vector3(x0, y0, z0), new THREE.Vector3(x1, y1, z1));
    g.boundingSphere = g.boundingBox.getBoundingSphere(new THREE.Sphere());
    g.setIndex(clear ? new THREE.BufferAttribute(new Uint32Array(part.quads * 6), 1) : sharedIndex(part.quads));
    g.setDrawRange(0, part.quads * 6);
    const mesh = new THREE.Mesh(g, clear ? materials.clear : materials.solid);
    mesh.name = `chunk ${cx} ${cy} ${cz}${clear ? ' clear' : ''}`;
    mesh.matrixAutoUpdate = false;
    mesh.castShadow = !clear;
    mesh.receiveShadow = true;
    mesh.position.set(cx * CHUNK, cy * CHUNK, cz * CHUNK);
    mesh.scale.setScalar(1 / 16);
    mesh.updateMatrix();
    mesh.userData.quads = part.quads;
    if (clear) prepareSort(mesh, part);
    return mesh;
  }

  function drop(mesh) {
    if (!mesh) return;
    root.remove(mesh);
    totals.quads -= mesh.userData.quads;
    if (mesh.material === materials.solid) mesh.geometry.setIndex(null);      // the shared index lives on
    mesh.geometry.dispose();
  }

  // Panes behind panes need the right order. Quads are sorted by the distance of their middle, near chunks only, one chunk per frame.
  function prepareSort(mesh, part) {
    const { quads, pos } = part, mid = new Float32Array(quads * 3);
    for (let q = 0; q < quads; q++) for (let a = 0; a < 3; a++) mid[q * 3 + a] = (pos[q * 16 + a] + pos[q * 16 + 8 + a]) / 32 + mesh.position.getComponent(a);
    mesh.userData.sort = { mid, keys: new Float64Array(quads), at: new THREE.Vector3(Infinity, 0, 0) };
    sortQuads(mesh);
  }
  function sortQuads(mesh) {
    const { mid, keys, at } = mesh.userData.sort, out = mesh.geometry.index, a = out.array, n = keys.length;
    for (let q = 0; q < n; q++) {
      const d = Math.min(Math.hypot(mid[q * 3] - eye.x, mid[q * 3 + 1] - eye.y, mid[q * 3 + 2] - eye.z), 1000);
      keys[q] = Math.round((1000 - d) * 256) * 262144 + q;
    }
    keys.sort();
    for (let k = 0, i = 0; k < n; k++) { const v = (keys[k] % 262144) * 4; a[i++] = v; a[i++] = v + 1; a[i++] = v + 2; a[i++] = v; a[i++] = v + 2; a[i++] = v + 3; }
    out.needsUpdate = true;
    at.copy(eye);
  }

  // ── what has to be done ───────────────────────────────────────────────
  function mark(cx, cy, cz, what) {
    if (!world.hasChunk(cx, cy, cz)) return;
    const i = world.chunkIndex(cx, cy, cz);
    if (what & MESH && !world.data[i] && !chunks[i] && !inWork[i]) what &= ~MESH;      // air has no mesh, before or after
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
   * Everything a small change touches appears in the same frame.
   */
  function changed(spots) {
    const region = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity], group = { left: 0, run: [] }, meshes = new Set();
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
      const touch = (a, b, c) => { if (world.hasChunk(a, b, c)) { mark(a, b, c, MESH | URGENT); meshes.add(world.chunkIndex(a, b, c)); } };
      touch(cx, cy, cz);
      if (lx === 0) touch(cx - 1, cy, cz); else if (lx === 31) touch(cx + 1, cy, cz);
      if (ly === 0) touch(cx, cy - 1, cz); else if (ly === 31) touch(cx, cy + 1, cz);
      if (lz === 0) touch(cx, cy, cz - 1); else if (lz === 31) touch(cx, cy, cz + 1);
    }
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

  // Light boxes all go to the first worker, one after another, so a newer one can never be overtaken by an older one.
  function relight(box, group) {
    const mine = epoch;
    eachChunk(box, (a, b, c) => { lightSeq[world.chunkIndex(a, b, c)] = seq; });
    group.left++;
    pool.ask(0, { t: 'relight', box }, res => {
      if (mine !== epoch) return;
      if (res) { count(res); finish(group, () => volume.putBox(box, res.light), true); } else finish(group, null, true);
    });
  }

  /** One job of a group is done; when it was the last, everything goes on screen together. first: light goes before meshes. */
  function finish(group, run, first) {
    if (run) { if (first) group.run.unshift(run); else group.run.push(run); }
    if (--group.left === 0) ready.unshift({ bytes: 0, now: true, run() { for (const fn of group.run) fn(); } });
  }

  // ── choosing and applying ─────────────────────────────────────────────
  const reachOf = () => view() + MARGIN;
  function distance(i) {
    const [cx, , cz] = world.chunkCoords(i);
    return Math.hypot(Math.max(Math.abs(cx * CHUNK + 16 - focus.x) - 16, 0), Math.max(Math.abs(cz * CHUNK + 16 - focus.z) - 16, 0));
  }

  /** The most important chunk that waits. Without `calm` only those of an edit count. */
  function pick(now, calm) {
    const far = reachOf(), [sx, , sz] = world.chunks;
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
      if (score > 48 && dx * ahead.x + dy * ahead.y + dz * ahead.z < score * 0.35) score += 160;   // behind the viewer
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
        if (f & LIGHT) { if (lightSeq[i] >= asked) mark(cx, cy, cz, LIGHT); else volume.putChunk(i, res.light); }
        if (f & MESH) show(i, cx, cy, cz, res.mesh);
      });
      const bytes = res ? (res.mesh?.solid?.pos.byteLength ?? 0) * 1.5 + (res.light ? 131072 : 0) : 0, done = () => { inWork[i] = 0; };
      if (res) count(res);
      if (waiting) { for (let g = 0; g < waiting.length; g++) finish(waiting[g], g === 0 ? () => { apply?.(); done(); } : null, false); } else ready.push({ bytes, now: urgent, run() { apply?.(); done(); } });
      pump();
    });
  }

  function show(i, cx, cy, cz, parts) {
    const old = chunks[i];
    if (old) { drop(old.solid); drop(old.clear); }
    chunks[i] = null;
    if (!parts.solid && !parts.clear) return;
    const rec = chunks[i] = { solid: null, clear: null };
    for (const kind of ['solid', 'clear']) if (parts[kind]) {
      const mesh = rec[kind] = makeMesh(parts[kind], kind === 'clear', cx, cy, cz);
      totals.quads += parts[kind].quads;
      root.add(mesh);
    }
  }

  function count({ meshMs, lightMs }) {
    totals.jobs++; totals.meshMs += meshMs; totals.lightMs += lightMs;
    totals.worstMesh = Math.max(totals.worstMesh, meshMs); totals.worstLight = Math.max(totals.worstLight, lightMs);
  }

  // ── every frame ───────────────────────────────────────────────────────
  function frame(camera) {
    if (!world) return;
    camera.getWorldPosition(eye); camera.getWorldDirection(ahead);
    if (settles.length) focus.copy(settles[0].at); else focus.copy(eye);
    const t0 = performance.now();
    let bytes = 0, n = 0;
    while (ready.length) {
      if (!ready[0].now && n > 0 && (performance.now() - t0 > BUDGET.ms || bytes > BUDGET.bytes)) break;
      const item = ready.shift();
      bytes += item.bytes; n++;
      try { item.run(); } catch (err) { report(err); }
    }
    pump();
    hideFar();
    sortOne();
    if (settles.length && looks.painted) checkSettled();
  }

  function hideFar() {
    const far = view();
    for (const mesh of root.children) {
      const dx = Math.max(Math.abs(mesh.position.x + 16 - eye.x) - 16, 0), dz = Math.max(Math.abs(mesh.position.z + 16 - eye.z) - 16, 0);
      mesh.visible = dx * dx + dz * dz < far * far;
    }
  }

  function sortOne() {
    const list = root.children, n = list.length;
    for (let k = 0; k < n; k++) {
      const mesh = list[sortAt++ % n], s = mesh.userData.sort;
      if (!s || !mesh.visible || s.at.distanceToSquared(eye) < SORT_STEP ** 2) continue;
      const { x, y, z } = mesh.position;
      if (Math.hypot(x + 16 - eye.x, y + 16 - eye.y, z + 16 - eye.z) > SORT_RANGE + 16) continue;
      sortQuads(mesh);
      return;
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
    enter(next) {
      world = next;
      const n = world.count;
      flags = new Uint8Array(n); inWork = new Uint8Array(n); touched = new Float64Array(n); since = new Float64Array(n); lightSeq = new Float64Array(n);
      chunks = new Array(n).fill(null); groups = new Map(); ready = [];
    },
    leave() {
      epoch++;
      for (const rec of chunks ?? []) if (rec) { drop(rec.solid); drop(rec.clear); }
      chunks = null; world = null; ready = [];
      for (const s of settles) s.resolve();
      settles = [];
    },
    settled: (x, y, z, r) => new Promise(resolve => { if (world) settles.push({ at: new THREE.Vector3(x, y, z), r: Math.min(r, view()), resolve }); else resolve(); }),
    /** Builds every mesh again after the graphics context was lost. The old ones died with it, so there is nothing to dispose. */
    rebuild() {
      if (!world) return;
      root.clear();
      chunks.fill(null);
      totals.quads = 0;
      for (let i = 0; i < flags.length; i++) { const [cx, cy, cz] = world.chunkCoords(i); mark(cx, cy, cz, MESH); }
    },
    pending() { let n = ready.length; if (world) for (let i = 0; i < flags.length; i++) if (flags[i] || inWork[i]) n++; return n; },
  };
}
