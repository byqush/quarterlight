// Many meshes of the world in very few draw calls. Quads of many chunks live side by side in large shared buffers ("pages"); every frame each
// page draws the pieces that can be seen with one multi-draw call, in the main picture and again in the shadow map.
//
//   const pages = createPages({ parent, material, name, castShadow, receiveShadow, plants });
//   pages.put(key, part, x, y, z)     part as voxels-mesh.js makes it, its corner in cells; replaces what the key held before
//   pages.show(key, on)               hides a piece without letting it go
//   pages.drop(key)
// plants: { material, reach() }: plants are cut out of their pictures, which would cost every wall its early depth test. So they get a material and a
// call of their own, in pages that hold any (wanted() says when the first ones come, ready: false keeps them back while the shader is made), and pieces beyond reach() metres are left out: there the plants have sunk into the ground.
//
//   const panes = createPanes({ parent, material, name });     the same for translucent pieces, one chunk each, which must be drawn from back to front
//   panes.frame(camera)               every frame before drawing: puts the pieces and, near the viewer, their quads in order
//
// Positions are stored for the whole world, in sixteenths of a metre: 512 m are 8192, which fits into 16 bits. So no piece needs a matrix.
// part.runs, eight counts of quads [shapes, +x, -x, +y, -y, +z, -z, plants], lets a page leave out the sides that look away from the viewer.
// The buffers keep their copy in the page's memory, 48 bytes per quad: three.js sends them again by itself after the graphics context was lost.
import * as THREE from 'three';

const PAGE = 1 << 16;                  // quads of one page: 3 MB on the graphics card
const GRAIN = 32;                      // places are handed out in steps of this many quads
const SLACK = 1.12;                    // room to grow, so that an edited chunk usually stays where it is
const RESORT = 12;                     // metres the eye moves before nearest-first is worked out again
const RUNS = 8, PLANTS = 7;
const BRIDGE = 48;                     // so many quads that look away are drawn along when that saves a range of its own
const TIDY = 0.25;                     // a page with this share of scattered free room is pushed together before a new one is made

const DEPTH_VERT = /* glsl */`
precision highp float;
in vec4 position;
uniform mat4 modelViewMatrix, projectionMatrix;
void main() { gl_Position = projectionMatrix * modelViewMatrix * vec4(position.xyz, 1.0); }`;
const DEPTH_FRAG = /* glsl */`
precision highp float;
out vec4 color;
void main() { color = vec4(1.0); }`;

/** Corner buffers for so many quads: four numbers of position and four of data per corner. */
function geometryOf(room, index) {
  const g = new THREE.BufferGeometry(), pos = new THREE.BufferAttribute(new Uint16Array(room * 16), 4), dat = new THREE.BufferAttribute(new Uint8Array(room * 16), 4);
  g.setAttribute('position', pos);
  g.setAttribute('aData', dat);
  g.setIndex(index);
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), Infinity);
  return { geometry: g, pos, dat };
}

let index = null;
/** One index for all pages: 0 1 2, 0 2 3, and so on. A larger one is made when a single piece needs it, older pages keep theirs. */
function sharedIndex(quads) {
  if (index && index.count >= quads * 6) return index;
  const a = new Uint32Array(quads * 6);
  for (let q = 0, i = 0; q < quads; q++, i += 6) twoTriangles(a, i, q * 4);
  return index = new THREE.BufferAttribute(a, 1);
}
function twoTriangles(a, i, v) { a[i] = v; a[i + 1] = v + 1; a[i + 2] = v + 2; a[i + 3] = v; a[i + 4] = v + 2; a[i + 5] = v + 3; }

/** Shares its buffers with many pieces. three.js draws an object that says isBatchedMesh with a list of ranges, which is all we need from it. */
export class PageMesh extends THREE.Mesh {
  constructor(geometry, material) {
    super(geometry, material);
    this.isBatchedMesh = true;
    this._multiDrawStarts = new Int32Array(256);
    this._multiDrawCounts = new Int32Array(256);
    this._multiDrawCount = 0;
    this._multiDrawInstances = null;
    this._matricesTexture = this._indirectTexture = this._colorsTexture = null;
    this.frustumCulled = false;
    this.matrixAutoUpdate = false;
  }
  /** Adds quads from..from+n; joins them to the last range when they follow it. */
  range(from, n) {
    const i = this._multiDrawCount, starts = this._multiDrawStarts, counts = this._multiDrawCounts;
    if (i > 0 && starts[i - 1] + counts[i - 1] * 4 === from * 24) { counts[i - 1] += n * 6; return; }
    if (i === starts.length) {
      this._multiDrawStarts = new Int32Array(i * 2); this._multiDrawStarts.set(starts);
      this._multiDrawCounts = new Int32Array(i * 2); this._multiDrawCounts.set(counts);
    }
    this._multiDrawStarts[i] = from * 24;                                  // bytes: six numbers of four bytes per quad
    this._multiDrawCounts[i] = n * 6;
    this._multiDrawCount = i + 1;
  }
}

// ── room ──────────────────────────────────────────────────────────────────
// free: list of [from, size] without two that touch, in rising order.
/** Hands out the smallest gap that is large enough, so large ones stay whole. Returns -1 when there is none. */
export function take(page, size) {
  let best = -1;
  for (let i = 0; i < page.free.length; i++) if (page.free[i][1] >= size && (best < 0 || page.free[i][1] < page.free[best][1])) best = i;
  if (best < 0) return -1;
  const f = page.free[best], from = f[0];
  f[0] += size; f[1] -= size;
  if (f[1] === 0) page.free.splice(best, 1);
  return from;
}
export function give(page, from, size) {
  const { free } = page;
  let i = 0;
  while (i < free.length && free[i][0] < from) i++;
  free.splice(i, 0, [from, size]);
  if (i + 1 < free.length && from + size === free[i + 1][0]) { free[i][1] += free[i + 1][1]; free.splice(i + 1, 1); }
  if (i > 0 && free[i - 1][0] + free[i - 1][1] === free[i][0]) { free[i - 1][1] += free[i][1]; free.splice(i, 1); }
}
const freeIn = page => page.free.reduce((n, f) => n + f[1], 0);
const roomFor = quads => Math.ceil(quads * SLACK / GRAIN) * GRAIN;
/** May a piece that changed stay where it is? Not when it would leave more than half of a large place empty. */
const fits = (old, quads) => quads <= old.size && (old.size <= GRAIN * 4 || quads * 3 > old.size);

/** Writes the corners of a part into its place and has just these sent to the graphics card. */
function write({ pos, dat }, from, part, x, y, z) {
  const to = pos.array, at = from * 16, n = part.quads * 16, src = part.pos, ox = x * 16, oy = y * 16, oz = z * 16;
  for (let i = 0; i < n; i += 4) { to[at + i] = src[i] + ox; to[at + i + 1] = src[i + 1] + oy; to[at + i + 2] = src[i + 2] + oz; to[at + i + 3] = src[i + 3]; }
  dat.array.set(n === part.dat.length ? part.dat : part.dat.subarray(0, n), at);
  for (const a of [pos, dat]) { a.addUpdateRange(at, n); a.needsUpdate = true; }
}
function setBox(p, { min, max }, x, y, z) {
  p.x0 = x + min[0] / 16; p.y0 = y + min[1] / 16; p.z0 = z + min[2] / 16; p.x1 = x + max[0] / 16; p.y1 = y + max[1] / 16; p.z1 = z + max[2] / 16;
}

// ── what is seen ──────────────────────────────────────────────────────────
const planes = new Float64Array(24), matrix = new THREE.Matrix4();
/** Six planes of a camera as [nx, ny, nz, d], pointing inwards. Not normalised: only the sign counts. */
function readPlanes(camera) {
  const e = matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).elements;
  for (let i = 0; i < 6; i++) {
    const row = i >> 1, sign = i & 1 ? -1 : 1;
    for (let k = 0; k < 4; k++) planes[i * 4 + k] = e[k * 4 + 3] + sign * e[k * 4 + row];
  }
}
/** pad: metres that the box is taken larger on every side. */
function outside(p, pad) {
  for (let i = 0; i < 24; i += 4) {
    const a = planes[i], b = planes[i + 1], c = planes[i + 2];
    if (a * (a > 0 ? p.x1 + pad : p.x0 - pad) + b * (b > 0 ? p.y1 + pad : p.y0 - pad) + c * (c > 0 ? p.z1 + pad : p.z0 - pad) + planes[i + 3] < 0) return true;
  }
  return false;
}

/** The material gives the pages its look; pages for the shadow map get a small shader of their own. */
export function createPages({ parent, material, name = 'pages', castShadow = false, receiveShadow = true, renderOrder = 0, page: pageSize = PAGE, plants = null }) {
  const pages = [], pieces = new Map();
  const depth = castShadow ? new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: DEPTH_VERT, fragmentShader: DEPTH_FRAG }) : null;
  let quadsKept = 0, bridge = BRIDGE, asked = false;

  function addPage(room) {
    const { geometry, pos, dat } = geometryOf(room, sharedIndex(room));
    const mesh = new PageMesh(geometry, material), page = { mesh, leaf: null, leaves: 0, drawnLeaves: 0, pos, dat, room, free: [[0, room]], list: [], drawn: 0, ranges: 0, sorted: new THREE.Vector3(Infinity, 0, 0) };
    mesh.name = `${name} ${pages.length}`;
    mesh.scale.setScalar(1 / 16);
    mesh.updateMatrix();
    mesh.castShadow = castShadow; mesh.receiveShadow = receiveShadow; mesh.renderOrder = renderOrder;
    if (depth) mesh.customDepthMaterial = depth;
    mesh.onBeforeRender = (renderer, scene, camera) => { ask(renderer); choose(page, camera, false, false); };
    mesh.onBeforeShadow = (renderer, object, camera, light, geometry, used) => { ask(renderer); choose(page, light, true, used.side === THREE.BackSide); };
    parent.add(mesh);
    pages.push(page);
    return page;
  }
  /** The second mesh of a page draws the plants out of the same buffers. */
  function addLeaf(page) {
    const leaf = page.leaf = new PageMesh(page.mesh.geometry, plants.material);
    leaf.name = `${page.mesh.name} plants`;
    leaf.scale.setScalar(1 / 16);
    leaf.updateMatrix();
    leaf.receiveShadow = receiveShadow; leaf.renderOrder = renderOrder;
    leaf.onBeforeRender = (renderer, scene, camera) => choosePlants(page, camera);
    parent.add(leaf);
  }
  function countLeaves(page, more) {
    page.leaves += more;
    if (page.leaves > 0 && !page.leaf) { addLeaf(page); plants.wanted?.(); }
    if (page.leaf) page.leaf.visible = page.leaves > 0 && plants.ready !== false;
  }
  function removePage(page) {
    parent.remove(page.mesh);
    if (page.leaf) parent.remove(page.leaf);
    page.mesh.geometry.setIndex(null);                                     // the shared index lives on
    page.mesh.geometry.dispose();
    pages.splice(pages.indexOf(page), 1);
  }
  /** A browser without multi-draw makes one call per range: there whole pieces are drawn, as many calls as there are chunks. */
  function ask(renderer) { if (!asked) { asked = true; if (!renderer.extensions.has('WEBGL_multi_draw')) bridge = Infinity; } }

  /** Nearest first, so that the depth test saves the most work. */
  function sort(page, x, y, z) {
    page.sorted.set(x, y, z);
    for (const p of page.list) p.far = ((p.x0 + p.x1) / 2 - x) ** 2 + ((p.y0 + p.y1) / 2 - y) ** 2 + ((p.z0 + p.z1) / 2 - z) ** 2;
    page.list.sort((a, b) => a.far - b.far);
  }

  /** Fills the list of ranges for one camera. parallel: the camera of the sun. away: it draws the sides that look away from it. */
  function choose(page, camera, parallel, away) {
    const { mesh, list } = page, e = camera.matrixWorld.elements, ex = e[12], ey = e[13], ez = e[14];
    mesh._multiDrawCount = 0;
    readPlanes(camera);
    if (!parallel && (page.sorted.x - ex) ** 2 + (page.sorted.y - ey) ** 2 + (page.sorted.z - ez) ** 2 > RESORT ** 2) sort(page, ex, ey, ez);
    const s = away ? -1 : 1, lx = e[8] * s, ly = e[9] * s, lz = e[10] * s;     // for the sun: the direction a side has to face
    let drawn = 0;
    for (let i = 0; i < list.length; i++) {
      const p = list[i];
      if (!p.on || outside(p, 0)) continue;
      const { runs } = p;
      if (runs === null) { mesh.range(p.from, p.quads); drawn += p.quads; continue; }
      let from = p.from, start = -1, end = 0;                              // start..end: what has been found and not been added yet
      for (let r = 0, last = plants === null ? RUNS : PLANTS; r < last; r++) {
        const n = runs[r];
        if (n === 0) continue;
        let seen = true;
        if (parallel) seen = r === 0 || (r === 1 ? lx > 0 : r === 2 ? lx < 0 : r === 3 ? ly > 0 : r === 4 ? ly < 0 : r === 5 ? lz > 0 : r === 6 ? lz < 0 : false);   // plants throw no shadow
        else if (r > 0 && r < PLANTS) seen = r === 1 ? ex > p.x0 : r === 2 ? ex < p.x1 : r === 3 ? ey > p.y0 || p.under : r === 4 ? ey < p.y1 : r === 5 ? ez > p.z0 : ez < p.z1;
        if (seen) {
          if (start >= 0 && from - end > bridge) { mesh.range(start, end - start); drawn += end - start; start = -1; }
          if (start < 0) start = from;
          end = from + n;
        }
        from += n;
      }
      if (start >= 0) { mesh.range(start, end - start); drawn += end - start; }
    }
    if (!parallel) { page.drawn = drawn; page.ranges = mesh._multiDrawCount; }
  }

  function choosePlants(page, camera) {
    const { leaf, list } = page, e = camera.matrixWorld.elements, x = e[12], y = e[13], z = e[14], far = plants.reach() ** 2;
    leaf._multiDrawCount = page.drawnLeaves = 0;
    readPlanes(camera);
    for (let i = 0; i < list.length; i++) {
      const p = list[i];
      if (!p.on || p.leaves === 0 || Math.max(p.x0 - x, 0, x - p.x1) ** 2 + Math.max(p.y0 - y, 0, y - p.y1) ** 2 + Math.max(p.z0 - z, 0, z - p.z1) ** 2 > far || outside(p, 1)) continue;     // the wind bends them out of their box
      leaf.range(p.from + p.quads - p.leaves, p.leaves);
      page.drawnLeaves += p.leaves;
    }
  }

  // ── changing pieces ───────────────────────────────────────────────────
  function release(p) {
    const { page } = p;
    if (p.leaves) countLeaves(page, -p.leaves);
    give(page, p.from, p.size);
    page.list.splice(page.list.indexOf(p), 1);
    page.mesh.visible = page.list.length > 0;
    quadsKept -= p.quads;
  }

  /** Pushes everything in a page together, so that all its free room is one piece at the end. */
  function tidy(page) {
    const { pos, dat, list } = page;
    let at = 0;
    for (const p of list.slice().sort((a, b) => a.from - b.from)) {
      if (p.from !== at) for (const a of [pos.array, dat.array]) a.copyWithin(at * 16, p.from * 16, (p.from + p.quads) * 16);
      p.from = at;
      at += p.size;
    }
    page.free = at < page.room ? [[at, page.room - at]] : [];
    for (const a of [pos, dat]) { a.clearUpdateRanges(); a.addUpdateRange(0, at * 16); a.needsUpdate = true; }
  }

  function find(size) {
    for (const page of pages) { const from = take(page, size); if (from >= 0) return { page, from }; }
    for (const page of pages) {
      const left = freeIn(page);
      if (left >= size && left >= page.room * TIDY) { tidy(page); return { page, from: take(page, size) }; }
    }
    const page = addPage(Math.max(pageSize, size));
    return { page, from: take(page, size) };
  }

  function put(key, part, x, y, z) {
    const old = pieces.get(key), { quads } = part;
    if (!quads) { drop(key); return; }
    let p = old;
    if (!old || !fits(old, quads)) {
      if (old) { release(old); pieces.delete(key); }
      const size = roomFor(quads), { page, from } = find(size);
      p = { key, page, from, size, quads: 0, leaves: 0, on: old?.on ?? true, far: 0 };
      pieces.set(key, p);
      page.list.push(p);
      page.sorted.x = Infinity;
      if (old && old.page !== page && !old.page.list.length) removePage(old.page);
    }
    write(p.page, p.from, part, x, y, z);
    quadsKept += quads - p.quads;
    p.quads = quads; p.runs = part.runs ?? null; p.under = part.under === true;
    const leaves = plants !== null && p.runs !== null ? p.runs[PLANTS] : 0;
    if (leaves !== p.leaves) { countLeaves(p.page, leaves - p.leaves); p.leaves = leaves; }
    setBox(p, part, x, y, z);
    p.page.mesh.visible = true;
  }

  function drop(key) {
    const p = pieces.get(key);
    if (!p) return false;
    release(p);
    pieces.delete(key);
    if (!p.page.list.length && pages.length > 1) removePage(p.page);
    return true;
  }

  return {
    put, drop,
    /** quads: kept in all pages. drawn, ranges: in the last picture, without the shadow map. room: quads the pages could hold. */
    totals: () => ({ pages: pages.length, quads: quadsKept, drawn: pages.reduce((n, p) => n + p.drawn + p.drawnLeaves, 0), ranges: pages.reduce((n, p) => n + p.ranges, 0), room: pages.reduce((n, p) => n + p.room, 0) }),
    has: key => pieces.has(key),
    /** The shader of the plants is ready: from now on they are drawn. */
    showPlants() { for (const page of pages) countLeaves(page, 0); },
    show(key, on) { const p = pieces.get(key); if (p) p.on = on; },
    /** Lets everything go, the memory on the graphics card too. */
    clear() {
      while (pages.length) removePage(pages[pages.length - 1]);
      pieces.clear();
      quadsKept = 0;
    },
  };
}

// ── translucent pieces ────────────────────────────────────────────────────
const FIRST = 1 << 12;                 // quads the shared buffer starts with; it doubles when it is full
const ALONE = 6, GROUPS = 4;           // the nearest pieces are drawn one by one, so that smoke or a sign can stand between them, all others in this many groups
const SORT_RANGE = 56, SORT_STEP = 1.5;    // metres: quads of pieces this near are sorted again after the eye moved this far
const PAD = 3;                         // metres: a camera that is shaken after frame() still sees everything

/**
 * Glass and water. Whoever looks through the grid of chunks meets them in the order of |dx| + |dy| + |dz|, counted in chunks from his own:
 * drawn the other way round no pane is ever painted over by one that lies behind it. Inside a chunk the quads are sorted by the distance of their middle.
 * Each piece must lie within one chunk.
 */
export function createPanes({ parent, material, name = 'panes', receiveShadow = true }) {
  const pieces = new Map(), slices = [], seen = [], eye = new THREE.Vector3(), here = new THREE.Vector3(Infinity, 0, 0);
  let store = null, order = [], stale = true, quadsKept = 0, sortAt = 0, framed = null, foreign = -1;

  function makeStore(room) {
    const order = new THREE.BufferAttribute(new Uint32Array(room * 6), 1);
    return { room, free: [[0, room]], order, ...geometryOf(room, order) };
  }
  /** A larger buffer with the same content. */
  function grow(least) {
    let room = store ? store.room * 2 : FIRST;
    const used = store ? store.room : 0;
    while (room - used < least) room *= 2;
    const old = store;
    store = makeStore(room);
    if (old) {
      store.pos.array.set(old.pos.array); store.dat.array.set(old.dat.array); store.order.array.set(old.order.array);
      store.free = old.free;
      give(store, old.room, room - old.room);
      old.geometry.dispose();
    }
    for (const s of slices) s.geometry = store.geometry;
    if (!slices.length) for (let i = 0; i < ALONE + GROUPS; i++) addSlice(i);
  }
  function addSlice(i) {
    const mesh = new PageMesh(store.geometry, material);
    mesh.name = `${name} ${i}`;
    mesh.scale.setScalar(1 / 16);
    mesh.updateMatrix();
    mesh.receiveShadow = receiveShadow;
    mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(), Infinity);  // three.js sorts by its centre
    mesh.visible = false;
    mesh.onBeforeRender = (renderer, scene, camera) => { if (camera !== framed) drawForeign(mesh, camera, renderer.info.render.frame); };
    parent.add(mesh);
    slices.push(mesh);
  }

  // ── order of the quads inside a piece ─────────────────────────────────
  function sortQuads(p) {
    const { mid, keys, from } = p, a = store.order.array, n = p.quads, { x, y, z } = eye;
    for (let q = 0; q < n; q++) {
      const d = Math.min(Math.hypot(mid[q * 3] - x, mid[q * 3 + 1] - y, mid[q * 3 + 2] - z), 1000);
      keys[q] = Math.round((1000 - d) * 256) * 262144 + q;
    }
    keys.sort();
    for (let k = 0, i = from * 6; k < n; k++, i += 6) twoTriangles(a, i, (from + keys[k] % 262144) * 4);
    store.order.addUpdateRange(from * 6, n * 6);
    store.order.needsUpdate = true;
    p.at.copy(eye);
  }
  /** One piece per frame is enough: nobody walks through more chunks than that. */
  function sortOne() {
    for (let k = 0, n = order.length; k < n; k++) {
      const p = order[sortAt++ % n];
      if (!p.on || p.quads < 2 || p.at.distanceToSquared(eye) < SORT_STEP ** 2) continue;
      if (Math.hypot(p.cx * 32 + 16 - eye.x, p.cy * 32 + 16 - eye.y, p.cz * 32 + 16 - eye.z) > SORT_RANGE + 16) continue;
      sortQuads(p);
      return;
    }
  }

  // ── order of the pieces ───────────────────────────────────────────────
  function arrange() {
    const x = Math.floor(eye.x / 32), y = Math.floor(eye.y / 32), z = Math.floor(eye.z / 32);
    if (!stale && here.x === x && here.y === y && here.z === z) return;
    stale = false;
    here.set(x, y, z);
    for (const p of order) p.far = Math.abs(p.cx - x) + Math.abs(p.cy - y) + Math.abs(p.cz - z);
    order.sort((a, b) => b.far - a.far);
  }

  function frame(camera) {
    if (!order.length) return;
    framed = camera;
    const e = camera.matrixWorld.elements;
    eye.set(e[12], e[13], e[14]);
    arrange();
    sortOne();
    readPlanes(camera);
    seen.length = 0;
    for (let i = 0; i < order.length; i++) if (order[i].on && !outside(order[i], PAD)) seen.push(order[i]);
    const n = seen.length, grouped = Math.max(0, n - ALONE);
    let last = Infinity, at = 0;
    for (let s = 0; s < slices.length; s++) {
      const mesh = slices[s], end = s < GROUPS ? Math.floor(grouped * (s + 1) / GROUPS) : Math.min(n, at + 1);
      mesh._multiDrawCount = 0;
      mesh.visible = end > at;
      if (end === at) continue;
      let depth = 0;
      for (let i = at; i < end; i++) {
        const p = seen[i];
        mesh.range(p.from, p.quads);
        depth -= ((p.x0 + p.x1) / 2 - eye.x) * e[8] + ((p.y0 + p.y1) / 2 - eye.y) * e[9] + ((p.z0 + p.z1) / 2 - eye.z) * e[10];
      }
      // Where the group stands for everything else that is translucent. Never behind the group before it: their own order comes first.
      last = Math.max(0.2, Math.min(depth / (end - at), last - 0.01));
      mesh.boundingSphere.center.set(eye.x - e[8] * last, eye.y - e[9] * last, eye.z - e[10] * last).multiplyScalar(16);
      at = end;
    }
    if (!n) slices[0].visible = true;                                      // draws nothing, but another camera would ask through it
  }

  /** Somebody draws the world with a camera of his own: the first group that is asked draws everything, in the order for that camera. */
  function drawForeign(mesh, camera, picture) {
    mesh._multiDrawCount = 0;
    stale = true;                                                          // the next frame() puts back what belongs to the player's view
    if (foreign === picture) return;
    foreign = picture;
    const e = camera.matrixWorld.elements, x = Math.floor(e[12] / 32), y = Math.floor(e[13] / 32), z = Math.floor(e[14] / 32);
    readPlanes(camera);
    for (const p of order) p.far = Math.abs(p.cx - x) + Math.abs(p.cy - y) + Math.abs(p.cz - z);
    for (const p of order.slice().sort((a, b) => b.far - a.far)) if (p.on && !outside(p, 0)) mesh.range(p.from, p.quads);
  }

  // ── changing pieces ───────────────────────────────────────────────────
  function put(key, part, x, y, z) {
    const { quads, pos } = part;
    let p = pieces.get(key);
    if (!quads) { drop(key); return; }
    if (!p || !fits(p, quads)) {
      const on = p?.on ?? true;
      if (p) drop(key);
      const size = roomFor(quads);
      let from = store ? take(store, size) : -1;
      if (from < 0) { grow(size); from = take(store, size); }
      p = { key, from, size, quads: 0, on, far: 0, cx: x >> 5, cy: y >> 5, cz: z >> 5, mid: null, keys: null, at: new THREE.Vector3() };
      pieces.set(key, p);
      order.push(p);
    }
    write(store, p.from, part, x, y, z);
    quadsKept += quads - p.quads;
    if (p.quads !== quads) { p.mid = new Float32Array(quads * 3); p.keys = new Float64Array(quads); p.quads = quads; }
    for (let q = 0; q < quads; q++) {
      p.mid[q * 3] = (pos[q * 16] + pos[q * 16 + 8]) / 32 + x; p.mid[q * 3 + 1] = (pos[q * 16 + 1] + pos[q * 16 + 9]) / 32 + y; p.mid[q * 3 + 2] = (pos[q * 16 + 2] + pos[q * 16 + 10]) / 32 + z;
    }
    setBox(p, part, x, y, z);
    sortQuads(p);
    stale = true;
  }

  function drop(key) {
    const p = pieces.get(key);
    if (!p) return false;
    give(store, p.from, p.size);
    pieces.delete(key);
    order.splice(order.indexOf(p), 1);
    quadsKept -= p.quads;
    if (!order.length) for (const s of slices) s.visible = false;
    return true;
  }

  return {
    put, drop, frame,
    has: key => pieces.has(key),
    show(key, on) { const p = pieces.get(key); if (p) p.on = on; },
    totals: () => ({ pieces: order.length, seen: seen.length, quads: quadsKept, calls: slices.reduce((n, s) => n + (s.visible && s._multiDrawCount > 0 ? 1 : 0), 0), room: store?.room ?? 0 }),
    clear() {
      for (const s of slices) parent.remove(s);
      slices.length = seen.length = order.length = 0;
      store?.geometry.dispose();
      store = null;
      pieces.clear();
      quadsKept = 0;
    },
  };
}
