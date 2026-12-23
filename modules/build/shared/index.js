import { RAISING_PROPS } from './raising-props.js';
import { STARTERS } from './starters.js';
import { HELP } from './help.js';

/** Blocks 700 to 749 belong to this module. */
const BLOCKS = [
  { id: 'build:scaffold', num: 700, title: 'Scaffolding', category: 'Special', tags: ['climb', 'ladder', 'raising'], color: '#c9a468', color2: '#2a2030', pattern: 'grid', rough: 0.8, sound: 'wood', climb: true },
];

export default function (reg) {
  reg.blocks.addAll(BLOCKS);
  reg.props.addAll(RAISING_PROPS);
  reg.kind('blueprints').addAll(STARTERS);
  reg.kind('help').addAll(HELP);
}
