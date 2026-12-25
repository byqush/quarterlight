// The body of a cabinet, in three draw calls: the wood, everything printed or lit, and the glass with the line above it.
// Its own silhouette: a palace front with a leaning glass, a deep lit crown, and on the crown the thing the game is about, so that one knows it across the street.
import { PROP } from '../../shared/ids.js';
import { gameOf } from '../../shared/games/index.js';
import { LEAN, layoutOf, onGlass } from './layout.js';
import { areaAt, lampAt, paintArt } from './art.js';

/** The picture on the glass: 160 x 120 for the game, and below it the line that is shown above the glass. */
export const PX = { w: 160, h: 120, strip: 20 };
const TALL = PX.h + 2 + PX.strip;
const WALL = 0.045;                                  // thickness of the sides

const LIT = 0.6;                                     // how strongly a glass shines; twice that while it waits for one's coin

/** The outline of a side, [z, y]. */
const SIDE = [[-0.47, 0], [0.33, 0], [0.36, 0.05], [0.36, 0.76], [0.48, 0.87], [0.48, 0.95], [0.3, 1.03], [0.19, 1.6], [0.37, 1.65], [0.355, 1.86], [-0.28, 1.88], [-0.47, 1.74]];
const TOP = 1.875;

const art = new Map();                               // game id and width -> texture, kept as long as the page lives

export function createModel(app) {
  const { THREE } = app.engine;

  function printed(kit, game, two, hole) {
    const key = `${game?.id ?? ''}|${two}`;
    let map = art.get(key);
    if (!map) {
      map = new THREE.CanvasTexture(paintArt(game, two, hole));
      map.colorSpace = THREE.SRGBColorSpace;
      map.anisotropy = 8;
      map.userData.shared = true;
      art.set(key, map);
    }
    return kit.mat({ map, glow: '#ffffff', glowPower: 0.42, rough: 0.5, vertexColors: true });
  }

  /** Gives every corner of a shape the same strength; above 1 it shines. */
  function strength(g, gain) { g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 3).fill(gain), 3)); return g; }
  function put(mesh, [x, y, z], [rx = 0, ry = 0, rz = 0] = []) { mesh.position.set(x, y, z); mesh.rotation.set(rx, ry, rz); return mesh; }

  const ball = (r, at) => put(new THREE.Mesh(new THREE.SphereGeometry(r, 8, 6)), at);

  function build(kit, data, type = PROP.cabinet) {
    const two = type === PROP.double, layout = layoutOf(type), game = gameOf(data?.game), { w } = layout, inner = w - WALL * 2, [gw, gh] = layout.glass;
    const tone = c => kit.mat({ color: c, rough: 0.55 }), wood = tone(blend('#2a1f3d', game?.color2, 0.14)), front = tone(blend('#1a1629', game?.color2, 0.17)), dark = tone('#14111f'), trim = tone('#6e5638'), steel = tone('#8f8a99');
    const frameTall = 0.71, frameUp = 0.035, hole = [(inner - gw) / 2 / inner, (frameTall / 2 + frameUp - gh / 2) / frameTall, gw / inner, gh / frameTall];
    const paper = printed(kit, game, two, hole), body = kit.group(), print = kit.group();

    const lamp = (mesh, name, gain = 1.6) => {
      const g = mesh.geometry.clone(), [u, v] = lampAt(name), uv = g.attributes.uv;
      g.userData = {};
      for (let i = 0; i < uv.count; i++) uv.setXY(i, u, v);
      mesh.geometry = strength(g, game ? gain : Math.min(gain, 0.35));
      mesh.material = paper;
      print.add(mesh);
      return mesh;
    };
    const sheet = (area, sw, sh, gain, at, turn) => {
      const g = new THREE.PlaneGeometry(sw, sh), [l, b, r, t] = areaAt(area, two), { uv } = g.attributes;
      for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) ? r : l, uv.getY(i) ? t : b);
      print.add(put(new THREE.Mesh(strength(g, gain), paper), at, turn));
    };

    // The two sides with stripes in the colours of the game
    const outline = new THREE.Shape(SIDE.map(([z, y]) => new THREE.Vector2(-z, y))), plank = new THREE.ExtrudeGeometry(outline, { depth: WALL, bevelEnabled: false });
    for (const s of [-1, 1]) {
      const x = s * (w / 2 - WALL / 2 - 0.006);
      body.add(put(new THREE.Mesh(plank, wood), [x - WALL / 2, 0, 0], [0, Math.PI / 2, 0]));
      if (game) for (const [i, color] of [game.color, game.color2, game.color].entries()) {
        const band = new THREE.Shape([[-0.465, 0.62], [0.355, 0.2], [0.355, 0.3], [-0.465, 0.72]].map(([z, y]) => new THREE.Vector2(s * -z, y + i * 0.155)));
        body.add(put(new THREE.Mesh(new THREE.ShapeGeometry(band), tone(dim(color))), [s * (w / 2 - 0.001), 0, 0], [0, s * Math.PI / 2, 0]));
      }
      body.add(kit.box(0.02, 0.62, 0.025, trim, [s * (w / 2 - 0.02), 0.42, 0.366], { bevel: 0 }));
    }

    // Front, coin door, board, hood, back
    body.add(
      kit.box(inner, 0.86, 0.04, front, [0, 0.46, 0.33], { bevel: 0 }), kit.box(inner, 1.72, 0.04, dark, [0, 0.88, -0.44], { bevel: 0 }), kit.box(inner, 0.04, 0.62, wood, [0, 1.855, 0.03], { bevel: 0 }),
      kit.box(inner, 0.24, 0.03, dark, [0, 1.755, 0.335], { bevel: 0 }), kit.box(inner, 0.03, 0.27, dark, [0, 1.635, 0.225], { bevel: 0 }),
      put(kit.box(inner, 0.05, 0.27, dark, null, { bevel: 0 }), [0, 0.952, 0.358], [0.32, 0, 0]), kit.box(inner, 0.1, 0.04, front, [0, 0.87, 0.455], { bevel: 0 }), kit.box(inner, 0.07, 0.02, dark, [0, 0.065, 0.352], { bevel: 0 }),
      kit.box(0.34, 0.36, 0.03, steel, [0, 0.42, 0.36], { bevel: 0 }), kit.box(0.29, 0.31, 0.02, dark, [0, 0.42, 0.372], { bevel: 0 }),
    );
    for (const s of [-1, 1]) {
      body.add(kit.box(0.09, 0.12, 0.02, steel, [s * 0.075, 0.49, 0.385], { bevel: 0 }));
      lamp(kit.box(0.05, 0.06, 0.012, null, [s * 0.075, 0.5, 0.396], { bevel: 0 }), 'ember', 2);
      body.add(kit.box(0.012, 0.045, 0.012, dark, [s * 0.075, 0.5, 0.402], { bevel: 0 }));
    }
    body.add(kit.box(0.16, 0.07, 0.02, steel, [0, 0.33, 0.385], { bevel: 0 }));

    // The ledge under the glass, on which the coins lie
    body.add(put(kit.box(inner, 0.022, 0.05, trim, null, { bevel: 0 }), onGlass(layout, 0, -gh / 2 - 0.02, 0.02), [-LEAN, 0, 0]));

    // What is printed: the frame, the sign, the board
    sheet('frame', inner, frameTall, 0.9, onGlass(layout, 0, frameUp, -0.006), [-LEAN, 0, 0]);
    sheet('marquee', inner, 0.205, 1.85, [0, 1.755, 0.353], [-0.06, 0, 0]);
    sheet('board', inner, 0.265, 0.7, [0, 0.979, 0.368], [-Math.PI / 2 + 0.32, 0, 0]);
    lamp(kit.box(inner * 0.86, 0.012, 0.03, null, [0, 1.616, 0.27], { bevel: 0 }), 'hot', 1.9);

    const onBoard = (x, z, up) => [x, 0.982 - (z - 0.36) * 0.331 + up, z];
    for (const m of two ? [-0.38, 0.38] : [0]) hands(m, two ? 0.5 : 1);
    function hands(m, k) {
      const { move, a, b } = game?.controls ?? { move: 'xy', a: '', b: '' }, step = inner * k, half = game ? 1 : 0;
      if (move) {
        const x = m - step * 0.26;
        body.add(put(kit.cyl(0.045, 0.05, 0.014, steel, null, 8), onBoard(x, 0.35, 0.006), [0.32, 0, 0]), kit.cyl(0.009, 0.009, 0.09, steel, onBoard(x, 0.35, 0.05), 6));
        lamp(ball(0.029, onBoard(x, 0.35, 0.11)), 'one', 1.1);
      }
      for (const [what, at, name] of [['a', 0.2, 'one'], ['b', 0.34, 'two']]) if (what === 'a' ? a !== undefined : b !== undefined) {
        body.add(put(kit.cyl(0.036, 0.04, 0.014, steel, null, 8), onBoard(m + step * at, 0.34, 0.006), [0.32, 0, 0]));
        lamp(put(kit.cyl(0.026, 0.028, 0.022, null, null, 8), onBoard(m + step * at, 0.34, 0.018), [0.32, 0, 0]), name, 1.1 + half * 0.5);
      }
    }
    if (game) crown(game.id);

    /** The thing the game is about, standing on the machine. */
    function crown(id) {
      const y = TOP, z = 0.24, at = (x, up, out = 0) => [x, y + up, z + out];
      if (id === 'tram') {
        lamp(kit.box(0.4, 0.095, 0.11, null, at(0, 0.075), { bevel: 0.012 }), 'red', 0.9);
        body.add(kit.box(0.36, 0.02, 0.09, dark, at(0, 0.13), { bevel: 0 }), kit.box(0.42, 0.016, 0.1, dark, at(0, 0.02), { bevel: 0 }));
        for (let i = 0; i < 5; i++) lamp(kit.box(0.055, 0.042, 0.118, null, at(-0.144 + i * 0.072, 0.09), { bevel: 0 }), 'bulb', 1.9);
      } else if (id === 'rings') {
        for (const [x, name] of [[-0.055, 'one'], [0.055, 'two']]) lamp(put(new THREE.Mesh(new THREE.TorusGeometry(0.072, 0.011, 5, 18)), at(x, 0.085, x * 0.2)), name, 1.9);
      } else if (id === 'coin') {
        lamp(put(kit.cyl(0.08, 0.08, 0.026, null, null, 24), at(0, 0.085), [Math.PI / 2, 0, 0]), 'bulb', 1.2);
        lamp(put(kit.cyl(0.056, 0.056, 0.032, null, null, 20), at(0, 0.085), [Math.PI / 2, 0, 0]), 'brass', 0.8);
        lamp(kit.box(0.014, 0.07, 0.038, null, at(0, 0.085), { bevel: 0 }), 'hot', 1.8);
      } else if (id === 'saucers') {
        for (let i = 0; i < 4; i++) lamp(kit.cyl(0.095 - i * 0.008, 0.045, 0.026, null, at([0, 0.022, -0.014, 0.018][i], 0.016 + i * 0.037), 18), i % 2 ? 'two' : 'one', 1);
      } else if (id === 'lamps') {
        for (const x of [-0.3, 0, 0.3]) { body.add(kit.cyl(0.007, 0.009, 0.11, dark, at(x, 0.055), 6), kit.box(0.06, 0.012, 0.06, dark, at(x, 0.006), { bevel: 0 })); lamp(ball(0.031, at(x, 0.132)), x ? (x < 0 ? 'one' : 'two') : 'hot', 1.9); }
      } else if (id === 'flaps') {
        for (let i = 0; i < 5; i++) lamp(put(kit.box(0.088, 0.115, 0.018, null, null, { bevel: 0.004 }), at((i - 2) * 0.1, 0.068), [i === 3 ? -0.7 : 0, 0, 0]), ['one', 'two', 'one', 'two', 'one'][i], i === 3 ? 1.9 : 0.9);
      } else if (id === 'watch') {
        body.add(kit.cyl(0.05, 0.055, 0.016, dark, at(0, 0.008), 10), kit.cyl(0.012, 0.055, 0.035, dark, at(0, 0.128), 10));
        lamp(kit.cyl(0.036, 0.036, 0.095, null, at(0, 0.063), 10), 'hot', 2);
        for (const x of [-0.042, 0.042]) body.add(kit.box(0.008, 0.1, 0.012, dark, at(x, 0.063), { bevel: 0 }));
      } else if (id === 'wires') {
        lamp(kit.box(0.17, 0.05, 0.1, null, at(0, 0.027), { bevel: 0.012 }), 'one', 0.9);
        lamp(put(kit.cyl(0.036, 0.036, 0.012, null, null, 10), at(0, 0.034, 0.052), [Math.PI / 2, 0, 0]), 'hot', 1.2);
        lamp(kit.box(0.23, 0.028, 0.04, null, at(0, 0.1), { bevel: 0.01 }), 'two', 1);
        for (const x of [-0.095, 0.095]) lamp(kit.box(0.05, 0.04, 0.052, null, at(x, 0.084), { bevel: 0.01 }), 'two', 1);
        for (const x of [-0.035, 0.035]) body.add(kit.box(0.014, 0.04, 0.03, dark, at(x, 0.068), { bevel: 0 }));
      }
    }

    // The glass and the lit line above it share one picture
    const canvas = document.createElement('canvas'), tex = new THREE.CanvasTexture(canvas), g = canvas.getContext('2d', { alpha: false });
    canvas.width = PX.w; canvas.height = TALL;
    g.fillStyle = '#05060d'; g.fillRect(0, 0, PX.w, TALL);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.magFilter = THREE.NearestFilter;                           // seen from close it has dots, as a real tube has
    tex.anisotropy = 4;
    const glass = window2(gw, gh, 0, PX.h), strip = window2(layout.strip.w, layout.strip.h, PX.h + 2, PX.strip);
    function window2(sw, sh, top, high) {
      const p = new THREE.PlaneGeometry(sw, sh), { uv } = p.attributes;
      for (let i = 0; i < uv.count; i++) uv.setY(i, 1 - (top + (uv.getY(i) ? 0 : high)) / TALL);
      return p;
    }
    const lit = kit.mat({ own: true, map: tex, glow: '#ffffff', glowPower: LIT, rough: 0.25 }), face = kit.join(kit.group(
      put(new THREE.Mesh(glass, lit), onGlass(layout, 0, 0, 0.002), [-LEAN, 0, 0]), put(new THREE.Mesh(strip, lit), onGlass(layout, 0, layout.strip.up, 0.002), [-LEAN, 0, 0])));

    const view = kit.group(...kit.join(body).children.slice(), ...kit.join(print).children.slice(), ...face.children.slice());
    view.userData.arcade = { game: game?.id ?? '', layout, canvas, g, tex, mat: lit, coins: null, screen: view.children.at(-1) };
    return view;
  }

  // ── the coins on the glass ──────────────────────────────────────────────
  /** Puts n coins on the ledge. They cost one more draw call, and only while somebody waits. glows: the glass and the place of the next one are lit, which costs another. */
  function coins(view, n, kit, glows = false) {
    const a = view.userData.arcade;
    if (a.coins) { app.engine.dispose(a.coins); a.coins = null; }
    a.glows = glows;
    a.mat.glowPower = glows ? LIT * 2 : LIT;
    if (!n && !glows) return null;
    const gold = kit.mat({ color: '#ffc24d', rough: 0.35 }), deep = kit.mat({ color: '#a8691c', rough: 0.35 }), all = kit.group();
    for (let i = 0; i < n; i++) {
      const at = onGlass(a.layout, a.layout.glass[0] / 2 - 0.05 - i * 0.078, -a.layout.glass[1] / 2 + 0.026, 0.02);
      all.add(put(kit.cyl(0.034, 0.034, 0.009, gold, null, 20), at, [Math.PI / 2 - LEAN - 0.12, 0, 0]), put(kit.cyl(0.023, 0.023, 0.0105, deep, null, 14), at, [Math.PI / 2 - LEAN - 0.12, 0, 0]));
    }
    if (glows) {
      const lamp = kit.mat({ color: '#ffc24d', glow: '#ffc24d', glowPower: 2.4, rough: 0.5 }), [gw, gh] = a.layout.glass, half = a.layout.w / 2 - WALL - 0.02, top = 0.37, tall = top + gh / 2;
      all.add(put(new THREE.Mesh(new THREE.TorusGeometry(0.036, 0.007, 6, 24), lamp), onGlass(a.layout, gw / 2 - 0.05 - n * 0.078, 0.036 - gh / 2, 0.02), [-LEAN, 0, 0]));
      // Two people stand before the glass and cover it and the ledge. Round the whole front it is seen over their heads and beside them.
      for (const s of [-1, 1]) all.add(put(kit.box(0.036, tall, 0.014, lamp, null, { bevel: 0 }), onGlass(a.layout, s * half, top - tall / 2, 0.012), [-LEAN, 0, 0]));
      all.add(kit.box(half * 2 + 0.1, 0.04, 0.03, lamp, [0, 1.638, 0.362], { bevel: 0 }));         // under the sign: the hood hides the upper edge of the glass from above
    }
    a.coins = kit.join(all);
    view.add(a.coins);
    app.engine.lit(a.coins);
    for (const m of a.coins.children) m.castShadow = false;
    return a.coins;
  }

  return { build, coins };
}

function blend(a, b, k) { return b ? `#${[1, 3, 5].map(i => Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - k) + parseInt(b.slice(i, i + 2), 16) * k).toString(16).padStart(2, '0')).join('')}` : a; }
/** Paint on wood is darker than light. */
function dim(hex) { return `#${[1, 3, 5].map(i => Math.round(parseInt(hex.slice(i, i + 2), 16) * 0.72).toString(16).padStart(2, '0')).join('')}`; }
