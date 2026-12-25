// The stage of the mirror room: a figure on a turntable in front of a velvet curtain and a ring of bulbs. One preview of the engine draws it.
import { byTouch } from '../parts.js';

const FOV = 24, READY = 1.8;                         // degrees; height of a figure of size 1 in metres
// Where the camera looks: height of the centre, how many metres of height are seen, turn of the figure (0 looks into the camera).
const VIEWS = {
  full: [0.88, 2.42, 0.32], face: [1.575, 0.76, 0.16], hair: [1.6, 0.98, 0.5], hat: [1.66, 0.94, 0.42], neck: [1.3, 0.86, 0.22], top: [1.14, 1.3, 0.36], outer: [1.0, 1.7, 0.42],
  hands: [0.86, 1.3, 0.5], held: [0.86, 1.4, 0.6], bottom: [0.56, 1.4, 0.36], shoes: [0.2, 0.8, 0.8], back: [1.06, 1.5, Math.PI - 0.55],
};
const RING = 0.93, RING_Y = 1.0, BULBS = 26;         // the ring of bulbs behind the figure, metres
const HOLD = 2600;                                   // ms between two reactions, so quick choosing does not make the figure twitch

/** Small moves of somebody who looks at new things in a mirror. They are private to this room and in no wheel. */
export function registerMoves(app) {
  const { B, SMILE, BROW, ANKLE, add, handTo, footTo, swell, ramp } = app.avatars.pose, { sin } = Math;
  const move = (id, ms, run) => app.avatars.emote(`avatars:mirror-${id}`, { title: 'Mirror', ms, run });
  move('face', 1900, (p, t) => { const w = swell(t, 1.9, 0.3); add(p, B.head, 0.03 * w, sin(t * 3.4) * 0.42 * w, sin(t * 3.4) * 0.09 * w); });
  move('hat', 1700, (p, t, s) => {
    const w = swell(t, 1.7, 0.35);
    handTo(p, s, 1, 0.24 - 0.09 * w, 0.95 + 0.72 * w, -0.1 - 0.1 * w, 0.9, -0.3, 0.2);
    add(p, B.head, -0.1 * w, -0.14 * w, 0.06 * w); p[SMILE] = w;
  });
  move('top', 1800, (p, t, s) => {
    const w = swell(t, 1.8, 0.35), tug = sin(t * 7) * 0.02 * w;
    for (const side of [1, -1]) handTo(p, s, side, 0.22 - 0.12 * w, 0.92 + 0.25 * w + tug, -0.08 - 0.14 * w, 0.95, -0.4, 0.3);
    add(p, B.chest, 0.1 * w); add(p, B.head, 0.04 * w, sin(t * 3) * 0.16 * w); p[SMILE] = w; p[BROW] = 0.4 * w;
  });
  move('legs', 1900, (p, t, s) => {
    const w = swell(t, 1.9, 0.35), side = t < 0.95 ? 1 : -1, up = ramp(0, 0.3, t % 0.95) * (1 - ramp(0.55, 0.9, t % 0.95));
    footTo(p, s, side, 0.13, ANKLE + 0.1 * up, -0.17 * up, 0.35 * up); footTo(p, s, -side, 0.11, ANKLE, 0);
    add(p, B.head, -0.42 * w, side * 0.12 * w); add(p, B.chest, -0.08 * w); p[SMILE] = w * 0.8;
  });
  move('back', 1800, (p, t) => { const w = swell(t, 1.8, 0.4); add(p, B.chest, 0, 0.36 * w); add(p, B.head, 0, 0.62 * w); p[SMILE] = w * 0.6; });
  move('all', 1700, (p, t, s) => {
    const w = swell(t, 1.7, 0.35);
    for (const side of [1, -1]) handTo(p, s, side, 0.26 + 0.2 * w, 0.85 + 0.12 * w, -0.06 - 0.08 * w, 0.8, -0.3, 0.6);
    add(p, B.head, -0.22 * w * (1 - ramp(0.8, 1.1, t)), sin(t * 4) * 0.12 * w); p[SMILE] = w;
  });
}
const MOVES = { face: 'face', hair: 'face', neck: 'face', hat: 'hat', top: 'top', outer: 'top', hands: 'all', held: 'all', bottom: 'legs', shoes: 'legs', back: 'back', full: 'all' };

function painted(THREE, size, paint) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  paint(c.getContext('2d'), size);
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  return map;
}
/** Light added on top of the picture, without making it more see-through. */
const haze = (THREE, map, color) => new THREE.MeshBasicMaterial({
  map, color, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
});

/** Velvet in deep folds, on a wide arc behind the figure. The folds are darker where they turn away. */
function curtain(THREE) {
  const g = new THREE.PlaneGeometry(1, 1, 260, 7), at = g.attributes.position, tint = new Float32Array(at.count * 3), c = new THREE.Color(), deep = new THREE.Color('#12040d'), red = new THREE.Color('#6a1430');
  for (let i = 0; i < at.count; i++) {
    const u = at.getX(i), v = at.getY(i) + 0.5, a = u * 2.3, fold = Math.sin(u * 128) * 0.6 + Math.sin(u * 128 * 0.37 + 1.3) * 0.4, r = 2.7 - fold * (0.075 + 0.02 * (1 - v));
    at.setXYZ(i, Math.sin(a) * r, v * 3.6 - 0.02, 1.15 - Math.cos(a) * r);
    c.copy(deep).lerp(red, Math.max(0, 0.42 + fold * 0.5) * (0.35 + 0.65 * Math.min(1, v * 1.5))).toArray(tint, i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(tint, 3));
  g.computeVertexNormals();
  return g;
}

function paintTable(g, n) {
  const m = n / 2, arc = (r, w, c) => { g.beginPath(); g.arc(m, m, r * m, 0, 7); g.lineWidth = w * m; g.strokeStyle = c; g.stroke(); };
  g.fillStyle = '#2c2440'; g.fillRect(0, 0, n, n);
  for (let i = 0; i < 900; i++) {                                              // terrazzo
    const x = (Math.sin(i * 12.9898) * 43758.5453) % 1, y = (Math.sin(i * 78.233) * 24634.6345) % 1;
    g.fillStyle = ['#51446a', '#7a5a62', '#3b3157', '#8d7a86'][i % 4];
    g.fillRect(Math.abs(x) * n, Math.abs(y) * n, 2 + (i % 4), 2 + (i % 3));
  }
  arc(0.93, 0.05, '#c98b3a'); arc(0.62, 0.025, '#c98b3a');
  g.strokeStyle = '#c98b3a'; g.lineWidth = 0.03 * m;                           // the small window that gave the place its name
  g.strokeRect(m * 0.68, m * 0.68, m * 0.64, m * 0.64);
  g.beginPath(); g.moveTo(m, m * 0.68); g.lineTo(m, m * 1.32); g.moveTo(m * 0.68, m); g.lineTo(m * 1.32, m); g.stroke();
  g.fillStyle = '#e8b04a'; g.fillRect(m * 1.03, m * 1.03, m * 0.25, m * 0.25);
  for (let i = 0; i < 24; i++) { const a = i / 24 * Math.PI * 2; g.fillStyle = i % 6 ? '#8a6330' : '#ffd27a'; g.beginPath(); g.arc(m + Math.cos(a) * m * 0.78, m + Math.sin(a) * m * 0.78, m * 0.022, 0, 7); g.fill(); }
}

function scenery(app) {
  const { THREE } = app.engine, mat = o => app.engine.material(o), group = new THREE.Group(), table = new THREE.Group(), maps = [];
  const put = (parent, geometry, material, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(geometry, material); m.position.set(x, y, z); parent.add(m); return m; };
  const paint = (size, fn) => { const map = painted(THREE, size, fn); maps.push(map); return map; };

  put(group, curtain(THREE), mat({ vertexColors: true, rough: 1, rim: 0.35, side: THREE.DoubleSide }));
  const boards = paint(512, (g, n) => {
    for (let i = 0; i < 8; i++) { g.fillStyle = ['#1c121c', '#181019', '#21151e', '#150e15'][(i * 3) % 4]; g.fillRect(i * n / 8, 0, n / 8, n); g.fillStyle = '#120b14'; g.fillRect(i * n / 8, 0, 3, n); g.fillRect(i * n / 8, ((i * 197) % n), n / 8, 3); }
  });
  boards.wrapS = boards.wrapT = THREE.RepeatWrapping;
  boards.repeat.set(4, 4);
  put(group, new THREE.PlaneGeometry(9, 9).rotateX(-Math.PI / 2), mat({ map: boards, rough: 0.45, rim: 0 }));

  // the turntable: its top turns, so its pattern turns with the figure
  const brass = mat({ color: '#b9813a', rough: 0.35, metal: 0.7 }), dark = mat({ color: '#241a38', rough: 0.5 });
  put(group, new THREE.CylinderGeometry(0.74, 0.8, 0.07, 48), dark, 0, 0.035);
  put(group, new THREE.TorusGeometry(0.7, 0.018, 8, 64).rotateX(Math.PI / 2), brass, 0, 0.075);
  put(table, new THREE.CylinderGeometry(0.68, 0.7, 0.04, 48), dark, 0, 0.09);
  put(table, new THREE.CircleGeometry(0.675, 48).rotateX(-Math.PI / 2), mat({ map: paint(512, paintTable), rough: 0.4, rim: 0 }), 0, 0.111);
  const shade = put(table, new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, map: paint(128, (g, n) => {
    const r = g.createRadialGradient(n / 2, n / 2, 0, n / 2, n / 2, n / 2);
    r.addColorStop(0, 'rgba(6,3,10,0.8)'); r.addColorStop(0.45, 'rgba(6,3,10,0.5)'); r.addColorStop(1, 'rgba(6,3,10,0)');
    g.fillStyle = r; g.fillRect(0, 0, n, n);
  }) }), 0, 0.114);
  shade.scale.set(0.72, 1, 0.62);

  // the ring of bulbs, all of them one mesh, and their haze as one picture
  const back = -0.62, lamp = mat({ color: '#ffd9a0', glow: true, glowPower: 1, rough: 0.4 }), one = new THREE.SphereGeometry(0.034, 20, 12), bulbs = new THREE.InstancedMesh(one, lamp, BULBS), m = new THREE.Matrix4();
  for (let i = 0; i < BULBS; i++) { const a = (i + 0.5) / BULBS * Math.PI * 2; bulbs.setMatrixAt(i, m.makeTranslation(Math.sin(a) * RING, RING_Y + Math.cos(a) * RING, back + 0.05)); }
  bulbs.frustumCulled = false;
  group.add(bulbs);
  const hoop = put(group, new THREE.TorusGeometry(RING, 0.05, 10, 72), mat({ color: '#3a1c2c', rough: 0.4, metal: 0.3 }), 0, RING_Y, back);
  hoop.scale.z = 0.6;
  put(group, new THREE.TorusGeometry(RING + 0.055, 0.012, 6, 72), brass, 0, RING_Y, back + 0.01);
  put(group, new THREE.TorusGeometry(RING - 0.055, 0.012, 6, 72), brass, 0, RING_Y, back + 0.01);
  const glow = haze(THREE, paint(512, (g, n) => {
    const m2 = n / 2, k = m2 / 1.25;
    g.fillStyle = '#000'; g.fillRect(0, 0, n, n);
    g.globalCompositeOperation = 'lighter';
    for (let i = 0; i < BULBS; i++) {
      const a = (i + 0.5) / BULBS * Math.PI * 2, x = m2 + Math.sin(a) * RING * k, y = m2 - Math.cos(a) * RING * k, r = g.createRadialGradient(x, y, 0, x, y, 0.24 * k);
      r.addColorStop(0, 'rgb(255,190,110)'); r.addColorStop(0.16, 'rgb(214,120,56)'); r.addColorStop(0.45, 'rgb(96,42,22)'); r.addColorStop(1, 'rgb(0,0,0)');
      g.fillStyle = r; g.fillRect(x - 0.24 * k, y - 0.24 * k, 0.48 * k, 0.48 * k);
    }
  }), '#ffffff');
  put(group, new THREE.PlaneGeometry(2.5, 2.5), glow, 0, RING_Y, back + 0.09);

  group.add(table);
  return {
    group, table,
    /** power 1 is the normal light of the ring. */
    light(power) { lamp.glowPower = power; glow.color.setScalar(0.55 + power * 0.45); },
    dispose() { app.engine.dispose(group); bulbs.dispose(); for (const map of maps) map.dispose(); },
  };
}

/**
 * Returns { el, shown, set(look), focus(view), react(view), turn(radians), dispose() }. shown: a promise, kept as soon as the figure can be seen.
 * name: for people who have not chosen a look. hint: says how to turn the figure. label: what a screen reader calls the picture.
 */
export function createStage(app, { look, name, hint = true, label = 'You, on a turntable. Left and right turn, up and down come closer.' }) {
  const { h } = app.ui, { THREE } = app.engine, canvas = h('canvas.avatars-mirror-canvas', { style: { width: '100%', height: '100%' } }), el = h('div.avatars-mirror-stage', { tabindex: '0', role: 'img', 'aria-label': label }, canvas, h('i.avatars-mirror-shade', { 'aria-hidden': 'true' }),
    hint && app.input.device !== 'pad' ? h('p.avatars-mirror-hint', { 'aria-hidden': 'true' }, byTouch(app) ? 'Drag to turn, pinch to come closer' : 'Drag to turn, wheel to come closer') : null);
  const room = scenery(app), figure = app.avatars.create(look, { name }), calm = () => app.ui.root.classList.contains('calm');
  const now = { y: VIEWS.full[0], span: VIEWS.full[1], turn: VIEWS.full[2] - (calm() ? 0 : 1.6) }, goal = { y: now.y, span: now.span, turn: VIEWS.full[2] };
  const still = { mode: 'walk', speed: 0, vy: 0, flags: 1, yaw: Math.PI, pitch: 0 };
  let view = null, size = '', timer = 0, near = 0, spin = 0, drag = null, pulse = 0, reacted = -Infinity, place = 'full', gone = false;
  const shown = Promise.withResolvers();

  figure.object.rotation.y = Math.PI;                // figures look towards -Z, the camera stands at +Z
  figure.object.position.y = 0.112;
  figure.motion(still);
  room.table.add(figure.object);

  /** Mixes the wanted view with the face (near > 0) or with the whole figure (near < 0). */
  function aim() {
    const [y, span] = VIEWS[place], [y2, span2] = near > 0 ? VIEWS.face : VIEWS.full, k = Math.min(1, Math.abs(near)), tall = figure.height / READY;
    goal.y = (y + (y2 - y) * k) * (place === 'full' && k < 1 ? 1 : 1 + (tall - 1) * 0.9);
    goal.span = (span + (span2 - span) * k) * (span + (span2 - span) * k > 2 ? Math.max(1, tall) : 1);
  }
  function focus(next, { turn = true } = {}) {
    place = VIEWS[next] ? next : 'full';
    el.classList.toggle('is-near', place !== 'full');
    near = 0;
    spin = 0;
    if (turn) { const want = VIEWS[place][2]; goal.turn = want + Math.round((now.turn - want) / (Math.PI * 2)) * Math.PI * 2; }       // the short way round
    aim();
  }
  function zoom(by) { near = Math.max(-1, Math.min(1, near + by)); known(); aim(); }
  function turn(by) { goal.turn += by; known(); }
  /** Whoever has done it once needs no sentence about it any more. */
  const known = () => el.classList.add('is-known');

  function frame(camera, dt) {
    const k = calm() ? 1 : 1 - Math.exp(-dt * 6.5);
    if (!drag && Math.abs(spin) > 0.02) { goal.turn += spin * dt; spin *= Math.exp(-dt * 3.2); }
    now.y += (goal.y - now.y) * k; now.span += (goal.span - now.span) * k; now.turn += (goal.turn - now.turn) * (drag ? 1 : k);
    room.table.rotation.y = now.turn;
    pulse *= Math.exp(-dt * 3.4);
    room.light(1 + pulse * 0.9);
    const wide = Math.max(1, 0.86 / camera.aspect), far = now.span * wide / 2 / Math.tan(FOV * Math.PI / 360);
    camera.position.set(0, now.y + 0.112 + now.span * 0.05, far);
    camera.lookAt(0, now.y + 0.09, 0);
    figure.update(dt);
  }

  function draw() {
    if (gone) return;
    const w = Math.round(el.clientWidth), hi = Math.round(el.clientHeight), key = `${w}x${hi}`;
    if (w < 40 || hi < 40 || key === size) return;
    size = key;
    view?.stop();
    view = app.engine.preview({ width: w, height: hi, canvas, build(scene, camera) {
      camera.fov = FOV; camera.near = 0.2; camera.far = 20; camera.aspect = w / hi;
      scene.add(room.group);
      frame(camera, 0);
      let pictures = 0;
      return dt => { frame(camera, dt); if (++pictures === 2) shown.resolve(); };       // the second picture begins: the first one is on the page
    } });
  }
  // the size stands on the canvas itself: the engine would otherwise write its first size there, and the picture would not follow the window
  const sizes = new ResizeObserver(() => { clearTimeout(timer); timer = setTimeout(draw, size ? 140 : 0); });
  sizes.observe(el);

  // One finger or the mouse turns the figure, two fingers bring it closer.
  const fingers = new Map();
  let apart = 0;
  const spread = () => { const [a, b] = fingers.values(); return Math.hypot(a.x - b.x, a.y - b.y); };
  el.addEventListener('pointerdown', e => {
    if (e.button || fingers.size > 1) return;
    el.setPointerCapture(e.pointerId);
    fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (fingers.size === 2) { apart = spread(); drag = null; spin = 0; return; }
    drag = { x: e.clientX, y: e.clientY, at: e.timeStamp };
    spin = 0;
    el.classList.add('is-held');
  });
  el.addEventListener('pointermove', e => {
    const finger = fingers.get(e.pointerId);
    if (finger) { finger.x = e.clientX; finger.y = e.clientY; }
    if (fingers.size === 2) { const d = spread(); zoom((d - apart) / Math.max(120, Math.min(el.clientWidth, el.clientHeight)) * 1.6); apart = d; return; }
    if (!drag) return;
    const dx = e.clientX - drag.x, dt = Math.max(1, e.timeStamp - drag.at) / 1000;
    turn(dx * 0.0095);
    spin = spin * 0.6 + Math.max(-9, Math.min(9, dx * 0.0095 / dt)) * 0.4;
    drag.x = e.clientX; drag.at = e.timeStamp;
  });
  const let_go = e => {
    if (!fingers.delete(e.pointerId)) return;
    if (fingers.size) { const [rest] = fingers.values(); drag = { x: rest.x, y: rest.y, at: e.timeStamp }; return; }       // the finger that stays goes on turning
    if (!drag) return;
    if (e.timeStamp - drag.at > 80) spin = 0;
    drag = null;
    el.classList.remove('is-held');
  };
  el.addEventListener('pointerup', let_go);
  el.addEventListener('pointercancel', let_go);
  el.addEventListener('wheel', e => { e.preventDefault(); zoom(-Math.sign(e.deltaY) * 0.18); }, { passive: false });
  el.addEventListener('keydown', e => {
    const act = { ArrowLeft: () => turn(-0.4), ArrowRight: () => turn(0.4), ArrowUp: () => zoom(0.25), ArrowDown: () => zoom(-0.25), Home: () => focus('full') }[e.key];
    if (!act || e.ctrlKey || e.altKey || e.metaKey) return;
    e.preventDefault();
    e.stopPropagation();                             // otherwise the arrows walk to the next button
    act();
  });

  return {
    el, focus, turn, shown: shown.promise,
    set(next) { figure.recipe(next); aim(); },
    /** The figure looks at what is new, and the bulbs flare up. */
    react(what = 'full') {
      pulse = 1;
      const t = performance.now();
      if (t - reacted < HOLD || calm()) return;
      reacted = t;
      figure.play(`avatars:mirror-${MOVES[what] ?? 'all'}`);
    },
    dispose() {
      if (gone) return;
      gone = true;
      clearTimeout(timer);
      sizes.disconnect();
      view?.stop();
      figure.dispose();
      room.dispose();
      el.remove();
    },
  };
}
