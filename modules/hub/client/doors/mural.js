// Nine metres of poster on a bare side wall, one for each shop one can walk into. Drawn in large plain shapes with clean edges, because it is read from the far side of the street.
// The batch of the module core draws them together with the names on the houses, so they cost the city no draw call of their own.
const W = 9, H = 9, INK = '#241a38', CREAM = '#f3e6cc', FRAME = '#2a2130';
const HALF = Math.PI / 2, RAD = Math.PI / 180;
const LIT = { glow: 0.34 };                                // paint under a lamp: a little light of its own, or the night would swallow it

/** The brushes of a poster: layer lies in front of layer, five centimetres each. */
function painter(p) {
  const z = layer => 0.14 + layer * 0.05;
  return {
    box: (w, h, color, x, y, layer = 1, turn = 0) => p.box(w, h, 0.04, color, [x, y, z(layer)], { finish: LIT, rot: [0, 0, turn] }),
    disc: (r, color, x, y, layer = 1) => p.cyl(r, r, 0.04, color, [x, y, z(layer)], { finish: LIT, seg: 20, rot: [HALF, 0, 0] }),
    /** Any outline: points of a closed shape. */
    cut(points, color, layer = 1) {
      const { THREE } = p, shape = new THREE.Shape(points.map(([x, y]) => new THREE.Vector2(x, y)));
      p.add(new THREE.ShapeGeometry(shape), color, LIT, [0, 0, z(layer) + 0.02]);
    },
  };
}
/** Points of an arc, degrees counted from the right against the clock. */
const arc = (x, y, r, from, to, n = 18) => Array.from({ length: n + 1 }, (_, i) => { const a = (from + (to - from) * i / n) * RAD; return [x + Math.cos(a) * r, y + Math.sin(a) * r]; });
/** Rays from a point, cut off at a circle. */
const rays = (d, n, x, y, r0, r1, from, to, color, layer) => { for (let i = 0; i < n; i++) { const a = (from + (to - from) * (i + 0.5) / n) * RAD, half = (to - from) / n * RAD * 0.25; d.cut([[x + Math.cos(a - half) * r0, y + Math.sin(a - half) * r0], [x + Math.cos(a - half) * r1, y + Math.sin(a - half) * r1], [x + Math.cos(a + half) * r1, y + Math.sin(a + half) * r1], [x + Math.cos(a + half) * r0, y + Math.sin(a + half) * r0]], color, layer); } };

const PICTURES = {
  /** A lamp that keeps the night away in a cone. */
  LAMPS: { ground: '#232a4c', draw(d) {
    d.disc(0.95, CREAM, 2.5, 7, 1); d.disc(0.86, '#232a4c', 2.9, 7.25, 2);
    for (const [x, y] of [[-3.2, 7.6], [-1.6, 8], [0.9, 7.9], [3.4, 5.1], [-3.5, 5.4]]) d.box(0.14, 0.14, CREAM, x, y, 1, 0.78);
    d.cut([[-1.1, 5.3], [0.7, 5.3], [3.4, 1.9], [-3.8, 1.9]], '#e8a33d', 1);
    d.cut([[-0.75, 7], [0.35, 7], [1.15, 5.2], [-1.55, 5.2]], '#e8713a', 3);
    d.box(0.16, 3.2, CREAM, -0.2, 3.6, 2); d.cut(arc(-0.2, 1.9, 0.9, 0, 180), CREAM, 3);
  } },
  /** A record that goes down behind the houses like the sun once did. */
  RECORDS: { ground: '#e8713a', draw(d) {
    rays(d, 9, 0, 3.2, 3.1, 5.2, 8, 172, '#f0a04a', 1);
    d.cut(arc(0, 3.2, 2.9, 0, 180, 30), INK, 2);
    for (const r of [2.5, 2.1, 1.7]) d.cut([...arc(0, 3.2, r, 0, 180, 24), ...arc(0, 3.2, r - 0.05, 180, 0, 24)], '#5a4a78', 3);
    d.cut(arc(0, 3.2, 1.15, 0, 180, 20), '#ffd27a', 3); d.cut(arc(0, 3.2, 0.2, 0, 180, 8), INK, 4);
    [[-3.6, 0.9], [-2.7, 1.5], [-1.8, 0.8], [-0.7, 1.2], [0.4, 0.7], [1.4, 1.4], [2.5, 0.9], [3.5, 1.3]].forEach(([x, h], i) => d.box(1.05, h, i % 2 ? '#6a3a5a' : '#7f4460', x, 2.1 + h / 2, 5));
  } },
  /** The tram on its cable, over the roofs. */
  'MODEL TRAINS': { ground: '#1f6f6a', draw(d) {
    d.disc(1.7, '#ffd27a', 1.6, 5.9, 1);
    d.box(8.2, 0.07, INK, 0, 7.35, 3, 0.05); d.box(8.2, 0.24, INK, 0, 3.55, 3);
    for (const x of [-3, 0, 3]) d.box(0.3, 1.9, INK, x, 2.6, 2);
    for (const x of [-1.5, 1.5]) d.cut([...arc(x, 1.9, 1.35, 0, 180), [x - 1.5, 1.9], [x - 1.5, 3.5], [x + 1.5, 3.5], [x + 1.5, 1.9]], '#17504e', 1);
    d.box(4.4, 1.5, CREAM, -0.4, 4.75, 4); d.box(4.6, 0.5, '#b8383a', -0.4, 4.05, 5); d.box(4.8, 0.24, '#b8383a', -0.4, 5.6, 5); d.box(0.1, 1.6, INK, -0.4, 6.5, 4);
    for (let i = 0; i < 4; i++) d.box(0.78, 0.72, '#e8a33d', -1.97 + i * 1.05, 4.92, 5);
  } },
  /** An open book from which a street climbs. */
  BOOKS: { ground: '#6a3a5a', draw(d) {
    rays(d, 7, 0, 3.4, 1.2, 4.9, 25, 155, '#8a4a68', 1);
    [[-1.7, 1.5], [-0.85, 2.7], [0, 2], [0.85, 3.2], [1.7, 1.8]].forEach(([x, h], i) => { d.box(0.8, h, ['#e8713a', '#ffd27a', '#2f9c92', CREAM, '#e0527a'][i], x, 3.5 + h / 2, 2); for (let y = 4; y < 3.3 + h; y += 0.7) d.box(0.3, 0.34, INK, x, y, 3); });
    for (const s of [-1, 1]) { d.cut([[0, 2.1], [s * 1.6, 2.6], [s * 3.5, 2.3], [s * 3.5, 3.9], [s * 1.6, 4.2], [0, 3.7]], CREAM, 4); for (let i = 0; i < 3; i++) d.box(2.1, 0.09, '#b9a88a', s * 2, 2.9 + i * 0.36, 5, s * -0.03); d.cut([[0, 1.9], [s * 3.7, 2.05], [s * 3.7, 2.35], [0, 2.15]], INK, 3); }
  } },
  /** The second sun comes up out of a cup. */
  'SECOND SUN CAFE': { ground: '#e8a33d', draw(d) {
    rays(d, 11, -0.3, 4.6, 2.2, 4.1, 0, 180, '#f3c878', 1);
    d.cut(arc(-0.3, 4.6, 1.9, 0, 180, 26), '#d9482f', 2);
    d.cut([[-2.5, 4.6], [1.9, 4.6], [1.65, 3.2], [1, 2.5], [-1.6, 2.5], [-2.25, 3.2]], CREAM, 4);
    d.cut([...arc(2.05, 3.8, 0.85, -80, 80), ...arc(2.05, 3.8, 0.5, 80, -80)], CREAM, 3);
    d.box(4.6, 0.2, '#6b2f26', -0.3, 4.6, 5); d.cut([[-3, 2.35], [2.4, 2.35], [1.8, 2], [-2.4, 2]], CREAM, 5);
  } },
};
export const POSTERS = Object.keys(PICTURES);

function mural(p, shop) {
  const { ground, draw } = PICTURES[shop] ?? PICTURES.LAMPS;
  p.box(W, H, 0.12, FRAME, [0, H / 2, 0.06], { finish: 'gloss' });
  p.box(W - 0.4, H - 0.4, 0.04, ground, [0, H / 2, 0.13], { finish: LIT });
  draw(painter(p));
  p.box(W - 0.4, 1.7, 0.04, INK, [0, 1.05, 0.44], { finish: LIT });
  p.words(shop, W - 0.9, 2, [0, 1.05, 0.48], { color: '#ffe2b0', limit: 20 });
  return p;
}

export function createMurals(app) {
  const batch = app.use('core.batch'), body = (kit, data) => mural(batch.parts(kit), data.shop);
  app.props.model('hub:mural', {
    build(kit, data, prop) { return prop ? batch.put(prop, () => body(kit, data), `mural|${data.shop}`) : body(kit, data).build(); },
    dispose(view, prop) { batch.drop(prop.id); },
  });
}
