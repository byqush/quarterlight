// What stands in the world that came out of the last cabinet besides the cabinet and the stone: her coin with the sun behind it, both names in lights, her tape
// recorder, and the little stakes at the first blocks. Whoever owns the world may move or take away each of them. Owner: W13.5.
import { QUARTERS } from '../../shared/ids.js';
import { GIFT, GREAT, THING } from '../../shared/defs/traces.js';
import { labelModel } from '../label.js';
import { faces, fit, picture } from '../traces/things.js';

const R = GREAT.r, LIFT = GREAT.lift, THICK = 0.55;
const PANES = [[-0.225, 0.25], [0.225, 0.25], [-0.225, -0.2], [0.225, -0.2]], PANE = [0.36, 0.38];        // as in coinModel(), in parts of the radius
const NW = 1536, NH = 384, BOARD = [9.2, 2.3];           // the picture with the names, and its size in metres
const SIGN = "'Bungee', 'Arial Black', sans-serif";
const flat = { bevel: 0 };

/** speaking(): she is heard already, because somebody has just arrived. */
export function registerPlace(hunt, { speaking }) {
  const { app } = hunt, { THREE } = app.engine, { props } = app;
  let silence = null, playing = 0;                       // stops the tape; until when the reels turn

  // ── her coin ────────────────────────────────────────────────────────────
  // Three panes burn in the colours of the three trials. The fourth was given by somebody and is open: the sky is in it.
  props.model(THING.coin, {
    build(kit) {
      const gold = kit.mat({ color: '#b98a3e', rough: 0.33, metal: 0.75 }), dark = kit.mat({ color: '#2a1a22', rough: 0.5 }), stone = kit.mat({ color: '#5d5660', rough: 0.83 }), bulb = kit.mat({ color: '#ffd27a', glow: true, glowPower: 1.7 }), g = kit.group(), y = LIFT + R;
      const plate = (radius, thick, mat) => {
        const shape = new THREE.Shape();
        shape.absarc(0, 0, radius, 0, Math.PI * 2);
        for (const [x, h] of PANES) { const p = new THREE.Path(), w = PANE[0] / 2 * R, k = PANE[1] / 2 * R; p.moveTo(x * R - w, h * R - k); p.lineTo(x * R - w, h * R + k); p.lineTo(x * R + w, h * R + k); p.lineTo(x * R + w, h * R - k); p.closePath(); shape.holes.push(p); }
        const mesh = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth: thick, bevelEnabled: false, curveSegments: 28 }), mat);
        mesh.position.set(0, y, -thick / 2);
        return mesh;
      };
      g.add(plate(R, THICK, gold), plate(R * 0.8, THICK + 0.08, dark));
      for (const s of [-1, 1]) {
        const z = s * (THICK / 2 + 0.07);
        for (const [x, h, w, k] of [[0, 0.025, 0.07, 0.86], [0, 0.025, 0.9, 0.07], [0, -0.45, 1, 0.09], [0, 0.5, 0.92, 0.1], [-0.44, 0.025, 0.07, 0.9], [0.44, 0.025, 0.07, 0.9]]) g.add(kit.box(w * R, k * R, 0.14, gold, [x * R, y + h * R, z], flat));
        for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; g.add(kit.ball(0.2, bulb, [Math.cos(a) * R * 0.9, y + Math.sin(a) * R * 0.9, s * THICK / 2])); }
      }
      QUARTERS.slice(0, 3).forEach((q, i) => g.add(kit.box(PANE[0] * R, PANE[1] * R, 0.16, kit.mat({ color: q.color, glow: true, glowPower: 1.25 }), [PANES[i][0] * R, y + PANES[i][1] * R, 0], flat)));
      for (const s of [-1, 1]) g.add(kit.box(1.5, 1.5, 1.7, stone, [s * 4.6, 0.7, 0], { bevel: 0.12 }));
      const view = kit.group(kit.join(g));
      view.userData.reach = 400;
      return view;
    },
  });

  // ── the names in lights ─────────────────────────────────────────────────
  // Right under the open pane, so whoever gave the fourth quarter stands there as well, smaller: it was theirs before.
  function paintNames({ g, map }, name, from) {
    g.fillStyle = '#fff0cf'; g.fillRect(0, 0, NW, NH);
    g.strokeStyle = '#8a2440'; g.lineWidth = 10; g.strokeRect(16, 16, NW - 32, NH - 32);
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#8a2440';
    const write = (text, y, px) => { fit(g, text, NW - 130, px, k => `${k}px ${SIGN}`); g.fillText(text, NW / 2, y); };
    const px = from ? 118 : 150;
    write('IDA ARKWRIGHT', !name ? NH / 2 + 8 : from ? 92 : 118, px);
    if (name) { g.fillStyle = '#17605a'; write(name.toUpperCase(), from ? 208 : 274, px); }
    if (name && from) { g.fillStyle = '#8a5a12'; write(`THE FOURTH PANE: ${from.toUpperCase()}`, 312, 68); }
    map.needsUpdate = true;
  }
  props.model(THING.names, {
    build(kit) {
      const plum = kit.mat({ color: '#5a1f2d', rough: 0.5 }), teal = kit.mat({ color: '#2f6f6d', rough: 0.5 }), gold = kit.mat({ color: '#c89b4a', rough: 0.33, metal: 0.75 }), bulb = kit.mat({ color: '#ffd27a', glow: true, glowPower: 1.9 }), [w, h] = BOARD, y = 0.42 + h / 2, g = kit.group();
      g.add(kit.box(w + 0.7, h + 0.5, 0.34, plum, [0, y, 0], { bevel: 0.08 }), kit.box(w + 1.1, 0.18, 0.7, teal, [0, 0.09, 0]), kit.box(w + 0.9, 0.12, 0.5, gold, [0, y + h / 2 + 0.29, 0]));
      const across = 23, up = 5;
      for (let i = 0; i <= across; i++) for (const s of [-1, 1]) g.add(kit.cyl(0.055, 0.055, 0.06, bulb, [(i / across - 0.5) * (w + 0.36), y + s * (h / 2 + 0.13), 0.18], 6));
      for (let i = 1; i < up; i++) for (const s of [-1, 1]) g.add(kit.cyl(0.055, 0.055, 0.06, bulb, [s * (w / 2 + 0.18), y + (i / up - 0.5) * (h + 0.26), 0.18], 6));
      const pic = picture(THREE, NW, NH), mat = kit.mat({ own: true, map: pic.map, rough: 0.6, glow: '#ffffff', glowPower: 0.55 }), view = kit.group(kit.join(g), faces(THREE, NW, NH, [{ at: [0, y, 0.176], w, h, px: [0, 0, NW, NH] }], mat));
      view.userData = { pic, shown: null, reach: 300 };
      return view;
    },
    update(view) {
      const u = view.userData, name = app.store.get('world')?.ownerName ?? '', from = app.store.get('state')?.[GIFT]?.from ?? '';
      if (name === u.shown && from === u.from) return;
      u.shown = name; u.from = from;
      paintNames(u.pic, name, from);
    },
    dispose(view) { view.userData.pic.map.dispose(); },
  });

  // ── her last tape ───────────────────────────────────────────────────────
  props.model(THING.tape, {
    build(kit) {
      const wood = kit.mat({ color: '#8a5d38', rough: 0.5 }), pale = kit.mat({ color: '#d9ccae', rough: 0.5 }), dark = kit.mat({ color: '#1d1a24', rough: 0.5 }), steel = kit.mat({ color: '#a3a7ae', rough: 0.33, metal: 0.75 }), g = kit.group();
      g.add(kit.box(0.56, 0.05, 0.46, wood, [0, 0.55, 0]));
      for (const x of [-0.22, 0.22]) for (const z of [-0.17, 0.17]) g.add(kit.box(0.05, 0.54, 0.05, wood, [x, 0.27, z], flat));
      g.add(kit.box(0.46, 0.13, 0.36, pale, [0, 0.64, 0]), kit.box(0.42, 0.012, 0.32, dark, [0, 0.71, 0], flat), kit.box(0.46, 0.025, 0.37, steel, [0, 0.6, 0], flat), kit.box(0.05, 0.02, 0.02, kit.mat({ color: '#66ef8e', glow: true, glowPower: 1.8 }), [0.18, 0.65, 0.185], flat));
      for (let i = 0; i < 4; i++) g.add(kit.box(0.045, 0.03, 0.05, i ? pale : kit.mat({ color: '#c9353f', rough: 0.5 }), [-0.09 + i * 0.06, 0.725, 0.12], flat));
      const reel = x => { const r = kit.group(kit.cyl(0.085, 0.085, 0.014, steel, [0, 0, 0], 16), kit.cyl(0.055, 0.055, 0.018, dark, [0, 0, 0], 12)); for (let i = 0; i < 3; i++) { const a = i * 2.094; r.add(kit.cyl(0.013, 0.013, 0.022, pale, [Math.cos(a) * 0.066, 0, Math.sin(a) * 0.066], 6)); } const one = kit.join(r); one.position.set(x, 0.732, -0.03); return one; };
      const reels = [reel(-0.105), reel(0.105)], view = kit.group(kit.join(g), reels, labelModel(kit, 'IN CASE SOMEBODY ANSWERS', { size: 0.05, at: [0, 0.625, 0.183] }));
      view.userData = { reels, reach: 40 };
      return view;
    },
    update(view, prop, dt) { if (performance.now() < playing && !hunt.calm()) for (const r of view.userData.reels) r.rotation.y -= dt * 2.4; },
    async use(prop) {
      if (speaking()) return;
      const { text } = await app.props.use(prop.id);
      silence?.();
      const until = playing = performance.now() + 1600 + text.length * 55, rest = () => { if (playing === until) playing = 0; };
      silence = hunt.say(text, { after: rest, cut: rest });
    },
  });
  app.bus.on('world:leave', () => { silence?.(); silence = null; playing = 0; });

  // ── a word at a block ───────────────────────────────────────────────────
  props.model(THING.stake, {
    build(kit, { text }) {
      const wood = kit.mat({ color: '#b98f5c', rough: 0.5 }), face = labelModel(kit, text, { size: 0.13, at: [0, -0.065, 0.005] }), board = kit.group(face);
      board.position.set(0, 0.3, 0.05); board.rotation.x = -0.5;
      return kit.group(kit.box(0.04, 0.34, 0.03, wood, [0, 0.15, 0.02], flat), board);
    },
  });
}
