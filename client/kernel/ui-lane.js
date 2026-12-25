// Where messages stand. In the world they hang at the upper right, below the coins and below whatever is in the way there. While a panel is open they
// never lie on its name, its buttons, its pages or its text: they take the free part of its title bar, or the room beside it, and where there is
// neither, as on a phone, the line right below the title bar. A module may lay something over a panel that cannot wait: an element right below #ui with
// data-over. Messages stand above it, or below it when it hangs in the upper half.
const MANY = 4;                 // messages at once
const IN_HEAD = 20, BESIDE = 18;   // rem of free width that a message needs in a title bar, and beside a panel
const GAP = 8;                  // px between what hangs at the upper edge and a question below it
const WIDEST = 44, CORNER = 24, BELOW = 34;    // rem, the widest a message gets in each place

export function createLane(root, layers, lane, roomChanged) {
  const topSlot = layers.hud.querySelector('.at-top'), rightSlot = layers.hud.querySelector('.at-right');
  let where = '', lowest = -1, over = null;
  const px = (name, value) => root.style.setProperty(`--toast-${name}`, value === null ? 'auto' : `${Math.round(value)}px`);

  /** What stands in a title bar, as [left, right] of the free part behind the name. */
  function freeInHead(head, rem) {
    const name = head.querySelector('h2')?.getBoundingClientRect(), box = head.getBoundingClientRect();
    if (!name) return [box.left + rem, box.right - rem];                 // the marquee of the menu says nothing that has to be read
    const parts = [...head.children].flatMap(el => (el.classList.contains('panel-tools') ? [...el.children] : [el])).filter(el => el.offsetWidth).map(el => el.getBoundingClientRect().left);
    return [name.right + rem, Math.min(box.right, ...parts.filter(left => left > name.right)) - rem];
  }

  /** 'head', 'beside', 'below', or '' when there is no panel in the middle that could be covered. */
  function overPanel() {
    const panel = layers.panel.querySelector('.panel.side-center:not([hidden])'), head = panel?.querySelector('.cab-marquee') ?? panel?.querySelector('.panel-head');
    if (!head?.offsetWidth || layers.dialog.childElementCount) return '';
    const rem = parseFloat(getComputedStyle(document.documentElement).fontSize), page = root.getBoundingClientRect(), box = panel.getBoundingClientRect(), bar = head.getBoundingClientRect();
    const [from, to] = freeInHead(head, rem), sign = head.matches('.cab-marquee');
    const left = layers.panel.querySelector('.panel.side-left')?.getBoundingClientRect().right ?? page.left, room = box.left - left, beside = room >= BESIDE * rem;
    if (sign ? !beside : to - from >= IN_HEAD * rem) {
      const width = Math.min(to - from, (sign ? CORNER : WIDEST) * rem);
      px('x', (sign ? (from + to - width) / 2 : to - width) - page.left); px('width', width); px('y', bar.top - page.top + 0.45 * rem);
      return 'head';
    }
    if (beside) {
      px('x', left - page.left + rem); px('width', Math.min(room - 2 * rem, CORNER * rem)); px('y', null);
      return 'beside';
    }
    const width = Math.min(box.width - 1.6 * rem, BELOW * rem);
    px('x', box.left - page.left + (box.width - width) / 2); px('width', width);
    const tabs = panel.querySelector('.tabs, [role=tablist]')?.getBoundingClientRect(), near = tabs && tabs.width > tabs.height && tabs.top - bar.bottom < 2 * rem;      // pages in a row under the name stay in reach
    px('y', Math.max(bar.bottom, near ? tabs.bottom : 0) - page.top + 0.4 * rem);
    return 'below';
  }

  /** --over-low and --over-top: how far whatever lies over a panel reaches into the picture from the lower and from the upper edge. */
  function giveWay() {
    const box = over?.getBoundingClientRect(), page = root.getBoundingClientRect(), upper = box?.top - page.top < page.height / 2;
    const say = (name, reach) => root.style.setProperty(`--over-${name}`, reach > 0 ? `${Math.round(reach + GAP)}px` : '0px');
    say('low', box?.height && !upper ? page.bottom - box.top : 0);
    say('top', box?.height && upper ? box.bottom - page.top : 0);
  }

  function place() {
    giveWay();
    const next = overPanel();
    if (next !== where) { where = next; root.dataset.toasts = next; roomChanged(); }
    // In the world they begin below whatever stands over them: a banner always, the compass on a narrow screen.
    const left = lane.offsetLeft, right = left + lane.offsetWidth;
    let low = 0, edge = topSlot.offsetTop;
    const sign = layers.banner.lastElementChild;                    // while it hangs there, the compass is not to be seen
    const lower = sign ? layers.banner.getBoundingClientRect().top - root.getBoundingClientRect().top : 0;      // whoever builds on a phone has the signs lower, below the way back
    // The slot itself is a row of the grid and half as high as the window, so its parts are asked.
    for (const el of topSlot.children) if (el.offsetHeight) edge = Math.max(edge, el.offsetTop + el.offsetHeight + GAP);
    // A sign lies over all of that, and a question has to be read while it hangs. One that fills the window is a scene, and nobody asks into it.
    // A phone held sideways has no room for both: there the sign is not seen meanwhile (small.css of the shell).
    if (sign?.offsetHeight && root.dataset.shape !== 'wide' && sign.offsetHeight < root.clientHeight / 2) edge = Math.max(edge, lower + sign.offsetTop + sign.offsetHeight + GAP);
    if (edge !== lowest) root.style.setProperty('--top-low', `${lowest = edge}px`);       // before the rest: on a small screen a question of another player hangs from there
    const hung = root.dataset.screen !== 'small' ? [] : [...rightSlot.children].filter(el => el.offsetHeight && getComputedStyle(el).position === 'absolute');
    for (const el of sign ? [sign, ...hung] : [...topSlot.children, ...hung]) {
      if (!el.offsetHeight) continue;
      // A banner, a hint and a question are centred by a transform, and the hint takes no width in its column.
      const width = el.offsetWidth || (el.firstElementChild?.offsetWidth ?? 0), from = (el === sign ? layers.banner.offsetLeft : 0) + (el === sign || hung.includes(el) || !el.offsetWidth ? el.offsetLeft - width / 2 : el.offsetLeft);
      if (from < right && from + width > left) low = Math.max(low, (el === sign ? lower : 0) + el.offsetTop + el.offsetHeight);
    }
    root.style.setProperty('--toast-top', low ? `${low + 12}px` : '0px');
    // And whatever stands at the right edge, such as an invitation, begins below the toasts when there is no room for both side by side.
    const box = lane.getBoundingClientRect(), beside = box.height > 0 && box.left > innerWidth / 2 && [...rightSlot.children].some(el => el.offsetHeight && el.getBoundingClientRect().left < box.right);
    const room = () => root.style.setProperty('--toast-room', beside ? `${Math.max(0, Math.round(box.bottom - rightSlot.getBoundingClientRect().top))}px` : '0px');
    room(); room();                                                  // the slot moves up a little as soon as it gets the room, so it is measured twice
  }

  const sizes = new ResizeObserver(place);
  for (const el of [topSlot, lane, ...topSlot.children, ...rightSlot.children]) sizes.observe(el);
  const parts = new MutationObserver(list => {
    for (const { addedNodes, removedNodes } of list) { for (const el of addedNodes) sizes.observe(el); for (const el of removedNodes) sizes.unobserve(el); }
    place();
  });
  for (const el of [topSlot, rightSlot]) parts.observe(el, { childList: true });
  new MutationObserver(place).observe(layers.banner, { childList: true });
  new MutationObserver(() => {
    const now = root.querySelector(':scope > [data-over]');
    if (now === over) return;
    if (over) sizes.unobserve(over);
    over = now;
    if (over) sizes.observe(over);
    place();
  }).observe(root, { childList: true });
  window.addEventListener('resize', place);
  layers.panel.addEventListener('animationend', e => { if (e.animationName === 'panel-in') place(); });

  /** A phone held sideways: a second message would lie on the line above the buttons. */
  const low = () => root.dataset.screen === 'small' && root.dataset.shape === 'wide';
  return { place, /** How many messages may be seen at once. */ room: () => (where === 'head' || where === 'below' || low() ? 1 : MANY) };
}
