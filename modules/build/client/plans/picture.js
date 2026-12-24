// Pictures of blueprints: a building at dusk, seen from above its right front corner, painted on a canvas.
// They need no graphics chip, so a whole shelf of them costs nothing while the world goes on behind the panel.
import { isFullShape } from '../../../../shared/cells.js';
import { facesOf } from './faces.js';

const COS = Math.cos(Math.PI / 6), SIN = 0.5;           // the usual slant of technical drawings
const LIGHT = [0.36, 0.8, 0.48];                        // from above and a little from the front
const shade = n => Math.max(0.3, n[0] * LIGHT[0] + n[1] * LIGHT[1] + n[2] * LIGHT[2] + 0.12);
const towards = f => f.n[0] + f.n[1] + f.n[2] > 0.01;     // this face looks at the painter
const NIGHT = [0.8, 0.8, 1.02];                         // everything unlit leans to violet
const REACH = 3.4, LAMPS = 260;                         // metres one lamp shines in a picture, and the most lamps that are reckoned with
const KEEP = 90;                                        // finished pictures that are remembered
const VIEW = [0.62, 0.5, 1];                            // from where the kernel photographs things
const AXES = (() => { const long = Math.hypot(...VIEW), f = VIEW.map(v => v / long), flat = Math.hypot(f[0], f[2]), r = [f[2] / flat, 0, -f[0] / flat]; return { r, u: [f[1] * r[2], f[2] * r[0] - f[0] * r[2], -f[1] * r[0]] }; })();
// Bends such a photograph so that whatever faces the front lies flat on a wall that faces the front.
const SLANT = (() => { const { r, u } = AXES, b = 1 / u[1], a = COS / r[0]; return [a, (SIN + b * u[0]) / r[0], 0, b]; })();

const rgb = hex => { const n = parseInt(hex.slice(1), 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; };
const hash = (x, y, z) => { const n = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return n - Math.floor(n); };

// ── painting ──────────────────────────────────────────────────────────────

/** Paints a clip into a canvas of w x h pixels. Returns the pictures of things that are not loaded yet. */
function paint(app, canvas, clip, w, h) {
  const { info } = app.voxels, [W, H, D] = clip.size, { cells } = clip, ctx = canvas.getContext('2d');
  canvas.width = w; canvas.height = h;
  const at = (x, y, z) => (x < W && y < H && z < D ? cells[x + W * (z + D * y)] : 0);
  // Only what is really there counts, so a small thing in a large box is not lost in it.
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity], lamps = [];
  const grow = (x, y, z, x1, y1, z1) => { lo[0] = Math.min(lo[0], x); lo[1] = Math.min(lo[1], y); lo[2] = Math.min(lo[2], z); hi[0] = Math.max(hi[0], x1); hi[1] = Math.max(hi[1], y1); hi[2] = Math.max(hi[2], z1); };
  for (let y = 0, i = 0; y < H; y++) for (let z = 0; z < D; z++) for (let x = 0; x < W; x++, i++) {
    const c = cells[i];
    if (!c) continue;
    grow(x, y, z, x + 1, y + 1, z + 1);
    const def = info.defs[c & 1023];
    if (def?.light) lamps.push([x + 0.5, y + 0.5, z + 0.5, ...def.light.map(v => v / 15)]);
  }
  const things = [];
  for (const p of clip.props) {
    const def = app.reg.props.get(p.type);
    if (!def) continue;
    const s = def.size.map(v => v * p.scale), r = Math.max(s[0], s[2]) / 2;
    grow(p.x - r, p.y, p.z - r, p.x + r, p.y + s[1], p.z + r);
    things.push({ p, size: s });
  }
  if (lo[0] === Infinity) return [];
  const across = (hi[0] - lo[0] + hi[2] - lo[2]) * COS, up = (hi[0] - lo[0] + hi[2] - lo[2]) * SIN + hi[1] - lo[1];
  const k = Math.min(w * 0.88 / across, h * 0.88 / up, w / 9), midX = (lo[0] + hi[0] - lo[2] - hi[2]) / 2 * COS, midY = (lo[0] + hi[0] + lo[2] + hi[2]) / 2 * SIN - (lo[1] + hi[1]) / 2;
  const px = (x, z) => w / 2 + ((x - z) * COS - midX) * k, py = (x, y, z) => h / 2 + ((x + z) * SIN - y - midY) * k;

  // the ground it stands on: a pool of the colour of its lamps
  const warm = lamps.reduce((s, l) => [s[0] + l[3], s[1] + l[4], s[2] + l[5]], [0.3, 0.24, 0.34]), top = Math.max(...warm);
  const gx = px((lo[0] + hi[0]) / 2, (lo[2] + hi[2]) / 2), gy = py((lo[0] + hi[0]) / 2, lo[1], (lo[2] + hi[2]) / 2), gr = across * k * 0.62;
  ctx.save();
  ctx.translate(gx, gy); ctx.scale(1, SIN / COS);
  const pool = ctx.createRadialGradient(0, 0, 0, 0, 0, gr), tone = warm.map(v => Math.round(v / top * 235));
  pool.addColorStop(0, `rgba(${tone},0.34)`); pool.addColorStop(0.55, `rgba(${tone},0.13)`); pool.addColorStop(1, `rgba(${tone},0)`);
  ctx.fillStyle = pool; ctx.fillRect(-gr, -gr, gr * 2, gr * 2);
  ctx.restore();

  const near = lamps.length > LAMPS ? lamps.filter((_, i) => i % Math.ceil(lamps.length / LAMPS) === 0) : lamps, spill = [0, 0, 0], halos = [];
  ctx.lineJoin = 'round';
  /** What grows is a few blades from one root, with its second colour at the tips. */
  function plant(def, x, y, z, spill, grain) {
    const from = rgb(def.color), tip = def.color2 ? rgb(def.color2) : from, tall = /tall|reed|wheat|sunflower/.test(def.id) ? 1.1 : 0.62, X = px(x + 0.5, z + 0.5), Y = py(x + 0.5, y, z + 0.5);
    const tone = c => `rgb(${c.map((v, j) => Math.round(Math.min(255, v * (0.92 * NIGHT[j] + Math.min(1, spill[j]) * 0.5) + Math.min(1, spill[j]) * 14)))})`;
    ctx.globalAlpha = 1;
    ctx.lineWidth = Math.max(0.8, k * 0.09);
    for (let n = 0; n < 5; n++) {
      const lean = (n - 2) * 0.17 + (grain - 0.5) * 0.2, high = tall * (0.7 + 0.3 * ((grain * 7 + n * 0.37) % 1)), ex = X + lean * k, ey = Y - high * k;
      ctx.strokeStyle = tone(from);
      ctx.beginPath(); ctx.moveTo(X + lean * k * 0.3, Y); ctx.quadraticCurveTo(X + lean * k * 0.4, Y - high * k * 0.6, ex, ey); ctx.stroke();
      if (def.color2 && n % 2 === 0) { ctx.fillStyle = tone(tip); ctx.beginPath(); ctx.arc(ex, ey, Math.max(0.8, k * 0.09), 0, 6.3); ctx.fill(); }
    }
  }
  for (let y = 0, i = 0; y < H; y++) for (let z = 0; z < D; z++) for (let x = 0; x < W; x++, i++) {
    const c = cells[i];
    if (!c) continue;
    const def = info.defs[c & 1023];
    if (!def) continue;
    const covered = [at(x + 1, y, z), at(x, y + 1, z), at(x, y, z + 1)].map(n => n !== 0 && isFullShape(n) && (info.opaque[n & 1023] === 1 || (n & 1023) === (c & 1023)));
    if (covered[0] && covered[1] && covered[2]) continue;
    const base = rgb(def.color), second = def.color2 ? rgb(def.color2) : base, grain = hash(x, y, z), lit = (def.glow ?? 0) > 0.05, clear = (def.opacity ?? 1) < 1;
    spill[0] = spill[1] = spill[2] = 0;
    if (!lit) for (const l of near) {
      const d = (l[0] - x - 0.5) ** 2 + (l[1] - y - 0.5) ** 2 + (l[2] - z - 0.5) ** 2;
      if (d < REACH * REACH) { const f = (1 - Math.sqrt(d) / REACH) ** 2 * 0.8; spill[0] += l[3] * f; spill[1] += l[4] * f; spill[2] += l[5] * f; }
    }
    const mix = /strip|awning/.test(def.pattern ?? '') ? (x + z) % 2 : def.pattern && def.pattern !== 'plain' ? 0.12 + grain * 0.16 : 0;
    if (def.form === 'plant') { plant(def, x, y, z, spill, grain); continue; }
    ctx.globalAlpha = clear ? Math.max(0.34, (def.opacity ?? 1) * 0.8) : 1;
    let shown = false;
    for (const f of facesOf(c)) {
      if (!towards(f) || (f.wall >= 0 && covered[f.wall])) continue;
      shown = true;
      const day = shade(f.n);
      const tint = base.map((v, j) => {
        const own = v + (second[j] - v) * mix;
        if (lit) return own * (0.86 + 0.2 * day) + 34;
        return own * (day * NIGHT[j] * 1.22 * (0.95 + grain * 0.1) + Math.min(1, spill[j]) * 0.66) + Math.min(1, spill[j]) * 16;
      }).map(v => Math.round(Math.min(255, v)));
      ctx.fillStyle = ctx.strokeStyle = `rgb(${tint})`;
      ctx.lineWidth = clear ? 0 : 0.7;
      ctx.beginPath();
      f.points.forEach((q, j) => { const X = px(x + q[0], z + q[2]), Y = py(x + q[0], y + q[1], z + q[2]); if (j) ctx.lineTo(X, Y); else ctx.moveTo(X, Y); });
      ctx.closePath();
      ctx.fill();
      if (!clear) ctx.stroke();                         // hides the hair between two faces
    }
    if (lit && shown && def.light) halos.push([px(x + 0.5, z + 0.5), py(x + 0.5, y + 0.5, z + 0.5), base]);
  }
  ctx.globalAlpha = 1;

  // things that no wall hides
  const waiting = [];
  for (const { p, size } of things.sort((a, b) => a.p.x + a.p.z + a.p.y - b.p.x - b.p.z - b.p.y)) {
    const mx = p.x + Math.sin(p.yaw) * 0.15, my = p.y + size[1] / 2, mz = p.z + Math.cos(p.yaw) * 0.15;
    let hidden = false;
    for (let t = 0.6; t < H + W && !hidden; t += 0.5) { const n = mx + t >= 0 && mz + t >= 0 && my + t >= 0 ? at(Math.floor(mx + t), Math.floor(my + t), Math.floor(mz + t)) : 0; hidden = n !== 0 && info.opaque[n & 1023] === 1; }
    if (hidden) continue;
    const img = pictureOf(app, p.type), half = halfOf(size) * k;
    if (!img.complete) waiting.push(img);
    else if (img.naturalWidth) {
      ctx.save();
      ctx.translate(px(mx, mz), py(mx, my, mz));
      if (Math.abs(p.yaw) < 0.1) ctx.transform(...SLANT, 0, 0);
      ctx.drawImage(img, -half, -half, half * 2, half * 2);
      ctx.restore();
    }
  }

  // and light that hangs in the air
  ctx.globalCompositeOperation = 'lighter';
  const strength = Math.min(0.2, 6 / Math.max(1, halos.length)), r = k * 2.1;
  for (const [x, y, c] of halos) {
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, `rgba(${c},${strength})`); g.addColorStop(1, `rgba(${c},0)`);
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  ctx.globalCompositeOperation = 'source-over';
  return waiting;
}

const images = new Map();
function pictureOf(app, type) {
  let img = images.get(type);
  if (!img) { images.set(type, img = new Image()); img.src = app.props.icon(type); }
  return img;
}
/** Half the edge of the kernel's photograph of a thing, in metres: it fits the thing exactly. */
function halfOf([w, h, d]) {
  const { r, u } = AXES;
  const reach = a => (Math.abs(a[0]) * w + Math.abs(a[1]) * h + Math.abs(a[2]) * d) / 2;
  return Math.max(reach(r), reach(u)) * 1.06;
}

/** show(canvas, key, clip): clip is a clip or a promise of one. At most one picture is painted per frame, and only for canvases that can be seen. */
export function createPictures(app) {
  const done = new Map(), queue = [];
  let running = false;

  const seen = new IntersectionObserver(list => { for (const e of list) if (e.isIntersecting && e.target._buildPlan) { seen.unobserve(e.target); queue.push(e.target._buildPlan); run(); } }, { rootMargin: '200px' });

  function run() {
    if (running) return;
    running = true;
    requestAnimationFrame(async () => {
      const job = queue.shift();
      if (job?.canvas.isConnected) await job.draw().catch(err => { job.canvas.classList.add('is-blank'); if (err?.code === undefined) app.log.warn('A blueprint could not be drawn', err); });
      running = false;
      if (queue.length) run();
    });
  }
  const copy = (canvas, from) => { canvas.width = from.width; canvas.height = from.height; canvas.getContext('2d').drawImage(from, 0, 0); canvas.classList.add('is-drawn'); };

  return {
    show(canvas, key, load) {
      const draw = async () => {
        const scale = Math.min(2, devicePixelRatio || 1), w = Math.round(canvas.clientWidth * scale), h = Math.round(canvas.clientHeight * scale), name = `${key}|${w}x${h}`;
        if (!w || !h) return;
        const old = done.get(name);
        if (old) { done.delete(name); done.set(name, old); copy(canvas, old); return; }
        const clip = await load(), sheet = document.createElement('canvas');
        const waiting = paint(app, sheet, clip, w, h);
        if (waiting.length) { await Promise.all(waiting.map(img => img.decode().catch(() => {}))); paint(app, sheet, clip, w, h); }
        done.set(name, sheet);
        if (done.size > KEEP) done.delete(done.keys().next().value);
        if (canvas.isConnected) copy(canvas, sheet);
      };
      canvas._buildPlan = { canvas, draw };
      seen.observe(canvas);
    },
  };
}
