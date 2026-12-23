import { BANNER_PROPS } from './banner.js';
import { HELP } from './help.js';

export default function (reg) {
  reg.props.addAll(BANNER_PROPS);
  reg.kind('help').addAll(HELP);
}
