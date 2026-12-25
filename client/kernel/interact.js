// One prompt for everything in the world that can be used. What lies under the crosshair wins over everything else, however close that stands. Only when
// nothing does, the nearest and most looked at gets it. So two things never ask at once, and nobody turns the clock while looking at the chair.
import { ORDER } from '../../shared/constants.js';

const RANGE = 3;
const LOOK_EVERY = 4;              // frames between two searches
const HASTE = 40;                  // m/s: nothing that can be used comes closer faster than this
const REST = 20;                   // metres of way after which even the farthest target is looked at again, half a second at HASTE
const BESIDE = 0.5, LET_GO = 0.68;           // metres by which the line of sight may miss a thing that still counts as looked at; what has the prompt already keeps it a little longer
const BEHIND = 1.5;                // metres behind whatever the crosshair rests on: what is farther back is covered. Less would take a machine from whoever stands behind its player
const HAND = 1.05, EXACT = 0.02;   // a point this close to the eye and exactly on its line was put there by a module that has decided itself what the key is for
const ON_IT = 0.2, STEADY = 0.1;   // missed by less it is what the crosshair lies on; what has the prompt already may be missed by that much more
const AFAR = 1.5;                  // metres out of reach at which a thing under the crosshair still keeps the key from its neighbours: one more step, and not the clock instead of the chair
const LOOKED_AT = 1000, SQUARELY = 200, ABOVE_ALL = 5000, FIRST_RANK = 10;      // from this priority on a target wins whatever one looks at: lifting a friend, the wires
const WANTED = LOOKED_AT + SQUARELY - 1;          // what the sentence on the screen has just asked for: only a thing the crosshair really lies on comes before it, and nobody who strolls past does
const REACTS = 400;                // ms after a change of the sign in which a finger still means the one it has read: nobody reads and taps faster
const SMALL = 0.3;                 // half the size up to which a thing in front may be missed by a little and still is what one means: a coin, a label
const THROUGH = 0.2, BODY = 0.6;   // metres the crosshair goes on behind the front of a box when there is nothing at that place of it; from the middle of a person to where it may rest on them
const TALL = [0.12, 0.6, 0.12];    // half the size of a target that says nothing about it: about a person, seen from its point

/**
 * How much a target wants the prompt; higher wins, null when it is out of question.
 * d: distance from the eye, range: how far it reaches, facing: -1 behind .. 1 exactly in the middle of the view.
 */
export function score(d, range, facing, priority = 0) {
  if (d > range) return null;
  if (facing < 0.25 && d > 1.3) return null;                   // behind the shoulder counts only when we nearly stand in it
  return priority * 10 + facing * 2 - d / range;
}

const SOLID = { props: true, players: true, ents: ent => !ent.mine };
const clamp = (v, h) => (v > h ? h : v < -h ? -h : v);

/**
 * How a straight line passes a box. from, dir: the line, dir of length 1. c, h, yaw: middle, half size and turn of the box.
 * Writes into out: miss, metres between the two, 0 when it goes through; depth, metres along the line to where that is. A line that begins inside does not count as going through.
 */
export function passes(from, dir, c, h, yaw, out) {
  const cos = yaw ? Math.cos(yaw) : 1, sin = yaw ? Math.sin(yaw) : 0, px = from[0] - c[0], pz = from[2] - c[2];
  const x = px * cos - pz * sin, y = from[1] - c[1], z = px * sin + pz * cos, dx = dir[0] * cos - dir[2] * sin, dy = dir[1], dz = dir[0] * sin + dir[2] * cos;
  const inside = Math.abs(x) < h[0] && Math.abs(y) < h[1] && Math.abs(z) < h[2], hx = inside ? 0 : h[0], hy = inside ? 0 : h[1], hz = inside ? 0 : h[2];
  const ix = 1 / (dx || 1e-9), iy = 1 / (dy || 1e-9), iz = 1 / (dz || 1e-9);
  const enters = Math.max(-x * ix - hx * Math.abs(ix), -y * iy - hy * Math.abs(iy), -z * iz - hz * Math.abs(iz)), leaves = Math.min(-x * ix + hx * Math.abs(ix), -y * iy + hy * Math.abs(iy), -z * iz + hz * Math.abs(iz));
  let s = Math.max(0, -(x * dx + y * dy + z * dz)), miss = 0;
  if (enters >= 0 && enters <= leaves) s = enters;
  else for (let i = 0; i < 6; i++) {                          // from the line to the box and back: each step brings the two nearest points closer together
    const ax = x + dx * s, ay = y + dy * s, az = z + dz * s, bx = clamp(ax, hx), by = clamp(ay, hy), bz = clamp(az, hz);
    miss = Math.hypot(ax - bx, ay - by, az - bz);
    s = Math.max(0, (bx - x) * dx + (by - y) * dy + (bz - z) * dz);
  }
  out.miss = miss;
  out.depth = s;
  return out;
}

export function createInteract(app) {
  const targets = new Map(), blockers = [0, 0, 0], aim = [0, 0, 0], aimMet = [0, 0, 0];
  const seen = [NaN, NaN, NaN];      // where the eye was at the last search
  const from = [0, 0, 0], sight = [0, 0, 0], pass = { miss: 0, depth: 0 };      // the line under the crosshair, beginning beside the head
  let rests = null;                  // metres along it to what the crosshair rests on, null: not asked yet in this search
  let list = null, way = 0, last = 0, current = null, frame = 0, prompt = null, wasHeld = false, spent = 0, wanted = null, before = null, changed = 0;

  const nameOf = t => (typeof t.label === 'function' ? t.label() : t.label);
  function safely(t, what, fn) { try { return fn(); } catch (err) { app._report(t.owner, err, `interact "${t.id}" ${what}`); return null; } }

  /** Walls between the eye and the target. The last stretch is forgiven, because switches sit on or in blocks. */
  function hidden(eye, at, d) {
    if (d < 1) return false;
    blockers[0] = (at[0] - eye[0]) / d; blockers[1] = (at[1] - eye[1]) / d; blockers[2] = (at[2] - eye[2]) / d;
    return !!app.voxels.world?.raycast(eye, blockers, d - 0.9);
  }

  /**
   * How far eye and targets can have come towards each other so far, metres. A target that is 30 m out of reach is not asked again before 30 more have gone by:
   * a city has thousands of targets, and nearly all of them are far away.
   */
  function advance(eye) {
    const now = performance.now(), gone = Math.hypot(eye[0] - seen[0], eye[1] - seen[1], eye[2] - seen[2]);
    way += (Number.isFinite(gone) ? gone : 0) + Math.min(1, (now - last) / 1000) * HASTE;
    last = now;
    seen[0] = eye[0]; seen[1] = eye[1]; seen[2] = eye[2];
  }

  /**
   * What the crosshair points at. Over the shoulder the picture is not taken from the eyes: the line from there meets the line of the eyes only where the crosshair rests,
   * and a small thing in between is up to a metre beside it. So the line of the picture counts.
   */
  function aimLine(eye, look) {
    const to = app.player._aim, lens = to && app.engine.camera?.position;
    rests = null;
    if (lens) {
      const x = to.x - lens.x, y = to.y - lens.y, z = to.z - lens.z, d = Math.hypot(x, y, z), way = d > 0 ? Math.max(0, ((eye[0] - lens.x) * x + (eye[1] - lens.y) * y + (eye[2] - lens.z) * z) / d) : 0;
      if (d > way) {
        sight[0] = x / d; sight[1] = y / d; sight[2] = z / d;
        from[0] = lens.x + sight[0] * way; from[1] = lens.y + sight[1] * way; from[2] = lens.z + sight[2] * way;
        rests = d - way;
        return;
      }
    }
    for (let i = 0; i < 3; i++) { from[i] = eye[i]; sight[i] = look[i]; }
  }
  const restsAt = () => (rests ??= app.physics?.ray?.(from, sight, 8, SOLID)?.t ?? Infinity);
  const covered = depth => depth > BEHIND && depth > restsAt() + BEHIND;

  /** The worth of a target one looks at, or null when the crosshair is somewhere else. */
  function looked(t, at, eye, look, d) {
    const rank = LOOKED_AT + (t.priority ?? 0) * 10, mine = t === current;
    if (d < HAND && Math.hypot(at[0] - eye[0] - look[0] * d, at[1] - eye[1] - look[1] * d, at[2] - eye[2] - look[2] * d) < EXACT) { pass.miss = pass.depth = 0; return rank + SQUARELY - 0.15 * d; }
    if (t.box) passes(from, sight, t.box.c, t.box.h, t.box.yaw ?? 0, pass); else passes(from, sight, at, TALL, 0, pass);
    const { miss, depth } = pass;
    if (miss > (mine ? LET_GO : BESIDE) || (miss > 0 && depth < 0.05) || covered(depth)) return null;      // no depth: beside or behind the head
    const x = at[0] - from[0], y = at[1] - from[1], z = at[2] - from[2], along = Math.max(0, x * sight[0] + y * sight[1] + z * sight[2]);
    const off = Math.hypot(x - sight[0] * along, y - sight[1] * along, z - sight[2] * along);
    // Of several the one that is met most squarely, then the nearer one. A lower rank gives way only to what the crosshair lies on as well: a friend beside a stall is a friend,
    // whoever plays at a machine leaves the machine to the one behind them. A higher rank is a part of something else, like a label that sticks on it, and needs no such care.
    const squarely = miss < (mine ? ON_IT + STEADY : ON_IT) || t.priority >= 1;
    return rank + (squarely ? SQUARELY : 0) - 5 * miss - 0.1 * Math.min(1, off) - 0.15 * depth + (mine ? 0.4 : 0);
  }

  /** Is this what the crosshair lies on, only a step too far away? */
  function ahead(t, at, eye, more, d) {
    if (more > AFAR || t.priority < 0) return false;
    if (t.box) passes(from, sight, t.box.c, t.box.h, t.box.yaw ?? 0, pass); else passes(from, sight, at, TALL, 0, pass);
    return pass.miss < ON_IT && pass.depth > 0.05 && !covered(pass.depth) && !(t.enabled && !safely(t, 'enabled', t.enabled)) && !hidden(eye, at, d);
  }

  /**
   * Does the line only pass beside the best one, or between its legs, while it really meets somebody of a lower rank? A friend beside the telescope is a friend.
   * Without a box nobody knows how wide a thing is.
   */
  function beside(t, miss, depth, metAt) {
    if (!t.box || t.priority >= 1) return false;
    const missed = miss > (t === current ? STEADY : 0);
    if (depth > metAt) return missed;
    return Math.max(t.box.h[0], t.box.h[1], t.box.h[2]) > SMALL && (missed || (restsAt() > depth + THROUGH && Math.abs(restsAt() - metAt) < BODY));
  }

  function find() {
    const { player } = app, eye = player.eye(), look = player.look(), want = wanted?.() ?? null;
    let best = null, most = -Infinity, beyond = null, miss = 0, depth = 0;
    let met = null, metAt = Infinity;                            // the nearest one of a lower rank that the crosshair really lies on
    advance(eye);
    aimLine(eye, look);
    list ??= [...targets.values()];
    for (let i = 0; i < list.length; i++) {
      const t = list[i];
      if (t.wake > way) continue;
      const at = typeof t.at === 'function' ? safely(t, 'position', t.at) : t.at;
      if (!at) continue;
      const range = t.range ?? RANGE;
      const out = Math.max(Math.abs(at[0] - eye[0]), Math.abs(at[1] - eye[1]), Math.abs(at[2] - eye[2])) - range;
      if (out > AFAR) { t.wake = way + Math.min(out - AFAR, REST * (0.7 + 0.3 * ((i * 7 & 15) / 15))); continue; }      // not all of them in the same frame
      const dx = at[0] - eye[0], dy = at[1] - eye[1], dz = at[2] - eye[2], d = Math.hypot(dx, dy, dz) || 0.001;
      if (d > range) { if (!beyond && ahead(t, at, eye, d - range, d)) beyond = t; continue; }
      let s = t.priority >= FIRST_RANK ? null : looked(t, at, eye, look, d);
      const meets = s !== null && t.priority < 0 && pass.miss < (t === current ? ON_IT + STEADY : ON_IT) && pass.depth < metAt, missed = s === null ? 0 : pass.miss, along = pass.depth;
      if (s === null) {
        s = score(d, range, (dx * look[0] + dy * look[1] + dz * look[2]) / d, t.priority);
        if (s === null) continue;
        s += (t === current ? 0.25 : 0) + (t.priority >= FIRST_RANK ? ABOVE_ALL : 0);                 // a small bonus keeps the prompt from flickering
      }
      if (t.id === want) s = Math.max(s, app.input.device === 'touch' ? WANTED + SQUARELY : WANTED);        // a finger has no crosshair to mean something else with
      if (s <= most && !meets) continue;
      if ((t.enabled && !safely(t, 'enabled', t.enabled)) || hidden(eye, at, d)) continue;
      if (meets) { met = t; metAt = along; aimMet[0] = at[0]; aimMet[1] = at[1]; aimMet[2] = at[2]; }
      if (s <= most) continue;
      best = t;
      most = s;
      miss = missed;
      depth = along;
      aim[0] = at[0]; aim[1] = at[1]; aim[2] = at[2];
    }
    if (met && best !== met && best.id !== want && most < ABOVE_ALL / 2 && beside(best, miss, depth, metAt)) { best = met; for (let i = 0; i < 3; i++) aim[i] = aimMet[i]; }
    return beyond && best && most < LOOKED_AT / 2 && nameOf(beyond) !== nameOf(best) ? null : best;
  }

  const open = () => app.player.alive !== false && !app.ui.anyOpen() && !app.travel?.busy && app.store.get('mode') !== 'title';

  function use(t = current) {
    if (!t || !open() || performance.now() - spent < 250) return;
    if (t.enabled && !safely(t, 'enabled', t.enabled)) return;
    spent = performance.now();
    prompt?.press();
    safely(t, 'run', () => t.run());
  }

  function reaches(t) {
    const at = targets.get(t.id) === t && (typeof t.at === 'function' ? safely(t, 'position', t.at) : t.at), eye = app.player.eye();
    return !!at && Math.hypot(at[0] - eye[0], at[1] - eye[1], at[2] - eye[2]) <= (t.range ?? RANGE);
  }
  /** A finger has no crosshair. When somebody strolls past and takes the sign from under it, the tap still goes to what the sign said a moment ago. */
  function tapped() {
    if (before && performance.now() - changed < REACTS && reaches(before)) current = before;
    before = null;
    use();
  }

  app.input.action('interact.use', { label: 'Use', group: 'Playing', keys: ['KeyE'], pad: 'X', when: () => !!current && !current.action }, { down: () => (app.input.device === 'touch' ? tapped() : use()) });

  app.engine.onUpdate(() => {
    if (frame++ % LOOK_EVERY === 0) {
      const next = open() && targets.size ? find() : null;
      if (next !== current) { before = next ? current : null; changed = performance.now(); current = next; wasHeld = true; }                                  // a key that is already down does not count for the new target
      prompt?.show(current);
    }
    // A target may listen to an action of its module instead of the common key.
    if (current?.action) {
      const held = app.input.held(current.action);
      if (held && !wasHeld) use();
      wasHeld = held;
    }
  }, ORDER.UI);

  app.ui.hud({ id: 'interact', slot: 'bottom', order: 0, mount(el) { prompt = createPrompt(app, el, nameOf, tapped); return () => { prompt = null; }; } });

  return {
    /** t.box: { c, h, yaw } middle, half size and turn of the thing, for what is wider than a person. Without it the point `at` stands for something as tall as a body. */
    add(t) {
      if (typeof t?.id !== 'string' || typeof t.run !== 'function' || !t.at) throw new Error('interact.add needs id, at and run.');
      const own = { ...t, owner: app.owner, wake: 0 };
      targets.set(t.id, own);
      list = null;
      return () => { if (targets.get(t.id) === own) { targets.delete(t.id); list = null; } if (current === own) { current = null; prompt?.show(null); } };
    },
    /** fn() gives the id of the target a sentence on the screen is asking for, or null: within reach it has the prompt before its neighbours. One guide speaks at a time, so there is one. */
    prefer(fn) { wanted = fn; },
    /** The target the prompt is showing, with the point it refers to. */
    current: () => (current ? { id: current.id, label: nameOf(current), at: aim.slice() } : null),
  };
}

function createPrompt(app, el, nameOf, tap) {
  const { h } = app.ui;
  const key = h('kbd', {}), text = h('span', {});
  const box = h('button', {
    tabindex: '-1', onclick: tap, 'aria-live': 'polite',
    style: 'display:none;align-items:center;gap:.6rem;min-height:0;margin:0;padding:.5rem .95rem .5rem .55rem;pointer-events:auto;border-left:3px solid var(--bulb);background:var(--ink);'
      + 'box-shadow:var(--lift);color:var(--paper);font:600 var(--t-lg)/1.2 var(--font-ui);transition:transform 90ms',
  }, key, text);
  let shown = null, label = '', glyph = '';
  el.append(box);
  return {
    show(t) {
      if (t !== shown) { shown = t; box.style.display = t ? 'inline-flex' : 'none'; }
      if (!t) return;
      const l = String(nameOf(t) ?? ''), g = app.input.glyph(t.action ?? 'interact.use');
      if (l !== label) text.textContent = label = l;
      if (g !== glyph) key.textContent = glyph = g;
    },
    press() { box.style.transform = 'scale(.95)'; setTimeout(() => { box.style.transform = ''; }, 110); },
  };
}
