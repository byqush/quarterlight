import { country } from './templates/country.js';
import { firstLight } from './templates/first-light.js';

/** The large landscape for the world maker, and the dark city. */
export default function (reg) {
  reg.templates.addAll([country, firstLight].filter(Boolean));
}
