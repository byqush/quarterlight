// Definitions for both sides: the pages of the handbook.
import { HELP } from './help.js';

export default function (reg) {
  reg.kind('help').addAll(HELP);
}
