// A lamp that goes on or off lights a room anew, and that is work for every wall around it. A lamp that blinks must not cost that at every blink: its bulb
// goes on blinking, the light it throws stays on, and once the lamp has come to rest the room is as bright or dark as it should be.
const QUICK = 3, WITHIN_MS = 2000;       // so many flips in this time are somebody at a switch, more are a blinking lamp
const REST_MS = 900;                     // without a flip, and it has come to rest

export function createSteady({ now = () => performance.now(), wait = setTimeout, stop = clearTimeout } = {}) {
  const lamps = new Map();               // id -> { flips: times of the last ones, thrown: does its light lie on the walls, timer }
  return {
    /** The lamp has just gone on or off. cast() throws its light as it is at that moment: now, or when it has come to rest. */
    flip(id, on, cast) {
      let l = lamps.get(id);
      if (!l) lamps.set(id, l = { flips: [], thrown: !on, timer: 0 });
      const t = now();
      while (l.flips.length && t - l.flips[0] >= WITHIN_MS) l.flips.shift();
      l.flips.push(t);
      stop(l.timer);
      l.timer = 0;
      if (l.flips.length <= QUICK || (on && !l.thrown)) { l.thrown = on; cast(); return; }
      if (on !== l.thrown) l.timer = wait(() => { l.timer = 0; l.thrown = on; cast(); }, REST_MS);
    },
    /** It was taken away, or its light has been thrown anew by somebody else. */
    forget(id) { stop(lamps.get(id)?.timer); lamps.delete(id); },
  };
}
