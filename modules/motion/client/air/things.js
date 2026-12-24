// What an updraft and a boost ring look like. Nearly everything that moves here moves on the graphics card. Owner: W03.1.
import { COLUMN, HOOP } from '../../shared/defs/air.js';
import { LIGHT, reshape } from './wing.js';

const INK = '#241a38', ENAMEL = '#1d5f63', BRASS = '#c9974c', PAPER = '#f5ecdd';
const LOOK = { rough: 0.4, metal: 0.5 };          // one look for all solid parts, so they are one draw call
const STUB = 2.6;                                 // metres of wind in a picture on the shelf
const BULBS = 24;
const FADE = 1.1;                                 // seconds a ring glows after somebody has flown through

/** Joins shapes that kit.join has made, and gives each a number: how fast it turns around the axis of the fan. */
function merged(THREE, parts) {
  const lists = { position: [], normal: [], color: [] }, spin = [];
  for (const [object, speed] of parts) for (const { geometry: g } of object.children) {
    for (const name of Object.keys(lists)) for (const v of g.attributes[name].array) lists[name].push(v);
    for (let i = 0; i < g.attributes.position.count; i++) spin.push(speed);
    g.dispose();
  }
  const out = new THREE.BufferGeometry();
  for (const [name, list] of Object.entries(lists)) out.setAttribute(name, new THREE.Float32BufferAttribute(list, 3));
  out.setAttribute('aSpin', new THREE.Float32BufferAttribute(spin, 1));
  out.computeBoundingSphere();
  return out;
}

// ── wind ──────────────────────────────────────────────────────────────────
const [, [Y1, H1], [Y2, H2]] = COLUMN, H0 = COLUMN[0][1], num = v => v.toFixed(2);
const WIND_VERT = /* glsl */`
uniform float uTime;
attribute vec4 aSeed;                             // angle, part of the radius (above 1: the glow over the grille), start, speed
attribute vec3 aTint;
attribute vec3 aRun;                              // height of the wind, along the streak 0..1, across it -1..1
varying vec3 vTint; varying vec3 vAt; varying float vPower;
float wide(float y) { return mix(mix(${num(H0)}, ${num(H1)}, smoothstep(${num(Y1 - 2.5)}, ${num(Y1 + 1)}, y)), ${num(H2)}, smoothstep(${num(Y2 - 4)}, ${num(Y2 + 1)}, y)); }
void main() {
  float size = length(modelMatrix[0].xyz), high = aRun.x;           // the wind widens with the size of the fan, its height is given in metres
  vec3 p; float power;
  if (aSeed.y > 1.0) {
    float y = aRun.y * min(5.0, high), r = wide(y) * 0.72;
    p = vec3(sin(aSeed.x) * r, 0.42 + y, cos(aSeed.x) * r);
    power = (1.0 - aRun.y) * (1.0 - aRun.y) * 0.16;
    p = (modelMatrix * vec4(p, 1.0)).xyz;
  } else {
    float k = fract(aSeed.z + uTime * aSeed.w / high), len = min(3.6, high * 0.4) * (0.6 + 0.4 * aSeed.y);
    float y = k * (high - len) + aRun.y * len, a = aSeed.x + y * 0.045 + uTime * 0.3, r = wide(y) * aSeed.y;
    vec3 foot = (modelMatrix * vec4(sin(a) * r, 0.42, cos(a) * r, 1.0)).xyz;
    p = vec3(foot.x, foot.y + y, foot.z);
    vec3 side = normalize(cross(vec3(0.0, 1.0, 0.0), cameraPosition - p) + vec3(1e-5, 0.0, 0.0));
    p += side * aRun.z * (0.026 + 0.02 * aSeed.y) * (0.5 + 0.5 * size);
    power = sin(3.14159 * aRun.y) * smoothstep(0.0, 0.06, k) * (1.0 - smoothstep(0.72, 1.0, k)) * 0.6;
  }
  vTint = aTint; vAt = p; vPower = power;
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
}`;
const WIND_FRAG = /* glsl */`
uniform float uFogDensity;
varying vec3 vTint; varying vec3 vAt; varying float vPower;
void main() { gl_FragColor = vec4(vTint * vPower * exp(-uFogDensity * distance(vAt, cameraPosition)), 1.0); }`;

function windShape(THREE, color, height, power) {
  const at = [], seed = [], tint = [], run = [], index = [], c = new THREE.Color(color).lerp(new THREE.Color(PAPER), 0.25).toArray(), pale = new THREE.Color(PAPER).toArray();
  const count = Math.round(Math.min(78, 16 + height * 1.1)), speed = 3 + power * 6;
  const half = y => (y < Y1 ? H0 : y < Y2 ? H1 : H2);
  const point = (s, t, r) => {
    const y = s[1] > 1 ? r[1] * Math.min(5, height) : s[2] * height, w = half(y) * Math.min(1, s[1]);
    at.push(Math.sin(s[0]) * w, 0.42 + y, Math.cos(s[0]) * w); seed.push(...s); tint.push(...t); run.push(...r);
    return at.length / 3 - 1;
  };
  for (let i = 0; i < count; i++) {
    const n = i * 0.61803 % 1, s = [i * 2.39996, 0.22 + 0.76 * Math.sqrt(n), i * 0.7548 % 1, speed * (0.8 + 0.4 * (i * 0.327 % 1))], t = i % 4 ? c : pale, first = at.length / 3;
    for (const k of [0, 0.5, 1]) for (const side of [-1, 1]) point(s, t, [height, k, side]);
    for (const o of [0, 2]) index.push(first + o, first + o + 1, first + o + 2, first + o + 2, first + o + 1, first + o + 3);
  }
  const SEG = 16, first = at.length / 3;
  for (let i = 0; i <= SEG; i++) for (const k of [0, 1]) point([i / SEG * Math.PI * 2, 2, 0, 0], c, [height, k, 0]);
  for (let i = 0; i < SEG; i++) { const a = first + i * 2; index.push(a, a + 1, a + 2, a + 2, a + 1, a + 3); }
  const g = new THREE.BufferGeometry(), put = (name, list, size) => g.setAttribute(name, new THREE.Float32BufferAttribute(list, size));
  put('position', at, 3); put('aSeed', seed, 4); put('aTint', tint, 3); put('aRun', run, 3);
  g.setIndex(index);
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, height / 2, 0), height + 6);          // room for a fan that is made smaller while its wind stays high
  return g;
}

// ── the film of air in a ring ─────────────────────────────────────────────
const FILM_VERT = 'varying vec2 vAt; void main() { vAt = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';
const FILM_FRAG = /* glsl */`
uniform float uTime, uFlash; uniform vec3 uColor; varying vec2 vAt;
void main() {
  float r = length(vAt) / ${HOOP.r.toFixed(2)}, a = atan(vAt.y, vAt.x);
  float rays = pow(0.5 + 0.5 * sin(a * 9.0 + r * 5.0 - uTime * 0.7), 6.0) * smoothstep(0.15, 0.95, r);
  float wave = pow(0.5 + 0.5 * sin(r * 16.0 + uTime * 4.0), 8.0) * r * r;
  gl_FragColor = vec4(uColor * ((rays * 0.16 + wave * 0.13 + pow(r, 6.0) * 0.12) * (1.0 + uFlash * 4.0) + uFlash * uFlash * 0.35 * (1.0 - r * 0.6)), 1.0);
}`;

/** Models of both things. Returns { flash(id) }: somebody flew through this ring. */
export function createThings(app) {
  const { engine } = app, { THREE } = engine, { uTime, uFogDensity } = engine.uniforms, lights = new Map(), rings = new Map(), flashing = new Set();
  const additive = { transparent: true, depthWrite: false, side: THREE.DoubleSide, ...LIGHT(THREE) };
  const wind = new THREE.ShaderMaterial({ name: 'motion-wind', ...additive, vertexShader: WIND_VERT, fragmentShader: WIND_FRAG, uniforms: { uTime, uFogDensity } });
  const fan = reshape(engine.material({ ...LOOK, vertexColors: true, name: 'motion-fan' }), 'uniform float uTime;\nattribute float aSpin;', /* glsl */`
  float turned = mod(uTime * aSpin, 6.2831853), cs = cos(turned), sn = sin(turned);
  mat3 spin = mat3(cs, 0.0, -sn, 0.0, 1.0, 0.0, sn, 0.0, cs);
  vec3 transformed = spin * position, objectNormal = spin * normal;`);
  wind.userData.shared = fan.userData.shared = true;                // both serve every updraft, so none of them throws them away

  // ── updraft ─────────────────────────────────────────────────────────────
  function lamp(prop) {
    const c = new THREE.Color(prop.data.color ?? '#6aa8ff');
    app.voxels.emitter(`motion:updraft:${prop.id}`, [prop.x, prop.y + 0.9, prop.z], [c.r * 6, c.g * 6, c.b * 6]);
    lights.set(prop.id, prop);
  }
  app.props.model('motion:updraft', {
    build(kit, data, prop) {
      const { height, power, color } = data, solid = c => kit.mat({ color: c, ...LOOK }), enamel = solid(ENAMEL), brass = solid(BRASS), ink = solid(INK), paper = solid(PAPER);
      const body = kit.group(
        kit.lathe([[0, 0.05], [1.2, 0.05]], ink),
        kit.lathe([[1.36, 0], [1.42, 0.08], [1.3, 0.31], [1.29, 0.38], [1.18, 0.38], [1.14, 0.05]], enamel),
      );
      const wire = (r, y) => { const m = new THREE.Mesh(new THREE.TorusGeometry(r, 0.018, 3, 16), brass); m.rotation.x = Math.PI / 2; m.position.y = y; return m; };
      const loops = [wire(0.42, 0.4), wire(0.78, 0.4)];
      body.add(...loops);
      for (let i = 0; i < 3; i++) { const bar = kit.box(2.36, 0.022, 0.035, brass, [0, 0.385, 0], { bevel: 0 }); bar.rotation.y = i * Math.PI / 3; body.add(bar); }
      for (let i = 0; i < 6; i++) { const a = (i + 0.5) * Math.PI / 3; body.add(kit.box(0.07, 0.07, 0.07, brass, [Math.sin(a) * 1.35, 0.19, Math.cos(a) * 1.35], { bevel: 0 })); }
      const rotor = kit.group(kit.cyl(0.14, 0.18, 0.16, brass, [0, 0.24, 0], 8));
      for (let i = 0; i < 5; i++) {
        const blade = kit.box(0.34, 0.025, 0.92, i ? paper : enamel, [0, 0.22, 0.6], { bevel: 0 }), arm = kit.group(blade);
        blade.rotation.z = 0.5; arm.rotation.y = i * Math.PI * 0.4;
        rotor.add(arm);
      }
      const solidMesh = new THREE.Mesh(merged(THREE, [[kit.join(body), 0], [kit.join(rotor), 5 + power * 7]]), fan);
      for (const l of loops) l.geometry.dispose();
      const glow = new THREE.Mesh(new THREE.TorusGeometry(1.33, 0.028, 4, 28), kit.mat({ color, glow: true, glowPower: 1.7 }));
      glow.rotation.x = Math.PI / 2; glow.position.y = 0.335;
      const air = new THREE.Mesh(windShape(THREE, color, prop ? height : Math.min(STUB, height), power), wind);
      air.renderOrder = 870;
      if (!prop) air.geometry.boundingBox = new THREE.Box3(new THREE.Vector3(-1, 0, -1), new THREE.Vector3(1, 0.4, 1));        // a picture frames the fan, not the wind
      if (prop) lamp(prop);
      return kit.group(solidMesh, glow, air);
    },
    dispose(view, prop) { if (prop) { lights.delete(prop.id); app.voxels.emitter(`motion:updraft:${prop.id}`, null); } },
  });
  app.bus.on('prop:update', ({ prop }) => { if (lights.has(prop.id)) lamp(prop); });

  // ── ring ────────────────────────────────────────────────────────────────
  app.props.model('motion:ring', {
    build(kit, data, prop) {
      const solid = c => kit.mat({ color: c, ...LOOK }), brass = solid(BRASS), ink = solid(INK), red = solid('#8e2f45'), tilt = data.tilt * Math.PI / 180, flash = { value: 0 }, own = [];
      const torus = (r, t, mat, z, side = 3) => { const g = new THREE.TorusGeometry(r, t, side, 32); own.push(g); const m = new THREE.Mesh(g, mat); m.position.z = z; return m; };
      const hoop = kit.group(torus(HOOP.r + 0.09, 0.08, red, 0, 6), torus(HOOP.r + 0.02, 0.022, brass, 0.075), torus(HOOP.r + 0.02, 0.022, brass, -0.075));
      const solids = kit.group(hoop);
      hoop.position.y = HOOP.y; hoop.rotation.x = tilt;
      for (const side of [-1, 1]) {
        const x = side * (HOOP.r + 0.27), hub = kit.cyl(0.1, 0.1, 0.2, brass, [x - side * 0.06, HOOP.y, 0], 8);
        hub.rotation.z = Math.PI / 2;
        solids.add(hub, kit.cyl(0.045, 0.06, HOOP.y, ink, [x, HOOP.y / 2, 0], 6), kit.box(0.13, 0.07, 0.13, brass, [x, 0.9, 0], { bevel: 0 }), kit.box(0.16, 0.08, 0.9, ink, [x, 0.04, 0], { bevel: 0 }), kit.cyl(0.02, 0.07, 0.12, brass, [x, HOOP.y + 0.05, 0], 6));
      }
      solids.add(kit.box(HOOP.r * 2 + 0.5, 0.06, 0.12, ink, [0, 0.03, 0], { bevel: 0 }));
      const frame = kit.join(solids);

      const ball = new THREE.OctahedronGeometry(0.095, 0), bulbs = new THREE.InstancedMesh(ball, bulbLook(data.color, flash), BULBS), m4 = new THREE.Matrix4(), phase = new THREE.Color();
      for (let i = 0; i < BULBS; i++) {
        const a = i / BULBS * Math.PI * 2;
        bulbs.setMatrixAt(i, m4.makeTranslation(Math.cos(a) * (HOOP.r + 0.02), Math.sin(a) * (HOOP.r + 0.02), 0));
        bulbs.setColorAt(i, phase.setRGB(i / BULBS, 0, 0));
      }
      const film = new THREE.Mesh(new THREE.CircleGeometry(HOOP.r, 32), new THREE.ShaderMaterial({
        name: 'motion-film', ...additive, vertexShader: FILM_VERT, fragmentShader: FILM_FRAG, uniforms: { uTime, uFlash: flash, uColor: { value: new THREE.Color(data.color) } },
      }));
      film.renderOrder = 865;
      const lit = kit.group(bulbs, film);
      lit.position.y = HOOP.y; lit.rotation.x = tilt;
      for (const g of own) g.dispose();
      if (prop) rings.set(prop.id, flash);
      return kit.group(frame, lit);
    },
    dispose(view, prop) { if (prop) { flashing.delete(rings.get(prop.id)); rings.delete(prop.id); } },
  });

  /** Bulbs that run around the hoop: the red of the instance colour says where a bulb sits. */
  function bulbLook(color, flash) {
    const m = engine.material({ color, glow: true, glowPower: 1.8, rough: 0.4, name: 'motion-bulbs' });
    reshape(m, 'uniform float uTime, uFlash;', null, { uFlash: flash });
    const from = 'vTint.rgb *= instanceColor;';
    if (!m.vertexShader.includes(from)) throw new Error('the shader of the engine has changed: bulbs cannot run');
    m.vertexShader = m.vertexShader.replace(from, 'vTint.rgb *= 0.3 + 0.95 * pow(fract(instanceColor.r * 4.0 - uTime * 0.8), 2.5) + uFlash * 1.6;');
    return m;
  }

  engine.onUpdate(dt => {
    for (const f of flashing) { f.value = Math.max(0, f.value - dt / FADE); if (!f.value) flashing.delete(f); }
  });
  return { flash(id) { const f = rings.get(id); if (f) { f.value = 1; flashing.add(f); } } };
}
