// Built in by somebody else: say who it was, and climb out on top while the key for jumping is held. The server decides, see server/shut.js.
import { ORDER } from '../../../../shared/constants.js';
import { MSG } from '../../shared/ids.js';

const HOLD = 0.6;                        // seconds
const SAID_MS = 9000;

export function createShut(app) {
  let off = null, held = 0;
  const end = () => { off?.(); off = null; };
  async function out() {
    end();
    try { await app.net.request(MSG.OUT); } catch (err) { app.ui.toast(err.message, { kind: 'warn' }); }
  }
  app.net.on(MSG.SHUT, ({ by }) => {
    end();
    held = 0;
    const touch = app.input.device === 'touch';
    app.ui.toast(`${by} has built all around you. Hold ${touch ? 'the button "Jump"' : app.input.glyph('jump')} to climb out on top.`, { kind: 'warn', ms: SAID_MS });
    off = app.engine.onUpdate(dt => {
      held = app.input.held('jump') && !app.ui.anyOpen() ? held + dt : 0;
      if (held >= HOLD) out();
    }, ORDER.UI);
  });
  app.bus.on('world:leave', end);
}
