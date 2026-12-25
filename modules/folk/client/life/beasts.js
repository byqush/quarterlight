// Cats and moths. A cat has a cushion and a few places it likes; it runs from hurry and stays for whoever comes slowly. Moths live on light. Owner: W19.4.
import { PROP } from '../../shared/ids.js';
import { COATS } from '../../shared/defs/life.js';

const TAU = Math.PI * 2;
const CATS = 16, SEEN = 60;                   // cats in the picture, and metres from which one is drawn
const SLOT = 26000, LIKES = 5;                // ms until a cat changes its mind, and how many places it knows besides the cushion
const STROLL = 0.75, FLIGHT = 6.4;            // m/s
export const HASTY = 3.2, SHY = 5.5, SPRINT = 6.8, SHOCK = 9;      // m/s that make a cat go, within how many metres; and the same for somebody who runs
/** How one comes slowly on this device: a phone has no button to crouch, but its stick knows more than all or nothing. */
export const slowly = device => `Cats run from hurry. ${device === 'touch' ? 'Push the stick only a little.' : 'Hold [[crouch]] and come slowly.'}`;
const TRUST = 3.6, STROKE = 2.2;              // metres within which it waits for a quiet person, and from which it can be stroked
const HIDE = 7, PURR_MS = 5200;               // seconds it stays away, and how long one stroke is enjoyed

// aPose: x phase of the steps, y how much it sits, z how high the tail is.   Parts: 0 body, 1 head, 2 tail, 3 to 6 legs (front left, front right, back left, back right)
const MOVE = /* glsl */`
  float sits = aPose.y, glad = aPose.z, lean = sits * 0.78;
  if (part < 1.5) {
    if (part > 0.5) {
      // the head keeps looking ahead while the back tilts
      float look = -lean - glad * 0.12;
      transformed.yz = turned(transformed.yz - vec2(0.345, -0.235), look) + vec2(0.345, -0.235);
      objectNormal.yz = turned(objectNormal.yz, look);
      transformed.x += sin(uTime * 0.9 + instanceMatrix[3][0]) * 0.006;
    }
    transformed.yz = turned(transformed.yz - vec2(0.25, 0.15), lean) + vec2(0.25 - sits * 0.125, 0.15);
    objectNormal.yz = turned(objectNormal.yz, lean);
    transformed.y += sin(uTime * 2.1) * 0.003 + abs(sin(aPose.x)) * 0.008 * (1.0 - sits);
  } else if (part < 2.5) {
    float t = transformed.z, up1 = mix(mix(0.35, -0.62, sits), 1.35, glad), bend = up1 + t * mix(1.6, -0.6, glad) * (1.0 - sits);
    float sway = sin(uTime * 1.6 + t * 5.0 + instanceMatrix[3][2]) * 0.16 * t + sits * (1.0 - glad) * t * t * 1.6;
    vec3 root = vec3(0.0, 0.29 - sits * 0.14, 0.2 + sits * 0.02);
    transformed = root + vec3(transformed.x + sway, transformed.y * cos(bend) + t * sin(bend), t * cos(bend) - transformed.y * sin(bend));
    transformed.y = max(transformed.y, 0.018);
  } else {
    float back = step(4.5, part), other = mod(part, 2.0) * 3.1416 + back * 1.4;
    float swing = sin(aPose.x + other) * 0.55 * (1.0 - sits), pivot = 0.22, z0 = mix(-0.14, 0.15, back);
    transformed.yz = turned(transformed.yz - vec2(pivot, z0), swing) + vec2(pivot, z0);
    if (back > 0.5) { transformed.y *= 1.0 - sits * 0.6; transformed.z += -0.05 * sits; transformed.x *= 1.0 + sits * 0.35; }
    else { transformed.y *= 1.0 + sits * 0.35; transformed.z += 0.075 * sits; }
  }`;

function cat(THREE) {
  const fur = '#ffffff', dim = '#cfc8d2', eye = '#ffd45c', nose = '#d97f86';
  const tail = [];
  for (let i = 0; i < 7; i++) tail.push({ g: new THREE.CylinderGeometry(0.021 - i * 0.0012, 0.0222 - i * 0.0012, 0.05, 6), at: [0, 0, 0.022 + i * 0.045], rot: [Math.PI / 2, 0, 0], color: i > 4 ? dim : fur, part: 2 });
  const legs = [[-1, -0.14, 3], [1, -0.14, 4], [-1, 0.15, 5], [1, 0.15, 6]].flatMap(([s, z, part]) => [
    { g: new THREE.CylinderGeometry(0.03, 0.021, 0.2, 6), at: [s * 0.052, 0.12, z], color: fur, part },
    { g: new THREE.SphereGeometry(0.026, 6, 5), at: [s * 0.052, 0.018, z - 0.012], size: [1, 0.68, 1.35], color: dim, part },
  ]);
  return [
    { g: new THREE.CapsuleGeometry(0.078, 0.25, 4, 9), at: [0, 0.255, 0.0], rot: [Math.PI / 2, 0, 0], size: [0.92, 1, 1.05], color: fur },
    { g: new THREE.SphereGeometry(0.086, 8, 6), at: [0, 0.243, 0.135], size: [0.95, 0.98, 0.95], color: fur },
    { g: new THREE.CylinderGeometry(0.047, 0.062, 0.1, 7), at: [0, 0.305, -0.17], rot: [-0.8, 0, 0], color: fur },
    { g: new THREE.SphereGeometry(0.069, 10, 8), at: [0, 0.36, -0.235], size: [1.06, 0.92, 0.95], color: fur, part: 1 },
    { g: new THREE.SphereGeometry(0.031, 7, 5), at: [0, 0.342, -0.29], size: [1.15, 0.8, 0.8], color: dim, part: 1 },
    { g: new THREE.SphereGeometry(0.0085, 5, 4), at: [0, 0.354, -0.314], color: nose, part: 1, bare: true },
    ...[-1, 1].flatMap(s => [
      { g: new THREE.ConeGeometry(0.029, 0.062, 4), at: [s * 0.041, 0.432, -0.222], rot: [0.05, Math.PI / 4, -s * 0.22], size: [1, 1, 0.62], color: fur, part: 1 },
      { g: new THREE.SphereGeometry(0.0125, 6, 5), at: [s * 0.027, 0.373, -0.294], size: [1, 1.1, 0.6], color: eye, part: 1, bare: true },
      { g: new THREE.SphereGeometry(0.0062, 5, 4), at: [s * 0.0275, 0.373, -0.301], size: [0.7, 1.4, 0.5], color: '#120d1c', part: 1, bare: true },
    ]),
    ...tail, ...legs,
  ];
}

// ── moths ─────────────────────────────────────────────────────────────────
const SWARMS = 14, IN_SWARM = 5, MOTHS = 110, LAMPS = 26;     // lamps with moths, moths at a lamp of the city, moths at most, metres from the camera
const EACH = [0, 0.6, 1, 1];
// aPose: x a number of its own, y how far it strays, z height of the lamp over its feet. Everything they do is written here; the processor does nothing.
const FLUTTER = /* glsl */`
  float own = aPose.x, t1 = uTime * (0.8 + fract(own * 7.13) * 0.9) + own * 40.0;
  float flap = sin(uTime * (31.0 + fract(own * 3.7) * 12.0) + own * 9.0) * 1.05;
  if (part > 0.5) { float side = part < 1.5 ? 1.0 : -1.0; transformed.xy = turned(transformed.xy, side * flap); objectNormal = vec3(-side * sin(flap), cos(flap), 0.0); }
  float ring = aPose.y * (0.45 + 0.55 * sin(t1 * 0.61 + own * 5.0));
  vec3 way = vec3(sin(t1 * 1.9) * ring, sin(t1 * 2.7 + own * 3.0) * aPose.y * 0.42 + sin(t1 * 7.0) * 0.05, cos(t1 * 1.6 + sin(t1 * 0.9)) * ring);
  float face = t1 * 1.9 + 1.57 * sin(t1 * 3.1);
  transformed.xz = turned(transformed.xz, face); objectNormal.xz = turned(objectNormal.xz, face);
  transformed += way;`;
function moth(THREE) {
  const wing = (s, part) => {
    const g = new THREE.BufferGeometry(), p = [[0, 0, -0.018], [s * 0.058, 0, -0.032], [s * 0.048, 0, 0.012], [0, 0, -0.018], [s * 0.048, 0, 0.012], [0, 0, 0.02], [0, 0, 0.004], [s * 0.04, 0, 0.016], [s * 0.024, 0, 0.042]], both = [...p, ...[...p].reverse()];
    g.setAttribute('position', new THREE.Float32BufferAttribute(both.flat(), 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(both.flatMap(() => [0, 1, 0]), 3));
    return { g, color: '#ffffff', part };
  };
  return [{ g: new THREE.CylinderGeometry(0.006, 0.004, 0.05, 5), rot: [Math.PI / 2, 0, 0], color: '#8a7a6c' }, wing(1, 1), wing(-1, 2)];
}

export function createBeasts({ folk, app, herd, homes, lane, chance, every, walkers, far, level, now }) {
  const cats = herd({ name: 'cats', most: CATS, parts: cat, move: MOVE, rough: 0.9 }), moths = herd({ name: 'moths', most: MOTHS, parts: moth, move: FLUTTER, rough: 0.95, glow: true, glowPower: 0.16 });
  let near = [], strokeable = null, lamps = [];

  // ── a cat ───────────────────────────────────────────────────────────────
  const catsHere = homes(PROP.cat, (prop, old) => ({
    id: prop.id, x: prop.x, y: prop.y, z: prop.z, yaw: prop.yaw, size: prop.scale || 1, coat: COATS[prop.data.coat] ?? COATS.ginger, reach: prop.data.reach,
    lanes: null, ray: 0, s: 0, goal: 0, end: 0, v: 0, phase: old?.phase ?? 0, sits: old?.sits ?? 1, glad: 0, face: old?.face ?? prop.yaw + Math.PI, hide: 0, joy: 0, here: old?.here ?? 0, px: prop.x, py: prop.y, pz: prop.z,
  }));
  /** The places a cat likes: whatever lies in a straight free line from its cushion. Every way of a cat is one of these lines, so it never walks through a wall. */
  function explore(c) {
    c.lanes = [];
    for (let i = 0; i < 14 && c.lanes.length < LIKES; i++) {
      const a = chance(c.id, i) * TAU, far1 = c.reach * (0.45 + 0.55 * chance(i, c.id));
      for (const len of [far1, far1 * 0.5]) {
        const x = c.x + Math.sin(a) * len, z = c.z + Math.cos(a) * len, h = lane(c.x, c.y, c.z, x, z);
        if (h) { c.lanes.push({ dx: Math.sin(a), dz: Math.cos(a), len, h }); break; }
      }
    }
  }
  /** Fills the place of a cat from the line it is on and how far along it is. */
  function place(c) {
    const l = c.lanes[c.ray];
    c.px = c.x + (l ? l.dx * c.s : 0); c.pz = c.z + (l ? l.dz * c.s : 0);
    if (!l || c.s < 0.02) { c.py = c.y + 0.1 * c.size; return; }
    const at = c.s / l.len * (l.h.length - 1), i = Math.min(l.h.length - 2, Math.floor(at)), h = l.h[i] + (l.h[i + 1] - l.h[i]) * (at - i);
    c.py = h + (c.s < 0.4 ? 0.1 * c.size * (1 - c.s / 0.4) : 0);
  }
  /** Which of its places lies farthest from somebody. */
  function refuge(c, w) {
    let best = [c.ray, 0], most = Math.hypot(w.x - c.x, w.z - c.z);
    c.lanes.forEach((l, i) => { const d = Math.hypot(w.x - c.x - l.dx * l.len, w.z - c.z - l.dz * l.len) - (i !== c.ray && c.s > 0.5 ? 2 : 0); if (d > most) { most = d; best = [i, l.len]; } });
    return best;
  }

  const think = every(140, () => {
    near = [];
    strokeable = null;
    let nearest = STROKE + 0.4;
    for (const { own: c } of catsHere().values()) {
      if (far(c.x, c.y, c.z) > SEEN) { c.here = 0; continue; }
      near.push(c);
      if (!c.lanes) explore(c);
      let scare = null, calm = null, close = TRUST;
      for (const w of walkers) {
        if (Math.abs(w.y - c.py) > 2.5) continue;
        const d = Math.hypot(w.x - c.px, w.z - c.pz);
        if ((w.speed > HASTY && d < SHY) || (w.speed > SPRINT && d < SHOCK)) scare = w;
        else if (d < close) { close = d; calm = w; }
      }
      c.friend = scare ? null : calm;
      if (scare && c.lanes.length) {
        if (c.hide <= 0) {
          app.audio.play('folk:scamper', { at: [c.px, c.py, c.pz] });
          // Said again until it has been read: the shell keeps count, and drops a sentence for which there was no room.
          if (scare.me) app.tryUse('shell')?.hint?.('folk.cat', slowly(app.input.device), { once: true });
        }
        c.hide = HIDE; c.joy = 0;
        [c.goal, c.end] = refuge(c, scare);
      } else if (c.hide > 0) c.hide -= 0.14;
      else if (!calm && c.lanes.length) {
        // By the clock: every other time at home, otherwise at one of its places.
        const slot = Math.floor(now() / SLOT + chance(c.id));
        if (slot % 2 === 0) { c.goal = c.ray; c.end = 0; } else { c.goal = Math.floor(chance(c.id, slot | 0) * c.lanes.length); c.end = c.lanes[c.goal].len; }
      }
      const me = walkers.find(w => w.me);
      if (me && c.hide <= 0 && me.speed < HASTY && Math.abs(me.y - c.py) < 1.6) { const d = Math.hypot(me.x - c.px, me.z - c.pz); if (d < nearest) { nearest = d; strokeable = c; } }
    }
  });

  function live(c, dt) {
    const held = c.hide <= 0 && (c.friend || c.joy > 0), flees = c.hide > 0;
    let want = 0, dir = 0;
    if (!held && c.lanes.length) {
      if (c.goal !== c.ray && c.s <= 0.01) c.ray = c.goal;
      const to = c.goal === c.ray ? c.end : 0;
      dir = Math.sign(to - c.s);
      if (Math.abs(to - c.s) < 0.03) dir = 0;
      want = dir ? (flees ? FLIGHT : STROLL) : 0;
      c.v += (want - c.v) * Math.min(1, dt * (flees ? 9 : 4));
      const go = Math.min(Math.abs(to - c.s), c.v * dt);
      c.s = Math.max(0, c.s + dir * go);
    } else c.v *= Math.max(0, 1 - dt * 8);
    place(c);
    const l = c.lanes[c.ray];
    let yaw = c.face;
    if (c.friend && held) yaw = Math.atan2(c.px - c.friend.x, c.pz - c.friend.z);
    else if (dir && l) yaw = Math.atan2(-l.dx * dir, -l.dz * dir);
    let turn = yaw - c.face;
    turn -= Math.round(turn / TAU) * TAU;
    c.face += turn * (1 - Math.exp(-dt * (flees ? 12 : 4)));
    c.phase = (c.phase + c.v * dt * (flees ? 9 : 15)) % (TAU * 40);
    const still = c.v < 0.08;
    c.sits += ((still ? 1 : 0) - c.sits) * Math.min(1, dt * (still ? 3.2 : 10));
    c.joy = Math.max(0, c.joy - dt * 1000);
    c.glad += ((c.joy > 0 ? 1 : flees ? 0.35 : 0) - c.glad) * Math.min(1, dt * 5);
    c.here = Math.min(1, c.here + dt * 2);
    const sits = c.sits * (c.joy > 0 ? 0.15 : 1);                              // whoever is stroked stands up and leans in
    cats.put(c.px, c.py, c.pz, c.face, 1.3 * c.size, c.phase, sits, c.glad, c.here, c.coat);
  }

  const spot = [0, 0, 0];
  app.interact.add({
    id: 'folk.cat', range: STROKE + 0.5, label: 'Stroke the cat',
    at() { if (!strokeable) return null; spot[0] = strokeable.px; spot[1] = strokeable.py + 0.35; spot[2] = strokeable.pz; return spot; },
    enabled: () => Boolean(strokeable) && strokeable.joy <= 600 && !folk.raid?.near?.(),
    run() {
      const c = strokeable;
      if (!c) return;
      c.joy = PURR_MS;
      app.audio.play('folk:purr', { at: [c.px, c.py + 0.2, c.pz] });
      app.player.avatar?.play?.('reach');
    },
  });
  app.audio.define('folk:purr', { bus: 'sfx', volume: 0.6, seconds: 4.8, near: 2, far: 14, caption: 'Purring', make: purr });
  app.audio.define('folk:scamper', { bus: 'sfx', volume: 0.35, seconds: 0.6, near: 3, far: 20, make: scamper });

  // ── moths ───────────────────────────────────────────────────────────────
  const jars = homes(PROP.moths, prop => ({ id: prop.id, x: prop.x, y: prop.y, z: prop.z, count: prop.data.count, color: prop.data.color, size: prop.scale || 1 }));
  const TINT = '#ffe9c4';
  /** Where the light of a thing hangs, or null when it is no lamp. */
  function bulb(prop) {
    const def = app.reg.props.get(prop.type), light = def?.light;
    if (!light || !prop.type.startsWith('core:lamp')) return null;
    const k = prop.scale || 1, [ox = 0, oy = (def.size?.[1] ?? 1) * 0.85, oz = 0] = light.at ?? [], s = Math.sin(prop.yaw), c = Math.cos(prop.yaw);
    return { id: prop.id, x: prop.x + (ox * c + oz * s) * k, y: prop.y + oy * k, z: prop.z + (oz * c - ox * s) * k };
  }
  const seek = every(1700, () => {
    const all = [];
    for (const prop of app.props.all()) {
      const d = far(prop.x, prop.y, prop.z);
      if (d > LAMPS + 6) continue;
      const b = bulb(prop);
      if (b) { b.d = d; all.push(b); }
    }
    all.sort((a, b) => a.d - b.d);
    const swarms = [];
    for (const { own: j } of jars().values()) {
      if (far(j.x, j.y, j.z) > LAMPS + 14) continue;
      let at = null, best = 4.2;
      for (const l of all) { const d = Math.hypot(l.x - j.x, l.z - j.z); if (d < best && Math.abs(l.y - j.y) < 7) { best = d; at = l; } }
      swarms.push({ id: j.id, x: at?.x ?? j.x, y: at?.y ?? j.y + 0.45, z: at?.z ?? j.z, n: j.count, color: j.color, wide: at ? 0.7 : 0.42 });
    }
    if (folk.inCity()) for (const l of all.slice(0, SWARMS)) if (l.d < LAMPS) swarms.push({ id: l.id, x: l.x, y: l.y, z: l.z, n: 2 + Math.floor(chance(l.id) * (IN_SWARM - 1)), color: TINT, wide: 0.75 });
    lamps = swarms;
    release();
  });
  /** Written once every now and then; in between they fly without the processor. */
  function release() {
    const share = EACH[level()] * (folk.calm() ? 0.5 : 1);
    moths.begin();
    for (const l of lamps) for (let i = 0; i < Math.round(l.n * share); i++) moths.put(l.x, l.y, l.z, 0, 1, chance(l.id, i, 23), l.wide, 0, 1, l.color);
    moths.end();
  }

  app.props.model(PROP.cat, { build: (kit, data) => cushion(kit, data) });
  app.props.model(PROP.moths, { build: (kit, data) => jar(kit, data) });

  return {
    update(dt) {
      think(dt);
      seek(dt);
      cats.begin();
      const most = level() === 0 ? 2 : CATS;
      if (dt > 0) for (let i = 0; i < near.length && i < most; i++) live(near[i], dt);
      cats.end();
    },
    leave() { near = []; lamps = []; strokeable = null; moths.begin(); moths.end(); },
    count: () => ({ cats: cats.count, moths: moths.count }),
    where: () => ({ cats: near.map(c => ({ id: c.id, x: c.px, y: c.py, z: c.pz, hide: Math.max(0, c.hide), joy: c.joy, sits: c.sits, lanes: c.lanes?.length ?? 0 })), swarms: lamps.length, strokeable: strokeable?.id ?? null }),
  };
}

function cushion(kit, data) {
  const cloth = kit.mat({ color: data.cushion ?? '#a8325a', rough: 0.95 }), brass = kit.mat({ color: '#d2a24c', rough: 0.35, metal: 0.7 });
  const pad = kit.ball(0.32, cloth, [0, 0.07, 0]), knob = kit.ball(0.026, brass, [0, 0.125, 0]);
  pad.scale.set(1, 0.21, 1);
  const tassels = [[1, 1], [1, -1], [-1, 1], [-1, -1]].map(([x, z]) => kit.ball(0.032, brass, [x * 0.225, 0.035, z * 0.225]));
  return kit.group(pad, knob, ...tassels);
}
function jar(kit, data) {
  const brass = kit.mat({ color: '#c99a45', rough: 0.35, metal: 0.8 }), wax = kit.mat({ color: '#ffd89a', glow: true, glowPower: 0.7 }), wing = kit.mat({ color: data.color ?? '#ffe2b0', rough: 0.9 });
  const lid = kit.cyl(0.075, 0.085, 0.03, brass, [0, 0.245, 0]), posts = [0, 1, 2, 3].map(i => kit.cyl(0.006, 0.006, 0.2, brass, [Math.sin(i * TAU / 4) * 0.075, 0.13, Math.cos(i * TAU / 4) * 0.075]));
  const sign = kit.box(0.05, 0.004, 0.035, wing, [0, 0.285, 0], { bevel: 0 });
  sign.rotation.z = 0.35;
  return kit.group(kit.cyl(0.095, 0.105, 0.03, brass, [0, 0.015, 0]), kit.cyl(0.03, 0.035, 0.09, wax, [0, 0.075, 0]), lid, ...posts, kit.ball(0.014, brass, [0, 0.268, 0]), sign);
}

function purr(ctx, out, at) {
  const n = ctx.sampleRate, noise = ctx.createBuffer(1, n, n), d = noise.getChannelData(0);
  let last = 0;
  for (let i = 0; i < n; i++) { last = (last + 0.04 * (Math.random() * 2 - 1)) / 1.04; d[i] = last * 6; }
  for (let i = 0; i < 4; i++) {
    const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(), beat = ctx.createOscillator(), depth = ctx.createGain(), t = at + i * 1.15, d1 = i % 2 ? 1 : 1.1, inwards = i % 2;
    s.buffer = noise; s.loop = true; f.type = 'lowpass'; f.frequency.value = inwards ? 420 : 300;
    beat.type = 'sawtooth'; beat.frequency.value = inwards ? 27 : 23; depth.gain.value = 0.4;
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.5, t + 0.2); g.gain.setValueAtTime(0.5, t + d1 - 0.25); g.gain.linearRampToValueAtTime(0.0001, t + d1);
    const am = ctx.createGain(); am.gain.value = 0.5;
    beat.connect(depth).connect(am.gain);
    s.connect(f).connect(am).connect(g).connect(out);
    for (const x of [s, beat]) { x.start(t); x.stop(t + d1 + 0.02); }
  }
}
function scamper(ctx, out, at) {
  for (let i = 0; i < 7; i++) {
    const o = ctx.createOscillator(), g = ctx.createGain(), t = at + i * 0.07;
    o.frequency.setValueAtTime(260 - i * 8, t); o.frequency.exponentialRampToValueAtTime(90, t + 0.03);
    g.gain.setValueAtTime(0.4 * (1 - i / 9), t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.045);
    o.connect(g).connect(out); o.start(t); o.stop(t + 0.06);
  }
}
