// Moving through the interface without a mouse: arrow keys and a gamepad walk from control to control.
//
// Every press on the gamepad is offered to the page first: the element with the focus gets a bubbling, cancelable event "ui:pad" with
// detail { button, repeat, stick }. button is one of PAD_BUTTONS; directions of the left stick come as Up, Down, Left and Right with
// stick: true. Whoever calls preventDefault() keeps the press (the on-screen keyboard and the key settings do). Otherwise:
//   directions walk or change a value, A presses, B goes one step back, LB and RB turn the pages of a panel, the menu button closes.
import { firstOf, focusables, isTyping, moveFocus, paintRange } from './ui-dom.js';
import { PAD_BUTTONS } from './player-keys.js';

const FIRST_REPEAT = 380, NEXT_REPEAT = 130;    // ms while a direction is held
const SCROLL = 900;                             // pixels per second with the right stick fully pushed
const ARROWS = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] };
const DIRS = { Up: [0, -1], Down: [0, 1], Left: [-1, 0], Right: [1, 0] };
const LINES = 90;                               // pixels, for one press of an arrow in a page of text without controls
const PAGE = { PageUp: -0.9, PageDown: 0.9, Home: -1e6, End: 1e6 };       // of the height of what is read
const bit = name => 1 << PAD_BUTTONS.indexOf(name);
const HELD = bit('Up') | bit('Down') | bit('Left') | bit('Right') | bit('X');      // these repeat while they are held
const PAGES = '.tabs, [role=tablist], .set-side';
const CURRENT = '[aria-selected=true], [aria-current=true], [aria-current=page], [aria-pressed=true]';
const SWATCHES = ['#ff7a3d', '#ffb13d', '#ffd27a', '#f5ecdd', '#8fd16a', '#38d6c4', '#6aa8ff', '#5b6ee1', '#d58bff', '#ff4f7b', '#a8431a', '#8d8799', '#241a38', '#0d1020'];

/** True when the control under the focus wants this direction for itself: sliders, lists and text. */
function keepsArrow(el, dx) {
  if (!el) return false;
  if (el.localName === 'select' || el.isContentEditable || el.localName === 'textarea') return true;
  if (el.localName !== 'input') return false;
  if (el.type === 'range') return dx !== 0;
  return isTyping(el) && (dx !== 0 || el.type === 'number');
}

function changed(el) {
  if (el.type === 'range') paintRange(el);
  el.dispatchEvent(new Event('input', { bubbles: true }));
  el.dispatchEvent(new Event('change', { bubbles: true }));
}

/** Changes a slider, a list, a colour or a choice by one step, where the browser does not do it for us. False when the control has no steps. */
function nudge(el, dx, times = 1) {
  if (el?.localName === 'input' && el.type === 'range') { if (dx > 0) el.stepUp(times); else el.stepDown(times); changed(el); return true; }
  if (el?.localName === 'input' && el.type === 'color') {
    const at = SWATCHES.indexOf(el.value.toLowerCase());
    el.value = SWATCHES[(at + dx + SWATCHES.length) % SWATCHES.length];
    changed(el);
    return true;
  }
  if (el?.localName === 'select') {
    const i = Math.min(el.options.length - 1, Math.max(0, el.selectedIndex + dx));
    if (i !== el.selectedIndex) { el.selectedIndex = i; changed(el); }
    return true;
  }
  if (el?.getAttribute?.('role') === 'radio') return !el.dispatchEvent(new KeyboardEvent('keydown', { key: dx > 0 ? 'ArrowRight' : 'ArrowLeft', bubbles: true, cancelable: true }));
  return false;
}

/** The first row of pages that can be seen, with its buttons. */
function pagesIn(root) {
  for (const box of root.querySelectorAll(PAGES)) {
    const buttons = [...box.querySelectorAll('button, [role=tab]')].filter(b => !b.disabled && b.checkVisibility());
    if (buttons.length > 1) return { box, buttons, at: buttons.findIndex(b => b.matches(CURRENT)) };
  }
  return null;
}

function turnPage(root, by) {
  const pages = pagesIn(root);
  if (!pages) return false;
  const n = pages.buttons.length, onPages = pages.box.contains(document.activeElement);
  pages.buttons[((pages.at < 0 ? (by > 0 ? -1 : n) : pages.at) + by + n) % n].click();
  // The click may have drawn everything anew. The focus stays with the pages, or goes to the first control of the new one.
  const now = pagesIn(root);
  if (!now || (!onPages && root.contains(document.activeElement) && document.activeElement !== root)) return true;
  const current = now.buttons[Math.max(0, now.at)];
  const target = onPages ? current : focusables(root).find(el => now.box.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING && !now.box.contains(el)) ?? current;
  target.focus({ focusVisible: true });
  current.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  return true;
}

const scrolls = el => el.scrollHeight > el.clientHeight + 4 && /auto|scroll/.test(getComputedStyle(el).overflowY);

/**
 * @param {{ roots(): HTMLElement[], escape(): void }} host  roots() is empty while nothing is open
 */
export function createNav(host) {
  let held = null, since = 0, repeats = 0, before = 0, idle = true, padSeen = -Infinity, last = 0, scroller = null;

  /** Handles an arrow key, or one of those that turn pages. Returns true when it was used up. */
  function arrow(e) {
    const dir = ARROWS[e.key], page = PAGE[e.key];
    if ((!dir && !page) || e.ctrlKey || e.altKey || e.metaKey || e.shiftKey) return false;
    const roots = host.roots(), el = document.activeElement;
    if (!roots.length) return false;
    // At the end of a page the browser must not have the key either: it would move the slider that was touched last, out of sight.
    if (page) return !(keepsArrow(el, 1) && (el.localName !== 'input' || Math.abs(page) > 1)) && (scroll(roots, page) || (el?.type === 'range' && !!scrollable(roots)));
    if (keepsArrow(el, dir[0])) return false;
    return moveFocus(roots, dir[0], dir[1]) || (dir[1] !== 0 && scroll(roots, 0, dir[1] * LINES));
  }

  /** Moves what is read by a share of its height or by pixels. False at the end, or where there is nothing to scroll. */
  function scroll(roots, share, px = 0) {
    const el = scrollable(roots), was = el?.scrollTop;
    if (el) el.scrollTop += share * el.clientHeight + px;
    return !!el && el.scrollTop !== was;
  }

  function findPad() {
    const pads = navigator.getGamepads?.();
    if (pads) for (let i = 0; i < pads.length; i++) if (pads[i]?.connected && pads[i].buttons.length >= 12) return pads[i];
    return null;
  }

  function stickOf(pad) {
    const x = pad.axes[0] ?? 0, y = pad.axes[1] ?? 0;
    if (Math.max(Math.abs(x), Math.abs(y)) < 0.6) return null;
    return Math.abs(y) >= Math.abs(x) ? (y < 0 ? 'Up' : 'Down') : (x < 0 ? 'Left' : 'Right');
  }

  /** What moves with the right stick: whatever holds the focus, otherwise the first thing in the panel that can be scrolled. */
  function scrollable(roots) {
    for (let el = document.activeElement; el && roots.some(r => r.contains(el)); el = el.parentElement) if (scrolls(el)) return el;
    if (scroller?.isConnected && scroller.scrollHeight > scroller.clientHeight + 4 && roots.some(r => r.contains(scroller))) return scroller;
    scroller = null;
    for (const root of roots) { scroller = scrolls(root) ? root : [...root.querySelectorAll('*')].find(scrolls) ?? null; if (scroller) break; }
    return scroller;
  }

  /** Once per frame: reads the first gamepad while something is open. */
  function poll() {
    const pad = findPad();
    if (!pad) { held = null; before = 0; idle = !host.roots().length; return; }       // a gamepad shows itself with its first press, and that press counts
    const now = performance.now(), dt = Math.min(0.1, (now - last) / 1000), stick = stickOf(pad);
    last = now;
    let down = 0;
    for (let i = 0; i < PAD_BUTTONS.length; i++) { const b = pad.buttons[i]; if (b && (b.pressed || b.value > 0.5)) down |= 1 << i; }
    if (stick || down) padSeen = now;
    const fresh = down & ~before;
    before = down;

    let roots = host.roots(), loose = false;
    if (!roots.length && isTyping()) {                            // a line of text outside of every panel, such as the chat
      const line = document.activeElement.closest('.hud-part, .layer > *');
      if (line) { roots = [line]; loose = true; }
    }
    const hold = down & bit('Up') ? 'Up' : down & bit('Down') ? 'Down' : down & bit('Left') ? 'Left' : down & bit('Right') ? 'Right' : stick ?? (down & bit('X') ? 'X' : null);
    if (!roots.length || idle) { idle = !roots.length; held = hold; since = now + 1e9; return; }      // what was pressed to open a panel must not also act inside it

    const y = pad.axes[3] ?? 0;
    if (Math.abs(y) > 0.25) { const el = scrollable(roots); if (el) el.scrollTop += y * SCROLL * dt; }
    for (let i = 0, rest = fresh & ~HELD; rest; i++, rest >>= 1) if (rest & 1) { press(roots, loose, PAD_BUTTONS[i], false, false); return; }
    if (hold !== held) { held = hold; since = now; repeats = 0; if (hold) press(roots, loose, hold, false, hold === stick); return; }
    if (hold && now - since > (repeats ? NEXT_REPEAT : FIRST_REPEAT)) { since = now; repeats++; press(roots, loose, hold, true, hold === stick); }
  }

  function press(roots, loose, button, repeat, stick) {
    const from = document.activeElement, root = roots.find(r => r.contains(from)) ?? roots.at(-1), inside = root.contains(from);
    if (!(inside ? from : root).dispatchEvent(new CustomEvent('ui:pad', { bubbles: true, cancelable: true, detail: { button, repeat, stick } }))) return;
    if (DIRS[button]) step(roots, ...DIRS[button]);
    else if (button === 'A') choose(root, inside && from !== root ? from : null);
    else if (button === 'LB' || button === 'RB') turnPage(root, button === 'RB' ? 1 : -1);
    else if (button === 'B' || button === 'Start') {
      if (loose) from.blur();
      else if (button === 'Start' && root.id === 'screen-title') focusTarget(root)?.click();     // PRESS START means this button too
      else host.escape();
    }
  }

  /** The control a view offers first. */
  const focusTarget = root => { const all = focusables(root); return all.find(el => el.matches('[data-autofocus]')) ?? all.find(el => el.matches('.primary')) ?? firstOf(all); };

  function choose(root, el) {
    if (!el) { focusTarget(root)?.focus({ focusVisible: true }); return; }
    if (el.localName === 'select') { if (el.options.length) { el.selectedIndex = (el.selectedIndex + 1) % el.options.length; changed(el); } return; }
    if (el.localName === 'input' && el.type === 'color') { nudge(el, 1); return; }
    el.click();
  }

  function step(roots, dx, dy) {
    if (dx && nudge(document.activeElement, dx, repeats > 14 ? 4 : repeats > 6 ? 2 : 1)) return;
    if (!moveFocus(roots, dx, dy) && dy) scroll(roots, 0, dy * LINES);          // a page of text without controls is read this way
  }

  return { arrow, poll, padInUse: () => performance.now() - padSeen < 8000 };
}
