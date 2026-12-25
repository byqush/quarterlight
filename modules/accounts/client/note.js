// One small card in the lane of questions, for what this module would like to ask and what can wait. It is the card of the social module, so the two
// keys, the place on a phone and the look are those of every other question. It never stands beside something else that wants an answer.
const LOOK_MS = 300;
const KEYS = ['social.yes', 'social.no'];
const OTHERS = '.social-ask:not([data-ask^="accounts."]), .social-party-tally:not([hidden])';      // an invitation, a party on its way, a party that is asked whether it is ready

export function createNote(a) {
  const { app } = a, { ui } = app;
  let stands = false;

  /** Do the keys of the card mean something else just now? N opens the wires of a world in which one may build; elsewhere it only says that there are none. */
  function meant() {
    const all = app.input.actions(), mine = new Set(all.filter(x => KEYS.includes(x.id)).flatMap(x => [...x.keys, x.pad]));
    return all.some(x => !KEYS.includes(x.id) && [...x.keys, x.pad].some(key => key && mine.has(key)) && (x.id === 'logic.wires' ? app.player.can('build') : x.usable));
  }
  /** Is this player in the middle of something, or is somebody asking them something? but: words that do not count, see app.ui.occupied. */
  const engaged = (...but) => ui.occupied(...but) !== '' || Boolean(ui.root.querySelector(OTHERS)) || meant();

  return {
    engaged,
    get stands() { return stands; },
    /**
     * Shows the card, { id, icon, title, text, yes, no, seconds, onYes, onNo, onGone }, one at a time. As soon as something else begins it is taken away and onAside runs:
     * nobody has answered, so it may come back. False when there is no lane to put it in.
     */
    show({ onYes, onNo, onGone, onAside, ...d }) {
      const ask = app.tryUse('social')?.ask;
      if (!ask || stands) return false;
      let look = 0;
      const end = fn => () => { clearInterval(look); stands = false; return fn?.(); };
      stands = true;
      const close = ask({ tone: 'bulb', ...d, onYes: end(onYes), onNo: end(onNo), onGone: end(onGone) });
      look = setInterval(() => { if (engaged('typing')) { close(); end(onAside)(); } }, LOOK_MS);
      return true;
    },
  };
}
