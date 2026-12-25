// The plain parts of a look: body, face, hair and everyday clothes. Free for everybody, so nothing here has a price or a lock.
import { swatches, tile } from '../parts.js';
import { COLORS } from '../../shared/dyes.js';
import { createStage } from './stage.js';
import { outline } from './outlines.js';

const PEOPLE = new Set(['human', 'cat']), DRAPED = new Set(['none', 'cloak', 'poncho', 'scarf']);          // what hangs well on a body that is not a person's
/** Colours that suit bodies without skin. */
const COATS = {
  cat: ['#e79a4b', '#5a5566', '#efe0c8', '#2c2833', '#a8743f', '#9aa0ad', '#d9a0a6', '#6d9fe0'],
  robot: ['#e8dfcd', '#d9483b', '#4f8f8b', '#e8a33d', '#6f7a8f', '#c6bdb6', '#3c6fa8', '#262433'],
  golem: ['#8d8799', '#7b8a7a', '#a08a72', '#5d6078', '#a8503c', '#d8c9a8', '#4b3b52', '#6aa8ff'],
  lantern: ['#ffcf8a', '#ff9a6b', '#f7b0b8', '#f5e6b8', '#b9cf8b', '#8fd8e8', '#c9b0f0', '#f5ecdd'],
};
const LIGHTS = ['#ffd27a', '#38d6c4', '#ff7a3d', '#6aa8ff', '#ff4f7b', '#b9f27c', '#d58bff', '#f5ecdd'];
/** Styles that really show the second colour; for the others a second field of colours would do nothing. */
const TWO = {
  top: ['stripes', 'hoodie', 'badge', 'baseball'], bottom: ['skirt', 'dungarees', 'joggers'], shoes: ['sneakers', 'hightops', 'boots', 'platforms', 'loafers'], outer: ['bomber', 'coat', 'vest', 'cloak', 'poncho', 'scarf'],
  hat: ['cap', 'beanie', 'bucket', 'top', 'wide', 'phones', 'crown', 'helmet', 'hard'], glasses: ['shades', 'visor', 'goggles'], back: ['pack', 'tubes', 'wings', 'jets', 'guitar', 'radio', 'coin'],
};
/** The place a plain part shares with things from the closet: what is worn there hides the plain part. */
export const SAME_PLACE = { top: 'top', bottom: 'bottom', shoes: 'shoes', outer: 'outer', hat: 'hat', glasses: 'face', back: 'back' };

// Cameras for the small pictures: height of the centre, metres seen, turn of the figure.
const SHOTS = {
  body: [0.93, 1.98, 0.36], build: [0.93, 1.98, 0.36], face: [1.545, 0.5, 0.18], mouth: [1.5, 0.36, 0.14], hair: [1.6, 0.72, 0.5], hat: [1.65, 0.78, 0.42], top: [1.1, 0.96, 0.36], bottom: [0.5, 1.12, 0.36], shoes: [0.12, 0.5, 0.85],
  outer: [0.95, 1.4, 0.42], back: [1.08, 1.12, Math.PI - 0.55],
};
/** On enamel, stone and paper the builds differ by a few centimetres, which nobody sees in a picture of a hundred pixels: there they are drawn broader or narrower than they are. */
const BROAD = { slim: 0.76, medium: 1, curvy: 0.89, strong: 1.17, round: 1.36 };
const PICTURE = 144, WAIT = 170;                     // pixels; ms without a change before the pictures follow

export const TABS = [
  { id: 'body', title: 'Body', icon: 'person-standing' }, { id: 'face', title: 'Face', icon: 'smile' }, { id: 'hair', title: 'Hair', icon: 'scissors' }, { id: 'clothes', title: 'Clothes', icon: 'shirt' },
];
const style = (part, title, view, shot = view) => ({ id: part, title, list: part, view, shot, get: l => l[part].style, put: (l, v) => ({ ...l, [part]: { ...l[part], style: v } }) });
const feature = (key, title, shot = 'face') => ({ id: key, title, list: key, view: 'face', shot, get: l => l.face[key], put: (l, v) => ({ ...l, face: { ...l.face, [key]: v } }) });
const GROUPS = {
  face: [feature('eyes', 'Eyes'), feature('brows', 'Brows'), feature('mouth', 'Mouth', 'mouth'), feature('marks', 'Paint and marks'), { ...feature('beard', 'Beard'), when: l => l.kind === 'human' }],
  clothes: [{ ...style('top', 'Top', 'top'), people: true }, { ...style('bottom', 'Legs', 'bottom'), people: true }, { ...style('shoes', 'Feet', 'shoes'), people: true }, style('outer', 'Outer layer', 'outer'), style('hat', 'Head', 'hat'),
    { ...style('glasses', 'Glasses', 'face'), people: true }, style('back', 'Back', 'back')],
};
const isPerson = l => PEOPLE.has(l.kind);
const open = (g, l) => (g.when ? g.when(l) : !g.people || isPerson(l));

/** The look a small picture shows: only what the choice is about, so a hat never hides the hair one is choosing. */
function bare(look, id) {
  const none = key => ({ ...look[key], style: 'none' }), l = { ...look, worn: {}, height: 1 };
  if (id !== 'outer') l.outer = none('outer');
  if (id !== 'hat') l.hat = none('hat');
  if (id !== 'back') l.back = none('back');
  if (id !== 'glasses') l.glasses = none('glasses');
  return l;
}

/**
 * Small pictures of whole looks, drawn one after the other by one figure and one preview that rests while nothing is asked.
 * after: a promise. The first picture waits for it, so that the large figure of the room is never late because of the small ones.
 */
export function createThumbs(app, host, after) {
  const { h } = app.ui, canvas = h('canvas', { 'aria-hidden': 'true' }), kept = new Map(), queue = [];
  canvas.style.cssText = `position:absolute;left:0;top:0;width:${PICTURE}px;height:${PICTURE}px;opacity:0;pointer-events:none;z-index:-1`;
  host.append(canvas);
  let figure = null, holder = null, view = null, camera = null, current = null, may = false, gone = false;

  function step() {
    const done = current;
    current = null;
    if (done) app.use('core.pictures').blob(canvas).then(blob => { if (blob && !gone) { done.url = URL.createObjectURL(blob); done.say(done.url); } });       // takes what the canvas shows now
    const job = queue.shift();
    if (!job) { if (!done) canvas.style.display = 'none'; return; }
    const [y, span, turn] = SHOTS[job.shot], far = span / 2 / Math.tan(12 * Math.PI / 180);
    figure.recipe(job.look);
    figure.object.rotation.y = Math.PI + turn;
    holder.scale.x = job.shot === 'build' && !isPerson(job.look) ? BROAD[job.look.build] ?? 1 : 1;
    camera.position.set(0, y + span * 0.05, far);
    camera.lookAt(0, y, 0);
    job.taken = true;
    current = job;
  }
  function wake() {
    if (gone || !may || !queue.length) return;
    canvas.style.display = 'block';
    if (view) return;
    figure = app.avatars.create(queue[0].look);
    holder = new app.engine.THREE.Group();
    holder.add(figure.object);
    figure.motion({ mode: 'walk', speed: 0, vy: 0, flags: 1, yaw: 0, pitch: 0 });
    view = app.engine.preview({ width: PICTURE, height: PICTURE, canvas, build(scene, cam) { camera = cam; cam.fov = 24; cam.far = 30; scene.add(holder); return step; } });
  }
  after.then(() => { may = true; wake(); });

  return {
    get(look, shot) {
      const key = `${shot}|${JSON.stringify(look)}`;
      let job = kept.get(key);
      if (job) { if (!job.taken && !queue.includes(job)) queue.push(job); }
      else {
        job = { key, look, shot, url: null, taken: false };
        job.promise = new Promise(done => { job.say = done; });
        kept.set(key, job);
        queue.push(job);
        if (kept.size > 400) { const [old, first] = kept.entries().next().value; if (first.url) { kept.delete(old); URL.revokeObjectURL(first.url); } }
      }
      wake();
      return job.promise;
    },
    /** Forgets what was asked for and not drawn yet. Asking again puts it back in line. */
    clear() { queue.length = 0; },
    dispose() {
      gone = true;
      view?.stop();
      figure?.dispose();
      canvas.remove();
      for (const job of kept.values()) if (job.url) URL.revokeObjectURL(job.url);
      kept.clear();
    },
  };
}

/** How far two colours '#rrggbb' lie apart: 0 to 441. */
const farBetween = (a, b) => Math.hypot(...[1, 3, 5].map(i => parseInt(a.slice(i, i + 2), 16) - parseInt(b.slice(i, i + 2), 16)));
/** The first skin of a person: the usual one, or, when that is nearly the colour of the trousers or the shirt and they would look undressed, the one that differs most. */
function skinBeside({ top, bottom }, skins) {
  const apart = s => Math.min(farBetween(s, top.color), farBetween(s, bottom.color));
  return apart(skins[3]) > 90 ? skins[3] : [1, 3, 5, 7].map(i => skins[i]).reduce((a, b) => (apart(b) > apart(a) ? b : a));
}

/**
 * The same look with another kind of body. Another body wants another kind of skin: each keeps its own in memory. Most bodies are dealt without hair, so whoever
 * becomes a person gets some, and brows; bald is only who was a bald person before. memory.dealt is one stranger for as long as the mirror is open: the small
 * picture shows what the click will bring.
 */
export function becomeOf({ colors, random }, memory, look, kind) {
  memory[look.kind] = { skin: look.skin, eye: look.face.eyeColor, bald: look.hair.style === 'none' };
  const known = memory[kind], skin = known?.skin ?? (kind === 'human' ? skinBeside(look, colors.skin) : COATS[kind]?.[0] ?? look.skin);
  const eyeColor = known?.eye ?? (PEOPLE.has(kind) ? (PEOPLE.has(look.kind) ? look.face.eyeColor : colors.eyes[1]) : PEOPLE.has(look.kind) ? LIGHTS[0] : look.face.eyeColor);
  const next = { ...look, kind, skin, face: { ...look.face, eyeColor } };
  if (kind !== 'human' || known?.bald || look.hair.style !== 'none') return next;
  const whole = l => l.kind === 'human' && l.hair.style !== 'none' && l.face.brows !== 'none';
  let { dealt } = memory;
  while (!dealt || !whole(dealt)) dealt = random();
  memory.dealt = dealt;
  next.hair = { ...look.hair, style: dealt.hair.style };
  if (look.face.brows === 'none') next.face.brows = dealt.face.brows;
  return next;
}

/**
 * One tab of plain parts. get() -> look, change(look, { focus, key, react }): key joins quick changes of one kind (dragging a colour) into one step.
 * memory: the colours each kind of body had last, kept by the caller, so that a look at the other kinds costs nothing.
 * hidden(place) -> title of the thing from the closet that covers this plain part, or null.
 */
export function createPlain(app, { tab, get, change, focus, thumbs, memory = {}, hidden = () => null, uncover = null }) {
  const { h, icon } = app.ui, { parts, colors, heights } = app.avatars, el = h('div.avatars-mirror-plain');
  let group = null, live = [], timer = 0, shape = '';

  const later = fn => { clearTimeout(timer); timer = setTimeout(fn, WAIT); };
  const title = (text, ...more) => h('h3.avatars-mirror-label', null, text, ...more);

  function tiles(g, note = null) {
    const box = h('div.avatars-tiles', { class: g.shot === 'body' || g.shot === 'build' ? 'is-tall' : '', role: 'group', 'aria-label': g.title }), made = [];
    for (const o of parts[g.list]) {
      if (g.id === 'outer' && !isPerson(get()) && !DRAPED.has(o.id)) continue;
      const looks = () => g.put(bare(get(), g.id), o.id), shot = g.shot;
      const t = { o, key: '', el: null, looks };
      const until = shot === 'body' ? outline(app, o.id) : shot === 'build' ? outline(app, get().kind, BROAD[o.id]) : null;
      t.el = tile(app, { label: o.title, on: g.get(get()) === o.id, until, load: () => { const l = looks(); t.key = JSON.stringify(l); return thumbs.get(l, shot); }, onclick: () => {
        if (g.get(get()) === o.id) { focus(g.view); return; }
        change(g.set ? g.set(get(), o.id) : g.put(get(), o.id), { focus: g.view, react: g.view });
      } });
      made.push(t);
      box.append(t.el);
    }
    live.push({
      mark() { const v = g.get(get()); for (const t of made) t.el.setAttribute('aria-pressed', String(t.o.id === v)); },
      paint() {
        for (const t of made) {
          const l = t.looks(), key = JSON.stringify(l);
          if (key === t.key) continue;
          t.key = key;
          thumbs.get(l, g.shot).then(url => { if (t.key === key) t.el.querySelector('img').src = url; });
        }
      },
    });
    return note ? [box, note] : box;
  }

  function palette(label, list, read, write, view, { free = true } = {}) {
    const s = swatches(app, { colors: list, value: read(get()), label, free, onPick: hex => change(write(get(), hex), { focus: view, key: `colour ${label}` }) });
    live.push({ mark: () => s.set(read(get())), paint() {} });
    return h('section', null, title(label), s.el);
  }
  const partColor = (part, key, label, view) => palette(label, COLORS, l => l[part][key], (l, hex) => ({ ...l, [part]: { ...l[part], [key]: hex } }), view);

  // ── the tabs ────────────────────────────────────────────────────────────
  const become = (look, kind) => becomeOf(app.avatars, memory, look, kind);
  const KIND = { id: 'kind', title: 'Who', list: 'kind', view: 'full', shot: 'body', get: l => l.kind, set: become, put: become };
  const BUILD = { id: 'build', title: 'Build', list: 'build', view: 'full', shot: 'build', get: l => l.build, put: (l, build) => ({ ...l, build }) };

  function body() {
    const { kind } = get(), skin = (label, list) => palette(label, list, l => l.skin, (l, hex) => ({ ...l, skin: hex }), 'full');
    const out = h('output'), size = h('input', { type: 'range', min: heights[0], max: heights[1], step: 0.01, value: get().height, 'aria-label': 'Height', oninput: () => change({ ...get(), height: Number(size.value) }, { focus: 'full', key: 'height' }) });
    const say = () => { const v = get().height; out.textContent = `${(v * 1.8).toFixed(2)} m`; if (Number(size.value) !== v) size.value = v; size.style.setProperty('--fill', `${(v - heights[0]) / (heights[1] - heights[0]) * 100}%`); };
    live.push({ mark: say, paint() {} });
    say();
    return [
      h('section', null, title('Who'), tiles(KIND)),
      kind === 'human' ? skin('Skin', [...colors.skin, ...colors.dreamSkin]) : null,
      kind === 'cat' ? skin('Fur', COATS.cat) : null,
      kind === 'robot' ? [skin('Enamel', COATS.robot), partColor('top', 'color', 'Second colour', 'full')] : null,
      kind === 'golem' ? skin('Stone', COATS.golem) : null,
      kind === 'lantern' ? [skin('Paper', COATS.lantern), partColor('top', 'color', 'Robe', 'full')] : null,
      kind === 'astronaut' ? [partColor('top', 'color', 'Suit', 'full'), partColor('top', 'color2', 'Rings', 'full')] : null,
      h('section', null, title('Build'), tiles(BUILD)),
      h('section', null, title('Height'), h('div.row', null, size, out)),
    ];
  }

  /** Buttons for the groups of a tab, then the tiles and colours of the chosen one. */
  function grouped(list) {
    if (!list.some(g => g.id === group)) group = list[0].id;
    const g = list.find(x => x.id === group);
    const bar = h('div.avatars-mirror-groups', { role: 'tablist', 'aria-label': 'Which part' }, list.map(x => h('button.chip', { role: 'tab', 'aria-selected': String(x === g), 'aria-pressed': String(x === g), 'data-group': x.id, onclick: () => {
      group = x.id;
      build();
      focus(x.view);
      el.querySelector(`[data-group="${x.id}"]`)?.focus();
    } }, x.title)));
    return [list.length > 1 ? bar : null, h('section', null, tiles(g)), colorsOf(g)];
  }

  function colorsOf(g) {
    const l = get();
    if (g.id === 'eyes') return palette(isPerson(l) ? 'Eye colour' : 'Light', isPerson(l) ? colors.eyes : LIGHTS, x => x.face.eyeColor, (x, hex) => ({ ...x, face: { ...x.face, eyeColor: hex } }), 'face');
    if (g.id === 'marks') return l.face.marks === 'stripe' || l.face.marks === 'stars' ? h('p.sub', null, 'The colour is the second colour of your top.') : null;
    if (g.id === 'beard' || g.id === 'brows') return h('p.sub', null, 'It has the colour of your hair.');
    if (!SAME_PLACE[g.id]) return null;
    const cover = hidden(SAME_PLACE[g.id]), on = l[g.id].style !== 'none' && !(g.id === 'shoes' && l.shoes.style === 'bare');
    return [
      cover ? h('p.avatars-mirror-note', null, icon('layers', 18), h('span', null, `Covered by something from your closet: ${cover}. `), uncover ? h('button.small', { onclick: () => uncover(SAME_PLACE[g.id]) }, 'Take it off') : null) : null,
      on ? partColor(g.id, 'color', 'Colour', g.view) : null,
      on && TWO[g.id].includes(l[g.id].style) ? partColor(g.id, 'color2', 'Second colour', g.view) : null,
    ];
  }

  function hair() {
    if (!isPerson(get())) return h('div.empty', null, icon('scissors'), h('p', null, `${WITHOUT[get().kind]} Choose a person or a cat under Body to try hair.`));
    return [h('section', null, tiles(style('hair', 'Hair', 'hair'))), palette('Hair colour', [...colors.hair, ...colors.dreamHair], l => l.hair.color, (l, hex) => ({ ...l, hair: { ...l.hair, color: hex } }), 'hair')];
  }

  /** What decides which fields are there at all. Only when it changes the tab is built anew, so the keyboard keeps its place. */
  function shapeOf() {
    const l = get();
    return [l.kind, group, ...Object.keys(SAME_PLACE).map(k => `${l[k].style !== 'none' && l[k].style !== 'bare'}${TWO[k].includes(l[k].style)}`), l.face.marks, ...(tab === 'clothes' ? Object.values(SAME_PLACE).map(p => hidden(p) ?? '') : [])].join();
  }
  function build() {
    thumbs.clear();
    live = [];
    const l = get();
    const content = tab === 'body' ? body() : tab === 'hair' ? hair() : grouped(GROUPS[tab].filter(g => open(g, l)));
    el.replaceChildren(h('div.avatars-mirror-sections', null, content));
    shape = shapeOf();
  }
  build();

  const spot = () => [...el.querySelectorAll('button, input')].indexOf(document.activeElement);
  return {
    el,
    /** The look was changed, here or by undo. */
    update() {
      if (shapeOf() !== shape) {
        const at = spot(), top = el.parentElement?.scrollTop ?? 0;
        build();
        if (at >= 0) el.querySelectorAll('button, input')[at]?.focus({ preventScroll: true });
        if (el.parentElement) el.parentElement.scrollTop = top;
        return;
      }
      for (const x of live) x.mark();
      later(() => { for (const x of live) x.paint(); });
    },
    view: () => (tab === 'body' ? 'full' : tab === 'hair' ? 'hair' : GROUPS[tab].find(g => g.id === group)?.view ?? 'full'),
    off() { clearTimeout(timer); thumbs.clear(); el.remove(); },
  };
}
const WITHOUT = { robot: 'Enamel does not grow hair.', astronaut: 'The helmet stays on.', golem: 'Only moss grows on a golem.', lantern: 'Paper and hair do not mix well.' };

/** A stranger of the same people: used by the shuffle button. What is worn from the closet stays. */
export const somebody = (app, look) => ({ ...app.avatars.random(), worn: look?.worn ?? {} });

/**
 * The plain parts with a small stage, for other tools: townsfolk, shop figures, companions. Fills el. onChange(look) after every choice.
 * Returns an Off.
 */
export function createEditor(app, el, { recipe, onChange = () => {} }) {
  const { h, icon } = app.ui;
  const memory = {};
  let look = app.avatars.normalize(recipe), tab = null;
  const stage = createStage(app, { look, label: 'The figure, on a turntable. Left and right turn, up and down come closer.' });
  const body = h('div.avatars-mirror-body'), tabs = h('div.tabs', { role: 'tablist' }, TABS.map(t => h('button', { role: 'tab', 'data-tab': t.id, onclick: () => show(t.id) }, icon(t.icon, 18), t.title)));
  const root = h('div.avatars-mirror.is-embedded', null, h('div.avatars-mirror-left', null, stage.el, h('div.avatars-mirror-tools', null, h('button.small', { onclick: () => change(somebody(app, look), { focus: 'full', react: 'full' }) }, icon('dices', 18), 'Somebody else'))), h('div.avatars-mirror-right', null, tabs, body));
  const thumbs = createThumbs(app, root, stage.shown);
  function change(next, { focus = null, react = null } = {}) {
    look = app.avatars.normalize(next);
    stage.set(look);
    if (focus) stage.focus(focus, { turn: !!react });
    if (react) stage.react(react);
    tab?.update();
    onChange(look);
  }
  function show(id) {
    tab?.off();
    tab = createPlain(app, { tab: id, get: () => look, change, focus: stage.focus, thumbs, memory });
    for (const b of tabs.children) b.setAttribute('aria-selected', String(b.dataset.tab === id));
    body.replaceChildren(tab.el);
    body.scrollTop = 0;
    stage.focus(tab.view());
  }
  el.append(root);
  show('body');
  return () => { tab?.off(); thumbs.dispose(); stage.dispose(); root.remove(); };
}
