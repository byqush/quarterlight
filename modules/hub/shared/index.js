import { BLOCKS } from './blocks.js';
import * as streets from './defs/streets.js';
import * as doors from './defs/doors.js';
import * as voice from './defs/voice.js';
import * as life from './defs/life.js';
import * as below from './defs/below.js';
import * as post from './defs/post.js';

export default function (reg) {
  reg.blocks.addAll(BLOCKS);
  for (const part of [streets, doors, voice, life, below, post]) {
    reg.blocks.addAll(part.BLOCKS);
    reg.props.addAll(part.PROPS);
    reg.kind('help').addAll(part.HELP);
    reg.kind('badges').addAll(part.BADGES ?? []);
  }
}
