// Things with a body of their own: the tape machine, and four pieces for the worlds of other people. Owner: W17.3.
import { evening, HUSH_MS } from '../../shared/drop.js';
import { STATE } from '../../shared/ids.js';
import { COLORS } from './glsl.js';

const WOOD = '#4a2f22', PLATE = '#2a2d3a', IRON = '#15171f', CHROME = '#a9aec0', TAPE = '#2b1a14', LABEL = '#1b1e2e';
const TURNS = 0.55;                                      // turns of a reel in a second

/** Ida's label printer: small capitals on dark tape. */
const label = (kit, text, x, y, z, size = 0.17) => { const s = kit.sign(text, { back: LABEL, font: 'barlow', size }); s.position.set(x, y, z); return s; };
const facing = m => { m.rotation.x = Math.PI / 2; return m; };       // a turned shape whose flat side looks at the audience

/** What the lamps of a lent out piece do: the music of that world, or a slow breath when nothing may flash. every: beats. */
function pulse(club, every) {
  const { bpm, beat, phase } = club.app.audio.music.beat(), at = beat + phase;
  if (!bpm) return 0.5;
  if (!club.flashes()) return 0.35 + 0.4 * Math.sin(Math.PI * (at / 8 % 1)) ** 2;
  return Math.exp(-(at % every) * 3.2);
}

// ── the tape machine ──────────────────────────────────────────────────────
function reel(kit, full) {
  const chrome = kit.mat({ color: CHROME, rough: 0.25, metal: 0.9 }), dark = kit.mat({ color: IRON, rough: 0.5 }), out = kit.group();
  out.add(facing(kit.cyl(1.42, 1.42, 0.05, chrome, [0, 0, -0.12], 40)), facing(kit.cyl(full, full, 0.2, kit.mat({ color: TAPE, rough: 0.35 }), [0, 0, 0], 40)), facing(kit.cyl(0.3, 0.3, 0.34, chrome, [0, 0, 0.05], 24)));
  for (let i = 0; i < 3; i++) {
    const a = i / 3 * Math.PI * 2, arm = kit.box(0.26, 1.15, 0.05, chrome, [Math.sin(a) * 0.85, Math.cos(a) * 0.85, 0.15]);
    arm.rotation.z = -a;
    out.add(arm, facing(kit.cyl(0.07, 0.07, 0.06, dark, [Math.sin(a + 1.05) * 0.2, Math.cos(a + 1.05) * 0.2, 0.22], 10)));
  }
  const rim = new kit.THREE.Mesh(new kit.THREE.TorusGeometry(1.38, 0.05, 8, 48), chrome);
  rim.position.z = 0.15;
  out.add(rim);
  const melted = kit.join(out);
  rim.geometry.dispose();
  return melted;
}
/** A round or square instrument: paper lit from behind, a needle that turns around its foot. */
function meter(kit, w, h, words) {
  const paper = kit.mat({ color: '#ffd9a0', glow: '#ffb25a', glowPower: 0.55, rough: 0.8 }), needle = kit.box(0.025, h * 0.72, 0.02, kit.mat({ color: '#7a1626' }), [0, h * 0.36, 0]), hand = kit.group(needle), out = kit.group();
  out.add(kit.box(w + 0.14, h + 0.14, 0.12, kit.mat({ color: IRON, rough: 0.4 }), [0, 0, 0]), kit.box(w, h, 0.02, paper, [0, 0, 0.065]));
  const text = kit.sign(words, { color: '#3a1d12', font: 'barlow', size: h * 0.2 });
  text.position.set(0, -h * 0.3, 0.085);
  hand.position.set(0, -h * 0.36, 0.1);
  out.add(text, hand);
  out.userData.hand = hand;
  return out;
}

function deck(club) {
  const e = {};
  return {
    build(kit) {
      const wood = kit.mat({ color: WOOD, rough: 0.55 }), plate = kit.mat({ color: PLATE, rough: 0.4, metal: 0.6 }), chrome = kit.mat({ color: CHROME, rough: 0.25, metal: 0.9 }), iron = kit.mat({ color: IRON, rough: 0.5 }), still = kit.group();
      still.add(kit.box(9, 6, 1.8, wood, [0, 3.12, -0.15], { bevel: 0.16 }), kit.box(9.1, 0.24, 1.9, iron, [0, 0.12, -0.15]), kit.box(8.5, 3.5, 0.08, plate, [0, 4.1, 0.77], { bevel: 0.03 }), kit.box(8.5, 1.75, 0.08, iron, [0, 1.35, 0.77], { bevel: 0.03 }));
      for (const x of [-4.1, 4.1]) for (const y of [2.5, 5.7]) still.add(facing(kit.cyl(0.07, 0.07, 0.06, chrome, [x, y, 0.83], 12)));
      // heads, rollers, and the way of the tape
      still.add(kit.box(1.25, 0.62, 0.34, chrome, [0, 2.72, 0.95], { bevel: 0.05 }), kit.box(0.24, 0.34, 0.12, iron, [-0.34, 2.72, 1.14]), kit.box(0.24, 0.34, 0.12, iron, [0, 2.72, 1.14]), kit.box(0.24, 0.34, 0.12, iron, [0.34, 2.72, 1.14]));
      for (const x of [-1.05, 1.05]) still.add(facing(kit.cyl(0.13, 0.13, 0.36, chrome, [x, 2.78, 1], 18)));
      const tape = kit.mat({ color: '#5a3524', rough: 0.3 });
      still.add(kit.tube([[-3.45, 3.85, 1.02], [-1.12, 2.67, 1.1]], 0.022, tape), kit.tube([[-1.05, 2.65, 1.1], [1.05, 2.65, 1.1]], 0.022, tape), kit.tube([[1.12, 2.67, 1.1], [3.2, 3.75, 1.02]], 0.022, tape));
      for (let i = 0; i < 5; i++) still.add(kit.box(0.34, 0.26, 0.2, kit.mat({ color: i === 2 ? '#a8431a' : '#c6bdb6', rough: 0.5 }), [-0.9 + i * 0.45, 0.85, 0.9], { bevel: 0.05 }));
      still.add(kit.box(0.24, 0.9, 0.05, kit.mat({ color: '#06070e' }), [3.55, 1.45, 0.82]), kit.box(8.2, 0.05, 0.06, chrome, [0, 2.27, 0.82]));

      const left = reel(kit, 1.12), right = reel(kit, 0.74), vu = [meter(kit, 1.15, 0.72, 'LEFT EAR'), meter(kit, 1.15, 0.72, 'RIGHT EAR')], weight = meter(kit, 1.15, 0.72, 'KG, ALL OF YOU');
      left.position.set(-2.35, 4.25, 0.98); right.position.set(2.35, 4.25, 0.98);
      vu[0].position.set(-3.45, 1.55, 0.85); vu[1].position.set(-2.0, 1.55, 0.85); weight.position.set(2.05, 1.55, 0.85);
      const lever = kit.group(kit.cyl(0.04, 0.04, 0.42, chrome, [0, 0.21, 0]), kit.ball(0.12, kit.mat({ color: '#ff4f7b', rough: 0.3 }), [0, 0.46, 0]));
      lever.position.set(3.55, 1.45, 0.86);
      const name = kit.sign('THE FLOAT', { color: '#ffb25a', size: 0.95, glow: 1.5 });
      name.position.set(0, 6.62, 0.55);
      still.add(kit.box(0.06, 0.5, 0.06, iron, [-1.8, 6.3, 0.45]), kit.box(0.06, 0.5, 0.06, iron, [1.8, 6.3, 0.45]));
      const view = kit.group(kit.join(still), left, right, ...vu, weight, lever, name,
        label(kit, 'WHAT IS STILL TO COME', -2.35, 2.55, 0.83), label(kit, 'WHAT HAS BEEN', 2.45, 2.55, 0.83), label(kit, 'GRAVITY. PUT IT BACK AFTERWARDS.', 3.05, 0.7, 0.83, 0.16),
        label(kit, 'NOBODY PLAYS THIS. IT PLAYS.', 0, 1.6, 0.83), label(kit, 'STOP DOES NOT WORK. I ASKED IT.  IDA', 0, 1.24, 0.83, 0.15), label(kit, 'DO NOT LEAN ON THE FUTURE', -2.72, 0.7, 0.83, 0.16));
      view.userData = { left, right, vu, weight, lever, turn: 0, needle: 0, pull: 0 };
      return view;
    },
    update(view, prop, dt) {
      const v = view.userData, now = club.now(), drop = club.app.store.get('state')?.[STATE.drop], calm = club.calm(), k = 1 - Math.exp(-9 * dt);
      evening(now, 0, e);
      if (drop?.cycle === e.cycle) evening(now, drop.power, e);
      const quiet = e.part === 'hush', up = e.part === 'float' || e.part === 'landing';
      if (!quiet && !calm) v.turn -= dt * TURNS * Math.PI * 2;           // the tape holds its breath too
      v.left.rotation.z = v.turn; v.right.rotation.z = v.turn * 1.35;
      const level = quiet ? 0 : club.flashes() ? 0.35 + 0.5 * Math.exp(-e.phase * 3) : 0.55;
      v.needle += (level - v.needle) * k;
      v.vu[0].userData.hand.rotation.z = 0.85 - v.needle * 1.5; v.vu[1].userData.hand.rotation.z = 0.85 - v.needle * 1.35;
      v.pull += ((up ? 1 : quiet ? 1 - e.toDrop / HUSH_MS : 0) - v.pull) * k;
      v.weight.userData.hand.rotation.z = -0.8 + v.pull * 1.7;           // the hand falls back to nothing
      v.lever.rotation.x = 0.5 + v.pull * 0.9;
    },
  };
}

// ── for builders ──────────────────────────────────────────────────────────
function mirrorBall(club) {
  return {
    build(kit, data) {
      const { THREE } = kit, iron = kit.mat({ color: IRON, rough: 0.4, metal: 0.5 }), chrome = kit.mat({ color: CHROME, rough: 0.2, metal: 1 }), R = 0.4, ball = new THREE.Group(), tile = new THREE.PlaneGeometry(0.1, 0.1), dull = [], bright = [];
      const glass = kit.mat({ color: '#c8d0e4', rough: 0.08, metal: 1, own: true }), spark = kit.mat({ color: data.color, glow: data.color, glowPower: 1.6, own: true }), m = new THREE.Matrix4(), q = new THREE.Quaternion(), z = new THREE.Vector3(0, 0, 1), n = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1);
      for (let row = 0; row < 11; row++) {
        const lat = (row + 0.5) / 11 * Math.PI, count = Math.max(4, Math.round(Math.sin(lat) * 24));
        for (let i = 0; i < count; i++) {
          const a = i / count * Math.PI * 2;
          n.set(Math.sin(lat) * Math.sin(a), Math.cos(lat), Math.sin(lat) * Math.cos(a));
          m.compose(n.clone().multiplyScalar(R + 0.004), q.setFromUnitVectors(z, n), one);
          ((row * 7 + i * 5) % 11 === 0 ? bright : dull).push(m.clone());
        }
      }
      for (const [list, mat] of [[dull, glass], [bright, spark]]) { const mesh = new THREE.InstancedMesh(tile, mat, list.length); list.forEach((v, i) => mesh.setMatrixAt(i, v)); mesh.computeBoundingSphere(); ball.add(mesh); }
      ball.add(kit.ball(R - 0.01, iron));
      ball.position.y = 2.82;
      const stand = kit.group(kit.cyl(0.3, 0.36, 0.16, iron, [0, 0.08, 0]), kit.cyl(0.04, 0.05, 2.1, chrome, [0, 1.2, 0]), kit.cyl(0.05, 0.05, 0.06, chrome, [0, 3.27, 0]), kit.tube([[0, 2.2, 0], [0.3, 2.34, 0], [0.52, 2.82, 0], [0.3, 3.22, 0], [0, 3.3, 0]], 0.03, chrome));
      const view = kit.group(kit.join(stand), ball);
      view.userData = { ball, spark, glass, tile };
      return view;
    },
    update(view, prop, dt) {
      const { ball, spark } = view.userData;
      if (!club.calm()) ball.rotation.y += dt * 0.5;
      spark.glowPower = 1.1 + 0.9 * pulse(club, 2);
    },
    dispose(view) { const { ball, spark, glass, tile } = view.userData; ball.traverse(o => o.isInstancedMesh && o.dispose()); tile.dispose(); spark.dispose(); glass.dispose(); },
  };
}

function beatLamp(club) {
  return {
    build(kit, data) {
      const iron = kit.mat({ color: IRON, rough: 0.45, metal: 0.4 }), chrome = kit.mat({ color: CHROME, rough: 0.2, metal: 1 }), still = kit.group(), glass = kit.mat({ color: data.color, glow: data.color, glowPower: 1, rough: 0.25, own: true });
      still.add(kit.cyl(0.3, 0.36, 0.22, iron, [0, 0.11, 0]), kit.cyl(0.22, 0.3, 0.12, iron, [0, 1.42, 0]));
      for (const y of [0.25, 0.63, 1.0, 1.36]) still.add(kit.cyl(0.285, 0.285, 0.05, chrome, [0, y, 0]));
      const view = kit.group(kit.join(still), kit.cyl(0.24, 0.24, 1.08, glass, [0, 0.8, 0]));
      view.userData = { glass, now: 0 };
      return view;
    },
    update(view, prop, dt) {
      const v = view.userData, goal = pulse(club, prop.data?.every ?? 1);
      v.now = goal > v.now && club.flashes() ? goal : v.now + (goal - v.now) * (1 - Math.exp(-8 * dt));
      v.glass.glowPower = 0.15 + 1.5 * v.now;
    },
    dispose(view) { view.userData.glass.dispose(); },
  };
}

const CONE = {
  vert: 'varying float vAt; varying vec3 vN; varying vec3 vV; void main() { vAt = 0.5 - position.y / 7.0; vec4 at = modelMatrix * vec4(position, 1.0); vN = mat3(modelMatrix) * normal; vV = cameraPosition - at.xyz; gl_Position = projectionMatrix * viewMatrix * at; }',
  frag: `uniform vec3 uColor; varying float vAt; varying vec3 vN; varying vec3 vV; ${COLORS} void main() { float f = abs(dot(normalize(vN), normalize(vV))); gl_FragColor = vec4(uColor * f * f * exp(-(1.0 - vAt) * 3.2) * vAt * 0.32, 1.0); }`,
};
function beamLamp(club) {
  return {
    build(kit, data, prop) {
      const { THREE } = kit, iron = kit.mat({ color: IRON, rough: 0.45, metal: 0.4 }), chrome = kit.mat({ color: CHROME, rough: 0.2, metal: 1 }), color = new THREE.Color(data.color), head = kit.group(), arm = kit.group();
      const beam = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 0.17, 7, 24, 1, true), new THREE.ShaderMaterial({ name: 'club.cone', vertexShader: CONE.vert, fragmentShader: CONE.frag, uniforms: { uColor: { value: color } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
      beam.position.y = 3.76;
      head.add(kit.join(kit.group(kit.cyl(0.23, 0.17, 0.52, iron, [0, 0, 0]), kit.cyl(0.25, 0.25, 0.05, chrome, [0, 0.25, 0]))), kit.cyl(0.19, 0.19, 0.03, kit.mat({ color: data.color, glow: data.color, glowPower: 2 }), [0, 0.27, 0]));
      if (prop) head.add(beam);                          // the picture on the shelf shows the lamp, light in the air needs air
      head.position.y = 0.82;
      arm.add(kit.join(kit.group(kit.box(0.72, 0.07, 0.16, iron, [0, 0.36, 0]), kit.box(0.06, 0.55, 0.14, iron, [-0.33, 0.62, 0]), kit.box(0.06, 0.55, 0.14, iron, [0.33, 0.62, 0]))), head);
      const view = kit.group(kit.join(kit.group(kit.cyl(0.32, 0.36, 0.3, iron, [0, 0.15, 0]), kit.cyl(0.3, 0.3, 0.03, chrome, [0, 0.32, 0]))), arm);
      head.rotation.x = Math.PI / 2 - data.tilt * Math.PI / 180;
      view.userData = { arm, beam };
      return view;
    },
    update(view, prop, dt) {
      if (prop.data?.sweep === false || club.calm()) return;
      const { bpm, beat, phase } = club.app.audio.music.beat();
      view.userData.arm.rotation.y += ((bpm ? 0.8 * Math.sin((beat + phase) * Math.PI / 8) : 0) - view.userData.arm.rotation.y) * (1 - Math.exp(-3 * dt));
    },
    dispose(view) { const { beam } = view.userData; beam.geometry.dispose(); beam.material.dispose(); },
  };
}

export function defineModels(club) {
  const { props } = club.app;
  props.model('club:deck', deck(club));
  props.model('club:lamp-ball', mirrorBall(club));
  props.model('club:lamp-beat', beatLamp(club));
  props.model('club:lamp-beam', beamLamp(club));
  props.model('club:float-spot', { build: kit => kit.group(kit.ball(0.3, kit.mat({ color: PLATE, rough: 0.25, metal: 0.8 })), kit.ball(0.17, kit.mat({ color: '#f5ecdd', glow: '#ffd27a', glowPower: 0.9 }), [0, -0.16, 0.1])) });
  props.model('club:float-pendant', { build: kit => kit.group(kit.ball(0.2, kit.mat({ color: '#ffd27a', glow: '#ffd27a', glowPower: 1.4 })), kit.cyl(0.08, 0.13, 0.12, kit.mat({ color: IRON, rough: 0.4 }), [0, 0.21, 0])) });
  props.model('club:label', { build: (kit, data) => (data.text ? label(kit, data.text, 0, 0.13, 0.06) : kit.box(0.6, 0.18, 0.04, kit.mat({ color: data.color }), [0, 0.13, 0.03])) });
}
