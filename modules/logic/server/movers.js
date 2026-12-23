import { LEAD_MS } from '../shared/ports.js';
import { arrival, headFor } from '../shared/motion.js';

const OPEN_MS = 700;

/** Behaviour of the movers (shared/defs/movers.js). */
export function movers(k, { engine }) {
  function go(g, open, player) {
    if (g.state.open === open) return;
    g.state.open = open;
    const start = g.now + LEAD_MS, track = headFor(g.pub.track, open ? 1 : 0, start, OPEN_MS);
    g.show({ open, track });
    g.after(arrival(track) - g.now, () => { if (g.state.open === open) g.out(open ? 'opened' : 'closed', 1, player); });
  }
  const door = {
    setup(g) { g.state.open = false; if (g.data.start) go(g, true, null); },
    input(g, port, value, player) { go(g, port === 'toggle' ? !g.state.open : value, player); },
    use(g, player) { if (!g.data.hand) k.fail('It does not open by hand.'); go(g, !g.state.open, player); return {}; },
  };
  engine.gadget('logic:door', door);
  engine.gadget('logic:shutter', { ...door });
}
