// The stick and the buttons of a cabinet: keyboard, gamepad and fingers, sampled once per step, so that not even the shortest press is lost. Owner: W16.1.
import { KEY } from '../shared/sim.js';

const KEYS = [
  ['arcade.left', KEY.LEFT, 'Left', ['KeyA', 'ArrowLeft'], 'Left'], ['arcade.right', KEY.RIGHT, 'Right', ['KeyD', 'ArrowRight'], 'Right'],
  ['arcade.up', KEY.UP, 'Up', ['KeyW', 'ArrowUp'], 'Up'], ['arcade.down', KEY.DOWN, 'Down', ['KeyS', 'ArrowDown'], 'Down'],
  ['arcade.a', KEY.A, 'First button', ['Space', 'KeyJ'], 'A'], ['arcade.b', KEY.B, 'Second button', ['ShiftLeft', 'KeyK'], 'X'],
];
const MOVES = { x: ['arcade.left', 'arcade.right'], y: ['arcade.up', 'arcade.down'], xy: ['arcade.up', 'arcade.left', 'arcade.down', 'arcade.right'] };
const WAYS = { x: KEY.LEFT | KEY.RIGHT, y: KEY.UP | KEY.DOWN, xy: KEY.LEFT | KEY.RIGHT | KEY.UP | KEY.DOWN };
const TILT = 0.5;                     // how far the stick of a gamepad has to lean
const REACH = 46, FREE = 13;           // pixels a thumb moves the stick at most, and before it counts

/** Is this a phone in the hand? The kernel only knows after the first finger on the world itself. */
export const byTouch = app => app.input.device === 'touch' || (app.input.device !== 'pad' && matchMedia('(pointer: coarse)').matches);

/** on(): whether a game listens. press(bit): called at the moment a key goes down, for the screens before and after a run. */
export function createStick(app, on, press) {
  let held = 0, fresh = 0, deaf = 0, rested = false, pads = null;        // deaf: buttons that are still down from the press that began the run
  for (const [id, bit, label, keys, pad] of KEYS) {
    app.input.action(id, { label: `Cabinet: ${label.toLowerCase()}`, group: 'Playing', keys, pad, allowInUi: true, priority: 40, when: on }, { down() { set(bit, true); }, up() { set(bit, false); } });
  }
  function set(bit, down) { if (down) { held |= bit; fresh |= bit; press(bit); } else { held &= ~bit; deaf &= ~bit; } }

  /** The left stick of a gamepad: the kernel gives it to nobody while a screen is open. */
  function tilted() {
    if (app.input.device !== 'pad') return 0;
    pads = navigator.getGamepads?.();
    for (let i = 0; pads && i < pads.length; i++) if (pads[i]?.connected && pads[i].buttons.length >= 12) {
      const x = pads[i].axes[0] ?? 0, y = pads[i].axes[1] ?? 0;
      return (x < -TILT ? KEY.LEFT : x > TILT ? KEY.RIGHT : 0) | (y < -TILT ? KEY.UP : y > TILT ? KEY.DOWN : 0);
    }
    return 0;
  }

  /**
   * Asked in every frame while the rule stands there: does somebody want to begin? Any key of the game says yes, and the first button always does. there: the rule can be read by now, what was
   * pressed on the way to the glass was meant for something else. The press that begins is not yet a move, except on a button that is held.
   */
  function eager({ controls: { move, b, hold } = {} }, there) {
    if (!there) { fresh = 0; return false; }
    const uses = (WAYS[move] ?? 0) | KEY.A | (b ? KEY.B : 0), lean = tilted() & uses;
    if (!lean) rested = true;                        // a stick that still leans from walking up to the machine says nothing
    if (!((held | fresh) & uses) && !(rested && lean)) return false;
    fresh = 0;
    if (!hold) deaf = held & (KEY.A | KEY.B);
    return true;
  }

  /** What the keys of a game are called: [{ signs: [text], words }], for the line before a run. */
  function signs(game) {
    const { move, a, b } = game.controls ?? {}, out = [];
    if (move) out.push({ signs: app.input.device === 'pad' ? ['Left stick'] : MOVES[move].map(id => app.input.glyph(id)), words: 'Move' });
    if (a) out.push({ signs: [app.input.glyph('arcade.a')], words: a });
    if (b) out.push({ signs: [app.input.glyph('arcade.b')], words: b });
    return out;
  }

  // ── fingers ─────────────────────────────────────────────────────────────
  /** Follows one finger on an element, but not on the buttons that lie in it: at(x, y) from its middle while it is down, null when it goes up. */
  function finger(el, at) {
    let id = null;
    const say = e => { const r = el.getBoundingClientRect(); at(e.clientX - r.left - r.width / 2, e.clientY - r.top - r.height / 2); };
    el.addEventListener('pointerdown', e => { if (id !== null || e.target.closest('button') !== el.closest('button')) return; e.preventDefault(); id = e.pointerId; try { el.setPointerCapture(id); } catch { /* it has already gone up */ } say(e); });
    el.addEventListener('pointermove', e => { if (e.pointerId === id) say(e); });
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) el.addEventListener(type, e => { if (e.pointerId === id) { id = null; at(null); } });
    el.addEventListener('contextmenu', e => e.preventDefault());
  }
  function button(bit, words) {
    const el = app.ui.h(`button.arcade-thumb${bit === KEY.B ? '.is-second' : ''}`, { tabindex: '-1', type: 'button' }, words);
    finger(el, x => { const down = x !== null; if (down !== el.classList.contains('is-held')) { el.classList.toggle('is-held', down); set(bit, down); } });
    return el;
  }
  function lever(move) {
    const { h } = app.ui, knob = h('i'), el = h(`div.arcade-lever.is-${move}`, { 'aria-label': 'Stick' }, knob), all = [KEY.LEFT, KEY.RIGHT, KEY.UP, KEY.DOWN];
    let now = 0;
    finger(el, (x, y) => {
      let next = 0;
      if (x === null) x = y = 0;
      else {
        if (move === 'x') y = 0; else if (move === 'y') x = 0;
        const far = Math.hypot(x, y), k = far > REACH ? REACH / far : 1;
        // Eight ways: a direction counts when it is more than two fifths of the whole push.
        if (far > FREE) next = (x < -far * 0.38 ? KEY.LEFT : x > far * 0.38 ? KEY.RIGHT : 0) | (y < -far * 0.38 ? KEY.UP : y > far * 0.38 ? KEY.DOWN : 0);
        x *= k; y *= k;
      }
      knob.style.transform = `translate(${x}px, ${y}px)`;
      for (const bit of all) if ((next ^ now) & bit) set(bit, (next & bit) !== 0);
      now = next;
    });
    return el;
  }
  /** Controls for a phone: a stick on the left, buttons on the right. A game with one button only takes the whole screen as well. */
  function thumbs(game, all) {
    const { move, a, b } = game.controls ?? {}, left = move ? lever(move) : null, right = [b ? button(KEY.B, b) : null, a ? button(KEY.A, a) : null].filter(Boolean);
    if (a && !move && !b) finger(all, x => { const down = x !== null; if (down !== all.classList.contains('is-held')) { all.classList.toggle('is-held', down); set(KEY.A, down); } });
    return { left, right };
  }

  return {
    /** The keys for the next step. */
    take() { const now = (held | fresh | tilted()) & ~deaf; fresh = 0; return now; },
    set, signs, thumbs, eager,
    clear() { held = fresh = deaf = 0; rested = false; },
  };
}
