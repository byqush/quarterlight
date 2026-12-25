// The yard itself: the painted boards, the crane that never stops, the first sentence somebody reads here. Owner: W15.1.
import { PROP } from '../shared/ids.js';
import { CRANE } from '../shared/defs/yard.js';
import { clang, noise, tone } from './lib.js';
import { arrival } from './yard/arrival.js';

const INK = '#141020', FACE = [4, 2.4];                       // metres of a board, without its feet
const PX = 256;                                               // canvas pixels per metre
const HINT_MS = 1600;                                         // after arriving: first the eyes, then the words

// ── the painted board ─────────────────────────────────────────────────────
/** Breaks a line in two where the halves come out most alike; after a full stop is best. */
export function halves(text) {
  const t = text.trim();
  if (t.length < 15 || !t.includes(' ')) return t ? [t] : [];
  let at = -1, best = Infinity;
  for (let i = t.indexOf(' '); i > 0; i = t.indexOf(' ', i + 1)) { const off = Math.abs(i - t.length / 2) - (/[.!?]/.test(t[i - 1]) ? 6 : 0); if (off < best) { best = off; at = i; } }
  return [t.slice(0, at), t.slice(at + 1)];
}

/** An arrow as thick as sign painters make them, pointing up, in a square of size s around 0, 0. */
function arrowPath(g, s) {
  const r = s / 2;
  g.beginPath();
  for (const [x, y] of [[0, -r], [r * 0.92, -r * 0.02], [r * 0.36, -r * 0.02], [r * 0.36, r], [-r * 0.36, r], [-r * 0.36, -r * 0.02], [-r * 0.92, -r * 0.02]]) g.lineTo(x, y);
  g.closePath();
}
const TURNS = { up: 0, right: Math.PI / 2, down: Math.PI, left: -Math.PI / 2 };

function paintBoard({ title, text, color, arrow }) {
  const c = document.createElement('canvas'), g = c.getContext('2d'), w = c.width = FACE[0] * PX, h = c.height = Math.round(FACE[1] * PX);
  g.fillStyle = color; g.fillRect(0, 0, w, h);
  // Worn paint: long scratches and a darker foot, always the same for the same board
  let seed = 7;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  g.strokeStyle = INK;
  for (let i = 0; i < 46; i++) { const x = rnd() * w, y = rnd() * h; g.globalAlpha = 0.05 + rnd() * 0.1; g.lineWidth = 1 + rnd() * 3; g.beginPath(); g.moveTo(x, y); g.lineTo(x + rnd() * 120 - 60, y + 20 + rnd() * 90); g.stroke(); }
  const foot = g.createLinearGradient(0, h * 0.6, 0, h);
  foot.addColorStop(0, 'rgba(20,16,32,0)'); foot.addColorStop(1, 'rgba(20,16,32,.28)');
  g.globalAlpha = 1; g.fillStyle = foot; g.fillRect(0, 0, w, h);
  g.strokeStyle = INK; g.lineWidth = 12; g.strokeRect(26, 26, w - 52, h - 52);

  const turned = TURNS[arrow], right = arrow === 'right', plate = turned === undefined ? 0 : h * 0.44;
  if (plate) {                                                // the arrow stands on the side it points to
    const x = right ? w - 26 - plate : 26;
    g.fillStyle = INK; g.fillRect(x, 26, plate, h - 52);
    g.save(); g.translate(x + plate / 2, h / 2); g.rotate(turned); g.fillStyle = color; arrowPath(g, plate * 0.74); g.fill(); g.restore();
  }
  const x0 = (right ? 26 : 26 + plate) + 48, room = w - 52 - plate - 96, mid = x0 + room / 2;
  g.fillStyle = INK; g.textAlign = 'center'; g.textBaseline = 'middle';
  /** Lines that belong together, all as large as the longest of them fits. */
  const write = (lines, font, most, y) => {
    g.font = font.replace('{}', '100');
    const px = Math.min(most, ...lines.map(l => room / Math.max(1, g.measureText(l).width) * 100));
    g.font = font.replace('{}', px);
    lines.forEach((l, i) => g.fillText(l, mid, y + (i - (lines.length - 1) / 2) * px * 1.08));
  };
  const lines = halves(text);
  if (title) write([title.toUpperCase()], '400 {}px Bungee', 210, lines.length ? h * 0.3 : h * 0.52);
  if (lines.length) write(lines, '700 {}px "Barlow Condensed"', title ? 122 : 170, title ? h * 0.69 : h * 0.5);
  return c;
}

export function create(arena) {
  const { app } = arena, painted = new Map();                 // data as JSON -> texture

  function face(kit, data) {
    const key = JSON.stringify([data.title, data.text, data.color, data.arrow]);
    let map = painted.get(key);
    if (!map) {
      painted.set(key, map = new kit.THREE.CanvasTexture(paintBoard(data)));
      map.colorSpace = kit.THREE.SRGBColorSpace; map.anisotropy = 8; map.userData.shared = true;
    }
    return kit.mat({ map, rough: 0.55, glow: '#ffffff', glowPower: 0.3 });
  }
  app.bus.on('world:leave', () => { for (const map of painted.values()) map.dispose(); painted.clear(); });

  app.props.model(PROP.sign, { build(kit, data) {
    const steel = kit.mat({ color: '#2b2d38', rough: 0.45, metal: 0.5 }), wood = kit.mat({ color: '#4a3428', rough: 0.85 }), lamp = kit.mat({ color: '#ffd9a0', glow: true, glowPower: 2.2 });
    const [w, h] = FACE, y = 0.75 + h / 2, g = kit.group();
    for (const x of [-1.6, 1.6]) g.add(kit.box(0.16, 3.2, 0.16, steel, [x, 1.6, -0.14]), kit.box(0.5, 0.12, 0.6, steel, [x, 0.06, -0.1]));
    g.add(kit.box(w + 0.12, h + 0.12, 0.1, wood, [0, y, -0.03]), kit.box(w + 0.2, 0.09, 0.22, steel, [0, 0.75 + h + 0.09, 0.02]));
    for (const x of [-1.15, 1.15]) {                          // two lamps on bent arms
      g.add(kit.tube([[x, 0.75 + h + 0.1, 0], [x, 0.75 + h + 0.3, 0.25], [x, 0.75 + h + 0.24, 0.55]], 0.025, steel), kit.cyl(0.05, 0.16, 0.14, steel, [x, 0.75 + h + 0.18, 0.6]), kit.ball(0.085, lamp, [x, 0.75 + h + 0.1, 0.6]));
    }
    const plane = new kit.THREE.Mesh(new kit.THREE.PlaneGeometry(w, h), face(kit, data));
    plane.position.set(0, y, 0.03);
    g.add(plane);
    return g;
  } });

  arrival(arena);

  // ── the crane ───────────────────────────────────────────────────────────
  // It picks a bale from one heap and drops it on the other, for ever. Everything follows from the server time, so everybody sees the same bale fall.
  const ROUND = 46000, OUT = 21, HIGH = 13.6, FROM = -0.35, TO = 2.25, FALL = 23.4;               // ms per round; metres of the arm, height of the arm, its two directions; second at which the bale falls
  const ease = (t, a, b) => { const k = Math.min(1, Math.max(0, (t - a) / (b - a))); return k * k * (3 - 2 * k); };

  app.audio.define('arena:yard-drop', { bus: 'ambience', volume: 0.38, seconds: 2.2, near: 40, far: 190, caption: '', make(ctx, out, at) {
    clang(ctx, out, at, { f: 118, gain: 0.5, d: 1.5, bright: 0.4 }); noise(ctx, out, at, { f: 420, to: 90, gain: 0.7, d: 0.7, q: 0.6 }); tone(ctx, out, at, { f: 62, to: 34, gain: 0.6, d: 0.6 });
    for (let i = 0; i < 5; i++) clang(ctx, out, at + 0.25 + Math.random() * 1.1, { f: 300 + Math.random() * 500, gain: 0.08, d: 0.3, bright: 0.6 });
  } });

  app.props.model(CRANE, {
    build(kit) {
      const paint = kit.mat({ color: '#c0892f', rough: 0.5, metal: 0.25 }), dark = kit.mat({ color: '#2b2d38', rough: 0.45, metal: 0.5 }), warm = kit.mat({ color: '#ffc873', glow: true, glowPower: 1.7 }), red = kit.mat({ color: '#ff4f7b', glow: true, glowPower: 2.4 });
      const beam = (g, a, b, r, mat) => g.add(kit.tube([a, b], r, mat));
      const mast = kit.group(), top = kit.group(), S = 1;
      for (const x of [-S, S]) for (const z of [-S, S]) mast.add(kit.box(0.26, 11.4, 0.26, paint, [x, 5.7, z], { bevel: 0 }));
      for (let i = 0; i < 5; i++) { const y = i * 2.2 + 0.2; for (const s of [-S, S]) { beam(mast, [-S, y, s], [S, y + 2.2, s], 0.06, paint); beam(mast, [s, y, S], [s, y + 2.2, -S], 0.06, paint); } }
      mast.add(kit.box(3, 0.5, 3, dark, [0, 11.6, 0]));
      // everything that turns
      top.add(kit.box(2.2, 2.2, 2, paint, [-0.4, 13, 0]), kit.box(1.7, 1.9, 1.5, dark, [1.3, 12.9, 1.5]), kit.box(1.2, 0.9, 0.06, warm, [1.4, 13.1, 2.27]), kit.box(0.06, 0.9, 1.1, warm, [2.17, 13.1, 1.5]));
      for (const z of [-0.6, 0.6]) { beam(top, [-8, HIGH, z], [25, HIGH, z], 0.13, paint); }
      beam(top, [-1, HIGH + 1.5, 0], [24, HIGH + 1.1, 0], 0.11, paint);
      for (let x = 0; x < 24; x += 2) { beam(top, [x, HIGH, -0.6], [x + 1, HIGH + 1.4, 0], 0.05, paint); beam(top, [x + 1, HIGH + 1.4, 0], [x + 2, HIGH, 0.6], 0.05, paint); }
      top.add(kit.box(0.4, 5, 0.4, paint, [-0.6, 16.4, 0]), kit.box(3, 2.4, 2, dark, [-7.4, 13, 0]), kit.ball(0.26, red, [25, HIGH + 0.4, 0]), kit.ball(0.26, red, [-0.6, 19.1, 0]));
      beam(top, [-0.6, 18.8, 0], [18, HIGH + 1.3, 0], 0.05, dark); beam(top, [-0.6, 18.8, 0], [-7.4, HIGH + 0.4, 0], 0.05, dark);
      const arm = kit.join(top), rope = kit.group(kit.cyl(0.05, 0.05, 1, dark, [0, -0.5, 0], 6));
      const magnet = kit.join(kit.group(kit.cyl(0.5, 1.5, 0.5, dark, [0, 0.55, 0]), kit.cyl(1.55, 1.55, 0.3, paint, [0, 0.2, 0]), kit.cyl(1.2, 1.2, 0.06, warm, [0, 0.03, 0])));
      const bale = kit.group(kit.box(2.2, 2, 2.2, kit.mat({ color: '#7a4630', rough: 0.6, metal: 0.3 }), [0, -1.02, 0], { bevel: 0.12 }));
      rope.position.set(OUT, HIGH, 0); magnet.position.set(OUT, 0, 0); magnet.add(bale); arm.add(rope, magnet);
      const view = kit.group(kit.join(mast), arm);
      view.userData = { reach: 30, arm, rope, magnet, bale, foot: null, last: 0 };
      return view;
    },
    update(view, prop) {
      const u = view.userData, now = arena.now(), t = ((now % ROUND) + ROUND) % ROUND / 1000;
      u.foot ??= [FROM, TO].map(a => { const x = prop.x + Math.cos(a) * OUT, z = prop.z - Math.sin(a) * OUT, y = app.voxels.world?.top(Math.floor(x), Math.floor(z)) ?? 0; return Math.max(-20, Math.min(HIGH - 6, y - prop.y)); });
      const there = ease(t, 9, 19.5), back = ease(t, 27.5, 38);
      u.arm.rotation.y = FROM + (TO - FROM) * (there - back);
      const loaded = t > 5 && t < FALL, low = t < 14 ? ease(t, 0, 4) - ease(t, 5.4, 9) : ease(t, 19.5, 22.6) - ease(t, 24.2, 27.5);
      const down = u.foot[t < 14 ? 0 : 1] + 2.2, y = (HIGH - 4) + (down - (HIGH - 4)) * low;
      u.magnet.position.y = y;
      u.rope.scale.y = Math.max(0.1, HIGH - y - 0.75);
      u.bale.visible = loaded;
      const turning = (there > 0 && there < 1) || (back > 0 && back < 1);
      u.magnet.rotation.z = turning && !arena.calm() ? Math.sin(now / 700) * 0.05 : 0;
      if (u.last < FALL && t >= FALL && t - FALL < 1) {
        const x = prop.x + Math.cos(TO) * OUT, z = prop.z - Math.sin(TO) * OUT, at = [x, prop.y + down - 2, z];
        app.fx.burst('dust', at, { count: 26, scale: 4 });
        if (arena.flashes()) app.fx.burst('sparks', at, { count: 30, scale: 2 });
        app.audio.play('arena:yard-drop', { at });
      }
      u.last = t;
    },
  });

  // ── the first sentence ──────────────────────────────────────────────────
  let timer = 0;
  app.bus.on('world:enter', () => {
    clearTimeout(timer);
    if (!arena.inYard()) return;
    const free = () => arena.inYard() && !arena.me().bout && !arena.rings?.asks?.();              // whoever stands at the Ring and is asked something has found their way
    timer = setTimeout(() => { if (free()) app.tryUse('shell')?.hint('arena.yard', 'Follow the yellow lines to the lift down into the Pit. Up here nobody can hurt you.', { once: true, still: free }); }, HINT_MS);
  });
  app.bus.on('world:leave', () => clearTimeout(timer));
  return {};
}
