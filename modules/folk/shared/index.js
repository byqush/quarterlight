import * as life from './defs/life.js';
import * as pets from './defs/pets.js';
import * as raid from './defs/raid.js';
import * as street from './defs/street.js';
import { FAVOURS } from './favours.js';

export default function (reg) {
  for (const part of [pets, life, raid]) reg.props.addAll(part.PROPS);
  for (const part of [pets, raid]) reg.items.addAll(part.ITEMS);
  for (const part of [street, pets, life, raid]) reg.kind('help').addAll(part.HELP);
  reg.kind('quests').addAll(FAVOURS);
}
