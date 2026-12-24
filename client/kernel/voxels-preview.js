// Blocks outside of the world: translucent ghosts of what is about to be built, and small pictures for the palette.
// Both use the same mesher and the same shader as the world, so what you see is what you get.
import * as THREE from 'three';
import { makeCell } from '../../shared/cells.js';
import { BLANK } from './voxels-material.js';
import { PADDED, meshChunk, meshOne } from './voxels-mesh.js';
import { PLANTS } from './voxels-patterns.js';

const P = 34, HOLE = 1023;                    // a ghost of air is drawn as a blank cube, meshed under a number of its own

function toGeometry(part, blank) {
  const g = new THREE.BufferGeometry(), index = new Uint32Array(part.quads * 6);
  for (let q = 0, i = 0; q < part.quads; q++) for (const k of [0, 1, 2, 0, 2, 3]) index[i++] = q * 4 + k;
  if (blank) for (let i = 3; i < part.pos.length; i += 4) if (part.pos[i] === HOLE) part.pos[i] = BLANK;
  g.setAttribute('position', new THREE.BufferAttribute(part.pos, 4));
  g.setAttribute('aData', new THREE.BufferAttribute(part.dat, 4));
  g.setIndex(new THREE.BufferAttribute(index, 1));
  g.boundingBox = new THREE.Box3(new THREE.Vector3(...part.min), new THREE.Vector3(...part.max));
  g.boundingSphere = g.boundingBox.getBoundingSphere(new THREE.Sphere());
  return g;
}

/** ghosts.set(id, cells, opts) as in app.voxels.ghost. */
export function createGhosts({ scene, looks }) {
  const ghosts = new Map(), cubes = new Uint8Array(1024).fill(2 | 8), color = new THREE.Color();

  function clear(id) {
    const old = ghosts.get(id);
    if (!old) return;
    scene.remove(old.group);
    for (const mesh of old.group.children) mesh.geometry.dispose();
    old.material.dispose();
    ghosts.delete(id);
  }

  /** Everything is a translucent cube, only plants keep their form. */
  function tableNow() {
    const { plants } = looks;
    for (let n = 1; n < 1024; n++) cubes[n] = plants[n] ? 2 | 16 : 2 | 8;
    return cubes;
  }

  /** Sorts the cells into blocks of 32 around their lowest corner and meshes each. */
  function build(cells) {
    let x0 = Infinity, y0 = Infinity, z0 = Infinity;
    for (let i = 0; i < cells.length; i += 4) { x0 = Math.min(x0, cells[i]); y0 = Math.min(y0, cells[i + 1]); z0 = Math.min(z0, cells[i + 2]); }
    const parts = new Map();
    const put = (bx, by, bz, x, y, z, c) => {
      const key = `${bx},${by},${bz}`;
      let part = parts.get(key);
      if (!part) parts.set(key, part = { at: [x0 + bx * 32, y0 + by * 32, z0 + bz * 32], cells: new Uint16Array(PADDED), own: 0 });
      part.cells[x + 1 + (z + 1) * P + (y + 1) * P * P] = c;
      if (x >= 0 && y >= 0 && z >= 0 && x < 32 && y < 32 && z < 32) part.own++;
    };
    for (let i = 0; i < cells.length; i += 4) {
      const x = cells[i] - x0, y = cells[i + 1] - y0, z = cells[i + 2] - z0, c = cells[i + 3] || HOLE, bx = x >> 5, by = y >> 5, bz = z >> 5, lx = x & 31, ly = y & 31, lz = z & 31;
      put(bx, by, bz, lx, ly, lz, c);
      // Neighbouring blocks need to know the cells at their border to leave out inner faces.
      if (lx === 0 && bx > 0) put(bx - 1, by, bz, 32, ly, lz, c); else if (lx === 31) put(bx + 1, by, bz, -1, ly, lz, c);
      if (ly === 0 && by > 0) put(bx, by - 1, bz, lx, 32, lz, c); else if (ly === 31) put(bx, by + 1, bz, lx, -1, lz, c);
      if (lz === 0 && bz > 0) put(bx, by, bz - 1, lx, ly, 32, c); else if (lz === 31) put(bx, by, bz + 1, lx, ly, -1, c);
    }
    return [...parts.values()].filter(p => p.own);
  }

  return {
    set(id, cells, opts = {}) {
      clear(id);
      if (!cells || !cells.length) return;
      // Both sides of a ghost face are never seen at once; the offset keeps it in front of blocks in the same place.
      const material = looks.material({ clear: true, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 }), group = new THREE.Group();
      const ok = opts.ok !== false;
      color.set(ok ? opts.color ?? '#ffd27a' : '#ff4f7b');
      material.uniforms.uTint.value.set(color.r, color.g, color.b, 0);
      group.name = `ghost ${id}`;
      const table = tableNow();
      for (const { at, cells: padded } of build(cells)) {
        const parts = meshChunk(padded, table);
        for (const part of [parts.clear, parts.solid]) if (part) {                       // plants come in the solid part
          const mesh = new THREE.Mesh(toGeometry(part, true), material);
          mesh.position.set(...at);
          mesh.scale.setScalar(1 / 16);
          mesh.renderOrder = 5;
          group.add(mesh);
        }
      }
      scene.add(group);
      ghosts.set(id, { group, material, strength: ok ? 0.3 : 0.7 });
    },
    /** Shifts a finished ghost by whole or broken metres from where it was built. False when there is none. */
    move(id, dx, dy, dz) {
      const g = ghosts.get(id);
      g?.group.position.set(dx, dy, dz);
      return !!g;
    },
    /** A slow breath, so nobody mistakes a ghost for a block. */
    frame(time) { for (const g of ghosts.values()) g.material.uniforms.uTint.value.w = g.strength + 0.12 * Math.sin(time * 4); },
    clear() { for (const id of [...ghosts.keys()]) clear(id); },
  };
}

const ICON = 96, COLS = 16, SCALE = ICON / 1.76;   // pixels per picture, pictures per row of a sheet, pixels per metre

/** Pictures of blocks. All blocks of one shape are drawn when the first is asked for; a picture is cut out when it is needed. */
export function createIcons({ renderer, looks, table, defs }) {
  const sheets = new Map(), urls = new Map(), cut = document.createElement('canvas');
  cut.width = cut.height = ICON;
  // A studio: a warm key light, a violet sky, no fog, no shadows, always the same whatever the hour in the world is.
  const lights = {
    uTime: { value: 1.2 }, uSunDir: { value: new THREE.Vector3(0.35, 0.8, 0.62).normalize() }, uSunColor: { value: new THREE.Color(1.25, 1.12, 0.95) }, uSkyLight: { value: new THREE.Color(0.62, 0.62, 0.74) },
    uGroundLight: { value: new THREE.Color(0.3, 0.26, 0.32) }, uFogColor: { value: new THREE.Color(0.4, 0.36, 0.44) }, uFogSun: { value: new THREE.Color(0, 0, 0) }, uFogDensity: { value: 0 }, uFogHeight: { value: 0 },
    uWind: { value: new THREE.Vector2() }, uWet: { value: 0 }, uNight: { value: 0 }, uShadowMap: { value: null }, uShadowMatrix: { value: new THREE.Matrix4() }, uShadowParams: { value: new THREE.Vector4(0, 1, 0, 1) },
  };

  function drawSheet(shape) {
    // Seen from the corner (1, 1, 1), the steps (2, 0, -2) and (-1, 2, -1) run exactly to the right and upwards. So every block can stand on
    // whole metres, which keeps its pattern in place, and still fill a neat sheet that is drawn at once. The first stands in the top left corner.
    const list = defs.filter(Boolean), rows = Math.ceil(list.length / COLS), stepX = Math.sqrt(8), stepY = Math.sqrt(6);
    const w = Math.ceil(COLS * stepX * SCALE), h = Math.ceil(rows * stepY * SCALE), places = new Map(), centre = new THREE.Vector3();
    const scene = new THREE.Scene(), solid = looks.material({ lights, studio: 1 }), clear = looks.material({ lights, studio: 1, clear: true });
    const camera = new THREE.OrthographicCamera(-stepX / 2, w / SCALE - stepX / 2, stepY / 2, stepY / 2 - h / SCALE, 1, 400);
    camera.position.setScalar(100);
    camera.lookAt(0, 0, 0);
    camera.updateMatrixWorld();
    list.forEach((def, i) => {
      const x = i % COLS, y = -Math.floor(i / COLS), part = meshOne(makeCell(def.num, table[def.num] & 4 ? 0 : shape), table), box = new THREE.Box3();
      const plant = def.form === 'plant' ? PLANTS[def.pattern] : null, size = plant ? Math.min(1.85, 1.62 / plant.tall) : 1;      // a low plant is shown larger, not as a dot at the bottom
      for (const [piece, material] of [[part.solid, plant ? clear : solid], [part.clear, clear]]) if (piece) {
        const m = new THREE.Mesh(toGeometry(piece), material);
        m.scale.setScalar(size / 16);
        m.position.set(2 * x - y, 2 * y, -2 * x - y);
        box.union(m.geometry.boundingBox);
        scene.add(m);
      }
      if (plant) box.max.y = plant.tall * 16;
      box.getCenter(centre).multiplyScalar(size / 16).add(scene.children.at(-1).position).project(camera);
      places.set(def.num, [Math.round((centre.x + 1) / 2 * w - ICON / 2), Math.round((1 - centre.y) / 2 * h - ICON / 2)]);
    });
    const target = new THREE.WebGLRenderTarget(w, h, { samples: 4 }), pixels = new Uint8Array(w * h * 4);
    const before = { target: renderer.getRenderTarget(), alpha: renderer.getClearAlpha(), color: renderer.getClearColor(new THREE.Color()), auto: renderer.autoClear, shadow: renderer.shadowMap.enabled };
    renderer.setRenderTarget(target);
    renderer.setClearColor(0, 0);
    renderer.autoClear = true;
    renderer.shadowMap.enabled = false;
    renderer.render(scene, camera);
    renderer.readRenderTargetPixels(target, 0, 0, w, h, pixels);
    renderer.setRenderTarget(before.target);
    renderer.setClearColor(before.color, before.alpha);
    renderer.autoClear = before.auto;
    renderer.shadowMap.enabled = before.shadow;
    for (const m of scene.children) m.geometry.dispose();
    solid.dispose(); clear.dispose(); target.dispose();
    return { canvas: toCanvas(pixels, w, h), places };
  }

  /** The shader has already made finished colours; what is left is to turn the rows around and take out the multiplied alpha. */
  function toCanvas(pixels, w, h) {
    const canvas = document.createElement('canvas'), ctx = canvas.getContext('2d'), image = ctx.createImageData(canvas.width = w, canvas.height = h), out = image.data;
    for (let y = 0; y < h; y++) out.set(pixels.subarray((h - 1 - y) * w * 4, (h - y) * w * 4), y * w * 4);
    for (let i = 3; i < out.length; i += 4) { const a = out[i]; if (a > 0 && a < 255) for (let k = i - 3; k < i; k++) out[k] = Math.min(255, out[k] * 255 / a); }
    ctx.putImageData(image, 0, 0);
    return canvas;
  }

  return function icon(num, shape = 0) {
    const key = num * 8 + (shape & 7), known = urls.get(key);
    if (known) return known;
    let sheet = sheets.get(shape & 7);
    if (!sheet) { sheet = drawSheet(shape & 7); if (looks.painted) sheets.set(shape & 7, sheet); }
    const place = sheet.places.get(num), ctx = cut.getContext('2d');
    ctx.clearRect(0, 0, ICON, ICON);
    if (place) ctx.drawImage(sheet.canvas, place[0], place[1], ICON, ICON, 0, 0, ICON, ICON);
    const url = cut.toDataURL();
    if (looks.painted) urls.set(key, url);     // before the patterns are painted a picture is only a sketch, ask again later
    return url;
  };
}
