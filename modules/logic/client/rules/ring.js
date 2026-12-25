// Somebody near you, or somebody of your party, begins a game: a question at the edge of the screen, and one key takes you along.
const ASKS = {
  together: d => [`${d.by} is waiting at ${d.title}`, 'It takes more than one. Come along?'],
  round: d => (d.waits ? [`${d.by} is waiting at ${d.title}`, 'It needs somebody to play against. You?'] : [`${d.by} starts ${d.title}`, 'There is room for you.']),
  run: d => [`${d.by} plays ${d.title}`, 'Everybody has their own clock. Run too?'],
};
/** What is said to somebody who has not answered, when the question is over: what happened, and what is still possible. */
export const ENDED = {
  begun: d => `${d.title} has begun without you. ${d.kind === 'together' ? 'You can still join at the cabinet.' : 'Take the next round at the cabinet.'}`,
  soon: d => `${d.title} has not begun yet. You can still join at the cabinet.`,
  waits: d => `${d.title} still waits for somebody. Join at the cabinet.`,
  open: d => `${d.title} stays open. Run whenever you like, from the cabinet.`,
  over: d => `${d.title} was called off.`,
};

export function ring(app, tools) {
  const cards = new Map();                 // cabinet id -> takes its question back
  const asked = new Map();                 // cabinet id -> the question that has no answer yet. It outlives its card by a blink: that the time is up, the server says
  const drop = id => { cards.get(id)?.(); cards.delete(id); };
  const ask = (kind, id) => { asked.delete(id); return app.net.request(kind, { id }).catch(err => app.ui.toast(err.message, { kind: 'warn' })); };

  app.net.on('logic.ring', d => {
    drop(d.game);
    const was = asked.get(d.game);
    asked.delete(d.game);
    if (d.off) { if (was && ENDED[d.why]) app.ui.toast(ENDED[d.why](was), { icon: 'gamepad-2' }); return; }
    asked.set(d.game, d);
    const [title, text] = (ASKS[d.kind] ?? ASKS.round)(d), social = app.tryUse('social');
    if (!social?.ask) { app.ui.toast(`${title}. Join at the cabinet.`, { icon: 'gamepad-2', ms: d.seconds * 1000 }); return; }
    cards.set(d.game, social.ask({
      id: `logic.ring.${d.game}`, icon: 'gamepad-2', tone: 'bulb', title, text, yes: 'Join', no: 'Not now', seconds: d.seconds, urgent: true,       // urgent: the round begins by itself, so the card is seen above an open menu too
      onYes() { cards.delete(d.game); tools?.away?.(); return ask('logic.join', d.game); },         // whoever was building comes to play, with empty hands: the keys of the game are asleep while building
      onNo() { cards.delete(d.game); return ask('logic.decline', d.game); }, onGone() { cards.delete(d.game); },
    }));
  });
  app.bus.on('world:leave', () => { for (const id of [...cards.keys()]) drop(id); asked.clear(); });
}
