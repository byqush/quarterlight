import { BLOCKS } from './blocks.js';
import { PROPS } from './props.js';

export default function (reg) {
  reg.blocks.addAll(BLOCKS);
  reg.props.addAll(PROPS);
}
