// Moving through the interface without a mouse: arrow keys and a gamepad walk from control to control.
import { isTyping, moveFocus } from './ui-dom.js';

const FIRST_REPEAT = 380, NEXT_REPEAT = 130;    // ms while a direction is held
const PAD = { A: 0, B: 1, START: 9, UP: 12, DOWN: 13, LEFT: 14, RIGHT: 15 };
const ARROWS = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] };

/** True when the control under the focus wants this direction for itself: sliders, lists and text. */
function keepsArrow(el, dx) {
  if (!el) return false;
  if (el.localName === 'select' || el.isContentEditable || el.localName === 'textarea') return true;
  if (el.localName !== 'input') return false;
  if (el.type === 'range') return dx !== 0;
  return isTyping(el) && dx !== 0;
}

/** Nudges a slider or a choice with left and right on a gamepad, where the browser does not do it for us. */
function nudge(el, dx) {
  if (el?.localName === 'input' && el.type === 'range') { if (dx > 0) el.stepUp(); else el.stepDown(); el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); return true; }
  if (el?.localName === 'select') {
    const i = Math.min(el.options.length - 1, Math.max(0, el.selectedIndex + dx));
    if (i !== el.selectedIndex) { el.selectedIndex = i; el.dispatchEvent(new Event('change', { bubbles: true })); }
    return true;
  }
  if (el?.getAttribute?.('role') === 'radio') { el.dispatchEvent(new KeyboardEvent('keydown', { key: dx > 0 ? 'ArrowRight' : 'ArrowLeft', bubbles: true, cancelable: true })); return true; }
  return false;
}

/**
 * @param {{ roots(): HTMLElement[], escape(): void }} host  roots() is empty while nothing is open
 */
export function createNav(host) {
  let held = null, since = 0, repeats = 0, before = 0, idle = true, padSeen = -Infinity;

  /** Handles an arrow key. Returns true when it was used up. */
  function arrow(e) {
    const dir = ARROWS[e.key];
    if (!dir || e.ctrlKey || e.altKey || e.metaKey || e.shiftKey) return false;
    const roots = host.roots();
    if (!roots.length || keepsArrow(document.activeElement, dir[0])) return false;
    return moveFocus(roots, dir[0], dir[1]);
  }

  function direction(pad) {
    const b = i => pad.buttons[i]?.pressed, x = pad.axes[0] ?? 0, y = pad.axes[1] ?? 0;
    if (b(PAD.UP) || y < -0.6) return 'ArrowUp';
    if (b(PAD.DOWN) || y > 0.6) return 'ArrowDown';
    if (b(PAD.LEFT) || x < -0.6) return 'ArrowLeft';
    if (b(PAD.RIGHT) || x > 0.6) return 'ArrowRight';
    return null;
  }

  function scroll(roots, pad) {
    const y = pad.axes[3] ?? 0;
    if (Math.abs(y) < 0.25) return;
    for (let el = document.activeElement; el && roots.some(r => r.contains(el)); el = el.parentElement) if (el.scrollHeight > el.clientHeight + 4) { el.scrollTop += y * 14; return; }
  }

  /** Once per frame: reads the first gamepad while something is open. */
  function poll() {
    const pads = navigator.getGamepads?.();
    if (!pads) return;
    let pad = null;
    for (let i = 0; i < pads.length; i++) if (pads[i]?.connected) { pad = pads[i]; break; }
    if (!pad) return;
    const now = performance.now(), dir = direction(pad);
    let down = 0;
    for (const i of [PAD.A, PAD.B, PAD.START]) if (pad.buttons[i]?.pressed) down |= 1 << i;
    if (dir || down) padSeen = now;
    const fresh = down & ~before, roots = host.roots();
    before = down;
    if (!roots.length || idle) { idle = !roots.length; held = dir; since = now + 1e9; return; }      // what was pressed to open a panel must not also act inside it
    if (fresh & (1 << PAD.B | 1 << PAD.START)) { host.escape(); return; }
    if (fresh & (1 << PAD.A)) { const el = document.activeElement; if (roots.some(r => r.contains(el))) el.click(); }
    scroll(roots, pad);
    if (dir !== held) { held = dir; since = now; repeats = 0; if (dir) step(roots, dir); return; }
    if (dir && now - since > (repeats ? NEXT_REPEAT : FIRST_REPEAT)) { since = now; repeats++; step(roots, dir); }
  }
  function step(roots, key) {
    const [dx, dy] = ARROWS[key];
    if (dx && nudge(document.activeElement, dx)) return;
    moveFocus(roots, dx, dy);
  }

  return { arrow, poll, padInUse: () => performance.now() - padSeen < 8000 };
}
