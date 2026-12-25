// What stands on the plaza on the great evening: the Great Meter on both faces of the coin with its dial as large as a house, three cables to three posts, and the
// lantern of Odile Wick. All of it is drawn from the state of the room and the shared clock; nothing of it is a prop. The plaque that stays is one. Owner: L19.
import { GREAT, LANTERN, METER, NIGHT, SHOW, STANDS, glow, turns } from '../../shared/great.js';

const ENAMEL = '#8d8799', DEEP = '#4b4656', DARK = '#2b2736', PALE = '#e9e2d4', BRASS = '#d09a4e', EMBER = '#ff7a3d', WARM = '#ffd27a';
const LIFT = 46;                              // metres above its place from which it comes down
const POST = 3.4;                             // height of a post
const REST = 0.02;                            // turns the needle trembles before it runs
const FLY = { ms: 1250, out: 9, up: 5, side: 3.2, fall: 34 };      // a bolt that has jumped out: until it lands on the glass, and m/s, m/s²
const LEAN = 0.011, SINK = 0.13;              // with every bolt that is out the meter hangs more crooked (radians) and lower (metres)
const lean = n => (n % 2 ? 1 : -1) * n * LEAN;
const clamp = (v, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v));

export function createScene(folk) {
  const { app } = folk, { THREE, scene } = app.engine, kit = () => app.props.kit;
  let jumped = null;                          // { i, t0, landed } the bolt that is in the air
  let all = null, glass = null;               // all: { group, boxes: [{ body, dials: [{ hand, arc }] }], posts, wires, lantern }

  /** A dial that faces +Z: the round, its marks, a lit part and a hand. */
  function dial(k, r) {
    const parts = [k.cyl(r * 1.07, r * 1.07, 0.3, k.mat({ color: BRASS, rough: 0.35, metal: 0.7 }), [0, 0, 0], 48), k.cyl(r, r, 0.34, k.mat({ color: PALE, rough: 0.6, glow: PALE, glowPower: 0.5 }), [0, 0, 0.02], 48)];
    for (const p of parts) p.rotation.x = Math.PI / 2;
    const ink = k.mat({ color: DARK, rough: 0.6 });
    for (let i = 0; i < 24; i++) { const a = i / 24 * Math.PI * 2, long = i % 6 ? 0.07 : 0.14, m = k.box(r * (i % 6 ? 0.02 : 0.045), r * long, 0.05, ink, [Math.sin(a) * r * (0.95 - long / 2), Math.cos(a) * r * (0.95 - long / 2), 0.2]); m.rotation.z = -a; parts.push(m); }
    const face = k.join(k.group(parts)), hot = k.mat({ color: EMBER, glow: EMBER, glowPower: 1.5 }), arc = new THREE.Mesh(new THREE.RingGeometry(r * 0.5, r * 0.84, 24, 1, 0, 1), hot);
    arc.position.z = 0.22;
    const hand = k.join(k.group(k.box(r * 0.075, r * 0.92, 0.1, ink, [0, r * 0.38, 0.3]), k.cyl(r * 0.11, r * 0.11, 0.3, ink, [0, 0, 0.26], 20)));
    return { group: k.group(face, arc, hand), hand, arc, r, hot, left: -1 };
  }
  function mark(d, id, left) {
    if (d.left === left) return;
    d.left = left;
    const [a, b] = glow(id, Math.max(1, left)), full = Math.PI * 2;          // the hand goes with the clock from the top, a ring is drawn against it from the right
    d.arc.geometry.dispose();
    d.arc.geometry = new THREE.RingGeometry(d.r * 0.5, d.r * 0.84, 28, 1, Math.PI / 2 - b * full, (b - a) * full);
  }

  /** One of the two boxes, its front towards +Z. */
  function box(k) {
    // its light is measured where the group stands, and that is inside the coin: so all of it glows a little
    const { w, h, d } = METER, enamel = k.mat({ color: ENAMEL, rough: 0.36, glow: ENAMEL, glowPower: 0.3 }), deep = k.mat({ color: DEEP, rough: 0.36, glow: DEEP, glowPower: 0.35 }), brass = k.mat({ color: BRASS, rough: 0.35, metal: 0.4, glow: BRASS, glowPower: 0.35 });
    const body = k.join(k.group(
      k.box(w, h, d, enamel, [0, 0, 0], { bevel: 0.5 }), k.box(w + 1, 0.9, d + 0.8, deep, [0, h / 2, 0], { bevel: 0.2 }), k.box(w + 1, 0.9, d + 0.8, deep, [0, -h / 2, 0], { bevel: 0.2 }),
      k.box(w * 0.5, 1.7, 0.4, brass, [0, -h / 2 + 1.5, d / 2]), k.box(0.5, 1.2, 0.5, k.mat({ color: DARK, rough: 0.5 }), [0, -h / 2 + 1.5, d / 2 + 0.05]),
      ...[-1, 1].flatMap(s => [k.box(0.8, 0.8, 3.4, deep, [s * w * 0.36, h * 0.3, -d / 2 - 1.2]), k.box(0.8, 0.8, 3.4, deep, [s * w * 0.36, -h * 0.3, -d / 2 - 1.2])]),
    ));
    const big = dial(k, METER.dial), sides = [-1, 1].map(s => { const one = dial(k, 1.75); one.group.position.set(s * (w / 2 + 0.05), 1.2, 0); one.group.rotation.y = s * Math.PI / 2; return one; });
    big.group.position.set(0, 1.2, d / 2 + 0.05);
    const no = k.sign('No. 1', { color: '#f2edf5', size: 1.5, font: 'barlow', glow: 0.25 }), title = k.sign('ALL LAMPS, FOR A SMALL CHARGE', { color: DARK, size: 0.78, font: 'barlow' });
    no.position.set(0, h / 2 + 1.2, d / 2 - 0.4); title.position.set(0, -h / 2 + 3.1, d / 2 + 0.06);
    const bolts = Array.from({ length: GREAT.bolts }, (_, i) => {
      const a = (i + 0.5) / GREAT.bolts * Math.PI * 2, b = k.cyl(0.5, 0.56, 0.6, brass, [Math.sin(a) * 5.45, 1.2 + Math.cos(a) * 5.45, d / 2 + 0.2], 6);
      b.rotation.x = Math.PI / 2;
      b.userData = { x: b.position.x, y: b.position.y, z: b.position.z, a };
      return b;
    });
    return { group: k.group(body, big.group, sides.map(s => s.group), no, title, bolts), dials: [big, ...sides], bolts };
  }

  function build(g) {
    glass = g;
    const k = kit(), group = new THREE.Group(), deep = k.mat({ color: DEEP, rough: 0.4, glow: DEEP, glowPower: 0.4 }), rubber = k.mat({ color: '#6b6478', rough: 0.7, glow: '#6b6478', glowPower: 0.25 }), boxes = [1, -1].map(s => {
      const b = box(k);
      b.group.position.set(s * METER.x, METER.y, 0); b.group.rotation.y = s * Math.PI / 2;
      group.add(b.group);
      return { ...b, side: s };
    });
    const posts = STANDS.map(s => {
      const post = k.join(k.group(k.cyl(0.16, 0.2, POST, deep, [0, POST / 2, 0], 12), k.box(1.1, 0.12, 1.1, deep, [0, 0.06, 0]), k.box(0.62, 0.5, 0.62, deep, [0, POST - 0.1, 0]), k.ball(0.2, k.mat({ color: '#dfe6f5', glow: '#dfe6f5', glowPower: 1.6 }), [0, POST + 0.32, 0])));
      post.position.set(s.x, 0, s.z);
      group.add(post);
      return post;
    });
    const wires = STANDS.map((s, i) => {
      const side = s.x >= 0 ? 1 : -1, a = [side * (METER.x + 1), METER.y - METER.h / 2, s.z * 0.16], b = [s.x, POST + 0.1, s.z], points = [];
      for (let n = 0; n <= 14; n++) { const q = n / 14; points.push([a[0] + (b[0] - a[0]) * q, a[1] + (b[1] - a[1]) * q - Math.sin(q * Math.PI) * 0.9, a[2] + (b[2] - a[2]) * q]); }
      const mesh = k.join(k.group(k.tube(points, 0.2, rubber)));
      group.add(mesh);
      return { mesh, a, b, fallen: 0, i };
    });
    const flame = k.ball(0.17, k.mat({ color: WARM, glow: WARM, glowPower: 3 }), [LANTERN.x, LANTERN.y, LANTERN.z]), iron = k.mat({ color: '#2a2433', rough: 0.5, metal: 0.4 });
    const lantern = k.group(k.join(k.group(
      k.box(0.44, 0.05, 0.44, iron, [LANTERN.x, LANTERN.y - 0.25, LANTERN.z]), k.box(0.44, 0.05, 0.44, iron, [LANTERN.x, LANTERN.y + 0.3, LANTERN.z]), k.cyl(0.04, 0.16, 0.14, iron, [LANTERN.x, LANTERN.y + 0.39, LANTERN.z], 8),
      ...[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([x, z]) => k.box(0.035, 0.55, 0.035, iron, [LANTERN.x + x * 0.2, LANTERN.y + 0.02, LANTERN.z + z * 0.2])),
      k.cyl(0.05, 0.05, 0.75, iron, [LANTERN.x, 0.4, LANTERN.z], 8), k.cyl(0.24, 0.28, 0.06, iron, [LANTERN.x, 0.03, LANTERN.z], 12),
    )), flame);
    group.add(lantern);
    group.position.set(g.x, g.y, g.z);
    app.engine.lit(group);
    scene.add(group);
    all = { group, boxes, posts, wires, flame, dust: false };
  }

  /** Bolt i on its way down, k seconds after it has jumped. */
  function fly(bolt, k) {
    const { x, y, z, a } = bolt.userData;
    bolt.position.set(x + Math.sin(a) * FLY.side * k, y + FLY.up * k - FLY.fall / 2 * k * k, z + FLY.out * k);
    bolt.rotation.set(Math.PI / 2 + k * 9, k * 5, 0);
  }
  function home(bolt) { const { x, y, z } = bolt.userData; bolt.position.set(x, y, z); bolt.rotation.set(Math.PI / 2, 0, 0); }
  /** Sparks where bolt i sits, or dust where it lands, on both faces of the coin. */
  function burst(name, i, k, count) {
    for (const b of all.boxes) { const { x, y, a } = b.bolts[i].userData; app.fx.burst(name, [glass.x + b.side * (METER.x + METER.d / 2 + 0.5 + FLY.out * k), glass.y + (k ? 0.3 : METER.y + y), glass.z - b.side * (x + Math.sin(a) * FLY.side * k)], { count, scale: 2 }); }
  }

  function clear() {
    jumped = null;
    if (!all) return;
    scene.remove(all.group);
    app.engine.dispose(all.group);
    all = null;
  }

  return {
    /** Every frame. Answers how far down the meter hangs, 0 to 1. */
    draw(state, g, now) {
      if (!all) build(g);
      const { phase, at, left, from } = state, t = now - at, shown = phase !== 'gather', down = phase === 'dark' ? 1 - (1 - clamp((t - NIGHT.lamps) / (NIGHT.meter - NIGHT.lamps))) ** 3 : phase === 'lost' ? 1 - clamp((t - 800) / 4500) ** 2 : 1;
      const fall = phase === 'light' ? clamp(t / SHOW.ground) : 0, melt = phase === 'light' ? clamp((t - SHOW.wave) / 1100) : 0, n = shown ? turns(from || now, Math.max(1, left), now) : 0;
      // the last bolt is on its way: after it the meter swings once or twice and hangs a little worse than before
      const n0 = phase === 'dark' || phase === 'cables' ? 0 : GREAT.bolts - left, since = jumped ? now - jumped.t0 : Infinity, swing = jumped && !folk.calm() ? Math.exp(-since / 420) * Math.cos(since / 150) : 0;
      const tilt = lean(n0) + (lean(n0 - 1) - lean(n0)) * swing, sunk = n0 - (jumped ? Math.exp(-since / 160) : 0);
      for (const b of all.boxes) {
        const { group, side } = b, low = METER.h / 2 * (1 - melt);
        group.visible = shown && down > 0 && melt < 1;
        if (!group.visible) continue;
        const high = METER.y - sunk * SINK;
        group.position.y = fall ? high + (low - high) * fall ** 2 : high + (1 - down) * LIFT;
        group.position.x = side * (METER.x + fall ** 2 * 1.6);
        group.rotation.z = (tilt + Math.sin(fall * Math.PI) * 0.05 * side) * (1 - melt);
        group.scale.y = Math.max(0.02, 1 - melt);
        for (const d of b.dials) {
          mark(d, state.id, left);
          d.hand.rotation.z = -(phase === 'meter' ? (n || Math.sin(now / 90) * REST) : phase === 'light' ? 0.5 : Math.sin(now / 700) * REST) * Math.PI * 2;
          d.arc.visible = phase === 'meter' && left > 0;
        }
        for (let i = 0; i < b.bolts.length; i++) {
          const bolt = b.bolts[i], air = jumped?.i === i && since < FLY.ms;
          bolt.visible = i < left || air;
          if (air) fly(bolt, since / 1000); else if (i < left && bolt.position.z !== bolt.userData.z) home(bolt);
        }
      }
      if (jumped && !jumped.landed && since >= FLY.ms) { jumped.landed = true; if (!fall) burst('dust', jumped.i, FLY.ms / 1000, 8); }
      for (const w of all.wires) {
        const cut = state.stands[w.i], gone = phase === 'light' ? 1 : cut ? clamp((now - cut) / 900) : 0;
        w.mesh.visible = shown && down >= 1 && gone < 1;
        w.mesh.position.y = -(gone ** 2) * 9; w.mesh.scale.y = 1 - gone * 0.9;
      }
      for (const p of all.posts) p.visible = shown && !(phase === 'light' && t > SHOW.wave);
      all.flame.visible = !(phase === 'light' && t > SHOW.puff && t < SHOW.relit + 1500);
      return down;
    },
    /** Places that keep some light in the dark: the dials, the posts that still hold a cable, the lantern. */
    pools(state, g, out) {
      const { phase } = state, meter = all?.boxes[0].group.visible && phase !== 'light', low = phase === 'light' || !meter ? 0 : 0.92, y = g.y + (all?.boxes[0].group.position.y ?? 0) + 1;
      const set = (i, x, py, z, r, k) => { const p = out[i] ??= {}; p.x = x; p.y = py; p.z = z; p.r = r; p.k = k; };
      set(0, g.x + 8.4, y, g.z, 9.5, low); set(1, g.x - 8.4, y, g.z, 9.5, low);
      STANDS.forEach((s, i) => set(2 + i, g.x + s.x, g.y + 1.6, g.z + s.z, 6.5, phase !== 'gather' && phase !== 'light' && phase !== 'lost' && !state.stands[i] ? 0.8 : 0));
      set(5, g.x + LANTERN.x, g.y + LANTERN.y, g.z + LANTERN.z, 7, all?.flame.visible ? 0.95 : 0);
      set(6, app.player.x, app.player.y + 1, app.player.z, 5.5, 0.34);         // one's own hands before one's eyes
      return out;
    },
    wires(g, out) {
      if (all) for (let i = 0; i < all.wires.length; i++) {
        const w = all.wires[i], o = out[i] ??= { a: [0, 0, 0], b: [0, 0, 0], k: 0 };
        o.a[0] = g.x + w.a[0]; o.a[1] = g.y + w.a[1]; o.a[2] = g.z + w.a[2];
        o.b[0] = g.x + w.b[0]; o.b[1] = g.y + w.b[1]; o.b[2] = g.z + w.b[2];
        o.k = w.mesh.visible ? 0.55 : 0;
      }
      return out;
    },
    /** This bolt has jumped out just now. */
    out(i) {
      if (!all) return;
      jumped = { i, t0: folk.now(), landed: false };
      burst('sparks', i, 0, 34);
      app.audio.play('folk:great-bolt');
      app.camera?.shake?.(folk.calm() ? 0 : 0.22);
    },
    clear,
    get glass() { return glass; },
  };
}
