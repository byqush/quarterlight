import { createFields } from './fields.js';
import { createGuard } from './guard.js';
import { foot } from './foot.js';
import { air } from './air.js';
import { lines } from './lines.js';
import { weight } from './weight.js';
import { course } from './course.js';

let fields = null;

export default {
  setup(k) {
    fields = createFields(k);
    const guard = createGuard(k);
    /**
     * What every part gets. handle(type, { use, open, remove }) instead of k.props.handle, because the fields need the handler too.
     * props(room, type) -> the things of a type in a room, without searching. claim(mode, fn) and may(player, what): see guard.js.
     */
    const motion = { handle: fields.handle, props: fields.props, claim: guard.claim, may: guard.may, deny: guard.deny };
    for (const part of [foot, air, lines, weight, course]) part(k, motion);
    k.provide('motion', { deny: guard.deny, may: guard.may });
  },
  start(k) { fields.start(k); },
};
