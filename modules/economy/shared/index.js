import { MATERIALS, TOYS } from './goods.js';
import { ARTIFACTS } from './artifacts.js';
import { HELP } from './help.js';
import { PROPS as SHOW } from './props-show.js';
import { PROPS as SHOPS } from './props-shops.js';
import { PROPS as BENCH } from './props-bench.js';
import { PROPS as BOARD } from './props-board.js';

export default function (reg) {
  reg.items.addAll([...MATERIALS, ...TOYS, ...ARTIFACTS]);
  reg.props.addAll([...SHOW, ...SHOPS, ...BENCH, ...BOARD]);
  reg.kind('help').addAll(HELP);
}
