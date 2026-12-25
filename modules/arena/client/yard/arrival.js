// What one sees first in the yard, all of it within fifteen metres of the door: crushed cabinets in a rose light, meters that somebody has broken, the board with the best of tonight,
// and what one hears: the Pit, from below. Owner: W15.1.
import { STATE } from '../../shared/ids.js';
import { BEST, HUSK, WRECK } from '../../shared/defs/yard.js';
import { MODELS } from '../foes/models.js';
import { noise, tone } from '../lib.js';
import { SCREEN, SIGN, TIGHT, TINT, fit } from '../rings/models.js';

const FACE = [4.4, 2], FOOT = 4.5, HALF = 5.9, PX = 128;       // metres of the lit face, metres below it, from its middle to a post, canvas pixels per metre
const ROUND = 19000, DEPTH = [80, 26, 100];                     // ms between two rumbles, where they come from

/** 'Ann', 'Ann + Bob', 'Ann, Bob + 2' */
export const listed = names => (names.length < 3 ? names.join(' + ') : `${names[0]}, ${names[1]} + ${names.length - 2}`);

export function arrival(arena) {
  const { app } = arena;

  // ── a cabinet the press has had once ────────────────────────────────────
  app.props.model(WRECK, { build(kit, data) {
    const { THREE } = kit, right = data.side === 'right', g = kit.group(), s = right ? -1 : 1;
    const side = kit.mat({ color: right ? '#2c6b68' : '#8a2f2a', rough: 0.45 }), dark = kit.mat({ color: '#1c1b2b', rough: 0.5 }), steel = kit.mat({ color: '#73717f', rough: 0.4, metal: 0.5 }), glass = kit.mat({ color: '#3a4258', rough: 0.15, glow: '#ff4f7b', glowPower: 0.25 }), rose = kit.mat({ color: '#ff4f7b', glow: true, glowPower: 2.2 });
    const cab = kit.group();
    cab.add(kit.box(0.86, 0.5, 0.8, dark, [0, 0.25, 0], { bevel: 0.04 }));
    for (const x of [-0.47, 0.47]) {                          // both sides have folded in the middle
      const low = kit.box(0.08, 0.62, 0.92, side, [x * 1.04, 0.3, 0]), high = kit.box(0.08, 0.66, 0.72, side, [x * 1.2, 0.8, 0.06]);
      low.rotation.z = x * 0.35; high.rotation.z = -x * 0.95; cab.add(low, high);
    }
    const desk = kit.box(0.92, 0.1, 0.42, steel, [0.04, 0.6, 0.36]), pane = kit.box(0.72, 0.5, 0.05, glass, [0, 0.8, 0.12]), lid = kit.box(1.12, 0.26, 0.5, side, [0.1, 1.1, -0.04]), top = kit.box(1.2, 0.05, 0.6, steel, [0.12, 1.25, -0.04]);
    desk.rotation.set(0.5, 0.1, 0.12); pane.rotation.set(-0.7, 0.08, 0.1); lid.rotation.set(0.18, 0.12, -0.2); top.rotation.set(0.2, 0.12, -0.24);
    cab.add(desk, pane, lid, top);
    for (const [x, y, z, a] of [[-0.18, 0.72, 0.46, 0.5], [0.2, 0.68, 0.5, -0.9]]) { const rod = kit.cyl(0.018, 0.018, 0.18, steel, [x, y, z], 8); rod.rotation.z = a; cab.add(rod, kit.ball(0.05, dark, [x - Math.sin(a) * 0.1, y + Math.cos(a) * 0.1, z])); }
    cab.rotation.set(0, s * 0.35, s * 0.07);
    g.add(cab);
    for (const [x, z, w, a] of [[0.8, 0.5, 0.3, 0.6], [-0.7, 0.72, 0.22, 1.9], [0.25, 0.95, 0.16, 2.6]]) { const bit = kit.box(w, 0.05, w * 0.6, w > 0.2 ? side : steel, [x, 0.03, z], { bevel: 0 }); bit.rotation.y = a; g.add(bit); }
    // the light over it hangs on a bent pole, as if somebody still wanted to sell it
    const at = [-s * 0.95, 2.75, 0.3], to = [0, 0.7, 0.05];
    g.add(kit.tube([[-s * 1.05, 0, -0.35], [-s * 1.08, 2.4, -0.35], [-s * 1.02, 2.85, -0.1], at], 0.035, steel), kit.box(0.4, 0.06, 0.4, steel, [-s * 1.05, 0.03, -0.35]));
    const way = new THREE.Vector3(to[0] - at[0], to[1] - at[1], to[2] - at[2]), long = way.length(), turned = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, -1, 0), way.normalize());
    const hood = kit.cyl(0.07, 0.17, 0.26, steel, at, 14), bulb = kit.ball(0.11, rose, [at[0] + way.x * 0.12, at[1] + way.y * 0.12, at[2] + way.z * 0.12]);
    hood.quaternion.copy(turned); g.add(hood, bulb);
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.8, long, 20, 1, true), new THREE.MeshBasicMaterial({ color: '#ff4f7b', transparent: true, opacity: 0.1, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }));
    beam.position.set((at[0] + to[0]) / 2, (at[1] + to[1]) / 2, (at[2] + to[2]) / 2); beam.quaternion.copy(turned);
    return kit.group(kit.join(g), beam);
  } });

  // ── a meter that will not walk any more ─────────────────────────────────
  app.props.model(HUSK, { build(kit) {
    const { parts } = MODELS.meter, g = kit.group(), put = (part, at, turn) => { const o = parts[part].build(kit); o.position.set(...at); o.rotation.set(...turn); g.add(o); };
    put('leg', [-0.16, 0.14, -0.05], [1.45, 0.3, 0]); put('leg', [0.18, 0.12, -0.05], [1.5, -0.5, 0]);        // it sits, both legs before it
    put('body', [0, 0.16, 0.06], [0.28, 0, 0.1]);
    put('head', [-0.2, 0.7, 0.08], [-0.5, 0.35, 1.0]);                                                       // the neck has given way
    put('arm', [0.62, 0.12, -0.5], [1.5, 0.9, 0.2]);                                                          // and the arm lies where it fell
    return kit.group(kit.join(g));
  } });

  // ── the best of tonight ─────────────────────────────────────────────────
  function paint({ g, canvas: { width: w, height: hh } }, best) {
    const line = (text, font, px, y, color) => { g.fillStyle = color; fit(g, text, font, px, w * 0.9); g.fillText(text, w / 2, y); };
    g.fillStyle = '#090b16'; g.fillRect(0, 0, w, hh);
    g.textBaseline = 'middle'; g.textAlign = 'center';
    line('TONIGHT IN THE PIT', TIGHT, 56, hh * 0.17, TINT.dim);
    line(best ? `WAVE ${best.wave}` : 'NOBODY YET', SIGN, 92, hh * 0.49, TINT.bulb);
    line(best ? listed(best.names).toUpperCase() : 'THE FIRST WAVE WILL DO', best ? TIGHT : SCREEN, 64, hh * 0.83, TINT.paper);
  }
  app.props.model(BEST, {
    build(kit) {
      const { THREE } = kit, [w, hh] = FACE, y = FOOT + hh / 2, steel = kit.mat({ color: '#2b2d38', rough: 0.4, metal: 0.5 }), lamp = kit.mat({ color: '#ffe2a6', glow: true, glowPower: 1.8 }), body = kit.group();
      for (const x of [-HALF, HALF]) body.add(kit.box(0.2, y + 0.1, 0.2, steel, [x, y / 2, -0.14]), kit.box(0.5, 0.1, 0.5, steel, [x, 0.05, -0.14]));
      for (const h of [y - 0.5, y + 0.1]) body.add(kit.box(HALF * 2, 0.12, 0.12, steel, [0, h, -0.16], { bevel: 0 }));
      body.add(kit.box(w + 0.3, hh + 0.3, 0.2, steel, [0, y, -0.04]));
      for (let i = 0; i <= 10; i++) for (const s of [-1, 1]) body.add(kit.ball(0.05, lamp, [(i / 10 - 0.5) * (w + 0.12), y + s * (hh / 2 + 0.08), 0.08]));
      const canvas = document.createElement('canvas'); canvas.width = Math.round(w * PX); canvas.height = Math.round(hh * PX);
      const map = new THREE.CanvasTexture(canvas); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8;
      const face = new THREE.Mesh(new THREE.PlaneGeometry(w, hh), kit.mat({ map, rough: 0.35, glow: '#ffffff', glowPower: 0.85, own: true }));
      face.position.set(0, y, 0.07);
      const view = kit.group(kit.join(body), face);
      view.userData = { canvas, g: canvas.getContext('2d'), map, seen: undefined, said: null };
      return view;
    },
    update(view) {
      const u = view.userData, best = app.store.get('state')?.[STATE.pit]?.best ?? null;
      if (u.seen === best) return;                             // the same object: nothing has come since the last picture
      u.seen = best;
      const said = JSON.stringify(best);
      if (u.said === said) return;
      u.said = said;
      paint(u, best);
      u.map.needsUpdate = true;
    },
    dispose(view) { view.userData.map.dispose(); },
  });

  // ── the Pit, from below ─────────────────────────────────────────────────
  app.audio.define('arena:yard-rumble', { bus: 'ambience', volume: 0.39, seconds: 4.5, near: 45, far: 130, caption: '', make(ctx, out, at) {
    noise(ctx, out, at, { f: 95, to: 48, gain: 0.9, d: 3.6, q: 0.8 }); tone(ctx, out, at, { f: 44, to: 29, gain: 0.55, d: 3.2 });
    for (const t of [0.5, 1.15, 1.8]) tone(ctx, out, at + t, { f: 58, to: 33, gain: 0.5, d: 0.5 });                        // something with heavy feet
  } });
  let last = 0;
  app.engine.onUpdate(() => {
    if (!arena.inYard()) { last = 0; return; }
    const n = Math.floor((arena.now() - 3500) / ROUND);
    if (n === last) return;
    if (last && !arena.me().bout) app.audio.play('arena:yard-rumble', { at: DEPTH });
    last = n;
  }, 700);
}
