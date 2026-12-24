// Miniatures, part two: meshes, their light, and pictures in panels.
//   c.mini.mesh(source)                  -> Promise<{ object, size: [x, y, z], light(env), dispose() }>   an object in metres for a scene of your own
//   c.mini.show({ width, height, ... })  -> a living picture that turns slowly, see below
// source: { world: id } for a world that exists, { template, seed } for one that does not yet.
import { unpackMini, meshMini, miniPalette } from './mini.js';
import { lightOf } from './light.js';

const TURNS = 48;
const KEEP = 10;                                              // meshes ready for the next look

const VERTEX = /* glsl */`
attribute vec4 tint; attribute vec4 lamp;
varying vec3 vTint, vLamp, vNormal2, vAt; varying float vGlow, vOpen;
void main() {
  vTint = pow(tint.rgb, vec3(2.2)); vGlow = tint.a * 2.4; vLamp = lamp.rgb * lamp.rgb; vOpen = lamp.a;
  vNormal2 = mat3(modelMatrix) * normal; vec4 at = modelMatrix * vec4(position, 1.0); vAt = at.xyz;
  gl_Position = projectionMatrix * viewMatrix * at;
}`;
const FRAGMENT = /* glsl */`
uniform vec3 uSun, uDir, uUp, uDown, uHorizon; uniform float uPower, uNight, uHaze, uFar, uSee;
varying vec3 vTint, vLamp, vNormal2, vAt; varying float vGlow, vOpen;
void main() {
  vec3 n = normalize(vNormal2);
  vec3 light = mix(uDown, uUp, n.y * 0.5 + 0.5) * vOpen + uSun * uPower * max(dot(n, uDir), 0.0) * mix(0.35, 1.0, vOpen) + vLamp * (0.9 + 2.6 * uNight);
  vec3 c = vTint * (light + vGlow * mix(0.35, 1.5, uNight));
  float far = length(vAt - cameraPosition);
  c = mix(c, uHorizon * mix(1.0, 0.75, uNight), uHaze * smoothstep(uFar * 0.75, uFar * 1.7, far));
  gl_FragColor = vec4(c, uSee);
}`;
const SKY_VERTEX = /* glsl */`varying vec3 vDir; void main() { vDir = position; vec4 p = projectionMatrix * mat4(mat3(viewMatrix)) * vec4(position, 1.0); gl_Position = p.xyww; }`;
const SKY_FRAGMENT = /* glsl */`
uniform vec3 uZenith, uHorizon, uGround, uSun, uDir; uniform float uStars, uPower;
varying vec3 vDir;
float hash(vec3 p) { p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
void main() {
  vec3 d = normalize(vDir);
  vec3 c = mix(uHorizon, uZenith, pow(clamp(d.y * 1.5, 0.0, 1.0), 0.6));
  c = mix(c, mix(uHorizon, uGround, 0.75), smoothstep(0.0, -0.35, d.y));
  float s = max(dot(d, uDir), 0.0);
  c += uSun * (pow(s, 6.0) * 0.12 + pow(s, 320.0) * 2.0) * min(uPower, 1.5) * step(-0.05, d.y);
  vec3 cell = floor(d * 90.0), at = fract(d * 90.0) - 0.5;
  c += step(0.985, hash(cell)) * smoothstep(0.32, 0.0, length(at)) * uStars * 1.6 * smoothstep(0.0, 0.3, d.y);
  gl_FragColor = vec4(c, 1.0);
}`;

export function createMini(app) {
  const { THREE } = app.engine, ready = new Map(), waiting = new Map();
  let palette = null, dome = null;

  const urlOf = s => (s.world ? `/api/worlds/mini/${encodeURIComponent(s.world)}` : `/api/worlds/sketch?template=${encodeURIComponent(s.template)}&seed=${s.seed >>> 0}`);
  const keyOf = s => (s.world ? `${s.world}@${s.updated ?? ''}` : `${s.template}#${s.seed >>> 0}`);

  async function load(source) {
    const res = await fetch(urlOf(source), { credentials: 'same-origin' });
    if (!res.ok) throw new Error((await res.json().catch(() => null))?.error ?? 'There is no picture of this world right now.');
    const mini = unpackMini(await res.arrayBuffer());
    palette ??= miniPalette(app.reg.blocks.all());
    const m = meshMini(mini, palette), geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(m.position, 3));
    geometry.setAttribute('normal', new THREE.BufferAttribute(m.normal, 4, true));
    geometry.setAttribute('tint', new THREE.BufferAttribute(m.color, 4, true));
    geometry.setAttribute('lamp', new THREE.BufferAttribute(m.lamp, 4, true));
    geometry.setIndex(new THREE.BufferAttribute(m.index, 1));
    geometry.computeBoundingSphere();
    return { geometry, mini, users: 0 };
  }
  /** The geometry for a source, shared by everybody who looks at it. */
  function shape(source) {
    const key = keyOf(source), known = ready.get(key);
    if (known) { ready.delete(key); ready.set(key, known); return Promise.resolve(known); }
    if (!waiting.has(key)) {
      waiting.set(key, load(source).then(made => {
        ready.set(key, made);
        for (const [old, s] of ready) { if (ready.size <= KEEP) break; if (s.users === 0 && s !== made) { ready.delete(old); s.geometry.dispose(); } }
        return made;
      }).finally(() => waiting.delete(key)));
    }
    return waiting.get(key);
  }

  const vec = v => new THREE.Vector3(...v);
  function material() {
    return new THREE.ShaderMaterial({ vertexShader: VERTEX, fragmentShader: FRAGMENT, uniforms: {
      uSun: { value: vec([1, 1, 1]) }, uDir: { value: vec([0, 1, 0]) }, uUp: { value: vec([0, 0, 0]) }, uDown: { value: vec([0, 0, 0]) }, uHorizon: { value: vec([0, 0, 0]) },
      uPower: { value: 1 }, uNight: { value: 0 }, uHaze: { value: 0 }, uFar: { value: 1e6 }, uSee: { value: 1 },
    } });
  }
  function shineOn(uniforms, light) {
    for (const [k, v] of [['uSun', light.sun], ['uDir', light.dir], ['uUp', light.up], ['uDown', light.down], ['uHorizon', light.horizon], ['uZenith', light.zenith], ['uGround', light.ground]]) uniforms[k]?.value.set(...v);
    for (const [k, v] of [['uPower', light.power], ['uNight', light.night], ['uHaze', light.haze], ['uStars', light.stars]]) if (uniforms[k]) uniforms[k].value = v;
  }

  async function mesh(source, env = {}) {
    const s = await shape(source), mat = material(), object = new THREE.Mesh(s.geometry, mat);
    s.users++;
    shineOn(mat.uniforms, lightOf(env));
    let done = false;
    return {
      object, mini: s.mini, size: s.mini.size.map(n => n * s.mini.step), uniforms: mat.uniforms,
      light: next => shineOn(mat.uniforms, lightOf(next)),
      dispose() { if (done) return; done = true; s.users--; object.removeFromParent(); mat.dispose(); },
    };
  }

  /** Where to look: the middle of what is worth seeing, and how far away one must stand. */
  function frame(m) {
    const [w, , d] = m.size, { spawn, y0 } = m.mini, reach = Math.max(w, d);
    const x = w / 2 + (spawn[0] - w / 2) * 0.3, z = d / 2 + (spawn[2] - d / 2) * 0.3;
    return { at: [x, Math.max(y0, spawn[1] - reach * 0.04), z], reach };
  }

  /** How high the camera must stand in each of 48 directions so that no mountain is in the way. */
  function horizon({ mini }, { at: [tx, ty, tz], reach }, near) {
    const { size: [nx, ny, nz], step, y0, cells, floats } = mini, layer = nx * nz, raw = new Float32Array(TURNS), dist = reach * near;
    if (floats) return raw;                                                        // between islands there is always a way to see
    const top = (x, z) => {
      const cx = Math.floor(x / step), cz = Math.floor(z / step);
      if (cx < 0 || cz < 0 || cx >= nx || cz >= nz) return -1e3;
      let y = ny - 1;
      while (y >= 0 && !cells[cx + cz * nx + y * layer]) y--;
      return y0 + (y + 1) * step;
    };
    for (let i = 0; i < TURNS; i++) {
      const a = i / TURNS * Math.PI * 2;
      for (let r = 0.3; r <= 1.05; r += 0.05) raw[i] = Math.max(raw[i], Math.atan2(top(tx + Math.sin(a) * r * dist, tz + Math.cos(a) * r * dist) + reach * 0.02 - ty, r * dist));
    }
    const wide = raw.map((_, i) => { let m = 0; for (let k = -3; k <= 3; k++) m = Math.max(m, raw[(i + k + TURNS) % TURNS]); return m; });
    return wide.map((_, i) => { let sum = 0; for (let k = -3; k <= 3; k++) sum += wide[(i + k + TURNS) % TURNS]; return Math.min(1.2, sum / 7); });
  }

  /**
   * A living miniature in a canvas. Append .canvas to your page; it stops by itself when it leaves it for more than a moment.
   * opts: width, height (CSS pixels), source, env, canvas, sky = true (otherwise the ground is transparent), spin = 0.12 (radians per second, 0 in calm mode),
   *       turn (first angle), tilt = 0.42 (height of the camera as an angle), near = 0.62 (distance as a share of the width of the world),
   *       onReady(mini), onError(err), onDraw() right before each picture with the world in it
   * -> { canvas, set({ source, env, near, over }), drag(dx, dy), ready: Promise, stop() }     the old world stays until the new one is there
   *    near: another distance, reached after `over` seconds
   */
  function show({ width, height, source, env = {}, canvas, sky = true, spin = 0.12, turn = 0.7, tilt = 0.42, near = 0.62, onReady, onError, onDraw } = {}) {
    let now = null, wanted = 0, stopped = false, light = lightOf(env), sight = null, over = null, grow = 1, shown = false, way = null;
    const calm = () => app.ui.root.classList.contains('calm'), stage = new THREE.Group(), target = new THREE.Vector3(), first = Promise.withResolvers();
    first.promise.catch(() => {});
    const air = sky ? new THREE.ShaderMaterial({ vertexShader: SKY_VERTEX, fragmentShader: SKY_FRAGMENT, side: THREE.BackSide, depthWrite: false, uniforms: {
      uZenith: { value: vec([0, 0, 0]) }, uHorizon: { value: vec([0, 0, 0]) }, uGround: { value: vec([0, 0, 0]) }, uSun: { value: vec([0, 0, 0]) }, uDir: { value: vec([0, 1, 0]) }, uStars: { value: 0 }, uPower: { value: 1 },
    } }) : null;
    if (air) shineOn(air.uniforms, light);

    const view = app.engine.preview({ width, height, canvas, build(scene, camera) {
      scene.add(stage);
      if (air) { dome ??= new THREE.IcosahedronGeometry(1, 4); const m = new THREE.Mesh(dome, air); m.frustumCulled = false; m.renderOrder = 5; scene.add(m); }
      camera.fov = 34;
      return dt => {
        turn += calm() ? 0 : spin * dt;
        grow = Math.min(1, grow + dt * (calm() ? 20 : 2.2));
        if (way) { way.t = Math.min(1, way.t + dt / way.over); near = way.from + (way.to - way.from) * way.t * way.t * (3 - 2 * way.t); if (way.t === 1) way = null; }
        if (!now) return;
        const e = 1 - (1 - grow) ** 3, dist = sight.reach * near * (1.35 - 0.35 * e) / Math.min(1, camera.aspect * 0.75);
        stage.scale.y = 0.02 + 0.98 * e;                                          // a new world rises out of the table
        target.set(...sight.at);
        target.y = now.mini.y0 + (target.y - now.mini.y0) * stage.scale.y;
        stage.position.y = now.mini.y0 * (1 - stage.scale.y);
        const part = ((turn / (Math.PI * 2)) % 1 + 1) % 1 * TURNS, i = Math.floor(part) % TURNS, high = Math.max(tilt, over[i] + (over[(i + 1) % TURNS] - over[i]) * (part % 1));
        camera.near = sight.reach / 100;
        camera.far = sight.reach * 6;
        camera.position.set(target.x + Math.sin(turn) * Math.cos(high) * dist, target.y + Math.sin(high) * dist, target.z + Math.cos(turn) * Math.cos(high) * dist);
        camera.lookAt(target);
        camera.updateProjectionMatrix();
        onDraw?.();
      };
    } });
    // Whoever forgets to stop a picture does not pay for it for the rest of the evening.
    const watch = setInterval(() => { if (view.canvas.isConnected) shown = true; else if (shown) stop(); }, 3000);

    async function set(next = {}) {
      if (next.env) { env = next.env; light = lightOf(env); now?.light(env); if (air) shineOn(air.uniforms, light); }
      if (next.near) { if (next.over > 0) way = { from: near, to: next.near, over: next.over, t: 0 }; else { way = null; near = next.near; } }
      if (!next.source) return;
      const turnNo = ++wanted;
      try {
        const m = await mesh(next.source, env);
        if (stopped || turnNo !== wanted) { m.dispose(); return; }
        now?.dispose();
        now = m;
        sight = frame(m);
        over = horizon(m, sight, near);
        m.uniforms.uFar.value = sight.reach * near;
        if (!sky) m.uniforms.uHaze.value = 0;
        grow = next.still ? 1 : 0;
        stage.add(m.object);
        first.resolve();
        onReady?.(m.mini);
      } catch (err) { if (turnNo === wanted && !stopped) { first.reject(err); onError?.(err); } }
    }
    function stop() {
      if (stopped) return;
      stopped = true;
      clearInterval(watch);
      view.stop();
      now?.dispose();
      air?.dispose();
    }
    if (source) set({ source });
    return { canvas: view.canvas, set, stop, ready: first.promise, drag(dx, dy = 0) { turn -= dx * 0.008; tilt = Math.min(1.35, Math.max(0.08, tilt + dy * 0.005)); }, get turn() { return turn; } };
  }

  /** One picture of a world as a Blob. */
  async function still(source, env, { width, height, ...look } = {}) {
    await shape(source);
    return new Promise((resolve, reject) => {
      let asked = false;
      const v = show({ width, height, env, spin: 0, ...look, onError: err => { v.stop(); reject(err); }, onDraw() {
        if (asked) return;
        asked = true;
        setTimeout(async () => {                                                   // when it is drawn
          const blob = await app.use('core.pictures').blob(v.canvas, 'image/webp', 0.86);
          v.stop();
          if (blob) resolve(blob); else reject(new Error('The picture could not be made.'));
        });
      } });
      v.set({ source, still: true });
    });
  }

  return { mesh, show, still, lightOf };
}
