// Your own best run once more: a pale cart that starts with you. The server wrote its way down. Only you see it, nobody can touch it, and it steps aside when you drive through it. Owner: W14.4.
import { ORDER } from '../../../../shared/constants.js';
import { CART } from '../../shared/ids.js';
import { unpackPath } from '../../shared/defs/control.js';

const NEAR = 2.6, CLEAR = 9;                 // metres to my own cart: nearer than the first it is gone, from the second on it is all there
const FADE = 1600;                           // ms after its finish
const JUMP = 14;                             // metres between two places: it was put back onto the road there
const WIDTH = 7, REST = 3;                   // numbers per place; seconds before GO from which it stands on the grid

const VERT = /* glsl */`
varying vec3 vPlace, vSide;
void main() {
  vec4 p = modelMatrix * vec4(position, 1.0);
  vPlace = p.xyz;
  vSide = mat3(modelMatrix) * normal;
  gl_Position = projectionMatrix * viewMatrix * p;
}`;
const FRAG = /* glsl */`
uniform vec3 uColor;
uniform float uThere;
varying vec3 vPlace, vSide;
void main() {
  float edge = 1.0 - abs(dot(normalize(vSide), normalize(cameraPosition - vPlace)));
  gl_FragColor = vec4(mix(uColor, vec3(1.0), 0.55) * (0.45 + 0.9 * edge * edge), (0.1 + 0.5 * edge * edge) * uThere);
}`;

/** Takes the trembling of the line out of a way: every place moves a little towards the middle of its neighbours. */
function smooth(way) {
  const n = way.length / WIDTH, old = way.slice();
  for (let i = 1; i < n - 1; i++) {
    const a = (i - 1) * WIDTH, b = i * WIDTH, c = (i + 1) * WIDTH;
    if (Math.hypot(old[b] - old[a], old[b + 1] - old[a + 1], old[b + 2] - old[a + 2]) > JUMP || Math.hypot(old[c] - old[b], old[c + 1] - old[b + 1], old[c + 2] - old[b + 2]) > JUMP) continue;
    for (let j = 0; j < 3; j++) way[b + j] = old[b + j] * 0.5 + (old[a + j] + old[c + j]) * 0.25;
  }
  return way;
}

export function createGhost(race) {
  const { app } = race, { engine } = app, { THREE } = engine, ways = new Map();
  const uniforms = { uColor: { value: new THREE.Color('#38d6c4') }, uThere: { value: 0 } }, qa = new THREE.Quaternion(), qb = new THREE.Quaternion();
  let object = null, mat = null, look = '', playing = null;

  function drop() {
    if (!object) return;
    object.removeFromParent();
    object.traverse(o => o.geometry?.dispose());
    mat.dispose();
    object = mat = null; look = '';
  }
  /** The cart one drives today, as light, in one or two draw calls. */
  function make() {
    const me = app.store.get('me')?.id, now = app.ents.all(CART).find(e => e.owner === me)?.state.look ?? null, key = JSON.stringify(now);
    if (object && key === look) return;
    drop();
    const model = race.garage.model?.(now);
    if (!model) return;
    object = app.props.kit.join(model.object);
    model.dispose?.();
    mat = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
    object.traverse(o => { if (o.isMesh) { o.material = mat; o.castShadow = false; o.renderOrder = 6; } });
    object.name = 'race: ghost of the best run';
    object.visible = false;
    engine.scene.add(object);
    look = key;
    if (now?.glow) uniforms.uColor.value.set(now.glow);
  }

  engine.onUpdate(() => {
    if (!playing || !object) return;
    const { way, count, step, startAt } = playing, at = (race.now() - startAt) / step, late = (at - (count - 1)) * step;
    if (at * step < -REST * 1000 || late > FADE) { object.visible = false; if (late > FADE) playing = null; return; }
    const t = Math.max(0, at), i = Math.min(count - 2, Math.floor(t)), a = i * WIDTH, b = a + WIDTH, whole = Math.min(1, t - i);
    const dx = way[b] - way[a], dy = way[b + 1] - way[a + 1], dz = way[b + 2] - way[a + 2], f = Math.hypot(dx, dy, dz) > JUMP ? Math.round(whole) : whole;
    object.position.set(way[a] + dx * f, way[a + 1] + dy * f, way[a + 2] + dz * f);
    object.quaternion.copy(qa.set(way[a + 3], way[a + 4], way[a + 5], way[a + 6]).normalize()).slerp(qb.set(way[b + 3], way[b + 4], way[b + 5], way[b + 6]).normalize(), f);
    const c = race.drive.active ? race.drive.drawn : app.player, d = Math.hypot(object.position.x - c.x, object.position.y - c.y, object.position.z - c.z);
    uniforms.uThere.value = Math.min(1, Math.max(0, (d - NEAR) / (CLEAR - NEAR))) * (late > 0 ? 1 - late / FADE : 1);
    object.visible = uniforms.uThere.value > 0.01;
  }, ORDER.ENTITIES + 20);

  return {
    /** What the server sent: { track, step, path }. */
    learn({ track, step, path }) {
      const way = smooth(unpackPath(path)), count = way.length / WIDTH;
      if (count >= 2) ways.set(track, { way, count, step });
    },
    /** Lets it drive from startAt, a time of the server. False when there is no best run yet. */
    run(track, startAt) {
      const w = ways.get(track);
      playing = null;
      if (object) object.visible = false;
      if (!w) return false;
      make();
      if (object) playing = { ...w, startAt };
      return !!object;
    },
    stop() { playing = null; if (object) object.visible = false; },
    clear() { playing = null; ways.clear(); drop(); },
    get on() { return !!object?.visible; },
    get at() { return object ? object.position : null; },
  };
}
