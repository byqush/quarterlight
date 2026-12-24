// The five machines as things: their parts, and how the parts stand while the machine walks, warns, strikes and waits. Owner: W15.3.
//
// A model is { parts: { name: { build(kit) -> object, most } }, lamp: { build(kit), on }, pose(put, s), scale of the shadow }.
//   build   everything of one part round its own pivot, grey enamel of ONE surface (SKIN), so that a part is one draw call for all machines of its kind
//   most    how many of this part one machine has. lamp: the one lit part, it moves with the part `on`
//   pose    calls put(part, x, y, z, rx, ry, rz) for every part, in metres from the foot of the machine. -z is where it looks. s is the state that ../foes.js keeps:
//           s.walk (radians, two steps are one round), s.go (0..1 how fast), s.act, s.u (0..1 how far the sign has filled), s.since (s since the act began), s.after (s since the last blow landed),
//           s.t (s), s.v (eight numbers of this machine that ease() moves softly), s.dt
const SKIN = { rough: 0.5, metal: 0.25 };
const ENAMEL = '#a5a0b3', PALE = '#d2cedb', STEEL = '#73717f', DARK = '#34333f', BLACK = '#1b1a24';

const HALF = Math.PI / 2;
const { sin, cos, exp, min, max } = Math;
const ease = (s, i, goal, rate) => (s.v[i] += (goal - s.v[i]) * (1 - exp(-rate * s.dt)));

/** Colours and shapes of one surface. m(color) is a material, disc a cylinder lying on its side. */
const tools = kit => {
  const m = color => kit.mat({ color, ...SKIN });
  const disc = (r, h, mat, at) => { const c = kit.cyl(r, r, h, mat, at); c.rotation.x = HALF; return c; };
  const wheel = (r, h, mat, at) => { const c = kit.cyl(r, r, h, mat, at); c.rotation.z = HALF; return c; };
  return { m, disc, wheel, glow: kit.mat({ color: '#ffffff', glow: true }) };
};

// ── Meter: a head on a thin neck, one heavy arm ───────────────────────────
const meter = {
  shadow: 0.55,
  parts: {
    body: { most: 1, build(kit) {
      const { m } = tools(kit);
      return kit.group(kit.box(0.5, 0.46, 0.36, m(ENAMEL), [0, 0.24, 0], { bevel: 0.05 }), kit.box(0.4, 0.1, 0.3, m(DARK), [0, -0.02, 0]), kit.box(0.34, 0.2, 0.03, m(PALE), [0, 0.28, -0.185]), kit.box(0.14, 0.03, 0.03, m(BLACK), [0, 0.32, -0.2]),
        kit.box(0.6, 0.07, 0.42, m(STEEL), [0, 0.47, 0]), kit.cyl(0.05, 0.06, 0.22, m(STEEL), [0, 0.58, 0], 10), kit.ball(0.1, m(DARK), [0.31, 0.38, 0]));
    } },
    head: { most: 1, build(kit) {
      const { m, disc } = tools(kit);
      return kit.group(kit.box(0.56, 0.22, 0.24, m(ENAMEL), [0, 0.12, 0]), disc(0.28, 0.24, m(ENAMEL), [0, 0.25, 0]), disc(0.31, 0.08, m(PALE), [0, 0.25, 0]), kit.box(0.64, 0.05, 0.1, m(PALE), [0, 0.02, 0]), kit.box(0.1, 0.12, 0.08, m(DARK), [0.32, 0.14, 0]));
    } },
    arm: { most: 1, build(kit) {
      const { m, wheel } = tools(kit);
      return kit.group(kit.cyl(0.05, 0.045, 0.52, m(STEEL), [0.05, -0.26, 0], 10), wheel(0.075, 0.13, m(DARK), [0.05, 0, 0]), kit.box(0.24, 0.26, 0.26, m(ENAMEL), [0.05, -0.6, 0], { bevel: 0.05 }), kit.box(0.26, 0.05, 0.28, m(DARK), [0.05, -0.52, 0]), kit.box(0.2, 0.05, 0.2, m(BLACK), [0.05, -0.745, 0]));
    } },
    leg: { most: 2, build(kit) {
      const { m } = tools(kit);
      return kit.group(kit.cyl(0.045, 0.05, 0.58, m(STEEL), [0, -0.3, 0], 10), kit.ball(0.07, m(DARK), [0, -0.3, 0]), kit.box(0.17, 0.1, 0.32, m(DARK), [0, -0.62, -0.04]));
    } },
  },
  lamp: { on: 'head', build(kit) { const { disc, glow } = tools(kit); return kit.group(disc(0.2, 0.3, glow, [0, 0.25, 0])); } },
  pose(put, s) {
    const step = sin(s.walk) * 0.6 * s.go, bob = Math.abs(cos(s.walk)) * 0.05 * s.go, struck = s.after < 0.28, hit = s.act === 'hit';
    const arm = ease(s, 0, struck ? 0.55 : hit ? 1 + 2 * min(1, s.u * 1.6) : s.act === 'stun' ? -0.3 : -step * 0.9 + 0.12, struck ? 34 : 13), lean = ease(s, 1, struck ? -0.42 : hit ? 0.2 * s.u : s.act === 'stun' ? 0.3 : -0.1 * s.go, struck ? 30 : 11);
    const look = s.act ? 0 : sin(s.t * 1.7 + s.seed) * 0.25 * (1 - s.go), hip = 0.7 + bob - (struck ? 0.08 : 0), sl = sin(lean), cl = cos(lean);
    put('leg', -0.14, hip, 0, step, 0, 0); put('leg', 0.14, hip, 0, -step, 0, 0);
    put('body', 0, hip, 0, lean, 0, step * 0.06);
    put('head', 0, hip + 0.64 * cl, 0.64 * sl, lean * 1.3 + (s.act === 'stun' ? sin(s.t * 22) * 0.12 : 0), look, step * 0.1);
    put('arm', 0.3, hip + 0.38 * cl, 0.38 * sl, arm, 0, hit ? 0.12 : 0.06);
  },
};

// ── Till: a cash register on four thin legs ───────────────────────────────
const SHOT = 0.19;                         // seconds between two tokens, as in server/foes/minds.js
const till = {
  shadow: 0.8,
  parts: {
    body: { most: 1, build(kit) {
      const { m, wheel } = tools(kit), g = kit.group(kit.box(1, 0.16, 0.76, m(DARK), [0, 0.04, 0]), kit.box(0.94, 0.24, 0.3, m(ENAMEL), [0, 0.24, 0.2]), kit.box(0.94, 0.06, 0.74, m(STEEL), [0, 0.34, 0]), kit.box(0.8, 0.44, 0.26, m(ENAMEL), [0, 0.56, 0.2], { bevel: 0.05 }), kit.box(0.92, 0.07, 0.36, m(PALE), [0, 0.79, 0.2]));
      const deck = kit.group(kit.box(0.84, 0.1, 0.42, m(PALE), [0, 0, 0]));
      for (let i = 0; i < 5; i++) for (let j = 0; j < 2; j++) deck.add(kit.box(0.1, 0.05, 0.1, m(i === 4 ? BLACK : DARK), [-0.3 + i * 0.15, 0.07, -0.08 + j * 0.17], { bevel: 0 }));
      deck.position.set(0, 0.45, -0.14); deck.rotation.x = -0.42;
      g.add(deck, wheel(0.05, 0.14, m(STEEL), [0.5, 0.5, 0.2]), kit.box(0.05, 0.34, 0.06, m(STEEL), [0.57, 0.64, 0.2]), kit.ball(0.07, m(BLACK), [0.6, 0.82, 0.2]));
      return g;
    } },
    drawer: { most: 1, build(kit) {
      const { m } = tools(kit);
      return kit.group(kit.box(0.86, 0.18, 0.46, m(BLACK), [0, 0, 0.1]), kit.box(0.96, 0.23, 0.06, m(ENAMEL), [0, 0, -0.16]), kit.box(0.34, 0.08, 0.03, m(BLACK), [0, 0.02, -0.195]), kit.box(0.5, 0.03, 0.05, m(PALE), [0, 0.09, -0.2]));
    } },
    leg: { most: 4, build(kit) {
      const { m } = tools(kit);
      return kit.group(kit.tube([[0, 0, 0], [0, 0.13, -0.24]], 0.04, m(STEEL)), kit.tube([[0, 0.13, -0.24], [0, -0.5, -0.4]], 0.032, m(STEEL)), kit.ball(0.06, m(DARK), [0, 0.13, -0.24]), kit.cyl(0.05, 0.08, 0.06, m(DARK), [0, -0.52, -0.4], 8));
    } },
  },
  lamp: { on: 'body', build(kit) { const { glow } = tools(kit); return kit.group(kit.box(0.64, 0.23, 0.34, glow, [0, 0.58, 0.2])); } },
  pose(put, s) {
    const spit = s.act === 'spit', shots = s.act === 'spent' && s.since < SHOT * 3, kick = shots ? exp(-(s.since % SHOT) / 0.07) : 0;
    const crouch = ease(s, 0, spit ? -0.12 * s.u : s.act === 'stun' ? -0.24 : 0, 12), tilt = ease(s, 1, spit ? 0.2 * s.u : shots ? -0.05 : s.act === 'stun' ? 0.22 : 0, 12), out = ease(s, 2, spit ? 0.05 : shots ? -0.12 - 0.3 * kick : s.act === 'stun' ? -0.34 : 0, 40);
    const y = 0.55 + crouch + sin(s.walk * 2) * 0.02 * s.go + (s.go < 0.1 ? sin(s.t * 2 + s.seed) * 0.012 : 0), shake = spit ? sin(s.t * 46) * 0.012 * s.u : 0;
    for (let i = 0; i < 4; i++) {
      const front = i < 2, right = i % 2, a = (right ? -1 : 1) * (front ? 0.85 : 2.3), up = max(0, sin(s.walk + (front === !!right ? 0 : Math.PI))) * s.go;
      put('leg', right ? 0.36 : -0.36, 0.53 + up * 0.14, front ? -0.24 : 0.24, crouch * -1.2 + up * 0.2, a + cos(s.walk + (front === !!right ? 0 : Math.PI)) * 0.25 * s.go * (right ? 1 : -1), 0);
    }
    put('body', shake, y, kick * 0.07, tilt, 0, sin(s.walk) * 0.03 * s.go);
    put('drawer', shake, y + 0.22 - out * sin(tilt), -0.2 + out + kick * 0.07, tilt, 0, 0);
  },
};

// ── Clamp: low and wide, two jaws ─────────────────────────────────────────
const clamp = {
  shadow: 1.05,
  parts: {
    body: { most: 1, build(kit) {
      const { m } = tools(kit), g = kit.group(kit.cyl(0.38, 0.6, 0.28, m(ENAMEL), [0, 0.2, 0.05], 18), kit.cyl(0.62, 0.56, 0.12, m(DARK), [0, 0.02, 0.05], 18), kit.cyl(0.24, 0.3, 0.08, m(STEEL), [0, 0.37, 0.05], 14), kit.box(0.6, 0.26, 0.34, m(STEEL), [0, 0.14, 0.52]), kit.box(0.7, 0.16, 0.24, m(PALE), [0, 0.1, -0.44]));
      for (const x of [-0.2, 0, 0.2]) g.add(kit.box(0.06, 0.2, 0.04, m(BLACK), [x, 0.15, 0.7], { bevel: 0 }));
      return g;
    } },
    jaw: { most: 2, build(kit) {
      const { m } = tools(kit), g = kit.group(kit.cyl(0.18, 0.18, 0.34, m(DARK), [0, 0, 0], 12), kit.box(0.24, 0.3, 0.52, m(PALE), [0.17, 0, -0.24], { bevel: 0.06 }), kit.box(0.24, 0.3, 0.5, m(PALE), [0.3, 0, -0.64], { bevel: 0.06 }), kit.box(0.42, 0.26, 0.24, m(PALE), [0.14, 0, -0.94], { bevel: 0.06 }), kit.box(0.26, 0.08, 0.92, m(ENAMEL), [0.26, 0.16, -0.46]), kit.box(0.26, 0.08, 0.92, m(ENAMEL), [0.26, -0.16, -0.46]));
      for (const z of [-0.36, -0.54, -0.72]) g.add(kit.box(0.16, 0.16, 0.1, m(BLACK), [0.12, 0, z]));
      return g;
    } },
    wheel: { most: 4, build(kit) { const { m, wheel } = tools(kit); return kit.group(wheel(0.2, 0.16, m(BLACK)), wheel(0.1, 0.19, m(PALE)), kit.box(0.2, 0.05, 0.28, m(STEEL), [0, 0, 0])); } },
  },
  lamp: { on: 'body', build(kit) { const { glow } = tools(kit); return kit.group(kit.cyl(0.13, 0.17, 0.2, glow, [0, 0.5, 0.05], 14), kit.ball(0.13, glow, [0, 0.6, 0.05])); } },
  pose(put, s) {
    const lines = s.act === 'charge', runs = lines && s.u > 0.6, done = s.after < 0.3;
    const open = ease(s, 0, done ? -0.42 : runs ? 0.5 : lines ? 0.16 + 0.5 * s.u : s.act === 'spent' ? -0.1 : s.act === 'stun' ? 0.7 : 0.1 + sin(s.t * 2.4 + s.seed) * 0.08, done ? 40 : 12);
    const nose = ease(s, 1, runs ? 0.09 : lines ? -0.1 * s.u : s.act === 'spent' ? -0.06 : 0, 14), shake = lines && !runs ? sin(s.t * 52) * 0.014 * s.u : 0, y = 0.2 + Math.abs(sin(s.walk * 2)) * 0.015 * s.go;
    put('body', shake, y, 0, nose, 0, 0);
    put('jaw', 0.36 + shake, y + 0.2, -0.34, nose, -open, 0); put('jaw', -0.36 + shake, y + 0.2, -0.34, nose, open, Math.PI);
    for (let i = 0; i < 4; i++) put('wheel', i % 2 ? 0.58 : -0.58, 0.2, i < 2 ? -0.3 : 0.42, -s.walk * 1.4, 0, 0);
  },
};

// ── Stamp: a rubber stamp that has learnt to fly ──────────────────────────
const stamp = {
  shadow: 0.8,
  parts: {
    body: { most: 1, build(kit) {
      const { m } = tools(kit);
      return kit.group(kit.cyl(0.62, 0.6, 0.16, m(BLACK), [0, 0.08, 0], 22), kit.cyl(0.6, 0.62, 0.06, m(STEEL), [0, 0.19, 0], 22), kit.lathe([[0.52, 0.32], [0.46, 0.42], [0.2, 0.52], [0.13, 0.66], [0.13, 0.72]], m(ENAMEL)), kit.ball(0.24, m(PALE), [0, 0.9, 0]), kit.cyl(0.17, 0.17, 0.06, m(DARK), [0, 0.72, 0], 14), kit.cyl(0.04, 0.04, 0.2, m(STEEL), [0, 1.18, 0], 8));
    } },
    rotor: { most: 1, build(kit) {
      const { m } = tools(kit), g = kit.group(kit.cyl(0.09, 0.11, 0.1, m(DARK), [0, 0, 0], 10));
      for (let i = 0; i < 3; i++) { const a = i / 3 * Math.PI * 2, b = kit.box(0.86, 0.025, 0.17, m(i ? ENAMEL : PALE), [cos(a) * 0.5, 0, -sin(a) * 0.5]); b.rotation.set(0.22, a, 0, 'YXZ'); g.add(b); }
      return g;
    } },
  },
  lamp: { on: 'body', build(kit) { const { glow } = tools(kit); return kit.group(kit.cyl(0.55, 0.58, 0.1, glow, [0, 0.27, 0], 22)); } },
  pose(put, s) {
    const down = s.act === 'spent' || s.act === 'stun', slam = s.act === 'slam', flat = s.after < 0.14 ? 0.8 : 1, spin = ease(s, 1, down ? 3 : slam ? 40 : 24, down ? 5 : 3);
    const roll = ease(s, 0, s.act === 'stun' ? 0.32 : slam ? sin(s.t * 40) * 0.03 : 0, 9), lean = ease(s, 3, down || slam ? 0 : -0.24 * s.go, 5), bob = down || slam ? 0 : sin(s.t * 2.6 + s.seed) * 0.08;
    s.v[2] = (s.v[2] + spin * s.dt) % (Math.PI * 2);
    put('body', 0, bob, 0, lean, 0, roll, flat);
    put('rotor', -1.27 * sin(roll) * flat, bob + 1.27 * flat, 1.27 * sin(lean), lean, s.v[2], roll);
  },
};

// ── Turnstile: a gate that has got up ─────────────────────────────────────
const turnstile = {
  shadow: 1.25,
  parts: {
    body: { most: 1, build(kit) {
      const { m } = tools(kit), g = kit.group(kit.box(1.62, 0.2, 0.9, m(DARK), [0, 0.18, 0.1], { bevel: 0.05 }), kit.box(1.66, 0.3, 0.62, m(ENAMEL), [0, 1.86, 0.08], { bevel: 0.06 }), kit.box(1.72, 0.06, 0.68, m(PALE), [0, 1.7, 0.08]), kit.box(0.34, 1.4, 0.1, m(STEEL), [0, 0.98, 0.42]));
      for (const x of [-0.7, 0.7]) g.add(kit.box(0.24, 1.46, 0.62, m(ENAMEL), [x, 0.98, 0.1], { bevel: 0.05 }), kit.box(0.26, 0.1, 0.64, m(DARK), [x, 1.1, 0.1]), kit.box(0.14, 0.3, 0.03, m(PALE), [x, 1.4, -0.22]), kit.box(0.42, 0.16, 0.5, m(BLACK), [x * 0.92, 0.08, 0.1]));
      return g;
    } },
    rotor: { most: 1, build(kit) {
      const { m } = tools(kit), g = kit.group(kit.cyl(0.08, 0.08, 1.4, m(STEEL), [0, 0, 0], 10));
      for (let row = 0; row < 4; row++) for (let i = 0; i < 3; i++) { const a = i / 3 * Math.PI * 2, bar = kit.cyl(0.045, 0.045, 0.62, m(PALE), [sin(a) * 0.33, -0.54 + row * 0.36, cos(a) * 0.33], 8); bar.rotation.set(HALF, a, 0, 'YXZ'); g.add(bar); }
      return g;
    } },
  },
  lamp: { on: 'body', build(kit) { const { glow } = tools(kit); return kit.group(kit.box(0.7, 0.13, 0.66, glow, [0, 2.06, 0.08]), kit.box(0.2, 1.2, 0.08, glow, [0, 0.98, 0.47])); } },
  pose(put, s) {
    const winds = s.act === 'sweep', swings = s.after < 0.5, limp = s.act === 'spent' || s.act === 'stun', roll = sin(s.walk * 0.7) * 0.07 * s.go, lift = Math.abs(sin(s.walk * 0.7)) * 0.04 * s.go;
    const lean = ease(s, 0, winds ? 0.1 * s.u : swings ? -0.16 : limp ? 0.1 : 0, 12);
    s.v[1] = swings ? s.v[1] + 26 * s.dt * (1 - s.after) : winds ? s.v[1] - 3.2 * s.u * s.dt : s.v[1] + (limp ? 0.5 : 1.1 * (0.3 + s.go)) * s.dt;
    put('body', 0, lift, 0, lean, 0, roll);
    put('rotor', -0.96 * sin(roll), lift + 0.98, -0.1 + 0.98 * sin(lean) - 0.1, lean, s.v[1], roll);
  },
};

export const MODELS = { meter, till, clamp, stamp, turnstile };
