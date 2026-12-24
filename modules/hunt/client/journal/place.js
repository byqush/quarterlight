// "Take me there": to another world by travelling, in the same world by a sign that hangs over the place. Owner: W13.1.
import { quarterOf } from '../../shared/ids.js';

const SIGN_MS = 180000;                 // how long the sign stays when nobody arrives
const ARRIVED = 2.5;                    // metres: there
const STEPS = 7;                        // metres: a sign over something this close would only be in the way

/** { go(place), here(place) }. place is next.go of the page: { world, mark, label, at, yaw, point }. */
export function createPlace(hunt) {
  const { app } = hunt;
  let off = null, timer = 0, look = 0;

  function clear() { off?.(); off = null; clearTimeout(timer); clearInterval(look); }
  app.bus.on('world:leave', clear);

  const here = place => app.store.get('world')?.slug === place.world;

  async function go(place) {
    app.ui.closeAll();
    const shell = app.tryUse('shell');
    if (here(place)) {
      if (!place.point) { app.ui.toast('You are here already. Look around.'); return; }
      const [x, y, z] = place.point, { player } = app;
      if (Math.hypot(player.x - x, player.z - z) < STEPS && Math.abs(player.y - y) < STEPS) {
        app.ui.toast('It is only a few steps away. Look around.');
        app.fx.burst('sparkle', place.point, { color: '#ffd27a', scale: 1.5 });
        return;
      }
      if (shell?.marker) {
        clear();
        off = shell.marker({ id: 'hunt.journal', at: place.point, label: place.label, kind: 'goal' });
        timer = setTimeout(clear, SIGN_MS);
        look = setInterval(() => { if (Math.hypot(player.x - x, player.z - z) < ARRIVED && Math.abs(player.y - y) < ARRIVED) clear(); }, 400);
        app.audio.play('ui:confirm');
        return;
      }
    }
    // Travelling says by itself why it did not work.
    try { await app.travel.to(place.world, place.at ? { at: place.at, yaw: place.yaw } : {}); } catch (err) { app.log.warn('The way of the journal was not open:', err.message); }
  }
  return { go, here };
}

/** '24 December 2026', the way it is written into the book. */
export const dateOf = at => new Date(at).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });

const ORDINAL = new Intl.PluralRules('en', { type: 'ordinal' }), TAIL = { one: 'st', two: 'nd', few: 'rd', other: 'th' };
export const nth = n => `${n}${TAIL[ORDINAL.select(n)]}`;

/** 'the quarter of Nerve', 'the fourth quarter'. */
export const quarterName = id => (id === 'fourth' ? 'the fourth quarter' : `the quarter of ${quarterOf(id)?.title ?? id}`);
