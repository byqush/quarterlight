// What stands in the Ring and the Lot: the sign-up post with its coins on the glass, the ropes, the lamps one holds, and the ring of light under everybody who fights. Owner: W15.4.
import { EXTRA, PROP, SIDE, STATE } from '../../shared/ids.js';
import { LAMP, ROPES, RULES } from '../../shared/defs/rings.js';

export const TINT = { ember: '#ff7a3d', teal: '#38d6c4', bulb: '#ffd27a', ink: '#0d1020', paper: '#f5ecdd', dim: '#c6bdb6' };
const LIGHT = { ember: [15, 6, 2], teal: [2, 13, 11], none: [6, 5, 4] };
const SEG = 72, FEET = 8;

/** Fits a line of a canvas into a width. */
export function fit(g, text, font, most, wide) {
  g.font = font.replace('{}', '100');
  const px = Math.min(most, wide / Math.max(1, g.measureText(text).width) * 100);
  g.font = font.replace('{}', px);
  return px;
}
export const SIGN = '400 {}px Bungee', TIGHT = '700 {}px "Barlow Condensed"', SCREEN = '400 {}px VT323';

export function models(arena) {
  const { app } = arena, stateOf = place => app.store.get('state')?.[STATE[place]] ?? null;

  // ── the post ────────────────────────────────────────────────────────────
  /** What the screen of a post says: two lines. */
  function words(place, s) {
    const [a, b] = s?.list ?? [], m = s?.match;
    if (a) return [b && place === 'lot' ? `${s.list.length} ON THE LIST` : b ? `${a.name} + ${b.name}` : `${a.name} WAITS`, a.stake ? `${a.stake} COINS EACH` : 'FOR NOTHING'];
    if (m && m.phase !== 'over') return ['THEY FIGHT', "YOU'VE GOT NEXT"];
    return ["YOU'VE GOT NEXT", place === 'ring' ? 'ONE AGAINST ONE' : 'TWO TO EIGHT'];
  }
  function write(view, place) {
    const u = view.userData, s = stateOf(place), n = s?.list?.length ?? 0, lines = words(place, s), key = lines.join('|');
    u.coins.forEach((c, i) => { c.visible = i < n; });
    if (u.key === key) return;
    u.key = key;
    const { g, canvas: c, map } = u;
    g.fillStyle = '#071512'; g.fillRect(0, 0, c.width, c.height);
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#8ff5df';
    fit(g, lines[0].toUpperCase(), SCREEN, 150, c.width - 50); g.fillText(lines[0].toUpperCase(), c.width / 2, c.height * 0.36);
    g.fillStyle = TINT.bulb;
    fit(g, lines[1], SCREEN, 104, c.width - 70); g.fillText(lines[1], c.width / 2, c.height * 0.73);
    map.needsUpdate = true;
  }
  app.props.model(PROP.corner, {
    build(kit, data) {
      const { THREE } = kit, hue = data.place === 'ring' ? TINT.ember : TINT.teal, body = kit.group();
      const side = kit.mat({ color: hue, rough: 0.35 }), dark = kit.mat({ color: '#1c1b2b', rough: 0.45 }), steel = kit.mat({ color: '#8f94a3', rough: 0.25, metal: 0.8 }), lamp = kit.mat({ color: '#ffe2a6', glow: true, glowPower: 2.1 });
      body.add(kit.box(1.5, 1.02, 0.72, dark, [0, 0.56, 0]), kit.box(1.6, 0.1, 0.82, steel, [0, 0.05, 0]));
      for (const x of [-0.8, 0.8]) body.add(kit.box(0.1, 1.24, 0.86, side, [x, 0.62, 0]), kit.box(0.1, 2, 0.34, side, [x, 2.1, -0.24]));
      const desk = kit.box(1.5, 0.08, 0.8, steel, [0, 1.12, 0.03]); desk.rotation.x = 0.16;
      body.add(desk, kit.box(1.5, 1.5, 0.22, dark, [0, 1.94, -0.27]), kit.box(1.7, 0.62, 0.4, dark, [0, 2.95, -0.2]), kit.box(1.74, 0.06, 0.46, steel, [0, 3.29, -0.2]), kit.box(1.74, 0.06, 0.46, steel, [0, 2.61, -0.2]));
      for (let i = 0; i < 9; i++) for (const y of [2.69, 3.21]) body.add(kit.ball(0.035, lamp, [-0.76 + i * 0.19, y, 0.02]));
      // the slot, a red lamp and a pen on a string
      body.add(kit.box(0.34, 0.42, 0.04, steel, [-0.42, 0.66, 0.37]), kit.box(0.04, 0.16, 0.03, dark, [-0.42, 0.7, 0.4]), kit.ball(0.05, kit.mat({ color: '#ff4f7b', glow: true, glowPower: 1.6 }), [0.42, 0.72, 0.38]));
      const title = kit.sign(data.place === 'ring' ? 'THE RING' : 'THE LOT', { color: hue, size: 0.46, glow: 1.3 });
      title.scale.setScalar(Math.min(1, 1.5 / title.userData.size[0]));
      title.position.set(0, 2.95, 0.012);
      const canvas = document.createElement('canvas'); canvas.width = 512; canvas.height = 384;
      const map = new THREE.CanvasTexture(canvas); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4;
      const screen = new THREE.Mesh(new THREE.PlaneGeometry(1.38, 1.04), kit.mat({ map, rough: 0.3, glow: '#ffffff', glowPower: 0.9, own: true }));
      screen.position.set(0, 1.97, -0.15);
      // the coins of whoever is on the list stand on the glass
      const gold = kit.mat({ color: '#e8b04a', rough: 0.25, metal: 0.8, glow: '#ffb84d', glowPower: 0.35 }), coins = [];
      for (let i = 0; i < 8; i++) { const c = kit.cyl(0.09, 0.09, 0.025, gold, [0, 0, 0], 18); c.rotation.x = Math.PI / 2 - 0.2; c.position.set(-0.595 + i * 0.17, 1.27, 0.08); c.visible = false; coins.push(c); }
      const view = kit.group(kit.join(body), title, screen, ...coins);
      view.userData = { key: null, coins, canvas, g: canvas.getContext('2d'), map, screen };
      write(view, data.place);
      return view;
    },
    update(view, prop) { write(view, prop.data.place ?? 'ring'); },
    dispose(view) { view.userData.map.dispose(); },
    use(prop) { arena.rings?.open?.(prop.data.place ?? 'ring'); },
  });

  // ── the ropes ───────────────────────────────────────────────────────────
  app.props.model(ROPES, { build(kit) {
    const R = 8, steel = kit.mat({ color: '#2b2d38', rough: 0.4, metal: 0.5 }), cap = kit.mat({ color: '#ffd27a', glow: true, glowPower: 1.5 }), out = kit.group();
    const skins = [kit.mat({ color: TINT.ember, rough: 0.5, glow: TINT.ember, glowPower: 0.55 }), kit.mat({ color: TINT.paper, rough: 0.6 }), kit.mat({ color: TINT.teal, rough: 0.5, glow: TINT.teal, glowPower: 0.55 })];
    for (const x of [-R, R]) for (const z of [-R, R]) out.add(kit.cyl(0.13, 0.16, 1.7, steel, [x, 0.85, z], 12), kit.cyl(0.34, 0.34, 0.14, z > 0 ? skins[0] : skins[2], [x, 1.62, z], 18), kit.cyl(0.24, 0.3, 0.12, cap, [x, 1.75, z], 18));       // the posts are bumpers of a pinball table
    [0.45, 0.86, 1.27].forEach((y, i) => {
      for (const s of [-R, R]) {
        out.add(kit.tube([[-R, y, s], [0, y - 0.035, s], [R, y, s]], 0.042, i === 1 ? skins[1] : s > 0 ? skins[0] : skins[2]));
        out.add(kit.tube([[s, y, -R], [s, y - 0.03, -0.02]], 0.042, i === 1 ? skins[1] : skins[2]), kit.tube([[s, y - 0.03, 0.02], [s, y, R]], 0.042, i === 1 ? skins[1] : skins[0]));
      }
    });
    return kit.group(kit.join(out));
  } });

  // ── the lamps ───────────────────────────────────────────────────────────
  const nameOf = v => (v < 0 ? SIDE.ember : SIDE.teal);
  app.props.model(PROP.lamp, {
    build(kit) {
      const { THREE } = kit, steel = kit.mat({ color: '#2b2d38', rough: 0.4, metal: 0.55 }), brass = kit.mat({ color: '#b98a3e', rough: 0.35, metal: 0.8 }), body = kit.group();
      body.add(kit.cyl(0.5, 0.62, 0.3, steel, [0, 0.15, 0], 16), kit.cyl(0.3, 0.42, 0.24, brass, [0, 0.4, 0], 16), kit.cyl(0.1, 0.16, 3.5, steel, [0, 2.2, 0], 12), kit.cyl(0.5, 0.2, 0.22, brass, [0, 3.95, 0], 16), kit.cyl(0.14, 0.62, 0.34, steel, [0, 5.16, 0], 16), kit.ball(0.12, brass, [0, 5.4, 0]));
      for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; body.add(kit.box(0.05, 1, 0.05, brass, [Math.cos(a) * 0.5, 4.52, Math.sin(a) * 0.5], { bevel: 0 })); }
      const glass = { none: kit.mat({ color: '#ffe9c4', glow: true, glowPower: 0.45 }), ember: kit.mat({ color: TINT.ember, glow: true, glowPower: 2 }), teal: kit.mat({ color: TINT.teal, glow: true, glowPower: 1.7 }) }, bulb = kit.cyl(0.43, 0.4, 0.94, glass.none, [0, 4.52, 0], 20);
      const flat = (r0, r1, opacity) => { const m = new THREE.Mesh(new THREE.RingGeometry(r0, r1, SEG, 1, Math.PI / 2, -Math.PI * 2).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: TINT.paper, transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })); m.renderOrder = 3; return m; };
      const track = flat(LAMP.r - 0.1, LAMP.r, 0.4), arc = flat(LAMP.r - 0.42, LAMP.r - 0.12, 0.9);
      track.position.y = 0.03; arc.position.y = 0.035;
      const view = kit.group(kit.join(body), bulb, track, arc);
      view.userData = { reach: 6, glass, bulb, track, arc, v: 0, tint: '' };
      return view;
    },
    update(view, prop, dt, t) {
      const u = view.userData, m = stateOf('lot')?.match, l = m?.lamps?.[prop.data.n] ?? null, to = l?.v ?? 0;
      u.v += Math.max(-dt * 90, Math.min(dt * 90, to - u.v));
      const part = Math.abs(u.v) / 100, side = l?.side ?? null, tint = side ?? 'none', hue = side ? TINT[side] : part > 0.02 ? TINT[nameOf(u.v)] : TINT.paper;
      u.arc.visible = part > 0.01; u.track.visible = !!l;
      u.arc.geometry.setDrawRange(0, Math.ceil(part * SEG) * 6);
      u.arc.material.color.set(hue); u.track.material.color.set(hue);
      u.arc.material.opacity = l?.both && arena.flashes() ? 0.55 + 0.35 * Math.sin(t * 9) : 0.85;           // both sides stand there: nobody gets on
      if (u.tint === tint) return;
      u.tint = tint;
      u.bulb.material = u.glass[tint];
      app.voxels.emitter(`arena.lamp:${prop.id}`, [prop.x, prop.y + 4.5, prop.z], LIGHT[tint]);
    },
    dispose(view, prop) { if (prop) app.voxels.emitter(`arena.lamp:${prop.id}`, null); view.userData.track.material.dispose(); view.userData.arc.material.dispose(); },
  });

  // ── whose side somebody is on: a ring of light under the feet ───────────
  const { THREE, scene } = app.engine, m4 = new THREE.Matrix4(), hue = new THREE.Color();
  let feet = null;
  function ringMesh() {
    const m = new THREE.InstancedMesh(new THREE.RingGeometry(0.42, 0.56, 28).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.85, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }), FEET);
    m.frustumCulled = false; m.renderOrder = 4; m.count = 0;
    m.setColorAt(0, hue.set(TINT.ember));
    return m;
  }
  app.engine.onUpdate(() => {
    const ring = stateOf('ring')?.match, lot = stateOf('lot')?.match;
    if (!ring && !lot) { if (feet) feet.visible = false; return; }
    feet ??= ringMesh();
    if (!feet.parent) scene.add(feet);
    let n = 0;
    for (const p of app.players.all()) {
      const b = p.extra?.[EXTRA.bout], side = p.extra?.[EXTRA.side];
      if (!b || n >= FEET || (b !== ring?.bout && b !== lot?.bout) || !(side in TINT)) continue;
      feet.setMatrixAt(n, m4.makeTranslation(p.x, p.y + 0.04, p.z));
      feet.setColorAt(n++, hue.set(TINT[side]));
    }
    feet.count = n; feet.visible = n > 0;
    feet.instanceMatrix.needsUpdate = true;
    if (feet.instanceColor) feet.instanceColor.needsUpdate = true;
  }, 610);
  app.bus.on('world:leave', () => { feet?.removeFromParent(); feet?.geometry.dispose(); feet?.material.dispose(); feet?.dispose(); feet = null; });
  return { rules: RULES };
}
