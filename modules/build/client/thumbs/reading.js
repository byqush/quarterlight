// What a finger on the picture means: a tap, a hold, or neither, because it walks or looks around. No DOM and no clock of its own, so that Node can test it.
// The rule that must never break: a finger that has moved is no tap and no hold any more, however short, long or slanted its way was.
export const TAP_PX = 12;              // a finger may tremble so far. The kernel begins to take it for a look at the same distance
const CALM_PX = 3;                     // and so far from one moment to the next while it still counts as lying there
const SURE_MS = 40;                    // so long before the ring is full somebody looks whether the finger really lies there
export const RING_MS = 150;            // from here on the ring shows that holding does something
export const HOLD_MS = 420;            // and here it is full
export const REST_MS = 1700;           // a thumb that has lain still for so long was resting, not placing
export const WALK_TAP_MS = 240;        // in the corner of the stick only a quick tap counts, for a thumb waits there before it walks
const CORNER = [0.3, 0.55, 0.66];      // that corner: left of the first, below the second, in shares of the picture. Upright below the third, there is much wall above it

export const inCorner = (x, y, w, h) => x < w * CORNER[0] && y > h * CORNER[h > w ? 2 : 1];

/**
 * on: { touch(f) -> 'grip' (an arrow to pull, taken at once), 'face' (something to work on), 'far' (the same, out of reach), 'view' (a tool that knows only taps) or 'air',
 *       tap(f), ring(f or null), hold(f), drop(f, { cancelled, ms }), deaf(f), it has held still where holding means nothing: in the corner, or on something far away }
 * f: { id, x0, y0, x, y, at, due, corner, what, told }, the finger; due: since when nothing has moved, just before its ring is full, or 0.
 * Fingers come with the times of their events. When the picture hangs, their way is heard of late, up to two pictures after it goes on, and a glide would look
 * like a hold: so a full ring counts only after SURE_MS in which pictures went by and nothing moved. Only one finger builds at a time: the newest, until one is held.
 */
export function createReading(on) {
  let f = null, held = false, ringing = false;
  const quiet = () => { if (ringing) { ringing = false; on.ring(null); } };
  const forget = () => { quiet(); f = null; held = false; };

  function take() { held = true; ringing = false; on.hold(f); }

  return {
    get finger() { return f; },
    get held() { return held; },
    down(id, x, y, now, w, h) {
      if (held) return;
      quiet();                                       // two fingers at once: the first one walks or looks
      f = { id, x0: x, y0: y, x, y, at: now, due: 0, corner: inCorner(x, y, w, h), what: 'air', told: false };
      f.what = on.touch(f);
      if (f.what === 'grip') take();
    },
    move(id, x, y) {
      if (f?.id !== id) return;
      if (Math.hypot(x - f.x, y - f.y) >= CALM_PX) f.due = 0;          // on its way just now
      f.x = x; f.y = y;
      if (!held && Math.hypot(x - f.x0, y - f.y0) >= TAP_PX) forget();
    },
    tick(now) {
      if (!f || held || f.corner || f.told || (f.what !== 'face' && f.what !== 'far')) return;
      const ms = now - f.at, far = f.what === 'far';
      if (f.due) { if (ms >= HOLD_MS && now - f.due >= SURE_MS) { if (far) { f.told = true; on.deaf(f); } else take(); } } else if (ms >= HOLD_MS - SURE_MS) f.due = now; else if (ms >= RING_MS && !ringing && !far) { ringing = true; on.ring(f); }
    },
    up(id, now) {
      if (f?.id !== id) return;
      const was = f, ms = now - f.at, dropped = held;
      forget();
      if (dropped) { on.drop(was, { cancelled: false, ms }); return; }
      if (was.told) return;                          // it has been said that nothing comes of it
      if (ms <= (was.corner ? WALK_TAP_MS : was.what === 'view' ? REST_MS : HOLD_MS + 80)) on.tap(was); else if (was.corner && was.what !== 'air' && ms < REST_MS) on.deaf(was);
    },
    /** The finger was taken away: a panel opened, the window lost the focus, or somebody pressed Cancel. id undefined: whichever it is. */
    cancel(id) {
      if (!f || (id !== undefined && f.id !== id)) return;
      const was = f, dropped = held;
      forget();
      if (dropped) on.drop(was, { cancelled: true, ms: 0 });
    },
  };
}
