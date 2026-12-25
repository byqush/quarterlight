// What Amalgam hangs on a door, as one sees and touches it: a heavy cloth over the marquee, a grey meter on a foot beside the right post, the bell of the office,
// and the bag on a Collector's back. Owner: W19.5.
//
// The cloth is a tent of rings around the marquee. Its folds are part of the shape, so it costs one draw call and no animation while it hangs.
import { BOLTS, field, needle } from '../../shared/raid.js';

const CLOTH = '#5d5868', ENAMEL = '#8d8799', DEEP = '#4b4656', PALE = '#c9c4d0', BRASS = '#d09a4e', LAMP = '#dfe6f5';
const ROUND = 64;                             // points of one ring
// [height, half width, half depth, depth of the folds]
const RINGS = [
  [5.47, 0.1, 0.06, 0], [5.44, 0.42, 0.26, 0], [5.3, 0.74, 0.4, 0.01], [5.12, 1.05, 0.52, 0.02], [4.93, 1.78, 0.62, 0.03], [4.8, 1.96, 0.69, 0.035], [4.4, 1.99, 0.71, 0.045],
  [3.98, 2.0, 0.71, 0.05], [3.82, 1.955, 0.665, 0.03], [3.74, 1.955, 0.665, 0.03], [3.6, 2.02, 0.73, 0.075], [3.32, 2.09, 0.8, 0.1],
];
const DIAL = { y: 0.13, z: 0.135, r: 0.17, from: Math.PI * 0.82, to: Math.PI * 0.18 };         // relative to the box of the meter; angles from right to left
const BOX = [2.4, 1.3, 0.5];                  // its dial is METER in shared/raid.js
const POST = -0.9;                            // the post of the door, from the box: two arms hold on to it
const CORNERS = [[-0.19, 0.29], [0.19, 0.29], [0.19, -0.29], [-0.19, -0.29]];                  // the bolts leave in this order from the end
const FALL_MS = 1250, LIE_MS = 900;

/** A point on a rectangle with round corners, a from 0 to 1 around it. */
function around(a, hx, hz) {
  const t = a * Math.PI * 2, c = Math.cos(t), s = Math.sin(t), n = 0.32;                       // a super-ellipse: nearly a box, soft at the corners
  return [Math.sign(c) * Math.abs(c) ** n * hx, Math.sign(s) * Math.abs(s) ** n * hz];
}

export function createMeter(folk) {
  const { app } = folk, { THREE } = app.engine, falling = [];
  let cloth = null;

  function hoodShape() {
    if (cloth) return cloth;
    const position = [], index = [], n = ROUND + 1;
    RINGS.forEach(([y, hx, hz, deep], r) => {
      for (let i = 0; i <= ROUND; i++) {
        const a = (i % ROUND) / ROUND, [x, z] = around(a, hx, hz), l = Math.hypot(x, z) || 1, wave = Math.sin(a * Math.PI * 2 * 17 + Math.sin(a * 31) * 0.9) * 0.62 + Math.sin(a * Math.PI * 2 * 9 + 1.3) * 0.38;
        position.push(x + x / l * wave * deep * 0.4, y + (r === RINGS.length - 1 ? wave * 0.05 - 0.02 * Math.sin(a * Math.PI * 4) : 0), z + Math.sign(z) * Math.min(1, Math.abs(z) / hz) * wave * deep);
      }
    });
    for (let r = 0; r + 1 < RINGS.length; r++) for (let i = 0; i < ROUND; i++) { const a = r * n + i, b = a + n; index.push(a, a + 1, b + 1, a, b + 1, b); }
    cloth = new THREE.BufferGeometry();
    cloth.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
    cloth.setIndex(index);
    cloth.computeVertexNormals();
    cloth.userData.shared = true;
    return cloth;
  }

  function hood(kit) {
    const mesh = new THREE.Mesh(hoodShape(), kit.mat({ color: CLOTH, rough: 0.95, side: THREE.DoubleSide })), rope = [];
    for (let i = 0; i <= 24; i++) { const [x, z] = around(i / 24, 2.0, 0.71); rope.push([x, 3.78, z]); }
    const ties = kit.join(kit.group(
      kit.tube(rope, 0.026, kit.mat({ color: '#a59d8e', rough: 0.9 })),
      kit.tube([[0.5, 3.78, 0.73], [0.44, 3.5, 0.84], [0.5, 3.24, 0.87]], 0.022, kit.mat({ color: '#a59d8e', rough: 0.9 })),
      kit.tube([[0.52, 3.78, 0.73], [0.62, 3.56, 0.84], [0.6, 3.36, 0.87]], 0.022, kit.mat({ color: '#a59d8e', rough: 0.9 })),
    ));
    const words = kit.sign('METERED', { color: '#d9d4dd', size: 0.72, font: 'bungee' });
    words.position.set(0, 4.42, 0.79);
    const small = kit.sign('PLAY ON, FOR A SMALL CHARGE', { color: '#aaa3b2', size: 0.26, font: 'barlow' });
    small.position.set(0, 4.03, 0.79);
    const out = kit.group(mesh, ties, words, small);
    out.userData = { ties, words, small };
    return out;
  }

  /** Where no hood hangs. */
  function bare(kit) { const out = kit.group(); out.userData = { ties: {}, words: {}, small: {} }; return out; }

  const angle = v => DIAL.from + (DIAL.to - DIAL.from) * v;
  /** The box with the dial on its foot. Bolts that are out leave a hole; with the last one it lets go of the door. */
  function box(kit, id, left, no, of = BOLTS, post = false) {
    const enamel = kit.mat({ color: ENAMEL, rough: 0.34 }), deep = kit.mat({ color: DEEP, rough: 0.34 }), brass = kit.mat({ color: BRASS, rough: 0.33, metal: 0.75 }), hole = kit.mat({ color: '#15131c', rough: 0.34 });
    const parts = kit.group(                                                                      // three finishes, so three draw calls
      kit.box(0.54, 0.78, 0.24, enamel, [0, 0, 0], { bevel: 0.045 }), kit.box(0.6, 0.07, 0.3, deep, [0, 0.42, 0]), kit.box(0.6, 0.05, 0.28, deep, [0, -0.41, 0]),
      kit.cyl(0.05, 0.06, 0.92, deep, [0, -0.84, -0.02], 10), kit.box(0.46, 0.05, 0.4, deep, [0, -1.275, -0.02]),
      kit.box(0.2, 0.16, 0.03, brass, [0, -0.2, 0.125]), kit.box(0.022, 0.1, 0.02, hole, [0, -0.2, 0.14]),                          // the coin slot
      kit.box(0.24, 0.07, 0.02, kit.mat({ color: PALE, rough: 0.34 }), [0, -0.335, 0.12]),
    );
    if (post) parts.add(kit.box(0.1, 0.1, 1.4, deep, [0, 0.2, -0.8]), kit.box(0.1, 0.1, 1.4, deep, [0, -0.24, -0.8]));      // on the great evening it holds on to the post of a cable
    else if (left > 0) {                                                                          // straps around the post, arms to it, and the wire up into the hood
      for (const y of [0.2, -0.24]) parts.add(kit.box(0.62, 0.09, 0.62, deep, [POST, y, -0.36]), kit.box(0.4, 0.06, 0.08, deep, [POST / 2, y, -0.1]));
      parts.add(kit.tube([[-0.16, 0.44, -0.05], [-0.24, 1.1, -0.1], [-0.45, 2.1, -0.06]], 0.018, deep));
    }
    const rim = kit.cyl(DIAL.r + 0.03, DIAL.r + 0.03, 0.03, brass, [0, DIAL.y, 0.12], 26), glass = kit.cyl(DIAL.r, DIAL.r, 0.02, kit.mat({ color: '#efe6d2', rough: 0.5, glow: '#efe6d2', glowPower: 0.7 }), [0, DIAL.y, 0.132], 26);
    rim.rotation.x = glass.rotation.x = Math.PI / 2;
    parts.add(rim, glass, kit.ball(0.045, kit.mat({ color: LAMP, glow: LAMP, glowPower: 0.7 }), [0, 0.49, 0]));
    CORNERS.slice(0, of).forEach(([x, y], i) => {
      const out = i >= left, bolt = kit.cyl(out ? 0.02 : 0.042, out ? 0.02 : 0.046, out ? 0.012 : 0.05, out ? hole : brass, [x, y, out ? 0.122 : 0.14], 6);
      bolt.rotation.x = Math.PI / 2;
      parts.add(bolt);
    });
    const out = kit.join(parts);
    if (left > 0) {
      const [a, b] = field(id, left, of), arc = new THREE.Mesh(new THREE.RingGeometry(DIAL.r * 0.52, DIAL.r * 0.94, 14, 1, angle(b), angle(a) - angle(b)), kit.mat({ color: '#ff7a3d', glow: '#ff7a3d', glowPower: 1.1 }));
      arc.position.set(0, DIAL.y, DIAL.z + 0.012);
      const hand = kit.group(kit.box(0.014, DIAL.r * 0.94, 0.01, kit.mat({ color: '#241a38', rough: 0.5 }), [0, DIAL.r * 0.45, 0]));
      hand.position.set(0, DIAL.y, DIAL.z + 0.022);
      out.add(arc, hand);
      out.userData.hand = hand;
    }
    const plate = kit.sign(`No. ${no}`, { color: '#2b2736', size: 0.085, font: 'barlow' });
    plate.position.set(0, -0.335, 0.134);
    out.add(plate);
    out.position.set(...BOX);
    return out;
  }

  app.props.model('folk:meter', {
    build(kit, data, prop) {
      const top = data.post ? bare(kit) : hood(kit), low = box(kit, prop?.id ?? 'meter', data.left, data.no, data.of, data.post), view = kit.group(top, low);
      view.userData = { kit, top, low, left: data.left, born: app.engine.time, fresh: Boolean(prop) && folk.raid?.fresh?.() };
      return view;
    },
    /** A bolt more or less: only the box is made again. */
    data(view, prop) {
      const u = view.userData;
      if (u.left === prop.data.left) return;
      u.left = prop.data.left;
      app.engine.dispose(u.low);
      u.low = box(u.kit, prop.id, prop.data.left, prop.data.no, prop.data.of, prop.data.post);
      view.add(u.low);
      app.engine.lit(view);
    },
    update(view, prop, dt, t) {
      const u = view.userData, hand = u.low.userData.hand;
      const d = Math.hypot(app.player.x - prop.x, app.player.z - prop.z), top = u.top.userData;           // from far away it is a cloth with a word on it
      u.low.visible = top.small.visible = d < 24; top.ties.visible = d < 40; top.words.visible = d < 80;
      if (hand && u.low.visible) hand.rotation.z = angle(needle(prop.id, prop.data.left, folk.now(), prop.data.of)) - Math.PI / 2;
      if (!u.fresh) return;                                                 // thrown over: it falls from above and settles
      const k = Math.min(1, (t - u.born) / 0.55), s = 1 - (1 - k) ** 3;
      u.top.position.y = (1 - s) * 1.5;
      u.top.scale.set(1 + (1 - s) * 0.12, 1 + Math.sin(k * Math.PI) * 0.06, 1 + (1 - s) * 0.2);
      if (k === 1) u.fresh = false;
    },
  });

  app.props.model('folk:bell', {
    build(kit, data) {
      const brass = kit.mat({ color: BRASS, rough: 0.34, metal: 0.5 }), dark = kit.mat({ color: '#2b2736', rough: 0.34, metal: 0.5 }), y = data.stand ? 1 : 0;      // one finish, so one draw call
      const dome = kit.lathe([[0.2, 0], [0.195, 0.045], [0.17, 0.105], [0.11, 0.17], [0.03, 0.2], [0, 0.202]], brass), card = kit.sign('RING FOR SERVICE', { color: '#f5ecdd', back: '#4b4656', size: 0.2, font: 'barlow' });
      dome.position.set(0, y + 0.06, 0.03);
      card.position.set(0, y + 0.46, -0.16);
      const body = kit.join(kit.group(
        kit.cyl(0.23, 0.25, 0.06, dark, [0, y + 0.03, 0.03]), dome, kit.cyl(0.022, 0.022, 0.07, brass, [0, y + 0.29, 0.03]), kit.ball(0.036, brass, [0, y + 0.33, 0.03]),
        kit.box(0.05, 0.36, 0.04, dark, [0, y + 0.19, -0.2]),
        ...(data.stand ? [kit.cyl(0.26, 0.32, 0.06, dark, [0, 0.03, 0]), kit.cyl(0.06, 0.06, 0.92, dark, [0, 0.5, 0]), kit.box(0.9, 0.05, 0.56, dark, [0, 0.975, 0])] : []),
      ));
      const view = kit.group(body, card);
      view.userData = { body, card };
      return view;
    },
    /** It stands in a room at the back of a house: from the street nobody can see it, so there it costs nothing. */
    update(view, prop) {
      const d = Math.hypot(app.player.x - prop.x, app.player.z - prop.z);
      view.userData.body.visible = d < 26; view.userData.card.visible = d < 13;
    },
  });

  // ── a hood that comes down ──────────────────────────────────────────────
  /** The cloth slides forward off the marquee and folds up on the pavement; the meter tips over backwards on its foot. */
  function drop(prop) {
    const { kit } = app.props, top = prop.data.post ? bare(kit) : hood(kit), low = box(kit, prop.id, 0, prop.data.no ?? 1, prop.data.of), group = kit.group(top, low);
    group.position.set(prop.x, prop.y, prop.z);
    group.rotation.y = prop.yaw;
    app.engine.scene.add(group);
    app.engine.lit(group);
    falling.push({ group, top, low, t: 0 });
  }
  app.engine.onUpdate(dt => {
    for (let i = falling.length - 1; i >= 0; i--) {
      const f = falling[i];
      f.t += dt * 1000;
      const k = Math.min(1, f.t / FALL_MS), slide = Math.min(1, k * 1.7), down = Math.max(0, (k - 0.22) / 0.78) ** 2, gone = Math.max(0, (f.t - FALL_MS - LIE_MS) / 500);
      // the hem stands at 3.3 m: once it has reached the ground, the cloth sinks into itself
      const flat = Math.max(0.05, 1 - down * 0.95) * Math.max(0.01, 1 - gone);
      f.top.position.set(0, (1 - down) * 3.3 - 3.3 * flat + (k < 1 ? Math.sin(slide * Math.PI) * 0.22 : 0), slide * slide * 0.95);
      f.top.scale.set(1 + down * 0.05, flat, 1 + down * 0.5);
      const tip = Math.min(1, k * 1.5) ** 2 * Math.PI / 2, small = Math.max(0.01, 1 - gone);
      f.low.position.set(BOX[0], (Math.cos(tip) * BOX[1] + Math.sin(tip) * 0.16) * small, BOX[2] - Math.sin(tip) * BOX[1]);
      f.low.rotation.x = -tip;
      f.low.scale.setScalar(small);
      if (gone >= 1) { app.engine.scene.remove(f.group); app.engine.dispose(f.group); falling.splice(i, 1); }
    }
  });
  function clear() { for (const f of falling.splice(0)) { app.engine.scene.remove(f.group); app.engine.dispose(f.group); } }

  /** What a Collector carries: a sack of coins with a cord that hangs out, and a brass tag. */
  function bag() {
    const { kit } = app.props, sack = kit.mat({ color: '#6f6675', rough: 0.9 }), cord = kit.mat({ color: '#e0b25c', rough: 0.6 });
    const body = kit.lathe([[0.02, -0.25], [0.14, -0.24], [0.21, -0.14], [0.215, 0], [0.17, 0.13], [0.085, 0.2], [0.07, 0.225], [0.11, 0.29], [0.05, 0.3]], sack);
    body.scale.z = 0.78;
    const g = kit.join(kit.group(
      body, kit.tube([[-0.08, 0.21, 0.05], [0, 0.205, 0.075], [0.08, 0.21, 0.05], [0, 0.215, -0.075], [-0.08, 0.21, 0.05]], 0.016, cord),
      kit.tube([[0, 0.205, 0.075], [0.05, 0.1, 0.18], [0.04, -0.08, 0.215], [0.06, -0.3, 0.19]], 0.014, cord), kit.ball(0.036, cord, [0.06, -0.32, 0.19]),
      kit.box(0.09, 0.06, 0.012, kit.mat({ color: BRASS, rough: 0.33, metal: 0.75 }), [-0.08, 0.02, 0.17]),
    ));
    g.position.set(0, -0.02, 0.19);
    return g;
  }

  return { drop, bag, clear, bolts: BOLTS };
}
