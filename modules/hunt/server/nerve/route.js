// How a script in Node plays the shut chute. It holds the answer: import it at run time, never copy it into tools/, a journey or a page. Owner: W13.2. Not served to browsers.
import { RINGS, SITE, STEP } from '../../shared/defs/nerve.js';
import { TIMES } from './meter.js';

/** [x, z] one after the other, all of it at walking pace; the stairs are taken by walking on. */
export const WALK = [[48.5, 90.5], [48.5, 72.5], [48.5, 56], [48.5, 38], [48.5, 27], [48.5, 13.5]];
/** Then: stand there and touch nothing for so long. The quarter is in the database after that. */
export const REST_MS = RINGS * STEP + TIMES.quiet + TIMES.prize + 1500;
/** The door out, open from then on. */
export const DOOR = [SITE.door.x, SITE.door.z];
