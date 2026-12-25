// The broken line, and the one door that says no. A short break changes nothing: the kernel keeps what was built and sends it again.
// But while the sign that the line broke is on the screen nobody builds, and trying says so. When the world has to be loaded anew
// afterwards, the builder goes on with the same tool, the same slot, the same selection and everything that could be taken back.
// After F5 building goes on with the same tool; the slots are kept by shelf/keep.js, and the last steps by company/remember.js.
const SIGN_MS = 700;                   // modules/net/client/echo.js and client/kernel/ui-hud.js show their sign after this time
const AGAIN_MS = 2500;                 // a held brush asks many times a second and is told once
const BACK = 'ql.build.back';          // where somebody was building when this page was closed, for this tab only
export const OFFLINE = 'You are offline right now. Try again when the connection is back.';

/** What the page before this one left, once. */
function left() {
  try { const was = JSON.parse(sessionStorage.getItem(BACK)); sessionStorage.removeItem(BACK); return was && typeof was === 'object' ? was : null; } catch { return null; }
}

export function createLine(app, core, signMs = SIGN_MS) {
  const { bus, store } = app;
  let broken = false, offline = false, timer = 0, saidAt = -Infinity, said = '', kept = null, before = globalThis.window ? left() : null;

  globalThis.window?.addEventListener('pagehide', () => {
    const lent = core.loans();
    if (!core.active && !lent.length) return;
    try { sessionStorage.setItem(BACK, JSON.stringify({ me: store.get('me')?.id, world: store.get('world')?.id, active: core.active, tool: core.wanted, lent })); } catch { /* a private window forgets it */ }
  });

  bus.on('net:lost', () => {
    if (broken) return;
    broken = true;
    timer = setTimeout(() => { offline = true; }, signMs);
  });
  bus.on('net:back', () => {
    clearTimeout(timer);
    broken = offline = false;
    kept = null;
  });

  return {
    /** Between the moment the line broke and the moment everything is as it was. The world may be left and entered again in between. */
    get broken() { return broken; },
    /** The sign is up. */
    get offline() { return offline; },
    /** True, and the player has been told why, when nothing may be changed right now. */
    refuse() {
      const why = offline ? OFFLINE : app.player.can('build') ? '' : core.why();
      if (!why) return false;
      const now = performance.now();
      if (why !== said || now - saidAt > AGAIN_MS) { said = why; saidAt = now; app.ui.toast(why, { kind: 'warn' }); app.audio?.play('ui:error'); }
      return true;
    },

    /** core.js asks this just before it lets go of a world. now: what has to come back, { active, tool, slot, selection, lent }. */
    leave(now) { kept = broken && (now.active || now.lent.length) ? { ...now, world: store.get('world')?.id } : null; },
    /** And this when a world begins: what lay in the hand, or null when it is another world or an ordinary journey. */
    enter(world) {
      const was = kept, page = before;
      kept = before = null;
      if (page && world && page.world === world.id && page.me === store.get('me')?.id) return { active: page.active === true, tool: page.tool, lent: Array.isArray(page.lent) ? page.lent.filter(Array.isArray) : [] };
      return broken && was && was.world === world?.id ? was : null;
    },
  };
}
