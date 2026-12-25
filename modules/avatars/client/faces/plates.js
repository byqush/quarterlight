// Names above people: one short line with a dot in their colour, a tag, and what they are doing. They replace the plain names of the kernel.
//   tag(userId, { text, color } or null)   a small label before the name. Without one the Row somebody belongs to is shown (extra.row)
//   draws                                  true while ours are on the screen instead of the kernel's
//
// Names are ordinary text above the picture. Per frame only transforms and opacities are written; how wide a name is, the browser tells us
// by itself (ResizeObserver), so nothing here ever makes it work out the layout.
import { FLAGS, ORDER } from '../../../../shared/constants.js';

const MOST = 24, SEEN = 40, FADE = 10;               // names at once; metres; metres over which they fade away
const CHOOSE = 0.35;                                 // seconds between two looks at who is near
const STICKY = 0.8;                                  // metres somebody has to come nearer before the order changes: no flicker between two people
const RAISE = 0.28;                                  // metres above the head, where the kernel had them; speech bubbles count on it
const SIZES = [9, 18, 28];                           // metres at which the writing gets one step smaller
const DOING = FLAGS.TALKING | FLAGS.TYPING | FLAGS.AWAY;
const NOT_NOW = new Set(['title', 'travel', 'photo']);
const GIVE_UP = 20;                                  // failing frames in a row before the kernel's names come back
const HEX = /^#[0-9a-f]{3,8}$/i;

// ── who gives way to whom ─────────────────────────────────────────────────
const SIDE = 22, LINE = 3, HIGHEST = 2.6;            // pixels beside a name in which others begin to move; pixels between two lines; most lines a name is moved up

/**
 * Names must not cover each other. items: nearest first, each { x, y, w, h, on, below }, x in the middle and y at the lower edge, in pixels.
 * A farther name that comes from behind is lifted over the nearer one, the more the closer they get sideways, so nothing jumps.
 * One that would have to pass through a nearer name from below fades instead. Results: up (pixels) and clear (0 hidden .. 1 seen).
 */
export function spread(items, n = items.length) {
  for (let i = 0; i < n; i++) {
    const a = items[i];
    a.up = 0;
    a.clear = 1;
    if (!a.on) continue;
    for (let round = 0; round < 4; round++) {
      let moved = false;
      for (let j = 0; j < i; j++) {
        const b = items[j];
        if (!b.on || b.clear === 0) continue;
        const free = Math.abs(a.x - b.x) - (a.w + b.w) / 2;
        if (free >= SIDE) continue;
        const near = free <= 1 ? 1 : 1 - (free - 1) / (SIDE - 1), low = b.y - b.up, line = low - b.h - LINE, mine = a.y - a.up;
        if (mine <= line + 0.01) continue;                                  // already above it
        const under = mine - a.h - low;
        if (under >= LINE * 3) continue;                                    // well below it
        a.below = a.y - b.y > a.h * (a.below ? 0.6 : 0.95);                 // names on nearly the same line are stacked
        if (a.below) { a.clear = Math.min(a.clear, Math.max(1 - near, under / (LINE * 3), 0)); continue; }
        if (round === 3) { if (near === 1) a.clear = 0; continue; }         // no room anywhere
        const up = (a.y - line) * near;                                     // from its own place, so that several rounds never add up
        if (up > a.up + 0.01) { a.up = up; moved = true; }
      }
      if (!moved) break;
    }
    const lines = a.up / Math.max(a.h, 1);
    if (lines > HIGHEST) a.clear = 0; else if (lines > HIGHEST - 0.8) a.clear *= (HIGHEST - lines) / 0.8;
  }
}

/** A name ends before the column of buttons at the right of an upright phone. ends: pixels from the left that belong to names, wide: of the whole screen. Whoever stands beyond the screen has none. */
export function keepLeft(plate, ends, wide) {
  if (ends >= wide - 1) return;
  if (plate.x > wide) plate.on = false; else plate.x = Math.min(plate.x, ends - plate.w / 2);
}

/** Which step of writing suits a distance; the step it has now stays until the distance is clearly another one. */
export function stepAt(distance, now = -1) {
  let step = 0;
  while (step < SIZES.length && distance > SIZES[step]) step++;
  if (now >= 0 && Math.abs(step - now) === 1 && Math.abs(distance - SIZES[Math.min(step, now)]) < 0.7) return now;
  return step;
}

export function createPlates(app, parts) {
  const { engine, ui, bus, store } = app, { THREE, camera } = engine, { h, root } = ui;
  const tags = new Map(), friends = new Set(), plates = new Map(), free = [], byElement = new Map(), view = new THREE.Matrix4(), from = [0, 0, 0], dir = [0, 0, 0];
  const layer = h('div.layer.is-hud.avatars-faces-plates', { 'aria-hidden': 'true' });
  let order = [], wait = 0, turn = 0, wide = innerWidth, high = innerHeight, ends = Infinity, ready = false, failed = 0, asleep = false;

  // ── one plate ─────────────────────────────────────────────────────────
  const watch = new ResizeObserver(list => {
    for (const e of list) {
      const plate = byElement.get(e.target), box = e.borderBoxSize?.[0];
      if (plate && box) { plate.w = box.inlineSize; plate.h = box.blockSize; }
      if (e.target === layer && box?.inlineSize) ends = box.inlineSize;             // the style sheet leaves room for the dock
    }
  });
  watch.observe(layer);
  function make() {
    const dot = h('i.avatars-faces-dot'), tag = h('span.avatars-faces-tag'), name = h('b.avatars-faces-name'), state = h('span.avatars-faces-state', null, h('i'), h('i'), h('i'));
    const el = h('div.avatars-faces-plate', null, dot, tag, name, state);
    const plate = { el, dot, tag, name, state, p: null, x: 0, y: 0, w: 0, h: 0, on: false, up: 0, clear: 1, below: false, lift: 0, key: 0, step: -1, flags: 0, seen: false, looked: false, alpha: 0, shown: 0, px: NaN, py: NaN, head: null };
    byElement.set(el, plate);
    layer.append(el);
    watch.observe(el);
    return plate;
  }
  function take(p) {
    const plate = free.pop() ?? make();
    plate.p = p;
    plate.key = p.distance;
    plate.step = plate.flags = -1;
    plate.seen = plate.looked = plate.below = false;
    plate.alpha = 0;
    plate.lift = p.avatar.height;
    plate.head = null;
    plate.el.hidden = false;
    plates.set(p.id, plate);
    write(plate);
    return plate;
  }
  function release(plate) {
    plates.delete(plate.p.id);
    plate.p = plate.head = null;
    plate.el.hidden = true;
    plate.el.style.opacity = '0';
    plate.shown = 0;
    free.push(plate);
  }

  /** What stands on it. Only when something has changed. */
  function write(plate) {
    const { p } = plate, row = p.extra?.row, tag = tags.get(p.id) ?? (row?.tag ? { text: row.tag, color: row.color } : null), text = String(tag?.text ?? '').trim().slice(0, 8);
    plate.name.textContent = p.name;
    plate.dot.style.background = HEX.test(p.color) ? p.color : '';
    plate.tag.textContent = text;
    plate.tag.hidden = !text;
    plate.tag.style.setProperty('--tone', HEX.test(tag?.color) ? tag.color : 'var(--bulb)');
    plate.el.classList.toggle('is-friend', friends.has(p.id));
  }
  const rewrite = id => { const plate = plates.get(id); if (plate) write(plate); };

  // ── who gets one ──────────────────────────────────────────────────────
  function choose() {
    wait = CHOOSE;
    asleep = root.classList.contains('hidden-hud') || NOT_NOW.has(store.get('mode')) || !app.settings.get('players.names');
    const people = asleep ? [] : app.players.all(), next = [];
    for (const p of people) {
      const d = p.distance;
      if (p.me || !(d < SEEN) || !p.avatar) continue;
      const plate = plates.get(p.id);
      if (plate) {
        if (plate.p !== p) { plate.p = p; plate.head = null; write(plate); }       // the same person, come back after a lost line
        if (Math.abs(d - plate.key) > STICKY) plate.key = d;
      }
      next.push({ p, key: plate ? plate.key : d + STICKY });
    }
    next.sort((a, b) => a.key - b.key);
    if (next.length > MOST) next.length = MOST;
    const stay = new Set(next.map(n => n.p.id));
    for (const plate of [...plates.values()]) if (!stay.has(plate.p.id)) release(plate);
    order = next.map(n => plates.get(n.p.id) ?? take(n.p));
  }

  /** Is there a wall between the camera and the head? */
  function look(plate) {
    const { p } = plate, c = camera.position, dx = p.x - c.x, dy = p.y + plate.lift - 0.1 - c.y, dz = p.z - c.z, d = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1;
    from[0] = c.x; from[1] = c.y; from[2] = c.z;
    dir[0] = dx / d; dir[1] = dy / d; dir[2] = dz / d;
    plate.seen = d < 1.2 || !app.physics.ray(from, dir, d - 0.4);
    plate.looked = true;
  }
  /** One look per frame: whoever is new comes first, then everybody in turn. */
  function lookAtOne() {
    for (let i = 0; i < order.length; i++) if (order[i].on && !order[i].looked) { look(order[i]); return; }
    for (let i = 0; i < order.length; i++) {
      turn = (turn + 1) % order.length;
      if (order[turn].on) { look(order[turn]); return; }
    }
  }

  /** The name follows somebody who sits down or lies on the floor, slowly enough not to nod with every step. */
  function headOf(plate, dt) {
    const { p } = plate, { avatar } = p;
    let goal = avatar.height;
    if (p.distance < 20) {
      plate.head ??= avatar.anchor('head');
      const y = plate.head.matrixAutoUpdate ? 0 : plate.head.matrix.elements[13];
      if (y > 0 && y < avatar.height - 0.35) goal = y + 0.12;
    }
    plate.lift += (goal - plate.lift) * Math.min(1, dt * 7);
    return plate.lift;
  }

  // ── every frame ───────────────────────────────────────────────────────
  function place(plate, e, dt) {
    const { p } = plate, x = p.x, y = p.y + headOf(plate, dt) + RAISE, z = p.z, depth = e[3] * x + e[7] * y + e[11] * z + e[15];
    plate.on = false;
    if (depth < 0.3) return;
    const sx = (e[0] * x + e[4] * y + e[8] * z + e[12]) / depth, sy = (e[1] * x + e[5] * y + e[9] * z + e[13]) / depth;
    if (sx < -1.15 || sx > 1.15 || sy < -1.1 || sy > 1.15) return;
    plate.on = true;
    plate.x = (sx + 1) * wide / 2;
    plate.y = (1 - sy) * high / 2;
    keepLeft(plate, ends, wide);
    const step = stepAt(p.distance, plate.step), flags = p.flags & DOING;
    if (step !== plate.step) { plate.step = step; plate.el.dataset.step = step; }
    if (flags !== plate.flags) {
      plate.flags = flags;
      plate.el.dataset.doing = flags & FLAGS.TALKING ? 'speaking' : flags & FLAGS.TYPING ? 'typing' : flags & FLAGS.AWAY ? 'away' : '';
    }
  }
  function show(plate, dt) {
    const goal = plate.on && plate.seen && plate.w && !parts.arrivals?.building(plate.p.id) ? plate.clear * Math.min(1, Math.max(0, (SEEN - plate.p.distance) / FADE)) : 0, { style } = plate.el;
    plate.alpha += (goal - plate.alpha) * Math.min(1, dt * (goal < plate.alpha ? 16 : 8));
    if (!plate.on) plate.alpha = 0;                                         // behind us: nothing to fade
    const shown = Math.round(plate.alpha * 20) / 20;
    if (shown !== plate.shown) { plate.shown = shown; style.opacity = shown; }
    if (!shown) return;
    const px = Math.round(plate.x - plate.w / 2), py = Math.round(plate.y - plate.up - plate.h);
    if (px !== plate.px || py !== plate.py) { plate.px = px; plate.py = py; style.transform = `translate3d(${px}px,${py}px,0)`; }
  }
  function draw(dt) {
    if ((wait -= dt) <= 0) choose();
    if (asleep || !order.length) return;
    camera.updateMatrixWorld();
    const e = view.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).elements;
    for (let i = 0; i < order.length; i++) place(order[i], e, dt);
    lookAtOne();
    spread(order, order.length);
    for (let i = 0; i < order.length; i++) show(order[i], dt);
  }

  // ── instead of the kernel's ───────────────────────────────────────────
  /** Ours are shown only when the style sheet is there and nothing is broken; in every other case the kernel goes on writing its own. */
  function takeOver(on) {
    ready = on;
    root.classList.toggle('avatars-faces-on', on);
    if (on) root.prepend(layer); else layer.remove();
  }
  const sheet = document.querySelector(`link[href="${app.url('faces.css')}"]`);
  if (!sheet || sheet.sheet) takeOver(true); else sheet.addEventListener('load', () => takeOver(true), { once: true });

  engine.onUpdate(dt => {
    if (!ready) return;
    try { draw(dt); failed = 0; } catch (err) {
      wait = 0;
      if (++failed >= GIVE_UP) takeOver(false);
      throw err;
    }
  }, ORDER.UI);

  // ── news ──────────────────────────────────────────────────────────────
  const soon = () => { wait = 0; };
  window.addEventListener('resize', () => { wide = innerWidth; high = innerHeight; });
  bus.on('ui:hidden', soon);
  bus.on('player:join', soon);
  bus.on('player:leave', ({ player }) => { const plate = plates.get(player.id); if (plate) { release(plate); order = order.filter(o => o !== plate); } });
  bus.on('player:update', ({ player }) => rewrite(player.id));
  bus.on('world:leave', () => { for (const plate of [...plates.values()]) release(plate); order = []; });
  app.settings.on('players.names', soon);
  store.on('mode', soon);

  /** The friends of `social`: it sends the whole list whenever that changes, and once when asked. */
  function befriend(d) {
    friends.clear();
    for (const f of d?.friends ?? []) friends.add(f.id);
    for (const plate of plates.values()) write(plate);
  }
  const askFriends = () => { if (app.tryUse('social')) app.net.request('social.friends', {}).then(befriend, () => {}); };      // without an answer nobody is teal, that is all
  let asked = false;
  app.net.on('social.friends', befriend);
  bus.on('world:enter', () => { soon(); if (!asked) { asked = true; askFriends(); } });
  bus.on('net:back', askFriends);

  return {
    get draws() { return ready; },
    tag(userId, tag) { if (tag?.text) tags.set(userId, { text: tag.text, color: tag.color }); else tags.delete(userId); rewrite(userId); },
  };
}
