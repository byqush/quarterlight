// The end of a Raising. The finished building lies under a skin of teal light. Then, layer by layer from the ground up, the light lifts, flares warm and goes out,
// and every layer strikes a note. All browsers count from the same moment of the server's clock, so everybody sees and hears it together.
import { ORDER } from '../../../../shared/constants.js';
import { isFullShape } from '../../../../shared/cells.js';
import { TONE } from '../../shared/ids.js';
import { FALL_MS, LEAD_MS, nameList, noteOf, timeline } from '../../shared/raising.js';
import { facesOf } from './faces.js';
import { strike } from './sounds.js';

const MOST = 30000;                      // faces of light; of a larger building only every second or third face shines
const SNUG = 0.025;                      // metres between the light and the blocks
const FAR = 170;                         // from farther away one sees a glow at most
const HEARD = 90;

const VERT = /* glsl */`
attribute vec2 aWhen;                    // seconds after the start at which its layer lifts, and its own small delay
uniform float uT; uniform float uFall; uniform float uCalm; uniform float uLift;
uniform vec3 uCold; uniform vec3 uWarm;
varying vec3 vGlow; varying vec3 vN; varying vec3 vPos;
void main() {
  float t = uT - aWhen.x - aWhen.y, up = clamp(t / uFall, 0.0, 1.0), ease = 1.0 - (1.0 - up) * (1.0 - up);
  vec3 p = position + normal * (${SNUG} + ease * 0.22 * (1.0 - uCalm));
  p.y += ease * uLift * (1.0 - uCalm);
  float before = smoothstep(-1.6, -0.2, uT) * (0.2 + 0.07 * sin(uT * 5.0 - position.y * 0.9) * (1.0 - uCalm));
  float flare = t < 0.0 ? exp(t * 9.0) * 1.3 : pow(1.0 - up, 2.4) * 1.7;
  vGlow = t < 0.0 ? uCold * before + uWarm * flare : mix(uCold, uWarm, clamp(1.4 - up * 1.9, 0.0, 1.0)) * flare;
  if (up >= 1.0) p = vec3(0.0, -9999.0, 0.0);
  vPos = (modelMatrix * vec4(p, 1.0)).xyz; vN = normal;
  gl_Position = projectionMatrix * viewMatrix * vec4(vPos, 1.0);
}`;
const FRAG = /* glsl */`
varying vec3 vGlow; varying vec3 vN; varying vec3 vPos;
void main() {
  float rim = 1.0 - abs(dot(normalize(cameraPosition - vPos), normalize(vN)));
  gl_FragColor = vec4(vGlow * (0.5 + 0.8 * rim * rim), 1.0);
}`;

export function createFinale(app) {
  const { THREE, scene } = app.engine;
  let show = null;
  const calm = () => app.ui.root.classList.contains('calm');

  /** The outside of the building as one sheet of light: only faces that no neighbour covers, in their real shapes, so that a roof stays a roof. */
  function skin(clip, at, beat) {
    const [w, h, d] = clip.size, { cells } = clip, { opaque } = app.voxels.info, pos = [], nor = [], when = [], index = [], start = new Map(beat.layers.map((y, k) => [y, k * beat.step / 1000]));
    const shut = (x, y, z) => { if (x < 0 || y < 0 || z < 0 || x >= w || y >= h || z >= d) return false; const c = cells[x + w * (z + d * y)]; return c !== 0 && isFullShape(c) && opaque[c & 1023] === 1; };
    const faces = [];
    for (let y = 0, i = 0; y < h; y++) for (let z = 0; z < d; z++) for (let x = 0; x < w; x++, i++) if (cells[i]) for (const f of facesOf(cells[i])) {
      const way = f.wall < 0 ? null : f.wall % 3, side = f.wall < 3 ? 1 : -1;
      if (way === null || !shut(x + (way === 0 ? side : 0), y + (way === 1 ? side : 0), z + (way === 2 ? side : 0))) faces.push(x, y, z, f);
    }
    const each = Math.ceil(faces.length / 4 / MOST), long = Math.hypot(w, d);
    for (let k = 0; k < faces.length; k += 4 * each) {
      const x = faces[k], y = faces[k + 1], z = faces[k + 2], f = faces[k + 3], first = pos.length / 3, late = Math.hypot(x + 0.5 - w / 2, z + 0.5 - d / 2) / long * 0.25;
      for (const p of f.points) { pos.push(at[0] + x + p[0], at[1] + y + p[1], at[2] + z + p[2]); nor.push(...f.n); when.push(start.get(y) ?? 0, late); }
      for (let q = 2; q < f.points.length; q++) index.push(first, first + q - 1, first + q);
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geometry.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); geometry.setAttribute('aWhen', new THREE.Float32BufferAttribute(when, 2));
    geometry.setIndex(index);
    const material = new THREE.ShaderMaterial({
      name: 'build finale', vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      uniforms: { uT: { value: -99 }, uFall: { value: FALL_MS / 1000 * 0.9 }, uCalm: { value: 0 }, uLift: { value: 2.4 }, uCold: { value: new THREE.Color(TONE.teal) }, uWarm: { value: new THREE.Color(TONE.bulb) } },
    });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.frustumCulled = false; mesh.renderOrder = 10; mesh.name = 'build finale';
    scene.add(mesh);
    return mesh;
  }

  function stop() {
    if (!show) return;
    scene.remove(show.mesh);
    show.mesh.geometry.dispose(); show.mesh.material.dispose();
    app.voxels.emitter('build:finale', null);
    show = null;
  }

  const away = s => Math.hypot(app.player.x - s.mid[0], app.player.z - s.mid[2]) - s.wide;

  function layer(s, k) {
    const y = s.at[1] + s.beat.layers[k] + 0.5, n = s.beat.layers.length, spot = [s.mid[0], y, s.mid[2]];
    if (away(s) > HEARD) return;
    strike(app.audio, 'note', noteOf(k, n), spot, 0.95);
    if (calm()) return;
    const a = k * 2.4;                                                            // sparks wander around the building while it rises
    app.fx.burst('sparks', [s.mid[0] + Math.cos(a) * s.clip.size[0] / 2, y, s.mid[2] + Math.sin(a) * s.clip.size[2] / 2], { color: TONE.bulb, count: 9 });
  }
  function end(s) {
    if (away(s) > HEARD) return;
    const names = s.view.helpers.map(p => p.name), top = s.at[1] + s.clip.size[1];
    app.audio.play('build:chord', { at: [s.mid[0], top, s.mid[2]] });
    app.audio.play('crowd:cheer', { at: s.mid, volume: 0.55 });
    app.ui.banner(`${s.view.title} stands`, { sub: names.length ? `Raised by ${nameList(names, s.view.count - names.length, 4)}` : 'Raised together', tone: 'bulb', ms: 4400 + 500 * Math.min(4, names.length) });      // a longer list takes longer to read
    if (calm()) return;
    for (const [dx, dz] of [[0, 0], [1, 0], [0, 1], [1, 1]]) app.fx.burst('confetti', [s.at[0] + dx * s.clip.size[0], top + 0.4, s.at[2] + dz * s.clip.size[2]], { count: 40 });
  }

  app.engine.onUpdate(() => {
    if (!show) return;
    const s = show, t = app.net.now() - s.startAt, { beat, mesh } = s, n = beat.layers.length;
    if (t > beat.length + 400) { stop(); return; }
    mesh.material.uniforms.uT.value = t / 1000;
    mesh.material.uniforms.uCalm.value = calm() ? 1 : 0;
    mesh.visible = away(s) < FAR;
    const now = Math.min(n - 1, Math.floor(t / beat.step));
    // Whoever comes late hears only what is still to come, not everything at once.
    if (now > s.last) { if (now - s.last > 3) s.last = now - 1; while (s.last < now) layer(s, ++s.last); }
    if (!s.over && t >= n * beat.step) { s.over = true; end(s); }
    const high = s.at[1] + beat.layers[Math.max(0, now)] + 0.5, fade = t < 0 ? Math.max(0, 1 + t / LEAD_MS) * 0.5 : Math.max(0, 1 - Math.max(0, t - n * beat.step) / FALL_MS);
    if (performance.now() - s.lampAt > 90) {
      s.lampAt = performance.now();
      app.voxels.emitter('build:finale', [s.mid[0], Math.round(high) + 0.5, s.at[2] + s.clip.size[2] + 0.5], [14 * fade, 11 * fade, 6 * fade]);
    }
  }, ORDER.FX);

  return {
    /** view and clip of a site; startAt in ms of the server's clock. Calling it again for the same site changes nothing. */
    play(view, clip, startAt) {
      if (show?.view.id === view.id) return;
      stop();
      const beat = timeline(clip), { at } = view;
      if (app.net.now() > startAt + beat.length) return;
      show = { view, clip, at, startAt, beat, last: -1, over: false, lampAt: 0, mid: [at[0] + clip.size[0] / 2, at[1] + clip.size[1] / 2, at[2] + clip.size[2] / 2], wide: Math.max(clip.size[0], clip.size[2]) / 2, mesh: skin(clip, at, beat) };
    },
    stop,
    get playing() { return show !== null; },
  };
}
