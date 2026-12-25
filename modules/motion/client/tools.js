// What every part of the module in the browser shares. Owner: L03, frozen.
import { MSG } from '../shared/ids.js';
import { FIELDS, layFields, clearFields } from '../shared/fields.js';
import { createModes } from './modes.js';

export function createTools(app, sheets) {
  const later = [], laid = new Map(), { colliders } = app.physics;
  for (const name of sheets) document.head.append(app.ui.h('link', { rel: 'stylesheet', href: app.url(`style/${name}.css`) }));

  // ── zones, lines and springs of the things that stand here ────────────
  const lay = prop => { if (FIELDS[prop.type]) { lift(prop); laid.set(prop.id, layFields(colliders, prop)); } };
  const lift = prop => { const ids = laid.get(prop.id); if (ids) { clearFields(colliders, ids); laid.delete(prop.id); } };
  app.bus.on('world:enter', () => { laid.clear(); for (const prop of app.props.all()) lay(prop); }, { order: -90 });
  app.bus.on('prop:add', ({ prop }) => lay(prop));
  app.bus.on('prop:update', ({ prop }) => lay(prop));
  app.bus.on('prop:remove', ({ prop }) => lift(prop));
  app.bus.on('world:leave', () => laid.clear(), { order: 1000 });              // the kernel empties the colliders itself
  const denied = new Set();
  app.net.on(MSG.deny, ({ id, what }) => { const key = `server:${id}`; app.player.deny(key, what); if (what) denied.add(key); else denied.delete(key); });
  app.bus.on('world:leave', () => { for (const key of denied) app.player.deny(key, null); denied.clear(); });

  const modes = createModes(app);
  const motion = {
    /** 'glide' or 'hook': allowed here and now by the world, by games and by other squads. */
    can: what => app.player.can(what) && !(what === 'hook' && app.store.get('logic.game')),
    /**
     * modes.set('glide', handler): how to move in a mode, as in player.mode_. For 'hook' there are two kinds, see modes.js:
     * set('hook', handler) swings on the coin line, set('hang', handler) hangs from a wire. Both are entered with player.setMode('hook', data).
     */
    modes,
    /** Less movement in the picture, please. */
    calm: () => !!app.settings.get('camera.comfort') || app.ui.root.classList.contains('calm'),
    /** Shakes the gamepad, 0..1 each. Does nothing without one. */
    rumble(strong, weak, ms) { app.input.rumble?.(strong, weak, ms); },
    /** One quiet sentence, once per player, when the shell is there. keys: [[action.id]] in the text. All of them speak of moving: whoever builds has other things on their mind. */
    hint(id, text, { still, ...opts } = {}) {
      if (!app.player.building) app.tryUse('shell')?.hint(`motion.${id}`, text, { ...opts, still: () => !app.player.building && still?.() !== false });
    },
    /** fn() runs once the services of all modules exist. */
    later: fn => later.push(fn),
  };
  return { motion, start() { for (const fn of later.splice(0)) fn(); } };
}
