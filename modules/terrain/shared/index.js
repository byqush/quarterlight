import { BLOCKS, PROPS } from './first-light.js';
import { HELP as GROUND } from './help-ground.js';
import { HELP as LIGHT } from './help-light.js';
import { HELP as MATTER } from './help-blocks.js';

/** The blocks and props of this squad and its pages in the handbook. */
export default function (reg) {
  reg.blocks.addAll(BLOCKS);
  reg.props.addAll(PROPS);
  reg.kind('help').addAll([...GROUND, ...LIGHT, ...MATTER]);
}
