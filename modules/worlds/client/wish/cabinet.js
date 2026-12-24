// The cabinet on the terrace: a tall arcade machine with a real, small world turning behind its glass.

const NEAR = 34;                         // metres from which the small world can be told apart
const ACROSS = 1.72;                     // metres the small world is wide in there
const LANDS = ['core:islands', 'core:islands', 'core:harbour'];      // good from all sides at this size, and light enough to stand in the city
const W = 2.4, IN = 1.08;                // outer width, and half of the inner one

/** The side of an arcade machine as [z, y], front to the right. */
const PROFILE = [[-1, 0.12], [0.62, 0.12], [0.62, 0.86], [1.02, 1.02], [1.02, 1.16], [0.7, 1.26], [0.7, 3.02], [0.98, 3.2], [0.98, 4.06], [-1, 4.06]];

export function setupCabinet(app, c, open) {
  const { THREE } = app.engine, calm = () => app.ui.root.classList.contains('calm');

  function build(kit) {
    const body = kit.mat({ color: '#2b2048', rough: 0.5 }), dark = kit.mat({ color: '#0d1020', rough: 0.5 }), trim = kit.mat({ color: '#c49a52', rough: 0.33, metal: 0.75 }), ember = kit.mat({ color: '#ff7a3d', rough: 0.5 });
    const tube = kit.mat({ color: '#ff7a3d', glow: true, glowPower: 1.5 }), lit = kit.mat({ color: '#ffd27a', glow: true, glowPower: 1.5 });
    const parts = kit.group();

    // the two sides, cut from one board, each with a glowing edge
    const shape = new THREE.Shape(PROFILE.map(([z, y]) => new THREE.Vector2(z, y))), board = new THREE.ExtrudeGeometry(shape, { depth: 0.12, bevelEnabled: false });
    for (const s of [-1, 1]) {
      const side = new THREE.Mesh(board, body);
      side.rotation.y = -Math.PI / 2;                        // the drawing's x becomes the depth of the cabinet
      side.position.x = s * (W / 2 - 0.06) + 0.06;
      parts.add(side);
      const x = s * (W / 2 + 0.005);
      for (let i = 1; i < PROFILE.length - 2; i++) {
        const [z0, y0] = PROFILE[i], [z1, y1] = PROFILE[i + 1], edge = kit.box(0.046, 0.046, Math.hypot(z1 - z0, y1 - y0) + 0.044, tube, [x, (y0 + y1) / 2, (z0 + z1) / 2], { bevel: 0 });
        edge.rotation.x = -Math.atan2(y1 - y0, z1 - z0);
        parts.add(edge);
      }
      // a broad stripe that climbs the side like the last light
      const stripes = [['#ff4f7b', 0], ['#ff7a3d', 0.2], ['#ffd27a', 0.4]];
      for (const [color, up] of stripes) { const bar = kit.box(0.012, 0.13, 2.05, kit.mat({ color, rough: 0.5 }), [s * (W / 2 + 0.002), 2.0 + up, -0.16], { bevel: 0 }); bar.rotation.x = -0.62; bar.scale.z = 0.78; parts.add(bar); }
    }
    // feet, belly, coin door
    parts.add(kit.box(W + 0.1, 0.14, 2.05, dark, [0, 0.07, -0.12]), kit.box(IN * 2, 0.92, 1.5, body, [0, 0.58, -0.18]), kit.box(0.72, 0.46, 0.04, dark, [0, 0.42, 0.585]));
    for (const s of [-1, 1]) parts.add(kit.box(0.22, 0.3, 0.03, trim, [s * 0.17, 0.42, 0.61]), kit.box(0.1, 0.13, 0.02, lit, [s * 0.17, 0.47, 0.628], { bevel: 0.004 }), kit.box(0.12, 0.03, 0.02, dark, [s * 0.17, 0.34, 0.628], { bevel: 0 }));
    // the control deck: a stick, a dial and the one button
    const deck = kit.group(kit.box(IN * 2, 0.09, 0.58, dark), kit.box(IN * 2, 0.05, 0.05, ember, [0, 0.01, 0.29]),
      kit.cyl(0.1, 0.12, 0.03, trim, [-0.62, 0.06, 0.02], 12), kit.cyl(0.018, 0.018, 0.2, trim, [-0.62, 0.16, 0.02], 8), kit.ball(0.062, kit.mat({ color: '#ff4f7b', rough: 0.33 }), [-0.62, 0.28, 0.02]),
      kit.cyl(0.13, 0.14, 0.06, trim, [0, 0.07, 0.02], 14), kit.box(0.02, 0.02, 0.11, lit, [0, 0.11, 0.065], { bevel: 0 }),
      kit.cyl(0.17, 0.18, 0.04, trim, [0.62, 0.055, 0.02], 14), kit.cyl(0.125, 0.135, 0.06, tube, [0.62, 0.09, 0.02], 14));
    deck.position.set(0, 1.07, 0.76);
    deck.rotation.x = 0.3;
    parts.add(deck);
    // the chamber: floor, ceiling with a lamp, a table for the world to stand on
    parts.add(kit.box(IN * 2, 0.08, 1.7, dark, [0, 1.2, -0.15]), kit.box(IN * 2, 0.1, 1.7, dark, [0, 3.0, -0.15]), kit.cyl(0.98 * 0.86, 0.9, 0.05, trim, [0, 1.265, -0.14], 20), kit.box(1.5, 0.03, 0.05, lit, [0, 2.94, 0.6], { bevel: 0 }));
    // the head with its sign
    parts.add(kit.box(IN * 2, 0.98, 1.86, dark, [0, 3.56, -0.05]), kit.box(W + 0.08, 0.07, 2.06, trim, [0, 4.09, -0.01]), kit.box(W + 0.02, 0.05, 0.08, trim, [0, 3.13, 0.95]),
      kit.box(2.06, 0.72, 0.03, kit.mat({ color: '#ffcf74', glow: true, glowPower: 0.9 }), [0, 3.62, 0.895], { bevel: 0.01 }));
    const view = kit.join(parts);
    board.dispose();

    const words = (text, size, y, z, wide, opts) => { const s = kit.sign(text, { size, ...opts }), k = Math.min(1, wide / s.userData.size[0]); s.scale.multiplyScalar(k); s.position.set(0, y, z); return s; };
    view.add(words('MAKE A', 0.5, 3.79, 0.918, 1.9, { color: '#1a0d08' }), words('WORLD', 0.5, 3.45, 0.918, 1.9, { color: '#1a0d08' }), words('WHAT WOULD YOU BUILD?', 0.19, 0.8, 0.586, 2, { color: '#8ff5df', font: 'vt323', glow: 0.7 }));

    // Behind the glass is a sky of its own.
    const back = new THREE.Mesh(new THREE.PlaneGeometry(IN * 2, 1.76), kit.mat({ own: true, map: painting(THREE), rough: 1, glow: '#ffffff', glowPower: 0.8 }));
    back.position.set(0, 2.1, -0.98);
    view.add(back);
    const glass = new THREE.Mesh(streaks(THREE), kit.mat({ color: '#dfe9ff', opacity: 0.07, rough: 0.2, glow: true, glowPower: 0.4, transparent: true }));
    glass.position.set(0, 0, 0.66);
    glass.renderOrder = 4;
    view.add(glass);

    // Bulbs around the sign, two sets that take turns.
    const on = kit.mat({ color: '#ffd27a', glow: true, glowPower: 2.6 }), off = kit.mat({ color: '#ffd27a', glow: true, glowPower: 0.5 }), sets = [kit.group(), kit.group()];
    around(2.2, 0.84, 0.2).forEach(([x, y], i) => { const b = kit.ball(0.036, i % 2 ? off : on, [x, 3.62 + y, 0.93]); b.geometry = bulb(THREE, b.geometry); sets[i % 2].add(b); });
    const bulbs = sets.map(set => { const m = kit.join(set); m.children.forEach(x => { x.castShadow = false; }); view.add(m); return m; });

    // The table leans towards the visitor: whoever stands in front of it looks down on the land.
    const table = new THREE.Group(), lean = new THREE.Group();
    lean.position.set(0, 1.42, -0.1);
    lean.rotation.x = 0.34;
    lean.add(table);
    view.add(lean);
    view.userData.wish = { bulbs, on: bulbs[0].children[0].material, off: bulbs[1].children[0].material, table, world: null, asked: false, gone: false, beat: 0, land: LANDS[Math.floor(Math.random() * LANDS.length)] };
    return view;
  }

  async function fetchWorld(s) {
    s.asked = true;
    try {
      const world = await c.mini.mesh({ template: s.land, seed: 7 }, { time: 16.6, ambient: 1.1, sunPower: 1.2, fogDensity: 0 });
      if (s.gone) { world.dispose(); return; }
      const [w, h, d] = world.size, { floats, y0 } = world.mini, k = ACROSS / (Math.max(w, d) * (floats ? 1.12 : 1.36));
      // An island hangs in the middle; ground stands on the table.
      world.object.scale.setScalar(k);
      world.object.position.set(-w / 2 * k, -y0 * k + (floats ? 0.1 : Math.max(0, (0.5 - h * k) / 2)), -d / 2 * k);
      world.object.castShadow = false;
      s.world = world;
      s.table.add(world.object);
    } catch (err) { app.log.debug('The cabinet shows no world:', err.message); }
  }

  app.props.model('worlds:wish', {
    build,
    update(view, prop, dt, t) {
      const s = view.userData.wish, beat = c.steady() ? 0 : Math.floor(t * 2.2) % 2;
      if (beat !== s.beat) { s.beat = beat; s.bulbs.forEach((set, i) => { for (const m of set.children) m.material = (i === beat) ? s.on : s.off; }); }
      const { player } = app, near = (player.x - prop.x) ** 2 + (player.y - prop.y) ** 2 + (player.z - prop.z) ** 2 < NEAR * NEAR;
      if (near && !s.asked && !app.travel.busy) fetchWorld(s);
      s.table.visible = near;
      if (near && !calm()) s.table.rotation.y += dt * 0.22;
    },
    use: () => open(),
    dispose(view) { const s = view.userData.wish; s.gone = true; s.world?.dispose(); s.world = null; },
  });
}

/** Places for bulbs along the edge of a rectangle around the middle. */
function around(w, h, gap) {
  const out = [], nx = Math.round(w / gap), ny = Math.round(h / gap);
  for (let i = 0; i < nx; i++) out.push([-w / 2 + w * i / nx, -h / 2]);
  for (let i = 0; i < ny; i++) out.push([w / 2, -h / 2 + h * i / ny]);
  for (let i = 0; i < nx; i++) out.push([w / 2 - w * i / nx, h / 2]);
  for (let i = 0; i < ny; i++) out.push([-w / 2, h / 2 - h * i / ny]);
  return out;
}

/** Eight triangles that shade round: nobody counts the corners of a bulb this size. */
let bulbShape = null;
function bulb(THREE) {
  if (!bulbShape) {
    bulbShape = new THREE.OctahedronGeometry(0.036, 0);
    bulbShape.setAttribute('normal', bulbShape.attributes.position.clone());
    bulbShape.normalizeNormals();
    bulbShape.userData.shared = true;
  }
  return bulbShape;
}

/** Two slanted reflections, enough to see that there is a pane. */
function streaks(THREE) {
  const g = new THREE.BufferGeometry(), at = [], y0 = 1.27, y1 = 2.95;
  for (const [x, w] of [[-0.62, 0.34], [-0.16, 0.1]]) at.push(x, y0, 0, x + w, y0, 0, x + w + 0.62, y1, 0, x, y0, 0, x + w + 0.62, y1, 0, x + 0.62, y1, 0);
  g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
  g.computeVertexNormals();
  g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(at.length / 3 * 2), 2));
  return g;
}

/** The painted sky at the back of the chamber: dusk with a few stars. */
function painting(THREE) {
  const cv = document.createElement('canvas'), g = cv.getContext('2d');
  cv.width = 256; cv.height = 208;
  const sky = g.createLinearGradient(0, 0, 0, 208);
  for (const [at, color] of [[0, '#0b1030'], [0.45, '#3a2456'], [0.78, '#c2553f'], [1, '#ffa869']]) sky.addColorStop(at, color);
  g.fillStyle = sky;
  g.fillRect(0, 0, 256, 208);
  g.fillStyle = '#fff3cf';
  for (let i = 0; i < 46; i++) { const x = (i * 97.3) % 256, y = (i * i * 13.7) % 96, r = 0.5 + (i % 4) * 0.28; g.globalAlpha = 0.85 - y / 130; g.fillRect(x, y, r * 1.6, r * 1.6); }
  const map = new THREE.CanvasTexture(cv);
  map.colorSpace = THREE.SRGBColorSpace;
  return map;
}
