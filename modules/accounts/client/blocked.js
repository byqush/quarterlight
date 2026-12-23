// Makes blocked people vanish from this screen: figure, name, footsteps, the E prompt. Nothing here is ever told to anybody else. Owner: W09.5.
//
// It needs no news about who comes and goes: every frame it looks up the few blocked ids among the people in the room, so somebody who arrives,
// comes back after a lost line or stands in the next world is gone before the first picture with them is drawn.
//
// The kernel has no players.hide(id, on) yet (docs/requests/L09.md, 2). Until it does we use what every module may see: the figure is made invisible, and
// between the moment the kernel has placed everybody and its next frame the person stands far below the world and far away. Names, prompts, bubbles and
// steps all go by these two numbers. The true height is put back before the kernel goes on, because it measures the next movement against it.
import { ORDER, roleAtLeast } from '../../../shared/constants.js';

const DEEP = -100000, FAR = 1e6;                   // metres

export function createBlocked(app) {
  let gone = [];                                   // { id, p: the person while hidden or null, y: the true height, told: what players.hide was told last }

  /** Moderators and admins stay visible, so that they can do their work for everybody. */
  const onDuty = p => roleAtLeast(p.role, 'mod');

  function appear(rec) {
    const { p } = rec;
    rec.p = null;
    if (!p || app.players.get(p.id) !== p) return;
    p.y = rec.y;
    p.distance = Math.hypot(p.x - app.player.x, p.y - app.player.y, p.z - app.player.z);
    p.avatar.visible(p.distance < (app.engine.quality.get('view') ?? 288) * 0.9);      // the same limit as in players.js
  }

  function vanish(rec, p) {
    rec.p = p;
    rec.y = p.y;
    p.y = DEEP;
    p.distance = FAR;
    if (p.avatar.object?.visible !== false) p.avatar.visible(false);                   // the kernel shows it again when somebody comes nearer
  }

  /** Right before the kernel moves people. */
  app.engine.onUpdate(() => {
    for (let i = 0; i < gone.length; i++) { const rec = gone[i]; if (rec.p) rec.p.y = rec.y; }
  }, ORDER.ENTITIES - 1);

  /** Right after it, before the camera and everything that is drawn above people. */
  app.engine.onUpdate(() => {
    const { players } = app;
    for (let i = 0; i < gone.length; i++) {
      const rec = gone[i], p = players.get(rec.id), hide = !!p && !p.me && !onDuty(p);
      if (players.hide) {
        if (p && rec.told !== hide) players.hide(rec.id, rec.told = hide);
      } else if (hide) vanish(rec, p);
      else if (rec.p) appear(rec);
    }
  }, ORDER.ENTITIES);

  return {
    /** ids: everybody who is blocked now. Whoever is no longer among them is back at once. */
    set(ids) {
      const now = new Set(ids), kept = new Map(gone.map(rec => [rec.id, rec]));
      for (const rec of gone) {
        if (now.has(rec.id)) continue;
        if (rec.told) app.players.hide(rec.id, false); else if (rec.p) appear(rec);
      }
      gone = [...now].map(id => kept.get(id) ?? { id, p: null, y: 0, told: undefined });
    },
  };
}
