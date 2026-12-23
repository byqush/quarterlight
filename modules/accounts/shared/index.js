import { defineBadges } from './badges.js';
import { HELP } from './help.js';

export default function (reg) {
  defineBadges(reg);
  reg.kind('help').addAll(HELP);
}
