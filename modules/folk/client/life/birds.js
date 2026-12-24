// Pigeons: they stroll and peck by the clock, step aside for whoever walks, go up all together when somebody runs, and come for grain. Owner: W19.4.
import { PROP } from '../../shared/ids.js';
import { GRAIN_MS } from '../../shared/defs/life.js';

const MOST = 72, SEEN = 85;                   // birds in the picture, and metres from which a flock is drawn
const COUNT = [0.25, 0.6, 1, 1], CALM = 0.5;  // how many of them by quality, and with less movement
const RUN = 6.2, SCARE = 7.5, TOO_NEAR = 2.6; // m/s that frighten, within how many metres, and how close a runner may come even to birds that eat
const ASIDE = 1.15;                           // metres a bird keeps from somebody who walks
const SLOT = 3200, STEP_MS = 1300;            // every so often a bird goes to its next spot, and how long it is on its way
const QUIET = 5.5;                            // seconds without a runner until they come down
const SMELL = 30, HOP = 6;                    // metres from which they see grain, and from which they fly there instead of walking
const COATS = ['#ffffff', '#f2eef6', '#d9d2de', '#8f8794', '#ffffff', '#c9a48c'];
const TAU = Math.PI * 2;

// aPose: x phase of the wings, y how open they are (0 folded), z how far the head is down.   Parts: 0 body, 1 head, 2 and 3 wings, 4 legs, 5 tail
const MOVE = /* glsl */`
  float open = aPose.y;
  if (part > 0.5 && part < 1.5) {
    float nod = aPose.z * 1.5;
    transformed.yz = turned(transformed.yz - vec2(0.13, -0.05), -nod) + vec2(0.13 - aPose.z * 0.035, -0.05 - aPose.z * 0.02);
    objectNormal.yz = turned(objectNormal.yz, -nod);
  } else if (part > 1.5 && part < 3.5) {
    float side = part < 2.5 ? 1.0 : -1.0, out1 = max(0.0, transformed.x * side - 0.045);
    float beat = sin(aPose.x) * 0.95 + 0.12, tip = sin(aPose.x - 0.9) * 0.5;
    // folded: the whole wing lies along the back; open: it beats, the tip a little later
    vec3 shut = vec3(side * (0.058 + out1 * 0.05), 0.135 - out1 * 0.12, transformed.z * 0.62 + 0.03 + out1 * 0.42);
    vec3 wide = vec3(side * (0.045 + out1 * cos(beat)), 0.145 + out1 * (sin(beat) + tip * out1 * 2.2), transformed.z + out1 * 0.12);
    transformed = mix(shut, wide, open);
    objectNormal = normalize(mix(vec3(side, 0.4, 0.0), vec3(-side * sin(beat), cos(beat), 0.0), open));
  } else if (part > 3.5 && part < 4.5) {
    transformed.y = mix(transformed.y, 0.075, open);
    transformed.z += open * 0.07 + (1.0 - open) * sin(aPose.x + (transformed.x > 0.0 ? 0.0 : 3.1416)) * 0.03 * step(transformed.y, 0.03);
  } else if (part > 4.5) transformed.x *= 1.0 + open * 1.1;`;

function shape(THREE) {
  const grey = '#8b8a9b', dark = '#4b4a5c', neck = '#4d7a74', wing = '#a3a1b1', bar = '#3d3b4c', leg = '#d8705a';
  const blade = (side, part) => {
    // three stripes of a wing: near the body, the dark bar, the tip
    const strips = [[0.045, 0.13, wing, 0.15, 0.14], [0.13, 0.17, bar, 0.14, 0.12], [0.17, 0.33, wing, 0.12, 0.035]];
    return strips.map(([x0, x1, color, d0, d1]) => {
      const g = new THREE.BufferGeometry(), a = side * x0, b = side * x1, y = 0.145, quad = [[a, y, -d0 / 2], [a, y, d0 / 2], [b, y, d1 / 2], [a, y, -d0 / 2], [b, y, d1 / 2], [b, y, -d1 / 2]];
      const both = [...quad, ...[...quad].reverse()];
      g.setAttribute('position', new THREE.Float32BufferAttribute(both.flat(), 3));
      g.setAttribute('normal', new THREE.Float32BufferAttribute(both.flatMap(() => [0, 1, 0]), 3));
      return { g, color, part };
    });
  };
  return [
    { g: new THREE.SphereGeometry(0.075, 9, 7), at: [0, 0.12, 0.01], rot: [0.18, 0, 0], size: [0.82, 0.86, 1.55], color: grey },
    { g: new THREE.SphereGeometry(0.05, 7, 5), at: [0, 0.105, -0.05], size: [0.95, 1.05, 1.1], color: dark },
    { g: new THREE.CylinderGeometry(0.026, 0.045, 0.085, 7), at: [0, 0.165, -0.082], rot: [-0.35, 0, 0], color: neck, part: 1, bare: true },
    { g: new THREE.SphereGeometry(0.032, 8, 6), at: [0, 0.215, -0.102], size: [0.9, 0.95, 1.1], color: dark, part: 1 },
    { g: new THREE.ConeGeometry(0.009, 0.034, 5), at: [0, 0.209, -0.147], rot: [-Math.PI / 2 - 0.15, 0, 0], color: '#e9dfc8', part: 1, bare: true },
    ...[-1, 1].map(s => ({ g: new THREE.SphereGeometry(0.0075, 5, 4), at: [s * 0.027, 0.221, -0.113], color: '#ff9a3c', part: 1, bare: true })),
    ...blade(1, 2), ...blade(-1, 3),
    ...[-1, 1].map(s => ({ g: new THREE.CylinderGeometry(0.006, 0.006, 0.07, 4), at: [s * 0.026, 0.036, 0], color: leg, part: 4, bare: true })),
    ...[-1, 1].map(s => ({ g: new THREE.BoxGeometry(0.026, 0.006, 0.045), at: [s * 0.026, 0.003, -0.01], color: leg, part: 4, bare: true })),
    { g: new THREE.BoxGeometry(0.062, 0.012, 0.13), at: [0, 0.112, 0.16], rot: [0.16, 0, 0], color: dark, part: 5 },
  ];
}

export function createBirds({ folk, app, herd, homes, ground, chance, smooth, every, walkers, far, level, now }) {
  const birds = herd({ name: 'pigeons', most: MOST, parts: shape, move: MOVE, rough: 0.7 });
  let flocks = [];

  const flocksHere = homes(PROP.pigeons, (prop, old) => ({
    id: prop.id, x: prop.x, y: prop.y, z: prop.z, size: prop.scale || 1, count: prop.data.count, reach: prop.data.reach,
    cx: old?.cx ?? prop.x, cz: old?.cz ?? prop.z, up: old?.up ?? 0, fear: old?.fear ?? 0, away: old?.away ?? 0, birds: old?.birds.slice(0, prop.data.count) ?? [], spots: new Map(),
  }));
  const boxes = homes(PROP.grain, (prop, old) => {
    const s = Math.sin(prop.yaw), c = Math.cos(prop.yaw), at = prop.data.thrown ?? 0, fresh = old && at > old.at;
    if (fresh) scatter(prop, s, c);
    return { x: prop.x + s * 1.9, y: prop.y, z: prop.z + c * 1.9, at };
  });

  /** A handful leaves the scoop. */
  function scatter(prop, s, c) {
    if (far(prop.x, prop.y, prop.z) > 40) return;
    for (let i = 0; i < 3; i++) app.fx.burst('dust', [prop.x + s * (0.9 + i * 0.6), prop.y + 0.1, prop.z + c * (0.9 + i * 0.6)], { color: '#e8c27a', scale: 0.5 });
    app.audio.play('folk:grain', { at: [prop.x, prop.y + 0.9, prop.z] });
  }

  app.audio.define('folk:grain', { bus: 'sfx', volume: 0.5, seconds: 0.7, near: 3, far: 22, make: rustle(26, 0.55, 5200, 0.5) });
  app.audio.define('folk:wings', { bus: 'sfx', volume: 0.75, seconds: 1.8, near: 6, far: 50, variants: 2, caption: 'Wings', make: rustle(34, 1.7, 1500, 0.9) });
  app.audio.define('folk:coo', { bus: 'sfx', volume: 0.32, seconds: 1.1, near: 3, far: 20, jitter: 0.08, make: coo });

  // ── where a bird would be ───────────────────────────────────────────────
  /** The spot of a bird in one slot of the clock, relative to the middle of the flock: the same in every browser. */
  function spot(flock, i, slot, eats, out) {
    const a = chance(flock.id, i, slot | 0) * TAU, r = (eats ? 1.5 : flock.reach) * Math.sqrt(chance(i, flock.id, slot | 0));
    out.x = Math.sin(a) * r; out.z = Math.cos(a) * r;
    return out;
  }
  /** Ground under a bird, asked once per half metre and remembered. */
  function floor(flock, x, z) {
    const key = Math.round(x * 2) * 4096 + Math.round(z * 2);
    let h = flock.spots.get(key);
    if (h === undefined) {
      if (flock.spots.size > 900) flock.spots.clear();
      h = ground(Math.round(x * 2) / 2, flock.y, Math.round(z * 2) / 2);
      if (h !== h) h = null;
      flock.spots.set(key, h);
    }
    return h;
  }

  const a = { x: 0, z: 0 }, b = { x: 0, z: 0 };
  const look = every(120, () => {
    flocks = []; boxes();
    const t = now();
    for (const { own: f } of flocksHere().values()) {
      const d = far(f.x, f.y, f.z);
      if (d > SEEN) { f.birds.length = 0; f.up = 0; continue; }
      flocks.push(f);
      let food = null, best = SMELL;
      for (const { own: g } of boxes().values()) { const m = Math.hypot(g.x - f.x, g.z - f.z); if (t - g.at < GRAIN_MS && Math.abs(g.y - f.y) < 3 && m < best) { best = m; food = g; } }
      f.eats = Boolean(food);
      f.gx = food ? food.x : f.x; f.gz = food ? food.z : f.z;
      const afraid = food ? TOO_NEAR : SCARE;
      let runner = null;
      for (const w of walkers) if (w.speed > RUN && Math.abs(w.y - f.y) < 4 && Math.hypot(w.x - f.cx, w.z - f.cz) < afraid + (food ? 1 : f.reach * 0.6)) runner = w;
      if (runner) {
        if (f.fear <= 0) { f.sx = runner.x; f.sz = runner.z; app.audio.play('folk:wings', { at: [f.cx, f.y + 1.5, f.cz] }); }
        f.fear = QUIET;
      } else f.fear -= 0.12;
      if (f.fear <= 0 && d < 16 && Math.random() < 0.012) app.audio.play('folk:coo', { at: [f.cx, f.y + 0.2, f.cz] });
    }
  });

  function fly(f, n, dt, t) {
    // The middle of the flock wanders to the food and back; over a long way they fly it, low.
    const dx = f.gx - f.cx, dz = f.gz - f.cz, gap = Math.hypot(dx, dz), hop = gap > HOP ? 0.3 : 0, want = f.fear > 0 ? 1 : hop;
    if (gap > 0.02 && (hop === 0 || f.up > 0.12)) { const go = Math.min(gap, (f.up > 0.1 ? 7 : 1.1) * dt); f.cx += dx / gap * go; f.cz += dz / gap * go; }
    f.up += Math.max(-dt * 0.34, Math.min(dt * 0.95, want - f.up));
    const scale = 1.25 * f.size, turnTime = t / 1000;
    for (let i = 0; i < n; i++) {
      const late = chance(i, f.id) * 0.32, lift = smooth((f.up - late * (1 - f.up)) / Math.max(0.05, 1 - late * (1 - f.up)));
      const beat = t / SLOT + chance(f.id, i, 7), slot = Math.floor(beat), into = (beat - slot) * SLOT;
      spot(f, i, slot - 1, f.eats, a); spot(f, i, slot, f.eats, b);
      const k = smooth(into / STEP_MS), walking = into < STEP_MS && lift < 0.05;
      let x = f.cx + a.x + (b.x - a.x) * k, z = f.cz + a.z + (b.z - a.z) * k;
      for (const w of walkers) {
        const ax = x - w.x, az = z - w.z, d = Math.hypot(ax, az);
        if (d < ASIDE && Math.abs(w.y - f.y) < 2) { const push = (ASIDE - d) / (d || 1); x += ax * push + (d ? 0 : 0.5); z += az * push; }
      }
      const h = floor(f, x, z);
      let bird = f.birds[i];
      if (!bird) bird = f.birds[i] = { x, y: h ?? f.y, z, yaw: chance(i) * TAU, phase: i, here: 0, peck: 0 };
      // up there: a loose ring that leans away from whoever frightened them
      const round = turnTime * (0.62 + chance(i, 3) * 0.12) + chance(f.id, i, 5) * 1.9, wide = 6 + chance(i, 11) * 3.5, high = (f.fear > 0 || f.up > 0.35 ? 7.5 : 4) + chance(i, 13) * 4;
      const tx = x + (f.cx + Math.cos(round) * wide - x) * lift, tz = z + (f.cz + Math.sin(round) * wide - z) * lift, ty = (h ?? f.y) + high * lift + Math.sin(turnTime * 1.7 + i) * 0.25 * lift;
      const px = bird.x, py = bird.y, pz = bird.z, ease = 1 - Math.exp(-dt * (lift > 0.02 ? 5 : 11));
      bird.x += (tx - bird.x) * ease; bird.y += (ty - bird.y) * ease; bird.z += (tz - bird.z) * ease;
      const vx = (bird.x - px) / dt, vz = (bird.z - pz) / dt, climb = (bird.y - py) / dt, v = Math.hypot(vx, vz);
      if (v > 0.12) { let turn = Math.atan2(-vx, -vz) - bird.yaw; turn -= Math.round(turn / TAU) * TAU; bird.yaw += turn * (1 - Math.exp(-dt * 9)); }
      const flying = lift > 0.02 || bird.y - (h ?? f.y) > 0.12, glide = flying && climb < 0.4 && Math.sin(turnTime * 0.9 + i * 2.1) > 0.35;
      bird.phase = (bird.phase + dt * (flying ? (glide ? 0 : 34 + (climb > 1 ? 10 : 0)) : Math.min(16, v * 26))) % (TAU * 50);
      if (glide) { const rest = Math.asin(0.12), p = bird.phase % TAU; bird.phase += (rest - p) * Math.min(1, dt * 8); }
      const pecks = !walking && !flying ? Math.max(0, Math.sin(t / (f.eats ? 95 : 170) + i * 1.7)) * (f.eats || chance(i, slot | 0, 2) > 0.45 ? 1 : 0) : 0;
      bird.peck += (pecks - bird.peck) * Math.min(1, dt * 18);
      bird.open = (bird.open ?? 0) + ((flying ? 1 : 0) - (bird.open ?? 0)) * Math.min(1, dt * 12);
      bird.here = Math.min(1, bird.here + dt * 1.5);
      birds.put(bird.x, bird.y, bird.z, bird.yaw, scale * (0.93 + chance(i, 17) * 0.14), bird.phase, bird.open, bird.peck, h === null && !flying ? 0 : bird.here, COATS[Math.floor(chance(f.id, i, 19) * COATS.length)]);
    }
    f.birds.length = Math.min(f.birds.length, n);
  }

  app.props.model(PROP.pigeons, { build: kit => crumbs(kit) });
  app.props.model(PROP.grain, { build: kit => box(kit), data() {} });

  return {
    update(dt) {
      look(dt);
      birds.begin();
      if (flocks.length && dt > 0) {
        const share = COUNT[level()] * (folk.calm() ? CALM : 1), t = now();
        let left = MOST;
        for (const f of flocks) { const n = Math.min(left, Math.max(level() || !folk.calm() ? 2 : 0, Math.round(f.count * share))); left -= n; fly(f, n, dt, t); }
      }
      birds.end();
    },
    leave() { flocks = []; },
    count: () => ({ pigeons: birds.count }),
    where: () => ({ pigeons: flocks.map(f => ({ id: f.id, up: f.up, eats: f.eats, fear: Math.max(0, f.fear), birds: f.birds.map(b => [b.x, b.y, b.z]) })) }),
  };
}

/** What a builder sees and takes hold of: a tin plate with crumbs. */
function crumbs(kit) {
  const { THREE } = kit, tin = kit.mat({ color: '#8d8794', rough: 0.45, metal: 0.6 }), bread = kit.mat({ color: '#e2bd7c', rough: 0.95 }), bits = [];
  for (let i = 0; i < 9; i++) bits.push(kit.box(0.03, 0.02, 0.03, bread, [Math.sin(i * 2.4) * (0.04 + i * 0.014), 0.04, Math.cos(i * 2.4) * (0.04 + i * 0.014)], { bevel: 0 }));
  return kit.group(kit.lathe([[0, 0.01], [0.17, 0.01], [0.22, 0.045], [0.21, 0.05], [0.165, 0.022], [0, 0.022]].map(p => new THREE.Vector2(...p).toArray()), tin), ...bits);
}
/** The grain box: enamel on a post, a brass scoop, a window that shows how much is left. The front looks along +Z. */
function box(kit) {
  const teal = kit.mat({ color: '#1f7a72', rough: 0.35 }), cream = kit.mat({ color: '#f0e4c8', rough: 0.5 }), brass = kit.mat({ color: '#d2a24c', rough: 0.3, metal: 0.8 }), iron = kit.mat({ color: '#2a2536', rough: 0.5, metal: 0.4 }), grain = kit.mat({ color: '#e2b45c', rough: 0.95 });
  const lid = kit.box(0.6, 0.04, 0.42, cream, [0, 0.9, 0.01]), sign = kit.sign('GRAIN', { color: '#f5ecdd', size: 0.1 });
  lid.rotation.x = 0.16;
  sign.position.set(0, 0.52, 0.182);
  return kit.group(kit.cyl(0.2, 0.23, 0.05, iron, [0, 0.025, 0]), kit.cyl(0.05, 0.06, 0.42, iron, [0, 0.24, 0]), kit.box(0.54, 0.42, 0.34, teal, [0, 0.65, 0]), kit.box(0.4, 0.15, 0.02, brass, [0, 0.72, 0.17]), kit.box(0.35, 0.1, 0.02, grain, [0, 0.715, 0.178]),
    lid, sign, kit.cyl(0.012, 0.012, 0.2, brass, [0.31, 0.7, 0.05]), kit.ball(0.05, brass, [0.31, 0.6, 0.06]));
}

/** Many small brushes of noise: wings, or grain on stone. */
function rustle(count, seconds, tone, thick) {
  return (ctx, out, at) => {
    const n = Math.floor(ctx.sampleRate * 0.06), noise = ctx.createBuffer(1, n, ctx.sampleRate), d = noise.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.sin(Math.PI * i / n) ** 2;
    for (let i = 0; i < count; i++) {
      const k = i / count, s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
      s.buffer = noise; s.playbackRate.value = 0.7 + Math.random() * 0.6;
      f.type = 'bandpass'; f.frequency.value = tone * (0.7 + Math.random() * 0.6); f.Q.value = 0.8;
      g.gain.value = thick * (1 - k) ** 1.4 * (0.5 + Math.random() * 0.5);
      s.connect(f).connect(g).connect(out);
      s.start(at + k * seconds * 0.92 + Math.random() * 0.02);
    }
  };
}
function coo(ctx, out, at) {
  for (const [t, f, d] of [[0, 410, 0.16], [0.2, 470, 0.38], [0.64, 400, 0.3]]) {
    const o = ctx.createOscillator(), g = ctx.createGain(), w = ctx.createOscillator(), wg = ctx.createGain();
    o.type = 'sine'; w.frequency.value = 27; wg.gain.value = 22;
    o.frequency.setValueAtTime(f * 0.92, at + t); o.frequency.linearRampToValueAtTime(f, at + t + d * 0.4); o.frequency.linearRampToValueAtTime(f * 0.86, at + t + d);
    g.gain.setValueAtTime(0.0001, at + t); g.gain.linearRampToValueAtTime(0.5, at + t + d * 0.3); g.gain.linearRampToValueAtTime(0.0001, at + t + d);
    w.connect(wg).connect(o.frequency); o.connect(g).connect(out);
    for (const n of [o, w]) { n.start(at + t); n.stop(at + t + d + 0.02); }
  }
}
