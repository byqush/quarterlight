// One prompt for everything in the world that can be used. Whatever is nearest and most looked at wins, so two things never ask at once.
import { ORDER } from '../../shared/constants.js';

const RANGE = 3;
const LOOK_EVERY = 4;              // frames between two searches
const HASTE = 40;                  // m/s: nothing that can be used comes closer faster than this
const REST = 20;                   // metres of way after which even the farthest target is looked at again, half a second at HASTE

/**
 * How much a target wants the prompt; higher wins, null when it is out of question.
 * d: distance from the eye, range: how far it reaches, facing: -1 behind .. 1 exactly in the middle of the view.
 */
export function score(d, range, facing, priority = 0) {
  if (d > range) return null;
  if (facing < 0.25 && d > 1.3) return null;                   // behind the shoulder counts only when we nearly stand in it
  return priority * 10 + facing * 2 - d / range;
}

export function createInteract(app) {
  const targets = new Map(), blockers = [0, 0, 0], aim = [0, 0, 0];
  const seen = [NaN, NaN, NaN];      // where the eye was at the last search
  let list = null, way = 0, last = 0, current = null, frame = 0, prompt = null, wasHeld = false, spent = 0;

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

  function find() {
    const { player } = app, eye = player.eye(), look = player.look();
    let best = null, most = -Infinity;
    advance(eye);
    list ??= [...targets.values()];
    for (let i = 0; i < list.length; i++) {
      const t = list[i];
      if (t.wake > way) continue;
      const at = typeof t.at === 'function' ? safely(t, 'position', t.at) : t.at;
      if (!at) continue;
      const range = t.range ?? RANGE;
      const out = Math.max(Math.abs(at[0] - eye[0]), Math.abs(at[1] - eye[1]), Math.abs(at[2] - eye[2])) - range;
      if (out > 0) { t.wake = way + Math.min(out, REST * (0.7 + 0.3 * ((i * 7 & 15) / 15))); continue; }      // not all of them in the same frame
      const dx = at[0] - eye[0], dy = at[1] - eye[1], dz = at[2] - eye[2], d = Math.hypot(dx, dy, dz) || 0.001;
      const s = score(d, range, (dx * look[0] + dy * look[1] + dz * look[2]) / d, t.priority);
      if (s === null || s + (t === current ? 0.25 : 0) <= most) continue;                         // a small bonus keeps the prompt from flickering
      if ((t.enabled && !safely(t, 'enabled', t.enabled)) || hidden(eye, at, d)) continue;
      best = t;
      most = s + (t === current ? 0.25 : 0);
      aim[0] = at[0]; aim[1] = at[1]; aim[2] = at[2];
    }
    return best;
  }

  const open = () => app.player.alive !== false && !app.ui.anyOpen() && !app.travel?.busy && app.store.get('mode') !== 'title';

  function use(t = current) {
    if (!t || !open() || performance.now() - spent < 250) return;
    if (t.enabled && !safely(t, 'enabled', t.enabled)) return;
    spent = performance.now();
    prompt?.press();
    safely(t, 'run', () => t.run());
  }

  app.input.action('interact.use', { label: 'Use', group: 'Playing', keys: ['KeyE'], pad: 'X', when: () => !!current && !current.action }, { down: () => use() });

  app.engine.onUpdate(() => {
    if (frame++ % LOOK_EVERY === 0) {
      const next = open() && targets.size ? find() : null;
      if (next !== current) { current = next; wasHeld = true; }                                  // a key that is already down does not count for the new target
      prompt?.show(current);
    }
    // A target may listen to an action of its module instead of the common key.
    if (current?.action) {
      const held = app.input.held(current.action);
      if (held && !wasHeld) use();
      wasHeld = held;
    }
  }, ORDER.UI);

  app.ui.hud({ id: 'interact', slot: 'bottom', order: 0, mount(el) { prompt = createPrompt(app, el, nameOf, () => use()); return () => { prompt = null; }; } });

  return {
    add(t) {
      if (typeof t?.id !== 'string' || typeof t.run !== 'function' || !t.at) throw new Error('interact.add needs id, at and run.');
      const own = { ...t, owner: app.owner, wake: 0 };
      targets.set(t.id, own);
      list = null;
      return () => { if (targets.get(t.id) === own) { targets.delete(t.id); list = null; } if (current === own) { current = null; prompt?.show(null); } };
    },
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
