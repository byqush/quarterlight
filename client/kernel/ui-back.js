// The way back of the browser. A swipe to the side, the button of a phone or the thumb on a mouse would throw the whole game away.
// So back means what Escape means: one step, and with nothing left the menu. From the title one leaves as from any page, and so does
// whoever goes back twice without touching anything in between: the browser sees to that itself.
const GUARD = 'ql', STILL = 4;                 // STILL: pixels in which a finger has not said yet where it goes

/** Can something under the finger move to that side? A finger to the right brings back what lies on the left. */
export function movesAside(el, dx) {
  if (el.closest('input, select, textarea')) return true;                 // sliders and lines of text keep their finger
  for (; el; el = el.parentElement) {
    const room = el.scrollWidth - el.clientWidth;
    if (room > 1 && (dx > 0 ? el.scrollLeft > 0 : el.scrollLeft < room - 1) && /auto|scroll/.test(getComputedStyle(el).overflowX)) return true;
  }
  return false;
}

export function createBack(app) {
  const playing = () => ![undefined, null, 'title'].includes(app.store.get('mode'));
  const guard = () => { if (!history.state?.[GUARD]) history.pushState({ [GUARD]: 1 }, ''); };
  const press = type => (document.activeElement ?? document.body).dispatchEvent(new KeyboardEvent(type, { key: 'Escape', code: 'Escape', bubbles: true, cancelable: true }));
  app.store.on('mode', () => { if (playing()) guard(); }, true);
  window.addEventListener('popstate', () => { if (playing()) { guard(); press('keydown'); press('keyup'); } });

  // On a page that does not scroll no style sheet forbids the browser to take a finger that goes sideways for the way back.
  let from = null;
  document.addEventListener('touchstart', e => { const [t] = e.touches; from = e.touches.length === 1 ? { x: t.clientX, y: t.clientY, held: null } : null; }, { passive: true });
  document.addEventListener('touchmove', e => {
    if (!from) return;
    const [t] = e.touches, dx = t.clientX - from.x, dy = t.clientY - from.y;
    if (from.held === null && Math.hypot(dx, dy) > STILL) from.held = Math.abs(dx) > Math.abs(dy) && !movesAside(e.target, dx);
    if (from.held && e.cancelable) e.preventDefault();
  }, { passive: false });
}
