import { split } from './ports.js';
import { CIRCUITS } from './defs/circuits.js';
import { TRIGGERS } from './defs/triggers.js';
import { ANSWERS } from './defs/answers.js';
import { MOVERS } from './defs/movers.js';
import { GAMES } from './defs/games.js';
import { lamps } from './defs/lamps.js';
import { HELP } from './help.js';

/** Every gadget is a prop with ports. The ports are kept in reg.kind('gadgets') under the id of the prop. */
export default function (reg) {
  const gadgets = reg.kind('gadgets');
  for (const def of [...TRIGGERS, ...ANSWERS, ...MOVERS, ...CIRCUITS, ...GAMES]) {
    const { prop, gadget } = split(def);
    reg.props.add(prop);
    gadgets.add(gadget);
  }
  lamps(reg);
  reg.kind('help').addAll(HELP);
}
