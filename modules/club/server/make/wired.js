// Note blocks and sequencers as gadgets: a wire strikes a block, a lever runs a sequencer, and its beat moves everything else.
// Without the module "logic" none of this exists and nobody misses it.
import { PROP } from '../../shared/ids.js';
import { PER_BEAT, stepAt } from '../../shared/defs/make.js';

const AHEAD_MS = 110;                    // a block that a wire strikes sounds a moment later, but in every browser at the same time

export function wire(k, { tell }) {
  const logic = k.tryUse('logic');
  if (!logic) return;

  logic.gadget(PROP.note, {
    input(g, port, value, player) {
      tell(g.room, g.prop, player, g.now + AHEAD_MS);
      g.out('struck', 1, player);
    },
  });

  const beats = new WeakMap();           // node -> the last beat it has told
  logic.gadget(PROP.sequencer, {
    /** A wire that was cut leaves the machine as it is. */
    input(g) {
      const on = g.on('run', null);
      if (on === null || !!on === g.data.on) return;
      g.room.props.update(g.id, { data: { on: !!on } });
    },
    tick(g, dt, now) {
      if (!g.data.on) { beats.delete(g); return; }
      const beat = Math.floor(stepAt(now, g.data.bpm) / PER_BEAT), last = beats.get(g);
      if (beat === last) return;
      beats.set(g, beat);
      if (last !== undefined) g.out('beat');
    },
  });
}
