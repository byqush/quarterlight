import { WEARABLES } from './wearables.js';
import { GEAR } from './gear.js';
import { POTS } from './dyes.js';
import { EMOTES } from './emotes.js';
import { MIRROR } from './mirror.js';
import { HELP } from './help.js';

/** Everything people can wear, carry, dye and do. The shapes are in client/wear and client/gear, the moves in client/emotes. */
export default function (reg) {
  reg.items.addAll([...WEARABLES, ...GEAR, ...POTS]);
  reg.emotes.addAll(EMOTES);
  reg.props.add(MIRROR);
  reg.kind('help').addAll(HELP);
}
