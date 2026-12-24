import * as float from './defs/float.js';
import * as records from './defs/records.js';
import * as lanes from './defs/lanes.js';
import * as make from './defs/make.js';
import * as sound from './defs/sound.js';

export default function (reg) {
  reg.blocks.addAll(float.BLOCKS);
  for (const part of [float, records, lanes, make]) reg.props.addAll(part.PROPS);
  reg.kind('gadgets').addAll(make.GADGETS);
  for (const part of [float, records, lanes, make, sound]) reg.kind('help').addAll(part.HELP);
}
