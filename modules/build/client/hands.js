// Mouse, or the keyboard alone? Both are the device 'keys' for the kernel, but the signs of the bar have to name what is there to be pressed.
// The last thing used decides: a button or the wheel of a mouse, or a key that stands in for one, or one that turns the view.
// Before a mouse has moved at all on this page there may be none, so until then it is the keys.
const LOOK = ['look.up', 'look.left', 'look.down', 'look.right'];
let alone = false;

export const hands = {
  mouse() { alone = false; },
  keys() { alone = true; },
  /** Asked a few times a second, so somebody who turns the view with keys sees the right signs before the first block. */
  bare(input) {
    if (input.mouse === false) return true;
    if (!alone && typeof input.held === 'function') for (const id of LOOK) if (input.held(id)) { alone = true; break; }
    return alone;
  },
};
