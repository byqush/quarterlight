// Where a line of the fight stands. Usually at the bottom, below the eyes. On a phone held upright the keys of the thumb and the dock lie there, so it hangs at the top, under the wave or the score.
const UPRIGHT = '(max-width: 760px) and (min-height: 481px)';

/** element: what is shown. low and high: its order at the bottom and at the top. Returns { show(on) }. */
export function createPlace(app, id, element, { low, high }) {
  const roots = {}, part = (name, slot, order) => app.ui.hud({ id: name, slot, order, mount(root) { roots[slot] = root; } });
  const parts = { bottom: part(id, 'bottom', low), top: part(`${id}.high`, 'top', high) }, upright = matchMedia(UPRIGHT);
  let on = false;
  function settle() {
    const at = upright.matches ? 'top' : 'bottom';
    if (element.parentNode !== roots[at]) roots[at].append(element);
    for (const [slot, p] of Object.entries(parts)) p.show(on && slot === at);
  }
  upright.addEventListener('change', settle);
  settle();
  return { show(next) { on = next; settle(); } };
}
