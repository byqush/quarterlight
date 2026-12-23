// Makes blocked people vanish from this screen: figure, name, footsteps, the E prompt. Nothing here is ever told to anybody else. Owner: W09.5.
//
// The kernel does the vanishing (players.hide). It needs no news about who comes and goes: every frame it is looked up whether one of the few blocked ids
// is in the room and on duty, so somebody who arrives, comes back after a lost line or becomes a moderator is right before the first picture is drawn.
import { ORDER, roleAtLeast } from '../../../shared/constants.js';

export function createBlocked(app) {
  let gone = [];                                   // { id, told: what players.hide was told last }

  /** Moderators and admins stay visible, so that they can do their work for everybody. */
  const onDuty = p => roleAtLeast(p.role, 'mod');

  app.engine.onUpdate(() => {
    const { players } = app;
    for (let i = 0; i < gone.length; i++) {
      const rec = gone[i], p = players.get(rec.id);
      if (!p) continue;
      const hide = !p.me && !onDuty(p);
      if (hide !== rec.told) players.hide(rec.id, rec.told = hide);
    }
  }, ORDER.ENTITIES - 1);                          // right before the kernel moves people

  return {
    /** ids: everybody who is blocked now. Whoever is no longer among them is back at once. */
    set(ids) {
      const now = new Set(ids), kept = new Map(gone.map(rec => [rec.id, rec]));
      for (const rec of gone) if (!now.has(rec.id) && rec.told) app.players.hide(rec.id, false);
      gone = [...now].map(id => kept.get(id) ?? { id, told: false });
    },
  };
}
