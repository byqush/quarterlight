// The bodies of Ida's traces: the answering machine with its telephone, the note on a board, the label on a dead meter. Each is one melted body, one painted
// picture and one small lamp: three draw calls. The lamp burns for whoever has not found it yet. Owner: W13.5.
import { PROP } from '../../shared/ids.js';
import { TAPE } from '../../shared/defs/common.js';

const BAKELITE = '#2e1a16', BAKELITE_HI = '#46271f', BRASS = '#c89b4a', HANDSET = '#b52a45', PLY = '#c49d68', PLY_DARK = '#7d5c36', STEEL = '#77737f', LAMP = '#ff3b4e', OFF = '#3a1a1e';
const COLD = '#1a0d0f', GLASS = '#150609', DIGITS = '#ff6a5c', PAPER = '#f5ecdd', INK = '#2b2f4c';
const TIGHT = "'Barlow Condensed', 'Barlow', 'Arial Narrow', sans-serif", SCREEN = "'VT323', monospace";
const SWING = 0.045;                   // radians the telephone jumps while the bell strikes

/** One picture on several faces, in one draw call. list: { at: [x, y, z], w, h, px: [x, y, w, h] in the picture, tilt }. */
export function faces(THREE, W, H, list, material) {
  const pos = [], nor = [], uv = [], index = [];
  for (const { at: [x, y, z], w, h, px, tilt = 0, turn = 0 } of list) {
    const n = pos.length / 3, c = Math.cos(tilt), s = Math.sin(tilt), ct = Math.cos(turn), st = Math.sin(turn);
    for (const [u, v] of [[0, 0], [1, 0], [1, 1], [0, 1]]) {
      const dx = (u - 0.5) * w, dy = (v - 0.5) * h, rx = dx * ct - dy * st, ry = dx * st + dy * ct;
      pos.push(x + rx, y + ry * c, z - ry * s);                    // tilt leans the upper edge back
      nor.push(0, s, c);
      uv.push((px[0] + u * px[2]) / W, 1 - (px[1] + (1 - v) * px[3]) / H);
    }
    index.push(n, n + 1, n + 2, n, n + 2, n + 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(index); g.computeBoundingSphere();
  const mesh = new THREE.Mesh(g, material);
  mesh.castShadow = false;
  return mesh;
}
/** A picture to paint on: { g, map, W, H }. */
export function picture(THREE, W, H) {
  const canvas = document.createElement('canvas'), map = new THREE.CanvasTexture(canvas);
  canvas.width = W; canvas.height = H;
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  return { g: canvas.getContext('2d'), map, W, H };
}
/** Letters as large as the width allows. */
export function fit(g, text, width, px, font) {
  g.font = font(px);
  const w = g.measureText(text).width;
  if (w > width) g.font = font(Math.floor(px * width / w));
}
/** A strip of label tape with raised white letters. */
export function tape(g, text, x, y, w, h, color = TAPE.ink) {
  g.fillStyle = color; g.fillRect(x, y, w, h);
  g.fillStyle = 'rgba(255,255,255,0.09)'; g.fillRect(x, y, w, h * 0.12);
  g.fillStyle = PAPER; g.textAlign = 'center'; g.textBaseline = 'middle';
  fit(g, text.toUpperCase(), w - h * 0.7, h * 0.78, px => `700 ${px}px ${TIGHT}`);
  g.fillText(text.toUpperCase(), x + w / 2, y + h * 0.55);
}

export function registerTraces(hunt, { ringing, read }) {
  const { app } = hunt, { THREE } = app.engine, { kit } = app.props;
  const found = id => !!hunt.page?.traces.some(t => t.id === id);

  /** The body, a picture on it, and a lamp that burns until the thing has been found. */
  function assemble(still, pic, spots, lampAt, power, moving = null) {
    const on = kit.mat({ color: LAMP, glow: true, glowPower: 2.4 }), off = kit.mat({ color: OFF, rough: 0.3 });
    const lamp = kit.ball(0.034, off, lampAt), mat = kit.mat({ own: true, map: pic.map, rough: 0.5, ...(power ? { glow: '#ffffff', glowPower: power } : {}) });
    lamp.castShadow = false;
    const view = kit.group(kit.join(still), faces(THREE, pic.W, pic.H, spots, mat), lamp);
    view.userData = { pic, lamp, on, off, known: null, moving };
    return view;
  }
  const dispose = view => { view.userData.pic.map.dispose(); };

  // ── the answering machine ───────────────────────────────────────────────
  function display(pic, tag, fresh) {
    const { g, map, W } = pic;
    g.fillStyle = COLD; g.fillRect(0, 0, W, 160);
    g.fillStyle = GLASS; g.fillRect(20, 18, W - 40, 124);
    g.fillStyle = fresh ? DIGITS : '#6d2f2c'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `112px ${SCREEN}`;
    g.fillText(fresh ? '1 NEW MESSAGE' : 'NO NEW MESSAGES', W / 2, 84, W - 80);
    tape(g, tag, 0, 172, W, 84);
    map.needsUpdate = true;
  }
  app.props.model(PROP.machine, {
    build(_, data) {
      // Everything has one surface, so that it is melted into one body: polished bakelite, polished brass.
      const m = color => kit.mat({ color, rough: 0.34, metal: 0.25 }), brass = m(BRASS), dark = m(BAKELITE), lid = m(BAKELITE_HI), red = m(HANDSET), still = kit.group();
      still.add(kit.cyl(0.13, 0.21, 0.06, brass, [0, 0.03, 0], 14), kit.cyl(0.032, 0.036, 0.84, brass, [0, 0.46, 0], 10), kit.cyl(0.09, 0.04, 0.05, brass, [0, 0.865, 0], 12));
      still.add(kit.box(0.6, 0.075, 0.46, m(PLY_DARK), [0, 0.925, 0]));
      still.add(kit.box(0.52, 0.15, 0.36, dark, [0, 1.035, 0.01], { bevel: 0.025 }), kit.box(0.2, 0.02, 0.13, m(COLD), [-0.13, 1.115, 0.09]));
      for (const x of [-0.18, -0.08]) still.add(kit.cyl(0.027, 0.027, 0.012, brass, [x, 1.128, 0.09], 8));
      for (const x of [0.06, 0.12]) still.add(kit.box(0.04, 0.02, 0.05, lid, [x, 1.117, 0.12]));
      const phone = kit.group(), hook = kit.group();
      hook.add(kit.box(0.27, 0.07, 0.16, lid, [0, 1.145, -0.07], { bevel: 0.025 }), kit.box(0.05, 0.05, 0.08, lid, [-0.1, 1.19, -0.07]), kit.box(0.05, 0.05, 0.08, lid, [0.1, 1.19, -0.07]));
      still.add(hook);
      phone.add(kit.box(0.36, 0.045, 0.055, red, [0, 1.245, -0.07], { bevel: 0.02 }));
      for (const x of [-0.17, 0.17]) phone.add(kit.cyl(0.048, 0.058, 0.07, red, [x, 1.215, -0.07], 12));
      still.add(kit.tube([[-0.2, 1.21, -0.1], [-0.31, 1.12, -0.14], [-0.3, 0.98, -0.2], [-0.14, 0.97, -0.21]], 0.009, dark), phone);
      const pic = picture(THREE, 640, 256), view = assemble(still, pic, [
        { at: [0, 1.035, 0.192], w: 0.44, h: 0.11, px: [0, 0, 640, 160] }, { at: [0, 0.925, 0.232], w: 0.5, h: 0.0656, px: [0, 172, 640, 84] },
      ], [0.2, 1.128, 0.09], 0.75);
      display(pic, data.tag, true);
      const body = kit.group(...view.children);
      body.position.y = 0;
      const out = kit.group(body);
      out.userData = { ...view.userData, body, tag: data.tag };
      return out;
    },
    update(view, prop, dt, t) {
      const u = view.userData, known = found(prop.data.trace), shaking = ringing(prop);
      if (known !== u.known) { u.known = known; display(u.pic, u.tag, !known); }
      // Unheard: the lamp breathes once in two seconds; steady for whoever wants light to stay as it is.
      const lit = !known && (shaking || !hunt.flashes() || t % 1.6 < 1), mat = lit ? u.on : u.off;
      if (u.lamp.material !== mat) u.lamp.material = mat;
      const swing = shaking && !hunt.calm() ? Math.sin(t * 74) * SWING : 0;
      if (u.body.rotation.z !== swing) { u.body.rotation.z = swing * 0.5; u.body.position.y = Math.abs(swing) * 0.12; }
    },
    use: read,
    dispose,
  });

  // ── the note, and the label ─────────────────────────────────────────────
  /** Handwriting nobody can read from outside, and that says so: lines of loops, the same for the same note. */
  function scribble(g, seed, x, y, w, rows, gap) {
    let n = 7;
    for (const c of seed) n = (n * 31 + c.charCodeAt(0)) % 65537;
    const next = () => (n = (n * 75 + 74) % 65537) / 65537;
    g.strokeStyle = INK; g.lineWidth = 5; g.lineCap = 'round';
    for (let r = 0; r < rows; r++) {
      const end = x + w * (r === rows - 1 ? 0.45 : 0.86 + next() * 0.14);
      let cx = x;
      while (cx < end - 20) {
        const word = 30 + next() * 74, steps = Math.max(3, Math.round(word / 11));
        g.beginPath(); g.moveTo(cx, y + r * gap);
        for (let i = 1; i <= steps; i++) g.lineTo(cx + i * word / steps, y + r * gap + (i % 2 ? -1 : 1) * (4 + next() * (next() > 0.8 ? 20 : 9)));
        g.stroke();
        cx += word + 20;
      }
    }
  }
  app.props.model(PROP.note, {
    build(_, data) {
      const m = color => kit.mat({ color, rough: 0.5, metal: 0.25 }), brass = m(BRASS), still = kit.group(), label = data.kind === 'label';
      still.add(kit.cyl(0.13, 0.21, 0.06, brass, [0, 0.03, 0], 14), kit.cyl(0.03, 0.034, 0.8, brass, [0, 0.45, 0], 10));
      const pic = picture(THREE, 512, 640), { g } = pic, spots = [];
      if (label) {
        // A meter of Amalgam, dead, with her tape across it.
        const steel = m(STEEL), dark = m('#4c4955');
        still.add(kit.box(0.44, 0.5, 0.26, steel, [0, 1.02, 0], { bevel: 0.03 }), kit.box(0.5, 0.05, 0.3, dark, [0, 0.77, 0]), kit.box(0.1, 0.03, 0.02, dark, [0, 0.86, 0.135]), kit.cyl(0.03, 0.03, 0.12, dark, [0.12, 1.31, 0], 8));
        g.fillStyle = '#d5d0dc'; g.fillRect(0, 0, 512, 400);
        g.strokeStyle = '#4c4955'; g.lineWidth = 12; g.strokeRect(6, 6, 500, 388);
        g.lineWidth = 8;
        for (let i = 0; i <= 10; i++) { const a = Math.PI * (1.15 + i * 0.07); g.beginPath(); g.moveTo(256 + Math.cos(a) * 190, 330 + Math.sin(a) * 190); g.lineTo(256 + Math.cos(a) * 224, 330 + Math.sin(a) * 224); g.stroke(); }
        g.strokeStyle = '#8a2440'; g.lineWidth = 10; g.beginPath(); g.moveTo(256, 330); g.lineTo(108, 214); g.stroke();
        g.fillStyle = '#4c4955'; g.beginPath(); g.arc(256, 330, 20, 0, 7); g.fill();
        tape(g, data.tag, 0, 420, 512, 110, TAPE.ink);
        spots.push({ at: [0, 1.11, 0.132], w: 0.32, h: 0.25, px: [0, 0, 512, 400] }, { at: [0, 0.945, 0.136], w: 0.5, h: 0.107, px: [0, 420, 512, 110], turn: 0.05 });
      } else {
        const board = kit.box(0.6, 0.62, 0.03, m(PLY), [0, 0, 0]), edge = kit.box(0.6, 0.04, 0.09, m(PLY_DARK), [0, -0.3, 0.03]), desk = kit.group(board, edge);
        desk.position.set(0, 1.0, 0); desk.rotation.x = -0.42;
        still.add(desk, kit.cyl(0.06, 0.03, 0.08, brass, [0, 0.86, -0.02], 10));
        g.fillStyle = PAPER; g.fillRect(0, 0, 512, 500);
        g.fillStyle = 'rgba(43,47,76,0.13)'; for (let y = 70; y < 500; y += 46) g.fillRect(0, y, 512, 3);
        scribble(g, data.trace || data.tag, 44, 64, 424, 8, 46);
        tape(g, data.tag, 0, 516, 512, 92);
        const c = Math.cos(0.42), s = Math.sin(0.42), on = (x, y, z) => [x, 1.0 + y * c + z * s, -y * s + z * c];
        spots.push({ at: on(0, -0.035, 0.0185), w: 0.44, h: 0.43, px: [0, 0, 512, 500], tilt: 0.42, turn: -0.03 }, { at: on(0, 0.243, 0.019), w: 0.56, h: 0.1, px: [0, 516, 512, 92], tilt: 0.42 });
      }
      pic.map.needsUpdate = true;
      return assemble(still, pic, spots, label ? [-0.15, 1.3, 0.06] : [0.27, 1.27, -0.09], 0.12);
    },
    update(view, prop, dt, t) {
      const u = view.userData, lit = !found(prop.data.trace) && (!hunt.flashes() || t % 1.6 < 1), mat = lit ? u.on : u.off;
      if (u.lamp.material !== mat) u.lamp.material = mat;
    },
    use: read,
    dispose,
  });
}
