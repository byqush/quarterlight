import { HELP } from './help.js';

export default function (reg) {
  reg.kind('help').addAll(HELP);
}
