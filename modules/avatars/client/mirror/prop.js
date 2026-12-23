// The dressing mirror as a thing in the world. Whoever comes close sees himself in the glass, live and from the right angle:
// a small preview draws a copy of the own figure from where the eye would be behind the glass, through the frame as a window.
const NEAR = 6.5, FAR = 7.3;                          // metres: where the glass wakes up, and where it goes to sleep again
const W = 1.56, H = 2.3, BOTTOM = 0.34, FRONT = 0.135;      // the glass: size, height above the ground, distance from the middle of the prop
const PX = 336, PY = 496;

const lerp = (a, b, k) => a + (b - a) * k;

/** What a sleeping mirror shows: dusk, and a faint shine across it. */
function sleep(pen) {
  const { width: w, height: h } = pen.canvas, sky = pen.createLinearGradient(0, 0, 0, h), shine = pen.createLinearGradient(0, h * 0.2, w, h * 0.75);
  for (const [at, c] of [[0, '#1b1a38'], [0.45, '#4a2c52'], [0.7, '#8a4a50'], [0.76, '#3a2740'], [1, '#17142a']]) sky.addColorStop(at, c);
  pen.globalAlpha = 1;
  pen.fillStyle = sky; pen.fillRect(0, 0, w, h);
  for (const [at, a] of [[0, 0], [0.34, 0], [0.4, 0.13], [0.5, 0.13], [0.53, 0], [0.57, 0], [0.58, 0.09], [0.62, 0.09], [0.64, 0], [1, 0]]) shine.addColorStop(at, `rgba(255,240,220,${a})`);
  pen.fillStyle = shine; pen.fillRect(0, 0, w, h);
}

/** The room behind you, as the glass sees it: the evening sky of this world, blurred lamps, and the floor you stand on. */
function backdrop(app, trash) {
  const { THREE } = app.engine, n = 512, c = document.createElement('canvas'), g = c.getContext('2d'), u = app.engine.uniforms, group = new THREE.Group();
  const css = (color, k = 1) => { const x = color.clone().multiplyScalar(k); return `#${x.getHexString()}`; };
  c.width = n * 2; c.height = n;
  const low = u.uFogColor.value, high = u.uSkyLight.value, sky = g.createLinearGradient(0, 0, 0, n);
  sky.addColorStop(0, css(high, 0.28)); sky.addColorStop(0.55, css(low, 0.45)); sky.addColorStop(0.74, css(low, 0.85)); sky.addColorStop(1, css(low, 0.3));
  g.fillStyle = sky; g.fillRect(0, 0, n * 2, n);
  g.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 46; i++) {                                                // lamps far out of focus
    const r1 = Math.abs(Math.sin(i * 91.7) * 4375.85) % 1, r2 = Math.abs(Math.sin(i * 47.3) * 2843.27) % 1, r = 7 + r1 * 17, x = (i + r2) / 46 * n * 2, y = n * (0.5 + r1 * r2 * 0.32);
    const lamp = g.createRadialGradient(x, y, r * 0.55, x, y, r);
    lamp.addColorStop(0, ['rgba(255,190,110,0.2)', 'rgba(255,122,61,0.18)', 'rgba(106,168,255,0.13)', 'rgba(255,79,123,0.13)'][i % 4]); lamp.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = lamp; g.fillRect(x - r, y - r, r * 2, r * 2);
  }
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  const wall = new THREE.Mesh(new THREE.CylinderGeometry(14, 14, 16, 40, 1, true), new THREE.MeshBasicMaterial({ map, side: THREE.BackSide, depthWrite: false }));
  wall.position.y = 3;
  wall.rotation.y = 0.4;
  const floor = new THREE.Mesh(new THREE.CircleGeometry(14, 40).rotateX(-Math.PI / 2), app.engine.material({ color: '#5c3c36', rough: 0.8, rim: 0 }));
  floor.position.y = -0.01;
  group.add(wall, floor);
  trash.push(() => { app.engine.dispose(group); map.dispose(); });
  return group;
}

/** room: { open(), isOpen() } of the wardrobe panel. */
export function mirrorModel(app, room) {
  const { THREE } = app.engine, eye = new THREE.Vector3(), motion = { mode: 'walk', speed: 0, vy: 0, flags: 1, yaw: 0, pitch: 0 };
  const own = () => app.players.get(app.store.get('me')?.id);
  let awake = null;                                  // one glass at a time shows a picture: { state, stop() }

  /** Brings a point of the world into the frame of the preview: the glass is its window, you stand behind it and look out. */
  function inside(prop, x, z, out) {
    const dx = x - prop.x, dz = z - prop.z, c = Math.cos(prop.yaw), s = Math.sin(prop.yaw), k = prop.scale || 1;
    out.x = -(dx * c - dz * s) / k;
    out.z = -(dx * s + dz * c) / k + FRONT;
    return out;
  }

  /**
   * A kind mirror: seen over the own shoulder, a true one would show a small figure or, from the side, nobody at all. So the reflection
   * stands a little closer to the glass than it should, and never leaves the frame.
   */
  function kindly(prop, spot) {
    const cam = app.engine.camera, at = inside(prop, cam.position.x, cam.position.z, eye), behind = -spot.z, near = Math.min(behind, 0.9 + behind * 0.22), d = Math.max(0.25, -at.z);
    if (near <= 0) return;
    const cut = at.x + (spot.x - at.x) * d / (d + behind), kept = Math.max(-W / 2 + 0.42, Math.min(W / 2 - 0.42, cut));                     // where the line of sight meets the glass
    spot.x = at.x + (kept - at.x) * (d + near) / d;
    spot.z = -near;
  }

  /** Off-axis: the picture ends exactly where the frame of the mirror is, wherever the eye stands. */
  function look(camera, prop) {
    const cam = app.engine.camera, k = prop.scale || 1, at = eye;
    inside(prop, cam.position.x, cam.position.z, at);
    const y = (cam.position.y - prop.y) / k, d = Math.max(0.25, -at.z), n = 0.1, f = 40, z = n / d, x = -at.x;
    // the eye behind the glass is the eye in front of it, mirrored; in this frame that is a step to the other side in z and none in x
    camera.position.set(at.x, y, d);
    camera.rotation.set(0, 0, 0);
    camera.projectionMatrix.makePerspective((-W / 2 + x) * z, (W / 2 + x) * z, (BOTTOM + H - y) * z, (BOTTOM - y) * z, n, f, camera.coordinateSystem);
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
  }

  function wake(state, prop) {
    const me = own(), trash = [];
    if (!me) return;
    awake?.stop();
    const spot = new THREE.Vector3(), host = document.createElement('div'), figure = app.avatars.create(me.recipe ?? app.store.get('me').avatar, { name: me.name });
    host.setAttribute('aria-hidden', 'true');
    host.style.cssText = `position:fixed;left:-4000px;top:0;width:${PX}px;height:${PY}px;pointer-events:none`;      // the engine draws only what is part of the page
    const canvas = document.createElement('canvas');
    canvas.style.cssText = `width:${PX}px;height:${PY}px`;
    host.append(canvas);
    document.body.append(host);
    let scale = 0;
    const follow = dt => {
      const p = own();
      if (!p) return;
      const k = prop.scale || 1;
      inside(prop, p.x, p.z, spot);
      kindly(prop, spot);
      figure.object.position.set(spot.x, (p.y - prop.y) / k, spot.z);
      if (scale !== k) { scale = k; figure.object.scale.setScalar(1 / k); }
      motion.mode = p.mode; motion.speed = Math.hypot(p.vx, p.vz); motion.vy = p.vy; motion.flags = p.flags; motion.pitch = p.pitch;
      figure.object.rotation.y = motion.yaw = p.yaw - prop.yaw + Math.PI;
      figure.motion(motion);
      figure.update(dt);
    };
    const view = app.engine.preview({ width: PX, height: PY, canvas, build(scene, camera) {
      scene.add(backdrop(app, trash), figure.object);
      return dt => { follow(dt); look(camera, prop); state.fresh = true; };
    } });
    const offs = [
      app.bus.on('player:update', ({ player, patch }) => { if (player.me && 'avatar' in patch) figure.recipe(patch.avatar); }),
      app.net.on('avatars.emote', d => { if (d.user === me.id) figure.play(d.id, { startedAt: d.at }); }),
      app.net.on('avatars.still', d => { if (d.user === me.id) figure.stop(); }),
    ];
    const loop = me.extra?.['avatars.emote'];
    if (loop) figure.play(loop.id, { startedAt: loop.at });
    state.canvas = canvas;
    state.from = 0;
    awake = { state, stop() {
      awake = null;
      view.stop();
      for (const off of offs) off();
      figure.dispose();
      for (const fn of trash) fn();
      host.remove();
      state.canvas = null;
      sleep(state.pen);
      state.map.needsUpdate = true;
    } };
  }

  return {
    build(kit, data) {
      const paint = kit.mat({ color: data.color, rough: 0.33, metal: 0.25 }), brass = kit.mat({ color: '#d9a04c', rough: 0.33, metal: 0.25 }), dark = kit.mat({ color: '#241a38', rough: 0.33, metal: 0.25 }), lamp = kit.mat({ color: '#ffd9a0', glow: true, glowPower: 1.5, rough: 0.33 });
      const mid = BOTTOM + H / 2, frame = kit.group(
        kit.box(2.2, 0.16, 0.74, dark, [0, 0.08, 0.05], { bevel: 0.03 }), kit.box(2.0, 0.1, 0.56, paint, [0, 0.2, 0.03], { bevel: 0.03 }),              // the foot
        kit.box(1.96, 2.5, 0.14, dark, [0, 1.52, 0], { bevel: 0.04 }),
        kit.box(0.22, H + 0.28, 0.24, paint, [-W / 2 - 0.13, mid, 0.05], { bevel: 0.05 }), kit.box(0.22, H + 0.28, 0.24, paint, [W / 2 + 0.13, mid, 0.05], { bevel: 0.05 }),
        kit.box(W + 0.06, 0.12, 0.2, paint, [0, BOTTOM - 0.06, 0.05], { bevel: 0.03 }), kit.box(W + 0.06, 0.14, 0.2, paint, [0, BOTTOM + H + 0.07, 0.05], { bevel: 0.03 }),
        kit.box(0.03, H, 0.03, brass, [-W / 2 - 0.005, mid, 0.145], { bevel: 0 }), kit.box(0.03, H, 0.03, brass, [W / 2 + 0.005, mid, 0.145], { bevel: 0 }),
        kit.box(W, 0.03, 0.03, brass, [0, BOTTOM, 0.145], { bevel: 0 }), kit.box(W, 0.03, 0.03, brass, [0, BOTTOM + H, 0.145], { bevel: 0 }),
        kit.box(1.3, 0.2, 0.2, paint, [0, 2.86, 0.03], { bevel: 0.06 }), kit.box(0.28, 0.28, 0.24, brass, [0, 2.86, 0.04], { bevel: 0.08 }));                  // a crest above the glass
      const bulb = new kit.THREE.SphereGeometry(0.058, 7, 3, 0, Math.PI * 2, 0, Math.PI / 2).rotateX(Math.PI / 2);
      const add = (x, y, z) => { const m = new kit.THREE.Mesh(bulb, lamp); m.position.set(x, y, z); frame.add(m); };
      for (let i = 0; i < 9; i++) for (const s of [-1, 1]) add(s * (W / 2 + 0.13), BOTTOM + 0.12 + i * (H - 0.24) / 8, 0.17);
      for (const x of [-0.45, -0.27, 0.27, 0.45]) add(x, 2.86, 0.13);

      const canvas = document.createElement('canvas');
      canvas.width = PX; canvas.height = PY;
      const pen = canvas.getContext('2d'), map = new kit.THREE.CanvasTexture(canvas);
      map.colorSpace = kit.THREE.SRGBColorSpace;
      map.generateMipmaps = false;
      map.minFilter = kit.THREE.LinearFilter;
      sleep(pen);
      const glass = new kit.THREE.Mesh(new kit.THREE.PlaneGeometry(W, H), kit.mat({ own: true, map, color: '#05060c', glow: '#ffffff', glowPower: 0.85, rough: 0.12, metal: 0, rim: 0.12 }));
      const uv = glass.geometry.attributes.uv;
      for (let i = 0; i < uv.count; i++) uv.setX(i, 1 - uv.getX(i));             // the picture is seen from behind the glass
      glass.position.set(0, mid, FRONT);
      const view = kit.group(kit.join(frame), glass);
      bulb.dispose();
      view.userData.mirror = { pen, map, canvas: null, fresh: false, from: 0 };
      return view;
    },

    update(view, prop, dt) {
      const state = view.userData.mirror, { player } = app, cam = app.engine.camera.position, k = prop.scale || 1, on = awake?.state === state;
      const d = Math.hypot(player.x - prop.x, player.y - prop.y, player.z - prop.z), front = (cam.x - prop.x) * Math.sin(prop.yaw) + (cam.z - prop.z) * Math.cos(prop.yaw) > 0.3 * k;
      const want = d < (on ? FAR : NEAR) * Math.max(1, k) && front && !room.isOpen() && !!own();
      if (want && !on) { if (!awake || d < awake.d) wake(state, prop); } else if (!want && on) awake.stop();
      if (awake?.state !== state) return;
      awake.d = d;
      if (!state.fresh) return;
      state.fresh = false;
      state.from = Math.min(1, state.from + dt * 2.4);                           // the picture comes up like a lamp that warms
      state.pen.globalAlpha = lerp(0.12, 1, state.from);
      state.pen.drawImage(state.canvas, 0, 0, state.pen.canvas.width, state.pen.canvas.height);
      state.pen.globalAlpha = 1;
      state.map.needsUpdate = true;
    },

    use: () => room.open(),
    dispose(view) { const state = view.userData.mirror; if (awake?.state === state) awake.stop(); state.map.dispose(); },
  };
}
