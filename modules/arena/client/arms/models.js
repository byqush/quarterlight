// What the arms look like: five to strike or throw with, two shields. Owner: W15.2.
//
//   models.make(id) -> { id, object, base, tip, heat(k), draw(k), empty(on), free() }
//     object      lies in the fist: +Y where the thumb is, -Z along the fingers. The same model hangs in the rack and stands in front of the camera
//     base, tip   the edge that leaves a trail, in the space of the object
//     heat(k)     0..1: the part that glows while somebody draws back. draw(k): pulled back, only the plunger moves. empty: the bulb has been thrown
// Shapes and plain materials are shared by all copies (prop kit); only the glowing part has a material of its own, which free() gives back.

const RED = '#d8362f', CREAM = '#efe2c6', INK = '#1c1d26', CHROME = '#c9ced8', BRASS = '#d2a04a', STEEL = '#7d8590', WOOD = '#6a4630';

/** The face of the sign. The paint has been through a lot. */
function paintOrder() {
  const c = document.createElement('canvas'), g = c.getContext('2d');
  c.width = 512; c.height = 322;
  g.fillStyle = CREAM; g.fillRect(0, 0, 512, 322);
  g.strokeStyle = g.fillStyle = '#b3261f'; g.lineWidth = 12; g.strokeRect(18, 18, 476, 286);
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = '400 92px Bungee'; g.fillText('OUT OF', 256, 112, 440); g.fillText('ORDER', 256, 214, 440);
  g.fillStyle = CREAM;
  for (let i = 0, a = 7; i < 60; i++) { a = (a * 16807) % 2147483647; const x = a % 512, y = (a >> 9) % 322; g.globalAlpha = 0.7; g.fillRect(x, y, 2 + a % 5, 1 + a % 3); }
  return c;
}

export function createModels(app) {
  const { kit } = app.props, { THREE } = app.engine, H = Math.PI / 2, protos = new Map();
  let order = null;
  const chrome = () => kit.mat({ color: CHROME, rough: 0.18, metal: 1 }), brass = () => kit.mat({ color: BRASS, rough: 0.28, metal: 1 }), ink = () => kit.mat({ color: INK, rough: 0.6 }), steel = () => kit.mat({ color: STEEL, rough: 0.35, metal: 0.75 });
  const red = () => kit.mat({ color: RED, rough: 0.3 }), cream = () => kit.mat({ color: CREAM, rough: 0.5 }), wood = () => kit.mat({ color: WOOD, rough: 0.8 });
  const turned = (mesh, x = 0, y = 0, z = 0) => { mesh.rotation.set(x, y, z); return mesh; };
  /** A cylinder that lies along z. */
  const along = (a, b, h, mat, at, seg) => turned(kit.cyl(a, b, h, mat, at, seg), H);

  /** A material that only this copy uses, for the part that lights up. */
  const own = (color, power, more = {}) => kit.mat({ own: true, color, glow: color, glowPower: power, rough: 0.3, ...more });

  const BUILD = {
    // The stick of an old cabinet: rubber boot, chrome shaft, the red ball everybody knows
    lever() {
      const ball = own(RED, 0.12), body = kit.join(kit.group(
        kit.cyl(0.026, 0.03, 0.2, ink(), [0, 0, 0]), kit.cyl(0.046, 0.034, 0.035, steel(), [0, 0.115, 0]), kit.cyl(0.03, 0.042, 0.05, ink(), [0, 0.155, 0]),
        kit.cyl(0.017, 0.019, 0.5, chrome(), [0, 0.4, 0]), kit.cyl(0.028, 0.02, 0.03, steel(), [0, 0.655, 0]), kit.cyl(0.036, 0.03, 0.035, steel(), [0, -0.115, 0])));
      return { parts: [body, kit.ball(0.078, ball, [0, 0.73, 0])], glow: ball, cold: 0.12, hot: 1.5, base: [0, 0.35, 0], tip: [0, 0.8, 0] };
    },
    // A sign on a pole. Both sides say it.
    board() {
      const rim = own('#ffb03a', 0.15), g = kit.group(kit.cyl(0.022, 0.024, 1.15, wood(), [0, 0.32, 0]), kit.cyl(0.03, 0.03, 0.05, steel(), [0, -0.27, 0]), kit.box(0.72, 0.46, 0.035, cream(), [0, 1.0, 0], { bevel: 0.01 }),
        kit.box(0.05, 0.4, 0.06, steel(), [0, 0.98, 0], { bevel: 0.008 }));
      const edge = kit.group(kit.box(0.76, 0.022, 0.05, rim, [0, 1.235, 0], { bevel: 0.004 }), kit.box(0.76, 0.022, 0.05, rim, [0, 0.765, 0], { bevel: 0.004 }), kit.box(0.022, 0.49, 0.05, rim, [-0.37, 1, 0], { bevel: 0.004 }), kit.box(0.022, 0.49, 0.05, rim, [0.37, 1, 0], { bevel: 0.004 }));
      order ??= Object.assign(new THREE.CanvasTexture(paintOrder()), { colorSpace: THREE.SRGBColorSpace, anisotropy: 4 });
      const paint = app.engine.material({ map: order, rough: 0.5 }), face = z => { const m = new THREE.Mesh(plate(), paint); m.position.set(0, 1, z); if (z < 0) m.rotation.y = Math.PI; return m; };
      return { parts: [kit.join(g), merged(edge, rim), face(0.0195), face(-0.0195)], glow: rim, cold: 0.15, hot: 1.8, base: [0, 0.75, 0], tip: [0, 1.28, 0] };
    },
    // Rod, spring and knob, as long as an arm. Pulled back the spring is short, and the tip waits at the mouth of the tube.
    plunger() {
      const tip = own('#ffd27a', 0.2), tube = kit.join(kit.group(
        turned(kit.box(0.036, 0.15, 0.05, ink(), [0, -0.015, 0.01]), -0.15), along(0.042, 0.042, 0.34, steel(), [0, 0.085, -0.12]), along(0.052, 0.052, 0.04, brass(), [0, 0.085, -0.29]), along(0.05, 0.05, 0.03, brass(), [0, 0.085, 0.05])));
      const rod = kit.join(kit.group(along(0.015, 0.015, 1.35, chrome(), [0, 0.085, -0.46], 10), along(0.024, 0.05, 0.05, ink(), [0, 0.085, 0.225]), along(0.05, 0.046, 0.05, red(), [0, 0.085, 0.27])));
      const head = kit.group(along(0.045, 0.02, 0.09, tip, [0, 0.085, -1.16])), turns = [];
      for (let i = 0; i <= 90; i++) { const a = i / 90 * Math.PI * 2 * 9; turns.push([Math.cos(a) * 0.036, Math.sin(a) * 0.036, -i / 90]); }
      const spring = kit.tube(turns, 0.007, brass());
      spring.position.set(0, 0.085, -0.31);
      const slide = kit.group(rod, head);
      slide.name = 'slide'; spring.name = 'spring';
      return { parts: [tube, slide, spring], glow: tip, cold: 0.2, hot: 2, base: [0, 0.085, -0.5], tip: [0, 0.085, -1.2], draw(part, k) { part('slide').position.z = k * 0.46; part('spring').scale.z = 0.78 - k * 0.46; } };
    },
    // The changer from the belt of an arcade attendant: four brass tubes full of blanks, a trigger, a mouth
    slinger() {
      const mouth = own('#ffd27a', 0.5), g = kit.group(turned(kit.box(0.04, 0.16, 0.055, wood(), [0, -0.02, 0.01]), -0.25), kit.box(0.17, 0.045, 0.2, steel(), [0, 0.085, -0.05]), kit.box(0.19, 0.03, 0.05, brass(), [0, 0.115, 0.03]), kit.box(0.02, 0.05, 0.015, brass(), [0, 0.035, -0.075]));
      [-0.066, -0.022, 0.022, 0.066].forEach((x, i) => {
        g.add(along(0.021, 0.021, 0.3, brass(), [x, 0.128, -0.16], 12), along(0.024, 0.024, 0.02, steel(), [x, 0.128, -0.31], 12));
        for (let k = 0; k < 3 - i % 2; k++) g.add(kit.cyl(0.019, 0.019, 0.009, kit.mat({ color: '#ffe2a0', rough: 0.25, metal: 0.9 }), [x, 0.155 + k * 0.011, 0.0], 12));
      });
      return { parts: [kit.join(g), kit.box(0.17, 0.012, 0.012, mouth, [0, 0.155, -0.31], { bevel: 0.002 })], glow: mouth, cold: 0.5, hot: 3, base: [0, 0.13, -0.2], tip: [0, 0.13, -0.33] };
    },
    // A marquee bulb in a basket of wire, thrown like a ball from a sling
    bulb() {
      const light = own('#fff0c8', 0.9), wire = brass(), g = kit.group(kit.cyl(0.026, 0.022, 0.24, wood(), [0, -0.01, 0]), kit.cyl(0.05, 0.03, 0.035, wire, [0, 0.125, 0]));
      for (let i = 0; i < 5; i++) { const a = i / 5 * Math.PI * 2, c = Math.cos(a), s = Math.sin(a); g.add(kit.tube([[c * 0.03, 0.13, s * 0.03], [c * 0.1, 0.19, s * 0.1], [c * 0.112, 0.27, s * 0.112]], 0.007, wire)); }
      g.add(turned(new THREE.Mesh(ring(0.112), wire), H)); g.children.at(-1).position.y = 0.27;
      const glass = kit.group(kit.ball(0.092, light, [0, 0.27, 0])), base = kit.group(kit.cyl(0.034, 0.03, 0.06, steel(), [0, 0.17, 0]));
      glass.name = 'glass'; base.name = 'socket';
      return { parts: [kit.join(g), glass, base], glow: light, cold: 0.9, hot: 3.2, base: [0, 0.1, 0], tip: [0, 0.36, 0], empty(part, on) { part('glass').visible = part('socket').visible = !on; } };
    },
    // Shields hang on the back of the left forearm: their face looks along -X
    lid() {
      const rim = own('#9db4ff', 0.05, { metal: 0.6 }), tin = kit.mat({ color: '#8f98a3', rough: 0.42, metal: 0.8 }), g = kit.group(kit.lathe([[0, 0.075], [0.09, 0.072], [0.2, 0.05], [0.3, 0.018], [0.33, 0], [0.31, -0.012], [0.2, 0.03], [0, 0.05]], tin));
      for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; g.add(kit.tube([[Math.cos(a) * 0.08, 0.078, Math.sin(a) * 0.08], [Math.cos(a) * 0.29, 0.03, Math.sin(a) * 0.29]], 0.008, tin)); }
      g.add(kit.tube([[-0.07, 0.07, 0], [-0.06, 0.12, 0], [0.06, 0.12, 0], [0.07, 0.07, 0]], 0.012, steel()));
      return { parts: [facing(kit.join(g)), facing(new THREE.Mesh(ring(0.328, 0.011), rim), true)], glow: rim, cold: 0.05, hot: 1.6, base: [-0.1, 0.3, 0.05], tip: [-0.1, -0.3, 0.05] };
    },
    bumper() {
      const cap = own('#ff4f7b', 0.75), g = kit.group(kit.cyl(0.24, 0.26, 0.05, ink(), [0, 0.0, 0], 28), kit.cyl(0.17, 0.2, 0.05, cream(), [0, 0.045, 0], 28), kit.cyl(0.075, 0.085, 0.03, cream(), [0, 0.105, 0], 20));
      const rubber = new THREE.Mesh(ring(0.25, 0.028), red()); rubber.rotation.x = H; rubber.position.y = 0.03; g.add(rubber);
      const steelRing = new THREE.Mesh(ring(0.205, 0.012), chrome()); steelRing.rotation.x = H; steelRing.position.y = 0.075; g.add(steelRing);
      return { parts: [facing(kit.join(g)), facing(kit.group(kit.cyl(0.13, 0.165, 0.035, cap, [0, 0.082, 0], 28)))], glow: cap, cold: 0.75, hot: 3, base: [-0.1, 0.25, 0.05], tip: [-0.1, -0.25, 0.05] };
    },
  };

  const shapes = new Map();
  const shape = (key, make) => { let g = shapes.get(key); if (!g) { shapes.set(key, g = make()); g.userData.shared = true; } return g; };
  function plate() { return shape('plate', () => new THREE.PlaneGeometry(0.7, 0.44)); }
  function ring(r, thick = 0.007) { return shape(`ring${r},${thick}`, () => new THREE.TorusGeometry(r, thick, 8, 40)); }
  /** A thing built upwards, turned so that its top looks away from the back of the left hand. */
  function facing(part, isRing = false) {
    const g = new THREE.Group();
    if (isRing) part.rotation.x = H;
    g.add(part); g.rotation.z = H; g.position.set(-0.075, 0.015, 0.09);
    return g;
  }
  /** The bars of one glowing frame as one mesh. */
  function merged(group, material) {
    const g = shape('frame', () => {
      const pos = [], normal = [], index = [];
      group.updateMatrixWorld(true);
      for (const m of group.children) {
        const at = pos.length / 3, p = m.geometry.attributes.position, n = m.geometry.attributes.normal, own_ = m.geometry.index;
        for (let i = 0; i < p.count; i++) { pos.push(p.getX(i) + m.position.x, p.getY(i) + m.position.y, p.getZ(i) + m.position.z); normal.push(n.getX(i), n.getY(i), n.getZ(i)); }
        if (own_) for (let i = 0; i < own_.count; i++) index.push(own_.getX(i) + at); else for (let i = 0; i < p.count; i++) index.push(i + at);
      }
      const out = new THREE.BufferGeometry();
      out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); out.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3)); out.setIndex(index);
      return out;
    });
    return new THREE.Mesh(g, material);
  }

  return {
    make(id) {
      let proto = protos.get(id);
      if (!proto) {
        proto = BUILD[id]();
        proto.root = new THREE.Group().add(...proto.parts);
        proto.root.traverse(o => { if (o.isMesh) { o.castShadow = true; o.geometry.userData.shared = true; if (o.material !== proto.glow) o.material.userData.shared = true; } });
        protos.set(id, proto);
      }
      const object = proto.root.clone(true), glow = own(`#${proto.glow.color.getHexString()}`, proto.cold, { metal: proto.glow.metal }), part = name => object.getObjectByName(name);
      object.name = `arm ${id}`;
      object.traverse(o => { if (o.material === proto.glow) o.material = glow; });
      app.engine.lit(object);
      let was = -1;
      const model = {
        id, object, base: new THREE.Vector3(...proto.base), tip: new THREE.Vector3(...proto.tip),
        heat(k) { if (Math.abs(k - was) > 0.01 || (k === 0 && was !== 0)) { was = k; glow.glowPower = proto.cold + (proto.hot - proto.cold) * k; } },
        draw(k) { proto.draw?.(part, k); }, empty(on) { proto.empty?.(part, on); },
        free() { object.removeFromParent(); glow.dispose(); },
      };
      model.heat(0); model.draw(0);
      return model;
    },
  };
}
