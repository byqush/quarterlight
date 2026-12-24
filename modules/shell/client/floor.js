// Who has the floor: twenty modules may want to tell a newcomer something, and nobody listens to two of them. This only keeps count of when the last
// sentence was said that nobody had asked for, and by whom it is still being said. Whoever can wait asks here first: the guide, the hints, the card.
const AFTER_SPEECH = 1500;         // ms: the last word of somebody is still being heard

export function createFloor(app) {
  const { root } = app.ui;
  let last = -Infinity, speech = -Infinity;

  return {
    /** Something was said or appeared just now. */
    take() { last = performance.now(); },
    /** Somebody speaks, for so long. */
    speak(ms) { speech = Math.max(speech, performance.now() + ms + AFTER_SPEECH); last = Math.max(last, speech); },
    /** A voice is to be heard: whoever writes over it is not read. */
    get speaking() { return performance.now() < speech; },
    /** Looks at what the kernel shows by itself, signs and messages. Called a few times a second by whoever watches the situation anyway. */
    look() { if (root.classList.contains('has-banner') || root.querySelector('.toast-lane .toast')) last = Math.max(last, performance.now()); },
    /** Has nothing been said for so long? */
    free: ms => performance.now() - last >= ms,
  };
}
