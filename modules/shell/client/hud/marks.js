// Every mark there is, and the ones that hang in the world as small signs. Owner: W18.1. The strip at the top reads the same list.
//
// A mark: { id, at, label, kind, range, near, compass, world }. `at` is the exact point the tip of the sign touches, [x, y, z] or { x, y, z }, or a
// function that returns one or null: for a thing on the ground add its height. A function is called every frame, so it should not build
// new things each time.
import { ORDER } from '../../../../shared/constants.js';
import { MARKS } from '../../shared/ids.js';
import { metres } from '../lib.js';

const REACH = 2.8;                 // metres above the feet that still count as here, for signs that hang over a thing
const NEAR = [4, 7];               // metres: gone at the first, whole from the second. Whoever stands before a thing wants to see the thing
const SLOW = 6;                    // frames between two looks at what covers what
const LOOK = 30;                   // frames between two looks at where the other parts of the HUD are
const PER_SIDE = [3, 2];           // signs that wait at one side of the screen, normal and small; the compass shows the others
const TINY = 0.004;

/** Who wins when two marks want the same place. */
export const RANK = { goal: 0, danger: 1, party: 2, friend: 3, place: 4, door: 5 };

const SHAPES = {
  diamond: ['path', { d: 'M8 .9 15.1 8 8 15.1.9 8Z' }],
  disc: ['circle', { cx: 8, cy: 8, r: 5.6 }],
  ring: ['path', { d: 'M8 1.6a6.4 6.4 0 1 0 0 12.8A6.4 6.4 0 0 0 8 1.6Zm0 3.7a2.7 2.7 0 1 1 0 5.4 2.7 2.7 0 0 1 0-5.4Z', 'fill-rule': 'evenodd' }],
  door: ['path', { d: 'M3 14.8V6.4a5 5 0 0 1 10 0v8.4Z' }],
  cross: ['path', { d: 'M4 1.2 8 5.2l4-4L14.8 4l-4 4 4 4L12 14.8l-4-4-4 4L1.2 12l4-4-4-4Z' }],
  square: ['path', { d: 'M2.6 2.6h10.8v10.8H2.6Z' }],
};
const ARROW = 'M5 1.5 12.5 8 5 14.5Z';

/** The shape of a kind, in its colour. Colour and shape always say the same thing twice. */
export function shapeOf(h, kind) {
  const { color, shape } = MARKS[kind], [tag, attrs] = SHAPES[shape];
  return h('svg.shell-shape', { viewBox: '0 0 16 16', 'aria-hidden': 'true', style: { color } }, h(tag, attrs));
}

const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
/** Far distances in steps of ten: a number that never stands still cannot be read. */
export const far = d => metres(d < 150 ? d : Math.round(d / 10) * 10);
/** How much of a sign is left this close to its thing: 0 gone, 1 whole. */
export const nearness = (d, [gone, whole] = NEAR) => clamp((d - gone) / (whole - gone), 0, 1);

export function createMarks(shell) {
  const { app, project, calm } = shell, { h } = app.ui, { camera } = app.engine;
  const list = [], byId = new Map(), order = [], byBody = new Map();
  const spot = { x: 0, y: 0, d: 0, front: false };
  const covered = [];              // [x0, y0, x1, y1] of the other parts of the HUD, reused
  const safe = { left: 0, right: 0, top: 0, bottom: 0 };
  let frame = 0, stale = true, coveredCount = 0, w = innerWidth, height = innerHeight, rem = 16;

  const layer = h('div.layer.is-hud.shell-pins', { 'aria-hidden': 'true' });
  app.ui.root.prepend(layer);
  const sizes = new ResizeObserver(entries => {
    for (const e of entries) {
      const m = byBody.get(e.target);
      if (m) { m.w = e.borderBoxSize[0].inlineSize; m.h = e.borderBoxSize[0].blockSize; } else stale = true;      // a toast came or went
    }
  });
  const lane = app.ui.root.querySelector('.toast-lane');
  if (lane) sizes.observe(lane);
  addEventListener('resize', () => { w = innerWidth; height = innerHeight; stale = true; });

  // ── the list ──────────────────────────────────────────────────────────
  /** Beyond the public fields: lift (metres above the point), plain (never waits at the edge of the screen), labelFrom (metres from which on the name is shown). */
  function add({ id, at, label = '', kind = 'place', range = Infinity, near = NEAR, compass = true, world = true, lift = 0, plain = false, labelFrom = 0 }) {
    if (typeof id !== 'string' || !id || !at) throw new Error('shell.marker needs id and at');
    drop(byId.get(id));
    const m = {
      id, at, label: String(label ?? ''), kind: Object.hasOwn(MARKS, kind) ? kind : 'place', range: range > 0 ? range : Infinity, near: 0, close: near, compass, world, lift, plain, labelFrom,
      live: typeof at === 'function', here: false, x: 0, y: 0, z: 0, d: 0,
      pin: null, side: '', state: '', shown: false, alpha: -1, px: NaN, py: NaN, ox: 0, oy: 0, nudge: 0, nudgeTo: 0, w: 0, h: 0, dist: null,
      tick: null, rel: 0, bearing: 0, lead: null, count: 1,          // these belong to the compass
    };
    byId.set(id, m);
    list.push(m);
    return () => drop(m);
  }

  function drop(m) {
    if (!m || byId.get(m.id) !== m) return;
    byId.delete(m.id);
    list.splice(list.indexOf(m), 1);
    if (m.pin) { sizes.unobserve(m.pin.body); byBody.delete(m.pin.body); m.pin.el.remove(); m.pin = null; }
    if (m.tick) { m.tick.el.remove(); m.tick = null; }
  }

  function clear() { while (list.length) drop(list[list.length - 1]); order.length = 0; }

  function locate(m) {
    let p = m.at;
    if (m.live) {
      try { p = m.at(); } catch (err) {
        app.log.error(`The mark "${m.id}" cannot say where it is and is taken away`, err);
        return false;
      }
    }
    m.here = !!p;
    if (!p) return true;
    if (p.x === undefined) { m.x = p[0]; m.y = p[1]; m.z = p[2]; } else { m.x = p.x; m.y = p.y; m.z = p.z; }
    const dx = m.x - app.player.x, up = m.y - app.player.y, dy = up > REACH ? up - REACH : up < 0 ? up : 0, dz = m.z - app.player.z;
    m.d = Math.sqrt(dx * dx + dy * dy + dz * dz);
    m.here = m.d <= m.range;                                          // false for NaN too
    m.near = nearness(m.d, m.close);
    return true;
  }

  // ── a sign in the world ───────────────────────────────────────────────
  function build(m) {
    const name = h('b', null, m.label), dist = h('span.num'), chip = h('span.shell-pin-chip', { style: { '--kind': MARKS[m.kind].color } }, m.label ? name : null, dist);
    const arrow = h('svg.shell-pin-arrow', { viewBox: '0 0 16 16', style: { color: MARKS[m.kind].color } }, h('path', { d: ARROW }));
    const body = h('div.shell-pin-body', null, chip, h('span.shell-pin-shape', null, arrow, shapeOf(h, m.kind)));
    const el = h('div.shell-pin', { hidden: true, data: { kind: m.kind, side: '', state: '' } }, body);
    m.pin = { el, body, dist };
    byBody.set(body, m);
    sizes.observe(body);
    layer.append(el);
  }

  function show(m, alpha) {
    const a = Math.round(alpha * 10) / 10, on = a > 0;
    if (on && !m.pin) build(m);
    if (on !== m.shown) { m.shown = on; if (m.pin) m.pin.el.hidden = !on; if (on) { m.ox = m.oy = 0; m.px = NaN; } }
    if (on && a !== m.alpha) { m.alpha = a; m.pin.el.style.opacity = a; }
    return on;
  }

  /** Which edge the sign has to wait at, '' while its place can be seen. */
  function sideOf(m, half) {
    const { x, y, front } = spot, mid = w / 2;
    if (m.plain) return front && x > 0 && x < w && y > safe.top && y < height ? '' : 'away';
    if (!front) {
      if (Math.abs(x - mid) < w * 0.12 && (m.side === 'left' || m.side === 'right')) return m.side;      // exactly behind: stay, do not flicker
      return x > mid ? 'left' : 'right';                              // behind the camera the picture is mirrored
    }
    if (x < safe.left + half) return 'left';
    if (x > safe.right - half) return 'right';
    if (y - m.h < safe.top) return 'top';
    return y > safe.bottom ? 'bottom' : '';
  }

  /** Height on the screen for something beside or behind us, from the angle up to it: the picture itself has no answer there. */
  function levelOf(m) {
    const e = camera.matrixWorld.elements, up = clamp((m.y + m.lift - e[13]) / (spot.d || 1), -1, 1);
    const angle = Math.asin(up) - Math.asin(clamp(-e[9], -1, 1));
    return height / 2 - angle / (camera.fov * Math.PI / 360) * height / 2;
  }

  function place(m, dt) {
    const alpha = m.here ? m.near : 0;
    if (alpha < TINY) { show(m, 0); return; }
    project(m.x, m.y + m.lift, m.z, spot);
    const half = m.side === '' ? Math.min(m.w / 2, w * 0.2) : Math.min(m.w / 2, w * 0.2) + 12;          // 12: come back a little later than leaving
    const side = sideOf(m, half);
    if (side && m.plain) { show(m, 0); return; }
    if (!show(m, alpha)) return;
    let x = spot.x, y = spot.y;
    if (side === 'left' || side === 'right') {
      x = side === 'left' ? safe.left : safe.right;
      y = clamp(levelOf(m), safe.top + m.h / 2, safe.bottom - m.h / 2);
    } else if (side) { x = clamp(x, safe.left + half, safe.right - half); y = side === 'top' ? safe.top : safe.bottom; }
    m.nudge += (m.nudgeTo - m.nudge) * Math.min(1, dt * 10);
    y += m.nudge;
    if (side !== m.side) {
      if (!calm() && m.px === m.px) { m.ox = m.px - x; m.oy = m.py - y; }                                // glide to the new place
      m.side = m.pin.el.dataset.side = side;
      m.nudgeTo = 0;
    }
    if (m.ox || m.oy) {
      const keep = Math.exp(-dt * 16);
      m.ox *= keep; m.oy *= keep;
      if (Math.abs(m.ox) + Math.abs(m.oy) < 1) m.ox = m.oy = 0;
      x += m.ox; y += m.oy;
    }
    x = Math.round(x); y = Math.round(y);
    if (x === m.px && y === m.py) return;
    m.px = x; m.py = y;
    m.pin.el.style.transform = `translate(${x}px,${y}px)`;
  }

  // ── signs and everything else on the screen ───────────────────────────
  function measure() {
    stale = false;
    coveredCount = 0;
    rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
    let top = 3.5 * rem;
    const put = (el, isTop) => {
      const r = el.getBoundingClientRect();
      if (!r.width || !r.height) return;
      if (isTop) { top = Math.max(top, r.bottom); return; }
      const c = covered[coveredCount] ??= [0, 0, 0, 0];
      c[0] = r.left - 8; c[1] = r.top - 8; c[2] = r.right + 8; c[3] = r.bottom + 8;
      coveredCount++;
    };
    for (const el of app.ui.root.querySelectorAll('.hud-slot:not(.at-center) > .hud-part:not([hidden])')) {
      const isTop = el.parentElement.classList.contains('at-top');
      put(el, isTop);
      if (el.firstElementChild) put(el.firstElementChild, isTop);     // a long world name may stand out of its part
    }
    if (lane) for (const el of lane.querySelectorAll('.toast')) put(el, false);
    const touch = shell.device.kind === 'touch';
    safe.left = 0.9 * rem; safe.right = w - 0.9 * rem;
    safe.top = Math.min(top + 0.7 * rem, height * 0.4);
    safe.bottom = height - (touch ? Math.min(220, height * 0.36) : Math.max(4 * rem, height * 0.13));    // the thumbs live down there
  }

  /** The box a sign fills, into box. */
  const box = [0, 0, 0, 0], other = [0, 0, 0, 0];
  function boxOf(m, out) {
    const { px: x, py: y, side } = m;
    if (side === 'left' || side === 'right') { out[0] = side === 'left' ? x : x - m.w; out[1] = y - m.h / 2; } else { out[0] = x - m.w / 2; out[1] = side === 'top' ? y : y - m.h; }
    out[2] = out[0] + m.w; out[3] = out[1] + m.h;
    return out;
  }
  const hit = (a, b, gap) => a[0] < b[2] + gap && a[2] > b[0] - gap && a[1] < b[3] + gap && a[3] > b[1] - gap;
  const setState = (m, state) => { if (state !== m.state) m.state = m.pin.el.dataset.state = state; };

  /** Puts the signs at one side below each other, in the order of their importance. */
  function stack(side) {
    const most = PER_SIDE[shell.device.small ? 1 : 0];
    let n = 0, floor = -Infinity;
    for (let i = 0; i < order.length; i++) {
      const m = order[i];
      if (m.side !== side) continue;
      if (++n > most) { setState(m, 'quiet'); continue; }
      const wish = m.py - m.nudge, tall = m.h / 2;
      let y = Math.max(wish, floor), room = true;
      boxOf(m, box);
      for (let c = 0; c < coveredCount; c++) {
        const r = covered[c];
        if (box[0] >= r[2] || box[2] <= r[0] || y - tall >= r[3] || y + tall <= r[1]) continue;
        if (r[3] + tall * 2 <= safe.bottom) y = r[3] + tall;          // below it, or above it where the thumbs are in the way
        else if (r[1] - tall * 2 >= Math.max(safe.top, floor)) y = r[1] - tall;
        else room = false;
      }
      m.nudgeTo = y - wish;
      setState(m, room && y + tall <= height - rem ? '' : 'quiet');
      floor = y + m.h + 6;
    }
  }

  function settle() {
    order.length = 0;
    for (let i = 0; i < list.length; i++) {
      const m = list[i];
      if (!m.shown) continue;
      const text = m.d >= m.labelFrom ? far(m.d) : '';
      if (text !== m.dist) { m.dist = text; m.pin.dist.textContent = text; m.pin.el.classList.toggle('is-mute', !text); }
      let j = order.length;
      while (j > 0 && (RANK[order[j - 1].kind] - RANK[m.kind] || order[j - 1].d - m.d) > 0) { order[j] = order[j - 1]; j--; }
      order[j] = m;
    }
    stack('left');
    stack('right');
    const cx = w / 2, cy = height / 2;
    for (let i = 0; i < order.length; i++) {
      const m = order[i];
      if (m.side === 'left' || m.side === 'right') continue;
      m.nudgeTo = 0;
      boxOf(m, box);
      let state = box[0] < cx + 10 && box[2] > cx - 10 && box[1] < cy + 8 && box[3] > cy - 8 ? 'aimed' : '';      // never between you and what you aim at
      for (let c = 0; c < coveredCount && state !== 'quiet'; c++) if (hit(box, covered[c], 0)) state = 'quiet';
      for (let j = 0; j < i && !state; j++) {
        const o = order[j];
        if (o.state !== 'quiet' && hit(box, boxOf(o, other), m.state === 'bare' ? 10 : 2)) state = m.side ? 'quiet' : 'bare';
      }
      setState(m, state);
    }
  }

  // ── every frame ───────────────────────────────────────────────────────
  app.store.on('mode', mode => { layer.hidden = mode === 'title' || mode === 'travel'; stale = true; }, true);

  return {
    list, add, clear,
    get: id => byId.get(id) ?? null,
    update(dt) {
      frame++;
      if (stale || frame % LOOK === 0) { if (list.length) measure(); }
      for (let i = list.length - 1; i >= 0; i--) {
        const m = list[i];
        if (!locate(m)) { drop(m); continue; }
        if (m.world) place(m, dt);
      }
      if (frame % SLOW === 0) settle();
    },
    order: ORDER.UI + 10,
  };
}
