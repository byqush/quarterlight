import { WISH_PROPS } from './props-wish.js';
import { IGNITE_PROPS } from './props-ignite.js';
import { STAGE_PROPS } from './props-stage.js';

/** The props of this squad. Every list has one owner, see docs/squads/L07.md. */
export default function (reg) {
  reg.props.addAll([...WISH_PROPS, ...IGNITE_PROPS, ...STAGE_PROPS]);
}
