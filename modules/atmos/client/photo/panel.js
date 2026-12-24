// The back of the camera: a slim panel at the edge with everything one can turn, and a sheet over the picture for thirds, names and the mark of what is sharp.
import { percent } from '../controls.js';
import { FILMS, STRIP_SIZE } from './films.js';
import { LENS } from './camera.js';

export const FOCUS = { min: 0.4, max: 150 };                          // metres
const NAMES = { seen: 45, most: 16 };                                 // metres, and how many names a picture holds
const HINT_MS = 14000;
const OWN_KEYS = new Set(['Space', 'Enter', 'NumpadEnter', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End', 'PageUp', 'PageDown']);

/** Sliders whose steps feel even: from lo to hi by factors instead of sums. */
const along = (lo, hi) => ({ to: t => lo * (hi / lo) ** t, from: v => Math.log(v / lo) / Math.log(hi / lo) });
const fovScale = along(LENS.max, LENS.min), focusScale = along(FOCUS.min, FOCUS.max);
/** The field of view as people with a camera know it: millimetres in front of a small picture 24 mm high. */
export const millimetres = fov => Math.round(12 / Math.tan(fov * Math.PI / 360));
const metres = d => (d >= FOCUS.max * 0.98 ? 'far away' : d < 10 ? `${d.toFixed(1)} m` : `${Math.round(d)} m`);
const stops = v => (Math.abs(v) < 0.05 ? 'as it is' : `${v > 0 ? '+' : '−'}${Math.abs(v).toFixed(1)}`);
const degrees = v => (v === 0 ? 'level' : `${Math.abs(v)}° ${v > 0 ? 'left' : 'right'}`);

/**
 * lens: the values themselves (see index.js). does: { take, leave, middle, hour(h or null), reset, changed() }.
 * Returns { el, hold(): once in a while, set(): shows the values again, film(id, ImageData), saved(canvas, name), fold(on), enter(): the keyboard goes in, end() }.
 */
export function createPanel(app, a, lens, does) {
  const { ui, input } = app, { h, icon } = ui, { slider, clock } = a.controls;
  const faces = new Map(FILMS.map(f => [f.id, h('canvas', { width: STRIP_SIZE.w, height: STRIP_SIZE.h })]));
  const set = patch => { Object.assign(lens, patch); does.changed(patch); };

  // ── controls ────────────────────────────────────────────────────────────
  const films = a.controls.tiles({ label: 'Films', value: lens.film, items: FILMS.map(f => ({ id: f.id, title: f.title, line: f.line, picture: faces.get(f.id) })), change: film => { set({ film }); app.audio.play('ui:tab', { volume: 0.5 }); } });
  const parts = {
    fov: slider({ label: 'Lens', step: 0.005, value: fovScale.from(lens.fov), read: t => `${millimetres(fovScale.to(t))} mm`, input: t => set({ fov: fovScale.to(t) }) }),
    roll: slider({ label: 'Tilt', min: -90, max: 90, step: 1, value: lens.roll, read: degrees, input: v => { const roll = Math.abs(v) <= 2 ? 0 : v; if (roll !== v) parts.roll.set(roll); set({ roll }); } }),
    blur: slider({ label: 'Blur', value: lens.blur, read: v => (v === 0 ? 'all sharp' : percent(v)), input: v => set({ blur: v }) }),
    focus: slider({ label: 'Sharp at', step: 0.005, value: focusScale.from(lens.focus), read: t => metres(focusScale.to(t)), input: t => { set({ focus: focusScale.to(t) }); } }),
    light: slider({ label: 'Exposure', min: -2, max: 2, step: 0.1, value: lens.light, read: stops, input: v => set({ light: Math.abs(v) < 0.05 ? 0 : v }) }),
  };
  const hour = clock({ value: does.now(), input: v => { does.hour(v); mark(); } });
  const hourBack = h('button.small.ghost', { onclick: () => { does.hour(null); mark(); } }, icon('rotate-ccw', 15), 'The hour it is here');
  const chip = (key, label, title) => h('button.chip', { title, data: { key }, onclick: () => { set({ [key]: !lens[key] }); mark(); } }, label);
  const chips = [chip('me', 'Me', 'Your own figure is in the picture'), chip('names', 'Names', 'Names are written into the picture'), chip('thirds', 'Lines', 'Lines that divide the view into thirds. They are never in the picture')];

  const thumb = h('canvas.atmos-photo-thumb', { width: 192, height: 108, hidden: true, 'aria-hidden': 'true' }), said = h('span.atmos-photo-said', { role: 'status' });
  const shutter = h('button.atmos-photo-shutter', { 'aria-label': 'Take the picture', title: 'Take the picture', onclick: () => does.take() }, h('i'));
  const foldKey = h('button.square.small.ghost.atmos-photo-fold', { onclick: () => fold(!folded) });
  const body = h('div.atmos-photo-body', null,
    h('div.atmos-photo-films', null, films.el),
    parts.fov.el, parts.roll.el,
    parts.blur.el, parts.focus.el, h('button.small.wide.atmos-photo-middle', { onclick: () => does.middle() }, icon('crosshair', 16), 'Sharpen the middle'),
    parts.light.el, hour.el, hourBack,
    h('div.row.wrap.gap-s.atmos-photo-chips', { role: 'group', 'aria-label': 'What is shown' }, chips),
    h('button.small.ghost.atmos-photo-reset', { onclick: () => does.reset() }, 'Start over'));
  const el = h('section.atmos-photo', { 'aria-label': 'Camera' },
    h('header', null, icon('camera', 20), h('h2', null, 'Camera'), foldKey, h('button.square.small.ghost', { 'aria-label': 'Put the camera away', title: 'Put the camera away', onclick: () => does.leave() }, icon('x'))),
    body, h('footer', null, shutter, h('div.atmos-photo-last', null, thumb, said)));

  // ── how it feels ────────────────────────────────────────────────────────
  // After a click the keys go back to flying. Whoever came with Tab keeps the place, and then arrows, Space and Enter belong to the control.
  el.addEventListener('click', e => { if (e.detail > 0 && el.contains(document.activeElement)) document.activeElement.blur(); });
  el.addEventListener('keydown', e => {
    if (OWN_KEYS.has(e.code)) { e.stopPropagation(); return; }
    if (e.code !== 'Tab') return;
    e.stopPropagation();
    const all = reachable(), i = all.indexOf(document.activeElement), next = i + (e.shiftKey ? -1 : 1);
    e.preventDefault();
    all[(next + all.length) % all.length]?.focus();
  });
  const reachable = () => [...el.querySelectorAll('button, input')].filter(x => !x.disabled && x.checkVisibility());

  let folded = false;
  function fold(on) {
    folded = on;
    el.classList.toggle('is-folded', on);
    foldKey.replaceChildren(icon(on ? 'sliders-horizontal' : 'panel-right-close', 18));
    const words = on ? 'Show the controls' : 'Hide the controls';
    foldKey.setAttribute('aria-label', words);
    foldKey.title = input.device === 'keys' ? `${words} (H)` : words;
    hint.hidden = on;
  }
  function mark() {
    for (const c of chips) c.setAttribute('aria-pressed', !!lens[c.dataset.key]);
    hourBack.hidden = lens.hour === null;
  }

  // ── the hint ────────────────────────────────────────────────────────────
  const key = text => h('kbd', null, text), keys = id => input.actions().find(x => x.id === id)?.keys ?? [];
  const down = keys('crouch').find(k => !/Control|Ctrl/.test(k))?.replace(/^Key/, '') ?? input.glyph('crouch');         // Ctrl with W would close the page
  const line = (...what) => h('span', null, what);
  const lines = {
    touch: () => [line('Left thumb flies, right thumb looks'), line('Jump rises, Down sinks'), line('Tap something to make it sharp')],
    pad: () => [line(key(input.glyph('jump')), key(input.glyph('crouch')), ' up and down'), line(key('D-pad'), ' lens and film'), line(key('X'), ' sharpen the middle'), line(key('RT'), ' take it'), line(key('Menu'), ' put it away')],
    keys: () => [line('Drag to look around'), line(['forward', 'left', 'back', 'right'].map(id => key(input.glyph(id))), ' fly'), line(key(input.glyph('jump')), key(down), ' up, down'), line('Wheel for the lens'), line('Click something to make it sharp'), line(key('Enter'), ' take it'), line(key('Tab'), ' controls'), line(key('H'), ' hide them')],
  };
  const hint = h('div.atmos-photo-hint');
  /** A tap on a button of the menu looks like a mouse for a moment, so the hint follows what is really in the hands. */
  function hold() {
    if (hint.dataset.device === input.device) return;
    hint.dataset.device = input.device;
    hint.replaceChildren(...(lines[input.device] ?? lines.keys)());
  }
  hold();
  const timer = setTimeout(() => hint.classList.add('is-gone'), HINT_MS);

  fold(innerWidth < 620 || innerHeight < 340);
  hint.hidden = false;                                               // a small window starts folded, but the words are for everybody
  mark();
  ui.root.append(hint, el);
  ui.root.classList.add('atmos-photo-on');

  return {
    el, hold,
    get folded() { return folded; },
    fold,
    enter() { if (folded) fold(false); reachable().find(x => body.contains(x))?.focus(); },
    set() {
      films.set(lens.film);
      parts.fov.set(fovScale.from(lens.fov)); parts.focus.set(focusScale.from(lens.focus));
      for (const k of ['roll', 'blur', 'light']) parts[k].set(lens[k]);
      hour.set(lens.hour ?? does.now());
      mark();
    },
    film(id, data) { faces.get(id)?.getContext('2d').putImageData(data, 0, 0); },
    /** While the last one is on its way to the disk, there is no next one. */
    busy(on) { shutter.disabled = on; },
    saved(canvas) {
      const pen = thumb.getContext('2d'), k = Math.max(thumb.width / canvas.width, thumb.height / canvas.height), w = canvas.width * k, ht = canvas.height * k;
      pen.imageSmoothingQuality = 'high';
      pen.drawImage(canvas, (thumb.width - w) / 2, (thumb.height - ht) / 2, w, ht);
      thumb.hidden = false;
      thumb.classList.remove('is-new'); void thumb.offsetWidth; thumb.classList.add('is-new');
      said.textContent = 'In your downloads';
    },
    failed(text) { said.textContent = text; },
    end() { clearTimeout(timer); el.remove(); hint.remove(); ui.root.classList.remove('atmos-photo-on'); },
  };
}

/** Thirds, names and the mark, drawn over the view but not into it. Only names go into the saved picture, by the same hand, when they are wanted. */
export function createSheet(app, lens) {
  const { engine, ui } = app, { THREE } = engine, canvas = ui.h('canvas.atmos-photo-sheet', { 'aria-hidden': 'true' }), shut = ui.h('div.atmos-photo-blink', { 'aria-hidden': 'true' });
  const at = new THREE.Vector3(), from = [0, 0, 0], dir = [0, 0, 0], ring = { x: 0, y: 0, ms: 0 };
  let drawn = '', frame = 0;
  ui.root.prepend(canvas, shut);

  function names(pen, w, h) {
    const { camera } = engine, eye = camera.position, people = app.players.all().filter(p => p.avatar?.object.visible && (!p.me || lens.me));
    const near = people.map(p => ({ p, d: Math.hypot(p.x - eye.x, p.y + 1 - eye.y, p.z - eye.z) })).filter(n => n.d < NAMES.seen && n.d > 0.6).sort((x, y) => y.d - x.d).slice(-NAMES.most);
    pen.textAlign = 'center'; pen.textBaseline = 'alphabetic'; pen.lineJoin = 'round';
    for (const { p, d } of near) {
      at.set(p.x, p.y + p.avatar.height + 0.24, p.z);
      const far = Math.max(0.1, at.distanceTo(eye));
      dir[0] = (at.x - eye.x) / far; dir[1] = (at.y - eye.y) / far; dir[2] = (at.z - eye.z) / far;
      from[0] = eye.x; from[1] = eye.y; from[2] = eye.z;
      at.project(camera);
      if (at.z > 1 || Math.abs(at.x) > 1.1 || Math.abs(at.y) > 1.1 || (far > 1 && app.physics.ray(from, dir, far - 0.5))) continue;
      const size = Math.max(0.016, 0.027 * Math.min(1, 9 / d)) * h, x = (at.x + 1) * w / 2, y = (1 - at.y) * h / 2;
      pen.font = `600 ${size}px Barlow, sans-serif`;
      pen.lineWidth = size * 0.22; pen.strokeStyle = 'rgba(5,6,13,.75)'; pen.strokeText(p.name, x, y);
      pen.fillStyle = '#f5ecdd'; pen.fillText(p.name, x, y);
    }
  }

  function draw(dt) {
    const ratio = Math.min(devicePixelRatio || 1, 2), w = Math.round(innerWidth * ratio), h = Math.round(innerHeight * ratio), live = lens.names || ring.ms > 0;
    const key = `${w} ${h} ${lens.thirds} ${live}`;
    if (key === drawn && (!live || frame++ % 2)) return;
    drawn = key;
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    const pen = canvas.getContext('2d');
    pen.clearRect(0, 0, w, h);
    if (lens.names) names(pen, w, h);
    if (lens.thirds) for (const [style, off] of [['rgba(5,6,13,.4)', ratio], ['rgba(245,236,221,.55)', 0]]) {
      pen.fillStyle = style;
      for (const k of [1, 2]) { pen.fillRect(Math.round(w * k / 3) + off, 0, ratio, h); pen.fillRect(0, Math.round(h * k / 3) + off, w, ratio); }
    }
    if (ring.ms > 0) {
      ring.ms -= dt * 2000;                                          // drawn every second frame
      const k = Math.max(0, ring.ms / 900), r = (15 + 13 * Math.max(0, k - 0.6) * 2.5) * ratio;
      pen.globalAlpha = Math.min(1, k * 3);
      for (const [style, wide] of [['rgba(5,6,13,.6)', 4], ['#ffd27a', 2]]) { pen.strokeStyle = style; pen.lineWidth = wide * ratio; pen.beginPath(); pen.arc(ring.x * ratio, ring.y * ratio, r, 0, 7); pen.stroke(); }
      pen.globalAlpha = 1;
    }
  }

  return {
    draw, names,
    mark(x, y) { ring.x = x; ring.y = y; ring.ms = 900; },
    /** The shutter closes for a moment. */
    blink() { shut.animate([{ opacity: 0.9 }, { opacity: 0.9, offset: 0.35 }, { opacity: 0 }], { duration: 170, easing: 'ease-out' }); },
    end() { canvas.remove(); shut.remove(); },
  };
}
