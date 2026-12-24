// Somebody near you, or somebody of your party, begins a game: a question at the edge of the screen, and one key takes you along.
const ASKS = {
  together: d => [`${d.by} is waiting at ${d.title}`, 'It takes more than one. Come along?'],
  round: d => (d.waits ? [`${d.by} is waiting at ${d.title}`, 'It needs somebody to play against. You?'] : [`${d.by} starts ${d.title}`, 'There is room for you.']),
  run: d => [`${d.by} plays ${d.title}`, 'Everybody on their own clock. Run along?'],
};

export function ring(app) {
  const cards = new Map();                 // cabinet id -> takes its question back
  const drop = id => { cards.get(id)?.(); cards.delete(id); };
  const ask = (kind, id) => app.net.request(kind, { id }).catch(err => app.ui.toast(err.message, { kind: 'warn' }));

  app.net.on('logic.ring', d => {
    drop(d.game);
    if (d.off) return;
    const [title, text] = (ASKS[d.kind] ?? ASKS.round)(d), social = app.tryUse('social');
    if (!social?.ask) { app.ui.toast(`${title}. Join at the cabinet.`, { icon: 'gamepad-2', ms: d.seconds * 1000 }); return; }
    cards.set(d.game, social.ask({
      id: `logic.ring.${d.game}`, icon: 'gamepad-2', tone: 'bulb', title, text, yes: 'Join', no: 'Not now', seconds: d.seconds,
      onYes() { cards.delete(d.game); return ask('logic.join', d.game); }, onNo() { cards.delete(d.game); return ask('logic.decline', d.game); }, onGone() { cards.delete(d.game); },
    }));
  });
  app.bus.on('world:leave', () => { for (const id of [...cards.keys()]) drop(id); });
}
