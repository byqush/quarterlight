// The small lit stage on a card: a figure on a turntable in front of an arched window. The window is drawn as SVG behind the canvas and costs
// nothing per frame; only the figure and its plinth are 3D. Owner: W09.2.
//
//   const stage = createStage(app, { look, name, colour });
//   parent.append(stage.el);  stage.set(look, name);  stage.tint(colour);  stage.dispose();

const FOV = 22, TOP = 0.13;                          // degrees; height of the turntable in metres
const SPAN = 2.42, MIDDLE = 0.98;                    // metres seen from top to bottom for a figure of usual height, and where the middle of the picture is
const READY = 1.8, FRONT = 0.34;                     // height of a usual figure; the turn in which a figure looks best
const PACE = 0.62, REST = 2600;                      // radians per second when seen from the side; ms the figure stands still after it was turned by hand
const LAMPS = 18;
const STILL = { mode: 'walk', speed: 0, vy: 0, flags: 1, yaw: Math.PI, pitch: 0 };
const SKYLINE = 'M29 235V192h11v-15h12v28h8v-42h6v-11h4v11h8v34h9v-20h15v-9h8v29h8v-52h14v45h9v-23h12v17h18v43z';
const PANES = [[43, 184], [47, 197], [64, 170], [70, 182], [64, 200], [91, 188], [98, 200], [120, 162], [126, 175], [120, 194], [143, 186], [158, 200], [50, 216], [108, 215]];

let numbers = 0;                                     // gradients need names that are unique in the page

/** Dusk over a skyline, seen through a window with a neon tube around it. */
function windowOf(h) {
  const id = `accounts-dusk-${++numbers}`, arch = 'M28 236V120a72 72 0 0 1 144 0v116z';
  const stop = (offset, name) => h('stop', { offset, class: name });
  return h('svg.accounts-stage-window', { viewBox: '0 0 200 300', preserveAspectRatio: 'xMidYMax slice', 'aria-hidden': 'true', focusable: 'false' },
    h('defs', null,
      h('linearGradient', { id, x1: 0, y1: 0, x2: 0, y2: 1 }, stop('0', 'is-high'), stop('0.5', 'is-mid'), stop('0.8', 'is-low'), stop('1', 'is-sun')),
      h('radialGradient', { id: `${id}-pool`, cx: 0.5, cy: 0.5, r: 0.5 }, stop('0', 'is-pool'), stop('1', 'is-none'))),
    h('path', { d: arch, fill: `url(#${id})` }),
    h('path.is-city', { d: SKYLINE }),
    PANES.map(([x, y]) => h('rect.is-pane', { x, y, width: 3, height: 4 })),
    h('path.is-bars', { d: 'M100 48V236M28 128H172' }),
    ['is-haze', 'is-halo', 'is-tube'].map(name => h(`path.${name}`, { d: arch })),
    h('rect.is-floor', { x: -300, y: 240, width: 800, height: 60 }),
    h('rect.is-sill', { x: 16, y: 235, width: 168, height: 6 }),
    h('ellipse', { cx: 100, cy: 274, rx: 110, ry: 24, fill: `url(#${id}-pool)` }));
}

/** The plinth: its rim of lamps stands still, the plate turns with the figure. */
function plinthOf(app) {
  const { THREE } = app.engine, mat = o => app.engine.material(o), group = new THREE.Group(), plate = new THREE.Group();
  const put = (parent, geometry, material, y = 0) => { const m = new THREE.Mesh(geometry, material); m.position.y = y; parent.add(m); return m; };
  const dark = mat({ color: '#2c2046', rough: 0.5 }), brass = mat({ color: '#c08a3e', rough: 0.35, metal: 0.7 });
  put(group, new THREE.CylinderGeometry(0.66, 0.7, 0.1, 56), dark, 0.05);
  put(group, new THREE.TorusGeometry(0.655, 0.014, 8, 72).rotateX(Math.PI / 2), brass, 0.1);
  put(plate, new THREE.CylinderGeometry(0.6, 0.6, 0.03, 56), mat({ color: '#3b2c58', rough: 0.45 }), TOP - 0.016);
  put(plate, new THREE.RingGeometry(0.52, 0.55, 56).rotateX(-Math.PI / 2), brass, TOP + 0.001);
  for (let i = 0; i < 4; i++) put(plate, new THREE.PlaneGeometry(0.03, 0.16).rotateX(-Math.PI / 2).translate(0, 0, 0.43).rotateY(i * Math.PI / 2), brass, TOP + 0.001);

  // A soft shadow under the feet: black in the middle, nothing at the edge. No texture needed.
  const g = new THREE.CircleGeometry(0.46, 32).rotateX(-Math.PI / 2), rgba = new Float32Array(g.attributes.position.count * 4);
  rgba[3] = 0.75;
  g.setAttribute('color', new THREE.BufferAttribute(rgba, 4));
  put(plate, g, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false }), TOP + 0.004).scale.z = 0.8;

  const lamps = new THREE.InstancedMesh(new THREE.SphereGeometry(0.021, 10, 7), mat({ color: '#ffd9a0', glow: true, glowPower: 1.1, rough: 0.4 }), LAMPS), m = new THREE.Matrix4();
  for (let i = 0; i < LAMPS; i++) { const a = (i + 0.5) / LAMPS * Math.PI * 2; lamps.setMatrixAt(i, m.makeTranslation(Math.sin(a) * 0.685, 0.052, Math.cos(a) * 0.685)); }
  lamps.frustumCulled = false;
  group.add(lamps, plate);
  return { group, plate };
}

/** Who has not chosen a look yet is drawn from the name, exactly as in the world. */
const lookOf = (look, name) => (look?.kind || look?.from ? look : { ...look, from: name });

/** greet: the figure waves once, shortly after it has appeared. */
export function createStage(app, { look, name, colour = null, greet = true }) {
  const { h, icon } = app.ui, calm = () => app.ui.root.classList.contains('calm');
  const canvas = h('canvas.accounts-stage-canvas');
  const scene = windowOf(h), el = h('div.accounts-stage', { tabindex: '0', role: 'img' }, scene, canvas, h('span.accounts-stage-hint', { 'aria-hidden': 'true' }, icon('rotate-3d', 15), 'Drag to turn'));
  const room = plinthOf(app), figure = app.avatars.create(lookOf(look, name), { name });
  let view = null, size = '', timer = 0, gone = false, drag = null, spin = 0, turn = FRONT, waited = 0, rest = 0;
  let shown = JSON.stringify(lookOf(look, name)), greeting = greet ? 0.5 : Infinity;

  figure.object.rotation.y = Math.PI;                // figures look towards -Z, the camera stands at +Z
  figure.object.position.y = TOP;
  figure.motion(STILL);
  room.plate.add(figure.object);
  const label = who => el.setAttribute('aria-label', `${who} on a small stage. The left and right arrow keys turn the figure.`);
  const tint = c => { if (c) el.style.setProperty('--tone', c); else el.style.removeProperty('--tone'); };
  label(name);
  tint(colour);

  /** Slowly round, and slowest where the face can be seen. */
  function move(dt) {
    if (drag) return;
    if (Math.abs(spin) > 0.03) { turn += spin * dt; spin *= Math.exp(-dt * 3); return; }
    if (rest > 0) { rest -= dt * 1000; return; }
    if (!calm()) turn += PACE * (1 - 0.72 * Math.cos(turn - FRONT)) * dt;
  }
  function frame(camera, dt) {
    waited += dt;
    if (waited > greeting) { greeting = Infinity; if (!calm()) { figure.play('wave'); rest = Math.max(rest, 2400); } }
    move(dt);
    room.plate.rotation.y = turn;
    const tall = Math.max(1, figure.height / READY), span = Math.max(SPAN * tall, 1.5 / camera.aspect), far = span / 2 / Math.tan(FOV * Math.PI / 360);
    const middle = MIDDLE * tall + (span - SPAN * tall) * 0.36;                     // a narrow picture gets its extra room above
    camera.position.set(0, middle + 0.34, far);
    camera.lookAt(0, middle, 0);
    figure.update(dt);
  }
  function draw() {
    if (gone) return;
    const w = Math.round(el.clientWidth), hi = Math.round(el.clientHeight), key = `${w}x${hi}`;
    if (w < 40 || hi < 40 || key === size) return;
    size = key;
    scene.setAttribute('preserveAspectRatio', `xMidYMax ${w / hi > 0.9 ? 'meet' : 'slice'}`);       // a wide stage still shows the whole window
    view?.stop();
    view = app.engine.preview({ width: w, height: hi, canvas, build(scene, camera) {
      camera.fov = FOV; camera.near = 0.3; camera.far = 20; camera.aspect = w / hi;
      scene.add(room.group);
      frame(camera, 0);
      return dt => frame(camera, dt);
    } });
  }
  const sizes = new ResizeObserver(() => { clearTimeout(timer); timer = setTimeout(draw, size ? 140 : 0); });
  sizes.observe(el);

  el.addEventListener('pointerdown', e => {
    if (e.button) return;
    el.setPointerCapture(e.pointerId);
    drag = { x: e.clientX, at: e.timeStamp };
    spin = 0;
    el.classList.add('is-held');
  });
  el.addEventListener('pointermove', e => {
    if (!drag) return;
    const by = (e.clientX - drag.x) * 0.011, dt = Math.max(1, e.timeStamp - drag.at) / 1000;
    turn += by;
    spin = spin * 0.6 + Math.max(-9, Math.min(9, by / dt)) * 0.4;
    drag.x = e.clientX; drag.at = e.timeStamp;
  });
  const release = e => {
    if (!drag) return;
    if (e.timeStamp - drag.at > 80) spin = 0;
    drag = null;
    rest = REST;
    el.classList.remove('is-held');
    el.classList.add('is-known');                    // whoever has done it once does not need the hint
  };
  el.addEventListener('pointerup', release);
  el.addEventListener('pointercancel', release);
  el.addEventListener('keydown', e => {
    const by = { ArrowLeft: -0.4, ArrowRight: 0.4 }[e.key];
    if (!by || e.ctrlKey || e.altKey || e.metaKey) return;
    e.preventDefault();
    e.stopPropagation();                             // otherwise the arrows walk to the next button
    turn += by;
    rest = REST;
  });

  return {
    el, tint,
    /** Changes the figure only when it really looks different: making one takes a few milliseconds. */
    set(next, who) {
      if (gone) return;
      const want = lookOf(next, who), key = JSON.stringify(want);
      label(who);
      if (key === shown) return;
      shown = key;
      figure.recipe(want);
    },
    dispose() {
      if (gone) return;
      gone = true;
      clearTimeout(timer);
      sizes.disconnect();
      view?.stop();
      figure.dispose();
      app.engine.dispose(room.group);
      el.remove();
    },
  };
}
