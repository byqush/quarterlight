import { studio, lastLamp } from './templates/plain.js';
import { meadow, snow } from './templates/hills.js';
import { islands, canyon } from './templates/heights.js';
import { harbour } from './templates/harbour.js';
import { desert } from './templates/desert.js';

/** Starter worlds, in the order in which the wizard offers them. */
export default function (reg) {
  reg.templates.addAll([studio, meadow, islands, harbour, canyon, snow, desert, lastLamp]);
}
