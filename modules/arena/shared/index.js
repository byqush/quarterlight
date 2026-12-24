import * as yard from './defs/yard.js';
import * as arms from './defs/arms.js';
import * as pit from './defs/pit.js';
import * as rings from './defs/rings.js';
import * as kit from './defs/kit.js';

export default function (reg) {
  reg.blocks.addAll(yard.BLOCKS);
  for (const part of [yard, arms, pit, rings, kit]) { reg.props.addAll(part.PROPS); reg.kind('help').addAll(part.HELP); }
  reg.kind('gadgets').addAll(kit.GADGETS);
}
