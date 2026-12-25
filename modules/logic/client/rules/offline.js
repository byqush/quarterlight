// A round lives in the memory of the server. A short break of the line keeps it; a server that was started anew, or a break that took too long, does not.
// The state then only says that nothing runs here, so whoever was in the middle of it hears it from us once the connection is back.
// F5 leaves the room and with it the game, so the page before leaves a note for the next one.
const NOTE = 'ql.logic.round';           // for this tab only

/** What is lost when the line breaks now, or null: a result that hangs on the wall already is no loss. */
const inTheMiddle = ({ id, game, me }) => (id && game.phase !== 'over' && me?.state !== 'done' ? { id, t0: game.t0, what: game.kind === 'run' ? 'your run' : 'the round' } : null);
const big = text => text[0].toUpperCase() + text.slice(1);

/** What the page before this one left, once. */
function left() {
  try { const note = JSON.parse(sessionStorage.getItem(NOTE)); sessionStorage.removeItem(NOTE); return note && typeof note === 'object' ? note : null; } catch { return null; }
}

export function offline(app, now) {
  const here = () => ({ who: app.store.get('me')?.id, world: app.store.get('world')?.id });
  let held = null;                         // until the connection is back, however often it breaks before that
  let note = globalThis.window ? left() : null;

  /** `again`: what to do at the cabinet, as long as it stands there. */
  const say = (text, id, again = 'Start it again at the cabinet.') => app.ui.toast(app.props.get(id) ? `${text} ${again}` : text, { kind: 'warn', ms: 9000 });

  app.bus.on('net:lost', () => { held ??= inTheMiddle(now.mine); });
  app.bus.on('net:back', () => {
    const was = held, game = was && now.games.get(was.id);
    held = null;
    if (!was || now.mine.id === was.id) return;
    // The others may still be at it: the server gives a place away after a while, not the whole round.
    if (was.what === 'the round' && game?.phase === 'on' && game.t0 === was.t0) say('The round went on without you.', was.id, 'Join it again at the cabinet.');
    else say(`${big(was.what)} ended while you were offline.`, was.id);
  });

  globalThis.window?.addEventListener('pagehide', () => {
    const is = held ?? inTheMiddle(now.mine);
    if (is) try { sessionStorage.setItem(NOTE, JSON.stringify({ ...is, ...here() })); } catch { /* a private window forgets it */ }
  });
  app.bus.on('world:enter', () => {
    const was = note, { who, world } = here();
    note = null;
    if (was && was.who === who && was.world === world && now.mine.id !== was.id) say(`You left the page, and with it ${was.what === 'your run' ? 'your run' : 'the round'}.`, was.id);
  });
}
