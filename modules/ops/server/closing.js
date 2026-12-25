// The lights go off, for a moment or for tonight: everybody is warned, everything is saved, and the launcher does what the server cannot do to itself.
// Frozen while the workers build: ask the lead.
import { MSG } from '../shared/ids.js';
import { deskOf, launcherOf, writeJson } from './files.js';

const UNSAFE = 'The server cannot save right now. If it stopped, what was built last would be lost.';
const GRACE_MS = 15000;                  // if the launcher has not taken the wish by then, life goes on and people are told

export function createClosing(k) {
  const { dataDir } = k.config;
  let plan = null;                       // { at, why, back, shut, to, over, off, kept }

  /** Going back to a copy gives up the present on purpose. Everything else has to wait until the worlds can be saved. */
  const unsafe = wish => wish.do !== 'restore' && !!k.rooms._trouble;

  const told = () => ({ at: plan?.at ?? null, why: plan?.why ?? '', back: plan?.back ?? false, shut: plan?.shut ?? false, to: plan?.to ?? '', over: plan?.over ?? false });
  function clear() { plan?.off(); plan = null; k.net.toAll(MSG.closing, told()); }

  // After a break in the connection the page has forgotten the seconds, and nobody may be cut off without having read them.
  for (const event of ['room:join', 'room:back']) k.bus.on(event, ({ player }) => { if (plan) player.send(MSG.closing, told()); });

  return {
    get at() { return plan?.at ?? null; },
    /** What is announced ends the evening. */
    get over() { return plan?.over ?? false; },
    launcher: () => launcherOf(dataDir),
    stay() { const kept = plan?.kept; if (plan) clear(); kept?.(); },
    /**
     * Asks the launcher for something after a warning. wish: { do: 'restart' } | { do: 'close' } | { do: 'network', open } | { do: 'restore', file }.
     * why: one short sentence that everybody reads. to: the moment a copy is from, in words. kept: called when somebody takes it back. Returns the server time at which it happens.
     */
    ask(wish, { by, why, seconds, to = '', kept = null }) {
      if (!launcherOf(dataDir)) k.fail('Quarterlight was not started with START.bat, so it cannot do this by itself. Close it and start it with START.bat.');
      if (plan) k.fail(plan.over ? 'It is announced already that Quarterlight closes. Take that back first.' : 'A restart is announced already. Take it back first, or wait until it is over.');
      if (unsafe(wish)) k.fail(`${UNSAFE} Make room on the disk, or close the program that holds the file with the worlds. Then try again.`);
      const at = k.now() + seconds * 1000;
      const off = k.after(seconds * 1000, () => {
        if (unsafe(wish)) { clear(); k.net.toUser(by.id, 'notice', { text: `${UNSAFE} So it keeps running.`, kind: 'warn' }); return; }
        try { writeJson(deskOf(dataDir).wish, { id: k.uid('wish'), ...wish, by: by.name, at: Date.now() }); } catch (err) { k.log.error('the wish could not be written:', err); clear(); return; }
        if (plan) plan.off = k.after(GRACE_MS, () => { k.log.warn('the launcher did not answer'); clear(); });
      });
      plan = { at, why, back: wish.do === 'restore', shut: wish.do === 'network' && !wish.open, to, over: wish.do === 'close', off, kept };
      k.net.toAll(MSG.closing, told());
      k.log.info(`${by.name} asked for "${wish.do}" in ${seconds} s`);
      return at;
    },
  };
}
