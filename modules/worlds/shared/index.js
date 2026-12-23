import { WISH_PROPS } from './props-wish.js';
import { IGNITE_PROPS } from './props-ignite.js';
import { STAGE_PROPS } from './props-stage.js';
import { HELP } from './help.js';

/** The props of this squad and its pages in the handbook. */
export default function (reg) {
  reg.props.addAll([...WISH_PROPS, ...IGNITE_PROPS, ...STAGE_PROPS]);
  reg.kind('help').addAll(HELP);
}
