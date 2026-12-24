// The lights go off for a moment: everybody is warned, everything is saved, and the launcher does what the server cannot do to itself.
// Frozen while the workers build: ask the lead.
import { MSG } from '../shared/ids.js';
import { deskOf, launcherOf, writeJson } from './files.js';

const GRACE_MS = 15000;                  // if the launcher has not taken the wish by then, life goes on and people are told

export function createClosing(k) {
  const { dataDir } = k.config;
  let plan = null;                       // { at, why, back, to, off, kept }

  const told = () => ({ at: plan?.at ?? null, why: plan?.why ?? '', back: plan?.back ?? false, to: plan?.to ?? '' });
  function clear() { plan?.off(); plan = null; k.net.toAll(MSG.closing, told()); }

  k.bus.on('room:join', ({ player }) => { if (plan) player.send(MSG.closing, told()); });

  return {
    get at() { return plan?.at ?? null; },
    launcher: () => launcherOf(dataDir),
    stay() { const kept = plan?.kept; if (plan) clear(); kept?.(); },
    /**
     * Asks the launcher for something after a warning. wish: { do: 'restart' } | { do: 'network', open } | { do: 'restore', file }.
     * why: one short sentence that everybody reads. to: the moment a copy is from, in words. kept: called when somebody takes it back. Returns the server time at which it happens.
     */
    ask(wish, { by, why, seconds, to = '', kept = null }) {
      if (!launcherOf(dataDir)) k.fail('Quarterlight was not started with START.bat, so it cannot do this by itself. Close it and start it with START.bat.');
      if (plan) k.fail('Something is announced already. Take it back first.');
      const at = k.now() + seconds * 1000;
      const off = k.after(seconds * 1000, () => {
        try { writeJson(deskOf(dataDir).wish, { id: k.uid('wish'), ...wish, by: by.name, at: Date.now() }); } catch (err) { k.log.error('the wish could not be written:', err); clear(); return; }
        if (plan) plan.off = k.after(GRACE_MS, () => { k.log.warn('the launcher did not answer'); clear(); });
      });
      plan = { at, why, back: wish.do === 'restore', to, off, kept };
      k.net.toAll(MSG.closing, told());
      k.log.info(`${by.name} asked for "${wish.do}" in ${seconds} s`);
      return at;
    },
  };
}
