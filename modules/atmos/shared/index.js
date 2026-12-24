import { PROPS } from './props.js';
import { SKIES } from './skies.js';
import { HELP } from './help.js';

/** The skies to choose from, the props of this squad and its pages in the handbook. */
export default function (reg) {
  reg.kind('skies').addAll(SKIES);
  reg.props.addAll(PROPS);
  reg.kind('help').addAll(HELP);
}
