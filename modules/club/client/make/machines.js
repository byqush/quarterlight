// The step sequencer and the speaker as things in the world. The lights of the grid are one square with one shader: which cell burns is eight
// numbers, and which column runs is asked for in the very moment the picture is drawn, from the same clock as the sound.
import { PROP } from '../../shared/ids.js';
import { INSTRUMENTS, ROWS, STEPS, stepAt } from '../../shared/defs/make.js';
import { lightOf, moves, pointOf } from '../lib.js';
import { toneOf } from './notes.js';

const INK = '#1b1f36', DEEP = '#10131f', BRASS = '#bd8d46', IVORY = '#efe5d3', CHROME = '#aab0bd';
const LEAN = -0.13;                                  // the front leans back a little, towards somebody who stands before it
const FACE = { w: 1.88, h: 0.94, y: 1.05, z: 0.215 };
const READ = 26;                                     // metres from which nobody can read the plate any more

const VERT = /* glsl */`
varying vec2 vCell;
varying vec3 vWorld;
void main() {
  vCell = uv * vec2(${STEPS}.0, ${ROWS}.0);
  vec4 at = modelMatrix * vec4(position, 1.0);
  vWorld = at.xyz;
  gl_Position = projectionMatrix * viewMatrix * at;
}`;
// Glass caps on black enamel. Far away, where a cap is smaller than a pixel, everything runs together into its average instead of glittering.
const FRAG = /* glsl */`
uniform vec3 uTones[${ROWS}];
uniform float uBits[${ROWS}];
uniform float uAt, uRuns, uSoft, uFogDensity, uFogHeight;
uniform vec3 uFogColor;
varying vec2 vCell;
varying vec3 vWorld;
void main() {
  vec2 cell = clamp(floor(vCell), vec2(0.0), vec2(${STEPS - 1}.0, ${ROWS - 1}.0)), q = (vCell - cell) * 2.0 - 1.0;
  int row = int(cell.y + 0.5);
  vec3 tone = vec3(0.0);
  float bits = 0.0;
  for (int i = 0; i < ${ROWS}; i++) if (i == row) { tone = uTones[i]; bits = uBits[i]; }
  float on = mod(floor(bits / exp2(cell.x) + 0.001), 2.0), step_ = floor(uAt), phase = uAt - step_;
  float here = uRuns * (1.0 - step(0.5, abs(cell.x - step_)));
  float px = max(fwidth(vCell.x), fwidth(vCell.y)) * 2.0, blur = clamp(px * 0.8, 0.06, 1.0), blend = smoothstep(0.7, 1.6, px);
  vec2 a = abs(q) - 0.52;
  float d = length(max(a, 0.0)) + min(max(a.x, a.y), 0.0) - 0.22;                 // a cap with round corners
  float cap = 1.0 - smoothstep(-blur, blur * 0.5, d);
  float dome = 0.72 + 0.28 * smoothstep(0.9, -0.6, dot(q, vec2(-0.45, -0.7)));    // light from above left
  float hit = here * on * mix(exp(-phase * 2.6), 0.4, uSoft);
  float group = mod(floor(cell.x / 4.0), 2.0);
  vec3 dark = mix(vec3(0.014, 0.017, 0.032), vec3(0.027, 0.031, 0.055), group) + tone * 0.03;
  vec3 lamp = tone * (0.62 + 0.5 * smoothstep(0.9, 0.0, length(q))) + vec3(0.09);
  vec3 col = mix(dark * dome, lamp, on);
  col += tone * here * (1.0 - on) * 0.16 + here * vec3(0.05);
  col += (tone * 1.7 + vec3(0.55)) * hit;
  float glint = smoothstep(0.34, 0.0, length(q - vec2(-0.34, 0.42))) * 0.09;
  vec3 plate = vec3(0.006, 0.007, 0.013) + here * vec3(0.045, 0.04, 0.03) + tone * hit * 0.25 + tone * on * 0.05;
  col = mix(mix(plate, col + glint, cap), plate * 0.4 + col * 0.6, blend);
  float dist = length(vWorld - cameraPosition), y = max((max(vWorld.y, 0.0) + max(cameraPosition.y, 0.0)) * 0.5 - uFogHeight, 0.0);
  gl_FragColor = vec4(mix(col, uFogColor, 1.0 - exp(-pow(dist * uFogDensity * exp(-y * 0.028), 1.35))), 1.0);
}`;

export function createMachines(club, player) {
  const { app } = club, { THREE, uniforms } = app.engine;
  /** Round parts one stands right in front of: smoother than kit.lathe makes them. */
  const turned = (profile, mat, seg) => new THREE.Mesh(new THREE.LatheGeometry(profile.map(([x, y]) => new THREE.Vector2(x, y)), seg), mat);
  const square = new THREE.PlaneGeometry(FACE.w, FACE.h);
  square.userData.shared = true;

  /** The eight rows as numbers, one bit for each step. */
  const bitsOf = rows => rows.map(text => { let v = 0; for (let i = 0; i < STEPS; i++) if (text[i] === '1') v += 2 ** i; return v; });

  function face(data) {
    const material = new THREE.ShaderMaterial({
      name: 'club.grid', vertexShader: VERT, fragmentShader: FRAG,
      uniforms: {
        uFogColor: uniforms.uFogColor, uFogDensity: uniforms.uFogDensity, uFogHeight: uniforms.uFogHeight,
        uTones: { value: Array.from({ length: ROWS }, () => new THREE.Color()) }, uBits: { value: bitsOf(data.rows) }, uAt: { value: 0 }, uRuns: { value: 0 }, uSoft: { value: 0 },
      },
    });
    const mesh = new THREE.Mesh(square, material);
    mesh.onBeforeRender = () => {
      const u = material.uniforms, { on, bpm } = mesh.userData.data;
      const at = stepAt(club.now(), bpm);
      u.uAt.value = ((at % STEPS) + STEPS) % STEPS; u.uRuns.value = on ? 1 : 0; u.uSoft.value = club.flashes() ? 0 : 1;
      material.uniformsNeedUpdate = true;
    };
    mesh.userData.data = data;
    return mesh;
  }
  function paint(mesh, data, notes) {
    mesh.userData.data = data;
    mesh.material.uniforms.uBits.value = bitsOf(data.rows);
    notes.forEach((what, i) => mesh.material.uniforms.uTones.value[i].set(toneOf(what)));
  }

  // ── the sequencer ───────────────────────────────────────────────────────
  /** Everything but the lights: a cabinet between two cheeks on a frame of tube, with a plate on top and the works below the grid. */
  function cabinet(kit, data) {
    const ink = kit.mat({ color: INK, rough: 0.34 }), deep = kit.mat({ color: DEEP, rough: 0.67 }), brass = kit.mat({ color: BRASS, rough: 0.34, metal: 0.75 }), chrome = kit.mat({ color: CHROME, rough: 0.34, metal: 0.75 });
    const accent = player.color(data.channel), cheek = kit.mat({ color: accent, rough: 0.34 }), glow = kit.mat({ color: data.on ? accent : '#3a3346', rough: 0.34, glow: true, glowPower: data.on ? 0.9 : 0.04 });
    const body = kit.group(), legs = kit.group();
    body.add(kit.box(2, 1.28, 0.4, ink, [0, 1.01, 0], { bevel: 0.05 }));
    for (const s of [-1, 1]) {
      body.add(kit.box(0.09, 1.36, 0.54, cheek, [s * 1.035, 1.01, 0.02], { bevel: 0.035 }), kit.box(0.02, 1.2, 0.03, brass, [s * 1.0, 1.01, 0.285], { bevel: 0 }));
      body.add(kit.cyl(0.05, 0.05, 0.03, brass, [s * 1.085, 1.5, 0.02], 14));
    }
    body.add(kit.box(FACE.w + 0.07, FACE.h + 0.07, 0.03, brass, [0, FACE.y, 0.194], { bevel: 0.01 }), kit.box(FACE.w + 0.03, FACE.h + 0.03, 0.03, deep, [0, FACE.y, 0.198], { bevel: 0 }));
    // below the grid: five knobs, and the big button that lies deeper while the machine runs
    const knobs = [-0.86, -0.7, -0.54, -0.38, -0.22];
    knobs.forEach((x, i) => {
      const k = kit.group(kit.cyl(0.05, 0.056, 0.012, brass, [0, 0.006, 0], 16), kit.cyl(0.038, 0.044, 0.05, kit.mat({ color: IVORY, rough: 0.34 }), [0, 0.03, 0], 16), kit.box(0.012, 0.008, 0.05, deep, [0, 0.056, -0.012], { bevel: 0 }));
      k.position.set(x, 0.475, 0.2); k.rotation.set(Math.PI / 2, [0.7, -0.5, 1.4, 0.1, -1.1][i] + data.bpm * 0.02, 0);
      body.add(k);
    });
    const out = data.on ? 0.018 : 0.045;
    const button = kit.cyl(0.062, 0.062, out, glow, [0.84, 0.475, 0.2 + out / 2], 20), ring = kit.cyl(0.078, 0.078, 0.02, brass, [0.84, 0.475, 0.205], 20);
    for (const m of [button, ring]) m.rotation.x = Math.PI / 2;
    body.add(ring, button);
    // five valves on the roof
    for (let i = 0; i < 5; i++) {
      const x = -0.36 + i * 0.18;
      body.add(kit.cyl(0.05, 0.055, 0.04, brass, [x, 1.66, -0.02], 12), kit.lathe([[0.034, 0], [0.04, 0.05], [0.036, 0.1], [0.014, 0.125], [0, 0.13]], glow).translateX(x).translateY(1.675).translateZ(-0.02));
    }
    body.rotation.x = LEAN;
    for (const s of [-1, 1]) {
      const x = s * 0.88;
      legs.add(kit.tube([[x, 0.05, 0.34], [x, 0.52, 0.02]], 0.028, chrome), kit.tube([[x, 0.05, -0.3], [x, 0.52, 0.0]], 0.028, chrome), kit.box(0.09, 0.05, 0.76, deep, [x, 0.025, 0.02], { bevel: 0.015 }));
    }
    legs.add(kit.tube([[-0.88, 0.2, -0.21], [0.88, 0.2, -0.21]], 0.018, chrome));
    return kit.join(kit.group(body, legs));
  }
  function plate(kit, data) {
    const label = INSTRUMENTS.find(i => i.value === data.instrument)?.label ?? '';
    const sign = kit.sign(`${label.toUpperCase()}  ${data.bpm}`, { font: 'vt323', color: '#ffd27a', size: 0.125, glow: data.on ? 0.42 : 0.2 });
    sign.position.set(0.24, 0.478, 0.21);
    return kit.group(sign);
  }
  const lookOf = d => `${d.instrument}|${d.bpm}|${d.channel}|${d.on}`;

  function dress(view, prop, kit) {
    const { data } = prop, u = view.userData;
    for (const part of [u.shell, u.plate]) if (part) app.engine.dispose(part);
    u.look = lookOf(data);
    u.shell = cabinet(kit, data);
    u.plate = kit.group(plate(kit, data));
    u.plate.rotation.x = LEAN;
    view.add(u.shell, u.plate);
    app.engine.lit(u.shell); app.engine.lit(u.plate);
    u.plate.traverse(o => { o.castShadow = false; });
  }
  function shine(prop) {
    const { on, channel } = prop.data;
    app.voxels.emitter(`club:seq:${prop.id}`, on ? pointOf(prop, [0, 1.1, 0.75]) : null, on ? lightOf(player.color(channel), 7) : undefined);
  }
  app.props.model(PROP.sequencer, {
    build(kit, data, prop) {
      const rec = prop ? player.addSequencer(prop) : null, view = kit.group(), lights = face(data), tilt = kit.group(lights);
      lights.position.set(0, FACE.y, FACE.z + 0.002);
      tilt.rotation.x = LEAN;
      view.add(tilt);
      if (!prop) {                                       // for the shelf: a machine that somebody has already played with
        const rows = Array.from({ length: ROWS }, (_, r) => Array.from({ length: STEPS }, (_, s) => ((s * 5 + r * 3) % 11 === 0 || (r === 0 && s % 4 === 0) ? '1' : '0')).join(''));
        const show = { ...data, rows: data.rows.some(t => t.includes('1')) ? data.rows : rows };
        paint(lights, show, player.notesOf(show));
        view.add(cabinet(kit, show), Object.assign(plate(kit, show), {}));
        view.children[2].rotation.x = LEAN;
        return view;
      }
      view.userData = { lights, look: '', shell: null, plate: null };
      paint(lights, prop.data, rec.notes);
      dress(view, prop, kit);
      shine(prop);
      return view;
    },
    data(view, prop) {
      const u = view.userData;
      player.changed(prop);
      paint(u.lights, prop.data, player.sequencers.get(prop.id)?.notes ?? []);
      if (u.look !== lookOf(prop.data)) { dress(view, prop, app.props.kit); shine(prop); }
    },
    update(view, prop) { view.userData.plate.visible = Math.hypot(prop.x - app.player.x, prop.z - app.player.z) < READ * prop.scale; },
    use(prop) { return player.open?.(prop); },
    dispose(view, prop) { player.removeSequencer(prop.id); app.voxels.emitter(`club:seq:${prop.id}`, null); },
  });

  // The model only hears of data, so the light of a machine that is moved has to follow by itself. One that has no body yet gets its light with it.
  app.bus.on('prop:update', ({ prop, patch }) => { if (prop.type === PROP.sequencer && moves(patch) && player.sequencers.has(prop.id)) shine(prop); });

  // ── the speaker ─────────────────────────────────────────────────────────
  // The front lies deep behind a frame, and the drivers stand in it like pots, so that one can see into the cones.
  const OUT = 0.262, WOOFER = [0, 0.57], MID = [0, 1.21], TOP = [0, 1.64];
  const driver = (part, [x, y]) => { part.rotation.x = Math.PI / 2; part.position.set(x, y, OUT); return part; };
  function box(kit, data) {
    const ink = kit.mat({ color: INK, rough: 0.5 }), front = kit.mat({ color: '#23273f', rough: 0.83 }), deep = kit.mat({ color: DEEP, rough: 0.83 }), brass = kit.mat({ color: BRASS, rough: 0.34, metal: 0.75 }), paper = kit.mat({ color: '#4a4f68', rough: 0.83 }), accent = kit.mat({ color: player.color(data.channel), rough: 0.5 });
    const out = kit.group(kit.box(0.92, 1.9, 0.48, ink, [0, 1.03, -0.1], { bevel: 0.04 }), kit.box(0.82, 1.8, 0.02, front, [0, 1.03, 0.142], { bevel: 0 }));
    for (const s of [-1, 1]) out.add(kit.box(0.055, 1.9, 0.2, ink, [s * 0.4325, 1.03, 0.2], { bevel: 0.018 }), kit.box(0.92, 0.055, 0.2, ink, [0, 1.03 + s * 0.9225, 0.2], { bevel: 0.018 }));
    for (const sx of [-1, 1]) for (const y of [0.13, 1.93]) out.add(kit.box(0.1, 0.1, 0.1, brass, [sx * 0.43, y, 0.265], { bevel: 0.03 }), kit.box(0.1, 0.1, 0.1, brass, [sx * 0.43, y, -0.305], { bevel: 0.03 }));
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) out.add(kit.cyl(0.045, 0.035, 0.08, deep, [sx * 0.34, 0.04, sz * 0.2 - 0.03], 10));
    out.add(driver(turned([[0.372, -0.115], [0.372, 0.0], [0.36, 0.022], [0.335, 0.015], [0.328, -0.03]], brass, 44), WOOFER));
    out.add(driver(turned([[0.205, -0.115], [0.205, 0], [0.195, 0.018], [0.175, 0.01], [0.17, -0.02]], brass, 36), MID), driver(turned([[0.172, 0], [0.155, 0.012], [0.14, -0.005], [0.058, -0.075]], paper, 36), MID), driver(turned([[0.064, -0.078], [0.05, -0.035], [0.02, -0.022], [0, -0.02]], accent, 24), MID));
    out.add(driver(turned([[0.15, -0.115], [0.15, 0], [0.142, 0.014], [0.125, 0.006], [0.05, -0.085]], accent, 32), TOP), driver(turned([[0.056, -0.09], [0.045, -0.06], [0.02, -0.045], [0, -0.043]], brass, 20), TOP));
    for (const x of [-0.31, 0.31]) out.add(driver(turned([[0.05, -0.115], [0.05, -0.095], [0.036, -0.095], [0.03, -0.112], [0, -0.112]], deep, 16), [x, 1.4]));
    for (const x of [-0.32, 0.32]) for (const y of [0.22, 0.93, 1.83]) out.add(kit.cyl(0.012, 0.012, 0.012, brass, [x, y, 0.156], 8).rotateX(Math.PI / 2));
    out.add(kit.box(0.34, 0.035, 0.09, brass, [0, 2.01, -0.03], { bevel: 0.015 }));
    return out;
  }
  function cone(kit) {
    const paper = kit.mat({ color: '#4a4f68', rough: 0.83 }), edge = kit.mat({ color: '#2a2e44', rough: 0.83 }), cap = kit.mat({ color: IVORY, rough: 0.5 });
    const out = kit.join(kit.group(turned([[0.332, -0.012], [0.315, 0.014], [0.29, -0.012]], edge, 40), turned([[0.29, -0.012], [0.12, -0.1]], paper, 40), turned([[0.125, -0.098], [0.1, -0.05], [0.05, -0.024], [0, -0.018]], cap, 28)));
    driver(out, WOOFER);
    return out;
  }
  function ring(kit, data, own) {
    const mat = kit.mat({ color: player.color(data.channel), rough: 0.5, glow: true, glowPower: 0.35, own });
    return driver(turned([[0.374, -0.06], [0.402, -0.05], [0.402, 0.0], [0.374, 0.012]], mat, 44), WOOFER);
  }
  function voice(view, prop, kit) {
    const u = view.userData;
    for (const part of [u.shell, u.cone, u.ring]) if (part) app.engine.dispose(part);
    u.channel = prop.data.channel;
    u.shell = kit.join(box(kit, prop.data)); u.cone = cone(kit); u.ring = ring(kit, prop.data, true);
    view.add(u.shell, u.cone, u.ring);
    app.engine.lit(view);
    u.ring.castShadow = false;
    u.cone.traverse(o => { o.castShadow = false; });
  }
  app.props.model(PROP.speaker, {
    build(kit, data, prop) {
      if (!prop) return kit.group(box(kit, data), cone(kit), ring(kit, data, false));
      const view = kit.group();
      view.userData = { rec: player.addSpeaker(prop), shell: null, cone: null, ring: null, channel: '', level: 0 };
      voice(view, prop, kit);
      return view;
    },
    data(view, prop) { if (view.userData.channel !== prop.data.channel) voice(view, prop, app.props.kit); player.resort(); },
    update(view, prop, dt) {
      const u = view.userData, push = player.push(u.rec, club.now());
      if (push < 0.004 && u.level === 0) return;
      u.level = push < 0.004 ? 0 : push;
      u.cone.position.z = OUT + 0.04 * u.level;
      u.ring.material.glowPower = 0.35 + (club.flashes() ? 1.7 : 0.5) * u.level;
    },
    dispose(view, prop) { player.removeSpeaker(prop.id); },
  });
}
