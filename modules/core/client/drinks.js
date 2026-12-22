// A can from the vending machine. Everybody sees who is holding one; it is gone after half a minute.
import { Parts } from './parts.js';

const HOLD_MS = 30000;

export function createDrinks(app) {
  const holding = new Map();         // user id -> { can, timer }

  function makeCan(color) {
    const p = new Parts(app.props.kit);
    p.cyl(0.033, 0.033, 0.115, color, [0, 0.02, 0], { finish: 'gloss', seg: 12 });
    p.cyl(0.028, 0.033, 0.012, '#cfd4da', [0, 0.083, 0], { finish: 'metal', seg: 12 });
    p.cyl(0.0335, 0.0335, 0.03, '#f5ecdd', [0, 0.02, 0], { finish: 'gloss', seg: 12 });
    return p.build();
  }

  function drop(userId) {
    const h = holding.get(userId);
    if (!h) return;
    holding.delete(userId);
    clearTimeout(h.timer);
    app.players.get(userId)?.avatar?.hold(null, 'R');
    app.engine.dispose(h.can);
  }

  app.net.on('core.drink', ({ user, prop: id }) => {
    const prop = app.props.get(id), player = app.players.get(user);
    if (prop) {
      const at = [prop.x + Math.sin(prop.yaw) * 0.5, prop.y + 0.4, prop.z + Math.cos(prop.yaw) * 0.5];
      app.audio.play('coin:insert', { at });
      app.audio.play('relay:click', { at, rate: 0.7 });
    }
    if (!player?.avatar) return;
    drop(user);
    const can = makeCan(prop?.data.color ?? '#38d6c4');
    player.avatar.hold(can, 'R');
    app.engine.lit(can);
    holding.set(user, { can, timer: setTimeout(drop, HOLD_MS, user) });
  });
  app.bus.on('player:leave', ({ player }) => drop(player.id));
  app.bus.on('world:leave', () => { for (const id of [...holding.keys()]) drop(id); });

  return {
    async take(prop) {
      await app.props.use(prop.id);
      app.ui.toast(`${prop.data.text || 'COLD FIZZ'}. On the house.`, { icon: 'cup-soda', kind: 'good' });
    },
  };
}
