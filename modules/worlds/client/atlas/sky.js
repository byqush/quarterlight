// The night sky of the atlas: one canvas in which every world is a light. Where the lights stand is decided in layout.js.
//
//   const sky = createSky(app, host, { open(light), leave() });
//   sky.set(lights)      new lights, or the same ones with news; the eye stays where it is
//   sky.stop()           ends everything
//
// The picture is drawn only while something moves: the eye, a name that fades in, or a light that breathes because people are there.
// A frame makes no objects. Everything that needs a gradient is painted once into small pictures (sprites) and copied from there.
import { HOUSE, houseAt } from '../../shared/house.js';
import { COIN, arrange, chance, nextLight, view } from './layout.js';

const ZOOM = [0.1, 3], START = [0.22, 1.05];    // how far out and in; and what the first look may choose. On a phone it never starts further out than SMALL
const SMALL = 0.32, LOW = 300;                   // LOW: a sky with fewer pixels above the roofs, a phone held sideways: names stand beside their lights there
const SIDE = Math.max(...HOUSE.map(place => Math.abs(place.at?.[0] ?? 0)));          // the house reaches this far to both sides, and all of it is in the first look
const NAMES = 26;                                // names written into the sky at once
const OWN_NAMES = 8;                             // names of one's own worlds that are written before all others
const REACH = 46, TAP = 36;                      // pixels from a light that still count as pointing at it
const HOLD = 0.24;                               // seconds after which a held arrow stops hopping and glides
const FLIGHT = 520;                              // ms from Enter to the page
const NOTES = [0, 2, 4, 7, 9, 12, 14, 16];       // every world has its note, and any two of them sound well together
const ARROWS = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] };          // no letters: whoever types in the atlas looks for a world
const PAD = { Up: [0, -1], Down: [0, 1], Left: [-1, 0], Right: [1, 0] };
const TURN = Math.PI * 2;

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const easy = u => u * u * (3 - 2 * u);
const paper = (w, h) => Object.assign(document.createElement('canvas'), { width: Math.max(1, Math.round(w)), height: Math.max(1, Math.round(h)) });
const alpha = (hex, a) => `${hex}${Math.round(clamp(a, 0, 1) * 255).toString(16).padStart(2, '0')}`;

// ── small pictures, painted once ────────────────────────────────────────────
/** A glow with a hot heart. rays: the four points of a marquee bulb, so that the house can be told apart without its colour. */
export function glow(color, { rays = false, size = 128 } = {}) {
  const el = paper(size, size), pen = el.getContext('2d'), r = size / 2, g = pen.createRadialGradient(r, r, 0, r, r, r);
  for (const [at, c] of [[0, '#ffffff'], [0.07, '#ffffff'], [0.12, alpha(color, 0.95)], [0.18, alpha(color, 0.42)], [0.28, alpha(color, 0.19)], [0.44, alpha(color, 0.075)], [0.68, alpha(color, 0.02)], [1, alpha(color, 0)]]) g.addColorStop(at, c);
  pen.fillStyle = g;
  pen.fillRect(0, 0, size, size);
  if (rays) {
    pen.globalCompositeOperation = 'lighter';
    for (const [w, h] of [[r * 0.92, r * 0.035], [r * 0.035, r * 0.92]]) {
      const ray = pen.createRadialGradient(0, 0, 0, 0, 0, 1);
      ray.addColorStop(0, alpha(color, 0.95));
      ray.addColorStop(1, alpha(color, 0));
      pen.save();
      pen.translate(r, r);
      pen.scale(w, h);
      pen.fillStyle = ray;
      pen.beginPath(); pen.arc(0, 0, 1, 0, TURN); pen.fill();
      pen.restore();
    }
  }
  return el;
}

/** Ida's coin, as it stands in the city: rim, studs and the arched window with one pane lit. */
function coinPicture(color) {
  const size = 320, r = 104, el = paper(size, size), pen = el.getContext('2d');
  pen.translate(size / 2, size / 2);
  const halo = pen.createRadialGradient(0, 0, r * 0.8, 0, 0, size / 2);
  halo.addColorStop(0, alpha(color.bulb, 0.42)); halo.addColorStop(0.35, alpha(color.ember, 0.14)); halo.addColorStop(1, alpha(color.ember, 0));
  pen.fillStyle = halo; pen.fillRect(-size / 2, -size / 2, size, size);
  const disc = (radius, fill) => { pen.fillStyle = fill; pen.beginPath(); pen.arc(0, 0, radius, 0, TURN); pen.fill(); };
  const metal = pen.createLinearGradient(-r, -r, r, r);
  metal.addColorStop(0, '#ffe3a6'); metal.addColorStop(0.5, '#d9a955'); metal.addColorStop(1, '#a2762b');
  disc(r, metal);
  disc(r * 0.9, '#5d3a22');
  const well = pen.createRadialGradient(0, 0, 0, 0, 0, r * 0.88);
  well.addColorStop(0, '#6e4526'); well.addColorStop(1, '#42281c');
  disc(r * 0.87, well);
  for (let i = 0; i < 16; i++) { const a = i / 16 * TURN; pen.fillStyle = color.bulb; pen.beginPath(); pen.arc(Math.cos(a) * r * 0.76, Math.sin(a) * r * 0.76, r * 0.036, 0, TURN); pen.fill(); }
  pen.fillStyle = metal;
  pen.beginPath(); pen.arc(0, -r * 0.32, r * 0.31, Math.PI, 0); pen.fill();
  for (const [x, y, h] of [[-0.31, -0.26, 0.28], [0.04, -0.26, 0.28], [-0.31, 0.08, 0.38]]) pen.fillRect(x * r, y * r, r * 0.27, h * r);
  pen.shadowColor = color.bulb; pen.shadowBlur = 26;
  pen.fillStyle = '#fff3cf';
  pen.fillRect(r * 0.04, r * 0.08, r * 0.27, r * 0.38);
  return { el, scale: size / 2 / r };
}

/** Specks without colour and without names: the rest of the night. */
function dustPicture(color, seed, n, big) {
  const size = 900, el = paper(size, size), pen = el.getContext('2d');
  for (let i = 0; i < n; i++) {
    const k = `${seed}${i}`, r = big * (0.4 + 0.6 * chance(k, 3));
    pen.fillStyle = alpha(color, 0.1 + 0.3 * chance(k, 4) ** 2);
    pen.fillRect(chance(k, 1) * (size - 2), chance(k, 2) * (size - 2), r, r);
  }
  return el;
}

/** The air behind the lights: ink above, the last of dusk below, and a pale band across it. */
function airPicture(w, h, color) {
  const el = paper(w, h), pen = el.getContext('2d'), down = pen.createLinearGradient(0, 0, 0, h);
  down.addColorStop(0, '#080a17'); down.addColorStop(0.45, color.ink); down.addColorStop(0.8, '#1f1733'); down.addColorStop(1, '#46243d');
  pen.fillStyle = down; pen.fillRect(0, 0, w, h);
  const cloud = (x, y, rx, ry, turn, c, a) => {
    const g = pen.createRadialGradient(0, 0, 0, 0, 0, 1);
    g.addColorStop(0, alpha(c, a)); g.addColorStop(0.5, alpha(c, a * 0.4)); g.addColorStop(1, alpha(c, 0));
    pen.save(); pen.translate(x, y); pen.rotate(turn); pen.scale(rx, ry); pen.fillStyle = g; pen.beginPath(); pen.arc(0, 0, 1, 0, TURN); pen.fill(); pen.restore();
  };
  const m = Math.max(w, h);
  cloud(w * 0.5, h * 0.44, m * 0.62, m * 0.13, -0.42, '#4a3560', 0.5);
  for (let i = 0; i < 9; i++) { const k = `cloud${i}`, u = (i + 0.5) / 9 - 0.5; cloud(w * 0.5 + Math.cos(-0.42) * u * m * 1.1, h * 0.44 + Math.sin(-0.42) * u * m * 1.1 + (chance(k, 1) - 0.5) * m * 0.08, m * (0.09 + 0.08 * chance(k, 2)), m * 0.045, -0.42, i % 3 ? '#5a4270' : '#73405e', 0.3); }
  // the pale band is made of dust too fine to be anything
  for (let i = 0; i < w * h / 620; i++) {
    const k = `grain${i}`, u = (chance(k, 1) - 0.5) * m * 1.3, off = (chance(k, 2) + chance(k, 3) + chance(k, 4) - 1.5) * m * 0.15;
    pen.fillStyle = alpha(chance(k, 5) < 0.3 ? '#e8b9a8' : '#b9b4d8', 0.08 + 0.4 * chance(k, 6) ** 3);
    pen.fillRect(w * 0.5 + Math.cos(-0.42) * u - Math.sin(-0.42) * off, h * 0.44 + Math.sin(-0.42) * u + Math.cos(-0.42) * off, 1, 1);
  }
  cloud(w * 0.5, h * 1.06, w * 0.75, h * 0.3, 0, color.ember, 0.3);
  return el;
}

/** The roofs of Overglass along the lower edge, drawn over everything: one looks at this sky from the city. */
function roofPicture(w, h, dpr, color) {
  const el = paper(w * dpr, h * dpr), pen = el.getContext('2d');
  pen.scale(dpr, dpr);
  const wall = '#07080f', base = h * 0.6;
  pen.fillStyle = wall;
  pen.fillRect(0, h - base, w, base);
  for (let x = -20, i = 0; x < w; i++) {
    const k = `roof${i}`, wide = 34 + chance(k, 1) * 78, high = base + (h * 0.34) * chance(k, 2) ** 1.4, top = h - high, kind = chance(k, 3);
    pen.fillStyle = wall;
    pen.fillRect(x, top, wide + 1, high);
    if (kind < 0.2) pen.fillRect(x + wide * 0.3, top - 5, wide * 0.4, 6);
    else if (kind < 0.36) { pen.fillRect(x + wide * 0.6, top - h * 0.13, 1.4, h * 0.13); pen.fillRect(x + wide * 0.6 - 4, top - h * 0.09, 9, 1.2); }
    else if (kind < 0.47) { const c = x + wide * 0.4; pen.fillRect(c - 7, top - 15, 14, 9); pen.beginPath(); pen.moveTo(c - 8.5, top - 15); pen.lineTo(c, top - 21); pen.lineTo(c + 8.5, top - 15); pen.fill(); for (const s of [-6, 4.6]) pen.fillRect(c + s, top - 6, 1.4, 6); }
    // windows: small, square and close together, so nobody takes them for worlds
    for (let row = 0; row < 3; row++) for (let col = 0; col < Math.floor((wide - 12) / 9); col++) {
      if (chance(`${k}.${row}.${col}`, 1) > 0.13) continue;
      pen.fillStyle = alpha(chance(`${k}.${row}.${col}`, 2) < 0.75 ? color.bulb : color.ember, 0.34);
      const y = top + 7 + row * 9;
      if (y < h - base * 0.86) pen.fillRect(x + 7 + col * 9, y, 3.2, 4.2);
    }
    x += wide;
  }
  return el;
}

/** The colours of the interface, from the style sheet, so a theme reaches the sky too. */
export function colors(app) {
  const css = getComputedStyle(app.ui.root), of = name => css.getPropertyValue(`--${name}`).trim();
  return { ink: of('ink'), ember: of('ember'), bulb: of('bulb'), teal: of('teal'), paper: of('paper'), ash: of('ash') };
}

export function defineSounds(app) {
  app.audio.define('worlds:note', { bus: 'ui', volume: 0.2, seconds: 0.9, make(ctx, out, at) {
    for (const [f, gain, long] of [[587.3, 0.5, 0.8], [1174.7, 0.12, 0.35], [2954, 0.03, 0.08]]) {
      const tone = ctx.createOscillator(), level = ctx.createGain();
      tone.frequency.value = f;
      level.gain.setValueAtTime(0.0001, at);
      level.gain.exponentialRampToValueAtTime(gain, at + 0.006);
      level.gain.exponentialRampToValueAtTime(0.0001, at + long);
      tone.connect(level).connect(out);
      tone.start(at); tone.stop(at + long + 0.02);
    }
  } });
}

// ── the sky ─────────────────────────────────────────────────────────────────
export function createSky(app, host, { open, about }) {
  const { h } = app.ui, color = colors(app);
  const canvas = h('canvas.worlds-atlas-canvas', { tabindex: '0', role: 'application', 'aria-label': 'The night sky of worlds. Arrow keys move from light to light, Enter opens the page of a world, plus and minus zoom, Home leads back to Overglass.', data: { autofocus: '' } });
  const tag = h('div.worlds-atlas-tag', { 'aria-live': 'polite', hidden: true });
  host.append(canvas, tag);
  const pen = canvas.getContext('2d'), calm = () => app.ui.root.classList.contains('calm');
  const sprite = { other: [color.paper, '#ffdcc0', '#d3dcff'].map(tone => glow(tone)), house: glow(color.bulb, { rays: true }), mine: glow(color.ember), friends: glow(color.teal), city: glow(color.ember) };
  const coin = coinPicture(color), dust = [dustPicture(color.ash, 'far', 420, 1.1), dustPicture(color.paper, 'near', 150, 1.5)];

  let sky = arrange([]), kind = [], does = [], W = 0, H = 0, dpr = 1, roof = 90, midX = 0, midY = 0, air = null, roofs = null, font = '', small = '', sign = '', line = 16, narrow = false, low = false;       // does: what one does in a world of the house, written under its name
  let born = new Float32Array(0), names = new Float32Array(0), wide = new Float32Array(0);         // when a light appeared, how visible its name is, how wide it is
  let nameX = new Float32Array(0), nameY = new Float32Array(0);                                     // where a name stands, seen from its light
  const words = new Map();                                                                          // how wide the words under the names are
  const shown = new Uint8Array(4096), taken = new Float32Array((NAMES + OWN_NAMES + HOUSE.length + 4) * 4);                    // boxes of the names in this frame
  const eye = { x: 0, y: 0, z: 1 }, want = { x: 0, y: 0, z: 1 }, edge = { x0: 0, y0: 0, x1: 0, y1: 0 };
  let raf = 0, last = 0, drawn = 0, until = 0, stopped = false, looked = false;
  let aim = 'centre', px = 0, py = 0, chosen = -1, noted = 0, tagX = 0, tagY = 0, tagW = 0, tagH = 0;                    // aim: what chooses a light, the pointer or the middle of the picture
  let flight = null, back = 0, speed = 1, breathing = false, thick = 1, touched = false;               // touched: until then the sky is only looked at, and no words cover it
  const held = new Map(), stick = { on: false, x: 0, y: 0 };
  let glide = 0, gliding = false;

  // ── size ──────────────────────────────────────────────────────────────────
  function resize() {
    const w = host.clientWidth, hh = host.clientHeight;
    if (!w || !hh) { pause(); return; }                                    // a page lies over the atlas
    const ratio = Math.min(devicePixelRatio || 1, 2), rem = parseFloat(getComputedStyle(document.documentElement).fontSize);
    if (w !== W || hh !== H || ratio !== dpr) {
      W = w; H = hh; dpr = ratio;
      canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
      narrow = W < 760 && H > W;                                             // a phone held upright
      roof = narrow ? 150 : clamp(H * 0.15, 78, 128);                        // there the words below need more of it
      low = H - roof < LOW;
      midX = W / 2; midY = (H - roof) / 2 + 6;
      air = airPicture(W, H, color);
      roofs = roofPicture(W, roof, dpr, color);
      line = rem * 0.92;
      font = `600 ${line}px Barlow, sans-serif`;
      small = `500 ${line * 0.88}px Barlow, sans-serif`;
      sign = `400 ${rem * 0.95}px Bungee, sans-serif`;
      wide.fill(0); words.clear();
      if (sky.n && (!looked || atFirst())) look();                           // whoever turns the phone and has not moved yet gets the first look of the new window
    }
    if (back) { want.z = back; back = 0; }                                  // home from a page: step back again
    wake();
  }
  const watch = new ResizeObserver(resize);
  watch.observe(host);
  document.fonts.load('600 14px Barlow').then(() => { wide.fill(0); words.clear(); wake(); }, () => {});
  document.fonts.load('400 14px Bungee').then(wake, () => {});

  // ── time ──────────────────────────────────────────────────────────────────
  function wake(ms = 260) {
    until = Math.max(until, performance.now() + ms);
    if (!raf && !stopped && W && host.clientWidth) { last = performance.now(); raf = requestAnimationFrame(frame); }
  }
  function pause() { if (raf) cancelAnimationFrame(raf); raf = 0; held.clear(); stick.on = false; }

  function frame(now) {
    raf = 0;
    if (stopped) return;
    const dt = Math.min(0.05, (now - last) / 1000);
    const moving = steer(dt) || now < until;
    last = now;
    if (moving || now - drawn > 30) { drawn = now; draw(now, moving ? dt : 0.033); }
    if (moving || breathing) raf = requestAnimationFrame(frame);
  }

  // ── the eye ───────────────────────────────────────────────────────────────
  function keep() {
    want.z = clamp(want.z, ZOOM[0], ZOOM[1]);
    want.x = clamp(want.x, edge.x0, edge.x1);
    want.y = clamp(want.y, edge.y0, edge.y1);
  }
  /** Moves the eye one step towards where it wants to be. True while it moves. */
  function steer(dt) {
    let dx = 0, dy = 0;
    for (const d of held.values()) { dx += d[0]; dy += d[1]; }
    if (held.size) glide += dt;
    if (stick.on) readStick();
    if (stick.on) { dx = stick.x; dy = stick.y; }
    if ((held.size && glide > HOLD) || stick.on) {
      gliding = true;
      const len = Math.max(1, Math.hypot(dx, dy)), pace = (stick.on ? 820 : 420 + Math.min(1, glide - HOLD) * 700) * dt / eye.z;
      want.x += dx / len * pace; want.y += dy / len * pace;
      keep();
    } else if (gliding && !held.size) { gliding = false; settle(170); }
    const k = calm() && !gliding ? 1 : 1 - Math.exp(-dt * speed);
    eye.x += (want.x - eye.x) * k; eye.y += (want.y - eye.y) * k; eye.z *= (want.z / eye.z) ** k;
    if (Math.abs(want.x - eye.x) * eye.z + Math.abs(want.y - eye.y) * eye.z < 0.15 && Math.abs(want.z / eye.z - 1) < 0.0008) { eye.x = want.x; eye.y = want.y; eye.z = want.z; return gliding || held.size > 0; }
    return true;
  }
  function readStick() {
    const pads = navigator.getGamepads?.();
    let pad = null;
    for (let i = 0; pads && i < pads.length; i++) if (pads[i]?.connected && pads[i].buttons.length >= 12) { pad = pads[i]; break; }
    stick.x = pad?.axes[0] ?? 0; stick.y = pad?.axes[1] ?? 0;
    if (Math.hypot(stick.x, stick.y) < 0.22 || document.activeElement !== canvas) stick.on = false;
  }
  /** After gliding the eye comes to rest on a light, so that Enter always means the one with the name. */
  function settle(reach) {
    const i = nearest(midX, midY, reach, want);
    if (i < 0) return;
    speed = 8;
    want.x = sky.x[i]; want.y = sky.y[i];
    wake();
  }
  function goTo(i, z = want.z) { aim = 'centre'; speed = 9; want.x = sky.x[i]; want.y = sky.y[i]; want.z = z; keep(); wake(); }
  function hop(dx, dy) {
    const fresh = !touched;
    touch();
    if (aim === 'centre' && chosen < 0) chosen = fresh && sky.hub >= 0 ? sky.hub : nearest(midX, midY, Math.max(W, H), want);
    const from = aim === 'centre' ? chosen : -1, i = nextLight(sky, from, from >= 0 ? sky.x[from] : want.x, from >= 0 ? sky.y[from] : want.y, dx, dy);
    aim = 'centre';
    if (i >= 0) goTo(i); else wake();
  }
  function zoom(f, x = midX, y = midY) {
    const ax = want.x + (x - midX) / want.z, ay = want.y + (y - midY) / want.z;
    speed = 12;
    want.z = clamp(want.z * f, ZOOM[0], ZOOM[1]);
    want.x = ax - (x - midX) / want.z; want.y = ay - (y - midY) / want.z;
    keep(); wake();
  }
  const first = () => view(sky, W, H - roof, narrow ? Math.min(SMALL, (W / 2 - 6) / SIDE) : START[0], START[1]), start = { x: 0, y: 0, z: 0 };
  const atFirst = () => !back && !flight && want.x === start.x && want.y === start.y && want.z === start.z;
  function look() {
    const again = looked;
    looked = true;
    Object.assign(want, first());
    keep();
    Object.assign(start, want);
    eye.x = want.x; eye.y = want.y; eye.z = calm() || again ? want.z : want.z * 1.12;
    speed = 3.2;
  }
  function home() { if (sky.hub >= 0) goTo(sky.hub, first().z); }

  // ── which light is meant ──────────────────────────────────────────────────
  const coinSize = z => clamp(COIN * 1.15 * z ** 0.55, 24, 92);
  const sizeAt = z => clamp(z ** 0.3, 0.72, 1.7) * thick;
  function nearest(x, y, reach, from = eye) {
    let best = -1, least = reach;
    for (let i = 0; i < sky.n; i++) {
      const dx = (sky.x[i] - from.x) * from.z + midX - x, dy = (sky.y[i] - from.y) * from.z + midY - y;
      const d = Math.sqrt(dx * dx + dy * dy) - (i === sky.hub ? coinSize(from.z) : 0);
      if (d < least) { least = d; best = i; }
    }
    return best;
  }
  /** What the middle of the picture means. Until somebody moves it is Overglass, also when the first look stands a little beside it. */
  const middle = () => (!touched && sky.hub >= 0 ? sky.hub : nearest(midX, midY, Math.max(W, H)));
  function choose(now) {
    const i = flight ? flight.i : drag?.moved && aim !== 'centre' ? chosen : aim === 'centre' ? middle() : py > H - roof * 0.62 ? -1 : nearest(px, py, REACH);
    if (i === chosen) return;
    chosen = i;
    tag.hidden = i < 0 || !touched;
    if (tag.hidden) { tagX = tagY = -1e4; tagW = tagH = 0; return; }
    const l = sky.lights[i];
    tag.replaceChildren(...about(l));
    tagW = tag.offsetWidth; tagH = tag.offsetHeight;
    if (now - noted > 90) { noted = now; app.audio.play('worlds:note', { rate: 2 ** ((NOTES[Math.floor(chance(l.id, 8) * NOTES.length)] - 5) / 12) }); }
  }
  function touch() { if (!touched) { touched = true; chosen = -1; } }
  /** Flies closer and opens the page. In calm mode only the page opens. */
  function enter(i) {
    touch();
    if (i < 0 || flight) return;
    const l = sky.lights[i];
    if (calm()) { open(l); return; }
    back = want.z;
    goTo(i, clamp(want.z * 2.1, 1.5, 2.8));
    speed = 5.5;
    app.audio.play('ui:tab');
    flight = { i, timer: setTimeout(() => { flight = null; open(l); }, FLIGHT) };
    wake(FLIGHT + 100);
  }
  function abort() { if (!flight) return; clearTimeout(flight.timer); flight = null; back = 0; }

  // ── painting ──────────────────────────────────────────────────────────────
  function tile(img, part) {
    const s = img.width, ox = ((-eye.x * eye.z * part) % s + s) % s - s, oy = ((-eye.y * eye.z * part) % s + s) % s - s;
    for (let y = oy; y < H; y += s) for (let x = ox; x < W; x += s) if (x + s > 0 && y + s > 0) pen.drawImage(img, x, y);
  }
  const shows = (i, now) => (now >= born[i] + 420 ? 1 : now <= born[i] ? 0 : easy((now - born[i]) / 420));

  function draw(now, dt) {
    const still = calm(), t = now / 1000, z = eye.z, scale = sizeAt(z), ox = midX - eye.x * z, oy = midY - eye.y * z, far = 60 * scale;
    choose(now);
    const { n, x, y, size, shine, phase, people, lines, lights, order, hub } = sky, own = chosen >= 0 ? lights[chosen].owner : null;
    breathing = false;
    pen.setTransform(dpr, 0, 0, dpr, 0, 0);
    pen.globalAlpha = 1;
    pen.drawImage(air, 0, 0, W, H);
    tile(dust[0], 0.12); tile(dust[1], 0.3);

    // lines between the worlds of one wright; those of the chosen one a little stronger
    for (let pass = 0; pass < 3; pass++) {
      pen.beginPath();
      for (let k = 0; k < lines.length; k += 2) {
        const a = lines[k], b = lines[k + 1], group = lights[a].owner === own ? 2 : lights[a].mine ? 1 : 0;
        if (group !== pass || now < born[a] || now < born[b]) continue;
        const x0 = x[a] * z + ox, y0 = y[a] * z + oy, x1 = x[b] * z + ox, y1 = y[b] * z + oy;
        if (Math.max(x0, x1) < 0 || Math.min(x0, x1) > W || Math.max(y0, y1) < 0 || Math.min(y0, y1) > H) continue;
        pen.moveTo(x0, y0); pen.lineTo(x1, y1);
      }
      pen.strokeStyle = pass === 1 ? color.ember : color.paper;
      pen.globalAlpha = pass === 2 ? 0.5 : pass === 1 ? 0.45 : 0.22;
      pen.lineWidth = pass === 2 ? 1.3 : 1;
      pen.stroke();
    }

    // the coin
    const cr = coinSize(z), cx = ox, cy = oy;
    if (cx > -cr * 2 && cx < W + cr * 2 && cy > -cr * 2 && cy < H + cr * 2) { const s = cr * coin.scale;
      if (hub >= 0 && people[hub]) {
        const b = still ? 0.5 : 0.5 + 0.5 * Math.sin(t * 1.9), g = cr * (2.5 + 0.35 * b);
        breathing = !still;
        pen.globalAlpha = 0.3 + 0.3 * b; pen.drawImage(sprite.city, cx - g, cy - g, g * 2, g * 2);
      }
      pen.globalAlpha = 1; pen.drawImage(coin.el, cx - s, cy - s, s * 2, s * 2); }

    // the lights
    pen.globalCompositeOperation = 'lighter';
    for (let i = 0; i < n; i++) {
      if (i === hub) continue;
      const sx = x[i] * z + ox, sy = y[i] * z + oy;
      if (sx < -far || sx > W + far || sy < -far || sy > H + far) continue;
      const see = shows(i, now);
      if (see < 1 && now > born[i]) until = Math.max(until, now + 40);
      if (!see || !shine[i]) continue;
      let r = size[i] * 9.4 * scale, a = shine[i];
      if (people[i]) {
        const crowd = 1.25 + Math.min(people[i], 12) * 0.06;
        breathing = breathing || !still;
        const b = still ? 0.5 : 0.5 + 0.5 * Math.sin(t * 1.9 + phase[i]);
        r *= crowd * (0.92 + 0.3 * b); a = Math.min(1, a * (0.95 + 0.4 * b));
      }
      pen.globalAlpha = a * see;
      pen.drawImage(kind[i], sx - r, sy - r, r * 2, r * 2);
    }
    pen.globalCompositeOperation = 'source-over';
    rings(now, z, scale, ox, oy, t, still);
    placeTag(z, scale, ox, oy);
    const busy = writeNames(now, dt, z, scale, ox, oy);
    marks(z, scale, ox, oy);
    pen.globalAlpha = 1;
    pen.drawImage(roofs, 0, H - roof, W, roof);
    if (busy) until = Math.max(until, now + 60);
  }

  /** What a colour alone would not say: a ring around your own worlds, an open ring for a sign without its coin, small moons for friends. */
  function rings(now, z, scale, ox, oy, t, still) {
    const { n, x, y, size, lights, hub } = sky;
    for (let pass = 0; pass < 2; pass++) {
      pen.beginPath();
      for (let i = 0; i < n; i++) {
        const l = lights[i];
        if (i === hub || (pass ? !l.mine : l.mine || l.lit) || now < born[i] + 200) continue;
        const sx = x[i] * z + ox, sy = y[i] * z + oy, r = pass ? (size[i] + 4.2) * scale : 3.1 * scale;
        if (sx < -20 || sx > W + 20 || sy < -20 || sy > H + 20) continue;
        pen.moveTo(sx + r, sy); pen.arc(sx, sy, r, 0, TURN);
        if (pass && !l.lit) { pen.moveTo(sx + 1.6 * scale, sy); pen.arc(sx, sy, 1.6 * scale, 0, TURN); }      // yours, still dark: a ring with a socket in it
      }
      pen.strokeStyle = pass ? color.ember : color.paper;
      pen.globalAlpha = pass ? 0.95 : 0.4;
      pen.lineWidth = pass ? 1.6 : 1.1;
      pen.stroke();
    }
    pen.fillStyle = color.teal;
    pen.globalAlpha = 1;
    for (let i = 0; i < n; i++) {
      const f = lights[i].friends;
      if (!f) continue;
      const r = i === hub ? coinSize(z) + 9 : (size[i] + 8) * scale, sx = x[i] * z + ox, sy = y[i] * z + oy;
      for (let k = 0; k < f.length; k++) { const a = (still ? 0 : t * 0.7) + k / f.length * TURN - 0.8; pen.beginPath(); pen.arc(sx + Math.cos(a) * r, sy + Math.sin(a) * r, 2.3 * Math.sqrt(scale), 0, TURN); pen.fill(); }
      if (!still) breathing = true;
    }
  }

  let boxes = 0;
  function claim(x0, y0, x1, y1) { const b = boxes++ * 4; taken[b] = x0; taken[b + 1] = y0; taken[b + 2] = x1; taken[b + 3] = y1; }
  function free(x0, y0, x1, y1) { for (let b = 0; b < boxes * 4; b += 4) if (x0 < taken[b + 2] && x1 > taken[b] && y0 < taken[b + 3] && y1 > taken[b + 1]) return false; return true; }
  function measure(i) {
    if (wide[i]) return wide[i];
    let w = pen.measureText(sky.lights[i].name).width;
    if (does[i]) w = low ? w + line * 0.4 + wordWide(does[i]) : Math.max(w, wordWide(does[i]));
    return (wide[i] = w);
  }
  function wordWide(word) {
    if (!words.has(word)) { pen.font = small; words.set(word, pen.measureText(word).width); pen.font = font; }
    return words.get(word);
  }
  /** The name of a place of the house and its word in one line beside the light: away from Overglass, or towards it when something stands there. */
  function beside(i, sx, sy, gap, tall) {
    const half = measure(i) / 2 + 7, out = sky.x[i] < 0 ? -1 : 1, top = sy - tall / 2;
    for (let side = out, k = 0; k < 2; k++, side = -out) {
      const at = sx + side * (gap + half - 5);
      if (at - half < 4 || at + half > W - 4 || !free(at - half, top, at + half, top + tall)) continue;
      nameX[i] = at - sx; nameY[i] = top - sy; shown[i] = 1;
      claim(at - half, top, at + half, top + tall);
      return;
    }
  }
  /** Names, as many as fit without touching each other. True while one of them fades. */
  function writeNames(now, dt, z, scale, ox, oy) {
    const { n, x, y, size, order, lights, hub } = sky, tall = line * 1.15, limit = clamp(Math.round(W * H / 42000), 7, NAMES);
    const cr = coinSize(z);
    let fading = false;
    boxes = 0;
    claim(ox - cr - 8, oy - cr, ox + cr + 8, oy + cr + 4);
    claim(ox - line * 3.7, oy + cr + 4, ox + line * 3.7, oy + cr + line * 1.9);              // its name is wider than the coin
    if (chosen >= 0 && touched) claim(tagX - 4, tagY - 4, tagX + tagW + 4, tagY + tagH + 4);
    pen.textAlign = 'center'; pen.textBaseline = 'top'; pen.lineJoin = 'round';
    pen.font = font;
    if (n <= shown.length) shown.fill(0, 0, n);
    // First my own worlds, whose names I look for: they step inwards at the edge and above their light when there is no room below.
    // Where there is no room at all the ring has to do until one comes closer: two names on each other are none.
    for (let k = 0, left = OWN_NAMES; k < n && left; k++) {
      const i = order[k], gap = (size[i] + 7) * scale;
      if (!lights[i].mine || i === chosen && touched || i >= shown.length || now < born[i] + 300) continue;
      const sx = x[i] * z + ox, sy = y[i] * z + oy;
      if (sx < -gap || sx > W + gap || sy < -gap || sy > H - roof * 0.4) continue;
      const half = measure(i) / 2 + 7, at = clamp(sx, Math.min(half + 4, W / 2), Math.max(W - half - 4, W / 2)), below = sy + gap, above = sy - gap - tall;
      const top = above > 4 && (below + tall > H - roof * 0.62 || (!free(at - half, below, at + half, below + tall) && free(at - half, above, at + half, above + tall))) ? above : Math.max(4, below);
      if (!free(at - half, top, at + half, top + tall)) continue;
      nameX[i] = at - sx; nameY[i] = top - sy;
      shown[i] = 1; left--;
      claim(at - half, top, at + half, top + tall);
    }
    for (let k = 0; k < n; k++) {
      const i = order[k];
      if (boxes > limit && !does[i]) continue;                              // the places of the house stand far enough apart to be named on a small screen too
      if (i === hub || i === chosen || i >= shown.length || shown[i] || now < born[i] + 300) continue;
      const sx = x[i] * z + ox, sy = y[i] * z + oy + (size[i] + 7) * scale;
      if (sx < 0 || sx > W || sy < 0 || sy > H - roof) continue;
      if (low && does[i]) { beside(i, sx, sy - (size[i] + 7) * scale, (size[i] + 7) * scale, tall); continue; }
      // a place of the house steps inwards at the edge, like one's own worlds: on a narrow screen half of them stand there
      const half = measure(i) / 2 + 7, at = does[i] ? clamp(sx, Math.min(half + 4, W / 2), Math.max(W - half - 4, W / 2)) : sx, x0 = at - half, x1 = at + half, y1 = sy + tall * (does[i] ? 1.8 : 1);
      if (x0 < 4 || x1 > W - 4 || !free(x0, sy, x1, y1)) continue;
      nameX[i] = at - sx; nameY[i] = (size[i] + 7) * scale;
      shown[i] = 1;
      claim(x0, sy, x1, y1);
    }
    for (let i = 0; i < n; i++) {
      const to = shown[i] ? 1 : 0;
      if (names[i] !== to) { names[i] = calm() ? to : to ? Math.min(1, names[i] + dt * 5) : Math.max(0, names[i] - dt * 7); fading = true; }
      if (names[i] <= 0) continue;
      const l = lights[i], inline = low && !!does[i], tail = inline ? wordWide(does[i]) + line * 0.4 : 0, sx = x[i] * z + ox + nameX[i] - tail / 2, sy = y[i] * z + oy + nameY[i];
      // brighter with more life in it, but never too dim to read
      pen.globalAlpha = names[i] * (l.mine || l.friends || l.people ? 0.95 : l.lit ? 0.72 + 0.2 * l.glow : 0.6);
      pen.strokeStyle = color.ink; pen.lineWidth = 3; pen.strokeText(l.name, sx, sy);
      pen.fillStyle = l.friends ? color.teal : l.mine ? color.ember : l.house ? color.bulb : color.paper;
      pen.fillText(l.name, sx, sy);
      if (!does[i]) continue;
      pen.font = small;
      const wx = inline ? sx + (wide[i] + line * 0.4) / 2 : sx, wy = inline ? sy + line * 0.08 : sy + line;
      pen.strokeText(does[i], wx, wy);
      pen.fillStyle = color.paper; pen.fillText(does[i], wx, wy);
      pen.font = font;
    }
    if (chosen !== hub || hub < 0 || !touched) {
      pen.font = sign; pen.globalAlpha = 0.95;
      pen.strokeStyle = color.ink; pen.lineWidth = 4; pen.strokeText('OVERGLASS', ox, oy + cr + 9);
      pen.fillStyle = color.bulb; pen.fillText('OVERGLASS', ox, oy + cr + 9);
    }
    return fading;
  }

  /** The glass of the telescope in the middle while keys lead, and a circle around the chosen light. */
  function marks(z, scale, ox, oy) {
    if (chosen < 0) return;
    const { x, y, size, hub } = sky, sx = x[chosen] * z + ox, sy = y[chosen] * z + oy, r = chosen === hub ? coinSize(z) + 6 : Math.max(12, (size[chosen] + 9) * scale);
    pen.strokeStyle = color.bulb; pen.globalAlpha = 1; pen.lineWidth = 2;
    pen.beginPath();
    for (let q = 0; q < 4; q++) { const a = q * TURN / 4 + 0.35; pen.moveTo(sx + Math.cos(a) * r, sy + Math.sin(a) * r); pen.arc(sx, sy, r, a, a + TURN / 4 - 0.7); }
    pen.stroke();
    if (aim !== 'centre' || !(gliding || drag?.moved)) return;
    pen.globalAlpha = 0.55; pen.lineWidth = 1.2;
    pen.beginPath();
    for (let q = 0; q < 4; q++) { const a = q * TURN / 4; pen.moveTo(midX + Math.cos(a) * 9, midY + Math.sin(a) * 9); pen.lineTo(midX + Math.cos(a) * 17, midY + Math.sin(a) * 17); }
    pen.stroke();
  }
  function placeTag(z, scale, ox, oy) {
    if (chosen < 0 || !touched) return;
    const r = chosen === sky.hub ? coinSize(z) + 14 : Math.max(12, (sky.size[chosen] + 9) * scale) + 9, sx = sky.x[chosen] * z + ox, sy = sky.y[chosen] * z + oy;
    const under = sy + r, top = under + tagH > H - roof * 0.62 ? sy - r - tagH : under, x = Math.round(clamp(sx - tagW / 2, 8, Math.max(8, W - tagW - 8))), y = Math.round(Math.max(6, top));
    if (x === tagX && y === tagY) return;
    tagX = x; tagY = y;
    tag.style.transform = `translate(${x}px, ${y}px)`;
  }

  // ── mouse and fingers ─────────────────────────────────────────────────────
  const fingers = new Map();
  let drag = null, pinch = 0;
  const at = e => { const b = canvas.getBoundingClientRect(); return [e.clientX - b.left, e.clientY - b.top]; };
  function spread() { const [a, b] = [...fingers.values()]; return { d: Math.hypot(a[0] - b[0], a[1] - b[1]), x: (a[0] + b[0]) / 2, y: (a[1] + b[1]) / 2 }; }

  canvas.addEventListener('touchstart', e => e.preventDefault(), { passive: false });      // without motion the page of a world opens as the finger goes up, and the click after that would press a button on it
  canvas.addEventListener('pointerdown', e => {
    if (e.button > 0) return;
    touch();
    canvas.setPointerCapture(e.pointerId);
    canvas.focus({ preventScroll: true });
    abort();
    const p = at(e);
    fingers.set(e.pointerId, p);
    drag = { x: p[0], y: p[1], from: p, vx: 0, vy: 0, t: e.timeStamp, moved: false, touch: e.pointerType === 'touch' };
    if (fingers.size === 2) { pinch = spread().d; drag.moved = true; }
    if (!drag.touch) { aim = 'pointer'; [px, py] = p; }
    want.x = eye.x; want.y = eye.y;                                        // a hand on the sky stops it
    wake();
  });
  canvas.addEventListener('pointermove', e => {
    const p = at(e);
    if (!fingers.has(e.pointerId)) { if (e.pointerType !== 'touch') { touch(); aim = 'pointer'; [px, py] = p; wake(); } return; }
    fingers.set(e.pointerId, p);
    if (fingers.size === 2) { const s = spread(); if (pinch > 0) zoom(s.d / pinch, s.x, s.y); pinch = s.d; return; }
    if (!drag || fingers.size > 2) return;
    if (!drag.moved && Math.hypot(p[0] - drag.from[0], p[1] - drag.from[1]) > (drag.touch ? 10 : 5)) { drag.moved = true; canvas.classList.add('is-dragged'); if (drag.touch) aim = 'centre'; }
    if (drag.moved) {
      const dx = (p[0] - drag.x) / eye.z, dy = (p[1] - drag.y) / eye.z, ms = Math.max(1, e.timeStamp - drag.t);
      want.x -= dx; want.y -= dy; keep();
      eye.x = want.x; eye.y = want.y;
      drag.vx = drag.vx * 0.6 + dx / ms * 0.4; drag.vy = drag.vy * 0.6 + dy / ms * 0.4;
    }
    drag.x = p[0]; drag.y = p[1]; drag.t = e.timeStamp;
    if (!drag.touch) [px, py] = p;
    wake();
  });
  function lift(e) {
    if (!fingers.delete(e.pointerId)) return;
    pinch = 0;
    canvas.classList.remove('is-dragged');
    const d = drag;
    if (fingers.size) { const [p] = fingers.values(); drag = { ...d, x: p[0], y: p[1], vx: 0, vy: 0, moved: true }; return; }
    drag = null;
    if (!d || e.type === 'pointercancel') return;
    if (!d.moved) { const i = nearest(d.from[0], d.from[1], d.touch ? TAP : REACH); if (i >= 0 && d.from[1] < H - roof * 0.62) enter(i); return; }
    if (!calm() && e.timeStamp - d.t < 60) { speed = 5; want.x -= d.vx * 190; want.y -= d.vy * 190; keep(); }
    if (d.touch) settle(70);
    wake();
  }
  canvas.addEventListener('pointerup', lift);
  canvas.addEventListener('pointercancel', lift);
  canvas.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse' && !fingers.size && aim === 'pointer') { px = py = -1e4; wake(); } });
  canvas.addEventListener('wheel', e => {
    e.preventDefault();
    abort();
    const [x, y] = at(e);
    zoom(Math.exp(-clamp(e.deltaY * (e.deltaMode ? 33 : 1), -240, 240) * (e.ctrlKey ? 0.008 : 0.0016)), x, y);
  }, { passive: false });

  // ── keys and gamepad ──────────────────────────────────────────────────────
  canvas.addEventListener('keydown', e => {
    if (e.ctrlKey || e.altKey || e.metaKey) return;
    const dir = ARROWS[e.code];
    if (dir) { abort(); if (!held.has(e.code)) { if (!held.size) { glide = 0; hop(dir[0], dir[1]); } held.set(e.code, dir); } wake(); }
    else if (e.key === 'Enter' || e.key === ' ') { if (!e.repeat) enter(chosen); }
    else if (e.key === '+' || e.key === '=') zoom(1.35);
    else if (e.key === '-') zoom(1 / 1.35);
    else if (e.key === 'Home') { abort(); home(); }
    else return;
    e.preventDefault();
    e.stopPropagation();                                                    // the arrows belong to the sky now, not to the buttons around it
  });
  canvas.addEventListener('keyup', e => {
    const cmd = /^Meta/.test(e.code), had = cmd ? held.size > 0 : held.delete(e.code);
    if (cmd) held.clear();                                                  // a Mac does not say when a key is let go of while Cmd is down
    if (had) wake();
  });
  canvas.addEventListener('blur', () => { held.clear(); stick.on = false; wake(); });
  canvas.addEventListener('ui:pad', e => {
    const { button, repeat, stick: leaning } = e.detail, dir = PAD[button];
    if (dir) { if (leaning) { touch(); stick.on = true; aim = 'centre'; abort(); wake(); } else { abort(); hop(dir[0], dir[1]); } }
    else if (button === 'A') { if (!repeat) enter(chosen); }
    else if (button === 'RB' || button === 'RT') zoom(1.4);
    else if (button === 'LB' || button === 'LT') zoom(1 / 1.4);
    else return;
    e.preventDefault();
  });

  return {
    canvas,
    get size() { return sky.n; },
    /** New lights come up one after the other, from the city outwards; one that was not there before gets a moment of its own. */
    set(lights) {
      const next = arrange(lights), now = performance.now(), first = !sky.n, was = chosen >= 0 ? sky.lights[chosen]?.id : null, quiet = calm();
      const b = new Float32Array(next.n), a = new Float32Array(next.n), w = new Float32Array(next.n), dx = new Float32Array(next.n), dy = new Float32Array(next.n);
      Object.assign(edge, { x0: 0, y0: 0, x1: 0, y1: 0 });
      for (let i = 0; i < next.n; i++) {
        const old = first ? undefined : sky.at.get(lights[i].id);
        b[i] = quiet ? -1e4 : old !== undefined ? born[old] : first ? now + 60 + Math.hypot(next.x[i], next.y[i]) * 0.34 : now;
        if (old !== undefined) { a[i] = names[old]; dx[i] = nameX[old]; dy[i] = nameY[old]; if (sky.lights[old].name === lights[i].name) w[i] = wide[old]; }
        edge.x0 = Math.min(edge.x0, next.x[i]); edge.x1 = Math.max(edge.x1, next.x[i]); edge.y0 = Math.min(edge.y0, next.y[i]); edge.y1 = Math.max(edge.y1, next.y[i]);
      }
      kind = lights.map(l => (l.friends ? sprite.friends : l.mine ? sprite.mine : l.house ? sprite.house : sprite.other[Math.floor(chance(l.id, 9) * 3)]));
      does = lights.map(l => (l.hub ? '' : houseAt(l.slug)?.does ?? ''));
      thick = clamp((250 / Math.max(1, next.n)) ** 0.22, 0.6, 1.35);         // few lights may be large, many must not blind
      sky = next; born = b; names = a; wide = w; nameX = dx; nameY = dy;
      chosen = -1;                                                           // choose() looks again and writes the tag anew
      if (was && next.at.has(was)) noted = now;                              // the same light with news makes no sound
      if (flight) { const i = next.at.get(was); if (i === undefined) abort(); else flight.i = i; }
      if (W && !looked) look();
      wake(first && !quiet ? 1100 : 300);
    },
    /** Where a light is in the picture, for tests: { x, y } or null. */
    where(id) { const i = sky.at.get(id); return i === undefined ? null : { x: (sky.x[i] - eye.x) * eye.z + midX, y: (sky.y[i] - eye.y) * eye.z + midY }; },
    /** Where the name of a light stands in the picture, for tests: { x0, x1, y } or null while it is not written. */
    named(id) { const i = sky.at.get(id), p = this.where(id); return i === undefined || !shown[i] ? null : { x0: p.x + nameX[i] - wide[i] / 2, x1: p.x + nameX[i] + wide[i] / 2, y: p.y + nameY[i] }; },
    get chosen() { return chosen >= 0 ? sky.lights[chosen] : null; },
    zoom, home,
    focus() { canvas.focus({ preventScroll: true }); },
    stop() {
      stopped = true;
      abort();
      pause();
      watch.disconnect();
      canvas.width = canvas.height = 0;                                      // gives the memory back at once
    },
  };
}
