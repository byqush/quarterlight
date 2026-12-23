// W11.2: the four stalls of the market. What lies on them is what is really for sale today, with its price beside it.
// A stall is melted into a handful of draw calls: every surface is made one of five finishes, and all its labels share one picture.
import { STALL, STALL_LOOKS } from '../shared/props-shops.js';
import { press } from './models/press.js';
import { counter, nameBoard } from './models/stand.js';
import { createCounter } from './counter.js';

const SEEN = 80, READ = 34, DRESSED = 55;        // metres from which a stall, its labels and its figures are drawn
const PX = 620, SHEET = 1024;                    // pixels per metre of a label, width of the sheet they share
const TOP = 0.95, SHELF = 1.5;                   // the counter and the shelf at the back wall, which belongs to the city
const BRASS = { color: '#b98a45', metal: 0.75, rough: 0.33 }, WOOD = { color: '#7a4a32' }, DUSK = { color: '#241a38' }, PAPER = { color: '#f5ecdd' }, WARM = { color: '#ffdf9e', glow: true, glowPower: 1.5 };
const FIGURES = 4, SKIN = '#cdb9a5';

// ── labels ────────────────────────────────────────────────────────────────
const FACES = ["600 20px 'Barlow Condensed'", "700 20px 'Barlow Condensed'", "400 20px 'Bungee'"], SPARE = "'Arial Narrow', sans-serif";
const line = (g, text, x, y, size, color, { font = 'Barlow', weight = 700, align = 'left', wide = Infinity } = {}) => {
  g.font = `${weight} ${size}px '${font}', ${SPARE}`; g.fillStyle = color; g.textAlign = align; g.textBaseline = 'middle';
  if (wide < Infinity) g.fillText(text, x, y, wide); else g.fillText(text, x, y);       // an endless width would draw nothing
};
function coin(g, x, y, r) {
  for (const [k, c] of [[1, '#a2762b'], [0.82, '#e8a93a'], [0.5, '#a2762b'], [0.36, '#e8a93a']]) { g.fillStyle = c; g.beginPath(); g.arc(x, y, r * k, 0, 7); g.fill(); }
}
function amount(g, price, right, y, size) {
  const text = price.toLocaleString('en-US');
  line(g, text, right, y, size, '#2a1408', { align: 'right', font: 'Barlow Condensed' });
  coin(g, right - g.measureText(text).width - size * 0.55, y - size * 0.03, size * 0.36);
}
/** Splits a name over two lines when one would be too narrow. */
function folded(g, text, wide, size) {
  g.font = `700 ${size}px 'Barlow Condensed', ${SPARE}`;
  if (g.measureText(text).width <= wide) return [text];
  const words = text.split(' ');
  let best = [text], least = Infinity;
  for (let i = 1; i < words.length; i++) {
    const pair = [words.slice(0, i).join(' '), words.slice(i).join(' ')], w = Math.max(...pair.map(t => g.measureText(t).width));
    if (w < least) { least = w; best = pair; }
  }
  return best;
}
const PAINT = {
  /** The tag of one thing: its name, and the price as large as it goes. */
  price(g, w, h, { name, price, gone }) {
    g.fillStyle = gone ? '#cfc4b8' : '#f8efdf'; g.fillRect(0, 0, w, h);
    g.fillStyle = gone ? '#ff4f7b' : '#ff7a3d'; g.fillRect(0, 0, w, h * 0.07);
    const size = h * 0.24, rows = folded(g, name, w * 0.92, size);
    rows.forEach((text, i) => line(g, text, w / 2, h * (rows.length > 1 ? 0.21 : 0.28) + i * size * 0.95, size, '#3a2738', { font: 'Barlow Condensed', align: 'center', wide: w * 0.92 }));
    if (gone) { line(g, 'SOLD OUT', w / 2, h * 0.76, h * 0.27, '#a3163f', { font: 'Barlow Condensed', align: 'center', wide: w * 0.92 }); return; }
    const big = h * (rows.length > 1 ? 0.4 : 0.48), text = price.toLocaleString('en-US');
    g.font = `700 ${big}px 'Barlow Condensed', ${SPARE}`;
    amount(g, price, w / 2 + (g.measureText(text).width + big * 0.9) / 2, h * (rows.length > 1 ? 0.78 : 0.7), big);
  },
  /** What one figure wears, with prices. */
  list(g, w, h, { rows }) {
    g.fillStyle = '#f8efdf'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#ff7a3d'; g.fillRect(0, 0, w, h * 0.04);
    const step = h * 0.94 / Math.max(2, rows.length), size = Math.min(step * 0.62, h * 0.27);
    rows.forEach(({ name, price }, i) => {
      const y = h * 0.05 + step * (i + 0.5) + (rows.length < 2 ? step * 0.5 : 0);
      g.font = `700 ${size}px 'Barlow Condensed', ${SPARE}`;
      const room = g.measureText(price.toLocaleString('en-US')).width + size * 1.5;
      line(g, name, w * 0.04, y, size, '#3a2738', { font: 'Barlow Condensed', wide: w * 0.92 - room });
      amount(g, price, w * 0.96, y, size);
    });
  },
  /** A card with a few words: first line large. */
  note(g, w, h, { lines, back = '#0d1020', color = '#ffd27a' }) {
    g.fillStyle = '#b98a45'; g.fillRect(0, 0, w, h);
    g.fillStyle = back; g.fillRect(h * 0.045, h * 0.045, w - h * 0.09, h - h * 0.09);
    const all = lines.length + 0.5, step = h * 0.86 / all;
    lines.forEach((text, i) => line(g, text, w / 2, h * 0.07 + step * (i ? i + 1 : 0.75), step * (i ? 0.68 : 0.95), i ? '#f5ecdd' : color, { font: i ? 'Barlow Condensed' : 'Bungee', weight: i ? 600 : 400, align: 'center', wide: w * 0.88 }));
  },
};

/** Paints labels { kind, w, h, at, lean, turn, ... } (metres, the middle of the card) on one sheet and returns one mesh for all of them. */
export function labels(app, list) {
  if (!list.length) return null;
  const { THREE } = app.engine, canvas = document.createElement('canvas'), spots = [];
  let x = 0, y = 0, row = 0;
  for (const l of list) {
    const w = Math.min(SHEET, Math.round(l.w * PX)), h = Math.round(l.h * PX);
    if (x + w > SHEET) { x = 0; y += row + 2; row = 0; }
    spots.push({ x, y, w, h });
    x += w + 2; row = Math.max(row, h);
  }
  canvas.width = SHEET; canvas.height = y + row;
  const g = canvas.getContext('2d'), position = [], normal = [], uv = [], index = [], v = new THREE.Vector3(), e = new THREE.Euler();
  const paint = () => list.forEach((l, i) => {
    const s = spots[i];
    g.save(); g.beginPath(); g.rect(s.x, s.y, s.w, s.h); g.clip(); g.translate(s.x, s.y);
    PAINT[l.kind](g, s.w, s.h, l);
    g.restore();
  });
  paint();
  list.forEach((l, i) => {
    const s = spots[i];
    e.set(-(l.lean ?? 0), l.turn ?? 0, 0, 'YXZ');
    for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      v.set(a * l.w / 2, b * l.h / 2, 0).applyEuler(e); position.push(v.x + l.at[0], v.y + l.at[1], v.z + l.at[2]);
      v.set(0, 0, 1).applyEuler(e); normal.push(v.x, v.y, v.z);
      uv.push((s.x + (a + 1) / 2 * s.w) / SHEET, 1 - (s.y + (1 - b) / 2 * s.h) / canvas.height);
    }
    index.push(...[0, 1, 2, 0, 2, 3].map(n => n + i * 4));
  });
  const geo = new THREE.BufferGeometry(), map = new THREE.CanvasTexture(canvas);
  for (const [name, data, n] of [['position', position, 3], ['normal', normal, 3], ['uv', uv, 2]]) geo.setAttribute(name, new THREE.Float32BufferAttribute(data, n));
  geo.setIndex(index);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  if (!FACES.every(f => document.fonts.check(f))) Promise.all(FACES.map(f => document.fonts.load(f))).then(() => { paint(); map.needsUpdate = true; }, () => {});       // in a world without a single sign the fonts arrive after the labels
  return new THREE.Mesh(geo, app.engine.material({ map, rough: 0.9, glow: '#ffffff', glowPower: 0.12, rim: 0 }));       // a little light of their own keeps them readable at night
}

// ── what stands around ────────────────────────────────────────────────────
const put = (object, at, yaw = 0, scale = 1) => { object.position.set(...at); object.rotation.y = yaw; object.scale.setScalar(scale); return object; };

/** An enamel shade on a cord; the awning hangs at 3 m. */
export function lamp(kit, x, z, color, { top = 3, y = 2.42 } = {}) {
  const shade = kit.lathe([[0.03, 0.2], [0.05, 0.13], [0.2, 0.02], [0.21, 0]], kit.mat({ color }));
  return kit.group(kit.box(0.014, top - y - 0.18, 0.014, kit.mat(DUSK), [x, (top + y + 0.18) / 2, z], { bevel: 0 }), put(shade, [x, y, z]), kit.cyl(0.17, 0.17, 0.012, kit.mat(WARM), [x, y + 0.02, z], 14), kit.ball(0.07, kit.mat(WARM), [x, y, z]));
}
/** The brass box that takes the money. Nobody watches it: people here pay. */
export function till(kit) {
  const brass = kit.mat(BRASS), dark = kit.mat(DUSK);
  return kit.group(kit.box(0.42, 0.1, 0.34, dark, [0, 0.05, 0]), kit.box(0.38, 0.2, 0.3, brass, [0, 0.2, 0]), kit.box(0.3, 0.14, 0.2, brass, [0, 0.36, -0.03]), kit.box(0.24, 0.09, 0.012, kit.mat(DUSK), [0, 0.37, 0.075], { bevel: 0 }),
    kit.box(0.09, 0.03, 0.014, kit.mat({ color: '#ffd27a', glow: true, glowPower: 1.5 }), [0, 0.37, 0.083], { bevel: 0 }), kit.box(0.3, 0.02, 0.012, dark, [0, 0.14, 0.152], { bevel: 0 }), kit.cyl(0.018, 0.018, 0.14, kit.mat(WOOD), [0.22, 0.3, 0], 8), kit.ball(0.03, kit.mat({ color: '#a43f3a' }), [0.22, 0.38, 0]));
}
function suitcase(kit, color, w = 0.62, h = 0.4) {
  const strap = kit.mat(WOOD), out = kit.group(kit.box(w, h, 0.2, kit.mat({ color }), [0, h / 2, 0], { bevel: 0.03 }), kit.box(0.14, 0.03, 0.03, strap, [0, h + 0.045, 0]));
  for (const x of [-1, 1]) out.add(kit.box(0.045, h + 0.014, 0.214, strap, [x * w * 0.3, h / 2, 0], { bevel: 0.004 }), kit.box(0.02, 0.05, 0.03, strap, [x * 0.06, h + 0.02, 0]), kit.box(0.05, 0.05, 0.02, kit.mat(BRASS), [x * w * 0.3, h * 0.72, 0.108]));
  return out;
}
function umbrella(kit, color) {
  return kit.group(kit.cyl(0.012, 0.012, 0.9, kit.mat(WOOD), [0, 0.45, 0], 6), kit.cyl(0.075, 0.012, 0.56, kit.mat({ color }), [0, 0.36, 0], 8), kit.tube([[0, 0.88, 0], [0, 0.97, 0], [0.06, 1.0, 0], [0.09, 0.94, 0]], 0.016, kit.mat(WOOD)));
}
function hatbox(kit, r, h, color, band) {
  return kit.group(kit.cyl(r, r, h, kit.mat({ color }), [0, h / 2, 0], 18), kit.cyl(r + 0.012, r + 0.012, h * 0.24, kit.mat({ color: band }), [0, h * 0.9, 0], 18));
}
/** Small flags from one post to the other, with a gap for the name of the stall. */
function bunting(kit, colors) {
  const { THREE } = kit, out = kit.group(), n = 15, sag = u => 2.92 - Math.sin(u * Math.PI) * 0.1;
  for (let i = 0; i < n; i++) {
    const u = (i + 0.5) / n, x = -3 + u * 6, y = sag(u);
    if (Math.abs(x) < 1.95) continue;
    const shape = new THREE.BufferGeometry();
    shape.setAttribute('position', new THREE.Float32BufferAttribute([x - 0.13, y, 1.42, x, y - 0.26, 1.42, x + 0.13, y, 1.42], 3));
    shape.setAttribute('normal', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 0, 0, 1], 3));
    shape.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 0, 0, 0, 0], 2));
    out.add(new THREE.Mesh(shape, kit.mat({ color: colors[i % colors.length] })));
  }
  return out;
}

export function create(eco) {
  const { app, looks, cards } = eco, { THREE } = app.engine;

  /** A real thing, no larger than room, standing at a place. Unlike looks.build it is not joined yet, so it melts into the stall. */
  function good(kit, item, at, room, { yaw = 0, meta = null } = {}) {
    const object = looks.has(item) ? looks.build(item, meta) : looks.fallback(cards.defOf(item)), box = new THREE.Box3().setFromObject(object), size = box.getSize(new THREE.Vector3());
    const k = Math.min(room / Math.max(size.y, 0.05), room * 1.15 / Math.max(size.x, size.z, 0.05), 1.7), holder = kit.group(object);
    object.position.y -= box.min.y;
    return put(holder, at, yaw, k);
  }

  /** Things in a row on the counter and the others on the shelf behind it, each with its tag. */
  function twoRows(kit, out, tags, goods, { front, room = 0.36, far = 0.62 }) {
    goods.forEach((g, i) => {
      const first = i < front, n = first ? front : goods.length - front, j = first ? i : i - front, name = cards.title(g.item);
      const x = first ? -1.82 + j * (3.05 / Math.max(1, n - 1)) : (j - (n - 1) / 2) * (4.5 / n);
      if (!g.gone) out.add(good(kit, g.item, first ? [x, TOP, 0.78] : [x, SHELF, -1.9], first ? room : far, { yaw: (i % 2 ? 1 : -1) * 0.12 }));
      if (first) tags.push({ kind: 'price', name, ...g, w: 0.62, h: 0.34, at: [x, 0.67, 1.262] });
      else tags.push({ kind: 'price', name, ...g, w: 0.7, h: 0.36, at: [x, SHELF - 0.2, -1.475] });
    });
  }

  const FURNISH = {
    parts(kit, out, tags, goods, look) {
      out.add(put(counter(kit, { color: look.paint }), [0, 0, 1.2]), put(till(kit), [1.92, TOP, 0.84], -0.15), kit.box(3.5, 0.03, 0.4, kit.mat({ color: '#2f8f83' }), [-0.3, TOP + 0.012, 0.8], { bevel: 0.004 }));
      for (const [x, h] of [[-2.62, 0.5], [2.66, 0.42]]) {                 // bins of odds and ends beside the counter
        out.add(kit.cyl(0.25, 0.21, h, kit.mat({ color: x < 0 ? '#a43f3a' : '#33466b' }), [x, h / 2, 0.7], 14), kit.cyl(0.262, 0.262, 0.035, kit.mat(BRASS), [x, h, 0.7], 14));
        for (let i = 0; i < 7; i++) { const a = i * 2.4, r = 0.05 + (i % 3) * 0.06; out.add(kit.tube([[x + Math.cos(a) * r, h - 0.1, 0.7 + Math.sin(a) * r], [x + Math.cos(a) * r * 2.2, h + 0.18 + (i % 4) * 0.07, 0.7 + Math.sin(a) * r * 2.2]], 0.016 + (i % 3) * 0.006, kit.mat(i % 2 ? BRASS : { color: '#b9c3cc', metal: 0.75 }))); }
      }
      twoRows(kit, out, tags, goods, { front: 5 });
    },
    fireworks(kit, out, tags, goods, look) {
      out.add(put(counter(kit, { color: look.paint }), [0, 0, 1.2]), put(till(kit), [1.92, TOP, 0.84], -0.15), bunting(kit, ['#ff4f7b', '#ffd27a', '#38d6c4', '#f5ecdd', '#ff7a3d']));
      for (const x of [-2.66, 2.66]) {                                      // a tub of long rockets on each side
        out.add(kit.cyl(0.26, 0.22, 0.46, kit.mat(WOOD), [x, 0.23, 0.7], 12), kit.cyl(0.268, 0.258, 0.04, kit.mat(BRASS), [x, 0.36, 0.7], 12));
        for (let i = 0; i < 5; i++) {
          const a = i * 1.256 + x, color = ['#ff4f7b', '#ffd27a', '#38d6c4', '#ff7a3d', '#d58bff'][i], tip = kit.group(kit.cyl(0.012, 0.012, 1, kit.mat(WOOD), [0, 0.5, 0], 5), kit.cyl(0.05, 0.05, 0.28, kit.mat({ color }), [0, 1.05, 0], 9), kit.cyl(0, 0.065, 0.12, kit.mat(PAPER), [0, 1.25, 0], 9));
          put(tip, [x + Math.cos(a) * 0.11, 0.1, 0.7 + Math.sin(a) * 0.11]);
          tip.rotation.set(Math.sin(a) * 0.17, 0, -Math.cos(a) * 0.17);
          out.add(tip);
        }
      }
      twoRows(kit, out, tags, goods, { front: 4, room: 0.42, far: 0.72 });
    },
    hatstand(kit, out, tags, goods, look, figures) {
      const paint = kit.mat({ color: look.paint }), brass = kit.mat(BRASS);
      out.add(kit.box(4.7, 0.18, 1.05, paint, [-0.3, 0.09, 0.72]), kit.box(4.74, 0.03, 1.09, brass, [-0.3, 0.185, 0.72]), kit.box(4.6, 0.02, 0.98, kit.mat({ color: '#7a2446' }), [-0.3, 0.205, 0.72], { bevel: 0 }));
      out.add(kit.box(0.6, 0.92, 0.5, paint, [2.45, 0.46, 0.85]), kit.box(0.68, 0.06, 0.58, kit.mat(WOOD), [2.45, 0.95, 0.85]), put(till(kit), [2.45, 0.98, 0.85], -0.2));
      const colors = [['#d9483b', '#f5ecdd'], ['#2f8f83', '#ffd27a'], ['#f5ecdd', '#a43f5f'], ['#5b3f8c', '#ffd27a'], ['#e8a33d', '#24344d']];
      for (let i = 0; i < 8; i++) {                                         // hat boxes on the shelf
        const x = -2.45 + i * 0.7, [a, b] = colors[i % 5], r = 0.22 + (i * 7 % 3) * 0.03, h = 0.24 + (i * 5 % 3) * 0.05;
        out.add(put(hatbox(kit, r, h, a, b), [x, SHELF, -1.9]));
        if (i % 3 === 1) out.add(put(hatbox(kit, r * 0.78, h * 0.8, b, colors[(i + 2) % 5][0]), [x + 0.03, SHELF + h * 1.02, -1.9]));
      }
      dress(kit, out, tags, goods, figures);
    },
    lost(kit, out, tags, goods, look) {
      const g = goods[0], brass = kit.mat(BRASS), velvet = kit.mat({ color: '#7a2446' });
      out.add(put(counter(kit, { color: look.paint }), [0, 0, 1.2]), put(till(kit), [1.9, TOP, 0.84], -0.15));
      out.add(kit.cyl(0.4, 0.45, 0.1, kit.mat(DUSK), [0, TOP + 0.05, 0.78], 22), kit.cyl(0.41, 0.41, 0.025, brass, [0, TOP + 0.11, 0.78], 22), kit.cyl(0.29, 0.33, 0.07, velvet, [0, TOP + 0.15, 0.78], 20));
      if (g && !g.gone) out.add(good(kit, g.item, [0, TOP + 0.185, 0.78], 0.6));
      out.add(put(kit.lathe([[0.36, 0], [0.36, 0.5], [0.3, 0.68], [0.17, 0.8], [0, 0.84]], kit.mat({ color: '#d5ecf5', opacity: 0.3 })), [0, TOP + 0.12, 0.78]), kit.ball(0.03, brass, [0, TOP + 0.985, 0.78]));
      const said = g && !g.gone ? { kind: 'price', name: cards.title(g.item), price: g.price, w: 0.62, h: 0.3 } : { kind: 'note', lines: ['GONE', 'Somebody found it today.', 'The next one comes at midnight.'], w: 0.78, h: 0.34 };
      tags.push({ ...said, at: [0, 0.6, 1.275] });
      // what else people leave behind; none of it is for sale, somebody may come back for it
      out.add(put(suitcase(kit, '#8a4a32'), [-1.5, TOP, 0.75], 0.2), put(suitcase(kit, '#2f6f73', 0.5, 0.3), [-1.45, TOP + 0.405, 0.74], -0.12), put(umbrella(kit, '#d9483b'), [-2.72, 0.12, 0.72], 0.4), put(umbrella(kit, '#33466b'), [-2.6, 0.12, 0.62], 2), put(umbrella(kit, '#e8a33d'), [-2.62, 0.12, 0.82], 4));
      out.add(kit.cyl(0.19, 0.16, 0.5, brass, [-2.65, 0.25, 0.72], 14), put(suitcase(kit, '#33466b', 0.7, 0.46), [2.7, 0, 0.62], -0.35));
      out.add(kit.cyl(0.1, 0.12, 0.02, brass, [1.2, TOP + 0.02, 0.9], 14), kit.ball(0.075, brass, [1.2, TOP + 0.04, 0.9]), kit.cyl(0.014, 0.014, 0.05, brass, [1.2, TOP + 0.13, 0.9], 6));            // the bell to ring for somebody
      const shelf = [['#a43f3a', 0.62], ['#5b3f8c', 0.5], ['#8a4a32', 0.7], ['#2f8f83', 0.55], ['#33466b', 0.62]];
      shelf.forEach(([color, w], i) => out.add(put(suitcase(kit, color, w, 0.34 + (i % 2) * 0.1), [-2.1 + i * 1.05, SHELF, -1.9], (i % 2 ? 1 : -1) * 0.1)));
    },
  };

  // ── clothes on figures ──────────────────────────────────────────────────
  const CLASH = [['top', 'outer'], ['outer', 'back']];                       // these two would hide each other
  /** Hands things out so that every figure wears as much as possible without one hiding the other. */
  function outfits(goods) {
    const sets = Array.from({ length: FIGURES }, () => new Map()), over = [];
    for (const g of goods) {
      const { slot } = cards.defOf(g.item), fits = set => !set.has(slot) && !CLASH.some(pair => pair.includes(slot) && pair.some(other => set.has(other)));
      const set = sets.filter(fits).sort((a, b) => a.size - b.size)[0];
      if (set) set.set(slot, g); else over.push(g);
    }
    return { sets, over };
  }
  const drawn = def => !!def?.slot && Array.isArray(def.data?.colors) && !!app.avatars.pieceOf?.(def.id);

  function dress(kit, out, tags, goods, figures) {
    const { sets, over } = outfits(goods.filter(g => drawn(cards.defOf(g.item)))), rest = [...over, ...goods.filter(g => !drawn(cards.defOf(g.item)))];
    const list = rows => ({ kind: 'list', rows: rows.map(g => ({ name: cards.title(g.item), price: g.price })), w: 1.02, h: 0.34 });
    sets.forEach((set, i) => {
      const x = -2.02 + i * 1.14;
      if (set.size) {
        const worn = Object.fromEntries([...set].map(([slot, g]) => [slot, { id: g.item, c: cards.defOf(g.item).data.colors.slice(0, 3), f: null }]));
        const figure = app.avatars.create({ mannequin: true, skin: SKIN, worn });
        put(figure.object, [x, 0.21, 0.68], Math.PI + (i - 1.5) * -0.13);
        figures.push(figure);
        out.add(kit.cyl(0.27, 0.29, 0.03, kit.mat(BRASS), [x, 0.215, 0.68], 18));
        tags.push({ ...list([...set.values()]), at: [x, 0.17, 1.285], lean: 0.05 });
      } else for (const g of rest.splice(0, 1)) {                            // things no figure can wear lie on a stand
        out.add(kit.cyl(0.2, 0.24, 0.8, kit.mat({ color: '#5b3f8c' }), [x, 0.6, 0.68], 16), good(kit, g.item, [x, 1, 0.68], 0.55));
        tags.push({ ...list([g]), at: [x, 0.17, 1.285], lean: 0.05 });
      }
    });
    if (!goods.length) tags.push({ kind: 'note', lines: ['CLOSED TODAY', 'The delivery is late.', 'Come back tomorrow.'], w: 1.3, h: 0.55, at: [-0.3, 1.15, 0.9] });
  }

  // ── the prop ────────────────────────────────────────────────────────────
  function empty(view) {
    for (const f of view.userData.figures) f.dispose();
    for (const child of [...view.children]) app.engine.dispose(child);
  }
  function fill(view, kit, data) {
    const look = STALL_LOOKS[data.stall] ?? STALL_LOOKS.parts, parts = kit.group(), tags = [], figures = [];
    (FURNISH[data.stall] ?? FURNISH.parts)(kit, parts, tags, data.goods, look, figures);
    parts.add(put(nameBoard(kit, look.title.toUpperCase(), { color: look.light }), [0, 2.45, 1.35]), lamp(kit, -1.25, 0.55, look.paint), lamp(kit, 1.25, 0.55, look.paint));
    const body = press(kit, parts), cards2 = labels(app, tags);
    for (const f of figures) view.add(f.object);
    view.add(body);
    if (cards2) view.add(cards2);
    Object.assign(view.userData, { body, tags: cards2, figures, calm: false });
  }

  app.props.model(STALL, {
    build(kit, data) {
      const view = kit.group();
      view.userData.figures = [];
      fill(view, kit, data);
      return view;
    },
    data(view, prop) {
      empty(view);
      fill(view, app.props.kit, prop.data);
      app.engine.lit(view);
    },
    update(view, prop) {
      const u = view.userData, at = app.engine.camera.position, d = Math.hypot(at.x - prop.x, at.y - prop.y, at.z - prop.z);
      if (!u.calm) {                             // only the large matt shape throws a shadow: small shining things do not need one
        u.calm = true;
        let most = null;
        view.traverse(o => { if (o.isMesh) { o.castShadow = false; if (o.parent === u.body && !o.material.transparent && (!most || o.geometry.attributes.position.count > most.geometry.attributes.position.count)) most = o; } });
        if (most) most.castShadow = true;
      }
      u.body.visible = d < SEEN;
      if (u.tags) u.tags.visible = d < READ;
      for (const f of u.figures) f.object.visible = d < DRESSED;
    },
    dispose(view) { for (const f of view.userData.figures) f.dispose(); },
  });

  createCounter(eco, { press, labels, till, lamp, good });
  return {};
}
