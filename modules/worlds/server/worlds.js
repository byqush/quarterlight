import { STAGE_TEMPLATES } from './stage/index.js';

/** The six worlds of the house. This file also runs in the threads that build and shrink worlds: no kernel, no clock, no dice but w.rng. */
export default function (reg) {
  for (const t of STAGE_TEMPLATES) reg.templates.add(t);
}
