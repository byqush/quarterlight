// W11.4: the swap board as it stands in the street: cork in a frame of walnut and brass, a long lamp above it, and up to twelve slips of paper with
// the newest offers. All slips are one shape with one painted picture, so a full board costs one draw call more than an empty one.
import { BOARD, TELL } from '../../shared/rules.js';
import { SLIPS, SWAP_BOARD } from '../../shared/props-board.js';
import { nameBoard } from './stand.js';

const COLS = 6, ROWS = SLIPS / COLS;
const CELL = [0.655, 0.735], PX = [256, 288];    // one slip with the air around it, in metres and in pixels
const CORK = { w: 4.0, h: 1.5, y: 1.42, z: 0.022 };
const NEAR = 45, AGAIN_MS = 1500;                // metres and ms: who is far away does not ask for every change
const PATIENCE = 6000;                           // ms to wait for the picture of a thing
const PAPERS = ['#ddd3c4', '#d9cbab', '#d6cdc7', '#cfcab4'], INK = '#2a1f2e', FADED = '#4d3d42';
const FACE = "'Barlow', 'Segoe UI', sans-serif", TIGHT = "'Barlow Condensed', 'Barlow', sans-serif", SIGN = "'Bungee', 'Barlow', sans-serif";

/** Always the same small disorder: every place on the board has its own angle. */
const wobble = (i, salt) => { const v = Math.sin((i + 1) * 127.1 + salt * 311.7) * 43758.5453; return (v - Math.floor(v)) * 2 - 1; };

// ── painting ──────────────────────────────────────────────────────────────
function corkTexture(THREE) {
  const c = document.createElement('canvas'), g = c.getContext('2d');
  c.width = 1024; c.height = 384;
  g.fillStyle = '#8f7458';
  g.fillRect(0, 0, c.width, c.height);
  const tones = ['#a88b6b', '#7d624a', '#6c523f', '#bb9f7e', '#8c7053', '#543c30'];
  for (let i = 0; i < 5200; i++) {
    g.fillStyle = tones[i % tones.length];
    g.globalAlpha = 0.28 + 0.3 * Math.abs(wobble(i, 1));
    g.beginPath();
    g.ellipse((wobble(i, 2) + 1) * 512, (wobble(i, 3) + 1) * 192, 1.5 + 3.5 * Math.abs(wobble(i, 4)), 1 + 2 * Math.abs(wobble(i, 5)), wobble(i, 6) * 3, 0, 7);
    g.fill();
  }
  g.globalAlpha = 1;
  const edge = g.createLinearGradient(0, 0, 0, c.height);                   // the lamp hangs above, the lower edge gets less of it
  edge.addColorStop(0, 'rgba(255, 214, 150, 0.22)'); edge.addColorStop(0.45, 'rgba(60, 30, 20, 0)'); edge.addColorStop(1, 'rgba(40, 18, 14, 0.38)');
  g.fillStyle = edge;
  g.fillRect(0, 0, c.width, c.height);
  return finish(THREE, c);
}
function finish(THREE, canvas) {
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  t.userData.shared = true;                      // all boards show the same picture; it is kept between two worlds
  return t;
}

/** Breaks a title into at most two lines that fit; the second one ends in dots when it has to. */
function lines(g, text, width) {
  const words = text.split(' ');
  let first = words.shift();
  while (words.length && g.measureText(`${first} ${words[0]}`).width <= width) first += ` ${words.shift()}`;
  let second = words.join(' ');
  if (g.measureText(second).width > width) { while (second && g.measureText(`${second}…`).width > width) second = second.slice(0, -1).trimEnd(); second += '…'; }
  return second ? [first, second] : [first];
}
function paper(g, i, color) {
  const w = 208, h = 238;
  g.save();
  g.shadowColor = 'rgba(20, 8, 10, 0.6)'; g.shadowBlur = 12; g.shadowOffsetX = 3; g.shadowOffsetY = 8;
  g.fillStyle = color;
  g.beginPath();
  g.moveTo(-w / 2, -h / 2); g.lineTo(w / 2, -h / 2); g.lineTo(w / 2, h / 2 - 16); g.lineTo(w / 2 - 16, h / 2); g.lineTo(-w / 2, h / 2);
  g.closePath();
  g.fill();
  g.restore();
  const shade = g.createLinearGradient(0, -h / 2, 0, h / 2);
  shade.addColorStop(0, 'rgba(255, 255, 255, 0.35)'); shade.addColorStop(0.25, 'rgba(255, 255, 255, 0)'); shade.addColorStop(1, 'rgba(90, 50, 30, 0.16)');
  g.fillStyle = shade;
  g.fillRect(-w / 2, -h / 2, w, h - 16);
  g.fillStyle = '#b3a184';                       // the folded corner
  g.beginPath(); g.moveTo(w / 2, h / 2 - 16); g.lineTo(w / 2 - 16, h / 2 - 16); g.lineTo(w / 2 - 16, h / 2); g.closePath(); g.fill();
}
function pin(g, color) {
  g.save();
  g.shadowColor = 'rgba(20, 8, 10, 0.55)'; g.shadowBlur = 4; g.shadowOffsetX = 2; g.shadowOffsetY = 5;
  g.fillStyle = color;
  g.beginPath(); g.arc(0, -108, 10, 0, 7); g.fill();
  g.restore();
  g.fillStyle = 'rgba(255, 255, 255, 0.75)';
  g.beginPath(); g.arc(-3, -112, 3, 0, 7); g.fill();
}
function coin(g, x, y, r) {
  for (const [part, color] of [[1, '#a2762b'], [0.84, '#ffc757'], [0.56, '#a2762b'], [0.42, '#ffc757']]) { g.fillStyle = color; g.beginPath(); g.arc(x, y, r * part, 0, 7); g.fill(); }
}
const fmt = n => n.toLocaleString('en-US');

function drawOffer(g, i, { offer, title, tone, image }) {
  paper(g, i, PAPERS[Math.floor(Math.abs(wobble(i, 9)) * PAPERS.length) % PAPERS.length]);
  g.textAlign = 'center'; g.textBaseline = 'alphabetic';
  g.fillStyle = '#2b2038'; g.strokeStyle = tone; g.lineWidth = 5;          // a dark plate: pale things would vanish on the paper
  g.beginPath(); g.arc(0, -40, 59, 0, 7); g.fill(); g.stroke();
  if (image) g.drawImage(image, -54, -94, 108, 108);
  if (offer.qty > 1) {
    g.font = `700 32px ${TIGHT}`; g.textAlign = 'right'; g.fillStyle = INK;
    g.fillText(`×${fmt(offer.qty)}`, 95, -78);
    g.textAlign = 'center';
  }
  g.fillStyle = INK; g.font = `700 25px ${FACE}`;
  const text = lines(g, title, 190), top = text.length > 1 ? 41 : 53;
  text.forEach((l, n) => g.fillText(l, 0, top + n * 25));
  g.font = `700 40px ${TIGHT}`;
  const price = fmt(offer.price), wide = g.measureText(price).width;
  coin(g, -wide / 2 - 6, 95, 14);
  g.fillStyle = INK;
  g.fillText(price, 15, 109);
  pin(g, tone);
}
function drawNote(g, i) {
  paper(g, i, PAPERS[0]);
  g.textAlign = 'center'; g.textBaseline = 'alphabetic'; g.fillStyle = '#b0432a'; g.font = `400 27px ${SIGN}`;
  ['WHAT CAN', 'YOU', 'SPARE?'].forEach((l, n) => g.fillText(l, 0, -44 + n * 33));
  g.fillStyle = FADED; g.font = `700 22px ${FACE}`;
  ['Nothing hangs', 'here yet. Yours', 'could be first.'].forEach((l, n) => g.fillText(l, 0, 58 + n * 23));
  pin(g, '#ff4f7b');
}

// ── the slips: what they show, and when they are painted again ────────────
function createSlips(eco) {
  const { app, cards, pictures } = eco, { THREE } = app.engine, images = new Map();
  let canvas = null, texture = null, painted = '', next = 0, busy = false, stale = true, holder = null;

  /** The picture of a thing for a canvas. The pictures of the avatars arrive later, and only for images that are part of the page. */
  function load(item) {
    let found = images.get(item);
    if (found) return found;
    if (!holder) document.body.append(holder = app.ui.h('div', { hidden: true, 'aria-hidden': 'true' }));
    const img = pictures.picture(item, 124);
    holder.append(img);
    found = new Promise(done => {
      const end = ok => { clearTimeout(timer); img.remove(); if (!ok) images.delete(item); done(ok ? img : null); }, timer = setTimeout(end, PATIENCE, false);
      if (img.complete && img.naturalWidth) end(true);
      else { img.addEventListener('load', () => end(true), { once: true }); img.addEventListener('error', () => end(false), { once: true }); }
    });
    images.set(item, found);
    return found;
  }
  const tone = item => getComputedStyle(document.documentElement).getPropertyValue(`--${cards.defOf(item)?.rarity ?? 'common'}`).trim() || '#c6bdb6';

  function paint(list) {
    if (!canvas) { canvas = document.createElement('canvas'); canvas.width = COLS * PX[0]; canvas.height = ROWS * PX[1]; }
    const g = canvas.getContext('2d');
    g.clearRect(0, 0, canvas.width, canvas.height);
    for (let i = 0; i < (list.length || 1); i++) {
      const at = list.length ? i : 2;
      g.save();
      g.translate((at % COLS + 0.5) * PX[0], (Math.floor(at / COLS) + 0.5) * PX[1]);
      if (list.length) drawOffer(g, i, list[i]); else drawNote(g, at);
      g.restore();
    }
    if (texture) texture.needsUpdate = true;
  }

  async function refresh() {
    busy = true;
    stale = false;
    next = performance.now() + AGAIN_MS;
    try {
      const { offers } = await app.net.request('economy.offers', { sort: 'new' }), list = offers.slice(0, SLIPS), face = JSON.stringify(list.map(o => [o.id, o.item, o.qty, o.price]));
      if (face === painted) return;
      const found = await Promise.all(list.map(async offer => ({ offer, title: cards.title(offer.item), tone: tone(offer.item), image: await load(offer.item) })));
      paint(found);
      painted = found.every(f => f.image) ? face : '';                       // a picture that did not come may come the next time
    } catch (err) { app.log.debug('the swap board could not be read:', err.message); } finally { busy = false; }
  }
  app.net.on(TELL.offers, ({ place }) => { if (place === BOARD) stale = true; });
  app.bus.on('world:leave', () => { stale = true; });

  function geometry() {
    const position = [], normal = [], uv = [], index = [];
    for (let i = 0; i < SLIPS; i++) {
      const col = i % COLS, row = Math.floor(i / COLS), turn = wobble(i, 7) * 0.055, c = Math.cos(turn), s = Math.sin(turn);
      const x = (col - (COLS - 1) / 2) * CELL[0] + wobble(i, 8) * 0.018, y = CORK.y + ((ROWS - 1) / 2 - row) * CELL[1] + wobble(i, 5) * 0.012, z = CORK.z + 0.012 + (i % 3) * 0.002;
      for (const [u, v] of [[0, 0], [1, 0], [1, 1], [0, 1]]) {
        const dx = (u - 0.5) * CELL[0], dy = (v - 0.5) * CELL[1];
        position.push(x + dx * c - dy * s, y + dx * s + dy * c, z);
        normal.push(0, 0, 1);
        uv.push((col + u) / COLS, 1 - (row + 1 - v) / ROWS);
      }
      index.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(index);
    return g;
  }
  return {
    mesh(kit) {
      if (!canvas) paint([]);
      texture ??= finish(THREE, canvas);
      return new THREE.Mesh(geometry(), kit.mat({ own: true, map: texture, transparent: true, alphaTest: 0.02, rough: 0.95, rim: 0 }));
    },
    look(prop) {
      if (!stale || busy || performance.now() < next || !app.net.online) return;
      const { player } = app;
      if (Math.hypot(player.x - prop.x, player.z - prop.z) < NEAR) refresh();
    },
  };
}

// ── the furniture ─────────────────────────────────────────────────────────
function furniture(kit, data) {
  const wood = kit.mat({ color: '#6b3f2b', rough: 0.7 }), dark = kit.mat({ color: '#3a2430', rough: 0.8 }), brass = kit.mat({ color: '#b98a45', metal: 0.8, rough: 0.35 }), shade = kit.mat({ color: '#17786d', rough: 0.4 });
  const lamp = kit.mat({ color: '#ffe2a8', glow: true, glowPower: 1.5 }), cream = kit.mat({ color: '#f1e3c4', rough: 0.95 });
  const { w, h, y } = CORK, side = w / 2 + 0.075, out = kit.group();
  out.add(kit.box(w + 0.1, h + 0.1, 0.05, dark, [0, y, -0.03]));
  for (const s of [-1, 1]) {
    out.add(kit.box(0.15, 2.36, 0.15, wood, [s * side, 1.18, 0]), kit.box(0.2, 0.09, 0.78, wood, [s * side, 0.045, 0]), kit.box(0.17, 0.05, 0.17, brass, [s * side, 0.16, 0]), kit.ball(0.075, brass, [s * side, 2.43, 0]));
    for (const v of [-1, 1]) out.add(kit.box(0.2, 0.2, 0.02, brass, [s * (w / 2 + 0.02), y + v * (h / 2 + 0.02), 0.085], { bevel: 0.006 }), kit.ball(0.017, dark, [s * (w / 2 + 0.05), y + v * (h / 2 + 0.05), 0.095]));
  }
  for (const v of [-1, 1]) out.add(kit.box(w + 0.16, 0.13, 0.13, wood, [0, y + v * (h / 2 + 0.065), 0.01]), kit.box(w, 0.018, 0.03, brass, [0, y + v * (h / 2 + 0.004), 0.07], { bevel: 0.004 }));
  out.add(kit.box(w + 0.1, 0.1, 0.07, wood, [0, 0.3, 0]));

  // a ledge with what one needs to hang something up: blank slips, a tin of pins, a pencil on a string
  out.add(kit.box(w + 0.02, 0.035, 0.2, wood, [0, 0.62, 0.13]), kit.box(w + 0.03, 0.02, 0.018, brass, [0, 0.625, 0.235], { bevel: 0.004 }));
  for (let i = 0; i < 3; i++) out.add(Object.assign(kit.box(0.2, 0.012, 0.15, cream, [1.45, 0.645 + i * 0.012, 0.13], { bevel: 0.002 }), {}));
  out.add(kit.cyl(0.05, 0.05, 0.07, shade, [1.14, 0.672, 0.13], 14), kit.cyl(0.043, 0.043, 0.006, dark, [1.14, 0.709, 0.13], 14));
  for (const [x, z, c] of [[1.125, 0.12, '#ff4f7b'], [1.155, 0.135, '#ffd27a'], [1.138, 0.152, '#38d6c4']]) out.add(kit.ball(0.012, kit.mat({ color: c, rough: 0.4 }), [x, 0.717, z]));
  out.add(kit.tube([[1.72, 0.6, 0.24], [1.76, 0.42, 0.26], [1.7, 0.34, 0.25]], 0.004, cream), kit.tube([[1.7, 0.34, 0.25], [1.69, 0.18, 0.25]], 0.009, kit.mat({ color: '#ffb13d', rough: 0.6 })));

  // the lamp: a long shade on two bent arms
  const tube = (r, long, mat, at) => { const m = kit.cyl(r, r, long, mat, at, 14); m.rotation.z = Math.PI / 2; return m; };
  for (const s of [-1, 1]) out.add(kit.tube([[s * 1.1, 2.3, 0.02], [s * 1.1, 2.56, 0.08], [s * 1.1, 2.6, 0.3], [s * 1.1, 2.5, 0.44]], 0.018, brass));
  out.add(tube(0.075, 3.1, shade, [0, 2.47, 0.45]), tube(0.079, 0.05, brass, [-1.55, 2.47, 0.45]), tube(0.079, 0.05, brass, [1.55, 2.47, 0.45]), tube(0.042, 2.9, lamp, [0, 2.42, 0.42]));

  const name = nameBoard(kit, 'THE SWAP BOARD', { width: 3.6 });
  if (data.hang) name.position.set(0, 2.45, 2.59);                           // under the awning, in line with the other stalls of the market
  else { name.position.set(0, 2.83, 0); for (const rod of name.children.filter(m => m.position.y > 0.3)) rod.position.y = -0.38; }
  out.add(name);
  return out;
}

export function createBoardModel(eco, open) {
  const { app } = eco, { THREE } = app.engine, slips = createSlips(eco);
  let cork = null;
  app.props.model(SWAP_BOARD, {
    build(kit, data, prop) {
      cork ??= corkTexture(THREE);
      const plate = kit.group(new THREE.Mesh(new THREE.PlaneGeometry(CORK.w, CORK.h), kit.mat({ own: true, map: cork, rough: 0.95, rim: 0.05 })));
      plate.position.set(0, CORK.y, CORK.z);
      return kit.group(kit.join(furniture(kit, data)), plate, slips.mesh(kit));
    },
    update: (view, prop) => slips.look(prop),
    use: () => open(),
  });
}
