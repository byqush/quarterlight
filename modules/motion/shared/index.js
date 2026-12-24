import { AIR, AIR_HELP } from './defs/air.js';
import { LINES, LINES_HELP } from './defs/lines.js';
import { WEIGHT, WEIGHT_HELP } from './defs/weight.js';
import { COURSE, COURSE_HELP } from './defs/course.js';
import { VIEW_HELP } from './defs/view.js';

export default function (reg) {
  reg.props.addAll([...AIR, ...LINES, ...WEIGHT, ...COURSE]);
  reg.kind('help').addAll([...AIR_HELP, ...LINES_HELP, ...WEIGHT_HELP, ...COURSE_HELP, ...VIEW_HELP]);
}
