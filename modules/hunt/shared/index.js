import * as common from './defs/common.js';
import * as journal from './defs/journal.js';
import * as nerve from './defs/nerve.js';
import * as memory from './defs/memory.js';
import * as hall from './defs/hall.js';
import * as craft from './defs/craft.js';
import * as traces from './defs/traces.js';

export default function (reg) {
  for (const part of [common, journal, nerve, memory, hall, craft, traces]) {
    reg.blocks.addAll(part.BLOCKS ?? []);
    reg.props.addAll(part.PROPS ?? []);
    reg.items.addAll(part.ITEMS ?? []);
    reg.kind('help').addAll(part.HELP ?? []);
  }
}
