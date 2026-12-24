// You, on your best day: a pale figure that runs your best run again. It is made of light, casts no shadow, and steps aside when you stand in it. Owner: W03.5.
import { FLAGS, MODES } from '../../../../shared/constants.js';
import { FLIGHT, unpackPath } from '../../shared/defs/course.js';

const CLOSE = 1.4, CLEAR = 4.5;          // metres: nearer than the first it is gone, from the second on it is all there
const FADE_OUT = 1400;                   // ms after its last step

const FRAG = /* glsl */`
uniform vec3 uGhost;
uniform float uThere;
varying vec3 vWorld, vNormal3;
void main() {
  float edge = 1.0 - abs(dot(normalize(vNormal3), normalize(cameraPosition - vWorld)));
  float line = 0.85 + 0.15 * sin(vWorld.y * 70.0);
  gl_FragColor = vec4(mix(uGhost, vec3(1.0), 0.45) * (0.5 + 1.1 * edge * edge) * line, (0.13 + 0.62 * edge * edge) * uThere);
}`;

export function createGhost(app) {
  const { engine } = app, { THREE } = engine, paths = new Map();
  let figure = null, look = '', skins = [], playing = null;

  /** The figure keeps its bones and its movements and only gets another skin. */
  function dress() {
    skins = [];
    figure.object.traverse(o => {
      if (!o.isMesh || !o.material?.uniforms?.uBones) return;
      const old = o.material, mat = new THREE.ShaderMaterial({ vertexShader: old.vertexShader, fragmentShader: FRAG, uniforms: { ...old.uniforms, uGhost: { value: new THREE.Color('#ffffff') }, uThere: { value: 0 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
      o.material = mat;
      o.castShadow = false;
      o.renderOrder = 6;
      skins.push(mat);
    });
  }
  function drop() {
    figure?.dispose();
    for (const m of skins) m.dispose();
    figure = null; look = ''; skins = [];
  }
  function make() {
    const me = app.store.get('me'), key = JSON.stringify([me?.avatar, me?.name]);
    if (figure && key === look) return;
    drop();
    look = key;
    figure = app.avatars.create(me?.avatar ?? null, { name: me?.name });
    engine.scene.add(figure.object);
    figure.object.name = 'ghost of the best run';
    dress();
  }

  const motion = { mode: 'walk', speed: 0, vy: 0, flags: 0, yaw: 0, pitch: 0 };
  function hide() { if (figure) figure.visible(false); }

  engine.onUpdate(dt => {
    if (!playing) return;
    const { path, step, startedAt, count } = playing, t = (app.net.now() - startedAt) / step, late = (t - (count - 1)) * step;
    if (t < 0 || late > FADE_OUT || !skins.length) { hide(); return; }
    const i = Math.min(count - 2, Math.floor(t)), k = Math.min(1, t - i), a = i * 5, b = a + 5, o = figure.object.position, whole = step / 1000;
    const dx = path[b] - path[a], dy = path[b + 1] - path[a + 1], dz = path[b + 2] - path[a + 2], jump = Math.hypot(dx, dy, dz) > 6;       // it fell, and stood in the gate again
    const f = jump ? (k < 0.5 ? 0 : 1) : k;
    o.set(path[a] + dx * f, path[a + 1] + dy * f, path[a + 2] + dz * f);
    let turn = (path[b + 3] - path[a + 3]) % (Math.PI * 2);
    if (turn > Math.PI) turn -= Math.PI * 2; else if (turn < -Math.PI) turn += Math.PI * 2;
    motion.mode = MODES[path[a + 4]] ?? 'walk';
    motion.speed = jump || late > 0 ? 0 : Math.hypot(dx, dz) / whole;
    motion.vy = jump || late > 0 ? 0 : dy / whole;
    motion.yaw = path[a + 3] + turn * k;
    motion.flags = (motion.mode === 'walk' ? FLAGS.GROUND : 0) | (motion.speed > 0.4 ? FLAGS.MOVING : 0) | (motion.speed > 6 ? FLAGS.SPRINT : 0);
    figure.object.rotation.y = motion.yaw;
    figure.visible(true);
    figure.motion(motion);
    figure.update(dt);
    const eye = engine.camera.position, d = Math.min(Math.hypot(eye.x - o.x, eye.y - o.y - 1, eye.z - o.z), Math.hypot(app.player.x - o.x, app.player.y - o.y, app.player.z - o.z) + 0.6);
    const there = Math.min(1, Math.max(0, (d - CLOSE) / (CLEAR - CLOSE))) * (late > 0 ? 1 - late / FADE_OUT : 1);
    for (const m of skins) m.uniforms.uThere.value = there;
  }, 420);

  return {
    /** What the server sent: { course, step, path }. It may come a moment after the start. */
    learn({ course, step, path }) {
      const flat = unpackPath(path);
      if (flat.length >= 10) paths.set(course, { path: flat, step, count: flat.length / 5 });
    },
    /** Lets it run from startedAt, a time of the server. */
    run(course, startedAt) {
      const p = paths.get(course);
      if (!p) { playing = null; hide(); return false; }
      make();
      for (const m of skins) m.uniforms.uGhost.value.set(FLIGHT[course].color);
      playing = { ...p, course, startedAt };
      return true;
    },
    stop() { playing = null; hide(); },
    /** Nothing of a world stays when it is left. */
    clear() { playing = null; paths.clear(); drop(); },
    get on() { return playing !== null; },
    get at() { return playing && figure ? figure.object.position : null; },
  };
}
