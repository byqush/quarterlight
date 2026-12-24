// The board of bulbs over the counter: 2,000 lamps in one picture. While nothing happens it tells what is true, who holds which machine;
// during a light show three letters fill it. Owner: W16.5.
import { STATE } from '../../shared/ids.js';
import { GAMES, gameOf } from '../../shared/games/index.js';
import { BULBS } from '../../shared/defs/hall.js';
import { points } from '../lib.js';

const { cols, rows, step } = BULBS;
const STAYS_MS = 3800, TURN_MS = 420;                  // how long a line stays, and how long the bulbs take to become the next one
const KEEP_MS = 45000;                                 // for so long a new record comes round again and again
const FONT = '400 16px VT323', BIG = '400 23px Bungee';

const VERT = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';
// Every bulb: a small round lamp of its own strength, a faint glass when it is dark, and a little light on the board around it.
const FRAG = `
uniform sampler2D uOn, uNext; uniform vec2 uCount; uniform float uMix, uPower; uniform vec3 uTone; varying vec2 vUv;
void main() {
  vec2 cell = vUv * uCount, at = (floor(cell) + 0.5) / uCount, p = fract(cell) - 0.5;
  float r = length(p), soft = max(fwidth(cell.x), 0.02), way = smoothstep(at.x - 0.12, at.x, uMix * 1.12);
  float on = mix(texture2D(uOn, at).r, texture2D(uNext, at).r, way);
  float disc = smoothstep(0.36 + soft, 0.36 - soft, r), core = smoothstep(0.3, 0.0, r);
  vec3 dark = vec3(0.012, 0.011, 0.02), glass = vec3(0.05, 0.04, 0.045);
  vec3 lit = mix(uTone, vec3(1.0, 0.93, 0.78), core * 0.55) * uPower;
  vec3 c = mix(dark, glass, disc) + on * (lit * disc + uTone * 0.16 * (1.0 - r));
  gl_FragColor = vec4(mix(c, dark + on * lit * 0.42, smoothstep(0.45, 1.1, soft)), 1.0);     // from far away a bulb is smaller than a dot of the screen
}`;

export function createBoard(arcade) {
  const { app } = arcade, { THREE } = app.engine;
  const canvas = Object.assign(document.createElement('canvas'), { width: cols, height: rows }), g = canvas.getContext('2d', { willReadFrequently: true });
  const texture = () => { const t = new THREE.DataTexture(new Uint8Array(cols * rows), cols, rows, THREE.RedFormat, THREE.UnsignedByteType); t.magFilter = t.minFilter = THREE.NearestFilter; t.unpackAlignment = 1; t.needsUpdate = true; return t; };
  const bulb = new THREE.Color('#ffc25e'), rose = new THREE.Color('#ff4f7b');
  let view = null, line = 0, shownAt = 0, words = '', news = null, show = null, drawn = '';

  /** Paints with a pen and reads which bulbs are touched. The first row of a texture is the lowest one. */
  function fill(tex, paint) {
    g.clearRect(0, 0, cols, rows);
    g.fillStyle = '#ffffff'; g.textAlign = 'center'; g.textBaseline = 'alphabetic';
    paint(g);
    const seen = g.getImageData(0, 0, cols, rows).data, { data } = tex.image;
    for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) data[(rows - 1 - y) * cols + x] = seen[(y * cols + x) * 4 + 3] > 105 ? 255 : 0;
    tex.needsUpdate = true;
  }
  const write = text => pen => { pen.font = FONT; pen.fillText(text, cols / 2, 15); };

  /** What the board has to say, in turn. Only what is so. */
  function lines() {
    const tops = app.store.get('state')?.[STATE.tops] ?? {}, out = ['YOU\'VE GOT NEXT'];
    if (news && performance.now() - news.at < KEEP_MS) return [`NEW ${news.initials} ${points(news.score)}`, news.title];
    for (const { id, title } of GAMES) if (tops[id]) out.push(title, `${tops[id].initials} ${points(tops[id].score)}`);
    return out;
  }

  function turn(now) {
    const { uniforms: u } = view.mat, all = lines();
    line = (line + 1) % all.length;
    if (all[line] === words) return;
    [u.uOn.value, u.uNext.value] = [u.uNext.value, u.uOn.value];
    words = all[line];
    fill(u.uNext.value, write(words));
    u.uMix.value = 0;
    shownAt = now;
  }

  /** The letters one after the other, then together, with lamps running along both edges. */
  function celebrate(now) {
    const { uniforms: u } = view.mat, t = now - show.at, n = Math.max(0, Math.min(3, Math.floor((t - 700) / 450) + 1)), beat = show.steady ? 0 : Math.floor(t / 125), key = `${n}|${beat}`;
    u.uTone.value.copy(show.steady || Math.floor(t / 500) % 2 === 0 ? bulb : rose);
    if (key === drawn) return;
    drawn = key;
    fill(u.uNext.value, pen => {
      pen.font = BIG;
      for (let i = 0; i < n; i++) pen.fillText(show.initials[i] ?? '', cols / 2 + (i - 1) * 26, 18);
      for (let x = 0; x < cols; x++) if ((x + beat) % 4 === 0 && Math.abs(x - cols / 2) > 42) { pen.fillRect(x, 0, 1, 1); pen.fillRect(cols - 1 - x, rows - 1, 1, 1); pen.fillRect(x, 5, 1, 1); pen.fillRect(cols - 1 - x, rows - 6, 1, 1); }
    });
    u.uMix.value = 1;
  }

  const model = {
    build(kit) {
      const w = cols * step, h = rows * step, brass = kit.mat({ color: '#a87c38', rough: 0.35, metal: 0.8 }), dark = kit.mat({ color: '#15111d', rough: 0.7 });
      const frame = kit.join(kit.group(
        kit.box(w + 0.5, h + 0.5, 0.14, dark, [0, h / 2 + 0.25, 0.07]),
        ...[0.12, h + 0.38].map(y => kit.box(w + 0.5, 0.14, 0.24, brass, [0, y, 0.12])), ...[-1, 1].map(s => kit.box(0.14, h + 0.4, 0.24, brass, [s * (w / 2 + 0.18), h / 2 + 0.25, 0.12]))));
      const mat = new THREE.ShaderMaterial({
        name: 'arcade.bulbs', vertexShader: VERT, fragmentShader: FRAG,
        uniforms: { uOn: { value: texture() }, uNext: { value: texture() }, uCount: { value: new THREE.Vector2(cols, rows) }, uMix: { value: 1 }, uPower: { value: 1.7 }, uTone: { value: bulb.clone() } },
      });
      const face = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
      face.position.set(0, h / 2 + 0.25, 0.15);
      const out = kit.group(frame, face);
      out.userData.bulbs = { mat, face };
      return out;
    },
    update(v) {
      const now = performance.now(), { bulbs } = v.userData;
      if (view !== bulbs) { view = bulbs; words = ''; shownAt = 0; line = -1; }
      if (show) { celebrate(now); return; }
      const { uMix } = bulbs.mat.uniforms;
      if (now - shownAt > STAYS_MS) turn(now);
      if (uMix.value < 1) uMix.value = arcade.calm() ? 1 : Math.min(1, (now - shownAt) / TURN_MS);
    },
    dispose(v) {
      const { mat, face } = v.userData.bulbs;
      if (view?.mat === mat) view = null;
      mat.uniforms.uOn.value.dispose(); mat.uniforms.uNext.value.dispose(); mat.dispose(); face.geometry.dispose();
    },
  };

  return {
    model,
    /** Three letters take the board until stop(). r: the message arcade.record. */
    start(r) { drawn = ''; show = { at: performance.now(), initials: r.initials, steady: arcade.calm() || !arcade.flashes() }; news = { at: performance.now(), initials: r.initials, score: r.score, title: gameOf(r.game)?.title ?? '' }; },
    stop() { show = null; words = ''; line = -1; shownAt = 0; view?.mat.uniforms.uTone.value.copy(bulb); },
    /** Another world, another evening. */
    forget() { show = null; news = null; },
  };
}
