// Everything printed on a thing of ours, on one sheet and in one draw call. Owner: W16.4.
export const INK = { ink: '#0d1020', well: '#080a15', bulb: '#ffd27a', hot: '#fff3cf', rose: '#ff4f7b', teal: '#38d6c4', paper: '#f5ecdd', dim: '#c6bdb6', brass: '#b98a45', phosphor: '#8ff5df', ember: '#ff7a3d', dark: '#2a1408' };
const FACES = ['400 40px Bungee', '700 40px "Barlow Condensed"', '600 40px "Barlow Condensed"', '400 40px VT323'];

/** One line of text, no wider than `wide`. y is its middle. */
export function print(g, words, x, y, size, color, { font = '"Barlow Condensed"', weight = 700, align = 'left', wide = 0 } = {}) {
  g.font = `${weight} ${size}px ${font}, "Arial Narrow", sans-serif`; g.textAlign = align; g.textBaseline = 'middle'; g.fillStyle = color;
  if (wide) g.fillText(words, x, y, wide); else g.fillText(words, x, y);
}

/** The letters of a canvas come late in a world without signs: paints now, and once more when they are there. */
export function whenFonts(paint) {
  paint();
  if (!FACES.every(f => document.fonts.check(f))) Promise.all(FACES.map(f => document.fonts.load(f, 'A0'))).then(paint, () => {});
}

/**
 * Plates { w, h, at, lean, turn, paint(g, w, h) } in metres, painted side by side on one canvas; `at` is the middle of a plate, lean tips it back.
 * Returns one mesh. px: pixels per metre.
 */
export function plates(app, list, { px = 480, across = 1024, glow = 0.3 } = {}) {
  const { THREE } = app.engine, canvas = document.createElement('canvas'), spots = [];
  let x = 0, y = 0, row = 0;
  for (const p of list) {
    const w = Math.min(across, Math.round(p.w * px)), h = Math.round(p.h * px);
    if (x + w > across) { x = 0; y += row + 4; row = 0; }
    spots.push([x, y, w, h]);
    x += w + 4; row = Math.max(row, h);
  }
  canvas.width = across; canvas.height = y + row;
  const g = canvas.getContext('2d'), map = new THREE.CanvasTexture(canvas), position = [], normal = [], uv = [], index = [], v = new THREE.Vector3(), e = new THREE.Euler();
  map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8;
  whenFonts(() => {
    list.forEach((p, i) => { const [sx, sy, w, h] = spots[i]; g.save(); g.beginPath(); g.rect(sx, sy, w, h); g.clip(); g.translate(sx, sy); p.paint(g, w, h); g.restore(); });
    map.needsUpdate = true;
  });
  list.forEach((p, i) => {
    const [sx, sy, w, h] = spots[i];
    e.set(-(p.lean ?? 0), p.turn ?? 0, 0, 'YXZ');
    for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      v.set(a * p.w / 2, b * p.h / 2, 0).applyEuler(e); position.push(v.x + p.at[0], v.y + p.at[1], v.z + p.at[2]);
      v.set(0, 0, 1).applyEuler(e); normal.push(v.x, v.y, v.z);
      uv.push((sx + (a + 1) / 2 * w) / across, 1 - (sy + (1 - b) / 2 * h) / canvas.height);
    }
    index.push(...[0, 1, 2, 0, 2, 3].map(n => n + i * 4));
  });
  const geo = new THREE.BufferGeometry();
  for (const [name, data, n] of [['position', position, 3], ['normal', normal, 3], ['uv', uv, 2]]) geo.setAttribute(name, new THREE.Float32BufferAttribute(data, n));
  geo.setIndex(index);
  const mesh = new THREE.Mesh(geo, app.engine.material({ map, rough: 0.8, glow: '#ffffff', glowPower: glow, rim: 0 }));
  mesh.castShadow = false;
  return mesh;
}
