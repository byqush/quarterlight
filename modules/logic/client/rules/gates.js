// Start line, checkpoint, finish line. To everybody they show what they mean to him or her: a gate that is next burns and sends a column of
// light into the sky, one that was passed has dropped its tube to the floor, one that comes later waits.
import { BRASS, BULB, EMBER, INK, INK_HI, PAPER, TEAL, beam, ease, glass, paint, plain, put, shine } from './parts.js';

const HEAD = 4.18;                       // middle of the sign over a line
const TUBE = 2.86;                       // height of the tube of a checkpoint
const DOWN = 0.05;

/** The big arch over the start and the finish. */
function arch(kit, { word, color, chequer }) {
  const ink = paint(kit, INK), hi = paint(kit, INK_HI), brass = paint(kit, BRASS), white = paint(kit, PAPER), black = paint(kit, '#12141d'), parts = [];
  for (const x of [-2.85, 2.85]) {
    parts.push(kit.box(0.52, 0.22, 0.62, hi, [x, 0.11, 0]), kit.box(0.36, 3.9, 0.36, ink, [x, 1.95, 0]), kit.box(0.42, 0.05, 0.42, brass, [x, 0.25, 0], plain), kit.box(0.42, 0.05, 0.42, brass, [x, 3.52, 0], plain));
    parts.push(kit.ball(0.14, brass, [x, 4.92, 0]));
  }
  parts.push(kit.box(6.1, 1.1, 0.34, ink, [0, HEAD, 0]));
  for (const y of [HEAD - 0.57, HEAD + 0.57]) parts.push(kit.box(6.16, 0.06, 0.42, brass, [0, y, 0], plain));
  if (chequer) for (const z of [-0.185, 0.185]) for (let i = 0; i < 8; i++) for (let r = 0; r < 5; r++) {
    const x = (i < 4 ? -2.94 + i * 0.21 : 2.31 + (i - 4) * 0.21);
    if ((i + r) % 2) parts.push(kit.box(0.21, 0.21, 0.02, white, [x, HEAD - 0.42 + r * 0.21, z], plain));
  }
  // the line on the ground
  parts.push(kit.box(5.3, 0.014, chequer ? 0.8 : 0.34, chequer ? black : white, [0, 0.008, 0], plain));
  if (chequer) for (let i = 0; i < 13; i++) parts.push(kit.box(0.4, 0.012, 0.4, white, [-2.4 + i * 0.4, 0.018, i % 2 ? 0.2 : -0.2], plain));
  const lamp = glass(kit, color, 1.5), lights = [];
  for (const x of [-2.85, 2.85]) for (const z of [-0.19, 0.19]) lights.push(kit.box(0.07, 3.0, 0.03, lamp, [x, 1.88, z], plain));
  const ball = new kit.THREE.OctahedronGeometry(0.05, 1);
  for (let i = 0; i < 17; i++) { const m = new kit.THREE.Mesh(ball, lamp); m.position.set(-2.88 + i * 0.36, HEAD + 0.66, 0); lights.push(m); }
  const sign = kit.group();
  for (const [z, turn] of [[0.185, 0], [-0.185, Math.PI]]) {
    const s = kit.sign(word, { color, size: 0.98, glow: 0.95 });
    s.scale.setScalar(Math.min(1, (chequer ? 4.0 : 5) / s.userData.size[0]));
    sign.add(put(s, [0, HEAD, z], [0, turn, 0]));
  }
  const light = beam(kit, HEAD + 0.8), body = kit.group(kit.join(kit.group(...parts)), kit.join(kit.group(...lights)), kit.join(sign), light.object);
  body.userData = { light, lamp, color };
  return body;
}

function checkpoint(kit, data) {
  const w = data.w ?? 3, ink = paint(kit, INK), brass = paint(kit, BRASS), parts = [], number = String(data.n || '');
  for (const s of [-1, 1]) {
    const x = s * w / 2;
    parts.push(kit.cyl(0.2, 0.24, 0.1, brass, [x, 0.05, 0], 14), kit.box(0.13, 3.0, 0.13, ink, [x, 1.55, 0]), kit.cyl(0.1, 0.1, 0.05, brass, [x, 3.06, 0], 12));
    for (const y of [0.55, 1.1, 1.65, 2.2]) parts.push(kit.box(0.15, 0.03, 0.15, brass, [x, y, 0], plain));        // the rail the tube slides on
  }
  const tube = glass(kit, BULB, 0.4), bar = kit.group(kit.tube([[-w / 2 + 0.1, 0, 0], [w / 2 - 0.1, 0, 0]], 0.055, tube));
  const caps = kit.join(kit.group(...[-1, 1].map(s => kit.ball(0.11, tube, [s * w / 2, 3.17, 0])))), light = beam(kit, 3.4);
  const body = kit.group(kit.join(kit.group(...parts)), kit.join(bar), caps, light.object), slide = body.children[1];
  slide.position.y = TUBE;
  if (number) {
    const plates = kit.group(kit.box(0.86, 0.86, 0.06, brass, [0, 0, 0]), kit.box(0.78, 0.78, 0.07, ink, [0, 0, 0]));
    const signs = kit.group();
    for (const [z, turn] of [[0.042, 0], [-0.042, Math.PI]]) { const s = kit.sign(number, { color: PAPER, size: 1.3 }); s.scale.setScalar(Math.min(1, 0.74 / s.userData.size[0])); signs.add(put(s, [0, 0, z], [0, turn, 0])); }
    const plate = kit.group(kit.join(plates), kit.join(signs));
    plate.position.set(0, 0.52, 0);
    slide.add(plate);
  }
  body.userData = { light, tube, slide, caps };
  return body;
}

const LOOK = { next: [EMBER, 2.3], done: [TEAL, 0.75], later: [BULB, 0.3], idle: [BULB, 0.7] };

export function gates(app, tools, now) {
  const eye = app.engine.camera.position;

  for (const [type, look] of [['logic:start', { word: 'START', color: TEAL }], ['logic:finish', { word: 'FINISH', color: BULB, chequer: true }]]) {
    tools.gadgets.model(type, {
      build: kit => arch(kit, look),
      update(body, prop, state, dt, t) {
        const u = body.userData, next = now.gate(prop) === 'next';
        shine(u.lamp, next ? 2 + Math.sin(t * 7) * 0.5 : 1.3);
        u.light.step(next, u.color, eye, prop, dt, t);
      },
    });
  }

  tools.gadgets.model('logic:checkpoint', {
    build: checkpoint,
    update(body, prop, state, dt, t) {
      const u = body.userData, look = now.gate(prop), [color, power] = LOOK[look];
      shine(u.tube, look === 'next' ? power + Math.sin(t * 6) * 0.5 : power, color);
      const y = look === 'done' ? DOWN : TUBE;
      if (Math.abs(u.slide.position.y - y) > 0.004) u.slide.position.y = ease(u.slide.position.y, y, look === 'done' ? 9 : 5, dt);
      if (u.slide.children[1]) u.slide.children[1].visible = u.slide.position.y > 1;           // on the floor the number would stand in the way
      u.light.step(look === 'next', EMBER, eye, prop, dt, t);
    },
  });
}
