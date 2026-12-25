// Somebody of your party, or somebody near you, has begun at a machine for two: a question at the edge of the screen, and one key takes you there.
import { MSG } from '../../shared/ids.js';
import { gameOf } from '../../shared/games/index.js';

/** join(prop id): step in beside whoever stands there. free(): nobody is asked while standing at a machine. late(prop id, words): somebody else has stepped in. */
export function createRing(app, { join, free, late }) {
  const cards = new Map();               // prop id -> takes its question back
  const drop = id => { const off = cards.get(id); cards.delete(id); off?.(); };

  app.net.on(MSG.ring, d => {
    if (d.taken) late(d.key, cards.has(d.key) ? d.taken : '');       // without a card the own yes is under way, and its answer says the same
    drop(d.key);
    const game = gameOf(d.game);
    if (d.off || !game || !free()) return;
    const title = `${d.by} is at ${game.title}`, social = app.tryUse('social');
    if (!social?.ask) { app.ui.toast(`${title}. It takes two: step in at the machine.`, { icon: 'gamepad-2', ms: d.seconds * 1000 }); return; }
    cards.set(d.key, social.ask({
      id: `arcade.ring.${d.key}`, icon: 'gamepad-2', tone: 'bulb', title, text: game.mode === 'together' ? 'It takes two. You?' : 'One against one. You?', yes: 'Join', no: 'Not now', seconds: d.seconds, urgent: true,
      onYes() { cards.delete(d.key); return join(d.key); },
      onNo() { cards.delete(d.key); return app.net.request(MSG.decline, { id: d.key }).catch(() => {}); },
      onGone() { cards.delete(d.key); app.ui.toast(`${d.by} no longer waits for you at ${game.title}. There may still be room: step in at the machine.`, { icon: 'gamepad-2' }); },
    }));
  });
  app.bus.on('world:leave', () => { for (const id of [...cards.keys()]) drop(id); });
}
