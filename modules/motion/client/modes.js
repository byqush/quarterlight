// Which handler moves the body in which mode. The kernel has a plain glider and plain floating of its own; a mode is only replaced once a part
// has set a handler for it, so the platform always moves. Owner: L03, frozen. No three.js and no page in here: the tests run it in Node.

export function createModes({ player }) {
  const sorts = { hook: null, hang: null };
  let now = null;

  /** 'hook' is how others see somebody who hangs from something. data.line says it is a wire, otherwise it is the coin line. */
  const hanging = {
    enter(p, data) {
      now = data?.line ? sorts.hang : sorts.hook;
      if (!now) throw new Error('Nothing to hang from.');
      now.enter?.(p, data);
    },
    step(p, input, dt) { now.step(p, input, dt); },
    exit(p) { const old = now; now = null; old?.exit?.(p); },
  };

  return {
    /** id: 'glide', 'zero', 'grind', 'hook' or 'hang'. */
    set(id, handler) {
      if (typeof handler?.step !== 'function') throw new Error(`motion: the mode "${id}" needs a step function`);
      if (id !== 'hook' && id !== 'hang') { player.mode_(id, handler); return; }
      const first = !sorts.hook && !sorts.hang;
      sorts[id] = handler;
      if (first) player.mode_('hook', hanging);
    },
    has: id => sorts[id] !== undefined && sorts[id] !== null,
  };
}
