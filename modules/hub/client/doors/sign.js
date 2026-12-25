// A name on a house. Bodies and letters of all signs are drawn by the batch of the module core, together with doors, neon and clocks:
// a hundred names cost the city no draw call of their own.
import { ORDER } from '../../../../shared/constants.js';

const BRASS = '#b98a45', IRON = '#23252f', PLATE = '#141726', INK = '#1a1228', PAPER = '#f5ecdd';
const W = 4.4, H = 1.5, MID = H / 2;
const LEAST = 3;                       // contrast between letters and their ground, as for large type on a page
const NEAR = 30, LOOK = 10;            // metres from which a sign within a house is drawn, frames between two looks
const LONG = 16;                      // letters on one line, more are broken into two
const SHINE = { board: 9, enamel: 8, neon: 11 }, HANGS = { board: -0.25, enamel: 1, neon: 0.5 };       // light in front of the sign: how strong, how high

// ── legible ───────────────────────────────────────────────────────────────
function brightness(hex) {
  const [r, g, b] = [1, 3, 5].map(i => { const v = parseInt(hex.slice(i, i + 2), 16) / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
  return r * 0.2126 + g * 0.7152 + b * 0.0722;
}
/** 1 (the same) to 21 (black on white). */
export function contrast(a, b) {
  const [lo, hi] = [brightness(a), brightness(b)].sort((x, y) => x - y);
  return (hi + 0.05) / (lo + 0.05);
}
/** The wanted colour of the letters, or the darkest or lightest there is when nobody could read them. */
export function inkOn(back, color) {
  if (contrast(color, back) >= LEAST) return color;
  return contrast(INK, back) >= contrast(PAPER, back) ? INK : PAPER;
}

// ── three looks ───────────────────────────────────────────────────────────
/** Bulbs along the edge, starting at the lower left. */
function edge(w, h, y0, z, gap) {
  const out = [], nx = Math.round(w / gap), ny = Math.round(h / gap);
  for (let i = 0; i < nx; i++) out.push([-w / 2 + w * i / nx, y0, z]);
  for (let i = 0; i < ny; i++) out.push([w / 2, y0 + h * i / ny, z]);
  for (let i = 0; i < nx; i++) out.push([w / 2 - w * i / nx, y0 + h, z]);
  for (let i = 0; i < ny; i++) out.push([-w / 2, y0 + h - h * i / ny, z]);
  return out;
}

/** A lit box in a painted frame with running bulbs. */
function board(p, { text, color, back, frame }) {
  p.box(W, H, 0.34, frame, [0, MID, 0.17], { finish: 'gloss', bevel: 0.05 });
  p.box(W - 0.3, H - 0.3, 0.03, IRON, [0, MID, 0.335], { finish: 'gloss' });
  // darker paint, lit from within: more light than this would wash over the letters
  p.box(W - 0.4, H - 0.4, 0.04, `#${new p.THREE.Color(back).multiplyScalar(0.62).getHexString()}`, [0, MID, 0.35], { finish: { glow: 0.7 } });
  for (const y of [0.02, H - 0.02]) p.box(W + 0.06, 0.05, 0.42, BRASS, [0, y, 0.2], { finish: 'gloss' });
  p.bulbs(edge(W - 0.16, H - 0.2, 0.1, 0.36, 0.26), { r: 0.045, bright: 2.4, dim: 0.5, speed: 1.6 });
  p.words(text, W - 0.62, H - 0.5, [0, MID, 0.385], { color: inkOn(back, color), limit: LONG });
}

/** A painted plate with a line around it, and two lamps on bent arms that light it from above. */
function enamel(p, { text, color, back, frame }) {
  const { THREE } = p, line = contrast(frame, back) >= 1.5 ? frame : inkOn(back, frame);
  p.box(W - 0.2, H - 0.24, 0.06, back, [0, MID - 0.06, 0.1], { finish: 'gloss', bevel: 0.025 });
  for (const x of [-1.7, 1.7]) p.box(0.09, H - 0.5, 0.08, IRON, [x, MID - 0.06, 0.04], { finish: 'gloss' });
  // the light of the two lamps on the paint: bright at the top, fading downwards and towards the ends
  const face = new THREE.PlaneGeometry(W - 0.28, H - 0.32, 16, 4), { position } = face.attributes, shade = new Float32Array(position.count * 3);
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i), down = 0.5 - position.getY(i) / (H - 0.32), near = Math.max(Math.exp(-((x - 1.05) ** 2) * 1.5), Math.exp(-((x + 1.05) ** 2) * 1.5));
    shade.fill(0.42 + 0.58 * near * (1 - down * 0.55), i * 3, i * 3 + 3);
  }
  face.setAttribute('color', new THREE.BufferAttribute(shade, 3));
  p.add(face, back, { glow: 0.42 }, [0, MID - 0.06, 0.133]);
  for (const [w, h, x, y] of [[W - 0.44, 0.035, 0, 0.57], [W - 0.44, 0.035, 0, -0.57], [0.035, 1.14, W / 2 - 0.24, 0], [0.035, 1.14, -W / 2 + 0.24, 0]]) p.box(w, h, 0.012, line, [x, MID - 0.06 + y * 0.88, 0.137], { bevel: 0 });
  for (const x of [-1.05, 1.05]) {
    p.tube([[x, H - 0.16, 0.05], [x, H + 0.1, 0.12], [x, H + 0.16, 0.4], [x, H + 0.05, 0.56]], 0.022, BRASS, { finish: 'gloss', seg: 8, sides: 5 });
    p.lathe([[0.03, 0.13], [0.06, 0.1], [0.17, 0], [0.175, -0.015], [0.13, 0], [0, 0.07]], IRON, [x, H - 0.06, 0.57], { finish: 'gloss', seg: 10 });
    p.ball(0.06, '#ffd9a0', [x, H - 0.06, 0.57], { finish: { glow: 2.2 }, detail: [6, 4] });
  }
  p.words(text, W - 0.72, H - 0.58, [0, MID - 0.06, 0.142], { color: inkOn(back, color), limit: LONG });
}

/** Glass tubes on a dark plate. */
function neon(p, { text, color, back, frame }) {
  const plate = contrast(color, back) >= LEAST && brightness(back) < 0.05 ? back : PLATE, x = W / 2 - 0.12, y0 = 0.12, y1 = H - 0.12, r = 0.2, loop = [];
  p.box(W, H, 0.07, plate, [0, MID, 0.05], { finish: 'gloss', bevel: 0.025 });
  for (const sx of [-1.95, 1.95]) for (const y of [0.3, H - 0.3]) p.cyl(0.03, 0.03, 0.08, BRASS, [sx, y, 0.12], { finish: 'gloss', seg: 6, rot: [Math.PI / 2, 0, 0] });
  for (const [cx, cy, from] of [[x - r, y0 + r, -90], [x - r, y1 - r, 0], [-x + r, y1 - r, 90], [-x + r, y0 + r, 180]]) {
    for (let a = from; a <= from + 90; a += 30) loop.push([cx + Math.cos(a * Math.PI / 180) * r, cy + Math.sin(a * Math.PI / 180) * r, 0.16]);
  }
  loop.push(loop[0]);
  for (let i = 0; i + 1 < loop.length; i++) p.tube([loop[i], loop[i + 1]], 0.026, frame, { finish: { glow: 1.4 }, seg: 1, sides: 5 });
  p.words(text, W - 0.5, H - 0.36, [0, MID, 0.17], { color: brightness(color) < 0.12 ? '#ffd27a' : color, glow: 0.85, limit: LONG });
}

const LOOKS = { board, enamel, neon };
function sign(p, data) {
  const look = LOOKS[data.look] ? data.look : 'board';
  LOOKS[look](p, { ...data, text: (data.text ?? '').trim().toUpperCase() });
  return p;
}

export function createSigns(app) {
  const batch = app.use('core.batch'), body = (kit, data) => sign(batch.parts(kit), data), lamp = prop => `hub.sign:${prop.id}`;
  function shine(prop, data = prop.data) {
    const reach = 0.9 * Math.max(0.7, prop.scale), of = data.look === 'neon' ? data.color : data.look === 'enamel' ? '#ffc98a' : data.back;
    app.voxels.emitter(lamp(prop), [prop.x + Math.sin(prop.yaw) * reach, prop.y + (HANGS[data.look] ?? 0.5) * prop.scale, prop.z + Math.cos(prop.yaw) * reach], batch.lightOf(brightness(of) < 0.05 ? data.frame : of, SHINE[data.look] ?? 10));
  }
  // Signs within a house are kept out of the batch: its cells are drawn as a whole, and from the terrace nobody sees through a wall.
  const inside = new Map(), eye = app.engine.camera.position;
  let turn = 0;
  app.engine.onUpdate(() => {
    if (!inside.size || ++turn % LOOK) return;
    for (const { prop, model } of inside.values()) model.visible = Math.hypot(prop.x - eye.x, prop.y - eye.y, prop.z - eye.z) < NEAR;
  }, ORDER.FX);
  app.props.model('hub:sign', {
    build(kit, data, prop) {
      if (!prop) return body(kit, data).build();
      shine(prop, data);
      if (data.inside) {
        const model = body(kit, data).build();
        model.visible = false;
        inside.set(prop.id, { prop, model });
        return kit.group(model);
      }
      return batch.put(prop, () => body(kit, data), `sign|${JSON.stringify([data.look, data.color, data.back, data.frame])}`);
    },
    dispose(view, prop) { if (!inside.delete(prop.id)) batch.drop(prop.id); app.voxels.emitter(lamp(prop), null); },
  });
  app.bus.on('prop:update', ({ prop, patch }) => { if (prop.type === 'hub:sign' && !patch.data) shine(prop); });
}
